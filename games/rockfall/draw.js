// What you see: the mountain, your truck, everything it hits and the dust. The rules are in sim.js, the renderer in
// ../../assets/3d/gl.js. The same flat colors and pale outline as No Way Back.
//   var D = ROCKFALL_DRAW.create(canvas, { keep })     or null without WebGL
//   D.map(id)                  builds a mountain, which takes a moment
//   D.event(s, e), D.tick(s, dt, calm)
//   D.draw(s, o)               o: { w, h, dt, ghosts: [{ x, y, z, color }], still }. It returns where things are on screen
window.ROCKFALL_DRAW = (function () {
  'use strict';
  var GL = window.CONVOY_GL, M = GL.M, SIM = window.ROCKFALL, MODELS = window.CONVOY_MODELS;
  var PALE = '#FBF6EA', NIGHT = '#22333F', DARK = '#111B22', MIST = '#8FA3AB', TAU = Math.PI * 2;

  var LOOKS = {
    alpine: { sky: '#E6E6D4', sun: '#FBF6EA', far: '#A9BAC0', mid: '#5E7482', near: '#3C5361', haze: '#C6CFC0', a: '#8F9A5C', b: '#9FA768', c: '#7E8B56', steep: '#857A6B', deep: '#736859', road: '#D9A550', scar: '#7C5A38', line: PALE, dust: '#D9C49A', boulder: '#7D868A', trees: ['pine', 'pine', 'pine', 'aspen', 'boulder'], woods: 1 },
    snow: { sky: '#CFDDE3', sun: '#FBF6EA', far: '#B3C5CE', mid: '#7390A0', near: '#3C5361', haze: '#C4D3DA', a: '#E6ECEB', b: '#D5E0E4', c: '#DCE5E7', steep: '#8FA3AB', deep: '#7E939C', road: '#C9B694', scar: '#8A6C4E', line: '#7390A0', dust: '#FBF6EA', boulder: '#66727A', trees: ['pinesnow', 'pinesnow', 'pinesnow', 'boulder'], woods: 0.8 },
    talus: { sky: '#EFE3CB', sun: '#FBF6EA', far: '#B7B4AA', mid: '#7C7A75', near: '#4B4C4E', haze: '#CFC6B2', a: '#A1998B', b: '#ADA596', c: '#8F8A72', steep: '#766D64', deep: '#655D55', road: '#DCC79F', scar: '#6B4A34', line: PALE, dust: '#D8CBB0', boulder: '#6F6A66', trees: ['boulder', 'boulder', 'pine'], woods: 0.5 }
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
  // A side by side: low nose, open cab under a roll cage, riders in helmets. -z is ahead
  function sxs(kind, paint, broke) {
    var long = kind === 'two' ? 0 : 0.55, paint2 = broke ? '#4A4C4E' : paint, cage = broke ? '#4A4C4E' : NIGHT, top = broke ? 1.75 : 2.05, lean = broke ? 0.28 : 0;
    var out = add(
      box(-0.82, 0.82, 0.55, 0.92, -1.25, 1.2 + long, paint2),
      hexa([[-0.78, 0.92, -1.45], [0.78, 0.92, -1.45], [0.78, 0.92, -0.6], [-0.78, 0.92, -0.6], [-0.7, 1.05, -1.4], [0.7, 1.05, -1.4], [0.78, 1.28, -0.6], [-0.78, 1.28, -0.6]], paint2),
      box(-0.6, -0.3, 0.98, 1.12, -1.49, -1.4, PALE), box(0.3, 0.6, 0.98, 1.12, -1.49, -1.4, PALE),
      box(-0.82, -0.7, 0.92, 1.25, -0.55, 0.45, paint2), box(0.7, 0.82, 0.92, 1.25, -0.55, 0.45, paint2),
      box(-0.82, 0.82, 0.92, 1.28, 0.6 + long, 1.2 + long, paint2),
      box(-0.55, -0.1, 0.92, 1.4, 0.05, 0.4, NIGHT), box(0.1, 0.55, 0.92, 1.4, 0.05, 0.4, NIGHT),
      box(-0.5, -0.14, 1.45, 1.82, -0.02, 0.34, PALE), box(0.14, 0.5, 1.45, 1.82, -0.02, 0.34, '#E0A23A')
    );
    [-0.74, 0.74].forEach(function (x) {
      out = add(out, bar([x, 1.25, -0.6], [x + lean, top, -0.2], 0.11, cage), bar([x + lean, top, -0.2], [x + lean, top, 0.6 + long], 0.11, cage), bar([x + lean, top, 0.6 + long], [x, 1.25, 1.1 + long], 0.11, cage));
    });
    out = add(out, bar([-0.74 + lean, top, -0.2], [0.74 + lean, top, -0.2], 0.11, cage), bar([-0.74 + lean, top, 0.6 + long], [0.74 + lean, top, 0.6 + long], 0.11, cage), box(-0.78 + lean, 0.78 + lean, top + 0.03, top + 0.12, -0.22, 0.62 + long, paint2));
    if (long) out = add(out, box(-0.5, -0.14, 1.45, 1.8, 0.72, 1.06, '#2F7F86'), box(0.14, 0.5, 1.45, 1.8, 0.72, 1.06, PALE));
    if (kind === 'hauler') out = add(out, box(-0.62, -0.02, 1.28, 1.72, 1.28, 1.72, '#E8622C'), box(0.08, 0.64, 1.28, 1.62, 1.25, 1.75, PALE), box(-0.18, 0.02, 1.72, 2.6, 1.6, 1.64, NIGHT), box(0.02, 0.5, 2.3, 2.6, 1.6, 1.64, '#A3352A'));
    [[-0.95, -0.95], [0.95, -0.95], [-0.95, 0.85 + long], [0.95, 0.85 + long]].forEach(function (p, i) { if (broke && i === 1) return; out = add(out, wheel(p[0], 0.52, p[1], 0.52, 0.4)); });
    return out;
  }
  // A lump of rock: a twice-cut icosahedron with its corners pushed about, the same every time
  function rock(r, col, col2, smear) {
    var t = (1 + Math.sqrt(5)) / 2, P = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
    var F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    var seen = {}, m = mesh();
    function out(p) { var l = Math.hypot(p[0], p[1], p[2]), x = p[0] / l, y = p[1] / l, z = p[2] / l, k = seen[[x.toFixed(3), y.toFixed(3), z.toFixed(3)]] || (1 + 0.14 * Math.sin(x * 7.1 + y * 3.3) * Math.sin(z * 5.7 - y * 4.1) + 0.06 * Math.sin((x - z) * 13)); seen[[x.toFixed(3), y.toFixed(3), z.toFixed(3)]] = k; return [x * r * k, y * r * k, z * r * k]; }
    function mid(a, b) { return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; }
    F.forEach(function (f, n) {
      var a = out(P[f[0]]), b = out(P[f[1]]), c = out(P[f[2]]), ab = out(mid(a, b)), bc = out(mid(b, c)), ca = out(mid(c, a));
      [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]].forEach(function (q, i) { // Smears: black oil, with a sheen of gas here and there
        var k = ((n * 4 + i) * 37 + 11) % 80 / 80;
        tri(m, q[0], q[1], q[2], k < (smear || 0) ? (k * 80) % 5 < 1 ? '#C98529' : (k * 80) % 7 < 2 ? '#3C3A36' : '#17150F' : (n * 4 + i) % 7 === 0 ? col2 : col); });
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
  function ring(color) { var m = mesh(); for (var i = 0; i < 32; i++) { var a = i / 32 * TAU, b = (i + 1) / 32 * TAU; quad(m, [Math.cos(a), 0, Math.sin(a)], [Math.cos(a) * 0.92, 0, Math.sin(a) * 0.92], [Math.cos(b) * 0.92, 0, Math.sin(b) * 0.92], [Math.cos(b), 0, Math.sin(b)], color); } m.plain = true; return m; }
  function arrow(color) { var m = mesh(); quad(m, [-0.7, 0, 0], [0.7, 0, 0], [0.7, 0, -5], [-0.7, 0, -5], color); tri(m, [-2, 0, -5], [2, 0, -5], [0, 0, -8], color); m.plain = true; return m; }

  function noise(x, z) {
    function h(a, b) { var s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }
    var i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
  }

  function create(canvas, how) {
    var R = GL.create(canvas, how && how.keep); if (!R) return null;
    var id = '', g = null, L = null, land = null, ground = [], tiles = {}, sky = null, cache = {}, puffs = [], debris = [], waves = [];
    var cam = null, ratio = 1, W = 1, H = 1, shake = 0, lift = {};
    var drumMesh = drums(), rockMesh = null, ringMesh = ring('#A3352A'), waveMesh = ring(PALE), arrowMesh = arrow('#A3352A');

    function model(kind, paint, broke) { var k = kind + paint + (broke ? 'x' : ''); return cache[k] || (cache[k] = kind === 'bus' ? bus(paint, broke) : sxs(kind, paint, broke)); }
    function road(z) { return SIM.height(g, z); }

    // ---------- The mountain ----------

    // The real mountain, as heights off the middle line, for what's well away from the trail
    function relief(x, z) {
      function at(px, pz) { var n = land.n, fx = Math.max(0, Math.min(n - 1.001, (px + land.half) / land.cell)), fz = Math.max(0, Math.min(n - 1.001, (pz + land.half) / land.cell)), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, h = land.h; return (h[j * n + i] * (1 - u) + h[j * n + i + 1] * u) * (1 - v) + (h[(j + 1) * n + i] * (1 - u) + h[(j + 1) * n + i + 1] * u) * v; }
      return Math.max(-45, Math.min(70, (at(x, z) - at(0, z)) * 0.5));
    }
    function ease(k) { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); }
    // How high the ground is anywhere: level with the trail beside it, a drop on one side and a rock wall on the other
    function h(x, z) {
      var y = road(z), u = x - SIM.middle(g, z), side = SIM.cliff(g, z), y0;
      if (side) { var out = u * side; y0 = out > g.half + 7 ? y - Math.min(30, (out - g.half - 7) * 2.5 + 8) : -out > g.half + 7 ? y + Math.min(16, (-out - g.half - 7) * 1.4) : y - 0.7; }
      else y0 = y - 0.5 + Math.max(0, Math.abs(x) - 70) * 0.2;
      var far = ease((Math.abs(u) - 55) / 90);
      return y0 * (1 - far) + (y + relief(x, z) + Math.max(0, Math.abs(u) - 55) * 0.08) * far;
    }

    function build(map) {
      if (map === id) return;
      ground.forEach(function (i) { R.free(i.mesh); }); Object.keys(tiles).forEach(function (k) { if (tiles[k].mesh) R.free(tiles[k].mesh); });
      id = map; g = SIM.ground(map); L = LOOKS[SIM.MAPS[map].look]; ground = []; tiles = {};
      var raw = window.ROCKFALL_LAND[map], bytes = atob(raw.h), n = Math.round(2 * raw.half / raw.cell) + 1, hs = new Float32Array(n * n);
      for (var q = 0; q < n * n; q++) hs[q] = (bytes.charCodeAt(q * 2) + bytes.charCodeAt(q * 2 + 1) * 256) / 10;
      land = { n: n, h: hs, cell: raw.cell, half: raw.half };
      var CELL = 7, X = 336, LOW = -441, HIGH = 441;
      for (var tx = -X; tx < X; tx += 112) for (var tz = LOW; tz < HIGH; tz += 112) {
        var m = mesh(); m.plain = true;
        for (var x = tx; x < tx + 112; x += CELL) for (var z = tz; z < tz + 112; z += CELL) {
          var a = [x, h(x, z), z], b = [x + CELL, h(x + CELL, z), z], c = [x, h(x, z + CELL), z + CELL], d = [x + CELL, h(x + CELL, z + CELL), z + CELL];
          var rise = Math.max(Math.abs(a[1] + c[1] - b[1] - d[1]), Math.abs(a[1] + b[1] - c[1] - d[1])) / 2 / CELL + (noise(x / 30, z / 30) - 0.5) * 0.4;
          var shade = function (px, pz) { var k = noise(px / 55, pz / 55); return rise > 0.95 ? L.steep : k > 0.62 ? L.b : k < 0.34 ? L.c : L.a; };
          tri(m, a, c, b, shade(x + 3, z + 3)); tri(m, b, c, d, shade(x + 6, z + 6));
        }
        ground.push({ mesh: m, line: false, x: tx + 56, z: tz + 56 });
      }
      trail(); crossroads();
      // Trees stand in clumps, well clear of the trail and the junctions
      var seed = 7; function rand() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
      for (var t = 0; t < 2600; t++) {
        var px = (rand() - 0.5) * 2 * (X - 10), pz = LOW + rand() * (HIGH - LOW), kind = L.trees[Math.floor(rand() * L.trees.length)], size = 0.9 + rand() * 0.8, turn = rand() * TAU;
        if (noise(px / 70 + 9, pz / 70) < 0.62 / L.woods) continue;
        if (Math.abs(px - SIM.middle(g, pz)) < g.half + 16 || Math.abs(px) < 90 && SIM.JUNCTIONS.some(function (j) { return Math.abs(pz - j) < 46; }) || Math.abs(pz - SIM.ROAD.end) < 20 && Math.abs(px) < 60) continue;
        var tree = { x: px, z: pz, y: h(px, pz) - (kind === 'boulder' ? 0.8 : 0.3), kind: kind, size: kind === 'boulder' ? size * 0.8 : size, turn: turn }, key = Math.floor(px / 112) + ',' + Math.floor(pz / 112);
        (tiles[key] || (tiles[key] = { trees: [], x: (Math.floor(px / 112) + 0.5) * 112, z: (Math.floor(pz / 112) + 0.5) * 112, dirty: true })).trees.push(tree);
      }
      rockMesh = rock(SIM.ROCK.r, L.boulder, MIST); sky = backdrop(); reset();
    }
    // The trail itself, its red edge where it drops away, the rock face under it and the wall on the other side
    function trail() {
      var half = g.half, m = mesh(), prev = null, was = 0; m.plain = true;
      for (var z = SIM.ROAD.start + 30; z >= SIM.ROAD.end - 14; z -= 4) {
        var mid = SIM.middle(g, z), y = SIM.height(g, z), side = SIM.cliff(g, z), s = side || 1, jag = (noise(z / 13, 3) - 0.5) * 5;
        var at = function (u, dy) { return [mid + u * s, y + dy, z]; };
        var cur = side ? {
          floor: [at(-half - 0.6, 0.15), at(-half / 2, 0.2), at(half / 2, 0.2), at(half + 0.6, 0.15)],
          wall: [at(-half - 0.6, 0.15), at(-half - 3 - jag * 0.4, 9 + jag), at(-half - 10, 8 + jag)],
          face: [at(half + 0.6, 0.15), at(half + 2.5 + jag * 0.5, -12), at(half + 8, -32)], lip: [at(half - 0.2, 0.5), at(half + 0.9, 0.5)]
        } : { floor: [at(-half, 0.15), at(-half / 2, 0.2), at(half / 2, 0.2), at(half, 0.15)] };
        if (prev) {
          // Wound to face up and in, whichever side the drop is on
          var strip = function (a, b, c, d, col) { if ((b[0] - a[0]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[0] - a[0]) < 0 || b[0] > a[0]) quad(m, a, b, c, d, col); else quad(m, b, a, d, c, col); };
          for (var i = 0; i < 3; i++) strip(cur.floor[i], cur.floor[i + 1], prev.floor[i + 1], prev.floor[i], i === 1 ? L.road : L.c);
          if (side && was === side) {
            [['wall', L.steep, L.deep], ['face', L.steep, L.deep]].forEach(function (w) {
              for (var k = 0; k < 2; k++) { var a = cur[w[0]][k], b = cur[w[0]][k + 1], c = prev[w[0]][k + 1], d = prev[w[0]][k]; quad(m, a, b, c, d, w[1 + k]); quad(m, d, c, b, a, w[1 + k]); }
            });
            strip(cur.lip[0], cur.lip[1], prev.lip[1], prev.lip[0], '#A3352A');
          }
        }
        prev = cur; was = side;
      }
      ground.push({ mesh: m, line: false, always: true });
    }
    // The side road across each junction
    function crossroads() {
      var m = mesh(); m.plain = true;
      SIM.JUNCTIONS.forEach(function (z) {
        var y = SIM.height(g, z) + 0.32;
        for (var x = -168; x < 168; x += 14) {
          var yb = function (px) { return Math.max(y, h(px, z) + 0.4); };
          quad(m, [x, yb(x), z + 9], [x + 14, yb(x + 14), z + 9], [x + 14, yb(x + 14), z - 9], [x, yb(x), z - 9], L.road);
          quad(m, [x + 3, yb(x) + 0.06, z + 0.4], [x + 9, yb(x) + 0.06, z + 0.4], [x + 9, yb(x) + 0.06, z - 0.4], [x + 3, yb(x) + 0.06, z - 0.4], PALE);
        }
      });
      ground.push({ mesh: m, line: false, always: true });
    }
    // A shuttle bus, parked up. -z is ahead
    function bus(paint, broke) {
      var c = broke ? '#4A4C4E' : paint, out = add(box(-2, 2, 0.9, 2.2, -6.4, 6.4, c), box(-1.9, 1.9, 2.2, 3.4, -5.9, 6.2, NIGHT), box(-2, 2, 3.4, 3.9, -6.1, 6.4, broke ? c : PALE));
      for (var z = -5.9; z < 6; z += 2.4) out = add(out, box(-2.02, 2.02, 2.2, 3.4, z, z + 0.45, c));
      [[-2, -4.2], [2, -4.2], [-2, 4.2], [2, 4.2]].forEach(function (p, i) { if (broke && i === 1) return; out = add(out, wheel(p[0], 0.95, p[1], 0.95, 0.6)); });
      return out;
    }
    function backdrop() {
      var t = [], N = 80, i;
      for (i = 0; i < 24; i++) { var b0 = i / 24 * TAU, b1 = (i + 1) / 24 * TAU; t.push([0, -1, 0, L.haze], [Math.sin(b0), 0, -Math.cos(b0), L.haze], [Math.sin(b1), 0, -Math.cos(b1), L.haze]); }
      for (i = 0; i < 28; i++) { var a0 = i / 28 * TAU, a1 = (i + 1) / 28 * TAU, cx = -0.45, cz = -0.89; t.push([cx, 0.18, cz, L.sun], [cx + Math.cos(a0) * 0.05, 0.18 + Math.sin(a0) * 0.05, cz, L.sun], [cx + Math.cos(a1) * 0.05, 0.18 + Math.sin(a1) * 0.05, cz, L.sun]); }
      function ridge(color, base, tall, rough, up) {
        var pts = []; for (i = 0; i <= N; i++) { var a = i / N * TAU, w = i % N, v = noise(w / N * rough + up * 3, up) * 0.8 + (i % 2 ? 0.14 : 0) + noise(w / N * rough * 3, up * 5) * 0.25; if (w === 0) v = 0.45; pts.push([Math.sin(a), base + v * tall, -Math.cos(a)]); }
        for (i = 0; i < N; i++) { var p = pts[i], q = pts[i + 1], c = [q[0], q[1], q[2], color]; t.push([p[0], base, p[2], color], [q[0], base, q[2], color], c, [p[0], base, p[2], color], c, [p[0], p[1], p[2], color]); }
      }
      ridge(L.far, -0.08, 0.17, 13, 1); ridge(L.mid, -0.048, 0.098, 17, 2); ridge(L.near, -0.022, 0.058, 23, 3);
      return GL.paint(t);
    }

    function reset() { puffs = []; debris = []; waves = []; cam = null; shake = 0; }
    function rebake(t) {
      if (t.mesh) R.free(t.mesh);
      var list = t.trees.map(function (tr) { return { mesh: MODELS.thing(tr.kind), at: M.pose(tr.x, tr.y, tr.z, tr.turn, 0, 0, tr.size) }; });
      t.mesh = list.length ? GL.bake(list) : null; t.dirty = false;
    }

    // ---------- Dust and bits ----------

    function puff(x, y, z, r, color, a, vx, vy, vz, life) { if (puffs.length < 200) puffs.push({ x: x, y: y, z: z, r: r, r0: r, color: color, a0: a, a: a, vx: vx, vy: vy, vz: vz, age: 0, life: life }); }
    function burst(x, y, z, n, color, r, speed, life) { for (var i = 0; i < n; i++) puff(x + (Math.random() - 0.5) * 3, y + Math.random(), z + (Math.random() - 0.5) * 3, r * (0.6 + Math.random() * 0.8), color, 0.8, (Math.random() - 0.5) * speed, Math.random() * speed * 0.35, (Math.random() - 0.5) * speed, life * (0.7 + Math.random() * 0.6)); }
    function chunks(x, y, z, n, color, speed) { for (var i = 0; i < n && debris.length < 70; i++) debris.push({ x: x, y: y + 1, z: z, vx: (Math.random() - 0.5) * speed, vy: 5 + Math.random() * speed * 0.6, vz: (Math.random() - 0.5) * speed, spin: Math.random() * 10, turn: 0, age: 0, mesh: color }); }
    var bits = {};
    function bit(color) { return bits[color] || (bits[color] = color === 'wheel' ? wheel(0, 0, 0, 0.52, 0.4) : box(-0.3, 0.3, -0.1, 0.1, -0.45, 0.45, color)); }
    function event(s, e) {
      if (e.type === 'wreck') { burst(e.x, e.y, e.z, e.kind === 'bus' ? 14 : 7, L.dust, 1.4, 8, 1.1); burst(e.x, e.y + 1, e.z, 4, '#E8622C', 0.8, 6, 0.35); chunks(e.x, e.y, e.z, 3, 'wheel', 14); chunks(e.x, e.y, e.z, 4, SXS[Math.abs(Math.round(e.x)) % SXS.length], 16); shake = Math.min(1, shake + 0.2); }
      else if (e.type === 'crash') { burst(e.x, e.y + 1, e.z, 22, L.dust, 2.6, 18, 1.2); burst(e.x, e.y + 1, e.z, 10, '#E8622C', 1.4, 14, 0.4); chunks(e.x, e.y, e.z, 10, PALE, 20); shake = 1.3; }
      else if (e.type === 'slam') { burst(e.x, e.y, e.z, 24, '#F0A03C', 2.2, 26, 0.5); burst(e.x, e.y, e.z, 24, L.dust, 3, 22, 1.3); waves.push({ x: e.x, z: e.z, age: 0 }); shake = 1.3; }
      else if (e.type === 'clip') { burst(e.x, e.y + 1, e.z, 8, L.dust, 1.3, 9, 0.7); shake = Math.min(1, shake + 0.4); }
      else if (e.type === 'loose') burst(e.x, e.y, e.z, 10, L.dust, 1.6, 9, 0.9);
      else if (e.type === 'scrape') { if (Math.random() < 0.25) burst(e.x, e.y + 0.5, e.z, 2, L.dust, 0.9, 6, 0.5); }
      else if (e.type === 'out' || e.type === 'fall') { burst(e.x, e.y, e.z, 14, L.dust, 2, 12, 1); chunks(e.x, e.y, e.z, 5, L.steep, 16); }
      else if (e.type === 'again') { cam = null; puffs = []; debris = []; }
      else if (e.type === 'boom') { burst(e.x, e.y, e.z, 26, '#F0A03C', 2.6, 26, 0.6); burst(e.x, e.y, e.z, 30, '#E8622C', 2, 34, 0.5); burst(e.x, e.y, e.z, 30, L.dust, 3.4, 20, 1.6); burst(e.x, e.y + 3, e.z, 7, '#3C3A36', 2, 12, 1.4); chunks(e.x, e.y, e.z, 18, '#17150F', 34); waves.push({ x: e.x, z: e.z, age: 0 }); shake = 1.6; }
      else if (e.type === 'blast') { if (e.big) { burst(e.x, e.y + 2, e.z, 24, '#F0A03C', 3, 24, 0.7); chunks(e.x, e.y, e.z, 8, '#A3352A', 24); } burst(e.x, e.y + 1, e.z, 16, '#F0A03C', 2, 18, 0.55); burst(e.x, e.y + 1, e.z, 5, '#3C3A36', 1.6, 10, 1.1); shake = Math.min(1.3, shake + 0.6); }
      else if (e.type === 'clack') { if (e.hard > 9) burst(e.x, e.y + 0.5, e.z, 3, L.dust, 1, 7, 0.7); }
    }
    function tick(s, dt, calm) {
      if (!g) return; var p = s.ball;
      if (s.phase === 'roll' && !p.crashed && Math.random() < dt * 24) puff(p.x + (Math.random() - 0.5) * 3, p.y + 0.4, p.z + 3.5, 0.8 + Math.random(), L.dust, 0.5, (Math.random() - 0.5) * 3, 1 + Math.random() * 2, 2, 0.6);
      if (s.meter >= s.need && p.crashed && !s.over && Math.random() < dt * 22) puff(p.x + (Math.random() - 0.5) * 5, p.y + Math.random() * 3, p.z + (Math.random() - 0.5) * 5, 0.8, Math.random() < 0.5 ? '#E8622C' : '#F0A03C', 0.8, 0, 4, 0, 0.45);
      s.cars.forEach(function (c) { if (c.state === 'wreck' && Math.random() < dt * (c.age < 1.5 ? 4 : c.i % 4 ? 0 : 0.6)) puff(c.x, c.y + 1.5, c.z, 0.7, c.age < 1.5 ? L.dust : '#4A4C4E', 0.55, (Math.random() - 0.5), 2.4, (Math.random() - 0.5), 1.6); });
      debris = debris.filter(function (d) { d.age += dt; d.vy -= 18 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; var floor = road(d.z) + 0.2; if (d.y < floor) { d.y = floor; d.vy *= -0.3; d.vx *= 0.7; d.vz *= 0.7; d.spin *= 0.6; } d.turn += d.spin * dt; return d.age < 3; });
      puffs = puffs.filter(function (q) { q.age += dt; var k = q.age / q.life; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.r = q.r0 * (1 + k * 1.8); q.a = q.a0 * (1 - k); return k < 1; });
      waves = waves.filter(function (w) { w.age += dt; return w.age < 0.5; });
      shake = calm ? 0 : Math.max(0, shake - dt * 2.2);
    }

    // ---------- Posing ----------

    // A pose that turns about a point `up` above the wheels, so a tumbling thing spins about its middle
    function tumble(x, y, z, yaw, pitch, roll, size, up) { var m = M.pose(x, y + up, z, yaw, pitch, roll, size); m[12] -= m[4] * up / size; m[13] -= m[5] * up / size; m[14] -= m[6] * up / size; return m; }
    function pose(o, size) {
      if (o.state === 'drive' || o.state === 'aim' || o.state === 'sit') return M.pose(o.x, o.y + 0.25, o.z, o.h, Math.atan((road(o.z - 2) - road(o.z + 2)) / 4 * Math.cos(o.h)), 0, size);
      return tumble(o.x, o.y + 0.25, o.z, o.h, o.pitch, o.roll, size, o.kind === 'bus' ? 2 : 1.4);
    }
    // The three trucks are the convoy's own, sized to the rules
    function ride(things, name, at0) {
      var t = MODELS.truck(name);
      if (!lift[name]) { var v = t.body.v, a = Infinity, b = -Infinity; for (var i = 2; i < v.length; i += 3) { a = Math.min(a, v[i]); b = Math.max(b, v[i]); } lift[name] = SIM.TRUCK.len / (b - a); }
      var at = at0(lift[name]); things.push({ mesh: t.body, at: at }); t.wheels.forEach(function (p) { things.push({ mesh: t.wheel, at: M.mul(at, M.pose(p[0], p[1], p[2], 0, 0, 0)) }); });
    }

    // ---------- The eye ----------

    // Behind your truck while you're driving it. Once you've crashed, up and back to watch it all come apart
    function look(s, o) {
      var p = s.ball, tall = o.h > o.w, fov = tall ? 1.05 : 0.8, fit = Math.max(1, 0.9 / Math.sqrt(o.w / o.h)), want, to, dt = o.dt || 0.016;
      if (o.watch) { var J = SIM.JUNCTIONS[0], y = road(J); want = [28, y + 46 * fit, J + 62 * fit]; to = [0, y, J - 4]; }
      else if (s.phase === 'lost') { want = cam && cam.eye; to = [p.x, p.y, p.z]; }
      if (!want && p.crashed) { var z = p.z - 8; want = [p.x * 0.5, road(z) + 40 * fit, z + 42 * fit]; to = [p.x * 0.8, road(z), z - 4]; }
      else if (!want) {
        var ex = p.x * 0.65 + SIM.middle(g, p.z + 20) * 0.35;
        want = [ex, road(p.z) + 13 * fit, p.z + 23 * fit]; to = [p.x * 0.6 + (SIM.middle(g, p.z - 30) + g.half / 2) * 0.4, road(p.z - 22), p.z - 22];
      }
      if (!cam) cam = { eye: want.slice(), at: to.slice() };
      var ke = 1 - Math.exp(-dt * (s.phase === 'roll' && !p.crashed ? 14 : 2.6));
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
      var p = s.ball, v = look(s, o); R.flat(sky, v.turn);
      var floor = [], things = [];
      ground.forEach(function (t) { if (t.always || shows(v, t.x, road(t.z), t.z, 120)) floor.push(t); });
      R.solid(floor, v);
      Object.keys(tiles).forEach(function (k) { var t = tiles[k]; if (t.dirty) rebake(t); if (t.mesh && shows(v, t.x, road(t.z), t.z, 110)) things.push({ mesh: t.mesh }); });
      s.cars.forEach(function (c) {
        if (c.state === 'gone' || !shows(v, c.x, c.y, c.z, 10)) return;
        var broke = c.state === 'wreck' || c.state === 'fallen';
        if (c.kind === 'bus') things.push({ mesh: model('bus', c.i % 2 ? '#E0A23A' : '#2F7F86', broke), at: pose(c, 1) });
        else things.push({ mesh: model(c.kind, SXS[c.paint], broke), at: pose(c, 1.9) });
      });
      s.props.forEach(function (q) {
        if (q.state === 'gone') return;
        if (q.type === 'drum') things.push({ mesh: drumMesh, at: M.pose(q.x, q.y, q.z, 0.4, 0, 0, 1.25) });
        else things.push({ mesh: rockMesh, at: M.pose(q.x, q.y + SIM.ROCK.r * 0.8, q.z, q.x * 0.3, q.z * 0.4, 0) });
      });
      if (!o.watch) ride(things, p.kind, function (size) { return pose(p, size); });
      (o.ghosts || []).forEach(function (q) { things.push({ mesh: model('two', q.color, false), at: M.pose(q.x, q.y + 0.4, q.z, 0, 0, 0, 1.7) }); });
      debris.forEach(function (d) { things.push({ mesh: bit(d.mesh), at: M.pose(d.x, d.y, d.z, d.turn, d.turn * 1.3, d.turn * 0.7, 1.4) }); });
      var flat = [];
      function lie(m, x, z, r, yaw, up) { flat.push({ mesh: m, at: M.pose(x, road(z) + up, z, yaw, Math.atan((road(z - 4) - road(z + 4)) / 8), 0, r || 1) }); }
      // How far a bang would reach, and the way you're about to go
      if (p.crashed && s.meter >= s.need && !s.over) lie(ringMesh, p.x, p.z, SIM.BOOM.reach, 0, 0.8);
      waves.forEach(function (w) { lie(waveMesh, w.x, w.z, 4 + w.age * 70, 0, 1.4); });
      if (s.phase === 'aim' && !o.watch) lie(arrowMesh, p.x, p.z - 5, 0, 0, 1);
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
