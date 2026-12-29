// Files attached to reminders: any type, kept in pieces in D1 as base64, and only readable by their owner.
const PIECE = 1300000, MAX = 25e6, TOTAL = 3e8, COUNT = 500;
export const SHOWN = /^(?:image\/(?:png|jpeg|webp|gif)|application\/pdf|text\/plain|audio\/(?:mpeg|mp4|x-m4a|wav|ogg|aac)|video\/(?:mp4|webm|quicktime))$/;
const clean = (x, n) => String(x ?? '').replace(/[\u0000-\u001f"\\/]+/g, ' ').trim().slice(0, n);

export async function startFile(db, user, b) {
  const name = clean(b.name, 160), size = Math.floor(+b.size), type = /^[\w.+-]+\/[\w.+-]+$/.test(b.type || '') ? b.type.toLowerCase() : 'application/octet-stream';
  if (!name || !(size > 0)) return {status:400}; if (size > MAX) return {status:413};
  const t = await db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(size), 0) AS s FROM files WHERE user = ?').bind(user).first();
  if (t.n >= COUNT || t.s + size > TOTAL) return {status:409};
  const id = crypto.randomUUID();
  await db.prepare('INSERT INTO files (id, user, name, type, size, ready, created) VALUES (?, ?, ?, ?, ?, 0, ?)').bind(id, user, name, type, size, new Date().toISOString()).run();
  return {status:200, id};
}
export async function addPiece(db, user, id, n, text) {
  if (!(n >= 0 && n < 60) || !text || text.length > PIECE || !/^[A-Za-z0-9+/]+={0,2}$/.test(text)) return 400;
  const f = await db.prepare('SELECT ready FROM files WHERE id = ? AND user = ?').bind(id, user).first(); if (!f) return 404; if (f.ready) return 409;
  await db.prepare('INSERT INTO pieces (file, n, data) VALUES (?, ?, ?) ON CONFLICT (file, n) DO UPDATE SET data = excluded.data').bind(id, n, text).run(); return 200;
}
export async function endFile(db, user, id) {
  const f = await db.prepare('SELECT size FROM files WHERE id = ? AND user = ?').bind(id, user).first(); if (!f) return 404;
  const {results} = await db.prepare("SELECT n, LENGTH(data) AS l, substr(data, -2) AS e FROM pieces WHERE file = ? ORDER BY n").bind(id).all();
  const size = results.reduce((t, p) => t + p.l / 4 * 3 - (p.e === '==' ? 2 : p.e.endsWith('=') ? 1 : 0), 0);
  if (size !== f.size || results.some((p, i) => p.n !== i)) { await dropFile(db, user, id); return 422; }
  await db.prepare('UPDATE files SET ready = 1 WHERE id = ?').bind(id).run(); return 200;
}
export async function dropFile(db, user, id) {
  const r = await db.prepare('DELETE FROM files WHERE id = ? AND user = ?').bind(id, user).run();
  if (r.meta.changes) await db.prepare('DELETE FROM pieces WHERE file = ?').bind(id).run();
}
export const listFiles = async (db, user) => (await db.prepare('SELECT id, name, type, size, created FROM files WHERE user = ? AND locked = 0 ORDER BY created DESC').bind(user).all()).results;
const bytes = t => { if (typeof Uint8Array.fromBase64 === 'function') return Uint8Array.fromBase64(t); const s = atob(t), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
// Pages, drawings with scripts and unknown files are only downloaded, never run on this site.
export async function openFile(db, user, id, save, unlocked = false) {
  const f = await db.prepare('SELECT name, type, size, locked FROM files WHERE id = ? AND user = ? AND ready = 1').bind(id, user).first(); if (!f || f.locked && !unlocked) return null;
  const show = SHOWN.test(f.type) && !save; let n = 0;
  const body = new ReadableStream({async pull(c) { const p = await db.prepare('SELECT data FROM pieces WHERE file = ? AND n = ?').bind(id, n++).first(); if (!p) c.close(); else c.enqueue(bytes(p.data)); }});
  return new Response(body, {headers:{'Content-Type':show ? f.type + (f.type === 'text/plain' ? '; charset=utf-8' : '') : 'application/octet-stream', 'Content-Length':String(f.size), 'Content-Disposition':(show ? 'inline' : 'attachment') + "; filename*=UTF-8''" + encodeURIComponent(f.name).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16)), 'Cache-Control':f.locked ? 'no-store' : 'private, max-age=31536000, immutable', 'X-Content-Type-Options':'nosniff', ...(f.type === 'application/pdf' ? {} : {'Content-Security-Policy':"default-src 'none'; sandbox"})}});
}
