// The cabins from the inside: where the walls, the beds, the stove and the table are, and who sleeps where. The first bed in the first cabin is yours.
//   Spots are [x, z] from the middle of the cabin: x to your right as you come in, z toward the back wall. The door is in the front wall, at z = -2
window.WINTER_ROOMS = (function () {
  'use strict';
  // The old cabins out on the mountain count too, once somebody has put a roof back on
  var IDS = ['cabin', 'cabin2', 'cabin3'], ALL = IDS.concat(['ruin1', 'ruin2', 'ruin3', 'ruin4']), W = 2.6, D = 2.0, T = 0.16, GAP = 0.52;
  // What you can't walk through: [left, right, front, back]
  var WALLS = [[-W - T, -GAP, -D - T, -D + T], [GAP, W + T, -D - T, -D + T], [-W - T, W + T, D - T, D + T], [-W - T, -W + T, -D, D], [W - T, W + T, -D, D], [-W, -1.5, -D, D], [1.0, W, 0.26, 1.02], [1.3, W, -1.8, -1.0], [1.45, W, 1.2, D], [-0.75, 0.75, 1.62, D]];
  var S = {
    out: [0, -2.8], door: [0, -1.4], stove: [0.55, 0.64], oven: [1.3, 0.64], table: [1.75, -1.4],
    // Lower and upper bunk by the door, then lower and upper at the back. y: how high the mattress is
    beds: [{ x: -1.97, z: -0.94, y: 0.52, head: -1 }, { x: -1.97, z: -0.94, y: 1.36, head: -1 }, { x: -1.97, z: 0.94, y: 0.52, head: 1 }, { x: -1.97, z: 0.94, y: 1.36, head: 1 }], beside: [[-1.15, -0.9], [-1.15, -0.55], [-1.15, 0.9], [-1.15, 0.55]],
    // Where each of the four passes the time, what they face, and how
    rest: [{ at: [0.55, 1.2], face: [0, -1.4], pose: 'mug' }, { at: [0.98, -1.4], face: [1.8, -1.4], pose: 'table', sit: 0.42 }, { at: [0.5, 0.3], face: [1.3, 0.64], pose: 'warm' }, { at: [-1.42, 0.95], face: [0.6, 0.6], pose: 'mug', sit: 0.36 }]
  };
  function at(q, p) { var c = Math.cos(q.turn), s = Math.sin(q.turn); return [q.x + p[0] * c - p[1] * s, q.z + p[0] * s + p[1] * c]; }
  function local(q, x, z) { var c = Math.cos(q.turn), s = Math.sin(q.turn), dx = x - q.x, dz = z - q.z; return [dx * c + dz * s, -dx * s + dz * c]; }
  function within(q, x, z) { var p = local(q, x, z); return Math.abs(p[0]) < W && Math.abs(p[1]) < D; }
  // Keeps someone r wide out of the walls and the furniture. o: { x, z }
  function hold(q, o, r) {
    if (Math.hypot(o.x - q.x, o.z - q.z) > 4.6) return; var p = local(q, o.x, o.z), hit = false; for (var n = 0; n < 2; n++) WALLS.forEach(function (b) {
      var x = Math.max(b[0], Math.min(b[1], p[0])), z = Math.max(b[2], Math.min(b[3], p[1])), dx = p[0] - x, dz = p[1] - z, d = Math.hypot(dx, dz); if (d >= r) return; hit = true;
      if (d > 1e-6) { p[0] = x + dx / d * r; p[1] = z + dz / d * r; return; } var out = [[p[0] - b[0] + r, -1, 0], [b[1] - p[0] + r, 1, 0], [p[1] - b[2] + r, 0, -1], [b[3] - p[1] + r, 0, 1]].sort(function (u, v) { return u[0] - v[0]; })[0]; p[0] += out[1] * out[0]; p[1] += out[2] * out[0];
    }); if (hit) { var w = at(q, p); o.x = w[0]; o.z = w[1]; }
  }
  return { IDS: IDS, ALL: ALL, S: S, W: W, D: D, at: at, local: local, within: within, hold: hold };
})();
