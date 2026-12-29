// The rifle held in the arena and its skins. Shape, colours and patterns are original: a short rifle with the magazine behind the grip, drawn from a few cut plates, painted by a shader. No picture is loaded.
// Used by aim.js (in the hand) and index.html (the skin picker).
(function (root, factory) { var api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; else root.Rifle = api; })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // body, accent, metal, light (what glows), pattern, how much the light moves, pitch of the shot
  var SKINS = {
    graphite: { name: 'Graphite', what: 'Plain and quiet', c: ['#3b4048', '#23262b', '#7d858f', '#e8edf2'], p: 0, m: 0, tone: 1 },
    ember: { name: 'Ember Fold', what: 'Folded plates, heat in the creases', c: ['#5a1f1c', '#241214', '#b98a62', '#ff7a2e'], p: 1, m: 0.7, tone: 0.88 },
    melt: { name: 'Meltwater', what: 'Water running to the muzzle', c: ['#dfeef2', '#1d5f7a', '#a9c3cc', '#4fd8ff'], p: 2, m: 1, tone: 1.12 },
    north: { name: 'Northern Sky', what: 'A night with green curtains', c: ['#141a3a', '#0c1024', '#6a74a8', '#62ffb8'], p: 3, m: 1, tone: 1.05 },
    koi: { name: 'Koi Pond', what: 'White scales, orange spots', c: ['#f6f1e7', '#20323c', '#c9b48a', '#ff6a3c'], p: 4, m: 0, tone: 1 },
    brass: { name: 'Brass Clock', what: 'Turned metal and rings', c: ['#b58a3c', '#3a2a18', '#e6c884', '#fff0b8'], p: 5, m: 0.3, tone: 0.82 },
    market: { name: 'Night Market', what: 'Lit signs after the rain', c: ['#241335', '#120a1c', '#8d79b8', '#ff4fc3'], p: 6, m: 1, tone: 1.2 },
    moss: { name: 'Circuit Moss', what: 'Green grown over old wiring', c: ['#4c6b45', '#262b22', '#a99c78', '#d6ff5e'], p: 7, m: 0.6, tone: 0.94 }
  };
  var IDS = Object.keys(SKINS);
  function rgb(h) { var n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }

  // ---------- shape: forward is -z, up is y, in metres ----------
  function push(out, a, b, c, mat) { var u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(n[0], n[1], n[2]); if (l < 1e-12) return; [a, b, c].forEach(function (p) { out.push(p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l, mat); }); }
  // A convex plate given by its side view (forward, up), as thick as 2w, its edges cut by "cut".
  function plate(out, side, w, cut, mat, x0) {
    var area = 0, n = side.length, i; for (i = 0; i < n; i++) { var p = side[i], q = side[(i + 1) % n]; area += p[0] * q[1] - q[0] * p[1]; } if (area < 0) side = side.slice().reverse();
    var cx = 0, cy = 0; side.forEach(function (s) { cx += s[0] / n; cy += s[1] / n; }); var inner = side.map(function (s) { var d = Math.hypot(s[0] - cx, s[1] - cy) || 1, k = Math.max(0.3, 1 - cut * 1.3 / d); return [cx + (s[0] - cx) * k, cy + (s[1] - cy) * k]; }), at = function (s, x) { return [x + (x0 || 0), s[1], -s[0]]; };
    for (i = 0; i < n; i++) { var j = (i + 1) % n, a = side[i], b = side[j], c = inner[i], d = inner[j], e = w - cut;
      push(out, at(a, -e), at(b, -e), at(b, e), mat); push(out, at(a, -e), at(b, e), at(a, e), mat); push(out, at(a, e), at(b, e), at(d, w), mat); push(out, at(a, e), at(d, w), at(c, w), mat); push(out, at(b, -e), at(a, -e), at(c, -w), mat); push(out, at(b, -e), at(c, -w), at(d, -w), mat);
      if (i && i < n - 1) { push(out, at(inner[0], w), at(inner[i], w), at(inner[i + 1], w), mat); push(out, at(inner[0], -w), at(inner[i + 1], -w), at(inner[i], -w), mat); } }
  }
  function tube(out, f0, f1, y, r0, r1, seg, mat) { for (var i = 0; i < seg; i++) { var a = i / seg * 6.2832, b = (i + 1) / seg * 6.2832, p = function (f, r, t) { return [Math.cos(t) * r, y + Math.sin(t) * r, -f]; }; push(out, p(f0, r0, a), p(f1, r1, b), p(f1, r1, a), mat); push(out, p(f0, r0, a), p(f0, r0, b), p(f1, r1, b), mat); push(out, [0, y, -f1], p(f1, r1, a), p(f1, r1, b), mat); push(out, [0, y, -f0], p(f0, r0, b), p(f0, r0, a), mat); } }
  function arm(out, a, b, ra, rb, mat) { var d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(d[0], d[1], d[2]), y = d.map(function (v) { return v / l; }), t = Math.abs(y[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], x = [y[1] * t[2] - y[2] * t[1], y[2] * t[0] - y[0] * t[2], y[0] * t[1] - y[1] * t[0]], q = Math.hypot(x[0], x[1], x[2]); x = x.map(function (v) { return v / q; }); var z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], S = 14, R = [], k;
    for (k = 0; k <= 5; k++) R.push([a, ra * Math.sin(k / 5 * 1.5708), -ra * Math.cos(k / 5 * 1.5708)]); for (k = 0; k <= 5; k++) R.push([b, rb * Math.cos(k / 5 * 1.5708), rb * Math.sin(k / 5 * 1.5708)]);
    var P = function (r, i) { var u = i / S * 6.2832; return [0, 1, 2].map(function (m) { return r[0][m] + (x[m] * Math.cos(u) + z[m] * Math.sin(u)) * r[1] + y[m] * r[2]; }); }; for (k = 0; k < R.length - 1; k++) for (var i = 0; i < S; i++) { push(out, P(R[k], i), P(R[k + 1], i + 1), P(R[k + 1], i), mat); push(out, P(R[k], i), P(R[k], i + 1), P(R[k + 1], i + 1), mat); } }
  // Materials: 0 body, 1 accent, 2 metal, 3 light, 4 glove, 5 sleeve.
  function shape(hands) {
    var o = [];
    plate(o, [[-0.2, 0.012], [-0.2, 0.052], [-0.13, 0.078], [0.12, 0.078], [0.17, 0.05], [0.17, 0.012], [0.1, 0], [-0.12, 0]], 0.026, 0.007, 0);
    plate(o, [[0.16, 0.014], [0.16, 0.066], [0.36, 0.058], [0.4, 0.042], [0.39, 0.02], [0.2, 0.004]], 0.022, 0.008, 0);
    plate(o, [[-0.3, -0.03], [-0.31, 0.058], [-0.19, 0.066], [-0.19, 0.004]], 0.021, 0.006, 1); plate(o, [[-0.325, -0.045], [-0.335, 0.062], [-0.305, 0.064], [-0.295, -0.04]], 0.023, 0.005, 2);
    plate(o, [[-0.12, 0.076], [-0.1, 0.09], [0.26, 0.086], [0.3, 0.07], [0.3, 0.06], [-0.12, 0.06]], 0.011, 0.003, 1);
    for (var i = 0; i < 9; i++) plate(o, [[-0.085 + i * 0.038, 0.086], [-0.085 + i * 0.038, 0.094], [-0.066 + i * 0.038, 0.094], [-0.066 + i * 0.038, 0.086]], 0.009, 0.002, 2);
    plate(o, [[-0.03, 0.092], [-0.02, 0.122], [0.03, 0.122], [0.042, 0.092]], 0.013, 0.004, 1); plate(o, [[-0.022, 0.1], [-0.016, 0.117], [0.026, 0.117], [0.034, 0.1]], 0.0142, 0.001, 3);
    plate(o, [[-0.15, 0.004], [-0.17, -0.12], [-0.12, -0.128], [-0.085, 0.004]], 0.013, 0.004, 1); plate(o, [[-0.158, -0.092], [-0.162, -0.108], [-0.12, -0.114], [-0.116, -0.098]], 0.0142, 0.001, 3);
    plate(o, [[0.0, 0.004], [-0.04, -0.092], [-0.002, -0.1], [0.044, 0.004]], 0.013, 0.005, 1); plate(o, [[0.044, 0.004], [0.06, -0.034], [0.07, -0.034], [0.088, 0.004], [0.08, 0.004], [0.066, -0.026], [0.054, 0.004]].slice(0, 4), 0.004, 0.001, 2);
    plate(o, [[0.21, 0.004], [0.2, -0.05], [0.235, -0.056], [0.27, 0.008]], 0.012, 0.004, 1);
    tube(o, 0.38, 0.52, 0.036, 0.0095, 0.0095, 14, 2); tube(o, 0.5, 0.565, 0.036, 0.0155, 0.0135, 8, 1); tube(o, 0.535, 0.543, 0.036, 0.0162, 0.0162, 8, 3);
    [-1, 1].forEach(function (s) { plate(o, [[-0.1, 0.034], [-0.09, 0.042], [0.13, 0.042], [0.14, 0.034]], 0.0012, 0.0004, 3, s * 0.0262); plate(o, [[0.2, 0.032], [0.21, 0.04], [0.345, 0.037], [0.35, 0.03]], 0.0012, 0.0004, 3, s * 0.0222); plate(o, [[-0.17, 0.016], [-0.17, 0.046], [-0.125, 0.056], [-0.125, 0.016]], 0.0025, 0.001, 2, s * 0.0262); });
    if (hands) { arm(o, [0.012, -0.04, 0.012], [0.06, -0.2, 0.34], 0.036, 0.052, 5); arm(o, [-0.016, -0.03, -0.012], [0.02, -0.05, 0.02], 0.024, 0.032, 4); arm(o, [0.02, -0.022, -0.012], [-0.022, -0.03, -0.034], 0.013, 0.011, 4); arm(o, [0.02, -0.046, -0.01], [-0.022, -0.054, -0.022], 0.013, 0.011, 4); arm(o, [0.02, -0.07, 0], [-0.02, -0.076, -0.012], 0.012, 0.01, 4); arm(o, [0.024, 0.006, 0.0], [0.026, 0.01, -0.07], 0.012, 0.009, 4);
      arm(o, [-0.05, -0.052, -0.24], [-0.24, -0.24, 0.12], 0.036, 0.052, 5); arm(o, [-0.03, -0.034, -0.27], [-0.04, -0.05, -0.215], 0.028, 0.03, 4); [0, 1, 2, 3].forEach(function (k) { arm(o, [-0.026, -0.03, -0.212 - k * 0.024], [0.02, -0.004 - (k === 3 ? 0.004 : 0), -0.216 - k * 0.024], 0.0125, 0.0105, 4); }); arm(o, [-0.034, -0.016, -0.24], [-0.029, 0.03, -0.262], 0.013, 0.0105, 4); }
    return new Float32Array(o);
  }

  // ---------- paint ----------
  var VS = '#version 300 es\nlayout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in float m;uniform mat4 V,M;out vec3 P,N,E;flat out int K;void main(){vec4 w=M*vec4(p,1.);P=p;N=mat3(M)*n;E=w.xyz;K=int(m+.5);gl_Position=V*w;}';
  var FS = '#version 300 es\nprecision highp float;in vec3 P,N,E;flat in int K;out vec4 o;uniform vec3 a,b,c,g;uniform int pat;uniform float t,flash,dim;' +
    'float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}float fb(vec2 p){return ns(p)*.5+ns(p*2.1+7.)*.3+ns(p*4.3+3.)*.2;}' +
    'vec4 cell(vec2 p){vec2 i=floor(p),f=fract(p);float d1=9.,d2=9.;vec2 id=i;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 q=vec2(x,y),r=q+vec2(h1(i+q),h1(i+q+31.))-f;float d=dot(r,r);if(d<d1){d2=d1;d1=d;id=i+q;}else if(d<d2)d2=d;}return vec4(sqrt(d2)-sqrt(d1),h1(id+5.),id);}' +
    'void main(){vec3 n=normalize(N),v=normalize(-E),q=vec3(-P.z,P.y,P.x);vec2 u=q.xy;vec3 col=K==0?a:K==1?b:K==2?c:K==3?g:K==4?vec3(.115,.12,.135):vec3(.2,.215,.24);float lit=0.,gl=K==2?.75:K==0?.4:K==4?.12:K==5?.06:.25;' +
    'if(K==0||K==1){if(pat==1){vec4 k=cell(u*vec2(19.,26.));col*=.72+.62*k.y;float e=smoothstep(.09,.0,k.x);lit=e*(.35+.65*sin(t*1.7+k.y*9.+u.x*14.)*.5+.32);}' +
    'else if(pat==2){float w=u.x*9.-t*.22,f=fb(vec2(w,u.y*30.+sin(w*2.)*.8));float s=smoothstep(.46,.6,f);col=mix(col,K==0?b*1.25:a*.55,s*.85);lit=smoothstep(.05,.0,abs(f-.5))*.55;}' +
    'else if(pat==3){float f=fb(vec2(u.x*7.+t*.09,1.));float y=(u.y-.0)/.08;float k=exp(-pow((y-f*1.3)*2.1,2.))*(.5+.5*ns(vec2(u.x*90.,t*.5)));col=mix(col,g,k*.55);col+=vec3(.35,.1,.5)*exp(-pow((y-f*1.3-.45)*2.4,2.))*.5;lit=k*.35;vec2 s=floor(u*520.);col+=step(.9965,h1(s))*(.6+.4*sin(t*2.+h1(s+2.)*20.));}' +
    'else if(pat==4){float f=fb(u*vec2(15.,24.)+3.);vec2 s=vec2(u.x*70.+.5*mod(floor(u.y*95.),2.),u.y*95.);float r=length(fract(s)-vec2(.5,1.));col*=1.-.16*smoothstep(.44,.52,r)*float(K==0);if(K==0){col=mix(col,g,smoothstep(.53,.56,f));col=mix(col,vec3(.09,.1,.12),smoothstep(.66,.68,fb(u*vec2(19.,31.)+11.)));}gl=.7;}' +
    'else if(pat==5){float r=1e3;for(int i=0;i<5;i++){vec2 k=u-vec2(-.13+float(i)*.095,.036);r=min(r,length(k));}float s=.5+.5*sin(r*900.);col*=.8+.3*s*float(K==0);col*=.92+.16*ns(vec2(u.x*22.,u.y*900.));lit=smoothstep(.0016,.0,abs(r-.02))*.35*float(K==0);gl=.95;}' +
    'else if(pat==6){vec2 s=u*vec2(24.,48.),i=floor(s),f=fract(s);float k=h1(i+3.),on=step(.55,k)*step(.12,f.x)*step(f.x,.88)*step(.2,f.y)*step(f.y,.8);float e=on*(1.-step(.2,f.x)*step(f.x,.8)*step(.32,f.y)*step(f.y,.68)*step(.75,k));vec3 z=k>.85?vec3(.2,.95,1.):k>.7?vec3(1.,.8,.25):g;float fl=.75+.25*step(.12,fract(t*(.4+k)+k*7.));col=mix(col,z*fl,e*float(K==0)*.9);lit=e*float(K==0)*.5*fl;col+=.05*ns(vec2(u.x*200.,u.y*20.));gl=.8;}' +
    'else if(pat==7){float f=fb(u*vec2(26.,34.));vec2 s=u*vec2(46.,60.),i=floor(s),k=fract(s)-.5;float r=h1(i),l=min(r<.5?abs(k.x):abs(k.y),length(k)-.12);float w=smoothstep(.1,.03,l)*step(f,.52);col=mix(vec3(.2,.19,.16),col*(.6+.9*ns(u*320.)),smoothstep(.42,.55,f));col=mix(col,g*.75,w*.75);lit=w*.45*(.5+.5*sin(t*1.4-u.x*30.));gl=.12;}}' +
    'if(K==3)lit=.85+.15*sin(t*2.2);if(K==2)col*=.9+.14*ns(vec2(u.x*30.,u.y*700.));if(K==5)col*=.86+.2*ns(P.xy*260.);' +
    'float L=max(dot(n,normalize(vec3(-.35,.85,.45))),0.),B=max(dot(n,normalize(vec3(.7,.1,.5))),0.);vec3 r=reflect(-v,n);float sp=pow(max(dot(r,normalize(vec3(-.35,.85,.45))),0.),mix(8.,60.,gl)),sky=smoothstep(-.3,.9,r.y),fr=pow(1.-max(dot(n,v),0.),4.);' +
    'vec3 x=col*(.34+.68*L+.16*B)+col*sky*gl*.35+vec3(1.)*sp*gl*.55+vec3(.8,.88,1.)*fr*.14;x*=dim;x=mix(x,g*1.12+.06,clamp(lit,0.,1.));x+=vec3(1.,.72,.35)*flash*.55*max(0.,dot(n,normalize(vec3(0.,.3,-1.)))+.35);o=vec4(pow(x,vec3(.94)),1.);}';
  var FV = '#version 300 es\nuniform mat4 V;uniform vec4 at;uniform float s;out vec2 q;void main(){vec2 c=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.;q=c;vec4 p=V*vec4(at.xyz,1.);gl_Position=p+vec4(c*s*vec2(at.w,1.)*p.w,0.,0.);}', FF = '#version 300 es\nprecision highp float;in vec2 q;out vec4 o;uniform vec3 g;uniform float k,seed;void main(){float r=length(q),a=atan(q.y,q.x),s=.42+.3*sin(a*5.+seed)*sin(a*3.+seed*2.);float f=smoothstep(s,.0,r)*k+exp(-r*r*18.)*k;o=vec4(mix(g,vec3(1.,.95,.8),smoothstep(.45,.0,r)),clamp(f,0.,1.));}';

  function mul(a, b) { var o = new Float32Array(16); for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; }
  function move(x, y, z) { return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]); }
  function turn(axis, a) { var c = Math.cos(a), s = Math.sin(a); return new Float32Array(axis === 'x' ? [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1] : axis === 'y' ? [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1] : [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); }
  function lens(fov, aspect) { var f = 1 / Math.tan(fov * Math.PI / 360), n = 0.02, z = 6, o = new Float32Array(16); o[0] = f / aspect; o[5] = f; o[10] = (z + n) / (n - z); o[11] = -1; o[14] = 2 * z * n / (n - z); return o; }
  function Maker(gl, hands) {
    var link = function (v, f) { var p = gl.createProgram(); [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].forEach(function (s) { var x = gl.createShader(s[0]); gl.shaderSource(x, s[1]); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); }); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; };
    var P = link(VS, FS), F = link(FV, FF), u = {}, w = {}, v = shape(hands), va = gl.createVertexArray(), none = gl.createVertexArray(), b = gl.createBuffer(); ['V', 'M', 'a', 'b', 'c', 'g', 'pat', 't', 'flash', 'dim'].forEach(function (k) { u[k] = gl.getUniformLocation(P, k); }); ['V', 'at', 's', 'g', 'k', 'seed'].forEach(function (k) { w[k] = gl.getUniformLocation(F, k); });
    gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW); [[0, 3, 0], [1, 3, 12], [2, 1, 24]].forEach(function (x) { gl.enableVertexAttribArray(x[0]); gl.vertexAttribPointer(x[0], x[1], gl.FLOAT, false, 28, x[2]); }); gl.bindVertexArray(null);
    return { count: v.length / 21, paint: function (skin, V, M, o) { var s = SKINS[skin] || SKINS.graphite, k = s.c.map(rgb); gl.useProgram(P); gl.bindVertexArray(va); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.uniformMatrix4fv(u.V, false, V); gl.uniformMatrix4fv(u.M, false, M); ['a', 'b', 'c', 'g'].forEach(function (n, i) { gl.uniform3fv(u[n], k[i]); }); gl.uniform1i(u.pat, s.p); gl.uniform1f(u.t, o.t * s.m); gl.uniform1f(u.flash, o.flash || 0); gl.uniform1f(u.dim, o.dim || 1); gl.drawArrays(gl.TRIANGLES, 0, v.length / 7);
      if (o.flash > 0.02) { var a = [0, 0.036, -0.6, 1], p = [0, 1, 2].map(function (r) { return M[r] * a[0] + M[4 + r] * a[1] + M[8 + r] * a[2] + M[12 + r]; }); gl.useProgram(F); gl.bindVertexArray(none); gl.enable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(false); gl.uniformMatrix4fv(w.V, false, V); gl.uniform4f(w.at, p[0], p[1], p[2], 1 / o.aspect); gl.uniform1f(w.s, 0.17 + 0.05 * o.flash); gl.uniform3fv(w.g, s.p ? k[3] : [1, 0.7, 0.3]); gl.uniform1f(w.k, o.flash * 0.9); gl.uniform1f(w.seed, o.seed || 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); } } };
  }
  // In the hand. o: skin, aspect, t (seconds), kick 0..1, flash 0..1, sway [x, y], bob, look (inspecting, 0..1), night
  function Hand(gl) { var g = Maker(gl, true); return { draw: function (o) {
    var k = o.kick, i = o.look || 0, e = i * i * (3 - 2 * i), M = move(0.172 - 0.115 * e + o.sway[0] * 0.02 + Math.sin(o.bob) * 0.004, -0.196 + 0.074 * e + o.sway[1] * 0.02 - Math.abs(Math.cos(o.bob)) * 0.004, -0.45 + 0.034 * k); M = mul(M, turn('y', 0.045 + o.sway[0] * 0.07 + e * 0.95)); M = mul(M, turn('x', 0.02 + k * 0.05 - o.sway[1] * 0.05 + e * 0.12)); M = mul(M, turn('z', o.sway[0] * 0.05 + e * 0.35)); gl.clear(gl.DEPTH_BUFFER_BIT); g.paint(o.skin, lens(52, o.aspect), M, { t: o.t, flash: o.flash, aspect: o.aspect, seed: o.seed, dim: o.night ? 0.86 : 1 }); } }; }
  // One hidden drawing surface shared by the whole picker: each skin is painted on it, then copied.
  var shop = null;
  function preview(canvas, skin, t, spin) {
    if (!shop) { var c = document.createElement('canvas'), gl = c.getContext('webgl2', { antialias: true, alpha: true, preserveDrawingBuffer: true, premultipliedAlpha: false }); if (!gl) return false; try { shop = { c: c, gl: gl, g: Maker(gl, false) }; } catch (e) { shop = { bad: true }; } c.addEventListener('webglcontextlost', function () { shop = null; }); }
    if (shop.bad) return false; var W = canvas.width, H = canvas.height, g = shop.gl; if (shop.c.width !== W || shop.c.height !== H) { shop.c.width = W; shop.c.height = H; } g.viewport(0, 0, W, H); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    var a = W / H, M = mul(mul(move(0, 0.012, -4), mul(turn('x', 0.16), turn('y', Math.PI / 2 + 0.22 + (spin || 0)))), move(0, 0.004, 0.115)); shop.g.paint(skin, lens(2 * Math.atan(0.495 / 4 / a) * 180 / Math.PI, a), M, { t: t || 0, aspect: a }); var x = canvas.getContext('2d'); x.clearRect(0, 0, W, H); x.drawImage(shop.c, 0, 0); return true;
  }
  function done() { if (shop && shop.gl) { var x = shop.gl.getExtension('WEBGL_lose_context'), s = shop; shop = null; if (x) x.loseContext(); s = null; } }
  return { SKINS: SKINS, IDS: IDS, shape: shape, Hand: Hand, preview: preview, done: done };
});
