// Documents de Noia : enregistrement par morceaux, recherche, et accès limité à leur propriétaire.
import Core from '../core.js';

const MAX_CHARS = 8e6, MAX_TOTAL = 4e7, MAX_DOCS = 300;
const KINDS = Core.docKinds.map(k => k[0]).concat('chapitre');
const s = (x, n) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const meta = b => ({name:s(b.name, 160), kind:KINDS.includes(b.kind) ? b.kind : 'autre', course:s(b.course, 120), note:s(b.note, 300)});

export async function listDocs(db, user) {
  // Un envoi interrompu depuis plus d'un jour est effacé.
  const old = new Date(Date.now() - 864e5).toISOString();
  const stale = (await db.prepare('SELECT id FROM docs WHERE user = ? AND ready = 0 AND created < ?').bind(user, old).all()).results;
  for (const d of stale) await dropDoc(db, user, d.id);
  return (await db.prepare('SELECT id, name, kind, course, note, chars, parts, created FROM docs WHERE user = ? AND ready = 1 ORDER BY created DESC').bind(user).all()).results;
}
export async function startDoc(db, user, id, body) {
  const m = meta(body); if (!m.name) return 400;
  const t = await db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(chars), 0) AS c FROM docs WHERE user = ? AND id <> ?').bind(user, id).first();
  if (t.n >= MAX_DOCS + 400 || t.c >= MAX_TOTAL) return 409;
  await dropDoc(db, user, id);
  await db.prepare('INSERT INTO docs (user, id, name, kind, course, note, created) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(user, id, m.name, m.kind, m.course, m.note, new Date().toISOString()).run();
  return 200;
}
// Le JSON est lu par SQLite : le Worker ne le décode pas.
export async function addChunks(db, user, id, from, json) {
  const d = await db.prepare('SELECT ready FROM docs WHERE user = ? AND id = ?').bind(user, id).first();
  if (!d) return 404;
  if (d.ready) return 409;
  if (from > MAX_CHARS / 300) return 413;
  try {
    await db.prepare("INSERT OR IGNORE INTO chunks (user, doc, n, loc, body) SELECT ?1, ?2, ?3 + key, substr(COALESCE(json_extract(value, '$[0]'), ''), 1, 40), substr(json_extract(value, '$[1]'), 1, 2400) FROM json_each(?4) WHERE json_extract(value, '$[1]') IS NOT NULL").bind(user, id, from, json).run();
  } catch (e) { if (/JSON/i.test(e.message)) return 400; throw e; }
  return 200;
}
export async function endDoc(db, user, id) {
  const t = await db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(LENGTH(body)), 0) AS c FROM chunks WHERE user = ? AND doc = ?').bind(user, id).first();
  if (!t.n) return null;
  if (t.c > MAX_CHARS) { await dropDoc(db, user, id); return {error:'size'}; }
  await db.prepare('UPDATE docs SET ready = 1, parts = ?, chars = ? WHERE user = ? AND id = ?').bind(t.n, t.c, user, id).run();
  return {parts:t.n, chars:t.c};
}
export async function editDoc(db, user, id, body) {
  const m = meta(body); if (!m.name) return 400;
  const r = await db.prepare('UPDATE docs SET name = ?, kind = ?, course = ?, note = ? WHERE user = ? AND id = ?').bind(m.name, m.kind, m.course, m.note, user, id).run();
  return r.meta.changes ? 200 : 404;
}
export async function dropDoc(db, user, id) {
  await db.batch([db.prepare('DELETE FROM chunks WHERE user = ? AND doc = ?').bind(user, id), db.prepare('DELETE FROM docs WHERE user = ? AND id = ?').bind(user, id)]);
}
export const readDoc = async (db, user, id, from, count = 12) => (await db.prepare('SELECT n, loc, body FROM chunks WHERE user = ? AND doc = ? AND n >= ? ORDER BY n LIMIT ?').bind(user, id, from, count).all()).results;

