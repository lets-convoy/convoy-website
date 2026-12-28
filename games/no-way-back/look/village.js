// The village at the end of a circuit, built in code like props.js, and in the same format: meters, +x right, +y up,
// { v: 9 numbers a triangle, c: one color a triangle }, counter-clockwise from outside, standing on y = 0. The front of everything faces +z.
//   HOT_VILLAGE.names             every piece, buildings first
//   HOT_VILLAGE.get(name, look)   its mesh. look swaps colors by name: { wall, roof, trim, sign, door, window, lit, wood, stone, metal, cloth }
//   HOT_VILLAGE.swaps[name]       the names that piece uses, with their start colors
//   HOT_VILLAGE.dress(country, name)  a look for that piece in snow, desert, forest or coast: get('store', HOT_VILLAGE.dress('snow', 'store')).
//                                 Buildings side by side get different walls, and always the same ones
//   HOT_VILLAGE.looks             the colors behind dress, with a list of walls for each country
// lit is for night: { lit: '#FFF4C4' } fills the windows with that color, which is one the renderer lets glow.
window.HOT_VILLAGE = (function () {
  'use strict';
  var PALE = '#FBF6EA', CREAM = '#F3E6CB', SAND = '#D9BE8C', NIGHT = '#22333F', DARK = '#111B22', SLATE = '#3C5361', MIST = '#8FA3AB', STONE = '#6F7B80',
    OCHRE = '#E0A23A', RUST = '#A9672F', RED = '#A3352A', SAGE = '#6F8F72', PINE = '#35543F', WOOD = '#6B4A25', LIGHT = '#FFF4C4';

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

  // The same color, lighter or darker, for a second tone on one surface
  function tone(hex, k) { return '#' + [1, 3, 5].map(function (i) { return ('0' + Math.max(0, Math.min(255, Math.round(parseInt(hex.substr(i, 2), 16) * k))).toString(16)).slice(-2); }).join('').toUpperCase(); }

  // ---- Parts of buildings ----
  // A flat outline of [x, y] points, z0 to z1 deep
  function front(pts, z0, z1, col) { return turnY(prism(pts.map(function (p) { return [-p[0], p[1]]; }), z0, z1, col), -Math.PI / 2); }
  function gable(w, l, h, rise, col) { return front([[-w / 2, 0], [w / 2, 0], [w / 2, h], [0, h + rise], [-w / 2, h]], -l / 2, l / 2, col); }
  function lid(w, l, h, rise, over, col) { // Its roof
    var s = rise / (w / 2), a = w / 2 + over, y = h + rise - 0.04, t = 0.26;
    return front([[-a, y - s * a], [0, y], [a, y - s * a], [a, y - s * a + t], [0, y + t], [-a, y - s * a + t]], -l / 2 - over, l / 2 + over, col);
  }
  // On a front wall at z: a window in its frame, and a door
  function pane(c, x, y, w, h, z) { return merge(box(x - w / 2 - 0.15, x + w / 2 + 0.15, y - 0.15, y + h + 0.15, z - 0.1, z + 0.1, c.trim), box(x - w / 2, x + w / 2, y, y + h, z, z + 0.2, c.lit || c.window)); }
  function door(c, x, w, h, z) { return merge(box(x - w / 2 - 0.15, x + w / 2 + 0.15, 0, h + 0.15, z - 0.1, z + 0.1, c.trim), box(x - w / 2, x + w / 2, 0.1, h, z, z + 0.2, c.door)); }
  // Something made for a front wall at z = 0, put on the wall at x that faces right or left
  function right(m, x, z) { return move(turnY(m, Math.PI / 2), x, 0, z || 0); }
  function left(m, x, z) { return move(turnY(m, -Math.PI / 2), x, 0, z || 0); }
  function chimney(c, x, z, y0, y1) { return merge(box(x - 0.4, x + 0.4, y0, y1, z - 0.4, z + 0.4, c.stone), box(x - 0.53, x + 0.53, y1 - 0.05, y1 + 0.24, z - 0.53, z + 0.53, tone(c.stone, 0.8))); }
  function post(x, z, y0, y1, w, col) { return box(x - w / 2, x + w / 2, y0, y1, z - w / 2, z + w / 2, col); }

  // Each has its start colors, then its shape
  var BUILDINGS = {
    // 9 x 6.7 x 10.6 m. General store: a tall false front, a porch the whole width, and a blank board where a name would go
    store: [{ wall: OCHRE, roof: SLATE, trim: CREAM, sign: NIGHT, door: RED, window: MIST, wood: WOOD }, function (c) {
      return merge(box(-4.3, 4.3, 0, 4.1, -4.6, 3, tone(c.wall, 0.84)), box(-4.45, 4.45, 4.05, 4.35, -4.8, 2.95, c.roof),
        front([[-4.5, 0], [4.5, 0], [4.5, 5.3], [2.9, 5.3], [2.9, 6.4], [-2.9, 6.4], [-2.9, 5.3], [-4.5, 5.3]], 2.9, 3.3, c.wall), box(-3.15, 3.15, 6.3, 6.7, 2.8, 3.55, c.trim), both(box(3.05, 4.65, 5.2, 5.5, 2.8, 3.55, c.trim)),
        box(-2.6, 2.6, 4.45, 5.9, 3.2, 3.5, c.trim), box(-2.4, 2.4, 4.65, 5.7, 3.4, 3.62, c.sign),
        box(-4.55, 4.55, 0, 0.35, 3.2, 5.8, c.wood), prism([[3.25, 3.75], [3.25, 3.95], [5.95, 3.35], [5.95, 3.1]], -4.65, 4.65, c.roof), box(-1.2, 1.2, 0, 0.18, 5.7, 6.2, tone(c.wood, 1.2)),
        both(merge(post(4.2, 5.5, 0.3, 3.3, 0.24, c.trim), post(1.5, 5.5, 0.3, 3.3, 0.24, c.trim), box(1.5, 4.2, 1.1, 1.25, 5.43, 5.57, c.trim), pane(c, 2.75, 1.05, 2, 1.6, 3.3))),
        move(door(c, 0, 1.4, 2.4, 3.3), 0, 0.35, 0), right(pane(c, 1.6, 1.3, 1.3, 1.4, 0), 4.3), left(pane(c, -1.6, 1.3, 1.3, 1.4, 0), -4.3));
    }],
    // 12 x 5.7 x 12.3 m. Garage and gas station: two bay doors, one of them up, an office, and a roof on two posts over one old pump
    garage: [{ wall: CREAM, roof: RED, trim: RED, sign: RED, door: MIST, window: SLATE, lit: '', stone: STONE }, function (c) {
      function bay(x, up) { return merge(box(x - 1.65, x + 1.65, 0, 3.35, -0.1, 0.1, c.trim), up ? box(x - 1.45, x + 1.45, 0.02, 3.15, 0, 0.16, c.lit || DARK) : box(x - 1.45, x + 1.45, 0.02, 3.15, 0, 0.18, c.door), up ? box(x - 1.48, x + 1.48, 2.55, 3.18, 0.02, 0.24, c.door) : merge(box(x - 1.48, x + 1.48, 0.95, 1.1, 0.02, 0.26, tone(c.door, 0.75)), box(x - 1.48, x + 1.48, 2, 2.15, 0.02, 0.26, tone(c.door, 0.75)))); }
      return merge(box(-6, 6, 0, 4.2, -6.3, 0, c.wall), box(-6.15, 6.15, 4.1, 4.7, -6.45, 0.2, c.roof), front([[-2.4, 4.6], [2.4, 4.6], [1.7, 5.7], [-1.7, 5.7]], -0.25, 0.3, c.wall), front([[-1.7, 4.85], [1.7, 4.85], [1.35, 5.4], [-1.35, 5.4]], 0.2, 0.45, c.sign),
        bay(-4, true), bay(-0.3, false), door(c, 2.55, 1.05, 2.4, 0), pane(c, 4.5, 1, 1.9, 1.5, 0), box(1.6, 6, 3.55, 3.85, -0.1, 5.8, c.wall), box(1.45, 6.15, 3.8, 4.1, -0.05, 5.95, c.roof), post(2.1, 5.3, 0, 3.6, 0.28, c.trim), post(5.5, 5.3, 0, 3.6, 0.28, c.trim),
        box(2.6, 5, 0, 0.22, 3.6, 4.8, c.stone), move(pump(c), 3.8, 0.2, 4.2), left(pane(c, -3, 1.4, 1.5, 1.2, 0), -6), right(pane(c, 3, 1.4, 1.5, 1.2, 0), 6));
    }],
    // 11.4 x 6.3 x 6.3 m. Diner: a long car with a rounded roof, a stripe, a row of windows, and an arrow on a pole
    diner: [{ wall: MIST, roof: SLATE, trim: CREAM, sign: RED, door: RED, window: NIGHT, stone: STONE }, function (c) {
      var m = merge(box(-5, 5, 0, 0.6, -2.4, 2.4, c.stone), prism([[-2.6, 0.55], [2.6, 0.55], [2.6, 3], [-2.6, 3]], -5.3, 5.3, c.wall), prism([[-2.85, 2.95], [2.85, 2.95], [2.7, 3.5], [1.6, 3.95], [-1.6, 3.95], [-2.7, 3.5]], -5.55, 5.55, c.roof), box(-5.4, 5.4, 1.1, 1.4, -2.7, 2.7, c.trim),
        merge(box(-0.85, 0.85, 0, 3.05, 2.5, 3.5, c.wall), box(-1.1, 1.1, 3, 3.3, 2.4, 3.75, c.sign), door(c, 0, 1.1, 2.6, 3.5)), box(-0.8, 0.8, 0, 0.12, 3.5, 4.1, c.stone));
      [-4.35, -3, -1.65, 1.65, 3, 4.35].forEach(function (x) { m = merge(m, box(x - 0.55, x + 0.55, 1.6, 2.7, 2.5, 2.72, c.lit || c.window)); });
      return merge(m, right(box(-1.4, 1.4, 1.6, 2.7, -0.1, 0.12, c.lit || c.window), 5.3), left(box(-1.4, 1.4, 1.6, 2.7, -0.1, 0.12, c.lit || c.window), -5.3),
        post(3.7, 0, 3.9, 5.2, 0.2, c.trim), post(1.7, 0, 3.9, 5.2, 0.2, c.trim), front([[0.9, 4.75], [3.9, 4.75], [3.9, 4.4], [5, 5.4], [3.9, 6.35], [3.9, 6], [0.9, 6]], -0.14, 0.14, c.sign), box(1.2, 3.7, 5.1, 5.65, -0.24, 0.24, c.lit || c.trim));
    }],
    // 6.6 x 13 x 11.3 m. Chapel: a steep roof, and a bell you can see in the tower
    chapel: [{ wall: CREAM, roof: SLATE, trim: MIST, door: RED, window: SLATE, stone: STONE }, function (c) {
      var m = merge(box(-3.1, 3.1, 0, 0.4, -5.6, 3.1, c.stone), move(gable(5.8, 8.4, 3.8, 3.2, c.wall), 0, 0, -1.3), move(lid(5.8, 8.4, 3.8, 3.2, 0.35, c.roof), 0, 0, -1.3),
        box(-1.35, 1.35, 0, 7.3, 2.4, 5.1, c.wall), box(-1.6, 1.6, 7.2, 7.55, 2.15, 5.35, c.trim), box(-1.6, 1.6, 9.3, 9.6, 2.15, 5.35, c.trim), move(lathe([[0, 2.15], [3.4, 0]], 4, c.roof), 0, 9.55, 3.75));
      [[-1.15, 2.6], [1.15, 2.6], [-1.15, 4.9], [1.15, 4.9]].forEach(function (p) { m = merge(m, post(p[0], p[1], 7.45, 9.4, 0.32, c.wall)); });
      m = merge(m, move(lathe([[0, 0.62], [0.3, 0.42], [0.85, 0.32], [1.05, 0.12]], 6, OCHRE), 0, 7.95, 3.75), post(0, 3.75, 8.9, 9.4, 0.12, NIGHT), door(c, 0, 1.4, 2.7, 5.1), front([[-0.5, 4.2], [0.5, 4.2], [0.5, 5.4], [0, 6.2], [-0.5, 5.4]], 5, 5.25, c.lit || c.window), box(-1.1, 1.1, 0, 0.12, 5.1, 5.9, c.stone));
      [-4, -1.4, 1].forEach(function (z) { var w = front([[-0.4, 1.4], [0.4, 1.4], [0.4, 2.8], [0, 3.4], [-0.4, 2.8]], -0.1, 0.15, c.lit || c.window); m = merge(m, right(w, 2.9, z), left(w, -2.9, z)); });
      return m;
    }],
    // 8 x 5.8 x 8.1 m. A low cottage with a deep porch under one long roof
    cottage: [{ wall: SAGE, roof: RUST, trim: CREAM, door: OCHRE, window: SLATE, stone: STONE, wood: WOOD }, function (c) {
      return merge(prism([[-3.2, 0], [1.8, 0], [1.8, 3.35], [-0.2, 4.6], [-3.2, 2.75]], -3.7, 3.7, c.wall), prism([[-3.65, 2.43], [-0.2, 4.56], [4.1, 2.55], [4.1, 2.83], [-0.2, 4.86], [-3.65, 2.73]], -4, 4, c.roof),
        box(-3.74, 3.74, 0, 0.3, 1.7, 3.9, c.wood), both(merge(post(3.5, 3.7, 0.25, 2.8, 0.22, c.trim), post(1.1, 3.7, 0.25, 2.8, 0.22, c.trim), box(1.1, 3.5, 1, 1.15, 3.64, 3.76, c.trim), pane(c, 2.2, 1.1, 1.4, 1.2, 1.8))),
        move(door(c, 0, 1.15, 2.2, 1.8), 0, 0.28, 0), chimney(c, -2.4, -1, 2.5, 5.55), box(-0.8, 0.8, 0, 0.15, 3.9, 4.4, c.stone), right(pane(c, 0.9, 1.1, 1.3, 1.2, 0), 3.7), left(pane(c, -0.9, 1.1, 1.3, 1.2, 0), -3.7));
    }],
    // 6.4 x 9.3 x 9.2 m. A tall, narrow house of two floors
    townhouse: [{ wall: RUST, roof: NIGHT, trim: CREAM, door: SLATE, window: MIST, stone: STONE }, function (c) {
      var w = merge(pane(c, 0, 1.1, 1.1, 1.5, 0), pane(c, 0, 4, 1.1, 1.5, 0));
      return merge(gable(5.6, 7.4, 6, 2.7, c.wall), lid(5.6, 7.4, 6, 2.7, 0.4, c.roof), box(-2.9, 2.9, 3.15, 3.4, -3.8, 3.8, c.trim), both(pane(c, 1.35, 4, 1.05, 1.5, 3.7)), pane(c, 1.35, 1.1, 1.2, 1.5, 3.7), front([[-0.5, 6.4], [0.5, 6.4], [0.5, 7], [0, 7.5], [-0.5, 7]], 3.6, 3.88, c.lit || c.window),
        door(c, -1.35, 1.15, 2.3, 3.7), move(lid(1.5, 0.8, 2.6, 0.5, 0.15, c.roof), -1.35, 0, 4.2), chimney(c, 1.7, -2, 6, 9.05), right(w, 2.8, 1.6), right(w, 2.8, -1.6), left(w, -2.8, 1.6), left(w, -2.8, -1.6));
    }],
    // 7.4 x 7 x 8.9 m. A cabin that's mostly roof
    aframe: [{ wall: WOOD, roof: PINE, trim: CREAM, door: RED, window: MIST, stone: STONE, wood: RUST }, function (c) {
      return merge(front([[-3.2, 0.3], [3.2, 0.3], [0, 6.6]], -3.4, 2.6, c.wall), front([[-3.7, 0], [-3.3, 0], [0, 6.5], [3.3, 0], [3.7, 0], [0, 7]], -3.9, 3.6, c.roof), box(-2.9, 2.9, 0, 0.4, -3.3, 5, c.wood),
        front([[-1.2, 3.1], [1.2, 3.1], [0, 5.5]], 2.5, 2.72, c.trim), front([[-0.92, 3.27], [0.92, 3.27], [0, 5.12]], 2.6, 2.84, c.lit || c.window), move(door(c, -0.75, 1, 2.1, 2.6), 0, 0.35, 0), pane(c, 0.85, 1.2, 1, 1.15, 2.6),
        both(merge(post(2.7, 4.8, 0.3, 1.35, 0.18, c.trim), box(1, 2.7, 1.2, 1.35, 4.73, 4.87, c.trim), post(1, 4.8, 0.3, 1.35, 0.18, c.trim))), chimney(c, 1.9, -1.8, 1.8, 5.9));
    }],
    // 13.5 x 9.7 x 10.8 m. Feed barn: a bent roof, crossed doors, a hay door, and a grain tower
    barn: [{ wall: RED, roof: SLATE, trim: CREAM, door: RED, metal: MIST, window: DARK, stone: STONE }, function (c) {
      var o = [[-4.5, 0], [4.5, 0], [4.5, 3.9], [3.1, 6.4], [0, 7.7], [-3.1, 6.4], [-4.5, 3.9]], dark = tone(c.door, 0.78);
      function cross(x0, x1, y0, y1, z) { return merge(beam([x0, y0, z], [x1, y1, z], 0.18, c.trim), beam([x0, y1, z], [x1, y0, z], 0.18, c.trim)); }
      return merge(front(o, -5, 5, c.wall), front([[-4.95, 3.6], [-4.45, 3.75], [-3.05, 6.35], [0, 7.62], [3.05, 6.35], [4.45, 3.75], [4.95, 3.6], [3.3, 6.65], [0, 8.02], [-3.3, 6.65]], -5.4, 5.4, c.roof),
        box(-2.15, 2.15, 0, 3.55, 4.9, 5.1, c.trim), both(box(0.06, 2, 0.02, 3.4, 5, 5.18, dark)), both(cross(0.2, 1.86, 0.2, 3.2, 5.2)), box(-0.95, 0.95, 4.45, 6.2, 4.9, 5.1, c.trim), box(-0.8, 0.8, 4.6, 6.05, 5, 5.2, c.lit || c.window), box(-0.13, 0.13, 6.75, 7, 4.9, 6.1, c.trim),
        both(merge(box(2.75, 3.65, 1.3, 2.3, 4.9, 5.15, c.lit || c.window))), move(lathe([[0, 2.05], [0.4, 2.05]], 8, c.stone), 6.9, 0, -2), move(lathe([[0.3, 1.9, c.metal], [2.6, 1.9, tone(c.metal, 0.85)], [5, 1.9, c.metal], [7.4, 1.9, c.roof], [9.3, 0.4, c.roof], [9.7, 0]], 8, c.metal), 6.9, 0, -2));
    }]
  };

  // One old pump with a round top. It stands in front of the garage, and on its own too
  function pump(c) { return merge(box(-0.42, 0.42, 0, 0.2, -0.32, 0.32, STONE), box(-0.34, 0.34, 0.15, 1.45, -0.25, 0.25, c.sign), box(-0.25, 0.25, 0.85, 1.3, 0.2, 0.32, PALE), box(-0.24, 0.24, 1.4, 1.65, -0.18, 0.18, c.sign), turnX(move(cyl(0.32, 0.2, 8, c.lit || PALE), 0, -0.1, -1.92), Math.PI / 2)); }

  // Hangs from two posts, 14 m apart inside, and never lower than 5.5 m
  function across(c, n, hang) {
    var X = 7.15, sag = function (x) { return 6.3 + 0.75 * x * x / X / X; }, m = both(merge(post(X, 0, 0, 7.3, 0.28, c.wood), box(X - 0.14, X + 0.4, 0, 0.35, -0.3, 0.3, c.stone))), k;
    for (k = 0; k < 4; k++) { var a = -X + k * X / 2, b = a + X / 2; m = merge(m, beam([a, sag(a), 0], [b, sag(b), 0], 0.06, NIGHT)); }
    for (k = 0; k < n; k++) { var x = (k + 0.5 - n / 2) * 13.4 / n, p = Math.floor((x + X) / (X / 2)), l = -X + p * X / 2, t = (x - l) / (X / 2); m = merge(m, move(hang(k), x, sag(l) * (1 - t) + sag(l + X / 2) * t, 0)); }
    return m;
  }
  function pennant(col) { return four([[-0.42, 0, 0.03], [0.42, 0, 0.03], [0, -0.72, 0], [0, 0, -0.05]], col); }
  function four(p, col) { var m = mesh(); tri(m, p[0], p[2], p[1], col); tri(m, p[0], p[1], p[3], col); tri(m, p[1], p[2], p[3], col); tri(m, p[2], p[0], p[3], col); return solid(m); } // Four corners make a thin flag

  var STREET = {
    // 4.5 x 10.2 x 4.5 m. Water tower
    watertower: [{ wall: RUST, roof: SLATE, wood: WOOD, trim: NIGHT }, function (c) {
      var m = merge(move(lathe([[0, 2.05, c.wall], [1.5, 2.05, c.trim], [1.75, 2.05, c.wall], [3.2, 2.2, c.roof], [4.6, 0]], 8, c.wall), 0, 5.6, 0), box(-2, 2, 5.3, 5.65, -2, 2, c.wood));
      [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (s) { m = merge(m, hexa([[-0.16, 0, -0.16], [0.16, 0, -0.16], [0.16, 0, 0.16], [-0.16, 0, 0.16], [-0.16, 5.4, -0.16], [0.16, 5.4, -0.16], [0.16, 5.4, 0.16], [-0.16, 5.4, 0.16]].map(function (p) { return [p[0] + s[0] * (p[1] ? 1.5 : 2), p[1], p[2] + s[1] * (p[1] ? 1.5 : 2)]; }), c.wood)); });
      return merge(m, box(-1.85, 1.85, 2.5, 2.7, 1.68, 1.86, c.wood), box(-1.85, 1.85, 2.5, 2.7, -1.86, -1.68, c.wood));
    }],
    // 3 m of rail fence, along x: put one every 3 m
    railfence: [{ wood: WOOD }, function (c) { return merge(post(-1.5, 0, 0, 1.25, 0.2, c.wood), post(1.5, 0, 0, 1.25, 0.2, c.wood), box(-1.5, 1.5, 0.92, 1.07, -0.05, 0.05, tone(c.wood, 1.25)), box(-1.5, 1.5, 0.46, 0.61, -0.05, 0.05, tone(c.wood, 1.25))); }],
    // 3 m of picket fence, the same way
    picket: [{ trim: CREAM }, function (c) {
      var m = merge(box(-1.5, 1.5, 0.3, 0.42, -0.08, 0, tone(c.trim, 0.8)), box(-1.5, 1.5, 0.72, 0.84, -0.08, 0, tone(c.trim, 0.8)));
      for (var k = 0; k < 6; k++) m = merge(m, move(front([[-0.13, 0], [0.13, 0], [0.13, 0.95], [0, 1.15], [-0.13, 0.95]], -0.02, 0.06, c.trim), -1.25 + k * 0.5, 0, 0));
      return m;
    }],
    // 14.9 x 7.3 x 0.6 m. Flags across the road, along x: the road runs through it along z
    bunting: [{ cloth: RED, sign: OCHRE, trim: CREAM, wood: WOOD, stone: STONE }, function (c) { return across(c, 11, function (k) { return pennant([c.cloth, c.trim, c.sign][k % 3]); }); }],
    // The same with lamps, which always glow
    stringlights: [{ lit: LIGHT, wood: WOOD, stone: STONE }, function (c) { return across(c, 6, function () { return lathe([[-0.45, 0], [-0.2, 0.2], [0.02, 0]], 4, c.lit); }); }],
    // 0.9 x 4.3 x 0.9 m
    streetlamp: [{ trim: NIGHT, lit: LIGHT }, function (c) { return merge(lathe([[0, 0.3], [0.5, 0.16], [0.5, 0.09], [3.4, 0.07]], 6, c.trim), move(lathe([[0, 0.14], [0.55, 0.26]], 6, c.lit), 0, 3.38, 0), move(lathe([[0, 0.45], [0.35, 0]], 6, c.trim), 0, 3.9, 0)); }],
    mailbox: [{ sign: RED, wood: WOOD, trim: CREAM }, function (c) { return merge(post(0, 0, 0, 1.05, 0.13, c.wood), front([[-0.19, 1], [0.19, 1], [0.19, 1.28], [0.1, 1.42], [-0.1, 1.42], [-0.19, 1.28]], -0.32, 0.32, c.sign), box(0.18, 0.24, 1.2, 1.6, -0.12, -0.05, c.trim), box(0.18, 0.24, 1.45, 1.6, -0.05, 0.14, c.trim)); }],
    bench: [{ wood: RUST, trim: NIGHT }, function (c) { return merge(box(-0.95, 0.95, 0.44, 0.54, 0, 0.5, c.wood), hexa([[-0.95, 0.62, -0.06], [0.95, 0.62, -0.06], [0.95, 0.62, 0.02], [-0.95, 0.62, 0.02], [-0.95, 1.02, -0.18], [0.95, 1.02, -0.18], [0.95, 1.02, -0.1], [-0.95, 1.02, -0.1]], c.wood), both(merge(box(0.62, 0.74, 0, 0.46, 0.02, 0.46, c.trim), beam([0.68, 0.4, 0], [0.68, 1, -0.16], 0.1, c.trim)))); }],
    // 1.9 x 1.7 x 4.2 m. A flat trailer with a covered load, its hitch toward +z
    trailer: [{ wood: WOOD, cloth: SAGE, trim: NIGHT }, function (c) {
      return merge(box(-0.8, 0.8, 0.6, 0.75, -1.5, 1.5, c.trim), both(box(0.72, 0.8, 0.7, 1.1, -1.5, 1.5, c.wood)), box(-0.8, 0.8, 0.7, 1.1, -1.5, -1.42, c.wood), front([[-0.68, 0.72], [0.68, 0.72], [0.62, 1.35], [0.2, 1.68], [-0.35, 1.6], [-0.66, 1.25]], -1.35, 1.2, c.cloth), both(beam([0.6, 0.67, 1.45], [0.05, 0.6, 2.6], 0.1, c.trim)), post(0, 2.35, 0, 0.62, 0.09, c.trim), both(move(cylX(0.36, 0.2, 6, DARK), 0.92, 0.36, -0.1)));
    }],
    // 2.4 x 1.3 x 0.9 m
    woodpile: [{ wood: WOOD, trim: SAND }, function (c) {
      var m = mesh();
      [[0.17, [-0.78, -0.39, 0, 0.39, 0.78]], [0.5, [-0.59, -0.2, 0.2, 0.59]], [0.83, [-0.39, 0, 0.39]]].forEach(function (r, i) { r[1].forEach(function (x, k) { m = merge(m, move(box(-0.18, 0.18, -0.17, 0.17, -0.45 + (i + k) % 2 * 0.06, 0.42, (i + k) % 2 ? c.wood : c.trim), x, r[0], 0)); }); });
      return m;
    }],
    pump: [{ sign: RED, lit: '' }, pump],
    // 15.7 x 7.9 x 1.4 m. The finish, 14 m wide inside and 5.6 m high, facing +z
    villagearch: [{ wood: WOOD, stone: STONE, sign: NIGHT, trim: CREAM, roof: SLATE }, function (c) {
      var m = merge(both(merge(post(7.3, 0, 0.6, 6.2, 0.5, c.wood), hexa([[7.02, 0, -0.65], [7.85, 0, -0.65], [7.85, 0, 0.65], [7.02, 0, 0.65], [7.04, 1, -0.42], [7.62, 1, -0.42], [7.62, 1, 0.42], [7.04, 1, 0.42]], c.stone))), box(-7.75, 7.75, 5.6, 6, -0.3, 0.3, c.wood), box(-6.4, 6.4, 5.95, 7.15, -0.18, 0.18, c.trim),
        prism([[-0.65, 7.1], [0.65, 7.1], [0, 7.75]], -7, 7, c.roof));
      for (var k = 0; k < 5; k++) m = merge(m, box(-6.4 + k * 2.56, -3.84 + k * 2.56, k % 2 ? 6.55 : 6, k % 2 ? 7.1 : 6.55, -0.28, 0.28, c.sign));
      return m;
    }]
  };

  // ---- The same eight buildings, made for other country ----
  // More parts. cap is a lid of any thickness, lifted off the roof below it; drift is a roof with deep snow on it
  function cap(w, l, h, rise, over, col, t, up) {
    var s = rise / (w / 2), a = w / 2 + over, y = h + rise - 0.04 + (up || 0);
    return front([[-a, y - s * a], [0, y], [a, y - s * a], [a, y - s * a + t], [0, y + t], [-a, y - s * a + t]], -l / 2 - over, l / 2 + over, col);
  }
  function drift(w, l, h, rise, over, c) { return merge(cap(w, l, h, rise, over, c.roof, 0.24), cap(w, l, h, rise, over - 0.1, c.snow, 0.46, 0.22)); }
  function side(m) { return turnY(m, Math.PI / 2); } // Its ridge from side to side
  function shed(x0, x1, z0, y0, z1, y1, t, col) { return prism([[z0, y0], [z1, y1], [z1, y1 + t], [z0, y0 + t]], x0, x1, col); } // A flat roof that slopes from z0 to z1
  function hip(x0, x1, z0, z1, y, h, inX, inZ, col) { return hexa([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [x0 + inX, y + h, z0 + inZ], [x1 - inX, y + h, z0 + inZ], [x1 - inX, y + h, z1 - inZ], [x0 + inX, y + h, z1 - inZ]], col); } // Leans in on all four sides
  function win(c, x, y, w, h, z) { return box(x - w / 2, x + w / 2, y, y + h, z - 0.1, z + 0.14, c.lit || c.window); } // A window with no frame
  function flue(c, x, z, y0, y1) { return merge(chimney(c, x, z, y0, y1), box(x - 0.46, x + 0.46, y1 + 0.2, y1 + 0.52, z - 0.46, z + 0.46, c.snow)); }
  function ice(at) { return at.map(function (p) { return move(lathe([[-p[3], 0], [0.1, 0.13]], 3, PALE), p[0], p[1], p[2]); }).reduce(function (a, b) { return merge(a, b); }); }
  function balcony(c, x0, x1, y, z0, z1) { return merge(box(x0 - 0.05, x1 + 0.05, y, y + 0.18, z0, z1 + 0.05, c.wood), box(x0 - 0.02, x1 + 0.02, y + 0.4, y + 1, z1 - 0.12, z1, c.trim), both(box(x1 - 0.14, x1 + 0.02, y + 0.1, y + 1, z0 + 0.02, z1 - 0.06, c.trim))); }
  function logs(x0, x1, y0, h, z0, z1, n, col) { var m = mesh(), k, d = h / n; for (k = 0; k < n; k++) { var i = k % 2, o = i ? 0.28 : 0; m = merge(m, box(x0 - o, x1 + o, y0 + k * d - (k ? 0.01 : 0), y0 + k * d + d, z0 + i * 0.08, z1 - i * 0.08, i ? tone(col, 0.84) : col)); } return m; } // Big logs, every second one longer
  function mud(x0, x1, y0, h, z0, z1, col) { return hip(x0, x1, z0, z1, y0, h, 0.22, 0.22, col); } // Thick earth walls
  function bell(x, y, z, k) { return move(lathe([[0, 0.62 * k], [0.3 * k, 0.42 * k], [0.95 * k, 0.24 * k]], 6, OCHRE), x, y, z); }
  function arc(w, h, rise, n) { var p = [], k; for (k = 0; k <= n; k++) p.push([Math.cos(k / n * Math.PI) * w / 2, h + Math.sin(k / n * Math.PI) * rise]); return p; }
  function vault(w, l, h, rise, n, col) { return front([[-w / 2, 0], [w / 2, 0]].concat(arc(w, h, rise, n)), -l / 2, l / 2, col); }
  function bay(c, x, w, h, z, open) { return merge(box(x - w / 2 - 0.2, x + w / 2 + 0.2, 0, h + 0.2, z - 0.1, z + 0.1, c.trim), box(x - w / 2, x + w / 2, 0.02, h, z, z + 0.18, open ? c.lit || DARK : c.door), open ? box(x - w / 2 - 0.03, x + w / 2 + 0.03, h - 0.6, h + 0.03, z + 0.02, z + 0.26, c.door) : box(x - w / 2 - 0.03, x + w / 2 + 0.03, h * 0.48, h * 0.48 + 0.16, z + 0.02, z + 0.26, tone(c.door, 0.75))); }
  function step(c, x, z, y) { return box(x - 0.8, x + 0.8, 0, y, z, z + 0.6, c.stone); }
  function up(m, y) { return move(m, 0, y, 0); }

  var BASE = {
    snow: { wall: '#8C5A3C', roof: WOOD, snow: PALE, trim: CREAM, door: RED, window: OCHRE, stone: STONE, wood: WOOD, sign: RED },
    mountain: { wall: '#9C6A3C', roof: PINE, trim: CREAM, door: RED, window: MIST, stone: '#8A8578', wood: WOOD, sign: OCHRE, cloth: RED, plant: SAGE },
    desert: { wall: '#D9A066', roof: '#8A5426', trim: WOOD, door: '#4F8A8B', window: NIGHT, stone: '#A98B62', wood: WOOD, sign: RED, metal: MIST },
    forest: { wall: '#8A5A30', roof: PINE, trim: SAND, door: RED, window: '#E9C46A', stone: STONE, wood: WOOD, sign: OCHRE, plant: SAGE },
    coast: { wall: PALE, roof: SLATE, trim: CREAM, door: RED, window: SLATE, stone: '#A9A08E', wood: '#A58A66', sign: RED, cloth: RED },
    volcano: { wall: '#565459', roof: RED, trim: CREAM, door: OCHRE, window: '#F0C36A', stone: '#39373D', wood: WOOD, sign: OCHRE, plant: '#7F8F56', metal: MIST }
  };
  // Which colors a building uses, the ones that aren't its country's usual ones, and its shape
  var LANDS = {
    // Steep roofs under deep snow, and warm windows
    snow: {
      store: ['wall roof snow trim door window stone wood sign', {}, function (c) { // Skis crossed over the sign
        return merge(gable(7, 8.4, 3.6, 4, c.wall), drift(7, 8.4, 3.6, 4, 0.6, c), box(-3.62, 3.62, 0, 0.65, -4.32, 4.32, c.stone), box(-3.6, 3.6, 0, 0.4, 4.2, 6.2, c.wood), shed(-3.85, 3.85, 4.1, 3.3, 6.5, 2.65, 0.22, c.roof), shed(-3.75, 3.75, 4.1, 3.5, 6.42, 2.86, 0.36, c.snow), both(post(3.4, 5.95, 0.3, 2.95, 0.28, c.wood)), box(-1.9, 1.9, 4.15, 5.15, 4.1, 4.42, c.sign),
          beam([-0.95, 5.35, 4.3], [0.95, 6.5, 4.3], 0.2, c.trim, 0.12), beam([0.95, 5.35, 4.42], [-0.95, 6.5, 4.42], 0.2, c.trim, 0.12), both(pane(c, 2.2, 1.2, 1.6, 1.4, 4.2)), up(door(c, 0, 1.3, 2.3, 4.2), 0.35), flue(c, -2.1, -2, 4.4, 7.9), ice([[-3.2, 2.7, 6.3, 0.6], [-1.6, 2.7, 6.3, 0.4], [1.2, 2.7, 6.3, 0.5], [2.8, 2.7, 6.3, 0.75]]));
      }],
      garage: ['wall roof snow trim door window stone sign', { wall: CREAM, trim: RED, door: MIST, roof: RED }, function (c) { // Snow banked up at both ends, and the pump under a little roof of its own
        return merge(move(side(gable(6.6, 11, 3.8, 2.6, c.wall)), 0, 0, -3.3), move(side(drift(6.6, 11, 3.8, 2.6, 0.5, c)), 0, 0, -3.3), bay(c, -3.4, 3, 3.1, 0, true), bay(c, 0.4, 3, 3.1, 0, false), door(c, 3.9, 1.1, 2.4, 0), right(pane(c, 3.2, 1.5, 1.4, 1.2, 0), 5.5), hip(-7.4, -5.3, -5.6, 0.4, 0, 1.7, 0.6, 1, c.snow), hip(5.3, 7.2, -6, -1, 0, 1.3, 0.6, 1, c.snow),
          box(3.1, 4.9, 0, 0.22, 3.9, 5.1, c.stone), move(pump(c), 4.4, 0.2, 4.5), post(3.4, 4.5, 0, 3.1, 0.24, c.trim), move(drift(2.6, 2.4, 2.4, 1.1, 0.2, c), 3.9, 0, 4.5));
      }],
      diner: ['wall roof snow trim door window stone', { wall: RED }, function (c) { // A round warming hut with a stove in the middle
        var m = merge(lathe([[0, 4.3, c.stone], [0.8, 4.3]], 8, c.stone), lathe([[0.7, 4.05], [3.3, 4.05]], 8, c.wall), lathe([[3.2, 4.95], [3.5, 4.95], [5.7, 1]], 8, c.roof), lathe([[3.48, 4.8], [3.95, 4.7], [6.3, 0.9]], 8, c.snow), lathe([[5.6, 0.5], [7.4, 0.5], [7.4, 0.75], [7.75, 0.75]], 6, c.stone));
        [-2, -1, 1, 2, 3, 4].forEach(function (k) { m = merge(m, turnY(k > 2 ? win(c, 0, 1.5, 1.8, 1.3, 3.74) : pane(c, 0, 1.5, 1.7, 1.2, 3.74), k * Math.PI / 4)); });
        return merge(m, box(-1, 1, 0, 3.05, 3.6, 5.2, c.wall), move(drift(2, 1.8, 2.9, 1, 0.2, c), 0, 0, 4.4), door(c, 0, 1.2, 2.4, 5.2));
      }],
      chapel: ['wall roof snow trim door window stone', { wall: '#6B4228', window: '#F0C36A' }, function (c) { // Roof over roof, like the old wooden churches of the north
        var m = merge(box(-3.6, 3.6, 0, 0.5, -5, 4.3, c.stone), box(-3.3, 3.3, 0.4, 2.7, -4.7, 4, c.wall), hip(-3.8, 3.8, -5.2, 4.5, 2.6, 1.7, 1.9, 1.9, c.snow), gable(4, 5.8, 6, 2.7, c.wall), drift(4, 5.8, 6, 2.7, 0.45, c), box(-0.95, 0.95, 7.5, 11.5, -0.95, 0.95, c.wall), move(lathe([[0, 1.75], [0.25, 1.65], [3.6, 0]], 4, c.snow), 0, 11.4, 0));
        return merge(m, box(-0.62, 0.62, 9.9, 11.1, -1.05, 1.05, NIGHT), bell(0, 10.05, 1.1, 0.85), move(gable(2.4, 1.3, 2.7, 1.6, c.wall), 0, 0, 4.5), move(drift(2.4, 1.3, 2.7, 1.6, 0.3, c), 0, 0, 4.5), door(c, 0, 1.3, 2.5, 5.15), box(-0.5, 0.5, 6, 7.2, 2.8, 3.02, c.lit || c.window), both(win(c, 2.45, 1.2, 0.7, 1, 4)), both(right(merge(win(c, -2.4, 1.2, 0.7, 1, 0), win(c, 0, 1.2, 0.7, 1, 0), win(c, 2.4, 1.2, 0.7, 1, 0)), 3.3)));
      }],
      cottage: ['wall roof snow trim door window stone wood', { wall: SLATE }, function (c) { // Snowed in, with its roof nearly down to the ground
        return merge(gable(6.4, 6.4, 1.9, 3.5, c.wall), drift(6.4, 6.4, 1.9, 3.5, 0.75, c), up(door(c, -1.1, 1.1, 2.1, 3.2), 0.12), pane(c, 1.2, 1.1, 1.3, 1.2, 3.2), pane(c, 0, 3.5, 0.9, 0.9, 3.2), flue(c, 1.7, -1.2, 3, 6.1), hip(-5, -3.1, -3, 2.4, 0, 1.2, 0.6, 0.9, c.snow), hip(3.1, 5.2, -3.4, 1.4, 0, 1.4, 0.7, 0.9, c.snow), step(c, -1.1, 3.2, 0.18), move(woodpile(c), 2, 0, 3.75), ice([[-3, 1.2, 3.8, 0.4], [3, 1.2, 3.8, 0.5]]));
      }],
      townhouse: ['wall roof snow trim door window stone wood', { wall: CREAM, trim: WOOD, window: '#E9B75A' }, function (c) { // A tall chalet with a balcony
        return merge(box(-3.3, 3.3, 0, 2.9, -3.8, 3.4, c.stone), move(up(gable(6.4, 7, 3.2, 2.9, c.wall), 2.8), 0, 0, -0.2), move(up(drift(6.4, 7, 3.2, 2.9, 0.9, c), 2.8), 0, 0, -0.2), balcony(c, -3.3, 3.3, 2.85, 3.2, 4.6), both(beam([2.7, 1.9, 3.35], [2.7, 2.9, 4.4], 0.22, c.wood)), both(pane(c, 1.8, 3.7, 1.2, 1.5, 3.3)), box(-0.5, 0.5, 3, 5.2, 3.2, 3.46, c.door), box(-0.6, 0.6, 6.6, 7.6, 3.2, 3.46, c.lit || c.window), door(c, -1.3, 1.2, 2.2, 3.4), pane(c, 1.4, 0.9, 1.4, 1.1, 3.4), flue(c, 1.8, -2, 6.8, 9.2), ice([[-3.9, 5, 3.9, 0.7], [3.9, 5, 3.9, 0.5]]));
      }],
      aframe: ['wall snow trim door window stone wood', { wall: RUST }, function (c) { // Two side by side, a big one and a small one
        function one(w, h, l) { return merge(front([[-w + 0.5, 0.2], [w - 0.5, 0.2], [0, h - 0.5]], -l, l - 0.7, c.wall), front([[-w, 0], [-w + 0.42, 0], [0, h - 0.8], [w - 0.42, 0], [w, 0], [0.25, h], [-0.25, h]], -l - 0.2, l, c.snow)); }
        return merge(move(one(3.6, 7.4, 3.6), -1.2, 0, 0), move(one(2.5, 4.9, 2.7), 3.2, 0, 0.6), box(-4.1, 5, 0, 0.3, 2.6, 4.9, c.wood), up(door(c, -2.1, 1, 2.1, 2.9), 0.25), pane(c, -0.4, 1.1, 1.2, 1.2, 2.9), move(merge(front([[-1.15, 3.2], [1.15, 3.2], [0, 5.7]], 2.8, 3.02, c.trim), front([[-0.88, 3.37], [0.88, 3.37], [0, 5.3]], 2.9, 3.14, c.lit || c.window)), -1.2, 0, 0), pane(c, 3.2, 1.1, 1.2, 1.2, 2.6), chimney(c, 0.7, -1.5, 2.5, 7.3));
      }],
      barn: ['wall roof snow trim door window stone', { wall: RED, window: NIGHT, door: RED }, function (c) { // One long roof down the weather side
        var d = tone(c.door, 0.78);
        return merge(front([[-5.6, 0], [3.6, 0], [3.6, 4.6], [1.2, 7.4], [-5.6, 1.9]], -5, 5, c.wall), front([[-6.4, 1.2], [1.2, 7.35], [4.3, 3.75], [4.3, 4], [1.2, 7.62], [-6.4, 1.46]], -5.5, 5.5, c.roof), front([[-6.35, 1.42], [1.2, 7.55], [4.2, 4.05], [4.2, 4.5], [1.2, 8.1], [-6.35, 1.95]], -5.4, 5.4, c.snow), box(-1.35, 2.95, 0, 3.55, 4.9, 5.1, c.trim), box(-1.2, 0.72, 0.02, 3.4, 5, 5.18, d), box(0.88, 2.8, 0.02, 3.4, 5, 5.18, d),
          beam([-1.1, 0.2, 5.2], [0.62, 3.2, 5.2], 0.18, c.trim), beam([0.98, 3.2, 5.2], [2.7, 0.2, 5.2], 0.18, c.trim), pane(c, 1, 4.6, 1.2, 1.2, 5), pane(c, -3.3, 0.9, 1.2, 1, 5), hip(-8, -5.4, -4.6, 3.6, 0, 1.6, 0.9, 1.3, c.snow), move(lathe([[0, 1.8, c.stone], [6.6, 1.8, c.stone]], 8, c.stone), 6.2, 0, -2), move(lathe([[6.5, 2], [7, 1.9], [8.6, 0]], 8, c.snow), 6.2, 0, -2), ice([[4.2, 3.9, 5.4, 0.7], [4.2, 3.9, 3.6, 0.5]]));
      }]
    },
    // Summer in the high mountains: stone below, timber above, wide roofs and flowers
    mountain: {
      lodge: ['wall roof trim door window stone wood', {}, function (c) { // The big one: a glass front between two wings
        var m = merge(box(-9, 9, 0, 1.6, -4.4, 2.6, c.stone), box(-8.8, 8.8, 1.5, 4.4, -4.2, 2.4, c.wall), move(side(cap(6.6, 17.6, 4.4, 2.6, 0.7, c.roof, 0.28)), 0, 0, -0.9), move(side(front([[-3.3, 4.3], [3.3, 4.3], [0, 6.95]], -8.8, 8.8, c.wall)), 0, 0, -0.9), move(gable(7.6, 9, 4.6, 4.8, c.wall), 0, 0, 0.6), move(cap(7.6, 9, 4.6, 4.8, 0.8, c.roof, 0.3), 0, 0, 0.6));
        m = merge(m, front([[-2.9, 3.1], [2.9, 3.1], [2.9, 4.7], [0, 8.4], [-2.9, 4.7]], 5, 5.2, c.trim), both(merge(front([[0.12, 3.3], [1.32, 3.3], [1.32, 6.4], [0.12, 7.95]], 5.1, 5.32, c.lit || c.window), front([[1.52, 3.3], [2.7, 3.3], [2.7, 4.65], [1.52, 6.15]], 5.1, 5.32, c.lit || c.window), pane(c, 5.2, 2.1, 1.3, 1.5, 2.4), pane(c, 7.5, 2.1, 1.3, 1.5, 2.4), beam([3.75, 0.4, 5.75], [3.75, 4.7, 5.75], 0.42, c.wood), box(1.4, 8.6, 0, 1.4, 2.5, 3.9, c.stone), box(4.3, 8.6, 1.35, 2.05, 3.74, 3.92, c.wood))));
        return merge(m, box(-4, 4, 0, 0.5, 5, 6.6, c.stone), up(door(c, 0, 2, 2.4, 5.1), 0.4), merge(box(-7.4, -5.8, 3, 9.1, -2.9, -1.4, c.stone), box(-7.6, -5.6, 9, 9.35, -3.1, -1.2, tone(c.stone, 0.8))));
      }],
      store: ['wall roof trim door window stone wood sign', {}, function (c) { // Trading post of big logs
        return merge(box(-4.4, 4.4, 0, 0.9, -4.2, 2.86, c.stone), logs(-4.2, 4.2, 0.85, 3, -4, 2.8, 4, c.wall), move(side(gable(6.8, 8.4, 0.1, 2.5, c.wall)), 0, 3.8, -0.6), move(side(cap(6.8, 8.4, 3.85, 2.5, 0.8, c.roof, 0.28)), 0, 0, -0.6), box(-4.45, 4.45, 0, 0.7, 2.8, 5.3, c.wood), shed(-4.7, 4.7, 2.9, 3.75, 5.7, 3.1, 0.22, c.roof), both(merge(post(4.1, 5.1, 0.6, 3.3, 0.32, c.wood), post(1.3, 5.1, 0.6, 3.3, 0.32, c.wood))), step(c, 0, 5.3, 0.35), box(-1.9, 1.9, 3.7, 4.7, 5, 5.25, c.sign), both(pane(c, 2.5, 1.5, 1.6, 1.3, 2.8)), up(door(c, 0, 1.3, 2.2, 2.8), 0.7), chimney(c, 3, -2.2, 4.5, 7.4));
      }],
      garage: ['wall roof trim door window stone wood sign', { door: MIST }, function (c) { // One wide roof held up by timbers
        return merge(box(-5.6, 5.6, 0, 1.3, -6.4, 0, c.stone), box(-5.5, 5.5, 1.2, 4, -6.3, -0.1, c.wall), front([[-5.5, 3.9], [5.5, 3.9], [0, 6]], -6.3, 0.05, c.wall), front([[-6.6, 3.45], [0, 5.95], [6.6, 3.45], [6.6, 3.75], [0, 6.28], [-6.6, 3.75]], -6.8, 5.4, c.roof), both(merge(post(5.7, 4.8, 0, 3.9, 0.4, c.wood), box(5.4, 6, 0, 0.8, 4.5, 5.1, c.stone))), beam([-6, 3.7, 4.8], [6, 3.7, 4.8], 0.34, c.wood), beam([0, 3.7, 4.8], [0, 5.9, 4.8], 0.34, c.wood), bay(c, -3.5, 2.9, 3, 0, true), bay(c, 0, 2.9, 3, 0, false), door(c, 2.55, 1.05, 2.3, 0), pane(c, 4.3, 1.5, 1.4, 1.2, 0), box(1.7, 4.1, 0, 0.22, 3.1, 4.3, c.stone), move(pump(c), 2.9, 0.2, 3.7), box(-1.7, 1.7, 4.2, 5, 5.3, 5.55, c.sign));
      }],
      diner: ['wall roof trim door window stone wood cloth', { wall: CREAM, trim: WOOD }, function (c) { // A cafe with tables out in the sun
        function shade(x, z, col) { return merge(post(x, z, 0.3, 2.7, 0.1, c.wood), move(lathe([[0, 1.35], [0.12, 1.3], [0.75, 0]], 6, col), x, 2.35, z), box(x - 0.55, x + 0.55, 1, 1.12, z - 0.5, z + 0.5, c.wood)); }
        return merge(box(-4.6, 4.6, 0, 1, -4, 1.56, c.stone), box(-4.5, 4.5, 0.9, 3.4, -3.9, 1.5, c.wall), move(side(gable(5.4, 9, 0.1, 1.9, c.wall)), 0, 3.3, -1.2), move(side(cap(5.4, 9, 3.4, 1.9, 0.9, c.roof, 0.28)), 0, 0, -1.2), box(-5, 5, 0, 0.35, 1.5, 5.6, c.stone), shade(-3.2, 4, c.cloth), shade(3.2, 4, c.cloth), both(merge(pane(c, 3.3, 1.3, 1.5, 1.4, 1.5), win(c, 1.7, 1.3, 0.9, 1.4, 1.5))), up(door(c, 0, 1.2, 2.3, 1.5), 0.3), shed(-1.2, 1.2, 1.4, 3.1, 2.7, 2.75, 0.16, c.cloth), chimney(c, -3.2, -2, 3.8, 6.3));
      }],
      chapel: ['wall roof trim door window stone', { wall: '#A8A294', stone: '#7C776C', window: SLATE }, function (c) { // Stone, with its bell in the wall
        var m = merge(box(-3.1, 3.1, 0, 0.6, -5.8, 2.9, c.stone), move(gable(5.4, 8, 3.2, 3.6, c.wall), 0, 0, -1.6), move(cap(5.4, 8, 3.2, 3.6, 0.4, c.roof, 0.28), 0, 0, -1.7), front([[-3, 0], [3, 0], [3, 3.9], [1.3, 6.9], [1.3, 7.6], [-1.3, 7.6], [-1.3, 6.9], [-3, 3.9]], 2.2, 3, c.wall), both(post(1.05, 2.6, 7.5, 9.3, 0.5, c.wall)), move(cap(2.6, 0.8, 9.2, 0.9, 0.25, c.roof, 0.26), 0, 0, 2.6), front([[-1.3, 9.2], [1.3, 9.2], [0, 10.1]], 2.25, 2.95, c.wall), bell(0, 7.9, 2.6, 0.95));
        m = merge(m, both(hexa([[2.6, 0, 1.9], [3.9, 0, 1.9], [3.9, 0, 3.2], [2.6, 0, 3.2], [2.6, 3.4, 2.1], [3, 3.4, 2.1], [3, 3.4, 3.1], [2.6, 3.4, 3.1]], c.stone)), door(c, 0, 1.4, 2.6, 3), move(cylZ(0.7, 0.3, 8, c.lit || c.window), 0, 5, 3), step(c, 0, 3, 0.15));
        [-4, -1.6, 0.6].forEach(function (z) { var w = front([[-0.35, 1.3], [0.35, 1.3], [0.35, 2.4], [0, 2.9], [-0.35, 2.4]], -0.1, 0.14, c.lit || c.window); m = merge(m, both(right(w, 2.7, z))); });
        return m;
      }],
      cottage: ['wall roof trim door window stone wood plant', { wall: CREAM, trim: WOOD }, function (c) { // Flower boxes under wide eaves, stones along the roof
        var f = function (x, y, z) { return merge(box(x - 0.75, x + 0.75, y - 0.5, y - 0.18, z, z + 0.4, c.wood), box(x - 0.7, x + 0.7, y - 0.2, y + 0.06, z + 0.04, z + 0.44, c.door)); };
        return merge(box(-3.6, 3.6, 0, 1, -3.2, 2.56, c.stone), box(-3.5, 3.5, 0.9, 2.8, -3.1, 2.5, c.wall), front([[-3.52, 2.7], [3.52, 2.7], [0, 4.5]], -3.14, 2.54, c.trim), front([[-4.7, 2.18], [0, 4.48], [4.7, 2.18], [4.7, 2.44], [0, 4.76], [-4.7, 2.44]], -3.8, 3.7, c.roof), both(merge(pane(c, 2.2, 1.45, 1.2, 1.1, 2.5), f(2.2, 1.4, 2.55), box(2.1, 2.7, 3.75, 4.05, -0.4, 0.3, c.stone))), box(-0.5, 0.5, 3, 3.8, 2.4, 2.64, c.lit || c.window), up(door(c, 0, 1.1, 2, 2.5), 0.15), step(c, 0, 2.6, 0.2), chimney(c, 1.7, -1.8, 3.2, 5.4), both(move(lathe([[0, 0.55], [0.5, 0.7], [1, 0]], 6, c.plant), 3.2, 0, 3.1)));
      }],
      townhouse: ['wall roof trim door window stone wood', {}, function (c) { // An inn, three floors and two balconies
        return merge(box(-3.6, 3.6, 0, 2.8, -4, 3.2, c.stone), move(up(gable(7, 7, 4.9, 2.2, c.wall), 2.7), 0, 0, -0.4), move(up(cap(7, 7, 4.9, 2.2, 1, c.roof, 0.3), 2.7), 0, 0, -0.4), balcony(c, -3.65, 3.65, 2.75, 3, 4.4), balcony(c, -2.7, 2.7, 5.35, 3, 4.2), both(merge(win(c, 2.1, 3.7, 1.3, 1.4, 3.1), win(c, 1.7, 6, 1.1, 1.3, 3.1), beam([3, 1.8, 3.1], [3, 2.8, 4.2], 0.24, c.wood))), box(-0.55, 0.55, 2.9, 5, 3, 3.26, c.door), box(-0.5, 0.5, 5.5, 7.3, 3, 3.26, c.door), door(c, -1.4, 1.3, 2.3, 3.2), pane(c, 1.4, 0.9, 1.6, 1.2, 3.2), chimney(c, 2, -2.2, 8, 10.6), right(win(c, 0.4, 3.7, 1.3, 1.4, 0), 3.5), left(win(c, 0.4, 3.7, 1.3, 1.4, 0), -3.5));
      }],
      aframe: ['wall roof trim door window stone wood', { window: '#7FA3AE' }, function (c) { // All glass in front, on a deck over the slope
        return merge(front([[-3.4, 1.2], [3.4, 1.2], [0, 7.6]], -3.4, 2.6, c.wall), front([[-4, 0.9], [-3.55, 0.9], [0, 7.5], [3.55, 0.9], [4, 0.9], [0, 8.05]], -3.9, 3.8, c.roof), box(-3.2, 3.2, 0, 1.22, -3.2, 2.4, c.stone), box(-4.4, 4.4, 1, 1.25, 2.3, 5.6, c.wood), front([[-2.75, 1.4], [2.75, 1.4], [0, 6.6]], 2.5, 2.72, c.trim), both(merge(front([[0.1, 3.7], [1.3, 3.7], [0.1, 5.95]], 2.6, 2.84, c.lit || c.window), front([[0.75, 1.5], [2.4, 1.5], [1.4, 3.5], [0.75, 3.5]], 2.6, 2.84, c.lit || c.window), post(4.2, 5.4, 0, 2.2, 0.22, c.wood), box(1.2, 4.34, 2.05, 2.24, 5.33, 5.47, c.trim), post(1.2, 5.4, 0, 2.2, 0.22, c.wood))), box(-0.6, 0.6, 1.3, 3.5, 2.6, 2.86, c.door), box(-0.95, 0.95, 0, 0.65, 5.5, 6.6, c.stone), chimney(c, -1.6, -1.6, 4, 7.7));
      }],
      barn: ['wall roof trim door window stone', { window: NIGHT }, function (c) { // A hay barn with a ramp up to the loft
        var d = tone(c.door, 0.85);
        return merge(box(-4.8, 4.8, 0, 2.2, -5.2, 4.6, c.stone), move(up(gable(9.4, 9.6, 2.8, 2.9, c.wall), 2.1), 0, 0, -0.3), move(up(cap(9.4, 9.6, 2.8, 2.9, 0.9, c.roof, 0.3), 2.1), 0, 0, -0.3), hexa([[-2, 0, 9], [2, 0, 9], [2, 0, 4.5], [-2, 0, 4.5], [-1.7, 0.1, 9], [1.7, 0.1, 9], [1.7, 2.2, 4.5], [-1.7, 2.2, 4.5]], c.stone), box(-1.75, 1.75, 2.2, 5.05, 4.4, 4.6, c.trim), both(merge(box(0.05, 1.6, 2.2, 4.9, 4.5, 4.7, d), beam([0.2, 2.4, 4.72], [1.46, 4.7, 4.72], 0.18, c.trim), win(c, 3.3, 3.2, 1, 1, 4.5), win(c, 3.4, 0.7, 1, 0.8, 4.6))), pane(c, 0, 5.8, 1.1, 1, 4.5), box(-0.75, 0.75, 7.4, 8.7, -1.1, 0.4, c.wall), move(lathe([[0, 1.35], [1.1, 0]], 4, c.roof), 0, 8.6, -0.35));
      }]
    },
    // Canyon country: earth walls, flat roofs, round beam ends, and shade
    desert: {
      store: ['wall roof trim door window wood sign', {}, function (c) { // A stepped front and a deep porch
        var m = merge(mud(-4.4, 4.4, 0, 4.2, -4.6, 3, c.wall), front([[-4.6, 0], [4.6, 0], [4.6, 4.5], [3.2, 4.5], [3.2, 5.3], [1.8, 5.3], [1.8, 6.1], [-1.8, 6.1], [-1.8, 5.3], [-3.2, 5.3], [-3.2, 4.5], [-4.6, 4.5]], 2.6, 3.3, c.wall), box(-1.5, 1.5, 4.5, 5.6, 3.2, 3.5, c.sign), box(-4.7, 4.7, 3.3, 3.55, 3.2, 6, c.roof), box(-4.7, 4.7, 3, 3.32, 5.3, 5.62, c.wood), box(-4.64, 4.64, 0, 0.25, 3.2, 6, tone(c.wall, 0.8)));
        [-4.2, -1.45, 1.45, 4.2].forEach(function (x) { m = merge(m, post(x, 5.45, 0.2, 3.1, 0.34, c.wood)); });
        return merge(m, both(pane(c, 2.7, 1.1, 1.5, 1.4, 3.3)), up(door(c, 0, 1.4, 2.4, 3.3), 0.2), both(right(win(c, 0, 1.6, 0.9, 0.9, -0.05), 4.3)));
      }],
      garage: ['wall roof trim door window stone sign', { wall: CREAM, trim: RED, roof: RED, door: MIST }, function (c) { // A gas stop on the highway, its roof tipped up at the sky
        return merge(box(-6, 6, 0, 3.9, -6, 0, c.wall), box(-6.15, 6.15, 3.8, 4.2, -6.15, 0.2, c.roof), prism([[-2.2, 4.1], [6.8, 5.8], [6.8, 6.15], [-2.2, 4.6]], 0.6, 6.9, c.roof), beam([1.7, 0, 5.2], [1.1, 5.5, 5.4], 0.3, c.trim), beam([5.8, 0, 5.2], [6.4, 5.5, 5.4], 0.3, c.trim), bay(c, -4.1, 2.9, 3, 0, true), bay(c, -0.6, 2.9, 3, 0, false), door(c, 2.3, 1.05, 2.4, 0), pane(c, 4.4, 0.9, 2.1, 1.7, 0), box(2.5, 5, 0, 0.22, 3.6, 4.8, c.stone), move(pump(c), 3.75, 0.2, 4.2), post(-5.4, 1.6, 0, 7.3, 0.3, c.trim), front([[-6.9, 6], [-3.9, 6], [-3, 6.75], [-3.9, 7.5], [-6.9, 7.5]], 1.4, 1.8, c.sign), box(-6.5, -4.1, 6.5, 7, 1.3, 1.9, c.lit || CREAM));
      }],
      diner: ['wall roof trim door window stone sign', { wall: '#6FA5A2', trim: CREAM, roof: CREAM, sign: OCHRE }, function (c) { // A roof like a pair of wings
        var m = merge(box(-5, 5, 0, 0.5, -2.7, 2.4, c.stone), box(-4.9, 4.9, 0.4, 3, -2.6, 2.3, c.wall), box(-4.6, 4.6, 2.9, 3.75, -2.4, 2.1, c.lit || c.window), front([[-6, 4.6], [0, 3.55], [6, 4.6], [6, 4.95], [0, 3.95], [-6, 4.95]], -3.2, 3.4, c.roof), box(-4.97, 4.97, 1, 1.25, -2.67, 2.36, c.trim), door(c, 0, 1.2, 2.4, 2.34), post(5.9, 1.4, 0, 6.9, 0.26, c.trim), post(6.9, 1.4, 0, 6.9, 0.26, c.trim), move(lathe([[-0.95, 0], [0, 1.3], [0.95, 0]], 6, c.sign), 6.4, 7.6, 1.4), box(5.4, 7.4, 4.4, 5.9, 1.25, 1.55, c.sign));
        [-3.9, -2.4, 2.4, 3.9].forEach(function (x) { m = merge(m, win(c, x, 1.45, 1.2, 1.1, 2.35)); });
        return merge(m, both(right(win(c, 0, 1.45, 2.6, 1.1, 0.05), 4.9)));
      }],
      chapel: ['wall roof trim door window', { wall: CREAM, window: '#4F8A8B', door: WOOD }, function (c) { // A mission, with a round-shouldered front and its bell on top
        var m = merge(mud(-3, 3, 0, 4.6, -6.4, 2.4, tone(c.wall, 0.93)), box(-3.05, 3.05, 4.5, 4.8, -6.4, 2.3, c.roof), front([[-3.7, 0], [3.7, 0], [3.7, 4.8], [3.2, 5.6], [2.2, 5.9], [1.7, 6.9], [-1.7, 6.9], [-2.2, 5.9], [-3.2, 5.6], [-3.7, 4.8]], 2.1, 3, c.wall), both(post(1.15, 2.55, 6.8, 8.6, 0.6, c.wall)), move(front([[-1.6, 0], [1.6, 0]].concat(arc(3.2, 0.3, 0.95, 5)), -0.45, 0.45, c.wall), 0, 8.5, 2.55), bell(0, 7.2, 2.55, 0.95), beam([0, 9.6, 2.55], [0, 10.7, 2.55], 0.16, c.trim), beam([-0.4, 10.3, 2.55], [0.4, 10.3, 2.55], 0.14, c.trim));
        m = merge(m, both(hexa([[3.3, 0, 1.9], [4.5, 0, 1.9], [4.5, 0, 3.2], [3.3, 0, 3.2], [3.3, 3.6, 2.2], [3.7, 3.6, 2.2], [3.7, 3.6, 3.1], [3.3, 3.6, 3.1]], c.wall)), front([[-1.05, 0], [1.05, 0]].concat(arc(2.1, 1.9, 1.05, 6)), 2.9, 3.1, c.trim), front([[-0.85, 0.02], [0.85, 0.02]].concat(arc(1.7, 1.9, 0.85, 6)), 3, 3.2, c.door), move(cylZ(0.65, 0.3, 8, c.lit || c.window), 0, 4.7, 3));
        return merge(m, both(right(merge(win(c, 4.6, 1.8, 0.7, 1.4, -0.05), win(c, 2, 1.8, 0.7, 1.4, -0.05), win(c, -0.6, 1.8, 0.7, 1.4, -0.05)), 2.95)));
      }],
      cottage: ['wall trim door window wood sign', {}, function (c) { // A small earth house, with a ladder to the roof
        var m = merge(mud(-3.8, 1.4, 0, 3.3, -3.2, 2.6, c.wall), mud(1, 4, 0, 2.5, -2.8, 2, tone(c.wall, 0.9)));
        [-3, -1.7, -0.4, 0.8].forEach(function (x) { m = merge(m, box(x - 0.13, x + 0.13, 2.65, 2.91, 2.2, 3.05, c.wood)); });
        [[2.3], [3]].forEach(function (p) { m = merge(m, beam([p[0], 0, 3], [p[0], 3.7, 1.6], 0.13, c.trim)); }); [0.7, 1.5, 2.3, 3.1].forEach(function (y) { m = merge(m, box(2.25, 3.05, y, y + 0.11, 2.95 - y * 0.378 - 0.03, 3.08 - y * 0.378, c.trim)); });
        return merge(m, door(c, -0.4, 1.1, 2.1, 2.55), pane(c, -2.4, 1.1, 1.1, 1.1, 2.52), left(win(c, 0, 1.2, 0.9, 0.9, -0.05), -3.7), shed(-1.3, 0.5, 2.4, 2.45, 3.8, 2.25, 0.14, c.sign), mud(-3.4, -2.3, 3.1, 1.2, -2.6, -1.5, c.wall));
      }],
      townhouse: ['wall trim door window wood', { wall: '#C98B5A' }, function (c) { // Stacked up and set back, floor by floor
        var m = merge(mud(-4, 4, 0, 3.2, -4, 3.2, c.wall), mud(-3.6, 1.8, 3, 3, -3.6, 1.2, tone(c.wall, 1.08)), mud(-3.2, -0.2, 5.8, 2.4, -3.2, -0.4, c.wall));
        [-3, -1.5, 1.5, 3].forEach(function (x) { m = merge(m, box(x - 0.13, x + 0.13, 2.45, 2.71, 2.8, 3.65, c.wood)); });
        [2.2, 2.9].forEach(function (x) { m = merge(m, beam([x, 3, 1.9], [x, 6.4, 0.7], 0.13, c.trim)); }); [3.8, 4.6, 5.4].forEach(function (y) { m = merge(m, box(2.15, 2.95, y, y + 0.11, 1.62 - (y - 3.8) * 0.353 - 0.05, 1.62 - (y - 3.8) * 0.353 + 0.08, c.trim)); });
        return merge(m, door(c, 0, 1.2, 2.2, 3.15), both(pane(c, 2.4, 1, 1.1, 1.1, 3.12)), up(door(c, -2.3, 1, 2, 1.15), 3), win(c, -0.2, 4, 1, 1, 1.12), win(c, -1.7, 6.5, 0.9, 0.9, -0.47), right(win(c, 0.4, 1.2, 1, 1, -0.05), 3.92), left(win(c, 0, 1.2, 1, 1, -0.05), -3.92));
      }],
      aframe: ['trim door window stone metal sign', {}, function (c) { // A round tin hut
        var m = merge(vault(7, 8.6, 0.4, 3.5, 8, c.metal), box(-3.7, 3.7, 0, 0.3, -4.5, 4.5, c.stone));
        [-4.2, 0, 4.2].forEach(function (z) { m = merge(m, move(vault(7.3, 0.36, 0.4, 3.68, 8, tone(c.metal, 0.8)), 0, 0, z)); });
        return merge(m, door(c, 0, 1.2, 2.3, 4.38), both(pane(c, 1.95, 1.1, 1.1, 1.1, 4.38)), box(-1.2, 1.2, 2.75, 3.4, 4.3, 4.55, c.sign), shed(-1.3, 1.3, 4.35, 2.62, 5.6, 2.42, 0.12, c.trim), post(2.2, -2, 2, 5.1, 0.3, c.trim), box(1.95, 2.45, 5, 5.25, -2.25, -1.75, c.trim));
      }],
      barn: ['wall roof trim door window stone metal sign', { wall: '#9A6238', roof: '#7E4A2A', window: NIGHT, door: WOOD, trim: SAND }, function (c) { // An old mine's shed, with a wind pump beside it
        var m = merge(front([[-4.6, 0], [4.6, 0], [4.6, 2.9], [2.3, 3.7], [2.3, 5.3], [0, 6.4], [-2.3, 5.3], [-2.3, 3.7], [-4.6, 2.9]], -5, 4.6, c.wall), both(front([[2.25, 3.62], [5.2, 2.6], [5.2, 2.86], [2.25, 3.9]], -5.4, 5, c.roof)), move(cap(4.6, 9.6, 5.3, 1.1, 0.4, c.roof, 0.26), 0, 0, -0.2), bay(c, 0, 2.7, 3, 4.6, true), both(pane(c, 3.4, 1.2, 1, 1, 4.6)), win(c, 0, 4.2, 1, 0.9, 4.6)), X = 7, Z = -0.5, k;
        [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (s) { m = merge(m, beam([X + s[0] * 1.1, 0, Z + s[1] * 1.1], [X + s[0] * 0.2, 8.3, Z + s[1] * 0.2], 0.16, c.trim)); });
        m = merge(m, box(X - 0.75, X + 0.75, 3.2, 3.34, Z - 0.75, Z + 0.75, c.trim), box(X - 0.25, X + 0.25, 8.2, 8.7, Z - 0.9, Z + 0.7, c.stone));
        for (k = 0; k < 6; k++) m = merge(m, move(turnZ(hexa([[-0.12, 0.2, 0], [0.12, 0.2, 0], [0.12, 0.2, 0.08], [-0.12, 0.2, 0.08], [-0.42, 1.5, 0], [0.42, 1.5, 0], [0.42, 1.5, 0.08], [-0.42, 1.5, 0.08]], c.metal), k * Math.PI / 3), X, 8.45, Z + 0.72));
        return merge(m, prism([[Z - 0.8, 8.3], [Z - 2.4, 7.8], [Z - 2.4, 9.1], [Z - 0.8, 8.6]], X - 0.05, X + 0.05, c.sign));
      }]
    },
    // Deep forest: big logs, mossy roofs and lamplight
    forest: {
      store: ['wall roof trim door window stone wood sign plant', {}, function (c) { // Logs, a mossy roof, and antlers over the door
        return merge(logs(-3.8, 3.8, 0, 3.6, -4.4, 3, 4, c.wall), move(gable(7.6, 7.4, 0.1, 2.9, c.wall), 0, 3.5, -0.7), move(cap(7.6, 7.4, 3.5, 2.9, 0.9, c.roof, 0.34), 0, 0, -0.5), front([[-3.4, 4.55], [-1.2, 6.23], [-1.2, 6.62], [-3.4, 4.94]], -2.6, 2.2, c.plant), box(-4, 4, 0, 0.35, 2.9, 5, c.wood), shed(-4.3, 4.3, 2.8, 3.5, 5.4, 2.85, 0.24, c.roof), both(post(3.6, 4.8, 0.3, 3, 0.42, c.wood)), box(-1.7, 1.7, 3.65, 4.55, 2.9, 3.3, c.sign), both(merge(beam([0.1, 5, 3.15], [1, 5.5, 3.3], 0.13, c.trim), beam([0.7, 5.3, 3.25], [0.6, 6, 3.3], 0.12, c.trim), pane(c, 2.3, 1.2, 1.4, 1.3, 3))), up(door(c, 0, 1.3, 2.2, 3), 0.32), chimney(c, 2.4, -2.4, 4.4, 7.4));
      }],
      garage: ['wall roof trim door window stone wood sign', { door: SAGE }, function (c) { // Half garage, half sawmill
        var m = merge(logs(-5.4, 1.4, 0, 3.6, -5.6, 0, 4, c.wall), shed(-6, 6.2, -6.4, 4.7, 1.4, 3.5, 0.3, c.roof), box(-5.4, 1.4, 3.5, 3.75, -5.6, -0.1, c.wall), bay(c, -3.7, 2.7, 2.9, 0, true), door(c, -1.2, 1.1, 2.3, 0), post(5.7, 0.9, 0, 3.7, 0.4, c.wood), post(5.7, -5.7, 0, 4.7, 0.4, c.wood), box(1.4, 6, 0.5, 0.75, -2.4, -1.4, c.wood), move(cylX(0.85, 0.1, 8, MIST), 3.8, 0.95, -1.9), pane(c, 0.5, 1.2, 0.9, 1.1, 0), box(-3.6, -1.6, 0, 0.22, 3.4, 4.6, c.stone), move(pump(c), -2.6, 0.2, 4), box(-5, -2.4, 3.85, 4.75, 0.9, 1.15, c.sign));
        [[2.5, 0.42], [3.4, 0.42], [2.95, 1.18]].forEach(function (p) { m = merge(m, move(cylZ(0.44, 3.2, 6, c.trim), p[0], p[1], -4)); });
        return m;
      }],
      diner: ['wall roof trim door window stone wood sign', {}, function (c) { // The camp's cookhouse, with a saw blade for a sign
        var m = merge(logs(-5.2, 5.2, 0, 2.9, -2.8, 2.2, 3, c.wall), move(side(gable(5, 10.4, 0.1, 2, c.wall)), 0, 2.8, -0.3), move(side(cap(5, 10.4, 2.9, 2, 0.8, c.roof, 0.34)), 0, 0, -0.3), both(merge(move(lathe([[3.9, 0.24], [6, 0.24], [6, 0.42], [6.3, 0.05]], 6, NIGHT), 3.4, 0, -1.1), pane(c, 1.95, 1.1, 1.2, 1.1, 2.2), pane(c, 3.85, 1.1, 1.2, 1.1, 2.2))), door(c, 0, 1.3, 2.3, 2.2), front([[-1.5, 2.6], [1.5, 2.6], [0, 3.7]], 2, 3.6, c.roof), both(post(1.25, 3.4, 0, 2.7, 0.24, c.wood)));
        return merge(m, post(6.6, 2.4, 0, 4.4, 0.3, c.wood), move(cylZ(1.15, 0.16, 10, c.sign), 6.6, 4.7, 2.62), box(-4.6, -2.6, 0.5, 0.65, 3.3, 3.8, c.wood), post(-4.3, 3.55, 0, 0.55, 0.2, c.stone), post(-2.9, 3.55, 0, 0.55, 0.2, c.stone));
      }],
      chapel: ['wall roof trim door window stone', { wall: SAGE, window: '#F0C36A' }, function (c) { // A needle of a spire among the pines
        var m = merge(box(-2.9, 2.9, 0, 0.5, -5.6, 2.6, c.stone), move(gable(5.2, 7.6, 2.8, 4, c.wall), 0, 0, -1.5), move(cap(5.2, 7.6, 2.8, 4, 0.5, c.roof, 0.3), 0, 0, -1.5), box(-1, 1, 4.5, 7.6, -0.4, 1.6, c.wall), box(-1.2, 1.2, 7.5, 7.75, -0.6, 1.8, c.trim), both(merge(post(0.85, -0.25, 7.6, 9, 0.26, c.trim), post(0.85, 1.45, 7.6, 9, 0.26, c.trim))), bell(0, 7.85, 0.6, 0.75), move(lathe([[0, 1.75], [0.7, 1.1], [5.2, 0]], 4, c.roof), 0, 8.9, 0.6));
        m = merge(m, move(gable(2.2, 1.4, 2.4, 1.3, c.wall), 0, 0, 2.9), move(cap(2.2, 1.4, 2.4, 1.3, 0.3, c.roof, 0.24), 0, 0, 2.9), door(c, 0, 1.2, 2.3, 3.6), move(cylZ(0.55, 0.3, 8, c.lit || c.window), 0, 4.7, 2.3), step(c, 0, 3.6, 0.15));
        [-4, -1.8, 0.4].forEach(function (z) { var w = front([[-0.35, 1.1], [0.35, 1.1], [0.35, 2], [0, 2.6], [-0.35, 2]], -0.1, 0.14, c.lit || c.window); m = merge(m, both(right(w, 2.6, z))); });
        return m;
      }],
      cottage: ['wall roof trim door window stone plant', { roof: SAGE, wall: SAND, plant: PINE }, function (c) { // A crooked little house under a hat of moss
        return merge(front([[-3, 0], [3, 0], [3, 2.1], [0.5, 4.7], [-3, 2.3]], -3, 2.6, c.wall), front([[-4.2, 1.05], [0.5, 4.65], [3.9, 1], [4.1, 1.35], [2.6, 3.4], [0.6, 5.3], [-2, 3.6], [-4.3, 1.5]], -3.5, 3.4, c.roof), box(-3.1, 3.1, 0, 0.5, -3.1, 2.7, c.stone), move(cylZ(1.08, 0.24, 10, c.trim), -0.9, 1.2, 2.62), move(cylZ(0.9, 0.4, 10, c.door), -0.9, 1.2, 2.64), move(cylZ(0.62, 0.24, 8, c.trim), 1.7, 1.5, 2.62), move(cylZ(0.46, 0.4, 8, c.lit || c.window), 1.7, 1.5, 2.62), pane(c, 0.4, 3, 0.7, 0.7, 2.6), hexa([[1.5, 2.6, -1.8], [2.5, 2.6, -1.8], [2.5, 2.6, -0.9], [1.5, 2.6, -0.9], [1.9, 5.9, -1.75], [2.6, 5.9, -1.75], [2.6, 5.9, -1.05], [1.9, 5.9, -1.05]], c.stone), move(lathe([[0, 0.7], [0.6, 0.85], [1.2, 0]], 6, c.plant), 3.6, 0, 2.6), move(lathe([[0, 0.5], [0.4, 0.6], [0.9, 0]], 6, c.plant), -3.6, 0, 2.7));
      }],
      townhouse: ['wall roof trim door window wood plant', {}, function (c) { // Up a tree
        var m = merge(lathe([[0, 1.2], [0.8, 0.8], [6.6, 0.62]], 7, c.wood), move(lathe([[0, 2.9], [3.4, 0]], 7, c.plant), 0, 9.6, -0.6), move(lathe([[0, 2.1], [2.8, 0]], 7, tone(c.plant, 1.15)), 0, 11.6, -0.6), move(cyl(0.45, 4, 6, c.wood), 0, 6.5, -0.6), box(-3.4, 3.4, 4, 4.25, -2.9, 3.6, c.wood), move(up(gable(4.6, 4.4, 2.5, 1.9, c.wall), 4.2), 0, 0, -0.4), move(up(cap(4.6, 4.4, 2.5, 1.9, 0.6, c.roof, 0.3), 4.2), 0, 0, -0.4));
        [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(function (s) { m = merge(m, beam([s[0] * 0.5, 1.9, s[1] * 0.5], [s[0] * 2.8, 4.05, s[1] * 2.5], 0.26, c.wood)); });
        m = merge(m, both(merge(post(3.25, 3.45, 4.2, 5.3, 0.18, c.trim), box(3.18, 3.32, 5.1, 5.28, -2.8, 3.5, c.trim), box(1.2, 3.3, 5.1, 5.28, 3.38, 3.52, c.trim))), up(door(c, -0.8, 1, 2, 1.8), 4.2), pane(c, 1.1, 5.1, 1.1, 1.1, 1.8), beam([0.35, 0, 5], [0.35, 4.3, 3.6], 0.13, c.trim), beam([1.05, 0, 5], [1.05, 4.3, 3.6], 0.13, c.trim));
        [0.8, 1.9, 3].forEach(function (y) { m = merge(m, box(0.3, 1.1, y, y + 0.12, 4.94 - y * 0.326 - 0.07, 4.94 - y * 0.326 + 0.07, c.trim)); });
        return m;
      }],
      aframe: ['wall roof trim door window stone wood plant', {}, function (c) { // Mossy, with a lean-to for firewood
        return merge(front([[-3.2, 0.3], [3.2, 0.3], [0, 6.2]], -3.4, 2.6, c.wall), front([[-3.8, 0], [-3.3, 0], [0, 6.1], [3.3, 0], [3.8, 0], [0, 6.75]], -3.9, 3.6, c.roof), front([[-3.05, 1.55], [-1.5, 4.3], [-1.75, 4.55], [-3.35, 1.7]], -3, 1.6, c.plant), box(-3, 3, 0, 0.35, -3.2, 4.6, c.wood), up(door(c, -0.7, 1, 2.1, 2.6), 0.3), pane(c, 0.95, 1.2, 1, 1.1, 2.6), pane(c, 0, 3.4, 0.9, 1, 2.6), shed(2.4, 5.6, -2.6, 2.6, 1.6, 2.2, 0.24, c.roof), post(5.3, 1.3, 0, 2.3, 0.26, c.wood), post(5.3, -2.3, 0, 2.6, 0.26, c.wood), move(woodpile({ wood: c.wood, trim: c.trim }), 4.1, 0, 0.6), chimney(c, 1.4, -1.8, 3, 6.6));
      }],
      barn: ['wall roof trim door window wood', { wall: RUST, window: NIGHT }, function (c) { // A lumber barn: a raised middle, and logs stacked under one wing
        var m = merge(front([[-2.9, 0], [2.9, 0], [2.9, 5.6], [0, 7.3], [-2.9, 5.6]], -5, 5, c.wall), cap(5.8, 10, 5.6, 1.7, 0.6, c.roof, 0.3), box(-5.6, -2.8, 0, 3, -4.9, 4.6, tone(c.wall, 0.88)), both(front([[2.85, 4.25], [6.3, 2.75], [6.3, 3.05], [2.85, 4.6]], -5.4, 5.3, c.roof)), front([[-5.6, 2.9], [-2.85, 2.9], [-2.85, 4.2]], -4.9, 4.6, tone(c.wall, 0.88)), bay(c, 0, 3, 3.3, 5, false), pane(c, 0, 4.5, 1.2, 1.1, 5), pane(c, -4.2, 1.2, 1.1, 1, 4.6), post(5.9, 4.8, 0, 3, 0.36, c.wood), post(5.9, 0, 0, 3, 0.36, c.wood), post(5.9, -4.8, 0, 3, 0.36, c.wood));
        [[3.5, 0.5], [4.55, 0.5], [4, 1.38]].forEach(function (p) { m = merge(m, move(cylZ(0.52, 8, 6, c.trim), p[0], p[1], 0)); });
        return m;
      }]
    },
    // Beaches and dunes: up on legs, pale boards, stripes, and a lighthouse
    coast: {
      store: ['wall roof trim door window wood sign cloth', { wall: '#5F8FA6', window: NIGHT, sign: OCHRE }, function (c) { // A surf shop, boards outside
        var m = merge(box(-4.6, 4.6, 0, 0.6, -4.2, 5.2, c.wood), box(-4, 4, 0.5, 3.9, -4, 2.6, c.wall), front([[-4.2, 0.5], [4.2, 0.5], [4.2, 4.8], [2.4, 5.6], [-2.4, 5.6], [-4.2, 4.8]], 2.5, 2.8, c.wall), box(-4.2, 4.2, 3.8, 4.1, -4.2, 2.5, c.roof), box(-2.2, 2.2, 4.1, 5.2, 2.7, 3, c.sign)), k;
        for (k = 0; k < 6; k++) m = merge(m, shed(-3.9 + k * 1.3, -2.6 + k * 1.3, 2.7, 3.55, 4.5, 2.95, 0.16, k % 2 ? c.trim : c.cloth));
        [[3.6, c.cloth], [4.3, c.sign]].forEach(function (b) { m = merge(m, move(turnX(front([[-0.18, 0], [0.18, 0], [0.32, 1], [0.24, 2], [0, 2.7], [-0.24, 2], [-0.32, 1]], -0.05, 0.05, b[1]), -0.12), b[0], 0.6, 3.5)); });
        return merge(m, up(door(c, 0, 1.3, 2.3, 2.8), 0.55), both(pane(c, 2.3, 1.5, 1.7, 1.3, 2.8)), box(-1, 1, 0, 0.3, 5.1, 5.7, c.wood));
      }],
      garage: ['wall roof trim door window stone sign', { trim: SLATE, door: '#5F8FA6' }, function (c) { // A boathouse, with the bow sticking out
        return merge(box(-6, 6, 0, 0.4, -6, 3, c.stone), move(gable(6.4, 6, 3.7, 2.4, c.wall), -2.6, 0, -2.9), move(cap(6.4, 6, 3.7, 2.4, 0.5, c.roof, 0.28), -2.6, 0, -2.9), box(0.5, 5.6, 0, 3.3, -5.6, -0.4, c.wall), box(0.7, 5.9, 3.2, 3.5, -5.8, 0.1, c.roof), up(bay(c, -2.6, 3.6, 3.1, 0.1, true), 0.3), prism([[-1.5, 0.75], [2, 0.75], [3.2, 1.9], [-1.5, 1.9]], -3.5, -1.7, c.sign), box(-3.7, -1.5, 1.8, 2.02, -1.4, 3.2, c.trim), box(-3, -2.2, 0.35, 0.8, 0.8, 1.6, c.stone), up(door(c, 1.7, 1.05, 2.2, -0.4), 0.3), pane(c, 3.9, 1.2, 1.9, 1.3, -0.4), move(cylZ(0.62, 0.24, 8, c.lit || c.window), -2.6, 4.9, 0.12), box(3, 5.2, 0.3, 0.5, 1.2, 2.4, tone(c.stone, 0.8)), move(pump(c), 4.1, 0.48, 1.8));
      }],
      diner: ['wall roof trim door window wood sign cloth', { wall: '#E8A87C', sign: SLATE }, function (c) { // A fish shack open at the front, under a big fish
        var m = merge(box(-5, 5, 0, 0.5, -3, 4.2, c.wood), box(-4.2, 4.2, 0.4, 3.4, -2.8, 1.6, c.wall), shed(-4.7, 4.7, -3.3, 3.2, 2.2, 3.9, 0.28, c.roof), prism([[-2.8, 3.3], [1.6, 3.3], [1.6, 3.8]], -4.2, 4.2, c.wall), box(-3.8, 1.4, 1.55, 3, 1.5, 1.72, c.lit || c.window), box(-4, 1.6, 1.4, 1.6, 1.5, 2.3, c.trim), up(door(c, 2.9, 1.2, 2.3, 1.6), 0.45)), k;
        for (k = 0; k < 4; k++) m = merge(m, shed(-3.9 + k * 1.35, -2.55 + k * 1.35, 1.6, 3.2, 3.1, 2.7, 0.15, k % 2 ? c.trim : c.cloth));
        m = merge(m, both(post(1.1, 0.8, 3.9, 5, 0.18, c.trim)), front([[-1.9, 5.8], [-1, 5.05], [0.6, 5.05], [1.6, 5.7], [2.5, 5.1], [2.4, 6.5], [1.6, 5.95], [0.6, 6.65], [-1, 6.6]], 0.62, 0.98, c.sign), box(-1.2, -0.9, 5.95, 6.25, 0.5, 1.1, c.trim));
        [-3, -1.4, 0.2].forEach(function (x) { m = merge(m, move(lathe([[0, 0.1], [0.75, 0.1], [0.75, 0.32], [0.9, 0.32]], 5, c.cloth), x, 0.45, 3.1)); });
        return m;
      }],
      chapel: ['wall roof trim door window stone', { roof: '#4F86A6', window: '#4F86A6', door: '#4F86A6', trim: MIST }, function (c) { // White walls and a blue dome
        var m = merge(box(-3.6, 3.6, 0, 0.4, -5.6, 3.1, c.stone), box(-3.2, 3.2, 0, 4.4, -5.2, 2.6, c.wall), box(-3.45, 3.45, 4.3, 4.6, -5.45, 2.85, c.trim), move(lathe([[0, 2.3, c.wall], [1.1, 2.3, c.roof], [2.1, 2.05, c.roof], [3, 1.3, c.roof], [3.4, 0]], 8, c.roof), 0, 4.5, -1.8), post(0, -1.8, 7.7, 8.9, 0.16, c.trim), box(-0.4, 0.4, 8.3, 8.46, -1.88, -1.72, c.trim));
        m = merge(m, front([[-1.9, 0], [1.9, 0], [1.9, 5.6], [-1.9, 5.6]], 2.4, 3.2, c.wall), both(post(1.5, 2.8, 5.5, 7.4, 0.8, c.wall)), move(front(arc(3.8, 0, 1.2, 6), -0.4, 0.4, c.wall), 0, 7.3, 2.8), bell(0, 5.95, 2.8, 0.95), front([[-0.95, 0], [0.95, 0]].concat(arc(1.9, 1.9, 0.95, 6)), 3.1, 3.3, c.trim), front([[-0.75, 0.05], [0.75, 0.05]].concat(arc(1.5, 1.9, 0.75, 6)), 3.2, 3.4, c.door), both(merge(win(c, 2.55, 1.6, 0.6, 1.5, 2.6), right(merge(win(c, 3.4, 1.6, 0.7, 1.5, 0), win(c, 0.8, 1.6, 0.7, 1.5, 0), win(c, -1.6, 1.6, 0.7, 1.5, 0)), 3.2))), step(c, 0, 3.2, 0.16));
        return m;
      }],
      cottage: ['wall roof trim door window wood', { wall: '#E6C566', roof: '#7FA9B8' }, function (c) { // A beach hut on legs, with steps down to the sand
        var m = merge(up(gable(5, 4.6, 2.5, 1.9, c.wall), 2), up(cap(5, 4.6, 2.5, 1.9, 0.5, c.roof, 0.26), 2), box(-3, 3, 1.8, 2.08, -2.5, 4.4, c.wood), shed(-2.9, 2.9, 2.2, 4.5, 4.5, 4.1, 0.2, c.roof)), k;
        [[2.6, -2.2], [2.6, 1], [2.6, 4.1]].forEach(function (p) { m = merge(m, both(post(p[0], p[1], 0, p[1] > 4 ? 4.2 : 1.9, 0.26, c.wood))); });
        for (k = 0; k < 4; k++) m = merge(m, box(-0.7, 0.7, 1.4 - k * 0.45, 1.55 - k * 0.45, 4.3 + k * 0.42, 4.8 + k * 0.42, c.wood));
        return merge(m, both(beam([0.62, 1.8, 4.2], [0.62, 0.08, 5.85], 0.16, c.wood)), both(box(0.9, 2.6, 2.85, 3, 4.03, 4.17, c.trim)), up(door(c, 0, 1.1, 2.1, 2.3), 2), both(win(c, 1.65, 2.9, 0.9, 1.1, 2.3)), pane(c, 0, 5, 0.8, 0.7, 2.3), right(pane(c, 0, 2.9, 1.3, 1.1, 0), 2.5), left(pane(c, 0, 2.9, 1.3, 1.1, 0), -2.5));
      }],
      townhouse: ['wall roof trim door window stone', { wall: '#A9BDB8', trim: PALE }, function (c) { // A captain's house, with a railing on the roof to watch for ships
        var m = merge(box(-3.3, 3.3, 0, 0.5, -3.7, 3.3, c.stone), box(-3.1, 3.1, 0.4, 6.4, -3.5, 3.1, c.wall), box(-3.2, 3.2, 3.3, 3.5, -3.6, 3.2, c.trim), hip(-3.6, 3.6, -4, 3.6, 6.3, 1.7, 2, 2.2, c.roof), box(-1.7, 1.7, 7.9, 8.1, -1.9, 1.5, c.trim), both(merge(post(1.55, 1.35, 8, 8.9, 0.16, c.trim), post(1.55, -1.75, 8, 8.9, 0.16, c.trim), box(1.48, 1.62, 8.75, 8.9, -1.7, 1.3, c.trim))), box(-1.6, 1.6, 8.75, 8.9, 1.28, 1.42, c.trim), box(-1.6, 1.6, 8.75, 8.9, -1.82, -1.68, c.trim), box(-0.5, 0.5, 8, 9.6, -0.8, 0.2, c.wall), move(lathe([[0, 0.95], [0.7, 0]], 4, c.roof), 0, 9.5, -0.3));
        return merge(m, both(merge(pane(c, 1.95, 4.1, 1, 1.4, 3.1), pane(c, 1.95, 1.2, 1, 1.4, 3.1), post(1, 4.1, 0.2, 2.9, 0.2, c.trim))), pane(c, 0, 4.1, 1, 1.4, 3.1), up(door(c, 0, 1.1, 2.2, 3.1), 0.45), box(-1.3, 1.3, 2.85, 3.15, 3, 4.4, c.trim), step(c, 0, 3.3, 0.45));
      }],
      aframe: ['wall roof trim door window wood sign', { wall: '#D9C7A0', roof: '#3C5361' }, function (c) { // An old boat turned over to live under
        var o = [[-3.4, 0.4], [-3.1, 2.2], [-2.1, 3.9], [0, 5.5], [2.1, 3.9], [3.1, 2.2], [3.4, 0.4]], m = merge(front(o.map(function (p) { return [p[0] * 0.9, p[1] * 0.93]; }).reverse(), -3, 2.4, c.wall), box(-3.6, 3.6, 0, 0.45, -3.4, 4.4, c.wood)), k;
        for (k = 0; k < 6; k++) m = merge(m, front([o[k], [o[k][0] * 1.1, o[k][1] * 1.08 + 0.02], [o[k + 1][0] * 1.1, o[k + 1][1] * 1.08 + 0.02], o[k + 1]].map(function (p) { return [p[0], Math.max(p[1], 0.4)]; }), -3.6, 3.2, k % 5 ? c.roof : c.sign));
        return merge(m, beam([0, 5.55, -3.8], [0, 5.55, 3.7], 0.36, c.trim), hexa([[-0.14, 4.9, 3.1], [0.14, 4.9, 3.1], [0.14, 5.6, 3.1], [-0.14, 5.6, 3.1], [-0.1, 6.1, 4.5], [0.1, 6.1, 4.5], [0.1, 6.5, 4.5], [-0.1, 6.5, 4.5]], c.trim), up(door(c, -0.8, 1.1, 2.1, 2.4), 0.4), pane(c, 1.3, 1.4, 1.1, 1.1, 2.4), move(cylZ(0.58, 0.2, 8, c.trim), 0, 3.8, 2.42), move(cylZ(0.42, 0.36, 8, c.lit || c.window), 0, 3.8, 2.42), both(merge(post(3.4, 4.2, 0.4, 1.5, 0.18, c.trim), box(1.2, 3.4, 1.3, 1.45, 4.13, 4.27, c.trim))));
      }],
      barn: ['wall roof trim door window stone lamp', { roof: RED, lamp: LIGHT }, function (c) { // Not a barn at all: the lighthouse, with the keeper's shed. The lamp always glows
        var m = merge(gable(6, 6, 2.9, 2.2, c.wall), cap(6, 6, 2.9, 2.2, 0.45, c.roof, 0.28), bay(c, 0, 2.3, 2.5, 3, false), both(win(c, 2.2, 1.2, 0.8, 1, 3)), box(-3.1, 3.1, 0, 0.4, -3.1, 2.98, c.stone), box(2.8, 5, 0, 2.5, -1.6, 0.4, c.wall), box(2.6, 5.05, 2.4, 2.65, -1.8, 0.6, c.roof));
        return merge(m, move(merge(lathe([[0, 2.5], [0.8, 2.4]], 8, c.stone), lathe([[0.7, 2.05, c.wall], [3.9, 1.8, c.roof], [6.7, 1.58, c.wall], [9.9, 1.3]], 8, c.wall), lathe([[9.8, 1.95], [10.1, 1.95]], 8, c.trim), lathe([[10, 0.95], [11.6, 0.95]], 8, c.lamp), lathe([[11.5, 1.35], [12.6, 0.2], [13.2, 0]], 8, c.roof)), 6.4, 0, -0.6), move(merge(door(c, 0, 1, 2.1, 2.2), win(c, 0, 5, 0.6, 0.9, 1.68), win(c, 0, 8, 0.6, 0.9, 1.4)), 6.4, 0, -0.6));
      }]
    },
    // Lava country: black stone, turf for roofs, and bright tin
    volcano: {
      store: ['wall roof trim door window stone sign', {}, function (c) { // Black stone to the waist and red tin above
        return merge(hip(-4.6, 4.6, -4.6, 3.4, 0, 1.6, 0.35, 0.35, c.stone), box(-4.1, 4.1, 1.5, 3.4, -4.1, 2.9, c.wall), move(side(gable(7, 8.2, 0.1, 3, c.wall)), 0, 3.3, -0.6), move(side(cap(7, 8.2, 3.4, 3, 0.5, c.roof, 0.28)), 0, 0, -0.6), move(gable(3.4, 3.4, 4.2, 1.9, c.wall), 0, 0, 2), move(cap(3.4, 3.4, 4.2, 1.9, 0.4, c.roof, 0.26), 0, 0, 2), box(-1.3, 1.3, 3.2, 4.2, 3.6, 3.95, c.sign), up(door(c, 0, 1.3, 2.3, 3.7), 0.2), both(pane(c, 2.9, 1.8, 1.3, 1.2, 2.9)), step(c, 0, 3.7, 0.22), chimney(c, -2.8, -2.2, 4.6, 7.4), both(right(pane(c, 0.6, 1.9, 1.2, 1.1, 0), 4.1)));
      }],
      garage: ['wall roof trim door window stone sign', { door: MIST }, function (c) { // Dug in, with thick walls and a roof that sheds ash
        return merge(hip(-6.8, 6.8, -6.6, 0.2, 0, 3.9, 0.9, 0.5, c.stone), shed(-6.4, 6.4, -6.9, 3.5, 1.3, 4.9, 0.36, c.roof), prism([[-6.1, 3.7], [-0.3, 3.7], [-0.3, 4.65]], -5.8, 5.8, c.wall), box(-5.4, 5.4, 0, 3.8, -2, 0.3, c.wall), bay(c, -3.4, 2.9, 3, 0.3, true), bay(c, 0.1, 2.9, 3, 0.3, false), door(c, 2.7, 1.05, 2.3, 0.3), win(c, 4.4, 1.3, 1.4, 1.1, 0.3), hip(1.4, 5.6, 3.3, 5.7, 0, 0.5, 0.2, 0.2, c.stone), move(pump(c), 3.5, 0.45, 4.5), hip(1.2, 1.9, 4, 5, 0.3, 3.3, 0.1, 0.2, c.stone), shed(0.9, 5.9, 3.2, 3.9, 5.9, 3.4, 0.28, c.roof), hip(4.75, 5.45, 4, 5, 0.3, 3.3, 0.1, 0.2, c.stone), move(lathe([[4, 0.4], [6.6, 0.4], [6.6, 0.6], [6.9, 0.6]], 6, c.stone), -4.6, 0, -4));
      }],
      diner: ['wall roof trim door window stone sign', {}, function (c) { // A bakery that uses the heat of the ground: one great stone oven, and its chimney
        var m = merge(lathe([[0, 4.5], [1.2, 4.15], [2.9, 3.9]], 8, c.stone), lathe([[2.8, 4.6], [3.1, 4.6], [5.1, 1.5]], 8, c.roof), lathe([[4.7, 1.35], [6.9, 0.85], [6.9, 1.1], [7.3, 1.1]], 8, c.wall), box(-1.4, 1.4, 0, 2.94, 3.3, 5, c.wall), move(cap(2.8, 1.7, 2.8, 1.1, 0.3, c.roof, 0.24), 0, 0, 4.2), move(front([[-1.4, 2.8], [1.4, 2.8], [0, 3.88]], -0.8, 0.8, c.wall), 0, 0, 4.2), door(c, 0, 1.2, 2.3, 5));
        [-2, -1, 1, 2].forEach(function (k) { m = merge(m, turnY(pane(c, 0, 1.4, 1.6, 1, 3.72), k * Math.PI / 4)); });
        return merge(m, post(3.6, 4.8, 0, 3.4, 0.2, c.trim), box(3.55, 5.3, 2.4, 3.3, 4.72, 4.88, c.sign));
      }],
      chapel: ['wall trim door window stone plant', { wall: '#2E2C31', window: PALE, trim: PALE, door: RED }, function (c) { // Black boards and white trim, half under the turf
        var m = merge(move(front([[-4.4, 0], [4.4, 0], [3.1, 2.3], [-3.1, 2.3]], -3.9, 3.6, c.plant), 0, 0, -1.6), move(gable(5, 8, 2.9, 3.6, c.wall), 0, 0, -1.4), move(cap(5, 8, 2.9, 3.6, 0.45, c.plant, 0.46), 0, 0, -1.5), box(-1.25, 1.25, 0, 7.4, 1.8, 4, c.wall), box(-1.45, 1.45, 7.3, 7.55, 1.6, 4.2, c.trim), both(merge(post(1.08, 2, 7.5, 9, 0.28, c.trim), post(1.08, 3.8, 7.5, 9, 0.28, c.trim))), bell(0, 7.7, 2.9, 0.9), move(lathe([[0, 1.95], [2.7, 0]], 4, c.door), 0, 8.9, 2.9), both(box(1.15, 1.35, 0, 7.4, 3.9, 4.1, c.trim)), door(c, 0, 1.3, 2.5, 4), box(-0.4, 0.4, 4.1, 5.6, 3.9, 4.16, c.lit || c.window), step(c, 0, 4.05, 0.15), both(merge(win(c, 1.9, 1.5, 0.6, 1.2, 2.6))));
        return merge(m, beam([0, 11.4, 2.9], [0, 12.5, 2.9], 0.14, c.trim), beam([-0.38, 12.1, 2.9], [0.38, 12.1, 2.9], 0.12, c.trim));
      }],
      cottage: ['wall trim door window stone plant', { wall: RED }, function (c) { // Three little gables in a bank of turf
        var m = merge(hip(-6, 6, -4.4, 1.7, 0, 1.9, 1, 0.9, c.plant), chimney(c, 1.9, -2.2, 2, 4.9));
        [[-3.4, 0], [0, 1], [3.4, 0]].forEach(function (p) { m = merge(m, move(merge(gable(2.9, 5.6, 1.9, 1.9, c.wall), cap(2.9, 5.6, 1.9, 1.9, 0.35, c.plant, 0.42), both(box(1.05, 1.7, 0, 1.75, -2.6, 2.95, c.stone))), p[0], 0, -0.6)); });
        return merge(m, door(c, 0, 1, 2, 2.2), both(pane(c, 3.4, 0.9, 0.95, 1.1, 2.2)), win(c, 0, 2.55, 0.5, 0.5, 2.2));
      }],
      townhouse: ['wall roof trim door window stone', { wall: OCHRE, roof: NIGHT, door: RED, window: NIGHT }, function (c) { // Bright tin, tall and narrow, on black stone
        var w = merge(pane(c, 0, 1.9, 1, 1.3, 0), pane(c, 0, 4.5, 1, 1.3, 0));
        return merge(hip(-3.3, 3.3, -4, 4, 0, 1.3, 0.3, 0.3, c.stone), up(gable(5.4, 7, 5.3, 2.9, c.wall), 1.1), up(cap(5.4, 7, 5.3, 2.9, 0.35, c.roof, 0.26), 1.1), both(merge(box(2.55, 2.82, 1.2, 6.3, 3.3, 3.62, c.trim), pane(c, 1.3, 4.5, 0.95, 1.4, 3.5))), pane(c, 1.3, 1.9, 1, 1.4, 3.5), up(door(c, -1.2, 1.1, 2.2, 3.5), 1), pane(c, 0, 6.9, 0.7, 0.9, 3.5), box(-2, -0.4, 0, 0.98, 3.7, 4.6, c.stone), box(-2, -0.4, 0, 0.5, 4.5, 5.2, c.stone), chimney(c, 1.5, -1.8, 6.6, 9.7), right(w, 2.7, 1.2), left(w, -2.7, 1.2));
      }],
      aframe: ['wall roof trim door window stone', { roof: NIGHT, wall: RUST, trim: OCHRE }, function (c) { // Sharp black tin on a bed of lava rock
        return merge(hip(-4.6, 4.6, -4.4, 4.6, 0, 0.9, 0.6, 0.6, c.stone), front([[-2.9, 0.8], [2.9, 0.8], [0, 7.6]], -3.2, 2.6, c.wall), front([[-3.5, 0.6], [-3.05, 0.6], [0, 7.6], [3.05, 0.6], [3.5, 0.6], [0, 8.6]], -3.7, 3.4, c.roof), front([[-2, 3.4], [2, 3.4], [0, 7.3]].map(function (p) { return [p[0] * 0.75, p[1]]; }), 2.5, 2.72, c.trim), front([[-1.12, 3.6], [1.12, 3.6], [0, 6.55]], 2.6, 2.84, c.lit || c.window), up(door(c, -0.7, 1, 2, 2.6), 0.85), pane(c, 0.95, 1.6, 0.95, 1.1, 2.6), box(-1.6, 0.2, 0, 0.5, 4.2, 5.2, c.stone), move(lathe([[3, 0.26], [8.2, 0.26], [8.2, 0.44], [8.5, 0.1]], 6, c.stone), 1.5, 0, -1.6), both(beam([3.3, 0.6, 3.45], [0.1, 7.95, 3.45], 0.2, c.trim)));
      }],
      barn: ['wall roof trim door window stone metal', { window: NIGHT, door: OCHRE, wall: RED, roof: MIST }, function (c) { // A round tin barn, warmed by pipes out of the ground
        var ring = arc(9.6, 1.4, 4.9, 8), into = arc(9, 1.4, 4.6, 8).reverse(), m = merge(vault(9, 9.4, 1.4, 4.6, 8, c.wall), front(ring.concat(into), -5.1, 5.1, c.roof), both(box(4.2, 5.1, 0, 1.5, -5.16, 5.16, c.stone)), bay(c, 0, 3, 3.2, 4.7, false), pane(c, 0, 4.1, 1.3, 0.9, 4.7), both(win(c, 2.9, 1.5, 1, 1, 4.7)));
        [[6.9, -2.6, 5.4], [8.7, -1.2, 4]].forEach(function (p) { m = merge(m, move(lathe([[0, 1.05, c.stone], [0.6, 1.05, c.metal], [p[2] - 0.7, 0.62, c.metal], [p[2], 0.85]], 7, c.metal), p[0], 0, p[1])); });
        return merge(m, beam([4.6, 1.9, -1.4], [6.8, 1.9, -2.4], 0.44, c.metal), beam([6.9, 1.2, -2.6], [8.7, 1.2, -1.2], 0.4, c.metal));
      }]
    }
  };
  function woodpile(c) { return STREET.woodpile[1]({ wood: c.wood, trim: c.trim }); }

  // One set of colors for each kind of country. Anything left out keeps its own color
  var LOOKS = {
    snow: { walls: ['#8C5A3C', SLATE, RED, CREAM], roof: PALE, trim: CREAM, sign: RED, door: SLATE, stone: MIST },
    desert: { walls: [SAND, '#C98B5A', CREAM, '#B5A079'], roof: RUST, trim: WOOD, sign: SLATE, door: SLATE, stone: '#A98B62', wood: '#8A5426' },
    forest: { walls: ['#8A5426', SAGE, SAND, WOOD], roof: PINE, trim: CREAM, sign: OCHRE, door: RED },
    coast: { walls: [PALE, '#5F8FA6', SAND, '#A9BDB8'], roof: SLATE, trim: MIST, sign: RED, door: SLATE, wood: '#7C858A' }
  };

  var ALL = {}, SWAPS = {}, cache = {};
  [BUILDINGS, STREET].forEach(function (g) { Object.keys(g).forEach(function (n) { ALL[n] = g[n][1]; SWAPS[n] = g[n][0]; if (g[n][0].window) SWAPS[n].lit = ''; }); });
  // name-country for each: 'store-snow', 'lodge-mountain'. VILLAGES lists the buildings of each country, farm being the plain ones
  var VILLAGES = { farm: Object.keys(BUILDINGS) };
  Object.keys(LANDS).forEach(function (land) {
    VILLAGES[land] = Object.keys(LANDS[land]).map(function (b) {
      var e = LANDS[land][b], n = b + '-' + land, own = {};
      e[0].split(' ').forEach(function (k) { own[k] = e[1][k] || BASE[land][k] || ''; }); if (own.window) own.lit = '';
      ALL[n] = function (c) { return map(e[2](c), function (x, y, z) { return [x, Math.max(0, y), z]; }); }; SWAPS[n] = own; return n;
    });
  });
  // Which village suits each landscape in land.js
  var PLACES = {}, SUITS = { farm: 'hills night', snow: 'snow powder frozen blizzard', mountain: 'alpine summit summitcloud talus talusnight aspens aspenfog', desert: 'mesa slickrock redrock dusk badlands storm', forest: 'forest forestfog', coast: 'dunes creek', volcano: 'cinder lava lavanight eruption' };
  Object.keys(SUITS).forEach(function (v) { SUITS[v].split(' ').forEach(function (l) { PLACES[l] = v; }); });
  function get(name, look) {
    if (!ALL[name]) throw new Error('No village piece called ' + name);
    var c = {}, own = SWAPS[name]; look = look || {}; Object.keys(own).forEach(function (k) { c[k] = look[k] || own[k]; });
    var key = name + JSON.stringify(c); return cache[key] || (cache[key] = ALL[name](c));
  }
  // Which wall in the list each building takes
  var TURN = { store: 0, garage: 3, diner: 1, chapel: 3, cottage: 2, townhouse: 1, aframe: 0, barn: 2 };
  function dress(country, name) {
    var from = LOOKS[country], out = {}; if (!from) throw new Error('No village look called ' + country);
    Object.keys(from).forEach(function (k) { if (k !== 'walls') out[k] = from[k]; }); if (TURN[name] !== undefined) out.wall = from.walls[TURN[name]]; return out;
  }
  return { get: get, dress: dress, names: Object.keys(ALL), street: Object.keys(STREET), villages: VILLAGES, places: PLACES, swaps: SWAPS, looks: LOOKS };
})();
