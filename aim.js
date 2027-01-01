// The arena of the Aim section: raw mouse input, eleven drills, the Saltworks and its rounds. No picture, map, character or sound of the game is used: everything was made for this app.
// Needs aimcore.js, rifle.js, level.js, fight.js, body.js, scene.js (what it looks like) and sound.js (what it sounds like). Used by index.html: Aim.start({ list, sens, … }).
(function (root) {
  'use strict';
  var A = root.AimCore, Lv = root.Level, Body = root.Body, WALKS = { tour: 1, find: 1, clear: 1, site: 1, retake: 1 }, FIGHTS = { clear: 1, site: 1, retake: 1 }, RAD = Math.PI / 180, EYE = 1.64, HEAD = A.HEAD, clamp = A.clamp, lerp = A.lerp, rnd = Math.random, now = function () { return performance.now(); };
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function btn(text, cls, fn) { var b = el('button', 'btn' + (cls ? ' ' + cls : ''), text); b.type = 'button'; b.addEventListener('click', function (e) { e.stopPropagation(); fn(); }); return b; }

  // ---------- matrices, column by column ----------
  function mul(a, b) { var o = new Float32Array(16); for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; }
  function lens(fovy, aspect, near, far) { var f = 1 / Math.tan(fovy * RAD / 2), o = new Float32Array(16); o[0] = f / aspect; o[5] = f; o[10] = (far + near) / (near - far); o[11] = -1; o[14] = 2 * far * near / (near - far); return o; }
  function look(eye, yaw, pitch) { var sy = Math.sin(yaw * RAD), cy = Math.cos(yaw * RAD), sp = Math.sin(pitch * RAD), cp = Math.cos(pitch * RAD), r = [cy, 0, sy], f = [sy * cp, sp, -cy * cp], u = [-sy * sp, cp, cy * sp], d = function (v) { return -(v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2]); }; return new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, d(r), d(u), -d(f), 1]); }
  function place(x, y, z, sx, sy, sz, turn, roll) { var c = Math.cos(turn || 0), s = Math.sin(turn || 0), k = Math.cos(roll || 0), q = Math.sin(roll || 0); return new Float32Array([c * k * sx, q * sx, -s * k * sx, 0, -c * q * sy, k * sy, s * q * sy, 0, s * sz, 0, c * sz, 0, x, y, z, 1]); }
  function ahead(yaw, pitch) { var c = Math.cos(pitch * RAD); return [Math.sin(yaw * RAD) * c, Math.sin(pitch * RAD), -Math.cos(yaw * RAD) * c]; }

  // ---------- shapes ----------
  function cube() { var v = [], ix = []; [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].forEach(function (n, f) { var a = [n[1], n[2], n[0]], b = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]]; [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (c) { for (var k = 0; k < 3; k++) v.push((n[k] + a[k] * c[0] + b[k] * c[1]) / 2); v.push(n[0], n[1], n[2]); }); var i = f * 4; ix.push(i, i + 1, i + 2, i, i + 2, i + 3); }); return { v: v, ix: ix }; }
  // A rounded bar from a to b (a ball when they are the same point).
  function bar(a, b, r, seg) {
    var n = seg || 14, half = 6, d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(d[0], d[1], d[2]), y = len ? d.map(function (x) { return x / len; }) : [0, 1, 0], t = Math.abs(y[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], x = [y[1] * t[2] - y[2] * t[1], y[2] * t[0] - y[0] * t[2], y[0] * t[1] - y[1] * t[0]], l = Math.hypot(x[0], x[1], x[2]), v = [], ix = [], rows = []; x = x.map(function (q) { return q / l; }); var z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
    for (var i = 0; i <= half; i++) rows.push([-Math.PI / 2 + i / half * Math.PI / 2, a]); for (i = 0; i <= half; i++) rows.push([i / half * Math.PI / 2, b]);
    rows.forEach(function (w) { for (var j = 0; j <= n; j++) { var u = j / n * 2 * Math.PI, c = Math.cos(w[0]), s = Math.sin(w[0]), m = [0, 1, 2].map(function (k) { return x[k] * c * Math.cos(u) + z[k] * c * Math.sin(u) + y[k] * s; }); v.push(w[1][0] + m[0] * r, w[1][1] + m[1] * r, w[1][2] + m[2] * r, m[0], m[1], m[2]); } });
    for (i = 0; i < rows.length - 1; i++) for (var j = 0; j < n; j++) { var p = i * (n + 1) + j, q = p + n + 1; ix.push(p, q, p + 1, p + 1, q, q + 1); } return { v: v, ix: ix };
  }

  // ---------- rays ----------
  function rayBall(o, d, c, r) { var x = c[0] - o[0], y = c[1] - o[1], z = c[2] - o[2], b = x * d[0] + y * d[1] + z * d[2], q = x * x + y * y + z * z - b * b; return b > 0 && q <= r * r ? b - Math.sqrt(r * r - q) : null; }
  function rayBar(o, d, a, b, r) { // Closest approach of the ray and the segment.
    var u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [o[0] - a[0], o[1] - a[1], o[2] - a[2]], uu = u[0] * u[0] + u[1] * u[1] + u[2] * u[2], ud = u[0] * d[0] + u[1] * d[1] + u[2] * d[2], uw = u[0] * w[0] + u[1] * w[1] + u[2] * w[2], dw = d[0] * w[0] + d[1] * w[1] + d[2] * w[2], den = uu - ud * ud, s = clamp(den > 1e-9 ? (uw - ud * dw) / den : 0, 0, 1);
    return rayBall(o, d, [a[0] + u[0] * s, a[1] + u[1] * s, a[2] + u[2] * s], r);
  }
  function rayBox(o, d, b) { var lo = 0, hi = 1e9; for (var k = 0; k < 3; k++) { if (Math.abs(d[k]) < 1e-9) { if (o[k] < b[k] || o[k] > b[k + 3]) return null; continue; } var p = (b[k] - o[k]) / d[k], q = (b[k + 3] - o[k]) / d[k]; lo = Math.max(lo, Math.min(p, q)); hi = Math.min(hi, Math.max(p, q)); } return hi >= lo && lo > 0 ? lo : null; }

  // ---------- what the drills are made of ----------
  // Colour and material (see scene.js): 0 slab, 2 plaster, 3 brick, 4 planks.
  function stuff(c, kind) { c.kind = kind; return c; }
  var THEMES = { day: { look: 'day', floor: stuff([0.80, 0.79, 0.78], 0), wall: stuff([1, 0.97, 0.92], 0), cover: stuff([0.5, 0.66, 0.7], 5) }, night: { look: 'night', floor: stuff([0.8, 0.84, 0.92], 0), wall: stuff([0.95, 0.98, 1.05], 0), cover: stuff([0.6, 0.72, 0.8], 5) }, sand: { look: 'sand', floor: stuff([0.95, 0.82, 0.64], 0), wall: stuff([1.05, 0.9, 0.7], 2), cover: stuff([0.95, 0.9, 0.8], 4) } };
  var FOES = { red: [1, 0.16, 0.18], purple: [0.75, 0.2, 1], yellow: [1, 0.84, 0.1] }, FRIEND = [0.15, 0.6, 1], SUIT = [0.13, 0.145, 0.125], BLUE = [0.1, 0.16, 0.24];
  var ROOFED = { 'A Stores': 1, 'Mid Gate': 1, 'Mid Kiln': 1, 'B Pump Room': 1, 'A Weir': 0.8 }, WOODEN = { 'A Stores': 1, 'A Weir': 1, 'B Dock': 1 }, SALTY = { 'Attacker Spawn': 1, 'A Main': 1, 'A Ramp': 1, 'Mid Yard': 1, 'Mid Pans': 1, 'B Main': 1, 'Defender Spawn': 1 };

  // ---------- the arena ----------
  var cur = null, able = null;
  function can() { if (able) return able; var c = document.createElement('canvas'); return able = { gl: !!(root.WebGL2RenderingContext && c.getContext('webgl2')), mouse: root.matchMedia('(any-hover:hover) and (any-pointer:fine)').matches && 'requestPointerLock' in c }; }
  // o: list, kind, sens, scale (correction of the browser), crosshair, color, theme, volume, note, quality, line(n) -> a quiet sentence for the pause, level(d) -> { v, fresh }, onRun(run) -> { was, best }, onClose(runs)
  function start(o) {
    if (cur) cur.close();
    var a = el('div', 'arena'), gc = el('canvas', 'ar-gl'), xc = el('canvas', 'ar-x'), hud = el('div', 'ar-hud'), hL = el('span'), hT = el('strong'), hR = el('span'), note = el('div', 'ar-note'), ring = el('i', 'ar-ring'), wash = el('div', 'ar-wash'), plan = el('canvas', 'ar-plan'), tell = el('div', 'ar-tell'), panel = el('div', 'ar-panel'), stat = el('div', 'ar-stat'), hp = el('strong'), ammo = el('strong'), use = el('div', 'ar-use'), pain = el('i', 'ar-pain'), sound = root.Sounds(o.volume == null ? 0.5 : o.volume);
    a.dataset.theme = o.theme || 'day'; a.dataset.free = 'true'; a.setAttribute('role', 'dialog'); a.setAttribute('aria-modal', 'true'); a.setAttribute('aria-label', 'Aim training'); hud.append(hL, hT, hR); plan.hidden = tell.hidden = stat.hidden = use.hidden = true; stat.append(hp, el('span', null, 'health'), ammo, el('span', null, 'bullets')); use.append(el('i'), el('span')); a.append(gc, xc, hud, note, plan, tell, ring, stat, use, pain, wash, panel);
    var under = [].filter.call(document.body.children, function (n) { return !n.inert && !/^(SCRIPT|STYLE)$/.test(n.tagName); }); under.forEach(function (n) { n.inert = true; }); document.body.appendChild(a); document.documentElement.classList.add('in-arena');
    var paint = null, at = 0, runs = [], phase = 'ready', g = null, yaw = 0, pitch = 0, keys = {}, down = false, raf = 0, last = 0, aspect = 16 / 9, scale = o.quality || 1, frames = [], locked = false, lockAt = 0, raw = true, countEnd = 0, noteEnd = 0, readyAt = 0, touched = -1e9, fullAt = -1e9, fullAsked = false, dead = false;
    var foe = FOES[o.color] || FOES.red, theme = THEMES[o.theme] || THEMES.day, hand = null, kick = 0, roll = 0, flash = 0, seed = 0, swayX = 0, swayY = 0, loading = false, wanted = false, tough = clamp(o.tough == null ? 1 : o.tough, 0, 4), level_ = o.list.some(function (x) { return WALKS[x.d]; }), ctrl = false, sunny = true, sunAt = 0, lookAt = 0, lookOn = false, tone_ = root.Rifle && root.Rifle.SKINS[o.skin] ? root.Rifle.SKINS[o.skin].tone : 1, cross = A.crosshair(o.crosshair) || A.crosshair('0;P;c;1;h;1;o;1;0t;1;0l;4;0o;2;0a;1;0f;0;1b;0'), only = o.list.every(function (x) { return x.d === 'react'; });
    function broken(title, text, again) { loading = false; panel.hidden = false; panel.className = 'ar-panel'; panel.textContent = ''; panel.append(el('h2', null, title), el('p', null, text)); var acts = el('div', 'actions'); if (again) acts.appendChild(btn('Try again', 'btn-primary', function () { load(); ready(); })); acts.appendChild(btn('Close', again ? '' : 'btn-primary', close)); panel.appendChild(acts); phase = 'broken'; }
    // The place, the people and the rifle arrive while he reads what to do.
    function load() {
      if (only) return; if (!can().gl) { broken('This browser can’t show the arena', 'It needs WebGL 2. Open Aronastan in Chrome or Edge on your computer, with hardware acceleration on.'); return; } loading = true;
      root.Scene.load(level_).then(function (d) { if (dead) return; try { paint = root.Scene.Scene(gc, !!o.quality, level_, d); if (paint && o.skin !== 'none') hand = root.Rifle.Hand(paint.gl, d.rifle); } catch (e) { paint = null; if (root.console) console.error('aim', e); } if (!paint) { broken('The arena couldn’t start', 'Your graphics card said no. Turn on hardware acceleration in the settings of the browser, then open it again.'); return; } loading = false; resize(); if (wanted) { wanted = false; begin(); } }, function (e) { if (dead) return; if (root.console) console.error('aim', e); broken('The arena didn’t load', 'The connection dropped while its files were on their way.', true); });
    }
    function fired() { kick = Math.min(1.25, kick + 0.8); roll = (rnd() - 0.5) * 0.09; flash = 1; seed = rnd() * 6; sound.shot(tone_); lookOn = false; }

    // ----- the view -----
    function resize() { if (dead) return; if (paint) aspect = paint.size(scale); drawCross(); }
    function drawCross() {
      var k = root.devicePixelRatio || 1, n = 2 * Math.ceil(70 * Math.max(1, a.clientHeight * k / 1080)), r = a.getBoundingClientRect(), left = Math.round(r.width * k / 2) - n / 2, top = Math.round(r.height * k / 2) - n / 2, c; xc.width = xc.height = n; xc.style.width = xc.style.height = n / k + 'px'; xc.style.left = left / k + 'px'; xc.style.top = top / k + 'px'; c = xc.getContext('2d');
      A.crossRects(cross, a.clientHeight * k / 1080).forEach(function (q) { c.globalAlpha = q.a; c.fillStyle = q.color; c.fillRect(n / 2 + q.x, n / 2 + q.y, q.w, q.h); });
    }
    function perDegree() { return a.clientHeight / 2 / Math.tan(A.vfov(aspect) / 2 * RAD) * RAD; }
    function angles(p) { var x = p[0] - g.eye[0], y = p[1] - g.eye[1], z = p[2] - g.eye[2]; return [Math.atan2(x, -z) / RAD, Math.atan2(y, Math.hypot(x, z)) / RAD]; }
    function off(p) { var t = angles(p); return [(yaw - t[0]) * Math.cos(t[1] * RAD), pitch - t[1]]; } // How far the crosshair is from a point, in degrees.
    function headOf(e) { return e.k === 'orb' ? [e.x, e.y, e.z] : e.pose ? e.pose.head : [e.x, e.y + EYE - 0.5 * (e.low || 0), e.z]; }
    function spot(yw, dist, y) { return [g.eye[0] + Math.sin(yw * RAD) * dist, y, g.eye[2] - Math.cos(yw * RAD) * dist]; }

    // ----- one run -----
    function make(item) {
      if (g && g.stopReact) g.stopReact(); var d = item.d, lv = o.level(d) || { v: 20, fresh: true };
      g = { d: d, item: item, D: A.DRILLS[d], secs: item.secs || A.DRILLS[d].secs, stair: A.stair(lv.fresh ? 20 : Math.max(0, lv.v - 2), lv.fresh), was: lv.fresh ? null : lv.v, time: 0, tries: [], ents: [], boxes: [], marks: [], fx: [], ghosts: [], trial: null, next: 0.25, eye: [0, EYE, 0], vx: 0, shots: 0, hits: 0, fired: -1, extra: { p: [], g: [], k: [], share: [] } };
      yaw = 0; pitch = 0; down = false; keys = {}; g.mag = 25; g.reload = null; g.burst = 0; g.low = 0; g.dip = 0; g.vy = 0; room(); if (RULES[d].init) RULES[d].init(); if (WALKS[d]) { plan.hidden = false; drawPlan(); } hud.hidden = xc.hidden = d === 'react'; hud.dataset.wide = WALKS[d] ? 'true' : ''; plan.hidden = !WALKS[d]; stat.hidden = !FIGHTS[d]; use.hidden = true; pain.dataset.on = ''; tell.hidden = true; ring.hidden = true; note.textContent = '';
    }
    function box(x0, y0, z0, x1, y1, z1, c, grid) { var b = [x0, y0, z0, x1, y1, z1]; b.c = c || theme.cover; b.o = { kind: b.c.kind || 0, line: grid > 0.6 ? 0.16 : 0, floor: y1 <= 0 }; b.m = place((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0); g.boxes.push(b); return b; }
    function unbox(b) { var i = g.boxes.indexOf(b); if (i >= 0) g.boxes.splice(i, 1); }
    function room() { if (WALKS[g.d]) { saltworks(); return; } if (g.d === 'place') { box(-26, -0.2, -500, 26, 0, 8, theme.floor, 0.9); return; } box(-26, -0.2, -40, 26, 0, 8, theme.floor, 0.9); box(-26, 0, -40.4, 26, 9, -40, theme.wall, 0.7); box(-26.4, 0, -40, -26, 9, 8, theme.wall, 0.7); box(26, 0, -40, 26.4, 9, 8, theme.wall, 0.7); }
    // ----- the level: its boxes stop feet and bullets, scene.js draws the real thing -----
    var TINT = { A: [0.86, 0.5, 0.36], B: [0.28, 0.6, 0.66], M: [0.97, 0.95, 0.9], T: [0.9, 0.72, 0.35], D: [0.52, 0.56, 0.86] };
    function saltworks() { g.solid = []; g.boxes.length = 0; Lv.walls().forEach(function (w) { g.solid.push(w.slice(0, 6)); }); Lv.THINGS.forEach(function (t) { var b = t.slice(0, 6); b.kind = t[6]; g.solid.push(b); }); var s = WALKS[g.d] && g.spot || [Lv.START[0], Lv.START[2], 0]; put(s); }
    function put(s) { g.eye = [s[0], EYE, s[1]]; g.feet = 0; g.vf = g.vs = g.vy = 0; g.step = g.trod = 0; g.fly = false; g.low = 0; g.vx = 0; yaw = s[2] || 0; pitch = 0; g.zone = Lv.zoneAt(s[0], s[1]); }
    var JUMP = 4.95, FALL = 12.3;
    function walk(dt, held) {
      var low = keys.low && !held ? 1 : 0; g.low += clamp(low - g.low, -dt * 7, dt * 7); var top = A.RUN * (g.low > 0.5 ? 0.45 : keys.slow ? 0.52 : 1), f = held ? 0 : (keys.up ? 1 : 0) - (keys.down ? 1 : 0), s = held ? 0 : (keys.right ? 1 : 0) - (keys.left ? 1 : 0); if (!g.fly || f) g.vf = A.step(g.vf, f, g.fly ? dt * 0.35 : dt); if (!g.fly || s) g.vs = A.step(g.vs, s, g.fly ? dt * 0.35 : dt); var v = Math.hypot(g.vf, g.vs), k = v > top ? top / v : 1, c = Math.cos(yaw * RAD), n = Math.sin(yaw * RAD), dx = (g.vf * n + g.vs * c) * k * dt, dz = (-g.vf * c + g.vs * n) * k * dt;
      var to = Lv.move(g.solid, [g.eye[0], g.feet, g.eye[2]], dx, dz), gone = Math.hypot(to[0] - g.eye[0], to[2] - g.eye[2]); g.go = [(to[0] - g.eye[0]) / dt, (to[2] - g.eye[2]) / dt]; g.eye[0] = to[0]; g.eye[2] = to[2]; g.vx = gone / dt; g.step += gone; g.loud = false;
      var y = Lv.ground(g.solid, to[0], to[2], g.feet); if (keys.jump && !g.fly && !held) { g.fly = true; keys.jump = false; g.vy = JUMP; sound.step(foot(), null, 0.5); } if (!g.fly && g.feet - y > 0.45) { g.fly = true; g.vy = 0; }
      if (g.fly) { g.feet += g.vy * dt - FALL * dt * dt / 2; g.vy -= FALL * dt; if (g.vy < 0 && g.feet <= y) { g.feet = y; g.fly = false; g.dip = Math.min(1, -g.vy / 5.5); sound.step(foot(), null, 1.5); g.loud = true; g.vy = 0; g.trod = 0; } } else { g.feet = y > g.feet ? Math.min(y, g.feet + 4.5 * dt) : Math.max(y, g.feet - 5 * dt); g.trod += gone; if (g.vx > 3.4 && g.trod > 1.45) { g.trod = 0; g.side2 = !g.side2; sound.step(foot(), null, 1); g.loud = true; } else if (g.trod > 1.1 && g.vx <= 3.4) { g.trod = 0; sound.step(foot(), null, 0.12); } }
      g.dip = Math.max(0, g.dip - dt * 5); g.eye[1] = g.feet + lerp(EYE, Body.LOW, g.low) - 0.07 * Math.sin(g.dip * Math.PI); g.zone = Lv.zoneAt(to[0], to[2]);
    }
    function ground_(x, z, y) { if (y > 0.3) return 'wood'; var i = Lv.zoneAt(x, z), n = i < 0 ? '' : Lv.ROOMS[i][0]; return WOODEN[n] ? 'wood' : SALTY[n] ? 'salt' : 'slab'; }
    function foot() { return ground_(g.eye[0], g.eye[2], g.feet); }
    function roof() { var n = g.zone >= 0 ? Lv.ROOMS[g.zone][0] : ''; return ROOFED[n] || 0; }
    function sees(e) { return Lv.clear(g.solid, g.eye, [e.x, e.y + EYE, e.z]); }
    function here() { return g.zone >= 0 ? Lv.ROOMS[g.zone][0] : ''; }
    // The plan in the corner, attackers at the bottom.
    function drawPlan() {
      var c = plan.getContext('2d'), k = root.devicePixelRatio || 1, S = plan.clientWidth || 220, H = Math.round(S * 78 / 72), u = S / 72, X = function (x) { return (x + 36) * u; }, Y = function (z) { return (z + 37.5) * u; }; if (plan.width !== Math.round(S * k)) { plan.width = Math.round(S * k); plan.height = Math.round(H * k); plan.style.height = H + 'px'; } c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, S, H);
      Lv.ROOMS.forEach(function (q, i) { var t = TINT[q[1]], on = g.goal === i || g.site && q[0] === g.site; c.globalAlpha = on && g.d === 'clear' ? 1 : 0.62; c.fillStyle = 'rgb(' + t.map(function (v) { return Math.round(v * 235); }).join() + ')'; c.fillRect(X(q[2]), Y(q[3]), (q[4] - q[2]) * u, (q[5] - q[3]) * u); }); c.globalAlpha = 0.55; c.fillStyle = '#14161a'; Lv.THINGS.forEach(function (t) { if (t[6] !== 'beam' && t[6] !== 'rail') c.fillRect(X(t[0]), Y(t[2]), (t[3] - t[0]) * u, (t[5] - t[2]) * u); }); c.globalAlpha = 1;
      if (g.d === 'tour') { c.font = '600 ' + Math.max(8, 2.9 * u) + 'px system-ui,sans-serif'; c.textAlign = 'center'; c.fillStyle = '#14161a'; Lv.ROOMS.forEach(function (q) { if (/Site|Spawn/.test(q[0])) c.fillText(q[0].replace('Attacker ', '').replace('Defender ', ''), X((q[2] + q[4]) / 2), Y((q[3] + q[5]) / 2) + 4); }); Lv.POSTS.forEach(function (q, i) { c.beginPath(); c.arc(X(q.x), Y(q.z), 3.2, 0, 7); c.fillStyle = g.told[i] ? '#fff' : '#ffb020'; c.fill(); }); }
      c.save(); c.translate(X(g.eye[0]), Y(g.eye[2])); c.rotate(yaw * RAD); c.beginPath(); c.moveTo(0, -8); c.lineTo(5.5, 6); c.lineTo(0, 3); c.lineTo(-5.5, 6); c.closePath(); c.fillStyle = '#fff'; c.strokeStyle = '#14161a'; c.lineWidth = 1.5; c.fill(); c.stroke(); c.restore();
    }
    function bot(x, y, z, friend) { var e = { k: 'bot', x: x, y: y, z: z, friend: !!friend, born: g.time, vx: 0, low: 0, phase: rnd(), seed: rnd() * 6 }; if (y > 0) e.stand = box(x - 0.55, 0, z - 0.55, x + 0.55, y, z + 0.55); g.ents.push(e); return e; }
    function orb(yw, pt, dist, r) { var c = Math.cos(pt * RAD), e = { k: 'orb', x: g.eye[0] + Math.sin(yw * RAD) * c * dist, y: g.eye[1] + Math.sin(pt * RAD) * dist, z: g.eye[2] - Math.cos(yw * RAD) * c * dist, r: r, born: g.time }; g.ents.push(e); return e; }
    function drop(e) { var i = g.ents.indexOf(e); if (i >= 0) g.ents.splice(i, 1); if (e.stand) unbox(e.stand); if (e.killed && e.pose) fell(e); }
    // ----- bodies -----
    function state(e) { return { x: e.x, y: e.y, z: e.z, face: e.face || 0, pitch: e.tilt || 0, vx: e.gx || 0, vz: e.gz || 0, phase: e.phase || 0, crouch: e.low || 0, kick: e.kick || 0, t: g.time, seed: e.seed || 0, aim: e.aim == null ? 1 : e.aim, down: e.load > 0 ? Math.min(1, Math.sin(Math.min(1, (2.5 - e.load) / 2.3) * Math.PI) * 1.6) : 0 }; }
    function fell(e) { var s = state(e); s.way = rnd() < 0.7 ? -1 : 1; s.twist = (rnd() - 0.5) * 1.2; s.kick = 0; s.face += (rnd() - 0.5) * 0.7; g.ghosts.push({ s: s, t: 0, friend: e.friend, stay: FIGHTS[g.d] ? 9 : 0.42 }); if (g.ghosts.length > 9) g.ghosts.shift(); sound.fall([e.x, 0.3, e.z]); }
    function bodies(dt) {
      g.ents.forEach(function (e) {
        if (e.k !== 'bot') return; if (e.px != null && dt > 0) { var k = Math.min(1, dt * 16), vx = (e.x - e.px) / dt, vz = (e.z - e.pz) / dt; e.gx = lerp(e.gx || 0, vx, k); e.gz = lerp(e.gz || 0, vz, k); } e.px = e.x; e.pz = e.z; var sp = Math.hypot(e.gx || 0, e.gz || 0); e.phase = (e.phase + sp * dt / Body.stride(sp)) % 1;
        if (e.hp != null) { e.face = Math.PI - e.yaw * RAD; e.tilt = e.pitch * RAD; e.aim = clamp((e.aim == null ? 1 : e.aim) + (e.known || sp < 3.4 ? dt * 6 : -dt * 3), 0, 1); } else { var h = EYE - 0.5 * (e.low || 0); e.face = Math.atan2(g.eye[0] - e.x, g.eye[2] - e.z); e.tilt = Math.atan2(g.eye[1] - e.y - h, Math.hypot(g.eye[0] - e.x, g.eye[2] - e.z)); } e.pose = Body.pose(state(e), e.pose);
      });
      g.ghosts.forEach(function (q) { q.t += dt; q.s.dead = q.t; q.pose = Body.pose(q.s, q.pose); q.gone = clamp((q.t - q.stay) / 0.3, 0, 1); }); g.ghosts = g.ghosts.filter(function (q) { return q.gone < 1; });
    }
    // Dust, tracers, brass.
    function puff(p, n, c, big) { for (var i = 0; i < (big ? 5 : 3); i++) g.fx.push({ k: 'puff', p: p.slice(), v: [n[0] * (0.5 + rnd()) + (rnd() - 0.5) * 0.6, n[1] * (0.5 + rnd()) + rnd() * 0.5, n[2] * (0.5 + rnd()) + (rnd() - 0.5) * 0.6], s: 0.04 + rnd() * 0.05, t: 0, d: 0.45 + rnd() * 0.35, c: c, q: rnd() * 9 }); for (i = 0; i < 5; i++) g.fx.push({ k: 'chip', p: p.slice(), v: [n[0] * 2.4 + (rnd() - 0.5) * 3, n[1] * 2.4 + rnd() * 2, n[2] * 2.4 + (rnd() - 0.5) * 3], s: 0.006 + rnd() * 0.008, t: 0, d: 0.35, c: c, q: 0 }); }
    function trace(p, q, c) { var d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); if (d > 1.5) g.fx.push({ k: 'trace', p: p, v: [(q[0] - p[0]) / d, (q[1] - p[1]) / d, (q[2] - p[2]) / d], l: d, t: 0, d: 0.075, c: c }); }
    function side(b, p) { var best = [0, 1, 0], m = 1e9; for (var k = 0; k < 3; k++) for (var s = 0; s < 2; s++) { var d = Math.abs(p[k] - b[k + 3 * s]); if (d < m) { m = d; best = [0, 0, 0]; best[k] = s ? 1 : -1; } } return best; }
    function hole(p, n, quiet) { g.marks.push({ p: p, n: n, t: 0, q: rnd() * 9 }); if (g.marks.length > 60) g.marks.shift(); puff(p, n, [0.82, 0.78, 0.7]); if (!quiet) sound.wall(p); }
    // What he sees around him: right and up.
    function axes() { var y = yaw * RAD, p = pitch * RAD; return { r: [Math.cos(y), 0, Math.sin(y)], u: [-Math.sin(y) * Math.sin(p), Math.cos(p), Math.cos(y) * Math.sin(p)], f: ahead(yaw, pitch) }; }
    function tip() { var x = axes(); return [0, 1, 2].map(function (i) { return g.eye[i] + x.f[i] * 0.75 + x.r[i] * 0.115 - x.u[i] * 0.10; }); }
    function burstAt(p, c) { for (var i = 0; i < 16; i++) g.fx.push({ k: 'chip', p: p.slice(), v: [(rnd() - 0.5) * 6, rnd() * 4, (rnd() - 0.5) * 6], s: 0.012 + rnd() * 0.014, t: 0, d: 0.28 + rnd() * 0.2, c: c, q: 0 }); g.fx.push({ k: 'puff', p: p.slice(), v: [0, 0.4, 0], s: 0.1, t: 0, d: 0.35, c: [c[0] * 0.9, c[1] * 0.9, c[2] * 0.9], q: rnd() * 9 }); }
    function say(t) { if (o.note === false) return; note.textContent = t; note.dataset.on = 'true'; noteEnd = now() + 520; }
    // A try begins when the target can be seen, and ends with a bullet or with the time.
    function open(ent, w, allow, more) { g.trial = Object.assign({ e: ent, w: w, allow: allow, t0: now(), pts: [] }, more); track(now()); }
    function track(t) { var T = g && g.trial; if (!T || !T.e || T.pts.length > 900) return; var h = angles(headOf(T.e)); T.pts.push([t - T.t0, yaw, pitch, h[0], h[1]]); }
    function shut(ok, why, shot) {
      var T = g.trial; g.trial = null; if (!T) return; var tr = { ok: ok, hit: !!(shot && shot.head), why: why || '', ms: Math.round(now() - T.t0), L: Math.round(g.stair.level * 10) / 10 };
      if (T.e && shot) {
        var e = off(headOf(T.e)); tr.err = [e[0] / (T.w / 2), e[1] / (T.w / 2)];
        if (T.flick !== false) { var end = T.pts[T.pts.length - 1]; tr.flick = A.flick(T.pts.map(function (p) { var q = T.moves ? p : end; return [p[0], (p[1] - q[3]) * Math.cos(p[4] * RAD), p[2] - q[4]]; }), T.w); if (!tr.hit && tr.why === 'missed' && tr.flick && tr.flick.speed > 0.03) tr.why = 'early'; }
      }
      if (T.pts.length) { var s0 = T.pts[0], c0 = Math.cos(s0[4] * RAD); tr.from = [(s0[3] - s0[1]) * c0, s0[4] - s0[2]]; } if (T.place != null) tr.place = T.place; g.tries.push(tr); g.stair.add(ok); if (!ok) { sound.no(); say({ slow: 'Too slow', missed: tr.err && tr.err[1] < -1 ? 'Too low' : 'Missed', early: 'Too early', moving: 'Still moving', friend: 'Teammate', body: 'Body' }[tr.why] || ''); } return tr;
    }
    // The first thing the bullet meets: a head, a body, a wall.
    function hitWhat(d) {
      var best = { t: 1e9 }; (g.solid || g.boxes).forEach(function (b) { var t = rayBox(g.eye, d, b); if (t !== null && t < best.t) best = { t: t, wall: b }; }); if (g.solid && d[1] < 0 && -g.eye[1] / d[1] < best.t) best = { t: -g.eye[1] / d[1], floor: true };
      g.ents.forEach(function (e) {
        if (e.off || e.hp <= 0) return; var c = headOf(e), h = rayBall(g.eye, d, c, e.k === 'orb' ? e.r : HEAD); if (h !== null && h < best.t) best = { t: h, e: e, head: true }; if (e.k === 'orb' || !e.pose) return;
        e.pose.limbs.forEach(function (l, i) { var s = rayBar(g.eye, d, l[0], l[1], l[2]); if (s !== null && s < best.t) best = { t: s, e: e, head: false, leg: i < 4 }; });
      });
      best.p = [g.eye[0] + d[0] * best.t, g.eye[1] + d[1] * best.t, g.eye[2] + d[2] * best.t]; return best;
    }
    // How far a bullet may stray now, in degrees.
    function stray() { var v = Math.abs(g.vx) / A.RUN, s = (g.low > 0.5 ? 0.85 : 1) * 0.25; if (g.fly) return s + 10; if (v <= A.STILL) return s + (g.low > 0.5 && v > 0.08 ? 0.5 : 0); return s + (v < 0.6 ? 3 : 6) * clamp((v - 0.15) / 0.45, 0.3, 1); }
    function reload() { if (!FIGHTS[g.d] || g.reload !== null || g.mag >= 25 || g.war.hp <= 0) return; g.reload = 0; lookOn = false; sound.reload(); }
    function trigger() {
      if (phase !== 'run' || !g || g.d === 'track' || g.d === 'tour' || g.d === 'find') return; var t = now(), war = g.war; if (war) { if (war.hp <= 0 || war.state === 'freeze' || g.held || g.reload !== null) return; if (g.mag <= 0) { if (!g.dried) { g.dried = true; sound.dry(); } reload(); return; } } if (t - g.fired < 1000 / A.RATE - 4) return; var rest = t - g.fired; g.fired = t; track(t);
      var y = yaw, p = pitch, fast = Math.abs(g.vx) > A.RUN * A.STILL, u = rnd() * 6.283, q;
      if (war) { g.burst = Math.max(0, g.burst - Math.max(0, rest - 130) / 42); var n = Math.floor(g.burst), kk = A.kick(n, g.sprayTo || (g.sprayTo = 1)); if (n > 6 && rnd() < 0.1) g.sprayTo = -g.sprayTo; q = Math.sqrt(rnd()) * (stray() + Math.max(0, kk.loose - 0.25) * 0.6); y += kk.across + Math.cos(u) * q; p += kk.up + Math.sin(u) * q; g.burst++; g.mag--; war.stats.shots++; if (fast || g.fly) war.stats.move++; if (g.meet && !g.meet.shot) { g.meet.shot = true; war.stats.first.push(Math.round((war.t - g.meet.t) * 1000)); } g.bang = true; }
      else if (fast) { var s = 0.8 + 3.2 * Math.abs(g.vx) / A.RUN; q = Math.sqrt(rnd()) * s; y += Math.cos(u) * q; p += Math.sin(u) * q; }
      fired(); g.shots++; var v = ahead(y, p), h = hitWhat(v); h.moving = fast; var x = axes(), end = h.t < 1e8 ? h.p : [0, 1, 2].map(function (i) { return g.eye[i] + v[i] * 70; }); trace(tip(), end, [1, 0.9, 0.65]); g.fx.push({ k: 'brass', p: [0, 1, 2].map(function (i) { return g.eye[i] + x.f[i] * 0.36 + x.r[i] * 0.15 - x.u[i] * 0.13; }), v: [0, 1, 2].map(function (i) { return x.r[i] * (1.7 + rnd()) + x.u[i] * (1.3 + rnd() * 0.7) - x.f[i] * 0.4; }), s: 0.011, t: 0, d: 0.7, c: [1, 0.72, 0.3], q: 0 });
      if (h.wall) hole(h.p, side(h.wall, h.p)); else if (h.floor) hole(h.p, [0, 1, 0]);
      if (h.head) { g.hits++; h.e.killed = true; sound.head(); burstAt(h.p, h.e.friend ? FRIEND : foe); } else if (h.e) { sound.body(); puff(h.p, [-v[0], 0.3, -v[2]], [0.5, 0.2, 0.18]); } RULES[g.d].hit(h);
    }

    // ----- the drills -----
    function L() { return g.stair.level; }
    // One target, one bullet: what most drills share.
    function single(h) { var T = g.trial; if (!T) return null; var on = h.head && h.e === T.e, inTime = now() - T.t0 <= T.allow * 1000 + 30; shut(on && inTime && !h.moving, h.moving ? 'moving' : on ? (inTime ? '' : 'slow') : h.e === T.e ? 'body' : 'missed', h); return T; }
    function late() { var T = g.trial; if (T && now() - T.t0 > T.allow * 1000 + 120) { shut(false, 'slow'); return T; } return null; }
    var RULES = {
      grid: {
        init: function () { g.cells = []; for (var i = 0; i < 25; i++) g.cells.push([(i % 5 - 2) * 5.2, (Math.floor(i / 5) - 2) * 4.4 + 1]); for (i = 0; i < 3; i++) RULES.grid.add(); },
        add: function () { var free = g.cells.filter(function (c) { return c !== g.lastCell && !g.ents.some(function (e) { return e.cell === c; }); }), c = free[Math.floor(rnd() * free.length)], e = orb(c[0], c[1], 12, 12 * Math.tan(0.8 * RAD)); e.cell = c; }, tick: function () {},
        hit: function (h) { if (h.head) { g.lastCell = h.e.cell; drop(h.e); RULES.grid.add(); } else { sound.no(); say('Missed'); } }
      },
      taps: {
        tick: function () { var T = late(); if (T) { drop(T.e); g.next = g.time + 0.3; } if (g.trial || g.time < g.next) return; var x = A.TRY.taps(L(), rnd), y = yaw + x.side * x.off; if (Math.abs(y) > 56) y = yaw - x.side * x.off; var p = spot(y, x.dist, x.high); g.gap = x.gap; open(bot(p[0], p[1], p[2]), x.w, x.allow); },
        hit: function (h) { var T = single(h); if (!T) return; drop(T.e); g.next = g.time + g.gap; }
      },
      micro: {
        tick: function () { var T = late(); if (T) { drop(T.e); g.next = g.time + 0.15; } if (g.trial || g.time < g.next) return; var x = A.TRY.micro(L(), rnd), c = Math.cos(x.ang * RAD), s = Math.sin(x.ang * RAD), y = yaw + c * x.off, p = pitch + s * x.off; if (Math.abs(y) > 30) y = yaw - c * x.off; if (p > 12 || p < -9) p = pitch - s * x.off; open(orb(y, clamp(p, -10, 13), 12, 12 * Math.tan(x.w / 2 * RAD)), x.w, x.allow); },
        hit: function (h) { var T = single(h); if (!T) return; drop(T.e); g.next = g.time + 0.04; }
      },
      // Several at once: the time runs from one kill to the next, from the nearest one. After a miss he may finish the group, but it no longer counts.
      multi: {
        near: function () { return g.ents.slice().sort(function (a, b) { var p = off(headOf(a)), q = off(headOf(b)); return Math.hypot(p[0], p[1]) - Math.hypot(q[0], q[1]); })[0]; },
        aim: function (known) { var e = RULES.multi.near(), d = off(headOf(e)), w = A.size(Math.hypot(e.x, e.z)); open(e, w, A.multiTime(L(), Math.hypot(d[0], d[1]), w, known), { flick: false }); },
        clear: function (wait) { g.trial = null; g.ents.slice().forEach(drop); g.next = g.time + wait; },
        tick: function () {
          var T = g.trial; if (T && T.free && now() - T.t0 > T.allow * 1000) RULES.multi.clear(0.4); else if (late()) RULES.multi.clear(0.5); if (g.trial) { g.trial.e = RULES.multi.near(); return; } if (g.ents.length || g.time < g.next) return;
          A.TRY.multi(L(), rnd).bots.forEach(function (b) { var p = spot(clamp(b.off, -58, 58), b.dist, b.high); bot(p[0], p[1], p[2]); }); RULES.multi.aim(false);
        },
        hit: function (h) {
          var T = g.trial; if (!T) return; if (h.head) { if (T.free) g.trial = null; else { T.e = h.e; T.w = A.size(Math.hypot(h.e.x, h.e.z)); var inTime = now() - T.t0 <= T.allow * 1000 + 30; shut(inTime, inTime ? '' : 'slow', h); } drop(h.e); if (g.ents.length) RULES.multi.aim(true); else g.next = g.time + 0.55; return; }
          if (!T.free) { shut(false, 'missed', h); RULES.multi.aim(true); g.trial.free = true; g.trial.allow += 0.4; }
        }
      },
      strafe: {
        tick: function (dt) {
          var T = late(); if (T) { drop(T.e); g.next = g.time + 0.35; } if (!g.trial) { if (g.time < g.next) return; var x = A.TRY.strafe(L(), rnd), p = spot(clamp(yaw + x.side * x.off, -30, 30), x.dist, 0), e = bot(p[0], 0, p[2]); e.dir = rnd() < 0.5 ? -1 : 1; e.vx = e.dir * x.speed * 0.6; e.speed = x.speed; e.turn = x.turn; e.at = g.time + lerp(x.turn[0], x.turn[1], rnd()); e.home = p[0]; open(e, x.w, x.allow, { moves: true, flick: false }); }
          sway(g.trial.e, dt, 3.4);
        },
        hit: function (h) { var T = single(h); if (!T) return; drop(T.e); g.next = g.time + 0.3; }
      },
      track: {
        init: function () { var x = A.TRY.track(L()), e = bot(0, 0, -x.dist); e.dir = 1; e.at = 0.6; e.home = 0; e.speed = x.speed; e.turn = x.turn; e.zone = x.radius; g.win = { on: 0, n: 0 }; g.on = 0; g.all = 0; },
        tick: function (dt) {
          var e = g.ents[0], x = A.TRY.track(L()); e.speed = x.speed; e.turn = x.turn; e.zone += (x.radius - e.zone) * Math.min(1, dt * 2); sway(e, dt, 5); e.low = 0.45 + 0.45 * Math.sin(g.time * 1.3);
          var c = [e.x, chest(e), e.z], q = off(c), on = Math.hypot(q[0], q[1]) <= Math.atan(e.zone / Math.hypot(e.x, e.z)) / RAD; e.lit = on; g.win.n += dt; g.all += dt; if (on) { g.win.on += dt; g.on += dt; } if (Math.abs(e.vx) > 1) g.extra.g.push(-q[0] * Math.sign(e.vx));
          if (g.win.n >= 0.5) { var ok = g.win.on / g.win.n >= 0.7; g.tries.push({ ok: ok, hit: ok, why: '', L: L() }); g.stair.add(ok); g.win = { on: 0, n: 0 }; }
        }, hit: function () {}
      },
      hold: {
        init: function () { RULES.hold.set(); },
        // Two walls with a gap. The lit edge says from which side he comes; every four enemies the place changes.
        set: function () { g.boxes.length = 0; room(); g.zw = lerp(9, 21, clamp(L() / 100 + (rnd() - 0.5) * 0.25, 0, 1)); g.side = g.side ? -g.side : rnd() < 0.5 ? -1 : 1; g.left = 4; g.gx = 2.3; var z = -g.zw; box(-26, 0, z - 0.4, -g.gx, 3.4, z, theme.cover, 0.35); box(g.gx, 0, z - 0.4, 26, 3.4, z, theme.cover, 0.35); g.strip = [g.side * g.gx, z + 0.02]; },
        over: function (e) { drop(e); g.peek = null; g.next = g.time + A.TRY.hold(L(), rnd).wait * 0.75; if (--g.left <= 0) RULES.hold.set(); },
        tick: function (dt) {
          var T = g.trial, e = g.peek, s = g.side; if (T && T.e.friend && now() - T.t0 > 900) { shut(true); e.gone = true; } var S = late(); if (S) S.e.gone = true;
          if (e) {
            var x = s * e.x; if (e.gone && !g.trial && x > g.gx + 0.5) { RULES.hold.over(e); return; } var back = e.gone || e.kind === 'jiggle' && e.turned, want = back ? e.speed * (e.gone ? 1.5 : 1) : -e.speed; if (!back && x <= g.gx - e.out) { want = 0; e.turned = true; } e.vx += clamp(want - e.vx, -60 * dt, 60 * dt); e.x += s * e.vx * dt; x = s * e.x;
            if (!g.trial && !e.gone && !e.seen && Math.abs(e.x) * (g.zw + 0.4) / -e.z < g.gx - 0.02) { e.seen = true; var h = off(headOf(e)), far = Math.hypot(h[0], h[1]); open(e, e.w, e.friend ? 9 : e.allow, { moves: true, flick: false, place: far }); g.extra.p.push(far); }
            if (e.kind === 'jiggle' && e.turned && x > g.gx + 0.4 && !e.gone) { if (g.trial) shut(false, 'slow'); e.gone = true; } return;
          }
          if (g.time < g.next) return; var t = A.TRY.hold(L(), rnd), n = bot(s * (g.gx + 0.75), 0, -(g.zw + 1.2), t.kind === 'friend'); n.kind = t.kind; n.speed = t.speed; n.out = t.kind === 'jiggle' ? 0.6 : t.out; n.w = A.size(g.zw + 1.2); n.allow = A.holdTime(L(), n.w, t.kind === 'jiggle'); g.peek = n;
        },
        hit: function (h) {
          var T = g.trial, e = g.peek; if (!T) { if (e && !e.seen && !e.gone) { g.tries.push({ ok: false, hit: false, why: 'early', L: L() }); g.stair.add(false); sound.no(); say('Too early'); e.gone = e.seen = true; } return; }
          if (T.e.friend) { shut(false, 'friend'); e.gone = true; return; } single(h); if (h.head) RULES.hold.over(T.e); else T.e.gone = true;
        }
      },
      peek: {
        init: function () { box(-1.5, 0, -1.75, 1.5, 2.9, -1.55, theme.cover, 0.35); g.want = rnd() < 0.5 ? -1 : 1; g.wait = true; },
        tick: function (dt) {
          g.vx = A.step(g.vx, (keys.right ? 1 : 0) - (keys.left ? 1 : 0), dt); g.eye[0] = clamp(g.eye[0] + g.vx * dt, -3.4, 3.4); if (Math.abs(g.eye[0]) >= 3.4) g.vx = 0; var T = late(); if (T) { drop(T.e); g.foe = null; g.wait = true; }
          if (g.wait && Math.abs(g.eye[0]) < 0.45) { g.wait = false; if (rnd() < 0.6) g.want = -g.want; var x = A.TRY.peek(L(), rnd), e = bot(g.want * x.x, 0, -x.dist); e.w = x.w; e.allow = x.allow; e.off = true; g.foe = e; }
          var f = g.foe; if (f && !f.seen) { var at_ = function (z) { return (g.eye[0] + (f.x - g.eye[0]) * z / -f.z) * g.want; }; if (Math.min(at_(1.55), at_(1.75)) > 1.52) { f.seen = true; f.off = false; open(f, f.w, f.allow, { flick: false }); } }
        },
        hit: function (h) { var T = single(h); if (!T) return; drop(T.e); g.foe = null; g.wait = true; }
      },
      burst: {
        tick: function (dt) {
          var e = g.foe; if (!e) { ring.hidden = true; if (g.time < g.next) return; var x = A.TRY.burst(L(), rnd), p = spot(clamp(yaw + x.side * x.off, -28, 28), x.dist, 0); e = g.foe = bot(p[0], 0, p[2]); e.x0 = p[0]; e.t = x; e.n = 0; e.good = 0; e.errs = []; e.side = rnd() < 0.5 ? -1 : 1; e.wall = box(p[0] - 2.4, 0, p[2] - 1.3, p[0] + 2.4, 5.4, p[2] - 1.1, theme.wall, 0.35); }
          if (e.t.walk) { e.dir = e.dir || 1; if (Math.abs(e.x - e.x0) > 0.8) e.dir = e.x > e.x0 ? -1 : 1; e.x += e.dir * e.t.walk * dt; }
          if (down && !e.over && e.n < e.t.shots && now() - g.fired >= 1000 / A.RATE) {
            g.fired = now(); if (e.n > 6 && rnd() < 0.1) e.side = -e.side; if (!e.n) e.base = pitch; var k = A.kick(e.n, e.side), u = rnd() * 6.283, q = Math.sqrt(rnd()) * k.loose, y2 = yaw + k.across + Math.cos(u) * q, p2 = pitch + k.up + Math.sin(u) * q, h = hitWhat(ahead(y2, p2)), t = angles([e.x, 1.45, e.z]), dist = Math.hypot(e.x - g.eye[0], e.z), ey = Math.tan((p2 - t[1]) * RAD) * dist, ex = Math.tan((y2 - t[0]) * RAD) * dist, ok = Math.abs(ex) < e.t.zone && ey > -0.45 && ey < 0.33;
            fired(); g.shots++; if (ok) { e.good++; g.hits++; if (h.head) sound.head(); else sound.body(); } g.marks.push({ p: h.p, t: 0, s: 0.0055 * h.t, ok: ok, long: true }); if (e.n >= 2) e.errs.push(p2 - e.base); e.n++;
          }
          if (!e.over && (e.n >= e.t.shots || e.n && !down)) { e.over = true; g.next = g.time + 0.75; if (e.n >= 5) { var share = e.good / e.n, fine = share >= 0.6; g.extra.share.push(share); g.extra.k.push(A.mean(e.errs)); g.tries.push({ ok: fine, hit: fine, why: '', L: L() }); g.stair.add(fine); say(e.good + ' of ' + e.n); if (!fine) sound.no(); } else say('Hold it longer'); }
          if (e.over && g.time >= g.next - 0.12) { drop(e); unbox(e.wall); g.foe = null; g.marks.length = 0; g.next = g.time + 0.25; ring.hidden = true; return; }
          ring.hidden = !(e.t.hint > 0.03) || !!e.over; if (!ring.hidden) { var n = A.kick(e.n, e.side), d = perDegree(); ring.style.opacity = e.t.hint; ring.style.transform = 'translate(' + (n.across * d).toFixed(1) + 'px,' + (-n.up * d).toFixed(1) + 'px)'; }
        }, hit: function () {}
      },
      place: {
        init: function () { g.gates = []; g.z = -7; box(-6.3, 0, -500, -6, 4.2, 10, theme.wall, 0.7); box(6, 0, -500, 6.3, 4.2, 10, theme.wall, 0.7); for (var i = 0; i < 4; i++) RULES.place.gate(); },
        // A wall that hides an enemy until he has walked close enough to see past its edge.
        gate: function () {
          var x = A.TRY.place(L(), rnd), z = g.z - (g.gates.length ? Math.max(g.back + 2.2, x.seen + 1.2) : 0), s = x.edge < 0 ? -1 : 1, q = { z: z, x: x, wall: s < 0 ? box(-6, 0, z - 0.25, x.edge, 3.4, z, theme.cover, 0.35) : box(x.edge, 0, z - 0.25, 6, 3.4, z, theme.cover, 0.35) }; g.z = z; g.back = x.empty ? 1 : x.back; if (!x.empty) { q.e = bot(clamp(x.x, -5.4, 5.4), x.high, z - x.back); q.e.off = true; } g.gates.push(q);
        },
        tick: function (dt) {
          g.eye[2] -= A.walkSpeed(L()) * dt; var T = late(); if (T) drop(T.e);
          g.gates.slice().forEach(function (q) {
            var dc = g.eye[2] - q.z, e = q.e; if (e && !q.seen && dc > 0 && Math.abs(e.x) * (dc + 0.25) / (dc + q.x.back) < Math.abs(q.x.edge) - 0.02) { q.seen = true; e.off = false; if (g.trial) { var o2 = g.trial.e; shut(false, 'slow'); drop(o2); } var h = off(headOf(e)), far = Math.hypot(h[0], h[1]); g.extra.p.push(far); open(e, A.size(dc + q.x.back), q.x.allow, { flick: false, place: far }); }
            if (dc < -1) { g.gates.splice(g.gates.indexOf(q), 1); unbox(q.wall); RULES.place.gate(); }
          });
        },
        hit: function (h) { var T = single(h); if (T) drop(T.e); }
      },
      // A line every 15 degrees all around: he turns until the next one, and compares with the centimetres it should take.
      feel: { init: function () { g.boxes.length = 0; box(-26, -0.2, -26, 26, 0, 26, theme.floor, 0.9); for (var i = 0; i < 24; i++) { var y = i * 15, big = i % 6 === 0, q = spot(y, 14, big ? 2.4 : 1.7), b = box(-0.04, 0, -0.04, 0.04, 1, 0.04, i === 0 ? foe : [0.16, 0.17, 0.2]); b.m = place(q[0], (big ? 4.8 : 3.4) / 2, q[2], i === 0 ? 0.16 : big ? 0.12 : 0.05, big ? 4.8 : 3.4, 0.05, -y * RAD); b.o = { glow: true }; } }, tick: function () {}, hit: function () {} },
      // Free walk: places seen, and the rings that explain where to stand.
      tour: {
        init: function () { g.seen = {}; g.told = {}; },
        tick: function (dt) {
          walk(dt); if (g.zone >= 0) g.seen[g.zone] = 1; var near = -1; Lv.POSTS.forEach(function (q, i) { if (Math.hypot(q.x - g.eye[0], q.z - g.eye[2]) < 1.15) near = i; }); if (near === g.near) return; g.near = near; tell.hidden = near < 0; tell.textContent = ''; if (near < 0) return;
          var q = Lv.POSTS[near]; g.told[near] = 1; sound.tick(); tell.append(el('strong', null, q.name), el('p', null, q.why), el('p', 'ar-real', q.real));
        }, hit: function () {}
      },
      find: {
        init: function () { g.times = []; g.told = {}; g.left = []; Lv.ROOMS.forEach(function (q, i) { if (!/Attacker/.test(q[0])) g.left.push(i); }); g.zone = 0; RULES.find.ask(); },
        // Far enough to be a walk.
        ask: function () { var l = g.left.filter(function (i) { var q = Lv.ROOMS[i]; return Math.hypot((q[2] + q[4]) / 2 - g.eye[0], (q[3] + q[5]) / 2 - g.eye[2]) > 14; }); if (!l.length) l = g.left; g.goal = l[Math.floor(rnd() * l.length)]; g.left.splice(g.left.indexOf(g.goal), 1); g.since = g.time; },
        tick: function (dt) { walk(dt); if (g.zone !== g.goal) return; g.times.push([Lv.ROOMS[g.goal][0], g.time - g.since]); sound.head(); say('Here. ' + (g.time - g.since).toFixed(1) + ' s'); if (g.times.length >= 8) finish(); else RULES.find.ask(); }, hit: function () {}
      },
      clear: null, site: null, retake: null,
      react: { tick: function () {}, hit: function () {} }
    };
    // ----- rounds against enemies who shoot back (fight.js decides, this shows) -----
    var WHY = { dead: function () { var k = g.war.killer; return !k ? 'You are down' : g.war.stats.blindNow ? 'He was beside you' : 'He was faster'; }, clear: function () { return 'Round won'; }, defused: function () { return 'Defused'; }, boom: function () { return 'Too late'; }, time: function () { return g.war.mode === 'site' ? 'You held it' : 'Out of time'; } };
    function war(mode) {
      return {
        init: function () { var W = g.war = root.Fight.start(g.solid, { mode: mode, level: tough }); g.told = {}; g.ents = W.foes; var s = W.begin(); fresh(s); },
        tick: function (dt) {
          var W = g.war, alive = W.hp > 0; g.held = false; if (g.reload !== null) { g.reload += dt; if (g.reload >= 2.5) { g.reload = null; g.mag = 25; g.dried = false; } } if (!down) { g.dried = false; }
          var b = W.bomb, near = b && Math.hypot(g.eye[0] - b.x, g.eye[2] - b.z) < 1.9, using = alive && W.state === 'play' && near && keys.use && mode !== 'x'; g.held = using || !alive || W.state === 'freeze' && mode !== 'site'; if (W.state === 'freeze' && mode === 'site') { walk(dt, false); } else if (alive) walk(dt, g.held); else { g.fall = Math.min(1, (g.fall || 0) + dt * 2.2); g.eye[1] = g.feet + lerp(1.6, 0.34, g.fall * g.fall); }
          if (down && alive && !using) trigger(); var me = { x: g.eye[0], y: g.feet, z: g.eye[2], eye: g.eye[1], yaw: yaw, vx: g.go ? g.go[0] : 0, vz: g.go ? g.go[1] : 0, loud: g.loud, shot: !!g.bang, use: using }; g.bang = false; W.tick(dt, me).forEach(happen); if (W.state === 'end') { finish(); return; } g.ents = W.foes.filter(function (e) { return e.hp > 0; }); g.ents.forEach(function (e) { if (e.seed == null) { e.seed = rnd() * 6; e.phase = rnd(); } });
          use.hidden = !(near && alive && W.state === 'play'); if (!use.hidden) { use.firstChild.style.width = (b.done / 7 * 100).toFixed(1) + '%'; var tx = using ? 'Defusing' : b.done ? 'Half done. Hold E' : 'Hold E to defuse'; if (use.lastChild.textContent !== tx) use.lastChild.textContent = tx; }
        },
        hit: function (h) { var e = h.e, W = g.war; if (!e) { g.ents.forEach(function (q) { var d = Math.hypot(q.x - h.p[0], q.z - h.p[2]); if (d < 2.4) W.alarm(q, { x: g.eye[0], z: g.eye[2] }); }); return; } W.stats.hit++; if (h.head) W.stats.head++; W.alarm(e, { x: g.eye[0], z: g.eye[2] }); e.killed = W.hurt(e, h.head ? 'head' : h.leg ? 'leg' : 'body'); if (e.killed) { fell(e); if (g.meet && g.meet.foe === e) g.meet = null; } else if (h.head) e.killed = false; }
      };
    }
    function fresh(s) { put(s); g.mag = 25; g.reload = null; g.burst = 0; g.fall = 0; g.meet = null; g.ghosts = []; g.marks = []; g.fx = []; delete a.dataset.hurt; var W = g.war; g.ents = W.foes; note.textContent = ''; say(W.mode === 'site' ? 'They want ' + W.site + '. Pick your spot' : W.mode === 'retake' ? 'Retake ' + W.site : 'Take ' + W.site); noteEnd = now() + 2400; }
    function happen(v) {
      var W = g.war, e = v.foe, p, wall_; if (e) { p = [e.x, e.y + 1.4, e.z]; wall_ = !Lv.clear(g.solid, g.eye, p); }
      if (v.k === 'shot') { var m = e.pose ? e.pose.muzzle : v.from, end = [0, 1, 2].map(function (i) { return v.from[i] + v.v[i] * v.t; }); sound.foeShot(m, wall_, Math.hypot(e.x - g.eye[0], e.z - g.eye[2])); g.fx.push({ k: 'flash', p: m, t: 0, d: 0.05, s: 0.16 + rnd() * 0.08, c: [1, 0.7, 0.3], q: rnd() * 6 }); trace(m, end, [1, 0.75, 0.45]);
        if (v.hit) { sound.hurt(); kick = Math.min(1, kick + 0.3); hurtFrom(e, v.dmg); W.stats.blindNow = Math.abs(off([e.x, g.eye[1], e.z])[0]) > 48; } else { if (v.t < 69) { var n = [0, 1, 0], best = 1e9; g.solid.forEach(function (b) { var t = rayBox(v.from, v.v, b); if (t !== null && t < best) { best = t; n = side(b, end); } }); hole(end, n, Math.hypot(end[0] - g.eye[0], end[2] - g.eye[2]) > 12); } var x = [g.eye[0] - v.from[0], g.eye[1] - v.from[1], g.eye[2] - v.from[2]], s = x[0] * v.v[0] + x[1] * v.v[1] + x[2] * v.v[2]; if (s > 0 && s < v.t + 1) { var c = [0, 1, 2].map(function (i) { return v.from[i] + v.v[i] * s; }); if (Math.hypot(c[0] - g.eye[0], c[1] - g.eye[1], c[2] - g.eye[2]) < 1.3) sound.whizz(c); } } }
      else if (v.k === 'step') sound.step(ground_(e.x, e.z, e.y), [e.x, 0.1, e.z], 1, wall_); else if (v.k === 'reload') sound.reload(p, wall_); else if (v.k === 'met') { g.extra.p.push(Math.min(60, v.off)); W.stats.place.push(Math.min(60, v.off)); if (!g.meet || g.meet.shot) g.meet = { foe: e, t: W.t }; }
      else if (v.k === 'round') { fresh(v.at); } else if (v.k === 'go') sound.go(); else if (v.k === 'beep') sound.beep(v.at, !Lv.clear(g.solid, g.eye, [v.at[0], 0.6, v.at[2]])); else if (v.k === 'planting') { sound.tap(p); } else if (v.k === 'planted') { sound.armed(v.at); say('Planted. Defuse it'); noteEnd = now() + 1800; } else if (v.k === 'defusing') sound.tap(v.at);
      else if (v.k === 'boom') { sound.boom(v.at); for (var i = 0; i < 26; i++) g.fx.push({ k: 'puff', p: [v.at[0], 0.5, v.at[2]], v: [(rnd() - 0.5) * 9, rnd() * 6, (rnd() - 0.5) * 9], s: 0.5 + rnd() * 0.8, t: 0, d: 1.6, c: [0.5, 0.45, 0.4], q: rnd() * 9 }); } else if (v.k === 'over') { if (v.why === 'defused') sound.safe(); else if (v.win) sound.end(); else sound.no(); say(WHY[v.why]()); noteEnd = now() + 2200; if (v.why === 'dead') { a.dataset.hurt = ''; sound.stop(); g.reload = null; } }
    }
    function hurtFrom(e, d) { var h = angles([e.x, g.eye[1], e.z])[0] - yaw; pain.style.setProperty('--a', h.toFixed(0) + 'deg'); pain.dataset.on = ''; void pain.offsetWidth; pain.dataset.on = 'true'; a.dataset.hurt = ''; clearTimeout(g.heal); var run = g; g.heal = setTimeout(function () { if (!dead && run.war.hp > 0) delete a.dataset.hurt; }, 180); }
    Object.keys(FIGHTS).forEach(function (k) { RULES[k] = war(k); });
    // Side to side like a player: full speed, sudden turns, never too far from home.
    function chest(e) { return e.y + 1.4 - 0.46 * (e.low || 0); }
    function sway(e, dt, far) { if (g.time > e.at || Math.abs(e.x - e.home) > far) { e.dir = Math.abs(e.x - e.home) > far ? (e.x > e.home ? -1 : 1) : -e.dir; e.at = g.time + lerp(e.turn[0], e.turn[1], rnd()); } e.vx += clamp(e.dir * e.speed - e.vx, -42 * dt, 42 * dt); e.x += e.vx * dt; }

    // ----- the reaction test: a colour, a click -----
    function reaction() {
      var run = g, left = 8, times = [], t0 = 0, wait = 0, over = false, big = el('strong'), sub = el('span'); wash.textContent = ''; wash.append(big, sub); wash.hidden = false; run.stopReact = function () { over = true; clearTimeout(wait); wash.hidden = true; };
      function arm(text) { t0 = 0; wash.dataset.s = 'wait'; big.textContent = text || 'Wait for green'; sub.textContent = left + (left === 1 ? ' try left' : ' tries left'); wait = setTimeout(function () { requestAnimationFrame(function () { if (over) return; wash.dataset.s = 'go'; big.textContent = 'Click'; sub.textContent = ''; requestAnimationFrame(function () { t0 = now(); }); }); }, 1100 + rnd() * 2300); }
      run.tap = function (e) {
        if (over || phase !== 'run') return; var t = e && e.timeStamp > 1 && Math.abs(e.timeStamp - now()) < 500 ? e.timeStamp : now();
        if (!t0) { if (wash.dataset.s !== 'wait') return; clearTimeout(wait); wash.dataset.s = 'early'; big.textContent = 'Too early'; sub.textContent = 'That one doesn’t count'; wait = setTimeout(function () { arm(); }, 900); return; }
        var ms = t - t0; t0 = 0; if (ms < 90) { arm('Guessed. Once more'); return; } times.push(ms); left--; wash.dataset.s = 'done'; big.textContent = Math.round(ms) + ' ms'; sub.textContent = ''; wait = setTimeout(function () { if (left) arm(); else { over = true; wash.hidden = true; run.times = times; finish(); } }, 850);
      }; arm();
    }

    // ----- the clock -----
    function frame(t) {
      raf = requestAnimationFrame(frame); var dt = clamp((t - (last || t - 16)) / 1000, 0.0005, 0.05); if (last && phase === 'run') { frames.push(t - last); if (frames.length > 400) frames.shift(); } last = t; kick *= Math.exp(-dt * 13); flash = Math.max(0, flash - dt * 19); swayX *= Math.exp(-dt * 11); swayY *= Math.exp(-dt * 11); lookAt = clamp(lookAt + (lookOn ? dt * 3.2 : -dt * 5), 0, 1); if (note.dataset.on && now() > noteEnd) { delete note.dataset.on; note.textContent = ''; } if (!g) return;
      if (phase === 'count') { var left = Math.ceil((countEnd - now()) / 500); if (left <= 0) { phase = 'run'; panel.hidden = true; sound.go(); if (g.d === 'react') reaction(); } else if (left <= 3 && left !== g.last) { g.last = left; panel.textContent = ''; panel.appendChild(el('strong', 'ar-count', String(left))); sound.tick(); } }
      if (phase === 'run' && g.d !== 'react') {
        g.time += dt; RULES[g.d].tick(dt); if (phase !== 'run') return; bodies(dt); if (g.trial) track(now()); g.marks.forEach(function (m) { m.t += dt; }); g.marks = g.marks.filter(function (m) { return m.t < (m.long ? 3 : 9); }); g.fx.forEach(function (q) { q.t += dt; if (q.k === 'puff') { q.v = q.v.map(function (v) { return v * Math.exp(-dt * 3.5); }); q.s += dt * 0.35; } else if (q.k === 'chip' || q.k === 'brass') q.v[1] -= 9.8 * dt; if (q.k !== 'trace' && q.k !== 'flash') { q.p[0] += q.v[0] * dt; q.p[1] += q.v[1] * dt; q.p[2] += q.v[2] * dt; } }); g.fx = g.fx.filter(function (q) { return q.t < q.d; }); sound.place(g.eye, yaw, WALKS[g.d] ? roof() : 0);
        if (g.time >= g.secs && g.d !== 'feel') finish(); if (WALKS[g.d]) { if (!(g.tickPlan > now())) { g.tickPlan = now() + 33; drawPlan(); } if (!(g.tickHud > now())) { g.tickHud = now() + 90; heads(); } } else if (!(g.tickHud > now())) { g.tickHud = now() + 90; heads(); }
        // Slow pictures, or a fast screen that waits for the graphics card: fewer pixels, at most twice.
        if (frames.length === 120 && !g.eased && !o.quality) { var f = frames.slice().sort(function (a, b) { return a - b; }); if (scale > 0.6 && (f[60] > 21 || f[60] > f[12] * 1.7)) { scale *= 0.75; if (g.slow && paint.calm) paint.calm(); g.slow = true; resize(); frames = []; } else g.eased = true; }
      }
      if (paint && g && (g.d !== 'react' || phase !== 'run') && !dead) draw();
    }
    function heads() {
      if (FIGHTS[g.d]) { var W = g.war, s_ = Math.max(0, Math.ceil(W.left || 0)); hL.textContent = 'Round ' + W.round + ' of ' + W.rounds + (W.won ? ', ' + W.won + ' won' : ''); hT.textContent = (W.bomb ? 'Charge ' : '') + Math.floor(s_ / 60) + ':' + ('0' + s_ % 60).slice(-2); hT.dataset.hot = W.bomb ? 'true' : ''; hR.textContent = W.alive().length + ' left, ' + here(); hp.textContent = W.hp; ammo.textContent = g.reload !== null ? '…' : g.mag; hp.dataset.low = W.hp < 50 ? 'true' : ''; ammo.dataset.low = g.mag < 6 ? 'true' : ''; return; }
      if (WALKS[g.d]) { var n = here(), all = Lv.ROOMS.length; hL.textContent = g.d === 'tour' ? Object.keys(g.seen).length + ' of ' + all + ' seen' : g.d === 'find' ? g.times.length + 1 + ' of 8' : 'Round ' + Math.min(3, g.round) + ' of 3'; hT.textContent = g.d === 'tour' ? n : g.d === 'find' ? 'Go to ' + Lv.ROOMS[g.goal][0] : 'Take ' + g.site; hR.textContent = g.d === 'tour' ? Object.keys(g.told).length + ' of ' + Lv.POSTS.length + ' rings' : g.d === 'find' ? (g.time - g.since).toFixed(0) + ' s' : g.ents.length + ' left'; return; }
      if (g.d === 'feel') { var deg = yaw, cm = Math.abs(deg) / 360 * A.cm360(o.sens, o.dpi || 800); hL.textContent = Math.abs(deg).toFixed(1) + '°'; hT.textContent = cm.toFixed(1) + ' cm'; hR.textContent = 'speed ' + Math.round((o.scale || 1) * 100) + '%'; return; } var s = Math.max(0, Math.ceil(g.secs - g.time)), put = function (n, v) { if (n.textContent !== v) n.textContent = v; }; put(hT, Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2)); put(hL, g.d === 'grid' ? (g.time > 2 ? (g.hits / g.time).toFixed(1) + ' a second' : '') : 'Level ' + Math.round(g.stair.level)); put(hR, g.d === 'track' ? (g.all ? Math.round(g.on / g.all * 100) + '% on him' : '') : g.shots ? Math.round(g.hits / g.shots * 100) + '%' : ''); }
    function draw() {
      if (!g.posed) { g.posed = true; bodies(0); }
      var vf = A.vfov(aspect), y = yaw * RAD, p = pitch * RAD + (g.war ? kick * 0.004 : 0), sy = Math.sin(y), cy = Math.cos(y), sp = Math.sin(p), cp = Math.cos(p), R = new Float32Array([cy, 0, sy, -sy * sp, cp, cy * sp, -sy * cp, -sp, cy * cp]), t2 = Math.tan(vf / 2 * RAD), view = mul(lens(vf, aspect, 0.05, 170), look(g.eye, yaw, p / RAD)), line = Math.max(1.4, paint.px() / 700), lit = { glow: true }, X = axes(), here_ = function (x, z) { var dx = x - g.eye[0], dz = z - g.eye[2]; return dx * X.f[0] + dz * X.f[2] > -3; }, secs = now() / 1000 % 3600;
      var folk = []; g.ents.forEach(function (e) { if (e.k === 'bot' && e.pose && here_(e.x, e.z)) folk.push({ pose: e.pose, x: e.x, z: e.z, far: Math.hypot(e.x - g.eye[0], e.z - g.eye[2]), foe: e.friend ? FRIEND : foe, suit: e.friend ? BLUE : SUIT, edge: line, gone: 0 }); }); g.ghosts.forEach(function (q) { if (here_(q.s.x, q.s.z)) folk.push({ pose: q.pose, x: q.s.x, z: q.s.z, far: 30, foe: q.friend ? FRIEND : foe, suit: q.friend ? BLUE : SUIT, edge: 0, gone: q.gone }); });
      paint.begin(view, g.eye, theme.look, R, [t2 * aspect, t2], secs); paint.shadows(folk, g.solid ? null : g.boxes); paint.screen(); if (g.solid) paint.world(); else g.boxes.forEach(function (b) { paint.draw('cube', b.m, b.c, b.o); }); folk.forEach(paint.person); paint.sky();
      if (g.d === 'tour') Lv.POSTS.forEach(function (q, i) { var c = g.told[i] ? [0.75, 0.78, 0.82] : [1, 0.69, 0.13], u = 0.62 + 0.04 * Math.sin(now() / 260 + i); paint.soft(true); paint.flat(4, [q.x, q.y + 0.03, q.z], [u, 0, 0], [0, 0, u], c, 0.85); paint.soft(false); if (!g.told[i]) paint.draw('cube', place(q.x, q.y + 1.5, q.z, 0.05, 3, 0.05), c, { a: 0.4, glow: true }); }); if (g.strip) paint.draw('cube', place(g.strip[0], 1.7, g.strip[1], 0.07, 3.4, 0.05), foe, lit);
      if (g.d === 'peek' && g.foe && !g.foe.seen) { var s = g.want, c = [0.98, 0.78, 0.2]; paint.draw('cube', place(s * 0.62, 1.5, -1.53, 0.5, 0.09, 0.02), c, lit); paint.draw('cube', place(s * 0.78, 1.585, -1.53, 0.3, 0.09, 0.02, 0, -s * 0.75), c, lit); paint.draw('cube', place(s * 0.78, 1.415, -1.53, 0.3, 0.09, 0.02, 0, s * 0.75), c, lit); }
      if (g.war && g.war.bomb) { var b = g.war.bomb, on = b.beep < 0.12 || b.beep > (b.left > 25 ? 0.88 : 0.4); paint.draw('cube', place(b.x, 0.1, b.z, 0.42, 0.2, 0.26, 0.6), [0.5, 0.52, 0.55], { kind: 7 }); paint.draw('cube', place(b.x, 0.22, b.z, 0.3, 0.05, 0.16, 0.6), [0.22, 0.23, 0.25], { kind: 7 }); paint.draw('ball', place(b.x, 0.28, b.z, 0.04, 0.05, 0.04), on ? [1, 0.25, 0.15] : [0.25, 0.05, 0.04], lit); }
      g.ents.forEach(function (e) {
        var c = e.friend ? FRIEND : foe; if (e.k === 'orb') { paint.draw('ball', place(e.x, e.y, e.z, e.r, e.r, e.r), [c[0] * 0.35, c[1] * 0.35, c[2] * 0.35], { glow: true, grow: line * 1.2 }); paint.draw('ball', place(e.x, e.y, e.z, e.r, e.r, e.r), c, lit); return; }
        if (e.zone) { var n = Math.hypot(g.eye[0] - e.x, g.eye[2] - e.z); paint.draw('ball', place(e.x + (g.eye[0] - e.x) / n * 0.62, chest(e), e.z + (g.eye[2] - e.z) / n * 0.62, e.zone, e.zone, 0.02, Math.atan2(g.eye[0] - e.x, g.eye[2] - e.z)), e.lit ? [0.2, 0.85, 0.45] : c, { a: 0.72, glow: true }); }
      });
      paint.soft(true); var far = function (v, k) { return [v[0] * k, v[1] * k, v[2] * k]; };
      g.marks.forEach(function (m) { if (m.long) { paint.flat(4, [m.p[0] - X.f[0] * 0.02, m.p[1], m.p[2] - X.f[2] * 0.02], far(X.r, m.s), far(X.u, m.s), m.ok ? [0.15, 0.85, 0.35] : [1, 0.35, 0.2], clamp(3 - m.t, 0, 0.95)); return; } var n = m.n, u = Math.abs(n[1]) > 0.5 ? [1, 0, 0] : [n[2], 0, -n[0]], v = Math.abs(n[1]) > 0.5 ? [0, 0, 1] : [0, 1, 0], q = [m.p[0] + n[0] * 0.006, m.p[1] + n[1] * 0.006, m.p[2] + n[2] * 0.006]; paint.flat(2, q, far(u, 0.045), far(v, 0.045), [1, 1, 1], clamp(9 - m.t, 0, 1), m.q); });
      g.fx.forEach(function (q) { var k = q.t / q.d; if (q.k === 'puff') paint.flat(0, q.p, far(X.r, q.s), far(X.u, q.s), q.c, 0.5 * (1 - k) * (1 - k), q.q); else if (q.k === 'flash') paint.flat(3, q.p, far(X.r, q.s), far(X.u, q.s), q.c, 1 - k, q.q); else if (q.k === 'chip' || q.k === 'brass') { var l = Math.hypot(q.v[0], q.v[1], q.v[2]) || 1; paint.flat(1, q.p, [q.v[0] / l * q.s * 2, q.v[1] / l * q.s * 2, q.v[2] / l * q.s * 2], far(X.r, q.s * 0.7), q.c, 1 - k * 0.5); } else { var a0 = k * q.l, len = Math.min(q.l - a0, 9) / 2, m = a0 + len, c2 = [q.p[0] + q.v[0] * m, q.p[1] + q.v[1] * m, q.p[2] + q.v[2] * m], w = [c2[0] - g.eye[0], c2[1] - g.eye[1], c2[2] - g.eye[2]], e = [q.v[1] * w[2] - q.v[2] * w[1], q.v[2] * w[0] - q.v[0] * w[2], q.v[0] * w[1] - q.v[1] * w[0]], z = Math.hypot(e[0], e[1], e[2]) || 1, th = 0.008 + Math.hypot(w[0], w[1], w[2]) * 0.0011; paint.flat(1, c2, far(q.v, len), [e[0] / z * th, e[1] / z * th, e[2] / z * th], q.c, 0.55 * (1 - k)); } });
      paint.soft(false);
      if (hand && !(g.war && g.war.hp <= 0)) { if (now() > sunAt) { sunAt = now() + 120; var d = root.Scene.LOOKS[theme.look].d; sunny = g.solid ? !roof() && Lv.clear(g.solid, g.eye, [g.eye[0] + d[0] * 14, g.eye[1] + d[1] * 14, g.eye[2] + d[2] * 14]) : !g.boxes.some(function (b) { return rayBox(g.eye, d, b) !== null; }); }
        var l = paint.hands(g.eye[0], g.eye[2], 0.016, sunny), into = function (v) { return [R[0] * v[0] + R[1] * v[1] + R[2] * v[2], R[3] * v[0] + R[4] * v[1] + R[5] * v[2], R[6] * v[0] + R[7] * v[1] + R[8] * v[2]]; }, moving = clamp(Math.abs(g.vx || 0) / 4, 0, 1); g.stepping = lerp(g.stepping || 0, g.fly ? 0 : g.d === 'place' ? 0.5 : moving, 0.12);
        hand.draw({ skin: o.skin || 'graphite', aspect: aspect, t: secs, kick: kick, roll: roll, flash: flash, seed: seed, sway: [swayX, swayY], bob: WALKS[g.d] ? g.step * 1.85 : g.d === 'place' ? -g.eye[2] * 2.2 : g.eye[0] * 2.6, walk: g.stepping, look: lookAt, reload: g.reload, dip: Math.sin((g.dip || 0) * Math.PI), low: g.low || 0, light: { amb: l.amb, low: l.low, sun: l.sun, c: l.c, t: l.t, h: l.h, grade: l.grade, d: into(l.d), up: into([0, 1, 0]) } }); }
    }

    // ----- mouse, keys, lock -----
    function onMove(e) { if (!locked || phase !== 'run' && phase !== 'count' || now() - lockAt < 60) return; var mx = e.movementX || 0, my = e.movementY || 0; if (Math.abs(mx) > 1800 || Math.abs(my) > 1800) return; var k = o.sens * A.YAW * (o.scale || 1); yaw += mx * k; pitch = clamp(pitch - my * k, -89, 89); swayX = clamp(swayX - mx * k * 0.045, -1, 1); swayY = clamp(swayY + my * k * 0.045, -1, 1); if (g && g.trial) track(Math.min(now(), e.timeStamp > 1 ? e.timeStamp : now())); }
    // "mousedown", not "pointerdown": with the right button held, a left click sends no "pointerdown". A finger sends "pointerdown" first.
    function onDown(e) {
      if (dead) return; if (e.type === 'pointerdown') { if (e.pointerType === 'mouse') return; touched = now(); } else if (now() - touched < 900) return; if (e.button > 2) { e.preventDefault(); return; }
      if (g && g.tap && phase === 'run') { g.tap(e); return; } if (e.button !== 0) return; if (phase === 'run') { down = true; if (g.d !== 'burst') trigger(); return; }
      if (!locked || e.target.closest('button')) return; if (phase === 'done' && now() > g.doneAt + 700) next(); else if (phase === 'ready' && now() > readyAt + 500) begin();
    }
    function onUp(e) { if (e.button > 2) e.preventDefault(); if (e.button === 0) down = false; }
    function onKey(e) {
      if (dead) return; var on = e.type === 'keydown', c = e.code, busy = phase === 'run' || phase === 'count'; e.stopPropagation(); if (c === 'KeyA' || c === 'ArrowLeft') keys.left = on; else if (c === 'KeyD' || c === 'ArrowRight') keys.right = on; else if (c === 'KeyW' || c === 'ArrowUp') keys.up = on; else if (c === 'KeyS' || c === 'ArrowDown') keys.down = on; else if (c === 'ShiftLeft' || c === 'ShiftRight') keys.slow = on; else if (c === 'KeyC' || c === 'ControlLeft' && ctrl && document.fullscreenElement) keys.low = on; else if (c === 'Space') { if (!e.repeat) keys.jump = on; } else if (c === 'KeyE' || c === 'KeyF' || c === 'Digit4') keys.use = on; if (busy && !/^F\d|^Meta/.test(e.key)) e.preventDefault(); if (!on || e.repeat) return;
      if (c === 'KeyY' && busy) { lookOn = !lookOn; return; } if (c === 'KeyM' && busy && g && WALKS[g.d]) { plan.dataset.big = plan.dataset.big ? '' : 'true'; plan.width = 1; return; }
      if (g && g.d === 'feel' && busy) { if (c === 'ArrowUp' || c === 'ArrowDown') { o.scale = Math.round(clamp((o.scale || 1) * (c === 'ArrowUp' ? 1.01 : 1 / 1.01), 0.4, 2.5) * 1000) / 1000; heads(); say(c === 'ArrowUp' ? 'Faster' : 'Slower'); return; } if (c === 'Space') { yaw = 0; pitch = 0; heads(); return; } }
      if (c === 'Escape') { e.preventDefault(); if (busy) { if (g.d === 'feel') close(); else pause(); } else if (locked) document.exitPointerLock(); else close(); }
      else if (c === 'KeyR' && busy && g && FIGHTS[g.d]) { if (phase === 'run') reload(); }
      else if (c === 'KeyR' && phase !== 'ready' && phase !== 'broken') { e.preventDefault(); make(g.item); lock(go); }
      else if ((c === 'Space' || c === 'Enter') && (phase === 'done' || phase === 'ready') && (locked || !(document.activeElement && document.activeElement.closest('.ar-panel button')))) { e.preventDefault(); if (phase === 'done') next(); else begin(); }
    }
    // The browser may refuse the mouse for a second after Esc: it is asked again, then he is asked for one more click.
    function lock(then, tries) {
      if (only || g && g.d === 'react' && !can().mouse) { then(); return; } if (document.pointerLockElement === a) { locked = true; then(); return; }
      var done = false, ok = function () { if (!done && document.pointerLockElement === a) { done = true; locked = true; lockAt = now(); then(); } }, again = function () { if (dead || done) return; if ((tries || 0) < 4) setTimeout(function () { lock(then, (tries || 0) + 1); }, 420); else { phase = 'ready'; panel.hidden = false; panel.className = 'ar-panel'; panel.textContent = ''; var acts = el('div', 'actions'); acts.appendChild(btn('Continue', 'btn-primary', function () { lock(then, 0); })); panel.append(el('h2', null, 'Click to take the mouse'), el('p', null, 'The browser asks for one more click.'), acts); } };
      a.addEventListener('aim-lock', ok, { once: true }); try { var p = a.requestPointerLock({ unadjustedMovement: true }); if (p && p.then) p.then(function () { raw = !/Firefox/.test(navigator.userAgent); setTimeout(ok, 0); }, function (e) { if (e && e.name === 'NotSupportedError') { raw = false; var q = a.requestPointerLock(); if (q && q.catch) q.catch(again); } else again(); }); } catch (e) { again(); }
    }
    // Going full screen can drop the mouse: it is taken back at once.
    function onLock() { if (document.pointerLockElement === a) { locked = true; lockAt = now(); delete a.dataset.free; a.dispatchEvent(new Event('aim-lock')); return; } locked = false; down = false; keys = {}; if (dead) return; if (phase === 'count' && now() - fullAt < 2500) { lock(go); return; } if (phase === 'run' || phase === 'count') pause(); a.dataset.free = 'true'; }
    function hidden() { if (document.hidden && (phase === 'run' || phase === 'count')) pause(); }

    // ----- screens between the runs -----
    function go(ms) { panel.textContent = ''; panel.hidden = false; panel.className = 'ar-panel ar-bare'; hud.dataset.on = 'true'; frames = []; phase = 'count'; countEnd = now() + (ms > 0 ? ms : 1500); g.last = 0; heads(); }
    // In place of the buttons while the mouse is held: what each key does.
    function chips(l) { var c = el('div', 'ar-chips'); l.forEach(function (x) { var s = el('span'); s.append(el('kbd', null, x[0]), x[1]); c.appendChild(s); }); return c; }
    // Full screen first, then the mouse: in the other order the browser lets go of it on the way.
    function begin() {
      sound.ready(); if (loading) { wanted = true; var w = panel.querySelector('.btn-primary'); if (w) { w.textContent = 'Loading the arena…'; w.disabled = true; } return; } if (fullAsked || only || !a.requestFullscreen) { lock(go); return; } fullAsked = true; fullAt = now(); var then = function () { if (!dead) { resize(); lock(go); } };
      a.requestFullscreen({ navigationUI: 'hide' }).then(function () { if (navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock(['Escape', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyM', 'KeyY', 'KeyC', 'KeyE', 'KeyR', 'Space', 'ShiftLeft', 'ControlLeft']).then(function () { ctrl = true; }, function () {}); setTimeout(then, 120); }, then);
    }
    // What the drill asks. Shown before the first one, and before any drill he has never played.
    function ready() {
      if (o.list[at].d === 'feel') { phase = 'ready'; readyAt = now(); make(o.list[at]); delete hud.dataset.on; panel.hidden = false; panel.className = 'ar-panel'; panel.textContent = ''; var q = A.cm360(o.sens, o.dpi || 800) / 4, b = el('div', 'actions'); b.append(btn('Start', 'btn-primary', begin), btn('Close', '', close)); panel.append(el('h2', null, 'Feel your sensitivity'), el('p', null, 'A tall line stands every 90 degrees, a short one every 15. In the game, ' + q.toFixed(1) + ' cm of mouse turn you exactly 90 degrees. Slide that far and see if you land on the next tall line.'), el('p', 'ar-cue', 'Not on the line? Arrow up is faster, arrow down is slower, one percent at a time. It is kept.'), b, chips([['Click', 'Start'], ['Space', 'Back to zero'], ['↑ ↓', 'Adjust'], ['Esc', 'Done']])); return; }
      phase = 'ready'; readyAt = now(); if (!g || g.item !== o.list[at] || g.time) make(o.list[at]); delete hud.dataset.on; panel.hidden = false; panel.className = 'ar-panel'; panel.textContent = ''; var D = g.D, n = o.list.length, acts = el('div', 'actions');
      panel.append(el('div', 'ar-step', (n > 1 ? (at + 1) + ' of ' + n + ', ' : '') + (A.SKILLS[D.skill] || [''])[0].toLowerCase()), el('h2', null, D.name), el('p', null, only && !can().mouse ? D.what.replace('Click', 'Tap') : D.what), el('p', 'ar-cue', D.cue)); if (g.item.why && n > 1 && o.kind === 'day') panel.appendChild(el('p', 'ar-why', g.item.why));
      if (FIGHTS[g.d]) panel.appendChild(levels());
      acts.append(btn('Start', 'btn-primary', begin), btn(at ? 'Stop here' : 'Close', '', close)); panel.appendChild(acts); if (!only) panel.append(chips([['Click', 'Start'], ['Esc', 'Stop']].concat(WALKS[g.d] ? [['W A S D', 'Move'], ['Shift', 'Quietly'], ['C', 'Crouch'], ['Space', 'Jump']].concat(FIGHTS[g.d] ? [['R', 'Reload'], ['E', 'Defuse']] : []).concat([['M', 'Bigger plan']]) : g.d === 'peek' ? [['A D', 'Move']] : [])), el('p', 'ar-keys', FIGHTS[g.d] ? 'Esc to pause, R to reload, hold E to defuse. Shift walks without a sound, C crouches, Space jumps, M makes the plan bigger' : 'Esc to pause, R to start over, Y to look at your rifle' + (g.d === 'peek' ? ', A and D to move' : WALKS[g.d] ? '. W A S D to walk, Shift to walk quietly, C to crouch, Space to jump, M for a bigger plan' : ''))); if (!locked) acts.firstChild.focus({ preventScroll: true });
    }
    // How good the enemies are. Changing it deals the round again.
    function levels() { var w = el('div', 'ar-lv'), say_ = el('p', 'ar-why', root.Fight.LEVELS[tough].what), r = el('div', 'seg'); r.setAttribute('role', 'group'); r.setAttribute('aria-label', 'Enemies'); root.Fight.LEVELS.forEach(function (l, i) { var b = btn(l.name, '', function () { tough = i; r.querySelectorAll('button').forEach(function (x, j) { x.setAttribute('aria-pressed', String(j === i)); }); say_.textContent = l.what; if (o.onTough) o.onTough(i); make(g.item); }); b.className = ''; b.setAttribute('aria-pressed', String(i === tough)); r.appendChild(b); }); w.append(r, say_); return w; }
    function pause() { if (g && g.stopReact) g.stopReact(); phase = 'pause'; down = false; sound.stop(); if (g.reload) g.reload = null; use.hidden = true; note.textContent = ''; ring.hidden = true; if (document.pointerLockElement === a) document.exitPointerLock(); g.trial = null; panel.hidden = false; panel.className = 'ar-panel'; panel.textContent = ''; var acts = el('div', 'actions'); acts.append(btn('Start this one over', 'btn-primary', function () { make(g.item); lock(go); }), btn('Stop here', '', close)); if (at + 1 < o.list.length) acts.insertBefore(btn('Skip it', '', function () { at++; make(o.list[at]); if (g.was === null) ready(); else lock(go); }), acts.lastChild); if (WALKS[g.d]) { acts.textContent = ''; acts.append(btn('Keep walking', 'btn-primary', function () { lock(go); }), btn('Start over', '', function () { make(g.item); lock(go); }), btn('Stop here', '', function () { if (g.d === 'tour') finish(); else close(); })); if (FIGHTS[g.d]) acts.firstChild.textContent = 'Keep playing'; } panel.append(el('h2', null, 'Paused'), el('p', null, g.D.name + '. ' + g.D.cue), acts); }
    function finish() {
      if (WALKS[g.d]) { ended(); return; }
      phase = 'done'; g.doneAt = now(); down = false; ring.hidden = true; sound.end(); delete hud.dataset.on; if (g.trial) g.trial = null; var d = g.d, r = { d: d, t: Math.floor(Date.now() / 6e4) }, dg = A.digest(g.tries), avg = function (l) { return Math.round(A.mean(l) * 10) / 10; };
      if (d === 'grid') { var acc = g.shots ? g.hits / g.shots * 100 : 0; r.v = A.gridLevel(g.hits / g.secs, acc); r.n = g.hits; r.h = Math.round(acc); r.q = Math.round(g.hits / g.secs * 100) / 100; } else if (d === 'react') { r.r = Math.round(A.median(g.times)); r.v = A.reactLevel(r.r); r.n = g.times.length; } else { r.v = A.fit(g.stair.list, g.was); Object.assign(r, dg); }
      if (g.extra.p.length > 4) r.p = avg(g.extra.p); if (g.extra.g.length > 60) r.g = Math.round(A.mean(g.extra.g) * 100) / 100; if (g.extra.k.length > 2) { r.k = avg(g.extra.k); r.a = Math.round(A.mean(g.extra.share) * 100); } if (d === 'track') { r.a = Math.round(g.on / Math.max(0.1, g.all) * 100); delete r.h; } if (d === 'burst') delete r.h; if (o.kind === 'first' || o.kind === 'check') r.b = 1; if (o.kind === 'warmup') r.c = 1; if (d === 'hold') { var q = g.tries.filter(function (x) { return x.hit; }).map(function (x) { return x.ms; }); if (q.length > 3) r.r = Math.round(A.median(q)); }
      var info = r.v == null ? {} : o.onRun(r) || {}; if (r.v != null) runs.push(r); if (o.kind === 'warmup' && at + 1 < o.list.length) { at++; make(o.list[at]); if (g.was === null) ready(); else { go(2000); banner(); } return; } result(r, info);
    }
    // The end of a walk: what he saw, how fast he found his way, how he took the corners.
    function ended() {
      stat.hidden = use.hidden = true; phase = 'done'; g.doneAt = now(); down = false; tell.hidden = true; delete hud.dataset.on; sound.end(); if (document.pointerLockElement === a) document.exitPointerLock(); var d = g.d, w = { d: d, t: Math.floor(Date.now() / 6e4) }, f = el('div', 'ar-facts'), fact = function (v, t) { var x = el('div'); x.append(el('strong', null, v), el('span', null, t)); f.appendChild(x); }, title = '', line = '';
      if (d === 'tour') { w.seen = Object.keys(g.seen).map(Number); w.told = Object.keys(g.told).map(Number); title = w.seen.length === Lv.ROOMS.length && w.told.length === Lv.POSTS.length ? 'You have seen it all' : 'Good walk'; fact(w.seen.length + ' of ' + Lv.ROOMS.length, 'places seen'); fact(w.told.length + ' of ' + Lv.POSTS.length, 'rings read'); line = w.told.length < Lv.POSTS.length ? 'The orange rings you have left explain where to stand.' : 'Now try “Find the place”, without the names.'; }
      else if (d === 'find') { var l = g.times.map(function (x) { return x[1]; }), slow = g.times.slice().sort(function (x, y) { return y[1] - x[1]; })[0]; w.s = Math.round(A.mean(l) * 10) / 10; title = 'Eight places found'; fact(w.s.toFixed(1) + ' s', 'on average'); fact(Math.min.apply(null, l).toFixed(1) + ' s', 'your fastest'); line = 'The longest was ' + slow[0] + ', ' + slow[1].toFixed(1) + ' s.'; }
      else {
        var W = g.war, S = W.stats, L2 = root.Fight.LEVELS[tough], pct = function (x, n) { return n ? Math.round(x / n * 100) : 0; }; w.lv = tough; w.w = W.won; w.n = W.rounds; w.k = S.k; w.x = S.d; w.ac = pct(S.hit, S.shots); w.hs = pct(S.head, S.hit); w.p = S.place.length ? Math.round(A.mean(S.place) * 10) / 10 : null; w.f = S.first.length ? Math.round(A.median(S.first)) : null; w.mv = pct(S.move, S.shots); w.un = S.blind; title = W.won === W.rounds ? 'All ' + W.rounds + ' rounds' : W.won + ' of ' + W.rounds + ' rounds won'; fact(S.k + ' / ' + S.d, 'down / died'); fact(w.hs + '%', 'of your hits to the head'); fact(w.ac + '%', 'of bullets on target'); if (w.p !== null) fact(w.p + '°', 'from him when he appears'); if (w.f !== null) fact(w.f + ' ms', 'to your first bullet');
        line = A.fightWord(w, L2.name, tough < 4 ? root.Fight.LEVELS[tough + 1].name : '');
      }
      var was = o.onWalk ? o.onWalk(w) : null; panel.hidden = false; panel.className = 'ar-panel ar-result'; var acts = el('div', 'actions'), last = btn('Finish', 'btn-primary', close); acts.append(last, btn('Again', '', function () { make(g.item); lock(go); })); panel.textContent = ''; panel.append(el('div', 'ar-step', Lv.NAME + ', ' + g.D.name.toLowerCase()), el('h2', null, title), f); if (was) panel.appendChild(el('p', 'ar-best', was)); panel.append(el('p', 'ar-tip', line), acts); last.focus({ preventScroll: true });
    }
    function banner() { var D = g.D; panel.className = 'ar-panel ar-bare'; say(''); note.textContent = D.name + '. ' + D.cue; note.dataset.on = 'true'; noteEnd = now() + 3200; }
    function result(r, info) {
      panel.hidden = false; panel.className = 'ar-panel ar-result'; panel.textContent = ''; var more = at + 1 < o.list.length, D = g.D; panel.append(el('div', 'ar-step', D.name)); if (r.v == null) { panel.append(el('h2', null, 'Too short to measure'), el('p', null, 'A few more tries are needed.')); }
      else { var big = el('div', 'ar-big'), up = info.was == null ? null : Math.round(r.v) - Math.round(info.was); big.append(el('strong', null, String(Math.round(r.v))), el('span', null, 'level' + (up === null ? ', your first' : up > 0 ? ', ' + up + ' above your usual' : up < 0 ? ', ' + Math.abs(up) + ' under your usual' : ', your usual'))); panel.appendChild(big); if (info.best) panel.appendChild(el('p', 'ar-best', 'Your best so far')); var f = el('div', 'ar-facts'), fact = function (v, t) { var x = el('div'); x.append(el('strong', null, v), el('span', null, t)); f.appendChild(x); };
        if (r.q != null) fact(r.q.toFixed(2), 'hits a second'); if (r.r != null) fact(r.r + ' ms', r.d === 'hold' ? 'to the head' : r.d === 'react' ? 'reaction' : 'before you move'); if (r.d === 'track') fact(r.a + '%', 'of the time on him'); else if (r.d === 'burst') fact(r.a + '%', 'of bullets on target'); else if (r.h != null) fact(r.h + '%', r.d === 'grid' ? 'accuracy' : 'heads on the first bullet'); if (r.z != null && r.d !== 'hold') fact(r.z + ' ms', 'to the shot'); if (r.p != null) fact(r.p + '°', 'from the head when he appears'); if (r.o != null) fact(r.o + '% / ' + r.u + '%', 'too far / too short'); if (r.g != null) fact(Math.abs(r.g) + '°', r.g > 0 ? 'behind him' : 'ahead of him'); if (r.k != null) fact((r.k > 0 ? '+' : '') + r.k + '°', 'height of your bursts'); panel.appendChild(f); var map = missMap(g.tries); if (map) panel.appendChild(map); var c = A.coach([r]); if (c) { var t = el('div', 'ar-tip'); t.append(el('strong', null, c.title), el('p', null, c.text + ' ' + c.fix)); panel.appendChild(t); } else panel.appendChild(el('p', 'ar-tip', r.d === 'react' ? 'Under 200 ms is excellent. Sleep and a high refresh rate help more than training.' : r.d === 'grid' ? (r.h < 85 ? 'Too many misses. Slow down until nine out of ten hit, then speed up.' : r.h > 95 ? 'You hit almost everything: you can go faster.' : 'Good balance. Push the speed a little, keep the accuracy.') : up !== null && up < -3 ? 'No clear fault. Same thing again, calmer.' : 'Clean run. The next one starts a little harder.')); }
      var line = o.line && o.line(runs.length); if (line) panel.appendChild(el('p', 'ar-line', line));
      if (!raw) panel.appendChild(el('p', 'ar-warn', 'This browser mixes in the mouse acceleration of Windows. Use Chrome or Edge, or turn off “Enhance pointer precision”.')); var fps = frames.length > 60 ? 1000 / A.median(frames) : 0; if (fps && fps < 55) panel.appendChild(el('p', 'ar-warn', 'The picture ran at ' + Math.round(fps) + ' images a second. Close other tabs, or pick “Fast” in the settings of this page.'));
      var acts = el('div', 'actions'), n = btn(more ? 'Next: ' + A.DRILLS[o.list[at + 1].d].name : 'Finish', 'btn-primary', next); acts.append(n, btn('Again', '', function () { make(g.item); lock(go); })); if (more) acts.appendChild(btn('Stop here', '', close)); panel.appendChild(acts); panel.appendChild(chips([['Click', more ? 'Next: ' + A.DRILLS[o.list[at + 1].d].name : 'Finish'], ['R', 'Again'], ['Esc', 'Stop']])); if (!locked) n.focus({ preventScroll: true });
    }
    // Where the bullets went, seen from the head: bias shows at a glance.
    function missMap(l) { var s = l.filter(function (t) { return t.err; }).slice(-70); if (s.length < 6) return null; var NS = 'http://www.w3.org/2000/svg', v = document.createElementNS(NS, 'svg'), add = function (t, a) { var n = document.createElementNS(NS, t); Object.keys(a).forEach(function (k) { n.setAttribute(k, a[k]); }); v.appendChild(n); }; v.setAttribute('viewBox', '-60 -44 120 88'); v.setAttribute('class', 'ar-map'); v.setAttribute('role', 'img'); v.setAttribute('aria-label', 'Where your bullets went around the head'); add('path', { d: 'M-60 0H60M0 -44V44', class: 'ax' }); add('circle', { r: 13, class: 'hd' }); s.forEach(function (t) { add('circle', { cx: clamp(t.err[0] * 13, -57, 57).toFixed(1), cy: clamp(-t.err[1] * 13, -41, 41).toFixed(1), r: 2.1, class: t.hit ? 'ok' : 'ko' }); }); return v; }
    function next() { if (at + 1 >= o.list.length) { close(); return; } at++; make(o.list[at]); if (g.was === null) { ready(); return; } lock(function () { go(2600); banner(); }); }
    function close() { if (dead) return; dead = true; cancelAnimationFrame(raf); if (g && g.stopReact) g.stopReact(); L_.forEach(function (x) { x[0].removeEventListener(x[1], x[2], x[3]); }); if (document.pointerLockElement === a) document.exitPointerLock(); if (navigator.keyboard && navigator.keyboard.unlock) navigator.keyboard.unlock(); if (document.fullscreenElement) document.exitFullscreen().catch(function () {}); clearTimeout(g && g.heal); sound.close(); if (o.onScale && o.list[at] && o.list[at].d === 'feel') o.onScale(o.scale || 1); if (paint) paint.end(); under.forEach(function (n) { n.inert = false; }); a.remove(); document.documentElement.classList.remove('in-arena'); cur = null; if (o.onClose) o.onClose(runs); }
    var L_ = [[document, 'pointerlockchange', onLock], [document, 'mousemove', onMove], [a, 'pointerdown', onDown], [a, 'mousedown', onDown], [document, 'mouseup', onUp], [a, 'wheel', function (e) { if (phase === 'run' || phase === 'count') e.preventDefault(); }, { passive: false }], [document, 'keydown', onKey, true], [document, 'keyup', onKey, true], [document, 'visibilitychange', hidden], [root, 'resize', resize], [a, 'contextmenu', function (e) { e.preventDefault(); }]]; L_.forEach(function (x) { x[0].addEventListener(x[1], x[2], x[3]); });
    cur = { close: close, state: function () { return { phase: phase, g: g, yaw: yaw, pitch: pitch, locked: locked, runs: runs, at: at }; }, angles: angles, headOf: headOf, node: a, tough: function () { return tough; } }; wash.hidden = true; resize(); if (only || can().gl) { ready(); raf = requestAnimationFrame(frame); } load(); return cur;
  }

  // Slide the mouse over a known length: how many counts does the browser give? Farthest point reached, so that a small move back at the end changes nothing.
  // done(counts, raw): raw is false when Windows' acceleration is mixed in; null when the mouse could not be taken.
  function slide(box, done) {
    var sum = 0, far = 0, on = false, held = false, raw = true, end = function () { if (!on) return; on = false; document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', end); var ok = held; held = false; if (document.pointerLockElement === box) document.exitPointerLock(); done(ok ? far : null, raw); },
      // Before the mouse is taken, the edge of the screen would stop it: nothing is counted.
      move = function (e) { if (document.pointerLockElement !== box) return; held = true; sum += e.movementX || 0; far = Math.max(far, Math.abs(sum)); box.dataset.n = Math.round(far); };
    box.addEventListener('mousedown', function (e) { if (e.button !== 0 || on) return; e.preventDefault(); sum = far = 0; raw = true; on = true; held = false; document.addEventListener('mousemove', move); document.addEventListener('mouseup', end); try { var p = box.requestPointerLock({ unadjustedMovement: true }); if (p && p.catch) p.catch(function (x) { if (x && x.name === 'NotSupportedError') { raw = false; var q = box.requestPointerLock(); if (q && q.catch) q.catch(function () {}); } }); } catch (x) {} });
  }
  root.Aim = { start: start, can: can, slide: slide, now: function () { return cur; }, geo: { cube: cube, bar: bar, place: place, mul: mul, lens: lens, look: look, ahead: ahead, rayBall: rayBall, rayBar: rayBar, rayBox: rayBox } };
})(typeof self !== 'undefined' ? self : this);