// Les chapitres importés dans Cours entrent aussi dans la bibliothèque, quelques-uns par appel.
export async function adoptChapters(db, user, chapters) {
  const have = new Set((await db.prepare("SELECT id FROM docs WHERE user = ? AND kind = 'chapitre' AND ready = 1").bind(user).all()).results.map(d => d.id));
  const todo = chapters.filter(c => c?.id && !have.has('ch-' + c.id)); let done = 0;
  for (const c of todo.slice(0, 4)) {
    const id = 'ch-' + s(c.id, 60), row = await db.prepare('SELECT body FROM texts WHERE user = ? AND chapter = ?').bind(user, s(c.id, 60)).first();
    if (!row) continue;
    if (await startDoc(db, user, id, {name:c.name || 'Chapitre', kind:'chapitre', course:c.course}) !== 200) break;
    await addChunks(db, user, id, 0, JSON.stringify(Core.chunk([{n:'', text:row.body}], '')));
    if (await endDoc(db, user, id)) done++;
  }
  return {done, left:Math.max(0, todo.length - 4)};
}

const STOP = new Set(('les des une dans pour avec sur par que qui quoi est sont ces cette mes mon ton tes ses son leur leurs plus moins tout tous toute toutes comme mais donc car pas entre sans sous elle elles ils nous vous avoir etre fait faire dit dis moi peux peut veux explique expliquer donne donner parle resume resumer quel quelle quels quelles comment pourquoi quand combien cours document documents fichier selon noia stp svp merci bonjour the what how why where when does and for from with this that are was can you tell explain about article articles demain aujourd hui semaine planning libre revision revisions definition definir notion exemple exemples signifie difference sais savoir').split(' '));
export function terms(question) {
  const words = Core.plain(String(question || '')).replace(/[^a-z0-9-]+/g, ' ').split(' ');
  const refs = [...new Set(words.filter(w => /\d/.test(w)).map(w => w.replace(/^[lrda](?=\d)/, '').replace(/^-+|-+$/g, '')).filter(w => /^\d+(-\d+)*$/.test(w) && (w.includes('-') || w.length > 1)))].slice(0, 4);
  const plainWords = [...new Set(words.join(' ').replace(/[^a-z]+/g, ' ').split(' ').filter(w => w.length > 2 && !STOP.has(w)).map(w => w.length > 4 ? w.replace(/(es|s|x|e)$/, '') : w))].slice(0, 12);
  return {refs, words:plainWords};
}
const quote = (w, star) => '"' + w.replace(/-/g, ' ') + '"' + (star ? '*' : '');
export async function search(db, user, question, {course = '', docs = null, limit = 6, budget = 5000} = {}) {
  const t = terms(question); if (!t.refs.length && !t.words.length) return [];
  const run = async (match, n) => (await db.prepare('SELECT c.doc, c.n, c.loc, c.body, d.name, d.kind, d.course, bm25(library) AS rank FROM library JOIN chunks c ON c.id = library.rowid JOIN docs d ON d.user = c.user AND d.id = c.doc WHERE library MATCH ?1 AND c.user = ?2 AND d.ready = 1' + (course ? ' AND d.course = ?4' : '') + ' ORDER BY rank LIMIT ?3').bind(match, user, n, ...(course ? [course] : [])).all()).results;
  const found = new Map(), q = Core.plain(question);
  const add = (rows, bonus) => rows.forEach((r, i) => {
    const key = r.doc + ':' + r.n, body = ' ' + Core.plain(r.body).replace(/[^a-z0-9]+/g, ' '), hits = t.words.filter(w => body.includes(' ' + w)).length;
    // Un passage doit partager plusieurs mots avec la question, ou l'article demandé.
    if (!bonus && hits < (t.words.length > 2 ? 2 : 1)) return;
    const named = Core.plain(r.name + ' ' + r.course).split(/[^a-z]+/).filter(w => w.length > 4 && q.includes(w)).length;
    const score = bonus + hits / Math.max(1, t.words.length) * 3 + named * 0.6 - i * 0.05 - r.rank * 0.03;
    if (!found.has(key) || found.get(key).score < score) found.set(key, {...r, score});
  });
  if (t.refs.length) {
    const exact = t.refs.map(w => '"article ' + w.replace(/-/g, ' ') + '"').join(' OR ');
    add(await run(exact, 8), 5);
    if (!found.size) add(await run(t.refs.filter(w => w.includes('-')).map(w => quote(w)).join(' OR ') || '"' + t.refs[0] + '"', 6), t.words.length ? 1 : 3);
  }
  if (t.words.length) add(await run(t.words.map(w => quote(w, true)).join(' OR '), 24), 0);
  const list = [...found.values()].filter(r => !docs || docs.includes(r.doc)).sort((a, b) => b.score - a.score), out = [];
  for (const r of list) { if (out.length >= limit || (out.length && budget < r.body.length)) break; budget -= r.body.length; out.push(r); }
  return out;
}
