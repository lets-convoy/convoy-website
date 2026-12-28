// More solids for the 3D games, built in code like models.js, and in the same format: metres, +x right, +y up, -z forward,
// { v: 9 numbers a triangle, c: one color a triangle }, counter-clockwise from outside, standing on y = 0.
//   CONVOY_PROPS.names            every prop
//   CONVOY_PROPS.get(name, look)  its mesh. look swaps colors: { rock, top, jacket, cap, cloth, paint }
window.CONVOY_PROPS = (function () {
  'use strict';
  var STONE = '#6F7B80', PALE = '#FBF6EA', NIGHT = '#22333F', DARK = '#111B22', SLATE = '#3C5361', MIST = '#8FA3AB',
    OCHRE = '#E0A23A', RUST = '#A9672F', CREAM = '#F3E6CB', RED = '#A3352A', SAGE = '#6F8F72', WOOD = '#6B4A25', SKIN = '#B27B52';

  // ---- Helpers, the same as in models.js ----
  function mesh() { return { v: [], c: [] }; }
  function tri(m, a, b, c, col) { m.v.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); m.c.push(col); }
  function quad(m, a, b, c, d, col) { tri(m, a, b, c, col); tri(m, a, c, d, col); }
  function merge() {
    var m = mesh();
    for (var i = 0; i < arguments.length; i++) {
      var p = arguments[i];
      for (var j = 0; j < p.v.length; j++) m.v.push(p.v[j]);
      for (var k = 0; k < p.c.length; k++) m.c.push(p.c[k]);
    }
    return m;
  }

  function map(m, f, flip) {
    var out = { v: [], c: m.c.slice() };
    for (var i = 0; i < m.v.length; i += 9) {
      var t = [0, 3, 6].map(function (o) { return f(m.v[i + o], m.v[i + o + 1], m.v[i + o + 2]); });
      if (flip) t = [t[0], t[2], t[1]];
      out.v.push.apply(out.v, t[0].concat(t[1], t[2]));
    }
    return out;
  }
  function move(m, x, y, z) { return map(m, function (a, b, c) { return [a + x, b + y, c + z]; }); }
  function turnX(m, t) { var s = Math.sin(t), k = Math.cos(t); return map(m, function (x, y, z) { return [x, y * k - z * s, y * s + z * k]; }); }
  function turnY(m, t) { var s = Math.sin(t), k = Math.cos(t); return map(m, function (x, y, z) { return [x * k + z * s, y, z * k - x * s]; }); }
  function turnZ(m, t) { var s = Math.sin(t), k = Math.cos(t); return map(m, function (x, y, z) { return [x * k - y * s, x * s + y * k, z]; }); }
  function mirror(m) { return map(m, function (x, y, z) { return [-x, y, z]; }, true); }
  function both(m) { return merge(m, mirror(m)); }

  // Turns a closed piece right side out, so the builders below needn't care which way they wind.
  function solid(m) {
    var v = m.v, sum = 0;
    for (var i = 0; i < v.length; i += 9) {
      sum += v[i] * (v[i + 4] * v[i + 8] - v[i + 5] * v[i + 7]) -
        v[i + 1] * (v[i + 3] * v[i + 8] - v[i + 5] * v[i + 6]) +
        v[i + 2] * (v[i + 3] * v[i + 7] - v[i + 4] * v[i + 6]);
    }
    return sum < 0 ? map(m, function (x, y, z) { return [x, y, z]; }, true) : m;
  }

  // Any eight corners: a, b, c, d around one end, then the same around the other.
  function hexa(p, col) {
    var m = mesh();
    [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]].forEach(function (f) {
      quad(m, p[f[0]], p[f[1]], p[f[2]], p[f[3]], col);
    });
    return solid(m);
  }
  function box(x0, x1, y0, y1, z0, z1, col) {
    return hexa([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], col);
  }
  // A square bar from a to b, for pillars, legs and antlers.
  function beam(a, b, w, col, d) {
    var u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    var ref = Math.abs(u[0]) > Math.abs(u[2]) ? [0, 0, 1] : [1, 0, 0];
    function cross(p, q) { return [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]; }
    function unit(p, k) { var l = Math.hypot(p[0], p[1], p[2]) || 1; return p.map(function (n) { return n / l * k; }); }
    var s = unit(cross(u, ref), w / 2), t = unit(cross(u, s), (d || w) / 2);
    function at(p, i, j) { return [p[0] + s[0] * i + t[0] * j, p[1] + s[1] * i + t[1] * j, p[2] + s[2] * i + t[2] * j]; }
    return hexa([at(a, -1, -1), at(a, 1, -1), at(a, 1, 1), at(a, -1, 1), at(b, -1, -1), at(b, 1, -1), at(b, 1, 1), at(b, -1, 1)], col);
  }

  // Ear clipping, for side profiles with wheel arches in them.
  function ears(p) {
    var idx = p.map(function (_, i) { return i; }), out = [], area = 0;
    function turn(a, b, c) { return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); }
    p.forEach(function (a, i) { var b = p[(i + 1) % p.length]; area += a[0] * b[1] - b[0] * a[1]; });
    var way = area > 0 ? 1 : -1, guard = 0;
    while (idx.length > 3 && guard++ < 500) {
      for (var i = 0; i < idx.length; i++) {
        var a = idx[(i + idx.length - 1) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length];
        if (turn(p[a], p[b], p[c]) * way <= 1e-9) continue;
        var inside = idx.some(function (j) {
          return j !== a && j !== b && j !== c && turn(p[a], p[b], p[j]) * way >= -1e-9 &&
            turn(p[b], p[c], p[j]) * way >= -1e-9 && turn(p[c], p[a], p[j]) * way >= -1e-9;
        });
        if (inside) continue;
        out.push([a, b, c]); idx.splice(i, 1); break;
      }
    }
    out.push(idx);
    return out;
  }
  // A side profile of [z, y] points, made x0 to x1 wide.
  function prism(pts, x0, x1, col) {
    var m = mesh();
    var L = pts.map(function (p) { return [x0, p[1], p[0]]; }), R = pts.map(function (p) { return [x1, p[1], p[0]]; });
    // Ears come out wound like the outline itself, and the sides run the shared edges the other way.
    ears(pts).forEach(function (t) {
      tri(m, L[t[0]], L[t[1]], L[t[2]], col);
      tri(m, R[t[0]], R[t[2]], R[t[1]], col);
    });
    pts.forEach(function (_, i) {
      var j = (i + 1) % pts.length;
      quad(m, L[i], R[i], R[j], L[j], col);
    });
    return solid(m);
  }

  // Rings up the y axis, [y, radius, color of the band above]: cylinders, cones, poles and balls.
  // `rough` pushes each corner in or out by a fixed amount, so rocks look the same every time.
  function lathe(rings, sides, col, rough, seed) {
    var m = mesh();
    var P = rings.map(function (r, i) {
      var out = [];
      for (var s = 0; s < sides; s++) {
        var a = (s + 0.5 + (rough && sides < 8 && i % 2 ? 0.5 : 0)) / sides * Math.PI * 2;
        var k = 1 + (rough || 0) * Math.sin((seed || 1) * 7.3 + i * 12.9 + s * 4.7);
        out.push(r[1] ? [Math.cos(a) * r[1] * k, r[0], -Math.sin(a) * r[1] * k] : [0, r[0], 0]);
      }
      return out;
    });
    for (var i = 0; i + 1 < rings.length; i++) {
      var c = rings[i][2] || col, lo = rings[i][1], hi = rings[i + 1][1];
      for (var s = 0; s < sides; s++) {
        var t = (s + 1) % sides;
        if (lo) tri(m, P[i][s], P[i][t], P[i + 1][hi ? t : 0], c);
        if (hi) tri(m, P[i][lo ? s : 0], P[i + 1][t], P[i + 1][s], c);
      }
    }
    var n = rings.length - 1;
    for (var k = 1; k + 1 < sides; k++) {
      if (rings[0][1]) tri(m, P[0][0], P[0][k + 1], P[0][k], rings[0][2] || col);
      if (rings[n][1]) tri(m, P[n][0], P[n][k], P[n][k + 1], rings[n - 1][2] || col);
    }
    return solid(m);
  }
  function cyl(r, h, sides, col) { return lathe([[0, r], [h, r]], sides, col); }
  function cylX(r, w, sides, col) { return turnZ(move(cyl(r, w, sides, col), 0, -w / 2, 0), -Math.PI / 2); }
  function cylZ(r, w, sides, col) { return turnX(move(cyl(r, w, sides, col), 0, -w / 2, 0), Math.PI / 2); }
  function ball(r, h, sides, col, rough, seed) {
    return lathe([[-h, 0], [-h * 0.55, r * 0.82], [h * 0.45, r * 0.9], [h, 0]], sides, col, rough, seed);
  }
  function drop(m) { // Stands a mesh on the ground.
    var low = Infinity;
    for (var i = 1; i < m.v.length; i += 3) low = Math.min(low, m.v[i]);
    return move(m, 0, -low, 0);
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

  // ---- Roadside life. Everything faces -z, like the trucks ----
  // Trousers, jacket, head and cap. `wide` is how far apart the feet are; the arms come from each pose.
  function person(c, wide) {
    var coat = map(lathe([[0.8, 0.2], [0.98, 0.225], [1.36, 0.27], [1.52, 0.1]], 8, c.jacket), function (x, y, z) { return [x, y, z * 0.68]; });
    return merge(
      both(box(wide - 0.08, wide + 0.08, 0, 0.13, -0.21, 0.1, DARK)),
      both(beam([wide, 0.1, 0], [0.095, 0.9, 0], 0.17, NIGHT)),
      coat, box(-0.05, 0.05, 1.45, 1.6, -0.05, 0.05, SKIN),
      move(ball(0.125, 0.15, 7, SKIN), 0, 1.67, 0),
      move(lathe([[0, 0.14], [0.07, 0.13], [0.13, 0]], 7, c.cap), 0, 1.7, 0), box(-0.09, 0.09, 1.7, 1.73, -0.25, -0.05, c.cap));
  }
  function arm(a, b, d, col) { // Shoulder, elbow, hand
    return merge(beam(a, b, 0.12, col), beam([b[0], b[1] - 0.03, b[2]], d, 0.105, col), move(ball(0.06, 0.07, 5, SKIN), d[0], d[1], d[2]));
  }
  // A thin upright shape seen from above: [x, z] points, y0 to y1. For cloth with a wave in it
  function upright(pts, y0, y1, col) { return map(prism(pts, y0, y1, col), function (x, y, z) { return [z, x, y]; }); }
  function flag(len, y0, y1, col) { // Flies toward +x from the origin
    var p = [0, 0.25, 0.5, 0.75, 1], w = [0, 0.09, -0.02, -0.1, 0.02];
    return upright(p.map(function (k, i) { return [k * len, w[i] * len - 0.015]; }).concat(p.map(function (k, i) { return [k * len, w[i] * len + 0.015]; }).reverse()), y0, y1, col);
  }

  var ROADSIDE = {
    // 0.8 x 1.8 x 0.6 m. Someone watching the road, a mug in one hand. Anywhere
    fan: function (c) {
      return merge(person(c, 0.13),
        arm([-0.25, 1.42, 0], [-0.36, 1.12, 0.05], [-0.23, 0.92, -0.06], c.jacket),
        arm([0.25, 1.42, 0], [0.33, 1.13, 0.02], [0.2, 1.16, -0.27], c.jacket),
        move(cyl(0.045, 0.11, 6, PALE), 0.2, 1.15, -0.35));
    },
    // 1.4 x 2.4 x 0.4 m. The same person with both arms up and a small flag. Anywhere
    fanup: function (c) {
      return merge(person(c, 0.2),
        arm([-0.24, 1.42, 0], [-0.44, 1.64, -0.03], [-0.42, 1.95, -0.08], c.jacket),
        arm([0.24, 1.42, 0], [0.45, 1.62, -0.03], [0.5, 1.93, -0.08], c.jacket),
        beam([0.49, 1.86, -0.08], [0.53, 2.42, -0.08], 0.03, WOOD),
        move(flag(0.36, 2.16, 2.4, c.cap), 0.53, 0, -0.08));
    },
    // 0.7 x 1 x 0.7 m. A folding chair. Anywhere
    chair: function (c) {
      return drop(merge(
        prism([[-0.26, 0.42], [0.2, 0.36], [0.2, 0.41], [-0.26, 0.47]], -0.27, 0.27, c.cloth),
        prism([[0.15, 0.38], [0.2, 0.36], [0.36, 0.98], [0.31, 0.98]], -0.27, 0.27, c.cloth),
        both(merge(beam([0.29, 0, -0.28], [0.29, 0.42, 0.2], 0.035, SLATE), beam([0.29, 0, 0.3], [0.29, 0.62, -0.24], 0.035, SLATE),
          beam([0.29, 0.36, 0.18], [0.29, 0.97, 0.35], 0.035, SLATE), box(0.25, 0.34, 0.61, 0.65, -0.3, 0.27, NIGHT))),
        beam([-0.29, 0.02, -0.28], [0.29, 0.42, -0.25], 0.03, SLATE), beam([0.29, 0.02, -0.29], [-0.29, 0.42, -0.26], 0.03, SLATE)));
    },
    // 3.2 x 3 x 3.2 m. A pop-up shade, open on every side: chairs and people fit beneath. Anywhere
    canopy: function (c) {
      var out = merge(box(-1.55, 1.55, 2.08, 2.3, -1.55, 1.55, CREAM), lathe([[2.27, 2.24], [2.85, 0.42], [3, 0]], 4, c.cloth));
      [-1.45, 1.45].forEach(function (z) {
        out = merge(out, both(box(1.42, 1.49, 0, 2.15, z - 0.035, z + 0.035, SLATE)), both(box(1.36, 1.55, 0, 0.04, z - 0.095, z + 0.095, SLATE)));
      });
      // Colored tabs hanging along each edge
      var tabs = mesh();
      [-1.05, 0, 1.05].forEach(function (x) { tabs = merge(tabs, box(x - 0.26, x + 0.26, 1.98, 2.27, 1.5, 1.585, c.cloth)); });
      for (var i = 0; i < 4; i++) out = merge(out, turnY(tabs, i * Math.PI / 2));
      return out;
    },
    // 4.1 x 2.8 x 5.7 m, the awning and hitch included. A parked trailer; the door and awning are on +x. Meadow, forest, desert
    camper: function (c) {
      var out = merge(
        prism([[2.1, 0.5], [2.3, 0.85], [2.3, 1.25], [-2.3, 1.25], [-2.3, 0.85], [-2.05, 0.5]], -1.05, 1.05, c.paint),
        prism([[2.29, 1.2], [2.24, 2], [1.95, 2.45], [1.45, 2.62], [-1.3, 2.62], [-1.85, 2.42], [-2.2, 1.95], [-2.29, 1.2]], -1.04, 1.04, CREAM),
        box(-1.075, 1.075, 1.17, 1.29, -2.33, 2.33, RUST),
        both(move(cylX(0.36, 0.24, 10, DARK), 1, 0.36, 0.4)), both(move(cylX(0.17, 0.28, 8, PALE), 1, 0.36, 0.4)),
        both(prism([[0.92, 0.55], [0.72, 0.84], [0.08, 0.84], [-0.12, 0.55]], 0.9, 1.15, SLATE)),
        // Door, its window and a step
        box(1, 1.085, 0.6, 2.2, -1.25, -0.5, c.paint), box(1, 1.1, 1.45, 2.02, -1.12, -0.63, SLATE), box(1, 1.13, 1.18, 1.24, -0.62, -0.54, PALE),
        box(0.95, 1.45, 0.24, 0.32, -1.2, -0.55, SLATE), box(1.3, 1.4, 0, 0.26, -1.15, -1.08, SLATE), box(1.3, 1.4, 0, 0.26, -0.67, -0.6, SLATE),
        // Windows: beside the door, two on the far side, one at each end
        box(1, 1.06, 1.45, 2.08, 0.05, 1.55, RUST), box(1, 1.08, 1.52, 2.01, 0.13, 1.47, SLATE),
        box(-1.06, -1, 1.45, 2.08, 0.3, 1.6, RUST), box(-1.08, -1, 1.52, 2.01, 0.38, 1.52, SLATE), box(-1.06, -1, 1.45, 2.08, -1.6, -0.5, RUST), box(-1.08, -1, 1.52, 2.01, -1.52, -0.58, SLATE),
        box(-0.7, 0.7, 1.45, 1.92, 2.1, 2.31, SLATE), box(-0.75, 0.75, 1.45, 1.88, -2.31, -2, SLATE),
        both(box(0.78, 0.95, 0.88, 1.08, 2.2, 2.34, RED)), box(-0.35, 0.35, 2.55, 2.76, 0.1, 0.75, MIST),
        // Hitch, jack, gas bottles and corner legs
        both(beam([0.7, 0.55, -1.95], [0.03, 0.48, -3.2], 0.1, NIGHT)), box(-0.09, 0.09, 0.42, 0.58, -3.32, -3.05, NIGHT), box(-0.045, 0.045, 0, 0.85, -2.98, -2.89, MIST),
        both(move(lathe([[0, 0.14], [0.42, 0.14], [0.54, 0.05]], 7, PALE), 0.17, 0.52, -2.55)),
        both(box(0.72, 0.8, 0, 0.6, 1.85, 1.93, NIGHT)), both(box(0.72, 0.8, 0, 0.6, -1.85, -1.77, NIGHT)));
      // The awning: a sloping cloth in stripes, on two poles
      for (var i = 0; i < 7; i++) {
        var a = -1.6 + i * 0.47, b = a + 0.47;
        out = merge(out, hexa([[1, 2.36, a], [2.9, 2.03, a], [2.9, 2.08, a], [1, 2.41, a], [1, 2.36, b], [2.9, 2.03, b], [2.9, 2.08, b], [1, 2.41, b]], i % 2 ? CREAM : c.cloth));
      }
      return merge(out, box(2.8, 2.86, 0, 2.08, -1.52, -1.46, SLATE), box(2.8, 2.86, 0, 2.08, 1.56, 1.62, SLATE));
    },
    // 0.9 x 0.9 x 0.9 m. Four old tires, two of them painted. Corners, camps and the start
    tires: function (c) {
      function tire(x, y, z, t, col) { return move(turnY(lathe([[0, 0.34], [0.055, 0.42], [0.165, 0.42], [0.22, 0.34]], 10, col), t), x, y, z); }
      // The top one is a real ring, so you can see down into it
      var m = mesh(), n = 10, p = [[0.21, 0], [0.34, 0], [0.42, 0.055], [0.42, 0.165], [0.34, 0.22], [0.21, 0.22]];
      for (var i = 0; i < n; i++) for (var j = 0; j < 6; j++) {
        var at = function (q, s) { var a = s / n * Math.PI * 2; return [Math.cos(a) * q[0], q[1], Math.sin(a) * q[0]]; }, q = p[(j + 1) % 6];
        quad(m, at(p[j], i), at(q, i), at(q, i + 1), at(p[j], (i + 1)), c.cloth);
      }
      return merge(tire(0, 0, 0, 0, DARK), tire(0.04, 0.215, -0.02, 0.2, PALE), tire(-0.03, 0.43, 0.03, 0.45, DARK), move(solid(m), 0.02, 0.645, 0));
    },
    // 2.4 x 3.5 x 1.6 m. A raised platform with a checkered front and a tall flag; the step is at the back. Start, finish and junctions
    flagstand: function (c) {
      var out = merge(box(-0.7, 0.7, 0.5, 0.6, -0.6, 0.6, WOOD), box(-0.45, 0.45, 0.22, 0.3, 0.55, 0.95, WOOD), both(box(0.32, 0.4, 0, 0.24, 0.6, 0.9, WOOD)),
        both(box(0.58, 0.68, 0, 1.6, -0.58, -0.48, NIGHT)), both(box(0.58, 0.68, 0, 1.6, 0.46, 0.56, NIGHT)),
        both(beam([0.63, 0.06, -0.5], [0.63, 0.5, 0.48], 0.06, NIGHT)),
        both(box(0.57, 0.69, 1.55, 1.63, -0.6, 0.58, c.cloth)), both(box(0.6, 0.66, 1.08, 1.15, -0.5, 0.5, NIGHT)), box(-0.69, 0.69, 1.55, 1.64, -0.61, -0.47, c.cloth));
      // The checkered board. Each square is a block of its own, so nothing flickers from far away
      for (var i = 0; i < 4; i++) for (var j = 0; j < 2; j++) out = merge(out, box(-0.6 + i * 0.3, -0.3 + i * 0.3, 0.72 + j * 0.36, 1.08 + j * 0.36, -0.57, -0.51, (i + j) % 2 ? NIGHT : PALE));
      return merge(out, move(cyl(0.035, 2.85, 6, PALE), 0.63, 0.55, 0.51), move(ball(0.06, 0.06, 5, c.cloth), 0.63, 3.42, 0.51), move(flag(1.05, 2.65, 3.32, c.cloth), 0.64, 0, 0.51));
    }
  };

  // Start colors for each part a look can change. `top` follows `rock` unless it is given.
  var ALL = {}, START = { rock: STONE, jacket: OCHRE, cap: CREAM, cloth: RED, paint: SAGE }, cache = {};
  [ROCKS, ROADSIDE].forEach(function (g) { Object.keys(g).forEach(function (n) { ALL[n] = g[n]; }); });
  function get(name, look) {
    var c = {}; look = look || {};
    if (!ALL[name]) throw new Error('No prop called ' + name);
    Object.keys(START).forEach(function (k) { c[k] = look[k] || START[k]; });
    c.top = look.top || c.rock;
    var key = name + JSON.stringify(c);
    return cache[key] || (cache[key] = ALL[name](c));
  }
  return { get: get, names: Object.keys(ALL) };
})();
