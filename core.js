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

  return { chunk: chunk, tidy: tidy, isToc: isToc, docKinds: KINDS, guessDoc: guessDoc, gaps: gaps, plain: plain, parseQuick: parseQuick, eq: eq, merge3: merge3, addKey: addKey, diffKeys: diffKeys, schedule: schedule, outlook: outlook, mergeFeed: mergeFeed };
});
