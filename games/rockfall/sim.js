// The rules of Rockfall, with no drawing and no page access, so scripts can play them.
//   const s = ROCKFALL.create('imogene')
//   ROCKFALL.step(s, { steer: -1 to 1, go: true once to let go, boom: true to slam down })   one step of DT seconds
// There is no chance in it: the same input always gives the same run.
// On the map x is right and -z is downhill. Distances are meters.
window.ROCKFALL = (function () {
  'use strict';

  // ---------- Tuning ----------

  var DT = 1 / 60, G = 9.8;
  var BALL = {
    r: 3.8,
    speed: 28,    // how fast it rolls if you neither push nor hold back
    push: 10, brake: 11, // and what pushing adds and holding back takes off, m/s. Timing is everything
    steer: 26,    // how hard it can be leaned there, m/s²
    hit: 0.9      // the share of its speed it keeps after going through a side by side
  };
  // The chute it starts in, along the top of a spur. Over the red edge is a long way down
  var LEDGE = {
    top: 340, end: 150,        // where it starts and where it throws you off, as z
    push: 16, accel: 9,
    steer: 30, grip: 0.6,      // lean, and how much it follows the chute by itself
    climb: 0.14, gap: 7        // how steep it is, and how far apart the boulders you've gathered follow
  };
  // In the air off a jump. Slam ends the flight early: that's how you choose where to land
  var DROP = {
    up: 10, speed: 1.1,        // how you leave the first lip: this much of the speed you hit it with
    steer: 16, fall: 15.7,     // how hard you can lean in the air, and gravity
    slam: 55, reach: 21, soft: 13, // how fast a slam comes down, how far it reaches, and how far just landing does
    blow: 17, rock: 11, direct: 3
  };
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
  var ROCK = { r: 2.4, wake: 5, give: 1.15, grip: 2.2, hurt: 6 };
  var TANK = { r: 2.2, reach: 20, speed: 21, worth: 30000 };
  var CRASH = { wide: 4.2, springy: 0.75, grip: 7, hard: 7, fresh: 1.0, links: 3 };
  // Side by sides run nose to tail: hit one and it goes right down the line. next: seconds from one to the next
  var LINE = { gap: 6.8, next: 0.09, reach: 10.5, sweep: 500000 };
  // A rock slide. near: how close you have to pass the pile. hit: how close a rock comes to take one out. The rocks fan
  // out wide across the way, set off one after another over spread seconds, and run past where they're aimed by up to over
  var SLIDE = { rocks: 14, near: 9, hit: 4.4, wide: 10, spread: 0.7, over: 1.3, hop: 3 };
  var COMBO = { time: 2.5, step: 0.2, most: 4 };
  var RAMP = { long: 14, high: 4 };
  var WIDE = 80, BOTTOM = -350, AIM = { wait: 20 }; // how far across the open mountain goes, and where the run ends

  // ---------- The mountains ----------
  // jumps: the first is the end of the chute. The rest are ramps on the open mountain: where (x, z) and how wide
  // The side by sides run to a timetable. plan is the run it was drawn up for:
  //   pace: [from z down, -1 hold back, 0 roll, 1 push]   line: [from z down, x to be at]   slam: where each flight comes down, as z
  //   beats: the groups, in the order you set them off. n: how many, v: how fast, from: which side they come from
//     by 'slam': you come down on them off a jump, at about z
//     by 'slide': hit the pile of rocks on your way at z, and it slides to the spot `to`, taking `travel` seconds. They're due then
  // camp: the ones parked at the bottom. secret: some that aren't in the flyover
  // perch: boulders along the chute, [z, how far across]. rocks: loose boulders, [x, z]
  var MAPS = {
    imogene: {
      name: 'Imogene Pass', about: 'A wide chute and three big jumps.', look: 'alpine',
      chute: { half: 11, swing: 8, wave: 130, side: 1 },
      jumps: [{ x: 0, z: 150 }, { x: -24, z: -30, w: 22 }, { x: 22, z: -180, w: 22 }],
      plan: { pace: [[999, -1], [260, 1], [150, 0], [60, -1], [-30, 1], [-120, -1], [-180, 1], [-255, -1]], line: [[150, 6], [60, -24], [-30, -18], [-110, 22], [-180, 16], [-262, 30]], slam: [96, -86, -238] },
      beats: [{ by: 'slide', z: 240, to: [-54, 56], travel: 5, n: 5, v: 10, from: -1 }, { by: 'slam', z: 96, n: 6, v: 11, from: -1 }, { by: 'slide', z: 38, to: [54, -22], travel: 5, n: 5, v: 11, from: 1 },
        { by: 'slam', z: -86, n: 6, v: 12, from: 1 }, { by: 'slide', z: -142, to: [-54, -206], travel: 7, n: 6, v: 11, from: -1 }, { by: 'slam', z: -238, n: 6, v: 12, from: 1 }, { by: 'slide', z: -268, to: [-52, -296], travel: 8, n: 6, v: 10, from: -1 }],
      camp: { x: 30, z: -318, n: 10 }, secret: { x: -68, z: -112, n: 6 },
      perch: [[310, -4], [282, 5], [218, -5], [194, 4], [170, -3]], rocks: [[30, 20], [-40, -140], [20, -300]], tanks: [[-30, 62], [38, -84], [-22, -232]]
    },
    blackbear: {
      name: 'Black Bear Pass', about: 'First snow, a tighter chute on the other hand.', look: 'snow',
      chute: { half: 10, swing: 9, wave: 125, side: -1 },
      jumps: [{ x: 0, z: 150 }, { x: 28, z: -30, w: 19 }, { x: -24, z: -180, w: 19 }],
      plan: { pace: [[999, -1], [265, 1], [215, -1], [150, 0], [70, 1], [10, -1], [-90, 1], [-150, -1], [-200, 1], [-265, -1]], line: [[150, -8], [70, 26], [-30, 22], [-110, -22], [-180, -18], [-262, -30]], slam: [90, -92, -244] },
      beats: [{ by: 'slide', z: 240, to: [54, 58], travel: 5, n: 5, v: 11, from: 1 }, { by: 'slam', z: 90, n: 5, v: 12, from: 1 }, { by: 'slide', z: 34, to: [-54, -22], travel: 5, n: 5, v: 12, from: -1 },
        { by: 'slam', z: -92, n: 5, v: 13, from: -1 }, { by: 'slide', z: -146, to: [56, -176], travel: 6, n: 5, v: 12, from: 1 }, { by: 'slam', z: -244, n: 6, v: 13, from: -1 }, { by: 'slide', z: -272, to: [52, -300], travel: 8, n: 5, v: 11, from: 1 }],
      camp: { x: -32, z: -318, n: 10 }, secret: { x: 70, z: -210, n: 6 },
      perch: [[312, 5], [284, -5], [218, 4], [194, -5], [170, 3]], rocks: [[-28, 24], [42, -138], [-20, -296]], tanks: [[34, 56], [-36, -90], [26, -228]]
    },
    ophir: {
      name: 'Ophir Pass', about: 'The narrowest chute, narrow ramps and no room for error.', look: 'talus',
      chute: { half: 9, swing: 9, wave: 120, side: 1 },
      jumps: [{ x: 0, z: 150 }, { x: -32, z: -30, w: 16 }, { x: 30, z: -180, w: 16 }],
      plan: { pace: [[999, -1], [190, 1], [150, 0], [60, -1], [10, 1], [-70, -1], [-130, 1], [-190, -1], [-240, 1]], line: [[150, 10], [60, -32], [-30, -26], [-110, 28], [-180, 24], [-262, 36]], slam: [100, -84, -236] },
      beats: [{ by: 'slide', z: 240, to: [52, 58], travel: 4.5, n: 4, v: 12, from: 1 }, { by: 'slam', z: 100, n: 4, v: 13, from: 1 }, { by: 'slide', z: 36, to: [-54, -28], travel: 5, n: 4, v: 13, from: -1 },
        { by: 'slam', z: -84, n: 4, v: 14, from: -1 }, { by: 'slide', z: -136, to: [52, -170], travel: 6, n: 4, v: 14, from: 1 }, { by: 'slam', z: -236, n: 5, v: 14, from: -1 }, { by: 'slide', z: -268, to: [-52, -298], travel: 8, n: 4, v: 12, from: -1 }],
      camp: { x: 34, z: -320, n: 9 }, secret: { x: -72, z: -200, n: 6 },
      perch: [[314, -4], [288, 4], [266, -3], [216, 4], [196, -4], [172, 3]], rocks: [[0, 66], [-6, -82], [34, -296]], tanks: [[-34, 60], [36, -90], [-30, -226]]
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
  // What to press, this step, to drive the plan. It's also what the flyover and the pace ghost follow
  function follow(s) {
    var b = s.ball, map = MAPS[s.map], plan = map.plan, input = { steer: 0, speed: 0 };
    if (s.phase === 'aim') { input.go = true; return input; }
    function at(list, z) { var v = list[0][1]; list.forEach(function (e) { if (z <= e[0]) v = e[1]; }); return v; }
    input.speed = at(plan.pace, b.z);
    var want;
    if (b.ledge) want = (chute(s.map, b.z - 12) - b.x) / 0.4;
    else {
      // The next ramp comes first, when it's near
      var x = at(plan.line, b.z);
      map.jumps.forEach(function (j) { if (j.w && b.z > j.z && b.z < j.z + 75) x = j.x; });
      want = (x - b.x) * 1.4;
    }
    if (want - b.vx > 1.5) input.steer = 1; else if (want - b.vx < -1.5) input.steer = -1;
    if (can(s) && slamSpot(s).z <= plan.slam[Math.min(s.jumps, plan.slam.length) - 1]) input.boom = true;
    return input;
  }
  var plans = {};
  function timetable(id) {
    if (plans[id]) return plans[id];
    var map = MAPS[id], s = bare(id), path = [], landed = [], n = 0;
    while (!s.over && n++ < 60 * 90) {
      step(s, follow(s));
      if (s.phase !== 'aim') path.push([s.ball.x, s.ball.y, s.ball.z, s.rt]);
      s.events.forEach(function (e) { if (e.type === 'slam' && !s.train.some(function (p) { return p.x === e.x && p.z === e.z; })) landed.push({ x: e.x, z: e.z, t: s.rt }); });
    }
    var slams = 0, beats = map.beats.map(function (beat) {
      var at = beat.by === 'slam' && landed[slams++], pile = null;
      if (!at) { var p = path.filter(function (q) { return q[2] <= beat.z; })[0] || path[path.length - 1]; at = { x: p[0], z: p[2], t: p[3] }; if (beat.by === 'slide') pile = { x: p[0], y: p[1] - BALL.r, z: p[2], t: p[3] }; }
      if (pile) at = { x: beat.to[0], z: beat.to[1], t: pile.t + beat.travel };
      return { x: at.x, z: at.z, t: at.t, by: beat.by, pile: pile, travel: beat.travel, n: beat.n, v: beat.v, from: beat.from };
    });
    return (plans[id] = { beats: beats, path: path });
  }
  // Where the plan has you, rt seconds after the start
  function ghost(id, rt) { var path = timetable(id).path, p = path[Math.max(0, Math.min(path.length - 1, Math.round(rt / DT) - 1))]; return { x: p[0], y: p[1], z: p[2] }; }
  // And when it has you at z
  function due(id, z) { var path = timetable(id).path; for (var i = 0; i < path.length; i++) if (path[i][2] <= z) return path[i][3]; return path[path.length - 1][3]; }

  // A crossing runs straight across, swaying a little, and is where you're going at the moment you're due
  function across(beat, x) { return beat.z + 5 * Math.sin((x - beat.x) / 26); }
  function cross(s, c) {
    var beat = c.beat, x = beat.x + beat.from * -1 * (beat.v * (s.rt - beat.t) - c.off), z = across(beat, x);
    c.x = x; c.z = z; c.y = height(s.g, x, z); c.speed = beat.v;
    c.head = Math.atan2(-beat.from, -(across(beat, x - beat.from) - z));
  }
  // Everything where it would be rt seconds in, for the flyover
  function place(s, rt) { s.rt = rt; s.cars.forEach(function (c) { if (c.beat && c.state === 'drive') cross(s, c); }); }

  // ---------- Rock slides ----------

  // Where a slide's rock k is, u of the way there in time. It gathers speed, and tumbles off whatever the pile was perched on
  function slideAt(g, slide, rock, u, out) {
    var e = Math.pow(Math.max(0, u), 1.3), dx = slide.to[0] - slide.x, dz = slide.to[1] - slide.z, far = Math.hypot(dx, dz) || 1, side = rock.side * Math.min(1, e * 1.8);
    out.x = slide.x + dx * e - dz / far * side + rock.jx * (1 - Math.min(1, e * 4)); out.z = slide.z + dz * e + dx / far * side + rock.jz * (1 - Math.min(1, e * 4));
    var drop = Math.max(0, slide.y - height(g, slide.x, slide.z)), left = 1 - Math.min(1, e * 2.2);
    out.y = height(g, out.x, out.z) + ROCK.r * 0.8 + drop * left * left + rock.jy * (1 - Math.min(1, e * 4)) + Math.abs(Math.sin(e * far / 8 + rock.side)) * SLIDE.hop * Math.min(1, e * 4) * (1 - 0.6 * Math.min(1, e));
    return out;
  }
  function slidePile(g, beat, group) {
    var slide = { x: beat.pile.x, y: beat.pile.y, z: beat.pile.z, to: [beat.x, beat.z], travel: beat.travel, group: group, state: 'set', t0: 0, rocks: [] };
    for (var k = 0; k < SLIDE.rocks; k++) {
      var rock = { side: ((k * 37) % 16 - 7.5) / 7.5 * SLIDE.wide, delay: (k % 8) / 8 * SLIDE.spread, far: 1 + ((k * 7) % 5) / 4 * (SLIDE.over - 1), jx: ((k % 4) - 1.5) * 1.7, jz: (((k >> 2) % 4) - 1.5) * 1.3, jy: k < 9 ? 0 : k < 14 ? 2.6 : 5, x: 0, y: 0, z: 0, u: 0, done: false };
      // Piled up where they wait
      rock.x = slide.x + rock.jx; rock.z = slide.z + rock.jz; rock.y = slide.y + ROCK.r * 0.6 + rock.jy;
      slide.rocks.push(rock);
    }
    return slide;
  }
  function release(s, slide) { slide.state = 'go'; slide.t0 = s.rt; s.events.push({ type: 'slide', x: slide.x, y: slide.y, z: slide.z }); }
  var spot = { x: 0, y: 0, z: 0 };
  function runSlides(s) {
    var b = s.ball, running = 0, all = s.cars.concat(s.crew);
    s.slides.forEach(function (slide) {
      if (slide.state === 'set') {
        if (s.phase === 'roll' && Math.hypot(b.x - slide.x, b.z - slide.z) < SLIDE.near && Math.abs(b.y - BALL.r - slide.y) < 9) { release(s, slide); b.vx *= 0.97; }
        return;
      }
      if (slide.state !== 'go') return;
      var left = 0;
      slide.rocks.forEach(function (rock) {
        if (rock.done) return;
        left++;
        var was = rock.u, u = (s.rt - slide.t0 - rock.delay) / slide.travel; if (u <= 0) return;
        rock.u = Math.min(u, rock.far);
        slideAt(s.g, slide, rock, rock.u, spot);
        var vx = (spot.x - rock.x) / DT, vz = (spot.z - rock.z) / DT; rock.x = spot.x; rock.y = spot.y; rock.z = spot.z;
        if (u >= rock.far) rock.done = true;
        if (was < 0.08) return;
        all.forEach(function (c) {
          if (c.state !== 'drive') return;
          var dx = c.x - rock.x, dz = c.z - rock.z, d = Math.hypot(dx, dz); if (d > SLIDE.hit || Math.abs(c.y - rock.y) > 7) return;
          var k = Math.min(1, 26 / (Math.hypot(vx, vz) || 1));
          wreck(s, c, vx * k * 0.7 + dx / (d || 1) * 7, 5, vz * k * 0.7 + dz / (d || 1) * 7, 1, 'slide');
        });
        s.props.forEach(function (p) { if (p.type === 'tank' && p.state === 'sit' && Math.hypot(p.x - rock.x, p.z - rock.z) < ROCK.r + TANK.r) ignite(s, p); });
      });
      if (left) running++; else slide.state = 'done';
    });
    return running;
  }

  // The tracks they've worn
  var routeCache = {};
  function routes(id) {
    if (routeCache[id]) return routeCache[id];
    var map = MAPS[id], out = timetable(id).beats.map(function (beat) { var pts = []; for (var x = -150; x <= 150; x += 6) pts.push([x, across(beat, x)]); return path(pts); });
    [map.camp, map.secret].forEach(function (c) { var pts = []; for (var i = 0; i <= 24; i++) { var a = i / 24 * Math.PI * 2; pts.push([c.x + Math.cos(a) * ringSize(c.n), c.z + Math.sin(a) * ringSize(c.n)]); } out.push(path(pts)); });
    return (routeCache[id] = out);
  }
  function ringSize(n) { return n * 7 / (Math.PI * 2); }

  // ---------- A run ----------

  // The mountain with nothing on it but the boulder
  function bare(id) {
    var g = ground(id), map = MAPS[id], props = [];
    map.perch.forEach(function (v) { props.push({ type: 'rock', x: chute(id, v[0]) + v[1], z: v[0], y: chuteHeight(v[0]), vx: 0, vy: 0, vz: 0, state: 'perch' }); });
    return {
      map: id, g: g, t: 0, rt: 0, phase: 'aim', over: false, cars: [], crew: [], props: props, groups: [],
      ball: { x: chute(id, LEDGE.top), y: chuteHeight(LEDGE.top) + BALL.r, z: LEDGE.top, vx: 0, vy: 0, vz: 0, air: false, resting: false, ledge: true },
      train: [], trail: [], slides: [], score: 0, wrecked: 0, hits: 0, found: false, fines: 0, total: 0, jumps: 0, slams: 0, dry: 0, leap: null, fuses: [], combo: 0, comboT: 0, best: 0, quiet: 0, done: 0, events: []
    };
  }
  function create(id) {
    var s = bare(id), g = s.g, map = MAPS[id];
    function car(group, x, z, head) {
      var i = s.cars.length, kind = (i * 5) % 11 === 3 ? 'hauler' : MIX[i % MIX.length];
      var c = { i: i, pack: s.groups.length, group: group, kind: kind, speed: 0, state: 'drive', x: x, y: height(g, x, z), z: z, vx: 0, vy: 0, vz: 0, head: head, roll: 0, pitch: 0, spin: 0, chain: 0, age: 0, still: 0, was: {} };
      s.cars.push(c); group.cars.push(c); return c;
    }
    timetable(id).beats.forEach(function (beat) {
      var group = { cars: [], x: beat.x, z: beat.z, t: beat.t, by: beat.by, hit: false };
      for (var k = 0; k < beat.n; k++) { var c = car(group, 0, 0, 0); c.beat = beat; c.off = (k - (beat.n - 1) / 2) * LINE.gap; cross(s, c); }
      if (beat.pile) s.slides.push(slidePile(g, beat, s.groups.length));
      s.groups.push(group);
    });
    [['camp', map.camp], ['secret', map.secret]].forEach(function (p) {
      var at = p[1], group = { cars: [], x: at.x, z: at.z, hit: false, secret: p[0] === 'secret', ring: true };
      for (var k = 0; k < at.n; k++) { var a = k / at.n * Math.PI * 2; car(group, at.x + Math.cos(a) * ringSize(at.n), at.z + Math.sin(a) * ringSize(at.n), a + Math.PI); }
      s.groups.push(group);
      if (p[0] === 'camp') s.props.push({ type: 'tank', x: at.x, z: at.z, y: height(g, at.x, at.z), vx: 0, vy: 0, vz: 0, state: 'sit' });
    });
    s.total = s.cars.length; s.crossings = s.groups.filter(function (q) { return !q.secret; }).length;
    s.crew = ['rust', 'slate', 'ochre'].map(function (name, k) { return { name: name, d: 90 + (2 - k) * 11, speed: 2.6, state: 'drive', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, head: 0, roll: 0, pitch: 0, spin: 0, age: 0, still: 0, was: {} }; });
    map.rocks.forEach(function (v) { s.props.push({ type: 'rock', x: v[0], z: v[1], y: height(g, v[0], v[1]), vx: 0, vy: 0, vz: 0, state: 'sit' }); });
    map.tanks.forEach(function (v) { s.props.push({ type: 'tank', x: v[0], z: v[1], y: height(g, v[0], v[1]), vx: 0, vy: 0, vz: 0, state: 'sit' }); });
    s.crew.forEach(function (c) { drive(s, c, c.d, g.trail); });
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
    var fling = c.name ? 1 : KINDS[c.kind].fling;
    c.state = 'fly'; c.age = 0; c.air = 0; c.vx = vx * fling; c.vy = vy * fling; c.vz = vz * fling; c.spin = 3 + (c.i === undefined ? 1 : (c.i * 13) % 7) * 0.7; c.y += 0.4;
    if (c.name) { // One of the good ones
      s.fines++; s.combo = 0; s.events.push({ type: 'fine', x: c.x, y: c.y, z: c.z, name: c.name }); return;
    }
    c.chain = chain; s.wrecked++; s.combo = s.comboT > 0 ? s.combo + 1 : 1; s.comboT = COMBO.time; s.best = Math.max(s.best, s.combo);
    // Landing right on one is what counts
    var worth = Math.round(KINDS[c.kind].value * (by === 'slam' ? DROP.direct : 1) * multiplier(s.combo) / 100) * 100; s.score += worth;
    if (c.kind === 'hauler') s.fuses.push({ t: FUEL.fuse, car: c });
    s.fuses.push({ t: LINE.next, line: c, at: { x: c.x, z: c.z } });
    if (!c.group.hit) {
      c.group.hit = true;
      if (c.group.secret) { s.found = true; s.events.push({ type: 'secret' }); }
      else { s.hits++; s.events.push({ type: 'hit', n: s.hits, x: c.x, y: c.y, z: c.z }); if (s.hits === s.crossings && !s.fines) { s.score += LINE.sweep; s.events.push({ type: 'sweep' }); } }
    }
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

  function domino(s, c, at) {
    c.group.cars.forEach(function (n) {
      if (n === c || n.state !== 'drive') return;
      var dx = n.x - at.x, dz = n.z - at.z, d = Math.hypot(dx, dz); if (d > LINE.reach) return;
      wreck(s, n, dx / (d || 1) * 9 + c.vx * 0.3, 3.5 + (n.i % 3), dz / (d || 1) * 9 + (n.i % 2 ? 5 : -5), 1, 'domino');
    });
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
  // Whether pressing the button would slam now
  function can(s) {
    var b = s.ball;
    return s.phase === 'roll' && !b.ledge && !!s.leap && !s.leap.slam && s.leap.t > 0.2 && b.y - height(s.g, b.x, b.z) > BALL.r + 3;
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
    if (b.resting) return;
    var pace = Math.max(-1, Math.min(1, input.speed || 0)), target = BALL.speed + pace * (pace > 0 ? BALL.push : BALL.brake);
    if (b.ledge) return rollLedge(s, steer, target);
    if (s.leap) {
      var leap = s.leap; leap.t += DT;
      if (!leap.slam) b.vx += steer * DROP.steer * DT;
      b.vy -= DROP.fall * DT; b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT;
      offSpur(s);
      var down = height(g, b.x, b.z) + BALL.r;
      if (b.y <= down && b.vy < 0) {
        b.y = down; b.air = false; b.vy = 0; s.leap = null; b.vz = -target; b.vx *= 0.5;
        var small = !leap.slam;
        s.events.push({ type: 'slam', x: b.x, y: b.y, z: b.z, small: small });
        blast(s, b.x, b.z, leap.slam ? DROP.reach : DROP.soft, DROP.blow, 'slam');
      } else { var to = landing(g, b.x, b.y, b.z, b.vx, b.vy, b.vz); leap.x = to.x; leap.z = to.z; }
      return;
    }
    var was = b.z;
    b.vx += steer * BALL.steer * DT; b.vx *= 1 - 0.9 * DT;
    if (b.z < BOTTOM) b.vz *= 1 - 2.2 * DT; else b.vz += (-target - b.vz) * 1.6 * DT;
    // The sides of the valley turn it back in
    if (Math.abs(b.x) > WIDE) b.vx -= Math.sign(b.x) * (Math.abs(b.x) - WIDE) * 4 * DT;
    b.x += b.vx * DT; b.z += b.vz * DT; b.y = height(g, b.x, b.z) + BALL.r;
    MAPS[s.map].jumps.forEach(function (j) { if (j.w && b.z > j.z && b.z < j.z + RAMP.long && Math.abs(b.x - j.x) <= j.w / 2 + 2) b.y += (j.z + RAMP.long - b.z) / RAMP.long * RAMP.high; });
    offSpur(s);
    MAPS[s.map].jumps.forEach(function (j) {
      if (!j.w || was <= j.z || b.z > j.z || Math.abs(b.x - j.x) > j.w / 2 + 2 || s.leap) return;
      s.jumps++; b.y += RAMP.high; launch(s, b.vx * 0.5, 16, b.vz * DROP.speed, 'jump');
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
  function rollLedge(s, steer, target) {
    var b = s.ball, c = MAPS[s.map].chute, turn = (chute(s.map, b.z + 1) - chute(s.map, b.z - 1)) / 2;
    var v = -b.vz; b.vz = -(v + Math.max(-LEDGE.accel * DT, Math.min(LEDGE.accel * DT, target + 2 - v)));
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
    launch(s, b.vx * 0.5 + side, why === 'lip' ? DROP.up : 4, why === 'lip' ? b.vz * DROP.speed : b.vz * 0.6, why);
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
      if (input.boom && can(s)) slam(s);
      rollBall(s, input);
    }
    if (s.comboT > 0) { s.comboT -= DT; if (s.comboT <= 0) s.combo = 0; }

    var cars = s.cars, all = cars.concat(s.crew), i, j, c, o, dx, dz, d, moving = 0;
    s.crew.forEach(function (c) { if (c.state === 'drive' && s.rt > 0) { c.d = Math.min(g.trail.len - 1, c.d + 2.6 * DT); drive(s, c, c.d, g.trail); } });
    for (i = 0; i < cars.length; i++) { c = cars[i]; if (c.state === 'drive' && c.beat) cross(s, c); }
    for (i = s.fuses.length - 1; i >= 0; i--) {
      var f = s.fuses[i]; if ((f.t -= DT) > 0) continue;
      s.fuses.splice(i, 1);
      if (f.line) { domino(s, f.line, f.at); continue; }
      var o = f.car || f.tank; s.events.push({ type: 'blast', x: o.x, y: o.y, z: o.z, big: !!f.tank });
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
    moving += rollRocks(s) + fall(s) + runSlides(s);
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
    // It's over when the boulder has stopped at the bottom, the slides have run out and everything has settled
    if (b.resting) s.done += DT; else s.done = 0;
    if (b.resting && !moving && !s.leap && !s.fuses.length) s.quiet += DT; else s.quiet = 0;
    if (s.quiet > 1.2 || s.done > 20) { s.over = true; s.phase = 'over'; s.events.push({ type: 'over' }); }
    return s;
  }

  return { DT: DT, LINE: LINE, follow: follow, timetable: timetable, ghost: ghost, due: due, place: place, across: across, RAMP: RAMP, LEDGE: LEDGE, DROP: DROP, BOTTOM: BOTTOM, WIDE: WIDE, chute: chute, chuteHeight: chuteHeight, landing: landing, slamSpot: slamSpot, can: can, ROCK: ROCK, TANK: TANK, CRASH: CRASH, FUEL: FUEL, BALL: BALL, SLIDE: SLIDE, AIM: AIM, KINDS: KINDS, MAPS: MAPS, ORDER: ORDER, create: create, step: step, ground: ground, height: height, routes: routes, multiplier: multiplier };
})();
