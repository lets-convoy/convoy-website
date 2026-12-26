// No Way Back's rules. No drawing, no page and no chance in here, so the same driving always gives the same stage.
// Everything happens on the road: `s` is metres along it, `x` is metres right of its middle.
window.HOT_SIM = (function () {
  'use strict';
  var STEP = 1 / 60, G = 9.8;

  // ---------- Tuning ----------

  // The vehicles. Each is best at one thing and pays for it with another, and `good` and `bad` say so on the start screen.
  // top and boost: metres a second. gas: how hard it pulls. turn: how fast it can swing round. grip: sideways hold.
  // bite: how quickly it goes where it points, so a low one slides more. warm: seconds of boost in a cold engine.
  // soft: how well it takes mud, sand and rough ground. heavy: how hard it is to shove. tough: how much sooner it's back after rolling over.
  var TRUCKS = [
    { id: 'rust', name: 'Jeep', good: 'Quickest round the bends', bad: 'Slowest on the straights', top: 29.4, boost: 35, gas: 12, turn: 1.85, grip: 12.5, bite: 7, warm: 3.8, soft: 0.6, heavy: 1, tough: 1 },
    { id: 'slate', name: 'Wagon', good: 'Fastest on the straights', bad: 'Runs wide in the bends', top: 32.4, boost: 38.5, gas: 10, turn: 1.5, grip: 11.1, bite: 4.6, warm: 4, soft: 0.5, heavy: 1.2, tough: 1 },
    { id: 'ochre', name: 'Pickup', good: 'Shrugs off crashes and rough ground', bad: 'Its boost overheats soonest', top: 31, boost: 37, gas: 10.5, turn: 1.6, grip: 11.9, bite: 5.8, warm: 2.6, soft: 1.1, heavy: 1.2, tough: 1.8 },
    { id: 'mist', name: 'Cruiser', good: 'Boosts for longest', bad: 'Light, so others shove it about', top: 30.3, boost: 36, gas: 10.5, turn: 1.6, grip: 11.6, bite: 5.6, warm: 7, soft: 0.65, heavy: 0.5, tough: 1 },
    { id: 'sage', name: 'Van', good: 'Heavy, and barges others aside', bad: 'Slow to pick up speed', top: 31.6, boost: 37.3, gas: 8.2, turn: 1.55, grip: 12, bite: 5.4, warm: 4.4, soft: 0.8, heavy: 3, tough: 1.2 }
  ];
  // speed: how much of a truck's speed is left on it (`soft` trucks keep more). grip: of the truck's own. cool: heat lost a second.
  var GROUNDS = {
    gravel: { speed: 1, grip: 1 }, rock: { speed: 1, grip: 1.05 }, mud: { speed: 0.55, grip: 0.7 }, sand: { speed: 0.86, grip: 0.78 },
    snow: { speed: 0.97, grip: 0.68 }, ice: { speed: 1, grip: 0.42 }, wood: { speed: 1, grip: 0.92 }, water: { speed: 0.6, grip: 0.8, cool: 0.3 }, rough: { speed: 0.5, grip: 0.75 }
  };
  // Things on the road. r: how big. stop: hitting it fast rolls the truck. Otherwise it's knocked over, and costs a little speed.
  var THINGS = { rock: { r: 0.95, stop: true }, log: { r: 0.7, long: 2, stop: true }, elk: { r: 1, stop: true, alive: true }, hay: { r: 0.8 }, cone: { r: 0.4 }, post: { r: 0.3 }, chevron: { r: 0.6 } };
  var HARD = 13;          // faster than this into something solid, and it rolls
  var CLIP = 0.55;        // metres of overlap that only count as a scrape
  var ROLL = 2.6, SAFE = 2; // seconds rolling, and seconds nothing can hurt it after
  var OFF = 5.5, DROP = 2.1, RAIL = 0.7; // metres past the edge before it's lost: into the bushes, over a drop, and off a bridge
  var WALL = 0.35;        // metres a truck's middle keeps from the edge between canyon walls or shed posts. Scraping along one is slow, but never the end
  var REST = 1 / 11;      // heat lost each second without boost
  var TOW = { near: 4, far: 28, cool: 0.06, speed: 1.07 }; // close behind another truck, out of the wind. A line of trucks is faster than one alone
  var BOIL = 6;           // seconds without boost after overheating. The truck still drives as fast as ever
  var HONK = 75;
  // The course comes apart from the start line on. wait: seconds before it moves. back: how far behind the line it begins.
  // It never drops further than `far` behind the last truck still racing, so somebody always has it in their mirror.
  var FRONT = { wait: 4, back: 80, far: 135, hurry: 34 };
  // Half the road falls away in places: once the leader is `near`, it takes `drop` seconds to go. The other half always holds.
  var FALL = { near: 120, drop: 1.1, long: 24, piece: 8, from: 0.25 };
  var POINTS = [10, 8, 6, 4, 2]; // by place. Nothing for a truck that went down with the road
  // The other racers. pace: of top speed, bend: of the grip they dare to use, lapse: how often they get a bend wrong, ease: how much they wait for people who are behind, block: get in the way
  var RIVALS = [
    { pace: 0.985, bend: 0.64, lapse: 0.2, ease: 0.09, block: true }, { pace: 0.965, bend: 0.6, lapse: 0.22, ease: 0.13 }, { pace: 0.945, bend: 0.56, lapse: 0.25, ease: 0.22, block: true }, { pace: 0.925, bend: 0.52, lapse: 0.28, ease: 0.3 }
  ];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  // Signs on the outside of the tight bends. They can be knocked over, like everything else that isn't rock.
  function signs(road) {
    var list = []; road.bends.forEach(function (b) { if (b.tight > 4 || b.from < road.start + 20 || b.to > road.finish) return; for (var s = b.from + 6; s < b.to - 4; s += b.tight < 3 ? 9 : 14) { var x = -b.way * (road.get('w', s) + 1.1); list.push({ s: s, what: 'chevron', x: x, x0: x, gone: 0, way: b.way, left: b.way < 0 }); } });
    return list;
  }

  // ---------- A stage ----------

  // o: { players: how many people, kinds: [which of TRUCKS each truck is, people first], paints: [their colors, only for drawing], road: one built earlier }
  function Sim(stage, o) {
    o = o || {}; var self = this;
    this.stage = stage; this.road = o.road || window.HOT_ROAD.build(stage); this.time = -3; this.over = ''; this.events = []; this.told = {}; this.homes = 0; this.score = 0;
    var n = TRUCKS.length, start = this.road.start, people = o.players == null ? 1 : o.players, kinds = o.kinds || [0, 1, 2, 3, 4];
    // Rivals start in front, so there's somebody to catch
    this.trucks = []; for (var i = 0; i < n; i++) { var row = i < people ? n - people + i : i - people; this.trucks.push({ i: i, kind: TRUCKS[kinds[i]], paint: (o.paints || [])[i], s: start - 2 - row * 8, x: row % 2 ? 2 : -2, y: 0, vy: 0, v: 0, head: 0, course: 0, steer: 0, slip: 0, heat: 0, boil: 0, air: 0, down: 0, safe: 0, home: 0, out: 0, driver: i < people ? i : -1, how: i < people ? null : RIVALS[(i - people) % RIVALS.length], push: false, brake: false, tow: false, ground: 'gravel', wait: 0, rolls: 0, bump: 0, lost: '', input: { steer: 0, gas: false, push: false, brake: false } }); }
    this.front = start - FRONT.back; this.rush = 0;
    this.falls = (stage.falls || []).map(function (f, i) { var s = Math.round((start + f[0]) / FALL.piece) * FALL.piece; return { i: i, s: s, to: s + FALL.long, side: f[1], open: 0 }; });
    this.things = (stage.things || []).map(function (t, i) { var s = start + t[0]; return { i: i, s: s, what: t[1], x: t[2] * self.road.get('w', s), x0: t[2] * self.road.get('w', s), gone: 0, way: 1 }; }).concat(signs(this.road), this.barriers()).sort(function (a, b) { return a.s - b.s; });
    this.things.forEach(function (t, i) { t.i = i; });
    this.trucks.forEach(function (t) { t.y = self.road.get('y', t.s); });
    this.players = []; for (i = 0; i < people; i++) this.players.push({ truck: i, honk: 0 });
  }
  var P = Sim.prototype;
  // Cones in front of the places where the road is about to go
  P.barriers = function () {
    var road = this.road, list = []; this.falls.forEach(function (f) { [0.35, 0.62, 0.9].forEach(function (k, n) { var s = f.s - 7 + n * 2.2, x = f.side * k * road.get('w', s); list.push({ s: s, what: 'cone', x: x, x0: x, gone: 0, way: 1 }); }); }); return list;
  };
  P.tell = function (type, o) { o = o || {}; o.type = type; this.events.push(o); };

  P.step = function () {
    var self = this, was = this.time; if (this.over) { this.after(); return; }
    this.time += STEP;
    if (Math.ceil(-was) !== Math.ceil(-this.time) || was === -3) { if (this.time <= STEP) this.tell('count', { n: Math.max(0, was === -3 ? 3 : Math.ceil(-this.time)) }); }
    this.players.forEach(function (p) { p.honk = Math.max(0, p.honk - STEP); });
    this.animals(); this.crumble();
    this.trucks.forEach(function (t) { if (t.out) { t.v *= 0.95; return; } self.drive(t, t.home || t.driver < 0 ? self.mate(t, t.how || RIVALS[1]) : t.input); });
    this.touch(); this.caught();
    // It's over a moment after the last person is home or gone. Whoever is still out there keeps their place.
    var busy = this.trucks.some(function (t) { return !t.home && !t.out && (t.driver >= 0 || !self.players.length); });
    if (busy) this.wait = 0; else if ((this.wait = (this.wait || 0) + STEP) > 1.6) this.end();
  };
  // Once it's over, everyone rolls to a stop.
  P.after = function () { var self = this; this.time += STEP; this.trucks.forEach(function (t) { if (!t.out) self.drive(t, self.mate(t, t.how || RIVALS[1])); }); };
  P.end = function () { if (this.over) return; this.over = 'done'; this.order = this.places(); this.tell('over'); };
  // Truck n's place, from 1, and what it's worth. Every screen that shows either gets it from here.
  P.place = function (n) { return (this.order || this.places()).indexOf(n) + 1; };
  P.points = function (n) { return this.trucks[n].out ? 0 : POINTS[this.place(n) - 1]; };

  // The road breaking up behind everyone, and in the places marked on the stage
  P.crumble = function () {
    var self = this, live = this.trucks.filter(function (t) { return !t.home && !t.out; }); if (this.time < FRONT.wait) return;
    var last = Math.min.apply(null, live.map(function (t) { return t.s; }).concat(this.road.finish + 200)), lead = Math.max.apply(null, this.trucks.map(function (t) { return t.s; }));
    var gap = last - this.front, want = gap > FRONT.far ? FRONT.hurry : this.stage.crumble; this.rush += clamp(want - this.rush, -20 * STEP, 12 * STEP);
    this.front = Math.min(this.road.finish - 14, this.front + this.rush * STEP); // The finish is on solid ground
    this.falls.forEach(function (f) { if (!f.open && f.s - lead < FALL.near) { f.open = self.time + FALL.drop; self.tell('fall', { fall: f.i }); } });
  };
  // The part of the road that has fallen away at s, if any: which side it's on
  P.hole = function (s, soon) { for (var i = 0; i < this.falls.length; i++) { var f = this.falls[i]; if (s > f.s && s < f.to && (soon || f.open && this.time >= f.open)) return f; } return null; };
  P.caught = function () {
    var self = this; this.trucks.forEach(function (t) { if (t.home || t.out || t.s > self.front) return; t.out = self.time; t.down = 0; t.push = false; t.input = { steer: 0, gas: false, push: false, brake: false }; self.tell('out', { truck: t.i }); });
  };

  P.drive = function (t, input) {
    var r = this.road, K = t.kind, go = this.time >= 0, dt = STEP;
    t.safe = Math.max(0, t.safe - dt); t.bump = Math.max(0, t.bump - dt * 3); 
    if (t.down > 0) { t.down -= dt * K.tough; t.v *= 0.97; t.heat = Math.max(0, t.heat - REST * dt); if (t.down <= 0) this.right(t); return; }

    var k = r.get('k', t.s), w = r.get('w', t.s), name = Math.abs(t.x) > w + 0.3 ? 'rough' : r.ground(t.s, t.x), gr = GROUNDS[name] || GROUNDS.gravel, grade = r.get('g', t.s);
    if (name !== t.ground) { if (name === 'water' && !t.air) this.tell('splash', { truck: t.i }); t.ground = name; }
    t.push = !!input.push && go && !t.boil && !t.home; t.gas = !!(input.gas || t.push) && go; t.brake = !!input.brake || !go;
    t.steer += clamp((input.steer || 0) - t.steer, -dt * 6, dt * 6);

    // Heat only pays for boost. Overdo it and the boost is gone for a while, but the race isn't.
    var tow = this.sheltered(t); t.tow = tow;
    if (t.push) t.heat += dt / K.warm; else if (go) t.heat -= dt * (REST + (tow ? TOW.cool : 0));
    if (gr.cool && !t.air) t.heat -= gr.cool * dt;
    if (t.boil) { t.boil = Math.max(0, t.boil - dt); if (!t.boil) { t.heat = Math.min(t.heat, 0.4); this.tell('cool', { truck: t.i }); } }
    else if (t.heat >= 1) { t.boil = BOIL; t.push = false; this.tell('boil', { truck: t.i }); }
    if (t.heat > 0.78 && !t.warned && t.push) { t.warned = true; this.tell('hot', { truck: t.i }); } if (t.heat < 0.6) t.warned = false;
    t.heat = clamp(t.heat, 0, 1);

    var kept = gr.speed + (1 - gr.speed) * (gr.speed < 0.9 ? K.soft * 0.7 : 0), top = (t.push ? K.boost : K.top) * (t.pace || 1) * kept * (tow ? TOW.speed : 1);
    if (t.air <= 0) {
      if (t.brake) t.v -= Math.min(t.v, (go ? 15 : 30) * gr.grip * dt);
      else if (!t.gas) t.v -= Math.min(t.v, (3 + t.v * 0.12) * dt);
      else if (t.v < top) t.v += K.gas * (t.push ? 1.5 : 1) * (1 - Math.pow(t.v / top, 2)) * dt + 0.02 * dt;
      else t.v -= Math.min(t.v - top, (name === 'rough' || name === 'mud' || name === 'water' ? 22 : 7) * dt);
      if (t.v > 4) t.v -= G * grade * 0.4 * dt;
    }
    t.v = Math.max(0, t.v);

    // The truck points one way and goes another. How well the tires hold decides how soon the two agree.
    var hold = K.grip * gr.grip * (t.air > 0 ? 0 : 1), most = Math.min(K.turn, hold * (t.brake && t.v > 9 ? 1.75 : 1.3) / Math.max(4, t.v)) * Math.min(1, t.v / 5);
    var slip = t.head - t.course, along = t.v * Math.cos(t.course) / Math.max(0.35, 1 - k * t.x);
    t.head += (t.steer * most - slip * (Math.abs(t.steer) > 0.1 ? 0.6 : 3) * (t.air > 0 ? 0 : 1)) * dt - k * along * dt;
    var pull = hold / Math.max(3, t.v); t.course += clamp(slip * K.bite, -pull, pull) * dt - k * along * dt;
    if (t.air <= 0) t.v -= t.v * Math.min(0.9, slip * slip * 1.6) * dt;
    t.slip = slip; t.head = clamp(t.head, -1.5, 1.5); t.course = clamp(t.course, -1.4, 1.4);
    if (go || t.v > 0) { t.s += along * dt; t.x += t.v * Math.sin(t.course) * dt; }

    if (r.walled(t.s) && Math.abs(t.x) > w - WALL) {
      var way = Math.sign(t.x), into = t.v * Math.sin(t.course) * way; t.x = way * (w - WALL);
      if (into > 1.5) { t.v -= Math.min(t.v * 0.5, into * 2.6); t.bump = clamp(into / 8, 0.3, 1); this.tell('knock', { truck: t.i }); }
      t.v -= t.v * 0.8 * dt; if (into > 0) { t.course = -way * 0.03; t.head = clamp(t.head * way, -1, 0.02) * way; }
    }

    // Over a crest faster than the ground falls away, and it flies.
    var h = r.get('y', t.s), down = r.get('g', t.s) * along;
    if (t.air > 0) {
      t.vy -= G * dt; t.y += t.vy * dt; t.air += dt;
      if (t.y <= h) { var hit = clamp((down - t.vy) / 9, 0, 1); if (t.air > 0.3) { this.tell('land', { truck: t.i, hard: hit }); t.bump = hit; } t.y = h; t.vy = down; t.air = 0; }
    } else if (h < t.y + (t.vy - G * dt) * dt - 0.004 && t.v > 12) { t.vy -= G * dt; t.y += t.vy * dt; t.air = dt; }
    else { t.vy = down; t.y = h; }

    // Off the road. A drop comes sooner than the bushes.
    var out = Math.abs(t.x) - r.get('w', t.s), side = r.edge(t.s), over = side === 2 || side && side === Math.sign(t.x);
    var hole = t.air <= 0 && t.down <= 0 && this.hole(t.s); if (hole && t.x * hole.side > FALL.from && !t.home) { this.roll(t, 'hole'); return; }
    if (out > (r.over(t.s) ? RAIL : over ? DROP : OFF)) this.roll(t, over ? 'drop' : 'bushes');
    if (!t.home && t.s >= r.finish && go) {
      t.home = this.time; t.x = clamp(t.x, -4, 4); this.homes++; this.tell('home', { truck: t.i, n: this.homes, time: t.home });
    }
  };
  // It tumbles, the driver swears, and it's back on the road a moment later. Never the end of it.
  P.roll = function (t, why) {
    if (t.down > 0 || t.home) return;
    t.down = ROLL; t.lost = why; t.rolls++; t.air = 0; t.push = false; this.tell('roll', { truck: t.i, why: why });
  };
  P.right = function (t) {
    t.down = 0; t.safe = SAFE; t.x = 0; t.head = t.course = t.steer = t.slip = 0; t.v = 5; t.air = 0; t.vy = 0; t.y = this.road.get('y', t.s);
    // Not back on top of whatever did it
    this.things.forEach(function (o) { if (!o.gone && THINGS[o.what].stop && Math.abs(o.s - t.s) < 9) t.x = o.x > 0 ? Math.min(t.x, o.x - 3) : Math.max(t.x, o.x + 3); });
    var hole = this.hole(t.s + 12, true) || this.hole(t.s, true); if (hole) t.x = -hole.side * this.road.get('w', t.s) * 0.5;
    this.tell('back', { truck: t.i });
  };
  P.sheltered = function (t) {
    if (t.v < 12 || t.home) return false;
    return this.trucks.some(function (o) { var d = o.s - t.s; return o !== t && !o.out && d > TOW.near && d < TOW.far && Math.abs(o.x - t.x) < 1.8 && !o.down; });
  };

  // Elk wander about on the road until someone honks. Where they are depends only on the clock, so every screen agrees.
  P.animals = function () {
    var time = this.time;
    this.things.forEach(function (o) {
      if (!THINGS[o.what].alive) return;
      if (o.gone) { o.x += o.way * 7 * STEP; return; }
      var a = time * 0.35 + o.i * 2.1; o.x = o.x0 + Math.sin(a) * 2.2; o.way = Math.cos(a) < 0 ? -1 : 1;
    });
  };
  P.scare = function (o) { if (o.gone) return; o.gone = this.time + 4; this.tell('elk', { thing: o.i }); };

  P.touch = function () {
    var self = this, T = this.trucks, road = this.road, i, j;
    T.forEach(function (t) {
      if (t.down > 0 || t.air > 0.12 || t.out) return;
      for (var n = 0; n < self.things.length; n++) {
        var o = self.things[n], A = THINGS[o.what]; if (o.s < t.s - 6) continue; if (o.s > t.s + 6) break;
        if (o.gone) continue;
        var ds = Math.abs(o.s - t.s) - 1.9, dx = Math.abs(o.x - t.x) - 0.85 - (A.long || A.r); if (ds > (A.long ? 0.4 : A.r) || dx > 0) continue;
        if (!A.stop) { o.gone = self.time + 4; o.way = Math.sign(o.x - t.x) || 1; t.v *= 0.9; t.bump = 0.5; self.tell('knock', { truck: t.i, thing: n }); continue; }
        if (t.safe > 0) continue;
        // Clipping it with a corner costs speed and a fright, not the truck
        if (dx > -CLIP && !A.alive) { t.x += (t.x >= o.x ? 1 : -1) * (0.05 - dx); t.v *= 0.7; t.safe = Math.max(t.safe, 0.5); t.bump = 1; self.tell('knock', { truck: t.i, thing: n }); }
        else if (t.v > HARD) { self.roll(t, o.what); if (A.alive) self.scare(o); }
        else { if (t.v > 3) { self.tell('knock', { truck: t.i, thing: n }); t.bump = 0.6; } t.v = Math.min(t.v, 3); t.x += (t.x >= o.x ? 1 : -1) * 2.4 * STEP; }
      }
    });
    // Trucks lean on each other, but never wreck each other. A heavy one gives less.
    for (i = 0; i < T.length; i++) for (j = i + 1; j < T.length; j++) {
      var a = T[i], b = T[j]; if (a.down > 0 || b.down > 0 || a.out || b.out || a.safe > 0 || b.safe > 0 || Math.abs(a.y - b.y) > 1.6) continue;
      var ds = b.s - a.s, dx = b.x - a.x; if (Math.abs(ds) > 4.7 || Math.abs(dx) > 1.95) continue;
      var way = dx === 0 ? (i % 2 ? 1 : -1) : Math.sign(dx), push = (1.95 - Math.abs(dx)) * 12 * STEP, A = a.kind.heavy, B = b.kind.heavy;
      a.x = clamp(a.x - way * push * B / (A + B), -road.get('w', a.s) - 1, road.get('w', a.s) + 1); b.x = clamp(b.x + way * push * A / (A + B), -road.get('w', b.s) - 1, road.get('w', b.s) + 1);
      var back = ds > 0 ? a : b, front = ds > 0 ? b : a;
      if (Math.abs(ds) > 3 && back.v > front.v) { if (back.v - front.v > 4) { this.tell('knock', { truck: back.i, mate: front.i }); back.bump = 0.4; } var d = (back.v - front.v) * 0.12; back.v -= d; front.v += d * 0.5; }
      else if (Math.abs(ds) <= 3 && Math.abs(dx) > 1 && this.time > (a.rub || 0)) { a.rub = b.rub = this.time + 0.5; this.tell('knock', { truck: a.i, mate: b.i }); this.tell('knock', { truck: b.i, mate: a.i }); }
    }
  };

  // ---------- What players do ----------

  P.honk = function (n, always) {
    var t = this.trucks[n], self = this, p = this.players[t.driver]; if (p && !always) { if (p.honk > 0) return false; p.honk = 0.5; }
    this.tell('honk', { truck: n });
    this.things.forEach(function (o) { if (THINGS[o.what].alive && !o.gone && o.s > t.s - 5 && o.s < t.s + HONK) self.scare(o); });
    return true;
  };

  // ---------- The computer's driving, also used for the test drivers ----------

  // how: { pace: of top speed, bend: of the grip it dares to use, lapse: how often it gets a bend wrong, block: gets in the way,
  //   steady: never boosts, alone: no easing off for the people behind }
  P.mate = function (t, how) {
    var r = this.road, K = t.kind, w = r.get('w', t.s), v = Math.max(3, t.v), look = 7 + v * 0.55, i, o, d, self = this;
    // Home: carry on past the arch and park in a row
    if (t.home) { var spot = r.finish + 100 - this.arrived(t) * 9, room = spot - t.s; return { steer: this.aim(t, (t.i % 2 ? 1 : -1) * 1.8, look), brake: t.v > Math.max(0, room) * 0.45 || room < 1, gas: room > 1, push: false }; }
    // Cut the corner a little, or keep to its own side on a straight
    var kk = r.get('k', t.s + v * 1.1), x = Math.abs(kk) > 0.003 ? clamp(kk * 150, -1, 1) * (w - 2) : (t.i % 2 ? 1 : -1) * Math.min(1.6, w * 0.35), lim = 99;
    // Races whoever it's near: a little quicker when it's behind the first person, a little slower when it's ahead
    t.pace = how.pace;
    if (t.driver < 0 && !how.alone) { var lead = -1; this.trucks.forEach(function (o) { if (o.driver >= 0 && !o.out) lead = Math.max(lead, o.s); }); if (lead > 0) t.pace *= 1 + clamp((lead - t.s) / (lead > t.s ? 1400 : 700), -how.ease, 0.04); }
    // Now and then it carries too much speed into a bend
    var dareBend = how.bend * (t.driver < 0 && this.stage.calm || 1) * Math.pow(t.pace / how.pace, 2), ahead = this.bend(t.s + 25); if (how.lapse && ahead && this.whim(t.i, ahead.from) < how.lapse) dareBend *= 1.45;
    // Slow enough for every bend within braking distance
    for (d = 0; d < 80; d += 5) {
      var k = Math.abs(r.get('k', t.s + d)), g = GROUNDS[r.ground(t.s + d, t.x)] || GROUNDS.gravel, dare = K.grip * g.grip * dareBend;
      var most = k > 0.002 ? Math.sqrt(dare / k) : 99; 
      lim = Math.min(lim, Math.sqrt(most * most + 2 * 10 * g.grip * Math.max(0, d - 4)));
    }
    var top = Math.min(lim, K.top * t.pace), gap, need;
    // Sit in the shelter of whoever is in front, then pull out and pass once closing on them
    for (i = 0; i < this.trucks.length; i++) {
      o = this.trucks[i]; gap = o.s - t.s; if (o === t || o.home || o.out || o.down > 0) continue;
      if (gap > 0 && gap < 26 && Math.abs(o.x - t.x) < 2.6) {
        if (gap > 12 && o.v > t.v - 1) x = o.x; else { x = o.x > 0 ? o.x - 2.7 : o.x + 2.7; if (gap < 6.5 && Math.abs(o.x - t.x) < 1.9) top = Math.min(top, o.v); }
      } else if (how.block && gap < -5 && gap > -15 && o.v > t.v && Math.abs(kk) < 0.004) x = clamp(o.x, t.x - 1.4, t.x + 1.4);
      else if (Math.abs(gap) < 5 && Math.abs(o.x - x) < 2.3) x = o.x + (t.x > o.x ? 2.4 : -2.4);
    }
    x = clamp(x, -w + 1.1, w - 1.1);
    // Half the road ahead is mud or sand, so keep to the better half
    for (d = 0; d < 12 + v * 1.6; d += 6) { var bad = r.half[Math.min(r.n - 1, Math.floor((t.s + d) / r.ds))]; if (bad) { x = -bad * clamp(-x * bad, w * 0.22, w - 1.2); break; } }
    // Half the road ahead is going
    for (i = 0; i < this.falls.length; i++) { o = this.falls[i]; if (o.to > t.s && o.s - t.s < 20 + v * 1.8) { x = -o.side * clamp(Math.abs(x) || 9, w * 0.42, w - 1.2); break; } }
    var honk = false;
    for (i = 0; i < this.things.length; i++) {
      o = this.things[i]; var A = THINGS[o.what]; gap = o.s - t.s; if (gap < -3) continue; if (gap > 80) break; if (o.gone || !A.stop) continue;
      need = 1.7 + (A.long || A.r);
      if (A.alive) { if (gap < 60) { honk = true; top = Math.min(top, Math.max(0, gap - 13) * 0.6); if (gap < 16 && t.v < 2) { t.wait += STEP; if (t.wait > 4) { t.wait = 0; honk = true; } } } }
      else if (gap < 12 + v * 1.6 && Math.abs(o.x - x) < need) { var left = o.x - need, right = o.x + need; x = left < -w + 0.8 ? right : right > w - 0.8 ? left : Math.abs(left - t.x) < Math.abs(right - t.x) ? left : right; if (gap < 30 && Math.abs(o.x - t.x) < need) top = Math.min(top, 9 + gap * 0.3); }
    }
    if (honk && !this.told['h' + t.i]) { this.honk(t.i, true); }
    // Boost in one go down a straight, not in dribbles
    if (t.burn && (t.heat > 0.9 || lim < t.v + 2) || t.boil) t.burn = false; else if (!t.burn && t.heat < 0.12 && lim > K.boost + 6 && this.time > 1.5) t.burn = true;
    var held = top < K.top * t.pace - 0.1 && top < lim - 0.1;
    return { steer: this.aim(t, x, look), brake: t.v > (t.burn && !held ? lim : Math.max(top, Math.min(lim, t.v - 0.8))) + 1.2, gas: t.v < top + 0.4 || t.burn && !held, push: !!t.burn && !held && !how.steady && Math.abs(t.slip) < 0.2 };
  };
  // Steering that brings a truck to x, look metres ahead
  P.aim = function (t, x, look) {
    var r = this.road, K = t.kind, gr = GROUNDS[t.ground] || GROUNDS.gravel, v = Math.max(4, t.v), want = clamp((x - t.x) / look, -0.5, 0.5);
    var yaw = r.get('k', t.s + v * 0.22) * v + (want - t.course) * 2.6 - (t.head - t.course) * 0.4, most = Math.min(K.turn, K.grip * gr.grip * 1.3 / v);
    return clamp(yaw / most, -1, 1);
  };
  // The bend at s, and what a truck makes of it: a number from 0 to 1 that's the same every time
  P.bend = function (s) { return this.road.bends.filter(function (b) { return s > b.from && s < b.to; })[0]; };
  P.whim = function (i, s) { var h = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453; return h - Math.floor(h); };
  P.arrived = function (t) { return this.trucks.filter(function (o) { return o.home && o.home < t.home; }).length; };
  // Trucks from first to last: those home, then those still racing, then those that went down with the road
  P.places = function () { return this.trucks.slice().sort(function (a, b) { return (a.out ? 1 : 0) - (b.out ? 1 : 0) || (a.home || 1e6) - (b.home || 1e6) || b.s - a.s || a.i - b.i; }).map(function (t) { return t.i; }); };

  return { STEP: STEP, TRUCKS: TRUCKS, GROUNDS: GROUNDS, THINGS: THINGS, POINTS: POINTS, FALL: FALL, FRONT: FRONT, RIVALS: RIVALS, ROLL: ROLL, Sim: Sim };
})();
