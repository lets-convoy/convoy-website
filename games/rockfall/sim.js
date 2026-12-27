// The rules of Rockfall, with no drawing and no page access, so scripts can play them.
//   const s = ROCKFALL.create('imogene')
//   ROCKFALL.step(s, { steer: -1 to 1, go: true once to set off, boom: true to ignite })   one step of DT seconds
// There is no chance in it: the same input always gives the same run.
// On the map x is right and -z is downhill. Distances are meters. The height of anything on the road depends only on z.
window.ROCKFALL = (function () {
  'use strict';

  // ---------- Tuning ----------

  var DT = 1 / 60;
  var DRIVE = {
    push: 14, accel: 7, top: 32, // the speed it sets off at, how hard it gathers more, and the fastest it goes
    side: 20, grip: 80,          // how fast it can move across the road, and how quickly it answers the wheel
    trucks: 3                    // trucks to a run: go over the edge and the next one sets off
  };
  var CRASH = {
    wreck: 5,        // how fast two things have to close on each other to wreck
    shunt: 0.72,     // the speed you keep after ramming one from behind (less for a dead-center hit)
    slow: 15,        // and ram one dead center when you're slower than this, and you're stopped in the pile: crashed
    clip: 1.8,       // hit this far off center, or further, and it's a clip: you knock it aside and drive on
    springy: 0.45, gawp: 4, keep: 0.55, burst: 14,
    grip: 4,         // how quickly a wreck slides to a stop, m/s²
    nudge: 7         // how hard a crashed truck can still be steered
  };
  var BOOM = { need: [7, 14, 22], reach: 27, speed: 27, throw: 46, slam: 18 };
  var FUEL = { fuse: 0.6, reach: 13, speed: 17, worth: 30000 };
  var COMBO = { time: 2.5, step: 0.2, most: 4 };
  var ROAD = { half: 10, start: 340, end: -356, open: 34, steep: 0.13 }; // open: a junction is level and unfenced this far either side
  var KINDS = {
    two: { value: 12000, len: 5.6, wide: 3.4, mass: 1 },
    four: { value: 18000, len: 6.8, wide: 3.4, mass: 1.3 },
    hauler: { value: 25000, len: 7.6, wide: 3.6, mass: 1.8 },
    bus: { value: 90000, len: 13, wide: 4.2, mass: 4.5 }
  };
  var TRUCK = { len: 6.6, wide: 3.6, mass: 2.4 };
  var ROCK = { r: 2.4, mass: 5, pull: 4, top: 22 };
  var DRUM = { r: 2.2 };
  var NAMES = ['rust', 'slate', 'ochre'];

  // ---------- The passes ----------
  // Each has three junctions. A car hit further down the mountain counts for more.
  //   queue: side by sides stopped bumper to bumper in your lane, waiting to get through
  //   oncoming: how many are coming up the other lane at you
  //   cross: how many come along the side road from each side, and how fast
  //   buses: parked, [x from the middle of the junction, z, facing: 0 along the trail or 1 across it]
  //   drums: fuel, [x, z]
  var JUNCTIONS = [60, -110, -280], WORTH = [1, 1.5, 2];
  var MAPS = {
    imogene: {
      name: 'Imogene Pass', about: 'A wide trail down to three busy junctions.', look: 'alpine',
      swing: 9, wave: 160, half: 10, cliff: [-1, 1, -1],
      rocks: [[262, 7], [178, -7], [118, 6]],
      junctions: [
        { queue: 4, oncoming: 2, cross: 4, speed: 9, buses: [[-22, -12, 1], [-36, -12, 1]], drums: [[14, -13]] },
        { queue: 7, oncoming: 3, cross: 8, speed: 10, buses: [[-20, 11, 1], [22, -12, 1], [36, -12, 1]], drums: [[-14, -13], [15, 13]] },
        { queue: 8, oncoming: 2, cross: 9, speed: 11, buses: [[-10, -13, 1], [5, -13, 1], [20, -13, 1], [-25, -13, 1]], drums: [[-30, 12], [24, 12]] }
      ]
    },
    blackbear: {
      name: 'Black Bear Pass', about: 'First snow, tighter bends and buses nose to tail.', look: 'snow',
      swing: 10, wave: 140, half: 9.5, cliff: [1, -1, 1],
      rocks: [[255, -6], [190, 6], [-28, -6]],
      junctions: [
        { queue: 5, oncoming: 4, cross: 4, speed: 10, buses: [[18, -11, 1], [32, -11, 1], [46, -11, 1]], drums: [[-13, -12]] },
        { queue: 8, oncoming: 3, cross: 8, speed: 11, buses: [[-9, -20, 0], [-9, -35, 0], [24, 11, 1]], drums: [[14, -13], [-16, 13]] },
        { queue: 8, oncoming: 3, cross: 10, speed: 11, buses: [[-28, -12, 1], [-14, -12, 1], [14, -12, 1], [28, -12, 1]], drums: [[0, -20], [-34, 12]] }
      ]
    },
    ophir: {
      name: 'Ophir Pass', about: 'The narrowest trail, and junctions packed solid.', look: 'talus',
      swing: 10, wave: 128, half: 9, cliff: [-1, -1, 1],
      rocks: [[268, 6], [200, -6], [-200, 5]],
      junctions: [
        { queue: 6, oncoming: 3, cross: 4, speed: 10, buses: [[-19, -11, 1], [19, -11, 1]], drums: [[13, 12]] },
        { queue: 8, oncoming: 4, cross: 9, speed: 11, buses: [[-22, 11, 1], [-36, 11, 1], [22, -11, 1], [36, -11, 1]], drums: [[0, -18]] },
        { queue: 9, oncoming: 3, cross: 10, speed: 12, buses: [[-7, -14, 1], [8, -14, 1], [23, -14, 1], [-22, -14, 1], [9, -30, 0]], drums: [[-30, 12], [30, 12], [0, 22]] }
      ]
    }
  };
  var ORDER = ['imogene', 'blackbear', 'ophir'];

  // ---------- The road ----------

  function ease(k) { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); }
  // How far z is from the nearest junction
  function near(z) { var best = Infinity, n = 0; for (var i = 0; i < JUNCTIONS.length; i++) { var d = Math.abs(z - JUNCTIONS[i]); if (d < best) { best = d; n = i; } } return { d: best, n: n }; }
  var grounds = {};
  function ground(id) {
    if (grounds[id]) return grounds[id];
    var m = MAPS[id], low = ROAD.end - 90, high = ROAD.start + 60, ys = [], y = 0;
    for (var z = low; z <= high; z += 2) { ys.push(y); y += 2 * ROAD.steep * ease((near(z + 1).d - ROAD.open * 0.7) / 24); }
    return (grounds[id] = { id: id, map: m, low: low, ys: ys, half: m.half });
  }
  function height(g, z) { var k = Math.max(0, Math.min(g.ys.length - 1.001, (z - g.low) / 2)), i = Math.floor(k); return g.ys[i] + (g.ys[i + 1] - g.ys[i]) * (k - i); }
  // The middle of the road. It winds between junctions and runs straight into them
  function middle(g, z) { return g.map.swing * Math.sin(z / g.map.wave * Math.PI * 2) * ease((near(z).d - ROAD.open) / 40) * ease((ROAD.start - 20 - z) / 40); }
  // Which side of the road drops away here: -1 left, 1 right, or 0 at a junction. The other side is a rock wall
  function cliff(g, z) {
    if (near(z).d < ROAD.open) return 0;
    var i = 0; while (i < JUNCTIONS.length && z < JUNCTIONS[i]) i++;
    return g.map.cliff[Math.min(i, g.map.cliff.length - 1)];
  }

  // ---------- A run ----------

  function body(type, kind, x, z, h, mass, len, wide) {
    var n = Math.max(1, Math.round(len / wide + 0.3)), r = wide / 2, at = [];
    for (var i = 0; i < n; i++) at.push(n === 1 ? 0 : -(len / 2 - r) + i * (len - wide) / (n - 1));
    return { type: type, kind: kind, x: x, y: 0, z: z, h: h, vx: 0, vz: 0, w: 0, m: mass, len: len, wide: wide, r: r, at: at, I: mass * (len * len + wide * wide) / 12, state: 'drive', speed: 0, want: 0, wait: 0, level: 0, roll: 0, pitch: 0, spin: 0, vy: 0, age: 0, seen: false };
  }
  // h is the heading: 0 is downhill, and it turns toward +x
  function fx(b) { return Math.sin(b.h); }
  function fz(b) { return -Math.cos(b.h); }

  function traffic(g) {
    var cars = [], drums = [], rocks = [], i = 0;
    function car(kind, x, z, h, speed, level, wait) {
      var k = KINDS[kind], c = body('car', kind, x, z, h, k.mass, k.len, k.wide);
      c.speed = c.want = speed; c.level = level; c.wait = wait || 0; c.i = cars.length; c.paint = (cars.length * 3 + level) % 7;
      c.y = height(g, z); cars.push(c); return c;
    }
    function next() { i++; return (i * 5) % 11 === 3 ? 'hauler' : (i * 7) % 5 < 2 ? 'four' : 'two'; }
    g.map.junctions.forEach(function (j, level) {
      var z = JUNCTIONS[level], lane = g.half / 2, back, k, side;
      // The queue, bumper to bumper up from the junction
      for (k = 0, back = z + 14; k < j.queue; k++) { var kind = next(), len = KINDS[kind].len; var at = back + len / 2; car(kind, middle(g, at) + lane, at, 0, 0, level).follow = lane; back += len + 1.2; }
      // Coming up the other lane
      for (k = 0; k < j.oncoming; k++) var up = z - 30 - k * 19; car(next(), middle(g, up) - lane, up, Math.PI, 7, level, level * 2).follow = -lane;
      // Along the side road, both ways. They're timed to be crossing as you get there
      var due = (ROAD.start - z) / (DRIVE.top * 0.82);
      [-1, 1].forEach(function (side) {
        for (var k = 0; k < j.cross; k++) car(next(), side * (16 + j.speed * due * 0.55 + k * (18 - level * 3)), z + side * 4.6, -side * Math.PI / 2, j.speed, level, side > 0 ? 0.6 : 0);
      });
      j.buses.forEach(function (b) { car('bus', b[0], z + b[1], b[2] ? Math.PI / 2 : 0, 0, level); });
      j.drums.forEach(function (d) { var p = body('drum', 'drum', d[0], z + d[1], 0, 1, DRUM.r * 2, DRUM.r * 2); p.y = height(g, p.z); p.state = 'sit'; p.level = level; drums.push(p); });
    });
    // A row of buses across the bottom: nothing gets past
    [-33, -18, -3, 12, 27].forEach(function (x) { car('bus', x, ROAD.end, Math.PI / 2, 0, 2); });
    // With a car park full in front of them, the biggest prize for whoever gets that far
    [-22, -15, -8, -1, 6, 13, 20].forEach(function (x, n) { for (var k = 0; k < 2; k++) car(next(), x + (n % 2), ROAD.end + 11 + k * 8, 0, 0, 2); });
    [-28, 27].forEach(function (x) { var p = body('drum', 'drum', x, ROAD.end + 12, 0, 1, DRUM.r * 2, DRUM.r * 2); p.y = height(g, p.z); p.state = 'sit'; drums.push(p); });
    g.map.rocks.forEach(function (r) { var p = body('rock', 'rock', middle(g, r[0]) + r[1], r[0], 0, ROCK.mass, ROCK.r * 2, ROCK.r * 2); p.y = height(g, p.z); p.state = 'sit'; rocks.push(p); });
    return { cars: cars, props: drums.concat(rocks) };
  }
  function player(g, n) {
    var p = body('truck', NAMES[n], g.half / 2, ROAD.start, 0, TRUCK.mass, TRUCK.len, TRUCK.wide);
    p.y = height(g, p.z); p.state = 'aim'; p.crashed = false; return p;
  }

  function create(id) {
    var g = ground(id), t = traffic(g);
    return { map: id, g: g, t: 0, rt: 0, phase: 'aim', over: false, ball: player(g, 0), trucks: DRIVE.trucks, cars: t.cars, props: t.props, score: 0, wrecked: 0, total: t.cars.length, meter: 0, need: BOOM.need[0], booms: 0, after: 0, lost: 0, quiet: 0, dry: 0, fuses: [], combo: 0, comboT: 0, best: 0, far: 0, events: [] };
  }
  // Another truck at the top, with everything as it was
  function again(s) {
    var t = traffic(s.g), trucks = s.trucks;
    var fresh = create(s.map);
    for (var k in fresh) if (k !== 'events') s[k] = fresh[k];
    s.cars = t.cars; s.props = t.props; s.trucks = trucks; s.ball = player(s.g, DRIVE.trucks - trucks);
    s.events.push({ type: 'again', name: s.ball.kind });
  }

  function multiplier(combo) { return Math.min(COMBO.most, 1 + Math.max(0, combo - 1) * COMBO.step); }

  function can(s) { return s.phase === 'roll' && s.ball.crashed && s.meter >= s.need ? 'ignite' : ''; }

  // ---------- Hitting things ----------

  function loose(o) { if (o.state === 'drive' || o.state === 'sit') o.state = 'loose'; }
  function wreck(s, c, by) {
    if (c.state === 'wreck' || c.type !== 'car') return;
    c.state = 'wreck'; c.age = 0; s.wrecked++; s.dry = 0;
    s.combo = s.comboT > 0 ? s.combo + 1 : 1; s.comboT = COMBO.time; s.best = Math.max(s.best, s.combo);
    var worth = Math.round(KINDS[c.kind].value * WORTH[c.level] * multiplier(s.combo) / 100) * 100; s.score += worth;
    c.spin = 1.5 + (c.i % 7) * 0.4; c.vy = by === 'boom' ? 9 : c.kind === 'bus' ? 2 : 4;
    if (s.meter < s.need) { s.meter = Math.min(s.need, s.meter + (c.kind === 'bus' ? 2 : 1)); if (s.meter >= s.need) s.events.push({ type: 'full' }); }
    if (c.kind === 'hauler') s.fuses.push({ t: FUEL.fuse, o: c });
    s.events.push({ type: 'wreck', x: c.x, y: c.y, z: c.z, worth: worth, combo: s.combo, by: by, kind: c.kind });
  }
  function ignite(s, p) {
    if (p.state === 'gone') return;
    p.state = 'gone'; s.score += FUEL.worth; s.dry = 0; s.fuses.push({ t: 0.12, o: p, drum: true });
  }
  // The truck you're driving has hit something too squarely: you're along for the ride now
  function crash(s) {
    var p = s.ball; if (p.crashed) return;
    p.crashed = true; p.hitAt = s.rt; p.state = 'wreck';
    // Most of your speed goes into the smash, so you stop where the pile-up is
    p.vx *= CRASH.keep; p.vz *= CRASH.keep; p.spin = 2; p.vy = 6; s.events.push({ type: 'crash', x: p.x, y: p.y, z: p.z });
    // and the smash scatters whatever's close
    blast(s, p.x, p.z, CRASH.burst, 14, p);
  }
  function blast(s, x, z, reach, speed, but) {
    s.cars.concat(s.props, [s.ball]).forEach(function (o) {
      if (o === but || o.state === 'gone' || o.state === 'fallen') return;
      var dx = o.x - x, dz = o.z - z, d = Math.hypot(dx, dz); if (d > reach + o.len / 3) return;
      if (o.type === 'drum') return ignite(s, o);
      var k = speed * Math.max(0.3, 1 - d / reach * 0.55) / (d || 1) / Math.sqrt(o.m);
      if (o === s.ball) crash(s);
      o.vx += dx * k; o.vz += dz * k; o.w += (dx > 0 ? 1.5 : -1.5);
      if (o.type === 'car') { wreck(s, o, 'boom'); o.vy = 7; } else loose(o);
    });
  }

  // Two bodies, made of circles down their length. Returns the deepest touch, or null
  function touch(a, b) {
    var dx = b.x - a.x, dz = b.z - a.z, reach = (a.len + b.len) / 2 + 0.5;
    if (dx > reach || dx < -reach || dz > reach || dz < -reach) return null;
    var best = null;
    for (var i = 0; i < a.at.length; i++) {
      var ax = a.x + fx(a) * a.at[i], az = a.z + fz(a) * a.at[i];
      for (var j = 0; j < b.at.length; j++) {
        var bx = b.x + fx(b) * b.at[j], bz = b.z + fz(b) * b.at[j], ex = bx - ax, ez = bz - az, d = Math.hypot(ex, ez), deep = a.r + b.r - d;
        if (deep > 0 && (!best || deep > best.deep)) best = { deep: deep, nx: ex / (d || 1), nz: ez / (d || 1), x: ax + ex / (d || 1) * (a.r - deep / 2), z: az + ez / (d || 1) * (a.r - deep / 2) };
      }
    }
    return best;
  }
  function hit(s, a, b, c) {
    var p = s.ball;
    if (a.type === 'drum') return ignite(s, a);
    if (b.type === 'drum') return ignite(s, b);
    var rax = c.x - a.x, raz = c.z - a.z, rbx = c.x - b.x, rbz = c.z - b.z;
    var vax = a.vx - a.w * raz, vaz = a.vz + a.w * rax, vbx = b.vx - b.w * rbz, vbz = b.vz + b.w * rbx;
    var closing = (vax - vbx) * c.nx + (vaz - vbz) * c.nz;
    var driving = !p.crashed && (a === p || b === p), other = a === p ? b : a;
    if (driving && other.type === 'rock') {
      // A boulder never stops you: you knock it loose and it goes on down the trail ahead of you
      if (closing <= 0) return;
      loose(other); other.age = 0; other.vx = p.vx + (other.x - p.x) * 2; other.vz = -Math.max(ROCK.top, p.speed * 1.15); other.z = p.z - (other.len + p.len) / 2 - 0.5;
      p.speed *= 0.93; s.events.push({ type: 'loose', x: other.x, y: other.y, z: other.z }); return;
    }
    if (driving && closing > 2) {
      // Head on into it, or just a corner of it?
      var off = Math.abs((other.x - p.x) * Math.cos(p.h) + (other.z - p.z) * Math.sin(p.h)), across = Math.abs(Math.sin(other.h - p.h));
      var clip = closing < CRASH.wreck ? true : off > CRASH.clip + across * 0.6 + (other.kind === 'bus' ? 0.9 : 0);
      // Ramming one from behind sends it on into the next, and you keep going while you've the speed for it
      if (other.kind !== 'bus' && Math.cos(other.h - p.h) > 0.8 && (clip || p.speed > CRASH.slow)) {
        var way = (other.x - p.x) * Math.cos(p.h) + (other.z - p.z) * Math.sin(p.h) > 0 ? 1 : -1;
        loose(other); other.vx = p.vx * 0.5 + Math.cos(p.h) * way * (4 + off * 4); other.vz = -p.speed * 0.95; other.w = way * 2; other.z -= c.deep + 0.6;
        if (other.type === 'car' && closing >= CRASH.wreck) wreck(s, other, 'shunt');
        p.speed *= off > CRASH.clip ? 0.88 : CRASH.shunt;
        s.events.push({ type: 'clip', x: c.x, y: p.y, z: c.z, hard: closing });
        return;
      }
      if (clip) {
        // Knocked aside, and you carry on
        var side = (other.x - p.x) * Math.cos(p.h) + (other.z - p.z) * Math.sin(p.h) > 0 ? 1 : -1, sx = Math.cos(p.h) * side, sz = Math.sin(p.h) * side;
        var big = other.kind === 'bus';
        if (!big) {
          loose(other); other.vx = sx * 12 + p.vx * 0.5; other.vz = sz * 12 + p.vz * 0.5; other.w = side * 3;
          other.x += sx * 1.2; other.z += sz * 1.2;
          if (other.type === 'car' && closing >= CRASH.wreck) wreck(s, other, 'clip');
        }
        p.x -= sx * (big ? c.deep + 0.3 : 0.2); p.z -= sz * (big ? c.deep + 0.3 : 0.2);
        p.speed *= big ? 0.7 : 0.87; p.vx = -sx * (big ? 9 : 2);
        s.events.push({ type: 'clip', x: c.x, y: p.y, z: c.z, hard: closing });
        return;
      }
      crash(s);
    }
    loose(a); loose(b);
    // Push them apart, the heavier one less
    var ia = 1 / a.m, ib = 1 / b.m, apart = c.deep / (ia + ib) * 0.85;
    a.x -= c.nx * apart * ia; a.z -= c.nz * apart * ia; b.x += c.nx * apart * ib; b.z += c.nz * apart * ib;
    if (closing <= 0) return;
    var ca = rax * c.nz - raz * c.nx, cb = rbx * c.nz - rbz * c.nx;
    var j = (1 + CRASH.springy) * closing / (ia + ib + ca * ca / a.I + cb * cb / b.I);
    a.vx -= c.nx * j * ia; a.vz -= c.nz * j * ia; a.w -= ca * j / a.I; b.vx += c.nx * j * ib; b.vz += c.nz * j * ib; b.w += cb * j / b.I;
    if (closing > CRASH.wreck) { wreck(s, a, 'hit'); wreck(s, b, 'hit'); if (closing > 9) s.events.push({ type: 'clack', x: c.x, y: a.y, z: c.z, hard: closing }); }
  }

  // ---------- Moving ----------

  // Traffic that's still driving keeps its lane, and brakes for what's ahead, late
  function cruise(s, c, all) {
    if (s.rt < c.wait || !c.want) return;
    var ax = fx(c), az = fz(c), look = 1 + c.speed * 0.22, blocked = false;
    for (var i = 0; i < all.length && !blocked; i++) {
      var o = all[i]; if (o === c || o.state === 'gone' || o.state === 'fallen') continue;
      var dx = o.x - c.x, dz = o.z - c.z, ahead = dx * ax + dz * az; if (ahead <= 0 || ahead > look + (c.len + o.len) / 2) continue;
      if (Math.abs(dx * az - dz * ax) < (c.wide + o.wide) / 2) blocked = true;
    }
    // For a few seconds after your crash the drivers are gawping, and drive straight in
    if (s.ball.crashed && s.rt - s.ball.hitAt < CRASH.gawp) blocked = false;
    c.speed = blocked ? Math.max(0, c.speed - 5 * DT) : Math.min(c.want, c.speed + 5 * DT);
    var was = c.x; c.x += ax * c.speed * DT; c.z += az * c.speed * DT; c.vx = ax * c.speed; c.vz = az * c.speed; c.y = height(s.g, c.z);
    if (c.follow !== undefined && c.speed) { c.x = middle(s.g, c.z) + c.follow; c.vx = (c.x - was) / DT; c.h = Math.atan2(c.vx, -c.vz); }
    if (Math.abs(c.x) > 150 || c.z > ROAD.start + 20) c.state = 'gone';
  }
  // Anything knocked loose slides until friction stops it, or goes over the edge
  function slide(s, o) {
    var g = s.g;
    o.age += DT;
    if (o.type === 'rock') {
      // A boulder keeps going downhill, and follows the trail
      var down = height(g, o.z - 1) < height(g, o.z + 1) - 0.05;
      if (down && o.age < 9) { o.vz = Math.max(-ROCK.top, o.vz - ROCK.pull * DT); o.vx += (middle(g, o.z - 6) - o.x) * 1.2 * DT; }
    }
    var air = o.y > height(g, o.z) + 0.6;
    var sp = Math.hypot(o.vx, o.vz), slow = air ? 0 : (o.type === 'rock' ? 1.4 : CRASH.grip * (o.crashed ? 2.2 : 1)) * DT, k = sp > slow ? (sp - slow) / sp : 0;
    o.vx *= k; o.vz *= k; o.w *= 1 - 1.6 * DT;
    o.x += o.vx * DT; o.z += o.vz * DT; o.h += o.w * DT;
    var floor = height(g, o.z);
    if (o.vy || o.y > floor + 0.05) { o.vy -= 22 * DT; o.y += o.vy * DT; if (o.y <= floor) { o.y = floor; o.vy = o.vy < -6 ? -o.vy * 0.3 : 0; if (o.slam) { o.slam = false; o.vx *= 0.6; o.vz *= 0.6; s.events.push({ type: 'slam', x: o.x, y: o.y, z: o.z }); blast(s, o.x, o.z, BOOM.slam, BOOM.speed, o); } } } else o.y = floor;
    if (o.state === 'wreck' && (sp > 1 || o.y > floor + 0.1)) { o.roll += o.spin * DT * Math.min(1, sp / 8 + (o.y > floor + 0.1 ? 1 : 0)); o.pitch += o.spin * 0.3 * DT * Math.min(1, sp / 10); }
    else if (o.state === 'wreck') { o.roll += (Math.round(o.roll / (Math.PI / 2)) * (Math.PI / 2) - o.roll) * 6 * DT; o.pitch *= 1 - 6 * DT; }
    var side = cliff(g, o.z); if (side) {
      var u = o.x - middle(g, o.z);
      if (u * side > g.half + 1.5) { o.state = 'fallen'; o.vy = 3; s.events.push({ type: 'fall', x: o.x, y: o.y, z: o.z }); }
      else if (-u * side > g.half) { o.x = middle(g, o.z) - side * g.half; if (o.vx * -side > 0) o.vx *= -0.4; }
    }
  }
  function tumble(o) { o.vy -= 22 * DT; o.x += o.vx * DT; o.y += o.vy * DT; o.z += o.vz * DT; o.roll += 3 * DT; o.pitch += 2 * DT; if ((o.age += DT) > 4) o.state = 'gone'; }

  // The truck, while it's still yours
  function drive(s, steer) {
    var p = s.ball, g = s.g;
    p.speed = Math.min(DRIVE.top, p.speed + DRIVE.accel * DT);
    var want = steer * DRIVE.side; p.vx += Math.max(-DRIVE.grip * DT, Math.min(DRIVE.grip * DT, want - p.vx));
    p.vz = -p.speed; p.x += p.vx * DT; p.z += p.vz * DT; p.y = height(g, p.z); p.h = Math.atan2(p.vx, p.speed); p.w = 0;
    s.far = Math.max(s.far, ROAD.start - p.z);
    var side = cliff(g, p.z);
    if (!side) return;
    var u = p.x - middle(g, p.z);
    if (-u * side > g.half - p.wide / 2) { // Scraping along the rock
      p.x = middle(g, p.z) - side * (g.half - p.wide / 2); p.vx = 0; p.speed = Math.max(10, p.speed - 9 * DT); s.events.push({ type: 'scrape', x: p.x - side * 2, y: p.y, z: p.z });
    } else if (u * side > g.half) {
      s.trucks--; s.phase = 'lost'; s.lost = 1.8; p.vx += side * 6; p.vy = 4; p.age = 0; s.events.push({ type: 'out', x: p.x, y: p.y, z: p.z });
    }
  }

  function step(s, input) {
    input = input || {}; s.events.length = 0;
    if (s.over) return s;
    s.t += DT;
    var p = s.ball, steer = Math.max(-1, Math.min(1, input.steer || 0));
    if (s.phase === 'aim') {
      // Choose a lane, then set off. The traffic waits too
      p.x = Math.max(-s.g.half + 2, Math.min(s.g.half - 2, p.x + steer * 14 * DT));
      if (input.go || s.t >= 20 && !input.watch) { s.phase = 'roll'; p.state = 'drive'; p.speed = DRIVE.push; s.events.push({ type: 'go' }); }
      if (!input.watch) return s;
    }
    if (s.phase === 'lost') {
      tumble(p); p.state = 'aim';
      if ((s.lost -= DT) <= 0) { if (s.trucks > 0) again(s); else { s.over = true; s.phase = 'over'; s.events.push({ type: 'over' }); } }
      return s;
    }
    s.rt += DT; s.dry += DT; s.after = Math.max(0, s.after - DT);
    if (s.comboT > 0) { s.comboT -= DT; if (s.comboT <= 0) s.combo = 0; }
    if (s.phase === 'roll') {
      if (input.boom && can(s) === 'ignite') boom(s, steer);
      if (!p.crashed) drive(s, steer);
      else if (p.state === 'wreck') { if (Math.hypot(p.vx, p.vz) > 4) p.vx += steer * CRASH.nudge * DT; slide(s, p); }
      else if (p.state === 'fallen') tumble(p);
      if (s.phase === 'lost') return s;
    }

    var all = s.cars.concat(s.props), i, j, o, moving = 0;
    if (s.phase === 'roll') all.push(p);
    for (i = 0; i < all.length; i++) {
      o = all[i];
      if (o === p) continue;
      if (o.state === 'drive') cruise(s, o, all);
      else if (o.state === 'loose' || o.state === 'wreck') { slide(s, o); if (Math.hypot(o.vx, o.vz) > 1.2) moving++; }
      else if (o.state === 'fallen') tumble(o);
    }
    for (i = 0; i < all.length; i++) {
      var a = all[i]; if (a.state === 'gone' || a.state === 'fallen') continue;
      for (j = i + 1; j < all.length; j++) {
        var b = all[j]; if (b.state === 'gone' || b.state === 'fallen' || a.state === 'gone') continue;
        if (a.state !== 'loose' && a.state !== 'wreck' && b.state !== 'loose' && b.state !== 'wreck' && a !== p && b !== p) continue; // Traffic doesn't run into itself
        var c = touch(a, b); if (c) hit(s, a, b, c);
      }
    }
    for (i = s.fuses.length - 1; i >= 0; i--) {
      var f = s.fuses[i]; if ((f.t -= DT) > 0) continue;
      s.fuses.splice(i, 1); s.events.push({ type: 'blast', x: f.o.x, y: f.o.y, z: f.o.z, big: !!f.drum });
      blast(s, f.o.x, f.o.z, FUEL.reach, FUEL.speed, f.o);
    }
    // It's over when you've crashed and it has all gone quiet. A full meter gets a few seconds more
    if (p.crashed && s.phase === 'roll') {
      var still = !s.fuses.length && (p.state !== 'wreck' || Math.hypot(p.vx, p.vz) < 1.2) && s.dry > 2 && (!moving || s.dry > 5);
      s.quiet = still ? s.quiet + DT : 0;
      if (s.quiet > (s.meter >= s.need ? 6 : 0.8) || s.rt > 75) { s.over = true; s.phase = 'over'; s.events.push({ type: 'over' }); }
    }
    return s;
  }
  // The wreck goes up, and is thrown on toward whatever's still whole
  function boom(s, steer) {
    var p = s.ball, best = 0, to = null;
    s.booms++; s.meter = 0; s.need = BOOM.need[Math.min(s.booms, BOOM.need.length - 1)];
    s.events.push({ type: 'boom', x: p.x, y: p.y, z: p.z });
    blast(s, p.x, p.z, BOOM.reach, BOOM.speed, p);
    s.cars.forEach(function (c) {
      var d = Math.hypot(c.x - p.x, c.z - p.z); if (c.state === 'wreck' || c.state === 'gone' || c.state === 'fallen' || d > 90 || d < 8) return;
      var n = 0; s.cars.forEach(function (o) { if ((o.state === 'drive' || o.state === 'loose') && Math.hypot(o.x - c.x, o.z - c.z) < 16) n++; });
      if (n > best) { best = n; to = c; }
    });
    p.state = 'wreck'; p.vy = 14; p.y += 1; p.spin = 6; p.w = 5; p.slam = true; s.after = 1.2; s.dry = 0; s.quiet = 0;
    if (to) { var dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz) || 1, go = Math.min(BOOM.throw, d / 1.25); p.vx = dx / d * go + steer * 8; p.vz = dz / d * go; }
  }

  return { DT: DT, DRIVE: DRIVE, CRASH: CRASH, BOOM: BOOM, ROAD: ROAD, KINDS: KINDS, TRUCK: TRUCK, ROCK: ROCK, DRUM: DRUM, JUNCTIONS: JUNCTIONS, WORTH: WORTH, MAPS: MAPS, ORDER: ORDER, NAMES: NAMES, create: create, step: step, can: can, ground: ground, height: height, middle: middle, cliff: cliff, multiplier: multiplier };
})();
