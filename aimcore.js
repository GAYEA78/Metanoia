// The logic of the Aim section, without a screen: sensitivity, crosshair, difficulty, what a run says about the player, the plan of the day.
// Loaded by index.html (inlined by the build) and by the Node tests.
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.AimCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var RAD = Math.PI / 180, YAW = 0.07, HFOV = 103; // Valorant: degrees turned per count of the mouse at sensitivity 1, and its fixed field of view.
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function arr(x) { return Array.isArray(x) ? x : []; }
  function mean(l) { return l.length ? l.reduce(function (a, b) { return a + b; }, 0) / l.length : 0; }
  function median(l) { if (!l.length) return 0; var s = l.slice().sort(function (a, b) { return a - b; }), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }

  // ---------- mouse and view ----------
  function cm360(sens, dpi) { return 360 / (YAW * sens * dpi) * 2.54; }
  function edpi(sens, dpi) { return Math.round(sens * dpi * 10) / 10; }
  // The picture is 103° wide up to 16:9; on a wider screen the height stays that of 16:9.
  function vfov(aspect) { return 2 * Math.atan(Math.tan(HFOV / 2 * RAD) / Math.min(aspect, 16 / 9)) / RAD; }
  // A bank card is 8.56 cm long: the counts it takes give the real DPI of the mouse.
  var DPIS = [400, 450, 500, 600, 800, 900, 1000, 1200, 1500, 1600, 1800, 2000, 2400, 3000, 3200, 4000, 6400, 8000, 12800, 16000];
  function dpiFrom(counts) { var d = Math.abs(counts) / (8.56 / 2.54), best = DPIS.reduce(function (a, b) { return Math.abs(Math.log(b / d)) < Math.abs(Math.log(a / d)) ? b : a; }); return Math.abs(best / d - 1) < 0.07 ? best : Math.round(d / 10) * 10; }
  // How much the browser stretches the mouse: what it counted against what the mouse really sends over that length. No browser is off by more than about 2: beyond that, the slide was cut short.
  function stretch(counts, cm, dpi) { var k = Math.abs(counts) / (cm / 2.54 * dpi); if (!(k > 0.42 && k < 2.6)) return { bad: k < 1 ? 'short' : 'long', dpi: Math.round(k * dpi / 10) * 10 }; var near = [0.5, 2 / 3, 0.8, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5].reduce(function (a, b) { return Math.abs(Math.log(b / k)) < Math.abs(Math.log(a / k)) ? b : a; }); return { k: Math.abs(near / k - 1) < 0.045 ? near : Math.round(k * 100) / 100, dpi: Math.round(k * dpi / 10) * 10 }; }
  // A correction that no browser needs came from a failed check: it goes, with the runs played at that speed. "old" keeps them, out of the levels.
  function mend(aim) {
    if (!aim || aim.scale === undefined || aim.scale >= 0.4 && aim.scale <= 2.5) return aim; var a = Object.assign({}, aim), was = a.sens * a.scale; delete a.scale; if (a.sens === 0.03 && a.dpi === 1600) a.sens = 0.09;
    if (a.days) { a.days = Object.assign({}, a.days); Object.keys(a.days).forEach(function (k) { a.days[k] = Object.assign({}, a.days[k]); delete a.days[k].l; }); } // The levels of these days were those of another speed.
    a.old = arr(a.runs).concat(arr(a.old)).slice(0, 200); a.runs = []; a.mended = { t: a.old.length ? a.old[0].t : 0, by: Math.round(was / a.sens * 10) / 10 }; return a;
  }
  function sensWord(sens, dpi) { var e = sens * dpi; return e < 160 ? 'Slower than almost every pro. Fine for tiny corrections, hard for turning around.' : e < 200 ? 'On the slow side of what pros use.' : e <= 400 ? 'Right where most pros play.' : e <= 560 ? 'On the fast side of what pros use.' : 'Much faster than pros. Small corrections are hard at this speed: try a lower one.'; }

  // ---------- crosshair ----------
  var COLORS = ['#ffffff', '#00ff00', '#7fff00', '#dfff00', '#ffff00', '#00ffff', '#ff00ff', '#ff0000'], BASE = { c: 0, u: 'FFFFFFFF', h: 1, t: 1, o: 0.5, d: 0, z: 2, a: 1, '0b': 1, '0t': 2, '0l': 6, '0v': 6, '0g': 0, '0o': 3, '0a': 0.8, '1b': 1, '1t': 2, '1l': 2, '1v': 2, '1g': 0, '1o': 10, '1a': 0.35 };
  // The code Valorant exports: "0;P;c;5;h;0;0l;4;…". What it leaves out keeps the default of the game. null: not a code.
  function crosshair(code) {
    var t = String(code || '').trim().split(';'), s = 'G', sec = { G: {}, P: {}, A: {}, S: {} }; if (t[0] !== '0' || String(code).length > 900) return null;
    for (var i = 1; i < t.length;) { if (t[i] === 'P' || t[i] === 'A' || t[i] === 'S') { s = t[i++]; continue; } if (t[i] === '') { i++; continue; } if (i + 1 >= t.length) break; sec[s][t[i]] = t[i + 1]; i += 2; }
    var g = function (k, lo, hi) { var v = sec.P[k] === undefined ? BASE[k] : parseFloat(sec.P[k]); return isFinite(v) ? clamp(v, lo, hi) : BASE[k]; }, c = g('c', 0, 8), u = /^[0-9a-f]{6}/i.exec(sec.P.u || BASE.u), line = function (n) { return { on: !!g(n + 'b', 0, 1), w: g(n + 't', 0, 10), l: g(n + 'l', 0, 20), v: g(n + 'g', 0, 1) ? g(n + 'v', 0, 20) : g(n + 'l', 0, 20), gap: g(n + 'o', 0, 40), a: g(n + 'a', 0, 1) }; };
    return { color: c === 8 ? '#' + (u ? u[0] : 'ffffff').toLowerCase() : COLORS[c] || COLORS[0], out: g('h', 0, 1) ? { w: g('t', 1, 6), a: g('o', 0, 1) } : null, dot: g('d', 0, 1) ? { w: g('z', 1, 6), a: g('a', 0, 1) } : null, lines: [line('0'), line('1')] };
  }
  // The rectangles to draw, in whole pixels around the centre: outlines first.
  function crossRects(x, scale) {
    var k = scale || 1, px = function (v) { return v > 0 ? Math.max(1, Math.round(v * k)) : 0; }, fill = [], back = [], add = function (l, t, w, h, a) { if (w <= 0 || h <= 0 || a <= 0) return; if (x.out) { var o = px(x.out.w); back.push({ x: l - o, y: t - o, w: w + 2 * o, h: h + 2 * o, color: '#000000', a: x.out.a }); } fill.push({ x: l, y: t, w: w, h: h, color: x.color, a: a }); };
    x.lines.forEach(function (n) { if (!n.on || !n.w) return; var w = px(n.w), l = px(n.l), v = px(n.v), g = px(n.gap), m = 0 - Math.floor(w / 2); add(g, m, l, w, n.a); add(0 - g - l, m, l, w, n.a); add(m, g, w, v, n.a); add(m, 0 - g - v, w, v, n.a); });
    if (x.dot) { var d = px(x.dot.w), m = Math.floor(d / 2); add(-m, -m, d, d, x.dot.a); } return back.concat(fill);
  }

  // ---------- difficulty ----------
  // A level is a speed of aim. Fitts' law: the time to reach a target grows with log2(distance / size + 1), and a level says how many of these bits must be handled per second.
  function bits(d, w) { return Math.log(d / w + 1) / Math.LN2; }
  function pace(L) { return 2.2 + 0.075 * L; }
  function react(L) { return 0.34 - 0.0013 * L; }
  function allow(L, d, w, known) { return (known ? 0.1 : react(L)) + 0.07 + bits(d, w) / pace(L); }
  // Up a little when it works, down four times as much when it fails: it settles where eight tries out of ten succeed, hard enough to learn, easy enough to stay clean.
  // "fresh": the first time, it climbs faster to find him.
  function stair(start, fresh) {
    var s = { level: clamp(start, 0, 110), step: fresh ? 8 : 3, list: [], fails: 0 };
    s.add = function (ok) { s.list.push([s.level, ok ? 1 : 0]); if (!ok) { s.fails++; s.step = Math.max(1.1, s.step * 0.6); } s.level = clamp(s.level + (ok ? s.step : -s.step * (s.fails === 1 ? 2 : 4)), 0, 110); return s.level; }; return s;
  }
  // The level where he succeeds eight times out of ten, from every try of the run at once.
  function fit(list, before) {
    if (list.length < 5) return null; var best = 0, top = -1e9, S = 7, miss = 0.03;
    for (var L = 0; L <= 120; L += 0.5) { var q = before == null ? 0 : -Math.pow((L - 10.8 - before) / 18, 2) / 2; for (var i = 0; i < list.length; i++) { var p = 0.01 + (1 - miss - 0.01) / (1 + Math.exp((list[i][0] - L) / S)); q += Math.log(list[i][1] ? p : 1 - p); } if (q > top) { top = q; best = L; } }
    var seen = list.map(function (x) { return x[0]; }); return Math.round(clamp(best - 10.8, Math.max(0, Math.min.apply(null, seen) - 8), Math.min(110, Math.max.apply(null, seen) + 5)) * 10) / 10; // Never far beyond what he has really been shown.
  }

  // ---------- the drills ----------
  var HEAD = 0.125, SKILLS = { place: ['Crosshair placement', 0.2], flick: ['Flicks', 0.16], fine: ['Precision', 0.16], move: ['Stop and shoot', 0.12], follow: ['Moving targets', 0.12], quick: ['Reaction', 0.1], recoil: ['Recoil', 0.08], many: ['Target switching', 0.06] };
  var DRILLS = {
    grid: { name: 'Speed grid', skill: 'flick', weight: 0.4, secs: 60, what: 'Three targets, always. Hit one, another appears. Go fast, but stay above 85% accuracy.', cue: 'Look at the next target before you shoot this one.' },
    taps: { name: 'One taps', skill: 'flick', weight: 1, secs: 60, what: 'One enemy, one bullet, straight to the head. He leaves if you miss or wait too long.', cue: 'Look at the head, not at your crosshair. Your hand follows your eyes.' },
    micro: { name: 'Micro shots', skill: 'fine', weight: 1, secs: 60, what: 'Heads close to your crosshair, one bullet each. Fingers and wrist only.', cue: 'Loosen your grip. Small move, full stop, click.' },
    multi: { name: 'Three at once', skill: 'many', weight: 1, secs: 60, what: 'Several enemies together. One bullet each, nearest first.', cue: 'Pick the order before the first shot.' },
    strafe: { name: 'Strafe shots', skill: 'follow', weight: 1, secs: 60, what: 'He strafes and changes direction. Put one bullet in his head.', cue: 'Stay with him, then shoot just as he turns.' },
    track: { name: 'Stay on him', skill: 'follow', weight: 0.6, secs: 45, what: 'No shooting. Keep your crosshair on the bright part of a moving enemy.', cue: 'Watch the target, never the crosshair. Smooth beats fast.' },
    hold: { name: 'Hold the angle', skill: 'quick', weight: 1, secs: 60, what: 'Wait at the lit corner. Shoot the head that comes out. Blue ones are teammates.', cue: 'Leave a small gap between the corner and your crosshair, so that he walks into it.' },
    react: { name: 'Reaction test', skill: 'quick', weight: 0.6, secs: 30, what: 'Click as soon as the screen turns green. Eight tries.', cue: 'Relax your hand and wait. Guessing costs you the try.' },
    peek: { name: 'Peek and stop', skill: 'move', weight: 1, secs: 75, what: 'Step out with A or D on the side of the arrow, stop, shoot the head, go back behind the wall.', cue: 'Release the key, then click. A bullet fired while moving goes anywhere.' },
    burst: { name: 'Burst control', skill: 'recoil', weight: 1, secs: 60, what: 'Hold the trigger and pull down to keep the whole burst on his chest and head.', cue: 'First two bullets are free. Then pull down, steady, about the height of a head every two bullets.' },
    place: { name: 'Pre-aim', skill: 'place', weight: 1, secs: 75, what: 'You walk on your own. Keep your crosshair where the next head will appear.', cue: 'Head height, always. Slide along the edge of each wall as you get closer.' }
  };
  var IDS = Object.keys(DRILLS);
  // Not a drill: an empty room with a line every 15 degrees, to compare the speed of the mouse with the game. It counts nowhere.
  // Walking in the Saltworks: to learn where to stand, to find a place fast, to clear corners. They count in no level either.
  DRILLS.tour = { name: 'Walk around', skill: '', weight: 0, secs: 3600, what: 'Walk freely. The name of the place is at the top, the plan is in the corner. Step on a glowing ring to learn why it is a good place to stand.', cue: 'Keep your crosshair at head height, even when nobody is there.' };
  DRILLS.find = { name: 'Find the place', skill: '', weight: 0, secs: 900, what: 'You get the name of a place. Go there as fast as you can, eight times. The plan shows no names.', cue: 'Look up only when you turn. Your crosshair stays on the next corner.' };
  DRILLS.clear = { name: 'Clear the corners', skill: '', weight: 0, secs: 3600, what: 'Three rounds. Four enemies wait on the way to a site, and they shoot back. Check every corner before you pass it.', cue: 'One corner at a time, crosshair first, then your feet.' };
  DRILLS.site = { name: 'Hold the site', skill: '', weight: 0, secs: 3600, what: 'Five rounds, alone on a site. They come from two or three ways at once, trade, and plant if you let them. Then you have 45 seconds to defuse.', cue: 'Take one, move, take the next one from somewhere else.' };
  DRILLS.retake = { name: 'Retake', skill: '', weight: 0, secs: 3600, what: 'Five rounds. The charge is already down and they guard it. Clear your way in, then hold E for seven seconds to defuse. Half stays done if you let go after it.', cue: 'Listen to the charge, clear the corners on the way, defuse last.' };
  DRILLS.feel = { name: 'Feel your sensitivity', skill: '', weight: 0, secs: 900, what: '', cue: '' };
  // What one try looks like at a level. "r" gives numbers between 0 and 1. Distances in metres, angles in degrees, times in seconds.
  function size(dist) { return 2 * Math.atan(HEAD / dist) / RAD; }
  // How far from the head a crosshair may wait: a better player keeps it closer, so his level leaves him less time to bring it there.
  function near(L, low, high) { return lerp(low, high, clamp(L / 100, 0, 1)); }
  function holdTime(L, w, jiggle) { return allow(L, near(L, 4, 0.9), w) + (jiggle ? 0.07 : 0); }
  // The first of a group has to be found; the next ones are already seen.
  function multiTime(L, d, w, known) { return allow(L, Math.max(6, d), w, known) * 1.02 + (known ? 0 : 0.08); }
  var TRY = {
    taps: function (L, r) { var d = lerp(7 + 0.06 * L, 13 + 0.2 * L, r()), off = lerp(8, 34, r()), w = size(d); return { dist: d, off: off, side: r() < 0.5 ? -1 : 1, high: r() < 0.3 ? lerp(0.6, 2.4, r()) : 0, w: w, allow: allow(L, off, w), gap: lerp(0.3, 0.75, r()) }; },
    micro: function (L, r) { var w = lerp(1.25, 0.42, clamp(L / 100, 0, 1.05)), off = lerp(1.3, 6, r()); return { off: off, ang: (r() < 0.5 ? 0 : 180) + lerp(-32, 32, r()), w: w, allow: allow(L, off, w) * 0.96, gap: 0.05 }; },
    multi: function (L, r) { var n = L > 80 ? 5 : L > 50 ? 4 : 3, l = [], at = -lerp(14, 24, r()) * (n - 1) / 2; for (var i = 0; i < n; i++) { l.push({ off: at + lerp(-4, 4, r()), dist: lerp(8 + 0.05 * L, 13 + 0.12 * L, r()), high: r() < 0.25 ? lerp(0.6, 1.8, r()) : 0 }); at += lerp(13, 25, r()); } return { bots: l, gap: 0.55 }; },
    strafe: function (L, r) { var d = lerp(8 + 0.03 * L, 12 + 0.09 * L, r()), w = size(d), v = lerp(2.4, 5.4, clamp(L / 70, 0, 1)), off = lerp(4, 16, r()); return { dist: d, off: off, side: r() < 0.5 ? -1 : 1, w: w, speed: v, turn: [lerp(0.75, 0.26, clamp(L / 90, 0, 1)), lerp(1.5, 0.62, clamp(L / 90, 0, 1))], allow: allow(L, off, w * 0.8) + 0.17, gap: 0.3 }; },
    track: function (L) { return { dist: 11, radius: lerp(0.29, 0.14, clamp(L / 100, 0, 1)), speed: lerp(1.8, 6.6, clamp(L / 100, 0, 1)), turn: [lerp(1.2, 0.4, clamp(L / 100, 0, 1)), lerp(2.4, 1.1, clamp(L / 100, 0, 1))] }; },
    hold: function (L, r) { var d = lerp(11 + 0.04 * L, 14 + 0.12 * L, r()), w = size(d), k = r(); return { dist: d, w: w, wait: lerp(0.7, 2.4, r()), kind: L > 25 && k < 0.15 ? 'friend' : L > 35 && k < 0.38 ? 'jiggle' : 'swing', speed: lerp(2.9, 5.4, clamp(L / 60 + (r() - 0.5) * 0.4, 0, 1)), out: lerp(0.7, 1.7, r()) }; },
    peek: function (L, r) { var d = lerp(10 + 0.03 * L, 14 + 0.1 * L, r()), w = size(d); return { dist: d, w: w, x: lerp(2.2, 4.6, r()), allow: allow(L, near(L, 5.5, 1.5), w) + 0.09 }; },
    burst: function (L, r) { return { dist: lerp(7 + 0.03 * L, 9 + 0.12 * L, r()), off: lerp(3, 14, r()), side: r() < 0.5 ? -1 : 1, shots: L < 25 ? 6 : L < 50 ? 8 : 10, zone: 0.27, hint: clamp(1 - (L - 22) / 16, 0, 1), walk: L > 62 ? lerp(0, 1.6, clamp((L - 62) / 38, 0, 1)) : 0, gap: 0.6 }; },
    place: function (L, r) { var e = (r() < 0.5 ? -1 : 1) * lerp(0.45, 1, r()), back = lerp(3, 7 + 0.05 * L, r()), seen = lerp(3, 6.5 + 0.03 * L, r()), w = size(back + seen); return { edge: e, back: back, seen: seen, x: e * (seen + back) / seen, high: L > 30 && r() < 0.28 ? lerp(0.5, 1.2, r()) : 0, empty: r() < 0.14, w: w, allow: allow(L, near(L, 5, 1.2), w) }; }
  };
  function walkSpeed(L) { return lerp(2.4, 4.6, clamp(L / 90, 0, 1)); }
  // Runs scored by a plain measure instead of tries.
  function gridLevel(perSecond, accuracy) { return Math.round(clamp((perSecond - 0.8) / 0.021 - Math.max(0, 85 - accuracy) * 0.8, 0, 110) * 10) / 10; }
  function reactLevel(ms) { return Math.round(clamp((350 - ms) / 2, 0, 110) * 10) / 10; }

  // ---------- the rifle ----------
  // Kick of each bullet in degrees, from the public files of the game (Vandal, build 13.11): up, then sideways once the climb is over.
  var UP = [[0, 0], [1, 0.4], [2, 0.9], [7, 7.6], [8.77, 7.455], [10.49, 8.084], [12.8, 7.535], [14.87, 8.163]], ACROSS = [[0, 0], [3, 0.15], [12.35, 2], [14.95, 1.938]], LOOSE = [[0, 0.25], [1, 0.3], [2, 0.35], [5, 1]], RATE = 9.75;
  function curve(l, x) { for (var i = 1; i < l.length; i++) if (x <= l[i][0]) return lerp(l[i - 1][1], l[i][1], (x - l[i - 1][0]) / (l[i][0] - l[i - 1][0])); return l[l.length - 1][1]; }
  function kick(n, side) { return { up: curve(UP, n), across: curve(ACROSS, n) * side, loose: curve(LOOSE, n) }; }
  var RUN = 5.4, STILL = 0.275; // Rifle in hand: running speed in m/s, and the share of it under which a bullet flies straight.
  function step(v, want, dt) { var a = want ? (v * want < 0 ? 75 : 50) : 45, to = want * RUN; return v < to ? Math.min(to, v + a * dt) : Math.max(to, v - a * dt); }

  // ---------- what a flick says ----------
  // points: [time in ms since the target appeared, x, y], the aim measured from the centre of the target in degrees. The last one is the shot.
  function flick(points, w) {
    if (points.length < 4) return null; var a = points[0], D = Math.hypot(a[1], a[2]); if (D < w * 0.75) return null;
    var ux = -a[1] / D, uy = -a[2] / D, go = function (p) { return ((p[1] - a[1]) * ux + (p[2] - a[2]) * uy) / D; }, end = points[points.length - 1], on = null, i, need = Math.max(0.05, 0.25 / D);
    for (i = 1; i < points.length; i++) if (Math.hypot(points[i][1] - a[1], points[i][2] - a[2]) / D > need) { on = i; break; } if (on === null) return null;
    // Speed along the way, smoothed over about 25 ms; the first movement ends where it falls under a seventh of its peak.
    var v = points.map(function (p, k) { var j = k; while (j > 0 && p[0] - points[j][0] < 25) j--; var dt = p[0] - points[j][0]; return dt > 0 ? (go(p) - go(points[j])) / dt : 0; }), peak = 0, at = on, stop = points.length - 1;
    for (i = on; i < points.length; i++) { if (v[i] > peak) { peak = v[i]; at = i; } else if (v[i] < peak / 7 && go(points[i]) > 0.35) { stop = i; break; } if (v[i] < peak / 7 && go(points[i]) > 0.35) { stop = i; break; } }
    var far = go(points[stop]), top = far; for (i = at; i <= stop; i++) top = Math.max(top, go(points[i]));
    var inside = null; for (i = points.length - 1; i >= 0 && Math.hypot(points[i][1], points[i][2]) <= w / 2; i--) inside = points[i][0];
    return { react: points[on][0], move: points[stop][0] - points[on][0], land: Math.round((Math.max(far, top) - 1) * 1000) / 1000, over: (Math.max(far, top) - 1) * D > w / 2, short: (far - 1) * D < -w / 2 && !((top - 1) * D > w / 2), fix: end[0] - points[stop][0], wait: inside === null ? null : end[0] - inside, speed: v[points.length - 1] * D, total: end[0] };
  }
  // One run in a few numbers, small enough to be kept for months.
  function digest(tries) {
    var f = tries.map(function (t) { return t.flick; }).filter(Boolean), pc = function (n, d) { return d ? Math.round(n / d * 100) : 0; }, shots = tries.filter(function (t) { return t.err; }), miss = shots.filter(function (t) { return !t.hit; }), o = { n: tries.length, h: pc(tries.filter(function (t) { return t.hit; }).length, shots.length || tries.length) };
    if (f.length >= 5) { o.r = Math.round(median(f.map(function (x) { return x.react; }))); o.o = pc(f.filter(function (x) { return x.over; }).length, f.length); o.u = pc(f.filter(function (x) { return x.short; }).length, f.length); var w = f.map(function (x) { return x.wait; }).filter(function (x) { return x !== null; }); if (w.length >= 4) o.w = Math.round(median(w)); o.z = Math.round(median(f.map(function (x) { return x.total; }))); }
    if (shots.length >= 5) { o.x = Math.round(mean(shots.map(function (t) { return t.err[0]; })) * 100) / 100; o.y = Math.round(mean(shots.map(function (t) { return t.err[1]; })) * 100) / 100; o.l = pc(miss.filter(function (t) { return t.err[1] < -1; }).length, shots.length); o.e = pc(tries.filter(function (t) { return t.why === 'early'; }).length, tries.length); }
    // Where it goes wrong: left or right, close or far, at the start or at the end. Only with enough tries on both sides.
    var rate = function (l) { return pc(l.filter(function (t) { return t.hit; }).length, l.length); }, two = function (a, b, x, y) { if (a.length >= 6 && b.length >= 6) { o[x] = rate(a); o[y] = rate(b); } }, from = tries.filter(function (t) { return t.from; });
    two(from.filter(function (t) { return t.from[0] < -1; }), from.filter(function (t) { return t.from[0] > 1; }), 'hl', 'hr'); two(from.filter(function (t) { return Math.hypot(t.from[0], t.from[1]) < 9; }), from.filter(function (t) { return Math.hypot(t.from[0], t.from[1]) >= 18; }), 'hn', 'hf'); if (tries.length >= 16) two(tries.slice(0, tries.length >> 1), tries.slice(tries.length >> 1), 'h1', 'h2');
    if (f.length >= 8) o.ln = Math.round(median(f.map(function (x) { return x.land; })) * 100);
    ['slow', 'moving', 'friend'].forEach(function (k) { var n = tries.filter(function (t) { return t.why === k; }).length; if (n) o[k.charAt(0) === 's' ? 's' : k.charAt(0)] = pc(n, tries.length); }); return o;
  }

  // ---------- the coach ----------
  // Each problem: how to see it in the numbers, what it means, what to do, and one thing to keep in mind in the next match.
  var FIX = {
    over: ['You fly past the head', function (s) { return s.o - 30; }, function (s) { return 'On ' + s.o + '% of your flicks you go past the head, then come back.'; }, 'Start the move just as fast, but let it die out before the head. Slow the last third.', 'Stop just before the head, then finish.'],
    short: ['You stop short', function (s) { return s.u - 42; }, function (s) { return 'On ' + s.u + '% of your flicks you land before the head and need a second move.'; }, 'Commit to the full distance. For anything wide, move from the elbow, not only the wrist.', 'One full move, not two small ones.'],
    wait: ['You wait before you click', function (s) { return s.w === undefined ? -99 : (s.w - 120) / 3; }, function (s) { return 'Your crosshair sits on the head for ' + s.w + ' ms before you shoot.'; }, 'Trust it. Click the moment you arrive, even if you miss a few this week.', 'On the head? Click.'],
    early: ['You click before you arrive', function (s) { return s.e === undefined ? -99 : (s.e - 12) * 1.5; }, function (s) { return s.e + '% of your bullets leave while your crosshair is still travelling.'; }, 'Move, stop, click: three beats. Go a little slower until it is clean, the speed comes back alone.', 'Let the crosshair stop, then click.'],
    low: ['You shoot under the head', function (s) { return s.l === undefined ? -99 : (s.l - 14) * 1.4; }, function (s) { return s.l + '% of your bullets go under the head.'; }, 'Carry your crosshair one head higher than feels natural, all the time.', 'Crosshair at head height, always.'],
    moving: ['You shoot while moving', function (s) { return (s.m || 0) - 10; }, function (s) { return s.m + '% of your bullets leave before you have stopped. They go anywhere.'; }, 'Release the key first. Listen to your own rhythm: release, click.', 'Feet still, then shoot.'],
    slow: ['You run out of time', function (s) { return ((s.s || 0) - 22) * 0.7; }, function (s) { return s.s + '% of the enemies leave before you shoot.'; }, 'Start moving the moment you see a color, even before you know exactly where it is.', 'See him, move. Think after.'],
    friend: ['You shoot teammates', function (s) { return ((s.f || 0) - 3) * 3; }, function (s) { return s.f + '% of your tries were bullets at a teammate.'; }, 'Look for the color first. A tenth of a second to check is worth it.', 'Color first, then click.'],
    far: ['Your crosshair waits too far away', function (s) { return s.p === undefined ? -99 : (s.p - 3) * 9; }, function (s) { return 'When a head appears, your crosshair is ' + s.p + '° away. The closer it waits, the less you have to move: aim for under 2°.'; }, 'Slide along the edge of the wall as you get closer, and leave a small gap for him to step into.', 'Aim where he will be, not where the wall is.'],
    lag: ['You trail behind the target', function (s) { return s.g === undefined ? -99 : (s.g - 0.45) * 60; }, function (s) { return 'You are ' + s.g + '° behind him on average.'; }, 'Watch his chest, not your crosshair, and match his speed instead of catching up in jumps.', 'Match his speed, do not chase him.'],
    pull: ['You don’t pull down enough', function (s) { return s.k === undefined ? -99 : (s.k - 0.7) * 18; }, function (s) { return 'Your burst climbs ' + s.k + '° above where you aim.'; }, 'After the second bullet, pull down steadily. Think of the enemy’s belt by the eighth.', 'Two bullets, then pull down. Far away: two bullets, stop, two bullets.'],
    push: ['You pull down too much', function (s) { return s.k === undefined ? -99 : (-0.8 - s.k) * 18; }, function (s) { return 'Your burst ends ' + Math.abs(s.k) + '° under where you aim.'; }, 'Wait for the third bullet before you pull, and stop pulling around the eighth.', 'Pull later, pull less.']
  };
  // The one thing that costs the most, from the last runs. null: nothing stands out.
  function coach(runs) {
    var best = null; runs = arr(runs).filter(function (r) { return !r.c; }); Object.keys(FIX).forEach(function (k) {
      var f = FIX[k], seen = runs.slice(0, 14).map(function (r) { var c = f[1](r); return isFinite(c) && c > -90 ? [c, r] : null; }).filter(Boolean); if (!seen.length) return;
      var cost = mean(seen.map(function (x) { return x[0]; })); if (cost > 0 && (!best || cost > best.cost)) { var worst = seen.slice().sort(function (a, b) { return b[0] - a[0]; })[0][1]; best = { key: k, cost: Math.round(cost), title: f[0], text: f[2](worst), fix: f[3], cue: f[4], drill: worst.d }; }
    }); return best;
  }
  // A lower or higher sensitivity is only worth trying when the same fault stays for days.
  function sensAdvice(runs, sens) {
    var l = arr(runs).filter(function (r) { return r.o !== undefined && (r.d === 'taps' || r.d === 'micro' || r.d === 'multi'); }).slice(0, 24), days = {}; l.forEach(function (r) { days[Math.floor(r.t / 1440)] = 1; }); if (l.length < 12 || Object.keys(days).length < 4) return null;
    var over = mean(l.map(function (r) { return r.o; })), under = mean(l.map(function (r) { return r.u; })), d = over - under; if (Math.abs(d) < 22) return null; var to = Math.round(sens * (d > 0 ? 0.92 : 1.08) * 1000) / 1000;
    return { to: to, text: d > 0 ? 'For several days you have gone past the target far more often than you stopped short. Try ' + to + ' for two weeks, in the game and here.' : 'For several days you have stopped short far more often than you went past. Try ' + to + ' for two weeks, in the game and here.' };
  }

  // ---------- what Aronai gets to learn from him ----------
  // The numbers it may follow from one session to the next: name, where to read it, and whether less is better.
  var WATCH = { hit: ['first-bullet hits, %', 'h', 1], too_far: ['flicks that go too far, %', 'o', -1], too_short: ['flicks that stop short, %', 'u', -1], wait: ['wait on the head before the click, ms', 'w', -1], react: ['time before the first movement, ms', 'r', -1], total: ['time to the shot, ms', 'z', -1], low: ['bullets under the head, %', 'l', -1], placement: ['distance from the head when he appears, degrees', 'p', -1], trail: ['degrees behind a moving target', 'g', -1], burst: ['height of the bursts, degrees', 'k', 0], landing: ['where the first move lands, % of the distance, minus is short', 'ln', 0] };
  function some(runs, d, k) { return arr(runs).filter(function (r) { return !r.c && (!d || r.d === d) && r[k] !== undefined && r[k] !== null; }).map(function (r) { return r[k]; }); }
  function round1(v) { return Math.round(v * 10) / 10; }
  function report(aim, now) {
    var runs = arr(aim.runs).filter(function (r) { return !r.c; }), L = levels(runs), W = levels(runs, now - 7 * 1440), out = { sensitivity: { value: aim.sens, dpi: aim.dpi, edpi: edpi(aim.sens, aim.dpi), cm_for_full_turn: round1(cm360(aim.sens, aim.dpi)) }, level: L.all, skills: {}, drills: [], faults: [], past_advice: [] }, days = {};
    runs.forEach(function (r) { if (now - r.t < 14 * 1440) days[Math.floor(r.t / 1440)] = 1; }); out.days_trained_in_14 = Object.keys(days).length;
    Object.keys(L.skills).forEach(function (k) { out.skills[SKILLS[k][0]] = W.skills[k] === undefined ? { now: L.skills[k] } : { now: L.skills[k], week_ago: W.skills[k] }; });
    IDS.forEach(function (d) {
      var l = runs.filter(function (r) { return r.d === d; }).slice(0, 6); if (!l.length) return; var x = { drill: d, name: DRILLS[d].name, levels_old_to_new: l.map(function (r) { return r.v; }).reverse() }, put = function (name, k) { var v = some(l, d, k); if (v.length) x[name] = round1(mean(v)); };
      put('hit_percent', 'h'); put('before_first_move_ms', 'r'); put('to_the_shot_ms', 'z'); put('too_far_percent', 'o'); put('too_short_percent', 'u'); put('first_move_lands_percent', 'ln'); put('waits_on_head_ms', 'w'); put('under_the_head_percent', 'l'); put('clicked_early_percent', 'e'); put('ran_out_of_time_percent', 's'); put('shot_while_moving_percent', 'm'); put('hit_left', 'hl'); put('hit_right', 'hr'); put('hit_near', 'hn'); put('hit_far', 'hf'); put('hit_first_half', 'h1'); put('hit_second_half', 'h2'); put('degrees_from_head', 'p'); put('degrees_behind', 'g'); put('burst_height_degrees', 'k'); out.drills.push(x);
    });
    Object.keys(FIX).forEach(function (k) { var f = FIX[k], s = runs.slice(0, 14).map(function (r) { var c = f[1](r); return isFinite(c) && c > 0 ? [c, r] : null; }).filter(Boolean); if (s.length) out.faults.push({ cost: Math.round(mean(s.map(function (x) { return x[0]; })) * s.length / 3), what: f[0], seen: f[2](s[0][1]) }); }); out.faults = out.faults.sort(function (a, b) { return b.cost - a.cost; }).slice(0, 4).map(function (f) { return { what: f.what, seen: f.seen }; });
    // Did the last advice work? The same number, before and since.
    arr(aim.notes).slice(0, 4).forEach(function (n) { var w = WATCH[n.watch], since = w ? some(runs.filter(function (r) { return r.t > n.t; }), n.on || '', w[1]) : []; out.past_advice.push({ days_ago: Math.round((now - n.t) / 1440), advice: n.head, asked: arr(n.todo).map(function (x) { return x.drill + ': ' + x.how; }), followed: w ? w[0] : '', before: n.from, since: since.length ? round1(mean(since)) : null, runs_since: since.length }); });
    // Rounds in the Saltworks, against enemies who shoot back: the closest thing to a match.
    var f = arr(aim.fights).filter(function (x) { return now - x.t < 14 * 1440; }).slice(0, 6); if (f.length) out.rounds_against_enemies = f.map(function (x) { return { mode: DRILLS[x.d].name, enemies: ['Easy', 'Steady', 'Sharp', 'Fierce', 'Extreme'][x.lv], days_ago: Math.round((now - x.t) / 1440), rounds_won: x.w, rounds: x.n, kills: x.k, deaths: x.x, hit_percent: x.ac, head_percent_of_hits: x.hs, degrees_from_him_when_he_appears: x.p, to_the_first_bullet_ms: x.f, shot_while_moving_percent: x.mv, killed_from_the_side: x.un }; });
    var adv = sensAdvice(runs, aim.sens); out.sensitivity.enough_data_to_change = !!adv; if (adv) out.sensitivity.measured_suggestion = adv.to; return out;
  }
  // Where a followed number stands today.
  function reading(runs, watch, d) { var w = WATCH[watch], l = w ? some(runs, d || '', w[1]).slice(0, 5) : []; return l.length ? round1(mean(l)) : null; }

  // ---------- rounds against enemies who shoot back ----------
  // What one series says, in a sentence. w: see ended() in aim.js
  function fightWord(w, now, next) {
    if (w.mv > 30) return w.mv + '% of your bullets left while you were moving: they go anywhere. Press the opposite key, then shoot.'; if (w.p !== null && w.p > 14) return 'Your crosshair was ' + w.p + '° away when they appeared. Put it on the corner before you step past it.'; if (w.un >= 2) return w.un + ' of them got you from the side. Clear the close corner first, one angle at a time.'; if (w.f !== null && w.f > 650) return 'Your first bullet left after ' + w.f + ' ms. Wait with the crosshair at head height, so that you only have to click.'; if (w.hs < 20 && w.k > 2) return 'Few heads. Raise the crosshair a little, and shoot two or three bullets at a time.';
    return w.w >= w.n - 1 && next ? 'You are ready for ' + next + '.' : w.w <= 1 ? 'A hard one. Play fewer angles at once: show yourself to one enemy only.' : 'Good rounds on ' + now + '. Same thing again, a little calmer.';
  }

  // ---------- levels ----------
  // A run: { d: drill, t: minutes since 1970, v: level, b: weekly check, c: warm-up with cold hands, never counted in a level, and its digest }. Newest first. A drill's level is that of its last runs, so that one bad day does not erase a month.
  function levels(runs, until) {
    var by = {}, out = { drills: {}, skills: {}, all: null }; arr(runs).forEach(function (r) { if (r.v == null || r.c || !DRILLS[r.d] || until && r.t > until) return; (by[r.d] = by[r.d] || []).push(r); });
    IDS.forEach(function (d) { var l = by[d]; if (l) out.drills[d] = Math.round(mean(l.sort(function (a, b) { return b.t - a.t; }).slice(0, 3).map(function (r) { return r.v; })) * 10) / 10; });
    var sum = 0, w = 0; Object.keys(SKILLS).forEach(function (k) { var a = 0, b = 0; IDS.forEach(function (d) { if (DRILLS[d].skill === k && out.drills[d] !== undefined) { a += out.drills[d] * DRILLS[d].weight; b += DRILLS[d].weight; } }); if (b) { out.skills[k] = Math.round(a / b * 10) / 10; sum += out.skills[k] * SKILLS[k][1]; w += SKILLS[k][1]; } });
    if (w) out.all = Math.round(sum / w * 10) / 10; return out;
  }
  function word(L) { return L < 15 ? 'Starting out' : L < 30 ? 'Building the basics' : L < 45 ? 'Solid' : L < 60 ? 'Sharp' : L < 75 ? 'Very sharp' : L < 90 ? 'Exceptional' : 'Top of the scale'; }

  // ---------- the plan of the day ----------
  function lead(skill) { return IDS.filter(function (d) { return DRILLS[d].skill === skill; }).sort(function (a, b) { return DRILLS[b].weight - DRILLS[a].weight; })[0]; }
  // First time and once a week, every skill is measured. Otherwise: wake up, work on the weakest skills in mixed order, finish with what looks like a match.
  function plan(runs, minutes, now, picks) {
    var L = levels(runs), day = Math.floor(now / 1440), list = [], add = function (d, why, secs) { list.push({ d: d, why: why, secs: secs || DRILLS[d].secs }); }, cost = function () { return list.reduce(function (t, x) { return t + x.secs + 15; }, 0); }, room = minutes * 60, skills = Object.keys(SKILLS), full = arr(runs).filter(function (r) { return r.b; })[0];
    if (!full || now - full.t > 7 * 1440 - 240) { if (minutes >= 10 || !arr(runs).length) { ['react', 'taps', 'micro', 'hold', 'strafe', 'multi', 'peek', 'burst', 'place'].forEach(function (d) { add(d, 'Measured once a week', d === 'react' ? 30 : 45); }); return { list: list, kind: full ? 'check' : 'first', focus: [], minutes: Math.round(cost() / 60) }; } }
    // Weak and important first; a skill not seen for days comes back too.
    var rank = skills.map(function (k) { var last = arr(runs).filter(function (r) { return DRILLS[r.d] && DRILLS[r.d].skill === k; })[0], old = last ? (now - last.t) / 1440 : 9; return { k: k, s: (75 - (L.skills[k] === undefined ? 20 : L.skills[k])) * (0.6 + 2.4 * SKILLS[k][1]) + Math.min(9, old) * 1.6 + ((day * 7 + k.length * 3) % 5) }; }).sort(function (a, b) { return b.s - a.s; }).map(function (x) { return x.k; }), focus = rank.slice(0, minutes < 10 ? 1 : 2), rest = rank.slice(focus.length), fix = coach(runs);
    var main = lead(focus[0]), second = focus[1] && lead(focus[1]), end = focus.indexOf('place') >= 0 ? 'hold' : 'place', short = minutes < 10 ? 45 : 0, pool = [[main, 'Your weakest skill']], more = rest.map(lead).filter(function (d) { return d !== end; });
    arr(picks).forEach(function (d) { if (IDS.indexOf(d) >= 0 && d !== main && !pool.some(function (x) { return x[0] === d; })) pool.push([d, 'Aronai picked this one for you']); }); if (second && !pool.some(function (x) { return x[0] === second; })) pool.push([second, 'Your second weakest']); if (fix && fix.drill && fix.drill !== main && fix.drill !== second && DRILLS[fix.drill]) pool.push([fix.drill, 'For this: ' + fix.title.toLowerCase()]); if (more[0]) pool.push([more[0], 'So that it does not slip']); pool.push([main, 'Again, while it is fresh']); if (more[1]) pool.push([more[1], 'To keep it alive']); if (second) pool.push([second, 'Again']); if (more[2]) pool.push([more[2], 'To keep it alive']); pool.push([main, 'Third time: this is where it sticks']);
    more.slice(3).forEach(function (d) { pool.push([d, 'To keep it alive']); }); for (var k = 0; k < 3; k++) { pool.push(['track', 'Smooth hand'], [second || main, 'One more round'], [more[k] || 'micro', 'To keep it alive'], [main, 'One more round']); }
    if (minutes >= 10) add('grid', 'Wakes up your hand', 45); var last = DRILLS[end].secs + 15;
    for (var i = 0; i < pool.length; i++) { var d = pool[i][0], prev = list[list.length - 1], secs = short || DRILLS[d].secs; if (prev && prev.d === d) continue; if (cost() + secs + 15 + last > room + 25) break; add(d, pool[i][1], secs); }
    add(end, 'As in a match'); return { list: list, kind: 'day', focus: focus, minutes: Math.round(cost() / 60) };
  }
  // Before a match: a little of everything, no hard work.
  function warmup() { return { list: ['grid', 'micro', 'strafe', 'hold', 'taps'].map(function (d) { return { d: d, why: 'Warm-up', secs: 45 }; }), kind: 'warmup', focus: [], minutes: 5 }; }

  // ---------- days ----------
  function streak(days, today) { var n = 0, d = Date.parse(today + 'T12:00:00Z'), key = function (t) { return new Date(t).toISOString().slice(0, 10); }; if (!days[key(d)]) d -= 864e5; while (days[key(d)]) { n++; d -= 864e5; } return n; }

  return { YAW: YAW, HFOV: HFOV, HEAD: HEAD, RUN: RUN, STILL: STILL, RATE: RATE, SKILLS: SKILLS, DRILLS: DRILLS, IDS: IDS, TRY: TRY, FIX: FIX, cm360: cm360, edpi: edpi, vfov: vfov, dpiFrom: dpiFrom, stretch: stretch, mend: mend, report: report, fightWord: fightWord, reading: reading, WATCH: WATCH, sensWord: sensWord, crosshair: crosshair, crossRects: crossRects, bits: bits, pace: pace, react: react, allow: allow, holdTime: holdTime, multiTime: multiTime, stair: stair, fit: fit, walkSpeed: walkSpeed, gridLevel: gridLevel, reactLevel: reactLevel, kick: kick, step: step, flick: flick, digest: digest, coach: coach, sensAdvice: sensAdvice, levels: levels, word: word, plan: plan, warmup: warmup, streak: streak, median: median, mean: mean, clamp: clamp, lerp: lerp, size: size };
});
