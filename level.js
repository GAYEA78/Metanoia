// The Saltworks: an original level to walk in, with two sites, a middle and eighteen named places. It copies no map of any game; it is built to practice what every map asks for: corners, long lines, doors, height, crossfires.
// x goes right, z goes toward the attackers, y is up, in metres. Used by aim.js.
(function (root, factory) { var api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; else root.Level = api; })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // name, zone, x0, z0, x1, z1
  var ROOMS = [
    ['Attacker Spawn', 'T', -12, 28, 12, 38], ['A Lobby', 'A', -30, 22, -12, 32], ['A Main', 'A', -30, 6, -24, 22], ['A Site', 'A', -34, -14, -16, 6], ['A Stores', 'A', -34, -24, -24, -14], ['A Ramp', 'A', -34, -30, -10, -24], ['A Weir', 'A', -16, -6, -8, -2],
    ['Mid Yard', 'M', -6, 10, 8, 28], ['Mid Gate', 'M', -3, 2, 3, 10], ['Mid Pans', 'M', -8, -10, 8, 2], ['Mid Kiln', 'M', -3, -26, 3, -10],
    ['B Lobby', 'B', 12, 22, 31, 32], ['B Main', 'B', 25, 4, 31, 22], ['B Alley', 'B', 14, -3, 17, 22], ['B Pump Room', 'B', 8, -8, 18, -3], ['B Site', 'B', 18, -16, 34, 4], ['B Dock', 'B', 12, -32, 32, -26], ['B Slip', 'B', 26, -26, 32, -16], ['Defender Spawn', 'D', -10, -36, 12, -26]
  ];
  // Things to hide behind or climb on: x0, y0, z0, x1, y1, z1, kind
  var THINGS = [
    // A Lobby and A Main
    [-22, 0, 25.4, -19.6, 1.35, 27.6, 'crate'], [-29.9, 0, 28.5, -27.2, 2.5, 31.9, 'tank'], [-26, 0, 13.2, -24.1, 1.35, 15.4, 'crate'], [-29.9, 0, 9.4, -28.4, 2.6, 11.2, 'post'],
    // A Site: a stack in the middle, a tall tank, a low trough, a deck in the corner with its steps
    [-26.6, 0, -6.4, -23.2, 1.35, -3.6, 'crate'], [-25.2, 1.35, -6.2, -23.4, 2.6, -4.4, 'crate'], [-19.6, 0, -12.2, -17, 2.9, -9.6, 'tank'], [-20.8, 0, 0.6, -17.4, 0.75, 2.2, 'trough'],
    [-34, 0, -13.9, -29.4, 1.2, -8.6, 'deck'], [-29.4, 0, -11.8, -28.7, 0.9, -9.6, 'deck'], [-28.7, 0, -11.8, -28, 0.6, -9.6, 'deck'], [-28, 0, -11.8, -27.3, 0.3, -9.6, 'deck'], [-34, 1.2, -8.8, -31.6, 2.1, -8.6, 'rail'],
    [-33.9, 0, -20.4, -32, 1.35, -18, 'crate'], [-20, 0, -29.8, -17.6, 1.35, -28, 'crate'],
    // Middle: a cart, two rows of troughs, a chimney foot
    [-2.4, 0, 18.2, 0.4, 1.3, 19.8, 'crate'], [5.8, 0, 13, 7.9, 2.5, 15.2, 'tank'], [-6.4, 0, -6.6, -2.6, 0.7, -5.2, 'trough'], [2.4, 0, -6.6, 6, 0.7, -5.2, 'trough'], [-0.8, 0, -2.6, 0.8, 3.2, -1, 'post'], [1.4, 0, -19.6, 2.9, 1.35, -17.8, 'crate'],
    // B Lobby, B Main, B Alley, Pump Room
    [19, 0, 26, 21.4, 1.35, 28.4, 'crate'], [28.6, 0, 29, 30.9, 2.5, 31.9, 'tank'], [25.1, 0, 14.6, 27, 1.35, 16.8, 'crate'], [15.9, 0, 9.2, 16.9, 2.4, 10.6, 'post'], [11.6, 0, -7.9, 13.8, 1.35, -6.6, 'crate'],
    // B Site: two silos, a counter, crates
    [21.4, 0, -5.4, 23.8, 3.4, -3, 'silo'], [28.6, 0, -9.8, 31, 3.4, -7.4, 'silo'], [24.6, 0, -12.6, 27.6, 1.35, -10.6, 'crate'], [31.4, 0, -1.2, 33.9, 1.35, 1.2, 'crate'], [31.9, 1.35, -0.9, 33.9, 2.5, 0.9, 'crate'], [18.1, 0, -12.8, 19.6, 1.05, -9, 'counter'],
    [29.9, 0, -23.6, 31.9, 1.35, -21.4, 'crate'], [16, 0, -31.9, 18.6, 1.35, -30, 'crate'],
    // Beams over the doors
    [-30, 2.9, 5.6, -24, 4.4, 6.4, 'beam'], [-16.4, 2.7, -6, -15.6, 4.4, -2, 'beam'], [-34, 2.9, -14.4, -24, 4.4, -13.6, 'beam'], [-3, 2.7, 1.6, 3, 4.2, 2.4, 'beam'], [-3, 2.8, -10.4, 3, 4.2, -9.6, 'beam'], [25, 2.9, 3.6, 31, 4.4, 4.4, 'beam'], [17.6, 2.7, -8, 18.4, 4.4, -3, 'beam'], [26, 2.8, -16.4, 32, 4.4, -15.6, 'beam'], [14, 2.7, 21.6, 17, 4.2, 22.4, 'beam']
  ];
  // Where to stand, and why. Each one is a kind of place that every map has.
  var POSTS = [
    { x: -22.6, z: 4.7, y: 0, look: [-27, 6], name: 'The close corner', why: 'They come out of A Main looking straight ahead, so they must turn to find you. Take one, then leave: the second one knows where you are.', real: 'Look for the first corner beside the exit of every Main.' },
    { x: -31.2, z: -10.4, y: 1.2, look: [-27, 5], name: 'The high spot', why: 'Heads are not where they expect them, and you can duck behind the edge. But everyone checks it in the end, so change after your first kill.', real: 'Boxes, decks and ledges on a site work the same way.' },
    { x: -26.2, z: -15.2, y: 0, look: [-26.6, 6], name: 'The deep hold', why: 'You see the whole entrance from far away. Far means your crosshair barely moves, and you can fall back toward spawn without crossing the site.', real: 'The door on the defender side of a site.' },
    { x: -14.6, z: -4, y: 0, look: [-24, 0], name: 'The crossfire', why: 'With a friend in the deep hold, they cannot face you both at once. Wait until they fight him, then come out.', real: 'Any Link that opens on the side of a site.' },
    { x: 0, z: -23, y: 0, look: [0, -9], name: 'The long line', why: 'Stand far back and keep your crosshair at the edge of the door, one step wide of it. Up close, whoever comes out moves faster than you can turn.', real: 'The longest view through the middle of the map.' },
    { x: 24.7, z: -4.6, y: 0, look: [28, 5], name: 'The off-angle', why: 'You stand a step away from the silo, not against it. People aim at the edge of the cover and find nothing there. It works once a half.', real: 'One big step out from any box they like to check.' },
    { x: 10, z: -5.4, y: 0, look: [17, -5.5], name: 'The late arrival', why: 'From the middle you can help either site. Listen first, go second. Walk the last few metres so that they do not hear you.', real: 'The place between two sites, often called Link or Connector.' },
    { x: 28.4, z: -18, y: 0, look: [28, 4], name: 'The retake', why: 'If the site is lost, meet here with your team and go in together. One by one you lose one by one.', real: 'The way from defender spawn into a site.' }
  ];
  // Where an enemy may wait on each way in.
  var FOES = {
    A: [[-20.4, 24.2], [-28.9, 12.2], [-25, 12.4], [-17.4, 4.9], [-33, 4.6], [-24.6, -7.6], [-31.4, -10.2, 1.2], [-17.6, -8.6], [-26, -15.6], [-14.4, -3.4], [-33, -2.4], [-19, 0]],
    B: [[29.4, 28.2], [26, 13.8], [30.2, 6.2], [20, 3], [32.8, -2.2], [22.6, -6.6], [26, -13.6], [30, -11], [18.9, -8], [28.6, -17.4], [16.4, -5], [33, 3]],
    M: [[6.8, 12.2], [-5.2, 11.2], [0, 9], [-7, 0.8], [6.8, -8.6], [-4.4, -7.6], [0, -4], [2.2, -20.6], [-10.6, -4], [10.6, -7]]
  };
  var HEIGHT = { A: 4.6, B: 5, M: 4.2, T: 4.2, D: 4.2 };
  function zoneAt(x, z) { for (var i = 0; i < ROOMS.length; i++) { var r = ROOMS[i]; if (x >= r[2] && x < r[4] && z >= r[3] && z < r[5]) return i; } return -1; }
  // Walls: every square metre beside the floor that is not floor, gathered into a few long blocks.
  function walls() {
    var cells = {}, out = [], key = function (x, z) { return x + ':' + z; }; for (var z = -38; z < 41; z++) for (var x = -37; x < 38; x++) { if (zoneAt(x + 0.5, z + 0.5) >= 0) continue; var near = -1; for (var a = -1; a < 2 && near < 0; a++) for (var b = -1; b < 2 && near < 0; b++) near = zoneAt(x + a + 0.5, z + b + 0.5); if (near >= 0) cells[key(x, z)] = ROOMS[near][1]; }
    for (z = -38; z < 41; z++) for (x = -37; x < 38; x++) { var c = cells[key(x, z)]; if (!c) continue; var w = 1, h = 1, same = function (X, Z) { return cells[key(X, Z)] === c; }; while (same(x + w, z)) w++; var row = function (Z) { for (var i = 0; i < w; i++) if (!same(x + i, Z)) return false; return true; }; while (row(z + h)) h++; if (w === 1) { h = 1; while (same(x, z + h)) h++; } for (var i = 0; i < w; i++) for (var j = 0; j < h; j++) delete cells[key(x + i, z + j)]; out.push([x, 0, z, x + w, HEIGHT[c], z + h, c]); }
    return out;
  }
  // Walking: a round man against boxes. Low steps are climbed, the rest stops him.
  var R = 0.32, STEP = 0.42, TALL = 1.75;
  function blocked(boxes, x, z, feet) { return boxes.some(function (b) { return b[4] > feet + STEP && b[1] < feet + TALL && x > b[0] - R && x < b[3] + R && z > b[2] - R && z < b[5] + R; }); }
  function ground(boxes, x, z, feet) { return boxes.reduce(function (m, b) { return b[4] <= feet + STEP && b[4] > m && x > b[0] - 0.18 && x < b[3] + 0.18 && z > b[2] - 0.18 && z < b[5] + 0.18 ? b[4] : m; }, 0); }
  function move(boxes, at, dx, dz) { var x = at[0] + dx, z = at[2]; if (blocked(boxes, x, z, at[1])) x = at[0]; z += dz; if (blocked(boxes, x, z, at[1])) z = at[2]; return [x, at[1], z]; }
  // Is there a straight, free line between two points?
  function clear(boxes, p, q) { var d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]]; return !boxes.some(function (b) { var lo = 0, hi = 1; for (var k = 0; k < 3; k++) { if (Math.abs(d[k]) < 1e-9) { if (p[k] <= b[k] || p[k] >= b[k + 3]) return false; continue; } var s = (b[k] - p[k]) / d[k], t = (b[k + 3] - p[k]) / d[k]; lo = Math.max(lo, Math.min(s, t)); hi = Math.min(hi, Math.max(s, t)); } return hi > lo; }); }
  return { NAME: 'The Saltworks', ROOMS: ROOMS, THINGS: THINGS, POSTS: POSTS, FOES: FOES, START: [0, 0, 34], zoneAt: zoneAt, walls: walls, blocked: blocked, ground: ground, move: move, clear: clear };
});
