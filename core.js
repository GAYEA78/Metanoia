// Logique pure de Metanoia : fusion entre appareils, planning à rebours, agenda universitaire.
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

  // ---------- phrase en français vers événement ----------
  var DAYNAMES = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
  var MONTHNAMES = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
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

    if ((m = take(/\b(?:salle|amphi(?:theatre)?|bat(?:iment)?\.?)\s+[a-z0-9][\w.-]*(?:\s+(?:salle\s+)?[a-z]?\d[\w.-]*)?/))) out.room = text.slice(m.index, m.index + m[0].length).replace(/^salle\s+/i, '');
    if ((m = take(new RegExp("(?:\\b(?:tous les|chaque|le|ce)\\s+)*\\b(?:" + DAYNAMES.join('|') + ")?\\s*(?:le\\s+)?\\b(\\d{1,2})(?:er)?\\s+(" + MONTHNAMES.join('|') + ")\\b(?:\\s+(\\d{4})\\b)?")))) out.date = next(MONTHNAMES.indexOf(m[2]), +m[1], +m[3]);
    else if ((m = take(/(?:\ble\s+)?\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/)) && +m[2] <= 12) out.date = next(m[2] - 1, +m[1], +m[3]);
    else if ((m = take(/\b(?:apres[- ]demain)\b/))) out.date = addKey(today, 2);
    else if ((m = take(/\bdemain\b/))) out.date = addKey(today, 1);
    else if ((m = take(/\b(?:aujourd'hui|ce (?:matin|soir|midi)|cet apres-midi)\b/))) out.date = today;
    else if ((m = take(new RegExp("\\b(tous les|chaque|le|ce)?\\s*(" + DAYNAMES.join('|') + ")(s)?\\b(\\s+prochain)?")))) {
      var gap = (DAYNAMES.indexOf(m[2]) - dow + 7) % 7;
      out.weekly = m[1] === 'tous les' || m[1] === 'chaque' || !!m[3];
      out.day = DAYNAMES.indexOf(m[2]);
      out.date = addKey(today, gap || (m[1] === 'ce' ? 0 : 7));
    }
    var H = '(\\d{1,2})\\s*(?:h(?:eures?)?|:)\\s*([0-5]\\d)?', clock = function (h, mi) { h = +h; return h < 24 ? two(h) + ':' + (mi || '00') : ''; };
    if ((m = take(new RegExp('(?:\\b(?:de|entre)\\s+)?\\b' + H + '\\s*(?:a|-|–|et|jusqu\'a)\\s*' + H)))) { out.start = clock(m[1], m[2]); out.end = clock(m[3], m[4]); }
    else {
      var len = take(/\b(?:pendant|duree\s*:?|dure)\s+(?:(\d{1,2})\s*h(?:eures?)?\s*([0-5]\d)?|(\d{1,3})\s*min(?:utes)?)\b/);
      if ((m = take(new RegExp('(?:\\b(?:a|vers|des)\\s+)?\\b' + H + '(?![a-z])')))) out.start = clock(m[1], m[2]);
      else if ((m = take(/(?:\ba\s+)?\bmidi\b/))) out.start = '12:00';
      if (len) out.minutes = len[3] ? +len[3] : +len[1] * 60 + +(len[2] || 0);
    }
    var kinds = [['examen', /\b(examen|partiel|controle|devoir sur table|dst|concours|soutenance)\b/], ['expose', /\b(expose|oral|presentation)\b/], ['td', /\btd\b/], ['cours', /\b(cours|cm|seminaire)\b/], ['activite', /\b(sport|muscu|match|reunion|anniversaire|soiree|foot|danse|yoga|course)\b/]];
    kinds.some(function (k) { if (k[1].test(t)) { out.kind = k[0]; return true; } return false; });
    out.kind = out.kind || 'autre';
    if (out.start && (!out.end || out.end <= out.start)) {
      var a = +out.start.slice(0, 2) * 60 + +out.start.slice(3), b = Math.min(1439, a + (out.minutes || { examen: 120, cours: 120, td: 90 }[out.kind] || 60));
      out.end = two(Math.floor(b / 60)) + ':' + two(b % 60);
    }
    cut.sort(function (x, y) { return y[0] - x[0]; }).forEach(function (c) { text = text.slice(0, c[0]) + ' ' + text.slice(c[1]); });
    text = text.replace(/\s+/g, ' ').replace(/\s+([,.])/g, '$1').replace(/(^|\s)[,;.–-]+(?=\s|$)/g, ' ').replace(/[\s,;:.–-]+$/g, '').replace(/^[\s,;:.–-]+/, '');
    // Petits mots restés seuls en fin de phrase.
    for (var i = 0; i < 3; i++) text = text.replace(/\s+(?:le|la|a|à|en|de|du|dans|au|pour|et)$/i, '').replace(/^(?:ajoute(?:r)?|note(?:r)?|j['’]ai|il y a)\s+(?:un|une|le|la|mon|ma)?\s*/i, '');
    text = text.replace(/[\s,;:.–-]+$/g, '').trim();
    out.title = text ? text.charAt(0).toUpperCase() + text.slice(1) : '';
    return out;
  }

  // ---------- documents ----------
  var HEAD = /^\s*((?:article|art\.)\s+(?:[LRDA]\.?\s?\*?)?\d[\d-]*(?:\s?(?:bis|ter|quater))?|(?:chapitre|section|titre|partie|livre|exercice|question|sujet|annexe)\s+(?:[ivxlc]+|\d+)\b)/i;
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
          if (!cur) { loc = here; if (head && !m) cur = '[' + head + ', suite] '; room = size - cur.length; }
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
    ['cours', 'Cours'], ['fiche', 'Fiche de révision'], ['sujet', 'Sujet d’examen'], ['corrige', 'Corrigé'], ['devoir', 'Devoir ou exercice'],
    ['code', 'Code ou loi'], ['livre', 'Livre ou article'], ['notes', 'Notes personnelles'], ['programme', 'Programme ou consignes'], ['autre', 'Autre']
  ];
  function guessDoc(name, text) {
    var n = ' ' + plain(name).replace(/[^a-z0-9]+/g, ' ') + ' ', t = ' ' + plain(String(text || '').slice(0, 1500)).replace(/[^a-z0-9]+/g, ' ') + ' ';
    var rules = [['corrige', /corrig|correction|bareme/], ['sujet', / (?:annales?|sujets?|partiels?|examens?|concours|cc\d?) /], ['fiche', / (?:fiches?|resume|synthese|memo) /], ['code', / (?:code|loi|constitution|decret|traite|legifrance|jurisprudence) /], ['programme', / (?:programme|syllabus|plaquette|consignes?|modalites|maquette) /], ['devoir', / (?:devoirs?|dm\d*|td\d*|tp\d*|exercices?|homework|commentaire|dissertation) /], ['notes', / notes? /], ['livre', / (?:livre|manuel|ouvrage|chapter|revue|these|memoire) /], ['cours', / (?:cours|cm\d*|chapitre|lecon|seance|polycopie|diapos?|slides?) /]];
    for (var i = 0; i < rules.length; i++) if (rules[i][1].test(n)) return rules[i][0];
    if (/ duree \d|sans document|documents? (?:non )?autorise|bareme|note sur 20/.test(t)) return 'sujet';
    if ((t.match(/ article [lrd]? ?\d/g) || []).length >= 3) return 'code';
    return 'autre';
  }
  // Ce qui manque le plus pour bien aider dans une matière, d'après ce que Noia a déjà.
  function gaps(have, course) {
    var law = /droit|penal|civil|constitution|administrati|justice|judiciaire|institution/.test(plain(course || '')), has = {}; have.forEach(function (k) { has[k] = true; });
    var list = [['cours', 'Le cours complet', 'C’est la base : sans lui, Noia ne sait pas ce que ton enseignant attend.'], ['sujet', 'Des sujets d’examen des années passées', 'Noia verra le format et les thèmes qui reviennent.'], ['corrige', 'Un corrigé ou une bonne copie', 'Il montre la méthode et le niveau attendus.']];
    if (law) list.splice(1, 0, ['code', 'Le code ou les textes de loi au programme', 'Noia pourra citer le bon article.']);
    list.push(['programme', 'Le programme ou les consignes de l’examen', 'Noia saura ce qui est vraiment au programme.'], ['devoir', 'Tes devoirs déjà corrigés', 'Noia repérera les erreurs à ne pas refaire.'], ['fiche', 'Tes fiches de révision', 'Noia pourra t’interroger dessus.']);
    return list.filter(function (x) { return !has[x[0]]; }).map(function (x) { return { kind: x[0], title: x[1], why: x[2] }; });
  }

  return { chunk: chunk, tidy: tidy, isToc: isToc, docKinds: KINDS, guessDoc: guessDoc, gaps: gaps, plain: plain, parseQuick: parseQuick, eq: eq, merge3: merge3, addKey: addKey, diffKeys: diffKeys, schedule: schedule, outlook: outlook, mergeFeed: mergeFeed };
});
