// Documents de Aronai : enregistrement par morceaux, recherche, et accès limité à leur propriétaire.
import Core from '../core.js';
import {span} from './read.mjs';

const MAX_CHARS = 8e6, MAX_TOTAL = 4e7, MAX_DOCS = 300;
const KINDS = Core.docKinds.map(k => k[0]).concat('chapitre');
const s = (x, n) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const meta = b => ({name:s(b.name, 160), kind:KINDS.includes(b.kind) ? b.kind : 'autre', course:s(b.course, 120), note:s(b.note, 300)});

export async function listDocs(db, user) {
  // Un envoi interrompu depuis plus d'un jour est effacé.
  const old = new Date(Date.now() - 864e5).toISOString();
  const stale = (await db.prepare('SELECT id FROM docs WHERE user = ? AND ready = 0 AND created < ?').bind(user, old).all()).results;
  for (const d of stale) await dropDoc(db, user, d.id);
  return (await db.prepare("SELECT d.id, d.name, d.kind, d.course, d.note, d.chars, d.parts, d.created, COALESCE(r.state, '') AS state, COALESCE(r.total, 0) AS total, (SELECT COUNT(*) FROM notes n WHERE n.user = d.user AND n.doc = d.id AND n.done > 0) AS done FROM docs d LEFT JOIN reads r ON r.user = d.user AND r.doc = d.id WHERE d.user = ? AND d.ready = 1 ORDER BY d.created DESC").bind(user).all()).results;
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
  await db.batch(['DELETE FROM chunks WHERE user = ? AND doc = ?', 'DELETE FROM notes WHERE user = ? AND doc = ?', 'DELETE FROM reads WHERE user = ? AND doc = ?', 'DELETE FROM docs WHERE user = ? AND id = ?'].map(q => db.prepare(q).bind(user, id)));
}
export const readDoc = async (db, user, id, from, count = 40) => (await db.prepare('SELECT n, loc, body FROM chunks WHERE user = ? AND doc = ? AND n >= ? ORDER BY n LIMIT ?').bind(user, id, from, count).all()).results;

// Les chapitres importés dans Cours entrent aussi dans la bibliothèque, quelques-uns par appel.
export async function adoptChapters(db, user, chapters) {
  const have = new Set((await db.prepare("SELECT id FROM docs WHERE user = ? AND kind = 'chapitre' AND ready = 1").bind(user).all()).results.map(d => d.id));
  const todo = chapters.filter(c => c?.id && !have.has('ch-' + c.id)); let done = 0;
  for (const c of todo.slice(0, 4)) {
    const id = 'ch-' + s(c.id, 60), row = await db.prepare('SELECT body FROM texts WHERE user = ? AND chapter = ?').bind(user, s(c.id, 60)).first();
    if (!row) continue;
    if (await startDoc(db, user, id, {name:c.name || 'Lesson', kind:'chapitre', course:c.course}) !== 200) break;
    await addChunks(db, user, id, 0, JSON.stringify(Core.chunk([{n:'', text:row.body}], '')));
    if (await endDoc(db, user, id)) done++;
  }
  return {done, left:Math.max(0, todo.length - 4)};
}

