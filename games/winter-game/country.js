// A new mountain from a number: ten No Way Back roads round a camp, joined up, with a gorge across the way home.
//   WINTER_LAND.make(number, say)   a promise of the land. say(words, share) hears how far along it is
// The rules ask it for heights and snow, in numbers that come out the same on every device. The graphics chip makes its own copy to draw from (see shaders.js).
window.WINTER_LAND = (function () {
  'use strict';
  var HALF = 2700, NODE = 2, CELL = 24, BIN = 64, REST = function () { return new Promise(function (r) { setTimeout(r, 0); }); };
  var KINDS = { valley: ['cottonwood', 'argument', 'headsup'], woods: ['rubicon', 'rubicon-trail', 'slate-trail'], water: ['slate', 'medano', 'medano-trail'], lake: ['mirror', 'dontstop'], mine: ['canary', 'mydust', 'loosechange'], fire: ['cinder', 'devils', 'crater'], canyon: ['longcanyon', 'longcanyon-trail', 'blackcanyon', 'elephant', 'elephant-trail'], high: ['imogene', 'imogene-trail', 'engineer', 'engineer-trail', 'ophir', 'ophir-trail'], snowy: ['blackbear', 'blackbear-trail', 'redcone', 'redcone-trail', 'hagerman', 'hagerman-trail', 'breakup', 'secondgear'], slide: ['heavylid', 'shovel', 'seeyou', 'gravity'] };
  // What grows and what the ground is by each kind of road, in No Way Back's colors. woods: how thick the trees are. trees: shares of each
  var LOOKS = {
    valley: { a: '#B7A24F', b: '#C9AC55', steep: '#A9672F', road: '#D99B45', woods: 0.55, trees: { aspen: 0.7, pine: 0.3 } },
    woods: { a: '#7F9058', b: '#73844F', steep: '#5A4630', road: '#B98A5A', woods: 1, trees: { pine: 0.55, slim: 0.35, oak: 0.1 } },
    water: { a: '#B9AE6A', b: '#D9B87C', steep: '#C99C52', road: '#F1DDAE', woods: 0.4, trees: { aspen: 0.55, oak: 0.45 } },
    lake: { a: '#8F9A5C', b: '#9FA768', steep: '#857A6B', road: '#D9A550', woods: 0.75, trees: { pine: 0.5, slim: 0.4, aspen: 0.1 } },
    mine: { a: '#C39A68', b: '#B88C5A', steep: '#8A5C3C', road: '#E3C08E', woods: 0.3, trees: { pine: 0.6, snag: 0.4 } },
    fire: { a: '#6F6660', b: '#5C5556', steep: '#6E3A2E', road: '#C79F78', woods: 0.3, trees: { snag: 0.85, pine: 0.15 } },
    canyon: { a: '#D98E5F', b: '#CF8152', steep: '#B2633C', road: '#F2CFA2', woods: 0.22, trees: { oak: 0.5, pine: 0.5 } },
    high: { a: '#A8A27E', b: '#B5AE8C', steep: '#857C70', road: '#DDB06A', woods: 0.35, trees: { pine: 0.8, slim: 0.2 } },
    snowy: { a: '#8F9A5C', b: '#7E8B56', steep: '#857A6B', road: '#D9A550', woods: 0.95, trees: { pine: 0.45, slim: 0.55 } },
    slide: { a: '#A1998B', b: '#ADA596', steep: '#766D64', road: '#DCC79F', woods: 0.4, trees: { pine: 0.7, snag: 0.3 } }
  };
  var SORTS = ['pine', 'slim', 'aspen', 'oak', 'snag', 'boulder', 'stake']; // in the order the graphics chip keeps them
  var TRUNK = { pine: 0.28, slim: 0.3, aspen: 0.2, oak: 0.36, snag: 0.26, boulder: 1.35, stake: 0 };

  function dice(seed) { return function () { seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function hash(i, j) { var h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ease(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function rgb(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }

  // ---- The ten roads ----
  var built = {};
  function line(id) {
    if (built[id]) return built[id];
    var stage = window.HOT_STAGES.filter(function (s) { return s.id === id; })[0], r = window.CONVOY_ROAD.build(stage), a = Math.round(r.start / 2), b = Math.round((r.finish + 20) / 2), i;
    var o = { id: id, name: stage.name, x: [], y: [], z: [], w: [], on: [], p: [] };
    for (i = a; i <= b; i++) { o.x.push(r.x[i] - r.x[a]); o.z.push(r.z[i] - r.z[a]); o.y.push(r.y[i] - r.y[a]); o.w.push(r.w[i]); o.on.push(r.on[i]); }
    for (i = 0; i < o.x.length; i += 24) o.p.push([o.x[i], o.z[i], o.y[i]]);
    return (built[id] = o);
  }

  // Turns, moves and flips the ten until none crosses another at a different height. The first try that works is kept
  async function plan(seed, say) {
    var most = 9000, rnd = dice(seed * 7919 + 13), i, j, k, q;
    var ids = Object.keys(KINDS).map(function (n) { return [n, KINDS[n][Math.floor(rnd() * KINDS[n].length)]]; });
    for (i = ids.length - 1; i > 0; i--) { j = Math.floor(rnd() * (i + 1)); q = ids[i]; ids[i] = ids[j]; ids[j] = q; }
    var R = ids.map(function (x) { return line(x[1]); }), N = R.length, L = 2250, total = 0;
    var st = R.map(function (r, n) { var e = r.p[r.p.length - 1], a = n / N * 6.28318; return { a: a, R: 260, flip: 1, rot: a - Math.atan2(e[1], e[0]) }; });
    function pts(n, s) { var px = Math.cos(s.a) * s.R, pz = Math.sin(s.a) * s.R, c = Math.cos(s.rot), d = Math.sin(s.rot); return R[n].p.map(function (p) { var X = p[0] * s.flip; return [X * c - p[1] * d + px, X * d + p[1] * c + pz, p[2]]; }); }
    function solo(A) { var c = 0; for (var n = 0; n < A.length; n++) { var p = A[n]; c += Math.max(0, Math.abs(p[0]) - L) / 50 + Math.max(0, Math.abs(p[1]) - L) / 50; if (n > 2) { var d = Math.hypot(p[0], p[1]); if (d < 230) c += (230 - d) / 20; } } return c; }
    function pair(A, B) { var c = 0; for (var n = 0; n < A.length; n++) for (var m = 0; m < B.length; m++) { var dx = A[n][0] - B[m][0], dz = A[n][1] - B[m][1], d = dx * dx + dz * dz; if (d < 250000) { var D = Math.sqrt(d), need = 75 + Math.abs(A[n][2] - B[m][2]) * 1.7; if (D < need) c += (need - D) / 60 * (n < 2 && m < 2 ? 0.1 : 1); } } return c; }
    var P = st.map(function (s, n) { return pts(n, s); });
    function cost(n, A) { var c = solo(A); for (var m = 0; m < N; m++) if (m !== n) c += pair(A, P[m]); return c; }
    for (k = 0; k < most; k++) {
      if (k % 400 === 0) { say('Laying the roads', k / most); await REST(); }
      var T = 5 * Math.pow(0.01, k / most), u, s, e, A, a, b; i = Math.floor(rnd() * N); s = Object.assign({}, st[i]); u = rnd();
      if (u < 0.12) {
        j = (i + 1 + Math.floor(rnd() * (N - 1))) % N; a = Object.assign({}, st[i]); b = Object.assign({}, st[j]);
        var da = a.rot - a.a, db = b.rot - b.a, oi = st[i], oj = st[j], pi = P[i], pj = P[j], ca = cost(i, pi) + cost(j, pj); q = a.a; a.a = b.a; b.a = q; a.rot = a.a + da; b.rot = b.a + db;
        st[i] = a; st[j] = b; P[i] = pts(i, a); P[j] = pts(j, b); var cb = cost(i, P[i]) + cost(j, P[j]);
        if (cb > ca && rnd() > Math.exp((ca - cb) / T)) { st[i] = oi; st[j] = oj; P[i] = pi; P[j] = pj; }
        continue;
      }
      if (u < 0.45) { var d = (rnd() - 0.5) * 0.4; s.a += d; s.rot += d; } else if (u < 0.8) s.rot += (rnd() - 0.5) * 0.7;
      else if (u < 0.9) { s.flip *= -1; e = R[i].p[R[i].p.length - 1]; s.rot = s.a - Math.atan2(e[1], e[0] * s.flip); } else s.R = 200 + rnd() * 500;
      A = pts(i, s); a = cost(i, P[i]); b = cost(i, A); if (b <= a || rnd() < Math.exp((a - b) / T)) { st[i] = s; P[i] = A; }
      if (k % 300 === 299) { total = 0; for (q = 0; q < N; q++) total += cost(q, P[q]); if (total < 0.05) break; }
    }
    return { seed: seed, kinds: ids.map(function (x) { return x[0]; }), ids: ids.map(function (x) { return x[1]; }), st: st, total: total };
  }

  function tip(o, end) { var n = o.x.length, i = end ? n - 1 : 0, j = end ? n - 6 : 5, l = Math.hypot(o.x[i] - o.x[j], o.z[i] - o.z[j]); return { x: o.x[i], y: o.y[i], z: o.z[i], tx: (o.x[i] - o.x[j]) / l, tz: (o.z[i] - o.z[j]) / l }; }
  // One smooth bend from A to B, with a point every 2 m
  function join(name, A, B) {
    var d = Math.hypot(A.x - B.x, A.z - B.z) * 0.9, px = [], pz = [], M = 200, i, left = 2, o = { id: name, name: name, x: [], y: [], z: [], w: [], on: [] };
    for (i = 0; i <= M; i++) { var t = i / M, h1 = 2 * t * t * t - 3 * t * t + 1, h2 = t * t * t - 2 * t * t + t, h3 = -2 * t * t * t + 3 * t * t, h4 = t * t * t - t * t; px.push(h1 * A.x + h2 * A.tx * d + h3 * B.x + h4 * B.tx * d); pz.push(h1 * A.z + h2 * A.tz * d + h3 * B.z + h4 * B.tz * d); }
    o.x.push(px[0]); o.z.push(pz[0]);
    for (i = 1; i <= M; i++) { var x0 = px[i - 1], z0 = pz[i - 1], l = Math.hypot(px[i] - x0, pz[i] - z0), g = 0; while (l - g >= left) { g += left; o.x.push(x0 + (px[i] - x0) * g / l); o.z.push(z0 + (pz[i] - z0) * g / l); left = 2; } left -= l - g; }
    var n = o.x.length; for (i = 0; i < n; i++) { var v = i / (n - 1 || 1); o.y.push(A.y + (B.y - A.y) * v * v * (3 - 2 * v)); o.w.push(4.5); o.on.push('gravel'); }
    return o;
  }

  // ---- The land they lie in ----
  async function make(seed, say) {
    say = say || function () {};
    var pl = await plan(seed, say), i, j, n;
    var roads = pl.ids.map(function (id, m) { var r = line(id), s = pl.st[m], c = Math.cos(s.rot), q = Math.sin(s.rot), px = Math.cos(s.a) * s.R, pz = Math.sin(s.a) * s.R; return Object.assign({}, r, { kind: pl.kinds[m], x: r.x.map(function (X, k) { return X * s.flip * c - r.z[k] * q + px; }), z: r.x.map(function (X, k) { return X * s.flip * q + r.z[k] * c + pz; }) }); });
    var joins = roads.map(function (o) { var s = tip(o, 0), l = Math.hypot(s.x, s.z), t = join('to camp', { x: s.x / l * 60, y: 0, z: s.z / l * 60, tx: s.x / l, tz: s.z / l }, { x: s.x, y: s.y, z: s.z, tx: -s.tx, tz: -s.tz }); t.kind = o.kind; return t; });
    var ends = roads.map(function (o) { return tip(o, 1); });
    // The way home: the road that ends furthest out. Its river lies square across it, past everything else
    var out = ends.map(function (e, m) {
      var l = Math.hypot(e.x, e.z), u = [e.x / l, e.z / l], far = 0; roads.forEach(function (o, k) { for (var q = 0; q < o.x.length; q += k === m ? 5 : 10) far = Math.max(far, o.x[q] * u[0] + o.z[q] * u[1]); });
      return { i: m, u: u, at: far + 130, l: l };
    }).filter(function (o) { return roads[o.i].kind !== 'fire' && roads[o.i].kind !== 'lake'; }).sort(function (a, b) { return (a.at - a.l) - (b.at - b.l); })[0];
    var h = ends[out.i], go = out.at - h.x * out.u[0] - h.z * out.u[1] + 260, home = join('the way home', h, { x: h.x + out.u[0] * go, z: h.z + out.u[1] * go, y: h.y, tx: out.u[0], tz: out.u[1] }); home.kind = roads[out.i].kind;
    // The last stretch into camp, level all the way
    var yard = joins.map(function (t) { var o = { id: 'yard', name: 'camp', kind: t.kind, x: [], y: [], z: [], w: [], on: [] }, u = t.x[0] / 60, v = t.z[0] / 60; for (var r = 13; r < 60; r += 2) { o.x.push(u * r); o.z.push(v * r); o.y.push(0); o.w.push(4.5); o.on.push('gravel'); } return o; });
    var all = roads.concat(joins, [home], yard), Q0 = pl.seed * 977;

    function noise(x, y) { var i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (hash(i + Q0, j) * (1 - u) + hash(i + 1 + Q0, j) * u) * (1 - v) + (hash(i + Q0, j + 1) * (1 - u) + hash(i + 1 + Q0, j + 1) * u) * v; }
    function nz(x, y) { return (noise(x * 0.8 + y * 0.6, y * 0.8 - x * 0.6) + noise(x * 0.6 - y * 0.8 + 31.7, x * 0.8 + y * 0.6 + 11.3)) / 2; }

    // Every road point, sorted into squares so that only the near ones are looked at
    var NB = Math.ceil(HALF * 2 / BIN) + 2, lists = [], tally = 0; for (i = 0; i < NB * NB; i++) lists.push(null);
    all.forEach(function (o) { for (var k = 0; k < o.x.length; k++) { var a = Math.floor((o.x[k] + HALF) / BIN) + 1, b = Math.floor((o.z[k] + HALF) / BIN) + 1; if (a < 0 || b < 0 || a >= NB || b >= NB) continue; var m = b * NB + a; (lists[m] || (lists[m] = [])).push(o.x[k], o.z[k], o.y[k], o.w[k]); tally++; } });
    var binAt = new Uint32Array(NB * NB + 1), points = new Float32Array(tally * 4), at4 = 0;
    for (i = 0; i < NB * NB; i++) { binAt[i] = at4 / 4; if (lists[i]) { points.set(lists[i], at4); at4 += lists[i].length; } } binAt[NB * NB] = at4 / 4;

    // The big shapes, on a coarse grid: level with the nearest roads, and higher away from them
    var M = Math.ceil(HALF * 2 / CELL) + 1, base = new Float32Array(M * M), near = new Float32Array(M * M), which = new Uint8Array(M * M), paint = ['a', 'b', 'steep', 'road'].map(function () { return new Uint8Array(M * M * 4); }), Q = [];
    all.forEach(function (o) { var kind = pl.kinds.indexOf(o.kind); for (var k = 0; k < o.x.length; k += 20) Q.push(o.x[k], o.z[k], o.y[k], Math.max(0, kind)); });
    var cols = pl.kinds.map(function (k) { return ['a', 'b', 'steep', 'road'].map(function (c) { return rgb(LOOKS[k][c]); }); }), weigh = new Float64Array(10);
    for (j = 0; j < M; j++) {
      if (j % 12 === 0) { say('Raising the mountains', j / M); await REST(); }
      for (i = 0; i < M; i++) {
        var x = i * CELL - HALF, z = j * CELL - HALF, s = 0, a = 0, m = 1e12, sum = 0, top = 0; weigh.fill(0);
        for (n = 0; n < Q.length; n += 4) { var d2 = (x - Q[n]) * (x - Q[n]) + (z - Q[n + 1]) * (z - Q[n + 1]), k1 = 1 / ((d2 + 900) * (d2 + 900)); if (d2 < m) m = d2; s += k1 * Q[n + 2]; a += k1; weigh[Q[n + 3]] += k1 / (d2 + 900); }
        var D = Math.sqrt(m), rim = Math.max(0, Math.hypot(x, z) - 2000) / 700, wx = x + (nz(x / 300, z / 300) - 0.5) * 260, wz = z + (nz(x / 300 + 7, z / 300) - 0.5) * 260, ridge = 1 - Math.min(1, Math.abs(nz(wx / 400 + 3, wz / 400) * 2 - 1) * 2.2), big = nz(wx / 800, wz / 800);
        base[j * M + i] = s / a + ease((D - 70) / 420) * (60 + 150 * ridge * ridge + 90 * big) + Math.min(1.4, rim) * 230 * ease((D - 60) / 300); near[j * M + i] = D;
        for (n = 0; n < 10; n++) { sum += weigh[n]; if (weigh[n] > weigh[top]) top = n; } which[j * M + i] = top;
        for (n = 0; n < 4; n++) for (var c = 0; c < 3; c++) { var v = 0; for (var g = 0; g < 10; g++) v += weigh[g] * cols[g][n][c]; paint[n][(j * M + i) * 4 + c] = v / sum; paint[n][(j * M + i) * 4 + 3] = 255; }
      }
    }
    function at(i, j) { return base[clamp(j, 0, M - 1) * M + clamp(i, 0, M - 1)]; }
    function sp(a, b, c, d, t) { var u = 1 - t; return (u * u * u * a + (3 * t * t * t - 6 * t * t + 4) * b + (-3 * t * t * t + 3 * t * t + 3 * t + 1) * c + t * t * t * d) / 6; }
    // Which side of the river a spot is on: how far past the middle of it, more than 0 or less
    function across(x, z) { var a = x * out.u[0] + z * out.u[1], b = -x * out.u[1] + z * out.u[0]; return a - out.at - (nz(b / 260 + 50, 3) - 0.5) * 90; }
    function river(x, z) { var a = x * out.u[0] + z * out.u[1], b = -x * out.u[1] + z * out.u[0]; return Math.abs(a - out.at - (nz(b / 260 + 50, 3) - 0.5) * 90); }
    var bed = h.y - 34, EDGE = 0;
    // How high the ground is. Leaves how far past the road's edge that is in EDGE. This and `drift` below have twins in shaders.js: change both
    function rise(x, z) {
      var u = (x + HALF) / CELL, v = (z + HALF) / CELL, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, r = [0, 0, 0, 0], k;
      for (k = 0; k < 4; k++) r[k] = sp(at(i - 1, j + k - 1), at(i, j + k - 1), at(i + 1, j + k - 1), at(i + 2, j + k - 1), f);
      var H = sp(r[0], r[1], r[2], r[3], g) + (nz(x / 38, z / 38) - 0.5) * 11 + (nz(x / 13, z / 13) - 0.5) * 2.6, best = 1e9, sw = 0, sy = 0, s2 = 0, a2 = 0, bx = Math.floor((x + HALF) / BIN) + 1, bz = Math.floor((z + HALF) / BIN) + 1; EDGE = 1e9;
      for (var b = bz - 1; b <= bz + 1; b++) for (var a = bx - 1; a <= bx + 1; a++) {
        if (a < 0 || b < 0 || a >= NB || b >= NB) continue;
        for (var n = binAt[b * NB + a] * 4, e = binAt[b * NB + a + 1] * 4; n < e; n += 4) { var d = (x - points[n]) * (x - points[n]) + (z - points[n + 1]) * (z - points[n + 1]); if (d < best) { best = d; EDGE = Math.sqrt(d) - points[n + 3]; } if (d < 400) { k = 1 / ((d + 4) * (d + 4) * (d + 4)); sw += k; sy += k * points[n + 2]; } k = 1 / (d * d + 1); a2 += k; s2 += k * points[n + 2]; }
      }
      if (best < 4096) { k = 1 - ease((EDGE - 2) / 48); H = H * (1 - k) + ((sw > 0 ? sy / sw : s2 / a2) - 0.05) * k; }
      var w = river(x, z); if (w < 24) { k = 1 - ease((w - 16) / 7); H = H * (1 - k) + (Math.min(H, bed) - (H < bed + 30 ? bed + 30 - H : 0)) * k; }
      return H;
    }
    // How much of the season's snow lies here: more in hollows and on high ground, less on roads, and none on cliffs
    function drift(x, z, H, slope, edge) {
      var road = 1 - ease(edge / 5), m = 0.75 + 0.6 * nz(x / 60 + 3, z / 60) + clamp(H / 300, -0.2, 0.3); m *= 1 - ease((slope - 0.75) / 0.6); m *= 1 - road * 0.74; m += road * ease((nz(x / 45 + 9, z / 45 + 4) - 0.62) / 0.1) * 0.45;
      return clamp(m * ease((Math.hypot(x, z) - 10) / 9), 0, 2);
    }

    // The ground everyone stands on: straight between points 2 m apart, worked out when somebody first comes near
    var W = HALF * 2 / NODE, pages = new Map(), P = 32;
    function page(a, b) { var k = b * 4096 + a, p = pages.get(k); if (!p) { p = { h: new Float64Array(P * P).fill(NaN), e: new Float32Array(P * P), s: new Float32Array(P * P).fill(NaN) }; pages.set(k, p); } return p; }
    function node(i, j) { i = clamp(i, 0, W - 1); j = clamp(j, 0, W - 1); var p = page(i >> 5, j >> 5), k = (j & 31) * P + (i & 31); if (p.h[k] !== p.h[k]) { p.h[k] = rise(i * NODE - HALF, j * NODE - HALF); p.e[k] = EDGE; } return p.h[k]; }
    function lay(i, j) { i = clamp(i, 0, W - 1); j = clamp(j, 0, W - 1); var p = page(i >> 5, j >> 5), k = (j & 31) * P + (i & 31); if (p.s[k] !== p.s[k]) { var h0 = node(i, j), gx = (node(i + 1, j) - node(i - 1, j)) / (2 * NODE), gz = (node(i, j + 1) - node(i, j - 1)) / (2 * NODE); p.s[k] = drift(i * NODE - HALF, j * NODE - HALF, h0, Math.hypot(gx, gz), p.e[k]); } return p.s[k]; }
    function between(f, x, z) { var u = (x + HALF) / NODE, v = (z + HALF) / NODE, i = Math.floor(u), j = Math.floor(v); u -= i; v -= j; return (f(i, j) * (1 - u) + f(i + 1, j) * u) * (1 - v) + (f(i, j + 1) * (1 - u) + f(i + 1, j + 1) * u) * v; }
    function ground(x, z) { return between(node, x, z); }
    function share(x, z) { return between(lay, x, z); }
    function edge(x, z) { rise(x, z); return EDGE; }

    // ---- Trees, rocks, and the tall poles that show where a road is under the snow ----
    var things = SORTS.map(function () { return []; }), solid = new Map(), STEP = 8.5, NT = Math.floor(HALF * 2 / STEP);
    function put(sort, x, z, size, turn) { things[SORTS.indexOf(sort)].push(x, z, size, turn); var r = TRUNK[sort] * size; if (!r) return; var k = Math.floor((x + HALF) / 16) * 1024 + Math.floor((z + HALF) / 16), l = solid.get(k); if (!l) solid.set(k, l = []); l.push(x, z, r, sort === 'boulder' ? 1 : 0, SORTS.indexOf(sort) * 1e6 + things[SORTS.indexOf(sort)].length / 4 - 1); }
    for (j = 0; j < NT; j++) {
      if (j % 40 === 0) { say('Growing the trees', j / NT); await REST(); }
      for (i = 0; i < NT; i++) {
        var tx = (i + 0.1 + hash(i + Q0, j + 5000) * 0.8) * STEP - HALF, tz = (j + 0.1 + hash(i + Q0, j + 9000) * 0.8) * STEP - HALF, gi = clamp(Math.round((tx + HALF) / CELL), 1, M - 2), gj = clamp(Math.round((tz + HALF) / CELL), 1, M - 2), G = gj * M + gi;
        var L = LOOKS[pl.kinds[which[G]]], roll = hash(i + Q0, j + 13000), grove = ease((nz(tx / 110 + 20, tz / 110) - 0.36) / 0.22), slope = Math.hypot(base[G + 1] - base[G - 1], base[G + M] - base[G - M]) / (2 * CELL), thick = L.woods * (0.06 + 0.72 * grove) * (1 - ease((slope - 0.7) / 0.4)) * (1 - ease((base[G] - 260) / 160)), rocks = 0.012 + 0.03 * ease((slope - 0.35) / 0.4);
        if (roll > thick + rocks || Math.hypot(tx, tz) < 17 || river(tx, tz) < 34) continue;
        if (near[G] < 70) { var away = edge(tx, tz); if (away < (roll < thick ? 3.2 : 4.5)) continue; }
        var size = 0.75 + hash(i + Q0, j + 17000) * 0.75, turn = hash(i + Q0, j + 21000) * 6.283;
        if (roll > thick) { put('boulder', tx, tz, size * 0.95, turn); continue; }
        var pick = hash(i + Q0, j + 25000), sort = 'pine', q = 0; for (var name in L.trees) { q += L.trees[name]; if (pick < q) { sort = name; break; } } put(sort, tx, tz, size, turn);
      }
    }
    // Poles go in pairs, `gap` metres apart on the straights and closer where the road has turned by a third of a right angle or so. The next pair should always be in sight
    function poles(gap) {
      var out = [], least = Math.min(gap, 42); all.forEach(function (o) {
        var since = gap * 0.6, was = null; for (var k = 4; k < o.x.length - 2; k++) {
          var dx = o.x[k + 1] - o.x[k - 1], dz = o.z[k + 1] - o.z[k - 1], l = Math.hypot(dx, dz) || 1, way = Math.atan2(dz, dx); since += NODE; if (was === null) was = way; var bent = Math.abs(Math.atan2(Math.sin(way - was), Math.cos(way - was)));
          if (since < gap && !(since >= least && bent > 0.55)) continue; since = 0; was = way; var w = o.w[k] + 1;
          [-1, 1].forEach(function (sd) { var px = o.x[k] - dz / l * w * sd, pz = o.z[k] + dx / l * w * sd; if (Math.hypot(px, pz) > 11 && edge(px, pz) > 0.4 && river(px, pz) > 28) out.push(px, pz, 1, sd > 0 ? 0 : Math.PI); });
        }
      }); return new Float32Array(out);
    }
    things[SORTS.indexOf('stake')] = poles(40); // the most there can be, so there's room kept for them

    return {
      seed: seed, half: HALF, node: NODE, cell: CELL, bin: BIN, roads: roads, all: all, home: home, yard: yard, poles: poles, out: out, bed: bed, ground: ground, share: share, edge: edge, river: river, across: across, rise: rise, nz: nz,
      // What's solid within about 16 m: calls see(x, z, radius, rock) for each
      solid: function (x, z, see) { var a = Math.floor((x + HALF) / 16), b = Math.floor((z + HALF) / 16); for (var i = a - 1; i <= a + 1; i++) for (var j = b - 1; j <= b + 1; j++) { var l = solid.get(i * 1024 + j); if (l) for (var n = 0; n < l.length; n += 5) see(l[n], l[n + 1], l[n + 2], l[n + 3], l[n + 4]); } },
      // Cuts one down. It stays gone
      fell: function (id, x, z) { var l = solid.get(Math.floor((x + HALF) / 16) * 1024 + Math.floor((z + HALF) / 16)); if (l) for (var n = 0; n < l.length; n += 5) if (l[n + 4] === id) { l.splice(n, 5); break; } things[Math.floor(id / 1e6)][(id % 1e6) * 4 + 2] = 0; },
      forChip: { base: base, M: M, binAt: binAt, points: points, NB: NB, paint: paint, Q0: Q0, W: W }, things: things.map(function (l) { return new Float32Array(l); }), sorts: SORTS, clash: pl.total
    };
  }
  return { make: make, KINDS: KINDS, SORTS: SORTS, HALF: HALF, dice: dice, hash: hash, clamp: clamp, ease: ease, rgb: rgb };
})();
