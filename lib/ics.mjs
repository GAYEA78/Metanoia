// Lecture d'un agenda ICS : lignes repliées, fuseaux, événements répétés, exceptions.
const pad = n => String(n).padStart(2, '0');
const clean = s => (s || '').replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1').trim();
const DAY = 864e5, WD = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

const formats = new Map();
function wall(ms, tz) {
  let f = formats.get(tz);
  if (!f) { f = new Intl.DateTimeFormat('en-GB', {timeZone:tz, hourCycle:'h23', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit'}); formats.set(tz, f); }
  const p = Object.fromEntries(f.formatToParts(ms).map(x => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
}
const validTz = tz => { try { wall(0, tz); return true; } catch { return false; } };
function toUtc(w, tz) { let t = w - (wall(w, tz) - w); return w - (wall(t, tz) - t); }

// Toutes les heures sont ramenées à l'heure locale de l'étudiant, codée comme un temps UTC.
function when(prop, tz) {
  const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?$/.exec(prop.value.trim());
  if (!m) return null;
  const w = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0));
  if (!m[4]) return {t:w, day:true};
  if (m[7]) return {t:wall(w, tz)};
  const from = prop.params.TZID?.replace(/"/g, '');
  return {t:from && from !== tz && validTz(from) ? wall(toUtc(w, from), tz) : w};
}
function duration(s) {
  const m = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/.exec(s || '');
  return m ? ((+m[1] || 0) * 7 + (+m[2] || 0)) * DAY + (+m[3] || 0) * 36e5 + (+m[4] || 0) * 6e4 : 0;
}
function* repeat(rule, start, limit, tz) {
  const r = Object.fromEntries(rule.split(';').map(x => x.split('=')));
  const every = Math.max(1, +r.INTERVAL || 1), until = r.UNTIL ? when({value:r.UNTIL, params:{}}, tz) : null;
  const last = Math.min(limit, until ? until.t + (until.day ? DAY - 1 : 0) : Infinity);
  let left = +r.COUNT || Infinity;
  const days = r.BYDAY?.split(',').map(d => WD.indexOf(d.slice(-2))).filter(d => d >= 0);
  if (r.FREQ === 'WEEKLY' || r.FREQ === 'DAILY') {
    const monday = start - ((new Date(start).getUTCDay() + 6) % 7) * DAY;
    const weekly = r.FREQ === 'WEEKLY', set = days?.length ? days : weekly ? [new Date(start).getUTCDay()] : null;
    for (let t = start; t <= last && left > 0; t += DAY) {
      const n = weekly ? Math.floor((t - monday) / (7 * DAY)) : Math.round((t - start) / DAY);
      if (n % every || (set && !set.includes(new Date(t).getUTCDay()))) continue;
      left--; yield t;
    }
  } else if (r.FREQ === 'MONTHLY' || r.FREQ === 'YEARLY') {
    const d = new Date(start), step = every * (r.FREQ === 'YEARLY' ? 12 : 1);
    for (let i = 0; left > 0 && i < 600; i++) {
      const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + i * step, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes()));
      if (x > last) break;
      if (x.getUTCDate() !== d.getUTCDate()) continue;
      left--; yield +x;
    }
  } else yield start;
}

export function parseIcs(text, {tz, from, to}) {
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const raw = []; let cur = null, depth = 0;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { cur = {ex:[]}; depth = 0; continue; }
    if (!cur) continue;
    if (line === 'END:VEVENT') { raw.push(cur); cur = null; continue; }
    if (line.startsWith('BEGIN:')) { depth++; continue; }
    if (line.startsWith('END:')) { depth--; continue; }
    if (depth) continue;
    const m = /^([A-Za-z-]+)((?:;[^:;="]+=(?:"[^"]*"|[^:;]*))*):(.*)$/.exec(line);
    if (!m) continue;
    const prop = {value:m[3], params:Object.fromEntries([...m[2].matchAll(/;([^=]+)=("[^"]*"|[^:;]*)/g)].map(x => [x[1].toUpperCase(), x[2]]))};
    const name = m[1].toUpperCase();
    if (name === 'EXDATE') prop.value.split(',').forEach(v => cur.ex.push({value:v, params:prop.params})); else cur[name] = prop;
  }
  const lo = Date.parse(from), hi = Date.parse(to) + DAY, moved = new Set(), out = [];
  for (const e of raw) if (e['RECURRENCE-ID'] && e.UID) { const w = when(e['RECURRENCE-ID'], tz); if (w) moved.add(e.UID.value + '@' + w.t); }
  for (const e of raw) {
    if (!e.DTSTART || e.STATUS?.value === 'CANCELLED') continue;
    const s = when(e.DTSTART, tz); if (!s) continue;
    const f = e.DTEND && when(e.DTEND, tz);
    const len = Math.max(0, f ? f.t - s.t : e.DURATION ? duration(e.DURATION.value) : s.day ? DAY : 36e5);
    const title = clean(e.SUMMARY?.value).slice(0, 200) || 'Event', uid = (e.UID?.value || title + s.t).slice(0, 200);
    const desc = clean(e.DESCRIPTION?.value).split('\n').map(x => x.trim()).filter(Boolean);
    const named = desc.map(x => /^(?:organizers?|speakers?|instructors?|enseignants?|professeurs?|intervenants?|teachers?)\s*:\s*(.+)/i.exec(x)?.[1]).find(Boolean);
    // ADE écrit souvent le nom seul sur sa ligne : NOM PRENOM en capitales.
    const caps = desc.find(x => /^[A-ZÀ-Ý][A-ZÀ-Ý' -]{2,}\s+[A-ZÀ-Ý][A-Za-zÀ-ÿ' -]+$/.test(x) && x.length < 50 && !/\d/.test(x) && x.toLowerCase() !== title.toLowerCase());
    const base = {title, room:clean(e.LOCATION?.value).replace(/\n/g, ' ').slice(0, 120), teacher:(named || caps || '').slice(0, 80)};
    const skip = new Set(e.ex.flatMap(x => { const w = when(x, tz); return w ? [w.t] : []; }));
    const rec = e['RECURRENCE-ID'] && when(e['RECURRENCE-ID'], tz);
    const starts = e.RRULE && !rec ? repeat(e.RRULE.value, s.t, hi, tz) : [s.t];
    for (const t of starts) {
      if (t >= hi || t + len < lo || skip.has(t) || (!rec && moved.has(uid + '@' + t))) continue;
      const id = uid + (rec ? '@' + rec.t : e.RRULE ? '@' + t : '');
      const iso = x => new Date(x).toISOString();
      if (s.day) {
        for (let d = t, i = 0; d < t + Math.max(DAY, len) && i < 60; d += DAY, i++)
          if (d >= lo && d < hi) out.push({uid:id + (i ? '#' + i : ''), date:iso(d).slice(0, 10), allDay:true, ...base});
      } else {
        const end = Math.min(t + len, Date.parse(iso(t).slice(0, 10)) + DAY - 6e4);
        if (end > t) out.push({uid:id, date:iso(t).slice(0, 10), start:iso(t).slice(11, 16), end:iso(end).slice(11, 16), allDay:false, ...base});
      }
      if (out.length > 4000) return out;
    }
  }
  return out;
}

export function feedUrl(value) {
  let u; try { u = new URL(String(value).trim().replace(/^webcals?:/i, 'https:')); } catch { return null; }
  const h = u.hostname;
  if (u.protocol !== 'https:' || u.username || !h.includes('.') || /^[\d.]+$/.test(h) || h.includes(':') || /\.(local|internal|localhost)$/i.test(h)) return null;
  return u.href;
}
export async function readFeed(value, tz) {
  const url = feedUrl(value); if (!url) return {error:'url'};
  let res = null, next = url;
  // Chaque redirection est revérifiée avant d'être suivie.
  for (let i = 0; i < 5; i++) {
    res = await fetch(next, {redirect:'manual', signal:AbortSignal.timeout(15000), headers:{Accept:'text/calendar, */*;q=0.5'}});
    if (res.status < 300 || res.status > 399) break;
    next = feedUrl(new URL(res.headers.get('location') || '', next).href); if (!next) return {error:'url'};
  }
  if (!res.ok) return {error:'fetch'};
  if (+res.headers.get('content-length') > 4e6) return {error:'size'};
  const text = await res.text();
  if (text.length > 4e6) return {error:'size'};
  if (!/^\uFEFF?\s*BEGIN:VCALENDAR/i.test(text)) return {error:'format'};
  const now = Date.now(), day = n => new Date(now + n * DAY).toISOString().slice(0, 10);
  return {items:parseIcs(text, {tz:validTz(tz || '') ? tz : 'America/New_York', from:day(-30), to:day(270)})};
}
