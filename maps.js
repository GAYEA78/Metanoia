// The names of the places on Valorant's maps and where they are. No picture of the game: the published list gives a name and a point for each place, and the app draws its own chart from these points.
// Used by index.html (Aim, Maps, and the pictures of a lesson) and by lib/maps.mjs and lib/teach.mjs on the server.
(function (root, factory) { var api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; else root.Maps = api; })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var SRC = 'https://valorant-api.com/v1/maps', POOL = ['Abyss', 'Bind', 'Corrode', 'Haven', 'Lotus', 'Summit', 'Sunset'], POOL_AT = 'December 2026';
  var ZONES = { A: 'A side', B: 'B side', C: 'C side', M: 'Middle', T: 'Attackers', D: 'Defenders' };
  // What players say when the list uses another word.
  var ALSO = { Haven: { 'A Short': 'A Sewer' } };
  function arr(x) { return Array.isArray(x) ? x : []; }
  function text(x, n) { return typeof x === 'string' ? x.replace(/[^\p{L}\p{N} '’.&/-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, n) : ''; }

  // The published list, reduced to what is drawn: { n: name, s: sites, u: page of the picture, p: [[name, zone, x, y], …] }, x and y from 0 to 1.
  function tidy(json) {
    return arr(json && json.data).map(function (m) {
      var n = text(m && m.displayName, 24), s = text(m && m.tacticalDescription, 24), seen = {}, num = function (k) { return typeof m[k] === 'number' ? m[k] : 0; }; if (!n || !/Site/.test(s) || !num('xMultiplier') || !num('yMultiplier')) return null;
      var p = arr(m.callouts).map(function (c) {
        var r = text(c && c.regionName, 24), z = text(c && c.superRegionName, 24), l = c && c.location || {}; if (!r || !z || typeof l.x !== 'number' || typeof l.y !== 'number') return null;
        var side = /^att/i.test(z) ? 'T' : /^def/i.test(z) ? 'D' : /^mid/i.test(z) ? 'M' : /^[ABC]$/.test(z) ? z : ''; if (!side) return null;
        var name = (side === 'T' ? 'Attacker' : side === 'D' ? 'Defender' : z) + ' ' + r, x = l.y * m.xMultiplier + m.xScalarToAdd, y = l.x * m.yMultiplier + m.yScalarToAdd; if (seen[name] || !(x > -0.05 && x < 1.05 && y > -0.05 && y < 1.05)) return null; seen[name] = 1; return [name, side, Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000];
      }).filter(Boolean); return p.length >= 10 ? { n: n, s: s.replace(/\s*Sites?.*/, '').split('/').join(', '), u: /^https:\/\/media\.valorant-api\.com\//.test(m.displayIcon || '') ? m.displayIcon : '', p: p } : null;
    }).filter(Boolean).sort(function (a, b) { var i = POOL.indexOf(a.n) < 0, j = POOL.indexOf(b.n) < 0; return i !== j ? (i ? 1 : -1) : a.n < b.n ? -1 : 1; });
  }
  function valid(l) { return Array.isArray(l) && l.length > 0 && l.every(function (m) { return m && typeof m.n === 'string' && Array.isArray(m.p) && m.p.length > 5; }); }
  function byName(list, n) { var k = String(n || '').trim().toLowerCase(); return arr(list).filter(function (m) { return m.n.toLowerCase() === k; })[0] || null; }
  function short(p) { return p[0].replace(/^(?:[ABC]|Mid|Attacker|Defender) /, ''); }

  // ---------- places in a sentence ----------
  function esc(t) { return t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+'); }
  // "A Garden", "A garden", never "a garden": the capital tells the side from the article.
  function finder(name) { var m = /^(\S+) (.+)$/.exec(name), first = m[1].length === 1 ? m[1] : '[' + m[1][0] + m[1][0].toLowerCase() + ']' + m[1].slice(1); return new RegExp('(?:^|[^\\p{L}\\p{N}])' + first + '[\\s-]+(?:' + m[2].split('').map(function (c) { return c === ' ' ? '\\s+' : c.toLowerCase() !== c.toUpperCase() ? '[' + c.toLowerCase() + c.toUpperCase() + ']' : esc(c); }).join('') + ')(?![\\p{L}\\p{N}])', 'u'); }
  // The places named in a text, in the order they come up.
  function mentions(t, map) {
    var out = [], also = ALSO[map.n] || {}, add = function (re, i) { var m = re.exec(t); if (m) out.push([m.index, i]); }; t = String(t || ''); map.p.forEach(function (p, i) { add(finder(p[0]), i); }); Object.keys(also).forEach(function (k) { map.p.forEach(function (p, i) { if (p[0] === also[k]) add(finder(k), i); }); });
    return out.sort(function (a, b) { return a[0] - b[0]; }).map(function (x) { return x[1]; }).filter(function (v, i, l) { return l.indexOf(v) === i; });
  }
  // Which map a text is about: the one it names, else the only one where these places fit.
  function guess(t, list) {
    t = String(t || ''); var named = arr(list).map(function (m) { return [m, (t.match(new RegExp('(?:^|[^\\p{L}])' + esc(m.n) + '(?![\\p{L}])', 'gu')) || []).length]; }).filter(function (x) { return x[1]; }).sort(function (a, b) { return b[1] - a[1]; }); if (named.length) return named[0][0];
    var fit = arr(list).map(function (m) { return [m, mentions(t, m).filter(function (i) { return !/ (?:Site|Spawn)$/.test(m.p[i][0]); }).length]; }).sort(function (a, b) { return b[1] - a[1]; }); return fit.length && fit[0][1] >= 2 ? fit[0][0] : null;
  }
  function about(t) { return /\bvalorant\b/i.test(String(t || '')); }

  // ---------- pictures for a lesson ----------
  function picture(map, at) { var on = at.slice(0, 6), p = map.p; return { kind: 'map', map: map.n, spots: on.map(function (i) { return p[i]; }), rest: p.filter(function (x, i) { return on.indexOf(i) < 0; }) }; }
  function find(map, name) { var i = map.p.map(function (p) { return p[0].toLowerCase(); }).indexOf(String(name || '').replace(/\s+/g, ' ').trim().toLowerCase()); if (i < 0) { var m = mentions(name, map); i = m.length ? m[0] : -1; } return i; }
  var UNITS = 'm|meters?|metres?|feet|ft|yards?', WORDS = 'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty', FAKE = new RegExp('\\b(?:\\d+(?:[.,]\\d+)?|' + WORDS + ')(?:\\s|-)*(?:' + UNITS + ')\\b', 'i'), CHARTS = /\b(?:bars?|chart|graph|curve)\b/i;
  function sentences(t) { return String(t).match(/[^.!?]+[.!?]*\s*/g) || [String(t)]; }
  // Steps that name places get the chart with these places lit. What a model cannot know, such as distances, goes, unless his own file says it.
  function illustrate(steps, list, hint, sourced) {
    if (!valid(list)) return steps; var all = arr(steps).map(function (s) { return [arr(s.say).map(function (l) { return l.text; }).join(' '), typeof s.say === 'string' ? s.say : '', s.ask || '', s.why || '', arr(s.options).join('. ')].join(' '); }), main = guess(hint, list) || guess(all.join(' '), list);
    return arr(steps).map(function (s, k) {
      s = Object.assign({}, s); var pic = s.picture, keep = pic && (pic.kind === 'code' || pic.kind === 'formula'), chart = pic && (pic.kind === 'bars' || pic.kind === 'line'); if (keep) return s;
      if (s.type === 'show') {
        if (!sourced) { var say = s.say.map(function (l) { return Object.assign({}, l, { text: sentences(l.text).filter(function (t) { return !FAKE.test(t) && !(chart && CHARTS.test(t)); }).join('').trim() }); }).filter(function (l) { return l.text.length > 11; }); if (say.length) s.say = say; }
        var map = pic && pic.kind === 'map' && byName(list, pic.map) || guess(all[k], list) || main, at = [], had = pic && pic.kind === 'map' && map ? pic.spots.map(function (p) { return find(map, p[0]); }).filter(function (i) { return i >= 0; }) : [];
        if (map) { s.say.forEach(function (l) { mentions(l.text, map).forEach(function (i) { if (at.indexOf(i) < 0) at.push(i); }); }); had.forEach(function (i) { if (at.indexOf(i) < 0) at.push(i); }); }
        if (at.length) { s.picture = picture(map, at); s.say = s.say.map(function (l) { return Object.assign({}, l, { focus: mentions(l.text, map).map(function (i) { return at.indexOf(i); }).filter(function (i) { return i >= 0 && i < 6; }) }); }); }
        else if (chart && !sourced || pic && pic.kind === 'map') { s.picture = null; s.say = s.say.map(function (l) { return Object.assign({}, l, { focus: [] }); }); }
      } else if (s.type === 'guess' || s.type === 'check') {
        // The chart shows the places of the question, never those of the answers.
        var m2 = guess(all[k], list) || main, told = m2 ? mentions((typeof s.say === 'string' ? s.say : '') + ' ' + s.ask, m2) : [], off = m2 ? mentions(arr(s.options).join('. '), m2) : []; told = told.filter(function (i) { return off.indexOf(i) < 0; });
        if (told.length) s.picture = picture(m2, told); else if (pic && (chart && !sourced || pic.kind === 'map')) s.picture = null;
      } return s;
    });
  }

  // ---------- the chart ----------
  // o: width, focus (indexes, or null for all), labels ('all', 'focus', 'none'), key(i) -> class
  function layout(p, W, size, pad) {
    var xs = p.map(function (a) { return a[2]; }), ys = p.map(function (a) { return a[3]; }), x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys), k = Math.min((W - 2 * pad) / (x1 - x0 || 1), W * 0.98 / (y1 - y0 || 1)), up = Math.max(pad * 0.8, W * 0.075 + 4), H = Math.round((y1 - y0) * k + 2 * up), left = (W - (x1 - x0) * k) / 2, at = p.map(function (a) { return [left + (a[2] - x0) * k, up + (a[3] - y0) * k]; }); return { W: W, H: H, at: at };
  }
  // Names beside the dots, where they cover neither a dot nor another name. A name that fits nowhere is left out: the dot still answers to a tap.
  function names(p, L, size, wanted, full) { var far = full ? 18 : 13;
    var done = [], out = [], R = 9, hit = function (a, b) { return a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]; }, dots = L.at.map(function (a) { return [a[0] - R, a[1] - R, a[0] + R, a[1] + R]; }); wanted.forEach(function (i) {
      var t = full ? p[i][0] : short(p[i]), w = t.length * size * 0.56 + 4, h = size * 1.1, a = L.at[i], best = null; [[a[0] + far, a[1], 'start'], [a[0] - far, a[1], 'end'], [a[0], a[1] - far - h / 2, 'middle'], [a[0], a[1] + far + h / 2, 'middle'], [a[0] + 9, a[1] - 13, 'start'], [a[0] + 9, a[1] + 13, 'start'], [a[0] - 9, a[1] - 13, 'end'], [a[0] - 9, a[1] + 13, 'end']].some(function (c) { var x = c[2] === 'start' ? c[0] : c[2] === 'end' ? c[0] - w : c[0] - w / 2, b = [x, c[1] - h / 2, x + w, c[1] + h / 2]; if (b[0] < 2 || b[2] > L.W - 2 || b[1] < 0 || b[3] > L.H) return false; if (done.some(function (d) { return hit(b, d); }) || dots.some(function (d, j) { return j !== i && hit(b, d); })) return false; best = [c, b]; return true; });
      if (best) { done.push(best[1]); out.push({ i: i, t: t, x: best[0][0], y: best[0][1] + size * 0.35, a: best[0][2] }); }
    }); return out;
  }
  function chart(p, o) {
    o = o || {}; var W = o.width || 640, size = o.size || 14, pad = o.pad || 46, L = layout(p, W, size, pad), NS = 'http://www.w3.org/2000/svg', mk = function (t, a, to) { var n = document.createElementNS(NS, t); Object.keys(a).forEach(function (k) { n.setAttribute(k, a[k]); }); if (to) to.appendChild(n); return n; }, s = mk('svg', { viewBox: '0 0 ' + W + ' ' + L.H, class: 'vmap', role: 'img', 'aria-label': o.label || 'Chart of the places' }), R = o.area || W * 0.072, dots = [];
    Object.keys(ZONES).forEach(function (z) { var g = mk('g', { class: 'area z' + z }, s), mine = p.map(function (a, i) { return a[1] === z ? i : -1; }).filter(function (i) { return i >= 0; }); mine.forEach(function (i) { mk('circle', { cx: L.at[i][0].toFixed(1), cy: L.at[i][1].toFixed(1), r: R.toFixed(1) }, g); mine.forEach(function (j) { if (j > i && Math.hypot(L.at[i][0] - L.at[j][0], L.at[i][1] - L.at[j][1]) < R * 2.6) mk('line', { x1: L.at[i][0], y1: L.at[i][1], x2: L.at[j][0], y2: L.at[j][1], 'stroke-width': R * 1.5 }, g); }); }); });
    if (!o.plain) p.forEach(function (a, i) { var site = / Site$/.test(a[0]), g = mk('g', { class: 'spot z' + a[1] + (site ? ' site' : '') + (o.key ? ' ' + (o.key(i) || '') : '') }, s); mk('circle', { class: 'grab', cx: L.at[i][0], cy: L.at[i][1], r: 22 }, g); mk('circle', { class: 'dot', cx: L.at[i][0], cy: L.at[i][1], r: site ? 12 : 7 }, g); if (site) mk('text', { class: 'let', x: L.at[i][0], y: L.at[i][1] + 5, 'text-anchor': 'middle' }, g).textContent = a[1]; dots.push(g); });
    var wanted = o.names === undefined ? p.map(function (a, i) { return i; }) : o.names; if (!o.plain && wanted.length) names(p, L, size, wanted, o.full).forEach(function (n) { mk('text', { class: 'nm', x: n.x.toFixed(1), y: n.y.toFixed(1), 'text-anchor': n.a, 'font-size': size }, dots[n.i]).textContent = n.t; });
    return { node: s, dots: dots, at: L.at, W: W, H: L.H };
  }

  // ---------- learning them ----------
  function known(k, map) { var t = 0; map.p.forEach(function (p) { t += Math.min(3, k && k[p[0]] || 0); }); return Math.round(t / map.p.length / 3 * 100); }
  // The next one to ask: the least known, never the same twice in a row. New ones come a few at a time.
  function next(k, map, last, rnd) { rnd = rnd || Math.random; k = k || {}; var l = map.p.map(function (p, i) { return [k[p[0]] || 0, i, k[p[0]] !== undefined]; }).filter(function (x) { return x[1] !== last; }), open = l.filter(function (x) { return x[2] && x[0] < 3; }), fresh = l.filter(function (x) { return !x[2]; }), pool = open.length >= 5 ? open : open.concat(fresh.slice(0, 5 - open.length)); if (!pool.length) pool = l; var low = Math.min.apply(null, pool.map(function (x) { return x[0]; })), best = pool.filter(function (x) { return x[0] <= low + (rnd() < 0.3 ? 1 : 0); }); return best[Math.floor(rnd() * best.length)][1]; }
  function options(map, i, rnd) { rnd = rnd || Math.random; var a = map.p[i], near = map.p.map(function (p, j) { return [Math.hypot(p[2] - a[2], p[3] - a[3]) * (p[1] === a[1] ? 0.7 : 1), j]; }).filter(function (x) { return x[1] !== i; }).sort(function (x, y) { return x[0] - y[0]; }).slice(0, 6), out = [i]; while (out.length < 4 && near.length) out.push(near.splice(Math.floor(rnd() * near.length), 1)[0][1]); return out.map(function (x) { return [rnd(), x]; }).sort(function (x, y) { return x[0] - y[0]; }).map(function (x) { return x[1]; }); }
  return { SRC: SRC, POOL: POOL, POOL_AT: POOL_AT, ZONES: ZONES, tidy: tidy, valid: valid, byName: byName, short: short, mentions: mentions, guess: guess, about: about, find: find, picture: picture, illustrate: illustrate, chart: chart, known: known, next: next, options: options };
});
