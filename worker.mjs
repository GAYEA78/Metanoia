import {identify, signedAt} from './lib/access.mjs';
import {mind, mindNote, nudge, unlocked} from './lib/mind.mjs';
import {video, everyMinute} from './lib/video.mjs';
import {find as findTraces, erase, eraseDay} from './lib/erase.mjs';
import {open, readState, writeState, MAX_STATE} from './lib/store.mjs';
import {routes as ai, understand, aboutTime} from './lib/ai.mjs';
import {pieces, transcript} from './lib/teach.mjs';
import {hasModel, engines, ping} from './lib/model.mjs';
import {valMaps} from './lib/maps.mjs';
import {open_ as widget, listLinks, newLink, dropLinks, saveScores} from './lib/widgets.mjs';
import {workout} from './lib/workout.mjs';
import {listDocs, startDoc, addChunks, endDoc, editDoc, dropDoc, readDoc, adoptChapters, search, gather, skim, pagesOf} from './lib/docs.mjs';
import {step, readNotes, retry, carryOn, allowed} from './lib/read.mjs';
import {similar, forget, hasVectors} from './lib/vectors.mjs';
import {readFeed} from './lib/ics.mjs';
import {preview} from './lib/preview.mjs';
import {startFile, addPiece, endFile, dropFile, listFiles, openFile} from './lib/files.mjs';
import {vapid, send, deliver, subject, PUSH_HOSTS} from './lib/push.mjs';

const NO_STORE = {'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff'};
const reply = (status, body = {}, headers = {}) => Response.json(body, {status, headers:{...NO_STORE, ...headers}});
const IMAGE = /^image\/(png|jpeg|webp|gif)$/;
const tooBig = (request, max) => { const n = Number(request.headers.get('content-length')); return n > max; };

// One lesson: from the exact pages of his file, else from the text of the lesson, else from what his files say about it. Kept as soon as it is ready, even if he left.
async function prepareLesson(env, db, user, body, near, ctx) {
  await open(db);
  const id = String(body.chapter || '').slice(0, 58), course = String(body.course || '').slice(0, 120), read = async k => (await db.prepare('SELECT body FROM texts WHERE user = ? AND chapter = ?').bind(user, k).first())?.body || '';
  const write = (k, v) => db.prepare('INSERT INTO texts (user, chapter, body) VALUES (?, ?, ?) ON CONFLICT (user, chapter) DO UPDATE SET body = excluded.body').bind(user, k, v).run();
  let text = '', found = [], kept = {v:1, total:1, parts:[]};
  try { const x = JSON.parse(await read('v-' + id)); if (x?.v === 1) kept = x; } catch {}
  try { text = (await pagesOf(db, user, course, String(body.from || '').slice(0, 200), 9000, 70000)).map(f => f.body).join('\n'); } catch (e) { console.error('learning', e?.message); }
  // A lesson Aronai wrote itself is not a source for the next version of itself.
  if (!text && id && (!body.made || !kept.parts.length)) text = await read(id);
  if (text.length < 200) text = '';
  if (!text && course) try { found = (await search(db, user, [body.title, ...(Array.isArray(body.points) ? body.points : [])].join(' ').slice(0, 700), {course, limit:5, budget:7000, near})).filter(f => f.kind !== 'chapitre'); } catch (e) { console.error('learning', e?.message); }
  const all = text ? pieces(text) : [''], part = Math.max(0, Math.min(all.length - 1, Math.floor(+body.part || 0)));
  const work = ai.lesson(env, {...body, part, parts:all.length}, all[part], found).then(async script => {
    if (id) {
      kept.total = all.length; kept.parts = Array.from({length:all.length}, (_, i) => i === part ? script : kept.parts[i] || null);
      const j = JSON.stringify(kept); if (j.length < 400000) await write('v-' + id, j);
      if (body.made) { await write(id, kept.parts.filter(Boolean).map(transcript).join('\n\n').slice(0, 100000)); await forget(env, user, 'ch-' + id); await dropDoc(db, user, 'ch-' + id).catch(() => {}); }
    }
    return {script, part, parts:all.length};
  });
  ctx?.waitUntil?.(work.catch(() => {}));
  return work;
}

