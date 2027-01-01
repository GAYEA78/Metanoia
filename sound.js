// What the arena sounds like: gunshots, steps heard from where they are, echoes of the place. Every sound was synthesized for this app (arena/sounds.bin). Used by aim.js.
(function (root) {
  'use strict';
  function Sounds(volume) {
    var AC = root.AudioContext || root.webkitAudioContext, ctx = null, out = null, room = null, yard = null, buf = {}, inside = 0, wind = null, asked = false, shots = 0, last = {}, busy = 0;
    function ready() {
      if (!AC || volume <= 0) return false; if (!ctx) {
        ctx = new AC({ latencyHint: 'interactive' }); var lid = ctx.createDynamicsCompressor(); lid.threshold.value = -9; lid.knee.value = 6; lid.ratio.value = 8; lid.attack.value = 0.002; lid.release.value = 0.12; out = ctx.createGain(); out.gain.value = volume * 1.5; out.connect(lid); lid.connect(ctx.destination);
        room = ctx.createGain(); yard = ctx.createGain(); room.gain.value = 0; yard.gain.value = 1;
      } if (ctx.state === 'suspended') ctx.resume(); if (!asked && root.Scene) { asked = true; root.Scene.file('sounds.bin').then(open, function () { asked = false; }); } return true;
    }
    function open(b) {
      if (!ctx) return; var dv = new DataView(b), hl = dv.getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, hl))), c = ctx; Object.keys(h).forEach(function (k) { c.decodeAudioData(b.slice(4 + hl + h[k][0], 4 + hl + h[k][0] + h[k][1]), function (x) {
        if (ctx !== c) return; buf[k] = x; if (k === 'ir_in' || k === 'ir_out') { var v = c.createConvolver(); v.normalize = false; v.buffer = x; var g = c.createGain(); g.gain.value = k === 'ir_in' ? 0.09 : 0.11; (k === 'ir_in' ? room : yard).connect(v); v.connect(g); g.connect(out); } }, function () {}); });
    }
    // Little clicks and bells of the page itself.
    function tone(f, to, len, gain, type, late) { if (!ready()) return; var t = ctx.currentTime + (late || 0), o = ctx.createOscillator(), g = ctx.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain * 0.66, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.02); }
    // o: gain, rate, at [x, y, z], wall (something stands between), wet (share sent to the echo), late
    function play(name, o) {
      o = o || {}; if (!ready() || !buf[name]) return null; if (busy > 40) return null; var s = ctx.createBufferSource(), g = ctx.createGain(), end = g, t = ctx.currentTime + (o.late || 0); s.buffer = buf[name]; s.playbackRate.value = o.rate || 1; g.gain.value = o.gain == null ? 1 : o.gain; s.connect(g);
      if (o.wall) { var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 950; g.connect(f); end = f; g.gain.value *= 0.62; }
      if (o.at) { var p = ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = o.near || 2.5; p.rolloffFactor = o.fall || 1.1; p.maxDistance = 120; if (p.positionX) { p.positionX.value = o.at[0]; p.positionY.value = o.at[1]; p.positionZ.value = o.at[2]; } else p.setPosition(o.at[0], o.at[1], o.at[2]); end.connect(p); end = p; }
      end.connect(out); var w = o.wet == null ? 0.5 : o.wet; if (w) { var q = ctx.createGain(); q.gain.value = w; end.connect(q); q.connect(room); q.connect(yard); } busy++; s.onended = function () { busy--; }; s.start(t); return s;
    }
    function one(name, n) { var k; do k = Math.floor(Math.random() * n); while (n > 1 && k === last[name]); last[name] = k; return name + k; } function near(a) { return 1 + (Math.random() - 0.5) * 2 * a; }
    var reloading = null;
    return {
      ready: ready,
      // Where the ears are, and how closed the place is (0 open sky, 1 under a roof).
      place: function (e, yaw, closed) { if (!ctx) return; var l = ctx.listener, r = yaw * Math.PI / 180, x = Math.sin(r), z = -Math.cos(r); if (l.positionX) { l.positionX.value = e[0]; l.positionY.value = e[1]; l.positionZ.value = e[2]; l.forwardX.value = x; l.forwardY.value = 0; l.forwardZ.value = z; l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0; } else { l.setPosition(e[0], e[1], e[2]); l.setOrientation(x, 0, z, 0, 1, 0); } inside += (closed - inside) * 0.15; room.gain.value = inside; yard.gain.value = 1 - inside * 0.85; if (wind) wind.g.gain.value = 0.1 * (1 - inside * 0.75); },
      wind: function (on) { if (on && !wind && ready() && buf.wind) { var s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf.wind; s.loop = true; g.gain.value = 0.1; s.connect(g); g.connect(out); s.start(); wind = { s: s, g: g }; } else if (!on && wind) { try { wind.s.stop(); } catch (e) {} wind = null; } },
      shot: function (k) { if (!play('shot' + shots++ % 4, { gain: 0.62, rate: (1 + ((k || 1) - 1) * 0.35) * near(0.015), wet: 0.55 })) { tone(170, 60, 0.08, 0.35, 'triangle'); } },
      foeShot: function (at, wall, far) { play(one('shot', 4), { gain: 0.95 * Math.max(0, 1 - far / 34), at: at, wall: wall, near: 5, wet: 0.6, rate: 0.96 * near(0.02) }); play(one('far', 3), { gain: 1.15 * Math.min(1, 0.25 + far / 24), at: at, wall: wall, near: 9, fall: 0.75, wet: 0.5, rate: near(0.03) }); },
      step: function (kind, at, gain, wall) { play(one(kind, 5), { gain: (at ? 1.5 : 0.24) * (gain || 1), at: at, wall: wall, near: 2.2, fall: 1.15, rate: near(0.07), wet: 0.35 }); },
      wall: function (at) { play(one('wall', 3), { gain: 0.55, at: at, near: 3, rate: near(0.08), wet: 0.4 }); }, whizz: function (at) { play(one('whizz', 2), { gain: 0.9, at: at, near: 2, rate: near(0.1), wet: 0.1 }); },
      head: function () { if (!play('head', { gain: 0.55, wet: 0.15, rate: near(0.01) })) { tone(990, 0, 0.09, 0.3); tone(1485, 0, 0.12, 0.22, 'sine', 0.03); } }, body: function () { if (!play('body', { gain: 0.55, wet: 0.1, rate: near(0.06) })) tone(240, 160, 0.06, 0.25, 'square'); }, fall: function (at) { play('fall', { gain: 1.1, at: at, late: 0.34, near: 2.5 }); }, hurt: function () { play('hurt', { gain: 0.9, wet: 0 }); },
      reload: function (at, wall) { if (at) { play('reload', { gain: 0.8, at: at, wall: wall, near: 2 }); return; } reloading = play('reload', { gain: 0.55, wet: 0.25 }); }, stop: function () { if (reloading) { try { reloading.stop(); } catch (e) {} reloading = null; } }, dry: function () { play('dry', { gain: 0.5, wet: 0.1 }); },
      beep: function (at, wall) { play('beep', { gain: 0.9, at: at, wall: wall, near: 4, fall: 0.8, wet: 0.5 }); }, armed: function (at) { play('armed', { gain: 0.9, at: at, near: 8, fall: 0.5 }); }, safe: function () { play('safe', { gain: 0.6, wet: 0.2 }); }, boom: function (at) { play('boom', { gain: 1.3, at: at, near: 14, fall: 0.6, wet: 0.9 }); }, tap: function (at) { play('dry', { gain: 0.9, at: at, rate: 0.7, near: 2 }); },
      no: function () { tone(150, 95, 0.11, 0.2, 'sawtooth'); }, tick: function () { tone(660, 0, 0.06, 0.16); }, go: function () { tone(990, 0, 0.14, 0.2); }, end: function () { tone(520, 0, 0.18, 0.2); tone(780, 0, 0.26, 0.2, 'sine', 0.12); }, close: function () { if (ctx) ctx.close().catch(function () {}); ctx = null; buf = {}; wind = null; }, has: function () { return Object.keys(buf).length; }
    };
  }
  root.Sounds = Sounds;
})(typeof self !== 'undefined' ? self : this);
