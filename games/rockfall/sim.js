// The rules of Rockfall, with no drawing and no page access, so scripts can play them.
//   const s = ROCKFALL.create('imogene')
//   ROCKFALL.step(s, { steer: -1 to 1, go: true once to let go, boom: true to slam down or ignite })   one step of DT seconds
// There is no chance in it: the same input always gives the same run.
// On the map x is right and -z is downhill. Distances are meters.
window.ROCKFALL = (function () {
  'use strict';

  // ---------- Tuning ----------

  var DT = 1 / 60, G = 9.8;
  var BALL = {
    r: 3.8,
    speed: 28,    // how fast it rolls down the open mountain
    steer: 26,    // how hard it can be leaned there, m/s²
    hit: 0.9      // the share of its speed it keeps after going through a side by side
  };
  // The chute it starts in, along the top of a spur. Over the red edge is a long way down
  var LEDGE = {
    top: 340, end: 150,        // where it starts and where it throws you off, as z
    push: 16, accel: 5, fast: 32,
    steer: 30, grip: 0.6,      // lean, and how much it follows the chute by itself
    climb: 0.14, gap: 7        // how steep it is, and how far apart the boulders you've gathered follow
  };
  // In the air off a jump. Slam ends the flight early: that's how you choose where to land
  var DROP = {
    up: 10, speed: 34,         // how you leave the first lip
    steer: 16, fall: 15.7,     // how hard you can lean in the air, and gravity
    slam: 55, reach: 21, soft: 13, // how fast a slam comes down, how far it reaches, and how far just landing does
    blow: 17, rock: 11, direct: 3
  };
  var BOOM = {
    need: [7, 12, 17, 22],     // how much oil and gas it takes to be worth lighting, each time
    splash: 0.4,               // what a wreck it didn't hit itself splashes on it, next to 1 for one it did
    reach: 30, speed: 19, fly: 1.8, after: 0.6
  };
  var KINDS = {
    two: { value: 12000, length: 3.0 },
    four: { value: 18000, length: 3.9 },
    hauler: { value: 25000, length: 4.4 }
  };
  var FUEL = { fuse: 0.7, reach: 13, speed: 17 };
  var ROCK = { r: 2.4, wake: 5, give: 1.15, grip: 2.2, hurt: 6 };
  var TANK = { r: 2.2, reach: 20, speed: 21, worth: 30000 };
  var CRASH = { wide: 4.2, springy: 0.75, grip: 7, hard: 7, fresh: 1.0, links: 3 };
  var COMBO = { time: 2.5, step: 0.2, most: 4 };
  var RAMP = { long: 14, high: 4 };
  var WIDE = 80, BOTTOM = -350, AIM = { wait: 20 }; // how far across the open mountain goes, and where the run ends

  // ---------- The mountains ----------
  // jumps: the first is the end of the chute. The rest are ramps on the open mountain: where (x, z) and how wide
  // packs: side by sides off the trail, going round and round. [how many, m/s, meters apart, route]
  //   a route is ['ring', x, z, radius] for donuts, or ['loop', [x, z], ...] for a conga line. 0 m/s is parked
  // perch: boulders along the chute, [z, how far across]. rocks and tanks: loose boulders and fuel drums, [x, z]
  var MAPS = {
    imogene: {
      name: 'Imogene Pass', about: 'A wide chute and three big jumps.', look: 'alpine',
      chute: { half: 11, swing: 8, wave: 130, side: 1 },
      jumps: [{ x: 0, z: 150 }, { x: -24, z: -30, w: 22 }, { x: 22, z: -180, w: 22 }],
      perch: [[310, -4], [282, 5], [252, -5], [222, 4], [190, -3]],
      rocks: [[30, 20], [-40, -140], [20, -300]], tanks: [[-30, 62], [38, -84], [-22, -232], [44, -322]],
      packs: [
        [8, 9, 7, ['ring', -30, 80, 15]], [14, 10, 7, ['loop', [12, 112], [42, 105], [30, 85], [52, 66], [34, 46], [12, 60], [30, 76], [8, 92]]],
        [6, 0, 9, ['ring', -30, 44, 9]],
        [13, 10, 7, ['loop', [-58, -46], [-20, -58], [-52, -74], [-14, -88], [-50, -108], [-66, -80]]], [10, 9, 6.5, ['ring', 30, -88, 17]], [5, 8, 6, ['ring', 30, -88, 6]],
        [9, 9, 7, ['ring', -24, -222, 18]], [14, 11, 7, ['loop', [10, -200], [50, -212], [16, -232], [52, -248], [28, -268], [2, -244]]],
        [8, 0, 8, ['ring', 36, -318, 12]], [8, 7, 7, ['ring', 36, -318, 24]]
      ]
    },
    blackbear: {
      name: 'Black Bear Pass', about: 'First snow, a tighter chute on the other hand.', look: 'snow',
      chute: { half: 10, swing: 9, wave: 125, side: -1 },
      jumps: [{ x: 0, z: 150 }, { x: 28, z: -30, w: 19 }, { x: -24, z: -180, w: 19 }],
      perch: [[312, 5], [284, -5], [256, 4], [228, -5], [196, 3]],
      rocks: [[-28, 24], [42, -138], [-20, -296]], tanks: [[34, 56], [-36, -90], [26, -228], [-44, -322]],
      packs: [
        [9, 10, 7, ['ring', 32, 74, 16]], [15, 11, 7, ['loop', [-12, 118], [-48, 108], [-24, 90], [-54, 72], [-28, 50], [-6, 68], [-30, 80], [-4, 98]]],
        [12, 12, 8, ['loop', [50, 44], [4, 34], [-40, 26], [4, 14]]],
        [12, 11, 7, ['loop', [58, -48], [20, -60], [52, -78], [14, -92], [48, -112], [66, -82]]], [10, 10, 6.5, ['ring', -30, -84, 17]], [5, 9, 6, ['ring', -30, -84, 6]],
        [10, 10, 7, ['ring', 26, -224, 18]], [14, 11, 7, ['loop', [-10, -196], [-50, -212], [-16, -232], [-52, -250], [-28, -268], [-2, -244]]],
        [9, 0, 8, ['ring', -36, -318, 13]], [9, 8, 7, ['ring', -36, -318, 25]]
      ]
    },
    ophir: {
      name: 'Ophir Pass', about: 'The narrowest chute, narrow ramps and rock everywhere.', look: 'talus',
      chute: { half: 9, swing: 9, wave: 120, side: 1 },
      jumps: [{ x: 0, z: 150 }, { x: -32, z: -30, w: 16 }, { x: 30, z: -180, w: 16 }],
      perch: [[314, -4], [288, 4], [262, -3], [236, 4], [210, -4], [180, 3]],
      rocks: [[0, 66], [-6, -82], [6, -220], [34, -296]], tanks: [[-24, 76], [46, -96], [-40, -240], [30, -324], [48, -316]],
      packs: [
        [9, 10, 7, ['ring', -38, 90, 15]], [9, 10, 7, ['ring', 38, 62, 15]], [16, 11, 7, ['loop', [56, 122], [26, 112], [44, 90], [22, 74], [18, 44], [52, 34], [36, 58], [66, 100]]],
        [10, 10, 7, ['ring', 30, -66, 16]], [12, 11, 7, ['loop', [-58, -52], [-18, -62], [-48, -80], [-14, -96], [-46, -116], [-66, -84]]], [8, 0, 8, ['ring', 20, -116, 9]],
        [10, 10, 7, ['ring', -38, -210, 17]], [10, 10, 7, ['ring', 38, -250, 17]], [8, 9, 7, ['loop', [-42, -190], [-30, -224], [-54, -248], [-38, -274], [-62, -246]]],
        [9, 0, 8, ['ring', 46, -318, 13]], [10, 8, 7, ['ring', 46, -318, 26]]
      ]
    }
  };
  var ORDER = ['imogene', 'blackbear', 'ophir'];

  // ---------- The ground ----------

  function smooth(k) { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); }
  // The chute: where its middle is, and how high, at z. It runs straight for the last bit, so you leave it straight
  function chute(id, z) { var c = MAPS[id].chute; return c.swing * Math.sin((z - LEDGE.end) / c.wave * Math.PI * 2) * smooth((z - LEDGE.end - 4) / 40); }
  function chuteHeight(z) { return 58 + (z - LEDGE.end) * LEDGE.climb; }
  // Past the chute's foot the mountain falls steadily, in a wide valley. Far out, it's the real mountain's shape
  var grounds = {};
  function ground(id) {
    if (grounds[id]) return grounds[id];
    var L = window.ROCKFALL_LAND[id], raw = atob(L.h), n = Math.round(2 * L.half / L.cell) + 1, h = new Float32Array(n * n), real = [], mean = 0, i, j, k;
    for (i = 0; i < n * n; i++) { real[i] = (raw.charCodeAt(i * 2) + raw.charCodeAt(i * 2 + 1) * 256) / 10; mean += real[i] / (n * n); }
    for (j = 0; j < n; j++) for (k = 0; k < n; k++) {
      var x = k * L.cell - L.half, z = j * L.cell - L.half, out = Math.abs(x) - WIDE - 10;
      var base = z < LEDGE.end ? z * 0.16 : LEDGE.end * 0.16 + (z - LEDGE.end) * 0.03;
      var sides = out > 0 ? Math.min(46, out * out * 0.006) : 0;
      h[j * n + k] = base + sides + (real[j * n + k] - mean) * 0.3 * smooth(out / 90) + Math.max(0, z - LEDGE.top - 10) * 0.6;
    }
    var side = MAPS[id].chute.side * -1, trail = [];
    // The trail they should be on, winding down one side, out of the boulder's way
    for (var tz = 140; tz >= -380; tz -= 20) trail.push([side * (104 + 14 * Math.sin(tz / 45)), tz]);
    return (grounds[id] = { n: n, h: h, cell: L.cell, half: L.half, trail: path(trail), x: 0, z: 0 });
  }
  // The same two triangles for each square that are drawn, so nothing floats or sinks
  function height(g, x, z) {
    var fx = Math.max(0, Math.min(g.n - 1.001, (x + g.half) / g.cell)), fz = Math.max(0, Math.min(g.n - 1.001, (z + g.half) / g.cell)), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, h = g.h, n = g.n, a = h[j * n + i], b = h[j * n + i + 1], c = h[(j + 1) * n + i], d = h[(j + 1) * n + i + 1];
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }
  // How fast it rises toward +x and +z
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
  // Rounds off the corners of a route that comes back to where it began
  function loop(pts) {
    var out = [], n = pts.length;
    for (var i = 0; i < n; i++) {
      var a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n], d = pts[(i + 2) % n];
      for (var k = 0; k < 8; k++) { var t = k / 8; out.push([0, 1].map(function (m) { return 0.5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t * t * t); })); }
    }
    out.push(out[0]); return out;
  }
  function ring(x, z, r) { var out = []; for (var i = 0; i <= 24; i++) { var a = i / 24 * Math.PI * 2; out.push([x + Math.cos(a) * r, z + Math.sin(a) * r]); } return out; }
  var routeCache = {};
  function routes(id) {
    return routeCache[id] || (routeCache[id] = MAPS[id].packs.map(function (p) { var q = p[3]; return path(q[0] === 'ring' ? ring(q[1], q[2], q[3]) : loop(q.slice(1))); }));
  }

  // ---------- A run ----------

  function create(id) {
    var g = ground(id), lines = routes(id), map = MAPS[id], cars = [];
    map.packs.forEach(function (p, n) {
      for (var k = 0; k < p[0]; k++) {
        var i = cars.length, kind = (i * 5) % 11 === 3 ? 'hauler' : (i * 7) % 5 < 2 ? 'four' : 'two';
        cars.push({ i: i, pack: n, line: lines[n], at: k * p[2], speed: p[1], kind: kind, state: 'drive', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, head: 0, roll: 0, pitch: 0, spin: 0, chain: 0, age: 0, still: 0, was: {} });
      }
    });
    cars.forEach(function (c) { drive({ g: g }, c, c.at % c.line.len, c.line); });
    var crew = ['rust', 'slate', 'ochre'].map(function (name, k) { return { name: name, d: 90 + (2 - k) * 11, speed: 2.6, state: 'drive', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, head: 0, roll: 0, pitch: 0, spin: 0, age: 0, still: 0, was: {} }; });
    var props = [];
    [['rock', map.rocks], ['tank', map.tanks]].forEach(function (k) { k[1].forEach(function (v) { props.push({ type: k[0], x: v[0], z: v[1], y: height(g, v[0], v[1]), vx: 0, vy: 0, vz: 0, state: 'sit' }); }); });
    map.perch.forEach(function (v) { props.push({ type: 'rock', x: chute(id, v[0]) + v[1], z: v[0], y: chuteHeight(v[0]), vx: 0, vy: 0, vz: 0, state: 'perch' }); });
    var s = {
      map: id, g: g, t: 0, rt: 0, phase: 'aim', over: false, cars: cars, crew: crew, props: props,
      ball: { x: chute(id, LEDGE.top), y: chuteHeight(LEDGE.top) + BALL.r, z: LEDGE.top, vx: 0, vy: 0, vz: 0, air: false, resting: false, ledge: true },
      train: [], trail: [], score: 0, wrecked: 0, fines: 0, total: cars.length, meter: 0, need: BOOM.need[0], booms: 0, jumps: 0, slams: 0, after: 0, dry: 0, leap: null, fuses: [], combo: 0, comboT: 0, best: 0, quiet: 0, done: 0, events: []
    };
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
    // Landing right on one is what counts
    var worth = Math.round(KINDS[c.kind].value * (by === 'slam' ? DROP.direct : 1) * multiplier(s.combo) / 100) * 100; s.score += worth;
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
      if (Math.abs(p.x) > WIDE && p.x * p.vx > 0) p.vx *= -0.6;
      if (sp < 1) { p.state = 'sit'; p.vx = p.vz = 0; return; }
      moving++;
      all.forEach(function (c) {
        if (c.state === 'gone') return;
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
      if (c === but || c.state === 'gone') return;
      var dx = c.x - x, dz = c.z - z, d = Math.hypot(dx, dz); if (d > reach) return;
      var k = speed * (1 - d / reach * 0.45) / (d || 1); wreck(s, c, dx * k, 7, dz * k, 1, by);
    });
  }

  // Where they're thickest, further down
  function crowd(s) {
    var b = s.ball, best = 0, x = b.x, z = b.z - 30, live = s.cars.filter(function (c) { return c.state === 'drive' && c.z < b.z + 10 && b.z - c.z < 60; });
    live.forEach(function (a) {
      var n = 0; live.forEach(function (c) { if (Math.hypot(a.x - c.x, a.z - c.z) < 18) n++; });
      if (n > best) { best = n; x = a.x; z = a.z; }
    });
    return { x: x, z: z };
  }

  // The boulder blows up, and leaps for the thick of it
  function boom(s) {
    var b = s.ball, to = crowd(s), T = BOOM.fly;
    s.events.push({ type: 'boom', x: b.x, y: b.y, z: b.z });
    s.booms++; s.meter = 0; s.need = BOOM.need[Math.min(s.booms, BOOM.need.length - 1)];
    blast(s, b.x, b.z, BOOM.reach, BOOM.speed, 'boom');
    b.resting = false; s.quiet = 0; b.y += 0.5;
    launch(s, (to.x - b.x) / T, (to.z - b.z) / T, (height(s.g, to.x, to.z) + BALL.r - b.y + 0.5 * DROP.fall * T * T) / T, 'boom');
    s.after = T + BOOM.after;
  }
  function launch(s, vx, vy, vz, why) {
    var b = s.ball; b.vx = vx; b.vy = vy; b.vz = vz; b.air = true;
    var to = landing(s.g, b.x, b.y, b.z, vx, vy, vz); s.leap = { t: 0, x: to.x, z: to.z, why: why, slam: false };
  }
  // Where a flight from here would end if nothing is done about it
  function landing(g, x, y, z, vx, vy, vz) {
    var t = 0;
    while (t < 8 && (vy > 0 || y > height(g, x, z) + BALL.r)) { t += 0.05; vy -= DROP.fall * 0.05; x += vx * 0.05; y += vy * 0.05; z += vz * 0.05; }
    return { x: x, z: z, t: t };
  }
  // Where a slam right now would hit
  function slamSpot(s) {
    var b = s.ball, drop = Math.max(0, b.y - BALL.r - height(s.g, b.x, b.z)), t = drop / DROP.slam;
    return { x: b.x + b.vx * 0.3 * t, z: b.z + b.vz * 0.25 * t };
  }
  // Whether pressing the button would do anything now: 'slam', 'ignite' or ''
  function can(s) {
    var b = s.ball;
    if (s.phase !== 'roll' || b.ledge) return '';
    if (s.leap) return !s.leap.slam && s.leap.t > 0.2 && b.y - height(s.g, b.x, b.z) > BALL.r + 3 ? 'slam' : '';
    return s.meter >= s.need ? 'ignite' : '';
  }
  // Down on top of them, now
  function slam(s) {
    var b = s.ball;
    s.leap.slam = true; s.slams++; b.vy = -DROP.slam; b.vx *= 0.3; b.vz *= 0.25;
    s.train.forEach(function (p) { if (p.state === 'fall') { p.vy = -DROP.slam; p.vx *= 0.3; p.vz *= 0.25; } });
    s.events.push({ type: 'dive', x: b.x, y: b.y, z: b.z });
  }

  var tilt = { x: 0, z: 0 };
  function rollBall(s, input) {
    var b = s.ball, g = s.g, steer = Math.max(-1, Math.min(1, input.steer || 0));
    if (s.after > 0) s.after = Math.max(0, s.after - DT);
    if (b.resting) return;
    if (b.ledge) return rollLedge(s, steer);
    if (s.leap) {
      var leap = s.leap; leap.t += DT;
      if (!leap.slam) b.vx += steer * DROP.steer * DT;
      b.vy -= DROP.fall * DT; b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT;
      offSpur(s);
      var down = height(g, b.x, b.z) + BALL.r;
      if (b.y <= down && b.vy < 0) {
        b.y = down; b.air = false; b.vy = 0; s.leap = null; b.vz = Math.min(b.vz, -BALL.speed * 0.8); b.vx *= 0.5;
        var small = !leap.slam && leap.why !== 'boom';
        s.events.push({ type: 'slam', x: b.x, y: b.y, z: b.z, small: small });
        blast(s, b.x, b.z, leap.why === 'boom' ? DROP.reach + 5 : leap.slam ? DROP.reach : DROP.soft, DROP.blow, 'slam');
      } else { var to = landing(g, b.x, b.y, b.z, b.vx, b.vy, b.vz); leap.x = to.x; leap.z = to.z; }
      return;
    }
    var was = b.z;
    b.vx += steer * BALL.steer * DT; b.vx *= 1 - 0.9 * DT;
    if (b.z < BOTTOM) b.vz *= 1 - 2.2 * DT; else b.vz += (-BALL.speed - b.vz) * 1.1 * DT;
    // The sides of the valley turn it back in
    if (Math.abs(b.x) > WIDE) b.vx -= Math.sign(b.x) * (Math.abs(b.x) - WIDE) * 4 * DT;
    b.x += b.vx * DT; b.z += b.vz * DT; b.y = height(g, b.x, b.z) + BALL.r;
    MAPS[s.map].jumps.forEach(function (j) { if (j.w && b.z > j.z && b.z < j.z + RAMP.long && Math.abs(b.x - j.x) <= j.w / 2 + 2) b.y += (j.z + RAMP.long - b.z) / RAMP.long * RAMP.high; });
    offSpur(s);
    MAPS[s.map].jumps.forEach(function (j) {
      if (!j.w || was <= j.z || b.z > j.z || Math.abs(b.x - j.x) > j.w / 2 + 2 || s.leap) return;
      s.jumps++; b.y += RAMP.high; launch(s, b.vx * 0.5, 16, -DROP.speed, 'jump');
      s.events.push({ type: 'jump', x: b.x, y: b.y, z: b.z });
    });
    if (b.z < BOTTOM && Math.hypot(b.vx, b.vz) < 3) { b.resting = true; b.vx = b.vz = 0; s.events.push({ type: 'stop' }); }
  }
  // Having gone over the side of the chute, stay clear of the rock it stands on
  function offSpur(s) {
    var b = s.ball; if (b.z < LEDGE.end - 2 || b.y > chuteHeight(b.z) + BALL.r - 1) return;
    var mid = chute(s.map, b.z), room = MAPS[s.map].chute.half + 9;
    if (Math.abs(b.x - mid) < room) { var way = b.x === mid ? MAPS[s.map].chute.side : Math.sign(b.x - mid); b.x = mid + way * room; if (b.vx * way < 0) b.vx = 0; }
  }

  // Down the chute. Stay in it, and knock the perched boulders loose so they follow you
  function rollLedge(s, steer) {
    var b = s.ball, c = MAPS[s.map].chute, turn = (chute(s.map, b.z + 1) - chute(s.map, b.z - 1)) / 2;
    b.vz = -Math.min(LEDGE.fast, -b.vz + LEDGE.accel * DT);
    b.vx += (steer * LEDGE.steer - (b.vx - turn * b.vz) * LEDGE.grip) * DT;
    b.x += b.vx * DT; b.z += b.vz * DT; b.y = chuteHeight(b.z) + BALL.r;
    var off = (b.x - chute(s.map, b.z)) * c.side; // how far toward the drop
    if (off < -c.half) { b.x += (-c.half - off) * c.side; b.vx = c.side * Math.abs(b.vx) * 0.3; b.vz *= 0.985; s.events.push({ type: 'scrape', x: b.x, y: b.y, z: b.z }); }
    s.trail.push([b.x, b.z]); if (s.trail.length > 600) s.trail.shift();
    s.props.forEach(function (p) {
      if (p.state !== 'perch' || Math.hypot(p.x - b.x, p.z - b.z) > BALL.r + ROCK.r) return;
      p.state = 'held'; s.train.push(p); s.events.push({ type: 'grab', x: p.x, y: p.y, z: p.z, n: s.train.length });
    });
    var i = s.trail.length - 1, gone = 0;
    s.train.forEach(function (p, k) {
      while (i > 0 && gone < LEDGE.gap * (k + 1)) { gone += Math.hypot(s.trail[i][0] - s.trail[i - 1][0], s.trail[i][1] - s.trail[i - 1][1]); i--; }
      p.x = s.trail[i][0]; p.z = s.trail[i][1]; p.y = chuteHeight(p.z);
    });
    if (off > c.half) over(s, 'edge'); else if (b.z <= LEDGE.end) over(s, 'lip');
  }
  // Off the chute, and everything it has gathered with it
  function over(s, why) {
    var b = s.ball, side = why === 'edge' ? MAPS[s.map].chute.side * 16 : 0;
    b.ledge = false; if (why === 'lip') s.jumps++;
    launch(s, b.vx * 0.5 + side, why === 'lip' ? DROP.up : 4, why === 'lip' ? -DROP.speed : b.vz * 0.6, why);
    s.train.forEach(function (p, k) { p.state = 'fall'; p.vx = b.vx + (k % 2 ? 6 : -6) * (1 + (k >> 1) * 0.6); p.vz = b.vz * (0.95 - k * 0.09); p.vy = DROP.up; p.y += ROCK.r; });
    s.events.push({ type: 'drop', x: b.x, y: b.y, z: b.z, why: why, with: s.train.length });
  }
  // A gathered boulder on its way down
  function fall(s) {
    var g = s.g, moving = 0;
    s.train.forEach(function (p) {
      if (p.state !== 'fall') return;
      moving++; p.vy -= DROP.fall * DT; p.x += p.vx * DT; p.y += p.vy * DT; p.z += p.vz * DT;
      var floor = height(g, p.x, p.z); if (p.y > floor || p.vy > 0) return;
      p.y = floor; roll(s, p, p.vx * 0.55, Math.min(p.vz * 0.7, -18)); s.events.push({ type: 'slam', x: p.x, y: p.y, z: p.z, small: true });
      blast(s, p.x, p.z, DROP.rock, DROP.blow, 'rock');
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
    var b = s.ball, g = s.g;
    if (s.phase === 'aim') {
      var room = MAPS[s.map].chute.half - 3, mid_ = chute(s.map, LEDGE.top);
      b.x = Math.max(mid_ - room, Math.min(mid_ + room, b.x + (input.steer || 0) * 14 * DT));
      if (input.watch) s.rt += DT; // Behind the menu they drive about while it waits
      if (input.go || s.t >= AIM.wait && !input.watch) { s.phase = 'roll'; b.vz = -LEDGE.push; s.events.push({ type: 'go' }); }
    } else {
      s.rt += DT; s.dry += DT;
      var may = input.boom ? can(s) : '';
      if (may === 'slam') slam(s); else if (may === 'ignite') boom(s);
      rollBall(s, input);
    }
    if (s.comboT > 0) { s.comboT -= DT; if (s.comboT <= 0) s.combo = 0; }

    var cars = s.cars, all = cars.concat(s.crew), i, j, c, o, dx, dz, d, moving = 0;
    s.crew.forEach(function (c) { if (c.state === 'drive' && s.rt > 0) { c.d = Math.min(g.trail.len - 1, c.d + 2.6 * DT); drive(s, c, c.d, g.trail); } });
    for (i = 0; i < cars.length; i++) { c = cars[i]; if (c.state === 'drive' && c.speed) drive(s, c, (c.at + s.rt * c.speed) % c.line.len, c.line); }
    for (i = s.fuses.length - 1; i >= 0; i--) {
      var f = s.fuses[i]; if ((f.t -= DT) > 0) continue;
      s.fuses.splice(i, 1); var o = f.car || f.tank; s.events.push({ type: 'blast', x: o.x, y: o.y, z: o.z, big: !!f.tank });
      if (f.tank) blast(s, o.x, o.z, TANK.reach, TANK.speed, 'blast');
      else { shove(o, o.vx, 10, o.vz); blast(s, o.x, o.z, FUEL.reach, FUEL.speed, 'blast', o); }
    }
    // The boulder goes through whatever's in the way
    var bs = Math.hypot(b.vx, b.vz);
    if (s.phase === 'roll' && !b.ledge) all.forEach(function (c) {
      if (c.state === 'gone') return;
      var dx = c.x - b.x, dz = c.z - b.z, reach = BALL.r + 2; if (dx * dx + dz * dz > reach * reach || Math.abs(c.y + 1 - b.y) > BALL.r + 2) return;
      var d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d, fresh = c.state === 'drive';
      if (bs < 4) {
        if (fresh) wreck(s, c, nx * 8, 3, nz * 8, 1, 'wall'); // It drove into a boulder that's sitting there
        else { c.x = b.x + nx * reach; c.z = b.z + nz * reach; if (c.state === 'fly') { c.vx = nx * 5; c.vz = nz * 5; } }
      } else if (fresh || b.vx * nx + b.vz * nz > 4) {
        wreck(s, c, b.vx * 0.85 + nx * 9, 4 + bs * 0.08, b.vz * 0.85 + nz * 9, 2, 'boulder');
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
        c = all[j]; if (c === o || c.state === 'gone') continue;
        if (c.state !== 'drive' && (j < i || o.state === 'rest' && c.state === 'rest')) continue; // Each pair once
        dx = c.x - o.x; dz = c.z - o.z; if (dx * dx + dz * dz > CRASH.wide * CRASH.wide || Math.abs(c.y - o.y) > 2.5) continue;
        d = Math.hypot(dx, dz) || 0.01; collide(s, o, c, dx / d, dz / d, d);
      }
    }
    // It's over when the boulder has stopped at the bottom and everything has settled. A full meter gets a few seconds more
    if (b.resting) s.done += DT; else s.done = 0;
    if (b.resting && !moving && !s.leap && !s.fuses.length) s.quiet += DT; else s.quiet = 0;
    if (s.quiet > (s.meter >= s.need ? 5 : 1.2) || s.done > 9) { s.over = true; s.phase = 'over'; s.events.push({ type: 'over' }); }
    return s;
  }

  return { DT: DT, RAMP: RAMP, LEDGE: LEDGE, DROP: DROP, BOTTOM: BOTTOM, WIDE: WIDE, chute: chute, chuteHeight: chuteHeight, landing: landing, slamSpot: slamSpot, can: can, ROCK: ROCK, TANK: TANK, CRASH: CRASH, FUEL: FUEL, BALL: BALL, BOOM: BOOM, AIM: AIM, KINDS: KINDS, MAPS: MAPS, ORDER: ORDER, create: create, step: step, ground: ground, height: height, routes: routes, multiplier: multiplier };
})();
