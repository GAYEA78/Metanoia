import {identify} from './lib/access.mjs';
import {open, readState, writeState, MAX_STATE} from './lib/store.mjs';
import {routes as ai} from './lib/ai.mjs';
import {readFeed} from './lib/ics.mjs';
import {vapid, send, deliver, subject, PUSH_HOSTS} from './lib/push.mjs';

const NO_STORE = {'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff'};
const reply = (status, body = {}, headers = {}) => Response.json(body, {status, headers:{...NO_STORE, ...headers}});
const IMAGE = /^image\/(png|jpeg|webp|gif)$/;
const tooBig = (request, max) => { const n = Number(request.headers.get('content-length')); return n > max; };

async function api(request, env, url) {
  const method = request.method, path = url.pathname.slice(5), [head, id = ''] = path.split('/');
  // Seule l'application elle-même peut écrire.
  if (method !== 'GET' && request.headers.get('origin') !== url.origin) return reply(403);
  const user = await identify(request, env);
  if (!user) return reply(401, {error:'access'});
  const db = env.DB;
  const json = async max => {
    if (!request.headers.get('content-type')?.startsWith('application/json')) throw {status:403};
    if (tooBig(request, max)) throw {status:413};
    const text = await request.text(); if (text.length > max) throw {status:413};
    try { const v = JSON.parse(text); if (v && typeof v === 'object') return v; } catch {}
    throw {status:400};
  };

  if (['ask', 'ai', 'ics'].includes(head)) {
    if (method !== 'POST') return reply(405);
    if (!env.ASK_LIMIT) return reply(503);
    if (head !== 'ics' && !env.GROQ_API_KEY) return reply(503);
    if (!(await env.ASK_LIMIT.limit({key:(head === 'ics' ? 'ics:' : '') + user})).success) return reply(429);
    const body = await json(id === 'photo' ? 3500000 : 60000);
    if (head === 'ics') {
      const out = await readFeed(body.url, body.tz).catch(() => ({error:'fetch'}));
      return reply(out.error ? 422 : 200, out);
    }
    const name = head === 'ask' ? 'ask' : id;
    if (!Object.hasOwn(ai, name)) return reply(404);
    let text = '';
    if (['cards', 'essay', 'feedback', 'explain'].includes(name)) {
      if (!db) return reply(503);
      await open(db);
      text = (await db.prepare('SELECT body FROM texts WHERE user = ? AND chapter = ?').bind(user, String(body.chapter || '')).first())?.body || '';
    }
    return reply(200, await ai[name](env, body, text));
  }

  if (!db) return reply(503, {error:'db'});
  await open(db);

  if (head === 'state') {
    const headers = v => ({'X-Version':String(v), 'X-User':encodeURIComponent(user)});
    const raw = (status, row) => new Response(row ? row.json : 'null', {status, headers:{...NO_STORE, 'Content-Type':'application/json', ...headers(row ? row.version : 0)}});
    if (method === 'GET') {
      const known = +url.searchParams.get('v') || 0;
      if (known) {
        const v = await db.prepare('SELECT version FROM states WHERE user = ?').bind(user).first();
        if (v?.version === known) return new Response(null, {status:204, headers:{...NO_STORE, ...headers(known)}});
      }
      return raw(200, await readState(db, user));
    }
    if (method === 'PUT') {
      if (tooBig(request, MAX_STATE)) return reply(413);
      const text = await request.text();
      if (new TextEncoder().encode(text).length > MAX_STATE) return reply(413);
      if (!text.startsWith('{"') || !text.endsWith('}')) return reply(400);
      const version = await writeState(db, user, +request.headers.get('x-base-version') || 0, text);
      return version ? reply(200, {version}, headers(version)) : raw(409, await readState(db, user));
    }
  }
  if (head === 'history' && method === 'GET') {
    if (!id) return reply(200, {days:(await db.prepare('SELECT day FROM history WHERE user = ? ORDER BY day DESC').bind(user).all()).results.map(r => r.day)});
    const row = await db.prepare('SELECT json FROM history WHERE user = ? AND day = ?').bind(user, id).first();
    return row ? new Response(row.json, {headers:{...NO_STORE, 'Content-Type':'application/json'}}) : reply(404);
  }
  if (head === 'images') {
    if (method === 'POST') {
      const type = request.headers.get('content-type') || '';
      if (!IMAGE.test(type)) return reply(415);
      if (tooBig(request, 1800000)) return reply(413);
      const data = await request.arrayBuffer(); if (!data.byteLength || data.byteLength > 1800000) return reply(413);
      const n = await db.prepare('SELECT COUNT(*) AS n FROM images WHERE user = ?').bind(user).first();
      if (n.n >= 300) return reply(409, {error:'full'});
      const key = crypto.randomUUID();
      await db.prepare('INSERT INTO images (id, user, type, data) VALUES (?, ?, ?, ?)').bind(key, user, type, data).run();
      return reply(200, {id:key});
    }
    if (method === 'GET') {
      const row = await db.prepare('SELECT type, data FROM images WHERE id = ? AND user = ?').bind(id, user).first();
      return row ? new Response(new Uint8Array(row.data), {headers:{'Content-Type':row.type, 'Cache-Control':'private, max-age=31536000, immutable', 'X-Content-Type-Options':'nosniff'}}) : reply(404);
    }
    if (method === 'DELETE') { await db.prepare('DELETE FROM images WHERE id = ? AND user = ?').bind(id, user).run(); return reply(200); }
  }
  if (head === 'text' && id) {
    if (method === 'PUT') {
      if (tooBig(request, 400000)) return reply(413);
      const text = (await request.text()).slice(0, 120000);
      if (text.trim().length < 200) return reply(400);
      await db.prepare('INSERT INTO texts (user, chapter, body) VALUES (?, ?, ?) ON CONFLICT (user, chapter) DO UPDATE SET body = excluded.body').bind(user, id.slice(0, 60), text).run();
      return reply(200);
    }
    if (method === 'DELETE') {
      await db.prepare('DELETE FROM texts WHERE user = ? AND (chapter = ? OR ? = ?)').bind(user, id, id, 'all').run();
      return reply(200);
    }
  }
  if (head === 'reminders' && method === 'PUT') {
    const list = (await json(60000)).list;
    if (!Array.isArray(list)) return reply(400);
    const s = (x, n) => String(x ?? '').slice(0, n);
    const clean = list.slice(0, 120).filter(r => Number.isFinite(r?.at) && Number.isFinite(r?.until)).sort((a, b) => a.at - b.at)
      .map(r => ({at:r.at, until:r.until, title:s(r.title, 120), body:s(r.body, 200), url:/^\/#[\w=:.-]*$/.test(r.url) ? r.url : '/', tag:s(r.tag, 80)}));
    await db.prepare('INSERT INTO reminders (user, next, json) VALUES (?, ?, ?) ON CONFLICT (user) DO UPDATE SET next = excluded.next, json = excluded.json').bind(user, clean[0]?.at ?? null, JSON.stringify(clean)).run();
    return reply(200, {count:clean.length});
  }
  if (head === 'push') {
    if (method === 'GET' && id === 'key') return reply(200, {key:(await vapid(db)).pub});
    if (method === 'POST' && id === 'subscribe') {
      const sub = await json(4000); let host = '';
      try { const u = new URL(sub.endpoint); host = u.protocol === 'https:' ? u.hostname : ''; } catch {}
      if (!PUSH_HOSTS.test(host) || typeof sub.keys?.p256dh !== 'string' || typeof sub.keys?.auth !== 'string') return reply(400);
      await db.prepare('INSERT INTO subs (endpoint, user, json) VALUES (?, ?, ?) ON CONFLICT (endpoint) DO UPDATE SET user = excluded.user, json = excluded.json')
        .bind(sub.endpoint, user, JSON.stringify({endpoint:sub.endpoint, keys:{p256dh:sub.keys.p256dh, auth:sub.keys.auth}})).run();
      return reply(200);
    }
    if (method === 'POST' && id === 'unsubscribe') {
      await db.prepare('DELETE FROM subs WHERE endpoint = ? AND user = ?').bind(String((await json(4000)).endpoint || ''), user).run();
      return reply(200);
    }
    if (method === 'POST' && id === 'test') {
      const {results} = await db.prepare('SELECT json FROM subs WHERE user = ?').bind(user).all();
      const sent = await Promise.allSettled(results.map(r => send(db, JSON.parse(r.json), {title:'Metanoia', body:'Les rappels fonctionnent sur cet appareil.', url:'/', tag:'test'}, subject(env))));
      return reply(200, {sent:sent.filter(x => x.value === true).length});
    }
  }
  return reply(404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    try { return await api(request, env, url); }
    catch (e) {
      if (e?.status) return reply(e.status);
      if (e?.name === 'TimeoutError') return reply(504);
      console.error('api', url.pathname, e?.message);
      return reply(500);
    }
  },
  async scheduled(event, env, ctx) {
    if (!env.DB) return;
    ctx.waitUntil(open(env.DB).then(() => deliver(env.DB, env)));
  }
};
