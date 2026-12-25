// Widgets iPhone (via l'appli Scriptable) et agenda abonné : lecture seule, par un lien secret propre à chaque personne.
// Ces adresses (/api/w/…) ne passent pas par la connexion : seul le lien, impossible à deviner, donne accès.
import Core from '../core.js';
import Body from '../corps.js';
import Images from '../images.js';

const TASKS = {lire:'Lire', resumer:'Résumer', exercer:"S'exercer", reviser:'Rappel', annale:'Sujet blanc', affuter:'Affûtage', eclair:'Révision éclair'};
const DAY = /^\d{4}-\d\d-\d\d$/, MAX_LINKS = 6;
const pad = n => String(n).padStart(2, '0'), hm = t => { const [h, m] = String(t || '0:0').split(':').map(Number); return h * 60 + (m || 0); }, clock = m => pad(Math.floor(m / 60) % 24) + ':' + pad(m % 60);
const dow = k => (new Date(k + 'T12:00:00Z').getUTCDay() + 6) % 7, valid = k => DAY.test(k || '') && !isNaN(Date.parse(k)) && new Date(k + 'T12:00:00Z').toISOString().slice(0, 10) === k;
const sha = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');

export async function listLinks(db, user) { return (await db.prepare('SELECT substr(hash, 1, 12) AS id, created, seen FROM links WHERE user = ? ORDER BY created DESC').bind(user).all()).results; }
export async function newLink(db, user) {
  const token = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  // Seule l'empreinte est gardée : le lien complet n'est montré qu'à sa création.
  await db.prepare('INSERT INTO links (hash, user, created, seen) VALUES (?, ?, ?, ?)').bind(await sha(token), user, new Date().toISOString(), '').run();
  await db.prepare('DELETE FROM links WHERE user = ?1 AND hash NOT IN (SELECT hash FROM links WHERE user = ?1 ORDER BY created DESC LIMIT ?2)').bind(user, MAX_LINKS).run();
  return token;
}
export const dropLinks = (db, user) => db.prepare('DELETE FROM links WHERE user = ?').bind(user).run();
// Indices de préparation, calculés par l'appli : { id d'examen : score }.
export async function saveScores(db, user, scores) {
  const out = {}; for (const [k, v] of Object.entries(scores || {}).slice(0, 60)) if (k.length <= 80 && Number.isFinite(+v)) out[k] = Math.max(0, Math.min(100, Math.round(+v)));
  await db.prepare('INSERT INTO scores (user, json) VALUES (?, ?) ON CONFLICT (user) DO UPDATE SET json = excluded.json').bind(user, JSON.stringify(out)).run();
}

// Comme dans l'appli : « Lire La complicité », « Rappel, La complicité ».
const title = e => e.chapterId ? (TASKS[e.task] || 'Réviser') + (['lire', 'resumer'].includes(e.task) ? ' ' : ', ') + (e.chapterName || e.title || '') : e.title || 'Événement';
const slots = (state, k) => [
  ...(state.settings?.reserved || []).filter(r => +r.day === dow(k) && r.start && r.end && hm(r.end) > hm(r.start)).map(r => ({title:r.label || 'Créneau réservé', start:r.start, end:r.end, kind:'activite'})),
  ...(state.muscu?.program || []).filter(p => p.start && (p.days || []).includes(dow(k))).map(p => ({title:p.name, start:p.start, end:clock(hm(p.start) + (+p.dur || 60)), kind:'muscu'}))
];
const item = e => ({title:title(e).replace(/^Muscu · /, '').replace(' · ', ', ').slice(0, 90), start:e.allDay ? '' : e.start, end:e.allDay ? '' : e.end, kind:e.kind, ...(e.room ? {room:String(e.room).slice(0, 40)} : {}), ...(e.done ? {done:true} : {})});

