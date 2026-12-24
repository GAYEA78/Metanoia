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

  return { eq: eq, merge3: merge3, addKey: addKey, diffKeys: diffKeys, schedule: schedule, outlook: outlook, mergeFeed: mergeFeed };
});
