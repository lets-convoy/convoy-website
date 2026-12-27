// The rules of Rockfall, with no drawing and no page access, so scripts can play them.
//   const s = ROCKFALL.create('imogene')
//   ROCKFALL.step(s, { steer: -1 to 1, go: true once to let go, boom: true to ignite or hop })   one step of DT seconds
// There is no chance in it: the same input always gives the same run.
// On the map x is right and -z is downhill. Distances are meters.
window.ROCKFALL = (function () {
  'use strict';

  // ---------- Tuning ----------

  var DT = 1 / 60, G = 9.8;
  var BALL = {
    r: 3.8, push: 24, top: 38, // radius, the shove it starts with, and the fastest it goes
    roll: 0.7, drag: 0.0022,   // what slows it: the ground, and the air
    steer: 11,                 // how hard it can be leaned sideways, m/s²
    hit: 0.965,                // the share of its speed it keeps after going through a side by side
    bounce: 0.22, rest: 1.3    // and it's at rest below this speed
  };
  var BOOM = {
    need: [8, 13, 18, 24],     // how much oil and gas it takes to be worth lighting, each time
    splash: 0.4,               // what a wreck it didn't hit itself splashes on it, next to 1 for one it did
    reach: 30, speed: 19,      // how far the bang at take off reaches, and how hard it throws
    fly: 1.8, steer: 22,       // seconds in the air, and how hard the landing spot can be moved
    slam: 22, after: 1.0               // how far the landing reaches, and the slow moment after it
  };
  // Before the boulder is covered enough to light, it can still hop back into the thick of it, once it has slowed
  var HOP = { dry: 3, slow: 12, fly: 1.3, slam: 11, speed: 14, wait: 4 };
  // The boulder runs along a trail cut into a cliff above the crossing, and you choose when to go over
  var AIM = { x: -250, wait: 20 };  // where along the trail it waits, from the middle of the crossing
  var LEDGE = {
    z: 100,                 // how far uphill of the crossing the middle of the trail runs
    high: 34,               // and how far above it
    push: 18, accel: 4.5, top: 32,
    steer: 30,              // how hard it can be leaned toward the edge or the mountain, m/s²
    grip: 0.6,              // how much it follows the trail by itself
    end: 125,               // where the trail gives out, and over it goes anyway
    gap: 7                  // how far apart the boulders it has gathered follow
  };
  // Going over: thrown out from the cliff and up a little
  var DROP = { out: 45, up: 8, steer: 8, slam: 11, speed: 16, rock: 12 };
  var HEAD = 9; // seconds the traffic has been going when the run begins, so there's something to aim at
  // What's out there. value: what wrecking one does in damage. A hauler carries fuel, and goes up a moment later
  var KINDS = {
    two: { value: 12000, length: 3.0 },
    four: { value: 18000, length: 3.9 },
    hauler: { value: 25000, length: 4.4 }
  };
  var FUEL = { fuse: 0.7, reach: 13, speed: 17 };
  // Things lying about the crossing that add to it. A loose boulder rolls through whatever's there once something sets it
  // going. A stack of fuel drums goes up when anything touches it
  var ROCK = { r: 2.4, wake: 5, give: 1.15, grip: 2.2, hurt: 6 }; // wake: how hard a knock starts it. hurt: how fast it has to go to wreck
  var TANK = { r: 2.2, reach: 20, speed: 21, worth: 30000 };
  // How side by sides knock about. wide: how near two have to be to touch. springy: how much of a knock comes back
  var CRASH = { wide: 4.2, springy: 0.75, grip: 7, hard: 7, fresh: 1.0 }; // hard: the speed a wreck needs to wreck another. fresh: seconds a stopped one still causes a pile-up
  var COMBO = { time: 2.5, step: 0.2, most: 4 };
  // The ground around each crossing is shaped into a shallow bowl, so everything knocked about stays in play
  var BOWL = { flat: 85, full: 125, edge: 200, tilt: 0.04, rim: 13, lip: 105 }; // rim: how high the sides are at `flat`. Flat in the middle, steep at the edge, so what rolls out rolls back
  var BOUNDS = { x: 350, low: -415, high: 380 };

  // ---------- The traffic ----------
  // Every stream goes through the one crossing. Places are in meters from its middle: right, then toward the boulder.
  // ['go', start second, how many, speed m/s, gap seconds, points] drives its points once.
  // ['ring', start, how many, speed, gap, [x, z, radius, turns]] circles, doing donuts.
  var MAPS = {
    imogene: {
      name: 'Imogene Pass', about: 'Six trails’ worth of traffic, one meadow.', look: 'alpine', at: [85, 40],
      ledge: { half: 11, swing: 6, wave: 150, perch: [[-215, -6], [-180, 7], [-150, -7], [-118, 6], [-88, -7], [-55, 7], [-20, -6], [25, 6]] },
      rocks: [[-27, -2], [28, 3], [-2, -46], [44, -40]], tanks: [[0, -24], [-44, 40], [46, 36]],
      packs: [
        ['go', 0, 12, 10, 2.4, [[-170, -18], [-60, -16], [60, -12], [170, -14]]],
        ['go', 0, 12, 10, 2.4, [[170, 18], [60, 16], [-60, 12], [-170, 14]]],
        ['go', 0, 12, 10, 2.4, [[-18, -170], [-16, -60], [-12, 60], [-14, 160]]],
        ['go', 0, 12, 10, 2.4, [[18, 160], [16, 60], [12, -60], [14, -170]]],
        ['go', 0, 11, 10, 2.6, [[-125, -125], [-35, -30], [35, 30], [125, 125]]],
        ['go', 0, 11, 10, 2.6, [[125, -125], [30, -35], [-30, 35], [-125, 125]]],
        ['ring', 0, 8, 9, 0.8, [0, 0, 33, 1.8]],
        ['ring', 0, 3, 7, 1.2, [0, 0, 8, 5.8]]
      ]
    },
    blackbear: {
      name: 'Black Bear Pass', about: 'First snow, and two rings of donuts.', look: 'snow', at: [90, 40],
      ledge: { half: 10, swing: 8, wave: 130, perch: [[-218, 6], [-188, -6], [-158, 6], [-125, -6], [-95, 6], [-62, -6], [-28, 6], [15, -5]] },
      rocks: [[0, 34], [0, -34], [-52, -6], [52, 6]], tanks: [[-24, -8], [24, 12], [-4, -58]],
      packs: [
        ['go', 0, 12, 10, 2.4, [[-170, -40], [-80, -28], [0, 0], [80, 28], [170, 40]]],
        ['go', 0, 12, 10, 2.4, [[170, -40], [80, -28], [0, 0], [-80, 28], [-170, 40]]],
        ['go', 0, 12, 11, 2.2, [[-170, 6], [-90, -22], [-30, 14], [30, -14], [90, 22], [170, -6]]],
        ['go', 0, 12, 10, 2.4, [[-6, 165], [20, 80], [-20, 20], [20, -40], [-6, -170]]],
        ['go', 0, 11, 9, 2.6, [[60, -160], [34, -60], [28, 20], [44, 80], [90, 145]]],
        ['go', 0, 11, 9, 2.6, [[-90, 145], [-44, 80], [-28, 20], [-34, -60], [-60, -160]]],
        ['ring', 0, 6, 9, 0.9, [-24, -8, 21, 2.9]],
        ['ring', 0, 6, 9, 0.9, [24, 12, 21, 2.9]]
      ]
    },
    ophir: {
      name: 'Ophir Pass', about: 'A rocky bowl where five tracks meet.', look: 'talus', at: [-90, 0],
      ledge: { half: 9, swing: 7, wave: 130, perch: [[-210, -5], [-182, 5], [-152, -5], [-122, 5], [-92, -5], [-64, 5], [-32, -5], [10, 4]] },
      rocks: [[-29, -10], [29, 10], [-10, 29], [10, -29], [-48, 20]], tanks: [[0, -52], [48, -20], [-30, 44]],
      packs: [
        ['go', 0, 12, 11, 2.2, [[-170, 0], [-60, 0], [60, 0], [170, 0]]],
        ['go', 0, 12, 11, 2.2, [[-52, -162], [-19, -58], [19, 58], [50, 155]]],
        ['go', 0, 12, 11, 2.2, [[138, -100], [49, -35], [-49, 35], [-138, 100]]],
        ['go', 0, 12, 11, 2.2, [[138, 100], [49, 35], [-49, -35], [-138, -100]]],
        ['go', 0, 12, 11, 2.2, [[-50, 155], [-19, 58], [19, -58], [52, -162]]],
        ['ring', 0, 9, 9, 0.8, [0, 0, 38, 1.6]],
        ['ring', 0, 6, 8, 0.9, [0, 0, 20, 2.7]],
        ['ring', 0, 2, 7, 1.6, [0, 0, 7, 6.7]]
      ]
    }
  };
  var ORDER = ['imogene', 'blackbear', 'ophir'];
  // Set by a search (tools/starts.js) so the streams weave through each other without touching
  var STARTS = {
    imogene: [1, 2.3, 0.5, 0.1, 0.8, 2, 2.4, 0],
    blackbear: [0.9, 2.1, 1.8, 0.1, 2.5, 0, 0, 0],
    ophir: [0.5, 1.6, 1.3, 0.1, 0.1, 0, 0.2, 3.9]
  };

  // ---------- The ground ----------

  // 1 up to `full`, easing to 0 at `none`
  function fade(v, full, none) { var k = Math.max(0, Math.min(1, (none - v) / (none - full))); return k * k * (3 - 2 * k); }
  var grounds = {};
  function ground(id) {
    if (grounds[id]) return grounds[id];
    var L = window.ROCKFALL_LAND[id], raw = atob(L.h), n = Math.round(2 * L.half / L.cell) + 1, h = new Float32Array(n * n), at = MAPS[id].at;
    for (var i = 0; i < n * n; i++) h[i] = (raw.charCodeAt(i * 2) + raw.charCodeAt(i * 2 + 1) * 256) / 10;
    var g = { n: n, h: h, cell: L.cell, half: L.half, trail: path(L.trail), x: at[0], z: at[1] }, middle = height(g, at[0], at[1]);
    for (var j = 0; j < n; j++) for (var k = 0; k < n; k++) {
      var dx = k * L.cell - L.half - at[0], dz = j * L.cell - L.half - at[1], r = Math.hypot(dx, dz);
      var bowl = middle + BOWL.tilt * dz + BOWL.rim * Math.min(1, r * r / (BOWL.flat * BOWL.flat));
      h[j * n + k] += (bowl - h[j * n + k]) * fade(r, BOWL.full, BOWL.edge);
      // Under the cliff the ground stays low, and behind the trail the mountain goes straight up
      var along = fade(-dx, -AIM.x + 30, -AIM.x + 80) * fade(dx, LEDGE.end + 50, LEDGE.end + 110);
      if (dz > -90 && dz < 260) {
        var low = Math.min(h[j * n + k], middle + BOWL.rim + 3), up = middle + LEDGE.high + 4 + Math.max(0, dz - 112) * 0.55, shaped = low + (up - low) * (1 - fade(dz, 106, 122));
        h[j * n + k] += (shaped - h[j * n + k]) * along * (1 - fade(dz, -90, -30)) * fade(dz, 190, 260);
      }
    }
    return (grounds[id] = g);
  }
  // The same two triangles for each square that are drawn, so nothing floats or sinks
  function height(g, x, z) {
    var fx = Math.max(0, Math.min(g.n - 1.001, (x + g.half) / g.cell)), fz = Math.max(0, Math.min(g.n - 1.001, (z + g.half) / g.cell)), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, h = g.h, n = g.n, a = h[j * n + i], b = h[j * n + i + 1], c = h[(j + 1) * n + i], d = h[(j + 1) * n + i + 1];
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }
  // How fast it rises toward +x and +z, smoothed over a few meters so the boulder doesn't catch on edges
  function slope(g, x, z, out) { var e = 4; out.x = (height(g, x + e, z) - height(g, x - e, z)) / (2 * e); out.z = (height(g, x, z + e) - height(g, x, z - e)) / (2 * e); return out; }

  // A line of points that can be asked where it is, d meters along
  function path(pts) {
    var at = [0]; for (var i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return { pts: pts, at: at, len: at[at.length - 1] };
  }
  function along(p, d, out) {
    d = Math.max(0, Math.min(p.len - 0.001, d)); var i = out.i && p.at[out.i] <= d ? out.i : 0; while (p.at[i + 1] < d) i++;
    var a = p.pts[i], b = p.pts[i + 1], k = (d - p.at[i]) / (p.at[i + 1] - p.at[i] || 1);
    out.i = i; out.x = a[0] + (b[0] - a[0]) * k; out.z = a[1] + (b[1] - a[1]) * k; out.head = Math.atan2(b[0] - a[0], -(b[1] - a[1])); return out;
  }
  // Rounds off the corners of a route
  function curve(pts) {
    var out = [];
    for (var i = 0; i < pts.length - 1; i++) {
      var a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)];
      for (var k = 0; k < 8; k++) { var t = k / 8; out.push([0, 1].map(function (n) { return 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t); })); }
    }
    out.push(pts[pts.length - 1]); return out;
  }
  function ring(x, z, r, turns) { var out = []; for (var i = 0; i <= turns * 24; i++) { var a = i / 24 * Math.PI * 2; out.push([x + Math.cos(a) * r, z + Math.sin(a) * r]); } return out; }

  // The far ends of the tracks toward the cliff are drawn in, to turn around short of it
  function clear(z) { return z > 30 ? 30 + (z - 30) * 0.36 : z; }

  // The trail along the cliff: where its middle is (meters uphill of the crossing) x meters across from it, and how high
  function shelf(id, x) { var c = MAPS[id].ledge; return LEDGE.z + c.swing * Math.sin(x / c.wave * Math.PI * 2); }
  function shelfHeight(g) { return height(g, g.x, g.z) + LEDGE.high; }
  // Where something going over from here would come down
  function landing(g, x, y, z, vx) {
    var fall = DROP.up, pull = G * 2.4, floor = height(g, g.x, g.z) + BALL.r, t = (fall + Math.sqrt(fall * fall + 2 * pull * Math.max(0, y - floor))) / pull;
    return { x: x + vx * t, z: z - DROP.out * t, t: t };
  }

  var routeCache = {};
  function routes(id) {
    var at = MAPS[id].at;
    return routeCache[id] || (routeCache[id] = MAPS[id].packs.map(function (p) {
      var q = p[5]; return path(p[0] === 'ring' ? ring(at[0] + q[0], at[1] + q[1], q[2], q[3]) : curve(q.map(function (v) { return [at[0] + v[0], at[1] + clear(v[1])]; })));
    }));
  }

  // ---------- A run ----------

  // Props stand beside the tracks, not on them, or the traffic would set everything off by itself
  function beside(lines, x, z) {
    var pts = [];
    lines.forEach(function (l) { for (var d = 0; d < l.len; d += 3) { var q = along(l, d, {}); if (Math.hypot(q.x - x, q.z - z) < 24) pts.push([q.x, q.z]); } });
    for (var r = 0; r <= 12; r += 1) for (var k = 0; k < 16; k++) {
      var px = x + Math.cos(k / 16 * Math.PI * 2) * r, pz = z + Math.sin(k / 16 * Math.PI * 2) * r;
      if (pts.every(function (p) { return Math.hypot(p[0] - px, p[1] - pz) > 4.4; })) return [px, pz];
    }
    return [x, z];
  }
  function props(g, map, lines) {
    var out = [];
    [['rock', map.rocks], ['tank', map.tanks]].forEach(function (k) {
      k[1].forEach(function (v) { var p = beside(lines, g.x + v[0], g.z + v[1]); out.push({ type: k[0], x: p[0], z: p[1], y: height(g, p[0], p[1]), vx: 0, vy: 0, vz: 0, state: 'sit' }); });
    });
    return out;
  }

  function create(id) {
    var g = ground(id), lines = routes(id), cars = [], starts = STARTS[id] || [];
    MAPS[id].packs.forEach(function (p, n) {
      for (var k = 0; k < p[2]; k++) {
        var i = cars.length, kind = (i * 5) % 11 === 3 ? 'hauler' : (i * 7) % 5 < 2 ? 'four' : 'two';
        cars.push({ i: i, pack: n, line: lines[n], start: (starts[n] !== undefined ? starts[n] : p[1]) + k * p[4], speed: p[3], kind: kind, state: 'wait', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, head: 0, roll: 0, pitch: 0, spin: 0, chain: 0, age: 0, still: 0, was: {} });
      }
    });
    // The three that stayed on the trail, crawling along the part nearest the crossing
    var near = 0, least = Infinity; for (var d = 0; d < g.trail.len; d += 8) { var q = along(g.trail, d, {}), far = Math.hypot(q.x - g.x, q.z - g.z); if (far < least) { least = far; near = d; } }
    var crew = ['rust', 'slate', 'ochre'].map(function (name, k) { var d = Math.max(0, near - 80) + (2 - k) * 11; return { name: name, d: d, from: d, state: 'drive', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, head: 0, roll: 0, pitch: 0, spin: 0, age: 0, still: 0, was: {} }; });
    var s = {
      map: id, g: g, t: 0, phase: 'aim', over: false, cars: cars, crew: crew,
      ball: { x: g.x + AIM.x, y: 0, z: g.z + shelf(id, AIM.x), vx: 0, vy: 0, vz: 0, air: false, resting: false, ledge: true, inside: false, landed: false },
      rt: 0, hops: 0, train: [], trail: [],
      props: props(g, MAPS[id], lines), score: 0, wrecked: 0, escaped: 0, fines: 0, total: cars.length, meter: 0, need: BOOM.need[0], booms: 0, after: 0, hopIn: 1, dry: 0, left: 0, leap: null, fuses: [], combo: 0, comboT: 0, best: 0, quiet: 0, events: []
    };
    s.ball.y = shelfHeight(g) + BALL.r;
    // The boulders perched along the way
    MAPS[id].ledge.perch.forEach(function (v) { s.props.push({ type: 'rock', x: g.x + v[0], z: g.z + shelf(id, v[0]) + v[1] * MAPS[id].ledge.half / 9, y: shelfHeight(g), vx: 0, vy: 0, vz: 0, state: 'perch' }); });
    crew.forEach(function (c) { drive(s, c, c.d, g.trail); });
    return s;
  }

  function drive(s, c, d, line) {
    along(line, d, c.was); c.x = c.was.x; c.z = c.was.z; c.head = c.was.head; c.y = height(s.g, c.x, c.z);
  }
  function multiplier(combo) { return Math.min(COMBO.most, 1 + Math.max(0, combo - 1) * COMBO.step); }

  // A side by side is done for. vx, vy, vz: how it's sent flying. chain: how many wrecks deep this is from the boulder
  function wreck(s, c, vx, vy, vz, chain, by) {
    if (c.state !== 'drive') return shove(c, vx, vy, vz);
    s.dry = 0;
    c.state = 'fly'; c.age = 0; c.air = 0; c.vx = vx; c.vy = vy; c.vz = vz; c.spin = 3 + (c.i === undefined ? 1 : (c.i * 13) % 7) * 0.7; c.y += 0.4;
    if (c.name) { // One of the good ones
      s.fines++; s.meter = 0; s.combo = 0; s.events.push({ type: 'fine', x: c.x, y: c.y, z: c.z, name: c.name }); return;
    }
    c.chain = chain; s.wrecked++; s.combo = s.comboT > 0 ? s.combo + 1 : 1; s.comboT = COMBO.time; s.best = Math.max(s.best, s.combo);
    var worth = Math.round(KINDS[c.kind].value * multiplier(s.combo) / 100) * 100; s.score += worth;
    // What it hits smears oil and gas on the boulder
    if (s.meter < s.need) { s.meter = Math.min(s.need, s.meter + (by === 'boulder' || by === 'wall' ? 1 : BOOM.splash)); if (s.meter > s.need - 0.01) { s.meter = s.need; s.events.push({ type: 'full' }); } }
    if (c.kind === 'hauler') s.fuses.push({ t: FUEL.fuse, car: c });
    s.events.push({ type: 'wreck', x: c.x, y: c.y, z: c.z, worth: worth, combo: s.combo, by: by, kind: c.kind });
  }
  // A wreck that's hit again slides off again
  function shove(c, vx, vy, vz) {
    if (c.state === 'rest') { c.state = 'fly'; c.age = 0; c.air = 0; c.y += 0.1; }
    c.vx = vx; c.vy = Math.max(c.vy, vy * 0.5); c.vz = vz; c.spin = Math.max(c.spin, Math.min(6, Math.hypot(vx, vz) * 0.25));
  }

  function roll(s, p, vx, vz) {
    if (p.state === 'sit') s.events.push({ type: 'loose', x: p.x, y: p.y, z: p.z });
    p.state = 'roll'; p.vx = vx; p.vz = vz; var sp = Math.hypot(vx, vz); if (sp > 30) { p.vx *= 30 / sp; p.vz *= 30 / sp; }
  }
  function ignite(s, p) {
    if (p.state !== 'sit') return;
    p.state = 'gone'; s.score += TANK.worth; s.fuses.push({ t: 0.15, tank: p });
  }
  function aloft(p) { return p.state === 'perch' || p.state === 'held' || p.state === 'fall'; }
  // A rolling boulder, and whatever's in its way
  function rollRocks(s) {
    var g = s.g, moving = 0, all = s.cars.concat(s.crew);
    s.props.forEach(function (p) {
      if (p.state !== 'roll') return;
      slope(g, p.x, p.z, tilt); p.vx -= tilt.x * G * 0.72 * DT; p.vz -= tilt.z * G * 0.72 * DT;
      var sp = Math.hypot(p.vx, p.vz), slow = ROCK.grip * DT, k = sp > slow ? (sp - slow) / sp : 0; p.vx *= k; p.vz *= k; sp *= k;
      p.x += p.vx * DT; p.z += p.vz * DT; p.y = height(g, p.x, p.z);
      if (Math.hypot(p.x - g.x, p.z - g.z) > BOWL.flat) { var d = Math.hypot(p.x - g.x, p.z - g.z), nx = (p.x - g.x) / d, nz = (p.z - g.z) / d, out = p.vx * nx + p.vz * nz; if (out > 0) { p.vx -= nx * out * 1.6; p.vz -= nz * out * 1.6; } }
      if (sp < 1) { p.state = 'sit'; p.vx = p.vz = 0; return; }
      moving++;
      all.forEach(function (c) {
        if (c.state === 'wait' || c.state === 'gone') return;
        var dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz); if (d > ROCK.r + 2 || Math.abs(c.y - p.y) > 3) return;
        var nx = dx / (d || 1), nz = dz / (d || 1), into = p.vx * nx + p.vz * nz;
        if (sp > ROCK.hurt && (c.state === 'drive' || into > 4)) { wreck(s, c, p.vx * 0.8 + nx * 9, 4, p.vz * 0.8 + nz * 9, 1, 'rock'); p.vx *= 0.93; p.vz *= 0.93; }
        else if (c.state === 'drive') wreck(s, c, nx * 7, 3, nz * 7, 2, 'pileup');
      });
      s.props.forEach(function (q) {
        if (q === p || q.state === 'gone' || aloft(q)) return;
        var dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz), near = ROCK.r + (q.type === 'rock' ? ROCK.r : TANK.r); if (d > near) return;
        if (q.type === 'tank') return ignite(s, q);
        var nx = dx / (d || 1), nz = dz / (d || 1), into = (p.vx - q.vx) * nx + (p.vz - q.vz) * nz; if (into <= 0.5) return;
        roll(s, q, q.vx + nx * into * 0.9, q.vz + nz * into * 0.9); p.vx -= nx * into * 0.9; p.vz -= nz * into * 0.9;
      });
    });
    // Wrecks and the boulder set them off
    var b = s.ball, bs = Math.hypot(b.vx, b.vz);
    s.props.forEach(function (p) {
      if (p.state === 'gone' || aloft(p)) return;
      var reach = p.type === 'rock' ? ROCK.r : TANK.r, dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz) || 1;
      if (s.phase === 'roll' && d < reach + BALL.r && Math.abs(p.y + reach - b.y) < BALL.r + 3 && bs > 3) {
        if (p.type === 'tank') ignite(s, p);
        else if (b.vx * dx + b.vz * dz > 0) { roll(s, p, b.vx * ROCK.give + dx / d * 8, b.vz * ROCK.give + dz / d * 8); b.vx *= 0.88; b.vz *= 0.88; s.events.push({ type: 'thud', x: p.x, y: p.y, z: p.z, hard: 16 }); }
      }
      all.forEach(function (c) {
        if (c.state !== 'fly') return;
        var cx = p.x - c.x, cz = p.z - c.z, cd = Math.hypot(cx, cz); if (cd > reach + 2 || Math.abs(c.y - p.y) > 3.5) return;
        var sp = Math.hypot(c.vx, c.vz), nx = cx / (cd || 1), nz = cz / (cd || 1);
        if (p.type === 'tank') { if (sp > 2) ignite(s, p); return; }
        if (c.vx * nx + c.vz * nz <= 0) return;
        if (sp > ROCK.wake && p.state === 'sit') { roll(s, p, c.vx * 0.75 + nx * 4, c.vz * 0.75 + nz * 4); shove(c, c.vx * 0.3 - nx * 5, 2, c.vz * 0.3 - nz * 5); }
        else shove(c, c.vx - nx * (c.vx * nx + c.vz * nz) * 1.6, 1, c.vz - nz * (c.vx * nx + c.vz * nz) * 1.6); // Bounces off
      });
    });
    return moving;
  }

  // Everything within reach of (x, z) is thrown outward
  function blast(s, x, z, reach, speed, by, but) {
    s.props.forEach(function (p) {
      if (p.state === 'gone' || aloft(p)) return;
      var dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz); if (d > reach) return;
      if (p.type === 'tank') ignite(s, p); else roll(s, p, dx / (d || 1) * speed, dz / (d || 1) * speed);
    });
    s.cars.concat(s.crew).forEach(function (c) {
      if (c === but || c.state === 'wait' || c.state === 'gone') return;
      var dx = c.x - x, dz = c.z - z, d = Math.hypot(dx, dz); if (d > reach) return;
      var k = speed * (1 - d / reach * 0.45) / (d || 1); wreck(s, c, dx * k, 7, dz * k, 1, by);
    });
  }

  // Where they're thickest, a moment from now
  function crowd(s) {
    var best = 1, x = s.g.x, z = s.g.z, live = s.cars.filter(function (c) { return c.state === 'drive' && Math.hypot(c.x - s.g.x, c.z - s.g.z) < 110; });
    live.forEach(function (a) {
      var n = 0; live.forEach(function (c) { if (Math.hypot(a.x - c.x, a.z - c.z) < 18) n++; });
      if (n > best) { best = n; x = a.x + Math.sin(a.head) * a.speed * BOOM.fly * 0.5; z = a.z - Math.cos(a.head) * a.speed * BOOM.fly * 0.5; }
    });
    return { x: x, z: z };
  }

  // The boulder blows up, and leaps for the thick of it
  function boom(s) {
    var b = s.ball;
    s.events.push({ type: 'boom', x: b.x, y: b.y, z: b.z });
    s.booms++; s.meter = 0; s.need = BOOM.need[Math.min(s.booms, BOOM.need.length - 1)];
    blast(s, b.x, b.z, BOOM.reach, BOOM.speed, 'boom');
    leap(s, BOOM.fly, false); s.after = BOOM.fly + BOOM.after;
  }
  function leap(s, T, small) {
    var b = s.ball, to = crowd(s);
    b.vx = (to.x - b.x) / T; b.vz = (to.z - b.z) / T; b.vy = (height(s.g, to.x, to.z) + BALL.r - b.y + 0.5 * G * 2.4 * T * T) / T;
    b.air = true; b.resting = false; b.y += 0.5; s.leap = { t: 0, x: to.x, z: to.z, fly: T, small: small }; s.hopIn = HOP.wait;
  }
  // Whether pressing the button would do anything now: 'ignite', 'hop' or ''
  function can(s) {
    var b = s.ball;
    if (s.phase !== 'roll') return '';
    if (b.ledge) return s.rt > 1 ? 'drop' : '';
    if (s.leap) return '';
    if (s.meter >= s.need) return 'ignite';
    return b.inside && !s.hops && s.hopIn <= 0 && s.left > 3 && (s.dry > HOP.dry || b.resting || Math.hypot(b.vx, b.vz) < HOP.slow || Math.hypot(b.x - s.g.x, b.z - s.g.z) > BOWL.flat) ? 'hop' : '';
  }

  var tilt = { x: 0, z: 0 };
  function rollBall(s, input) {
    var b = s.ball, g = s.g, steer = Math.max(-1, Math.min(1, input.steer || 0));
    if (s.after > 0) s.after = Math.max(0, s.after - DT);
    if (b.resting) return;
    if (b.ledge) return rollLedge(s, steer);
    if (s.leap) {
      // In the air after a bang: leaning moves where it comes down
      s.leap.t += DT; b.vx += steer * (s.leap.drop ? DROP.steer : BOOM.steer) * DT; s.leap.x = b.x + b.vx * Math.max(0, s.leap.fly - s.leap.t); s.leap.z = b.z + b.vz * Math.max(0, s.leap.fly - s.leap.t);
      b.vy -= G * 2.4 * DT; b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT;
      var down = height(g, b.x, b.z) + BALL.r;
      if (b.y <= down && b.vy < 0) {
        var small = s.leap.small, dropped = s.leap.drop; b.y = down; if (dropped) b.landed = true; b.air = false; b.vy = 0; b.vx *= 0.5; b.vz *= 0.5; s.leap = null; s.after = small ? 0 : BOOM.after;
        s.events.push({ type: 'slam', x: b.x, y: b.y, z: b.z, small: small });
        blast(s, b.x, b.z, dropped ? DROP.slam : small ? HOP.slam : BOOM.slam, dropped ? DROP.speed : small ? HOP.speed : BOOM.speed * 1.15, 'slam');
      }
      return;
    }
    var sp = Math.hypot(b.vx, b.vz);
    if (sp > 0.5) {
      var rx = -b.vz / sp, rz = b.vx / sp;
      // Leaning turns it. It doesn't make it faster
      var side = steer * (b.vz > 0 ? -1 : 1) * BALL.steer * (b.air ? 0.3 : 1);
      b.vx += rx * side * DT; b.vz += rz * side * DT;
      var now = Math.hypot(b.vx, b.vz); b.vx *= sp / now; b.vz *= sp / now;
    }
    slope(g, b.x, b.z, tilt);
    if (!b.air) {
      var pull = G * 0.72 / (1 + tilt.x * tilt.x + tilt.z * tilt.z);
      b.vx -= tilt.x * pull * DT; b.vz -= tilt.z * pull * DT;
      sp = Math.hypot(b.vx, b.vz);
      var slow = (BALL.roll + BALL.drag * sp * sp) * DT, k = sp > slow ? (sp - slow) / sp : 0; b.vx *= k; b.vz *= k;
    }
    sp = Math.hypot(b.vx, b.vz); if (sp > BALL.top) { b.vx *= BALL.top / sp; b.vz *= BALL.top / sp; }
    b.x += b.vx * DT; b.z += b.vz * DT;
    // The sides of the bowl turn it back into them
    var far = Math.hypot(b.x - g.x, b.z - g.z);
    if (far < BOWL.flat - 12) b.inside = true;
    else if (b.inside) { var nx = (b.x - g.x) / far, nz = (b.z - g.z) / far, out = b.vx * nx + b.vz * nz; if (out > 0) { b.vx -= nx * out * 1.5; b.vz -= nz * out * 1.5; } }
    if (Math.abs(b.x) > BOUNDS.x) { b.x = Math.sign(b.x) * BOUNDS.x; b.vx *= -0.4; }
    if (b.z > BOUNDS.high) { b.z = BOUNDS.high; b.vz *= -0.4; }
    var floor = height(g, b.x, b.z) + BALL.r, follow = (tilt.x * b.vx + tilt.z * b.vz);
    if (b.air) {
      b.vy -= G * 1.3 * DT; b.y += b.vy * DT;
      if (b.y <= floor) {
        // Coming down: what's left of the fall bounces
        var into = follow - b.vy; b.y = floor;
        if (into > 5) { b.vy = follow + into * BALL.bounce; s.events.push({ type: 'thud', x: b.x, y: b.y, z: b.z, hard: into }); } else { b.air = false; b.vy = follow; }
      }
    } else {
      // The ground falls away faster than the boulder can: it's flying
      var fall = b.vy - G * 1.3 * DT;
      if (b.y + fall * DT > floor + 0.08) { b.air = true; b.vy = fall; b.y += fall * DT; } else { b.vy = (floor - b.y) / DT; b.y = floor; }
    }
    if (b.z < BOUNDS.low || (!b.air && Math.hypot(b.vx, b.vz) < BALL.rest)) {
      b.z = Math.max(b.z, BOUNDS.low); b.resting = true; b.air = false; b.y = height(g, b.x, b.z) + BALL.r; b.vx = b.vy = b.vz = 0; s.events.push({ type: 'stop' });
    }
  }

  // Along the cliff. Lean toward the edge or the mountain to knock the perched boulders loose, and they follow
  function rollLedge(s, steer) {
    var b = s.ball, g = s.g, x = b.x - g.x, half = MAPS[s.map].ledge.half, turn = shelf(s.map, x + 1) - shelf(s.map, x);
    b.vx = Math.min(LEDGE.top, b.vx + LEDGE.accel * DT);
    b.vz += (steer * LEDGE.steer - (b.vz - turn * b.vx) * LEDGE.grip) * DT;
    b.x += b.vx * DT; b.z += b.vz * DT; b.y = shelfHeight(g) + BALL.r;
    var off = b.z - g.z - shelf(s.map, b.x - g.x);
    if (off > half) { b.z -= off - half; b.vz = -Math.abs(b.vz) * 0.3; b.vx *= 0.985; s.events.push({ type: 'scrape', x: b.x, y: b.y, z: b.z }); }
    s.trail.push([b.x, b.z]); if (s.trail.length > 600) s.trail.shift();
    s.props.forEach(function (p) {
      if (p.state !== 'perch' || Math.hypot(p.x - b.x, p.z - b.z) > BALL.r + ROCK.r) return;
      p.state = 'held'; s.train.push(p); s.events.push({ type: 'grab', x: p.x, y: p.y, z: p.z, n: s.train.length });
    });
    // What it has gathered comes along behind, over the same ground
    var i = s.trail.length - 1, gone = 0;
    s.train.forEach(function (p, k) {
      while (i > 0 && gone < LEDGE.gap * (k + 1)) { gone += Math.hypot(s.trail[i][0] - s.trail[i - 1][0], s.trail[i][1] - s.trail[i - 1][1]); i--; }
      p.x = s.trail[i][0]; p.z = s.trail[i][1]; p.y = shelfHeight(g);
    });
    if (off < -half) drop(s, 'edge'); else if (x > LEDGE.end) drop(s, 'end');
  }
  // Over it goes, and everything it has gathered with it
  function drop(s, why) {
    var b = s.ball, g = s.g, to = landing(g, b.x, b.y, b.z, b.vx);
    b.ledge = false; b.air = true; b.vz = -DROP.out; b.vy = DROP.up; s.leap = { t: 0, x: to.x, z: to.z, fly: to.t, small: true, drop: true };
    s.train.forEach(function (p) { p.state = 'fall'; p.vx = b.vx; p.vz = -DROP.out; p.vy = DROP.up; p.y += ROCK.r; });
    s.events.push({ type: 'drop', x: b.x, y: b.y, z: b.z, why: why, with: s.train.length });
  }
  // A gathered boulder on its way down
  function fall(s) {
    var g = s.g, moving = 0;
    s.train.forEach(function (p) {
      if (p.state !== 'fall') return;
      moving++; p.vy -= G * 2.4 * DT; p.x += p.vx * DT; p.y += p.vy * DT; p.z += p.vz * DT;
      var floor = height(g, p.x, p.z); if (p.y > floor || p.vy > 0) return;
      p.y = floor; roll(s, p, p.vx * 0.55, p.vz * 0.55); s.events.push({ type: 'slam', x: p.x, y: p.y, z: p.z, small: true });
      blast(s, p.x, p.z, DROP.rock, DROP.speed, 'rock');
    });
    return moving;
  }

  function flyWreck(s, c) {
    c.age += DT; c.still = 0;
    var g = s.g;
    c.vy -= G * 1.6 * DT; c.x += c.vx * DT; c.y += c.vy * DT; c.z += c.vz * DT;
    var floor = height(g, c.x, c.z);
    if (c.y <= floor) {
      slope(g, c.x, c.z, tilt); c.y = floor; var into = tilt.x * c.vx + tilt.z * c.vz - c.vy; c.vy = tilt.x * c.vx + tilt.z * c.vz + (into > 7 ? into * 0.3 : 0);
      c.vx -= tilt.x * G * 0.5 * DT; c.vz -= tilt.z * G * 0.5 * DT;
      var sp = Math.hypot(c.vx, c.vz), slow = CRASH.grip * DT, k = sp > slow ? (sp - slow) / sp : 0; c.vx *= k; c.vz *= k; c.spin *= 0.96; c.air += DT;
      if (sp < 0.8 || c.age > 9) { c.state = 'rest'; c.vx = c.vy = c.vz = c.spin = 0; c.roll = Math.round(c.roll / (Math.PI / 2)) * (Math.PI / 2); c.pitch = 0; return; }
    }
    c.roll += c.spin * DT; c.pitch += c.spin * 0.45 * DT;
  }

  // o is a wreck, and c is whatever it has run into, or what has run into it
  function collide(s, o, c, nx, nz, d) {
    var driving = c.state === 'drive', cvx = driving ? Math.sin(c.head) * c.speed : c.vx, cvz = driving ? -Math.cos(c.head) * c.speed : c.vz;
    var closing = (o.vx - cvx) * nx + (o.vz - cvz) * nz;
    if (driving) {
      var sp = Math.hypot(o.vx, o.vz), hard = sp > CRASH.hard, chain = (o.chain || 1) + 1;
      if (hard || o.state === 'rest' && o.still < CRASH.fresh && !o.name) {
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
    var b = s.ball, g = s.g;
    if (s.phase === 'aim') {
      var room = MAPS[s.map].ledge.half - 3, mid = g.z + shelf(s.map, AIM.x);
      b.z = Math.max(mid - room, Math.min(mid + room, b.z + (input.steer || 0) * 14 * DT));
      if (input.watch) s.rt += DT; // Behind the menu they drive about while it waits
      if (input.go || s.t >= AIM.wait && !input.watch) { s.phase = 'roll'; b.vx = LEDGE.push; s.events.push({ type: 'go' }); }
    } else {
      s.rt += DT; s.hopIn = Math.max(0, s.hopIn - DT); s.dry += DT;
      var may = input.boom ? can(s) : '';
      if (may === 'drop') drop(s, 'press'); else if (may === 'ignite') boom(s); else if (may === 'hop') { s.hops++; s.events.push({ type: 'hop', x: b.x, y: b.y, z: b.z }); leap(s, HOP.fly, true); }
      rollBall(s, input);
    }
    if (s.comboT > 0) { s.comboT -= DT; if (s.comboT <= 0) s.combo = 0; }

    var cars = s.cars, all = cars.concat(s.crew), i, j, c, o, dx, dz, d, left = 0, moving = 0;
    s.crew.forEach(function (c) { if (c.state === 'drive' && s.rt > 0) { c.d = Math.min(g.trail.len - 1, c.d + 2.6 * DT); drive(s, c, c.d, g.trail); } });
    for (i = 0; i < cars.length; i++) {
      c = cars[i]; if (c.state !== 'wait' && c.state !== 'drive') continue;
      var far = (s.rt + HEAD - c.start) * c.speed; if (far < 0) { left++; continue; }
      if (far >= c.line.len) { c.state = 'gone'; s.escaped++; continue; }
      c.state = 'drive'; drive(s, c, far, c.line); left++;
    }
    s.left = left;
    for (i = s.fuses.length - 1; i >= 0; i--) {
      var f = s.fuses[i]; if ((f.t -= DT) > 0) continue;
      s.fuses.splice(i, 1); var o = f.car || f.tank; s.events.push({ type: 'blast', x: o.x, y: o.y, z: o.z, big: !!f.tank });
      if (f.tank) blast(s, o.x, o.z, TANK.reach, TANK.speed, 'blast');
      else { shove(o, o.vx, 10, o.vz); blast(s, o.x, o.z, FUEL.reach, FUEL.speed, 'blast', o); }
    }
    // The boulder goes through whatever's in the way
    var bs = Math.hypot(b.vx, b.vz);
    if (s.phase === 'roll' && !b.ledge) all.forEach(function (c) {
      if (c.state === 'wait' || c.state === 'gone') return;
      var dx = c.x - b.x, dz = c.z - b.z, reach = BALL.r + 2; if (dx * dx + dz * dz > reach * reach || Math.abs(c.y + 1 - b.y) > BALL.r + 2) return;
      var d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d, fresh = c.state === 'drive';
      if (bs < 4) {
        if (fresh) wreck(s, c, nx * 8, 3, nz * 8, 1, 'wall'); // It drove into a boulder that's sitting there
        else { c.x = b.x + nx * reach; c.z = b.z + nz * reach; if (c.state === 'fly') { c.vx = nx * 5; c.vz = nz * 5; } }
      } else if (fresh || b.vx * nx + b.vz * nz > 4) {
        wreck(s, c, b.vx * 0.85 + nx * 9, 4 + bs * 0.08, b.vz * 0.85 + nz * 9, 1, 'boulder');
        if (fresh) { b.vx *= BALL.hit; b.vz *= BALL.hit; }
      }
    });
    moving += rollRocks(s) + fall(s);
    // And the wrecks knock the rest about
    for (i = 0; i < all.length; i++) {
      o = all[i]; if (o.state === 'rest') o.still += DT; if (o.state !== 'fly') continue;
      flyWreck(s, o); moving++;
    }
    for (i = 0; i < all.length; i++) {
      o = all[i]; if (o.state !== 'fly' && o.state !== 'rest') continue;
      for (j = 0; j < all.length; j++) {
        c = all[j]; if (c === o || c.state === 'wait' || c.state === 'gone') continue;
        if (c.state !== 'drive' && (j < i || o.state === 'rest' && c.state === 'rest')) continue; // Each pair once
        dx = c.x - o.x; dz = c.z - o.z; if (dx * dx + dz * dz > CRASH.wide * CRASH.wide || Math.abs(c.y - o.y) > 2.5) continue;
        d = Math.hypot(dx, dz) || 0.01; collide(s, o, c, dx / d, dz / d, d);
      }
    }
    // Gone over in the wrong place: nothing left to happen
    if (b.landed && !b.inside && !moving && !s.leap && !s.fuses.length && s.dry > 5) left = 0;
    // It's over when the last of them has gone through, one way or the other. A full meter gets a few seconds more
    // Don't hang about for the last stragglers, or for a rock that's still rolling around after them
    if (left <= 3 && (!moving || s.dry > HOP.dry) && !s.leap && !s.fuses.length) s.quiet += DT; else s.quiet = 0;
    if (s.quiet > (s.meter >= s.need && s.phase === 'roll' ? 6 : 1.6)) { s.over = true; s.phase = 'over'; s.events.push({ type: 'over' }); }
    return s;
  }

  return { DT: DT, LEDGE: LEDGE, DROP: DROP, shelf: shelf, shelfHeight: shelfHeight, landing: landing, can: can, HOP: HOP, ROCK: ROCK, TANK: TANK, HEAD: HEAD, STARTS: STARTS, CRASH: CRASH, FUEL: FUEL, BALL: BALL, BOOM: BOOM, AIM: AIM, KINDS: KINDS, MAPS: MAPS, ORDER: ORDER, create: create, step: step, ground: ground, height: height, routes: routes, multiplier: multiplier };
})();
