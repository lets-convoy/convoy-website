// More solids for the 3D games, built in code like models.js, and in the same format: metres, +x right, +y up, -z forward,
// { v: 9 numbers a triangle, c: one color a triangle }, counter-clockwise from outside, standing on y = 0.
//   CONVOY_PROPS.names            every prop
//   CONVOY_PROPS.get(name, look)  its mesh. look swaps colors, such as { rock: '#B8623A' }
window.CONVOY_PROPS = (function () {
  'use strict';
  var STONE = '#6F7B80';

  // ---- Helpers, the same as in models.js ----
  function mesh() { return { v: [], c: [] }; }
  function tri(m, a, b, c, col) { m.v.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); m.c.push(col); }
  function merge() {
    var m = mesh();
    for (var i = 0; i < arguments.length; i++) {
      var p = arguments[i];
      for (var j = 0; j < p.v.length; j++) m.v.push(p.v[j]);
      for (var k = 0; k < p.c.length; k++) m.c.push(p.c[k]);
    }
    return m;
  }

  // The tightest closed shape around a set of points: a boulder with flat, chipped faces.
  // Points that share a face are found together, so a flat base stays one flat face.
  function hull(p, col) {
    var m = mesh(), done = {}, n = p.length;
    for (var i = 0; i < n; i++) for (var j = i + 1; j < n; j++) for (var k = j + 1; k < n; k++) {
      var a = p[i], u = [0, 1, 2].map(function (q) { return p[j][q] - a[q]; }), w = [0, 1, 2].map(function (q) { return p[k][q] - a[q]; });
      var N = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(N[0], N[1], N[2]);
      if (l < 1e-6) continue;
      N = N.map(function (q) { return q / l; });
      var over = 0, under = 0, on = [];
      for (var s = 0; s < n; s++) {
        var d = N[0] * (p[s][0] - a[0]) + N[1] * (p[s][1] - a[1]) + N[2] * (p[s][2] - a[2]);
        if (d > 1e-5) over++; else if (d < -1e-5) under++; else on.push(s);
      }
      if (over && under || done[on]) continue;
      done[on] = 1;
      if (over) N = N.map(function (q) { return -q; });
      // Walk the face's corners in turn, seen from outside
      var c = [0, 1, 2].map(function (q) { return on.reduce(function (t, o) { return t + p[o][q]; }, 0) / on.length; });
      var X = [0, 1, 2].map(function (q) { return p[on[0]][q] - c[q]; }), Y = [N[1] * X[2] - N[2] * X[1], N[2] * X[0] - N[0] * X[2], N[0] * X[1] - N[1] * X[0]];
      var turn = function (o) { var e = [0, 1, 2].map(function (q) { return p[o][q] - c[q]; }); return Math.atan2(e[0] * Y[0] + e[1] * Y[1] + e[2] * Y[2], e[0] * X[0] + e[1] * X[1] + e[2] * X[2]); };
      on.sort(function (f, g) { return turn(f) - turn(g); });
      for (s = 1; s + 1 < on.length; s++) tri(m, p[on[0]], p[on[s]], p[on[s + 1]], col);
    }
    return m;
  }
  // The same few corners, moved and turned about the y axis
  function put(p, x, y, z, t, k) {
    var s = Math.sin(t || 0), c = Math.cos(t || 0); k = k || 1;
    return p.map(function (q) { return [(q[0] * c + q[2] * s) * k + x, q[1] * k + y, (q[2] * c - q[0] * s) * k + z]; });
  }

  // ---- Rocks ----
  var ROCKS = {
    // 3 x 1.2 x 2 m. Two thick shelves, one slid off the other: a ramp from one end, a step from the other. Red rock, high country
    slab: function (c) {
      return merge(
        hull([[-1.5, 0, -0.5], [-1.25, 0, 0.75], [0.2, 0, 1], [1.4, 0, 0.7], [1.5, 0, -0.35], [0.5, 0, -0.95], [-0.8, 0, -0.9],
          [-1.4, 0.3, -0.4], [-1.1, 0.42, 0.6], [0.2, 0.62, 0.85], [1.25, 0.7, 0.55], [1.35, 0.72, -0.3], [0.45, 0.62, -0.8], [-0.75, 0.42, -0.75]], c.rock),
        hull([[-0.5, 0.15, -0.45], [-0.3, 0.15, 0.45], [0.7, 0.15, 0.6], [1.15, 0.15, 0.2], [1, 0.15, -0.4], [0.2, 0.15, -0.55],
          [-0.35, 0.72, -0.4], [-0.15, 0.8, 0.35], [0.75, 1.08, 0.55], [1.2, 1.2, 0.1], [0.95, 1.15, -0.45], [0.2, 0.95, -0.55]], c.top));
    },
    // 1.8 x 3 x 1.5 m. A leaning blade with a broken piece at its foot. Mountains, lava fields
    tooth: function (c) {
      return merge(
        hull([[-0.75, 0, -0.35], [-0.6, 0, 0.5], [0.15, 0, 0.7], [0.7, 0, 0.3], [0.6, 0, -0.5], [-0.1, 0, -0.65],
          [-0.6, 1.1, -0.3], [-0.42, 1.25, 0.42], [0.35, 1.5, 0.5], [0.72, 1.3, -0.1], [0.3, 1.2, -0.5],
          [0.05, 2.5, 0.12], [0.42, 3, 0.05], [0.62, 2.35, 0.1], [0.35, 2.3, -0.28]], c.rock),
        hull([[-1.05, 0, 0.05], [-0.8, 0, 0.75], [-0.1, 0, 0.8], [-0.15, 0, 0.1], [-0.9, 0.55, 0.2], [-0.65, 0.95, 0.5], [-0.25, 0.7, 0.68], [-0.3, 0.6, 0.15]], c.top));
    },
    // 2.1 x 1.6 x 1.8 m. A fat boulder that has split in two and settled apart. Anywhere
    split: function (c) {
      return merge(
        hull([[-1.05, 0.25, 0.1], [-0.8, 0, -0.6], [-0.85, 0, 0.55], [-0.1, 0, 0.8], [0.12, 0, -0.75], [-0.95, 0.85, -0.35], [-0.9, 0.9, 0.45],
          [-0.35, 0.7, 0.9], [-0.2, 0.75, -0.9], [-0.6, 1.4, -0.3], [-0.5, 1.45, 0.35], [-0.12, 1.6, 0.1], [0.02, 1.35, 0.5], [0, 1.4, -0.45]], c.rock),
        hull([[0.28, 0, -0.65], [0.2, 0, 0.72], [0.75, 0, 0.6], [0.9, 0, -0.3], [1.05, 0.45, 0.2], [0.95, 0.75, -0.4], [0.75, 0.6, 0.75],
          [0.3, 0.7, 0.85], [0.35, 0.8, -0.78], [0.42, 1.2, 0.4], [0.5, 1.28, -0.35], [0.8, 1.05, 0.15]], c.top),
        // Rubble in the gap
        hull([[-0.1, 0, -0.35], [0.4, 0, -0.3], [0.35, 0, 0.45], [-0.05, 0, 0.4], [0.1, 0.55, -0.1], [0.22, 0.6, 0.15]], c.rock));
    },
    // 1.6 x 0.7 x 1.6 m. Four loose stones from 0.5 m up, close together. Anywhere, and good along a road edge
    stones: function (c) {
      var a = [[-0.42, 0, -0.2], [-0.3, 0, 0.32], [0.25, 0, 0.36], [0.45, 0, -0.05], [0.1, 0, -0.4], [-0.45, 0.35, 0.05], [-0.15, 0.62, -0.22], [0.05, 0.7, 0.18], [0.4, 0.42, 0.2], [0.32, 0.5, -0.2]];
      var b = [[-0.35, 0, -0.25], [-0.3, 0, 0.25], [0.3, 0, 0.3], [0.38, 0, -0.18], [-0.25, 0.3, 0.2], [-0.2, 0.42, -0.15], [0.28, 0.25, 0.22], [0.15, 0.36, -0.2]];
      return merge(hull(put(a, -0.25, 0, -0.2, 0), c.rock), hull(put(b, 0.5, 0, 0.1, 0.7), c.top), hull(put(a, -0.3, 0, 0.5, 2.1, 0.6), c.top), hull(put(b, 0.3, 0, -0.5, 2.6, 0.72), c.rock));
    }
  };

  var cache = {};
  function get(name, look) {
    look = look || {}; var rock = look.rock || STONE, top = look.top || look.rock || STONE, key = name + rock + top;
    if (!ROCKS[name]) throw new Error('No prop called ' + name);
    return cache[key] || (cache[key] = ROCKS[name]({ rock: rock, top: top }));
  }
  return { get: get, names: Object.keys(ROCKS) };
})();