const STOP = new Set(('les des une dans pour avec sur par que qui quoi est sont ces cette mes mon ton tes ses son leur leurs plus moins tout tous toute toutes comme mais donc car pas entre sans sous elle elles ils nous vous avoir etre fait faire dit dis moi peux peut veux explique expliquer donne donner parle resume resumer quel quelle quels quelles comment pourquoi quand combien cours document documents fichier selon noia stp svp merci bonjour the what how why where when does and for from with this that are was were can you your his her its our tell give show find help please aronai me my mine would could should will into about between than then also just like want need know think file files pdf paper papers page pages lesson topic thing things tomorrow today week explain about article articles demain aujourd hui semaine planning libre revision revisions definition definir notion exemple exemples signifie difference sais savoir').split(' '));
export function terms(question) {
  const words = Core.plain(String(question || '')).replace(/[^a-z0-9-]+/g, ' ').split(' ');
  const refs = [...new Set(words.filter(w => /\d/.test(w)).map(w => w.replace(/^[lrda](?=\d)/, '').replace(/^-+|-+$/g, '')).filter(w => /^\d+(-\d+)*$/.test(w) && (w.includes('-') || w.length > 1)))].slice(0, 4);
  const plainWords = [...new Set(words.join(' ').replace(/[^a-z]+/g, ' ').split(' ').filter(w => w.length > 2 && !STOP.has(w)).map(w => w.length > 4 ? w.replace(/(es|s|x|e)$/, '') : w))].slice(0, 12);
  return {refs, words:plainWords};
}
const quote = (w, star) => '"' + w.replace(/-/g, ' ') + '"' + (star ? '*' : '');
const flat = x => ' ' + Core.plain(x).replace(/[^a-z0-9]+/g, ' ');
const any = words => words.map(w => quote(w, true)).join(' OR ');
// more : mots proposés par l'IA (synonymes, termes du métier) ; prefer : documents visés par la question ; near : recherche par le sens.
export async function search(db, user, question, {course = '', more = [], prefer = [], limit = 6, budget = 5000, near = null} = {}) {
  const t = terms(question), extra = terms(more.join(' ')), also = extra.words.filter(w => !t.words.includes(w)).slice(0, 14);
  t.refs = [...new Set([...t.refs, ...extra.refs])].slice(0, 5);
  if (!t.refs.length && !t.words.length && !also.length) return [];
  // La recherche par le sens part en même temps que la recherche par mots.
  const meaning = near ? near([String(question).slice(0, 600), ...(more.length ? [question + ' ' + more.join(', ')] : [])]) : Promise.resolve([]);
  const DOTS = "(c.body LIKE '%.....%.....%')";
  const run = async (match, n) => (await db.prepare('SELECT c.doc, c.n, c.loc, c.body, d.name, d.kind, d.course, bm25(library) AS rank, ' + DOTS + ' AS dots FROM library JOIN chunks c ON c.id = library.rowid JOIN docs d ON d.user = c.user AND d.id = c.doc WHERE library MATCH ?1 AND c.user = ?2 AND d.ready = 1' + (course ? ' AND d.course = ?4' : '') + ' ORDER BY dots, rank LIMIT ?3').bind(match, user, n, ...(course ? [course] : [])).all()).results;
  const found = new Map(), q = Core.plain(question), whole = t.words.length + Math.min(4, also.length) * 0.5;
  const add = (rows, bonus) => rows.forEach(r => {
    const key = r.doc + ':' + r.n, body = flat(r.body), top = flat(r.body.split('\n').slice(0, 2).join(' ').slice(0, 160)), has = w => body.includes(' ' + w), hits = t.words.filter(has).length, others = also.filter(has).length;
    // Un passage doit partager plusieurs mots avec la question, ou l'article demandé.
    if (!bonus && hits + others < (t.words.length + also.length > 2 ? 2 : 1)) return;
    const named = Core.plain(r.name + ' ' + r.course).split(/[^a-z]+/).filter(w => w.length > 4 && q.includes(w)).length;
    const score = bonus + Math.min(1, (hits + others * 0.5) / Math.max(1, whole)) * 3 + (r.rank ? r.rank / (rows[0].rank || -1) * 1.2 : 0) + t.words.concat(also).filter(w => top.includes(' ' + w)).length * 0.35
      + named * 0.6 + (prefer.includes(r.doc) ? 1.5 : 0) - (r.dots ? 4 : 0);
    const old = found.get(key);
    if (!old) found.set(key, {...r, score}); else if (r.rank == null) old.score += bonus; else if (old.score < score) old.score = score;
  });
  if (t.refs.length) {
    const exact = t.refs.flatMap(w => ['article', 'section', 'chapter', 'figure', 'table'].map(k => '"' + k + ' ' + w.replace(/-/g, ' ') + '"')).join(' OR ');
    // « Article 41 » en tête de passage passe avant un simple renvoi à l'article 41.
    const opens = new RegExp('^\\s*(?:\\[)?(?:art(?:icle|\\.)|section|chapter|figure|table|algorithm)\\s*(?:' + t.refs.join('|') + ')(?![\\d-])', 'i'), rows = await run(exact, 12);
    add(rows.filter(r => opens.test(r.body)), 7); add(rows.filter(r => !opens.test(r.body)), 4);
    if (!found.size) add(await run(t.refs.filter(w => w.includes('-')).map(w => quote(w)).join(' OR ') || '"' + t.refs[0] + '"', 6), t.words.length ? 1 : 3);
  }
  if (t.words.length) add(await run(any(t.words), 30), 0);
  if (also.length) add(await run(any(also.concat(t.words)), 30), 0);
  const close = await meaning;
  if (close.length) {
    const rows = (await db.prepare('SELECT c.id, c.doc, c.n, c.loc, c.body, d.name, d.kind, d.course, ' + DOTS + ' AS dots FROM json_each(?1) j JOIN chunks c ON c.id = j.value JOIN docs d ON d.user = c.user AND d.id = c.doc WHERE c.user = ?2 AND d.ready = 1' + (course ? ' AND d.course = ?3' : '')).bind(JSON.stringify(close.map(x => x.id)), user, ...(course ? [course] : [])).all()).results;
    // Le plus proche vaut autant qu'un bon résultat par mots ; trouvé des deux façons, un passage passe devant.
    close.forEach((x, i) => { const r = rows.find(y => y.id === x.id); if (r) add([r], Math.max(0.4, 2.8 - i * 0.22)); });
  }
  const list = [...found.values()].sort((a, b) => b.score - a.score).slice(0, limit * 2);
  return widen(db, user, list, limit, budget);
}
const TITLED = /^\s*(?:art(?:icle|\.)|chapter|section|part|figure|table|theorem|algorithm|exercise|question|problem|chapitre|titre|exercice)\s/i;
// Un passage court (un article, une fin de page) est rendu avec ce qui l'entoure, pour garder le sens.
async function widen(db, user, list, limit, budget) {
  if (!list.length) return [];
  const ask = list.slice(0, 12), around = new Map();
  const rows = (await db.prepare('SELECT c.doc, c.n, c.loc, c.body FROM json_each(?2) j JOIN chunks c ON c.user = ?1 AND c.doc = json_extract(j.value, \'$[0]\') AND c.n BETWEEN json_extract(j.value, \'$[1]\') - 2 AND json_extract(j.value, \'$[1]\') + 3').bind(user, JSON.stringify(ask.map(r => [r.doc, r.n]))).all()).results;
  rows.forEach(r => around.set(r.doc + ':' + r.n, r));
  const used = new Set(), out = [];
  for (const r of ask) {
    if (out.length >= limit || used.has(r.doc + ':' + r.n)) continue;
    const at = n => { const k = r.doc + ':' + n, x = around.get(k); return x && !used.has(k) && !Core.isToc(x.body) ? x : null; };
    const cont = x => /^\[[^\]]{1,60}, continued\]/.test(x.body);
    let part = [r], size = r.body.length, lo = r.n, hi = r.n;
    if (!r.dots) {
      // La suite d'un même article d'abord, puis les voisins tant que l'ensemble reste court.
      while (cont(part[0]) && at(lo - 1) && size < 2600) { const x = at(--lo); part.unshift(x); size += x.body.length; }
      while (at(hi + 1) && cont(at(hi + 1)) && size < 2600) { const x = at(++hi); part.push(x); size += x.body.length; }
      for (let i = 0; i < 4 && size < 1100; i++) {
        const back = i === 1 && !TITLED.test(r.body), x = back ? at(lo - 1) : at(hi + 1); if (!x || size + x.body.length > 1700) continue;
        if (back) { lo--; part.unshift(x); } else { hi++; part.push(x); } size += x.body.length;
      }
    }
    if (out.length && size > budget) { if (r.body.length > budget) break; part = [r]; size = r.body.length; }
    part.forEach(x => used.add(r.doc + ':' + x.n)); budget -= size;
    out.push({...r, n:part[0].n, body:part.map((x, i) => i ? x.body.replace(/^\[[^\]]{1,60}, continued\] /, '') : x.body).join('\n'), loc:span(part[0].loc, part.at(-1).loc)});
    if (budget < 200) break;
  }
  return out;
}