async function api(request, env, url, ctx) {
  const method = request.method, path = url.pathname.slice(5), [head, id = '', sub = ''] = path.split('/').map(x => { try { return decodeURIComponent(x); } catch { return ''; } });
  // Widgets et agenda abonné : le lien secret remplace la connexion, en lecture seule.
  if (head === 'w') { if (!env.DB) return reply(503); await open(env.DB); return widget(request, env, url, readState); }
  // Seule l'application elle-même peut écrire.
  if (method !== 'GET' && request.headers.get('origin') !== url.origin) return reply(403);
  const user = await identify(request, env);
  if (!user) return reply(401, {error:'access'});
  const db = env.DB, near = hasVectors(env) ? texts => similar(env, user, texts) : null;
  const json = async max => {
    if (!request.headers.get('content-type')?.startsWith('application/json')) throw {status:403};
    if (tooBig(request, max)) throw {status:413};
    const text = await request.text(); if (text.length > max) throw {status:413};
    try { const v = JSON.parse(text); if (v && typeof v === 'object') return v; } catch {}
    throw {status:400};
  };

  // Les lieux des cartes de Valorant, pour la page Aim et les images des leçons.
  if (head === 'maps') { if (method !== 'GET') return reply(405); if (!db) return reply(503); await open(db); return reply(200, {maps:await valMaps(env)}); }
  // Où en est chaque IA, et l'essai de chacune (réglages).
  if (head === 'engines') {
    if (!db) return reply(503); await open(db);
    if (method === 'GET') return reply(200, {engines:await engines(env)});
    if (method !== 'POST') return reply(405);
    if (!env.ASK_LIMIT || !(await env.ASK_LIMIT.limit({key:'engines:' + user})).success) return reply(429);
    return reply(200, {engines:await ping(env)});
  }
  if (['ask', 'ai', 'ics', 'preview'].includes(head)) {
    if (method !== 'POST') return reply(405);
    if (!env.ASK_LIMIT) return reply(503);
    if (head !== 'ics' && head !== 'preview' && !hasModel(env)) return reply(503);
    // Les pages scannées ont leur propre compteur, à la journée : un long document se lit d'une traite.
    if (id === 'read' && db) { await open(db); if (!(await allowed(env))) return reply(429, {error:'day'}); }
    else if (!(await env.ASK_LIMIT.limit({key:(head === 'ics' || head === 'preview' ? head + ':' : id === 'tutor' ? 'tutor:' : '') + user})).success) return reply(429);
    const body = await json(id === 'photo' || id === 'read' ? 3500000 : 60000);
    if (head === 'preview') { const p = await preview(body.url); return p ? reply(200, p) : reply(422); }
    if (head === 'ics') {
      const out = await readFeed(body.url, body.tz).catch(() => ({error:'fetch'}));
      return reply(out.error ? 422 : 200, out);
    }
    const name = head === 'ask' ? 'ask' : id;
    if (!Object.hasOwn(ai, name)) return reply(404);
    // Une séance de muscu décrite à Aronai a sa propre consigne. Si ce n'en est pas une, la question suit son cours.
    if (name === 'ask' && body.muscu && typeof body.question === 'string' && body.question.trim() && body.question.length <= 3000) {
      const made = await workout(env, body); if (made) return reply(200, made);
    }
    let text = '', found = [], library = [];
    if (name === 'ask' && db) {
      await open(db); body.mind = await mindNote(db, user).catch(() => null);
      try {
        const q = String(body.question || '').slice(0, 800), recent = Array.isArray(body.recent) ? body.recent.slice(-2) : [];
        library = (await db.prepare("SELECT d.id, d.name, d.kind, d.course, d.chars, COALESCE(r.state, '') AS state, COALESCE(r.total, 0) AS total, substr(COALESCE(r.summary, ''), 1, 260) AS about, (SELECT COUNT(*) FROM notes n WHERE n.user = d.user AND n.doc = d.id AND n.done > 0) AS done, json_extract(r.data, '$.topics') AS topics FROM docs d LEFT JOIN reads r ON r.user = d.user AND r.doc = d.id WHERE d.user = ? AND d.ready = 1 ORDER BY d.kind = 'chapitre', d.created DESC LIMIT 40").bind(user).all()).results
          .map(d => { let topics = []; try { topics = JSON.parse(d.topics) || []; } catch {} return {...d, topics}; });
        if (library.length && !aboutTime(q, library)) {
          const want = await understand(env, q, recent, library), last = String(recent.at(-1)?.question || '').slice(0, 300);
          // « Et l'exception ? » : une relance courte se comprend avec la question d'avant.
          const full = !want && last && q.length < 60 ? q + ' ' + last : q;
          if (!want || !['appli', 'conversation', 'planning'].includes(want.about) || want.docs.length) found = await gather(db, user, full, {want, library, near, budget:JSON.stringify(body.calendar || {}).length > 3500 ? 6000 : 11000});
        }
      } catch (e) { console.error('recherche', e?.message); }
    }
    if (name === 'lesson' && db) return reply(200, await prepareLesson(env, db, user, body, near, ctx));
    if (['cards', 'essay', 'feedback', 'explain', 'tutor'].includes(name)) {
      if (!db) return reply(503);
      await open(db);
      const chapter = String(body.chapter || ''), course = String(body.course || '').slice(0, 120);
      text = (await db.prepare('SELECT body FROM texts WHERE user = ? AND chapter = ?').bind(user, chapter).first())?.body || '';
      try { if (course) found = (await search(db, user, [body.name, body.question, body.answer].filter(Boolean).join(' ').slice(0, 600), {course, limit:4, budget:4200, near})).filter(f => f.doc !== 'ch-' + chapter).slice(0, 3); } catch (e) { console.error('recherche', e?.message); }
      // Pas de texte pour ce chapitre, mais des documents liés à la matière en parlent.
      if (!text && found.length) text = found.map(f => f.body).join('\n\n');
      if (text.length < 200) text = '';
    }
    // Learning: the attached files, then the topic's own files, feed the questions, the plan and each lesson.
    if (['questions', 'plan'].includes(name) && db) {
      await open(db);
      try {
        const ids = Array.isArray(body.docs) ? body.docs.filter(x => typeof x === 'string') : [];
        found = await skim(db, user, ids, name === 'plan' ? 24000 : 6000);
      } catch (e) { console.error('learning', e?.message); }
    }
    return reply(200, await ai[name](env, body, text, found, library));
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
  if (head === 'widgets') {
    if (id === 'scores' && method === 'PUT') { await saveScores(db, user, await json(8000)); return reply(200); }
    if (id) return reply(404);
    if (method === 'GET') return reply(200, {links:await listLinks(db, user)});
    if (method === 'POST') { await json(200); return reply(200, {token:await newLink(db, user)}); }
    if (method === 'DELETE') { await dropLinks(db, user); return reply(200); }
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
  // The private page. The PIN session travels in a header, never in an address.
  if (head === 'mind') {
    const path = [id, sub].filter(Boolean).join('/'); if (['plan', 'calm', 'reframe'].includes(path)) { if (!hasModel(env) || !env.ASK_LIMIT) return reply(503); if (!(await env.ASK_LIMIT.limit({key:'mind:' + user})).success) return reply(429); }
    const r = await mind(db, user, method, path, method === 'GET' || method === 'DELETE' ? {} : await json(20000), request.headers.get('x-mind') || '', env, signedAt(request)); return reply(r.status, r.body);
  }
  // Erasing something everywhere: what the server holds, then the daily copies, one by one.
  if (head === 'erase' && method === 'POST') {
    const body = await json(60000), r = id === 'find' ? await findTraces(db, user, body) : id === 'day' ? await eraseDay(db, user, body) : id ? null : await erase(env, db, user, body, request.headers.get('x-mind') || '');
    return r ? reply(r.locked ? 423 : 200, r) : reply(400);
  }
  // The video of the day. "pick" may take a minute: it goes on even if he leaves.
  if (head === 'video') {
    const path = [id, sub].filter(Boolean).join('/'); if (['pick', 'profile', 'channel'].includes(path) && method === 'POST') { if (!env.ASK_LIMIT) return reply(503); if (!(await env.ASK_LIMIT.limit({key:'video:' + user})).success) return reply(429); }
    if (method !== 'POST' && method !== 'DELETE') return reply(405); const r = await video(db, user, method, path, method === 'DELETE' ? {} : await json(120000), env, ctx); return reply(r.status, r.body);
  }
  if (head === 'files') {
    if (!id) return method === 'GET' ? reply(200, {files:await listFiles(db, user)}) : method === 'POST' ? (r => reply(r.status, r))(await startFile(db, user, await json(2000))) : reply(405);
    if (!/^[\w-]{1,64}$/.test(id)) return reply(400);
    if (method === 'GET') return (await openFile(db, user, id, url.searchParams.has('save'), !!(await unlocked(db, user, request.headers.get('x-mind') || '')))) || reply(404);
    if (method === 'PUT') { if (tooBig(request, 1300000)) return reply(413); return reply(await addPiece(db, user, id, +url.searchParams.get('n'), await request.text())); }
    if (method === 'POST' && sub === 'done') return reply(await endFile(db, user, id));
    if (method === 'DELETE') { await dropFile(db, user, id); return reply(200); }
    return reply(405);
  }
  if (head === 'docs') {
    const status = n => reply(n);
    if (!id) return method === 'GET' ? reply(200, {docs:await listDocs(db, user)}) : reply(405);
    if (id === 'search' && method === 'POST') return reply(200, {found:(await search(db, user, String((await json(4000)).q || '').slice(0, 800), {limit:3, budget:3300, near})).map(f => ({doc:f.doc, name:f.name, kind:f.kind, loc:f.loc, text:f.body}))});
    if (id === 'adopt' && method === 'POST') { const list = (await json(60000)).chapters; return Array.isArray(list) ? reply(200, await adoptChapters(db, user, list)) : reply(400); }
    if (!/^[\w-]{1,64}$/.test(id)) return reply(400);
    // Une étape de lecture : une partie du document, ou son bilan.
    if (sub === 'learn' && method === 'POST') {
      if (!hasModel(env)) return reply(503);
      if (url.searchParams.get('again')) await retry(db, user, id);
      const r = await step(env, user, id); return r ? reply(200, r) : reply(404);
    }
    if (sub === 'notes' && method === 'GET') return reply(200, await readNotes(db, user, id));
    if (!sub && method === 'GET') return reply(200, {parts:await readDoc(db, user, id, Math.max(0, +url.searchParams.get('from') || 0))});
    if (!sub && method === 'POST') return status(await startDoc(db, user, id, await json(4000)));
    if (!sub && method === 'PATCH') return status(await editDoc(db, user, id, await json(4000)));
    if (!sub && method === 'DELETE') { await forget(env, user, id); await dropDoc(db, user, id); return reply(200); }
    if (sub === 'chunks' && method === 'PUT') {
      if (tooBig(request, 900000)) return reply(413);
      const text = await request.text(); if (!text.startsWith('[') || text.length > 900000) return reply(400);
      return status(await addChunks(db, user, id, Math.max(0, Math.floor(+url.searchParams.get('from') || 0)), text));
    }
    if (sub === 'done' && method === 'POST') { const t = await endDoc(db, user, id); return t ? reply(t.error ? 413 : 200, t) : reply(422); }
    return reply(405);
  }
  if (head === 'text' && id) {
    if (method === 'GET') {
      const row = await db.prepare('SELECT body FROM texts WHERE user = ? AND chapter = ?').bind(user, id.slice(0, 60)).first();
      return row ? new Response(row.body, {headers:{...NO_STORE, 'Content-Type':'text/plain; charset=utf-8'}}) : reply(404);
    }
    if (method === 'PUT') {
      if (tooBig(request, 400000)) return reply(413);
      const text = (await request.text()).slice(0, 120000);
      if (text.trim().length < 200) return reply(400);
      await db.prepare('INSERT INTO texts (user, chapter, body) VALUES (?, ?, ?) ON CONFLICT (user, chapter) DO UPDATE SET body = excluded.body').bind(user, id.slice(0, 60), text).run();
      await db.prepare('DELETE FROM texts WHERE user = ? AND chapter = ?').bind(user, 'v-' + id.slice(0, 58)).run(); // Its lesson is prepared again from the new text.
      await forget(env, user, 'ch-' + id.slice(0, 60)); await dropDoc(db, user, 'ch-' + id.slice(0, 60)).catch(() => {}); // Relu à la prochaine mise à jour de la bibliothèque.
      return reply(200);
    }
    if (method === 'DELETE') {
      await db.prepare('DELETE FROM texts WHERE user = ? AND (chapter IN (?, ?) OR ? = ?)').bind(user, id, 'v-' + id, id, 'all').run();
      if (id !== 'all') await forget(env, user, 'ch-' + id), await dropDoc(db, user, 'ch-' + id).catch(() => {});
      return reply(200);
    }
  }
  if (head === 'reminders' && method === 'PUT') {
    const list = (await json(200000)).list;
    if (!Array.isArray(list)) return reply(400);
    const s = (x, n) => String(x ?? '').slice(0, n);
    const clean = list.slice(0, 300).filter(r => Number.isFinite(r?.at) && Number.isFinite(r?.until)).sort((a, b) => a.at - b.at)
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
      const sent = await Promise.allSettled(results.map(r => send(db, JSON.parse(r.json), {title:'Aronastan', body:'Reminders work on this device.', url:'/', tag:'test'}, subject(env))));
      return reply(200, {sent:sent.filter(x => x.value === true).length});
    }
  }
  return reply(404);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    try { return await api(request, env, url, ctx); }
    catch (e) {
      if (e?.status) return reply(e.status, e.until ? {until:e.until} : {});
      if (e?.name === 'TimeoutError') return reply(504);
      console.error('api', url.pathname, e?.message);
      return reply(500);
    }
  },
  async scheduled(event, env, ctx) {
    if (!env.DB) return;
    ctx.waitUntil(open(env.DB).then(() => Promise.allSettled([deliver(env.DB, env), nudge(env.DB, env).catch(e => console.error('mind', e?.message)), everyMinute(env, env.DB).catch(e => console.error('video', e?.message)), hasModel(env) && !(new Date(event?.scheduledTime || 0).getUTCMinutes() % 5) ? carryOn(env).catch(e => console.error('lecture', e?.message)) : null])));
  }
};
