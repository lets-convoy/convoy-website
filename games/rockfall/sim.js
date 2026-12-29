// The rules of Rockfall, with no drawing and no page access, so scripts can play them.
//   const s = ROCKFALL.create('ophirpass')
//   ROCKFALL.step(s, { turn: -1 to 1 to aim, aim: or the angle itself, go: true once to let go })   one step of DT seconds
// It's bowling down a mountain: you only pick the direction. There is no chance in it: the same aim always gives the same run.
// On the map x is right and -z is downhill. Distances are meters.
window.ROCKFALL = (function () {
  'use strict';

  // ---------- Tuning ----------

  // Online, others watch your roll by playing your moves through these rules on their own device, so every device has to
  // get the same numbers to the last digit. Browsers don't promise that for Math.sin, exp and the like, only for
  // arithmetic and square roots, so we make our own from those
  var PI = Math.PI, LN2 = Math.LN2;
  function sin(x) {
    x -= Math.round(x / (2 * PI)) * 2 * PI;
    if (x > PI / 2) x = PI - x; else if (x < -PI / 2) x = -PI - x;
    var q = x * x;
    return x * (1 - q / 6 * (1 - q / 20 * (1 - q / 42 * (1 - q / 72 * (1 - q / 110 * (1 - q / 156))))));
  }
  function cos(x) { return sin(x + PI / 2); }
  function exp(x) {
    var k = Math.round(x / LN2), r = x - k * LN2, y = 1, i;
    for (i = 9; i > 0; i--) y = 1 + y * r / i;
    for (i = 0; i < k; i++) y *= 2;
    for (i = 0; i > k; i--) y /= 2;
    return y;
  }
  function atan(x) {
    if (x < 0) return -atan(-x);
    if (x > 1) return PI / 2 - atan(1 / x);
    x = x / (1 + Math.sqrt(1 + x * x)); x = x / (1 + Math.sqrt(1 + x * x)); // A quarter of the angle, where the series is short
    var q = x * x;
    return 4 * x * (1 - q * (1 / 3 - q * (1 / 5 - q * (1 / 7 - q * (1 / 9 - q * (1 / 11 - q / 13))))));
  }
  function atan2(y, x) { return x > 0 ? atan(y / x) : x < 0 ? atan(y / x) + (y < 0 ? -PI : PI) : y > 0 ? PI / 2 : y < 0 ? -PI / 2 : 0; }
  function hypot(x, y) { return Math.sqrt(x * x + y * y); }

  var DT = 1 / 60, G = 9.8;
  // Their ovals: how much wider than a group's swing, and how far up and down the hill
  var OVAL = { wider: 7, deep: 17 };
  // aim: as far either side of straight down as you can point, in radians. After wait seconds it goes by itself
  var AIM = { most: 0.55, turn: 0.45, wait: 30 };
  // It's far heavier than anything it meets: heft is how many times the weight of a loose rock its size. keep: the speed it
  // holds on to going through a side by side, or a tree. most: its top speed, over the loose rocks'
  var BALL = { r: 3.8, speed: 44, heft: 6, keep: 0.995, most: 60 };
  // Once it's rolling you can lean your own boulder across the hill. across: the speed it works up to sideways, and quick: how fast.
  // most: nor faster than this, so it can be steered. least: it never rolls downhill slower than this until it's at the bottom, so there's always something to steer
  var STEER = { across: 30, quick: 2.8, least: 27, most: 42 };
  // Every rock that's moving, yours too. pull: how much of gravity the slope gives it. flat: what slows one that's run out.
  // wake: how fast a hit has to be to start one, and kick: the least speed it starts with. That's what makes an avalanche
  var ROCK = { pull: 0.75, flat: 14, wake: 6, kick: 19, spring: 0.6, hurt: 6, most: 44, fall: 24, };
  // fling: the light ones go further when they're hit
  var KINDS = {
    bike: { value: 8000, fling: 1.4 },
    atv: { value: 10000, fling: 1.2 },
    two: { value: 12000, fling: 1 },
    four: { value: 18000, fling: 0.9 },
    hauler: { value: 25000, fling: 0.85 }
  };
  // Who's out today, in the order they line up. Every so often one's hauling gas
  var MIX = ['two', 'bike', 'four', 'atv', 'two', 'bike', 'atv', 'four'];
  var FUEL = { fuse: 0.7, reach: 13, speed: 17 };
  var TANK = { r: 2.2, reach: 20, speed: 21, worth: 30000 };
  var CRASH = { wide: 4.2, springy: 0.75, grip: 7, hard: 7, fresh: 1.0, links: 3 };
  // gap: how far apart a group drives. Each is only wrecked by what touches it, like a pin
  var LINE = { gap: 10, sweep: 500000 };
  var COMBO = { time: 2.5, step: 0.2, most: 4 };
  // A tree goes over when a rock hits it, and takes out what's under it. A crag doesn't move
  var TREE = { r: 1.6, keep: 0.93, nudge: 3, tall: 10 }, CRAG = { r: 4.5, spring: 0.7 };
  var HILL = { slope: 0.38, cross: 0.05, river: 3, width: 11 };
  var TOP = 420, WIDE = 110, BOTTOM = -370, LIP = 8;

  // ---------- The mountains ----------
  // Each has a river down the middle, hills either side of it and whatever's lying about. Every x is measured from the river.
  // river: how far it swings, and how long a bend. side: which side of it the trail runs
  // ledges: [lip, length] steps in the hill. A group can have a sixth number, how far up and down its oval goes
  // hills: [x, z, radius, height]. nests: [x, z, rows] rocks stacked like bowling pins. woods: [x, z, radius, trees]. crags: [x, z]
  // drag: what rolling takes off a rock, m/s². life: seconds a loose rock, and yours, roll before running out of puff
  // groups: [x, z, how many, how fast, how far to and fro]. camp: the ones parked at the bottom. secret: some nobody mentions
  // Mountains come in shapes: a traverse, ledges, a fork, narrows and a field of fuel drums. A number mirrors and shifts one, so no two are alike
  function spine(x0, z0, x1, z1) { var out = [], n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0)) / 9); for (var i = 0; i <= n; i++) out.push([Math.round(x0 + (x1 - x0) * i / n), Math.round(z0 + (z1 - z0) * i / n)]); return out; }
  function shape(kind, n, over) {
    var seed = n * 7919 % 2147483647 || 1; function R() { seed = seed * 16807 % 2147483647; return seed / 2147483647; }
    R(); R();
    function int(a, b) { return Math.floor(a + (b - a + 1) * R()); }
    var f = R() < 0.5 ? -1 : 1, m = { seed: 100 + n % 997, side: R() < 0.5 ? -1 : 1, drag: 1.4, life: [12, 18], river: [int(6, 12), int(130, 170)], hills: [], nests: [], woods: [], crags: [], tanks: [], groups: [] }, i, z;
    function woods(at) { at.forEach(function (q) { m.woods.push([f * q[0] + int(-4, 4), q[1] + int(-15, 15), int(14, 17), int(10, 15)]); }); }
    function hills(at) { at.forEach(function (q) { m.hills.push([f * q[0], q[1] + int(-20, 20), int(22, 28), int(8, 10)]); }); }
    function nests(at) { m.nests.push([0, 370, 2]); at.forEach(function (q) { m.nests.push([f * q[0] + int(-5, 5), q[1] + int(-12, 12), q[2] || 2]); }); }
    // A group: which side, how far out, how far down, how many, how far its oval goes across and down
    function group(x, gz, many, amp, deep) { m.groups.push([f * x + int(-3, 3), gz + int(-8, 8), many, int(5, 6), amp, deep]); }
    if (kind === 'traverse') {
      var sides = [[1, 1, -1, -1, 1], [1, -1, -1, 1, -1], [1, 1, -1, 1, 1], [-1, 1, 1, -1, -1]][int(0, 3)];
      sides.forEach(function (s, k) { group(s * int(40, 45), [265, 165, 55, -70, -185][k], int(9, 10), int(20, 23), 6); });
      nests([[-44, 210, 3], [44, 0, 3], [-30, -140]]); woods([[-60, 200], [60, 190], [-60, -40], [60, -60], [0, 100], [60, -250]]); hills([[-66, 300], [66, 130], [-66, -60], [66, -230]]);
      m.tanks = [[-50 * f, 130], [50 * f, -90]];
    } else if (kind === 'ledges') {
      var lips = [[190, 20, -150], [220, 60, -100], [170, -20, -190]][int(0, 2)];
      m.ledges = lips.map(function (l) { return [l + int(-10, 10), int(48, 60)]; }); m.life = [10, 15]; m.river = [int(5, 10), int(120, 160)];
      var at = [[1, 222, 1], [-1, 140, 0], [-1, 50, 1], [1, -30, 0], [1, -120, 1], [-1, -200, 0]];
      at.forEach(function (q) { group(q[0] * int(30, 38), q[1], q[2] ? 5 : 6, q[2] ? 11 : 5, 13); });
      nests([[-28, 140], [24, -30]]); woods([[-60, 280], [60, 200], [-60, 40], [60, -70]]); hills([[-64, 330], [64, 90], [-64, -80]]);
      m.ledges.forEach(function (l, k) { var x = f * (k === 1 ? 1 : -1) * int(30, 56); m.crags.push([x, l[0]], [x + 10, l[0]]); });
      m.tanks = [[30 * f, 230], [-26 * f, 62], [22 * f, -108]];
    } else if (kind === 'fork') {
      var gap = int(40, 100);
      m.river = [int(4, 8), int(150, 180)]; m.life = [13, 19];
      m.crags = spine(0, 240, 0, gap + 35).concat(spine(0, gap, 0, -92));
      group(-44, 190, 6, 8, 17); group(44, 150, 6, 8, 17); group(-44, int(-30, 0), 6, 8, 17); group(44, -60, 6, 8, 17);
      group(int(-10, 10), -175, 10, 24, 10);
      nests([[-46, 265], [44, 240], [14, gap + 5], [-14, -122]]); woods([[-60, 110], [60, 110], [-60, -60], [60, -60], [-58, 290], [58, 290]]); hills([[-66, 260], [66, 60], [-66, -140]]);
      m.tanks = [[-8, gap + 16], [8, gap - 1]];
    } else if (kind === 'narrows') {
      var neck = int(20, 90), wide = int(52, 58), thin = int(13, 17);
      m.river = [int(3, 7), int(150, 180)];
      m.crags = spine(-wide, neck + 100, -thin, neck + 20).concat(spine(wide, neck + 100, thin, neck + 20), spine(-thin, neck + 11, -thin, neck - 16), spine(thin, neck + 11, thin, neck - 16));
      group(38, neck + 175, 6, 9, 15); group(-38, neck + 130, 5, 8, 14); group(0, neck - 55, 14, 16, 17);
      group(-40, neck - 150, 6, 9, 15); group(40, neck - 215, 6, 9, 15);
      nests([[-30, neck + 200], [0, neck + 80, 3], [30, neck - 110]]); woods([[-60, neck + 190], [60, neck + 150], [-58, neck - 60], [58, neck - 90], [60, -260]]); hills([[-68, neck + 60], [68, neck + 40], [-68, neck - 100]]);
      m.tanks = [[-6, neck - 30], [30 * f, neck + 150]];
    } else if (kind === 'field') {
      m.life = [10, 15]; m.drag = 1.6;
      group(40, 230, 9, 12, 17); group(-40, 70, 11, 13, 20); group(38, -90, 11, 13, 20); group(-34, -210, 8, 12, 15);
      [[230, 1], [70, -1], [-90, 1]].forEach(function (q) { var s = q[1] * f; m.tanks.push([s * 12, q[0] + 34], [s * 34, q[0] + 4], [s * 14, q[0] - 22], [s * 58, q[0] - 6]); });
      nests([[-40, 250], [40, 90], [-40, -70]]); woods([[-60, 160], [60, 0], [-60, -130]]); hills([[-66, 280], [66, 160], [-66, 0], [66, -200]]);
    }
    m.camp = [f * int(-40, 40), -325, 10];
    m.secret = [f * (R() < 0.5 ? -1 : 1) * int(34, 44), -268, 5];
    return Object.assign(m, over);
  }

  var MAPS = {};
  // The five passes: [id, name, look, shape, number, about]. A number is chosen with tests/packs.js, which also proves it
  // can be beaten. base: whose heights in land.js it stands on
  [
    ['ophirpass', 'Ophir Pass', 'talus', 'traverse', 2, 'Loose talus everywhere. The best one to start on.', 'ophir'],
    ['engineerpass', 'Engineer Pass', 'tundra', 'field', 21, 'Open tundra, and somebody left fuel drums everywhere.', 'engineer'],
    ['imogenepass', 'Imogene Pass', 'alpine', 'fork', 42, 'A rock spine through the pines. Both sides are busy.', 'imogene'],
    ['blackbearpass', 'Black Bear Pass', 'snow', 'narrows', 63, 'Solid rock pinches the whole pass into one slot.', 'blackbear'],
    ['poughkeepsiegulch', 'Poughkeepsie Gulch', 'redrock', 'ledges', 88, 'Red rock ledges, one after another. The hardest one.', 'poughkeepsie']
  ].forEach(function (q) {
    MAPS[q[0]] = shape(q[3], q[4], { name: q[1], look: q[2], about: q[5], base: q[6] });
    window.ROCKFALL_LAND[q[0]] = window.ROCKFALL_LAND[q[6]];
  });
  var ORDER = ['ophirpass', 'engineerpass', 'imogenepass', 'blackbearpass', 'poughkeepsiegulch']; // easiest first

  // ---------- The ground ----------

  function smooth(k) { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); }
  function river(id, z) { var r = MAPS[id].river; return r[0] * sin(z / r[1] * 1.3) + r[0] * 0.4 * sin(z / r[1] * 3.1 + 1); }
  // Where the trail runs: up on a shoulder, to one side of the river
  function trail(id, z) { return river(id, z) + MAPS[id].side * (54 + 8 * sin(z / 55)); }
  // It falls all the way from the top to the run-out
  function fall(z) { return z < BOTTOM ? HILL.slope * BOTTOM + 0.03 * (z - BOTTOM) : z > TOP + 8 ? HILL.slope * (TOP + 8) + 0.55 * (z - TOP - 8) : HILL.slope * z; }
  // A step in the hill: a flat shelf [lip, length] long above the lip, and a drop where it ends
  function ledge(z, q) { var up = q[0] + q[1] - z; return z > q[0] ? (up > 0 ? HILL.slope * up : 0) : HILL.slope * q[1] * smooth((z - q[0] + LIP) / LIP); }
  var grounds = {};
  function ground(id) {
    if (grounds[id]) return grounds[id];
    var L = window.ROCKFALL_LAND[id], raw = atob(L.h), n = Math.round(2 * L.half / L.cell) + 1, h = new Float32Array(n * n), real = [], mean = 0, map = MAPS[id], i, j, k;
    for (i = 0; i < n * n; i++) { real[i] = (raw.charCodeAt(i * 2) + raw.charCodeAt(i * 2 + 1) * 256) / 10; mean += real[i] / (n * n); }
    // Peaks and spurs stand along both sides, none opposite another, so it's a mountain and not a trough
    var peaks = [];
    for (i = 0; i < 12; i++) { var side = i % 2 ? 1 : -1; peaks.push([side * (175 + (i * 47) % 60), 450 - i * 82, 55 + (i * 29) % 30, 40 + (i * 37) % 45]); }
    var bump = function (x, z, p) { var d = ((x - p[0]) * (x - p[0]) + (z - p[1]) * (z - p[1])) / (p[2] * p[2]); return d > 4 ? 0 : p[3] * exp(-d * 1.6); };
    for (j = 0; j < n; j++) for (k = 0; k < n; k++) {
      var x = k * L.cell - L.half, z = j * L.cell - L.half, dx = x - river(id, z), a = Math.abs(dx), out = smooth((a - 105) / 90);
      var y = fall(z) + Math.min(a, 120) * HILL.cross + Math.max(0, a - 120) * 0.16 - HILL.river * exp(-dx * dx / (HILL.width * HILL.width));
      map.hills.forEach(function (q) { y += bump(dx, z, q); });
      peaks.forEach(function (p) { y += bump(x, z, p); });
      (map.ledges || []).forEach(function (q) { y += ledge(z, q); });
      h[j * n + k] = y + (real[j * n + k] - mean) * (0.06 + 0.4 * out);
    }
    return (grounds[id] = { n: n, h: h, cell: L.cell, half: L.half, x: 0, z: 0 });
  }
  // The same two triangles for each square that are drawn, so nothing floats or sinks
  function height(g, x, z) {
    var fx = Math.max(0, Math.min(g.n - 1.001, (x + g.half) / g.cell)), fz = Math.max(0, Math.min(g.n - 1.001, (z + g.half) / g.cell)), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, h = g.h, n = g.n, a = h[j * n + i], b = h[j * n + i + 1], c = h[(j + 1) * n + i], d = h[(j + 1) * n + i + 1];
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }
  // How fast it rises toward +x and +z
  var tilt = {};
  function slope(g, x, z, out) { var e = 4; out.x = (height(g, x + e, z) - height(g, x - e, z)) / (2 * e); out.z = (height(g, x, z + e) - height(g, x, z - e)) / (2 * e); return out; }

  // A line of points that can be asked where it is, d meters along
  function path(pts) {
    var at = [0]; for (var i = 1; i < pts.length; i++) at.push(at[i - 1] + hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return { pts: pts, at: at, len: at[at.length - 1] };
  }
  function along(p, d, out) {
    d = Math.max(0, Math.min(p.len - 0.001, d)); var i = out.i && p.at[out.i] <= d ? out.i : 0; while (p.at[i + 1] < d) i++;
    var a = p.pts[i], b = p.pts[i + 1], k = (d - p.at[i]) / (p.at[i + 1] - p.at[i] || 1);
    out.i = i; out.x = a[0] + (b[0] - a[0]) * k; out.z = a[1] + (b[1] - a[1]) * k; out.head = atan2(b[0] - a[0], -(b[1] - a[1])); return out;
  }

  // A group drives round and round an oval on the hillside, nose to tail
  function oval(x, z, amp, way, deep) {
    var pts = []; for (var i = 0; i <= 48; i++) { var a = i / 48 * Math.PI * 2 * way; pts.push([x + cos(a) * (amp + OVAL.wider), z + sin(a) * (deep || OVAL.deep)]); }
    return path(pts);
  }
  function cross(s, c) {
    var g = c.patrol, p = g.loop, d = ((g.v * s.rt + c.off + g.n * 17) % p.len + p.len) % p.len;
    along(p, d, c.at); c.x = c.at.x; c.z = c.at.z; c.head = c.at.head; c.y = height(s.g, c.x, c.z); c.speed = g.v;
  }

  // Everyone where they'd be rt seconds in, for the flyover
  function place(s, rt) { s.rt = rt; s.cars.forEach(function (c) { if (c.patrol && c.state === 'drive') cross(s, c); }); }

  // The tracks they've worn
  function routes(id) {
    var map = MAPS[id], out = map.groups.map(function (g, n) { return oval(river(id, g[1]) + g[0], g[1], g[4], n % 2 ? 1 : -1, g[5]); });
    [map.camp, map.secret].forEach(function (c) { var pts = [], cx = river(id, c[1]) + c[0]; for (var i = 0; i <= 24; i++) { var a = i / 24 * Math.PI * 2; pts.push([cx + cos(a) * ringSize(c[2]), c[1] + sin(a) * ringSize(c[2])]); } out.push(path(pts)); });
    return out;
  }
  function ringSize(n) { return n * LINE.gap / (Math.PI * 2); }

  // ---------- A go ----------

  function rock(s, x, z, r) { return { type: 'rock', x: x, z: z, y: height(s.g, x, z) + r, r: r, vx: 0, vy: 0, vz: 0, air: false, state: 'sit', age: 0 }; }
  function boulder(s) { var b = rock(s, river(s.map, TOP), TOP, BALL.r); b.ball = true; b.resting = false; return b; }
  function create(id) {
    var g = ground(id), map = MAPS[id];
    var s = { map: id, g: g, t: 0, rt: 0, phase: 'aim', over: false, aim: 0, waited: 0, rolled: 0, cars: [], crew: [], props: [], trees: [], groups: [], ball: null, score: 0, wrecked: 0, hits: 0, found: false, total: 0, fuses: [], combo: 0, comboT: 0, best: 0, quiet: 0, events: [] };
    var seed = map.seed, rand = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    s.ball = boulder(s);
    function car(group, x, z, head) {
      var i = s.cars.length, kind = (i * 5) % 11 === 3 ? 'hauler' : MIX[i % MIX.length];
      var c = { i: i, pack: s.groups.length, group: group, kind: kind, speed: 0, state: 'drive', x: x, y: height(g, x, z), z: z, vx: 0, vy: 0, vz: 0, head: head, roll: 0, pitch: 0, spin: 0, chain: 0, age: 0, still: 0 };
      s.cars.push(c); group.cars.push(c); return c;
    }
    map.groups.forEach(function (q, n) {
      var group = { cars: [], x: river(id, q[1]) + q[0], z: q[1], n: n, v: q[3], amp: q[4], deep: q[5] || OVAL.deep, from: n % 2 ? 1 : -1, hit: false };
      group.loop = oval(group.x, group.z, group.amp, group.from, group.deep);
      for (var k = 0; k < q[2]; k++) { var c = car(group, 0, 0, 0); c.patrol = group; c.at = {}; c.off = (k - (q[2] - 1) / 2) * LINE.gap; cross(s, c); }
      s.groups.push(group);
    });
    [['camp', map.camp], ['secret', map.secret]].forEach(function (p) {
      var at = p[1], cx = river(id, at[1]) + at[0], group = { cars: [], x: cx, z: at[1], hit: false, secret: p[0] === 'secret', ring: true };
      for (var k = 0; k < at[2]; k++) { var a = k / at[2] * Math.PI * 2; car(group, cx + cos(a) * ringSize(at[2]), at[1] + sin(a) * ringSize(at[2]), a + Math.PI); }
      s.groups.push(group);
      if (p[0] === 'camp') s.props.push({ type: 'tank', x: cx, z: at[1], y: height(g, cx, at[1]), r: TANK.r, state: 'sit' });
    });
    s.total = s.cars.length; s.crossings = s.groups.filter(function (q) { return !q.secret; }).length;
    // Stacked like bowling pins, the point uphill
    map.nests.forEach(function (q) {
      var cx = river(id, q[1]) + q[0];
      for (var row = 0; row < q[2]; row++) for (var k = 0; k <= row; k++) s.props.push(rock(s, cx + (k - row / 2) * 5.6, q[1] - row * 4.9, 2 + rand() * 0.8));
    });
    // Trees keep off their ovals and the rocks
    var taken = function (x, z) { return s.groups.some(function (q) { var a = (q.ring ? ringSize(q.cars.length) : q.amp + OVAL.wider) + 5, b = (q.ring ? ringSize(q.cars.length) : q.deep) + 5; return (x - q.x) * (x - q.x) / (a * a) + (z - q.z) * (z - q.z) / (b * b) < 1; }) || s.props.some(function (p) { return hypot(p.x - x, p.z - z) < 6; }); };
    map.woods.forEach(function (q) {
      var cx = river(id, q[1]) + q[0];
      for (var k = 0, n = 0; k < q[3] * 3 && n < q[3]; k++) {
        var a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * q[2], x = cx + cos(a) * d, z = q[1] + sin(a) * d, size = 0.9 + rand() * 0.5;
        if (taken(x, z) || s.trees.some(function (t) { return hypot(t.x - x, t.z - z) < 4.5; })) continue;
        s.trees.push({ x: x, z: z, y: height(g, x, z), size: size, hard: false, down: false }); n++;
      }
    });
    map.crags.forEach(function (q) { var x = river(id, q[1]) + q[0]; s.trees.push({ x: x, z: q[1], y: height(g, x, q[1]), size: 0.9 + rand() * 0.4, hard: true, down: false }); });
    map.tanks.forEach(function (q) { var x = river(id, q[1]) + q[0]; s.props.push({ type: 'tank', x: x, z: q[1], y: height(g, x, q[1]), r: TANK.r, state: 'sit' }); });
    // The three of you, waiting at the top of the trail
    s.crew = ['rust', 'slate', 'ochre'].map(function (name, k) { return { name: name, k: k, state: 'drive', x: 0, y: 0, z: 0, head: 0, roll: 0, pitch: 0, speed: 0 }; });
    line(s);
    return s;
  }
  function truck(s, c, z) {
    c.z = z; c.x = trail(s.map, z); c.y = height(s.g, c.x, z); c.head = atan2(trail(s.map, z - 4) - c.x, 4);
  }
  function line(s) { s.crew.forEach(function (c) { c.speed = 0; truck(s, c, TOP - 6 - c.k * 11); }); }
  // They keep pace with the front of it, and a bit ahead, down the trail
  function race(s, front) {
    s.crew.forEach(function (c) {
      var want = Math.max(BOTTOM - 40 + c.k * 11, front - 8 - (2 - c.k) * 13);
      c.speed = Math.max(0, Math.min(62, c.speed + (Math.min(62, (c.z - want) * 2) - c.speed) * 2 * DT));
      if (c.speed > 0.2) truck(s, c, c.z - c.speed * DT);
    });
  }

  function multiplier(combo) { return Math.min(COMBO.most, 1 + Math.max(0, combo - 1) * COMBO.step); }

  // A side by side is done for. vx, vy, vz: how it's sent flying. chain: how many wrecks deep this is from the boulder
  function wreck(s, c, vx, vy, vz, chain, by) {
    if (c.state !== 'drive') return shove(c, vx, vy, vz);
        var fling = KINDS[c.kind].fling;
    c.state = 'fly'; c.age = 0; c.air = 0; c.vx = vx * fling; c.vy = vy * fling; c.vz = vz * fling; c.spin = 3 + (c.i === undefined ? 1 : (c.i * 13) % 7) * 0.7; c.y += 0.4;
    c.chain = chain; s.wrecked++; s.combo = s.comboT > 0 ? s.combo + 1 : 1; s.comboT = COMBO.time; s.best = Math.max(s.best, s.combo);
    // Landing right on one is what counts
    // The one you sent counts triple
    var worth = Math.round(KINDS[c.kind].value * (by === 'boulder' ? 3 : 1) * multiplier(s.combo) / 100) * 100; s.score += worth;
    if (c.kind === 'hauler') s.fuses.push({ t: FUEL.fuse, car: c });
    if (!c.group.hit) {
      c.group.hit = true;
      if (c.group.secret) { s.found = true; s.events.push({ type: 'secret', x: c.x, y: c.y, z: c.z }); }
      else { s.hits++; s.events.push({ type: 'hit', n: s.hits, x: c.x, y: c.y, z: c.z }); if (s.hits === s.crossings) { s.score += LINE.sweep; s.events.push({ type: 'sweep' }); } }
    }
    s.events.push({ type: 'wreck', x: c.x, y: c.y, z: c.z, worth: worth, combo: s.combo, by: by, kind: c.kind, paint: c.pack * 3 + (c.i % 2), head: c.head, vx: c.vx, vz: c.vz });
  }
  // A wreck that's hit again slides off again
  function shove(c, vx, vy, vz) {
    if (c.state === 'rest') { c.state = 'fly'; c.age = 0; c.air = 0; c.y += 0.1; }
    c.vx = vx; c.vy = Math.max(c.vy, vy * 0.5); c.vz = vz; c.spin = Math.max(c.spin, Math.min(6, hypot(vx, vz) * 0.25));
  }


  // ---------- Rocks ----------

  function wake(s, p, vx, vz) {
    if (p.state === 'sit') { p.age = 0; s.events.push({ type: 'loose', x: p.x, y: p.y, z: p.z }); }
    p.state = 'roll'; p.vx = vx; p.vz = vz;
    var sp = hypot(vx, vz), most = p.ball ? BALL.most : ROCK.most; if (sp > most) { p.vx *= most / sp; p.vz *= most / sp; }
  }
  function ignite(s, p) {
    if (p.state !== 'sit') return;
    p.state = 'gone'; s.score += TANK.worth; s.fuses.push({ t: 0.15, tank: p });
  }
  // One rock that's moving: down the hill, off whatever it flies off, and through whatever's in the way
  function move(s, p, rocks) {
    var g = s.g;
    p.age += DT;
    var was = p.y, sp = hypot(p.vx, p.vz);
    if (!p.air) {
      slope(g, p.x, p.z, tilt); p.vx -= tilt.x * G * ROCK.pull * DT; p.vz -= tilt.z * G * ROCK.pull * DT;
      sp = hypot(p.vx, p.vz);
      // It runs out at the bottom, and nothing rolls for ever
      var slow = (p.z < BOTTOM || p.age > MAPS[s.map].life[p.ball ? 1 : 0] ? ROCK.flat : MAPS[s.map].drag) * DT, k = sp > slow ? (sp - slow) / sp : 0, most = p.ball ? BALL.most : ROCK.most, top = sp * k > most ? most / (sp * k) : 1;
      p.vx *= k * top; p.vz *= k * top; sp *= k * top;
    }
    var off = p.x - river(s.map, p.z);
    if (Math.abs(off) > WIDE && off * p.vx > 0) p.vx *= -0.5;
    p.x += p.vx * DT; p.z += p.vz * DT;
    var floor = height(g, p.x, p.z) + p.r;
    p.vy -= ROCK.fall * DT;
    var y = was + p.vy * DT;
    if (y <= floor) {
      var rise = (floor - was) / DT;
      if (p.air && p.vy < -16) s.events.push({ type: 'thud', x: p.x, y: floor, z: p.z, hard: p.ball ? 14 : 6 });
      p.vy = p.air && rise - p.vy > 18 ? (rise - p.vy) * 0.22 : rise; p.y = floor; p.air = false;
    } else { p.y = y; if (y - floor > 0.8) p.air = true; }

    // Trees and crags
    s.trees.forEach(function (t) {
      if (t.down || Math.abs(t.z - p.z) > 9 || Math.abs(t.x - p.x) > 9) return;
      var near = (t.hard ? CRAG.r * t.size : TREE.r * t.size) + p.r * 0.7, dx = p.x - t.x, dz = p.z - t.z, d = hypot(dx, dz) || 0.01;
      if (d > near || p.y - t.y > p.r + (t.hard ? 4 : 8)) return;
      var nx = dx / d, nz = dz / d, into = -(p.vx * nx + p.vz * nz);
      if (t.hard) {
        p.x = t.x + nx * near; p.z = t.z + nz * near;
        // Yours glances off to one side, so it's never pinned head on
        if (into > 0) { p.vx += nx * into * (1 + CRAG.spring); p.vz += nz * into * (1 + CRAG.spring); if (into > 8) s.events.push({ type: 'crunch', x: t.x, y: t.y, z: t.z, way: nx > 0 ? -1 : 1 }); }
        if (p.ball && into > 0) p.vx = (nx < 0 ? -1 : 1) * Math.max(Math.abs(p.vx), 14);
        return;
      }
      if (sp < 6) return;
      var held = p.ball ? BALL.keep : TREE.keep, nudge = p.ball ? TREE.nudge / BALL.heft : TREE.nudge;
      t.down = true; p.vx = p.vx * held + nx * nudge; p.vz = p.vz * held + nz * nudge;
      var fx = p.vx / (sp || 1), fz = p.vz / (sp || 1);
      s.events.push({ type: 'crack', x: t.x, y: t.y, z: t.z, way: atan2(fx, -fz) });
      // Down it goes, onto whatever's there
      s.cars.forEach(function (c) {
        if (c.state !== 'drive') return;
        var cx = c.x - t.x, cz = c.z - t.z, far = cx * fx + cz * fz; if (far < -1 || far > TREE.tall * t.size || Math.abs(cx * fz - cz * fx) > 3.5) return;
        wreck(s, c, fx * 9, 4, fz * 9, 1, 'tree');
      });
    });

    // Side by sides
    s.cars.forEach(function (c) {
      if (c.state === 'gone') return;
      var dx = c.x - p.x, dz = c.z - p.z, reach = p.r + 2; if (dx * dx + dz * dz > reach * reach || Math.abs(c.y + 1 - p.y) > p.r + 2) return;
      var d = hypot(dx, dz) || 1, nx = dx / d, nz = dz / d, into = p.vx * nx + p.vz * nz;
      if (sp > ROCK.hurt && (c.state === 'drive' || into > 4)) {
        wreck(s, c, p.vx * 0.7 + nx * 12, 4 + sp * 0.08, p.vz * 0.7 + nz * 12, 1, p.ball ? 'boulder' : 'rock');
        var keep = p.ball ? BALL.keep : 0.92; p.vx *= keep; p.vz *= keep;
      } else if (c.state === 'drive') wreck(s, c, nx * 7, 3, nz * 7, 2, 'pileup');
    });

    // Each other
    var weigh = function (q) { return q.r * q.r * q.r * (q.ball ? BALL.heft : 1); }, mass = weigh(p);
    rocks.forEach(function (q) {
      if (q === p || q.state === 'gone') return;
      var dx = q.x - p.x, dz = q.z - p.z, near = p.r + q.r; if (Math.abs(dx) > near || Math.abs(dz) > near || Math.abs(q.y - p.y) > near) return;
      var d = hypot(dx, dz) || 0.01; if (d > near) return;
      if (q.type === 'tank') { if (sp > 3) ignite(s, q); return; }
      var nx = dx / d, nz = dz / d, into = (p.vx - q.vx) * nx + (p.vz - q.vz) * nz; if (into <= 0.5) return;
      var other = weigh(q), j = (1 + ROCK.spring) * into / (1 / mass + 1 / other);
      p.vx -= nx * j / mass; p.vz -= nz * j / mass;
      if (q.state === 'sit') {
        if (into < ROCK.wake) return;
        // Set loose, and off with more than it was given
        var go = Math.max(ROCK.kick, j / other);
        wake(s, q, nx * go * 0.85 + p.vx * 0.2, nz * go * 0.85 + p.vz * 0.2 - 4);
        s.events.push({ type: 'clack', x: q.x, y: q.y, z: q.z, hard: go });
      } else { wake(s, q, q.vx + nx * j / other, q.vz + nz * j / other); if (into > 8) s.events.push({ type: 'clack', x: q.x, y: q.y, z: q.z, hard: into }); }
    });

    // The three trucks see it coming and it goes round them
    s.crew.forEach(function (c) {
      var dx = p.x - c.x, dz = p.z - c.z, near = p.r + 4; if (Math.abs(dx) > near || Math.abs(dz) > near) return;
      var d = hypot(dx, dz) || 0.01; if (d > near) return;
      var nx = dx / d, nz = dz / d, into = -(p.vx * nx + p.vz * nz); p.x = c.x + nx * near; p.z = c.z + nz * near;
      var bounce = p.ball ? 1.1 : 1.5; if (into > 0) { p.vx += nx * into * bounce; p.vz += nz * into * bounce; }
    });

    if (sp < 1.5 && !p.air && p.age > 0.5 && !(p.ball && p.z > BOTTOM)) { p.state = 'sit'; p.vx = p.vy = p.vz = 0; if (p.ball) { p.resting = true; s.events.push({ type: 'stop' }); } }
  }

  // A wreck hits what's lying about
  function scatter(s, c) {
    s.props.forEach(function (p) {
      if (p.state === 'gone') return;
      var cx = p.x - c.x, cz = p.z - c.z, reach = p.r + 2; if (Math.abs(cx) > reach || Math.abs(cz) > reach) return;
      var cd = hypot(cx, cz); if (cd > reach || Math.abs(c.y - p.y) > 4) return;
      var sp = hypot(c.vx, c.vz), nx = cx / (cd || 1), nz = cz / (cd || 1);
      if (p.type === 'tank') { if (sp > 2) ignite(s, p); return; }
      if (c.vx * nx + c.vz * nz <= 0) return;
      if (sp > ROCK.wake && p.state === 'sit') { wake(s, p, c.vx * 0.75 + nx * 6, c.vz * 0.75 + nz * 6 - 4); shove(c, c.vx * 0.3 - nx * 5, 2, c.vz * 0.3 - nz * 5); }
      else shove(c, c.vx - nx * (c.vx * nx + c.vz * nz) * 1.6, 1, c.vz - nz * (c.vx * nx + c.vz * nz) * 1.6); // Bounces off
    });
  }

  // Everything within reach of (x, z) is thrown outward
  function blast(s, x, z, reach, speed, but) {
    s.props.concat(s.ball).forEach(function (p) {
      if (p.state === 'gone') return;
      var dx = p.x - x, dz = p.z - z, d = hypot(dx, dz); if (d > reach) return;
      var push = p.ball ? speed / BALL.heft : speed;
      if (p.type === 'tank') ignite(s, p); else wake(s, p, p.vx + dx / (d || 1) * push, p.vz + dz / (d || 1) * push);
    });
    s.cars.forEach(function (c) {
      if (c === but || c.state === 'gone') return;
      var dx = c.x - x, dz = c.z - z, d = hypot(dx, dz); if (d > reach) return;
      var k = speed * (1 - d / reach * 0.45) / (d || 1); wreck(s, c, dx * k, 7, dz * k, 1, 'blast');
    });
  }

  function flyWreck(s, c) {
    c.age += DT; c.still = 0;
    var g = s.g;
    c.vy -= G * 1.6 * DT; c.x += c.vx * DT; c.y += c.vy * DT; c.z += c.vz * DT;
    var floor = height(g, c.x, c.z);
    if (c.y <= floor) {
      slope(g, c.x, c.z, tilt); c.y = floor; var into = tilt.x * c.vx + tilt.z * c.vz - c.vy; c.vy = tilt.x * c.vx + tilt.z * c.vz + (into > 7 ? into * 0.3 : 0);
      c.vx -= tilt.x * G * 0.5 * DT; c.vz -= tilt.z * G * 0.5 * DT;
      var sp = hypot(c.vx, c.vz), slow = (CRASH.grip + Math.max(0, c.age - 2) * 8) * DT, k = sp > slow ? (sp - slow) / sp : 0; c.vx *= k; c.vz *= k; c.spin *= 0.96; c.air += DT;
      if (sp < 0.8 || c.age > 6) { c.state = 'rest'; c.vx = c.vy = c.vz = c.spin = 0; c.roll = Math.round(c.roll / (Math.PI / 2)) * (Math.PI / 2); c.pitch = 0; return; }
    }
    c.roll += c.spin * DT; c.pitch += c.spin * 0.45 * DT;
  }

  // o is a wreck, and c is whatever it has run into, or what has run into it
  function collide(s, o, c, nx, nz, d) {
    var driving = c.state === 'drive', cvx = driving ? sin(c.head) * c.speed : c.vx, cvz = driving ? -cos(c.head) * c.speed : c.vz;
    var closing = (o.vx - cvx) * nx + (o.vz - cvz) * nz;
    if (driving) {
      var sp = hypot(o.vx, o.vz), hard = sp > CRASH.hard, chain = (o.chain || 1) + 1;
      // A chain only goes so far from the boulder: past that, they swerve round
      if ((o.chain || 1) < CRASH.links && (hard || o.state === 'rest' && o.still < CRASH.fresh && !o.name)) {
        // Most of what the wreck had goes into the next one, which is how a good hit carries on down the line
        var give = hard ? sp * 0.45 : 6;
        wreck(s, c, o.vx * 0.5 + cvx * 0.3 + nx * give, 2 + sp * 0.1, o.vz * 0.5 + cvz * 0.3 + nz * give, chain, hard ? 'wreck' : 'pileup');
        shove(o, o.vx * 0.55 - nx * give * 0.4, 1.5, o.vz * 0.55 - nz * give * 0.4);
        s.events.push({ type: 'clack', x: c.x, y: c.y, z: c.z, hard: sp });
      } else if (o.state === 'rest') { // An old wreck in the way gets nudged aside, and they carry on
        o.x -= nx * (CRASH.wide - d); o.z -= nz * (CRASH.wide - d);
      }
      return;
    }
    // Two wrecks: whatever one gives, the other takes
    var push = (CRASH.wide - d) / 2;
    o.x -= nx * push; o.z -= nz * push; c.x += nx * push; c.z += nz * push;
    if (closing <= 0.5) return;
    var j = closing * (1 + CRASH.springy) / 2;
    shove(o, o.vx - nx * j, j * 0.15, o.vz - nz * j); shove(c, c.vx + nx * j, j * 0.15, c.vz + nz * j);
    if (j > 4) s.events.push({ type: 'clack', x: c.x, y: c.y, z: c.z, hard: j });
  }

  function step(s, input) {
    input = input || {}; s.events.length = 0;
    if (s.over) return s;
    s.t += DT;
    var b = s.ball;
    if (s.phase === 'aim') {
      if (typeof input.aim === 'number') s.aim = input.aim; else s.aim += (input.turn || 0) * AIM.turn * DT;
      s.aim = Math.max(-AIM.most, Math.min(AIM.most, s.aim));
      if (input.watch) s.rt += DT; else s.waited += DT; // Behind the menu they drive about while it waits
      if (input.go || s.waited >= AIM.wait) { s.phase = 'roll'; wake(s, b, sin(s.aim) * BALL.speed, -cos(s.aim) * BALL.speed); s.events.push({ type: 'go' }); }
    } else {
      s.rt += DT; s.rolled += DT;
      if (b.state === 'roll' && !b.air && b.z > BOTTOM) {
        var lean = Math.max(-1, Math.min(1, input.turn || 0));
        if (lean) b.vx += (lean * STEER.across - b.vx) * STEER.quick * DT;
        if (b.vz < -STEER.most) b.vz += (-STEER.most - b.vz) * 2 * DT;
        if (b.vz > -STEER.least) b.vz += (-STEER.least - b.vz) * 2 * DT;
      }
    }
    if (s.comboT > 0) { s.comboT -= DT; if (s.comboT <= 0) s.combo = 0; }

    var cars = s.cars, i, j, c, o, dx, dz, d, moving = 0, front = TOP;
    for (i = 0; i < cars.length; i++) { c = cars[i]; if (c.state === 'drive' && c.patrol) cross(s, c); }
    for (i = s.fuses.length - 1; i >= 0; i--) {
      var f = s.fuses[i]; if ((f.t -= DT) > 0) continue;
      s.fuses.splice(i, 1);
      var at = f.car || f.tank; s.events.push({ type: 'blast', x: at.x, y: at.y, z: at.z, big: !!f.tank });
      if (f.tank) blast(s, at.x, at.z, TANK.reach, TANK.speed);
      else { shove(at, at.vx, 10, at.vz); blast(s, at.x, at.z, FUEL.reach, FUEL.speed, at); }
    }
    if (s.phase === 'roll') {
      var rocks = s.props.concat(b);
      for (i = 0; i < rocks.length; i++) { o = rocks[i]; if (o.type !== 'rock' || o.state !== 'roll') continue; move(s, o, rocks); moving++; if (o.z < front && hypot(o.vx, o.vz) > 8) front = o.z; }
      race(s, front);
    }
    // And the wrecks knock the rest about
    for (i = 0; i < cars.length; i++) {
      o = cars[i]; if (o.state === 'rest') o.still += DT; if (o.state !== 'fly') continue;
      flyWreck(s, o); moving++; scatter(s, o);
    }
    for (i = 0; i < cars.length; i++) {
      o = cars[i]; if (o.state !== 'fly' && o.state !== 'rest') continue;
      for (j = 0; j < cars.length; j++) {
        c = cars[j]; if (c === o || c.state === 'gone') continue;
        if (c.state !== 'drive' && (j < i || o.state === 'rest' && c.state === 'rest')) continue; // Each pair once
        dx = c.x - o.x; dz = c.z - o.z; if (dx * dx + dz * dz > CRASH.wide * CRASH.wide || Math.abs(c.y - o.y) > 2.5) continue;
        d = hypot(dx, dz) || 0.01; collide(s, o, c, dx / d, dz / d, d);
      }
    }
    // It's over when nothing's moving
    if (s.phase === 'roll' && !moving && !s.fuses.length) s.quiet += DT; else s.quiet = 0;
    if (s.quiet > 1 || s.rolled > 48) { s.over = true; s.phase = 'over'; s.events.push({ type: 'over' }); }
    return s;
  }

  return { DT: DT, OVAL: OVAL, AIM: AIM, BALL: BALL, STEER: STEER, ROCK: ROCK, TANK: TANK, CRASH: CRASH, FUEL: FUEL, LINE: LINE, KINDS: KINDS, TREE: TREE, CRAG: CRAG, HILL: HILL, TOP: TOP, BOTTOM: BOTTOM, WIDE: WIDE, LIP: LIP, MAPS: MAPS, ORDER: ORDER, shape: shape, river: river, trail: trail, create: create, step: step, ground: ground, height: height, routes: routes, place: place, multiplier: multiplier };
})();
