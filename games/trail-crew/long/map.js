// The trail networks. North is up, and x and y are in units of about a truck's width.
// Every trail winds between two points, and something blocks each one. All of it comes from the lists below and a fixed
// seed, so everyone has the same maps. After changing it, run node tests/map.js, which checks nothing overlaps.
(function (root) {
  'use strict';
  var WIDE = 1.2; // How far a truck can stray from the middle of a trail.

  // Four maps, played in order. Camp and the gate sit in the same place on each. `at` is name: x, distance north of camp.
  // `trails` are from, to, and how far each swings (3 if missing). Blockages come every `gap` along, closer near camp.
  // `size` is how many pieces are in the smallest and largest, and `tier` picks the cargo. `red` and `snow` are how far
  // north the red rock and the snow start. Pay is in dollars, and what each perk does is in changed() in sim.js.
  var ALL = -1000, NONE = 100000;
  var MAPS = [
    { name: 'Pine Basin', tier: 0, red: NONE, snow: NONE, gap: [7.5, 11], size: [10, 18], seed: 20,
      at: { gate: [0, 9], a1: [-24, 21], a2: [-3, 30], a3: [23, 20], b1: [-42, 38], b2: [-19, 46], b3: [5, 52], b4: [27, 41], b5: [48, 32], c1: [-33, 65], c2: [-8, 73], c3: [19, 72], c4: [45, 62], p1: [-50, 17], p2: [68, 50] },
      trails: [['gate', 'a2', 2.2], ['gate', 'a1'], ['gate', 'a3'], ['a1', 'a2'], ['a1', 'b1'], ['a1', 'b2'], ['a2', 'b2'], ['a2', 'b3'], ['a3', 'b4'], ['a3', 'b5'], ['a1', 'p1'], ['b1', 'c1'], ['b2', 'c1'], ['b2', 'c2'], ['b3', 'c2'], ['b3', 'b4'], ['b3', 'c3'], ['b4', 'c4'], ['b5', 'p2'], ['c1', 'c2'], ['c3', 'c4']],
      landings: [['b3', 'Pine Landing']],
      photos: [{ at: 'p1', id: 'elk', name: 'Elk Meadow', pay: 60, perk: 'Campers pay 10% more' }, { at: 'p2', id: 'cabin', name: 'Miner’s Cabin', pay: 120, perk: 'Room for 3 more on your truck' }] },
    { name: 'Red Canyon', tier: 1, red: ALL, snow: NONE, gap: [9, 13], size: [10, 22], seed: 31,
      at: { gate: [0, 9], a1: [-28, 18], a2: [0, 32], a3: [28, 20], b1: [-54, 32], b2: [-28, 45], b3: [15, 54], b4: [42, 42], b5: [66, 26], c1: [-62, 58], c2: [-37, 70], c3: [-9, 67], c4: [36, 70], c5: [64, 60], d1: [-52, 90], d2: [-22, 94], d3: [9, 91], d4: [42, 97], p3: [-86, 74], p5: [66, 90] },
      trails: [['gate', 'a2', 2.2], ['gate', 'a1'], ['gate', 'a3'], ['a1', 'a2'], ['a1', 'b1'], ['a1', 'b2'], ['a2', 'b2'], ['a2', 'b3'], ['a3', 'b4'], ['a3', 'b5'], ['b1', 'c1'], ['b2', 'c2'], ['b2', 'c3'], ['b3', 'c3'], ['b3', 'c4'], ['b4', 'c4'], ['b4', 'c5'], ['b5', 'c5'], ['c1', 'p3'], ['c1', 'd1'], ['c2', 'd1'], ['c2', 'd2'], ['c3', 'd2'], ['c3', 'd3'], ['c4', 'd3'], ['c4', 'd4'], ['c5', 'p5']],
      landings: [['b3', 'Red Landing'], ['c2', 'Mesa Landing']],
      photos: [{ at: 'p3', id: 'arch', name: 'Red Arch', pay: 900, perk: 'Gas goes 15% further' }, { at: 'p5', id: 'balance', name: 'Balanced Rock', pay: 1200, perk: 'Campers pay 10% more' }] },
    { name: 'Frost Range', tier: 2, red: ALL, snow: ALL, gap: [11, 15], size: [14, 30], seed: 47,
      at: { gate: [0, 9], a1: [-20, 24], a2: [17, 26], b1: [-40, 42], b2: [-5, 47], b3: [33, 48], c1: [-54, 67], c2: [-26, 69], c3: [6, 72], c4: [42, 75], d1: [-43, 94], d2: [-13, 96], d3: [18, 98], d4: [52, 101], e1: [-56, 121], e2: [-28, 121], e3: [2, 124], e4: [35, 125], f1: [-13, 149], f2: [21, 150], p7: [-78, 90], p6: [68, 128] },
      trails: [['gate', 'a1'], ['gate', 'a2'], ['a1', 'b1'], ['a1', 'b2'], ['a2', 'b2'], ['a2', 'b3'], ['b1', 'c1'], ['b1', 'c2'], ['b2', 'c2'], ['b2', 'c3'], ['b3', 'c3'], ['b3', 'c4'], ['c1', 'p7'], ['c1', 'd1'], ['c2', 'd1'], ['c2', 'd2'], ['c3', 'd2'], ['c3', 'd3'], ['c4', 'd3'], ['c4', 'd4'], ['d1', 'e1'], ['d1', 'e2'], ['d2', 'e2'], ['d2', 'e3'], ['d3', 'e3'], ['d3', 'e4'], ['d4', 'e4'], ['d4', 'p6'], ['e2', 'f1'], ['e3', 'f1'], ['e3', 'f2'], ['e4', 'f2']],
      landings: [['c3', 'Snow Landing'], ['e3', 'Ridge Landing']],
      photos: [{ at: 'p7', id: 'lake', name: 'Frozen Lake', pay: 6000, perk: '60 more free gas each fill' }, { at: 'p6', id: 'spring', name: 'Hot Spring', pay: 8000, perk: 'You drive 10% faster' }] },
    { name: 'The Great Divide', tier: 3, red: 66, snow: 122, gap: [10, 14], size: [18, 40], seed: 20,
      at: { gate: [0, 9], a1: [-30, 24], a2: [-5, 32], a3: [25, 23], a4: [50, 34], b1: [-52, 47], b2: [-26, 52], b3: [4, 57], b4: [31, 54], b5: [60, 60], d1: [-60, 76], d2: [-34, 80], d3: [-8, 82], d4: [18, 82], d5: [45, 82], d6: [72, 88], e1: [-49, 105], e2: [-21, 107], e3: [5, 109], e4: [32, 108], e5: [59, 113], f1: [-37, 133], f2: [-10, 135], f3: [18, 134], f4: [47, 139], g1: [-23, 160], g2: [5, 161], g3: [33, 163], p4: [96, 104], p8: [8, 188] },
      trails: [['gate', 'a2', 2.2], ['gate', 'a1'], ['gate', 'a3'], ['a1', 'a2'], ['a1', 'b1'], ['a1', 'b2'], ['a2', 'b2'], ['a2', 'b3'], ['a3', 'b3'], ['a3', 'a4'], ['a3', 'b4'], ['a4', 'b5'], ['b1', 'b2'], ['b1', 'd1'], ['b2', 'd2'], ['b2', 'd3'], ['b3', 'd3'], ['b3', 'd4'], ['b4', 'd4'], ['b4', 'd5'], ['b5', 'd5'], ['b5', 'd6'], ['d6', 'p4'], ['d1', 'e1'], ['d1', 'd2'], ['d2', 'e2'], ['d3', 'e2'], ['d3', 'e3'], ['d4', 'e3'], ['d4', 'd5'], ['d5', 'e4'], ['d6', 'e5'], ['e1', 'f1'], ['e1', 'e2'], ['e2', 'f1'], ['e2', 'f2'], ['e3', 'f2'], ['e3', 'e4'], ['e4', 'f3'], ['e4', 'e5'], ['e5', 'f4'], ['f1', 'g1'], ['f2', 'g1'], ['f2', 'f3'], ['f3', 'g2'], ['f3', 'f4'], ['f4', 'g3'], ['g1', 'g2'], ['g2', 'g3'], ['g2', 'p8']],
      landings: [['b3', 'Valley Landing'], ['d5', 'Canyon Landing'], ['e2', 'Mesa Landing'], ['f3', 'Glacier Landing']],
      photos: [{ at: 'p4', id: 'falls', name: 'Hidden Falls', pay: 40000, perk: 'You break things 20% faster' }, { at: 'p8', id: 'summit', name: 'The Summit', pay: 90000, perk: 'Campers pay 25% more' }] }
  ];
  // Camp is a long clearing south of the gate. Each spot is somewhere to park.
  var CAMP = { x: 0, y0: -5, y1: 8.6, r: 4.6 };
  var SPOTS = {
    yard: [-2.5, -4.2], pump: [2.5, -4.2], splitter: [-2.5, 0.6], stand: [2.5, 0.6], crusher: [-2.5, 5.4], garage: [2.5, 5.4], shop: [-2.5, 10.2], bunk: [2.5, 10.2]
  };

  function dice(seed) { return function () { seed = (seed + 0x6D2B79F5) | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  function build(D, id) {
    var POINTS = D.at, TRAILS = D.trails, LANDINGS = D.landings, PHOTOS = D.photos, RED = D.red, SNOW = D.snow;
    var roll = dice(D.seed), names = Object.keys(POINTS), nodes = names.map(function (n) { return { name: n, x: POINTS[n][0], y: -POINTS[n][1], ends: [] }; });
    var edges = TRAILS.map(function (t, i) {
      var a = nodes[names.indexOf(t[0])], b = nodes[names.indexOf(t[1])], dx = b.x - a.x, dy = b.y - a.y, far = Math.hypot(dx, dy), n = Math.max(2, Math.round(far / 9)), side = roll() < 0.5 ? 1 : -1, swing = t[2] || 3, knots = [[a.x, a.y]];
      for (var k = 1; k <= n; k++) {
        var f = k / (n + 1), off = side * swing * (0.55 + roll() * 0.6); side = -side;
        knots.push([a.x + dx * f - dy / far * off, a.y + dy * f + dx / far * off]);
      }
      knots.push([b.x, b.y]);
      var pts = [[a.x, a.y]], at = [0], total = 0;
      for (k = 0; k < knots.length - 1; k++) {
        var p0 = knots[Math.max(0, k - 1)], p1 = knots[k], p2 = knots[k + 1], p3 = knots[Math.min(knots.length - 1, k + 2)], bits = Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 0.9);
        for (var j = 1; j <= bits; j++) {
          var u = j / bits, spot = [0, 1].map(function (c) { return 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * u + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * u * u + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * u * u * u); }), last = pts[pts.length - 1];
          total += Math.hypot(spot[0] - last[0], spot[1] - last[1]); pts.push(spot); at.push(total);
        }
      }
      var e = { id: i, a: nodes.indexOf(a), b: nodes.indexOf(b), pts: pts, at: at, len: total };
      a.ends.push(i); b.ends.push(i);
      return e;
    });
    // Where s along an edge is, and which way it runs there.
    function along(e, s) {
      e = edges[e]; s = Math.max(0, Math.min(e.len, s));
      var lo = 0, hi = e.at.length - 1;
      while (hi - lo > 1) { var m = lo + hi >> 1; if (e.at[m] <= s) lo = m; else hi = m; }
      var p = e.pts[lo], q = e.pts[hi], l = e.at[hi] - e.at[lo] || 1, f = (s - e.at[lo]) / l;
      return { x: p[0] + (q[0] - p[0]) * f, y: p[1] + (q[1] - p[1]) * f, dx: (q[0] - p[0]) / l, dy: (q[1] - p[1]) / l };
    }
    function grade(y) { return -y > SNOW ? 2 : -y > RED ? 1 : 0; }

    // Short lists of nearby pieces of trail, so finding the closest is quick.
    var CELL = 4, REACH = 5, grid = {};
    edges.forEach(function (e) {
      for (var i = 0; i < e.pts.length - 1; i++) {
        var p = e.pts[i], q = e.pts[i + 1];
        for (var gx = Math.floor((Math.min(p[0], q[0]) - REACH) / CELL); gx <= Math.floor((Math.max(p[0], q[0]) + REACH) / CELL); gx++)
          for (var gy = Math.floor((Math.min(p[1], q[1]) - REACH) / CELL); gy <= Math.floor((Math.max(p[1], q[1]) + REACH) / CELL); gy++) (grid[gx + ',' + gy] = grid[gx + ',' + gy] || []).push([e.id, i]);
      }
    });
    function nearest(x, y, not) {
      var list = grid[Math.floor(x / CELL) + ',' + Math.floor(y / CELL)], best = null, bd = 1e9;
      if (list) for (var n = 0; n < list.length; n++) {
        if (list[n][0] === not) continue;
        var e = edges[list[n][0]], i = list[n][1], p = e.pts[i], q = e.pts[i + 1], dx = q[0] - p[0], dy = q[1] - p[1], f = Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy))), px = p[0] + dx * f, py = p[1] + dy * f, d = (x - px) * (x - px) + (y - py) * (y - py);
        if (d < bd) { bd = d; best = { e: e.id, s: e.at[i] + (e.at[i + 1] - e.at[i]) * f, x: px, y: py }; }
      }
      if (best) best.d = Math.sqrt(bd);
      return best;
    }

    var discs = [];
    var landings = LANDINGS.map(function (l) { var n = nodes[names.indexOf(l[0])]; discs.push([n.x, n.y, 3]); return { node: names.indexOf(l[0]), name: l[1], x: n.x, y: n.y }; });
    var photos = PHOTOS.map(function (p) { var n = nodes[names.indexOf(p.at)]; discs.push([n.x, n.y, 2.2]); return Object.assign({}, p, { x: n.x, y: n.y }); });
    function inCamp(x, y) { return Math.hypot(x - CAMP.x, y - Math.max(CAMP.y0, Math.min(CAMP.y1, y))) <= CAMP.r; }
    // Keeps a truck on the trails and clearings. Returns the closest place it can be.
    function keep(x, y) {
      if (inCamp(x, y)) return [x, y];
      var n = nearest(x, y);
      if (n && n.d <= WIDE) return [x, y];
      for (var i = 0; i < discs.length; i++) if (Math.hypot(x - discs[i][0], y - discs[i][1]) <= discs[i][2]) return [x, y];
      var best = null, bd = 1e9;
      function offer(cx, cy, r) { var d = Math.hypot(x - cx, y - cy) || 1e-6, gap = d - r; if (gap < bd) { bd = gap; r *= 0.9999; best = [cx + (x - cx) / d * r, cy + (y - cy) / d * r]; } }
      if (n) offer(n.x, n.y, WIDE);
      offer(CAMP.x, Math.max(CAMP.y0, Math.min(CAMP.y1, y)), CAMP.r);
      for (i = 0; i < discs.length; i++) offer(discs[i][0], discs[i][1], discs[i][2]);
      return best;
    }

    // What blocks the trails. They're packed closest around camp, and get bigger and tougher further out.
    var blocks = [], falls = [], far = Math.max.apply(null, nodes.map(function (n) { return -n.y; }));
    // The first thing anyone meets on a map is a small fallen tree.
    var one = along(0, 10);
    blocks.push({ e: 0, s: 10, x: one.x, y: one.y, dx: one.dx, dy: one.dy, kind: D.tier * 2, n: Math.round(D.size[0] * 0.75), hard: 1 });
    edges.forEach(function (e) {
      var mid = along(e.id, e.len / 2), out = Math.min(1, -mid.y / far), gap = D.gap[0] + (D.gap[1] - D.gap[0]) * out, start = e.id === 0 ? 14 : e.a === 0 ? 10 : 6, room = e.len - start - 6, many = Math.max(1, Math.round(room / gap)), i, s;
      for (i = 0; i < many; i++) {
        s = many === 1 ? start + room * (0.35 + roll() * 0.3) : start + room * (i + 0.4 + roll() * 0.2) / many;
        // Slide along to where it can't be driven around and isn't touching another.
        for (var t = 0; t < 40; t++) { var at = s + (t % 2 ? 1 : -1) * Math.ceil(t / 2) * 0.35, q = along(e.id, at), o = nearest(q.x, q.y, e.id); if (at > 5 && at < e.len - 5 && !(o && o.d < 4.4) && !blocks.some(function (b) { return Math.hypot(b.x - q.x, b.y - q.y) < 5.4; })) { s = at; break; } }
        if (t === 40) continue;
        var p = along(e.id, s), f = Math.min(1, -p.y / far), n = Math.round(D.size[0] + (D.size[1] - D.size[0]) * f * (0.6 + roll() * 0.4));
        blocks.push({ e: e.id, s: s, x: p.x, y: p.y, dx: p.dx, dy: p.dy, kind: D.tier * 2 + (roll() < 0.52 ? 0 : 1), n: n, hard: 1 + f });
      }
      // Somewhere the wind can drop branches and rocks later on.
      s = e.len * (0.2 + roll() * 0.6); p = along(e.id, s);
      falls.push({ e: e.id, s: s, x: p.x - p.dy * 0.8, y: p.y + p.dx * 0.8, grade: D.tier });
    });
    return { id: id, name: D.name, tier: D.tier, nodes: nodes, edges: edges, blocks: blocks, falls: falls, landings: landings, photos: photos, camp: CAMP, spots: SPOTS, wide: WIDE, red: RED, snow: SNOW, along: along, nearest: nearest, keep: keep, inCamp: inCamp, grade: grade, dice: dice };
  }
  // CREW_MAP is whichever map is being played. use() switches it, and everything else reads it as it goes.
  var built = [], now = {};
  now.campMap = {}; MAPS.forEach(function (d, i) { d.photos.forEach(function (p) { now.campMap[p.id] = i; }); });
  now.names = MAPS.map(function (d) { return d.name; }); now.pictures = MAPS.reduce(function (n, d) { return n + d.photos.length; }, 0);
  now.use = function (i) { if (now.id === i) return; built[i] = built[i] || build(MAPS[i], i); Object.assign(now, built[i]); };
  now.use(0); root.CREW_MAP = now;
  if (typeof module !== 'undefined') module.exports = root.CREW_MAP;
})(typeof window === 'undefined' ? globalThis : window);
