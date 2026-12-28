// Every solid in the 3D games, built in code. Metres, +x right, +y up, -z forward.
// A mesh is { v: 9 numbers a triangle, c: one color a triangle }, counter-clockwise from outside.
// Closed pieces overlap a little instead of sharing faces, so nothing flickers.
(function () {
  var PALE = '#FBF6EA', NIGHT = '#22333F', DARK = '#111B22', SLATE = '#3C5361', MIST = '#8FA3AB',
    OCHRE = '#E0A23A', LOW = '#C98529', RUST = '#A9672F', CREAM = '#F3E6CB', RED = '#A3352A',
    SAGE = '#6F8F72', WOOD = '#6B4A25', BARK = '#5A4630';

  // ---- Helpers ----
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

  // A three-sided point from a to b.
  function spike(a, b, w, col) {
    var p = [[a[0], a[1] + w / 2, a[2]], [a[0], a[1] - w / 2, a[2] + w / 2], [a[0], a[1] - w / 2, a[2] - w / 2]], m = mesh();
    for (var i = 0; i < 3; i++) tri(m, p[i], p[(i + 1) % 3], b, col);
    tri(m, p[2], p[1], p[0], col);
    return solid(m);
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

  // A flat patch just proud of a surface (windows, lamps), facing n.
  function patch(pts, n, col, lift) {
    var m = mesh(), l = lift === undefined ? 0.012 : lift;
    var p = pts.map(function (q) { return [q[0] + n[0] * l, q[1] + n[1] * l, q[2] + n[2] * l]; });
    var a = p[0], b = p[1], c = p[2];
    var u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    if ((u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2] < 0) p.reverse();
    for (var i = 1; i + 1 < p.length; i++) tri(m, p[0], p[i], p[i + 1], col);
    return m;
  }
  function backPatch(x0, x1, y0, y1, z, col) { return patch([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [0, 0, 1], col); }
  function frontPatch(x0, x1, y0, y1, z, col) { return patch([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [0, 0, -1], col); }

  // ---- Trucks ----
  // Side views follow assets/convoy-logo.svg. WR is the wheel radius, WX half the track.
  var WR = 0.5, WX = 0.78, HW = 0.82, GW = 0.77, BOT = 0.7, ARCH = 1.08;
  var TRUCKS = {
    // zr: rear face, zf: firewall, zn: nose. roof: [z, y] from the windscreen top to the back.
    rust: { paint: RUST, trim: NIGHT, wb: 0.99, zr: 1.65, zf: -0.43, zn: -1.46, belt: 1.46, nose: 1.37,
      roof: [[-0.25, 2.14], [1.5, 2.14]], back: 1.63, side: [[-0.14, 0.7], [0.86, 1.43]] },
    slate: { paint: SLATE, trim: NIGHT, wb: 1.47, zr: 2.36, zf: -0.96, zn: -2.09, belt: 1.46, nose: 1.37,
      roof: [[-0.74, 2.1], [0.52, 2.1], [0.54, 2.03], [2.24, 2.03]], back: 2.34,
      side: [[-0.66, -0.19], [-0.02, 0.45], [0.68, 1.32], [1.45, 2.08]] },
    ochre: { paint: NIGHT, trim: DARK, wb: 1.44, zr: 2.46, zf: -1.15, zn: -2.34, belt: 1.43, nose: 1.32,
      roof: [[-0.71, 2.09], [0.3, 2.09]], back: 0.42, side: [[-0.92, -0.55], [-0.45, 0.2]] },
    mist: { paint: MIST, trim: NIGHT, wb: 1.14, zr: 1.86, zf: -0.6, zn: -1.66, belt: 1.45, nose: 1.34,
      roof: [[-0.46, 2.18], [1.8, 2.18]], back: 1.84, side: [[-0.34, 0.45], [0.6, 1.6]] },
    sage: { paint: SAGE, trim: NIGHT, wb: 1.3, zr: 2.0, zf: -1.22, zn: -1.95, belt: 1.42, nose: 1.3,
      roof: [[-0.82, 2.24], [1.9, 2.24]], back: 1.98, side: [[-0.82, -0.14], [0, 0.9], [1.04, 1.8]] }
  };

  // The underside of a fender or body, lifted over a wheel at z = w.
  function arch(w, col, x0, x1, z0, z1, top) { // z0 is the front end, z1 the back.
    var a = Math.min(z1 - 0.02, w + 0.64), b = Math.max(z0 + 0.02, w - 0.64);
    return prism([[z1, BOT], [a, BOT], [Math.min(a - 0.02, w + 0.42), ARCH], [Math.max(b + 0.02, w - 0.42), ARCH],
      [b, BOT], [z0, BOT], [z0, top - 0.05], [z1, top]], x0, x1, col);
  }

  // Hood, grille and front fenders: the same pieces from outside and from the seat.
  function nose(t) {
    var f = t.zf + 0.04, n = t.zn, fw = -t.wb;
    var hood = prism([[f, 0.78], [n, 0.78], [n, t.nose - 0.06], [n + 0.1, t.nose], [f, t.belt - 0.005]], -0.62, 0.62, t.paint);
    var fender = arch(fw, t.trim === DARK ? SLATE : t.paint, 0.58, 0.92, n + 0.04, t.zf + 0.02, t.nose - 0.1);
    var lampY = t.nose - 0.3;
    return merge(hood, both(fender),
      both(frontPatch(0.3, 0.55, lampY, lampY + 0.18, n, PALE)),
      frontPatch(-0.22, 0.22, 0.88, t.nose - 0.14, n, DARK),
      box(-0.93, 0.93, 0.62, 0.84, n - 0.19, n + 0.05, t.trim));
  }

  function shell(t) { // The tub and the greenhouse.
    var rw = t.wb;
    var tub = prism([[t.zf, BOT], [rw - 0.64, BOT], [rw - 0.42, ARCH], [rw + 0.42, ARCH], [Math.min(rw + 0.64, t.zr - 0.02), BOT],
      [t.zr, BOT], [t.zr, t.belt - 0.04], [t.zf, t.belt]], -HW, HW, t.paint);
    var pts = [[t.zf + 0.02, t.belt - 0.06]].concat(t.roof, [[t.back, t.belt - 0.08]]);
    return merge(tub, prism(pts, -GW, GW, t.paint));
  }

  function windows(t) {
    var roof = t.roof[0][1], out = mesh(), f = t.roof[0], e = t.roof[t.roof.length - 1];
    var lo = t.belt + 0.08, hi = Math.min(roof, e[1]) - 0.1;
    // Where the sloped windscreen is at height y.
    function screen(y) { return t.zf + 0.02 + (f[0] - t.zf - 0.02) * (y - t.belt + 0.06) / (f[1] - t.belt + 0.06); }
    function rear(y) { return t.back + (e[0] - t.back) * (y - t.belt + 0.08) / (e[1] - t.belt + 0.08); }
    t.side.forEach(function (s, i) {
      var a = s[0], b = s[1];
      var bottomA = i ? a : Math.max(a, screen(lo) + 0.1), topA = i ? a : Math.max(a, screen(hi) + 0.1);
      out = merge(out, both(patch([[GW, lo, bottomA], [GW, lo, b], [GW, hi, Math.min(b, rear(hi) - 0.08)], [GW, hi, topA]], [1, 0, 0], PALE)));
    });
    var y0 = t.belt + 0.07, y1 = f[1] - 0.08;
    var fn = unitZY(f[1] - t.belt + 0.06, f[0] - t.zf - 0.02, -1);
    out = merge(out, patch([[-GW + 0.08, y0, screen(y0)], [GW - 0.08, y0, screen(y0)], [GW - 0.08, y1, screen(y1)], [-GW + 0.08, y1, screen(y1)]], fn, PALE));
    var r1 = e[1] - 0.12, rn = unitZY(e[1] - t.belt + 0.08, e[0] - t.back, 1);
    out = merge(out, patch([[-GW + 0.12, y0 + 0.04, rear(y0 + 0.04)], [GW - 0.12, y0 + 0.04, rear(y0 + 0.04)], [GW - 0.12, r1, rear(r1)], [-GW + 0.12, r1, rear(r1)]], rn, PALE));
    return out;
  }
  // Outward normal of a slope rising dy while moving dz along the truck; `way` is which end it faces.
  function unitZY(dy, dz, way) {
    var l = Math.hypot(dy, dz);
    return [0, Math.abs(dz) / l, way * dy / l];
  }

  // What you follow for most of a stage: lamps, bumper, plate, mud flaps and rear arches.
  function tail(t) {
    var z = t.zr, y = t.belt - 0.32;
    var out = merge(
      both(backPatch(0.58, 0.76, y - 0.04, y + 0.24, z, RED)),
      box(-0.9, 0.9, 0.6, 0.82, z - 0.05, z + 0.11, t.trim),
      backPatch(-0.2, 0.2, 0.64, 0.78, z + 0.11, PALE),
      both(box(0.6, 0.9, 0.3, 0.72, t.wb + 0.56, t.wb + 0.62, DARK)),
      both(arch(t.wb, t.trim === DARK ? SLATE : t.paint, 0.8, 0.92, t.wb - 0.66, Math.min(t.wb + 0.66, z - 0.03), 1.24)));
    return out;
  }

  var EXTRAS = {
    rust: function () {
      return merge(
        // Spare on the back door.
        move(cylZ(0.42, 0.28, 10, DARK), 0, 1.22, 1.81),
        move(cylZ(0.19, 0.32, 8, PALE), 0, 1.22, 1.81),
        backPatch(-0.06, 0.06, 1.16, 1.28, 1.97, DARK),
        backPatch(-0.66, 0.66, 1.72, 1.74, 1.57, NIGHT));
    },
    slate: function () {
      return merge(
        // Long roof rails and a split back door with a ladder.
        both(box(0.6, 0.66, 2.09, 2.17, -0.62, 0.45, NIGHT)),
        both(box(0.6, 0.66, 2.02, 2.11, 0.65, 2.15, NIGHT)),
        backPatch(-0.015, 0.015, 0.85, 1.4, 2.36, NIGHT),
        box(0.34, 0.39, 0.85, 2.0, 2.37, 2.42, MIST),
        box(0.56, 0.61, 0.85, 2.0, 2.37, 2.42, MIST),
        box(0.37, 0.58, 1.12, 1.16, 2.375, 2.415, MIST),
        box(0.37, 0.58, 1.48, 1.52, 2.375, 2.415, MIST),
        box(0.37, 0.58, 1.84, 1.88, 2.375, 2.415, MIST));
    },
    ochre: function () {
      return merge(
        // Bed rails, then the ochre rack and its posts from the logo.
        both(box(0.7, 0.84, 1.37, 1.52, 0.5, 2.47, DARK)),
        box(-0.72, 0.72, 1.38, 1.5, 2.36, 2.475, DARK),
        both(box(0.66, 0.74, 1.4, 2.12, 0.55, 0.63, MIST)),
        both(box(0.66, 0.74, 1.4, 2.12, 1.93, 2.01, MIST)),
        box(-0.76, 0.76, 2.08, 2.15, 0.5, 2.1, SLATE),
        box(-0.68, 0.68, 2.13, 2.42, 0.56, 2.06, OCHRE),
        box(-0.5, 0.5, 1.39, 1.66, 0.75, 1.75, SLATE),
        backPatch(-0.6, 0.6, 1.2, 1.24, 2.46, SLATE));
    },
    mist: function () {
      return merge(snorkel(TRUCKS.mist),
        box(-0.62, -0.32, 0.95, 1.4, 1.85, 2.0, RED),
        box(-0.52, -0.42, 1.38, 1.47, 1.88, 1.96, DARK),
        box(-0.72, 0.72, 2.16, 2.26, -0.2, 1.5, NIGHT),
        backPatch(-0.015, 0.015, 0.86, 1.38, 1.86, NIGHT));
    },
    sage: function () {
      return merge(
        // A pale lid on a sage van, with a rolled tent on top.
        box(-0.79, 0.79, 2.2, 2.3, -0.78, 1.88, PALE),
        move(cylX(0.15, 1.3, 7, RUST), 0, 2.42, 0.9),
        backPatch(-0.015, 0.015, 0.86, 1.36, 2.0, DARK),
        both(backPatch(0.04, 0.14, 1.2, 1.25, 2.0, DARK)));
    }
  };
  function snorkel(t) {
    return merge(box(0.84, 0.95, 1.1, 1.34, t.zf - 0.34, t.zf - 0.2, NIGHT),
      beam([0.9, 1.3, t.zf - 0.27], [0.88, 2.22, t.zf - 0.05], 0.1, NIGHT),
      box(0.81, 0.96, 2.18, 2.34, t.zf - 0.16, t.zf + 0.06, DARK));
  }

  function wheel() {
    var out = merge(cylX(WR, 0.3, 10, DARK), cylX(0.24, 0.33, 8, PALE));
    [-1, 1].forEach(function (s) {
      var spokes = merge(box(-0.012, 0.012, -0.36, 0.36, -0.035, 0.035, MIST), box(-0.008, 0.008, -0.035, 0.035, -0.36, 0.36, MIST));
      out = merge(out, move(spokes, s * 0.163, 0, 0));
    });
    return out;
  }

  // ---- The seat ----
  var EYE_X = -0.22, BACK = 0.8, DIP = 0.28; // DIP: how far down the hood's tip sits, per metre ahead.

  function steering(col) {
    var m = mesh(), R = 0.17, r = 0.142, d = 0.022, N = 12;
    for (var i = 0; i < N; i++) {
      var a = i / N * Math.PI * 2, b = (i + 1) / N * Math.PI * 2;
      var p = function (k, ang, z) { return [Math.cos(ang) * k, Math.sin(ang) * k, z]; };
      // One closed ring, so only the four long faces of each step.
      quad(m, p(r, a, d), p(R, a, d), p(R, b, d), p(r, b, d), col);
      quad(m, p(r, b, -d), p(R, b, -d), p(R, a, -d), p(r, a, -d), col);
      quad(m, p(R, a, d), p(R, a, -d), p(R, b, -d), p(R, b, d), col);
      quad(m, p(r, b, d), p(r, b, -d), p(r, a, -d), p(r, a, d), col);
    }
    return merge(solid(m), box(-0.15, 0.15, -0.018, 0.018, -0.012, 0.012, col),
      box(-0.018, 0.018, -0.15, 0.0, -0.01, 0.01, col), cylZ(0.035, 0.045, 8, MIST));
  }

  // The two gauges on the dash, around the origin: how hot the engine is, and the speed with a mark at each step.
  // The renderer places them and draws their needles, at 225° - 270° * how full (counter-clockwise from +x).
  var GAUGE = 0.064;
  // The housing of a warning light on the dash, one from middle to edge, so the drawing can size it. The page lights it.
  function lamp() { return cylZ(1, 0.03, 20, DARK); }
  function gauge(steps) {
    var at = [0, 0, 0], r = GAUGE, out = move(cylZ(r * 1.16, 0.02, 12, DARK), at[0], at[1], at[2] - 0.018);
    function ring(r0, r1, from, to, steps, col, z) {
      var m = mesh();
      for (var i = 0; i < steps; i++) {
        var a = from + (to - from) * i / steps, b = from + (to - from) * (i + 1) / steps;
        var p = function (k, ang) { return [at[0] + Math.cos(ang) * k, at[1] + Math.sin(ang) * k, z]; };
        if (r0) quad(m, p(r0, a), p(r1, a), p(r1, b), p(r0, b), col);
        else tri(m, [at[0], at[1], z], p(r1, a), p(r1, b), col);
      }
      // Heat runs clockwise, so turn the faces back toward the driver.
      return to < from ? map(m, function (x, y, z) { return [x, y, z]; }, true) : m;
    }
    var D = Math.PI / 180;
    out = merge(out, ring(0, r, 0, Math.PI * 2, 14, PALE, at[2] - 0.006));
    if (steps) {
      for (var n = 0; n <= steps; n++) { var a = (225 - 270 * n / steps) * D, big = n % 2 === 0, half = big ? 0.075 : 0.045; out = merge(out, ring(r * (big ? 0.66 : 0.76), r * 0.93, a + half, a - half, 1, NIGHT, at[2] - 0.004)); }
      return out;
    }
    return merge(out,
      ring(r * 0.64, r * 0.92, 225 * D, 22.5 * D, 7, OCHRE, at[2] - 0.004),
      ring(r * 0.64, r * 0.92, 22.5 * D, -45 * D, 3, RED, at[2] - 0.004));
  }

  function makeCab(name, t) {
    var zf = t.zf, ez = zf + BACK;
    var eye = [EYE_X, t.nose + DIP * (ez - t.zn), ez];
    // The header sits at the same spot on screen in every truck, however its windscreen slopes outside.
    var ey = eye[1], roofY = ey + 0.41, lean = 0.18;
    var near = ez - 0.62, topNear = ey - 0.228, topFar = ey - 0.31;
    var dashCol = { rust: NIGHT, slate: NIGHT, ochre: DARK, mist: SLATE, sage: NIGHT }[name];
    var dash = prism([[zf - 0.03, t.belt - 0.14], [near - 0.14, ey - 0.95], [near, ey - 0.95], [near, topNear - 0.02],
      [near - 0.03, topNear], [zf - 0.03, topFar]], -0.79, 0.79, dashCol);

    var pillar = function (s) { return beam([s * 0.775, t.belt - 0.1, zf + 0.02], [s * 0.755, roofY, zf + lean], 0.045, t.paint, 0.055); };
    var door = function (s) {
      return merge(box(s * 0.775, s * 0.85, t.belt - 0.7, t.belt + 0.03, zf - 0.01, ez + 0.35, t.paint),
        box(s * 0.76, s * 0.86, t.belt + 0.02, t.belt + 0.075, zf + 0.01, ez + 0.34, dashCol));
    };
    var out = merge(nose(t), dash, pillar(-1), pillar(1), door(-1), door(1),
      box(-0.79, 0.79, roofY - 0.025, roofY + 0.06, zf + lean - 0.05, zf + lean + 0.3, t.paint),
      // A dark strip where the screen's rubber sits, and two resting wipers.
      box(-0.78, 0.78, t.belt - 0.06, t.belt + 0.005, zf - 0.04, zf + 0.03, DARK));

    // Where the gauges go: this far to each side of the eye, on a wide screen
    var spot = { at: [EYE_X, ey - 0.3, near + 0.028], r: GAUGE, apart: 0.275 };
    var face = near;
    // A strip of trim along the dash, split so it never runs behind the gauges.
    function trim(col, y0, y1) {
      return merge(backPatch(-0.77, EYE_X - 0.365, y0, y1, face, col), backPatch(EYE_X - 0.15, EYE_X + 0.15, y0, y1, face, col), backPatch(EYE_X + 0.365, 0.77, y0, y1, face, col));
    }
    if (name === 'rust') {
      // Painted steel, a grab bar, two round vents and a red fire extinguisher.
      out = merge(out, trim(RUST, ey - 0.275, ey - 0.25),
        beam([0.14, ey - 0.33, face + 0.05], [0.5, ey - 0.33, face + 0.05], 0.028, MIST),
        box(0.14, 0.17, ey - 0.345, ey - 0.315, face - 0.01, face + 0.06, MIST),
        box(0.47, 0.5, ey - 0.345, ey - 0.315, face - 0.01, face + 0.06, MIST),
        move(cylZ(0.036, 0.03, 8, MIST), 0.65, ey - 0.33, face), move(cylZ(0.036, 0.03, 8, MIST), -0.7, ey - 0.33, face),
        move(cyl(0.035, 0.14, 7, RED), 0.57, ey - 0.45, face + 0.04));
    } else if (name === 'slate') {
      // A long wooden strip and the road book: the tidy one.
      out = merge(out, trim(LOW, ey - 0.34, ey - 0.27),
        box(0.14, 0.44, topNear - 0.05, topNear + 0.004, near - 0.17, near - 0.04, CREAM),
        box(0.28, 0.3, topNear - 0.045, topNear + 0.008, near - 0.171, near - 0.039, RUST),
        move(cylZ(0.022, 0.02, 7, PALE), -0.74, ey - 0.305, face + 0.005),
        move(cylZ(0.022, 0.02, 7, PALE), -0.67, ey - 0.305, face + 0.005));
    } else if (name === 'ochre') {
      // Ochre stripe, a two-way radio and its mike.
      out = merge(out, trim(OCHRE, ey - 0.27, ey - 0.248),
        box(0.12, 0.42, ey - 0.38, ey - 0.29, face - 0.01, face + 0.05, SLATE),
        backPatch(0.15, 0.28, ey - 0.35, ey - 0.315, face + 0.05, OCHRE),
        move(cylZ(0.022, 0.03, 7, PALE), 0.37, ey - 0.335, face + 0.055),
        box(0.5, 0.56, ey - 0.37, ey - 0.29, face, face + 0.045, DARK),
        beam([0.42, ey - 0.37, face + 0.04], [0.52, ey - 0.36, face + 0.03], 0.014, MIST),
        move(cylZ(0.022, 0.03, 6, RED), 0.65, ey - 0.33, face), move(cylZ(0.022, 0.03, 6, OCHRE), 0.72, ey - 0.33, face));
    } else if (name === 'mist') {
      // Bare and square: a compass, a long grab bar, and the snorkel out the side.
      out = merge(out, trim(MIST, ey - 0.27, ey - 0.25), snorkel(t),
        box(0.2, 0.31, topNear - 0.06, topNear - 0.005, near - 0.14, near - 0.05, DARK),
        move(ball(0.04, 0.035, 7, PALE), 0.255, topNear + 0.02, near - 0.095),
        beam([0.16, ey - 0.33, face + 0.045], [0.62, ey - 0.33, face + 0.045], 0.035, DARK),
        box(0.17, 0.21, ey - 0.35, ey - 0.31, face - 0.01, face + 0.05, DARK),
        box(0.57, 0.61, ey - 0.35, ey - 0.31, face - 0.01, face + 0.05, DARK));
    } else {
      // The van brought a cactus and a mug.
      out = merge(out, trim(t.paint, ey - 0.35, ey - 0.26),
        move(lathe([[0, 0.03], [0.05, 0.042]], 7, RUST), 0.24, topNear - 0.02, near - 0.09),
        move(lathe([[0, 0.022], [0.055, 0.022], [0.08, 0]], 6, '#5F7A3C'), 0.24, topNear + 0.025, near - 0.09),
        move(cyl(0.032, 0.07, 8, PALE), 0.45, topNear - 0.03, near - 0.09),
        box(0.475, 0.505, topNear - 0.012, topNear + 0.025, near - 0.1, near - 0.08, PALE));
    }
    return { cab: out, eye: eye, gauge: spot };
  }

  function size(m) {
    var lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (var i = 0; i < m.v.length; i++) { var a = i % 3; lo[a] = Math.min(lo[a], m.v[i]); hi[a] = Math.max(hi[a], m.v[i]); }
    return { w: hi[0] - lo[0], h: hi[1], l: hi[2] - lo[2] };
  }

  var cache = {};
  // paint: a color for the bodywork, or nothing for the one it's known by
  function truck(name, paint) {
    var key = 'truck:' + name + (paint || '');
    if (cache[key]) return cache[key];
    var t = TRUCKS[name];
    if (!t) throw new Error('No truck called ' + name);
    if (paint) t = Object.assign({}, t, { paint: paint, trim: NIGHT });
    var body = merge(shell(t), nose(t), windows(t), tail(t), EXTRAS[name]());
    var w = wheel(), wheels = [[-WX, WR, -t.wb], [WX, WR, -t.wb], [-WX, WR, t.wb], [WX, WR, t.wb]];
    var seat = makeCab(name, t);
    var all = merge.apply(null, [body].concat(wheels.map(function (p) { return move(w, p[0], p[1], p[2]); })));
    var painted = body.stuff = seat.cab.stuff = {}; painted[t.paint] = 15; // The parts a finish goes on: see PAINTED in gl.js
    return (cache[key] = {
      body: body, cab: seat.cab, eye: seat.eye, wheel: w, wheels: wheels,
      steer: { mesh: steering(name === 'slate' ? LOW : name === 'ochre' ? SLATE : DARK), at: [EYE_X, seat.eye[1] - 0.41, seat.eye[2] - 0.48], tilt: -0.45 },
      gauge: seat.gauge, size: size(all), pipe: back(body)
    });
  }
  // How far back the bodywork goes, for fire out of the exhausts
  function back(m) { var z = 0; for (var i = 2; i < m.v.length; i += 3) z = Math.max(z, m.v[i]); return z; }
  // Fire out of both exhausts, pointing back from z = 0. The pale middle sticks out furthest, since it's mostly seen from behind.
  function flame() {
    if (cache.flame) return cache.flame;
    function tongue(r, l, col) { return turnX(lathe([[-0.05, r * 0.6], [l * 0.25, r], [l, 0]], 6, col), Math.PI / 2); }
    return (cache.flame = both(move(merge(tongue(0.36, 1.3, '#E8622C'), tongue(0.25, 1.6, '#F0A03C'), tongue(0.14, 1.9, '#FFF4C4')), 0.55, 0.62, 0)));
  }

  // ---- Scenery ----
  function tier(y0, y1, r, sides, col) { return lathe([[y0, r], [y1, 0]], sides, col); }
  function rockBall(r, h, sides, col, seed) {
    return lathe([[-h * 0.45, r * 0.85], [h * 0.05, r], [h * 0.6, r * 0.62], [h, r * 0.18]], sides, col, 0.16, seed);
  }

  // A parked side-by-side. What tells it from a small 4x4: no doors, an open roll cage, fat tires out past the body, and a flag on a whip.
  function sideBySide(paint) {
    var tire = merge(cylX(0.5, 0.42, 9, DARK), cylX(0.22, 0.46, 6, PALE));
    var out = merge(
      box(-0.62, 0.62, 0.5, 0.78, -1.15, 1.25, NIGHT),
      prism([[-1.55, 0.72], [-1.5, 0.98], [-0.62, 1.22], [-0.55, 0.72]], -0.6, 0.6, paint),
      box(-0.68, 0.68, 0.72, 1.12, 0.62, 1.45, paint), box(-0.56, 0.56, 1.12, 1.14, 0.72, 1.35, DARK),
      box(-0.66, 0.66, 2.05, 2.17, -0.42, 0.66, paint),
      both(box(0.6, 0.68, 0.72, 1.0, -0.6, 0.62, paint)),
      both(beam([0.62, 1.1, -0.68], [0.6, 2.1, -0.36], 0.11, NIGHT)), both(beam([0.62, 0.9, 0.62], [0.6, 2.1, 0.6], 0.11, NIGHT)),
      both(beam([0.6, 2.08, 0.6], [0.64, 1.1, 1.4], 0.09, NIGHT)), both(beam([0.66, 0.98, -0.6], [0.63, 1.52, 0.6], 0.07, NIGHT)),
      both(box(0.1, 0.52, 0.78, 0.95, -0.05, 0.4, DARK)), both(box(0.12, 0.5, 0.9, 1.68, 0.36, 0.52, DARK)),
      beam([0.55, 1.1, 1.42], [0.55, 3.1, 1.6], 0.045, DARK), box(0.55, 0.59, 2.72, 3.08, 1.6, 2.08, RED));
    [[-0.9, -1.1], [0.9, -1.1], [-0.9, 1.05], [0.9, 1.05]].forEach(function (p) { out = merge(out, move(tire, p[0], 0.5, p[1])); });
    return out;
  }

  var THINGS = {
    utv: function () { return sideBySide(OCHRE); },
    utvred: function () { return sideBySide(RED); },
    utvblue: function () { return sideBySide(MIST); },
    // Three ragged rings, each darker and a little higher than the last, so it lies on the road and looks as if it goes down
    pothole: function () {
      var out = null; [[0.86, 0.03, '#A9672F'], [0.68, 0.045, '#5A3B22'], [0.42, 0.06, DARK]].forEach(function (r, n) {
        var v = [], c = []; for (var i = 0; i < 9; i++) { var a = i / 9 * 6.283, b = (i + 1) / 9 * 6.283, p = r[0] * (0.86 + (i * 5 + n) % 9 * 0.03), q = r[0] * (0.86 + ((i + 1) % 9 * 5 + n) % 9 * 0.03); v.push(0, r[1], 0, Math.cos(b) * q, r[1], Math.sin(b) * q, Math.cos(a) * p, r[1], Math.sin(a) * p); c.push(r[2]); }
        out = out ? merge(out, { v: v, c: c }) : { v: v, c: c };
      }); return out;
    },
    rock: function () { return drop(rockBall(0.8, 0.8, 7, '#6F7B80', 3)); },
    boulder: function () {
      return drop(merge(rockBall(1.9, 2.2, 7, '#6F7B80', 5), move(rockBall(1.1, 1.1, 6, MIST, 9), 1.5, -0.5, 0.9)));
    },
    log: function () {
      var r = 0.32;
      return drop(merge(cylX(r, 4, 8, BARK),
        move(cylX(r * 0.72, 0.04, 8, OCHRE), 2.0, 0, 0), move(cylX(r * 0.72, 0.04, 8, OCHRE), -2.0, 0, 0),
        beam([-0.8, 0.1, 0], [-1.05, 0.62, 0.15], 0.16, BARK), beam([0.9, 0.1, 0], [1.1, 0.55, -0.2], 0.13, BARK)));
    },
    // Standing still. The ones that move are put together from the same parts by elk.js
    elk: function () {
      var k = elk(), out = merge(k.body, move(merge(k.throat, move(k.head, k.poll[0], k.poll[1], 0)), k.neck[0], k.neck[1], k.neck[2]));
      k.legs.forEach(function (l) { out = merge(out, move(l.front ? k.arm : k.thigh, l.at[0], l.at[1], l.at[2]), move(k.shin, l.at[0], l.at[1] - l.upper, l.at[2])); });
      return drop(out);
    },
    hay: function () {
      return drop(merge(cylZ(0.7, 1.1, 10, OCHRE), cylZ(0.46, 1.14, 10, LOW), cylZ(0.22, 1.18, 8, OCHRE)));
    },
    cone: function () {
      return merge(box(-0.24, 0.24, 0, 0.06, -0.24, 0.24, NIGHT),
        lathe([[0.04, 0.18, RUST], [0.28, 0.12, PALE], [0.46, 0.082, RUST], [0.72, 0.02]], 8, RUST));
    },
    chevron: function () {
      var out = merge(box(-0.62, -0.5, 0, 1.3, -0.05, 0.05, WOOD), box(0.5, 0.62, 0, 1.3, -0.05, 0.05, WOOD),
        box(-0.85, 0.85, 0.75, 1.55, 0.04, 0.11, OCHRE));
      [-0.55, -0.1, 0.35].forEach(function (x) {
        out = merge(out,
          patch([[x, 0.85, 0.11], [x + 0.19, 0.85, 0.11], [x + 0.46, 1.15, 0.11], [x + 0.27, 1.15, 0.11]], [0, 0, 1], NIGHT),
          patch([[x + 0.27, 1.15, 0.11], [x + 0.46, 1.15, 0.11], [x + 0.19, 1.45, 0.11], [x, 1.45, 0.11]], [0, 0, 1], NIGHT));
      });
      return out;
    },
    flag: function () {
      return merge(cyl(0.035, 2.2, 5, BARK),
        hexa([[0.02, 1.58, -0.012], [0.82, 1.86, -0.012], [0.82, 1.9, -0.012], [0.02, 2.18, -0.012],
          [0.02, 1.58, 0.012], [0.82, 1.86, 0.012], [0.82, 1.9, 0.012], [0.02, 2.18, 0.012]], RED),
        move(ball(0.06, 0.06, 6, OCHRE), 0, 2.24, 0));
    },
    tent: function () {
      var m = turnY(prism([[-1.1, 0], [1.1, 0], [0, 1.35]], -1.2, 1.2, RUST), 0);
      return merge(m,
        // The door is on the side the road sees.
        patch([[-0.45, 0.02, 1.09], [0.45, 0.02, 1.09], [0, 0.95, 0.342]], [0, 0.63, 0.78], NIGHT, 0.015),
        beam([-1.26, 1.35, 0], [1.26, 1.35, 0], 0.06, CREAM));
    },
    campfire: function () {
      var out = mesh();
      for (var i = 0; i < 6; i++) {
        var a = i / 6 * Math.PI * 2;
        out = merge(out, move(lathe([[0, 0.17], [0.19, 0.09]], 4, '#6F7B80'), Math.cos(a) * 0.6, 0, Math.sin(a) * 0.6));
      }
      return drop(merge(out,
        beam([-0.45, 0.05, -0.25], [0.3, 0.3, 0.2], 0.13, BARK), beam([0.45, 0.05, -0.25], [-0.3, 0.3, 0.2], 0.13, BARK),
        lathe([[0.08, 0.26], [0.85, 0]], 5, RUST), move(lathe([[0.1, 0.17], [0.66, 0]], 5, OCHRE), 0.1, 0, 0.18),
        move(lathe([[0.1, 0.09], [0.45, 0]], 4, PALE), -0.04, 0, 0.25)));
    },
    pine: function () {
      var g = '#2F5446';
      return merge(cyl(0.2, 1.1, 5, BARK), tier(0.8, 3.0, 1.55, 7, g), tier(2.1, 4.2, 1.2, 7, g), tier(3.4, 5.6, 0.85, 7, g));
    },
    pinesnow: function () {
      var g = '#2F5446', s = PALE;
      return merge(cyl(0.2, 1.1, 4, BARK),
        lathe([[0.8, 1.55, g], [2.0, 0.85, s], [2.75, 0]], 5, g),
        lathe([[2.2, 1.2, g], [3.4, 0.7, s], [4.3, 0]], 5, g),
        lathe([[3.7, 0.8, s], [5.5, 0]], 5, s));
    },
    aspen: function () {
      return merge(cyl(0.14, 3.0, 4, '#E4E0D4'),
        move(ball(0.95, 1.25, 5, OCHRE, 0.08, 2), 0, 3.4, 0), move(ball(0.65, 0.85, 5, '#EDBE68', 0.08, 4), 0.25, 4.6, 0.1));
    },
    oak: function () {
      return merge(cyl(0.26, 2.0, 4, BARK),
        move(ball(1.6, 1.25, 6, '#5F7A3C', 0.1, 6), -0.35, 2.7, 0), move(ball(1.15, 1.05, 6, '#46583A', 0.1, 8), 0.85, 3.4, 0.15));
    },
    cactus: function () {
      var g = '#5F7A3C';
      // Each arm is one bent piece: out from the trunk, then up.
      var arm = function (base, top) {
        var a = [[0.15, base], [0.95, base], [0.95, top], [0.58, top], [0.58, base + 0.4], [0.15, base + 0.4]];
        return turnY(prism(a, -0.19, 0.19, g), Math.PI / 2);
      };
      return merge(lathe([[0, 0.32], [3.5, 0.3], [3.9, 0]], 5, g), arm(1.5, 2.9), mirror(arm(1.9, 3.1)));
    },
    bush: function () {
      return drop(merge(ball(0.6, 0.45, 6, '#5F7A3C', 0.14, 1), move(ball(0.42, 0.34, 5, '#7F9058', 0.14, 2), 0.5, -0.1, 0.25)));
    },
    grass: function () {
      var out = mesh();
      [[0, 0, 0, 0.55], [-0.18, 0.06, 0.35, 0.42], [0.18, -0.04, -0.35, 0.46], [0.03, 0.17, 0.1, 0.34], [-0.04, -0.16, -0.1, 0.38]].forEach(function (b) {
        out = merge(out, move(turnZ(lathe([[0, 0.06], [b[3], 0]], 3, '#BC9F4E'), b[2]), b[0], 0, b[1]));
      });
      return drop(out);
    },
    butte: function () {
      return merge(
        lathe([[0, 17, '#7E3B27'], [6, 11.5]], 8, '#7E3B27', 0.1, 2),
        lathe([[5, 10.5, '#B8623A'], [14, 9.6, '#C9774B'], [17, 9.4, '#B8623A'], [23, 8.6]], 8, '#B8623A', 0.07, 4),
        lathe([[22.4, 9.3, '#DC9C6B'], [25, 8.4]], 8, '#DC9C6B', 0.05, 4));
    },
    post: function () {
      return lathe([[0, 0.07, BARK], [1.15, 0.07, RED], [1.45, 0.07, BARK], [1.65, 0.07]], 6, BARK);
    },
    cabin: function () {
      var out = merge(box(-2.2, 2.2, 0, 2.4, -1.7, 1.7, RUST),
        turnY(prism([[-2.1, 2.3], [2.1, 2.3], [0, 3.8]], -2.45, 2.45, NIGHT), 0),
        box(1.0, 1.45, 2.6, 4.1, -0.9, -0.45, '#6F7B80'),
        backPatch(-0.5, 0.45, 0, 1.75, 1.7, DARK),
        backPatch(-1.7, -0.95, 0.95, 1.7, 1.7, OCHRE), backPatch(0.95, 1.7, 0.95, 1.7, 1.7, OCHRE));
      [0.6, 1.2, 1.8].forEach(function (y) {
        out = merge(out, backPatch(-2.2, -1.75, y, y + 0.06, 1.7, BARK), backPatch(1.75, 2.2, y, y + 0.06, 1.7, BARK));
      });
      return out;
    },
    // Built 5 m from the middle of the road to its edge, and stretched to fit
    bridge: function () {
      var out = mesh();
      [-4, 0].forEach(function (z) { out = merge(out, both(box(5.15, 5.4, -0.9, 1.05, z - 0.12, z + 0.12, WOOD))); });
      return merge(out, both(box(5.18, 5.36, 0.85, 1.12, -4.15, 4.15, BARK)), both(box(4.4, 5.0, -1.15, -0.55, -4.2, 4.2, WOOD)),
        both(beam([4.4, -1.0, 0], [6.4, -16, 0], 0.5, WOOD)), beam([-4.9, -5, 0], [4.9, -5, 0], 0.35, BARK), beam([-5.6, -10.5, 0], [5.6, -10.5, 0], 0.35, BARK));
    },
    shed: function () {
      return merge(both(box(5.5, 5.95, -0.6, 4.9, -0.25, 0.25, WOOD)), box(-6.1, 6.1, 4.7, 5.2, -0.28, 0.28, WOOD),
        both(beam([5.6, 3.3, 0], [4.0, 4.8, 0], 0.26, BARK)), box(-6.4, 6.4, 5.15, 5.4, -4.15, 4.15, BARK), box(-6.6, 6.6, 5.35, 6.1, -4.12, 4.12, PALE),
        both(box(5.72, 5.88, 0.5, 1.5, -4.1, 4.1, BARK)), both(box(5.72, 5.88, 2.2, 3.2, -4.1, 4.1, BARK)));
    },
    rockarch: function () {
      return prism3([[-13, -2], [-8.2, -2], [-7.8, 3.5], [-6, 7], [-2.5, 9], [2, 9.2], [5.5, 7.4], [7.6, 3.6], [8, -2], [14, -2], [13.2, 5], [10.5, 10.5], [5, 13.6], [-1, 13], [-7, 12.4], [-11.4, 8.5]], -2.4, 2.4, '#B27B52');
    },
    // A tree so big the road goes through it. The way through is 2.7 m to each side, and rocks fill the rest of the road
    bigtree: function () {
      var trunk = function (k, z, col) { return prism3([[-6.4 * k, 0], [-5.1 * k, 1.3], [-4.5 * k, 4.5], [-3.9 * k, 17], [3.9 * k, 17], [4.5 * k, 4.5], [5.1 * k, 1.3], [6.4 * k, 0], [2.7, 0], [2.7, 3.3], [1.5, 4.7], [-1.5, 4.7], [-2.7, 3.3], [-2.7, 0]], -z, z, col); };
      var out = merge(trunk(1, 1.7, '#8A5C3C'), trunk(0.8, 2.6, RUST));
      [-2.9, -1.6, 0.3, 1.9, 3.0].forEach(function (x, i) { out = merge(out, box(x - 0.14, x + 0.14, 5.2 + i % 2 * 1.4, 12 + i % 3 * 1.5, 2.5, 2.72, BARK)); });
      [[0, 19, 0, 8, 3.4], [-4.6, 16.4, 1.2, 4.6, 2.4], [4.8, 17, -0.8, 4.8, 2.5], [0.6, 23, 0, 5.4, 3]].forEach(function (b, i) { out = merge(out, move(ball(b[3], b[4], 8, i % 2 ? '#46583A' : '#5F7A3C', 0.09, i + 3), b[0], b[1], b[2])); });
      [[-7.6, 1.5, 4], [-9.8, 1.3, 7], [7.7, 1.4, 5], [9.9, 1.5, 8]].forEach(function (r) { var b = drop(rockBall(r[1], r[1], 6, '#6F7B80', r[2])); out = merge(out, move(b, r[0], 0, 0)); });
      return out;
    },
    // Somebody's house, built over the road with a door at each end. Its furniture keeps trucks 2.7 m from the middle
    drivethru: function () {
      var out = merge(both(box(5.6, 6, 0, 4.1, -5, 5, RUST)), prism3([[-6.9, 4], [6.9, 4], [0, 7.6]], -5.7, 5.7, NIGHT), box(3.2, 4.2, 5, 8.2, -2.5, -1.5, '#6F7B80'), box(3.05, 4.35, 8.1, 8.5, -2.65, -1.35, DARK));
      [-5, 5].forEach(function (z) { var a = z < 0 ? z : z - 0.35, b = a + 0.35; out = merge(out, both(box(2.7, 5.7, 0, 4.1, a, b, RUST)), box(-2.75, 2.75, 3.1, 4.1, a, b, RUST), both(box(2.68, 2.95, 0, 3.3, a - 0.06, b + 0.06, CREAM)), box(-2.95, 2.95, 3.1, 3.35, a - 0.07, b + 0.07, CREAM)); });
      [0.6, 1.2, 3.4].forEach(function (y) { out = merge(out, both(backPatch(3, 5.95, y, y + 0.08, 5, BARK))); });
      out = merge(out, both(box(3.6, 5, 1.6, 2.9, 4.9, 5.06, CREAM)), both(backPatch(3.72, 4.88, 1.72, 2.78, 5.06, OCHRE)), patch([[-0.7, 5, 5.7], [0.7, 5, 5.7], [0.7, 6.2, 5.7], [-0.7, 6.2, 5.7]], [0, 0, 1], OCHRE));
      // A bed, a table laid for dinner, a stove, shelves and an armchair
      out = merge(out, box(-5.4, -3, 0, 0.6, 0.6, 3.9, WOOD), box(-5.3, -3.05, 0.55, 0.85, 0.7, 3.2, RED), box(-5.2, -3.1, 0.55, 1, 3.2, 3.8, PALE),
        box(3, 5, 0.85, 1, 0.4, 3, LOW), both(box(3.1, 3.25, 0, 0.9, 0.5, 0.65, WOOD)), move(cyl(0.3, 0.06, 8, PALE), 3.5, 1, 1.2), move(cyl(0.3, 0.06, 8, PALE), 3.5, 1, 2.3), move(lathe([[0, 0.16], [0.35, 0.1]], 7, SAGE), 4.3, 1, 1.7),
        box(3.4, 4.6, 0, 1.2, -3.8, -2.6, DARK), move(cyl(0.16, 3, 6, DARK), 4.1, 1.1, -3.2), box(-5.6, -4.7, 0, 2.6, -4, -1.6, WOOD));
      [0.4, 1.2, 2].forEach(function (y, i) { out = merge(out, box(-4.72, -4.62, y, y + 0.5, -3.8 + i * 0.2, -1.9, [OCHRE, SLATE, SAGE][i])); });
      out = merge(out, box(-4.2, -3.1, 0, 0.55, -1.3, -0.2, SAGE), box(-4.3, -4, 0.5, 1.3, -1.35, -0.15, SAGE));
      // The garden fence, out to where nobody can drive
      return merge(out, both(box(5.95, 11, 0.4, 0.6, 4.4, 4.5, CREAM)), both(box(5.95, 11, 0.95, 1.15, 4.4, 4.5, CREAM)), both(box(7.4, 7.65, 0, 1.4, 4.35, 4.55, CREAM)), both(box(9.1, 9.35, 0, 1.4, 4.35, 4.55, CREAM)), both(box(10.8, 11.05, 0, 1.4, 4.35, 4.55, CREAM)));
    },
    // One of its doors, hinged on the left
    door: function () { return merge(box(0, 2.62, 0.05, 3.05, -0.06, 0.06, OCHRE), box(0.1, 2.5, 0.5, 0.75, -0.1, 0.1, CREAM), box(0.1, 2.5, 2.3, 2.55, -0.1, 0.1, CREAM), move(ball(0.09, 0.09, 6, DARK), 2.4, 1.45, 0.12)); },
    // Washing day. The pants hang low on the left and in the middle, and only socks on the right. `washingleft` is the other way round
    washing: function () {
      var out = merge(both(cylAt(6.6, 3.9)), box(-6.6, 6.6, 3.62, 3.67, -0.03, 0.03, PALE));
      [[-4.5, 0, 1], [-1.9, 1, 1.12], [0.5, 2, 0.86]].forEach(function (p) { out = merge(out, move(scaled(pants(p[1]), 2.1 * p[2]), p[0], 3.66, 0)); });
      [[2.5, RED], [2.95, RED], [4, SLATE], [4.45, SLATE]].forEach(function (s) { out = merge(out, prism3([[s[0], 3.68], [s[0] + 0.24, 3.68], [s[0] + 0.24, 3.24], [s[0] + 0.46, 3.24], [s[0] + 0.46, 3.02], [s[0], 3.02]], -0.03, 0.03, s[1])); });
      return out;
    },
    washingleft: function () { return mirror(THINGS.washing()); },
    pants: function () { return pants(1); },
    // A little pine air freshener on a cord, to hang from a mirror. It hangs down from 0
    charm: function () {
      return merge(box(-0.0022, 0.0022, -0.064, 0.002, -0.0022, 0.0022, NIGHT), box(-0.006, 0.006, -0.15, -0.13, -0.005, 0.005, WOOD),
        prism3([[-0.03, -0.132], [0.03, -0.132], [0, -0.096]], -0.005, 0.005, SAGE), prism3([[-0.024, -0.112], [0.024, -0.112], [0, -0.078]], -0.0045, 0.0045, SAGE), prism3([[-0.017, -0.092], [0.017, -0.092], [0, -0.06]], -0.004, 0.004, SAGE));
    },
    crate: function () {
      var out = box(-0.4, 0.4, 0, 0.8, -0.4, 0.4, LOW);
      return merge(out, backPatch(-0.34, 0.34, 0.06, 0.16, 0.4, WOOD), backPatch(-0.34, 0.34, 0.64, 0.74, 0.4, WOOD),
        patch([[-0.34, 0.16, 0.4], [-0.2, 0.16, 0.4], [0.34, 0.64, 0.4], [0.2, 0.64, 0.4]], [0, 0, 1], WOOD),
        box(-0.43, 0.43, 0.78, 0.84, -0.43, 0.43, WOOD));
    },
    puff: function () {
      return drop(lathe([[-1, 0], [-0.6, 0.8], [0, 1], [0.6, 0.8], [1, 0]], 7, CREAM, 0.08, 3));
    }
  };
  function cylAt(x, h) { return merge(move(cyl(0.12, h, 6, WOOD), x, 0, 0), box(x - 0.5, x + 0.5, h - 0.45, h - 0.3, -0.06, 0.06, WOOD)); }
  function scaled(m, k) { return map(m, function (x, y, z) { return [x * k, y * k, z]; }); }
  // A pair of underpants 1 m wide, hanging from y = 0. look: 0 plain with a stripe, 1 spotted, 2 small and blue
  function pants(look) {
    var cloth = [CREAM, PALE, '#5F8FA6'][look], spot = [SLATE, RED, PALE][look];
    var out = merge(prism3([[-0.5, 0], [0.5, 0], [0.56, -0.86], [0.1, -0.86], [0, -0.42], [-0.1, -0.86], [-0.56, -0.86]], -0.04, 0.04, cloth), box(-0.515, 0.515, -0.12, 0.02, -0.055, 0.055, spot));
    var at = look === 1 ? [[-0.32, -0.27], [0.03, -0.25], [0.34, -0.3], [-0.38, -0.62], [-0.2, -0.46], [0.2, -0.5], [0.4, -0.68], [0.22, -0.76], [-0.24, -0.76]] : [];
    [-1, 1].forEach(function (side) {
      at.forEach(function (p) { var ring = []; for (var i = 0; i < 7; i++) ring.push([p[0] + Math.cos(i / 7 * 6.2832) * 0.06, p[1] + Math.sin(i / 7 * 6.2832) * 0.06, side * 0.04]); out = merge(out, patch(ring, [0, 0, side], spot)); });
      if (look !== 1) [-0.4, 0.26].forEach(function (x) { out = merge(out, patch([[x, -0.76, side * 0.04], [x + 0.14, -0.76, side * 0.04], [x + 0.14, -0.68, side * 0.04], [x, -0.68, side * 0.04]], [0, 0, side], spot)); });
    });
    return out;
  }
  // A profile of [x, y] points, z0 to z1 deep, for things seen side on.
  function prism3(pts, z0, z1, col) {
    return turnY(prism(pts, z0, z1, col), Math.PI / 2);
  }

  // An elk in parts, facing along x. Legs, neck and head are each drawn around the joint they turn on.
  function elk() {
    if (cache.elk) return cache.elk;
    var COAT = '#9C6B44', MANE = '#5E412E', LEG = '#4E3828', HORN = '#E9D3A6';
    function along(rings, sides, col, thin) { return map(turnZ(lathe(rings, sides, col), -Math.PI / 2), function (x, y, z) { return [x, y, z * thin]; }); }
    // Deep in the chest, tucked up at the belly, with the pale rump you see most of
    var trunk = map(along([[-0.95, 0.14, CREAM], [-0.86, 0.29, CREAM], [-0.7, 0.36], [-0.25, 0.35], [0.2, 0.4], [0.52, 0.38, MANE], [0.72, 0.2, MANE]], 8, COAT, 0.72), function (x, y, z) { return [x, y + 1.27 + (y < 0 ? 0.05 * (x < 0 ? 1 : 0) : 0), z]; });
    var body = merge(trunk, beam([-0.9, 1.42, 0], [-1.02, 1.22, 0], 0.11, CREAM, 0.09));
    var throat = map(turnZ(lathe([[-0.12, 0.27], [0.3, 0.2], [0.72, 0.13], [0.8, 0.1]], 7, MANE), -0.72), function (x, y, z) { return [x, y, z * 0.75]; });
    var skull = prism3([[-0.12, -0.02], [0.05, -0.12], [0.2, -0.1], [0.5, -0.09], [0.54, 0], [0.5, 0.07], [0.18, 0.14], [0, 0.17], [-0.12, 0.12]], -0.085, 0.085, COAT), head = merge(skull, box(0.47, 0.56, -0.08, 0.04, -0.07, 0.07, LEG));
    [-1, 1].forEach(function (z) {
      head = merge(head, spike([-0.06, 0.1, z * 0.09], [-0.2, 0.2, z * 0.3], 0.11, COAT));
      // Antlers sweep up, back and out, with the points in front
      var a = [[0.02, 0.13, 0.06], [-0.1, 0.42, 0.24], [-0.34, 0.68, 0.36], [-0.68, 0.86, 0.34]]; function q(p) { return [p[0], p[1], p[2] * z]; }
      head = merge(head, beam(q(a[0]), q(a[1]), 0.06, HORN), beam(q(a[1]), q(a[2]), 0.052, HORN), spike(q(a[2]), q(a[3]), 0.06, HORN),
        spike(q([0, 0.18, 0.08]), q([0.3, 0.42, 0.13]), 0.05, HORN), spike(q(a[1]), q([0.14, 0.72, 0.28]), 0.05, HORN), spike(q(a[2]), q([-0.2, 0.98, 0.42]), 0.05, HORN));
    });
    function limb(rings, col, thin) { return map(lathe(rings, 5, col), function (x, y, z) { return [x, y, z * (thin || 1)]; }); }
    var arm = limb([[-0.62, 0.062, LEG], [-0.3, 0.09, COAT], [0.08, 0.15, COAT], [0.2, 0.1]], COAT, 0.7), thigh = limb([[-0.62, 0.066, LEG], [-0.36, 0.11, COAT], [0.02, 0.22, COAT], [0.2, 0.15]], COAT, 0.6);
    var shin = limb([[-0.63, 0.07, DARK], [-0.54, 0.05, LEG], [-0.1, 0.05, LEG], [0.04, 0.062]], LEG);
    var legs = [[-0.6, -0.15], [-0.6, 0.15], [0.42, -0.15], [0.42, 0.15]].map(function (p, i) { return { at: [p[0], 1.19, p[1]], front: i > 1, stand: i > 1 ? 0.02 : -0.06, upper: 0.62, lower: 0.63 }; });
    return (cache.elk = { body: body, throat: throat, head: head, arm: arm, thigh: thigh, shin: shin, neck: [0.5, 1.36, 0], poll: [0.55, 0.64], legs: legs });
  }

  function thing(name) {
    var key = 'thing:' + name;
    if (cache[key]) return cache[key];
    if (!THINGS[name]) throw new Error('No thing called ' + name);
    return (cache[key] = THINGS[name]());
  }

  // The finish: two posts outside a 12 m road and a checkered board, 6 m to the top. No words needed.
  function finish() {
    if (cache.arch) return cache.arch;
    var out = merge(
      both(box(6.3, 6.8, 0, 5.9, -0.25, 0.25, RUST)),
      both(box(6.1, 7.0, 0, 0.3, -0.45, 0.45, NIGHT)),
      box(-6.95, 6.95, 4.6, 4.7, -0.2, 0.2, NIGHT), box(-6.95, 6.95, 5.9, 6.0, -0.2, 0.2, NIGHT), both(box(6, 6.95, 4.7, 5.9, -0.2, 0.2, NIGHT)));
    // Each square is a block of its own. Pale squares laid on a dark board flicker from far away, where the two look equally near
    var cell = 0.6, cols = 20;
    for (var i = 0; i < cols; i++) for (var j = 0; j < 2; j++) {
      var x = -cell * cols / 2 + i * cell, y = 4.7 + j * cell;
      out = merge(out, box(x, x + cell, y, y + cell, -0.2, 0.2, (i + j) % 2 ? NIGHT : PALE));
    }
    return (cache.arch = out);
  }

  // A rear-view mirror, facing the driver, around the middle of its glass. w, h: the glass. rim: how far the housing goes past it. up: how high its stalk reaches.
  // Leaves `pane`, the corners of the glass. What shows in it is the game's job (see R.through in gl.js)
  function rearview(w, h, rim, up) {
    function rounded(x, y, r) { var out = []; [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(function (c, n) { for (var i = 0; i < 4; i++) { var a = (n + i / 3) * Math.PI / 2; out.push([c[0] * (x - r) + Math.cos(a) * r, c[1] * (y - r) + Math.sin(a) * r]); } }); return out; }
    var x = w / 2, y = h / 2, r = h * 0.12, top = y + rim, out = merge(prism3(rounded(x + rim, top, r + rim), -0.022, 0, NIGHT), box(-0.026, 0.026, top - 0.012, top + 0.006, -0.026, -0.004, DARK), box(-0.007, 0.007, -top - 0.005, -top + 0.004, -0.016, -0.004, MIST));
    if (up > top + 0.012) out = merge(out, beam([0, top, -0.015], [0, up, -0.015], 0.02, DARK));
    out.pane = rounded(x, y, r).map(function (p) { return [p[0], p[1], 0.001]; }); return out;
  }

  window.CONVOY_MODELS = { truck: truck, flame: flame, thing: thing, elk: elk, arch: finish, gauge: gauge, lamp: lamp, rearview: rearview };
})();
