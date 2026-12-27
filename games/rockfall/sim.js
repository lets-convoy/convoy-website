// The rules of Rockfall, with no drawing and no page access, so scripts can play them.
//   const s = ROCKFALL.create('imogene')
//   ROCKFALL.step(s, { steer: -1 to 1, go: true once to let go, boom: true to explode })   one step of DT seconds
// There is no chance in it: the same input always gives the same run.
// On the map x is right and -z is downhill. Distances are meters.
window.ROCKFALL = (function () {
  'use strict';

  // ---------- Tuning ----------

  var DT = 1 / 60, G = 9.8;
  var BALL = {
    r: 3.2, push: 7, top: 30,  // radius, the shove it starts with, and the fastest it goes
    roll: 0.7, drag: 0.0026,   // what slows it: the ground, and the air
    steer: 9, air: 3,          // how hard it can be leaned sideways, m/s², on the ground and in the air
    hit: 0.955,                // the share of its speed it keeps after going through a side by side
    bounce: 0.22, rest: 1.3    // and it's at rest below this speed
  };
  var BOOM = {
    need: [5, 7, 9, 11, 13, 15], // wrecks it takes to fill the meter, each time
    reach: 24, up: 13, speed: 22,
    after: 4.5, push: 22, steer: 26 // seconds of steering it freely afterwards, and how hard
  };
  var AIM = { z: 330, wide: 230, rate: 95, wait: 20 };
  var HEAD = 10; // seconds the traffic has been going when the run begins, so there's something to aim at // where the boulder waits, how far it slides, and how long before it goes by itself
  // What's out there. value: what wrecking one does in damage
  var KINDS = {
    two: { value: 12000, length: 3.0 },
    four: { value: 18000, length: 3.9 },
    hauler: { value: 25000, length: 4.4 }
  };
  var COMBO = { time: 3.5, step: 0.25, most: 4 };
  var BOUNDS = { x: 350, low: -415, high: 380 };

  // ---------- The traffic ----------
  // A pack is [kind of route, start second, how many, speed m/s, gap seconds, points]. 'go' runs its points once.
  // 'ring' circles [x, z, radius, turns] doing donuts.
  var MAPS = {
    imogene: {
      name: 'Imogene Pass', about: 'A wide valley. Plenty of room, plenty of them.', look: 'alpine',
      packs: [
        ['go', 0, 5, 9, 1.3, [[-260, 190], [-150, 170], [-70, 185], [40, 160], [130, 175], [230, 150]]],
        ['ring', 0, 5, 9, 1.4, [-55, 40, 26, 3]],
        ['go', 3, 4, 8, 1.2, [[210, -30], [120, 20], [30, 40], [-60, 110], [-150, 120], [-220, 70]]],
        ['go', 8, 6, 10, 1.1, [[-250, 30], [-160, -20], [-90, -10], [-20, -60], [60, -55], [140, -110], [220, -120]]],
        ['ring', 10, 6, 8, 1.3, [-20, -215, 30, 2]],
        ['go', 14, 4, 7, 1.4, [[-30, -330], [-60, -250], [-40, -170], [-95, -80], [-130, 20], [-170, 90]]],
        ['go', 20, 5, 11, 1.0, [[240, -230], [150, -200], [90, -150], [10, -140], [-90, -170], [-200, -150]]],
        ['go', 27, 6, 10, 1.0, [[-230, 140], [-130, 90], [-75, 30], [-10, 0], [50, -90], [40, -190], [80, -300], [60, -380]]],
        ['go', 36, 5, 11, 1.0, [[230, 80], [140, 40], [70, -20], [-40, -40], [-150, -90], [-240, -80]]],
        ['ring', 40, 4, 10, 1.1, [20, 110, 24, 2]],
        ['go', 46, 6, 12, 0.9, [[-240, -250], [-140, -260], [-60, -290], [30, -270], [150, -300], [240, -280]]]
      ]
    },
    blackbear: {
      name: 'Black Bear Pass', about: 'First snow. They are cutting every switchback.', look: 'snow', steep: 1.5, push: 13,
      packs: [
        ['go', 0, 5, 9, 1.2, [[40, 210], [-20, 120], [-60, 40], [-30, -60], [-60, -140], [-90, -240], [-120, -330]]],
        ['ring', 0, 6, 9, 1.3, [80, 40, 30, 3]],
        ['go', 4, 5, 10, 1.1, [[-240, 170], [-150, 120], [-50, 100], [40, 130], [140, 100], [220, 120]]],
        ['go', 9, 4, 7, 1.4, [[-150, -330], [-110, -220], [-30, -130], [-50, -20], [-20, 60], [60, 150], [130, 200]]],
        ['go', 14, 6, 11, 1.0, [[220, -40], [130, -30], [50, -80], [-40, -100], [-130, -70], [-240, -60]]],
        ['ring', 17, 5, 8, 1.3, [20, -215, 28, 2]],
        ['go', 24, 6, 10, 1.0, [[-230, -200], [-160, -150], [-90, -170], [-20, -130], [60, -160], [130, -250], [200, -280]]],
        ['go', 30, 5, 11, 1.0, [[180, 190], [90, 110], [30, 30], [-60, -10], [-120, -90], [-200, -130]]],
        ['ring', 36, 5, 10, 1.1, [-130, 40, 28, 2]],
        ['go', 46, 7, 12, 0.9, [[-220, -300], [-130, -280], [-60, -310], [20, -290], [110, -330], [200, -320]]]
      ]
    },
    ophir: {
      name: 'Ophir Pass', about: 'A steep rocky bowl. Fast, and hard to stop.', look: 'talus',
      packs: [
        ['go', 0, 5, 9, 1.2, [[-220, 150], [-140, 140], [-50, 160], [50, 130], [150, 140], [220, 110]]],
        ['ring', 0, 5, 9, 1.4, [40, 70, 28, 3]],
        ['go', 4, 5, 10, 1.1, [[220, 60], [120, 40], [50, -20], [-40, 0], [-130, -40], [-230, -20]]],
        ['go', 9, 4, 7, 1.4, [[60, -340], [50, -240], [100, -140], [60, -50], [90, 30], [130, 110], [180, 190]]],
        ['ring', 12, 6, 9, 1.2, [-70, -90, 32, 2]],
        ['go', 18, 6, 11, 1.0, [[-240, 60], [-150, 80], [-70, 40], [10, -60], [30, -140], [110, -200], [190, -190]]],
        ['go', 26, 6, 11, 1.0, [[180, -110], [90, -90], [0, -160], [-90, -170], [-160, -240], [-250, -250]]],
        ['ring', 32, 5, 10, 1.1, [20, -250, 30, 2]],
        ['go', 38, 6, 12, 0.9, [[-200, 170], [-100, 100], [-60, 10], [-90, -60], [-40, -150], [-60, -260], [-30, -370]]],
        ['go', 46, 6, 12, 0.9, [[240, -300], [150, -280], [70, -310], [-20, -290], [-110, -320], [-200, -300]]]
      ]
    }
  };
  var ORDER = ['imogene', 'blackbear', 'ophir'];

  // ---------- The ground ----------

  var grounds = {};
  function ground(id) {
    if (grounds[id]) return grounds[id];
    var L = window.ROCKFALL_LAND[id], raw = atob(L.h), n = Math.round(2 * L.half / L.cell) + 1, h = new Float32Array(n * n);
    for (var i = 0; i < n * n; i++) h[i] = (raw.charCodeAt(i * 2) + raw.charCodeAt(i * 2 + 1) * 256) / 10 * (MAPS[id].steep || 1);
    return (grounds[id] = { n: n, h: h, cell: L.cell, half: L.half, trail: path(L.trail) });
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

  var routeCache = {};
  function routes(id) {
    return routeCache[id] || (routeCache[id] = MAPS[id].packs.map(function (p) { var q = p[5]; return path(p[0] === 'ring' ? ring(q[0], q[1], q[2], q[3]) : curve(q)); }));
  }

  // ---------- A run ----------

  function create(id) {
    var g = ground(id), lines = routes(id), cars = [];
    MAPS[id].packs.forEach(function (p, n) {
      for (var k = 0; k < p[2]; k++) {
        var i = cars.length, kind = k === 0 && n % 3 === 1 ? 'hauler' : (i * 7) % 5 < 2 ? 'four' : 'two';
        cars.push({ i: i, pack: n, line: lines[n], start: p[1] + k * p[4], speed: p[3], kind: kind, state: 'wait', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, head: 0, roll: 0, pitch: 0, spin: 0, chain: 0, was: {} });
      }
    });
    // The three that stayed on the trail, crawling along it
    var crew = ['rust', 'slate', 'ochre'].map(function (name, k) { return { name: name, d: g.trail.len * 0.22 + (2 - k) * 11, state: 'drive', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, head: 0, roll: 0, pitch: 0, spin: 0, was: {} }; });
    var s = {
      map: id, g: g, t: 0, phase: 'aim', over: false, cars: cars, crew: crew,
      ball: { x: 0, y: 0, z: AIM.z, vx: 0, vy: 0, vz: 0, air: false, resting: false, went: 0, aim: 0 },
      score: 0, wrecked: 0, escaped: 0, fines: 0, total: cars.length, meter: 0, need: BOOM.need[0], booms: 0, after: 0, combo: 0, comboT: 0, best: 0, quiet: 0, events: []
    };
    s.ball.y = height(g, 0, AIM.z) + BALL.r;
    crew.forEach(function (c) { drive(s, c, c.d, g.trail); });
    return s;
  }

  function drive(s, c, d, line) {
    along(line, d, c.was); c.x = c.was.x; c.z = c.was.z; c.head = c.was.head; c.y = height(s.g, c.x, c.z);
  }
  function multiplier(combo) { return Math.min(COMBO.most, 1 + Math.max(0, combo - 1) * COMBO.step); }

  // A side by side is done for. vx, vy, vz: how it's sent flying. chain: how many wrecks deep this is from the boulder
  function wreck(s, c, vx, vy, vz, chain, by) {
    if (c.state !== 'drive' && c.state !== 'rest') return;
    var fresh = c.state === 'drive';
    c.state = 'fly'; c.age = 0; c.vx = vx; c.vy = vy; c.vz = vz; c.spin = 3 + (c.i === undefined ? 1 : (c.i * 13) % 7) * 0.7; c.air = 0; c.y += 0.4;
    if (!fresh) return;
    if (c.name) { // One of the good ones
      s.fines++; s.meter = 0; s.combo = 0; s.events.push({ type: 'fine', x: c.x, y: c.y, z: c.z, name: c.name }); return;
    }
    c.chain = chain; s.wrecked++; s.combo = s.comboT > 0 ? s.combo + 1 : 1; s.comboT = COMBO.time; s.best = Math.max(s.best, s.combo);
    var worth = Math.round(KINDS[c.kind].value * multiplier(s.combo) / 100) * 100; s.score += worth;
    if (s.meter < s.need) { s.meter++; if (s.meter === s.need) s.events.push({ type: 'full' }); }
    s.events.push({ type: 'wreck', x: c.x, y: c.y, z: c.z, worth: worth, combo: s.combo, by: by, kind: c.kind });
  }

  function boom(s, steer) {
    var b = s.ball, sp = Math.hypot(b.vx, b.vz), dir = b.resting || sp < 3 ? b.aim : Math.atan2(b.vx, -b.vz) + steer * 0.7;
    s.events.push({ type: 'boom', x: b.x, y: b.y, z: b.z });
    s.booms++; s.meter = 0; s.need = BOOM.need[Math.min(s.booms, BOOM.need.length - 1)]; s.after = BOOM.after;
    s.cars.concat(s.crew).forEach(function (c) {
      if (c.state !== 'drive' && c.state !== 'rest') return;
      var dx = c.x - b.x, dz = c.z - b.z, d = Math.hypot(dx, dz); if (d > BOOM.reach) return;
      var k = 18 * (1 - d / BOOM.reach * 0.5) / (d || 1); wreck(s, c, dx * k, 9, dz * k, 1, 'boom');
    });
    var go = Math.max(BOOM.speed, sp);
    b.vx = Math.sin(dir) * go; b.vz = -Math.cos(dir) * go; b.vy = BOOM.up; b.air = true; b.resting = false; b.y += 0.5;
  }

  var tilt = { x: 0, z: 0 };
  function rollBall(s, input) {
    var b = s.ball, g = s.g, steer = Math.max(-1, Math.min(1, input.steer || 0)), free = s.after > 0;
    if (free) s.after = Math.max(0, s.after - DT);
    if (b.resting) {
      // Turning it where it sits, ready for the next bang
      b.aim += steer * 2.2 * DT;
      return;
    }
    var sp = Math.hypot(b.vx, b.vz);
    if (sp > 0.5) {
      var rx = -b.vz / sp, rz = b.vx / sp, a = free ? BOOM.steer : b.air ? BALL.air : BALL.steer;
      b.vx += rx * steer * a * DT; b.vz += rz * steer * a * DT;
      // Leaning turns it. It doesn't make it faster, except in the moments after a bang
      if (!free) { var now = Math.hypot(b.vx, b.vz); b.vx *= sp / now; b.vz *= sp / now; } else if (sp < BALL.top) { b.vx += b.vx / sp * BOOM.push * 0.35 * DT; b.vz += b.vz / sp * BOOM.push * 0.35 * DT; }
    }
    slope(g, b.x, b.z, tilt);
    if (!b.air) {
      var pull = G * 0.72 / (1 + tilt.x * tilt.x + tilt.z * tilt.z);
      b.vx -= tilt.x * pull * DT; b.vz -= tilt.z * pull * DT;
      sp = Math.hypot(b.vx, b.vz);
      var slow = (BALL.roll + BALL.drag * sp * sp) * DT, k = sp > slow ? (sp - slow) / sp : 0; b.vx *= k; b.vz *= k;
    }
    sp = Math.hypot(b.vx, b.vz); if (sp > BALL.top) { b.vx *= BALL.top / sp; b.vz *= BALL.top / sp; }
    b.x += b.vx * DT; b.z += b.vz * DT; b.went += sp * DT;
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
    if (b.z < BOUNDS.low || (!b.air && s.after <= 0 && Math.hypot(b.vx, b.vz) < BALL.rest)) {
      b.z = Math.max(b.z, BOUNDS.low); b.resting = true; b.air = false; b.y = height(g, b.x, b.z) + BALL.r; b.aim = Math.atan2(b.vx, -b.vz) || 0; b.vx = b.vy = b.vz = 0; s.events.push({ type: 'stop' });
    }
  }

  // Knocks c away from something at (x, z) moving at (vx, vz)
  function knock(s, c, x, z, vx, vz, give, up, chain, by) {
    var dx = c.x - x, dz = c.z - z, d = Math.hypot(dx, dz) || 1, sp = Math.hypot(vx, vz);
    wreck(s, c, vx * give + dx / d * (3 + sp * 0.15), up + sp * 0.12, vz * give + dz / d * (3 + sp * 0.15), chain, by);
  }

  function flyWreck(s, c) {
    c.age += DT; if (c.age > 9) { c.state = 'rest'; c.y = height(s.g, c.x, c.z); c.vx = c.vy = c.vz = c.spin = 0; return; }
    c.vy -= G * 1.4 * DT; c.x += c.vx * DT; c.y += c.vy * DT; c.z += c.vz * DT;
    var g = s.g, floor = height(g, c.x, c.z);
    if (c.y <= floor) {
      slope(g, c.x, c.z, tilt); c.y = floor; var into = tilt.x * c.vx + tilt.z * c.vz - c.vy; c.vy = tilt.x * c.vx + tilt.z * c.vz + (into > 6 ? into * 0.3 : 0);
      c.vx -= tilt.x * G * 0.5 * DT; c.vz -= tilt.z * G * 0.5 * DT;
      var sp = Math.hypot(c.vx, c.vz), slow = 11 * DT, k = sp > slow ? (sp - slow) / sp : 0; c.vx *= k; c.vz *= k; c.spin *= 0.95; c.air += DT;
      if (sp < 1 || c.air > 5 || c.age > 7) { c.state = 'rest'; c.vx = c.vy = c.vz = c.spin = 0; c.roll = Math.round(c.roll / (Math.PI / 2)) * (Math.PI / 2); c.pitch = 0; }
    }
    c.roll += c.spin * DT; c.pitch += c.spin * 0.45 * DT;
  }

  function step(s, input) {
    input = input || {}; s.events.length = 0;
    if (s.over) return s;
    s.t += DT;
    var b = s.ball;
    if (s.phase === 'aim') {
      b.x = Math.max(-AIM.wide, Math.min(AIM.wide, b.x + (input.steer || 0) * AIM.rate * DT)); b.y = height(s.g, b.x, b.z) + BALL.r;
      if (input.go || s.t >= AIM.wait) { s.phase = 'roll'; b.vz = -(MAPS[s.map].push || BALL.push); s.events.push({ type: 'go' }); }
    } else {
      if (input.boom && s.meter >= s.need) boom(s, input.steer || 0);
      rollBall(s, input);
    }
    if (s.comboT > 0) { s.comboT -= DT; if (s.comboT <= 0) s.combo = 0; }

    var cars = s.cars, all = cars.concat(s.crew), i, j, c, o, dx, dz, left = 0, moving = 0;
    s.crew.forEach(function (c) { if (c.state === 'drive') { c.d = Math.min(s.g.trail.len - 1, c.d + 2.6 * DT); drive(s, c, c.d, s.g.trail); } });
    for (i = 0; i < cars.length; i++) {
      c = cars[i]; if (c.state !== 'wait' && c.state !== 'drive') continue;
      var d = (s.t + HEAD - c.start) * c.speed; if (d < 0) { left++; continue; }
      if (d >= c.line.len) { c.state = 'gone'; s.escaped++; continue; }
      c.state = 'drive'; drive(s, c, d, c.line); left++;
    }
    // The boulder goes through whatever's in the way
    var bs = Math.hypot(b.vx, b.vz);
    if (s.phase === 'roll') all.forEach(function (c) {
      if (c.state !== 'drive' && c.state !== 'rest') return;
      var dx = c.x - b.x, dz = c.z - b.z; if (dx * dx + dz * dz > (BALL.r + 1.7) * (BALL.r + 1.7) || Math.abs(c.y + 1 - b.y) > BALL.r + 2) return;
      if (c.state === 'rest' && bs < 6) return;
      var fresh = c.state === 'drive';
      if (bs < 2 && fresh) knock(s, c, b.x, b.z, c.x - b.x, c.z - b.z, 1.2, 4, 1, 'wall'); // It drove into a boulder that's sitting there
      else { knock(s, c, b.x, b.z, b.vx, b.vz, fresh ? 0.75 : 0.5, 5, 1, 'boulder'); if (fresh) { b.vx *= BALL.hit; b.vz *= BALL.hit; } }
    });
    // And the wrecks go through each other's friends
    for (i = 0; i < all.length; i++) {
      o = all[i]; if (o.state !== 'fly' && o.state !== 'rest') continue;
      if (o.state === 'fly') { flyWreck(s, o); moving++; }
      var flying = o.state === 'fly', sp = flying ? Math.hypot(o.vx, o.vz) : 0, reach = flying ? 3.6 : 3.3;
      for (j = 0; j < all.length; j++) {
        c = all[j]; if (c === o || c.state !== 'drive') continue;
        dx = c.x - o.x; dz = c.z - o.z; if (dx * dx + dz * dz > reach * reach || Math.abs(c.y - o.y) > 3) continue;
        if (flying && sp > 3) { knock(s, c, o.x, o.z, o.vx, o.vz, 0.6, 3.5, (o.chain || 1) + 1, 'wreck'); o.vx *= 0.7; o.vz *= 0.7; }
        else { var h = c.was.head; knock(s, c, o.x, o.z, Math.sin(h) * c.speed, -Math.cos(h) * c.speed, 0.35, 2.5, (o.chain || 1) + 1, 'pileup'); }
      }
    }
    // It's over when the last of them has gone through, one way or the other
    if (!left && !moving && !(s.after > 0)) s.quiet += DT; else s.quiet = 0;
    if (s.quiet > 1.6) { s.over = true; s.phase = 'over'; s.events.push({ type: 'over' }); }
    return s;
  }

  return { DT: DT, BALL: BALL, BOOM: BOOM, AIM: AIM, KINDS: KINDS, MAPS: MAPS, ORDER: ORDER, create: create, step: step, ground: ground, height: height, routes: routes, multiplier: multiplier };
})();
