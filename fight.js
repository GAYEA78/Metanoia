// The enemies of the Saltworks: how they find their way, see, hear, aim, take cover and shoot back, and the rounds played against them. Pure logic, no drawing. Used by aim.js.
(function (root, factory) { var api = factory(typeof module === 'object' && module.exports ? require('./level.js') : root.Level); if (typeof module === 'object' && module.exports) module.exports = api; else root.Fight = api; })(typeof self !== 'undefined' ? self : this, function (Lv) {
  'use strict';
  var RAD = Math.PI / 180, EYE = 1.64, HEAD = 0.125, RATE = 9.75, MAG = 25, clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; }, lerp = function (a, b, t) { return a + (b - a) * t; };
  // react: seconds before the first bullet. turn: degrees a second. sigma: how far from what he aims at, in degrees. lag: how badly he follows someone who runs. head: share of bullets meant for the head. burst: bullets in a row. brave: how often he comes looking. wise: strafes, hides, trades.
  var LEVELS = [
    { id: 'easy', name: 'Easy', what: 'Slow to react, rarely the head', react: [1.0, 1.4], turn: 200, sigma: 2.9, lag: 0.24, head: 0.05, burst: [2, 4], brave: 0.3, wise: 0 },
    { id: 'steady', name: 'Steady', what: 'Like a calm unrated match', react: [0.7, 0.95], turn: 300, sigma: 1.95, lag: 0.17, head: 0.14, burst: [2, 5], brave: 0.4, wise: 0.35 },
    { id: 'sharp', name: 'Sharp', what: 'Good aim, uses cover', react: [0.48, 0.66], turn: 410, sigma: 1.3, lag: 0.12, head: 0.26, burst: [2, 6], brave: 0.5, wise: 0.65 },
    { id: 'fierce', name: 'Fierce', what: 'Punishes every slow peek', react: [0.35, 0.46], turn: 540, sigma: 0.88, lag: 0.085, head: 0.4, burst: [2, 7], brave: 0.55, wise: 0.85 },
    { id: 'extreme', name: 'Extreme', what: 'Faster than almost anyone', react: [0.23, 0.31], turn: 720, sigma: 0.56, lag: 0.055, head: 0.55, burst: [3, 8], brave: 0.6, wise: 1 }
  ];
  var SITES = { A: { zone: 'A Site', plant: [[-27.6, 1.6], [-22, -7.4], [-28.4, -6.4]], start: [[-26.4, -12.6], [-20.5, -12.9]], back: [[-29, -22], [-12, -27]], from: [[[-20, 27], [-27, 19], [-27, 8]], [[-18, 30], [-28.6, 24], [-25.2, 9]], [[1, 22], [0.6, 6], [-5, -4], [-12, -4]], [[-14, 28], [-27, 17], [-28.8, 7.6]], [[3, 24], [-1, 5], [-6.6, -1.5], [-10, -3.4]]] },
    B: { zone: 'B Site', plant: [[27.6, 0.8], [22.8, -8.4], [29.6, -5.4]], start: [[24, -14.4], [32.4, -12.4]], back: [[29, -21], [20, -28]], from: [[[22, 27], [28, 20], [28, 7]], [[26, 30], [29.6, 20], [26.4, 6.4]], [[15, 26], [15.4, 12], [15.6, -4.6]], [[18, 24], [27, 17], [29.8, 6.6]], [[2, 22], [0, 4], [6, -5], [12, -4.4]]] } };

  // ---------- the ground, in half metres ----------
  var S = 0.5, GX = -37, GZ = -39, GW = 150, GH = 160;
  function ground(solid) {
    var ok = new Uint8Array(GW * GH), near = new Uint8Array(GW * GH); for (var j = 0; j < GH; j++) for (var i = 0; i < GW; i++) { var x = GX + (i + 0.5) * S, z = GZ + (j + 0.5) * S; if (Lv.zoneAt(x, z) >= 0 && !Lv.blocked(solid, x, z, 0)) ok[j * GW + i] = 1; }
    for (j = 1; j < GH - 1; j++) for (i = 1; i < GW - 1; i++) { var k = j * GW + i; if (ok[k] && !(ok[k - 1] && ok[k + 1] && ok[k - GW] && ok[k + GW])) near[k] = 1; } return { ok: ok, near: near };
  }
  function cell(x, z) { var i = Math.floor((x - GX) / S), j = Math.floor((z - GZ) / S); return i < 0 || j < 0 || i >= GW || j >= GH ? -1 : j * GW + i; }
  function at(k) { return [GX + (k % GW + 0.5) * S, GZ + (Math.floor(k / GW) + 0.5) * S]; }
  function open(nav, x, z) { var k = cell(x, z); if (k >= 0 && nav.ok[k]) return k; for (var r = 1; r < 8; r++) for (var a = -r; a <= r; a++) for (var b = -r; b <= r; b++) { if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue; k = cell(x + a * S, z + b * S); if (k >= 0 && nav.ok[k]) return k; } return -1; }
  // Straight walk without touching anything?
  function free(nav, a, b) { var d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(d / 0.2); for (var i = 0; i <= n; i++) { var k = cell(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n); if (k < 0 || !nav.ok[k]) return false; } return true; }
  function path(nav, from, to) {
    var s = open(nav, from[0], from[1]), e = open(nav, to[0], to[1]); if (s < 0 || e < 0) return null; if (s === e) return [to]; var G = new Float32Array(GW * GH).fill(1e9), P = new Int32Array(GW * GH).fill(-1), heap = [[0, s]], ex = e % GW, ez = Math.floor(e / GW), steps = 0; G[s] = 0;
    function push(v) { var i = heap.push(v) - 1; while (i) { var p = i - 1 >> 1; if (heap[p][0] <= heap[i][0]) break; var t = heap[p]; heap[p] = heap[i]; heap[i] = t; i = p; } } function pop() { var o = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; var i = 0; for (;;) { var a = 2 * i + 1, b = a + 1, m = i; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (b < heap.length && heap[b][0] < heap[m][0]) m = b; if (m === i) break; var t = heap[m]; heap[m] = heap[i]; heap[i] = t; i = m; } } return o; }
    while (heap.length && steps++ < 30000) { var c = pop()[1]; if (c === e) break; var cx = c % GW, cz = Math.floor(c / GW); for (var a = -1; a < 2; a++) for (var b = -1; b < 2; b++) { if (!a && !b) continue; var k = (cz + b) * GW + cx + a; if (!nav.ok[k]) continue; if (a && b && !(nav.ok[cz * GW + cx + a] && nav.ok[(cz + b) * GW + cx])) continue; var g = G[c] + (a && b ? 1.414 : 1) * (nav.near[k] ? 1.7 : 1); if (g < G[k] - 1e-4) { G[k] = g; P[k] = c; push([g + Math.hypot(cx + a - ex, cz + b - ez), k]); } } }
    if (P[e] < 0) return null; var l = []; for (k = e; k >= 0 && k !== s; k = P[k]) l.push(at(k)); l.reverse(); var out = [], p = at(s), i = 0; while (i < l.length) { var j = Math.min(l.length - 1, i + 40); while (j > i && !free(nav, p, l[j])) j--; out.push(l[j]); p = l[j]; i = j + 1; } return out;
  }

  // ---------- one enemy ----------
  function turnTo(a, b, step) { var d = ((b - a + 540) % 360 + 360) % 360 - 180; return Math.abs(d) <= step ? b : a + Math.sign(d) * step; }
  function gap(a, b) { return Math.abs(((b - a + 540) % 360 + 360) % 360 - 180); }
  function yawTo(ax, az, bx, bz) { return Math.atan2(bx - ax, -(bz - az)) / RAD; }
  // opt: mode 'clear' | 'site' | 'retake', level 0..4, rnd
  function start(solid, opt) {
    var rnd = opt.rnd || Math.random, L = LEVELS[clamp(opt.level | 0, 0, 4)], nav = opt.nav || ground(solid), W = { nav: nav, L: L, mode: opt.mode, foes: [], round: 0, rounds: opt.mode === 'clear' ? 3 : 5, won: 0, t: 0, hp: 150, state: 'wait', site: 'A', bomb: null, stats: { k: 0, d: 0, shots: 0, hit: 0, head: 0, place: [], first: [], move: 0, blind: 0, slow: 0, hurt: 0 } }, out = [];
    var between = function (a) { return lerp(a[0], a[1], rnd()); }, gauss = function () { return Math.sqrt(-2 * Math.log(1 - rnd() * 0.9999)) * Math.cos(rnd() * 6.2832); }, pick = function (l) { return l[Math.floor(rnd() * l.length)]; };
    function foe(x, z, y) { var e = { k: 'bot', x: x, z: z, y: y || 0, fy: y || 0, yaw: 0, pitch: 0, hp: 150, low: 0, want: 0, vx: 0, vz: 0, speed: 0, seen: 0, sees: false, known: null, heard: 0, plan: 'hold', way: null, post: null, wait: 0, react: between(L.react), next: 0, left: 0, n: 0, mag: MAG, load: 0, strafe: 0, hide: 0, kick: 0, born: W.t, step: 0, err: [0, 0], id: Math.floor(rnd() * 1e6) }; W.foes.push(e); return e; }
    function go(e, to, plan) { e.way = path(nav, [e.x, e.z], to); if (plan) e.plan = plan; e.stuck = 0; return e.way; }
    function eye(e) { return [e.x, e.y + lerp(EYE, 1.14, e.low), e.z]; }
    // What he sees of the player: the head, or the chest when the head is hidden.
    function look(e, me) { var o = eye(e), h = [me.x, me.eye, me.z], d = Math.hypot(h[0] - o[0], h[2] - o[2]); if (d > 62) return null; var side = gap(e.yaw, yawTo(o[0], o[2], h[0], h[2])); if (side > (e.sees ? 75 : 56) && d > 1.6) return null; if (Lv.clear(solid, o, h)) return 'head'; if (Lv.clear(solid, o, [me.x, lerp(me.y, me.eye, 0.62), me.z])) return 'body'; return null; }
    function hide(e, me) { var best = null, bd = 1e9; for (var i = 0; i < 46; i++) { var a = rnd() * 6.283, r = 1.2 + rnd() * 7, x = e.x + Math.cos(a) * r, z = e.z + Math.sin(a) * r, k = cell(x, z); if (k < 0 || !nav.ok[k] || Lv.clear(solid, [me.x, me.eye, me.z], [x, 1.5, z])) continue; var c = r + (free(nav, [e.x, e.z], [x, z]) ? 0 : 5) + (Math.hypot(x - me.x, z - me.z) < 3 ? 6 : 0); if (c < bd) { bd = c; best = [x, z]; } } return best; }
    function shoot(e, me, part) {
      e.mag--; e.n++; e.kick = 1; var o = eye(e), to = [me.x, part === 'head' ? me.eye : lerp(me.y, me.eye, 0.66), me.z], d = Math.hypot(to[0] - o[0], to[2] - o[2]), yaw = yawTo(o[0], o[2], to[0], to[2]), pit = Math.atan2(to[1] - o[1], d) / RAD, run = e.speed > 1.5 ? 2.4 : 0, sg = L.sigma * (1 + 0.16 * Math.min(e.n, 6)) * (1 + 0.9 * Math.exp(-(W.t - e.since) * 3)) + run, drift = -((me.vx || 0) * Math.cos(yaw * RAD) + (me.vz || 0) * Math.sin(yaw * RAD)) * L.lag / Math.max(d, 1.5) / RAD;
      yaw += gauss() * sg * 0.62 + drift * (0.6 + rnd() * 0.8); pit += gauss() * sg * 0.5 + 0.1 * Math.min(e.n, 7) * (1 - L.wise * 0.7); e.yaw = lerp(e.yaw, e.yaw, 1); var c = Math.cos(pit * RAD), v = [Math.sin(yaw * RAD) * c, Math.sin(pit * RAD), -Math.cos(yaw * RAD) * c], hit = meets(o, v, me), far = wall(solid, o, v); if (hit && hit.t > far) hit = null; var T = hit ? hit.t : Math.min(far, 70);
      var dmg = hit ? hit.head ? 160 : hit.leg ? 34 : 40 : 0; out.push({ k: 'shot', foe: e, from: o, v: v, t: T, hit: hit, dmg: dmg }); if (dmg && W.hp > 0) { W.hp = Math.max(0, W.hp - dmg); W.stats.hurt += dmg; if (!W.hp) { W.killer = e; W.stats.d++; if (gap(me.yaw, yawTo(me.x, me.z, e.x, e.z)) > 48) W.stats.blind++; } }
    }
    function think(e, me, dt) {
      if (e.hp <= 0) return; e.kick = Math.max(0, e.kick - dt * 9); var was = e.sees, part = W.hp > 0 && W.state === 'play' ? look(e, me) : null; e.sees = !!part; var far = Math.hypot(me.x - e.x, me.z - e.z), goal = null, fast = 1, aim = null, pitch = 0;
      if (e.load > 0) { e.load -= dt; if (e.load <= 0) e.mag = MAG; }
      if (part) { if (!was) { e.since = W.t; e.left = Math.round(between(L.burst)); e.n = 0; e.react = between(L.react) * (e.ready && W.t - e.ready < 2.5 ? 0.62 : 1) + (far > 30 ? 0.06 : 0); e.part = rnd() < L.head ? 'head' : 'body'; if (!e.met) { e.met = W.t; out.push({ k: 'met', foe: e, off: off(me, e) }); } } e.known = [me.x, me.z]; e.ready = W.t; e.lost = 0; }
      else if (was) { e.lost = W.t; }
      // Ears: running feet and shots.
      if (!part && W.hp > 0 && W.state === 'play' && (me.loud && far < 15 || me.shot && far < 42)) { var no = me.shot ? 2.4 : 1.3; if (!e.heard || W.t - e.heard > 0.5) { e.heard = W.t; e.known = [me.x + gauss() * no, me.z + gauss() * no]; if (!e.ready) e.ready = W.t; out.push({ k: 'hear', foe: e }); } }
      if (part) {
        aim = yawTo(e.x, e.z, me.x, me.z); pitch = Math.atan2((part === 'head' ? me.eye : lerp(me.y, me.eye, 0.6)) - eye(e)[1], far) / RAD; var on = gap(e.yaw, aim) < 4, seenFor = W.t - e.since;
        if (e.hide && W.t < e.hide) goal = e.cover; // running to cover
        else if (e.load > 0 || e.mag <= 0) { if (e.load <= 0) { e.load = 2.5; out.push({ k: 'reload', foe: e }); } if (!e.cover || W.t > (e.hide || 0)) { e.cover = rnd() < L.wise ? hide(e, me) : null; e.hide = W.t + 2.5; } goal = e.cover; }
        else if (seenFor > e.react && on) {
          if (W.t >= e.next && (e.speed < 1.5 || L.wise < 0.2)) { if (e.left > 0) { shoot(e, me, part === 'head' ? e.part : 'body'); e.left--; e.next = W.t + 1 / RATE; if (!e.left) { e.next = W.t + lerp(0.5, 0.24, L.wise) + rnd() * 0.25; e.left = Math.round(between(L.burst)); e.n = 0; e.part = rnd() < L.head ? 'head' : 'body'; e.strafe = rnd() < L.wise * 0.8 ? (rnd() < 0.5 ? -1 : 1) : 0; e.strafeTo = W.t + 0.14 + rnd() * 0.22; if (rnd() < L.wise * 0.25) e.want = e.want ? 0 : 1; if (e.hp < 60 && rnd() < L.wise * 0.6) { e.cover = hide(e, me); if (e.cover) e.hide = W.t + 1.6 + rnd(); } } } }
          else if (e.strafe && W.t < e.strafeTo) { var q = (aim + 90 * e.strafe) * RAD; goal = [e.x + Math.sin(q) * 1.2, e.z - Math.cos(q) * 1.2]; if (!free(nav, [e.x, e.z], goal)) { goal = null; e.strafe = 0; } }
        }
      } else {
        e.want = e.plan === 'hold' && e.sit ? 1 : 0; var fresh = e.known && W.t - Math.max(e.lost || 0, e.heard || 0) < 2.2 + L.wise; if (e.mag < 9 && e.load <= 0 && !fresh) { e.load = 2.5; out.push({ k: 'reload', foe: e }); }
        if (e.hide && W.t < e.hide && e.cover) { goal = e.cover; if (Math.hypot(goal[0] - e.x, goal[1] - e.z) < 0.5) goal = null; aim = e.known ? yawTo(e.x, e.z, e.known[0], e.known[1]) : null; }
        else if (fresh) { aim = yawTo(e.x, e.z, e.known[0], e.known[1]); if (!e.chose) { e.chose = true; e.chase = rnd() < L.brave; } if (e.plan === 'push' && e.way && e.way.length && !(e.lost && W.t - e.lost < 1)) { goal = e.way[0]; fast = 0.54; } }
        else { e.chose = false; if (e.chase && e.known && e.plan !== 'plant') { e.chase = false; if (go(e, e.known)) e.hunt = true; } if (e.way && e.way.length) { goal = e.way[0]; fast = e.plan === 'push' && !e.hunt ? (e.quiet ? 0.54 : 1) : 0.7; } }
      }
      // His job, when nobody disturbs him.
      if (!part && !e.sees) job(e, me, dt);
      if (e.still) goal = null;
      var vx = 0, vz = 0; if (goal) { var dx = goal[0] - e.x, dz = goal[1] - e.z, d = Math.hypot(dx, dz); if (d < 0.28) { if (e.way && goal === e.way[0]) { e.way.shift(); if (!e.way.length) { e.way = null; e.hunt = false; } } } else { var v = 5.4 * fast * (e.low > 0.5 ? 0.45 : 1); vx = dx / d * v; vz = dz / d * v; } }
      W.foes.forEach(function (o) { if (o === e || o.hp <= 0) return; var x = e.x - o.x, z = e.z - o.z, d = Math.hypot(x, z); if (d < 0.9 && d > 1e-3) { vx += x / d * (0.9 - d) * 4; vz += z / d * (0.9 - d) * 4; } });
      var ac = (vx || vz ? 44 : 60) * dt, ax = vx - e.vx, az = vz - e.vz, al = Math.hypot(ax, az), f = al > ac ? ac / al : 1; e.vx += ax * f; e.vz += az * f; e.speed = Math.hypot(e.vx, e.vz);
      if (e.y > 0.3 && e.fy > 0.3) { e.vx = e.vz = 0; e.speed = 0; } // On the deck he stays.
      else if (e.speed > 0.01) { var to = Lv.move(solid, [e.x, 0, e.z], e.vx * dt, e.vz * dt), moved = Math.hypot(to[0] - e.x, to[2] - e.z); if (goal && moved < e.speed * dt * 0.25) { e.stuck = (e.stuck || 0) + dt; if (e.stuck > 0.5) { e.stuck = 0; if (e.way && e.way.length) go(e, e.way[e.way.length - 1]); } } else e.stuck = 0; e.x = to[0]; e.z = to[2]; e.step += moved; if (e.step > (e.speed > 3.6 ? 1.35 : 0.95)) { e.step = 0; if (e.speed > 3.2 && e.low < 0.5) out.push({ k: 'step', foe: e }); } }
      if (aim === null) { if (e.way && e.way.length) { var w = e.way[0], dd = Math.hypot(w[0] - e.x, w[1] - e.z), w2 = dd < 2.2 && e.way[1] ? e.way[1] : w; aim = yawTo(e.x, e.z, w2[0], w2[1]); } else if (e.post) aim = e.post.yaw + (e.post.sweep || 0) * Math.sin(W.t * 0.5 + e.id); else aim = e.yaw; }
      var rate = L.turn * dt * clamp(gap(e.yaw, aim) / 28, 0.16, 1); e.yaw = turnTo(e.yaw, aim, rate); e.pitch += (pitch - e.pitch) * Math.min(1, dt * 10); e.low += clamp(e.want - e.low, -dt * 6, dt * 6);
    }
    function off(me, e) { return gap(me.yaw, yawTo(me.x, me.z, e.x, e.z)); }
    function alive() { return W.foes.filter(function (e) { return e.hp > 0; }); }
    function job(e, me, dt) {
      if (W.mode === 'site' && !W.bomb && e.plan === 'hold' && !e.way && (!W.carrier || W.carrier.hp <= 0 || W.carrier === e)) { e.plan = 'push'; W.carrier = e; e.target = null; } // Whoever is left brings it.
      e.still = false; if (e.plan === 'push' && !e.way) { if (W.bomb) { guard(e); return; } if (!W.carrier || W.carrier.hp <= 0) W.carrier = e; if (W.carrier === e) { var p = e.target || (e.target = pick(SITES[W.site].plant)); if (Math.hypot(p[0] - e.x, p[1] - e.z) > 0.7) { if (!go(e, p)) guard(e); } else e.plan = 'plant'; } else guard(e); }
      if (e.plan === 'plant') { if (W.carrier !== e) { e.plan = 'push'; return; } e.still = true; e.want = 1; W.planting = (W.planting || 0) + dt; if (!W.toldPlant) { W.toldPlant = true; out.push({ k: 'planting', foe: e }); } if (W.planting >= 4) { plant(e.x, e.z); guard(e); } }
      else if (W.carrier === e && W.planting && !W.bomb) { W.planting = 0; W.toldPlant = false; }
      if (e.plan === 'hold' && W.bomb && W.bomb.by === 'me' && !e.way && !e.rush && L.brave > rnd() * 2.2) { e.rush = true; go(e, [W.bomb.x, W.bomb.z]); }
    }
    // After the plant: a place that sees the charge.
    function guard(e) { var b = W.bomb || { x: e.x, z: e.z }, best = null, bd = -1; for (var i = 0; i < 40; i++) { var a = rnd() * 6.283, r = 4 + rnd() * 9, x = b.x + Math.cos(a) * r, z = b.z + Math.sin(a) * r, k = cell(x, z); if (k < 0 || !nav.ok[k] || !Lv.clear(solid, [x, 1.5, z], [b.x, 0.6, b.z])) continue; var s = (nav.near[k] ? 3 : 0) + rnd() * 3 - (W.foes.some(function (o) { return o !== e && o.spot && Math.hypot(o.spot[0] - x, o.spot[1] - z) < 4; }) ? 4 : 0); if (s > bd) { bd = s; best = [x, z]; } } e.plan = 'hold'; if (best) { e.spot = best; go(e, best); e.post = { yaw: yawTo(best[0], best[1], b.x, b.z), sweep: 34 }; } }
    function plant(x, z) { W.bomb = { x: x, z: z, left: 45, done: 0, beep: 0 }; W.planting = 0; out.push({ k: 'planted', at: [x, 0.1, z] }); }
    // ---------- rounds ----------
    function round() {
      W.round++; W.foes = []; W.hp = 150; W.bomb = null; W.planting = 0; W.carrier = null; W.toldPlant = false; W.killer = null; W.site = W.round === 1 ? (rnd() < 0.5 ? 'A' : 'B') : W.site === 'A' ? 'B' : 'A'; W.began = W.t; var s = SITES[W.site], more = Math.floor((opt.level | 0) / 2), me;
      if (W.mode === 'clear') { var l = Lv.FOES[W.site].concat(W.round === 3 ? Lv.FOES.M : []), got = []; while (got.length < 4 && l.length) { var f = l.splice(Math.floor(rnd() * l.length), 1)[0]; if (got.every(function (q) { return Math.hypot(q[0] - f[0], q[1] - f[1]) > 5; })) got.push(f); } got.forEach(function (f) { var e = foe(f[0], f[1], f[2]); post(e, [0, 30]); }); me = [0, 34, 0]; W.freeze = 0.8; W.time = 120; }
      else if (W.mode === 'site') { var ways = s.from.slice(), n = 3 + more; for (var i = 0; i < n; i++) { var w = ways.splice(Math.floor(rnd() * ways.length), 1)[0], q0 = at(open(nav, w[0][0] + gauss() * 0.5, w[0][1] + gauss() * 0.5)), e = foe(q0[0], q0[1]); e.plan = 'push'; e.route = w.slice(1); e.at = W.t + 3 + i * (1.7 + rnd() * 2.6); e.quiet = rnd() < L.wise * 0.5; e.yaw = yawTo(w[0][0], w[0][1], w[1][0], w[1][1]); } var q = pick(s.start); me = q; W.freeze = 3; W.time = 75; }
      else { var p = pick(s.plant); plant(p[0], p[1]); out.pop(); n = 2 + more; var spots = Lv.FOES[W.site].filter(function (f) { return Lv.ROOMS[Math.max(0, Lv.zoneAt(f[0], f[1]))][0] === s.zone; }).slice(); for (i = 0; i < n && spots.length; i++) { f = spots.splice(Math.floor(rnd() * spots.length), 1)[0]; e = foe(f[0], f[1], f[2]); post(e, i % 2 ? [W.bomb.x, W.bomb.z] : s.back[i % s.back.length]); } me = pick(s.back); W.freeze = 1.2; W.time = 45; }
      if (W.mode !== 'clear') { var z = W.mode === 'site' ? s.from[0][s.from[0].length - 1] : s.plant[1]; me = [me[0], me[1], yawTo(me[0], me[1], z[0], z[1])]; } // He starts facing where it will happen.
      W.state = 'freeze'; W.until = W.t + W.freeze; out.push({ k: 'round', n: W.round, at: me }); return me;
    }
    // Facing where someone should come from, as far as the walls let him see.
    function post(e, to) { var y = yawTo(e.x, e.z, to[0], to[1]), best = y, bd = -1; for (var a = -80; a <= 80; a += 10) { var v = [Math.sin((y + a) * RAD), 0, -Math.cos((y + a) * RAD)], d = Math.min(24, wall(solid, [e.x, e.y + 1.5, e.z], v)) - Math.abs(a) * 0.06; if (d > bd) { bd = d; best = y + a; } } e.yaw = best; e.post = { yaw: best, sweep: 9 + rnd() * 12 }; e.sit = rnd() < 0.22; }
    function over(win, why) { if (W.state === 'over') return; W.state = 'over'; W.until = W.t + 2.6; if (win) W.won++; W.why = why; out.push({ k: 'over', win: win, why: why }); }
    // One step of the world. me: x y z eye yaw vx vz, loud, shot, use (holding the defuse key)
    function tick(dt, me) {
      out = []; W.t += dt; if (W.state === 'freeze' && W.t >= W.until) { W.state = 'play'; W.began = W.t; out.push({ k: 'go' }); } if (W.state === 'over' && W.t >= W.until) { if (W.round >= W.rounds) { W.state = 'end'; out.push({ k: 'end' }); } else round(); return out; }
      if (W.state === 'play' || W.state === 'over') W.foes.forEach(function (e) { if (e.route && W.t >= e.at) { var r = e.route; e.route = null; e.way = []; var p = [e.x, e.z]; r.forEach(function (q) { var l = path(nav, p, q); if (l) e.way = e.way.concat(l); p = q; }); } think(e, me, dt); });
      if (W.state === 'play') {
        var b = W.bomb; if (b) { b.left -= dt; b.beep -= dt; if (b.beep <= 0) { b.beep = b.left > 25 ? 1 : b.left > 10 ? 0.5 : b.left > 5 ? 0.25 : 0.125; out.push({ k: 'beep', at: [b.x, 0.2, b.z] }); } var near = Math.hypot(me.x - b.x, me.z - b.z) < 1.9 && me.y < 0.6; b.near = near; if (me.use && near && W.hp > 0) { if (b.by !== 'me') { b.by = 'me'; out.push({ k: 'defusing', at: [b.x, 0.2, b.z] }); } b.done += dt; if (b.done >= 7) { W.bomb = null; over(true, 'defused'); } } else { b.by = ''; b.done = b.done >= 3.5 ? 3.5 : 0; } if (W.state === 'play' && b.left <= 0) { out.push({ k: 'boom', at: [b.x, 0.2, b.z] }); over(false, 'boom'); } }
        if (W.state === 'play' && W.hp <= 0) over(false, 'dead'); else if (W.state === 'play' && !alive().length && !W.bomb) over(true, 'clear'); else if (W.state === 'play' && !W.bomb && W.t - W.began > W.time) over(W.mode === 'site', 'time');
      }
      W.left = W.bomb ? W.bomb.left : Math.max(0, W.time - (W.state === 'freeze' ? 0 : W.t - W.began)); return out;
    }
    // His bullet: what it does to the one it meets.
    function hurt(e, kind) { if (e.hp <= 0) return false; e.hp -= kind === 'head' ? 160 : kind === 'leg' ? 34 : 40; if (!e.known) e.known = [0, 0]; if (e.hp > 0) return false; e.hp = 0; W.stats.k++; return true; }
    function alarm(e, me) { e.known = [me.x, me.z]; e.heard = W.t; e.ready = W.t; }
    return Object.assign(W, { begin: round, tick: tick, hurt: hurt, alarm: alarm, alive: alive, off: off, eye: eye });
  }
  // The player as bullets meet him.
  function ball(o, d, c, r) { var x = c[0] - o[0], y = c[1] - o[1], z = c[2] - o[2], b = x * d[0] + y * d[1] + z * d[2], q = x * x + y * y + z * z - b * b; return b > 0 && q <= r * r ? b - Math.sqrt(r * r - q) : null; }
  function meets(o, d, me) { var h = ball(o, d, [me.x, me.eye, me.z], HEAD); if (h !== null) return { t: h, head: true }; var flat = Math.hypot(d[0], d[2]) || 1e-9, tx = ((me.x - o[0]) * d[0] + (me.z - o[2]) * d[2]) / (flat * flat); if (tx <= 0) return null; var dx = o[0] + d[0] * tx - me.x, dz = o[2] + d[2] * tx - me.z, y = o[1] + d[1] * tx; if (Math.hypot(dx, dz) > 0.19 || y < me.y || y > me.eye - 0.1) return null; return { t: tx - 0.15, leg: y < me.y + (me.eye - me.y) * 0.46 }; }
  function wall(boxes, o, d) { var best = o[1] > 0 && d[1] < 0 ? -o[1] / d[1] : 1e9; for (var n = 0; n < boxes.length; n++) { var b = boxes[n], lo = 0, hi = best; for (var k = 0; k < 3; k++) { if (Math.abs(d[k]) < 1e-9) { if (o[k] < b[k] || o[k] > b[k + 3]) { hi = -1; break; } continue; } var p = (b[k] - o[k]) / d[k], q = (b[k + 3] - o[k]) / d[k]; if (p > q) { var t = p; p = q; q = t; } if (p > lo) lo = p; if (q < hi) hi = q; if (hi < lo) break; } if (hi >= lo && lo > 1e-4) best = lo; } return best; }
  return { LEVELS: LEVELS, SITES: SITES, MAG: MAG, RATE: RATE, ground: ground, path: path, free: free, start: start, meets: meets, wall: wall, yawTo: yawTo, gap: gap };
});
