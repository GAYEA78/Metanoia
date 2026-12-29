// Logique pure de Aronastan : fusion entre appareils, planning à rebours, agenda universitaire.
// Chargé par index.html (intégré à la construction) et par les tests Node.
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.MetaCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------- fusion à trois voies ----------
  function isObj(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  function eq(a, b) {
    if (a === b) return true;
    if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every(function (x, i) { return eq(x, b[i]); });
    if (isObj(a) && isObj(b)) {
      var ka = Object.keys(a).filter(function (k) { return a[k] !== undefined; }), kb = Object.keys(b).filter(function (k) { return b[k] !== undefined; });
      return ka.length === kb.length && ka.every(function (k) { return k in b && eq(a[k], b[k]); });
    }
    return false;
  }
  function idOf(x) { return isObj(x) ? (x.id != null ? 'i:' + x.id : x.name != null ? 'n:' + x.name : null) : null; }
  function keyed(list) {
    if (!Array.isArray(list)) return null;
    var map = new Map();
    for (var i = 0; i < list.length; i++) { var k = idOf(list[i]); if (k === null || map.has(k)) return null; map.set(k, list[i]); }
    return map;
  }
  // Un élément supprimé d'un côté et modifié de l'autre est gardé : mieux vaut un doublon qu'une perte.
  function pick(inB, b, inL, l, inR, r) {
    if (inL && inR) return { v: merge3(inB ? b : undefined, l, r) };
    if (inL) return inB && eq(b, l) ? null : { v: l };
    if (inR) return inB && eq(b, r) ? null : { v: r };
    return null;
  }
  function merge3(base, local, remote) {
    if (eq(local, remote)) return local;
    if (eq(base, local)) return remote;
    if (eq(base, remote)) return local;
    if (isObj(local) && isObj(remote)) {
      var b = isObj(base) ? base : {}, out = {};
      Object.keys(Object.assign({}, remote, local)).forEach(function (k) {
        var p = pick(k in b, b[k], k in local, local[k], k in remote, remote[k]);
        if (p) out[k] = p.v;
      });
      return out;
    }
    var L = keyed(local), R = keyed(remote);
    if (L && R) {
      var B = keyed(base) || new Map(), res = [];
      Array.from(new Set(Array.from(L.keys()).concat(Array.from(R.keys())))).forEach(function (k) {
        var p = pick(B.has(k), B.get(k), L.has(k), L.get(k), R.has(k), R.get(k));
        if (p) res.push(p.v);
      });
      return res;
    }
    return local;
  }

  // ---------- dates ----------
  function addKey(key, n) {
    var p = key.split('-'), d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n));
    return d.toISOString().slice(0, 10);
  }
  function diffKeys(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 864e5); }

  // ---------- planning à rebours ----------
  // Un travail : { id, task, len, after, gap, from, due, soft, exact, optional, order, seq }
  // place(job, jour, minuteMini) renvoie { end } si la séance a été posée, sinon null.
  function schedule(opts) {
    var jobs = opts.jobs, today = opts.today, horizon = opts.horizon, place = opts.place;
    function ready(j, day) {
      if (j.placed || (j.from && j.from > day) || (j.exact && j.exact !== day) || (j.until && day > j.until)) return false;
      if (!j.after) return true;
      return !!j.after.placed && addKey(j.after.placed.date, j.gap || 0) <= day;
    }
    function dueOf(j) {
      var soft = j.soft != null && j.after && j.after.placed ? addKey(j.after.placed.date, j.soft) : null;
      return j.due && soft ? (soft < j.due ? soft : j.due) : j.due || soft || '9999-12-31';
    }
    for (var day = today; day <= horizon; day = addKey(day, 1)) {
      var tried = new Set();
      for (;;) {
        var best = null, bestDue = null;
        for (var i = 0; i < jobs.length; i++) {
          var j = jobs[i];
          if (tried.has(j) || !ready(j, day)) continue;
          var due = dueOf(j);
          if (!best || cmp(j, due, best, bestDue) < 0) { best = j; bestDue = due; }
        }
        if (!best) break;
        var min = best.after && best.after.placed.date === day ? best.after.placed.end : 0;
        var slot = place(best, day, min);
        if (slot) best.placed = { date: day, end: slot.end, due: bestDue }; else tried.add(best);
      }
    }
    return { placed: jobs.filter(function (j) { return j.placed && !j.fixed; }), missing: jobs.filter(function (j) { return !j.placed && !j.optional; }) };
  }
  function cmp(a, da, b, db) {
    if (!!a.exact !== !!b.exact) return a.exact ? -1 : 1;
    if (!!a.optional !== !!b.optional) return a.optional ? 1 : -1;
    if (da !== db) return da < db ? -1 : 1;
    return (a.order || 0) - (b.order || 0) || (a.seq || 0) - (b.seq || 0);
  }

  // Temps nécessaire et temps libre, examen par examen : les examens précédents passent d'abord.
  // exams triés par date : [{ id, date, need }] ; free(jour) en minutes.
  function outlook(exams, today, free) {
    var out = {}, cum = 0, cap = 0, day = today;
    exams.forEach(function (e) {
      while (day < e.date) { cap += free(day); day = addKey(day, 1); }
      cum += e.need;
      var spare = cap - cum;
      out[e.id] = { need: e.need, before: cum - e.need, free: cap, spare: spare, level: spare < 0 ? 'short' : cum > cap * 0.85 ? 'tight' : 'ok' };
    });
    return out;
  }

  // ---------- agenda universitaire (ICS) ----------
  function sigOf(x) { return [x.date, x.allDay ? 'J' : x.start + '-' + x.end, x.title, x.room || '', x.teacher || ''].join('|'); }
  function mergeFeed(opts) {
    var events = opts.events, items = opts.items, cal = opts.cal, today = opts.today;
    var hidden = {}; (cal.hidden || []).forEach(function (u) { hidden[u] = true; });
    var res = { events: events, added: [], changed: [], removed: [], empty: false };
    var mine = events.filter(function (e) { return e.cal === cal.id; });
    if (!items.length && mine.some(function (e) { return e.date >= today; })) { res.empty = true; return res; }
    var byUid = {}; mine.forEach(function (e) { byUid[e.uid] = e; });
    var seen = {}, adopted = {}, patch = {};
    items.forEach(function (it) {
      if (hidden[it.uid] || seen[it.uid]) return;
      seen[it.uid] = true;
      var sig = sigOf(it), cur = byUid[it.uid];
      if (!cur) {
        // Même cours déjà importé d'un PDF : on le rattache au lieu de le doubler.
        cur = events.filter(function (e) {
          return !e.cal && !adopted[e.id] && e.kind !== 'revision' && e.date === it.date && (!!e.allDay === !!it.allDay) && (it.allDay || e.start === it.start) && e.title.trim().toLowerCase() === it.title.trim().toLowerCase();
        })[0];
        if (cur) { adopted[cur.id] = true; patch[cur.id] = Object.assign({}, cur, fields(it), { cal: cal.id, uid: it.uid, sig: sig }); return; }
        res.added.push(Object.assign({ id: opts.id(it), kind: opts.kind(it), formation: opts.formation(it), source: 'agenda', cal: cal.id, uid: it.uid, sig: sig }, fields(it)));
        return;
      }
      if (cur.sig === sig) return; // Rien de neuf dans l'agenda : une modification faite à la main est respectée.
      patch[cur.id] = Object.assign({}, cur, fields(it), { sig: sig });
      res.changed.push({ from: cur, to: patch[cur.id] });
    });
    res.removed = mine.filter(function (e) { return e.date >= today && !seen[e.uid]; });
    var gone = new Set(res.removed.map(function (e) { return e.id; }));
    res.events = events.filter(function (e) { return !gone.has(e.id); }).map(function (e) { return patch[e.id] || e; }).concat(res.added);
    return res;
  }
  function fields(it) { return { date: it.date, start: it.allDay ? '' : it.start, end: it.allDay ? '' : it.end, allDay: !!it.allDay, title: it.title, room: it.room || '', teacher: it.teacher || '' }; }

  // ---------- one sentence to an event ----------
  var DAYNAMES = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
  var MONTHNAMES = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  var DAYRE = 'mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:rs?(?:day)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?', MONTHRE = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
  function dayIndex(w) { return DAYNAMES.findIndex(function (d) { return d.slice(0, 3) === w.slice(0, 3); }); }
  function monthIndex(w) { return MONTHNAMES.findIndex(function (d) { return d.slice(0, 3) === w.slice(0, 3); }); }
  // Même longueur que l'original, pour découper le titre au bon endroit.
  function plain(s) { return Array.from(s).map(function (c) { var x = c.normalize('NFD').charAt(0).toLowerCase(); return c.length === 1 ? (x === '’' ? "'" : x) : ' '.repeat(c.length); }).join(''); }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function parseQuick(text, today) {
    text = String(text).replace(/\s+/g, ' ').trim();
    var t = plain(text), cut = [], out = { title: '', kind: '', date: '', start: '', end: '', room: '', weekly: false }, m;
    var take = function (re) { var x = re.exec(t); if (x) { cut.push([x.index, x.index + x[0].length]); t = t.slice(0, x.index) + '\u0001'.repeat(x[0].length) + t.slice(x.index + x[0].length); } return x; };
    var year = +today.slice(0, 4), dow = (new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7;
    var valid = function (y, mo, d) { var x = new Date(Date.UTC(y, mo, d)); return x.getUTCMonth() === mo && x.getUTCDate() === d ? x.toISOString().slice(0, 10) : ''; };
    var next = function (mo, d, y) { if (y) return valid(y < 100 ? 2000 + y : y, mo, d); var k = valid(year, mo, d); return !k || k < today ? valid(year + 1, mo, d) || k : k; };

    if ((m = take(/\b(?:in |at )?(?:room|suite|floor|building|conf(?:erence)? room)\s+[a-z0-9][\w.-]*/))) out.room = text.slice(m.index, m.index + m[0].length).replace(/^(?:in|at)\s+/i, '');
    if ((m = take(new RegExp('(?:\\b(?:on|this|next|by)\\s+)?(?:\\b(?:' + DAYRE + ')\\.?,?\\s+)?(?:the\\s+)?\\b(' + MONTHRE + ')\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?!:|\\s*[ap]m)(?:,?\\s+(\\d{4})\\b)?')))) out.date = next(monthIndex(m[1]), +m[2], +m[3]);
    else if ((m = take(new RegExp('(?:\\b(?:on|by)\\s+)?(?:the\\s+)?\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(' + MONTHRE + ')\\b(?:,?\\s+(\\d{4})\\b)?')))) out.date = next(monthIndex(m[2]), +m[1], +m[3]);
    else if ((m = take(/(?:\b(?:on|by)\s+)?\b(\d{4})-(\d\d)-(\d\d)\b/))) out.date = valid(+m[1], m[2] - 1, +m[3]);
    else if ((m = take(/(?:\b(?:on|by)\s+)?\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/)) && +m[1] <= 12) out.date = next(m[1] - 1, +m[2], +m[3]);
    else if ((m = take(/\b(?:the\s+)?day after tomorrow\b/))) out.date = addKey(today, 2);
    else if ((m = take(/\b(?:by\s+)?tomorrow\b(?:\s+(morning|afternoon|evening|night))?/))) out.date = addKey(today, 1);
    else if ((m = take(/\b(?:by\s+)?(?:today|tonight|this (?:morning|afternoon|evening))\b/))) out.date = today;
    else if ((m = take(/\bin (\d{1,2}|an?) (day|week)s?\b/))) out.date = addKey(today, (+m[1] || 1) * (m[2] === 'week' ? 7 : 1));
    else if ((m = take(new RegExp('\\b(every|each|on|this|next|by)?\\s*\\b(' + DAYRE + ')(s)?\\b')))) {
      var at = dayIndex(m[2]), gap = (at - dow + 7) % 7;
      out.weekly = m[1] === 'every' || m[1] === 'each' || !!m[3];
      out.day = at;
      out.date = addKey(today, gap || (m[1] === 'this' ? 0 : 7));
    }
    // 9am, 9:30, 9:30 pm, 18:00, from 6 to 7:30pm, noon
    var H = '(\\d{1,2})(?::([0-5]\\d))?\\s*(a\\.?m\\.?|p\\.?m\\.?)?';
    var clock = function (h, mi, half) { h = +h; half = (half || '').charAt(0); if (h > 23 || (half && (h > 12 || !h))) return ''; if (half) h = h % 12 + (half === 'p' ? 12 : 0); return two(h) + ':' + (mi || '00'); };
    // Without am or pm, 1 to 6 means the afternoon.
    var guess = function (h, half) { return half || (+h >= 1 && +h <= 6 ? 'p' : ''); };
    if ((m = take(new RegExp('(?:\\b(?:from|between|at)\\s+)?\\b' + H + "\\s*(?:-|–|to|until|till|and)\\s*" + H + '(?![a-z0-9:])')))) {
      var e2 = guess(m[4], m[6]), s2 = m[3] || (m[6] && +m[1] % 12 <= +m[4] % 12 ? m[6] : m[6] ? (m[6].charAt(0) === 'p' ? 'a' : 'p') : guess(m[1]));
      out.start = clock(m[1], m[2], s2); out.end = clock(m[4], m[5], e2);
    } else {
      var len = take(/\bfor\s+(?:(\d{1,2}|an?)(?:\.(5))?\s*h(?:(?:ou)?rs?)?\s*(?:and a half|([0-5]\d))?|(\d{1,3})\s*min(?:ute)?s?)\b/);
      if ((m = take(new RegExp('(?:\\b(?:at|by|around)\\s+)\\b' + H + '(?![a-z0-9:%])'))) || (m = take(/\b(\d{1,2})(?::([0-5]\d))?\s*(a\.?m\.?|p\.?m\.?)(?![a-z])/)) || (m = take(/\b(\d{1,2}):([0-5]\d)\b()/))) out.start = clock(m[1], m[2], m[2] && +m[1] > 12 ? '' : guess(m[1], m[3]));
      else if ((m = take(/(?:\bat\s+)?\bnoon\b/))) out.start = '12:00';
      if (len) out.minutes = len[4] ? +len[4] : (+len[1] || 1) * 60 + (len[2] || /half/.test(len[0]) ? 30 : +(len[3] || 0));
    }
    var kinds = [['examen', /\b(exam|certification|cert|interview|deadline|demo day|launch|marathon|race|goal|due)\b/], ['expose', /\b(meeting|stand-?up|sync|1:1|one on one|call|presentation|review|demo|retro|all hands)\b/], ['td', /\b(workshop|lab)\b/], ['cours', /\b(class|lecture|course|seminar|webinar|bootcamp)\b/], ['activite', /\b(gym|workout|sport|soccer|football|basketball|tennis|yoga|run|running|dinner|lunch|birthday|party|dentist|doctor|flight|church|mosque|date night)\b/]];
    kinds.some(function (k) { if (k[1].test(t)) { out.kind = k[0]; return true; } return false; });
    out.kind = out.kind || 'autre';
    if (out.start && (!out.end || out.end <= out.start)) {
      var a = +out.start.slice(0, 2) * 60 + +out.start.slice(3), b = Math.min(1439, a + (out.minutes || { examen: 120, cours: 90, td: 90 }[out.kind] || 60));
      out.end = two(Math.floor(b / 60)) + ':' + two(b % 60);
    }
    cut.sort(function (x, y) { return y[0] - x[0]; }).forEach(function (c) { text = text.slice(0, c[0]) + ' ' + text.slice(c[1]); });
    text = text.replace(/\s+/g, ' ').replace(/\s+([,.])/g, '$1').replace(/(^|\s)[,;.–-]+(?=\s|$)/g, ' ').replace(/[\s,;:.–-]+$/g, '').replace(/^[\s,;:.–-]+/, '');
    // Small words left alone at either end.
    for (var i = 0; i < 3; i++) text = text.replace(/\s+(?:the|a|an|at|on|in|from|to|by|for|and|of|every|each)$/i, '').replace(/^(?:please\s+)?(?:add|note|schedule|create|put|i have|i've got|there(?:'|’)?s)\s+(?:an?|the|my)?\s*/i, '').replace(/^(?:on|at|by|every|each)\s+/i, '');
    text = text.replace(/[\s,;:.–-]+$/g, '').trim();
    out.title = text ? text.charAt(0).toUpperCase() + text.slice(1) : '';
    return out;
  }

  // ---------- reminders ----------
  // Times are local and written "2027-01-25T09:00". A repeat is { u: 'day|week|month|year', n: every n, d: [weekdays] }.
  function stamp(ms) { return new Date(ms).toISOString().slice(0, 16); }
  function msOf(at) { return Date.parse(at + ':00Z'); }
  function addTime(at, min) { return stamp(msOf(at) + min * 6e4); }
  // The next time of a repeating reminder, strictly after a moment.
  function nextTime(at, rep, after) {
    if (!rep || !rep.u) return at > after ? at : '';
    var n = Math.max(1, rep.n || 1), day = at.slice(0, 10), t = at.slice(10), i;
    // Every few minutes or hours, inside a window of the day.
    if (rep.u === 'min') {
      var f = rep.f || '09:00', e = rep.t || '18:00', md = +f.slice(0, 2) * 60 + +f.slice(3), me = +e.slice(0, 2) * 60 + +e.slice(3), dd = after.slice(0, 10) > day ? after.slice(0, 10) : day; n = Math.max(10, n);
      for (i = 0; i < 9; i++, dd = addKey(dd, 1)) { if (rep.d && rep.d.length && rep.d.indexOf((new Date(dd + 'T00:00:00Z').getUTCDay() + 6) % 7) < 0) continue; for (var q = md; q <= me; q += n) { var h = addTime(dd + 'T00:00', q); if (h > after) return h; } }
      return '';
    }
    if (rep.u === 'day') { var k = day, gap = diffKeys(day, after.slice(0, 10)); if (gap > 0) k = addKey(day, Math.floor(gap / n) * n); while (k + t <= after) k = addKey(k, n); return k + t; }
    if (rep.u === 'week') {
      var dow = function (x) { return (new Date(x + 'T00:00:00Z').getUTCDay() + 6) % 7; }, days = (rep.d && rep.d.length ? rep.d : [dow(day)]).slice().sort(), mon = addKey(day, -dow(day)), w = Math.max(0, Math.floor(diffKeys(mon, after.slice(0, 10)) / 7 / n) * n);
      for (i = 0; i < 4; i++, w += n) for (var j = 0; j < days.length; j++) { var x = addKey(mon, w * 7 + days[j]) + t; if (x > after && x >= at) return x; }
      return '';
    }
    var y = +day.slice(0, 4), m = +day.slice(5, 7) - 1, d = +day.slice(8), step = rep.u === 'year' ? 12 * n : n, far = Math.max(0, (+after.slice(0, 4) - y) * 12 + +after.slice(5, 7) - 1 - m);
    for (i = Math.floor(far / step); i < far / step + 60; i++) { var mo = m + i * step, last = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate(), z = new Date(Date.UTC(y, mo, Math.min(d, last))).toISOString().slice(0, 10) + t; if (z > after && z >= at) return z; }
    return '';
  }
  function occurrences(at, rep, from, to, max) {
    var out = [], x = at > from ? at : nextTime(at, rep, from);
    while (x && x <= to && out.length < (max || 40)) { out.push(x); x = rep && rep.u ? nextTime(at, rep, x) : ''; }
    return out;
  }
  var UNIT = { m: 1, h: 60, d: 1440, w: 10080 }, PART = { morning: '09:00', noon: '12:00', afternoon: '15:00', evening: '19:00', night: '20:00', tonight: '20:00', midnight: '00:00' };
  function count(w) { return /^an?$/.test(w) ? 1 : /^half/.test(w) ? 0.5 : ({ one: 1, two: 2, three: 3, four: 4, five: 5, ten: 10, fifteen: 15, twenty: 20, thirty: 30 })[w] || +w; }
  // One sentence to a reminder, without AI. sure = false: something about time was not understood.
  function parseRemind(text, now) {
    var today = now.slice(0, 10), out = { title: '', body: '', at: '', repeat: null, alerts: [0], sure: true }, lines = String(text || '').replace(/\r/g, '').split('\n').map(function (l) { return l.trim(); });
    while (lines.length && !lines[0]) lines.shift();
    var NOURL = /https?:\/\/\S+|\bwww\.\S+/gi, first = (lines[0] || '').replace(NOURL, ' ').replace(/\s+/g, ' ').trim(); out.body = lines.slice(1).join('\n').trim();
    if (!first && out.body) { first = out.body.split('\n')[0].replace(NOURL, ' ').trim(); out.body = out.body.split('\n').slice(1).join('\n').trim(); }
    var s = ' ' + first.replace(/^(?:hey |ok |please |can you |could you )*(?:remind me|set (?:me )?(?:a |an )?(?:reminder|alarm)|reminder|don['’]?t let me forget|remember)\b\s*(?:to|about|that|for|of|:)?\s*/i, '') + ' ', m, N = '(\\d{1,3}|an?|half an?|one|two|three|four|five|ten|fifteen|twenty|thirty)', U = '(min(?:ute)?s?|h(?:ou)?rs?|days?|weeks?)', part = '', soon = '';
    var take = function (re) { var x = re.exec(s); if (x) s = s.slice(0, x.index) + ' ' + s.slice(x.index + x[0].length); return x; };
    if ((m = take(new RegExp('(?:,|\\band)?\\s*(?:(?:and )?(?:alert|notify|warn|remind|tell) me )?\\b' + N + '\\s*' + U + '(?:\\s*(?:,|and)\\s*' + N + '\\s*' + U + ')?\\s+(?:before(?:hand)?|ahead|early|earlier|in advance)\\b(?!\\s+(?:my|the|our|his|her|i|we|it)\\b)', 'i')))) out.alerts = [[m[1], m[2]], [m[3], m[4]]].filter(function (x) { return x[0]; }).map(function (x) { return Math.round(count(x[0].toLowerCase()) * UNIT[x[1].charAt(0).toLowerCase()]); });
    if ((m = take(new RegExp('\\bin\\s+' + N + '\\s*(min(?:ute)?s?|h(?:ou)?rs?)\\b', 'i')))) soon = addTime(now, Math.round(count(m[1].toLowerCase()) * UNIT[m[2].charAt(0).toLowerCase()]));
    var DAYS = '(?:' + DAYRE + ')s?', dom = 0;
    if ((m = take(/\bon\s+the\s+(\d{1,2})(?:st|nd|rd|th)?\s+(?:day\s+)?of\s+(?:every|each|the)\s+month\b/i)) || (m = take(/\b(?:every|each)\s+month\s+on\s+the\s+(\d{1,2})(?:st|nd|rd|th)?\b/i))) { dom = Math.min(31, Math.max(1, +m[1])); out.repeat = { u: 'month', n: 1 }; }
    else if ((m = take(new RegExp('\\bevery\\s+(?:(' + N.slice(1) + '\\s+)?(min(?:ute)?s?|hours?)\\b', 'i')))) out.repeat = { u: 'min', n: Math.max(10, Math.round((m[1] ? count(m[1].trim().toLowerCase()) : 1) * UNIT[m[2].charAt(0).toLowerCase()])), f: '09:00', t: '18:00' };
    else if ((m = take(new RegExp('\\b(?:every|each)\\s+(?:(other|second|\\d{1,2})\\s+)?(' + DAYS + '(?:\\s*(?:,|and|&)\\s*(?:and\\s+)?' + DAYS + ')*)\\b', 'i')))) out.repeat = { u: 'week', n: /other|second/i.test(m[1] || '') ? 2 : +m[1] || 1, d: m[2].toLowerCase().match(new RegExp(DAYRE, 'g')).map(dayIndex).filter(function (d, i, a) { return a.indexOf(d) === i; }).sort() };
    else if ((m = take(/\b(?:every|each)\s+(?:(other|second|\d{1,3})\s+)?(weekday|workday|weekend|day|week|month|year|morning|afternoon|evening|night)s?\b/i))) {
      var u = m[2].toLowerCase(), n = /other|second/i.test(m[1] || '') ? 2 : +m[1] || 1; if (PART[u]) { part = PART[u]; u = 'day'; }
      out.repeat = /weekday|workday/.test(u) ? { u: 'week', n: 1, d: [0, 1, 2, 3, 4] } : u === 'weekend' ? { u: 'week', n: 1, d: [5, 6] } : { u: u, n: n };
    } else if ((m = take(/\b(daily|weekly|monthly|yearly|annually|on weekdays)\b/i))) { var v = m[1].toLowerCase(); out.repeat = /weekdays/.test(v) ? { u: 'week', n: 1, d: [0, 1, 2, 3, 4] } : { u: { d: 'day', w: 'week', m: 'month', y: 'year', a: 'year' }[v.charAt(0)], n: 1 }; }
    // "on the 5th": the next one, or every month.
    if (!dom && (!out.repeat || out.repeat.u === 'month') && !/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i.test(s) && (m = take(/\bon\s+the\s+(\d{1,2})(?:st|nd|rd|th)\b/i))) dom = Math.min(31, Math.max(1, +m[1]));
    if (!part && (m = /\b(tomorrow|today|this|(?:on )?(?:mon|tues|wednes|thurs|fri|satur|sun)day|in the|at)\s+(morning|afternoon|evening|night|midnight)\b/i.exec(s))) { part = PART[m[2].toLowerCase()]; s = s.slice(0, m.index) + (/^(?:this|in the|at)$/i.test(m[1]) ? (/this/i.test(m[1]) ? ' today ' : ' ') : m[1]) + s.slice(m.index + m[0].length); }
    if (!part && /\btonight\b/i.test(s)) part = PART.tonight;
    var q = parseQuick(s.trim(), today), start = q.start || '', date = q.date || ''; if (q.weekly && !out.repeat) out.repeat = { u: 'week', n: 1, d: [q.day] };
    out.title = q.title || (first.charAt(0).toUpperCase() + first.slice(1));
    var at = function (d, t) { return d + 'T' + t; };
    if (soon) out.at = soon;
    else if (out.repeat && out.repeat.u === 'min') { if (start) out.repeat.f = start; if (start && q.end > start) out.repeat.t = q.end; out.at = nextTime(today + 'T00:00', out.repeat, now); }
    else if (start || date || part || dom || out.repeat) {
      var t = start || part || '09:00', d0 = dom ? today.slice(0, 8) + two(Math.min(28, dom)) : date || today; if (dom > 28) d0 = '2024-01-' + two(dom);
      out.at = at(d0, t);
      if (out.repeat) { if (out.repeat.d) out.at = nextTime(at(today, t), out.repeat, now) || out.at; else if (out.at <= now) out.at = nextTime(out.at, out.repeat, now); }
      else if (out.at <= now && dom) out.at = nextTime(out.at, { u: 'month', n: 1 }, now);
      else if (out.at <= now) out.at = date && date < today ? out.at : date && !start ? addTime(now.slice(0, 13) + ':00', 60) : date ? out.at : at(addKey(today, 1), t);
    } else out.alerts = [0];
    if (!out.at && new RegExp('\\b(?:today|tomorrow|tonight|' + DAYRE + '|\\d{1,2}\\s*(?:am|pm)|\\d{1,2}:\\d\\d|every)\\b', 'i').test(out.body.replace(NOURL, ''))) { out.sure = false; return out; }
    out.sure = !/\b(?:today|tomorrow|tonight|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|next (?:week|month|year)|before|after|until|every|each|weeks?|months?|o['’]?clock|end of|\d{1,2}\s*(?:am|pm)|beforehand|hours?|minutes?|once|twice)\b/i.test(out.title) && !(q.kind === 'examen' && !out.at && /\bdue\b/i.test(first));
    return out;
  }

  // ---------- documents ----------
  var HEAD = /^\s*((?:article|art\.)\s+(?:[LRDA]\.?\s?\*?)?\d[\d-]*(?:\s?(?:bis|ter|quater))?|(?:chapter|section|part|book|exercise|question|problem|appendix|figure|table|theorem|algorithm|chapitre|partie|exercice|annexe)\s+(?:[ivxlc]+|\d+)\b)/i;
  // pages : [{ n, text }] -> [[repère, texte]], coupé aux articles, titres et paragraphes.
  function chunk(pages, label, size) {
    size = size || 1100; var out = [], cur = '', loc = '', head = '';
    var push = function () { var t = tidy(cur.trim()); if (t.length > 1) out.push([loc, t]); cur = ''; };
    pages.forEach(function (p) {
      var here = label ? label + ' ' + p.n : String(p.n || '');
      String(p.text || '').replace(/\u0000/g, '').replace(/[ \t]+/g, ' ').split(/\n+/).forEach(function (line) {
        line = line.trim(); if (!line) return;
        var m = HEAD.exec(line); if (m) { if (cur.length > (/^a/i.test(m[1]) ? 120 : size * 0.35)) push(); head = m[1].replace(/\s+/g, ' '); }
        while (line) {
          var room = size - cur.length;
          if (line.length > room && cur.length > size * 0.5) { push(); room = size; }
          if (!cur) { loc = here; if (head && !m) cur = '[' + head + ', continued] '; room = size - cur.length; }
          var part = line;
          if (line.length > room) { var cut = Math.max(line.lastIndexOf('. ', room) + 1, line.lastIndexOf(' ', room)); if (cut < room * 0.4) cut = room; part = line.slice(0, cut); }
          cur += (cur && !/\] $/.test(cur) ? '\n' : '') + part.trim(); line = line.slice(part.length).trim(); m = null;
          if (line) push();
        }
      });
    });
    push(); return out;
  }
  // Remet un texte de PDF en phrases : mots coupés en fin de ligne, lignes courtes d'une colonne, pointillés d'un sommaire.
  var LINKED = /^(?:dire|ci|là|mêmes?|elles?|ils?|je|nous|vous|moi|toi)(?![a-zà-ÿœ])/;
  function tidy(text) {
    return String(text || '').replace(/(?:\. ?){6,}|…{2,}/g, '..... ').replace(/c(['’])est-à-\n?dire/gi, function (m, a) { return m.charAt(0) + a + 'est-à-dire'; })
      .replace(/([a-zà-ÿœ]{2,})-\n([a-zà-ÿœ]+)/g, function (m, a, b) { return a + (LINKED.test(b) ? '-' : '') + b; })
      .replace(/([^\s.;:!?])\n(?=[a-zà-ÿœ«(])(?![a-z0-9]{1,2}[).°])/g, '$1 ');
  }
  // Une page de sommaire ne contient que des titres et des numéros : elle ne répond à rien.
  function isToc(text) {
    var lines = String(text || '').split('\n').filter(function (l) { return l.trim(); }), n = lines.filter(function (l) { return /(?:\.{4,}|(?:\. ){4,}|…{2,}).{0,3}\d{1,4}\s*$/.test(l); }).length;
    return n > 1 && n >= lines.length * 0.35;
  }
  var KINDS = [
    ['cours', 'Course or tutorial'], ['livre', 'Paper, book or article'], ['code', 'Docs or code'], ['notes', 'My notes'], ['fiche', 'Summary or cheat sheet'],
    ['sujet', 'Practice questions'], ['corrige', 'Answer key or solution'], ['devoir', 'Exercise or project'], ['programme', 'Syllabus or requirements'], ['autre', 'Other']
  ];
  function guessDoc(name, text) {
    var n = ' ' + plain(name).replace(/[^a-z0-9]+/g, ' ') + ' ', t = ' ' + plain(String(text || '').slice(0, 1500)).replace(/[^a-z0-9]+/g, ' ') + ' ';
    var rules = [['corrige', / (?:answers?|answer key|solutions?|corrig\w*) /], ['sujet', / (?:exams?|quiz|quizzes|practice (?:test|exam|questions?)|mock|interview questions?|past papers?) /], ['fiche', / (?:summary|cheat ?sheet|tl ?dr|recap|flashcards?) /], ['programme', / (?:syllabus|requirements?|exam guide|curriculum|roadmap|job description) /], ['devoir', / (?:homework|hw\d*|assignment|exercises?|problem set|pset\d*|project|lab\d*) /], ['code', / (?:docs?|documentation|readme|api|reference|manual|code|runbook) /], ['notes', / notes? /], ['livre', / (?:papers?|arxiv|book|article|chapter|thesis|journal|proceedings|\d{4} \d{5}(?:v\d)?) /], ['cours', / (?:course|lecture|lesson|tutorial|slides?|workshop|week \d+|module) /]];
    for (var i = 0; i < rules.length; i++) if (rules[i][1].test(n)) return rules[i][0];
    if (/ abstract .* introduction | arxiv | et al /.test(t)) return 'livre';
    if (/ (?:npm install|pip install|import \w+|def \w+|function \w+|api reference) /.test(t)) return 'code';
    return 'autre';
  }
  // What would help most on a topic, given what Aronai already has.
  function gaps(have) {
    var has = {}; have.forEach(function (k) { has[k] = true; });
    var list = [['cours', 'A course or tutorial you like', 'Aronai will follow its order and vocabulary in your lessons.'], ['livre', 'A key paper or book chapter', 'It gives your lessons real depth, with sources.'], ['code', 'The documentation of the tool you use', 'Aronai can then answer with the exact names and options.'], ['notes', 'Your own notes', 'Aronai sees what you already know and what is still unclear.'], ['programme', 'The exam guide, syllabus or job description', 'Aronai will know what really matters for your goal.'], ['sujet', 'Practice or interview questions', 'Your quizzes will look like the real thing.']];
    return list.filter(function (x) { return !has[x[0]]; }).map(function (x) { return { kind: x[0], title: x[1], why: x[2] }; });
  }

  // ---------- everything about something: found everywhere, then erased everywhere ----------
  function flat(s) { return ' ' + String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' '; }
  // Whole words, one or several: "aws" finds “AWS exam”, never “laws”.
  function finder(words) {
    var l = (words || []).map(function (w) { return flat(w).trim(); }).filter(function (w) { return w.length > 1; }).map(function (w) { return ' ' + (w.length > 4 ? w.replace(/s$/, '') : w) + '(?:s|es)?(?= )'; });
    var re = l.length ? new RegExp(l.join('|')) : null; return function () { if (!re) return false; for (var i = 0; i < arguments.length; i++) if (arguments[i] != null && re.test(flat(arguments[i]))) return true; return false; };
  }
  function arr(x) { return Array.isArray(x) ? x : []; }
  function many(n, one, more) { return n ? n + ' ' + (n === 1 ? one : more || one + 's') : ''; }
  // spec: { words, topics: ids of topics to erase even if their name does not match }. Each trace: { k: kind, id or ids, name, sub, off: only linked, to be ticked by hand }.
  function traces(st, spec) {
    var hit = finder(spec.words), out = [], add = function (k, x) { out.push(Object.assign({ k: k, sub: '' }, x, { name: String(x.name || '').slice(0, 140) })); }, more = arr(spec.topics), gone = [], inGone = {}, lessons = {}, exams = isObj(st.exams) ? st.exams : {};
    var sizes = function (ids) { var on = {}; ids.forEach(function (id) { on[id] = 1; }); return [many(ids.length, 'lesson'), many(arr(st.events).filter(function (e) { return on[e.chapterId]; }).length, 'session'), many(arr(st.cards).filter(function (x) { return on[x.ch]; }).length, 'quiz card'), many(arr(st.essays).filter(function (x) { return on[x.ch]; }).length, 'exercise')].filter(Boolean).join(', '); };
    var lessonsOf = function (s) { var keys = [s.name].concat(arr(s.aliases)).map(flat); return arr(st.chapters).filter(function (c) { return keys.indexOf(flat(c.course)) >= 0; }).map(function (c) { return c.id; }); };
    arr(st.subjects).forEach(function (s) { if (hit.apply(null, [s.name].concat(arr(s.aliases))) || more.indexOf(s.id) >= 0) { gone.push(s); inGone[s.id] = 1; } });
    gone.forEach(function (s) { var ids = lessonsOf(s); ids.forEach(function (id) { lessons[id] = 1; }); add('topic', { id: s.id, name: s.name, sub: sizes(ids), ch: ids }); });
    arr(st.chapters).forEach(function (c) { if (!lessons[c.id] && hit(c.name, c.course)) { lessons[c.id] = 1; add('lesson', { id: c.id, name: c.name, sub: [c.course, sizes([c.id]).replace(/^1 lesson(, )?/, '')].filter(Boolean).join(', '), ch: [c.id] }); } });
    var linked = [], same = {};
    arr(st.events).forEach(function (e) {
      if (e.chapterId || e.examId) return; var x = exams[e.id] || {}, named = hit(e.title, e.room, e.teacher, e.note);
      if (e.kind === 'examen') { if (named) { add('goal', { id: e.id, name: e.title, sub: e.date }); if (x.subjectId && !inGone[x.subjectId]) linked.push(x.subjectId); } else if (x.subjectId && inGone[x.subjectId]) add('goal', { id: e.id, name: e.title, sub: e.date + ', linked to it', off: true }); return; }
      if (named) { var k = flat(e.title); if (same[k]) { same[k].ids.push(e.id); same[k].last = e.date; } else same[k] = { ids: [e.id], name: e.title, first: e.date, last: e.date }; }
    });
    Object.keys(same).forEach(function (k) { var x = same[k]; add('event', { ids: x.ids, name: x.name, sub: x.ids.length > 1 ? x.ids.length + ' times, ' + (x.first < x.last ? x.first : x.last) + ' to ' + (x.first < x.last ? x.last : x.first) : x.first }); });
    arr(st.subjects).forEach(function (s) { if (linked.indexOf(s.id) >= 0) add('topic', { id: s.id, name: s.name, sub: [sizes(lessonsOf(s)), 'linked to the goal'].filter(Boolean).join(', '), ch: lessonsOf(s), off: true }); });
    var set = st.settings || {}; arr(set.reserved).forEach(function (r) { if (hit(r.label)) add('slot', { id: r.id, name: r.label, sub: 'every week' }); });
    arr(set.calendars).forEach(function (c) { if (hit(c.name)) add('calendar', { id: c.id, name: c.name, sub: 'calendar link and its events' }); });
    arr(st.tasks).forEach(function (t) { if (hit(t.title)) add('task', { id: t.id, name: t.title, sub: t.done ? 'done' : t.due || '' }); });
    arr(st.reminders).forEach(function (r) { if (hit.apply(null, [r.title, r.body].concat(arr(r.links).map(function (x) { return x.title + ' ' + x.url; }), arr(r.files).map(function (x) { return x.name; })))) add('reminder', { id: r.id, name: r.title, sub: r.done ? 'done' : r.at ? r.at.slice(0, 10) : '', files: arr(r.files).map(function (x) { return x.id; }) }); });
    var cards = arr(st.cards).filter(function (x) { return !lessons[x.ch] && hit.apply(null, [x.q, x.w].concat(arr(x.c))); }); if (cards.length) add('card', { ids: cards.map(function (x) { return x.id; }), name: many(cards.length, 'quiz card'), sub: 'in other lessons' });
    var essays = arr(st.essays).filter(function (x) { return !lessons[x.ch] && (hit(x.q, x.text, x.course)); }); if (essays.length) add('essay', { ids: essays.map(function (x) { return x.id; }), name: many(essays.length, 'written exercise') });
    var points = arr(st.chapters).filter(function (c) { return !lessons[c.id] && hit.apply(null, [c.aim, c.src, c.doc].concat(arr(c.points))); }); if (points.length) add('mention', { ids: points.map(function (c) { return c.id; }), name: many(points.length, 'lesson mentions it', 'lessons mention it'), sub: 'only those lines go' });
    arr(st.subjects).forEach(function (s) { var p = s.plan; if (!inGone[s.id] && p && hit.apply(null, [p.want, p.goal].concat(arr(p.answers).map(function (x) { return x.a; })))) add('plan', { id: s.id, name: 'Notes of the plan “' + s.name + '”', sub: 'only those lines go' }); });
    var g = st.muscu || {}; arr(g.program).forEach(function (p) { if (hit(p.name)) add('routine', { id: p.id, name: p.name, sub: 'workout' }); }); arr(g.custom).forEach(function (x) { if (hit(x.name)) add('exercise', { id: x.name, name: x.name, sub: 'your exercise' }); });
    var logs = arr(g.logs).filter(function (l) { return hit(l.name, l.note); }); if (logs.length) add('log', { ids: logs.map(function (l) { return l.id; }), name: many(logs.length, 'past workout') });
    var pr = st.profile || {}; if (hit(pr.why)) add('text', { id: 'why', name: pr.why, sub: 'your why' }); Object.keys(pr.goals || {}).forEach(function (k) { if (hit(pr.goals[k])) add('text', { id: 'goal:' + k, name: pr.goals[k], sub: 'your objective' }); }); if (hit((st.motivation || {}).motto)) add('text', { id: 'motto', name: st.motivation.motto, sub: 'your motto' });
    return out;
  }
  function traceKey(x) { return x.k + ':' + (x.id != null ? x.id : ''); }
  // The same data without these traces. Nothing that depended on them is left behind.
  function wipe(st, list) {
    var s = JSON.parse(JSON.stringify(st)), by = function (k) { var o = {}; list.forEach(function (x) { if (x.k === k) (x.ids || [x.id]).forEach(function (id) { o[id] = 1; }); }); return o; }, keep = function (key, f) { if (Array.isArray(s[key])) s[key] = s[key].filter(f); };
    var topic = by('topic'), ch = {}, goal = by('goal'), ev = by('event'), cal = by('calendar'), hit = finder(list.words || []); list.forEach(function (x) { arr(x.ch).forEach(function (id) { ch[id] = 1; }); });
    keep('subjects', function (x) { return !topic[x.id]; }); keep('chapters', function (x) { return !ch[x.id]; });
    var hidden = {}, out = {}; keep('events', function (e) { var no = ch[e.chapterId] || goal[e.id] || goal[e.examId] || ev[e.id] || cal[e.cal]; if (no) { out[e.id] = 1; if (e.cal && e.uid) (hidden[e.cal] = hidden[e.cal] || []).push(e.uid); } return !no; });
    var card = by('card'), essay = by('essay'), task = by('task'), rem = by('reminder'), slot = by('slot'); keep('cards', function (x) { return !ch[x.ch] && !card[x.id]; }); keep('quizzes', function (x) { return !ch[x.ch]; }); keep('essays', function (x) { return !ch[x.ch] && !essay[x.id]; }); keep('pace', function (x) { return !out[x.id]; }); keep('tasks', function (x) { return !task[x.id]; }); keep('reminders', function (x) { return !rem[x.id]; });
    if (isObj(s.exams)) Object.keys(s.exams).forEach(function (id) { if (goal[id]) delete s.exams[id]; else if (s.exams[id] && topic[s.exams[id].subjectId]) delete s.exams[id].subjectId; });
    if (s.settings) { if (s.settings.reserved) s.settings.reserved = arr(s.settings.reserved).filter(function (x) { return !slot[x.id]; }); if (s.settings.calendars) s.settings.calendars = arr(s.settings.calendars).filter(function (x) { return !cal[x.id]; }).map(function (x) { return hidden[x.id] ? Object.assign({}, x, { hidden: arr(x.hidden).concat(hidden[x.id]) }) : x; }); }
    var men = by('mention'), plan = by('plan'); arr(s.chapters).forEach(function (c) { if (!men[c.id]) return; if (c.points) c.points = arr(c.points).filter(function (p) { return !hit(p); }); ['aim', 'src', 'doc'].forEach(function (k) { if (hit(c[k])) c[k] = ''; }); }); arr(s.subjects).forEach(function (x) { if (!plan[x.id] || !x.plan) return; ['want', 'goal'].forEach(function (k) { if (hit(x.plan[k])) x.plan[k] = ''; }); x.plan.answers = arr(x.plan.answers).filter(function (a) { return !hit(a.a); }); });
    if (s.muscu) { var rt = by('routine'), ex = by('exercise'), lg = by('log'); if (s.muscu.program) s.muscu.program = arr(s.muscu.program).filter(function (x) { return !rt[x.id]; }); if (s.muscu.custom) s.muscu.custom = arr(s.muscu.custom).filter(function (x) { return !ex[x.name]; }); if (s.muscu.logs) s.muscu.logs = arr(s.muscu.logs).filter(function (x) { return !lg[x.id]; }); }
    var tx = by('text'); if (s.profile) { if (tx.why) delete s.profile.why; Object.keys(s.profile.goals || {}).forEach(function (k) { if (tx['goal:' + k]) delete s.profile.goals[k]; }); } if (tx.motto && s.motivation) delete s.motivation.motto;
    return s;
  }

  return { finder: finder, traces: traces, traceKey: traceKey, wipe: wipe, chunk: chunk, tidy: tidy, isToc: isToc, docKinds: KINDS, guessDoc: guessDoc, gaps: gaps, plain: plain, parseQuick: parseQuick, parseRemind: parseRemind, nextTime: nextTime, occurrences: occurrences, addTime: addTime, eq: eq, merge3: merge3, addKey: addKey, diffKeys: diffKeys, schedule: schedule, outlook: outlook, mergeFeed: mergeFeed };
});