export function summary(state, scores, today) {
  const events = Array.isArray(state?.events) ? state.events : [], days = [];
  for (let i = 0; i < 4; i++) {
    const k = Core.addKey(today, i);
    days.push({date:k, items:[...events.filter(e => e.date === k && !e.missed).map(item), ...slots(state, k)].sort((a, b) => hm(a.start) - hm(b.start)).slice(0, 14)});
  }
  const known = Object.keys(scores || {}).length > 0;
  const exams = events.filter(e => e.kind === 'examen' && e.date >= today).sort((a, b) => a.date + (a.start || '') < b.date + (b.start || '') ? -1 : 1)
    .filter(e => !known || scores[e.id] != null || !events.some(x => x.kind === 'examen' && scores[x.id] != null)).slice(0, 6)
    .map(e => ({title:String(e.title).slice(0, 80), date:e.date, start:e.allDay ? '' : e.start || '', room:String(e.room || '').slice(0, 40), score:scores?.[e.id] ?? null}));
  const from = Core.addKey(today, -dow(today)), to = Core.addKey(from, 6), logs = (state.muscu?.logs || []).filter(l => l.done), custom = Object.fromEntries((state.muscu?.custom || []).map(c => [Core.plain(c.name), c.muscle]));
  const t = Body.tally(logs, from, to, n => custom[Core.plain(n)] || ''), zones = {};
  for (const id of Body.order) if (t[id].times) zones[id] = Math.min(3, t[id].times);
  let next = null; for (let i = 0; i < 8 && !next; i++) { const k = Core.addKey(today, i), p = (state.muscu?.program || []).filter(p => p.start && (p.days || []).includes(dow(k)) && !(logs.some(l => l.date === k && l.name === p.name))).sort((a, b) => hm(a.start) - hm(b.start))[0]; if (p) next = {name:p.name, date:k, start:p.start}; }
  const top = Body.order.filter(id => t[id].times).sort((a, b) => t[b].times - t[a].times || t[b].sets - t[a].sets).slice(0, 4).map(id => ({name:Body.by[id].name, times:t[id].times}));
  // Une image différente chaque jour, la même sur tous les appareils.
  const n = Core.diffKeys ? Math.abs(Core.diffKeys('2026-01-01', today)) : 0, pic = Images.list[n * 37 % Images.list.length];
  return {v:1, today, days, exams, muscu:{sessions:logs.filter(l => l.date >= from && l.date <= to).length, zones, top, next}, image:{file:'images/' + pic.id + '.jpg', text:pic.text}};
}

