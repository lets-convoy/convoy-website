// What you see: the mountain, the boulder, everything it hits and the dust. The rules are in sim.js, the renderer in
// ../../assets/3d/gl.js. The same flat colors and pale outline as No Way Back.
//   var D = ROCKFALL_DRAW.create(canvas, { keep })     or null without WebGL
//   D.map(id)                  builds a mountain, which takes a moment
//   D.event(s, e), D.tick(s, dt, calm)
//   D.draw(s, o)               o: { w, h, dt, ghosts: [{ x, y, z, color, size }], fly: a point to look down on, still }. It returns where things are on screen
window.ROCKFALL_DRAW = (function () {
  'use strict';
  var GL = window.CONVOY_GL, M = GL.M, SIM = window.ROCKFALL, MODELS = window.CONVOY_MODELS;
  var PALE = '#FBF6EA', NIGHT = '#22333F', DARK = '#111B22', MIST = '#8FA3AB', SLATE = '#3C5361', TAU = Math.PI * 2;

  var LOOKS = {
    alpine: { deep: '#736859', sky: '#E6E6D4', sun: '#FBF6EA', far: '#A9BAC0', mid: '#5E7482', near: '#3C5361', haze: '#C6CFC0', a: '#8F9A5C', b: '#9FA768', c: '#7E8B56', steep: '#857A6B', road: '#D9A550', scar: '#7C5A38', line: PALE, dust: '#D9C49A', boulder: '#7D868A', trees: ['pine', 'pine', 'pine', 'aspen', 'boulder'], woods: 1 },
    snow: { deep: '#7E939C', sky: '#CFDDE3', sun: '#FBF6EA', far: '#B3C5CE', mid: '#7390A0', near: '#3C5361', haze: '#C4D3DA', a: '#E6ECEB', b: '#D5E0E4', c: '#DCE5E7', steep: '#8FA3AB', road: '#C9B694', scar: '#8A6C4E', line: '#7390A0', dust: '#FBF6EA', boulder: '#66727A', trees: ['pinesnow', 'pinesnow', 'pinesnow', 'boulder'], woods: 0.8 },
    talus: { deep: '#655D55', sky: '#EFE3CB', sun: '#FBF6EA', far: '#B7B4AA', mid: '#7C7A75', near: '#4B4C4E', haze: '#CFC6B2', a: '#A1998B', b: '#ADA596', c: '#8F8A72', steep: '#766D64', road: '#DCC79F', scar: '#6B4A34', line: PALE, dust: '#D8CBB0', boulder: '#6F6A66', trees: ['boulder', 'boulder', 'pine'], woods: 0.5 }
  };
  var SXS = ['#A3352A', '#E8622C', '#2F7F86', '#E0A23A', '#6F4E8C', '#FBF6EA', '#4C7A3D'];
  var CREW = { rust: '#A9672F', slate: '#3C5361', ochre: '#E0A23A' };

  // ---------- Shapes ----------

  function mesh() { return { v: [], c: [] }; }
  function tri(m, a, b, c, col) { m.v.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); m.c.push(col); }
  function quad(m, a, b, c, d, col) { tri(m, a, b, c, col); tri(m, a, c, d, col); }
  function add() { var out = mesh(); [].forEach.call(arguments, function (p) { Array.prototype.push.apply(out.v, p.v); Array.prototype.push.apply(out.c, p.c); }); return out; }
  // Eight corners: around one end, then the other. Wound so every face looks out
  function hexa(p, col) {
    var m = mesh(), v = 0, i;
    [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]].forEach(function (f) { quad(m, p[f[0]], p[f[1]], p[f[2]], p[f[3]], col); });
    for (i = 0; i < m.v.length; i += 9) { var a = m.v; v += a[i] * (a[i + 4] * a[i + 8] - a[i + 5] * a[i + 7]) - a[i + 1] * (a[i + 3] * a[i + 8] - a[i + 5] * a[i + 6]) + a[i + 2] * (a[i + 3] * a[i + 7] - a[i + 4] * a[i + 6]); }
    if (v < 0) for (i = 0; i < m.v.length; i += 9) for (var k = 0; k < 3; k++) { var t = m.v[i + 3 + k]; m.v[i + 3 + k] = m.v[i + 6 + k]; m.v[i + 6 + k] = t; }
    return m;
  }
  function box(x0, x1, y0, y1, z0, z1, col) { return hexa([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], col); }
  function bar(a, b, w, col) {
    var u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], r = Math.abs(u[0]) > Math.abs(u[2]) ? [0, 0, 1] : [1, 0, 0];
    function cross(p, q) { return [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]; }
    function size(p) { var l = Math.hypot(p[0], p[1], p[2]) || 1; return [p[0] / l * w / 2, p[1] / l * w / 2, p[2] / l * w / 2]; }
    var s = size(cross(u, r)), t = size(cross(u, s));
    function at(p, i, j) { return [p[0] + s[0] * i + t[0] * j, p[1] + s[1] * i + t[1] * j, p[2] + s[2] * i + t[2] * j]; }
    return hexa([at(a, -1, -1), at(a, 1, -1), at(a, 1, 1), at(a, -1, 1), at(b, -1, -1), at(b, 1, -1), at(b, 1, 1), at(b, -1, 1)], col);
  }
  // A wheel on its side, axle along x
  function wheel(x, y, z, r, w) {
    var m = mesh(), n = 8, i;
    function p(a, rad, dx) { return [x + dx, y + Math.sin(a) * rad, z + Math.cos(a) * rad]; }
    for (i = 0; i < n; i++) {
      var a = i / n * TAU, b = (i + 1) / n * TAU;
      quad(m, p(a, r, -w / 2), p(a, r, w / 2), p(b, r, w / 2), p(b, r, -w / 2), DARK);
      [-1, 1].forEach(function (s) {
        var A = p(a, r, s * w / 2), B = p(b, r, s * w / 2), C = p(b, r * 0.45, s * w / 2), D = p(a, r * 0.45, s * w / 2), O = [x + s * w / 2, y, z];
        if (s < 0) { quad(m, A, B, C, D, DARK); tri(m, D, C, O, MIST); } else { quad(m, B, A, D, C, DARK); tri(m, C, D, O, MIST); }
      });
    }
    return m;
  }
  // What they ride. -z is ahead. The things that say off-road toy and not jeep: fat tires out past the body, bare
  // suspension, air under the floor, no doors, helmets in plain sight and a flag on a whip
  var WRECK = '#4A4C4E', SPRING = '#E0A23A', WHIP = '#E8622C';
  // A rider: hips at (x, y, z), leaning lean meters forward, in a jacket and a full-face helmet with a dark visor
  function rider(x, y, z, lean, jacket, helmet, broke) {
    if (broke) return mesh(); // thrown clear, and fine
    var hy = y + 0.78, hz = z - lean;
    return add(bar([x, y, z], [x, y + 0.6, hz], 0.36, jacket), box(x - 0.23, x + 0.23, hy - 0.2, hy + 0.24, hz - 0.22, hz + 0.22, helmet), box(x - 0.19, x + 0.19, hy - 0.04, hy + 0.12, hz - 0.25, hz - 0.21, DARK));
  }
  function whip(x, y, z, broke) {
    if (broke) return mesh();
    var out = bar([x, y, z], [x, y + 2.7, z + 0.35], 0.08, NIGHT), a = [x, y + 2.75, z + 0.36], b = [x, y + 2.15, z + 0.28], c = [x, y + 2.45, z + 1.25];
    tri(out, a, b, c, WHIP); tri(out, a, c, b, WHIP);
    return out;
  }
  // A side by side, with two seats or four
  function sxs(kind, paint, broke) {
    var long = kind === 'four' ? 1.0 : kind === 'hauler' ? 0.5 : 0, body = broke ? WRECK : paint, cage = broke ? WRECK : NIGHT, top = broke ? 2.0 : 2.45, lean = broke ? 0.3 : 0, back = 1.05 + long;
    var out = add(
      box(-0.62, 0.62, 0.72, 0.95, -1.2, back + 0.25, cage),                                    // the floor, well off the ground
      hexa([[-0.3, 0.86, -1.95], [0.3, 0.86, -1.95], [0.72, 0.92, -0.6], [-0.72, 0.92, -0.6], [-0.26, 1.02, -1.9], [0.26, 1.02, -1.9], [0.72, 1.42, -0.6], [-0.72, 1.42, -0.6]], body), // a beak of a hood
      box(-0.26, -0.08, 0.9, 1.04, -1.99, -1.9, PALE), box(0.08, 0.26, 0.9, 1.04, -1.99, -1.9, PALE),
      box(-0.72, -0.62, 0.95, 1.18, -0.6, back, body), box(0.62, 0.72, 0.95, 1.18, -0.6, back, body), // low sills, and nothing else at the sides
      box(-0.7, 0.7, 0.95, 1.34, back - 0.3, back + 0.3, body),
      rider(-0.34, 1.05, 0.05, 0.05, NIGHT, PALE, broke), rider(0.34, 1.05, 0.05, 0.05, '#2F7F86', SPRING, broke),
      whip(0.6, 1.34, back + 0.2, broke)
    );
    if (long) out = add(out, rider(-0.34, 1.05, 0.95, 0.05, '#A3352A', '#2F7F86', broke), rider(0.34, 1.05, 0.95, 0.05, SLATE, PALE, broke));
    [-1, 1].forEach(function (side) {
      var x = side * 0.7, t = side * 0.62 + lean;
      // The roll cage: up the windscreen, along the top and all the way down to the tail
      out = add(out, bar([x, 1.3, -0.65], [t, top, -0.15], 0.14, cage), bar([t, top, -0.15], [t, top, 0.45 + long], 0.14, cage), bar([t, top, 0.45 + long], [x, 1.2, back + 0.3], 0.14, cage), bar([x, 1.15, 0.45 + long * 0.45], [t, top, 0.45 + long * 0.45], 0.12, cage), bar([x, 1.55, -0.45], [x, 1.2, 0.45 + long * 0.45], 0.09, cage));
      [-1.25, back].forEach(function (z, end) {
        if (broke && side === 1 && !end) return;
        out = add(out, bar([side * 0.5, 0.82, z], [side * 1.15, 0.64, z], 0.16, NIGHT), bar([side * 0.55, 1.35, z], [side * 0.98, 0.72, z], 0.17, broke ? WRECK : SPRING), wheel(side * 1.28, 0.64, z, 0.64, 0.46),
          box(side * 1.28 - 0.27, side * 1.28 + 0.27, 1.34, 1.43, z - 0.5, z + 0.5, body)); // a flare over each tire
      });
    });
    out = add(out, bar([-0.62 + lean, top, -0.15], [0.62 + lean, top, -0.15], 0.14, cage), bar([-0.62 + lean, top, 0.45 + long], [0.62 + lean, top, 0.45 + long], 0.14, cage), box(-0.7 + lean, 0.7 + lean, top + 0.05, top + 0.14, -0.2, 0.5 + long, body));
    if (kind === 'hauler') out = add(out, box(-0.66, -0.04, 1.34, 1.92, 1.25, 1.72, '#A3352A'), box(0.04, 0.66, 1.34, 1.92, 1.25, 1.72, '#A3352A'), box(-0.5, -0.2, 1.92, 2.02, 1.4, 1.55, PALE), box(0.2, 0.5, 1.92, 2.02, 1.4, 1.55, PALE)); // cans of gas
    return out;
  }
  // A four-wheeler: one rider astride, hands on the bars
  function atv(paint, broke) {
    var body = broke ? WRECK : paint;
    var out = add(
      box(-0.34, 0.34, 0.62, 0.98, -0.75, 0.75, NIGHT),
      hexa([[-0.42, 0.95, -1.05], [0.42, 0.95, -1.05], [0.34, 0.98, -0.2], [-0.34, 0.98, -0.2], [-0.3, 1.1, -1.0], [0.3, 1.1, -1.0], [0.34, 1.32, -0.2], [-0.34, 1.32, -0.2]], body),
      box(-0.27, 0.27, 0.98, 1.14, -0.2, 0.9, DARK),
      bar([0, 1.25, -0.45], [0, 1.6, -0.5], 0.12, NIGHT), bar([-0.62, 1.66, -0.48], [0.62, 1.66, -0.48], 0.11, NIGHT),
      rider(0, 1.15, 0.25, 0.4, broke ? WRECK : '#2F7F86', PALE, broke),
      bar([-0.2, 1.15, 0.3], [-0.45, 0.62, -0.1], 0.2, DARK), bar([0.2, 1.15, 0.3], [0.45, 0.62, -0.1], 0.2, DARK)
    );
    [-1, 1].forEach(function (side) { [-0.85, 0.85].forEach(function (z, end) { if (broke && side === 1 && !end) return; out = add(out, bar([side * 0.25, 0.7, z], [side * 0.75, 0.58, z], 0.14, NIGHT), wheel(side * 0.82, 0.55, z, 0.55, 0.42), box(side * 0.82 - 0.3, side * 0.82 + 0.3, 1.14, 1.25, z - 0.48, z + 0.48, body)); }); });
    return out;
  }
  // A dirt bike: two skinny wheels, high fenders and a rider up on the pegs
  function bike(paint, broke) {
    var body = broke ? WRECK : paint;
    return add(
      wheel(0, 0.68, -1.15, 0.68, 0.24), wheel(0, 0.62, 1.05, 0.62, 0.3),
      bar([0, 0.68, -1.15], [0, 1.72, -0.55], 0.16, MIST), bar([-0.55, 1.82, -0.5], [0.55, 1.82, -0.5], 0.1, NIGHT),
      bar([0, 0.62, 1.05], [0, 0.85, 0.05], 0.18, NIGHT), box(-0.2, 0.2, 0.62, 1.05, -0.45, 0.25, DARK),
      hexa([[-0.22, 1.02, -0.65], [0.22, 1.02, -0.65], [0.2, 0.98, 0.15], [-0.2, 0.98, 0.15], [-0.18, 1.5, -0.55], [0.18, 1.5, -0.55], [0.17, 1.25, 0.15], [-0.17, 1.25, 0.15]], body),
      box(-0.17, 0.17, 1.12, 1.28, 0.1, 0.85, DARK),
      hexa([[-0.2, 1.22, 0.8], [0.2, 1.22, 0.8], [0.14, 1.52, 1.75], [-0.14, 1.52, 1.75], [-0.2, 1.34, 0.8], [0.2, 1.34, 0.8], [0.14, 1.62, 1.75], [-0.14, 1.62, 1.75]], body),
      hexa([[-0.18, 1.42, -1.75], [0.18, 1.42, -1.75], [0.18, 1.5, -0.8], [-0.18, 1.5, -0.8], [-0.18, 1.5, -1.75], [0.18, 1.5, -1.75], [0.18, 1.62, -0.8], [-0.18, 1.62, -0.8]], body),
      box(-0.24, 0.24, 1.6, 1.92, -0.82, -0.7, PALE),
      rider(0, 1.45, 0.3, 0.4, broke ? WRECK : paint, PALE, broke),
      broke ? mesh() : add(bar([-0.18, 1.45, 0.3], [-0.28, 0.75, -0.05], 0.2, DARK), bar([0.18, 1.45, 0.3], [0.28, 0.75, -0.05], 0.2, DARK))
    );
  }
  function ride(kind, paint, broke) { return kind === 'bike' ? bike(paint, broke) : kind === 'atv' ? atv(paint, broke) : sxs(kind, paint, broke); }
  // A lump of rock: a twice-cut icosahedron with its corners pushed about, the same every time
  function rock(r, col, col2) {
    var t = (1 + Math.sqrt(5)) / 2, P = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
    var F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    var seen = {}, m = mesh();
    function out(p) { var l = Math.hypot(p[0], p[1], p[2]), x = p[0] / l, y = p[1] / l, z = p[2] / l, k = seen[[x.toFixed(3), y.toFixed(3), z.toFixed(3)]] || (1 + 0.14 * Math.sin(x * 7.1 + y * 3.3) * Math.sin(z * 5.7 - y * 4.1) + 0.06 * Math.sin((x - z) * 13)); seen[[x.toFixed(3), y.toFixed(3), z.toFixed(3)]] = k; return [x * r * k, y * r * k, z * r * k]; }
    function mid(a, b) { return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; }
    F.forEach(function (f, n) {
      var a = out(P[f[0]]), b = out(P[f[1]]), c = out(P[f[2]]), ab = out(mid(a, b)), bc = out(mid(b, c)), ca = out(mid(c, a));
      [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]].forEach(function (q, i) { tri(m, q[0], q[1], q[2], (n * 4 + i) % 7 === 0 ? col2 : col); });
    });
    return m;
  }
  // Three fuel drums, red as fuel cans are
  function drums() {
    var out = mesh();
    function drum(x, z, y) {
      for (var i = 0; i < 8; i++) {
        var a = i / 8 * TAU, b = (i + 1) / 8 * TAU, r = 0.85;
        [[0, 0.5, '#A3352A'], [0.5, 0.75, PALE], [0.75, 1.9, '#A3352A']].forEach(function (band) { quad(out, [x + Math.cos(a) * r, y + band[1], z - Math.sin(a) * r], [x + Math.cos(a) * r, y + band[0], z - Math.sin(a) * r], [x + Math.cos(b) * r, y + band[0], z - Math.sin(b) * r], [x + Math.cos(b) * r, y + band[1], z - Math.sin(b) * r], band[2]); });
        tri(out, [x, y + 1.9, z], [x + Math.cos(a) * r, y + 1.9, z - Math.sin(a) * r], [x + Math.cos(b) * r, y + 1.9, z - Math.sin(b) * r], NIGHT);
      }
    }
    drum(-0.95, 0.4, 0); drum(0.95, 0.4, 0); drum(0, -1.1, 0); drum(0, -0.1, 1.9);
    return out;
  }
  // A red flag on a stick, by each pile that's ready to go
  function flagpole() { var m = add(bar([0, 0, 0], [0, 7, 0], 0.3, NIGHT)); tri(m, [0, 7, 0], [0, 5.2, 0], [3, 6.1, 0], '#A3352A'); tri(m, [0, 7, 0], [3, 6.1, 0], [0, 5.2, 0], '#A3352A'); return m; }
  function ring(color) { var m = mesh(); for (var i = 0; i < 32; i++) { var a = i / 32 * TAU, b = (i + 1) / 32 * TAU; quad(m, [Math.cos(a), 0, Math.sin(a)], [Math.cos(a) * 0.92, 0, Math.sin(a) * 0.92], [Math.cos(b) * 0.92, 0, Math.sin(b) * 0.92], [Math.cos(b), 0, Math.sin(b)], color); } m.plain = true; return m; }
  function arrow(color) { var m = mesh(); quad(m, [-0.7, 0, 0], [0.7, 0, 0], [0.7, 0, -5], [-0.7, 0, -5], color); tri(m, [-2, 0, -5], [2, 0, -5], [0, 0, -8], color); m.plain = true; return m; }

  function noise(x, z) {
    function h(a, b) { var s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }
    var i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
  }

  function create(canvas, how) {
    var R = GL.create(canvas, how && how.keep); if (!R) return null;
    var id = '', g = null, L = null, ground = [], tiles = {}, sky = null, boulder = null, pole = null, ghostRocks = {}, cache = {}, puffs = [], fallen = [], debris = [], waves = [];
    var spin = [1, 0, 0, 0, 1, 0, 0, 0, 1], last = null, cam = null, ratio = 1, W = 1, H = 1, shake = 0, dustFor = 0;
    var drumMesh = drums(), loose = null, ringMesh = ring('#A3352A'), waveMesh = ring(PALE), arrowMesh = arrow('#A3352A');

    function model(kind, paint, broke) { var k = kind + paint + (broke ? 'x' : ''); return cache[k] || (cache[k] = ride(kind, paint, broke)); }
    function h(x, z) { return SIM.height(g, x, z); }

    // ---------- The mountain ----------

    function build(map) {
      if (map === id) return;
      ground.forEach(function (i) { R.free(i.mesh); }); Object.keys(tiles).forEach(function (k) { if (tiles[k].mesh) R.free(tiles[k].mesh); });
      id = map; g = SIM.ground(map); L = LOOKS[SIM.MAPS[map].look]; ground = []; tiles = {};
      var TILE = 14, cells = g.n - 1;
      for (var tx = 0; tx < cells; tx += TILE) for (var tz = 0; tz < cells; tz += TILE) {
        var m = mesh(); m.plain = true;
        for (var i = tx; i < Math.min(cells, tx + TILE); i++) for (var j = tz; j < Math.min(cells, tz + TILE); j++) {
          var x = i * g.cell - g.half, z = j * g.cell - g.half, a = [x, g.h[j * g.n + i], z], b = [x + g.cell, g.h[j * g.n + i + 1], z], c = [x, g.h[(j + 1) * g.n + i], z + g.cell], d = [x + g.cell, g.h[(j + 1) * g.n + i + 1], z + g.cell];
          var rise = Math.max(Math.abs(a[1] + c[1] - b[1] - d[1]), Math.abs(a[1] + b[1] - c[1] - d[1])) / 2 / g.cell + (noise(x / 30, z / 30) - 0.5) * 0.4;
          var shade = function (px, pz) { var n = noise(px / 55, pz / 55); return rise > 0.95 ? L.steep : n > 0.62 ? L.b : n < 0.34 ? L.c : L.a; };
          tri(m, a, c, b, shade(x + 3, z + 3)); tri(m, b, c, d, shade(x + 6, z + 6));
        }
        ground.push({ mesh: m, line: false, x: (tx + TILE / 2) * g.cell - g.half, z: (tz + TILE / 2) * g.cell - g.half });
      }
      // Strips on the ground: the trail, and the scars where they've been tearing about
      function strip(line, wide, color, lift) {
        var m = mesh(); m.plain = true; var prev = null;
        for (var d = 0; d < line.len; d += 4) {
          var p = point(line, d), q = point(line, d + 1), dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l * wide, nz = dx / l * wide;
          var cur = [[p[0] - nx, 0, p[1] - nz], [p[0] + nx, 0, p[1] + nz]]; cur.forEach(function (c) { c[1] = h(c[0], c[2]) + lift; });
          if (prev) quad(m, prev[0], prev[1], cur[1], cur[0], color);
          prev = cur;
        }
        ground.push({ mesh: m, line: false, always: true });
      }
      // The last route is the hidden camp's. It leaves no tracks to give it away, and the trees crowd round it
      var lines = SIM.routes(map).slice(0, -1), hide = SIM.MAPS[map].secret;
      lines.forEach(function (line) { [-0.9, 0.9].forEach(function (side) { strip(offset(line, side), 0.45, L.scar, 0.45); }); });
      strip(g.trail, 3.6, L.road, 0.6);
      // Below each pile, the scree from the last time it went: which way it'll go
      var gullies = SIM.timetable(map).beats.filter(function (b) { return b.pile; }).map(function (b) {
        var pts = [], at = [0]; for (var i = 0; i <= 10; i++) { var k = 0.08 + i / 10 * 0.5; pts.push([b.pile.x + (b.x - b.pile.x) * k, b.pile.z + (b.z - b.pile.z) * k]); if (i) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); }
        return { pts: pts, at: at, len: at[10] };
      });
      gullies.forEach(function (line) { strip(line, 2.6, L.steep, 0.35); });
      cliff(map);
      // Trees stand in clumps, clear of the trail and the tracks
      var clear = []; lines.concat(g.trail, gullies).forEach(function (line) { for (var d = 0; d < line.len; d += 9) clear.push(point(line, d)); });
      var seed = 7; function rand() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
      function plant(px, pz, kind, size, turn) {
        var t = { x: px, z: pz, y: h(px, pz) - (kind === 'boulder' ? 0.8 : 0.2), kind: kind, size: kind === 'boulder' ? size * 0.8 : size, turn: turn }, key = Math.floor(px / 112) + ',' + Math.floor(pz / 112);
        (tiles[key] || (tiles[key] = { trees: [], x: (Math.floor(px / 112) + 0.5) * 112, z: (Math.floor(pz / 112) + 0.5) * 112, dirty: true })).trees.push(t);
      }
      for (var k = 0; k < 34; k++) { var a = k / 34 * TAU, far = 15 + rand() * 7; plant(hide.x + Math.cos(a) * far, hide.z + Math.sin(a) * far, L.trees[0], 1 + rand() * 0.6, rand() * TAU); }
      for (var n = 0; n < 4200; n++) {
        var px = (rand() - 0.5) * 2 * (g.half - 10), pz = (rand() - 0.5) * 2 * (g.half - 10), edge = Math.abs(px) > 300 || pz < -400 || pz > 370, kind = L.trees[Math.floor(rand() * L.trees.length)], size = 0.9 + rand() * 0.8, turn = rand() * TAU;
        if (noise(px / 70 + 9, pz / 70) < (edge ? 0.45 : 0.62) / L.woods) continue;
        if (Math.abs(h(px + 4, pz) - h(px - 4, pz)) > 9) continue;
        if (Math.abs(px) < SIM.WIDE + 8 && pz > SIM.BOTTOM - 40 && pz < SIM.LEDGE.top + 40) continue;
        if (Math.hypot(px - hide.x, pz - hide.z) < 14 || clear.some(function (c) { return Math.abs(c[0] - px) < 13 && Math.abs(c[1] - pz) < 13; })) continue;
        plant(px, pz, kind, size, turn);
      }
      loose = rock(SIM.ROCK.r, L.boulder, MIST); boulder = rock(SIM.BALL.r, L.boulder, MIST); pole = flagpole(); ghostRocks = {}; sky = backdrop(); reset();
    }
    // The chute, along the top of a spur: its floor, a red lip where it drops away, the rock under it and the wall behind
    function cliff(map) {
      var c = SIM.MAPS[map].chute, half = c.half, m = mesh(), prev = null, first = null; m.plain = true;
      var paint = [L.deep, L.steep, L.c, L.road, L.c, L.steep, L.deep];
      for (var z = SIM.LEDGE.top + 30; z >= SIM.LEDGE.end; z -= 5) {
        var mid = SIM.chute(map, z), H = SIM.chuteHeight(z), jag = z > SIM.LEDGE.end + 4 ? (noise(z / 14, 3) - 0.5) * 5 : 0;
        var at = function (u, y) { var x = mid + u * c.side; return [x, y === null ? Math.min(H - 6, h(x, z) - 2) : y, z]; };
        var cur = [at(half + 13 + jag, null), at(half + 3 + jag * 0.5, H - 15), at(half + 0.8, H), at(4, H + 0.1), at(-4, H + 0.1), at(-half - 0.8, H), at(-half - 4, H + 8 + jag), at(-half - 16 - jag, null)];
        if (prev) {
          for (var i = 0; i < 7; i++) { quad(m, prev[i], prev[i + 1], cur[i + 1], cur[i], paint[i]); quad(m, cur[i], cur[i + 1], prev[i + 1], prev[i], paint[i]); }
          var lip = function (p, u) { return [p[2][0] + u * c.side, p[2][1] + 0.4, p[2][2]]; };
          quad(m, lip(prev, -1.2), lip(prev, 0.2), lip(cur, 0.2), lip(cur, -1.2), '#A3352A'); quad(m, lip(cur, -1.2), lip(cur, 0.2), lip(prev, 0.2), lip(prev, -1.2), '#A3352A');
        } else first = cur;
        prev = cur;
      }
      for (var k = 1; k < 7; k++) { tri(m, prev[0], prev[k], prev[k + 1], L.deep); tri(m, prev[0], prev[k + 1], prev[k], L.deep); }
      ground.push({ mesh: m, line: false, always: true });
      // The ramps further down, flagged so they can be seen coming
      var r = mesh();
      SIM.MAPS[map].jumps.forEach(function (j) {
        if (!j.w) return;
        var w = j.w / 2, a = j.z + SIM.RAMP.long, z = j.z, H = SIM.RAMP.high + 0.4;
        var p = function (x, pz, up) { return [j.x + x, h(j.x + x, pz) + up, pz]; };
        var face = function (p1, p2, p3, p4, col) { quad(r, p1, p2, p3, p4, col); quad(r, p4, p3, p2, p1, col); };
        face(p(-w, a, 0.3), p(w, a, 0.3), p(w, z, H), p(-w, z, H), L.road);
        face(p(-w, z + 2, H - 0.3), p(w, z + 2, H - 0.3), p(w, z, H + 0.15), p(-w, z, H + 0.15), '#A3352A');
        face(p(-w, z, H), p(w, z, H), p(w, z, 0), p(-w, z, 0), L.boulder);
        [-w, w].forEach(function (x) {
          face(p(x, a, 0.3), p(x, z, H), p(x, z, 0), p(x, a, 0), L.deep);
          face(p(x - 0.2, z, H), p(x + 0.2, z, H), p(x + 0.2, z, H + 7), p(x - 0.2, z, H + 7), NIGHT);
          face(p(x, z, H + 7), p(x, z, H + 4.6), p(x + (x < 0 ? 3.4 : -3.4), z, H + 5.8), p(x + (x < 0 ? 3.4 : -3.4), z, H + 5.8), '#A3352A');
        });
      });
      ground.push({ mesh: r, line: false, always: true });
    }
    function point(line, d) { var i = 0; d = Math.min(d, line.len - 0.01); while (line.at[i + 1] < d) i++; var a = line.pts[i], b = line.pts[i + 1], k = (d - line.at[i]) / (line.at[i + 1] - line.at[i] || 1); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; }
    function offset(line, side) {
      var pts = line.pts.map(function (p, i) { var a = line.pts[Math.max(0, i - 1)], b = line.pts[Math.min(line.pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [p[0] - dz / l * side, p[1] + dx / l * side]; });
      var at = [0]; for (var i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      return { pts: pts, at: at, len: at[at.length - 1] };
    }
    function backdrop() {
      var t = [], N = 80, i;
      // Looking down a mountain, most of what's past its edge is below eye level, and that's all haze
      for (i = 0; i < 24; i++) { var b0 = i / 24 * TAU, b1 = (i + 1) / 24 * TAU; t.push([0, -1, 0, L.haze], [Math.sin(b0), 0, -Math.cos(b0), L.haze], [Math.sin(b1), 0, -Math.cos(b1), L.haze]); }
      for (i = 0; i < 28; i++) { var a0 = i / 28 * TAU, a1 = (i + 1) / 28 * TAU, cx = -0.45, cz = -0.89; t.push([cx, 0.18, cz, L.sun], [cx + Math.cos(a0) * 0.05, 0.18 + Math.sin(a0) * 0.05, cz, L.sun], [cx + Math.cos(a1) * 0.05, 0.18 + Math.sin(a1) * 0.05, cz, L.sun]); }
      function ridge(color, base, tall, rough, up) {
        var pts = []; for (i = 0; i <= N; i++) { var a = i / N * TAU, w = i % N, v = noise(w / N * rough + up * 3, up) * 0.8 + (i % 2 ? 0.14 : 0) + noise(w / N * rough * 3, up * 5) * 0.25; if (w === 0) v = 0.45; pts.push([Math.sin(a), base + v * tall, -Math.cos(a)]); }
        for (i = 0; i < N; i++) { var p = pts[i], q = pts[i + 1], c = [q[0], q[1], q[2], color]; t.push([p[0], base, p[2], color], [q[0], base, q[2], color], c, [p[0], base, p[2], color], c, [p[0], p[1], p[2], color]); }
      }
      // Looking down the hill, often only their feet show at the top of the screen, so the palest reaches lowest
      ridge(L.far, -0.08, 0.17, 13, 1); ridge(L.mid, -0.048, 0.098, 17, 2); ridge(L.near, -0.022, 0.058, 23, 3);
      return GL.paint(t);
    }

    function reset() {
      puffs = []; fallen = []; debris = []; waves = []; cam = null; last = null; spin = [1, 0, 0, 0, 1, 0, 0, 0, 1]; shake = 0;
      Object.keys(tiles).forEach(function (k) { var t = tiles[k]; t.trees.forEach(function (tr) { if (tr.down) { tr.down = false; t.dirty = true; } }); });
    }
    function rebake(t) {
      if (t.mesh) R.free(t.mesh);
      var list = t.trees.filter(function (tr) { return !tr.down; }).map(function (tr) { return { mesh: MODELS.thing(tr.kind), at: M.pose(tr.x, tr.y, tr.z, tr.turn, 0, 0, tr.size) }; });
      t.mesh = list.length ? GL.bake(list) : null; t.dirty = false;
    }

    // ---------- Dust, rocks and flattened trees ----------

    function puff(x, y, z, r, color, a, vx, vy, vz, life) { if (puffs.length < 200) puffs.push({ x: x, y: y, z: z, r: r, r0: r, color: color, a0: a, a: a, vx: vx, vy: vy, vz: vz, age: 0, life: life }); }
    function burst(x, y, z, n, color, r, speed, life) { for (var i = 0; i < n; i++) puff(x + (Math.random() - 0.5) * 3, y + Math.random(), z + (Math.random() - 0.5) * 3, r * (0.6 + Math.random() * 0.8), color, 0.8, (Math.random() - 0.5) * speed, Math.random() * speed * 0.7, (Math.random() - 0.5) * speed, life * (0.7 + Math.random() * 0.6)); }
    function chunks(x, y, z, n, color, speed) { for (var i = 0; i < n && debris.length < 70; i++) debris.push({ x: x, y: y + 1, z: z, vx: (Math.random() - 0.5) * speed, vy: 5 + Math.random() * speed * 0.6, vz: (Math.random() - 0.5) * speed, spin: Math.random() * 9, turn: Math.random() * 6, age: 0, mesh: color }); }
    var bits = {};
    function bit(color) { return bits[color] || (bits[color] = color === 'wheel' ? wheel(0, 0, 0, 0.52, 0.4) : box(-0.3, 0.3, -0.1, 0.1, -0.45, 0.45, color)); }
    function event(s, e) {
      if (e.type === 'wreck') { burst(e.x, e.y, e.z, 10, L.dust, 1.4, 8, 1.1); burst(e.x, e.y + 1, e.z, 4, '#E8622C', 0.8, 6, 0.35); chunks(e.x, e.y, e.z, 4, 'wheel', 14); chunks(e.x, e.y, e.z, 4, SXS[Math.abs(Math.round(e.x)) % SXS.length], 16); shake = Math.min(1, shake + 0.25); }
      else if (e.type === 'fine') { burst(e.x, e.y, e.z, 10, PALE, 1.2, 7, 1); shake = 0.6; }
      else if (e.type === 'thud') { burst(e.x, e.y - SIM.BALL.r, e.z, Math.min(16, Math.round(e.hard)), L.dust, 1.5, 9, 1); shake = Math.min(1, shake + e.hard / 40); }
      else if (e.type === 'slide') { burst(e.x, e.y + 2, e.z, 26, L.dust, 3, 18, 1.4); chunks(e.x, e.y, e.z, 10, L.boulder, 18); shake = Math.min(1.2, shake + 0.8); }
      else if (e.type === 'slam' && e.small) { burst(e.x, e.y - 2, e.z, 18, L.dust, 2.4, 18, 0.9); waves.push({ x: e.x, z: e.z, age: 0.2 }); shake = 0.7; }
      else if (e.type === 'slam') { burst(e.x, e.y - 2, e.z, 22, '#F0A03C', 2, 30, 0.45); burst(e.x, e.y - 2, e.z, 14, L.dust, 2.4, 26, 1); chunks(e.x, e.y, e.z, 12, L.boulder, 26); waves.push({ x: e.x, z: e.z, age: 0 }); shake = 1.3; }
      else if (e.type === 'grab') burst(e.x, e.y + 1, e.z, 12, L.dust, 2, 12, 0.8);
      else if (e.type === 'scrape') { if (Math.random() < 0.3) burst(e.x, e.y - 2, e.z, 2, L.dust, 1.2, 6, 0.5); }
      else if (e.type === 'jump' || e.type === 'dive') burst(e.x, e.y - 2, e.z, 12, L.dust, 2, 14, 0.8);
      else if (e.type === 'drop') burst(e.x, e.y - 2, e.z, 14, L.dust, 2, 12, 0.9);
      else if (e.type === 'loose') burst(e.x, e.y, e.z, 8, L.dust, 1.4, 8, 0.9);
      else if (e.type === 'blast') { if (e.big) { burst(e.x, e.y + 2, e.z, 24, '#F0A03C', 3, 24, 0.7); chunks(e.x, e.y, e.z, 8, '#A3352A', 24); } burst(e.x, e.y + 1, e.z, 16, '#F0A03C', 2, 18, 0.55); burst(e.x, e.y + 1, e.z, 12, '#E8622C', 1.6, 24, 0.45); burst(e.x, e.y + 2, e.z, 6, '#3C3A36', 2.4, 6, 2.2); waves.push({ x: e.x, z: e.z, age: 0.2 }); shake = Math.min(1.2, shake + 0.5); }
      else if (e.type === 'clack') { if (e.hard > 6) burst(e.x, e.y + 0.5, e.z, 3, L.dust, 1, 7, 0.7); }
    }
    function tick(s, dt, calm) {
      if (!g) return; var b = s.ball, sp = Math.hypot(b.vx, b.vz), i;
      if (!b.air && sp > 6) for (dustFor += dt * sp * 0.4; dustFor > 1; dustFor--) puff(b.x + (Math.random() - 0.5) * 3, b.y - SIM.BALL.r + 0.6, b.z + (Math.random() - 0.5) * 3, 0.8 + Math.random() * 0.6, L.dust, 0.4, (Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3, 1.3);
      // A slide raises a cloud, and takes the trees with it
      s.slides.forEach(function (slide) {
        if (slide.state !== 'go') return;
        slide.rocks.forEach(function (r) {
          if (r.done || !r.u) return;
          if (Math.random() < dt * 3) puff(r.x, r.y, r.z, 1.8 + Math.random() * 1.4, L.dust, 0.5, (Math.random() - 0.5) * 3, 2 + Math.random() * 3, (Math.random() - 0.5) * 3, 1.6);
          Object.keys(tiles).forEach(function (k) { var t = tiles[k]; if (Math.abs(t.x - r.x) > 62 || Math.abs(t.z - r.z) > 62) return; t.trees.forEach(function (tr) { if (tr.down || Math.abs(tr.x - r.x) > 3.5 || Math.abs(tr.z - r.z) > 3.5 || r.y - tr.y > 8) return; tr.down = true; t.dirty = true; if (tr.kind !== 'boulder') fallen.push({ tr: tr, way: Math.atan2(slide.to[0] - slide.x, -(slide.to[1] - slide.z)), age: 0 }); }); });
        });
      });
      // Smoke off what's left
      s.cars.forEach(function (c) { if ((c.state === 'rest' || c.state === 'fly') && Math.random() < dt * (c.state === 'fly' ? 6 : c.i % 4 ? 0 : 0.7)) puff(c.x, c.y + 1.5, c.z, 0.7, c.state === 'fly' ? L.dust : '#4A4C4E', 0.55, (Math.random() - 0.5), 2.4, (Math.random() - 0.5), 1.6); });
      // Anything in the boulder's way is flattened
      if (s.phase !== 'aim') Object.keys(tiles).forEach(function (k) {
        var t = tiles[k]; if (Math.abs(t.x - b.x) > 70 || Math.abs(t.z - b.z) > 70) return;
        t.trees.forEach(function (tr) { if (tr.down || Math.abs(tr.x - b.x) > 5 || Math.abs(tr.z - b.z) > 5 || b.y - tr.y > 10) return; tr.down = true; t.dirty = true; if (tr.kind === 'boulder') chunks(tr.x, tr.y, tr.z, 6, L.boulder, 14); else fallen.push({ tr: tr, way: Math.atan2(b.vx, -b.vz), age: 0 }); burst(tr.x, tr.y, tr.z, 4, L.dust, 1, 6, 0.8); });
      });
      fallen.forEach(function (f) { f.age += dt; });
      debris = debris.filter(function (d) { d.age += dt; d.vy -= 18 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; var floor = h(d.x, d.z) + 0.2; if (d.y < floor) { d.y = floor; d.vy *= -0.3; d.vx *= 0.7; d.vz *= 0.7; d.spin *= 0.6; } d.turn += d.spin * dt; return d.age < 6; });
      puffs = puffs.filter(function (p) { p.age += dt; var k = p.age / p.life; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r = p.r0 * (1 + k * 1.8); p.a = p.a0 * (1 - k); return k < 1; });
      waves = waves.filter(function (w) { w.age += dt; return w.age < 0.5; });
      shake = calm ? 0 : Math.max(0, shake - dt * 2.2);
    }

    // The boulder turns as far as it has rolled, about the line across its path
    function roll(b) {
      if (last) {
        var dx = b.x - last[0], dz = b.z - last[1], d = Math.hypot(dx, dz);
        if (d > 0.001 && d < 20) {
          var ax = dz / d, az = -dx / d, a = d / SIM.BALL.r, c = Math.cos(a), s = Math.sin(a), k = 1 - c;
          var r = [c + ax * ax * k, az * s, ax * az * k, -az * s, c, ax * s, ax * az * k, -ax * s, c + az * az * k], o = [], i, j; // by columns
          for (i = 0; i < 3; i++) for (j = 0; j < 3; j++) o[i * 3 + j] = r[j] * spin[i * 3] + r[3 + j] * spin[i * 3 + 1] + r[6 + j] * spin[i * 3 + 2];
          // Keep it square, however long it rolls
          var len = Math.hypot(o[0], o[1], o[2]); for (j = 0; j < 3; j++) o[j] /= len;
          var dot = o[0] * o[3] + o[1] * o[4] + o[2] * o[5]; for (j = 0; j < 3; j++) o[3 + j] -= o[j] * dot; len = Math.hypot(o[3], o[4], o[5]); for (j = 0; j < 3; j++) o[3 + j] /= len;
          o[6] = o[1] * o[5] - o[2] * o[4]; o[7] = o[2] * o[3] - o[0] * o[5]; o[8] = o[0] * o[4] - o[1] * o[3]; spin = o;
        }
      }
      last = [b.x, b.z];
    }
    // A pose that turns about a point `up` above the wheels, so a tumbling thing spins about its middle
    function tumble(x, y, z, yaw, pitch, roll, size, up) { var m = M.pose(x, y + up * size, z, yaw, pitch, roll, size); m[12] -= m[4] * up; m[13] -= m[5] * up; m[14] -= m[6] * up; return m; }
    function sit(c, size) {
      var f = [Math.sin(c.head), -Math.cos(c.head)], r = [Math.cos(c.head), Math.sin(c.head)], e = 1.6;
      return M.pose(c.x, c.y + 0.1, c.z, c.head, Math.atan((h(c.x + f[0] * e, c.z + f[1] * e) - h(c.x - f[0] * e, c.z - f[1] * e)) / e / 2), -Math.atan((h(c.x + r[0] * e, c.z + r[1] * e) - h(c.x - r[0] * e, c.z - r[1] * e)) / e / 2), size);
    }

    // ---------- The eye ----------

    // Behind the boulder all the way down. In the air it looks ahead to where you're coming down
    function look(s, o) {
      var b = s.ball, tall = o.h > o.w, fov = tall ? 1.05 : 0.8, fit = tall ? 1.15 : 1, want, to, quick = 5;
      if (!cam) cam = {};
      var dt = o.dt || 0.016;
      if (o.fly) { var p = o.fly, far = p.near ? 0.62 : 1; want = [p.x * 0.85, p.y + 74 * far * fit, p.z + 70 * far * fit]; to = [p.x * 0.95, p.y, p.z - 10]; quick = 3.5; }
      else if (o.watch) { var y = h(0, 60); want = [0, y + 66 * fit, 60 + 80 * fit]; to = [0, y, 20]; }
      else if (b.resting) { want = [b.x * 0.5, b.y + 62 * fit, b.z + 66 * fit]; to = [b.x * 0.5, b.y, b.z]; quick = 2; }
      else if (!b.ledge && b.z > SIM.LEDGE.end - 40 && b.y < SIM.chuteHeight(b.z)) {
        // Gone over the side: look in from out past the drop, so the spur isn't in the way
        var way = b.x < SIM.chute(s.map, b.z) ? -1 : 1; want = [b.x + way * 30 * fit, b.y + 26 * fit, b.z + 34 * fit]; to = [b.x, b.y - 3, b.z - 12]; quick = 8;
      }
      else if (b.ledge) { want = [b.x, b.y + 30 * fit, b.z + 36 * fit]; to = [b.x, b.y - 9, b.z - 34]; quick = 12; }
      else if (s.leap) { var mx = (b.x + s.leap.x) / 2; want = [b.x, b.y + 24 * fit, b.z + 34 * fit]; to = [mx, h(mx, b.z - 55), b.z - 55]; quick = 6; }
      else { want = [b.x * 0.96, b.y + 26 * fit, b.z + 40 * fit]; to = [b.x * 0.96, b.y - 8, b.z - 38]; }
      want[1] = Math.max(want[1], h(want[0], want[2]) + 10);
      if (!cam.eye) { cam.eye = want.slice(); cam.at = to.slice(); }
      var ke = 1 - Math.exp(-dt * quick);
      for (var i = 0; i < 3; i++) { cam.eye[i] += (want[i] - cam.eye[i]) * ke; cam.at[i] += (to[i] - cam.at[i]) * ke; }
      var eye = cam.eye.slice(), j = shake * shake * 1.2; eye[0] += (Math.random() - 0.5) * j; eye[1] += (Math.random() - 0.5) * j; eye[2] += (Math.random() - 0.5) * j;
      var dx = cam.at[0] - eye[0], dz = cam.at[2] - eye[2], face = Math.atan2(dx, -dz), pitch = Math.atan2(cam.at[1] - eye[1], Math.hypot(dx, dz));
      var a = M.pose(eye[0], eye[1], eye[2], face, pitch, 0), view = M.undo(a), lens = M.lens(fov, o.w / o.h, 2, 2600), turn = view.slice(); turn[12] = turn[13] = turn[14] = 0;
      return { see: M.mul(lens, view), turn: M.mul(M.lens(fov, o.w / o.h, 0.01, 10), turn), view: view, eye: eye, right: [a[0], a[1], a[2]], up: [a[4], a[5], a[6]], haze: GL.rgb(L.haze), thick: 0.8, from: 260, over: 900, steps: 7, sun: [-0.42, 0.78, 0.46], line: L.line, wide: 1.6, tan: Math.tan(fov / 2) * o.w / o.h };
    }
    function shows(c, x, y, z, r) { var p = M.point(c.view, x, y, z), d = -p[2]; return d > -r && Math.abs(p[0]) < d * c.tan + r * 1.6; }

    function draw(s, o) {
      if (o.w !== W || o.h !== H || o.ratio !== ratio) { W = o.w; H = o.h; ratio = o.ratio; R.size(W, H, ratio); }
      var cw = canvas.width, ch = canvas.height; R.window(0, 0, cw, ch, L.sky);
      var b = s.ball; roll(b);
      var v = look(s, o); R.flat(sky, v.turn);
      var floor = [], things = [];
      ground.forEach(function (t) { if (t.always || shows(v, t.x, h(t.x, t.z), t.z, 110)) floor.push(t); });
      R.solid(floor, v);
      Object.keys(tiles).forEach(function (k) { var t = tiles[k]; if (t.dirty) rebake(t); if (t.mesh && shows(v, t.x, h(t.x, t.z), t.z, 90)) things.push({ mesh: t.mesh }); });
      // Small things are drawn bigger than life, so they can be seen from up here
      s.cars.forEach(function (c) {
        if (c.state === 'wait' || c.state === 'gone' || !shows(v, c.x, c.y, c.z, 6)) return;
        var broke = c.state !== 'drive', size = c.kind === 'bike' || c.kind === 'atv' ? 1.8 : 1.65, m = model(c.kind, SXS[(c.pack * 3 + (c.i % 2)) % SXS.length], broke);
        things.push({ mesh: m, at: broke ? tumble(c.x, c.y + 0.1, c.z, c.head, c.pitch, c.roll, size, 1.1) : sit(c, size) });
      });
      s.props.forEach(function (p) {
        if (p.state === 'gone') return;
        if (p.state === 'perch' || p.state === 'held') { things.push({ mesh: loose, at: M.pose(p.x, p.y + SIM.ROCK.r * 0.8, p.z, p.x * 0.3, p.state === 'held' ? p.x * 0.4 : 0, 0) }); return; }
        if (p.type === 'tank') things.push({ mesh: drumMesh, at: M.pose(p.x, p.y, p.z, 0.4, 0, 0, 1.25) });
        else things.push({ mesh: loose, at: M.pose(p.x, p.y + SIM.ROCK.r * 0.8, p.z, p.x * 0.3, (p.x + p.z) * 0.35, p.z * 0.3) });
      });
      s.crew.forEach(function (c) {
        var t = MODELS.truck(c.name), at = c.state === 'drive' ? sit(c, 1.5) : tumble(c.x, c.y, c.z, c.head, c.pitch, c.roll, 1.5, 1.2);
        things.push({ mesh: t.body, at: at }); t.wheels.forEach(function (p) { things.push({ mesh: t.wheel, at: M.mul(at, M.pose(p[0], p[1], p[2], 0, 0, 0)) }); });
      });
      var ball = new Float32Array([spin[0], spin[1], spin[2], 0, spin[3], spin[4], spin[5], 0, spin[6], spin[7], spin[8], 0, b.x, b.y - 0.3, b.z, 1]);
      things.push({ mesh: boulder, at: ball });
      s.slides.forEach(function (slide) {
        if (slide.state === 'set') things.push({ mesh: pole, at: M.pose(slide.x + 5.5, slide.y, slide.z, 0, 0, 0) });
        slide.rocks.forEach(function (r, k) { if (shows(v, r.x, r.y, r.z, 6)) things.push({ mesh: loose, at: M.pose(r.x, r.y, r.z, k + r.u * 7, k * 2 + r.u * 11 * (1 + k % 3 * 0.3), r.u * 5, 0.8 + (k % 4) * 0.14) }); });
      });
      (o.ghosts || []).forEach(function (q) { var size = q.size || 0.8, key = q.color + size, m = ghostRocks[key] || (ghostRocks[key] = rock(SIM.BALL.r * size, q.color, PALE)); things.push({ mesh: m, at: M.pose(q.x, q.y, q.z, (q.x + q.z) / 3, (q.x - q.z) / 3, 0) }); });
      fallen.forEach(function (f) { var down = Math.min(1.5, f.age * f.age * 14 + f.age * 2), m = M.pose(f.tr.x, f.tr.y + 0.2, f.tr.z, f.way, -down, 0, f.tr.size); things.push({ mesh: MODELS.thing(f.tr.kind), at: m }); });
      debris.forEach(function (d) { things.push({ mesh: bit(d.mesh), at: M.pose(d.x, d.y, d.z, d.turn, d.turn * 1.3, d.turn * 0.7, 1.4) }); });
      // The mark under the boulder, the way it'll go, and how far a bang reaches
      var flat = [];
      function lie(m, x, z, r, yaw, lift) { var f = [Math.sin(yaw), -Math.cos(yaw)], right = [Math.cos(yaw), Math.sin(yaw)], e = r || 6; var at = M.pose(x, h(x, z) + lift, z, yaw, Math.atan((h(x + f[0] * e, z + f[1] * e) - h(x - f[0] * e, z - f[1] * e)) / e / 2), -Math.atan((h(x + right[0] * e, z + right[1] * e) - h(x - right[0] * e, z - right[1] * e)) / e / 2), r || 1); flat.push({ mesh: m, at: at, line: false }); }
      if (b.ledge) {
        // Where you'd come down off the lip, on your line as it is
        if (s.phase !== 'aim' || !o.watch) { var at0 = SIM.landing(g, b.x, SIM.chuteHeight(SIM.LEDGE.end) + SIM.BALL.r, SIM.LEDGE.end, b.vx * 0.5, SIM.DROP.up, -SIM.DROP.speed); lie(waveMesh, at0.x, at0.z, SIM.DROP.soft, 0, 1.6); }
      } else if (s.leap) {
        // Where a slam would hit now, in red, and where you'd come down if you let it fly
        lie(waveMesh, s.leap.x, s.leap.z, SIM.DROP.soft, 0, 1.4);
        var now = SIM.slamSpot(s); if (!s.leap.slam) lie(ringMesh, now.x, now.z, SIM.DROP.reach, 0, 1.8);
      }
      waves.forEach(function (w) { lie(waveMesh, w.x, w.z, 4 + w.age * 70, 0, 2); });
      R.solid(flat.concat(things), v);
      R.puffs(puffs.filter(function (p) { var dx = p.x - v.eye[0], dy = p.y - v.eye[1], dz = p.z - v.eye[2]; return dx * dx + dy * dy + dz * dz > 500; }), v);
      return {
        // Where a place on the mountain is on the screen, in CSS pixels, or null if it's behind the eye
        spot: function (x, y, z) { var p = M.point(v.see, x, y, z); return p[3] > 1 ? [(p[0] / p[3] + 1) / 2 * o.w, (1 - p[1] / p[3]) / 2 * o.h] : null; }
      };
    }

    return { map: build, reset: reset, event: event, tick: tick, draw: draw, colors: SXS, look: function () { return L; } };
  }
  return { create: create, LOOKS: LOOKS, CREW: CREW };
})();