const WHOLE = /\b(resum\w*|synthe\w*|de quoi (?:ca )?(?:parle|traite)|grandes? (?:lignes?|parties?|idees?)|plan d[ue]|structure|points? (?:cles?|importants?|essentiels?)|essentiel|contient|contenu|en entier|tout (?:le|ce) (?:document|code|cours|livre|fichier|texte|pdf)|qu est ce qu il y a|l as tu lu|as tu lu|tu as lu|overview|main (?:ideas?|points?|takeaways?)|key (?:ideas?|points?|takeaways?)|outline|tl ?dr|whole (?:document|file|paper|book)|have you read|did you read|summar\w*|what is .* about)\b/;
// Tout ce qu'il faut à Aronai pour répondre : petits documents en entier, bilan des grands, passages exacts, notes de lecture.
export async function gather(db, user, question, {want = null, library = [], budget = 11000, near = null} = {}) {
  const q = flat(question), out = [];
  const byName = library.filter(d => { const n = flat(d.name).trim(); return n.length > 2 && q.includes(' ' + n + ' '); });
  const picked = byName.length ? byName : (want?.docs || []).map(n => library[n - 1]).filter(Boolean);
  const whole = WHOLE.test(q) || !!want?.whole;
  const some = picked.length ? picked : /\b(?:this|the|my|that|last|latest) (?:document|file|pdf|paper|text|book|article|doc)\b/.test(q) || whole ? library.filter(d => d.kind !== 'chapitre').slice(0, 1) : [];
  const card = d => ({doc:d.id, name:d.name, kind:d.kind, course:d.course});
  for (const d of some.slice(0, 2)) {
    if (d.chars <= Math.min(8000, budget * 0.75)) {
      const body = (await db.prepare('SELECT body FROM chunks WHERE user = ? AND doc = ? ORDER BY n').bind(user, d.id).all()).results.map(r => r.body).join('\n');
      if (body) { out.push({...card(d), n:-1, loc:'full text', body}); budget -= body.length; }
    } else if (whole) {
      const r = await db.prepare('SELECT summary, data, state FROM reads WHERE user = ? AND doc = ?').bind(user, d.id).first();
      const parts = (await db.prepare("SELECT loc, title, body FROM notes WHERE user = ? AND doc = ? AND done = 1 AND body <> '' ORDER BY part").bind(user, d.id).all()).results;
      let outline = []; try { outline = JSON.parse(r?.data || '{}').outline || []; } catch {}
      let body = [r?.summary, ...outline.map(x => '- ' + x.title + (x.where ? ' (' + x.where + ')' : '') + ': ' + x.text)].filter(Boolean).join('\n');
      // Le reste de la place va aux notes de toutes les parties, à parts égales.
      const room = Math.max(0, Math.floor(budget * (want?.words?.length ? 0.55 : 0.85)) - body.length), each = Math.floor(room / Math.max(1, parts.length));
      if (parts.length && each > 50) body += '\n\nReading notes, part by part:\n' + parts.map(p => ('[' + p.loc + '] ' + p.title + (each > 170 ? '\n' + p.body : '')).slice(0, each)).join('\n');
      if (body) { out.push({...card(d), n:-1, loc:'reading summary', body}); budget -= body.length; }
    }
  }
  const full = new Set(out.filter(x => x.loc === 'full text').map(x => x.doc));
  if (budget > 700 && !(whole && !want?.words?.length && out.length)) {
    const more = [...(want?.words || []), ...(want?.articles || []).map(a => 'section ' + a)];
    const hits = (await search(db, user, question, {more, prefer:some.map(d => d.id), limit:7, budget:Math.floor(budget * 0.72), near})).filter(h => !full.has(h.doc));
    hits.forEach(h => { out.push(h); budget -= h.body.length; });
    // Les notes retrouvent aussi un passage dont les mots diffèrent de ceux de la question.
    const t = terms(question), words = [...new Set([...t.words, ...terms(more.join(' ')).words])].slice(0, 20);
    if (words.length && budget > 500) {
      const rows = (await db.prepare('SELECT n.doc, n.part, n.loc, n.title, n.body, n.words, d.name, d.kind, d.course FROM notebook JOIN notes n ON n.id = notebook.rowid JOIN docs d ON d.user = n.user AND d.id = n.doc WHERE notebook MATCH ? AND n.user = ? ORDER BY bm25(notebook, 4.0, 1.0, 2.0) LIMIT 6').bind(any(words), user).all()).results;
      for (const r of rows) {
        const text = flat(r.body), key = flat(r.title + ' ' + r.words), worth = w => (text.includes(' ' + w) ? 1 : 0) + (key.includes(' ' + w) ? 2 : 0);
        if (budget < 500 || full.has(r.doc) || words.reduce((t, w) => t + worth(w), 0) < 2) continue;
        // Les points qui parlent du sujet d'abord, dans l'ordre du document.
        const lines = r.body.split('\n'), on = lines.filter(l => words.some(w => flat(l).includes(' ' + w))), body = (on.length > 2 ? on : lines).join('\n').slice(0, Math.min(1500, budget));
        out.push({doc:r.doc, name:r.name, kind:r.kind, course:r.course, n:-1, loc:(r.loc ? r.loc + ', ' : '') + 'reading notes', body:r.title + '\n' + body}); budget -= body.length;
      }
    }
  }
  return out;
}

