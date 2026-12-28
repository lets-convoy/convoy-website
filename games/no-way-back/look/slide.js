// A rock slide, built in code like props.js and village.js, and in the same format: meters, +y up,
// { v: 9 numbers a triangle, c: one color a triangle }, counter-clockwise from outside.
// Everything shares one place: the hill is at the back (-z), the road's uphill edge is z = 0, and the rocks come down toward +z.
// Turn the lot around the y axis to put the hill on either side of a road.
//   HOT_SLIDE.names             every piece
//   HOT_SLIDE.get(name, look)   its mesh. look swaps colors: { rock, top, fresh, soil, dust, bark, leaf, wood, sign, rail }
//   HOT_SLIDE.looks             colors for stone, red, tan, black, mossy and snowy rock: get('slidefan', HOT_SLIDE.looks.red)
//   HOT_SLIDE.places            which of those suits each landscape in land.js
//   HOT_SLIDE.fall(t)           where everything is t seconds after the first rock lets go. No luck in it: the same t is always the same slide.
//                               { rocks: [{ name, x, y, z, yaw, pitch, size, down }], heap: 0 to 1, dust: [{ x, y, z, size }], done }
//                               These fit CONVOY_GL.M.pose(x, y, z, yaw, pitch, 0, size), and x, y, z is the middle of the rock. heap is how much of slidemound has piled up: scale it upward by that.
//   HOT_SLIDE.lasts             how long that takes, in seconds. From then on, draw slidefan, which has every rock where it stopped
//   HOT_SLIDE.reach             no rock ever goes further across the road than this, so the far side stays open
// The pieces called chunk are for rolling, so they are built around their middle. The rest stand on y = 0.
window.HOT_SLIDE = (function () {
  'use strict';
  var NIGHT = '#22333F', PALE = '#FBF6EA', STONE = '#6F7B80';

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
  // A square bar from a to b, for posts, rails and legs.
  function beam(a, b, w, col, d) {
    var u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    var ref = Math.abs(u[0]) > Math.abs(u[2]) ? [0, 0, 1] : [1, 0, 0];
    function cross(p, q) { return [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]; }
    function unit(p, k) { var l = Math.hypot(p[0], p[1], p[2]) || 1; return p.map(function (n) { return n / l * k; }); }
    var s = unit(cross(u, ref), w / 2), t = unit(cross(u, s), (d || w) / 2);
    function at(p, i, j) { return [p[0] + s[0] * i + t[0] * j, p[1] + s[1] * i + t[1] * j, p[2] + s[2] * i + t[2] * j]; }
    return hexa([at(a, -1, -1), at(a, 1, -1), at(a, 1, 1), at(a, -1, 1), at(b, -1, -1), at(b, 1, -1), at(b, 1, 1), at(b, -1, 1)], col);
  }

  // Ear clipping, for outlines with inside corners.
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
  function ball(r, h, sides, col, rough, seed) {
    return lathe([[-h, 0], [-h * 0.55, r * 0.82], [h * 0.45, r * 0.9], [h, 0]], sides, col, rough, seed);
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
  // The same color, lighter or darker, for a second tone on one surface
  function tone(hex, k) { return '#' + [1, 3, 5].map(function (i) { return ('0' + Math.max(0, Math.min(255, Math.round(parseInt(hex.substr(i, 2), 16) * k))).toString(16)).slice(-2); }).join('').toUpperCase(); }
  // A flat outline of [x, y] points, z0 to z1 deep
  function front(pts, z0, z1, col) { return turnY(prism(pts.map(function (p) { return [-p[0], p[1]]; }), z0, z1, col), -Math.PI / 2); }
  function post(x, z, y0, y1, w, col) { return box(x - w / 2, x + w / 2, y0, y1, z - w / 2, z + w / 2, col); }

  // ---- Rocks ----
  // Paints a rock by which way each face looks: pale on top, freshly broken on one side, plain elsewhere
  function chip(m, c, turn) {
    for (var i = 0; i < m.c.length; i++) {
      var o = i * 9, v = m.v, u = [v[o + 3] - v[o], v[o + 4] - v[o + 1], v[o + 5] - v[o + 2]], w = [v[o + 6] - v[o], v[o + 7] - v[o + 1], v[o + 8] - v[o + 2]];
      var N = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(N[0], N[1], N[2]);
      m.c[i] = N[1] / l > 0.62 ? c.top : (N[0] * Math.sin(turn || 0) + N[2] * Math.cos(turn || 0)) / l > 0.72 ? c.fresh : c.rock;
    }
    return m;
  }
  function wob(seed, i) { return Math.sin(seed * 7.3 + i * 12.9); }
  // Corners of the four rolling rocks, about 2 m across
  var CHUNKS = [
    [[-1, -0.5, -0.6], [-0.8, -0.75, 0.55], [0.7, -0.8, 0.6], [0.95, -0.6, -0.5], [-0.9, 0.5, -0.45], [-0.6, 0.62, 0.6], [0.5, 0.8, 0.45], [0.75, 0.55, -0.7], [0, 0.2, 0.95]],
    [[-0.75, -0.9, -0.5], [-0.6, -0.95, 0.65], [0.8, -0.85, 0.45], [0.65, -0.9, -0.7], [-0.95, 0.1, 0.1], [1, 0.15, -0.05], [-0.45, 0.85, -0.45], [-0.1, 1, 0.4], [0.5, 0.75, -0.3]],
    [[-1.15, -0.4, -0.7], [-1.05, -0.42, 0.6], [1.05, -0.38, 0.75], [1.15, -0.42, -0.55], [-0.95, 0.35, -0.55], [-0.85, 0.42, 0.45], [0.8, 0.32, 0.5], [0.9, 0.4, -0.4]],
    [[-0.7, -0.7, -0.75], [-0.85, -0.65, 0.6], [0.6, -0.7, 0.8], [0.85, -0.7, -0.45], [-0.2, 0.75, -0.6], [-0.7, 0.4, 0.25], [0.35, 0.7, 0.5], [0.85, 0.2, 0.1]]
  ];
  function chunk(k, c) { return chip(hull(CHUNKS[k], c.rock), c, [0.4, -0.7, 0.2, 0.9][k]); }

  // Where each rock stops: [chunk, size, x, height of its middle, z, turn], biggest first. The road begins at z = 0
  var REST = [[1, 1.75, -1.9, 1.95, 1.0, 0.4], [0, 1.45, 2.7, 1.5, 0.3, -0.7], [2, 1.5, 0.7, 0.67, 2.9, 0.3], [3, 1.2, -4.9, 0.92, 0.9, 1.1], [0, 1.15, -0.2, 3.14, -3.4, 2.2], [1, 1.05, 5.7, 1.0, -0.9, 1.7], [3, 0.95, 3.7, 0.72, 2.9, -0.4], [1, 0.95, -2.7, 2.87, -3.7, -0.5], [0, 0.8, -3.6, 0.58, 3.4, 0.9], [1, 0.8, 3.3, 2.69, -3.7, 0.2], [3, 0.6, 6.6, 0.42, 1.6, 2.1], [0, 0.6, -6.9, 0.45, 0.6, 1.4], [2, 0.6, 1.9, 0.25, 4.2, 1.2], [3, 0.5, -1.4, 0.34, 4.3, 0.1]];
  function mound(c) {
    var m = merge(
      hull([[-6.4, 0, -8], [6, 0, -8], [-6.9, 0, -4], [6.8, 0, -4.4], [-3.6, 0, -1], [3.9, 0, -1.2], [-3.2, 5.4, -8], [2.6, 5.7, -8], [-2.6, 4.5, -6], [2.3, 4.7, -6.2], [0, 3.4, -4]], c.soil),
      hull([[-8.6, 0, -5], [8.4, 0, -5.4], [-8, 0, -0.6], [7.9, 0, -0.2], [-5, 0, 2.3], [5.2, 0, 2.2], [-1.6, 0, 3.5], [2.4, 0, 3.4], [-5.4, 1.9, -5], [5.2, 2.1, -5.4], [-3.6, 1.7, -1.6], [3.4, 1.8, -1.8], [0, 1.6, 0]], c.soil));
    for (var i = 0; i < m.c.length; i++) { var o = i * 9, x = (m.v[o] + m.v[o + 3] + m.v[o + 6]) / 3; if (x > 1.2) m.c[i] = tone(c.soil, 0.9); }
    return m;
  }

  function add(list) { return list.reduce(function (a, b) { return merge(a, b); }, mesh()); }
  function ground(m) { return map(m, function (x, y, z) { return [x, Math.max(0, y), z]; }); }
  function place(m, x, y, z, yaw, k) { return map(m, function (a, b, d) { var s = Math.sin(yaw), q = Math.cos(yaw); return [(a * q + d * s) * k + x, Math.max(0, b * k + y), (d * q - a * s) * k + z]; }); }
  function limb(a, b, w, col) { return beam(a, b, w, col); }

  // Each has its start colors, then its shape
  var PIECES = {
    // 30 x 17 x 9 m. The cliff it came from: ledges on both sides, a pale scar down the middle, and two blocks about to go
    slidecliff: ['rock top fresh', function (c) {
      var worn = { rock: c.rock, top: c.top, fresh: tone(c.rock, 1.14) }, deep = { rock: tone(c.rock, 0.88), top: c.top, fresh: c.rock }, pale = { rock: tone(c.fresh, 0.92), top: c.fresh, fresh: c.fresh };
      // One buttress: wide at the foot, with a blunt nose toward the road and a sloping top
      function crag(k, x0, x1, y0, h, z, seed, lean) {
        var w = x1 - x0, m = (x0 + x1) / 2 + wob(seed, 1) * w * 0.18, t = 0.13 * w, r = z - 1.5 - h * 0.05;
        return chip(hull([[x0, y0, -16], [x1, y0, -16], [x0, y0, z - 1.3 + wob(seed, 2) * 0.5], [x1, y0, z - 1.1 + wob(seed, 3) * 0.5], [m - w * 0.2, y0, z], [m + w * 0.24, y0, z - 0.15],
          [x0 + t, h - lean, -16], [x1 - t, h, -16], [x0 + t, h - lean, r - 0.9], [x1 - t, h + 0.1, r - 1.1], [m - w * 0.12, h - lean * 0.5, r + 0.1], [x0 + 0.2, y0 + (h - y0) * 0.55, z - 1.7]], c.rock), k, 0.5);
      }
      return add([
        crag(worn, -15.2, -10.8, 0, 7.4, -8.2, 1, 1.6), crag(deep, -12, -7.6, 0, 11.6, -8.8, 2, 1.1), crag(worn, -8.7, -4.4, 0, 9.4, -7.9, 3, 0.4), crag(worn, -8.2, -4.1, 9, 16.4, -10.9, 4, 1.5),
        crag(worn, 4.3, 8.6, 0, 8.3, -7.7, 5, -0.6), crag(deep, 4.1, 8, 7.9, 14.6, -10.8, 6, -1.4), crag(deep, 7.5, 11.6, 0, 10.4, -8.7, 7, -0.9), crag(worn, 10.7, 15.2, 0, 5.8, -8, 8, -1.3),
        chip(hull([[-5.6, 0, -16], [5.8, 0, -16], [-5.4, 0, -9.2], [5.6, 0, -9], [-2.4, 0, -8.2], [2, 0, -8.4], [-5.2, 13, -16], [5.2, 12.4, -16], [-5, 12.8, -13.7], [4.8, 12.2, -13.5], [-1.2, 12.9, -13], [1.8, 6.2, -10.8]], c.fresh), pale, 0.45),
        chip(hull([[-4.4, 12.4, -15.8], [0.3, 12.4, -15.8], [-4, 12.5, -12.1], [-0.4, 12.4, -11.6], [-3.9, 15.6, -15.6], [-0.5, 14.6, -15.6], [-3.3, 15.2, -12.8], [-1, 14.4, -12.4], [-2.3, 13.2, -11.3]], c.rock), worn, -0.4),
        chip(hull([[1, 11.9, -15.8], [4.3, 11.9, -15.8], [1.2, 12, -12.7], [3.7, 11.9, -12.2], [1.5, 13.6, -15.6], [3.9, 14.3, -15.6], [2.2, 13.8, -13.2], [3.4, 14, -13.1]], c.rock), worn, 0.6),
        place(chunk(1, c), -9.3, 1.3, -6.4, 0.6, 1.5), place(chunk(3, c), 9.4, 1.2, -6, 1.4, 1.75), place(chunk(0, c), 12.4, 0.7, -6.4, 0.3, 1), place(chunk(3, c), -12.4, 0.5, -6.7, 2, 0.85)]);
    }],
    // 17 x 6 x 13 m. The slide once it has stopped, over half of a 10 m road: the heap and all its rocks
    slidefan: ['rock top fresh soil', function (c) { return merge(mound(c), add(REST.map(function (r) { return place(chunk(r[0], c), r[2], r[3], r[4], r[5], r[1]); }))); }],
    // The heap with no rocks on it, for while they are still coming down
    slidemound: ['soil', mound],
    chunk1: ['rock top fresh', function (c) { return chunk(0, c); }], chunk2: ['rock top fresh', function (c) { return chunk(1, c); }], chunk3: ['rock top fresh', function (c) { return chunk(2, c); }], chunk4: ['rock top fresh', function (c) { return chunk(3, c); }],
    // 6 x 4 x 5 m. One rock as big as a cabin, split down the middle, for a road that has to go round it
    slideblock: ['rock top fresh soil', function (c) {
      return add([chip(hull([[-2.6, 0, -1.7], [-2.4, 0, 1.6], [0, 0, 2.2], [0.1, 0, -2.1], [-2.9, 1.8, -0.4], [-2.2, 3.5, -1.1], [-1.8, 3.7, 0.9], [-0.35, 4.2, 0.7], [-0.4, 4.1, -1.2], [-0.05, 1.8, 2.3]], c.rock), c, -0.3),
        chip(hull([[0.35, 0, -2], [0.3, 0, 2], [2.3, 0, 1.7], [2.5, 0, -1.4], [2.8, 1.5, 0.2], [0.5, 1.6, 2.1], [0.95, 3.6, 0.8], [0.9, 3.5, -1], [2.2, 2.7, -0.9], [2.1, 2.5, 0.9]], c.rock), c, 0.5),
        hull([[-3.4, 0, 0.4], [-2.2, 0, 2.4], [0.4, 0, 2.9], [2.6, 0, 2.2], [3.4, 0, 0], [2.4, 0, -2.2], [-2.4, 0, -2.3], [-1.6, 0.5, 1.2], [1.6, 0.5, 1.2], [0, 0.5, -1.4]], c.soil),
        place(chunk(3, c), 3.1, 0.35, 1.7, 0.6, 0.5), place(chunk(0, c), -3, 0.3, 1.9, 1.9, 0.42)]);
    }],
    // 4.4 x 1.5 x 7 m. A flat slab come to rest on rubble. Its low end faces +z: drive up it and you leave the ground
    slideramp: ['rock top fresh soil', function (c) {
      return add([chip(hull([[-2, 0, 3.4], [2.1, 0, 3.2], [-2.2, 0, 2.4], [2.2, 0, 2.3], [-2.1, 1.02, -2.7], [1.9, 1.02, -3], [-2, 1.46, -2.5], [1.8, 1.46, -2.8]], c.rock), c, 2.9),
        hull([[-1.8, 0, 0.6], [1.8, 0, 0.6], [-1.9, 0, -2.6], [1.7, 0, -2.8], [-1.5, 1.1, -2.2], [1.4, 1.1, -2.3], [-1.5, 0.5, 0.2], [1.5, 0.5, 0.2]], c.soil),
        place(chunk(1, c), -1.75, 0.45, -2.75, 0.5, 0.5), place(chunk(3, c), 1.6, 0.36, -3, 1.2, 0.5), place(chunk(2, c), 0.1, 0.2, -3.2, 0.2, 0.5)]);
    }],
    // 9 x 0.4 x 5 m. Small stones that ran on past the rest. Low enough to drive over
    slidestones: ['rock top', function (c) {
      return add([[-3.9, -0.6, 0.36], [-2.6, 1.3, 0.24], [-1.7, -1.7, 0.3], [-0.7, 0.5, 0.42], [0.3, 2.1, 0.22], [1.1, -0.9, 0.28], [2, 0.9, 0.36], [3.1, -1.6, 0.24], [3.9, 0.3, 0.3], [0.2, -2.3, 0.2]].map(function (s, i) {
        var h = s[2] * 0.85, p = [[-0.9, 0, -0.7], [0.8, 0, -0.8], [0.9, 0, 0.6], [-0.7, 0, 0.8], [-0.35, h / s[2], -0.2], [0.4, h / s[2] * 0.9, 0.15]]; return chip(hull(put(p, s[0], 0, s[1], i * 1.7, s[2]), c.rock), { rock: c.rock, top: c.top, fresh: c.rock }, 0);
      }));
    }],
    // 7 x 3 x 3 m. A pine the slide snapped off and carried down
    slidepine: ['rock top fresh bark leaf', function (c) {
      function skirt(at, r, h, col) { return move(turnZ(lathe([[0, r], [h, 0]], 6, col, 0.12, at), -1.36), at, 0.98 + at * 0.21, 0); }
      return ground(add([limb([-3.4, 0.35, 0.1], [1.9, 1.45, 0], 0.42, c.bark), limb([-3.3, 0.4, 0.1], [-3.9, 0.95, 0.4], 0.2, c.bark), limb([-3.3, 0.4, 0], [-3.95, 0.45, -0.3], 0.18, c.bark), limb([-1.6, 0.75, 0], [-1.9, 1.6, 0.35], 0.13, c.bark),
        skirt(-0.6, 0.98, 1.7, c.leaf), skirt(0.6, 0.82, 1.6, tone(c.leaf, 1.14)), skirt(1.7, 0.62, 1.5, c.leaf), place(chunk(0, c), -1.9, 0.6, -0.9, 0.4, 0.8), place(chunk(3, c), 1.4, 0.5, 0.75, 1.1, 0.72)]));
    }],
    // 8.2 x 1.7 x 1.8 m. A roadside rail, stove in by one rock
    sliderail: ['rock top fresh wood rail', function (c) {
      var P = [[-4, 0.85, 0], [-1.7, 0.8, 0.05], [-0.5, 0.55, 0.95], [0.6, 0.5, 1], [1.8, 0.8, 0.08], [4, 0.85, 0]], m = mesh();
      for (var i = 0; i < 5; i++) if (i !== 2) m = merge(m, limb(P[i], P[i + 1], 0.26, c.rail));
      return ground(add([m, post(-3.6, -0.18, 0, 1.15, 0.24, c.wood), post(-1.75, -0.16, 0, 1.12, 0.24, c.wood), post(1.85, -0.14, 0, 1.12, 0.24, c.wood), post(3.6, -0.18, 0, 1.15, 0.24, c.wood), limb([0.1, 0.12, 0.5], [0.9, 0.25, 1.5], 0.24, c.wood), place(chunk(1, c), 0, 0.78, 0.1, 0.5, 0.88)]));
    }],
    // 1.5 x 3 x 0.3 m. Rocks coming down a slope, in shapes instead of words
    slidesign: ['wood sign', function (c) {
      function mark(p) { return front(p, 0.2, 0.26, NIGHT); }
      return add([post(0, 0, 0, 2.9, 0.16, c.wood), front([[0, 1.45], [0.78, 2.23], [0, 3.01], [-0.78, 2.23]], 0.08, 0.16, PALE), front([[0, 1.57], [0.66, 2.23], [0, 2.89], [-0.66, 2.23]], 0.15, 0.21, c.sign),
        mark([[-0.44, 2.09], [-0.1, 1.75], [0.16, 1.82], [-0.36, 2.44], [-0.5, 2.3]]), mark([[-0.16, 2.5], [0, 2.44], [0.08, 2.58], [-0.04, 2.7], [-0.17, 2.64]]), mark([[0.12, 2.17], [0.27, 2.14], [0.33, 2.28], [0.2, 2.38], [0.09, 2.3]]), mark([[0.22, 1.9], [0.31, 1.88], [0.36, 1.97], [0.28, 2.04], [0.2, 1.99]])]);
    }],
    // 5.4 x 2.8 x 3 m. One roll of the dust that runs ahead of it
    slidedust: ['dust', function (c) {
      return add([[-1.6, 0, 1.15, 0.95, 1], [0.1, -0.3, 1.5, 1.4, 2], [1.7, 0.1, 1.05, 0.85, 3]].map(function (p) { return move(ball(p[2], p[3], 7, p[4] === 2 ? c.dust : tone(c.dust, 0.93), 0.1, p[4]), p[0], p[3], p[1]); }));
    }]
  };

  // ---- Colors ----
  var LOOKS = {
    stone: { rock: '#766D64', top: '#A1998B', fresh: '#C2B7A2', soil: '#938A7D', dust: '#D9CFBA' },
    red: { rock: '#8F452C', top: '#C9774B', fresh: '#E0A578', soil: '#B2633C', dust: '#E9B583' },
    tan: { rock: '#8A5C3C', top: '#C39A68', fresh: '#E3C08E', soil: '#A9794F', dust: '#E8D0A4' },
    black: { rock: '#2E2C31', top: '#524C4D', fresh: '#7B4636', soil: '#454347', dust: '#A08A80' },
    mossy: { rock: '#5B625C', top: '#73844F', fresh: '#A39F86', soil: '#6A553C', dust: '#C9C2A2' },
    snowy: { rock: '#5E737F', top: '#F4F1E8', fresh: '#8FA3AB', soil: '#D5E0E4', dust: '#F4F1E8' }
  };
  var START = { rock: LOOKS.stone.rock, top: LOOKS.stone.top, fresh: LOOKS.stone.fresh, soil: LOOKS.stone.soil, dust: LOOKS.stone.dust, bark: '#6B4A25', leaf: '#35543F', wood: '#6B4A25', sign: '#E0A23A', rail: '#D9D2C0' };
  var SUITS = { stone: 'hills night alpine summit summitcloud talus talusnight aspens aspenfog storm', red: 'mesa slickrock redrock dusk', tan: 'badlands dunes creek', black: 'cinder lava lavanight eruption', mossy: 'forest forestfog', snowy: 'snow powder frozen blizzard' }, PLACES = {};
  Object.keys(SUITS).forEach(function (k) { SUITS[k].split(' ').forEach(function (l) { PLACES[l] = k; }); });

  // ---- Coming down ----
  // The hillside a rock bounces on: height at each z, from the lip of the cliff to the road
  var HILL = [[-13, 13.6], [-9.2, 6.2], [-6, 3], [0, 0.6], [5, 0]], LASTS = 5.2;
  function high(z) { for (var i = 1; i < HILL.length; i++) if (z <= HILL[i][0]) { var a = HILL[i - 1], b = HILL[i], k = Math.max(0, (z - a[0]) / (b[0] - a[0])); return a[1] + (b[1] - a[1]) * k; } return 0; }
  function fall(t) {
    var rocks = REST.map(function (r, i) {
      // The furthest ones go first. Three hops, each lower and shorter, then still
      var wait = [0.9, 0.35, 0, 0.55, 1.9, 0.75, 0.2, 2.1, 0.45, 2.3, 1.1, 1.35, 0.1, 0.65][i], u = Math.max(0, Math.min(1, (t - wait) / 2.7)), x0 = r[2] * 0.42, z0 = -12.6, n = r[0], size = r[1];
      var STOPS = [0, 0.42, 0.72, 0.9, 1], WAY = [0, 0.45, 0.76, 0.93, 1], HOP = [2.2, 1.7, 0.7, 0.12], k = 0; while (k < 3 && u > STOPS[k + 1]) k++;
      var f = (u - STOPS[k]) / (STOPS[k + 1] - STOPS[k]), s = WAY[k] + (WAY[k + 1] - WAY[k]) * f, z = z0 + (r[4] - z0) * s, at = function (w) { return w === 1 ? r[3] : w === 0 ? high(z0) + size * 0.8 : high(z0 + (r[4] - z0) * w) + size * 0.8; };
      var y = at(WAY[k]) + (at(WAY[k + 1]) - at(WAY[k])) * f + HOP[k] * 4 * f * (1 - f);
      return { name: 'chunk' + (n + 1), x: x0 + (r[2] - x0) * s, y: y, z: z, yaw: -r[5], pitch: (s - 1) * Math.PI * 2 * Math.max(1, Math.round(2.4 / size)), size: size, down: u === 1 };
    });
    var p = Math.max(0, Math.min(1, (t - 0.8) / 3)), heap = p * p * (3 - 2 * p), dust = [];
    for (var i = 0; i < 5; i++) { var q = (t - 0.9 - i * 0.22) / 3.4; if (q > 0 && q < 1) dust.push({ x: [-1, 4.6, -5.4, 2.2, -3][i], y: 0, z: -6 + 9.5 * (1 - (1 - q) * (1 - q)), size: 1.25 * Math.sin(Math.PI * Math.sqrt(q)) }); }
    return { rocks: rocks, heap: heap < 0.08 ? 0 : heap, dust: dust, done: t >= LASTS };
  }

  var cache = {}, SWAPS = {}; Object.keys(PIECES).forEach(function (n) { SWAPS[n] = {}; PIECES[n][0].split(' ').forEach(function (k) { SWAPS[n][k] = START[k]; }); });
  function get(name, look) {
    if (!PIECES[name]) throw new Error('No rock slide piece called ' + name);
    var c = {}; look = look || {}; Object.keys(SWAPS[name]).forEach(function (k) { c[k] = look[k] || START[k]; });
    var key = name + JSON.stringify(c); return cache[key] || (cache[key] = PIECES[name][1](c));
  }
  return { get: get, names: Object.keys(PIECES), swaps: SWAPS, looks: LOOKS, places: PLACES, fall: fall, lasts: LASTS, reach: 5 };
})();
