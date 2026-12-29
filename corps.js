// Corps en 3D du volet Muscu : zones, exercices reliés aux muscles, décompte de la semaine, affichage WebGL.
// Les zones suivent l'ordre du fichier corps/corps.bin.gz : ne pas les réordonner.
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.MetaBody = make(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // id, nom, muscle de la bibliothèque, angle de vue (0 = face, 180 = dos)
  var ZONES = [
    ['none', '', '', 0], ['pecs', 'Pectoraux', 'Pectoraux', -12], ['deltf', 'Épaules, avant', 'Épaules', 28], ['deltm', 'Épaules, côté', 'Épaules', 82], ['deltr', 'Épaules, arrière', 'Épaules', 140],
    ['biceps', 'Biceps', 'Biceps', 14], ['triceps', 'Triceps', 'Triceps', 150], ['avantbras', 'Avant-bras', 'Avant-bras', 20], ['traps', 'Trapèzes', 'Trapèzes', 180], ['dorsaux', 'Grand dorsal', 'Dos', 160],
    ['hautdos', 'Haut du dos', 'Dos', 168], ['lombaires', 'Lombaires', 'Lombaires', 180], ['abdos', 'Abdos', 'Abdos', 0], ['obliques', 'Obliques', 'Obliques', 38], ['quadris', 'Quadriceps', 'Quadriceps', 12],
    ['ischios', 'Ischio-jambiers', 'Ischios', 176], ['adducteurs', 'Adducteurs', 'Adducteurs', 0], ['fessiers', 'Fessiers', 'Fessiers', 165], ['mollets', 'Mollets', 'Mollets', 172], ['tibias', 'Avant de la jambe', 'Tibias', 24], ['cou', 'Cou', 'Cou', 22]
  ].map(function (z, i) { return { n: i, id: z[0], name: z[1], muscle: z[2], yaw: z[3] }; });
  var BY = {}; ZONES.forEach(function (z) { BY[z.id] = z; });
  // Ordre d'affichage : de haut en bas, devant puis derrière
  var ORDER = ['pecs', 'deltf', 'deltm', 'deltr', 'biceps', 'triceps', 'avantbras', 'traps', 'hautdos', 'dorsaux', 'lombaires', 'abdos', 'obliques', 'fessiers', 'quadris', 'ischios', 'adducteurs', 'mollets', 'tibias', 'cou'];
  // Exercice perso ou inconnu : le muscle choisi suffit.
  var DEFAULTS = { 'Pectoraux': 'pecs', 'Dos': 'dorsaux hautdos', 'Épaules': 'deltf deltm deltr', 'Biceps': 'biceps', 'Triceps': 'triceps', 'Avant-bras': 'avantbras', 'Trapèzes': 'traps', 'Lombaires': 'lombaires', 'Abdos': 'abdos', 'Obliques': 'obliques',
    'Quadriceps': 'quadris', 'Ischios': 'ischios', 'Adducteurs': 'adducteurs', 'Fessiers': 'fessiers', 'Mollets': 'mollets', 'Tibias': 'tibias', 'Cou': 'cou' };
  // Muscles principaux ; muscles en soutien
  var MAP = {
    'Développé Couché (Barre)': 'pecs;deltf triceps', 'Développé Couché (Haltère)': 'pecs;deltf triceps', 'Développé Couché Incliné (Barre)': 'pecs deltf;triceps', 'Développé Couché Incliné (Haltère)': 'pecs deltf;triceps', 'Développé Couché Décliné (Barre)': 'pecs;triceps deltf',
    'Chest Press (Machine)': 'pecs;deltf triceps', 'Écarté (Haltère)': 'pecs;deltf', 'Écarté à la Poulie (Vis-à-vis)': 'pecs;deltf', 'Pec Deck (Machine)': 'pecs;deltf', 'Pompes': 'pecs;triceps deltf abdos', 'Dips': 'pecs triceps;deltf',
    'Tractions': 'dorsaux;biceps hautdos avantbras', 'Tractions Supination': 'dorsaux biceps;hautdos avantbras', 'Tirage Poitrine (Poulie)': 'dorsaux;biceps hautdos', 'Tirage Prise Serrée (Poulie)': 'dorsaux;biceps hautdos',
    'Rowing Poulie Assis - Prise en V': 'dorsaux hautdos;biceps traps deltr', 'Rowing Barre T': 'dorsaux hautdos;biceps traps deltr lombaires', 'Rowing Barre': 'dorsaux hautdos;biceps traps deltr lombaires', 'Rowing Haltère Unilatéral': 'dorsaux hautdos;biceps deltr', 'Rowing (Machine)': 'dorsaux hautdos;biceps traps deltr',
    'Pull-over (Poulie)': 'dorsaux;triceps hautdos', 'Soulevé de Terre (Barre)': 'lombaires fessiers ischios;quadris traps dorsaux avantbras adducteurs', 'Extension Lombaire': 'lombaires;fessiers ischios', 'Shrug (Haltère)': 'traps;avantbras',
    'Développé Militaire (Barre)': 'deltf deltm;triceps traps', 'Développé Épaules (Haltère)': 'deltf deltm;triceps traps', 'Développé Épaules (Machine)': 'deltf deltm;triceps', 'Élévation Latérale (Haltère)': 'deltm;traps', 'Élévation Latérale (Poulie)': 'deltm;traps', 'Élévation Frontale (Haltère)': 'deltf;deltm pecs',
    'Oiseau Penché (Haltère)': 'deltr;hautdos traps', 'Oiseau (Machine)': 'deltr;hautdos traps', 'Face Pull (Poulie)': 'deltr hautdos;traps',
    'Curl Biceps (Barre)': 'biceps;avantbras', 'Curl Biceps (Haltère)': 'biceps;avantbras', 'Curl Marteau (Haltère)': 'biceps avantbras', 'Curl Incliné (Haltère)': 'biceps;avantbras', 'Curl Pupitre (Machine)': 'biceps;avantbras', 'Curl Biceps (Poulie)': 'biceps;avantbras',
    'Extension Triceps Poulie Haute': 'triceps', 'Extension Triceps au-dessus de la Tête (Poulie)': 'triceps', 'Barre au Front': 'triceps', 'Extension Triceps (Haltère)': 'triceps', 'Curl Poignets (Barre)': 'avantbras',
    'Extension Mollets Debout (Machine)': 'mollets', 'Extension Mollets Assis (Machine)': 'mollets', 'Relevé de Pointes Debout': 'tibias', 'Flexion du Cou (Disque)': 'cou', 'Extension du Cou (Disque)': 'cou',
    'Développé Couché Prise Serrée': 'triceps;pecs deltf', 'Dips Banc': 'triceps;deltf pecs', 'Farmer Walk': 'avantbras traps;abdos obliques',
    'Crunch': 'abdos;obliques', 'Crunch à la Poulie': 'abdos;obliques', 'Relevé de Jambes Suspendu': 'abdos;obliques avantbras', 'Gainage': 'abdos;obliques lombaires', 'Roue Abdominale': 'abdos;obliques dorsaux', 'Russian Twist': 'obliques;abdos', 'Gainage Latéral': 'obliques;abdos', 'Inclinaison Latérale (Haltère)': 'obliques;lombaires',
    'Squat (Barre)': 'quadris fessiers;adducteurs ischios lombaires', 'Goblet Squat': 'quadris;fessiers adducteurs', 'Front Squat (Barre)': 'quadris;fessiers adducteurs abdos', 'Presse à Cuisses (Machine)': 'quadris;fessiers adducteurs', 'Hack Squat (Machine)': 'quadris;fessiers', 'Leg Extension (Machine)': 'quadris',
    'Fentes (Haltère)': 'quadris fessiers;ischios adducteurs', 'Squat Bulgare (Haltère)': 'quadris fessiers;ischios adducteurs',
    'Soulevé de Terre Roumain (Barre)': 'ischios fessiers;lombaires avantbras', 'Soulevé de Terre Roumain (Haltère)': 'ischios fessiers;lombaires avantbras', 'Leg Curl Allongé (Machine)': 'ischios;mollets', 'Leg Curl Assis (Machine)': 'ischios;mollets',
    'Hip Thrust (Barre)': 'fessiers;ischios quadris', 'Abducteurs (Machine)': 'fessiers', 'Kickback (Poulie)': 'fessiers;ischios', 'Adducteurs (Machine)': 'adducteurs',
    'Course à Pied': ';mollets quadris ischios fessiers', 'Vélo': ';quadris mollets fessiers', 'Rameur': ';dorsaux quadris hautdos biceps', 'Corde à Sauter': ';mollets avantbras'
  };
  function key(n) { return String(n || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); }
  var KEYED = {}; Object.keys(MAP).forEach(function (n) { KEYED[key(n)] = MAP[n]; });
  function ids(s) { return (s || '').split(' ').filter(Boolean); }
  // { main: [zones], help: [zones] }
  function worked(name, muscle) {
    var m = KEYED[key(name)];
    if (m == null) return { main: ids(DEFAULTS[muscle]), help: [] };
    var p = m.split(';'); return { main: ids(p[0]), help: ids(p[1]) };
  }
  // Séances terminées entre deux dates -> par zone : combien de fois, combien de séries, avec quels exercices.
  function tally(logs, from, to, muscleOf) {
    var out = {}; ORDER.forEach(function (id) { out[id] = { times: 0, sets: 0, help: 0, helpSets: 0, days: [], exercises: [], last: '' }; });
    logs.forEach(function (l) {
      if (!l.done) return;
      var inside = l.date >= from && l.date <= to, main = {}, help = {};
      (l.entries || []).forEach(function (en) {
        var n = (en.sets || []).filter(function (s) { return s.ok; }).length; if (!n) return;
        var w = worked(en.name, muscleOf(en.name));
        w.main.forEach(function (id) {
          var z = out[id]; if (l.date <= to && l.date > z.last) z.last = l.date; if (!inside) return;
          main[id] = 1; z.sets += n;
          var x = z.exercises.filter(function (e) { return key(e.name) === key(en.name); })[0];
          if (x) x.sets += n; else z.exercises.push({ name: en.name, sets: n });
        });
        if (inside) w.help.forEach(function (id) { help[id] = 1; out[id].helpSets += n; });
      });
      Object.keys(main).forEach(function (id) { out[id].times++; if (out[id].days.indexOf(l.date) < 0) out[id].days.push(l.date); });
      Object.keys(help).forEach(function (id) { if (!main[id]) out[id].help++; });
    });
    return out;
  }

  // ---------- Affichage ----------
  // Planche au crayon : corps/peau.webp porte le gris du dessin et la part de muscle (l'écart rouge-bleu), corps/zones.png dit à quel muscle appartient chaque point.
  // Une zone travaillée est reteintée, ses tendons restent blancs. Table des zones (lut) : couleur et force, puis survol ou retrait.
  var VS = 'attribute vec3 p;attribute vec3 n;attribute float a;attribute vec2 t;uniform mat4 vp;uniform float mx;varying vec3 N;varying vec3 W;varying float A;varying vec2 T;' +
    'void main(){vec3 q=vec3(p.x*mx,p.y,p.z);W=q;N=vec3(n.x*mx,n.y,n.z);A=a;T=t;gl_Position=vp*vec4(q,1.);}';
  var FS = 'precision highp float;uniform vec3 eye;uniform vec3 L[3];uniform float lift;uniform sampler2D ink;uniform sampler2D zones;uniform sampler2D lut;varying vec3 N;varying vec3 W;varying float A;varying vec2 T;' +
    'vec4 col=vec4(0.);float glow=0.;void look(vec2 u){float z=floor(texture2D(zones,u).r*21.25+.5);vec4 c=texture2D(lut,vec2((z+.5)/32.,.25));col+=vec4(c.rgb*c.a,c.a)*.25;glow+=(texture2D(lut,vec2((z+.5)/32.,.75)).r*2.-1.)*.25;}' +
    'void main(){vec3 n=normalize(N),v=normalize(eye-W);float nv=dot(n,v);if(nv<-.25){n=-n;nv=-nv;}nv=max(nv,0.);vec3 t=texture2D(ink,T).rgb;' +
    // le bord des zones est lissé à l'échelle du pixel affiché
    'STEP vec2 e1=(dx+dy)*.25,e2=(dx-dy)*.25;look(T+e1);look(T-e1);look(T+e2);look(T-e2);' +
    'float g=clamp(((t.r+t.b+2.*t.g)*.25-.15)/.70,0.,1.),m=clamp((t.r-t.b)/.28,0.,1.)*col.a;vec3 but=col.rgb/max(col.a,.001),c=vec3(1.,.992,.978)*g;' +
    'float q=g/.80;vec3 hot=q<1.?but*mix(vec3(q),pow(vec3(q),vec3(.80,1.22,1.32)),.8):mix(but,vec3(1.),min((q-1.)*1.9,1.));c=mix(c,hot,m);' +
    'c=mix(c,mix(vec3(g),vec3(.93),.45),max(-glow,0.)*.62);' +
    // lumière douce de face, bords plus sombres comme un estompage
    'float ao=clamp(A,0.,1.),k=clamp((dot(n,L[0])+.45)/1.45,0.,1.),f=max(dot(n,L[1]),0.),b=max(dot(n,L[2]),0.);float li=(.735+.30*k+.05*f)*mix(.60,1.,smoothstep(.05,.90,ao));' +
    'li*=1.-(.40-.12*lift)*pow(1.-nv,2.3);c=c*li+vec3(.10)*b*lift*pow(1.-nv,2.);c=mix(c,c*c*vec3(1.08,1.,.98),.10);' +
    'gl_FragColor=vec4(clamp(c*(1.+max(glow,0.)*.09),0.,1.),1.);}';
  // Contour : le corps un peu grossi, vu de l'intérieur, dessine un trait fin tout autour.
  var OVS = 'attribute vec3 p;attribute vec3 n;uniform mat4 vp;uniform float mx;uniform float w;void main(){gl_Position=vp*vec4(vec3((p.x+n.x*w)*mx,p.y+n.y*w,p.z+n.z*w),1.);}';
  var OFS = 'precision mediump float;uniform vec3 c;void main(){gl_FragColor=vec4(c,1.);}';
  var SVS = 'attribute vec2 p;uniform mat4 vp;varying vec2 u;void main(){u=p;gl_Position=vp*vec4(p.x*.62,-.948,p.y*.46,1.);}';
  var SFS = 'precision mediump float;varying vec2 u;void main(){float d=length(u);gl_FragColor=vec4(0.,0.,0.,.30*pow(max(0.,1.-d),1.7));}';
  var GREY = [0.985, 0.985, 0.985], SKIN = GREY, MARK = [0.55, 0.58, 0.66];

  function persp(f, a, n, r) { var t = 1 / Math.tan(f / 2); return [t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (r + n) / (n - r), -1, 0, 0, 2 * r * n / (n - r), 0]; }
  function mul(a, b) { var o = new Array(16); for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) { var s = 0; for (var k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function norm(a) { var l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }

  // Fichier : 'MUS4', sommets, triangles, puis positions, triangles, texture et normales (différences sur 16 bits, octets bas puis hauts), ombres, zone de chaque sommet, partie (0 corps, 1 caleçon, 2 yeux).
  function decode(buf) {
    var d = new DataView(buf); if (d.getUint32(0) !== 0x4d555334) throw new Error('corps');
    var nv = d.getUint32(4, true), nf = d.getUint32(8, true), u = new Uint8Array(buf), o = 12, i, k, acc;
    function words(n) { var r = new Int16Array(n); for (var j = 0; j < n; j++) r[j] = u[o + j] | u[o + n + j] << 8; o += n * 2; return r; }
    var pos = new Float32Array(nv * 3), nor = new Int16Array(nv * 4), tex = new Uint16Array(nv * 2), ao = new Uint8Array(nv), zone, part, idx = new Uint16Array(nf * 3), w;
    for (k = 0; k < 3; k++) { w = words(nv); for (acc = 0, i = 0; i < nv; i++) { acc = (acc + w[i]) << 16 >> 16; pos[i * 3 + k] = acc / 32767 * 1.05; } }
    var a = words(nf), b = words(nf), c = words(nf); for (acc = 0, i = 0; i < nf; i++) { acc = (acc + a[i]) & 65535; idx[i * 3] = acc; idx[i * 3 + 1] = acc + b[i]; idx[i * 3 + 2] = acc + c[i]; }
    for (k = 0; k < 2; k++) { w = words(nv); for (acc = 0, i = 0; i < nv; i++) { acc = (acc + w[i]) & 65535; tex[i * 2 + k] = acc; } }
    for (k = 0; k < 3; k++) { w = words(nv); for (acc = 0, i = 0; i < nv; i++) { acc = (acc + w[i]) << 16 >> 16; nor[i * 4 + k] = acc * 16; } }
    for (acc = 0, i = 0; i < nv; i++) { acc = (acc + u[o++]) & 255; ao[i] = acc; }
    zone = u.slice(o, o + nv); part = u.slice(o + nv, o + nv * 2);
    return { nv: nv, nf: nf, pos: pos, nor: nor, tex: tex, ao: ao, zone: zone, part: part, idx: idx, boxes: boxes(pos, zone, nv) };
  }
  function boxes(pos, zone, nv) {
    var b = ZONES.map(function () { return { lo: [9, 9, 9], hi: [-9, -9, -9] }; });
    for (var i = 0; i < nv; i++) for (var k = 0; k < 3; k++) { var z = b[zone[i]], v = pos[i * 3 + k]; if (v < z.lo[k]) z.lo[k] = v; if (v > z.hi[k]) z.hi[k] = v; }
    return b;
  }
  // Rayon -> zone touchée (0 = tête, mains, pieds ; -1 = à côté). Le corps est une moitié et son miroir.
  function hit(m, o, d) {
    var best = 1e9, zone = -1, P = m.pos, I = m.idx;
    for (var side = 1; side >= -1; side -= 2) {
      var ox = o[0] * side, oy = o[1], oz = o[2], dx = d[0] * side, dy = d[1], dz = d[2];
      for (var f = 0; f < I.length; f += 3) {
        var a = I[f] * 3, b = I[f + 1] * 3, c = I[f + 2] * 3, ax = P[a], ay = P[a + 1], az = P[a + 2], e1x = P[b] - ax, e1y = P[b + 1] - ay, e1z = P[b + 2] - az, e2x = P[c] - ax, e2y = P[c + 1] - ay, e2z = P[c + 2] - az;
        var px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (det > -1e-12 && det < 1e-12) continue;
        var inv = 1 / det, tx = ox - ax, ty = oy - ay, tz = oz - az, u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) continue;
        var qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) continue;
        var t = (e2x * qx + e2y * qy + e2z * qz) * inv; if (t > 0 && t < best) { best = t; zone = m.zone[I[f]]; }
      }
    }
    return zone;
  }
  var loading = null;
  function picture(url) { return new Promise(function (ok, no) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { no(new Error('peau')); }; i.src = url; }); }
  function load(url, ink, map) {
    if (!loading) loading = Promise.all([fetch(url).then(function (r) { if (!r.ok || typeof DecompressionStream === 'undefined') throw new Error('corps'); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }).then(decode), picture(ink), picture(map)]).then(function (x) { x[0].ink = x[1]; x[0].map = x[2]; return x[0]; }).catch(function (e) { loading = null; throw e; });
    return loading;
  }

  // options : url, ink, zones, onPick(id|''), onHover(id|''), label
  function viewer(opt) {
    var canvas = document.createElement('canvas'), gl = null, mesh = null, prog, sprog, oprog, lut, table = new Uint8Array(32 * 2 * 4), buf = {}, loc = {}, dirty = true, raf = 0, dead = false;
    canvas.className = 'body3d'; canvas.tabIndex = 0; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', opt.label || '');
    var cam = { yaw: -34, pitch: 4, zoom: 1, y: -0.006, x: 0 }, goal = { yaw: 0, pitch: 3, zoom: 1, y: -0.006, x: 0 }, spin = 0, held = false, calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var cur = ZONES.map(function (z) { return (z.n ? GREY : SKIN).concat(0); }), want = cur.map(function (c) { return c.slice(); }), over = 0;
    if (calm) Object.assign(cam, goal);
    function start() {
      gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: !!opt.keep }); if (!gl) return false;
      var make = function (vs, fs) { var p = gl.createProgram(); [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (x) { var s = gl.createShader(x[0]); gl.shaderSource(s, x[1]); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }); gl.linkProgram(p); return p; };
      var fine = gl.getExtension('OES_standard_derivatives');
      prog = make(VS, (fine ? '#extension GL_OES_standard_derivatives : enable\n' : '') + FS.replace('STEP', fine ? 'vec2 dx=dFdx(T),dy=dFdy(T);' : 'vec2 dx=vec2(.0009,0.),dy=vec2(0.,.0009);')); sprog = make(SVS, SFS); oprog = make(OVS, OFS);
      ['p', 'n', 'a', 't'].forEach(function (k) { loc[k] = gl.getAttribLocation(prog, k); }); ['vp', 'mx', 'eye', 'L', 'lift', 'ink', 'zones', 'lut'].forEach(function (k) { loc[k] = gl.getUniformLocation(prog, k); });
      loc.op = gl.getAttribLocation(oprog, 'p'); loc.on = gl.getAttribLocation(oprog, 'n'); ['vp', 'mx', 'w', 'c'].forEach(function (k) { loc['o_' + k] = gl.getUniformLocation(oprog, k); });
      loc.sp = gl.getAttribLocation(sprog, 'p'); loc.svp = gl.getUniformLocation(sprog, 'vp');
      var up = function (k, target, data) { buf[k] = gl.createBuffer(); gl.bindBuffer(target, buf[k]); gl.bufferData(target, data, gl.STATIC_DRAW); };
      up('p', gl.ARRAY_BUFFER, mesh.pos); up('n', gl.ARRAY_BUFFER, mesh.nor); up('a', gl.ARRAY_BUFFER, mesh.ao); up('t', gl.ARRAY_BUFFER, mesh.tex); up('i', gl.ELEMENT_ARRAY_BUFFER, mesh.idx); up('s', gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
      var tx = gl.createTexture(), an = gl.getExtension('EXT_texture_filter_anisotropic'); gl.bindTexture(gl.TEXTURE_2D, tx); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, mesh.ink); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      // Carte des zones et table des couleurs : lues au point près, sans mélange.
      var near_ = function () { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); };
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, mesh.map); near_();
      lut = gl.createTexture(); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, lut); near_(); gl.activeTexture(gl.TEXTURE0);
      return true;
    }
    function view() {
      var w = canvas.width, h = canvas.height, asp = w / h || 1, fov = 0.42, y = cam.yaw * Math.PI / 180, p = cam.pitch * Math.PI / 180;
      // Tout le corps tient dans le cadre, même étroit.
      var dist = Math.max(1.045, 0.45 / asp) / Math.tan(fov / 2) / cam.zoom + 0.12, at = [cam.x * Math.cos(y), cam.y, -cam.x * Math.sin(y)];
      var dir = [Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)], eye = [at[0] + dir[0] * dist, at[1] + dir[1] * dist, at[2] + dir[2] * dist];
      var f = norm(sub(at, eye)), r = norm(cross(f, [0, 1, 0])), u = cross(r, f);
      var V = [r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, eye), -dot(u, eye), dot(f, eye), 1];
      return { eye: eye, dist: dist, f: f, r: r, u: u, t: Math.tan(fov / 2), asp: asp, vp: mul(persp(fov, asp, Math.max(0.05, dist - 1.6), dist + 1.6), V) };
    }
    function draw() {
      var v = view(), mix3 = function (a, b, c) { return norm([v.r[0] * a + v.u[0] * b - v.f[0] * c, v.r[1] * a + v.u[1] * b - v.f[1] * c, v.r[2] * a + v.u[2] * b - v.f[2] * c]); };
      gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (!opt.keep) {
        gl.useProgram(sprog); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.uniformMatrix4fv(loc.svp, false, v.vp);
        gl.bindBuffer(gl.ARRAY_BUFFER, buf.s); gl.enableVertexAttribArray(loc.sp); gl.vertexAttribPointer(loc.sp, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.disable(gl.BLEND); gl.disableVertexAttribArray(loc.sp);
      }
      gl.enable(gl.DEPTH_TEST);
      var attr = function (at, k, n, type, unit, stride) { gl.bindBuffer(gl.ARRAY_BUFFER, buf[k]); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, n, type, unit, stride, 0); }, s, night = opt.dark && opt.dark() ? 1 : 0;
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf.i);
      // Couleurs des zones : la teinte voulue et sa force (0 = gris du dessin), puis le survol ou le retrait.
      cur.forEach(function (c, i) { var on = Math.min(1, (Math.abs(c[0] - GREY[0]) + Math.abs(c[1] - GREY[1]) + Math.abs(c[2] - GREY[2])) * 3); for (var j = 0; j < 3; j++) table[i * 4 + j] = Math.round(c[j] * 255); table[i * 4 + 3] = Math.round(on * 255); table[(32 + i) * 4] = table[(32 + i) * 4 + 3] = Math.round((c[3] * 0.5 + 0.5) * 255); });
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, lut); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 32, 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, table); gl.activeTexture(gl.TEXTURE0);
      gl.useProgram(prog); attr(loc.p, 'p', 3, gl.FLOAT, false, 0); attr(loc.n, 'n', 3, gl.SHORT, true, 8); attr(loc.a, 'a', 1, gl.UNSIGNED_BYTE, true, 0); attr(loc.t, 't', 2, gl.UNSIGNED_SHORT, true, 0);
      gl.uniformMatrix4fv(loc.vp, false, v.vp); gl.uniform3fv(loc.eye, v.eye); gl.uniform3fv(loc.L, [].concat(mix3(-0.9, 1.2, 2.6), mix3(2.4, 0.4, 1.9), mix3(1.6, 1.5, -2.2))); gl.uniform1f(loc.lift, night);
      gl.uniform1i(loc.ink, 0); gl.uniform1i(loc.zones, 1); gl.uniform1i(loc.lut, 2);
      for (s = 1; s >= -1; s -= 2) { gl.uniform1f(loc.mx, s); gl.drawElements(gl.TRIANGLES, mesh.idx.length, gl.UNSIGNED_SHORT, 0); }
      gl.disableVertexAttribArray(loc.a); gl.disableVertexAttribArray(loc.t);
      gl.useProgram(oprog); attr(loc.op, 'p', 3, gl.FLOAT, false, 0); attr(loc.on, 'n', 3, gl.SHORT, true, 8); gl.uniformMatrix4fv(loc.o_vp, false, v.vp);
      gl.uniform1f(loc.o_w, Math.min(0.0042, (opt.keep ? 1.5 : 1.25) * Math.min(2, canvas.height / (canvas.clientHeight || canvas.height / 2)) * 2 * v.t * v.dist / canvas.height)); gl.uniform3fv(loc.o_c, night ? [0.02, 0.02, 0.02] : [0.13, 0.12, 0.12]);
      gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT); for (s = 1; s >= -1; s -= 2) { gl.frontFace(s > 0 ? gl.CCW : gl.CW); gl.uniform1f(loc.o_mx, s); gl.drawElements(gl.TRIANGLES, mesh.idx.length, gl.UNSIGNED_SHORT, 0); }
      gl.disable(gl.CULL_FACE); gl.frontFace(gl.CCW);
    }
    function frame() {
      raf = 0; if (dead || !gl || !canvas.isConnected) return;
      var w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
      var r = Math.min(2, window.devicePixelRatio || 1); if (canvas.width !== Math.round(w * r) || canvas.height !== Math.round(h * r)) { canvas.width = Math.round(w * r); canvas.height = Math.round(h * r); }
      var moving = false, k = calm ? 1 : 0.13;
      if (!held && Math.abs(spin) > 0.05) { goal.yaw += spin; cam.yaw += spin; spin *= 0.94; moving = true; }
      ['yaw', 'pitch', 'zoom', 'y', 'x'].forEach(function (a) { var g = goal[a] - cam[a]; if (Math.abs(g) > 0.0008) { cam[a] += g * (held && (a === 'yaw' || a === 'pitch') ? 1 : k); moving = true; } });
      cur.forEach(function (c, i) { for (var j = 0; j < 4; j++) { var g = want[i][j] - c[j]; if (Math.abs(g) > 0.003) { c[j] += g * (calm ? 1 : 0.2); moving = true; } else c[j] = want[i][j]; } });
      draw(); if (moving) wake();
    }
    function wake() { if (!raf && !dead) raf = requestAnimationFrame(frame); }
    function zoneAt(e) {
      var b = canvas.getBoundingClientRect(), v = view(), x = ((e.clientX - b.left) / b.width * 2 - 1) * v.t * v.asp, y = (1 - (e.clientY - b.top) / b.height * 2) * v.t;
      var z = hit(mesh, v.eye, norm([v.f[0] + v.r[0] * x + v.u[0] * y, v.f[1] + v.r[1] * x + v.u[1] * y, v.f[2] + v.r[2] * x + v.u[2] * y])); return z > 0 ? ZONES[z].id : '';
    }
    var down = null, hoverRaf = 0;
    canvas.addEventListener('pointerdown', function (e) { if (e.button || !mesh) return; down = { x: e.clientX, y: e.clientY, far: 0, touch: e.pointerType === 'touch', lx: e.clientX, ly: e.clientY, t: performance.now() }; held = true; spin = 0; goal.yaw = cam.yaw; goal.pitch = cam.pitch; try { canvas.setPointerCapture(e.pointerId); } catch (x) {} canvas.dataset.held = 'true'; });
    canvas.addEventListener('pointermove', function (e) {
      if (!mesh) return;
      if (down) {
        var dx = e.clientX - down.lx, dy = e.clientY - down.ly; down.lx = e.clientX; down.ly = e.clientY; down.far = Math.max(down.far, Math.hypot(e.clientX - down.x, e.clientY - down.y));
        if (down.far > 5) { goal.yaw -= dx * 0.45; if (!down.touch) goal.pitch = Math.max(-28, Math.min(40, goal.pitch + dy * 0.25)); spin = -dx * 0.45 * 0.6 + spin * 0.4; down.t = performance.now(); wake(); }
      } else if (e.pointerType === 'mouse' && !hoverRaf) hoverRaf = requestAnimationFrame(function () { hoverRaf = 0; if (down || !canvas.isConnected) return; var id = zoneAt(e), n = id ? BY[id].n : 0; if (n !== over) { over = n; canvas.style.cursor = n ? 'pointer' : ''; paint(); if (opt.onHover) opt.onHover(id); } });
    });
    var up = function (e) { if (!down) return; var d = down; down = null; held = false; delete canvas.dataset.held; if (calm || performance.now() - d.t > 60) spin = 0; if (e.type === 'pointerup' && d.far <= 5) { spin = 0; opt.onPick && opt.onPick(zoneAt(e)); } else if (opt.onSpin && d.far > 5) opt.onSpin(); wake(); };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('pointerleave', function () { if (over && !down) { over = 0; paint(); if (opt.onHover) opt.onHover(''); } });
    canvas.addEventListener('keydown', function (e) { var s = { ArrowLeft: 20, ArrowRight: -20 }[e.key]; if (s) { e.preventDefault(); goal.yaw += s; wake(); } });
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); gl = null; });
    canvas.addEventListener('webglcontextrestored', function () { try { start(); wake(); } catch (x) {} });
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(wake).observe(canvas);
    var last = { colors: {}, picked: '' };
    function paint() {
      ZONES.forEach(function (z) { if (!z.n) return; var c = (last.colors[z.id] || GREY).slice(0, 3), glow = 0; if (last.picked === z.id && !last.colors[z.id]) c = MARK.slice(); if (last.picked && last.picked !== z.id) glow = -1; if (over === z.n) glow = 0.9; want[z.n] = c.concat(glow); }); wake();
    }
    function near(yaw) { return cam.yaw + ((yaw - cam.yaw) % 360 + 540) % 360 - 180; }
    var api = {
      canvas: canvas,
      ready: load(opt.url, opt.ink, opt.zones).then(function (m) { mesh = m; if (!start()) throw new Error('webgl'); wake(); return api; }),
      // colors : { zone: [r, v, b] } entre 0 et 1 ; picked : zone choisie
      show: function (colors, picked) { last = { colors: colors || {}, picked: picked || '' }; paint(); },
      turn: function (yaw) { spin = 0; goal.yaw = near(yaw); goal.pitch = 3; wake(); },
      // Tourne vers une zone et s'en approche ; sans zone, revient au corps entier.
      focus: function (id, near_) {
        spin = 0; if (!id || !mesh) { goal.zoom = 1; goal.y = -0.006; goal.x = 0; goal.pitch = 3; wake(); return; }
        var z = BY[id], b = mesh.boxes[z.n]; goal.yaw = near(z.yaw); goal.pitch = 4;
        var tall = b.hi[1] - b.lo[1], k = Math.max(1, Math.min(near_ || 1.45, 1.5 / Math.max(tall, 0.5)));
        goal.zoom = k; goal.y = (b.lo[1] + b.hi[1]) / 2 * (1 - 1 / k) * (near_ ? 1.6 : 1.25);
        // La tête ou les pieds restent entiers quand on s'approche du haut ou du bas du corps.
        var mid = (b.lo[1] + b.hi[1]) / 2, half = 1.045 / k; if (mid > 0.3) goal.y = Math.max(goal.y, 0.99 - half); if (mid < -0.4) goal.y = Math.min(goal.y, half - 1); wake();
      },
      wake: wake,
      // Image fixe d'un muscle (sert à fabriquer corps/*.webp).
      still: function (id, size, colors) {
        var z = BY[id], b = mesh.boxes[z.n], cy = (b.lo[1] + b.hi[1]) / 2, cx = (Math.abs(b.lo[0]) + Math.abs(b.hi[0])) / 2, tall = Math.max(b.hi[1] - b.lo[1], 0.34), side = ['pecs', 'traps', 'hautdos', 'dorsaux', 'lombaires', 'abdos', 'obliques', 'adducteurs', 'fessiers', 'quadris', 'ischios', 'mollets', 'tibias', 'cou'].indexOf(id) >= 0;
        canvas.width = canvas.height = size; cam.yaw = z.yaw; cam.pitch = 4; cam.y = cy; cam.x = side ? 0 : cx * Math.cos(z.yaw * Math.PI / 180); cam.zoom = Math.min(4, 2.5 / (tall * 1.5 + 0.18));
        last = { colors: colors, picked: '' }; paint(); cur = want.map(function (c) { return c.slice(); }); draw(); return canvas.toDataURL('image/webp', 0.86);
      }
    };
    return api;
  }
  return { zones: ZONES, by: BY, order: ORDER, map: MAP, defaults: DEFAULTS, worked: worked, tally: tally, decode: decode, hit: hit, viewer: viewer };
});
