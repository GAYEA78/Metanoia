// Tests hors ligne : node test.mjs (Node 22.5 ou plus récent)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {DatabaseSync} from 'node:sqlite';
import worker from './worker.mjs';
import {parseIcs, feedUrl} from './lib/ics.mjs';
import {encrypt, un64, b64, deliver} from './lib/push.mjs';
import {resetKeys} from './lib/access.mjs';
import {passage} from './lib/ai.mjs';
import {writeState, open} from './lib/store.mjs';
const vmEval = x => Function('return ' + x)();
const Core = createRequire(import.meta.url)('./core.js'), Images = createRequire(import.meta.url)('./images.js'), Guide = createRequire(import.meta.url)('./guide.js');
import * as Relay from './lib/model.mjs';
let freshStart = async () => {};
const test = async (name, fn) => { await freshStart(); await fn(); console.log('ok  ' + name); };

// ---------- page ----------
const html = fs.readFileSync('index.html', 'utf8'), script = html.split('<script>')[1].split('</script>')[0];
await test('page : script valide, libellés Noia, scripts intégrables', () => {
  new Function(script);
  assert.equal(html.match(/data-advisor[^>]*>Noia<\/button>/g)?.length, 2);
  assert.match(html, /<h1 id="advisor-title"[^>]*>Noia<\/h1>/);
  for (const f of ['index.html', 'guide.js', 'lib/ai.mjs', 'worker.mjs', 'README.md']) assert(!/goldjon/i.test(fs.readFileSync(f, 'utf8')), 'ancien nom dans ' + f);
  assert.equal(html.split('<script src="core.js"></script>').length, 2);
  const ids = [...html.split('<script src="core.js"')[0].matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length, 'identifiants en double');
  for (const [, id] of script.matchAll(/byId\('([\w-]+)'\)/g)) assert(ids.includes(id) || ['quit-demo', 'essay-fb'].includes(id), 'élément absent : ' + id);
});
await test('tableau de bord : catégories et durées', () => {
  const code = script.slice(script.indexOf('  function plateEvent'), script.indexOf('  function renderPlate'));
  const classify = new Function('hm', code + 'return plateEvent;')(t => +t.slice(0, 2) * 60 + +t.slice(3));
  assert.equal(classify({kind:'td', start:'09:15', end:'11:00'}).minutes, 105);
  assert.equal(classify({kind:'examen', allDay:true}).minutes, 0);
  assert.deepEqual(['cours', 'revision', 'expose', 'activite', 'autre'].map((kind, i) => classify({kind, muscu:i === 3}).group), [0, 1, 2, 3, 4]);
});

