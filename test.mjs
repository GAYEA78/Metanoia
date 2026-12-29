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
const test = async (name, fn) => { await fn(); console.log('ok  ' + name); };

// ---------- page ----------
const html = fs.readFileSync('index.html', 'utf8'), script = html.split('<script>')[1].split('</script>')[0];
await test('page : script valide, libellés Aronai, scripts intégrables', () => {
  new Function(script);
  assert.equal(html.match(/data-advisor[^>]*>Aronai<\/button>/g)?.length, 2);
  assert.match(html, /<h1 id="advisor-title"[^>]*>Aronai<\/h1>/);
  for (const f of ['index.html', 'guide.js', 'lib/ai.mjs', 'worker.mjs', 'README.md']) assert(!/goldjon/i.test(fs.readFileSync(f, 'utf8')), 'ancien nom dans ' + f);
  assert.equal(html.split('<script src="core.js"></script>').length, 2);
  const ids = [...html.split('<script src="core.js"')[0].matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length, 'identifiants en double');
  for (const [, id] of script.matchAll(/byId\('([\w-]+)'\)/g)) assert(ids.includes(id) || ['quit-demo', 'essay-fb', 'plan-files', 'mind-plan', 'mind-work', 'mind-past'].includes(id), 'élément absent : ' + id);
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
  assert(Images.list.every(x => x.text.length <= 60 && !/[à-ÿ]/.test(x.text) && !/[ ]{2}|'/.test(x.text)));
});
await test('one sentence: dates, times, rooms and repeats in English', () => {
  const q = t => Core.parseQuick(t, '2026-12-24'), pick = (t, ...k) => k.map(x => q(t)[x]);
  assert.deepEqual(pick('Team meeting January 25 at 9am, room 4B', 'title', 'kind', 'date', 'start', 'end', 'room'), ['Team meeting', 'expose', '2027-01-25', '09:00', '10:00', 'room 4B']);
  assert.deepEqual(pick('Gym every Tuesday from 6pm to 7:30pm', 'title', 'weekly', 'day', 'start', 'end'), ['Gym', true, 1, '18:00', '19:30']);
  assert.deepEqual(pick('AWS ML certification on 2/3 at 2pm for 3 hours', 'title', 'kind', 'date', 'end'), ['AWS ML certification', 'examen', '2027-02-03', '17:00']);
  assert.deepEqual(pick('Meeting with Elizabeth 1/5 10-11:30am', 'title', 'start', 'end'), ['Meeting with Elizabeth', '10:00', '11:30']);
  assert.deepEqual(pick('1:1 with Sam 11 to 1pm tomorrow', 'date', 'start', 'end'), ['2026-12-25', '11:00', '13:00']);
  assert.deepEqual(pick('Lunch the day after tomorrow at noon', 'title', 'date', 'start'), ['Lunch', '2026-12-26', '12:00']);
  assert.deepEqual(pick('Dentist tomorrow 2:30', 'title', 'date', 'start'), ['Dentist', '2026-12-25', '14:30']);
  assert.deepEqual(pick('flight 14 march 18:20', 'title', 'date', 'start'), ['Flight', '2027-03-14', '18:20']);
  assert.deepEqual(pick('Send the report by Friday', 'title', 'date', 'start', 'kind'), ['Send the report', '2026-12-25', '', 'autre']);
  assert.deepEqual(pick('Renew passport in 2 weeks', 'title', 'date'), ['Renew passport', '2027-01-07']);
  assert.deepEqual(pick('Call mom', 'title', 'date', 'start'), ['Call mom', '', '']);
  assert.equal(q('Due February 31 at 9am').date, ''); assert.equal(q('').title, '');
});

await test('help guide: the right section for real questions, and only buttons that exist', () => {
  const first = (q, screen) => Guide.pick(q, screen, 1)[0]?.title;
  for (const [q, t] of [['what are practice runs', 'Practice runs'], ['what does “Low energy?” do?', 'Low energy?'], ['where are the pictures', 'Pictures'], ['how do I log a gym workout', 'Gym'], ['what does the + button do', '+ button (Add)'], ['how do I add a to-do', 'To-dos'], ['how do I learn something new', 'Learn something new'], ['what is the readiness score of my goal', 'Goals and readiness'], ['how can I get a reminder notification', 'Reminders'], ['how do I export my data', 'Sync and backup'], ['how to turn on dark mode', 'Light or dark'], ['how do I set my work hours', 'Work hours']]) { assert(Guide.about(q) || Guide.pick(q)[0].score >= 6, q); assert.equal(first(q), t, q); }
  assert.equal(first('what is this page for?', 'week'), 'Schedule');
  for (const q of ['How does attention work in transformers?', 'how do I fix a KeyError in pandas', 'What is gradient clipping?']) assert(!Guide.about(q), q);
  // Every button quoted in the guide really exists in the page.
  const page = html + ' Share Install Add to Home Screen ', norm = x => x.replace(/\\'|’/g, "'").replace(/\s+/g, ' ');
  for (const sec of Guide.sections) for (const [, b] of sec.text.matchAll(/“([^”]{3,40})”/g)) if (!/\d|Friday|to-dos…|^why$/.test(b)) assert(norm(page).includes(norm(b).replace(/[.,]$/, '')), sec.title + ' quotes a missing button: ' + b);
  assert(!/[à-ÿ«»]/.test(Guide.map + JSON.stringify(Guide.sections)));
});
await test('documents : découpage, type deviné, manques', () => {
  const parts = Core.chunk([{n:4, text:'Article 122-5\nN’est pas pénalement responsable la personne qui accomplit un acte de défense. ' + 'Texte long. '.repeat(200) + '\nArticle 122-6\nEst présumé avoir agi en état de légitime défense.'}], 'p.');
  assert(parts.length >= 3 && parts.every(p => p[0] === 'p. 4' && p[1].length <= 1150)); assert(parts[1][1].startsWith('[Article 122-5, continued]')); assert(parts.at(-1)[1].startsWith('Article 122-6'));
  assert.equal(Core.chunk([{n:1, text:'a'.repeat(5000)}], '').map(p => p[1]).join('').length, 5000);
  for (const [n, k] of [['sagemaker docs', 'code'], ['practice exam 2', 'sujet'], ['Answer key week 3', 'corrige'], ['HW1', 'devoir'], ['transformers cheat sheet', 'fiche'], ['2305.12345v2', 'livre'], ['Lecture 4 slides', 'cours'], ['IMG_2031', 'autre']]) assert.equal(Core.guessDoc(n, ''), k, n);
  assert.deepEqual(Core.gaps(['cours', 'livre']).slice(0, 2).map(g => g.kind), ['code', 'notes']);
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
await test('Aronai : propose des actions valides, jamais les autres', async () => {
  model = {answer:'Je te propose jeudi.', actions:[{type:'move', id:'e1', date:'2027-01-14', start:'14:00', end:'15:00'}, {type:'move', id:'e1', date:'2027-01-14', start:'15:00', end:'14:00'}, {type:'add', title:'x', kind:'pirate', date:'2027-01-14', start:'10:00', end:'11:00'}, {type:'drop_table'}, {type:'delete'}]};
  const out = await (await call('ask', {method:'POST', body:{question:'Déplace', calendar:{events:[]}}})).json();
  assert.deepEqual(out.actions.map(a => a.type + (a.kind || '')), ['move', 'addautre']);
  assert.match(groq.messages[0].content, /You are Aronai/); assert.equal(groq.response_format.type, 'json_object');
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
  assert.equal(JSON.parse(groq.messages[1].content).text, text.trim().length && text.slice(11000, 22000));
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
  await call('ask', {method:'POST', body:{question:'What does “Low energy?” do?', screen:'dash', calendar:{events:[]}}});
  sent = JSON.parse(groq.messages[1].content); assert.match(sent.app_help[0].text, /15-minute/); assert.equal(sent.documents.length, 0);
  // Les documents liés à la matière nourrissent les autres exercices, et eux seuls.
  model = {text:'Parce que la loi le dit.'};
  await call('ai/explain', {method:'POST', body:{chapter:'c1', course:'Droit pénal', question:'La légitime défense exclut-elle la responsabilité ?', right:'Oui'}});
  sent = JSON.parse(groq.messages[1].content); assert.equal(sent.documents[0].name, 'Code pénal');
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
  const s = (n, ok = true) => Array.from({length:n}, () => ({w:20, r:10, ok})), of = n => (lib.find(x => x[0] === n) || [, 'Calves'])[1];
  const logs = [
    {date:'2026-12-21', done:true, entries:[{name:'Bench Press (Barbell)', sets:s(3)}, {name:'Pec Deck (Machine)', sets:s(2)}]},
    {date:'2026-12-23', done:true, entries:[{name:'bench press barbell', sets:s(4)}, {name:'Hammer Curl (Dumbbell)', sets:s(3, false)}]},
    {date:'2026-12-24', done:false, entries:[{name:'Push Up', sets:s(5)}]}, {date:'2026-12-20', done:true, entries:[{name:'Mon exercice', sets:s(1)}]}];
  const t = Body.tally(logs, '2026-12-21', '2026-12-27', of);
  assert.deepEqual([t.pecs.times, t.pecs.sets, t.pecs.days.length, t.pecs.exercises.length], [2, 9, 2, 2]); assert.deepEqual([t.triceps.times, t.triceps.help], [0, 2]); assert.equal(t.biceps.times, 0); assert.deepEqual([t.mollets.times, t.mollets.last], [0, '2026-12-20']);
  const {gunzipSync} = await import('node:zlib'), b = gunzipSync(fs.readFileSync('corps/corps.bin.gz')), m = Body.decode(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  const at = (x, y) => (Body.zones[Body.hit(m, [x, y, 3], [0, 0, -1])] || {}).id;
  assert.equal(at(.07, .46), 'pecs'); assert.equal(at(-.07, .46), 'pecs'); assert.equal(at(.1, -.2), 'quadris'); assert.equal((Body.zones[Body.hit(m, [.08, -.45, -3], [0, 0, 1])] || {}).id, 'mollets'); assert.equal(at(1, 1), undefined);
  // Chaque muscle est assez grand pour être touché ; les images gardées par le téléphone changent avec le corps.
  assert(m.nv < 65536); for (const z of Body.zones) assert(m.zone.filter(x => x === z.n).length > 150, z.id);
  assert.equal((Body.zones[Body.hit(m, [.1, .05, -3], [0, 0, 1])] || {}).id, 'fessiers');
  assert.match(html, /corps\.bin\.gz\?v=4/); assert.match(html, /peau\.webp\?v=4/); assert(fs.existsSync('corps/peau.webp')); assert.match(fs.readFileSync('widget/aronastan.js', 'utf8'), /startsWith\('corps\/'\) \? '4'/);
});
await test('workouts described to Aronai: faithful, nothing invented in silence, creating never overwrites', async () => {
  const {tidyWorkouts, saidNumbers} = await import('./lib/workout.mjs');
  const library = ['Bench Press (Barbell)', 'Lateral Raise (Dumbbell)', 'Push Up', 'Squat (Barbell)', 'Dips'], routines = [{id:'r1', name:'Push', weekly:['monday'], start:'18:30', exercises:['Bench Press (Barbell) | 4 × 8 at 135 lb | rest 120 s', 'Dips | 3 × 10 | rest 90 s']}];
  const go = (question, item, more = {}) => tidyWorkouts({items:[item]}, {question, library, routines, ...more});
  const n = saidNumbers('four sets of twelve, 1 min 30 rest, 22.5 lb, two minutes, twenty five'); for (const v of [4, 12, 90, 22.5, 120, 25]) assert(n.has(v), String(v));
  let [w] = go('create Push A every Monday at 6:30pm: bench press 12, 10, 8 at 95, 115, 135, 2 min rest, lateral raises 3x15 superset push ups to max, belt squat 3x10', {op:'replace', id:'r1', name:'Push A', weekly:['monday'], start:'18:30', exercises:[
    {said:'bench press', match:'Bench Press (Barbell)', sets:[{count:1, reps:'12', lb:95}, {count:1, reps:'10', lb:115}, {count:1, reps:8, lb:135}], rest:120}, {said:'lateral raises', match:'Lateral Raise (Dumbbell)', sets:[{count:3, reps:'15', lb:null}], rest:null, superset:'a'}, {said:'push ups', match:'push up', sets:[{count:3, reps:'max'}], superset:'A'}, {said:'belt squat', match:'', muscle:'quads', equip:'Belt', sets:[{count:3, reps:'10'}], superset:'B'}]});
  assert.equal(w.op, 'create'); assert.equal(w.id, ''); assert.deepEqual(w.weekly, [0]); assert.deepEqual(w.exercises[0].sets.map(s => [s.reps, s.kg]), [['12', 95], ['10', 115], ['8', 135]]);
  assert.deepEqual(w.exercises.map(x => x.superset), ['', 'A', 'A', '']); assert.deepEqual([w.exercises[3].name, w.exercises[3].custom, w.exercises[3].muscle, w.exercises[3].equip], ['Belt squat', true, 'Quads', 'Other']); assert.deepEqual(w.doubt, []); assert.deepEqual(w.missing, []); assert.equal(w.exercises[1].rest, null);
  [w] = go('create a squat 5x5 workout', {op:'create', name:'Legs', weekly:['tuesday'], date:'2026-12-25', exercises:[{said:'squat', match:'Squat (Barbell)', sets:[{count:5, reps:'5', lb:225}], rest:180}]});
  assert.match(w.doubt[0], /225 lb, 180 s/); assert.deepEqual(w.weekly, []); assert.equal(w.date, '');
  [w] = go('create a squat workout at 100 kg, 5x5', {op:'create', name:'Legs', exercises:[{said:'squat', match:'Squat (Barbell)', sets:[{count:5, reps:'5', lb:220.5, note:'100 kg'}]}]}); assert.deepEqual(w.doubt, []); assert.equal(w.exercises[0].sets[0].kg, 220.5);
  [w] = go('create a workout with squat and dips', {op:'create', name:'X', exercises:[{said:'squat', match:'Squat (Barbell)', sets:[]}, {said:'dips', match:'Dips', sets:[{count:null, reps:null}]}]}); assert.equal(w.missing.length, 4); assert.equal(w.exercises[0].sets.length, 3);
  [w] = go('move bench to 145 on my push workout', {op:'replace', id:'r1', name:'Push', weekly:['monday'], start:'18:30', exercises:[{said:'Bench Press (Barbell) | 4 × 8 at 135 lb', match:'Bench Press (Barbell)', sets:[{count:4, reps:'8', lb:145}], rest:120}, {match:'Dips', sets:[{count:3, reps:'10'}], rest:90}]});
  assert.equal(w.op, 'replace'); assert.deepEqual(w.doubt, []); assert.deepEqual(w.weekly, [0]); assert.equal(w.exercises[0].said, '');
  assert.equal(go('change it', {op:'replace', id:'zz', exercises:[{match:'Dips'}]}).length, 0); assert.deepEqual(go('delete push', {op:'delete', id:'r1'}), [{op:'delete', id:'r1', name:'Push'}]);
  const body = {question:'create a squat 5x5 workout', calendar:{events:[]}, muscu:{library, routines}};
  model = {workout:true, reply:'Here is your workout.', items:[{op:'create', name:'Legs', exercises:[{said:'squat', match:'Squat (Barbell)', sets:[{count:5, reps:'5'}]}]}]};
  let r = await (await call('ask', {method:'POST', body})).json(); assert.equal(r.workouts[0].exercises[0].sets.length, 5); assert.equal(r.answer, 'Here is your workout.'); assert.match(groq.messages[0].content, /EXACTLY as described/);
  model = {workout:false, answer:'A normal answer.', actions:[]}; r = await (await call('ask', {method:'POST', body})).json(); assert.equal(r.answer, 'A normal answer.'); assert.equal(r.workouts, undefined);
});
await test('learning: questions, plan, lesson and ideas are checked before reaching the page', async () => {
  const post = (path, body, jwt) => call('ai/' + path, {method:'POST', body, ...(jwt ? {jwt} : {})}), sent = () => JSON.parse(groq.messages[1].content);
  assert.equal((await post('questions', {want:''})).status, 400);
  await call('docs/paper', {method:'POST', body:{name:'Attention paper', kind:'livre'}}); await call('docs/paper/chunks?from=0', {method:'PUT', body:[['p. 1', 'Scaled dot-product attention. '.repeat(40)], ['p. 2', 'Multi-head attention lets the model attend to several positions. '.repeat(20)]]}); await call('docs/paper/done', {method:'POST', body:{}});
  model = {topic:'Transformers', questions:[{q:'Level?', options:['New', 'Some']}, {q:'No options', options:['only one']}, {q:'Goal?', options:['Build', 'Read']}, {q:'Time?', options:['1 h', '3 h']}, {q:'Too many', options:['a', 'b']}]};
  let r = await (await post('questions', {want:'transformers', docs:['paper', 'not-mine'], already:['PyTorch']})).json(); assert.equal(r.questions.length, 3); assert(r.questions.every(q => q.options.length > 1)); assert.equal(sent().documents[0].name, 'Attention paper');
  await post('questions', {want:'transformers', docs:['paper']}, other); assert.equal(sent().documents.length, 0);
  model = {topic:'Transformers', area:'nope', summary:'S', goal:'Ship it', deadline:'2020-01-01', lessons:[{title:'1. Attention', aim:'a', minutes:500, points:['x', 3]}, {title:'attention', minutes:30}, {title:'Heads', minutes:'33'}, {title:''}]};
  r = await (await post('plan', {want:'transformers', docs:['paper'], answers:[{q:'Level?', a:'Some'}, {q:'Skipped', a:''}], today:'2026-12-28', week:'5 h'})).json();
  assert.deepEqual(r.lessons, [{title:'Attention', aim:'a', minutes:120, points:['x'], from:''}, {title:'Heads', aim:'', minutes:35, points:[], from:''}]); assert.equal(r.area, 'curiosity'); assert.equal(r.deadline, ''); assert.equal(sent().answers.length, 1); assert.match(sent().documents[0].text, /Multi-head/);
  model = {topic:'X', lessons:[]}; assert.equal((await post('plan', {want:'x y'})).status, 502);
  model = {topic:'X', lessons:[], note:'I can’t help with that.'}; assert.equal((await (await post('plan', {want:'x y'})).json()).note, 'I can’t help with that.');
  assert.equal((await post('lesson', {})).status, 400);
  model = {ideas:[{title:'A', why:'b', want:'c'}, {title:''}, {title:'B'}]}; assert.equal((await (await post('ideas', {})).json()).ideas.length, 2);
  await call('docs/paper', {method:'DELETE'});
});
await test('learning from files: the whole file feeds the plan, each lesson gets its exact pages', async () => {
  const {skim, pagesOf} = await import('./lib/docs.mjs'), db = d1(), e = {...env, DB:db}, api = (p, o = {}) => call(p, {...o, e}), sent = () => JSON.parse(groq.messages[1].content);
  const pages = Array.from({length:40}, (_, i) => ['p. ' + (i + 1), 'Page ' + (i + 1) + ' explains topic number ' + (i + 1) + ' in depth. ' + ('Detail ' + (i + 1) + '. ').repeat(70)]);
  await api('docs/book', {method:'POST', body:{name:'RL book', kind:'livre', course:'RL'}}); await api('docs/book/chunks?from=0', {method:'PUT', body:pages}); await api('docs/book/done', {method:'POST', body:{}});
  let [f] = await skim(db, 'client@exemple.fr', ['book'], 6000); if (!f) { const u = (await db.prepare('SELECT user FROM docs').first()).user; [f] = await skim(db, u, ['book'], 6000); }
  assert(f.body.length <= 6000); for (const n of [1, 13, 25, 37]) assert(f.body.includes('(p. ' + n + ')') || f.body.includes('p. ' + (n + 1)), 'page ' + n);
  const user = (await db.prepare('SELECT user FROM docs').first()).user, got = await pagesOf(db, user, 'RL', 'RL book, p. 12–14');
  assert.equal(got[0].loc, 'p. 12–14'); assert(got[0].body.includes('topic number 13') && !got[0].body.includes('topic number 15')); assert.equal((await pagesOf(db, user, 'RL', '')).length, 0); assert.equal((await pagesOf(db, user, 'Other', 'RL book, p. 1')).length, 0); assert.equal((await pagesOf(db, 'x@y.z', 'RL', 'RL book, p. 1')).length, 0);
  // The lesson: from its exact pages, cut in parts when long, kept, and never lost when he leaves.
  const calls = [], say = [{text:'Ten tries is {{sqrt(4)}} times five.', focus:[0, 9]}, {text:'**Bold** idea — clear.', focus:[1]}], S = {lang:'en', steps:[{type:'guess', say:'Two arms.', ask:'Which one?', options:['A', 'B', 'C'], right:1, why:'B is {{100*2/8|0}} percent.'}, {type:'show', picture:{kind:'bars', items:[{label:'A', value:'{{1/4}}'}, {label:'B', value:0.5}]}, say}, {type:'show', picture:{kind:'nope'}, say:['Plain line, no picture.']}, {type:'explain', ask:'Why?', expect:['x']}, {type:'order', ask:'Order?', items:['one', 'two', 'three'], why:'w'}, {type:'check', ask:'Sum?', options:['3', '4', '5'], right:0, why:'w'}, {type:'check', ask:'Broken?', options:['{{1/0}}', 'b'], right:0, why:'w'}], end:'Keep this.'};
  const ai = {...e, GROQ_API_KEY:'', AI:{run:async (m, o) => { const sys = o.messages[0].content, u = JSON.parse(o.messages[1].content); calls.push([sys.slice(0, 120), u]); return {response:JSON.stringify(/You write the script/.test(sys) ? S : /You are the voice/.test(sys) ? {lines:[{id:'1.0', text:'So look, ten tries. That is 2 times five, nothing more.'}, {id:'1.1', text:'This one invents the number 99 out of nowhere, sadly.'}]} : {answers:[{id:0, right:1, clear:true}, {id:4, right:1, clear:true}], orders:[{id:3, order:[2, 1, 0], clear:true}], lines:[{id:'2.0', text:'A corrected plain line for him.'}], code:[]})}; }}};
  const les = (o, jwt) => call('ai/lesson', {method:'POST', body:{chapter:'c1', made:true, title:'Bandits', course:'RL', topic:'RL', from:'RL book, p. 12–14', points:['topic'], ...o}, e:ai, ...(jwt ? {jwt} : {})}), made = await (await les({})).json(), st = made.script.steps;
  assert.match(calls[0][1].source.text, /topic number 14/); assert(!calls[0][1].source.text.includes('topic number 15')); assert.equal(made.parts, 1);
  assert.deepEqual(st.map(s => s.type), ['guess', 'show', 'show', 'order', 'check']); assert.equal(st[0].why, 'B is 25 percent.'); assert.equal(st[1].picture.items[0].value, .25); assert.deepEqual(st[1].say[0], {text:'So look, ten tries. That is 2 times five, nothing more.', focus:[0]}); assert.equal(st[1].say[1].text, 'Bold idea, clear.'); assert.equal(st[2].say[0].text, 'A corrected plain line for him.'); assert.equal(st[4].skip, true); assert(!st[0].skip); assert.equal(made.script.end, 'Keep this.');
  assert.deepEqual(st[3].items, ['one', 'two', 'three']); assert.equal(calls.find(c => /proofread/.test(c[0]))[1].questions[0].right, undefined);
  const kept = await (await api('text/v-c1')).json(); assert.equal(kept.parts[0].steps.length, 5); assert.match(await (await api('text/c1')).text(), /corrected plain line/); assert.equal((await api('text/v-c1', {jwt:other})).status, 404);
  assert.equal((await (await les({quiz:true, chapter:'c3'})).json()).script.steps.filter(s => s.type === 'explain').length, 1);
  await api('text/c2', {method:'PUT', body:'A long chapter sentence about caching. '.repeat(700), headers:{'content-type':'text/plain'}}); const two = await (await les({chapter:'c2', made:false, from:'', course:'Other', part:1})).json(); assert(two.parts > 2 && two.part === 1); assert.match(calls.filter(c => /script/.test(c[0])).at(-1)[1].part, /^2 of/); assert.match(await (await api('text/c2')).text(), /^A long chapter/);
  await api('text/c2', {method:'DELETE'}); assert.equal((await api('text/v-c2')).status, 404);
  model = {topic:'RL', lessons:[{title:'Bandits', from:'RL book, p. 1–4'}]}; const r = await (await api('ai/plan', {method:'POST', body:{want:'the file', docs:['book']}})).json(); assert.equal(r.lessons[0].from, 'RL book, p. 1–4'); assert(sent().documents[0].text.length > 15000);
});
await test('Aronai: to-do and learning proposals are cleaned like the others', async () => {
  model = {answer:'Here:\n\n```python\nprint("hi")\n```', actions:[{type:'task', title:'Send report', due:'tomorrow'}, {type:'task', title:''}, {type:'done', id:'t2'}, {type:'learn', topic:'Rust'}, {type:'wipe'}, {type:'remind', title:'Call bank', at:'2027-01-05T09:00', repeat:{unit:'week', every:1, days:['monday', 'thu']}, alerts:[15, '0', -3]}, {type:'remind', title:'No date', at:'soon', repeat:{unit:'day'}}, {type:'settings', minutes_per_day:9999, theme:'dark', earliest:'25:00'}, {type:'settings'}, {type:'work_hours', days:['monday'], start:'09:00', end:'08:00'}, {type:'weekly', title:'Yoga', days:['sat'], start:'10:00', end:'11:00'}]};
  const r = await (await call('ask', {method:'POST', body:{question:'plan my evening', calendar:{events:[]}, topics:['Rust: 1 of 4 lessons learned']}})).json();
  assert.deepEqual(r.actions, [{type:'task', title:'Send report', due:''}, {type:'done', id:'t2'}, {type:'learn', topic:'Rust'}, {type:'remind', title:'Call bank', body:'', at:'2027-01-05T09:00', repeat:{u:'week', n:1, d:[0, 3]}, alerts:[15, 0]}, {type:'remind', title:'No date', body:'', at:'', repeat:null, alerts:[0]}, {type:'settings', minutes_per_day:600, theme:'dark'}, {type:'weekly', title:'Yoga', days:[5], start:'10:00', end:'11:00'}]); assert.match(r.answer, /```python\nprint/); assert.deepEqual(JSON.parse(groq.messages[1].content).topics, ['Rust: 1 of 4 lessons learned']);
});
await test('reminders: one sentence, repeats and month ends', () => {
  const now = '2026-12-28T22:39', p = t => Core.parseRemind(t, now), at = t => p(t).at;
  assert.deepEqual([p('Call the bank tomorrow at 10am, 15 minutes before').title, at('Call the bank tomorrow at 10am, 15 minutes before'), p('Call the bank tomorrow at 10am, 15 minutes before').alerts], ['Call the bank', '2026-12-29T10:00', [15]]);
  assert.equal(at('in 20 minutes check the oven'), '2026-12-28T22:59'); assert.equal(at('call mom tonight'), '2026-12-28T23:00'); assert.equal(at('buy milk'), ''); assert.deepEqual(p('take creatine every day at 8am').repeat, {u:'day', n:1});
  assert.deepEqual([at('Gym bag every Monday and Thursday at 7am'), p('Gym bag every Monday and Thursday at 7am').repeat.d], ['2026-12-31T07:00', [0, 3]]); assert.deepEqual(p('dentist friday 3:30pm 1 day and 1 hour before').alerts, [1440, 60]);
  assert.deepEqual([p('Pay rent on the 1st at 9am every month').title, at('Pay rent on the 1st at 9am every month'), at('renew pass on the 30th')], ['Pay rent', '2027-01-01T09:00', '2026-12-30T09:00']); assert.equal(at('pay rent on the 31st'), '2026-12-31T09:00'); assert.equal(p('email Sam an hour before my interview').sure, false); assert.equal(p('Groceries\n- eggs\nsaturday morning').sure, false); assert.equal(p('https://a.com/x').sure, true);
  assert.deepEqual(Core.occurrences('2027-01-31T09:00', {u:'month', n:1}, '2027-01-01T00:00', '2027-04-30T23:00'), ['2027-01-31T09:00', '2027-02-28T09:00', '2027-03-31T09:00', '2027-04-30T09:00']);
  assert.deepEqual(Core.occurrences('2026-12-28T07:00', {u:'week', n:2, d:[0, 3]}, '2027-01-01T00:00', '2027-01-20T00:00'), ['2027-01-11T07:00', '2027-01-14T07:00']);
  assert.deepEqual(Core.occurrences('2026-12-29T09:00', {u:'min', n:240, f:'09:00', t:'18:00', d:[1]}, '2026-12-28T22:00', '2027-01-04T00:00'), ['2026-12-29T09:00', '2026-12-29T13:00', '2026-12-29T17:00']);
  assert.equal(Core.nextTime('2026-12-01T09:00', null, now), '');
});
await test('spoken lessons: the app does the arithmetic, voice and tutor are checked', async () => {
  const {calc, fill, pieces, talk, picture} = await import('./lib/teach.mjs');
  assert(Math.abs(calc('sqrt(2*ln(11)/1)') - 2.18993) < 1e-4); assert.equal(calc('2^3^2'), 512); assert.equal(calc('-2^2'), -4); assert.equal(calc('max(1, 3) % 2'), 1);
  for (const bad of ['', '1+', 'alert(1)', '1/0', 'constructor(1)', '__proto__', 'a'.repeat(400)]) assert.equal(calc(bad), null, bad); assert.equal(fill('{{1000*1.05^2}} or {{1/3|3}}'), '1103 or 0.333');
  const long = 'Word one two. '.repeat(3000), p = pieces(long); assert(p.length > 3 && p.length <= 8); assert.equal(p.join(' ').replace(/\s/g, ''), long.replace(/\s/g, ''));
  assert.equal(talk({steps:[{type:'show', say:[{text:'It costs 5 dollars today.'}]}]}, {'0.0':'It is 7 dollars, my friend, today.'}).steps[0].say[0].text, 'It costs 5 dollars today.');
  assert.equal(picture({kind:'line', points:[[0, 1], [1, 2]]}), null); assert.equal(picture({kind:'flow', items:['a']}), null); assert.deepEqual(picture({kind:'grid', rows:[['1', 2], ['3']]}).rows, [['1', '2'], ['3', '']]);
  const sys = [], e = {...env, GROQ_API_KEY:'', AI:{run:async (m, o) => { if (m.includes('whisper')) { sys.push(o); return {text:' It is a wide curve. '}; } return {response:JSON.stringify({verdict:'great', say:[{text:'Yes, {{2+2}} is right.', focus:[7]}], picture:{kind:'flow', items:['a']}})}; }}}, wav = 'UklG' + 'A'.repeat(4000);
  assert.equal((await (await call('ai/hear', {method:'POST', body:{audio:wav, lang:'en-US'}, e})).json()).text, 'It is a wide curve.'); assert.equal(sys[0].language, 'en'); for (const audio of ['', 'x', '<script>'.repeat(500)]) assert.equal((await call('ai/hear', {method:'POST', body:{audio}, e})).status, 400);
  assert.deepEqual(await (await call('ai/tutor', {method:'POST', body:{mode:'judge', question:'Why?', said:'wide curve', expect:['wide']}, e})).json(), {verdict:'partly', say:[{text:'Yes, 4 is right.', focus:[]}], picture:null}); assert.equal((await call('ai/tutor', {method:'POST', body:{mode:'judge', question:'Why?'}, e})).status, 400);
});
await test('private page: PIN, limited tries, locked files, evening question, plan', async () => {
  const {mind, nudge, nextAt, local, danger, METHODS} = await import('./lib/mind.mjs'), db = d1(), e = {...env, DB:db}, api = (p, body, token, o = {}) => call('mind' + (p ? '/' + p : ''), {method:body === undefined ? 'GET' : 'POST', body, e, headers:token ? {'x-mind':token} : {}, ...o}), J = async r => (await r).json();
  assert.equal(nextAt('America/New_York', '22:00', Date.parse('2026-12-29T01:00:00Z')), Date.parse('2026-12-29T03:00:00Z')); assert.equal(nextAt('America/New_York', '22:00', Date.parse('2026-12-29T03:00:00Z')), Date.parse('2026-12-30T03:00:00Z')); assert.equal(local('America/New_York', nextAt('America/New_York', '22:00', Date.parse('2027-03-14T05:00:00Z'))).time, '22:00');
  assert.deepEqual(await J(api('')), {set:false}); assert.equal((await api('all')).status, 404); assert.equal((await api('pin', {pin:'12'})).status, 400);
  const {token} = await J(api('pin', {pin:'2580', tz:'America/New_York'})); assert.match(token, /^\w{48}$/); assert.equal((await api('all')).status, 423); assert.equal((await api('pin', {pin:'1111'})).status, 403); assert.equal((await api('all', undefined, token, {jwt:other})).status, 404);
  const f = (await J(call('files', {method:'POST', body:{name:'me.png', type:'image/png', size:3}, e}))).id; await call('files/' + f + '?n=0', {method:'PUT', body:'QUJD', headers:{'content-type':'text/plain'}, e}); await call('files/' + f + '/done', {method:'POST', body:{}, e});
  const g = await J(api('entry', {kind:'good', text:'Shipped the demo. https://a.com/x', files:[{id:f, name:'me.png', type:'image/png', size:3}]}, token)); assert.equal(g.risk, false); assert.deepEqual(g.entry.links, ['https://a.com/x']);
  assert.equal((await call('files/' + f, {e})).status, 404); assert.equal((await call('files/' + f, {e, headers:{'x-mind':token}})).status, 200); assert.equal((await J(call('files', {e}))).files.length, 0);
  assert.equal((await api('entry', {kind:'bad', text:''}, token)).status, 400); const b = await J(api('entry', {kind:'bad', text:'My manager ignored my work again.'}, token)); assert.equal((await J(api('entry', {kind:'bad', text:'I want to die'}, token))).risk, true); assert(danger('je veux en finir avec la vie') && !danger('this bug is killing me'));
  assert.deepEqual(await J(api('plan', {}, token)), {risk:true, plan:null}); const all = await J(api('all', undefined, token)), bad = all.entries.find(x => x.text === 'I want to die'); await call('mind/entry/' + bad.id, {method:'DELETE', e, headers:{'x-mind':token}});
  model = {struggles:[{name:'Feeling unseen', fix:'Say it in one sentence.', method:'talk', weapon:g.entry.id, proof:'You shipped the demo.', pattern:'p'}, {name:'Made up', fix:'x', method:'crystals', weapon:'nope', proof:'Invented.'}], actions:[{title:'Write the sentence', how:'Open notes.', struggle:0}, {title:'Say it', how:'Tomorrow.', struggle:0}], message:'Go.'};
  const plan = (await J(api('plan', {}, token))).plan; assert.deepEqual(plan.struggles.map(s => [s.method, s.proof]), [['talk', 'You shipped the demo.'], ['solve', '']]); assert.equal(plan.actions[0].struggle, plan.struggles[0].id); assert(plan.actions[1].day > plan.actions[0].day); assert(!JSON.stringify(groq.messages[1].content).includes('2580'));
  model = {...model, struggles:[{...model.struggles[0], id:plan.struggles[0].id, name:'Unseen at work'}], actions:[{title:'Another', how:'h', struggle:0}]}; const next = (await J(api('plan', {}, token))).plan; assert.equal(next.struggles[0].id, plan.struggles[0].id); assert.equal(next.actions[0].title, 'Write the sentence');
  await api('action', {title:'Write the sentence', helped:'yes'}, token); const st = await J(api('')); assert(st.done && st.entries === 2 && !JSON.stringify(st).includes('demo'));
  // The calm coach knows nothing about him without the PIN, and never coaches someone in danger.
  model = {say:['Breathe.'], next:'Drink water'}; assert.deepEqual((await J(api('calm', {feeling:'anger', said:'He lied to me'}))).say, ['Breathe.']); assert(!groq.messages[1].content.includes('demo')); await api('calm', {feeling:'anger', said:'He lied to me'}, token); assert(groq.messages[1].content.includes('demo')); assert.equal((await J(api('calm', {said:'I will kill myself'}))).risk, true);
  assert.equal((await api('panic', {feeling:'anger', before:9, after:4})).status, 200); model = {answer:'ok', actions:[]}; await call('ask', {method:'POST', body:{question:'plan my evening', calendar:{events:[]}}, e}); assert.match(JSON.parse(groq.messages[1].content).private_page.working_on[0], /Unseen at work/);
  // Five wrong PINs, then waiting; the right one does not pass meanwhile. Signing in again allows a new one.
  for (let i = 0; i < 5; i++) assert.equal((await api('open', {pin:'0000'})).status, 403); assert.equal((await api('open', {pin:'2580'})).status, 429);
  const u = (await db.prepare('SELECT user FROM mind_set').first()).user, now = Date.now() / 1000; assert.equal((await mind(db, u, 'POST', 'pin', {pin:'4321'}, '', e, now - 4000)).status, 403); const re = await mind(db, u, 'POST', 'pin', {pin:'4321'}, '', e, now - 60); assert.equal(re.status, 200); assert.equal((await mind(db, u, 'POST', 'open', {pin:'4321'}, '', e, 0)).status, 200);
  await api('lock', {}, re.body.token); assert.equal((await api('all', undefined, re.body.token)).status, 423);
  // The evening question comes only when nothing was written that day.
  const count = async () => { const sent = [], keep = globalThis.fetch; globalThis.fetch = async (x, o) => { sent.push(String(x)); return new Response('', {status:201}); }; await db.prepare('UPDATE mind_set SET ask = ?, act = NULL').bind(Date.now() - 1000).run(); await nudge(db, e); globalThis.fetch = keep; return sent.length; };
  const pair = await crypto.subtle.generateKey({name:'ECDH', namedCurve:'P-256'}, true, ['deriveBits']), b64u = x => Buffer.from(x).toString('base64url'); await db.prepare('INSERT INTO subs (endpoint, user, json) VALUES (?, ?, ?)').bind('https://fcm.googleapis.com/x', u, JSON.stringify({endpoint:'https://fcm.googleapis.com/x', keys:{p256dh:b64u(await crypto.subtle.exportKey('raw', pair.publicKey)), auth:b64u(new Uint8Array(16))}})).run();
  assert.equal(await count(), 0); await db.prepare("DELETE FROM mind WHERE kind IN ('good', 'bad')").run(); assert.equal(await count(), 1); assert((await db.prepare('SELECT ask FROM mind_set').first()).ask > Date.now()); assert(Object.values(METHODS).every(m => m.length === 3 && m.every(Boolean)));
});
await test('page: no function is defined twice', () => {
  const s = fs.readFileSync('index.html', 'utf8'), seen = {}; for (const [, n] of s.matchAll(/^  (?:async )?function (\w+)/gm)) seen[n] = (seen[n] || 0) + 1;
  assert.deepEqual(Object.keys(seen).filter(n => seen[n] > 1), []);
});
await test('attached files: any type, whole, private, never run on the site', async () => {
  const db = d1(), e = {...env, DB:db}, api = (p, o = {}) => call(p, {...o, e}), data = Buffer.from(Array.from({length:2000}, (_, i) => i % 251)), piece = b => ({method:'PUT', body:b.toString('base64'), headers:{'content-type':'text/plain'}});
  const start = async (name, type, size = data.length) => (await (await api('files', {method:'POST', body:{name, type, size}})).json()).id, id = await start('a "b"/plan.pdf', 'application/pdf');
  assert.equal((await api('files/' + id)).status, 404); assert.equal((await api('files/' + id + '?n=0', piece(data.subarray(0, 1200)))).status, 200); assert.equal((await api('files/' + id + '?n=1', piece(data.subarray(1200)))).status, 200); assert.equal((await api('files/' + id + '?n=2', {method:'PUT', body:'<script>', headers:{'content-type':'text/plain'}})).status, 400); assert.equal((await api('files/' + id + '/done', {method:'POST', body:{}})).status, 200);
  const r = await api('files/' + id); assert.deepEqual(Buffer.from(await r.arrayBuffer()), data); assert.equal(r.headers.get('content-type'), 'application/pdf'); assert.match(r.headers.get('content-disposition'), /^inline/); assert.match((await api('files/' + id + '?save')).headers.get('content-disposition'), /^attachment/);
  assert.equal((await api('files/' + id, {jwt:other})).status, 404); await api('files/' + id, {method:'DELETE', jwt:other}); assert.equal((await api('files/' + id)).status, 200); assert.equal((await call('files/' + id, {e, jwt:null})).status, 401);
  const html = await start('x.html', 'text/html', 3); await api('files/' + html + '?n=0', piece(Buffer.from('<b>'))); await api('files/' + html + '/done', {method:'POST', body:{}}); const h = await api('files/' + html); assert.equal(h.headers.get('content-type'), 'application/octet-stream'); assert.match(h.headers.get('content-disposition'), /^attachment/);
  const short = await start('s.bin', 'x/y', 50); await api('files/' + short + '?n=0', piece(Buffer.from('abc'))); assert.equal((await api('files/' + short + '/done', {method:'POST', body:{}})).status, 422); assert.equal((await (await api('files')).json()).files.length, 2);
  assert.equal((await api('files', {method:'POST', body:{name:'big', type:'a/b', size:3e7}})).status, 413); await api('files/' + id, {method:'DELETE'}); assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM pieces WHERE file = ?').bind(id).first()).n, 0);
});
await test('link preview: title, text and picture, safe addresses only', async () => {
  const {parsePage, preview} = await import('./lib/preview.mjs');
  assert.deepEqual(parsePage('<title>Plain</title><meta content="It&#39;s <b>good</b> &amp; short" property="og:description"><meta property="og:title" content="Real title"><meta name="twitter:image" content="/p.png">', 'https://a.com/x/'), {title:'Real title', desc:"It's good & short", image:'https://a.com/p.png', site:''});
  assert.equal(parsePage('<meta property="og:image" content="https://localhost/x.png">', 'https://a.com').image, '');
  for (const bad of ['javascript:alert(1)', 'https://localhost/', 'https://10.0.0.1/', 'file:///etc/passwd', '']) assert.equal(await preview(bad), null, bad);
  const keep = globalThis.fetch, seen = []; globalThis.fetch = async u => { seen.push(String(u)); return String(u).includes('hop') ? new Response(null, {status:302, headers:{location:'http://127.0.0.1/'}}) : new Response('<meta property="og:title" content="Hello">', {headers:{'content-type':'text/html'}}); };
  assert.equal((await preview('http://a.com/p')).title, 'Hello'); assert.equal((await preview('https://a.com/hop')).title, ''); assert(!seen.some(u => u.includes('127.0.0.1'))); globalThis.fetch = keep;
});
await test('no French left in what the user or the AI reads', () => {
  const words = /\b(?:séance|matière|étudiant|réglages|semaine|aucune?|votre|cette|avec|pour les|n’est|qu’il)\b/i;
  for (const f of ['lib/ai.mjs', 'lib/read.mjs', 'guide.js', 'images.js', 'widget/aronastan.js', 'manifest.webmanifest', 'worker.mjs', 'lib/widgets.mjs']) fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => { const code = l.replace(/^\s*(?:\/\/|\*|\/\*).*$/, '').replace(/\s\/\/ .*$/, ''); assert(!words.test(code), f + ':' + (i + 1) + ' ' + code.trim().slice(0, 90)); });
  assert(!/metanoia/i.test(html + fs.readFileSync('worker.mjs', 'utf8') + fs.readFileSync('wrangler.jsonc', 'utf8') + fs.readFileSync('sw.js', 'utf8')));
});
await test('recherche par le sens : trouve sans mot commun, par personne, et s’efface avec le document', async () => {
  // Faux modèle : une dimension par idée. Le vrai rapproche « vitre du voisin » de « dommage causé par l'enfant ».
  const ideas = [/enfant|fils|parents/i, /dommage|cassé|vitre|voisin/i, /bail|loyer|appart/i, /vol|soustraction/i], vec = t => { const v = ideas.map(r => r.test(t) ? 1 : 0); return v.some(Boolean) ? v : [0, 0, 0, 0.01]; };
  const store = new Map(), cos = (a, b) => a.reduce((t, x, i) => t + x * b[i], 0) / (Math.hypot(...a) * Math.hypot(...b) || 1);
  let down = false, asked = 0;
  const e = {...env, GROQ_API_KEY:'', AI:{run:async (m, o) => { if (o.text) { asked++; if (down) throw new Error('3040 capacity'); return {data:o.text.map(vec)}; } return {response:/^TITLE:/m.test(o.messages[0].content) ? 'TITRE: Responsabilité\n- Une règle complète et utile.\nMOTS: x' : '{"summary":"Un code."}'}; }},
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
await test('lecture : Aronai lit chaque partie, saute le sommaire, reprend après une limite, puis fait le bilan', async () => {
  const db = env.DB, seen = []; let mode = 'ok';
  const e = {...env, AI:{run:async (m, o) => {
    const user = o.messages[1].content, sys = o.messages[0].content;
    if (mode === 'quota') throw new Error('4006: you have used up your daily free allocation of 10,000 neurons');
    if (mode === 'vide') return {response:'désolé'};
    if (/^TITLE:/m.test(sys)) { seen.push(user); const a = user.match(/ARTICLE \d+/g) || ['?']; return {choices:[{message:{content:'TITRE: ' + a[0] + ' à ' + a.at(-1) + '\n' + a.map(x => '- ' + x + ' : une règle complète.').join('\n') + '\nMOTS: chantage, arnaque'}}]}; }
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
  mode = 'ok'; const [a, b, c] = await Promise.all([learn(), learn(), learn()]); assert.equal(Math.max(a.done, b.done, c.done), 3);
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
    const g = {...env, AI:{run:async (m, o) => { if (/help an assistant find the answer/.test(o.messages[0].content)) { if (!want) throw new Error('panne'); return {response:JSON.stringify(want)}; } sent = JSON.parse(o.messages[1].content); return {response:'{"answer":"ok","sources":[1]}'}; }}, GROQ_API_KEY:''};
    const out = await (await call('ask', {method:'POST', body:{question, recent, calendar:{events:[]}}, e:g})).json(); globalThis.fetch = keep; return {sent, out}; };
  let x = await ask('Résume-moi COCC', {about:'documents', whole:true, docs:[1], words:[]}); assert.equal(x.sent.documents[0].where, 'reading summary'); assert.match(x.sent.documents[0].text, /Un code sur les contrats[\s\S]*Les contrats \(p\. 2\)[\s\S]*Reading notes[\s\S]*ARTICLE 120/); assert(x.sent.library.some(l => /COCC.*topics: contrat.*read in full/.test(l))); assert.equal(x.out.sources[0].name, 'COCC');
  x = await ask('de quoi parle ce document ?', null); assert.match(x.sent.documents[0].text, /Un code sur les contrats/);
  x = await ask('Et dans quel délai pour l’article 77 ?', null); assert.match(x.sent.documents[0].text, /ARTICLE 77\n[\s\S]*78 mois/);
  x = await ask('on m’a fait du chantage', {about:'documents', words:['violence', 'dol']}); assert(x.sent.documents.some(f => /reading notes/.test(f.where)));
  x = await ask('à quoi sert le bouton Annuler ?', {about:'appli', words:['contrat']}); assert.equal(x.sent.documents.length, 0);
  x = await ask('Mon planning demain ?', {about:'planning', words:['contrat']}); assert.equal(x.sent.documents.length, 0);
  assert(JSON.stringify((await ask('explique les contrats', {words:['contrat', 'obligation', 'parties', 'délai']})).sent.documents).length < 14000);
  // Réponse en texte libre, ou numéros d'article à la place des sources : rien n'est perdu.
  const free = {...env, GROQ_API_KEY:'', AI:{run:async (m, o) => ({response:/help an assistant find the answer/.test(o.messages[0].content) ? '{"about":"documents"}' : reply1})}}; let reply1 = '## Réponse\n1️⃣ **Le délai** est de 78 mois [1].\n\n**Sources**\n- Article 77 [1]';
  let y = await (await call('ask', {method:'POST', body:{question:'que dit l’article 77 ?', calendar:{events:[]}}, e:free})).json(); assert.equal(y.answer, '**Réponse**\n1 **Le délai** est de 78 mois [1].'); assert.equal(y.sources.length, 1);
  reply1 = '{"answer":"Voir le 77.","sources":[77]}'; y = await (await call('ask', {method:'POST', body:{question:'que dit l’article 77 ?', calendar:{events:[]}}, e:free})).json(); assert.match(y.sources[0].text, /^ARTICLE 77/);
  // Trois réponses inutilisables : la partie est laissée de côté, puis relue sur demande.
  await call('docs/td', {method:'POST', body:{name:'TD', kind:'devoir', course:'Droit civil'}}); await call('docs/td/chunks?from=0', {method:'PUT', body:[['', 'Exercice 1. Expliquez la notion de cause dans le contrat de vente et donnez un exemple tiré du cours.']]}); await call('docs/td/done', {method:'POST', body:{}});
  const td = async (q = '') => (await call('docs/td/learn' + q, {method:'POST', body:{}, e})).json();
  mode = 'vide'; for (let i = 0; i < 6; i++) r = await td(); assert.equal(r.state, 'fini'); assert.equal((await (await call('docs/td/notes')).json()).missed, 1);
  mode = 'ok'; r = await td('?again=1'); assert.equal(r.done, 1); r = await td(); assert.equal(r.state, 'fini'); assert.equal((await (await call('docs/td/notes')).json()).missed, 0);
  x = await ask('Aide-moi pour l’exercice du TD', {about:'documents', docs:[1], words:['cause']}); assert(x.sent.documents.some(f => f.where === 'full text' && /notion de cause/.test(f.text)));
  // Appli fermée : la tâche planifiée termine la lecture, sauf si l'IA est coupée.
  await call('docs/td/learn?again=1', {method:'POST', body:{}, e:{...e, AI:{run:async () => { throw new Error('capacity'); }}}});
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
await test('bibliothèque en panne : le planning et Aronai continuent', async () => {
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
    muscu:{program:[{id:'p1', name:'Push', days:[(dow + 1) % 7], start:'19:00', dur:75, exercises:[]}], logs:[{date:today, done:true, name:'Pull', entries:[{name:'Lat Pulldown (Cable)', sets:[{ok:true, r:10, w:50}, {ok:true, r:10, w:50}]}]}], custom:[]}};
  await call('state', {method:'PUT', body:state, headers:{'x-base-version':'0'}, e});
  const {token} = await (await call('widgets', {method:'POST', body:{}, e})).json(); assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  const list = (await (await call('widgets', {e})).json()).links; assert.equal(list.length, 1); assert(!JSON.stringify(list).includes(token));
  await call('widgets/scores', {method:'PUT', body:{x:41.6, y:'abc'}, e});
  // Aucun en-tête de connexion : le lien suffit, et seulement pour lire.
  const open = (path, init) => worker.fetch(new Request('https://app.test/api/w/' + path, init), e), x = await (await open(token + '/data?d=' + today)).json();
  assert.deepEqual(x.days[0].items.map(i => i.title), ['Droit pénal, TD', 'Learn Le vol']); assert.equal(x.days[1].items.length, 2); assert.equal(x.days[1].items[1].title, 'Push'); assert.equal(x.days[1].items[1].end, '20:15');
  assert.deepEqual(x.exams.map(i => [i.title, i.score]), [['Partiel', 42]]); assert.equal(x.muscu.sessions, 1); assert.equal(x.muscu.zones.dorsaux, 1); assert.deepEqual(x.muscu.next, {name:'Push', date:plus(1), start:'19:00'});
  assert(!JSON.stringify(x).includes('@'), 'aucune adresse e-mail'); assert(fs.existsSync('widget/' + x.image.file));
  const ics = await (await open(token + '/calendar.ics')).text();
  assert(ics.includes('DTSTART:' + today.replace(/-/g, '') + 'T090000\r\n')); assert(ics.includes('LOCATION:B\\; 204')); assert(ics.includes('SUMMARY:Goal: Partiel')); assert(ics.includes('RRULE:FREQ=WEEKLY;BYDAY=')); assert(!ics.includes('Manqué')); assert.equal(ics.split('BEGIN:VEVENT').length, ics.split('END:VEVENT').length);
  for (const l of foldLine('é'.repeat(200)).split('\r\n')) assert(Buffer.byteLength(l) <= 75);
  assert.match(await (await open(token + '/script')).text(), /^\/\/ Aronastan/); assert.equal((await open(token + '/f/corps/dorsaux-1.png')).status, 200);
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
console.log('\nTous les tests passent.');