const esc = s => String(s || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
// Une ligne d'agenda ne dépasse pas 75 octets.
export const foldLine = l => { const out = []; let cur = '', size = 0; for (const c of l) { const b = new TextEncoder().encode(c).length; if (size + b > 73) { out.push(cur); cur = ' '; size = 1; } cur += c; size += b; } out.push(cur); return out.join('\r\n'); };
export function calendar(state, today) {
  const at = (k, t) => k.replace(/-/g, '') + 'T' + t.replace(':', '') + '00', min = Core.addKey(today, -31), max = Core.addKey(today, 400), stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  // Heures « flottantes » : 14 h reste 14 h, comme dans l'appli, quel que soit le fuseau du téléphone.
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Metanoia//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Metanoia', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H'];
  const add = (uid, when, name, e = {}) => lines.push('BEGIN:VEVENT', 'UID:' + esc(uid) + '@metanoia', 'DTSTAMP:' + stamp, ...when, 'SUMMARY:' + esc(name), ...(e.room ? ['LOCATION:' + esc(e.room)] : []), ...(e.teacher ? ['DESCRIPTION:' + esc(e.teacher)] : []), 'END:VEVENT');
  for (const e of (state?.events || []).filter(e => valid(e.date) && e.date >= min && e.date <= max && !e.missed).slice(0, 3000)) {
    if (e.allDay || !e.start || !e.end) add(e.id, ['DTSTART;VALUE=DATE:' + e.date.replace(/-/g, ''), 'DTEND;VALUE=DATE:' + Core.addKey(e.date, 1).replace(/-/g, '')], title(e), e);
    else add(e.id, ['DTSTART:' + at(e.date, e.start), 'DTEND:' + at(hm(e.end) > hm(e.start) ? e.date : Core.addKey(e.date, 1), e.end)], (e.kind === 'examen' ? 'Examen : ' : '') + title(e), e);
  }
  const WD = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
  for (const p of state?.muscu?.program || []) if (p.start && (p.days || []).length) {
    const days = p.days.filter(d => d >= 0 && d < 7); let k = today; while (!days.includes(dow(k))) k = Core.addKey(k, 1);
    const end = hm(p.start) + (+p.dur || 60); add('muscu-' + p.id, ['DTSTART:' + at(k, p.start), 'DTEND:' + at(end >= 1440 ? Core.addKey(k, 1) : k, clock(end)), 'RRULE:FREQ=WEEKLY;BYDAY=' + days.map(d => WD[d]).join(',')], 'Muscu · ' + p.name);
  }
  lines.push('END:VCALENDAR'); return lines.map(foldLine).join('\r\n') + '\r\n';
}

const SAFE = {'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'no-referrer', 'X-Robots-Tag':'noindex'};
// /api/w/<lien>/(data|script|calendar.ics|f/<fichier>)
export async function open_(request, env, url, readState) {
  const no = () => new Response('', {status:404, headers:{...SAFE, 'Cache-Control':'no-store'}});
  const [, , , token = '', what = '', ...rest] = url.pathname.split('/');
  if (request.method !== 'GET' || !/^[A-Za-z0-9_-]{43}$/.test(token)) return no();
  const hash = await sha(token), link = await env.DB.prepare('SELECT user, seen FROM links WHERE hash = ?').bind(hash).first();
  if (!link) return no();
  const now = new Date().toISOString();
  if (what === 'f') {
    const file = rest.join('/'); if (!/^(?:corps|images)\/[a-z0-9-]+\.(?:png|jpg)$/.test(file)) return no();
    const r = await env.ASSETS.fetch(new Request(url.origin + '/widget/' + file)); return r.ok ? new Response(r.body, {headers:{...SAFE, 'Content-Type':file.endsWith('png') ? 'image/png' : 'image/jpeg', 'Cache-Control':'private, max-age=2592000'}}) : no();
  }
  if (what === 'script') { const r = await env.ASSETS.fetch(new Request(url.origin + '/widget/metanoia.js')); return r.ok ? new Response(r.body, {headers:{...SAFE, 'Content-Type':'text/plain; charset=utf-8', 'Cache-Control':'no-store'}}) : no(); }
  if (what !== 'data' && what !== 'calendar.ics') return no();
  // Dernière utilisation, notée une fois par heure au plus.
  if ((link.seen || '').slice(0, 13) !== now.slice(0, 13)) await env.DB.prepare('UPDATE links SET seen = ? WHERE hash = ?').bind(now, hash).run();
  const row = await readState(env.DB, link.user); let state = {}; try { state = JSON.parse(row?.json || '{}') || {}; } catch {}
  const asked = url.searchParams.get('d'), utc = now.slice(0, 10), today = valid(asked) && Math.abs(Date.parse(asked) - Date.parse(utc)) <= 2 * 864e5 ? asked : utc;
  if (what === 'calendar.ics') return new Response(calendar(state, today), {headers:{...SAFE, 'Content-Type':'text/calendar; charset=utf-8', 'Cache-Control':'no-store'}});
  let scores = {}; try { scores = JSON.parse((await env.DB.prepare('SELECT json FROM scores WHERE user = ?').bind(link.user).first())?.json || '{}'); } catch {}
  return Response.json(summary(state, scores, today), {headers:{...SAFE, 'Cache-Control':'no-store'}});
}
