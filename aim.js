// The arena of the Aim section: a small 3D engine (WebGL 2), raw mouse input, eleven drills. No picture, map, character or sound of the game is used: everything is drawn and synthesized here.
// Needs aimcore.js, rifle.js and level.js. Used by index.html: Aim.start({ list, sens, … }).
(function (root) {
  'use strict';
  var A = root.AimCore, Lv = root.Level, WALKS = { tour: 1, find: 1, clear: 1 }, RAD = Math.PI / 180, EYE = 1.64, HEAD = A.HEAD, clamp = A.clamp, lerp = A.lerp, rnd = Math.random, now = function () { return performance.now(); };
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
  function block(x, y, z, w, h, d) { var c = cube(); for (var i = 0; i < c.v.length; i += 6) { c.v[i] = c.v[i] * w + x; c.v[i + 1] = c.v[i + 1] * h + y; c.v[i + 2] = c.v[i + 2] * d + z; } return c; }
  function join(l) { var v = [], ix = []; l.forEach(function (m) { var n = v.length / 6; m.ix.forEach(function (i) { ix.push(i + n); }); v = v.concat(m.v); }); return { v: v, ix: ix }; }
  // The training figure, facing +z: 1.77 m tall, its head at the height of the eyes, as in the game.
  function figure() {
    return { body: join([bar([0, 1.0, 0], [0, 1.36, 0], 0.155), bar([-0.15, 1.42, 0], [0.15, 1.42, 0], 0.085), bar([0, 1.44, 0], [0, 1.56, 0], 0.055), bar([0, 0.88, 0], [0, 0.96, 0], 0.145), bar([-0.095, 0.5, 0.02], [-0.085, 0.86, 0], 0.085), bar([0.1, 0.5, -0.02], [0.085, 0.86, 0], 0.085), bar([-0.12, 0.08, 0.04], [-0.095, 0.5, 0.02], 0.062), bar([0.125, 0.08, -0.05], [0.1, 0.5, -0.02], 0.062), bar([-0.12, 0.05, 0.02], [-0.13, 0.05, 0.14], 0.05), bar([0.125, 0.05, -0.07], [0.14, 0.05, 0.05], 0.05), bar([-0.215, 1.4, 0], [-0.25, 1.17, 0.1], 0.056), bar([-0.25, 1.17, 0.1], [-0.02, 1.2, 0.34], 0.045), bar([0.215, 1.4, 0], [0.25, 1.17, 0.04], 0.056), bar([0.25, 1.17, 0.04], [0.05, 1.19, 0.18], 0.045)]), vest: join([block(0, 1.2, 0, 0.35, 0.36, 0.33), block(-0.09, 1.06, 0.16, 0.12, 0.1, 0.06), block(0.09, 1.06, 0.16, 0.12, 0.1, 0.06)]), gun: join([block(0.03, 1.24, 0.3, 0.05, 0.085, 0.42), block(0.03, 1.26, 0.6, 0.025, 0.03, 0.22), block(0.03, 1.15, 0.3, 0.035, 0.13, 0.05), block(0.03, 1.32, 0.24, 0.03, 0.05, 0.1)]) };
  }
  var LIMBS = [[[0, 0.86, 0], [0, 1.42, 0], 0.19], [[-0.1, 0.08, 0], [-0.1, 0.86, 0], 0.09], [[0.1, 0.08, 0], [0.1, 0.86, 0], 0.09]];

  // ---------- rays ----------
  function rayBall(o, d, c, r) { var x = c[0] - o[0], y = c[1] - o[1], z = c[2] - o[2], b = x * d[0] + y * d[1] + z * d[2], q = x * x + y * y + z * z - b * b; return b > 0 && q <= r * r ? b - Math.sqrt(r * r - q) : null; }
  function rayBar(o, d, a, b, r) { // Closest approach of the ray and the segment.
    var u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [o[0] - a[0], o[1] - a[1], o[2] - a[2]], uu = u[0] * u[0] + u[1] * u[1] + u[2] * u[2], ud = u[0] * d[0] + u[1] * d[1] + u[2] * d[2], uw = u[0] * w[0] + u[1] * w[1] + u[2] * w[2], dw = d[0] * w[0] + d[1] * w[1] + d[2] * w[2], den = uu - ud * ud, s = clamp(den > 1e-9 ? (uw - ud * dw) / den : 0, 0, 1);
    return rayBall(o, d, [a[0] + u[0] * s, a[1] + u[1] * s, a[2] + u[2] * s], r);
  }
  function rayBox(o, d, b) { var lo = 0, hi = 1e9; for (var k = 0; k < 3; k++) { if (Math.abs(d[k]) < 1e-9) { if (o[k] < b[k] || o[k] > b[k + 3]) return null; continue; } var p = (b[k] - o[k]) / d[k], q = (b[k + 3] - o[k]) / d[k]; lo = Math.max(lo, Math.min(p, q)); hi = Math.min(hi, Math.max(p, q)); } return hi >= lo && lo > 0 ? lo : null; }

  // ---------- drawing ----------
  var VS = '#version 300 es\nlayout(location=0) in vec3 p;layout(location=1) in vec3 n;uniform mat4 V,M;uniform float grow;uniform vec2 view;uniform vec3 eye;out vec3 W,N;void main(){vec4 w=M*vec4(p,1.);W=w.xyz;N=mat3(M)*n;vec4 c=V*w;if(grow>0.){vec2 e=(V*vec4(normalize(N),0.)).xy*view;c.xy+=normalize(e+1e-6)*grow*2./view*c.w;vec4 b=V*vec4(W+normalize(W-eye)*.55,1.);c.z=b.z/b.w*c.w;}gl_Position=c;}';
  var FS = '#version 300 es\nprecision highp float;in vec3 W,N;out vec4 o;uniform vec4 color;uniform vec3 sky,eye,line;uniform float grid,glow,fog;void main(){if(grid<0.){float h=clamp(normalize(W-eye).y*1.35,0.,1.);o=vec4(mix(sky,color.rgb,pow(h,.75)),1.);return;}vec3 n=normalize(N),c=color.rgb;if(glow<.5){if(grid>0.){vec3 a=abs(n);vec2 q=a.y>.5?W.xz:a.x>.5?W.zy:W.xy,f=max(fwidth(q),1e-5),g=abs(fract(q-.5)-.5)/f;float k=(1.-min(min(g.x,g.y),1.))*clamp(1.-max(f.x,f.y)*2.2,0.,1.);c=mix(c,line,k*grid);}c*=.66+.27*max(dot(n,normalize(vec3(.35,.8,.5))),0.)+.09*n.y;}float d=distance(W,eye)*fog;c=mix(c,sky,(1.-exp(-d*d))*(glow<.5?1.:.25));o=vec4(c,color.a);}';
  var THEMES = { day: { sky: [0.87, 0.9, 0.935], top: [0.6, 0.73, 0.88], floor: [0.8, 0.83, 0.87], wall: [0.86, 0.885, 0.915], line: [0.68, 0.72, 0.78], cover: [0.66, 0.7, 0.76] }, night: { sky: [0.1, 0.115, 0.145], top: [0.035, 0.04, 0.06], floor: [0.12, 0.135, 0.16], wall: [0.155, 0.17, 0.2], line: [0.24, 0.265, 0.31], cover: [0.22, 0.245, 0.285] }, sand: { sky: [0.93, 0.88, 0.78], top: [0.55, 0.73, 0.86], floor: [0.86, 0.77, 0.61], wall: [0.88, 0.8, 0.66], line: [0.74, 0.64, 0.47], cover: [0.7, 0.6, 0.45] } };
  var FOES = { red: [1, 0.23, 0.25], purple: [0.78, 0.27, 1], yellow: [0.98, 0.86, 0.16] }, FRIEND = [0.2, 0.66, 1];
  function Painter(canvas, quick) {
    var gl = canvas.getContext('webgl2', { antialias: true, alpha: false, depth: true, stencil: false, powerPreference: 'high-performance', desynchronized: quick }); if (!gl) return null;
    var prog = gl.createProgram(); [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]].forEach(function (s) { var x = gl.createShader(s[0]); gl.shaderSource(x, s[1]); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(prog, x); }); gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog)); gl.useProgram(prog);
    var u = {}; ['V', 'M', 'grow', 'view', 'color', 'sky', 'eye', 'line', 'grid', 'glow', 'fog'].forEach(function (k) { u[k] = gl.getUniformLocation(prog, k); }); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    function mesh(m) { var a = gl.createVertexArray(); gl.bindVertexArray(a); var b = gl.createBuffer(), i = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(m.v), gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(m.ix), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12); return { a: a, n: m.ix.length }; }
    var f = figure(), inside = cube(); for (var i_ = 0; i_ < inside.ix.length; i_ += 3) { var t_ = inside.ix[i_]; inside.ix[i_] = inside.ix[i_ + 1]; inside.ix[i_ + 1] = t_; } var M = { dome: mesh(inside), cube: mesh(cube()), ball: mesh(bar([0, 0, 0], [0, 0, 0], 1, 24)), body: mesh(f.body), vest: mesh(f.vest), gun: mesh(f.gun) }, W = 1, H = 1, look_ = null;
    var p = { gl: gl, size: function (scale) { var r = canvas.getBoundingClientRect(), k = (root.devicePixelRatio || 1) * scale; W = Math.max(2, Math.round(r.width * k)); H = Math.max(2, Math.round(r.height * k)); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; } gl.viewport(0, 0, W, H); return W / H; },
      begin: function (view, eye, theme) { look_ = theme; gl.useProgram(prog); gl.clearColor(theme.sky[0], theme.sky[1], theme.sky[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.uniformMatrix4fv(u.V, false, view); gl.uniform3fv(u.eye, eye); gl.uniform3fv(u.sky, theme.sky); gl.uniform3fv(u.line, theme.line); gl.uniform2f(u.view, W, H); gl.uniform1f(u.fog, 0.016); },
      draw: function (name, m, c, o) { o = o || {}; var x = M[name]; gl.bindVertexArray(x.a); gl.uniformMatrix4fv(u.M, false, m); gl.uniform4f(u.color, c[0], c[1], c[2], o.a == null ? 1 : o.a); gl.uniform1f(u.grid, o.grid || 0); gl.uniform1f(u.glow, o.glow ? 1 : 0); gl.uniform1f(u.grow, o.grow || 0); if (o.a != null) gl.enable(gl.BLEND); if (o.grow) gl.cullFace(gl.FRONT); gl.drawElements(gl.TRIANGLES, x.n, gl.UNSIGNED_SHORT, 0); if (o.grow) gl.cullFace(gl.BACK); if (o.a != null) gl.disable(gl.BLEND); },
      px: function () { return H; }, end: function () { var x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } };
    return p;
  }

  // ---------- sounds, made on the spot ----------
  function Sounds(volume) {
    var AC = root.AudioContext || root.webkitAudioContext, ctx = null, out = null, noise = null;
    function ready() { if (!AC || volume <= 0) return false; if (!ctx) { ctx = new AC({ latencyHint: 'interactive' }); out = ctx.createGain(); out.gain.value = volume; out.connect(ctx.destination); noise = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate); var d = noise.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } if (ctx.state === 'suspended') ctx.resume(); return true; }
    function tone(f, to, len, gain, type, late) { if (!ready()) return; var t = ctx.currentTime + (late || 0), o = ctx.createOscillator(), g = ctx.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.02); }
    function hiss(len, gain, cut) { if (!ready()) return; var t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; f.type = 'lowpass'; f.frequency.value = cut; g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(f); f.connect(g); g.connect(out); s.start(t); s.stop(t + len); }
    return {
      ready: ready, shot: function (k) { k = k || 1; hiss(0.09, 0.32, 2600 * k); tone(170 * k, 60 * k, 0.08, 0.35, 'triangle'); }, head: function () { tone(990, 0, 0.09, 0.3); tone(1485, 0, 0.12, 0.22, 'sine', 0.03); }, body: function () { tone(240, 160, 0.06, 0.25, 'square'); }, no: function () { tone(150, 95, 0.11, 0.22, 'sawtooth'); },
      tick: function () { tone(660, 0, 0.06, 0.16); }, go: function () { tone(990, 0, 0.14, 0.2); }, end: function () { tone(520, 0, 0.18, 0.2); tone(780, 0, 0.26, 0.2, 'sine', 0.12); }, close: function () { if (ctx) ctx.close().catch(function () {}); ctx = null; }
    };
  }

  // ---------- the arena ----------
  var cur = null, able = null;
  function can() { if (able) return able; var c = document.createElement('canvas'); return able = { gl: !!(root.WebGL2RenderingContext && c.getContext('webgl2')), mouse: root.matchMedia('(any-hover:hover) and (any-pointer:fine)').matches && 'requestPointerLock' in c }; }
  // o: list, kind, sens, scale (correction of the browser), crosshair, color, theme, volume, note, quality, line(n) -> a quiet sentence for the pause, level(d) -> { v, fresh }, onRun(run) -> { was, best }, onClose(runs)
  function start(o) {
    if (cur) cur.close();
    var a = el('div', 'arena'), gc = el('canvas', 'ar-gl'), xc = el('canvas', 'ar-x'), hud = el('div', 'ar-hud'), hL = el('span'), hT = el('strong'), hR = el('span'), note = el('div', 'ar-note'), ring = el('i', 'ar-ring'), wash = el('div', 'ar-wash'), plan = el('canvas', 'ar-plan'), tell = el('div', 'ar-tell'), panel = el('div', 'ar-panel'), sound = Sounds(o.volume == null ? 0.5 : o.volume);
    a.dataset.theme = o.theme || 'day'; a.dataset.free = 'true'; a.setAttribute('role', 'dialog'); a.setAttribute('aria-modal', 'true'); a.setAttribute('aria-label', 'Aim training'); hud.append(hL, hT, hR); plan.hidden = tell.hidden = true; a.append(gc, xc, hud, note, plan, tell, ring, wash, panel);
    var under = [].filter.call(document.body.children, function (n) { return !n.inert && !/^(SCRIPT|STYLE)$/.test(n.tagName); }); under.forEach(function (n) { n.inert = true; }); document.body.appendChild(a); document.documentElement.classList.add('in-arena');
    var paint = null, at = 0, runs = [], phase = 'ready', g = null, yaw = 0, pitch = 0, keys = {}, down = false, raf = 0, last = 0, aspect = 16 / 9, scale = o.quality || 1, frames = [], locked = false, lockAt = 0, raw = true, countEnd = 0, noteEnd = 0, readyAt = 0, touched = -1e9, fullAt = -1e9, fullAsked = false, dead = false;
    var foe = FOES[o.color] || FOES.red, theme = THEMES[o.theme] || THEMES.day, hand = null, kick = 0, flash = 0, seed = 0, swayX = 0, swayY = 0, lookAt = 0, lookOn = false, tone_ = root.Rifle && root.Rifle.SKINS[o.skin] ? root.Rifle.SKINS[o.skin].tone : 1, cross = A.crosshair(o.crosshair) || A.crosshair('0;P;c;1;h;1;o;1;0t;1;0l;4;0o;2;0a;1;0f;0;1b;0'), only = o.list.every(function (x) { return x.d === 'react'; });
    try { if (!only) paint = Painter(gc, !!o.quality); } catch (e) { paint = null; if (root.console) console.error('aim', e); }
    if (!paint && !only) panel.append(el('h2', null, 'This browser can’t show the arena'), el('p', null, 'It needs WebGL 2. Open Aronastan in Chrome or Edge on your computer, with hardware acceleration on.'), btn('Close', 'btn-primary', close));

    if (paint && root.Rifle && o.skin !== 'none') try { hand = root.Rifle.Hand(paint.gl); } catch (e) { if (root.console) console.error('rifle', e); }
    function fired() { kick = Math.min(1.25, kick + 0.8); flash = 1; seed = rnd() * 6; sound.shot(tone_); lookOn = false; }

    // ----- the view -----
    function resize() { if (dead) return; if (paint) aspect = paint.size(scale); drawCross(); }
    function drawCross() {
      var k = root.devicePixelRatio || 1, n = 2 * Math.ceil(70 * Math.max(1, a.clientHeight * k / 1080)), r = a.getBoundingClientRect(), left = Math.round(r.width * k / 2) - n / 2, top = Math.round(r.height * k / 2) - n / 2, c; xc.width = xc.height = n; xc.style.width = xc.style.height = n / k + 'px'; xc.style.left = left / k + 'px'; xc.style.top = top / k + 'px'; c = xc.getContext('2d');
      A.crossRects(cross, a.clientHeight * k / 1080).forEach(function (q) { c.globalAlpha = q.a; c.fillStyle = q.color; c.fillRect(n / 2 + q.x, n / 2 + q.y, q.w, q.h); });
    }
    function perDegree() { return a.clientHeight / 2 / Math.tan(A.vfov(aspect) / 2 * RAD) * RAD; }
    function angles(p) { var x = p[0] - g.eye[0], y = p[1] - g.eye[1], z = p[2] - g.eye[2]; return [Math.atan2(x, -z) / RAD, Math.atan2(y, Math.hypot(x, z)) / RAD]; }
    function off(p) { var t = angles(p); return [(yaw - t[0]) * Math.cos(t[1] * RAD), pitch - t[1]]; } // How far the crosshair is from a point, in degrees.
    function headOf(e) { return e.k === 'orb' ? [e.x, e.y, e.z] : [e.x, e.y + EYE, e.z]; }
    function spot(yw, dist, y) { return [g.eye[0] + Math.sin(yw * RAD) * dist, y, g.eye[2] - Math.cos(yw * RAD) * dist]; }

    // ----- one run -----
    function make(item) {
      if (g && g.stopReact) g.stopReact(); var d = item.d, lv = o.level(d) || { v: 20, fresh: true };
      g = { d: d, item: item, D: A.DRILLS[d], secs: item.secs || A.DRILLS[d].secs, stair: A.stair(lv.fresh ? 20 : Math.max(0, lv.v - 2), lv.fresh), was: lv.fresh ? null : lv.v, time: 0, tries: [], ents: [], boxes: [], bits: [], marks: [], trial: null, next: 0.25, eye: [0, EYE, 0], vx: 0, shots: 0, hits: 0, fired: -1, extra: { p: [], g: [], k: [], share: [] } };
      yaw = 0; pitch = 0; down = false; keys = {}; room(); if (RULES[d].init) RULES[d].init(); if (WALKS[d]) { plan.hidden = false; drawPlan(); } hud.hidden = xc.hidden = d === 'react'; hud.dataset.wide = WALKS[d] ? 'true' : ''; plan.hidden = !WALKS[d]; tell.hidden = true; ring.hidden = true; note.textContent = '';
    }
    function box(x0, y0, z0, x1, y1, z1, c, grid) { var b = [x0, y0, z0, x1, y1, z1]; b.c = c || theme.cover; b.o = { grid: grid || 0 }; b.m = place((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0); g.boxes.push(b); return b; }
    function unbox(b) { var i = g.boxes.indexOf(b); if (i >= 0) g.boxes.splice(i, 1); }
    function room() { if (WALKS[g.d]) { saltworks(); return; } if (g.d === 'place') { box(-26, -0.2, -500, 26, 0, 8, theme.floor, 0.9); return; } box(-26, -0.2, -40, 26, 0, 8, theme.floor, 0.9); box(-26, 0, -40.4, 26, 9, -40, theme.wall, 0.7); box(-26.4, 0, -40, -26, 9, 8, theme.wall, 0.7); box(26, 0, -40, 26.4, 9, 8, theme.wall, 0.7); }
    // ----- the level -----
    var TINT = { A: [0.86, 0.5, 0.36], B: [0.28, 0.6, 0.66], M: [0.97, 0.95, 0.9], T: [0.9, 0.72, 0.35], D: [0.52, 0.56, 0.86] };
    function mix(c, t, k) { return [lerp(c[0], t[0], k), lerp(c[1], t[1], k), lerp(c[2], t[2], k)]; }
    function saltworks() {
      var dark = theme === THEMES.night, T = function (z, c, k) { var t = TINT[z]; return mix(c, dark ? [t[0] * 0.42, t[1] * 0.42, t[2] * 0.42] : t, k); }; g.solid = []; g.eye = [Lv.START[0], EYE, Lv.START[2]]; g.feet = 0; g.vf = g.vs = 0; g.step = 0;
      Lv.ROOMS.forEach(function (q) { box(q[2], -0.2, q[3], q[4], 0, q[5], T(q[1], theme.floor, 0.3), 0.8); }); Lv.walls().forEach(function (w) { g.solid.push(box(w[0], w[1], w[2], w[3], w[4], w[5], T(w[6], theme.wall, 0.42), 0.35)); });
      Lv.THINGS.forEach(function (t) { var i = Lv.zoneAt((t[0] + t[3]) / 2, (t[2] + t[5]) / 2), z = i < 0 ? 'M' : Lv.ROOMS[i][1], c = t[6] === 'trough' ? mix(theme.floor, [1, 1, 1], dark ? 0.25 : 0.8) : t[6] === 'beam' ? T(z, theme.cover, 0.55) : T(z, theme.cover, t[6] === 'silo' || t[6] === 'tank' ? 0.7 : 0.25); g.solid.push(box(t[0], t[1], t[2], t[3], t[4], t[5], c, t[6] === 'crate' ? 0.5 : 0.2)); });
    }
    function walk(dt) {
      var top = A.RUN * (keys.slow ? 0.52 : 1), f = (keys.up ? 1 : 0) - (keys.down ? 1 : 0), s = (keys.right ? 1 : 0) - (keys.left ? 1 : 0); g.vf = A.step(g.vf, f, dt); g.vs = A.step(g.vs, s, dt); var v = Math.hypot(g.vf, g.vs), k = v > top ? top / v : 1, c = Math.cos(yaw * RAD), n = Math.sin(yaw * RAD), dx = (g.vf * n + g.vs * c) * k * dt, dz = (-g.vf * c + g.vs * n) * k * dt;
      var to = Lv.move(g.solid, [g.eye[0], g.feet, g.eye[2]], dx, dz), gone = Math.hypot(to[0] - g.eye[0], to[2] - g.eye[2]); g.eye[0] = to[0]; g.eye[2] = to[2]; g.vx = gone / dt; g.step += gone; var y = Lv.ground(g.solid, to[0], to[2], g.feet); g.feet = y > g.feet ? Math.min(y, g.feet + 4.5 * dt) : Math.max(y, g.feet - 7 * dt); g.eye[1] = g.feet + EYE; g.zone = Lv.zoneAt(to[0], to[2]);
    }
    function sees(e) { return Lv.clear(g.solid, g.eye, [e.x, e.y + EYE, e.z]); }
    function here() { return g.zone >= 0 ? Lv.ROOMS[g.zone][0] : ''; }
    // The plan in the corner, attackers at the bottom.
    function drawPlan() {
      var c = plan.getContext('2d'), k = root.devicePixelRatio || 1, S = plan.clientWidth || 220, H = Math.round(S * 78 / 72), u = S / 72, X = function (x) { return (x + 36) * u; }, Y = function (z) { return (z + 37.5) * u; }; if (plan.width !== Math.round(S * k)) { plan.width = Math.round(S * k); plan.height = Math.round(H * k); plan.style.height = H + 'px'; } c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, S, H);
      Lv.ROOMS.forEach(function (q, i) { var t = TINT[q[1]], on = g.goal === i || g.site && q[0] === g.site; c.globalAlpha = on && g.d === 'clear' ? 1 : 0.62; c.fillStyle = 'rgb(' + t.map(function (v) { return Math.round(v * 235); }).join() + ')'; c.fillRect(X(q[2]), Y(q[3]), (q[4] - q[2]) * u, (q[5] - q[3]) * u); }); c.globalAlpha = 0.55; c.fillStyle = '#14161a'; Lv.THINGS.forEach(function (t) { if (t[6] !== 'beam' && t[6] !== 'rail') c.fillRect(X(t[0]), Y(t[2]), (t[3] - t[0]) * u, (t[5] - t[2]) * u); }); c.globalAlpha = 1;
      if (g.d === 'tour') { c.font = '600 ' + Math.max(8, 2.9 * u) + 'px system-ui,sans-serif'; c.textAlign = 'center'; c.fillStyle = '#14161a'; Lv.ROOMS.forEach(function (q) { if (/Site|Spawn/.test(q[0])) c.fillText(q[0].replace('Attacker ', '').replace('Defender ', ''), X((q[2] + q[4]) / 2), Y((q[3] + q[5]) / 2) + 4); }); Lv.POSTS.forEach(function (q, i) { c.beginPath(); c.arc(X(q.x), Y(q.z), 3.2, 0, 7); c.fillStyle = g.told[i] ? '#fff' : '#ffb020'; c.fill(); }); }
      c.save(); c.translate(X(g.eye[0]), Y(g.eye[2])); c.rotate(yaw * RAD); c.beginPath(); c.moveTo(0, -8); c.lineTo(5.5, 6); c.lineTo(0, 3); c.lineTo(-5.5, 6); c.closePath(); c.fillStyle = '#fff'; c.strokeStyle = '#14161a'; c.lineWidth = 1.5; c.fill(); c.stroke(); c.restore();
    }
    function bot(x, y, z, friend) { var e = { k: 'bot', x: x, y: y, z: z, friend: !!friend, born: g.time, vx: 0 }; if (y > 0) e.stand = box(x - 0.55, 0, z - 0.55, x + 0.55, y, z + 0.55); g.ents.push(e); return e; }
    function orb(yw, pt, dist, r) { var c = Math.cos(pt * RAD), e = { k: 'orb', x: g.eye[0] + Math.sin(yw * RAD) * c * dist, y: g.eye[1] + Math.sin(pt * RAD) * dist, z: g.eye[2] - Math.cos(yw * RAD) * c * dist, r: r, born: g.time }; g.ents.push(e); return e; }
    function drop(e) { var i = g.ents.indexOf(e); if (i >= 0) g.ents.splice(i, 1); if (e.stand) unbox(e.stand); }
    function burstAt(p, c) { for (var i = 0; i < 12; i++) g.bits.push({ x: p[0], y: p[1], z: p[2], v: [(rnd() - 0.5) * 5, rnd() * 4, (rnd() - 0.5) * 5], s: 0.03 + rnd() * 0.045, c: c, t: 0 }); }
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
      var best = { t: 1e9 }; g.boxes.forEach(function (b) { var t = rayBox(g.eye, d, b); if (t !== null && t < best.t) best = { t: t, wall: b }; });
      g.ents.forEach(function (e) {
        if (e.off) return; var h = e.k === 'orb' ? rayBall(g.eye, d, [e.x, e.y, e.z], e.r) : rayBall(g.eye, d, [e.x, e.y + EYE, e.z], HEAD); if (h !== null && h < best.t) best = { t: h, e: e, head: true }; if (e.k === 'orb') return;
        LIMBS.forEach(function (l) { var s = rayBar(g.eye, d, [l[0][0] + e.x, l[0][1] + e.y, e.z], [l[1][0] + e.x, l[1][1] + e.y, e.z], l[2]); if (s !== null && s < best.t) best = { t: s, e: e, head: false }; });
      });
      best.p = [g.eye[0] + d[0] * best.t, g.eye[1] + d[1] * best.t, g.eye[2] + d[2] * best.t]; return best;
    }
    function trigger() {
      if (phase !== 'run' || !g || g.d === 'track' || g.d === 'tour' || g.d === 'find') return; var t = now(); if (t - g.fired < 1000 / A.RATE - 4) return; g.fired = t; track(t);
      var y = yaw, p = pitch, fast = Math.abs(g.vx) > A.RUN * A.STILL; if (fast) { var s = 0.8 + 3.2 * Math.abs(g.vx) / A.RUN, u = rnd() * 6.283, q = Math.sqrt(rnd()) * s; y += Math.cos(u) * q; p += Math.sin(u) * q; }
      fired(); g.shots++; var h = hitWhat(ahead(y, p)); h.moving = fast; if (!h.head && h.t < 1e8) { g.marks.push({ p: h.p, t: 0, s: 0.0045 * h.t }); if (g.marks.length > 14) g.marks.shift(); }
      if (h.head) { g.hits++; sound.head(); burstAt(h.p, h.e.friend ? FRIEND : foe); } else if (h.e) sound.body(); RULES[g.d].hit(h);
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
          var e = g.ents[0], x = A.TRY.track(L()); e.speed = x.speed; e.turn = x.turn; e.zone += (x.radius - e.zone) * Math.min(1, dt * 2); sway(e, dt, 5); e.y = 0.35 * Math.sin(g.time * 1.3) + 0.35;
          var c = [e.x, e.y + 1.42, e.z], q = off(c), on = Math.hypot(q[0], q[1]) <= Math.atan(e.zone / Math.hypot(e.x, e.z)) / RAD; e.lit = on; g.win.n += dt; g.all += dt; if (on) { g.win.on += dt; g.on += dt; } if (Math.abs(e.vx) > 1) g.extra.g.push(-q[0] * Math.sign(e.vx));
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
          var e = g.foe; if (!e) { ring.hidden = true; if (g.time < g.next) return; var x = A.TRY.burst(L(), rnd), p = spot(clamp(yaw + x.side * x.off, -28, 28), x.dist, 0); e = g.foe = bot(p[0], 0, p[2]); e.x0 = p[0]; e.t = x; e.n = 0; e.good = 0; e.errs = []; e.side = rnd() < 0.5 ? -1 : 1; e.wall = box(p[0] - 2.4, 0, p[2] - 1.3, p[0] + 2.4, 5.4, p[2] - 1.1, theme.cover, 0.35); }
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
      feel: { init: function () { g.boxes.length = 0; box(-26, -0.2, -26, 26, 0, 26, theme.floor, 0.9); for (var i = 0; i < 24; i++) { var y = i * 15, big = i % 6 === 0, q = spot(y, 14, big ? 2.4 : 1.7), b = box(-0.04, 0, -0.04, 0.04, 1, 0.04, i === 0 ? foe : theme.cover); b.m = place(q[0], (big ? 4.8 : 3.4) / 2, q[2], i === 0 ? 0.16 : big ? 0.12 : 0.05, big ? 4.8 : 3.4, 0.05, -y * RAD); b.o = { glow: i === 0 }; } }, tick: function () {}, hit: function () {} },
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
      clear: {
        init: function () { g.round = 0; g.kills = g.lost = 0; g.told = {}; RULES.clear.round(); },
        round: function () {
          g.ents.slice().forEach(drop); g.round++; g.site = g.round === 1 ? (rnd() < 0.5 ? 'A Site' : 'B Site') : g.site === 'A Site' ? 'B Site' : 'A Site'; g.eye = [0, EYE, 34]; g.feet = 0; g.vf = g.vs = 0; yaw = 0; pitch = 0; var l = Lv.FOES[g.site[0]].concat(g.round === 3 ? Lv.FOES.M : []).slice(), got = [];
          while (got.length < 4 && l.length) { var f = l.splice(Math.floor(rnd() * l.length), 1)[0]; if (got.every(function (q) { return Math.hypot(q[0] - f[0], q[1] - f[1]) > 5; })) got.push(f); } got.forEach(function (f) { var e = bot(f[0], 0, f[1]); e.y = f[2] || 0; e.hp = 150; e.sight = 0; }); g.pauseTo = 0;
        },
        tick: function (dt) {
          walk(dt); if (g.pauseTo) { if (g.time > g.pauseTo) { if (g.round >= 3) finish(); else RULES.clear.round(); } return; } var allow = 1.75 - g.round * 0.2;
          g.ents.slice().forEach(function (e) {
            if (!sees(e)) { e.sight = Math.max(0, e.sight - dt * 0.5); return; } var h = off(headOf(e)), far = Math.hypot(h[0], h[1]); if (!e.seen) { e.seen = true; e.at = g.time; g.extra.p.push(Math.min(60, far)); }
            e.sight += dt; if (e.sight > allow) { drop(e); g.lost++; sound.no(); wash.hidden = true; a.dataset.hurt = ''; setTimeout(function () { delete a.dataset.hurt; }, 260); say(far > 50 ? 'He was beside you' : 'He was faster'); }
          }); if (!g.ents.length) { g.pauseTo = g.time + 1.3; say(g.round >= 3 ? 'All clear' : 'Round ' + g.round + ' over'); }
        },
        hit: function (h) { var e = h.e; if (!e) return; if (h.head) { g.kills++; g.extra.share.push(g.time - (e.at || g.time)); drop(e); return; } e.hp -= 40; if (e.hp <= 0) { g.kills++; drop(e); } }
      },
      react: { tick: function () {}, hit: function () {} }
    };
    // Side to side like a player: full speed, sudden turns, never too far from home.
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
      raf = requestAnimationFrame(frame); var dt = clamp((t - (last || t - 16)) / 1000, 0.0005, 0.05); if (last && phase === 'run') { frames.push(t - last); if (frames.length > 400) frames.shift(); } last = t; kick *= Math.exp(-dt * 15); flash = Math.max(0, flash - dt * 19); swayX *= Math.exp(-dt * 11); swayY *= Math.exp(-dt * 11); lookAt = clamp(lookAt + (lookOn ? dt * 3.2 : -dt * 5), 0, 1); if (note.dataset.on && now() > noteEnd) { delete note.dataset.on; note.textContent = ''; } if (!g) return;
      if (phase === 'count') { var left = Math.ceil((countEnd - now()) / 500); if (left <= 0) { phase = 'run'; panel.hidden = true; sound.go(); if (g.d === 'react') reaction(); } else if (left <= 3 && left !== g.last) { g.last = left; panel.textContent = ''; panel.appendChild(el('strong', 'ar-count', String(left))); sound.tick(); } }
      if (phase === 'run' && g.d !== 'react') {
        g.time += dt; RULES[g.d].tick(dt); if (g.trial) track(now()); g.bits.forEach(function (b) { b.t += dt; b.v[1] -= 12 * dt; b.x += b.v[0] * dt; b.y += b.v[1] * dt; b.z += b.v[2] * dt; }); g.bits = g.bits.filter(function (b) { return b.t < 0.4; }); g.marks.forEach(function (m) { m.t += dt; }); g.marks = g.marks.filter(function (m) { return m.t < (m.long ? 3 : 1.1); });
        if (g.time >= g.secs && g.d !== 'feel') finish(); if (WALKS[g.d]) { if (!(g.tickPlan > now())) { g.tickPlan = now() + 33; drawPlan(); } if (!(g.tickHud > now())) { g.tickHud = now() + 90; heads(); } } else if (!(g.tickHud > now())) { g.tickHud = now() + 90; heads(); }
        // Slow pictures, or a fast screen that waits for the graphics card: fewer pixels, at most twice.
        if (frames.length === 120 && !g.eased && !o.quality) { var f = frames.slice().sort(function (a, b) { return a - b; }); if (scale > 0.6 && (f[60] > 21 || f[60] > f[12] * 1.7)) { scale *= 0.7; resize(); frames = []; } else g.eased = true; }
      }
      if (paint && g && (g.d !== 'react' || phase !== 'run') && !dead) draw();
    }
    function heads() {
      if (WALKS[g.d]) { var n = here(), all = Lv.ROOMS.length; hL.textContent = g.d === 'tour' ? Object.keys(g.seen).length + ' of ' + all + ' seen' : g.d === 'find' ? g.times.length + 1 + ' of 8' : 'Round ' + Math.min(3, g.round) + ' of 3'; hT.textContent = g.d === 'tour' ? n : g.d === 'find' ? 'Go to ' + Lv.ROOMS[g.goal][0] : 'Take ' + g.site; hR.textContent = g.d === 'tour' ? Object.keys(g.told).length + ' of ' + Lv.POSTS.length + ' rings' : g.d === 'find' ? (g.time - g.since).toFixed(0) + ' s' : g.ents.length + ' left'; return; }
      if (g.d === 'feel') { var deg = yaw, cm = Math.abs(deg) / 360 * A.cm360(o.sens, o.dpi || 800); hL.textContent = Math.abs(deg).toFixed(1) + '°'; hT.textContent = cm.toFixed(1) + ' cm'; hR.textContent = 'speed ' + Math.round((o.scale || 1) * 100) + '%'; return; } var s = Math.max(0, Math.ceil(g.secs - g.time)), put = function (n, v) { if (n.textContent !== v) n.textContent = v; }; put(hT, Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2)); put(hL, g.d === 'grid' ? (g.time > 2 ? (g.hits / g.time).toFixed(1) + ' a second' : '') : 'Level ' + Math.round(g.stair.level)); put(hR, g.d === 'track' ? (g.all ? Math.round(g.on / g.all * 100) + '% on him' : '') : g.shots ? Math.round(g.hits / g.shots * 100) + '%' : ''); }
    function draw() {
      var view = mul(lens(A.vfov(aspect), aspect, 0.05, 130), look(g.eye, yaw, pitch)), line = Math.max(1.6, paint.px() / 520), night = theme === THEMES.night, lit = { glow: true }, edge = { glow: true, grow: line }; paint.begin(view, g.eye, theme); paint.draw('dome', place(g.eye[0], g.eye[1], g.eye[2], 60, 60, 60), theme.top, { grid: -1 });
      g.boxes.forEach(function (b) { paint.draw('cube', b.m, b.c, b.o); }); if (g.d === 'tour') Lv.POSTS.forEach(function (q, i) { var c = g.told[i] ? [0.75, 0.78, 0.82] : [1, 0.69, 0.13], u = 1 + 0.06 * Math.sin(now() / 260 + i); paint.draw('ball', place(q.x, q.y + 0.02, q.z, 0.62 * u, 0.015, 0.62 * u), c, { a: 0.75, glow: true }); if (!g.told[i]) paint.draw('cube', place(q.x, q.y + 1.5, q.z, 0.05, 3, 0.05), c, { a: 0.4, glow: true }); }); if (g.strip) paint.draw('cube', place(g.strip[0], 1.7, g.strip[1], 0.07, 3.4, 0.05), foe, lit);
      if (g.d === 'peek' && g.foe && !g.foe.seen) { var s = g.want, c = [0.98, 0.78, 0.2]; paint.draw('cube', place(s * 0.62, 1.5, -1.53, 0.5, 0.09, 0.02), c, lit); paint.draw('cube', place(s * 0.78, 1.585, -1.53, 0.3, 0.09, 0.02, 0, -s * 0.75), c, lit); paint.draw('cube', place(s * 0.78, 1.415, -1.53, 0.3, 0.09, 0.02, 0, s * 0.75), c, lit); }
      g.ents.forEach(function (e) {
        var c = e.friend ? FRIEND : foe; if (e.k === 'orb') { var m = place(e.x, e.y, e.z, e.r, e.r, e.r); paint.draw('ball', m, [c[0] * 0.45, c[1] * 0.45, c[2] * 0.45], { glow: true, grow: line * 0.8 }); paint.draw('ball', m, c); return; }
        var turn = Math.atan2(g.eye[0] - e.x, g.eye[2] - e.z), b = place(e.x, e.y, e.z, 1, 1, 1, turn), hd = place(e.x, e.y + EYE, e.z, HEAD, HEAD, HEAD); paint.draw('body', b, c, edge); paint.draw('vest', b, c, edge); paint.draw('ball', hd, c, edge);
        paint.draw('body', b, night ? [0.36, 0.4, 0.47] : [0.3, 0.33, 0.39]); paint.draw('vest', b, night ? [0.27, 0.3, 0.36] : [0.19, 0.21, 0.26]); paint.draw('gun', b, [0.1, 0.11, 0.13]); paint.draw('ball', hd, e.zone ? [0.55, 0.58, 0.63] : [lerp(c[0], 1, 0.12), lerp(c[1], 1, 0.12), lerp(c[2], 1, 0.12)]); paint.draw('ball', place(e.x, e.y + 0.012, e.z, 0.42, 0.004, 0.42), [0, 0, 0], { a: 0.22, glow: true });
        if (e.zone) { var n = Math.hypot(g.eye[0] - e.x, g.eye[2] - e.z); paint.draw('ball', place(e.x + (g.eye[0] - e.x) / n * 0.5, e.y + 1.42, e.z + (g.eye[2] - e.z) / n * 0.5, e.zone, e.zone, 0.02, turn), e.lit ? [0.2, 0.85, 0.45] : c, { a: 0.82, glow: true }); }
      });
      g.marks.forEach(function (m) { paint.draw('ball', place(m.p[0], m.p[1], m.p[2], m.s, m.s, m.s), m.long ? m.ok ? [0.15, 0.75, 0.35] : [0.95, 0.35, 0.2] : [0.1, 0.1, 0.12], { a: clamp((m.long ? 3 : 1.1) - m.t, 0, 0.85), glow: true }); }); g.bits.forEach(function (b) { paint.draw('cube', place(b.x, b.y, b.z, b.s, b.s, b.s, b.t * 9), b.c, lit); });
      if (hand) hand.draw({ skin: o.skin || 'graphite', aspect: aspect, t: now() / 1000 % 3600, kick: kick, flash: flash, seed: seed, sway: [swayX, swayY], bob: WALKS[g.d] ? g.step * 1.9 : g.d === 'place' ? -g.eye[2] * 2.4 : g.eye[0] * 2.6, look: lookAt, night: night });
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
      if (dead) return; var on = e.type === 'keydown', c = e.code, busy = phase === 'run' || phase === 'count'; e.stopPropagation(); if (c === 'KeyA' || c === 'ArrowLeft') keys.left = on; else if (c === 'KeyD' || c === 'ArrowRight') keys.right = on; else if (c === 'KeyW' || c === 'ArrowUp') keys.up = on; else if (c === 'KeyS' || c === 'ArrowDown') keys.down = on; else if (c === 'ShiftLeft' || c === 'ShiftRight') keys.slow = on; if (busy && !/^F\d|^Meta/.test(e.key)) e.preventDefault(); if (!on || e.repeat) return;
      if (c === 'KeyY' && busy) { lookOn = !lookOn; return; } if (c === 'KeyM' && busy && g && WALKS[g.d]) { plan.dataset.big = plan.dataset.big ? '' : 'true'; plan.width = 1; return; }
      if (g && g.d === 'feel' && busy) { if (c === 'ArrowUp' || c === 'ArrowDown') { o.scale = Math.round(clamp((o.scale || 1) * (c === 'ArrowUp' ? 1.01 : 1 / 1.01), 0.4, 2.5) * 1000) / 1000; heads(); say(c === 'ArrowUp' ? 'Faster' : 'Slower'); return; } if (c === 'Space') { yaw = 0; pitch = 0; heads(); return; } }
      if (c === 'Escape') { e.preventDefault(); if (busy) { if (g.d === 'feel') close(); else pause(); } else if (locked) document.exitPointerLock(); else close(); }
      else if (c === 'KeyR' && phase !== 'ready') { e.preventDefault(); make(g.item); lock(go); }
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
      sound.ready(); if (fullAsked || only || !a.requestFullscreen) { lock(go); return; } fullAsked = true; fullAt = now(); var then = function () { if (!dead) { resize(); lock(go); } };
      a.requestFullscreen({ navigationUI: 'hide' }).then(function () { if (navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock(['Escape', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyM', 'KeyY', 'ShiftLeft']).catch(function () {}); setTimeout(then, 120); }, then);
    }
    // What the drill asks. Shown before the first one, and before any drill he has never played.
    function ready() {
      if (o.list[at].d === 'feel') { phase = 'ready'; readyAt = now(); make(o.list[at]); delete hud.dataset.on; panel.hidden = false; panel.className = 'ar-panel'; panel.textContent = ''; var q = A.cm360(o.sens, o.dpi || 800) / 4, b = el('div', 'actions'); b.append(btn('Start', 'btn-primary', begin), btn('Close', '', close)); panel.append(el('h2', null, 'Feel your sensitivity'), el('p', null, 'A tall line stands every 90 degrees, a short one every 15. In the game, ' + q.toFixed(1) + ' cm of mouse turn you exactly 90 degrees. Slide that far and see if you land on the next tall line.'), el('p', 'ar-cue', 'Not on the line? Arrow up is faster, arrow down is slower, one percent at a time. It is kept.'), b, chips([['Click', 'Start'], ['Space', 'Back to zero'], ['↑ ↓', 'Adjust'], ['Esc', 'Done']])); return; }
      phase = 'ready'; readyAt = now(); if (!g || g.item !== o.list[at] || g.time) make(o.list[at]); delete hud.dataset.on; panel.hidden = false; panel.className = 'ar-panel'; panel.textContent = ''; var D = g.D, n = o.list.length, acts = el('div', 'actions');
      panel.append(el('div', 'ar-step', (n > 1 ? (at + 1) + ' of ' + n + ', ' : '') + (A.SKILLS[D.skill] || [''])[0].toLowerCase()), el('h2', null, D.name), el('p', null, only && !can().mouse ? D.what.replace('Click', 'Tap') : D.what), el('p', 'ar-cue', D.cue)); if (g.item.why && n > 1 && o.kind === 'day') panel.appendChild(el('p', 'ar-why', g.item.why));
      acts.append(btn('Start', 'btn-primary', begin), btn(at ? 'Stop here' : 'Close', '', close)); panel.appendChild(acts); if (!only) panel.append(chips([['Click', 'Start'], ['Esc', 'Stop']].concat(WALKS[g.d] ? [['W A S D', 'Walk'], ['Shift', 'Quietly'], ['M', 'Bigger plan']] : g.d === 'peek' ? [['A D', 'Move']] : [])), el('p', 'ar-keys', 'Esc to pause, R to start over, Y to look at your rifle' + (g.d === 'peek' ? ', A and D to move' : WALKS[g.d] ? '. W A S D to walk, Shift to walk quietly, M for a bigger plan' : ''))); if (!locked) acts.firstChild.focus({ preventScroll: true });
    }
    function pause() { if (g && g.stopReact) g.stopReact(); phase = 'pause'; down = false; note.textContent = ''; ring.hidden = true; if (document.pointerLockElement === a) document.exitPointerLock(); g.trial = null; panel.hidden = false; panel.className = 'ar-panel'; panel.textContent = ''; var acts = el('div', 'actions'); acts.append(btn('Start this one over', 'btn-primary', function () { make(g.item); lock(go); }), btn('Stop here', '', close)); if (at + 1 < o.list.length) acts.insertBefore(btn('Skip it', '', function () { at++; make(o.list[at]); if (g.was === null) ready(); else lock(go); }), acts.lastChild); if (WALKS[g.d]) { acts.textContent = ''; acts.append(btn('Keep walking', 'btn-primary', function () { lock(go); }), btn('Start over', '', function () { make(g.item); lock(go); }), btn('Stop here', '', function () { if (g.d === 'tour') finish(); else close(); })); } panel.append(el('h2', null, 'Paused'), el('p', null, g.D.name + '. ' + g.D.cue), acts); }
    function finish() {
      if (WALKS[g.d]) { ended(); return; }
      phase = 'done'; g.doneAt = now(); down = false; ring.hidden = true; sound.end(); delete hud.dataset.on; if (g.trial) g.trial = null; var d = g.d, r = { d: d, t: Math.floor(Date.now() / 6e4) }, dg = A.digest(g.tries), avg = function (l) { return Math.round(A.mean(l) * 10) / 10; };
      if (d === 'grid') { var acc = g.shots ? g.hits / g.shots * 100 : 0; r.v = A.gridLevel(g.hits / g.secs, acc); r.n = g.hits; r.h = Math.round(acc); r.q = Math.round(g.hits / g.secs * 100) / 100; } else if (d === 'react') { r.r = Math.round(A.median(g.times)); r.v = A.reactLevel(r.r); r.n = g.times.length; } else { r.v = A.fit(g.stair.list, g.was); Object.assign(r, dg); }
      if (g.extra.p.length > 4) r.p = avg(g.extra.p); if (g.extra.g.length > 60) r.g = Math.round(A.mean(g.extra.g) * 100) / 100; if (g.extra.k.length > 2) { r.k = avg(g.extra.k); r.a = Math.round(A.mean(g.extra.share) * 100); } if (d === 'track') { r.a = Math.round(g.on / Math.max(0.1, g.all) * 100); delete r.h; } if (d === 'burst') delete r.h; if (o.kind === 'first' || o.kind === 'check') r.b = 1; if (o.kind === 'warmup') r.c = 1; if (d === 'hold') { var q = g.tries.filter(function (x) { return x.hit; }).map(function (x) { return x.ms; }); if (q.length > 3) r.r = Math.round(A.median(q)); }
      var info = r.v == null ? {} : o.onRun(r) || {}; if (r.v != null) runs.push(r); if (o.kind === 'warmup' && at + 1 < o.list.length) { at++; make(o.list[at]); if (g.was === null) ready(); else { go(2000); banner(); } return; } result(r, info);
    }
    // The end of a walk: what he saw, how fast he found his way, how he took the corners.
    function ended() {
      phase = 'done'; g.doneAt = now(); down = false; tell.hidden = true; delete hud.dataset.on; sound.end(); if (document.pointerLockElement === a) document.exitPointerLock(); var d = g.d, w = { d: d, t: Math.floor(Date.now() / 6e4) }, f = el('div', 'ar-facts'), fact = function (v, t) { var x = el('div'); x.append(el('strong', null, v), el('span', null, t)); f.appendChild(x); }, title = '', line = '';
      if (d === 'tour') { w.seen = Object.keys(g.seen).map(Number); w.told = Object.keys(g.told).map(Number); title = w.seen.length === Lv.ROOMS.length && w.told.length === Lv.POSTS.length ? 'You have seen it all' : 'Good walk'; fact(w.seen.length + ' of ' + Lv.ROOMS.length, 'places seen'); fact(w.told.length + ' of ' + Lv.POSTS.length, 'rings read'); line = w.told.length < Lv.POSTS.length ? 'The orange rings you have left explain where to stand.' : 'Now try “Find the place”, without the names.'; }
      else if (d === 'find') { var l = g.times.map(function (x) { return x[1]; }), slow = g.times.slice().sort(function (x, y) { return y[1] - x[1]; })[0]; w.s = Math.round(A.mean(l) * 10) / 10; title = 'Eight places found'; fact(w.s.toFixed(1) + ' s', 'on average'); fact(Math.min.apply(null, l).toFixed(1) + ' s', 'your fastest'); line = 'The longest was ' + slow[0] + ', ' + slow[1].toFixed(1) + ' s.'; }
      else { w.k = g.kills; w.l = g.lost; w.p = g.extra.p.length ? Math.round(A.mean(g.extra.p) * 10) / 10 : null; title = g.lost ? g.kills + ' of ' + (g.kills + g.lost) + ' corners won' : 'Every corner won'; fact(String(g.kills), 'enemies down'); fact(String(g.lost), 'got you first'); if (w.p !== null) fact(w.p + '°', 'from the head when he appears'); line = w.p > 12 ? 'Your crosshair is far from them when they appear. Put it on the corner before you step past it.' : g.lost > 2 ? 'You meet them well but slowly. Stop your feet, then shoot.' : 'Your crosshair is where they appear. Keep that in your matches.'; }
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
    function close() { if (dead) return; dead = true; cancelAnimationFrame(raf); if (g && g.stopReact) g.stopReact(); L_.forEach(function (x) { x[0].removeEventListener(x[1], x[2], x[3]); }); if (document.pointerLockElement === a) document.exitPointerLock(); if (navigator.keyboard && navigator.keyboard.unlock) navigator.keyboard.unlock(); if (document.fullscreenElement) document.exitFullscreen().catch(function () {}); sound.close(); if (o.onScale && o.list[at] && o.list[at].d === 'feel') o.onScale(o.scale || 1); if (paint) paint.end(); under.forEach(function (n) { n.inert = false; }); a.remove(); document.documentElement.classList.remove('in-arena'); cur = null; if (o.onClose) o.onClose(runs); }
    var L_ = [[document, 'pointerlockchange', onLock], [document, 'mousemove', onMove], [a, 'pointerdown', onDown], [a, 'mousedown', onDown], [document, 'mouseup', onUp], [a, 'wheel', function (e) { if (phase === 'run' || phase === 'count') e.preventDefault(); }, { passive: false }], [document, 'keydown', onKey, true], [document, 'keyup', onKey, true], [document, 'visibilitychange', hidden], [root, 'resize', resize], [a, 'contextmenu', function (e) { e.preventDefault(); }]]; L_.forEach(function (x) { x[0].addEventListener(x[1], x[2], x[3]); });
    cur = { close: close, state: function () { return { phase: phase, g: g, yaw: yaw, pitch: pitch, locked: locked, runs: runs, at: at }; }, angles: angles, headOf: headOf, node: a }; wash.hidden = true; resize(); if (paint || only) { ready(); raf = requestAnimationFrame(frame); } return cur;
  }

  // Slide the mouse over a known length: how many counts does the browser give? Farthest point reached, so that a small move back at the end changes nothing.
  // done(counts, raw): raw is false when Windows' acceleration is mixed in; null when the mouse could not be taken.
  function slide(box, done) {
    var sum = 0, far = 0, on = false, held = false, raw = true, end = function () { if (!on) return; on = false; document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', end); var ok = held; held = false; if (document.pointerLockElement === box) document.exitPointerLock(); done(ok ? far : null, raw); },
      // Before the mouse is taken, the edge of the screen would stop it: nothing is counted.
      move = function (e) { if (document.pointerLockElement !== box) return; held = true; sum += e.movementX || 0; far = Math.max(far, Math.abs(sum)); box.dataset.n = Math.round(far); };
    box.addEventListener('mousedown', function (e) { if (e.button !== 0 || on) return; e.preventDefault(); sum = far = 0; raw = true; on = true; held = false; document.addEventListener('mousemove', move); document.addEventListener('mouseup', end); try { var p = box.requestPointerLock({ unadjustedMovement: true }); if (p && p.catch) p.catch(function (x) { if (x && x.name === 'NotSupportedError') { raw = false; var q = box.requestPointerLock(); if (q && q.catch) q.catch(function () {}); } }); } catch (x) {} });
  }
  root.Aim = { start: start, can: can, slide: slide, now: function () { return cur; }, geo: { mul: mul, lens: lens, look: look, ahead: ahead, rayBall: rayBall, rayBar: rayBar, rayBox: rayBox, figure: figure } };
})(typeof self !== 'undefined' ? self : this);
