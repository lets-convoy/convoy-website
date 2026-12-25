// The rules of Last Light, with no drawing or input in them. game.js steps this and draws it.
// The camp is at 0, 0. A truck is about 46 units long, and 1,000 units is a mile.
(function (root) {
  'use strict';
  var TAU = Math.PI * 2, TRUCKS = 8, CAMP = 200, SLOT = 150, NOSE = 24, ROPE = 26, MAX_TOW = 3, CELL = 260;

  // What a night's desert is like. rocks, cactus and sand are how much of each, spread stretches the distances,
  // and wind is how much of each set of tire tracks has blown away.
  var PLACES = [
    { id: 'lake', name: 'Dry Lake', note: 'Open and fast, but everyone is farther out.', rocks: 0.45, cactus: 0, sand: 0.25, spread: 1.12, wind: 0.14 },
    { id: 'boulders', name: 'Boulder Field', note: 'Rocks everywhere. Mind the tow rope.', rocks: 1.7, cactus: 0.15, sand: 0.2, spread: 0.92, wind: 0.14 },
    { id: 'dunes', name: 'Dune Sea', note: 'Soft sand burns fuel, and the wind hides tracks.', rocks: 0.45, cactus: 0.05, sand: 1.1, spread: 0.94, wind: 0.3 },
    { id: 'flats', name: 'Cactus Flats', note: 'Cactus gives way. Rocks do not.', rocks: 0.7, cactus: 1.3, sand: 0.35, spread: 1, wind: 0.18 }
  ];

  // How far out each truck is stuck, nearest first.
  var RINGS = [1250, 1800, 2450, 3100, 3800, 4500, 5300, 6100];
  // weight is what it costs to tow, and pay is what it scores.
  var KINDS = {
    jeep: { name: 'Jeep', weight: 0.9, pay: 1 },
    wagon: { name: 'Wagon', weight: 1.1, pay: 1.2 },
    pickup: { name: 'Pickup', weight: 1.1, pay: 1.2 },
    van: { name: 'Camper van', weight: 1.4, pay: 1.5 },
    rig: { name: 'Box truck', weight: 1.8, pay: 2 }
  };
  var ORDER = ['jeep', 'pickup', 'wagon', 'van', 'jeep', 'pickup', 'van', 'rig'];

  // Everyone you bring home helps with one of these.
  var UPGRADES = {
    tank: { name: 'Bigger tank', note: 'Holds 25 more fuel', top: 3 },
    lamps: { name: 'Brighter lights', note: 'Your headlights reach farther', top: 3 },
    wide: { name: 'Wider lights', note: 'See more to each side', top: 2 },
    tow: { name: 'Towing gear', note: 'Towing is faster and burns less', top: 3 },
    engine: { name: 'Tuned engine', note: 'Burns less fuel', top: 3 },
    tires: { name: 'Sand tires', note: 'Soft sand hardly slows you', top: 2 },
    bar: { name: 'Bull bar', note: 'Crashes cost less, and the rope holds better', top: 2 },
    horn: { name: 'Louder horn', note: 'Drivers hear you from much farther', top: 2 },
    lookout: { name: 'Lookout', note: 'Shows you a flare each time you leave camp', top: 1 },
    spare: { name: 'Spare can', note: '20 more fuel when you run dry, once a trip', top: 2 }
  };

  function random(seed) {
    var a = seed >>> 0;
    return function () { a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function wrap(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
  function near(a, b, r) { var x = a.x - b.x, y = a.y - b.y; return x * x + y * y < r * r; }

  function Sim(seed, place) {
    this.seed = seed >>> 0; this.night = 1; this.score = 0; this.home = 0; this.time = 0; this.levels = {}; this.marks = [];
    this.events = []; this.farthest = 0; this.cansFound = 0; this.wanted = place;
    this.dawn();
  }
  var P = Sim.prototype;

  P.level = function (name) { return this.levels[name] || 0; };
  P.tank = function () { return 100 + 25 * this.level('tank'); };
  P.reach = function () { return 430 * (1 + 0.2 * this.level('lamps')); };
  P.spread = function () { return 0.52 + 0.15 * this.level('wide'); };
  P.hearing = function () { return 2200 + 1300 * this.level('horn'); };
  // How far off hazard lights show. Your eyes adjust with the headlights off, so they show twice as far.
  P.sight = function () { return 1500 * (1 + this.eyes) * Math.pow(0.9, this.night - 1); };
  P.weight = function () { var k = Math.pow(0.72, this.level('tow')); return this.towed.reduce(function (sum, t) { return sum + KINDS[t.kind].weight; }, 0) * k; };
  P.topSpeed = function () { return 250 / (1 + 0.17 * this.weight()); };
  P.burning = function (gas) { return (0.28 + 1.5 * gas * (1 + 0.4 * this.weight())) * Math.pow(0.87, this.level('engine')) * (this.thirst || 1); };
  // Fuel to drive straight home from here, with a little to spare for going around things.
  P.needed = function () { var d = Math.max(0, Math.hypot(this.me.x, this.me.y) - CAMP); return d / this.topSpeed() * this.burning(1) * 1.12; };

  // ---------- Laying out a night ----------

  P.dawn = function () {
    var rnd = this.rnd = random(this.seed + this.night * 7919), s = this, i;
    this.place = PLACES[this.wanted === undefined ? Math.floor(rnd() * PLACES.length) : this.wanted % PLACES.length];
    var far = this.place.spread * (1 + 0.22 * (this.night - 1)) * (this.stretch || 1), turn = rnd() * TAU;
    this.cells = {}; this.trail = {}; this.broken = {}; this.tracks = []; this.trucks = []; this.cans = []; this.spots = [];
    this.towed = []; this.flares = []; this.state = 'driving'; this.choices = null; this.owed = 0; this.delivered = 0; this.dry = 0; this.eyes = 0; this.lights = true;
    this.hornRest = 0; this.out = false; this.spares = this.level('spare'); this.hookFor = 0; this.edge = RINGS[TRUCKS - 1] * far;

    for (i = 0; i < TRUCKS; i++) {
      // The golden angle, so near and far trucks are on every side.
      var a = turn + i * 2.4 + (rnd() - 0.5) * 0.5, r = RINGS[i] * far * (0.94 + rnd() * 0.12);
      var t = { id: i, kind: ORDER[i], x: Math.cos(a) * r, y: Math.sin(a) * r, r: 20, state: 'stuck', angle: 0, wait: 18 + rnd() * 30, reply: 0, rest: 0, rope: ROPE, far: r, blink: rnd() };
      var line = this.lay(a, { x: 0, y: 0 }, t, 230, rnd() < 0.5 ? 1 : -1);
      var end = line.points[line.points.length - 1], before = line.points[line.points.length - 4];
      t.angle = Math.atan2(end.y - before.y, end.x - before.x) + (rnd() - 0.5) * 0.5;
      this.trucks.push(t);
      // Fuel beside the longer trails.
      if (i > 1) this.dropCan(line.points[Math.floor(line.points.length * (0.5 + rnd() * 0.3))], 70 + rnd() * 90);
      if (i > 4) this.dropCan(line.points[Math.floor(line.points.length * (0.25 + rnd() * 0.2))], 70 + rnd() * 90);
    }
    // A gas station and two radio masts, in the gaps between trucks, each with old tracks leading there.
    [['station', 3000], ['mast', 2100], ['mast', 4300]].forEach(function (w, n) {
      var b = turn + 1.2 + n * 2.1 + (rnd() - 0.5) * 0.4, d = w[1] * far * (0.92 + rnd() * 0.16);
      for (var tries = 0; tries < 20 && s.trucks.some(function (t) { return near(t, { x: Math.cos(b) * d, y: Math.sin(b) * d }, 700); }); tries++) b += 0.25;
      var spot = { kind: w[0], x: Math.cos(b) * d, y: Math.sin(b) * d, r: w[0] === 'mast' ? 16 : 46, used: false };
      s.spots.push(spot);
      s.lay(b, { x: 0, y: 0 }, { x: spot.x + Math.cos(b + 2) * 90, y: spot.y + Math.sin(b + 2) * 90 }, 230, 1, true);
    });
    for (i = 0; i < Math.max(4, 10 - this.night * 2); i++) { var c = rnd() * TAU, d = (1000 + rnd() * 4800) * far; this.dropCan({ x: Math.cos(c) * d, y: Math.sin(c) * d }, 0); }

    // Start by the fire, facing the nearest truck's tracks.
    var first = this.tracks[0].points[2], face = Math.atan2(first.y, first.x);
    this.me = { x: Math.cos(face) * 95, y: Math.sin(face) * 95, angle: face, vx: 0, vy: 0, steer: 0, speed: 0, gas: 0, sand: false, slip: 0 };
    // The tents stand behind the start, close enough to the fire that nobody can wedge a truck in between.
    this.tents = [face + Math.PI - 0.62, face + Math.PI + 0.62].map(function (b) { return { x: Math.cos(b) * 48, y: Math.sin(b) * 48 }; });
    this.fuel = this.tank();
    this.events.push({ type: 'night' });
  };

  // Tire tracks: a wandering line, with stretches the wind has covered. Rocks keep off it, so there is always a way through.
  P.lay = function (angle, from, to, skip, side, old) {
    var dx = to.x - from.x, dy = to.y - from.y, length = Math.hypot(dx, dy), n = Math.round(length / 40), rnd = this.rnd, points = [];
    var p1 = rnd() * TAU, w1 = 1 + rnd(), bend = side * (0.05 + rnd() * 0.07) * length, wave = 50 + rnd() * 60, gone = 0, shown = 12;
    for (var i = 0; i <= n; i++) {
      var k = i / n, ease = Math.sin(k * Math.PI), off = bend * ease + Math.sin(p1 + k * length / 700 * w1) * wave * Math.min(1, ease * 3);
      if (k * length < skip) continue;
      var p = { x: from.x + dx * k - dy / length * off, y: from.y + dy * k + dx / length * off, on: true };
      if (gone > 0) { gone--; p.on = false; if (!gone) shown = 7; } else if (shown > 0) shown--; else if (n - i > 8 && rnd() < this.place.wind / 3) gone = 2 + Math.floor(rnd() * 5);
      points.push(p);
      var key = Math.floor(p.x / 100) + ',' + Math.floor(p.y / 100);
      (this.trail[key] = this.trail[key] || []).push(p);
    }
    var x = points.map(function (p) { return p.x; }), y = points.map(function (p) { return p.y; });
    var line = { points: points, old: !!old, left: Math.min.apply(null, x), right: Math.max.apply(null, x), top: Math.min.apply(null, y), bottom: Math.max.apply(null, y) };
    this.tracks.push(line);
    return line;
  };
  P.dropCan = function (p, away) { var a = this.rnd() * TAU; this.cans.push({ x: p.x + Math.cos(a) * away, y: p.y + Math.sin(a) * away, turn: this.rnd() * TAU, taken: false }); };
  P.onTrail = function (x, y, room) {
    var i = Math.floor(x / 100), j = Math.floor(y / 100);
    for (var a = i - 1; a <= i + 1; a++) for (var b = j - 1; b <= j + 1; b++) {
      var list = this.trail[a + ',' + b];
      if (list) for (var n = 0; n < list.length; n++) if ((list[n].x - x) * (list[n].x - x) + (list[n].y - y) * (list[n].y - y) < room * room) return true;
    }
    return false;
  };

  // What is in one square of desert. Made the first time anyone gets near, and always the same for the same seed.
  P.cell = function (i, j) {
    var key = i + ',' + j, c = this.cells[key], s = this;
    if (c) return c;
    c = this.cells[key] = { things: [], sand: [] };
    var rnd = random(Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ this.seed ^ this.night * 977), here = this.place;
    function count(mean) { return Math.floor(mean + rnd()); }
    // A crew's trucks remember where they started, so every device lays the same rocks.
    function clear(x, y, room) {
      return Math.hypot(x, y) > 330 + room && !s.onTrail(x, y, 44 + room) &&
        ![s.trucks, s.spots, s.cans].some(function (list, n) { return list.some(function (o) { return near(o.stuckAt || o, { x: x, y: y }, (n === 1 ? 130 : 50) + room); }); });
    }
    var n = count(here.rocks * 0.95), k, x, y;
    for (k = 0; k < n; k++) {
      var r = rnd() < 0.2 ? 32 + rnd() * 20 : 13 + rnd() * 15;
      x = (i + rnd()) * CELL; y = (j + rnd()) * CELL;
      if (clear(x, y, r)) c.things.push({ kind: 'rock', x: x, y: y, r: r, look: Math.floor(rnd() * 6), id: key + 'r' + k });
    }
    for (k = count(here.cactus * 0.8); k > 0; k--) {
      x = (i + rnd()) * CELL; y = (j + rnd()) * CELL;
      if (clear(x, y, 8)) c.things.push({ kind: 'cactus', x: x, y: y, r: 9 + rnd() * 4, look: Math.floor(rnd() * 3), id: key + 'c' + k });
    }
    if (rnd() < here.sand * 0.16) {
      x = (i + rnd()) * CELL; y = (j + rnd()) * CELL;
      if (Math.hypot(x, y) > 700) c.sand.push({ x: x, y: y, a: 130 + rnd() * 150, b: 70 + rnd() * 70, turn: rnd() * Math.PI });
    }
    return c;
  };
  P.around = function (x0, y0, x1, y1, visit) {
    for (var i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (var j = Math.floor(y0 / CELL); j <= Math.floor(y1 / CELL); j++) visit(this.cell(i, j));
  };
  P.onSand = function (x, y) {
    var hit = false;
    this.around(x - 290, y - 290, x + 290, y + 290, function (c) {
      c.sand.forEach(function (o) {
        var dx = x - o.x, dy = y - o.y, u = (dx * Math.cos(o.turn) + dy * Math.sin(o.turn)) / o.a, v = (dy * Math.cos(o.turn) - dx * Math.sin(o.turn)) / o.b;
        if (u * u + v * v < 1) hit = true;
      });
    });
    return hit;
  };

  // ---------- Driving ----------

  // Pushes a truck's front and back out of anything solid. Answers with the hardest knock, as a speed.
  P.collide = function (o, mine) {
    var s = this, worst = 0, fx = Math.cos(o.angle), fy = Math.sin(o.angle);
    [12, -12].forEach(function (along) {
      function against(b, r) {
        var x = o.x + fx * along - b.x, y = o.y + fy * along - b.y, room = r + 12, d2 = x * x + y * y;
        if (d2 >= room * room || !d2) return;
        var d = Math.sqrt(d2), nx = x / d, ny = y / d, into = mine ? -(o.vx * nx + o.vy * ny) : 0;
        if (b.kind === 'cactus') {
          if (s.broken[b.id]) return;
          if (!mine || into > 50) {
            s.broken[b.id] = true; s.events.push({ type: 'cactus', x: b.x, y: b.y });
            if (mine) { o.vx *= 0.62; o.vy *= 0.62; }
            return;
          }
        }
        o.x += nx * (room - d); o.y += ny * (room - d);
        o.angle += (fx * ny - fy * nx) * (along > 0 ? 1 : -1) * Math.min(0.09, (room - d) * 0.02); // It swings around whatever it hit.
        if (into > 0) { o.vx += nx * into * 1.25; o.vy += ny * into * 1.25; if (into > worst) worst = into; }
      }
      s.around(o.x - 70, o.y - 70, o.x + 70, o.y + 70, function (c) { c.things.forEach(function (t) { against(t, t.r * 0.92); }); });
      s.spots.forEach(function (p) {
        // The station is a long building, so it is three circles.
        if (p.kind === 'station') [-46, 0, 46].forEach(function (w) { against({ x: p.x + w, y: p.y }, 28); }); else against(p, p.r);
      });
      if (mine) s.trucks.forEach(function (t) {
        if (t.state === 'stuck') { against({ x: t.x + Math.cos(t.angle) * 12, y: t.y + Math.sin(t.angle) * 12 }, 12); against({ x: t.x - Math.cos(t.angle) * 12, y: t.y - Math.sin(t.angle) * 12 }, 12); }
        else if (t.state === 'home' && t.parked >= 1) against(t, 16);
      });
      if (mine) { against({ x: 0, y: 0 }, 18); s.tents.forEach(function (b) { against(b, 20); }); } // The campfire and the tents.
    });
    return worst;
  };

  // input: { gas: -1 to 1, turn: -1 to 1 } from keys, or { aim: angle, power: 0 to 1 } from a finger or the mouse.
  // hold is for letting go of either, which brakes gently.
  P.step = function (dt, input) {
    if (this.state !== 'driving' && this.state !== 'dry') return;
    this.time += dt;
    var gas = this.drive(dt, input), m = this.me;
    this.drivers(dt);
    this.pickUp(dt);
    this.burn(dt, gas);
  };

  // One truck and whatever is on its rope. A crew (crew.js) moves each of theirs with this. Answers with the throttle.
  P.drive = function (dt, input) {
    var m = this.me, gas = input.gas || 0, turn = input.turn || 0, s = this;
    if (input.aim !== undefined) {
      if (m.dodge > 0 && !(m.back > 0)) m.dodge -= dt;
      var off = wrap(input.aim + (m.dodge > 0 ? m.way * 1.15 : 0) - m.angle);
      turn = clamp(off * 2.4, -1, 1); gas = input.power * (Math.abs(off) > 1.9 ? 0.55 : 1);
      // A finger has no reverse, so a truck that is stuck on something backs up by itself, then pulls out to one side.
      if (m.back > 0) { m.back -= dt; gas = -1; turn = -m.way; }
      else if (gas > 0.3 && Math.abs(m.speed) < 24) { m.jam = (m.jam || 0) + dt; if (m.jam > 0.8) { m.jam = 0; m.back = 0.6; m.dodge = 1; m.jams = this.time - (m.jammed || -99) < 6 ? m.jams + 1 : 0; m.jammed = this.time; if (!m.jams) m.way = off < 0 ? -1 : 1; else if (m.jams % 3 === 0) m.way = -m.way; } }
      else m.jam = 0;
    }
    if (this.state === 'dry') gas = 0;
    m.gas = gas; m.steer += clamp(turn - m.steer, -8 * dt, 8 * dt);
    this.eyes = clamp(this.eyes + (this.lights ? -dt * 3 : dt * 0.9), 0, 1);

    var fx = Math.cos(m.angle), fy = Math.sin(m.angle), f = m.vx * fx + m.vy * fy, side = m.vy * fx - m.vx * fy;
    var weight = this.weight(), soft = m.sand ? [0.52, 0.76, 0.93][this.level('tires')] : 1, top = this.topSpeed() * soft;
    if (gas > 0) f += (gas * top - f) * (f < 0 ? 5 : 1.7 / (1 + weight * 0.2)) * dt;
    else if (gas < 0) { if (f > 8) f -= 420 * dt; else f += (-90 - f) * 3 * dt; }
    else f *= Math.exp(-(m.sand ? 2.4 : input.hold ? 2.2 : this.state === 'dry' ? 0.45 : 0.9) * dt);
    side *= Math.exp(-(m.sand ? 3 : 4.6) * dt); // Gravel lets the back end drift out a little.
    var grip = clamp(Math.abs(f) / 95, gas ? 0.3 : 0, 1) * (1 - 0.18 * clamp(f / 250, 0, 1)) / (1 + weight * 0.1);
    m.angle = wrap(m.angle + m.steer * 2.75 * grip * (f < -5 ? -1 : 1) * dt);
    m.vx = fx * f - fy * side; m.vy = fy * f + fx * side;
    m.x += m.vx * dt; m.y += m.vy * dt; m.speed = f; m.slip = side;
    m.sand = this.onSand(m.x, m.y);

    var knock = this.collide(m, true);
    if (knock > 75) {
      var cost = knock / 250 * 5 * Math.pow(0.45, this.level('bar'));
      if (this.state === 'driving') this.fuel = Math.max(0.01, this.fuel - cost);
      this.events.push({ type: 'crash', x: m.x + fx * 20, y: m.y + fy * 20, hard: knock > 140, cost: cost });
      if (knock > 165 + 60 * this.level('bar')) this.snap();
    }
    this.pull(dt);
    return gas;
  };

  // Fuel.
  P.burn = function (dt, gas) {
    var m = this.me, out = Math.hypot(m.x, m.y);
    this.farthest = Math.max(this.farthest, out);
    if (out < CAMP) {
      if (this.fuel < this.tank()) this.fuel = Math.min(this.tank(), this.fuel + 70 * dt);
      if (this.state === 'dry') { this.state = 'driving'; this.dry = 0; this.events.push({ type: 'rolledIn' }); }
      this.out = false; this.spares = this.level('spare');
      if (this.towed.length) this.deliver();
    } else {
      if (!this.out && out > CAMP + 120) { this.out = true; if (this.level('lookout')) this.lookout(); }
      if (this.state === 'driving') {
        this.fuel -= (this.burning(Math.abs(gas)) * (m.sand ? 1 + 0.45 * (1 - this.level('tires') / 2) : 1) - (this.lights ? 0 : 0.08)) * dt;
        if (this.fuel <= 0) {
          this.fuel = 0;
          if (this.spares > 0) { this.spares--; this.fuel = 20; this.events.push({ type: 'spare' }); }
          else { this.state = 'dry'; this.dry = 0; this.events.push({ type: 'dry' }); }
        }
      } else if ((this.dry += dt) > 3.2 && Math.abs(m.speed) < 14) { this.state = 'over'; this.events.push({ type: 'lost' }); }
    }
  };

  P.pull = function (dt) {
    var ahead = this.me, s = this, slack = 0;
    this.towed.forEach(function (t) {
      var hx = ahead.x - Math.cos(ahead.angle) * NOSE, hy = ahead.y - Math.sin(ahead.angle) * NOSE;
      if (t.rope > ROPE) t.rope = Math.max(ROPE, t.rope - 110 * dt); // The winch takes up the slack.
      var c = Math.cos(t.angle), d = Math.sin(t.angle), nx = t.x + c * NOSE, ny = t.y + d * NOSE, x = hx - nx, y = hy - ny, far = Math.hypot(x, y);
      if (far > t.rope) {
        var bx = t.x - c * 15, by = t.y - d * 15;
        nx += x * (1 - t.rope / far); ny += y * (1 - t.rope / far);
        t.angle = Math.atan2(ny - by, nx - bx); t.x = nx - Math.cos(t.angle) * NOSE; t.y = ny - Math.sin(t.angle) * NOSE;
      }
      // Never through the truck in front, when backing up or stopping.
      var gx = t.x - ahead.x, gy = t.y - ahead.y, gap = Math.hypot(gx, gy) || 1;
      if (gap < 47) { t.x += gx / gap * (47 - gap); t.y += gy / gap * (47 - gap); }
      s.collide(t, false);
      far = Math.hypot(hx - t.x - Math.cos(t.angle) * NOSE, hy - t.y - Math.sin(t.angle) * NOSE) - t.rope;
      t.strain = Math.max(0, far); slack = Math.max(slack, far);
      ahead = t;
    });
    // Dragging one against a rock holds you back, then breaks the rope.
    if (slack > 6) { var k = Math.exp(-Math.min(9, slack * 0.35) * dt); this.me.vx *= k; this.me.vy *= k; }
    if (slack > 34 + 16 * this.level('bar')) {
      for (var i = 0; i < this.towed.length && this.towed[i].strain < slack; i++);
      this.snap(i);
    }
  };
  // The rope breaks at truck `from`, or the last one. Everyone behind it is loose too.
  P.snap = function (from) {
    if (!this.towed.length) return;
    this.towed.splice(from === undefined ? this.towed.length - 1 : from).forEach(function (t) { t.state = 'stuck'; t.rest = 6; t.calm = 1.5; t.wait = 25; });
    this.events.push({ type: 'snap' });
  };

  P.drivers = function (dt) {
    var s = this, m = this.me;
    this.hornRest = Math.max(0, this.hornRest - dt);
    this.trucks.forEach(function (t) {
      if (t.state === 'home') { if (t.parked < 1) { t.parked = Math.min(1, t.parked + dt * 0.8); var k = t.parked * t.parked * (3 - 2 * t.parked); t.x = t.fromX + (t.toX - t.fromX) * k; t.y = t.fromY + (t.toY - t.fromY) * k; t.angle = t.fromA + wrap(t.toA - t.fromA) * k; } return; }
      if (t.state !== 'stuck') return;
      t.rest = Math.max(0, t.rest - dt); t.calm = Math.max(0, (t.calm || 0) - dt);
      var d = Math.hypot(t.x - m.x, t.y - m.y);
      if (t.reply > 0 && (t.reply -= dt) <= 0) s.fire(t);
      // Now and then a driver who can see your lights sends one up unasked.
      if (d < 3000 && d > 700 && s.out && (t.wait -= dt) <= 0) { t.wait = 38 + s.rnd() * 25; if (!t.rest) s.fire(t); }
    });
    this.flares.forEach(function (f) { f.age += dt; });
    this.flares = this.flares.filter(function (f) { return f.age < 6.5; });
  };
  P.fire = function (t) { t.rest = 11; t.reply = 0; t.wait = Math.max(t.wait, 25); this.flares.push({ x: t.x, y: t.y, age: 0, drift: (this.rnd() - 0.5) * 40 }); this.events.push({ type: 'flare', x: t.x, y: t.y }); };
  P.honk = function () {
    if (this.hornRest > 0 || this.state !== 'driving') return false;
    this.hornRest = 3; var heard = 0, s = this, m = this.me;
    this.trucks.forEach(function (t) { var d = Math.hypot(t.x - m.x, t.y - m.y); if (t.state === 'stuck' && d < s.hearing() && !t.rest && !t.reply) { heard++; t.reply = 0.7 + d / 2600; } });
    this.events.push({ type: 'honk', heard: heard });
    return true;
  };
  P.closest = function () {
    var m = this.me, best = null, d = Infinity;
    this.trucks.forEach(function (t) { var e = Math.hypot(t.x - m.x, t.y - m.y); if (t.state === 'stuck' && e < d) { d = e; best = t; } });
    return best;
  };
  P.lookout = function () { var t = this.closest(); if (t && !t.rest) { this.fire(t); this.events.push({ type: 'lookout' }); } };
  P.flick = function () { if (this.state !== 'driving') return; this.lights = !this.lights; this.events.push({ type: 'lights' }); };

  P.pickUp = function (dt) {
    var m = this.me, s = this, slow = Math.abs(m.speed) < 70, by = null;
    this.cans.forEach(function (c) {
      if (c.taken || !near(c, m, 40) || s.state !== 'driving') return;
      c.taken = true; s.fuel = Math.min(s.tank(), s.fuel + 22); s.score += 10; s.cansFound++;
      s.events.push({ type: 'can', x: c.x, y: c.y });
    });
    this.spots.forEach(function (p) {
      if (p.used || !slow || !near(p, m, 135) || s.state !== 'driving') return;
      p.used = true;
      if (p.kind === 'station') { s.fuel = s.tank(); s.score += 50; }
      else s.trucks.forEach(function (t, i) { if (t.state === 'stuck') t.reply = 0.5 + i * 0.35; });
      s.events.push({ type: p.kind, x: p.x, y: p.y });
    });
    if (this.towed.length < MAX_TOW && this.state === 'driving') this.trucks.forEach(function (t) { if (t.state === 'stuck' && !t.calm && near(t, m, 82)) by = t; });
    if (by && slow) {
      this.hooking = by; this.hookFor += dt;
      if (this.hookFor > 0.8) {
        var last = this.towed[this.towed.length - 1] || m;
        by.state = 'towed'; this.towed.push(by); this.hookFor = 0; this.hooking = null;
        by.rope = Math.max(ROPE, Math.hypot(last.x - Math.cos(last.angle) * NOSE - by.x - Math.cos(by.angle) * NOSE, last.y - Math.sin(last.angle) * NOSE - by.y - Math.sin(by.angle) * NOSE));
        this.events.push({ type: 'hook', truck: by, count: this.towed.length });
      }
    } else { this.hookFor = 0; this.hooking = null; }
  };

  // ---------- Home ----------

  P.deliver = function () {
    var s = this, n = this.towed.length, pay = 0, m = this.me;
    this.towed.splice(0).forEach(function (t) {
      // The free place farthest from you, so nobody parks on you.
      var best = -1, d = -1;
      for (var i = 0; i < TRUCKS; i++) {
        var a = (i + 0.5) / TRUCKS * TAU, e = Math.hypot(Math.cos(a) * SLOT - m.x, Math.sin(a) * SLOT - m.y);
        if (e > d && !s.trucks.some(function (o) { return o.slot === i; })) { d = e; best = i; }
      }
      t.state = 'home'; t.slot = best; t.parked = 0; t.fromX = t.x; t.fromY = t.y; t.fromA = t.angle; t.toA = (best + 0.5) / TRUCKS * TAU; t.toX = Math.cos(t.toA) * SLOT; t.toY = Math.sin(t.toA) * SLOT;
      pay += Math.round(t.far / 100) * 10 * KINDS[t.kind].pay;
      s.home++; s.delivered++; s.marks.push(n);
    });
    // Bringing more than one at a time pays more.
    pay = Math.round(pay * (1 + 0.5 * (n - 1)) / 5) * 5;
    this.score += pay; this.owed += n;
    this.events.push({ type: 'home', count: n, pay: pay });
    if (this.delivered >= TRUCKS) {
      this.score += 1000 * this.night; this.state = 'dawn'; this.owed = 0; this.fuel = this.tank();
      this.events.push({ type: 'won' });
    } else this.offer();
  };
  P.offer = function () {
    var s = this, open = Object.keys(UPGRADES).filter(function (k) { return s.level(k) < UPGRADES[k].top; }), picks = [];
    while (open.length && picks.length < 3) picks.push(open.splice(Math.floor(this.rnd() * open.length), 1)[0]);
    if (!picks.length) { this.owed = 0; this.state = 'driving'; this.choices = null; return; }
    this.choices = picks; this.state = 'choosing';
    this.events.push({ type: 'offer' });
  };
  P.choose = function (i) {
    if (this.state !== 'choosing' || !this.choices[i]) return false;
    var name = this.choices[i];
    this.levels[name] = this.level(name) + 1; this.owed--; this.choices = null;
    this.fuel = this.tank(); this.spares = this.level('spare'); this.state = 'driving';
    this.events.push({ type: 'upgrade', name: name });
    if (this.owed > 0) this.offer();
    return true;
  };
  // After dawn, another night, farther out.
  P.carryOn = function () { this.night++; this.dawn(); };

  root.LIGHT_SIM = { Sim: Sim, PLACES: PLACES, KINDS: KINDS, UPGRADES: UPGRADES, TRUCKS: TRUCKS, CAMP: CAMP, SLOT: SLOT, NOSE: NOSE, ROPE: ROPE, CELL: CELL, random: random, wrap: wrap, clamp: clamp };
})(typeof window === 'undefined' ? globalThis : window);