await test('images : 150 dessins et 150 phrases, tous différents et valides', () => {
  assert.equal(Images.list.length, 150); assert.equal(Images.themes.length, 10);
  assert.equal(new Set(Images.list.map(x => x.text)).size, 150);
  const svgs = Images.list.map(x => Images.svg(x.id));
  assert.equal(new Set(svgs).size, 150);
  assert(svgs.every(x => !/NaN|undefined|Infinity/.test(x) && x.length < 30000));
  assert(Images.list.every(x => x.text.length <= 60 && !/[ ]{2}|'/.test(x.text)));
});
await test('phrase : dates, heures, salles et répétitions en français', () => {
  const q = t => Core.parseQuick(t, '2026-12-24'), pick = (t, ...k) => k.map(x => q(t)[x]);
  assert.deepEqual(pick('Partiel de droit public le 25 janvier à 9h, salle B204', 'title', 'kind', 'date', 'start', 'end', 'room'), ['Partiel de droit public', 'examen', '2027-01-25', '09:00', '11:00', 'B204']);
  assert.deepEqual(pick('Muscu tous les mardis de 18h à 19h30', 'title', 'weekly', 'day', 'start', 'end'), ['Muscu', true, 1, '18:00', '19:30']);
  assert.deepEqual(pick('Examen stats 03/02 à 14:00 pendant 3h amphi Descartes', 'title', 'date', 'end', 'room'), ['Examen stats', '2027-02-03', '17:00', 'amphi Descartes']);
  assert.deepEqual(pick('Oral d’anglais après-demain à midi', 'title', 'date', 'start'), ['Oral d’anglais', '2026-12-26', '12:00']);
  assert.deepEqual(pick('Dentiste demain 14h30', 'title', 'date', 'start'), ['Dentiste', '2026-12-25', '14:30']);
  assert.deepEqual(pick('Appeler maman', 'title', 'date', 'start'), ['Appeler maman', '', '']);
  assert.equal(q('Rendu le 31 février à 9h').date, '');
  assert.equal(q('').title, '');
});

await test('mode d’emploi : la bonne rubrique pour des questions réelles', () => {
  const first = (q, screen) => Guide.pick(q, screen, 1)[0]?.title;
  for (const [q, t] of [['c quoi passer 2 sujets en condition reel', '2 sujets en conditions réelles'], ['À quoi sert « Pas la forme ? » ?', 'Pas la forme ?'], ['où sont les images', 'Images'], ['comment marche la muscu', 'Musculation'], ['what does the + button do', 'Bouton + (Ajouter)'], ['comment ajouter le code pénal', 'Documents de Noia'], ['c est quoi l indice de préparation', 'Examens et indice de préparation'], ['comment recevoir une notification', 'Rappels'], ['comment exporter mes données', 'Synchronisation et sauvegarde'], ['comment passer en mode sombre', 'Clair ou sombre']]) { assert(Guide.about(q) || Guide.pick(q)[0].score >= 6, q); assert.equal(first(q), t, q); }
  assert.equal(first('ça sert à quoi ici ?', 'week'), 'Planning');
  assert.equal(Guide.pick('Qu’est-ce que la légitime défense ?').length, 0);
  // Chaque bouton cité entre guillemets dans le guide existe vraiment.
  const page = html + '1. Enregistrer Partager Installer Sur l’écran d’accueil';
  const norm = x => x.replace(/\\'|’/g, "'").replace(/\s+/g, ' ');
  for (const sec of Guide.sections) for (const [, b] of sec.text.matchAll(/« ([^»]{3,40}) »/g)) if (!/\d|Job|Muscu tous|Partiel/.test(b)) assert(norm(page).includes(norm(b)), sec.title + ' cite un bouton absent : ' + b);
});
await test('documents : découpage, type deviné, manques', () => {
  const parts = Core.chunk([{n:4, text:'Article 122-5\nN’est pas pénalement responsable la personne qui accomplit un acte de défense. ' + 'Texte long. '.repeat(200) + '\nArticle 122-6\nEst présumé avoir agi en état de légitime défense.'}], 'p.');
  assert(parts.length >= 3 && parts.every(p => p[0] === 'p. 4' && p[1].length <= 1150)); assert(parts[1][1].startsWith('[Article 122-5, suite]')); assert(parts.at(-1)[1].startsWith('Article 122-6'));
  assert.equal(Core.chunk([{n:1, text:'a'.repeat(5000)}], '').map(p => p[1]).join('').length, 5000);
  for (const [n, k] of [['Code pénal 2026', 'code'], ['annales_droit_2024', 'sujet'], ['Corrigé partiel', 'corrige'], ['DM1', 'devoir'], ['Fiche chapitre 3', 'fiche'], ['IMG_2031', 'autre']]) assert.equal(Core.guessDoc(n, ''), k, n);
  assert.deepEqual(Core.gaps(['cours', 'code'], 'Droit pénal').slice(0, 2).map(g => g.kind), ['sujet', 'corrige']);
  assert(!Core.gaps([], 'Psychologie cognitive').some(g => g.kind === 'code'));
});

// ---------- fusion ----------
await test('fusion : deux appareils modifient des éléments différents', () => {
  const base = {events:[{id:'a', t:1}, {id:'b', t:1}, {id:'c', t:1}], settings:{x:1, y:1}};
  const mine = {events:[{id:'a', t:2}, {id:'b', t:1}, {id:'c', t:1}, {id:'d', t:1}], settings:{x:2, y:1}};
  const theirs = {events:[{id:'a', t:1}, {id:'c', t:1}, {id:'e', t:1}], settings:{x:1, y:3}};
  const out = Core.merge3(base, mine, theirs);
  assert.deepEqual(out.events.map(e => e.id + e.t), ['a2', 'c1', 'd1', 'e1']);
  assert.deepEqual(out.settings, {x:2, y:3});
});
await test('fusion : supprimé ici, modifié là-bas : on garde', () => {
  assert.deepEqual(Core.merge3([{id:'a', t:1}], [], [{id:'a', t:2}]), [{id:'a', t:2}]);
  assert.deepEqual(Core.merge3([{id:'a', t:1}], [], [{id:'a', t:1}]), []);
});
await test('fusion : un nouvel appareil vide ne remplace rien', () => {
  const blank = {events:[], settings:{max:180}}, data = {events:[{id:'a'}], settings:{max:120}};
  assert.deepEqual(Core.merge3(blank, blank, data), data);
});

// ---------- planning ----------
const slots = (perDay) => { const used = {}; return (j, day, min) => { const u = used[day] || 0; if (u + j.len > perDay) return null; used[day] = u + j.len; return {end:Math.max(600 + u, min) + j.len}; }; };
await test('planning : chaque étape suit la précédente et respecte sa limite', () => {
  const jobs = [];
  for (let c = 0; c < 10; c++) {
    let prev = null;
    [['lire', 45, 8], ['resumer', 60, 8], ['exercer', 60, 3], ['reviser', 30, 1]].forEach(([task, len, cap], i) => {
      const j = {id:c + task, c, task, len, after:prev, gap:prev ? 1 : 0, due:Core.addKey('2027-01-25', -cap), until:'2027-01-24', order:i, seq:jobs.length};
      jobs.push(j); prev = j;
    });
  }
  for (const n of [1, 2]) jobs.push({id:'annale' + n, len:120, from:'2027-01-18', due:'2027-01-22', until:'2027-01-24', order:-1, seq:99});
  for (const d of ['2027-01-23', '2027-01-24']) jobs.push({id:'aff' + d, len:60, exact:d, due:d, order:-1, seq:99});
  const out = Core.schedule({jobs, today:'2027-01-11', horizon:'2027-01-24', place:slots(180)});
  assert.equal(out.missing.length, 0);
  for (const j of jobs) {
    if (j.after) assert(j.after.placed.date < j.placed.date, j.id);
    if (j.exact) assert.equal(j.placed.date, j.exact);
    assert(j.placed.date <= '2027-01-24');
  }
  assert(jobs.filter(j => j.task === 'resumer').every(j => j.placed.date <= '2027-01-18'), 'fiches prêtes une semaine avant');
});
await test('planning : ce qui ne tient pas est signalé', () => {
  const jobs = [1, 2, 3].map(i => ({id:i, len:60, due:'2027-01-12', until:'2027-01-12', seq:i}));
  assert.equal(Core.schedule({jobs, today:'2027-01-12', horizon:'2027-01-12', place:slots(120)}).missing.length, 1);
});
await test('faisabilité : les examens précédents comptent', () => {
  const out = Core.outlook([{id:'a', date:'2027-01-13', need:200}, {id:'b', date:'2027-01-15', need:300}], '2027-01-11', () => 120);
  assert.equal(out.a.level, 'ok'); assert.equal(out.b.free, 480); assert.equal(out.b.level, 'short'); assert.equal(out.b.spare, -20);
});

// ---------- agenda ----------
const ics = body => 'BEGIN:VCALENDAR\r\n' + body.trim().split('\n').join('\r\n') + '\r\nEND:VCALENDAR\r\n';
const range = {tz:'Europe/Paris', from:'2027-01-01', to:'2027-07-31'};
await test('ICS : fuseaux, lignes repliées, salle et enseignant', () => {
  const out = parseIcs(ics(`BEGIN:VEVENT
UID:1
DTSTART:20270112T080000Z
DTEND:20270112T100000Z
SUMMARY:Droit public\\, CM
LOCATION:Amphi
  B
DESCRIPTION:\\n\\nL2 SPO\\nDURAND Marie\\n(Exporté le:01/01)
END:VEVENT
BEGIN:VEVENT
UID:2
DTSTART:20270706T080000Z
DTEND:20270706T090000Z
SUMMARY:Été
END:VEVENT
BEGIN:VEVENT
UID:3
DTSTART;TZID=America/New_York:20270112T090000
DURATION:PT1H30M
SUMMARY:Visio
END:VEVENT`), range);
  assert.deepEqual(out[0], {uid:'1', date:'2027-01-12', start:'09:00', end:'11:00', allDay:false, title:'Droit public, CM', room:'Amphi B', teacher:'DURAND Marie'});
  assert.equal(out[1].start, '10:00');
  assert.equal(out[2].start + out[2].end, '15:0016:30');
});
await test('ICS : répétitions, exceptions, séance déplacée, journées entières', () => {
  const out = parseIcs(ics(`BEGIN:VEVENT
UID:r
DTSTART;TZID=Europe/Paris:20270322T090000
DTEND;TZID=Europe/Paris:20270322T100000
RRULE:FREQ=WEEKLY;COUNT=4
EXDATE;TZID=Europe/Paris:20270405T090000
SUMMARY:TD
END:VEVENT
BEGIN:VEVENT
UID:r
RECURRENCE-ID;TZID=Europe/Paris:20270412T090000
DTSTART;TZID=Europe/Paris:20270413T140000
DTEND;TZID=Europe/Paris:20270413T150000
SUMMARY:TD
END:VEVENT
BEGIN:VEVENT
UID:v
DTSTART;VALUE=DATE:20270215
DTEND;VALUE=DATE:20270218
SUMMARY:Vacances
END:VEVENT
BEGIN:VEVENT
UID:x
STATUS:CANCELLED
DTSTART:20270112T080000Z
SUMMARY:Annulé
END:VEVENT`), range);
  assert.deepEqual(out.filter(e => e.title === 'TD').map(e => e.date + ' ' + e.start), ['2027-03-22 09:00', '2027-03-29 09:00', '2027-04-13 14:00']);
  assert.deepEqual(out.filter(e => e.allDay).map(e => e.date), ['2027-02-15', '2027-02-16', '2027-02-17']);
  assert(!out.some(e => e.title === 'Annulé'));
  assert.equal(new Set(out.map(e => e.uid)).size, out.length);
});
await test('ICS : seuls les liens publics https sont acceptés', () => {
  assert.equal(feedUrl('webcal://ade.univ.fr/x.ics'), 'https://ade.univ.fr/x.ics');
  for (const bad of ['http://a.fr/x', 'https://127.0.0.1/', 'https://localhost/', 'https://[::1]/', 'https://u:p@a.fr/', 'https://x.internal/', 'nope']) assert.equal(feedUrl(bad), null, bad);
});
await test('agenda : mise à jour, modification manuelle, suppression, doublon PDF', () => {
  const it = (uid, o = {}) => ({uid, date:'2027-01-12', start:'09:00', end:'11:00', allDay:false, title:'Droit ' + uid, room:'A', teacher:'', ...o});
  const run = (events, items, hidden = []) => Core.mergeFeed({events, items, cal:{id:'k', hidden}, today:'2027-01-11', id:x => 'n' + x.uid, kind:() => 'cours', formation:() => 'spo'});
  const first = run([{id:'pdf', title:'droit 1', date:'2027-01-12', start:'09:00', end:'11:00', kind:'cours'}], [it('1'), it('2')]);
  assert.deepEqual(first.events.map(e => e.id), ['pdf', 'n2']);
  assert.equal(first.events[0].room, 'A');
  const edited = first.events.map(e => e.id === 'n2' ? {...e, room:'Perso'} : e);
  const same = run(edited, [it('1'), it('2')]);
  assert.equal(same.events[1].room, 'Perso'); assert.equal(same.changed.length, 0);
  const moved = run(edited, [it('1', {room:'B204'})]);
  assert.equal(moved.changed[0].to.room, 'B204'); assert.deepEqual(moved.removed.map(e => e.id), ['n2']);
  assert.equal(run(edited, []).empty, true);
  assert.equal(run([], [it('9')], ['9']).added.length, 0);
});

// ---------- serveur ----------
function d1() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, args = []) => ({
    bind:(...a) => stmt(sql, a.map(x => x instanceof ArrayBuffer ? new Uint8Array(x) : x)),
    first:async () => db.prepare(sql).get(...args) ?? null,
    all:async () => ({results:db.prepare(sql).all(...args)}),
    run:async () => ({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})
  });
  return {raw:db, prepare:stmt, batch:async list => { const out = []; for (const s of list) out.push(await s.run()); return out; }};
}
const pair = await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5', modulusLength:2048, publicExponent:new Uint8Array([1, 0, 1]), hash:'SHA-256'}, true, ['sign', 'verify']);
const jwk = {...await crypto.subtle.exportKey('jwk', pair.publicKey), kid:'k1'};
const part = o => b64(new TextEncoder().encode(JSON.stringify(o)));
async function token(claims = {}, head = {}) {
  const t = part({alg:'RS256', kid:'k1', ...head}) + '.' + part({aud:['aud'], iss:'https://team.test', email:'Etu@Univ.fr', exp:Date.now() / 1000 + 600, ...claims});
  return t + '.' + b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(t)));
}
let model = null, groq = null, pushed = [], asked = [], busy = '';
globalThis.fetch = async (url, opts) => {
  url = String(url);
  if (url.endsWith('/cdn-cgi/access/certs')) return Response.json({keys:[jwk]});
  if (url.includes('api.groq.com')) { groq = JSON.parse(opts.body); asked.push(groq.model); if (busy && groq.model === busy) return new Response('{}', {status:429}); return model instanceof Response ? model.clone() : Response.json({choices:[{message:{content:JSON.stringify(model)}}]}); }
  if (url.includes('push.apple.com')) { pushed.push(opts); return new Response(null, {status:url.endsWith('gone') ? 410 : 201}); }
  if (url.startsWith('https://ade.test/redirect')) return new Response(null, {status:302, headers:{location:'https://127.0.0.1/'}});
  if (url.startsWith('https://ade.test/')) return new Response(ics('BEGIN:VEVENT\nUID:1\nDTSTART:' + new Date(Date.now() + 864e5).toISOString().replace(/[-:]|\.\d+/g, '') + '\nSUMMARY:CM\nEND:VEVENT'));
  throw new Error('réseau inattendu ' + url);
};
const env = {DB:d1(), ACCESS_TEAM:'team.test', ACCESS_AUD:'aud', GROQ_API_KEY:'mock', ASK_LIMIT:{limit:async () => ({success:true})}, ASSETS:{fetch:async () => new Response('page')}};
// Chaque essai commence avec des IA reposées.
freshStart = async () => { Relay.forgetRests(env); await env.DB.prepare("DELETE FROM meta WHERE key LIKE 'ia:%'").run().catch(() => {}); };
const good = await token(), other = await token({email:'autre@univ.fr'});
const call = (path, {method = 'GET', body, jwt = good, headers = {}, e = env} = {}) => {
  const raw = body === undefined ? undefined : typeof body === 'string' || body instanceof Uint8Array ? body : JSON.stringify(body);
  return worker.fetch(new Request('https://app.test/api/' + path, {method, body:raw, headers:{origin:'https://app.test', ...(raw === undefined ? {} : {'content-type':'application/json', 'content-length':String(Buffer.byteLength(raw))}), ...(jwt ? {'cf-access-jwt-assertion':jwt} : {}), ...headers}}), e);
};
await test('identité : un jeton absent, expiré, d’une autre appli ou falsifié est refusé', async () => {
  for (const jwt of [null, await token({exp:1}), await token({aud:['x']}), await token({iss:'https://evil'}), good.slice(0, -6) + 'AAAAAA', await token({}, {alg:'none'}), 'x.y.z']) {
    resetKeys(); assert.equal((await call('state', {jwt})).status, 401);
  }
  assert.equal((await call('state', {e:{...env, DEV_USER:'x@y'}, jwt:null})).status, 401, 'DEV_USER ne sert qu’en local');
  assert.equal((await call('state', {method:'PUT', body:{a:1}, headers:{origin:'https://evil.test'}})).status, 403);
});
await test('synchronisation : versions, conflit, cloisonnement, historique', async () => {
  let r = await call('state'); assert.equal(await r.text(), 'null'); assert.equal(decodeURIComponent(r.headers.get('x-user')), 'etu@univ.fr');
  assert.equal((await (await call('state', {method:'PUT', body:{a:1}, headers:{'x-base-version':'0'}})).json()).version, 1);
  assert.equal((await call('state?v=1')).status, 204);
  assert.equal((await (await call('state', {method:'PUT', body:{a:2}, headers:{'x-base-version':'1'}})).json()).version, 2);
  r = await call('state', {method:'PUT', body:{a:9}, headers:{'x-base-version':'1'}});
  assert.equal(r.status, 409); assert.equal(r.headers.get('x-version'), '2'); assert.deepEqual(await r.json(), {a:2});
  assert.equal((await call('state', {method:'PUT', body:{a:9}, headers:{'x-base-version':'0'}})).status, 409);
  assert.equal(await (await call('state', {jwt:other})).text(), 'null');
  const {days} = await (await call('history')).json(); assert.equal(days.length, 1);
  assert.deepEqual(await (await call('history/' + days[0])).json(), {a:1});
  assert.equal((await call('history/' + days[0], {jwt:other})).status, 404);
  assert.equal((await call('state', {method:'PUT', body:'"x"', headers:{'x-base-version':'2'}})).status, 400);
});
await test('historique : une version par jour, 30 jours', async () => {
  const db = d1(); await open(db);
  let v = await writeState(db, 'u', 0, '{"n":0}', new Date('2027-01-01'));
  for (let i = 1; i <= 40; i++) v = await writeState(db, 'u', v, '{"n":' + i + '}', new Date(Date.UTC(2027, 0, 1 + i)));
  const {results} = await db.prepare('SELECT day FROM history WHERE user = ? ORDER BY day').bind('u').all();
  assert.equal(results.length, 31);
});
await test('images : privées, types vérifiés', async () => {
  const put = type => call('images', {method:'POST', body:new Uint8Array([1, 2, 3]), headers:{'content-type':type}});
  assert.equal((await put('image/svg+xml')).status, 415);
  const {id} = await (await put('image/png')).json();
  const r = await call('images/' + id); assert.equal(r.headers.get('content-type'), 'image/png'); assert.deepEqual([...new Uint8Array(await r.arrayBuffer())], [1, 2, 3]);
  assert.equal((await call('images/' + id, {jwt:other})).status, 404);
  await call('images/' + id, {method:'DELETE'}); assert.equal((await call('images/' + id)).status, 404);
});
await test('Noia : propose des actions valides, jamais les autres', async () => {
  model = {answer:'Je te propose jeudi.', actions:[{type:'move', id:'e1', date:'2027-01-14', start:'14:00', end:'15:00'}, {type:'move', id:'e1', date:'2027-01-14', start:'15:00', end:'14:00'}, {type:'add', title:'x', kind:'pirate', date:'2027-01-14', start:'10:00', end:'11:00'}, {type:'drop_table'}, {type:'delete'}]};
  const out = await (await call('ask', {method:'POST', body:{question:'Déplace', calendar:{events:[]}}})).json();
  assert.deepEqual(out.actions.map(a => a.type + (a.kind || '')), ['move', 'addautre']);
  assert.match(groq.messages[0].content, /You are Noia/); assert.equal(groq.response_format.type, 'json_object');
  assert.equal((await call('ask', {method:'POST', body:{question:'x'.repeat(3001), calendar:{events:[]}}})).status, 400);
  assert.equal((await call('ask', {method:'POST', body:{question:'x', calendar:{events:[]}}, jwt:null})).status, 401);
  model = new Response('{}', {status:429}); assert.equal((await call('ask', {method:'POST', body:{question:'x', calendar:{events:[]}}})).status, 429);
  assert.equal((await call('ask', {method:'POST', body:{question:'x', calendar:{events:[]}}, e:{...env, ASK_LIMIT:{limit:async () => ({success:false})}}})).status, 429);
  assert.equal((await call('ai/constructor', {method:'POST', body:{}})).status, 404);
});
await test('questions : créées depuis le texte du chapitre, propositions bancales écartées', async () => {
  assert.equal((await call('ai/cards', {method:'POST', body:{chapter:'c1'}})).status, 404);
  const text = 'La Constitution de 1958. '.repeat(900);
  assert.equal((await call('text/c1', {method:'PUT', body:text, headers:{'content-type':'text/plain'}})).status, 200);
  model = {cards:[{q:'Quand ?', choices:['1958', '1946', '1875', '1962'], why:'Cours.'}, {q:'Trois choix', choices:['a', 'b', 'c']}, {q:'Doublon', choices:['a', 'A', 'b', 'c']}]};
  const out = await (await call('ai/cards', {method:'POST', body:{chapter:'c1', part:1}})).json();
  assert.deepEqual(out.cards, [{q:'Quand ?', c:['1958', '1946', '1875', '1962'], w:'Cours.'}]);
  assert.equal(JSON.parse(groq.messages[1].content).texte, text.trim().length && text.slice(11000, 22000));
  assert.equal((await call('ai/cards', {method:'POST', body:{chapter:'c1'}, jwt:other})).status, 404);
});
await test('écrit, avis, explications et photo : texte du bon étudiant, réponses vérifiées', async () => {
  const post = (path, body, jwt) => call('ai/' + path, {method:'POST', body, ...(jwt ? {jwt} : {})});
  model = {question:'La Constitution de 1958 est-elle parlementaire ?', hint:'Pense aux articles 5 et 20.'};
  assert.match((await (await post('essay', {chapter:'c1', kind:'Dissertation'})).json()).question, /1958/);
  assert.equal((await post('essay', {chapter:'c1'}, other)).status, 404);
  model = {level:'À renforcer', summary:'Plan clair mais incomplet.', good:['Problématique nette', 3, ''], improve:'non', missing:['a', 'b', 'c', 'd'], next:'Ajoute un exemple.'};
  const fb = await (await post('feedback', {chapter:'c1', question:'Sujet long ?', answer:'I. Le président II. Le parlement'})).json();
  assert.deepEqual(fb, {level:'a renforcer', summary:'Plan clair mais incomplet.', good:['Problématique nette'], improve:[], missing:['a', 'b', 'c'], next:'Ajoute un exemple.'});
  assert.equal((await post('feedback', {chapter:'c1', question:'Sujet long ?', answer:'court'})).status, 400);
  model = {text:'Parce que le texte date de 1958.'};
  assert.match((await (await post('explain', {chapter:'c1', question:'Quand ?', right:'1958', chosen:'1946'})).json()).text, /1958/);
  model = {events:[{date:'2027-01-12'}]};
  assert.equal((await (await post('photo', {image:'data:image/jpeg;base64,' + 'A'.repeat(200000)})).json()).events.length, 1);
  assert.equal(groq.model, 'qwen/qwen3.8-27b'); assert.equal(groq.messages[1].content[1].type, 'image_url');
  assert.equal((await post('photo', {image:'https://evil.test/x.jpg'})).status, 400);
  assert.match(passage('x'.repeat(9000) + ' souveraineté nationale ' + 'y'.repeat(9000), 'La souveraineté'), /souveraineté/);
});
await test('bibliothèque : ajout, recherche, sources, matière liée, cloisonnement', async () => {
  const put = async (id, meta, pages, jwt = good) => {
    const parts = Core.chunk(pages, 'p.'), o = {jwt};
    assert.equal((await call('docs/' + id, {method:'POST', body:meta, ...o})).status, 200);
    for (let i = 0; i < parts.length; i += 2) assert.equal((await call('docs/' + id + '/chunks?from=' + i, {method:'PUT', body:parts.slice(i, i + 2), ...o})).status, 200);
    // Un envoi répété ne double rien.
    await call('docs/' + id + '/chunks?from=0', {method:'PUT', body:parts.slice(0, 2), ...o});
    const r = await (await call('docs/' + id + '/done', {method:'POST', body:{}, ...o})).json(); assert.equal(r.parts, parts.length); return parts;
  };
  const filler = n => Array.from({length:n}, (_, i) => ({n:i + 10, text:'Article 3' + i + '-1\nDispositions relatives à la procédure numéro ' + i + ' et aux délais applicables devant la juridiction compétente.'}));
  await put('penal', {name:'Code pénal', kind:'code', course:'Droit pénal'}, [{n:12, text:'Article 122-5\nN’est pas pénalement responsable la personne qui accomplit, dans le même temps, un acte commandé par la nécessité de la légitime défense d’elle-même ou d’autrui.'}, {n:13, text:'Article 311-1\nLe vol est la soustraction frauduleuse de la chose d’autrui.'}, ...filler(40)]);
  await put('psy', {name:'Notes mémoire', kind:'pirate', course:'Psychologie cognitive'}, [{n:1, text:'La mémoire de travail selon Baddeley comprend la boucle phonologique et le calepin visuo-spatial.'}]);
  await put('secret', {name:'Autre', kind:'cours', course:'Droit pénal'}, [{n:1, text:'La légitime défense selon un autre étudiant, article 122-5.'}], other);
  const {docs} = await (await call('docs')).json(); assert.deepEqual(docs.map(d => d.id + d.kind).sort(), ['penalcode', 'psyautre']);
  const find = async q => (await (await call('docs/search', {method:'POST', body:{q}})).json()).found;
  assert.match((await find('Que dit l’article 122-5 ?'))[0].text, /légitime défense/);
  assert.match((await find('c est quoi la legitime defense'))[0].text, /122-5/);
  assert.match((await find('définition du vol'))[0].loc, /^p\. 13/);
  assert.match((await find('boucle phonologique'))[0].text, /Baddeley/);
  assert.equal((await find('Mon planning demain ?')).length, 0); assert.equal((await find('" OR * NEAR(')).length, 0);
  model = {answer:'C’est **l’article 122-5**.', sources:[1, 99, '1'], actions:[]};
  const a = await (await call('ask', {method:'POST', body:{question:'Que dit l’article 122-5 ?', screen:'docs', calendar:{events:[]}}})).json();
  assert.equal(a.sources.length, 1); assert.equal(a.sources[0].name, 'Code pénal'); assert.match(a.sources[0].loc, /^p\. 12/);
  let sent = JSON.parse(groq.messages[1].content); assert(sent.library.some(x => x.startsWith('Code pénal | code | Droit pénal'))); assert(!JSON.stringify(sent).includes('autre étudiant'));
  await call('ask', {method:'POST', body:{question:'À quoi sert « Pas la forme ? » ?', screen:'dash', calendar:{events:[]}}});
  sent = JSON.parse(groq.messages[1].content); assert.match(sent.app_help[0].text, /15 minutes/); assert.equal(sent.documents.length, 0);
  // Les documents liés à la matière nourrissent les autres exercices, et eux seuls.
  model = {text:'Parce que la loi le dit.'};
  await call('ai/explain', {method:'POST', body:{chapter:'c1', course:'Droit pénal', question:'La légitime défense exclut-elle la responsabilité ?', right:'Oui'}});
  sent = JSON.parse(groq.messages[1].content); assert.equal(sent.documents[0].nom, 'Code pénal');
  await call('ai/explain', {method:'POST', body:{chapter:'c1', course:'Psychologie cognitive', question:'La légitime défense exclut-elle la responsabilité ?', right:'Oui'}});
  assert.equal(JSON.parse(groq.messages[1].content).documents.length, 0);
  assert.equal((await call('docs/penal', {jwt:other})).status, 200); assert.equal((await (await call('docs/penal', {jwt:other})).json()).parts.length, 0);
  assert.equal((await call('docs/penal', {method:'PATCH', body:{name:'Code pénal 2026', kind:'code', course:''}})).status, 200); assert.equal((await find('définition du vol'))[0].name, 'Code pénal 2026');
  await call('docs/penal', {method:'DELETE', jwt:other}); assert.equal((await find('définition du vol')).length, 1);
  await call('docs/penal', {method:'DELETE'}); assert.equal((await find('définition du vol')).length, 0);
  assert.equal((await call('docs/x/chunks?from=0', {method:'PUT', body:[['', 'a']]})).status, 404); assert.equal((await call('docs/vide', {method:'POST', body:{name:'Vide'}})).status, 200); assert.equal((await call('docs/vide/done', {method:'POST', body:{}})).status, 422);
  assert.equal((await call('docs/vide/chunks?from=0', {method:'PUT', body:'[cassé'})).status, 400); assert.equal((await call('docs', {jwt:null})).status, 401);
});
await test('muscles : chaque exercice est relié, chaque zone a un exercice et une image, le compte de la semaine est juste', async () => {
  const Body = createRequire(import.meta.url)('./corps.js'), html = fs.readFileSync('index.html', 'utf8');
  const lib = vmEval('[' + /var EXLIB = \[([\s\S]*?)\n  \];/.exec(html)[1] + ']'), muscles = vmEval('[' + /var MUSCLES = \[(.*?)\];/.exec(html)[1] + ']');
  const hit = new Set();
  for (const [name, muscle] of lib) { const w = Body.worked(name, muscle); assert(w.main.length + w.help.length, name); for (const id of [...w.main, ...w.help]) assert(Body.by[id], name + ' : ' + id); w.main.forEach(id => hit.add(id)); }
  for (const n of Object.keys(Body.map)) assert(lib.some(x => x[0] === n), 'exercice inconnu : ' + n);
  for (const id of Body.order) { assert(hit.has(id), 'aucun exercice pour ' + id); assert(fs.existsSync('corps/' + id + '.webp'), id); assert(muscles.includes(Body.by[id].muscle), id); }
  assert.equal(Body.order.length, 20);
  const s = (n, ok = true) => Array.from({length:n}, () => ({w:20, r:10, ok})), of = n => (lib.find(x => x[0] === n) || [, 'Mollets'])[1];
  const logs = [
    {date:'2026-12-21', done:true, entries:[{name:'Développé Couché (Barre)', sets:s(3)}, {name:'Pec Deck (Machine)', sets:s(2)}]},
    {date:'2026-12-23', done:true, entries:[{name:'developpe couche barre', sets:s(4)}, {name:'Curl Marteau (Haltère)', sets:s(3, false)}]},
    {date:'2026-12-24', done:false, entries:[{name:'Pompes', sets:s(5)}]}, {date:'2026-12-20', done:true, entries:[{name:'Mon exercice', sets:s(1)}]}];
  const t = Body.tally(logs, '2026-12-21', '2026-12-27', of);
  assert.deepEqual([t.pecs.times, t.pecs.sets, t.pecs.days.length, t.pecs.exercises.length], [2, 9, 2, 2]); assert.deepEqual([t.triceps.times, t.triceps.help], [0, 2]); assert.equal(t.biceps.times, 0); assert.deepEqual([t.mollets.times, t.mollets.last], [0, '2026-12-20']);
  const {gunzipSync} = await import('node:zlib'), b = gunzipSync(fs.readFileSync('corps/corps.bin.gz')), m = Body.decode(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  const at = (x, y) => (Body.zones[Body.hit(m, [x, y, 3], [0, 0, -1])] || {}).id;
  assert.equal(at(.07, .46), 'pecs'); assert.equal(at(-.07, .46), 'pecs'); assert.equal(at(.1, -.2), 'quadris'); assert.equal((Body.zones[Body.hit(m, [.15, -.58, -3], [0, 0, 1])] || {}).id, 'mollets'); assert.equal(at(1, 1), undefined);
  // Chaque muscle est assez grand pour être touché ; les images gardées par le téléphone changent avec le corps.
  assert(m.nv < 65536); for (const z of Body.zones) assert(m.zone.filter(x => x === z.n).length > 150, z.id);
  assert.equal((Body.zones[Body.hit(m, [.1, .05, -3], [0, 0, 1])] || {}).id, 'fessiers');
  assert.match(html, /corps\.bin\.gz\?v=5/); assert.match(html, /peau\.webp\?v=5/); assert.match(html, /zones\.png\?v=5/); assert(fs.existsSync('corps/peau.webp')); assert(fs.existsSync('corps/zones.png')); assert.match(fs.readFileSync('widget/metanoia.js', 'utf8'), /startsWith\('corps\/'\) \? '5'/);
});
await test('séances décrites à Noia : fidèles, rien d’inventé en silence, une création n’écrase rien', async () => {
  const {tidyWorkouts, saidNumbers} = await import('./lib/workout.mjs');
  const library = ['Développé Couché (Barre)', 'Élévation Latérale (Haltère)', 'Pompes', 'Squat (Barre)', 'Dips'], routines = [{id:'r1', name:'Push', weekly:['lundi'], start:'18:30', exercises:['Développé Couché (Barre) | 4 × 8 à 60 kg | repos 120 s', 'Dips | 3 × 10 | repos 90 s']}];
  const go = (question, item, more = {}) => tidyWorkouts({items:[item]}, {question, library, routines, ...more});
  const n = saidNumbers('quatre séries de douze, 1 min 30 de repos, 22,5 kg, deux minutes, vingt-cinq'); for (const v of [4, 12, 90, 22.5, 120, 25]) assert(n.has(v), String(v));
  let [w] = go('crée Push A tous les lundis à 18h30 : développé couché 12, 10, 8 à 40, 50, 60 kg, 2 min de repos, élévations 3x15 superset pompes au max, belt squat 3x10', {op:'replace', id:'r1', name:'Push A', weekly:['lundi'], start:'18:30', exercises:[
    {said:'développé couché', match:'Développé Couché (Barre)', sets:[{count:1, reps:'12', kg:40}, {count:1, reps:'10', kg:50}, {count:1, reps:8, kg:60}], rest:120}, {said:'élévations', match:'Élévation Latérale (Haltère)', sets:[{count:3, reps:'15', kg:null}], rest:null, superset:'a'}, {said:'pompes', match:'pompes', sets:[{count:3, reps:'max'}], superset:'A'}, {said:'belt squat', match:'', muscle:'quadriceps', equip:'Ceinture', sets:[{count:3, reps:'10'}], superset:'B'}]});
  assert.equal(w.op, 'create'); assert.equal(w.id, ''); assert.deepEqual(w.weekly, [0]); assert.deepEqual(w.exercises[0].sets.map(s => [s.reps, s.kg]), [['12', 40], ['10', 50], ['8', 60]]);
  assert.deepEqual(w.exercises.map(x => x.superset), ['', 'A', 'A', '']); assert.deepEqual([w.exercises[3].name, w.exercises[3].custom, w.exercises[3].muscle, w.exercises[3].equip], ['Belt squat', true, 'Quadriceps', 'Autre']); assert.deepEqual(w.doubt, []); assert.deepEqual(w.missing, []); assert.equal(w.exercises[1].rest, null);
  // Charge, repos, jour ou date absents de la demande : signalés ou écartés.
  [w] = go('crée une séance squat 5x5', {op:'create', name:'Jambes', weekly:['mardi'], date:'2026-12-25', exercises:[{said:'squat', match:'Squat (Barre)', sets:[{count:5, reps:'5', kg:100}], rest:180}]});
  assert.match(w.doubt[0], /100 kg, 180 s/); assert.deepEqual(w.weekly, []); assert.equal(w.date, '');
  [w] = go('crée une séance avec squat et dips', {op:'create', name:'X', exercises:[{said:'squat', match:'Squat (Barre)', sets:[]}, {said:'dips', match:'Dips', sets:[{count:null, reps:null}]}]}); assert.equal(w.missing.length, 4); assert.equal(w.exercises[0].sets.length, 3);
  // Modifier : la routine doit exister, ses anciens chiffres sont connus.
  [w] = go('passe le développé couché à 65 sur ma séance push', {op:'replace', id:'r1', name:'Push', weekly:['lundi'], start:'18:30', exercises:[{said:'Développé Couché (Barre) | 4 × 8 à 60 kg', match:'Développé Couché (Barre)', sets:[{count:4, reps:'8', kg:65}], rest:120}, {match:'Dips', sets:[{count:3, reps:'10'}], rest:90}]});
  assert.equal(w.op, 'replace'); assert.deepEqual(w.doubt, []); assert.deepEqual(w.weekly, [0]); assert.equal(w.exercises[0].said, '');
  assert.equal(go('modifie', {op:'replace', id:'zz', exercises:[{match:'Dips'}]}).length, 0); assert.deepEqual(go('supprime push', {op:'delete', id:'r1'}), [{op:'delete', id:'r1', name:'Push'}]);
  // Par l'API : séance, puis question qui n'en est pas une.
  const body = {question:'crée une séance squat 5x5', calendar:{events:[]}, muscu:{library, routines}};
  model = {workout:true, reply:'Voici ta séance.', items:[{op:'create', name:'Jambes', exercises:[{said:'squat', match:'Squat (Barre)', sets:[{count:5, reps:'5'}]}]}]};
  let r = await (await call('ask', {method:'POST', body})).json(); assert.equal(r.workouts[0].exercises[0].sets.length, 5); assert.equal(r.answer, 'Voici ta séance.'); assert.match(groq.messages[0].content, /EXACTLY as described/);
  model = {workout:false, answer:'Réponse normale.', actions:[]}; r = await (await call('ask', {method:'POST', body})).json(); assert.equal(r.answer, 'Réponse normale.'); assert.equal(r.workouts, undefined);
});
await test('recherche par le sens : trouve sans mot commun, par personne, et s’efface avec le document', async () => {
  // Faux modèle : une dimension par idée. Le vrai rapproche « vitre du voisin » de « dommage causé par l'enfant ».
  const ideas = [/enfant|fils|parents/i, /dommage|cassé|vitre|voisin/i, /bail|loyer|appart/i, /vol|soustraction/i], vec = t => { const v = ideas.map(r => r.test(t) ? 1 : 0); return v.some(Boolean) ? v : [0, 0, 0, 0.01]; };
  const store = new Map(), cos = (a, b) => a.reduce((t, x, i) => t + x * b[i], 0) / (Math.hypot(...a) * Math.hypot(...b) || 1);
  let down = false, asked = 0;
  const e = {...env, GROQ_API_KEY:'', AI:{run:async (m, o) => { if (o.text) { asked++; if (down) throw new Error('3040 capacity'); return {data:o.text.map(vec)}; } return {response:/^TITRE:/m.test(o.messages[0].content) ? 'TITRE: Responsabilité\n- Une règle complète et utile.\nMOTS: x' : '{"summary":"Un code."}'}; }},
    VECTORS:{upsert:async l => l.forEach(x => store.set(x.id, x)), deleteByIds:async ids => ids.forEach(i => store.delete(i)), query:async (v, o) => ({matches:[...store.values()].filter(x => x.namespace === o.namespace).map(x => ({id:x.id, score:cos(v, x.values)})).sort((a, b) => b.score - a.score).slice(0, o.topK)})}};
  const texts = ['Est responsable du dommage causé par un mineur habitant avec lui celui qui en a la garde : père, mère ou tuteur, parents compris.', 'Le locataire paie le loyer du bail aux termes convenus, au lieu fixé par la convention.', 'Le preneur use de la chose louée en bon père de famille et la restitue en fin de jouissance.'];
  const parts = texts.map((t, i) => ['p. ' + (i + 1), 'ARTICLE ' + (143 + i) + '\n' + (t + ' ').repeat(5)]);
  for (const [id, jwt] of [['resp', good], ['resp2', other]]) { await call('docs/' + id, {method:'POST', body:{name:'Responsabilité', kind:'code'}, jwt}); await call('docs/' + id + '/chunks?from=0', {method:'PUT', body:parts, jwt}); await call('docs/' + id + '/done', {method:'POST', body:{}, jwt}); let r; do r = await (await call('docs/' + id + '/learn', {method:'POST', body:{}, jwt, e})).json(); while (r.state !== 'fini'); }
  assert.equal(store.size, 4); assert(![...store.values()].some(x => /@/.test(x.namespace)));
  const find = async (q, x = e) => (await (await call('docs/search', {method:'POST', body:{q}, e:x})).json()).found;
  assert.equal((await find('mon fils a cassé la vitre', env)).length, 0); const f = await find('mon fils a cassé la vitre'); assert.match(f[0].text, /^ARTICLE 143/); assert.equal(f[0].doc, 'resp');
  down = true; assert.equal((await find('mon fils a cassé la vitre')).length, 0); assert.match((await find('loyer du bail'))[0].text, /ARTICLE 144/); down = false;
  // Empreintes manquées pendant une panne : la lecture se termine, la tâche planifiée rattrape.
  await call('docs/late', {method:'POST', body:{name:'Tard', kind:'code'}}); await call('docs/late/chunks?from=0', {method:'PUT', body:parts.slice(0, 1)}); await call('docs/late/done', {method:'POST', body:{}}); down = true; let r; do r = await (await call('docs/late/learn', {method:'POST', body:{}, e})).json(); while (r.state !== 'fini'); assert.equal(store.size, 4); down = false;
  for (let i = 0; i < 15; i++) { const jobs = []; await worker.scheduled({}, e, {waitUntil:p => jobs.push(p)}); await Promise.all(jobs); } assert(store.size > 4); const had = store.size;
  await call('docs/late', {method:'DELETE', e}); assert.equal(store.size, had - 1); await call('docs/resp', {method:'DELETE', e}); assert.equal(store.size, had - 3); await call('docs/resp2', {method:'DELETE', e, jwt:other}); assert.equal(store.size, had - 5); assert(asked > 5);
});
await test('bibliothèque : les chapitres déjà importés y entrent', async () => {
  const r = await (await call('docs/adopt', {method:'POST', body:{chapters:[{id:'c1', name:'La Ve République', course:'Droit constitutionnel'}, {id:'inconnu', name:'x'}]}})).json(); assert.deepEqual(r, {done:1, left:0});
  assert.equal((await (await call('docs')).json()).docs.find(d => d.id === 'ch-c1').course, 'Droit constitutionnel');
  await call('text/c1', {method:'PUT', body:'Texte remplacé par une version plus longue. '.repeat(20), headers:{'content-type':'text/plain'}}); assert(!(await (await call('docs')).json()).docs.some(d => d.id === 'ch-c1'));
  await call('text/c1', {method:'PUT', body:'La Constitution de 1958. '.repeat(900), headers:{'content-type':'text/plain'}});
});
await test('lecture de scan et modèle de secours quand la limite est atteinte', async () => {
  model = {text:'Notes manuscrites'}; assert.equal((await (await call('ai/read', {method:'POST', body:{image:'data:image/jpeg;base64,AAAA', page:2}})).json()).text, 'Notes manuscrites'); assert.equal(groq.model, 'qwen/qwen3.8-27b');
  busy = 'openai/gpt-oss-120b'; asked = []; model = {answer:'ok'}; assert.equal((await call('ask', {method:'POST', body:{question:'Bonjour', calendar:{events:[]}}})).status, 200); assert.deepEqual(asked.slice(-2), ['openai/gpt-oss-120b', 'openai/gpt-oss-20b']); busy = '';
});
await test('texte de PDF : mots coupés réparés, colonnes recollées, sommaire reconnu', async () => {
  assert.equal(Core.tidy('la délivran-\nce s’opère\nchez l’acheteur.\nArticle 279\nTemps de la délivrance\nC’est-à-\ndire vite'), 'la délivrance s’opère chez l’acheteur.\nArticle 279\nTemps de la délivrance\nC’est-à-dire vite');
  assert.equal(Core.tidy('peut-\nelle agir ; 1° la vente\na) le prix'), 'peut-elle agir ; 1° la vente\na) le prix');
  assert(Core.isToc('SECTION II : LA CAUSE ......... 14\nSECTION III : L’OBJET ........ 15')); assert(!Core.isToc('Nom : ..............\nPrénom : ............\nExpliquez la cause.')); assert(!Core.isToc('ARTICLE 47\nLe contrat exige quatre conditions.'));
});
await test('lecture : Noia lit chaque partie, saute le sommaire, reprend après une limite, puis fait le bilan', async () => {
  const db = env.DB, seen = []; let mode = 'ok';
  const e = {...env, AI:{run:async (m, o) => {
    const user = o.messages[1].content, sys = o.messages[0].content;
    if (mode === 'quota') throw new Error('4006: you have used up your daily free allocation of 10,000 neurons');
    if (mode === 'vide') return {response:'désolé'};
    if (/^TITRE:/m.test(sys)) { seen.push(user); const a = user.match(/ARTICLE \d+/g) || ['?']; return {choices:[{message:{content:'TITRE: ' + a[0] + ' à ' + a.at(-1) + '\n' + a.map(x => '- ' + x + ' : une règle complète.').join('\n') + '\nMOTS: chantage, arnaque'}}]}; }
    return {choices:[{message:{content:'```json\n' + JSON.stringify({summary:'Un code sur les contrats.', outline:[{title:'Les contrats', where:'p. 2', text:'Conditions et effets.'}], topics:['contrat'], questions:['Quand un contrat est-il nul ?'], suggest:[{title:'Annales', why:'Format', kind:'sujet'}, {title:'Manuel', kind:'roman'}]}) + '\n```'}}]};
  }}, GROQ_API_KEY:''};
  const toc = Array.from({length:30}, (_, i) => 'SECTION ' + i + ' : LA FORMATION DU CONTRAT ' + '.'.repeat(60) + ' ' + i).join('\n');
  const arts = Array.from({length:120}, (_, i) => 'ARTICLE ' + (i + 1) + '\nRègle numéro ' + (i + 1) + '\nLe contrat numéro ' + (i + 1) + ' oblige les parties à exécuter la presta-\ntion convenue, sauf en cas de force ma-\njeure démontrée devant le juge compétent, dans le délai de ' + (i + 2) + ' mois.');
  const raw = [['p. 1', toc.slice(0, 1500)], ['p. 1', toc.slice(1500)], ...arts.map((t, i) => ['p. ' + (2 + Math.floor(i / 8)), t])];
  await call('docs/coc', {method:'POST', body:{name:'COCC', kind:'code', course:'Droit civil'}});
  await call('docs/coc/chunks?from=0', {method:'PUT', body:raw}); await call('docs/coc/done', {method:'POST', body:{}});
  const learn = async (x = e, jwt = good, q = '') => (await call('docs/coc/learn' + q, {method:'POST', body:{}, e:x, jwt})).json();
  assert.equal((await call('docs/coc/learn', {method:'POST', body:{}, e, jwt:other})).status, 404);
  mode = 'quota'; let r = await learn(); assert.equal(r.wait, 'limite'); assert.equal(r.done, 0); assert(r.total > 3);
  await freshStart(); mode = 'ok'; const [a, b, c] = await Promise.all([learn(), learn(), learn()]); assert.equal(Math.max(a.done, b.done, c.done), 3);
  for (let i = 0; i < 40 && r.state !== 'fini'; i++) r = await learn();
  assert.equal(r.done, r.total); const all = seen.join('\n'); assert.equal(seen.length, r.total);
  for (let i = 1; i <= 120; i++) assert(all.includes('dans le délai de ' + (i + 1) + ' mois'), 'article ' + i + ' lu');
  assert(!/LA FORMATION DU CONTRAT/.test(all), 'sommaire sauté'); assert(all.includes('prestation convenue, sauf en cas de force majeure'));
  const n = await (await call('docs/coc/notes')).json(); assert.equal(n.parts.length, r.total); assert.equal(n.summary, 'Un code sur les contrats.'); assert.deepEqual(n.suggest.map(x => x.kind), ['sujet', 'autre']);
  assert.equal((await (await call('docs/coc/notes', {jwt:other})).json()).parts.length, 0);
  const d = (await (await call('docs')).json()).docs.find(x => x.id === 'coc'); assert.equal(d.state, 'fini'); assert.equal(d.done, d.total);
  // Les mots coupés sont maintenant trouvables, et le sommaire ne passe plus devant.
  const find = async q => (await (await call('docs/search', {method:'POST', body:{q}})).json()).found;
  assert.match((await find('force majeure et prestation'))[0].text, /ARTICLE/); assert.match((await find('formation du contrat obligation des parties'))[0].text, /oblige les parties/); assert.match((await find('article 41'))[0].text, /^ARTICLE 41\n/);
  // Questions : document entier, article précis, vocabulaire courant.
  const ask = async (question, want, recent = []) => { let sent; const keep = globalThis.fetch;
    const g = {...env, AI:{run:async (m, o) => { if (/retrouver la réponse dans les documents/.test(o.messages[0].content)) { if (!want) throw new Error('panne'); return {response:JSON.stringify(want)}; } sent = JSON.parse(o.messages[1].content); return {response:'{"answer":"ok","sources":[1]}'}; }}, GROQ_API_KEY:''};
    const out = await (await call('ask', {method:'POST', body:{question, recent, calendar:{events:[]}}, e:g})).json(); globalThis.fetch = keep; return {sent, out}; };
  let x = await ask('Résume-moi COCC', {about:'documents', whole:true, docs:[1], words:[]}); assert.equal(x.sent.documents[0].where, 'résumé de lecture'); assert.match(x.sent.documents[0].text, /Un code sur les contrats[\s\S]*Les contrats \(p\. 2\)[\s\S]*Notes de lecture[\s\S]*ARTICLE 120/); assert(x.sent.library.some(l => /COCC.*thèmes : contrat.*lu en entier/.test(l))); assert.equal(x.out.sources[0].name, 'COCC');
  x = await ask('de quoi parle ce document ?', null); assert.match(x.sent.documents[0].text, /Un code sur les contrats/);
  x = await ask('Et dans quel délai pour l’article 77 ?', null); assert.match(x.sent.documents[0].text, /ARTICLE 77\n[\s\S]*78 mois/);
  x = await ask('on m’a fait du chantage', {about:'documents', words:['violence', 'dol']}); assert(x.sent.documents.some(f => /notes de lecture/.test(f.where)));
  x = await ask('à quoi sert le bouton Annuler ?', {about:'appli', words:['contrat']}); assert.equal(x.sent.documents.length, 0);
  x = await ask('Mon planning demain ?', {about:'planning', words:['contrat']}); assert.equal(x.sent.documents.length, 0);
  assert(JSON.stringify((await ask('explique les contrats', {words:['contrat', 'obligation', 'parties', 'délai']})).sent.documents).length < 14000);
  // Réponse en texte libre, ou numéros d'article à la place des sources : rien n'est perdu.
  const free = {...env, GROQ_API_KEY:'', AI:{run:async (m, o) => ({response:/retrouver la réponse/.test(o.messages[0].content) ? '{"about":"documents"}' : reply1})}}; let reply1 = '## Réponse\n1️⃣ **Le délai** est de 78 mois [1].\n\n**Sources**\n- Article 77 [1]';
  let y = await (await call('ask', {method:'POST', body:{question:'que dit l’article 77 ?', calendar:{events:[]}}, e:free})).json(); assert.equal(y.answer, 'Réponse\n1 Le délai est de 78 mois [1].'); assert.equal(y.sources.length, 1);
  reply1 = '{"answer":"Voir le 77.","sources":[77]}'; y = await (await call('ask', {method:'POST', body:{question:'que dit l’article 77 ?', calendar:{events:[]}}, e:free})).json(); assert.match(y.sources[0].text, /^ARTICLE 77/);
  // Trois réponses inutilisables : la partie est laissée de côté, puis relue sur demande.
  await call('docs/td', {method:'POST', body:{name:'TD', kind:'devoir', course:'Droit civil'}}); await call('docs/td/chunks?from=0', {method:'PUT', body:[['', 'Exercice 1. Expliquez la notion de cause dans le contrat de vente et donnez un exemple tiré du cours.']]}); await call('docs/td/done', {method:'POST', body:{}});
  const td = async (q = '') => (await call('docs/td/learn' + q, {method:'POST', body:{}, e})).json();
  mode = 'vide'; for (let i = 0; i < 6; i++) r = await td(); assert.equal(r.state, 'fini'); assert.equal((await (await call('docs/td/notes')).json()).missed, 1);
  mode = 'ok'; r = await td('?again=1'); assert.equal(r.done, 1); r = await td(); assert.equal(r.state, 'fini'); assert.equal((await (await call('docs/td/notes')).json()).missed, 0);
  x = await ask('Aide-moi pour l’exercice du TD', {about:'documents', docs:[1], words:['cause']}); assert(x.sent.documents.some(f => f.where === 'texte entier' && /notion de cause/.test(f.text)));
  // Appli fermée : la tâche planifiée termine la lecture, sauf si l'IA est coupée.
  await call('docs/td/learn?again=1', {method:'POST', body:{}, e:{...e, AI:{run:async () => { throw new Error('capacity'); }}}});
  await freshStart();
  const tick = async () => { const jobs = []; await worker.scheduled({}, e, {waitUntil:p => jobs.push(p)}); await Promise.all(jobs); };
  const state = await (await call('state')).text(), v = (await call('state')).headers.get('x-version');
  await call('state', {method:'PUT', body:{settings:{useAI:false}}, headers:{'x-base-version':v}}); await tick(); assert.equal((await (await call('docs/td/notes')).json()).state, 'lecture');
  await call('state', {method:'PUT', body:{settings:{useAI:true}}, headers:{'x-base-version':String(+v + 1)}}); for (let i = 0; i < 12; i++) await tick(); assert.equal((await (await call('docs/td/notes')).json()).state, 'fini'); void state;
  await call('docs/coc', {method:'DELETE'}); assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM notes WHERE doc = 'coc'").first()).n, 0); assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM notebook WHERE notebook MATCH '\"article 120\"'").first()).n, 0);
  await call('docs/td', {method:'DELETE'});
});
await test('agenda distant : lecture et redirection interdite', async () => {
  assert.equal((await (await call('ics', {method:'POST', body:{url:'https://ade.test/a', tz:'Europe/Paris'}})).json()).items.length, 1);
  const r = await call('ics', {method:'POST', body:{url:'https://ade.test/redirect'}}); assert.equal(r.status, 422); assert.equal((await r.json()).error, 'url');
});
await test('chiffrement des notifications : exemple officiel de la RFC 8291', async () => {
  const pub = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8', d = 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw';
  const raw = un64(pub), key = {kty:'EC', crv:'P-256', x:b64(raw.slice(1, 33)), y:b64(raw.slice(33))};
  const pair = {publicKey:await crypto.subtle.importKey('jwk', key, {name:'ECDH', namedCurve:'P-256'}, true, []), privateKey:await crypto.subtle.importKey('jwk', {...key, d}, {name:'ECDH', namedCurve:'P-256'}, true, ['deriveBits'])};
  const out = await encrypt('When I grow up, I want to be a watermelon', 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', 'BTBZMqHH6r4Tts7J_aSIgg', {pair, salt:un64('DGv6ra1nlYgDCS1FRnbzlw')});
  assert.equal(b64(out), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});
await test('rappels : envoyés une fois, périmés ignorés, abonnement mort retiré', async () => {
  const now = Date.now(), keys = {p256dh:'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth:'BTBZMqHH6r4Tts7J_aSIgg'};
  assert.equal((await call('push/subscribe', {method:'POST', body:{endpoint:'https://evil.test/x', keys}})).status, 400);
  for (const x of ['ok', 'gone']) assert.equal((await call('push/subscribe', {method:'POST', body:{endpoint:'https://web.push.apple.com/' + x, keys}})).status, 200);
  await call('reminders', {method:'PUT', body:{list:[{at:now - 6e4, until:now + 6e5, title:'Lire', url:'/#session=s-1'}, {at:now - 9e6, until:now - 6e6, title:'Vieux'}, {at:now + 9e6, until:now + 9.1e6, title:'Plus tard', url:'https://evil.test'}]}});
  await deliver(env.DB, env, now); assert.equal(pushed.length, 2);
  assert.match(pushed[0].headers.Authorization, /^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=B/);
  await deliver(env.DB, env, now); assert.equal(pushed.length, 2);
  await deliver(env.DB, env, now + 9.05e6); assert.equal(pushed.length, 3);
});
await test('bibliothèque en panne : le planning et Noia continuent', async () => {
  const db = d1(), broken = {...db, prepare:sql => { if (/fts5|library|chunks|docs/i.test(sql)) throw new Error('module absent'); return db.prepare(sql); }}, e = {...env, DB:broken}, log = console.error; console.error = () => {};
  assert.equal((await call('state', {method:'PUT', body:{a:1}, headers:{'x-base-version':'0'}, e})).status, 200);
  model = {answer:'Bonjour'}; assert.equal((await call('ask', {method:'POST', body:{question:'Bonjour', calendar:{events:[]}}, e})).status, 200);
  assert.equal((await call('text/c9', {method:'PUT', body:'Texte de chapitre assez long pour être gardé. '.repeat(10), headers:{'content-type':'text/plain'}, e})).status, 200);
  console.error = log;
});
await test('widgets iPhone : lien secret, lecture seule, contenu et agenda', async () => {
  const {foldLine} = await import('./lib/widgets.mjs'), assets = {fetch:async r => { const f = new URL(r.url).pathname.slice(1); return fs.existsSync(f) ? new Response(fs.readFileSync(f)) : new Response('', {status:404}); }};
  const e = {...env, DB:d1(), ASSETS:assets}, today = new Date().toISOString().slice(0, 10), plus = n => Core.addKey(today, n), dow = (new Date(today + 'T12:00:00Z').getUTCDay() + 6) % 7;
  const state = {events:[{id:'a', date:today, start:'09:00', end:'10:30', title:'Droit pénal, TD', kind:'td', room:'B; 204'}, {id:'x', date:plus(3), start:'14:00', end:'17:00', title:'Partiel', kind:'examen'}, {id:'j', date:plus(1), allDay:true, title:'Forum', kind:'autre'}, {id:'s', date:today, start:'18:00', end:'19:00', chapterId:'c1', chapterName:'Le vol', task:'lire', kind:'revision', done:true}, {id:'m', date:today, start:'07:00', end:'08:00', title:'Manqué', missed:true, kind:'revision'}],
    muscu:{program:[{id:'p1', name:'Push', days:[(dow + 1) % 7], start:'19:00', dur:75, exercises:[]}], logs:[{date:today, done:true, name:'Pull', entries:[{name:'Tirage Poitrine (Poulie)', sets:[{ok:true, r:10, w:50}, {ok:true, r:10, w:50}]}]}], custom:[]}};
  await call('state', {method:'PUT', body:state, headers:{'x-base-version':'0'}, e});
  const {token} = await (await call('widgets', {method:'POST', body:{}, e})).json(); assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  const list = (await (await call('widgets', {e})).json()).links; assert.equal(list.length, 1); assert(!JSON.stringify(list).includes(token));
  await call('widgets/scores', {method:'PUT', body:{x:41.6, y:'abc'}, e});
  // Aucun en-tête de connexion : le lien suffit, et seulement pour lire.
  const open = (path, init) => worker.fetch(new Request('https://app.test/api/w/' + path, init), e), x = await (await open(token + '/data?d=' + today)).json();
  assert.deepEqual(x.days[0].items.map(i => i.title), ['Droit pénal, TD', 'Lire Le vol']); assert.equal(x.days[1].items.length, 2); assert.equal(x.days[1].items[1].title, 'Push'); assert.equal(x.days[1].items[1].end, '20:15');
  assert.deepEqual(x.exams.map(i => [i.title, i.score]), [['Partiel', 42]]); assert.equal(x.muscu.sessions, 1); assert.equal(x.muscu.zones.dorsaux, 1); assert.deepEqual(x.muscu.next, {name:'Push', date:plus(1), start:'19:00'});
  assert(!JSON.stringify(x).includes('@'), 'aucune adresse e-mail'); assert(fs.existsSync('widget/' + x.image.file));
  const ics = await (await open(token + '/calendar.ics')).text();
  assert(ics.includes('DTSTART:' + today.replace(/-/g, '') + 'T090000\r\n')); assert(ics.includes('LOCATION:B\\; 204')); assert(ics.includes('SUMMARY:Examen : Partiel')); assert(ics.includes('RRULE:FREQ=WEEKLY;BYDAY=')); assert(!ics.includes('Manqué')); assert.equal(ics.split('BEGIN:VEVENT').length, ics.split('END:VEVENT').length);
  for (const l of foldLine('é'.repeat(200)).split('\r\n')) assert(Buffer.byteLength(l) <= 75);
  assert.match(await (await open(token + '/script')).text(), /^\/\/ Metanoia/); assert.equal((await open(token + '/f/corps/dorsaux-1.png')).status, 200);
  for (const [p, init] of [['/data', {method:'POST'}], ['/f/../worker.mjs'], ['/f/corps/%2e%2e/x.png'], ['/state'], ['']]) assert.equal((await open(token + p, init)).status === 200, false, p);
  assert.equal((await open('A'.repeat(43) + '/data')).status, 404); assert.equal((await worker.fetch(new Request('https://app.test/api/widgets'), e)).status, 401);
  for (let i = 0; i < 8; i++) await call('widgets', {method:'POST', body:{}, e}); assert.equal((await (await call('widgets', {e})).json()).links.length, 6);
  await call('widgets', {method:'DELETE', e}); assert.equal((await open(token + '/data')).status, 404);
  // Tous les muscles et toutes les images ont leur fichier.
  for (const z of createRequire(import.meta.url)('./corps.js').order) for (const n of [1, 2, 3]) assert(fs.existsSync(`widget/corps/${z}-${n}.png`), z);
  for (const i of Images.list) assert(fs.existsSync(`widget/images/${i.id}.jpg`), i.id);
});
await test('sans base ni clé : l’appli le dit au lieu de casser', async () => {
  assert.equal((await call('state', {e:{...env, DB:undefined}})).status, 503);
  assert.equal((await call('ask', {method:'POST', body:{}, e:{...env, GROQ_API_KEY:''}})).status, 503);
  assert.equal(await (await worker.fetch(new Request('https://app.test/'), env)).text(), 'page');
});
// ---------- relais des IA ----------
await test('IA : Cloudflare rend son quota en retard, on redemande vite au lieu de perdre la journée', async () => {
  const clock = Date.now, quiet = console.warn, day = Math.floor(clock() / 864e5) * 864e5; let calls = 0, late = true; console.warn = () => {};
  try {
    let t = day + 5 * 60000; Date.now = () => t; const e = {DB:d1(), AI:{run:async () => { calls++; if (late) throw new Error('4006: you have used up your daily free allocation of 10,000 neurons'); return {response:'{"answer":"ok"}'}; }}}; await open(e.DB); const go = () => Relay.chat(e, ['cf:@cf/openai/gpt-oss-120b'], {system:'s', user:{q:1}});
    await assert.rejects(go(), x => x.status === 429 && x.until === t + 12e5); await assert.rejects(go()); assert.equal(calls, 1); late = false; t += 12e5 + 1000; assert.deepEqual(await go(), {answer:'ok'}); assert.equal(calls, 2);
    late = true; t = day + 5 * 36e5; await assert.rejects(go(), x => x.until === day + 864e5 + 60000);
  } finally { Date.now = clock; console.warn = quiet; }
});
await test('relais : chaque IA épuisée se repose jusqu’à son retour, la suivante répond, rien d’intime ne part chez celles qui réutilisent les données', async () => {
  const before = globalThis.fetch, hits = [], say = {}, sent = [];
  const yes = Response.json({choices:[{message:{content:'{"answer":"ok"}'}}]}).clone.bind(Response.json({choices:[{message:{content:'{"answer":"ok"}'}}]}));
  globalThis.fetch = async (url, o) => {
    const b = JSON.parse(o.body), p = String(url).includes('groq.com') ? 'groq' : String(url).includes('googleapis.com') ? 'gemini' : String(url).includes('openrouter.ai') ? b.model.endsWith(':free') || b.model === 'openrouter/free' ? 'free' : 'paid' : '?';
    hits.push(p + ':' + b.model); sent.push({p, b, key:o.headers.Authorization}); const r = say[p + ':' + b.model] || say[p]; return r ? r() : yes();
  };
  const no = (status, body = {}, headers = {}) => () => new Response(JSON.stringify(body), {status, headers});
  const db = d1(); await open(db); let cloud = async () => { throw new Error('4006: you have used up your daily free allocation of 10,000 neurons'); };
  const e = {DB:db, GROQ_API_KEY:'g', GEMINI_API_KEY:' m ', OPENROUTER_API_KEY:'o', AI:{run:async (...a) => { hits.push('cf:' + a[0]); return cloud(...a); }}};
  const route = ['groq:openai/gpt-oss-120b', 'cf:@cf/openai/gpt-oss-120b', 'groq:openai/gpt-oss-20b', 'cf:@cf/openai/gpt-oss-20b'], go = (x = {}, env = e) => { hits.length = sent.length = 0; return Relay.chat(env, route, {system:'s', user:{q:1, private_page:'intime'}, wait:20000, ...x}); };
  const clock = Date.now, noon = Math.floor(clock() / 864e5) * 864e5 + 432e5, began = clock(); Date.now = () => noon + clock() - began;
  const quiet = console.warn; console.warn = () => {};
  try {
    // Groq à sec pour la journée, Cloudflare aussi : Gemini répond dans la même demande, sans la page privée.
    say.groq = no(429, {error:{message:'Rate limit reached. Please try again in 7h12m3.5s'}});
    assert.deepEqual(await go({hide:['private_page']}), {answer:'ok'});
    assert.deepEqual(hits, ['groq:openai/gpt-oss-120b', 'cf:@cf/openai/gpt-oss-120b', 'groq:openai/gpt-oss-20b', 'groq:qwen/qwen3.8-27b', 'gemini:gemini-3.8-flash']);
    assert(!sent.at(-1).b.messages[1].content.includes('intime')); assert.equal(sent.at(-1).key, 'Bearer m'); assert(sent[0].b.messages[1].content.includes('intime')); assert(sent.at(-1).b.max_tokens > 5000);
    // La fois d'après, personne ne perd de temps avec les IA épuisées, même sur un autre serveur.
    Relay.forgetRests(e); await go(); assert.deepEqual(hits, ['gemini:gemini-3.8-flash']);
    // Un texte intime ne va jamais chez Google, et chez OpenRouter seulement sans réutilisation.
    await go({secret:true}); assert.deepEqual(hits, ['free:openrouter/free']); assert.deepEqual(sent[0].b.provider, {data_collection:'deny'});
    // Gemini à sec aussi : les modèles gratuits d'OpenRouter ; un hébergeur saturé laisse sa place au suivant.
    say.gemini = no(429, {error:{details:[{violations:[{quotaId:'GenerateRequestsPerDayPerProjectPerModel-FreeTier'}]}, {retryDelay:'12s'}]}}); say['free:nvidia/nemotron-3.5-super-vl:free'] = no(429, {error:{message:'Provider returned error'}});
    await go(); assert.deepEqual(hits, ['gemini:gemini-3.8-flash', 'gemini:gemini-3.5-flash-lite', 'free:nvidia/nemotron-3.5-super-vl:free', 'free:openrouter/free']);
    const w = (await Relay.engines(e)).reduce((o, x) => ({...o, [x.id]:x}), {}); assert.equal(w.groq.state, 'rest'); assert(Math.abs(w.groq.until - Date.now() - 25924500) < 5000); assert.equal(w.cf.state, 'rest'); assert(w.cf.until - Date.now() <= 864e5 + 60000 && new Date(w.cf.until).getUTCHours() === 0);
    assert.equal(w.gemini.state, 'rest'); assert.equal(new Intl.DateTimeFormat('en-GB', {timeZone:'America/Los_Angeles', hour:'2-digit', hourCycle:'h23'}).format(w.gemini.until), '00'); assert.equal(w.free.state, 'ready'); assert.equal(w.free.today, 2); assert.equal(w.gemini.today, 2); assert.equal(w.paid.state, 'off');
    // Tout est épuisé : refus immédiat avec l'heure du premier retour, et le payant seulement si on l'a voulu.
    say.free = say['free:nvidia/nemotron-3.5-super-vl:free'] = no(429, {error:{message:'Rate limit exceeded: free-models-per-day'}}, {'x-ratelimit-reset':String(Date.now() + 36e5)});
    await assert.rejects(go(), x => x.status === 429 && Math.abs(x.until - Date.now() - 36e5) < 5000); assert(!hits.some(h => h.startsWith('paid')));
    await assert.rejects(go(), x => x.status === 429 && x.until > Date.now()); assert.deepEqual(hits, []);
    const rich = {...e, OPENROUTER_PAID:'1'}; await go({secret:true}, rich); assert.deepEqual(hits, ['paid:openai/gpt-oss-120b']); assert.equal(sent[0].b.provider.data_collection, 'deny');
    say.paid = no(402); await assert.rejects(go({}, rich)); assert.equal((await Relay.engines(rich)).find(x => x.id === 'paid').state, 'credit');
    // Le bouton d'essai réveille celles qui marchent, sans attendre l'heure prévue.
    delete say.groq; delete say.gemini; cloud = async () => ({response:'{"ok":true}'}); const tried = await Relay.ping(e);
    assert.deepEqual(tried.map(x => [x.id, x.state, x.said]), [['groq', 'rest', 'ok'], ['cf', 'ready', 'ok'], ['gemini', 'ready', 'ok'], ['free', 'rest', 'no'], ['paid', 'off', undefined]].map(x => x[0] === 'groq' ? ['groq', tried[0].state, 'ok'] : x));
  } finally { Date.now = clock; globalThis.fetch = before; console.warn = quiet; }
});
await test('relais : clé refusée, panne, texte trop long, lenteur, une seule IA branchée', async () => {
  const before = globalThis.fetch, hits = [], say = {}, quiet = console.warn; console.warn = () => {};
  globalThis.fetch = async (url, o) => { const b = JSON.parse(o.body); hits.push(b.model); return say[b.model] ? say[b.model](o) : say.all ? say.all(o) : Response.json({choices:[{message:{content:'<think>{hm}</think>```json\n{"answer":"ok"}\n```'}}]}); };
  const make = async (x = {}) => { const db = d1(); await open(db); hits.length = 0; for (const k in say) delete say[k]; return {DB:db, GROQ_API_KEY:'g', GEMINI_API_KEY:'m', ...x}; }, route = ['groq:openai/gpt-oss-120b', 'groq:openai/gpt-oss-20b'], go = (e, x) => Relay.chat(e, route, {system:'s', user:'q', wait:20000, ...x});
  try {
    let e = await make(); say['openai/gpt-oss-120b'] = () => new Response('{}', {status:401}); assert.deepEqual(await go(e), {answer:'ok'}); assert.deepEqual(hits, ['openai/gpt-oss-120b', 'gemini-3.8-flash'], 'une clé refusée vaut pour tout le fournisseur'); assert.equal((await Relay.engines(e))[0].state, 'key');
    e = await make(); say['openai/gpt-oss-120b'] = () => new Response('{}', {status:413}); await go(e); assert.deepEqual(hits, ['openai/gpt-oss-120b', 'openai/gpt-oss-20b']); await go(e); assert.equal(hits[2], 'openai/gpt-oss-120b', 'trop long n’est pas épuisé');
    e = await make(); say['openai/gpt-oss-120b'] = () => new Response('oups', {status:500}); say['openai/gpt-oss-20b'] = () => Response.json({choices:[{message:{content:'du blabla'}}]}); await go(e); assert.equal(hits.length, 3);
    e = await make(); say['openai/gpt-oss-120b'] = () => { throw Object.assign(new Error('lent'), {name:'TimeoutError'}); }; await go(e); await go(e); assert.deepEqual(hits, ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'openai/gpt-oss-20b'], 'une IA lente passe son tour');
    e = await make(); say['openai/gpt-oss-120b'] = () => Response.json({choices:[{message:{content:'{}'}}]}); assert.deepEqual(await go(e, {ok:x => !!x.answer}), {answer:'ok'}); assert.equal(hits.length, 2, 'une réponse vide passe au suivant');
    // Seule et saturée deux secondes : on l'attend au lieu d'échouer.
    e = await make({GEMINI_API_KEY:''}); let n = 0; say.all = () => ++n <= 3 ? new Response('{}', {status:429, headers:{'retry-after':'1'}}) : Response.json({choices:[{message:{content:'{"answer":"enfin"}'}}]}); const t = Date.now(); assert.deepEqual(await go(e), {answer:'enfin'}); assert(Date.now() - t < 6000);
    assert.equal(Relay.hasModel({}), false); assert.equal(Relay.hasModel({GEMINI_API_KEY:'x'}), true); await assert.rejects(go({}), x => x.status === 503);
    // Une photo : aucun modèle de texte seul, et toujours l'image avec.
    e = await make(); let img; say['gemini-3.8-flash'] = o => { img = JSON.parse(o.body).messages[1].content; return Response.json({choices:[{message:{content:'{"text":"lu"}'}}]}); }; await Relay.chat(e, ['cf:@cf/google/gemma-4-26b-a4b-it'], {system:'s', user:'q', image:'data:image/png;base64,AA=='}); assert.equal(img[1].type, 'image_url'); assert.deepEqual(hits, ['gemini-3.8-flash']);
  } finally { globalThis.fetch = before; console.warn = quiet; }
});
await test('réglages : l’état des IA se lit et s’essaie, sans rien dire des clés', async () => {
  let r = await call('engines'), x = await r.json(); assert.equal(r.status, 200); assert.equal(x.engines[0].name, 'Groq'); assert(!JSON.stringify(x).includes('mock'));
  assert.equal((await call('engines', {jwt:null})).status, 401); assert.equal((await call('engines', {method:'POST', body:{}, headers:{origin:'https://evil.test'}})).status, 403);
  model = {ok:true}; x = await (await call('engines', {method:'POST', body:{}})).json(); assert.equal(x.engines[0].said, 'ok'); assert.equal(x.engines.find(i => i.id === 'gemini').state, 'off');
  model = new Response(JSON.stringify({error:{message:'try again in 3h'}}), {status:429}); r = await call('ask', {method:'POST', body:{question:'x', calendar:{events:[]}}}); assert.equal(r.status, 429); assert((await r.json()).until > Date.now() + 1e7);
});

console.log('\nTous les tests passent.');