// What Aronai knows of whole files: the full text when short, else its report and its notes on every part.
// Parts not read yet are replaced by the first line of their passages.
export async function skim(db, user, ids, size = 4200) {
  const out = [], some = ids.slice(0, 3); size = Math.floor(size / Math.max(1, some.length));
  for (const id of some) {
    const d = await db.prepare('SELECT d.id, d.name, d.kind, d.course, d.chars, r.summary, r.data FROM docs d LEFT JOIN reads r ON r.user = d.user AND r.doc = d.id WHERE d.user = ? AND d.id = ? AND d.ready = 1').bind(user, String(id).slice(0, 64)).first(); if (!d) continue;
    const rows = (await db.prepare('SELECT n, loc, body FROM chunks WHERE user = ? AND doc = ? ORDER BY n').bind(user, d.id).all()).results; if (!rows.length) continue;
    let body = '', last = null; for (const r of rows) { body += (body ? '\n' : '') + (r.loc && r.loc !== last ? '(' + r.loc + ') ' : '') + r.body; last = r.loc; }
    if (body.length > size) {
      let outline = []; try { outline = JSON.parse(d.data || '{}').outline || []; } catch {}
      const parts = (await db.prepare("SELECT first, last, loc, title, body, done FROM notes WHERE user = ? AND doc = ? ORDER BY part").bind(user, d.id).all()).results, read = parts.filter(p => p.done === 1 && p.body);
      const head = [d.summary || rows[0].body.slice(0, 700), ...outline.map(x => '- ' + x.title + (x.where ? ' (' + x.where + ')' : '') + ': ' + x.text)].filter(Boolean).join('\n').slice(0, Math.floor(size * 0.6));
      const room = size - head.length - 40, list = read.length ? parts : [], each = Math.max(90, Math.floor(room / Math.max(1, list.length)));
      // Unread passages share the room: as much of each as fits, never fewer than the first words of evenly spread ones.
      const spread = (all, space) => { const real = all.filter(r => !Core.isToc(r.body)), step = Math.max(1, Math.ceil(real.length * 110 / Math.max(110, space))), use = real.filter((r, i) => i % step === 0), share = Math.max(80, Math.floor(space / Math.max(1, use.length)) - 12); return use.map(r => (r.loc ? '(' + r.loc + ') ' : '') + r.body.replace(/\s+/g, ' ').slice(0, share)).join('\n'); };
      const tail = list.length ? list.map(p => { if (p.done !== 1 || !p.body) return ('[' + (p.loc || '') + ']\n' + spread(rows.filter(r => r.n >= p.first && r.n <= p.last), each - 40)).slice(0, each); const n = p.body.split('\n').length, cut = Math.max(50, Math.floor((each - 40) / n)); return ('[' + (p.loc || '') + '] ' + (p.title || '') + '\n' + (p.body.length < each - 40 ? p.body : p.body.split('\n').map(l => l.slice(0, cut)).join('\n'))).slice(0, each); }).join('\n') : spread(rows, room);
      body = head + '\n\nPart by part, in order:\n' + tail;
    }
    out.push({doc:d.id, name:d.name, kind:d.kind, course:d.course, n:-1, loc:'overview', body:body.slice(0, size)});
  }
  return out;
}
// "Attention paper, p. 3–5": the exact pages a lesson of the plan comes from.
export async function pagesOf(db, user, course, from, budget = 9000, cap = budget) {
  if (!from) return [];
  const docs = (await db.prepare('SELECT id, name, kind, course, chars FROM docs WHERE user = ? AND course = ? AND ready = 1 AND kind <> ?').bind(user, course, 'chapitre').all()).results, q = flat(from), out = [];
  const named = docs.filter(d => q.includes(flat(d.name).trimEnd() + ' ') || q.trim() === flat(d.name).trim()), list = named.length ? named : docs.length === 1 ? docs : [];
  for (const d of list.slice(0, 2)) {
    let rest = from.toLowerCase().split(d.name.toLowerCase()).pop(); const wanted = new Set();
    for (const m of rest.matchAll(/(\d{1,4})(?:\s*(?:[-–]|to)\s*(\d{1,4}))?/g)) for (let a = +m[1], b = Math.min(+(m[2] || m[1]), a + 40); a <= b; a++) wanted.add(a);
    const rows = (await db.prepare('SELECT n, loc, body FROM chunks WHERE user = ? AND doc = ? ORDER BY n').bind(user, d.id).all()).results, hit = rows.filter(r => { const n = /(\d+)\s*$/.exec(r.loc || ''); return n && wanted.has(+n[1]); });
    const use = hit.length ? hit : d.chars <= budget ? rows : []; if (!use.length) continue;
    const body = use.map(r => r.body.replace(/^\[[^\]]{1,60}, continued\] /, '')).join('\n').slice(0, Math.floor(cap / Math.min(2, list.length)));
    out.push({doc:d.id, name:d.name, kind:d.kind, course:d.course, n:use[0].n, loc:span(use[0].loc, use.at(-1).loc), body});
  }
  return out;
}
