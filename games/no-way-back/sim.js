// No Way Back's rules: the race, the rivals, and the road that falls apart. How a truck drives is in assets/3d/drive.js. No drawing, no page and no chance in here, so the same driving always gives the same stage.
// Everything happens on the road: `s` is metres along it, `x` is metres right of its middle.
window.HOT_SIM = (function () {
  'use strict';
  var DRIVE = window.CONVOY_DRIVE, STEP = DRIVE.STEP, G = DRIVE.G, TRUCKS = DRIVE.TRUCKS, GROUNDS = DRIVE.GROUNDS, TOW = DRIVE.TOW, clamp = DRIVE.clamp, sin = window.CONVOY_ROAD.sin, cos = window.CONVOY_ROAD.cos;

  // ---------- Tuning ----------

  // Things on the road. r: how big. stop: hitting it fast rolls the truck. Otherwise it's knocked over, and costs a little speed.
  // boost: a side-by-side. Knocking it over gives speed instead. drives: back and forth across the road, and back again a moment after it's knocked over.
  var THINGS = { rock: { r: 0.95, stop: true }, log: { r: 0.7, long: 2, stop: true }, elk: { r: 1, stop: true, alive: true }, hay: { r: 0.8 }, cone: { r: 0.4 }, post: { r: 0.3 }, chevron: { r: 0.6 }, utv: { r: 1.1, long: 1.4, boost: true, drives: true }, flag: { r: 0.3 },
    // dip: a pothole. It stays where it is, and costs whoever drives into it some speed, the first time
    pothole: { r: 0.55, dip: true },
    // Surprises, which the menu never shows. gate: metres to each side of its middle that are open, with something solid out to the bushes. deep: how long it is.
    // wash: whoever drives under it on the wrong side gets a pair of pants on the windscreen
    bigtree: { gate: 2.65, deep: 5.2, secret: true }, drivethru: { gate: 2.65, deep: 10, secret: true }, washing: { wash: true, deep: 0, secret: true } };
  var WEAR = 2.4, SHOW = 9, SHAKE = 0.22; // seconds of pants for a person, and for a rival, who can see through them. Swinging the wheel right across saves twice SHAKE
  var HARD = 13;          // faster than this into something solid, and it rolls
  var CLIP = 0.55;        // metres of overlap that only count as a scrape
  var ROLL = 2.6, SAFE = 2; // seconds rolling, and seconds nothing can hurt it after
  var OFF = 5.5, DROP = 2.1, RAIL = 0.7; // metres past the edge before it's lost: into the bushes, over a drop, and off a bridge
  var HONK = 75;
  // The course comes apart from the start line on. wait: seconds before it moves. back: how far behind the line it begins.
  // It never drops further than `far` behind the last truck still racing, so somebody always has it in their mirror.
  var FRONT = { wait: 4, back: 80, far: 135, hurry: 34 };
  // Half the road falls away in places, right in front of whoever gets there: `warn` seconds ahead of them at the speed they're going,
  // and never nearer than `near` metres. `drop` seconds later it's gone. A truck less than `spare` short of it when it goes is already
  // past the break. The other half always holds.
  var FALL = { warn: 1.9, near: 28, drop: 0.8, spare: 10, long: 24, piece: 8, from: 0.25, blind: 60 };
  // What a stage can have besides falls. The other side is always safe.
  // ice: thin, on half the road. It cracks under the first truck across, and `drop` seconds later it's open water, so slow trucks and whoever follows go through.
  // tower: an old mine tower beside the road. It starts to topple when a person is `warn` seconds away, and lies across all but `open` metres `drop` seconds later. Someone quick gets under it. Its `foot` is where that puts it
  // slide: rocks come down the hill from the same moment, and pile up `deep` metres out from that edge for the rest of the race. They reach the road over the last `spill` seconds of `drop`.
  //   A touch costs speed and heats the engine. At speed, it tips you over
  var TRAPS = { ice: { long: 20, drop: 0.9 }, tower: { long: 5, drop: 2.3, warn: 2.5, near: 40, tall: 13, open: 4.6 }, slide: { long: 15, drop: 2.8, warn: 2.5, near: 40, deep: 4.9, spill: 0.9, heat: 0.22 } };
  var NOSE = 12; // metres an island in a forked road takes to reach its full width
  var POINTS = [10, 8, 6, 4, 2]; // by place. Nothing for a truck that went down with the road
  // The other racers. pace: of top speed, bend: of the grip they dare to use, lapse: how often they get a bend wrong, ease: how much they wait for people who are behind, block: get in the way
  var RIVALS = [
    { pace: 0.985, bend: 0.64, lapse: 0.2, ease: 0.09, block: true }, { pace: 0.965, bend: 0.6, lapse: 0.22, ease: 0.13 }, { pace: 0.945, bend: 0.56, lapse: 0.25, ease: 0.22, block: true }, { pace: 0.925, bend: 0.52, lapse: 0.28, ease: 0.3 }
  ];

  // Signs on the outside of the tight bends. They can be knocked over, like everything else that isn't rock.
  function signs(road) {
    var list = []; road.bends.forEach(function (b) { if (b.tight > 4 || b.from < road.start + 20 || b.to > road.finish) return; for (var s = b.from + 6; s < b.to - 4; s += b.tight < 3 ? 9 : 14) { var x = -b.way * (road.get('w', s) + 1.1); list.push({ s: s, what: 'chevron', x: x, x0: x, gone: 0, way: b.way, left: b.way < 0 }); } });
    return list;
  }

  // ---------- A stage ----------

  // o: { players: how many people, kinds: [which of TRUCKS each truck is, people first], paints: [their colors, only for drawing], road: one built earlier,
  //   who: which trucks have people in them, if it isn't the first ones, guest: somebody else's device decides what the road does }
  // Online, a truck marked `far` is driven on another device: it's moved along here, but only what that device says can wreck it, catch it or bring it home.
  function Sim(stage, o) {
    o = o || {}; var self = this;
    this.stage = stage; this.road = o.road || window.CONVOY_ROAD.build(stage); this.time = -3; this.over = ''; this.events = []; this.told = {}; this.homes = 0; this.score = 0; this.guest = !!o.guest;
    var n = TRUCKS.length, start = this.road.start, people = o.players == null ? 1 : o.players, kinds = o.kinds || [0, 1, 2, 3, 4], who = o.who || kinds.map(function (_, i) { return i < people; }); people = who.filter(Boolean).length;
    // Rivals start in front, so there's somebody to catch
    this.trucks = []; for (var i = 0; i < n; i++) { var is = who[i], before = who.slice(0, i).filter(function (w) { return w === is; }).length, row = is ? n - people + before : before; this.trucks.push(DRIVE.truck(TRUCKS[kinds[i]], { i: i, paint: (o.paints || [])[i], s: start - 2 - row * 8, x: row % 2 ? 2 : -2, out: 0, driver: is ? i : -1, how: is ? null : RIVALS[before % RIVALS.length], wait: 0, rolls: 0, honks: 0, saw: {}, clear: {}, past: {}, pants: 0, inside: -1, waved: 0 })); }
    this.front = start - FRONT.back; this.rush = 0;
    this.falls = (stage.falls || []).map(function (f, i) { var s = Math.round((start + f[0]) / FALL.piece) * FALL.piece; return { i: i, s: s, to: s + FALL.long, side: f[1], open: 0, from: self.crest(s) }; });
    this.traps = (stage.traps || []).map(function (f, i) { var A = TRAPS[f[1]], s = start + f[0], w = self.road.get('w', s); return { i: i, what: f[1], s: s, to: s + A.long, side: f[2], open: 0, at: A.deep ? w - A.deep : A.tall ? A.open - 1 - w : FALL.from, foot: A.tall ? A.tall + A.open - w : 0 }; });
    // Islands, where the road parts. short: the side that's quicker, and harder
    this.forks = (stage.forks || []).map(function (f) { return { s: start + f[0], to: start + f[0] + f[1], x: f[2], r: f[3], short: f[4] }; });
    this.things = (stage.things || []).map(function (t, i) { var s = start + t[0]; return { i: i, s: s, what: t[1], x: t[2] * self.road.get('w', s), x0: t[2] * self.road.get('w', s), gone: 0, way: 1, side: t[3] || 0 }; }).concat(signs(this.road), stage.flags ? this.flags() : []).sort(function (a, b) { return a.s - b.s; });
    this.things.forEach(function (t, i) { t.i = i; }); this.big = this.things.filter(function (o) { return THINGS[o.what].secret; });
    this.trucks.forEach(function (t) { t.y = self.road.get('y', t.s); });
    this.players = []; who.forEach(function (is, i) { if (is) self.players[i] = { truck: i, honk: 0 }; }); // By truck, so there can be holes in it online
  }
  var P = Sim.prototype;
  // Trucks can't steer in the air, so a fall just past a crest is measured from the crest: it goes before anyone takes off
  P.crest = function (s) { var r = this.road, i; for (i = Math.round((s - FALL.blind) / r.ds); i * r.ds < s; i++) if (r.g[i - 4] - r.g[i + 5] > 0.17) return i * r.ds; return s; };
  // Where a crest hides a fall, two flags stand on the side that holds
  P.flags = function () { var r = this.road, list = []; this.falls.forEach(function (f) { if (f.from !== f.s) [-9, -3].forEach(function (d) { var s = f.from + d, x = -f.side * (r.get('w', s) - 0.1); list.push({ s: s, what: 'flag', x: x, x0: x, gone: 0, way: 1, side: 0 }); }); }); return list; };
  // How far an island reaches to each side of its middle at s, and the middle of the road on one side of it
  P.island = function (f, s) { return s < f.s || s > f.to ? 0 : f.r * Math.min(1, (s - f.s) / NOSE, (f.to - s) / NOSE); };
  P.lane = function (f, s, side) { return (f.x + side * this.island(f, s) + side * this.road.get('w', s)) / 2; };
  // A person takes over a truck from the computer, or the other way round
  P.hand = function (n, person) { var t = this.trucks[n]; t.driver = person ? n : -1; if (person) { this.players[n] = this.players[n] || { truck: n, honk: 0 }; t.pace = 1; t.burn = false; } t.input = { steer: 0, gas: false, push: false, brake: false }; };
  P.tell = function (type, o) { o = o || {}; o.type = type; this.events.push(o); };

  P.step = function () {
    var self = this; if (this.over) { this.after(); return; }
    this.time += STEP;
    // Online the clock can skip a little, so it counts by what was last said
    var count = Math.max(0, Math.ceil(-this.time)); if (this.time <= STEP && count !== this.counted) { this.counted = count; this.tell('count', { n: count }); }
    this.players.forEach(function (p) { p.honk = Math.max(0, p.honk - STEP); });
    this.animals(); this.crumble();
    this.trucks.forEach(function (t) { if (t.out) { t.v *= 0.95; return; } self.drive(t, t.does = self.input(t)); });
    this.touch(); this.caught();
    // It's over a moment after the last person is home or gone. Whoever is still out there keeps their place.
    var some = this.trucks.some(function (t) { return t.driver >= 0; }), busy = this.trucks.some(function (t) { return !t.home && !t.out && (t.driver >= 0 || !some); });
    if (busy || this.guest) this.wait = 0; else if ((this.wait = (this.wait || 0) + STEP) > 1.6) this.end();
  };
  // onward: the road carries on to the next stage, so whoever is home keeps the wheel, unless they'd be waiting for someone else at the end of it
  P.input = function (t) { if (t.home && !(this.onward && t.driver >= 0 && t.s < this.road.finish + (this.wait || this.over ? 140 : 45)) || t.driver < 0 || t.quiet) return this.mate(t, t.how || RIVALS[1]); t.pace = 1; return t.input; };
  // One truck, a few steps on by itself: news from another device is always a moment old
  P.ahead = function (t, steps) { var n = this.events.length; while (steps-- > 0 && !t.out) this.drive(t, this.input(t)); this.events.length = n; };
  // Once it's over, everyone rolls to a stop.
  P.after = function () { var self = this; this.time += STEP; this.trucks.forEach(function (t) { if (!t.out) self.drive(t, self.onward ? self.input(t) : self.mate(t, t.how || RIVALS[1])); }); };
  P.end = function () { if (this.over) return; this.over = 'done'; this.order = this.places(); this.tell('over'); };
  // Truck n's place, from 1, and what it's worth. Every screen that shows either gets it from here.
  P.place = function (n) { return (this.order || this.places()).indexOf(n) + 1; };
  P.points = function (n) { return this.trucks[n].out ? 0 : POINTS[this.place(n) - 1]; };

  // The road breaking up behind everyone, and in the places marked on the stage
  P.crumble = function () {
    var self = this, live = this.trucks.filter(function (t) { return !t.home && !t.out; }); if (this.time < FRONT.wait) return;
    var last = Math.min.apply(null, live.map(function (t) { return t.s; }).concat(this.road.finish + 200));
    var gap = last - this.front, want = gap > FRONT.far ? FRONT.hurry : this.stage.crumble; this.rush += clamp(want - this.rush, -20 * STEP, 12 * STEP);
    this.front = Math.min(this.road.finish - 14, this.front + this.rush * STEP); // The finish is on solid ground
    this.give(); this.spring();
  };
  // Thin ice goes under anyone. A tower waits for people, like a fall, but once it's down it's down for everyone.
  P.spring = function () {
    var self = this, people = this.trucks.filter(function (t) { return t.driver >= 0; }), some = people.length ? people : this.trucks;
    this.traps.forEach(function (f) {
      if (f.open) return; var A = TRAPS[f.what];
      (A.warn ? some : self.trucks).forEach(function (t) {
        if (f.open || t.home || t.out || t.down > 0 || self.guest && t.far || t.s >= f.to) return;
        if (A.warn ? f.s - t.s > Math.max(A.near, t.v * A.warn) : t.s < f.s || t.air > 0 || t.x * f.side < f.at) return;
        f.open = self.time + A.drop; f.mine = self.guest; self.tell('trap', { trap: f.i, truck: t.i });
      });
    });
  };
  P.trapped = function (t) { for (var i = 0; i < this.traps.length; i++) { var f = this.traps[i]; if (!TRAPS[f.what].deep && f.open && this.time >= f.open && t.s > f.s && t.s < f.to && t.x * f.side > f.at) return f; } return null; };
  // How far ahead of a truck the road gives way, and how late the co-driver calls what's lying on it
  P.reach = function (t) { return Math.max(FALL.near, t.v * FALL.warn); };
  // The road gives way in front of people, so rivals who are ahead get over it. With nobody to watch, any truck will do.
  // Online, a guest opens its own at once, without waiting to hear from the host: `mine` keeps the host's late news from shutting it again.
  P.give = function () {
    var self = this, people = this.trucks.filter(function (t) { return t.driver >= 0; }), who = (people.length ? people : this.trucks).filter(function (t) { return !t.home && !t.out && !(self.guest && t.far); });
    this.falls.forEach(function (f) {
      who.forEach(function (t) {
        if (t.saw[f.i] !== undefined || t.s >= f.to || f.from - t.s >= self.reach(t)) return;
        if (!f.open) { f.open = self.time + FALL.drop; f.mine = self.guest; }
        t.saw[f.i] = self.time; if (!t.far) self.tell('fall', { fall: f.i, truck: t.i });
      });
      if (f.open && !f.known) { f.known = true; self.trucks.forEach(function (t) { if (t.s > f.s - FALL.spare) t.clear[f.i] = true; }); }
    });
  };
  // The part of the road that has fallen away at s, if any: which side it's on
  P.hole = function (s, soon) { for (var i = 0; i < this.falls.length; i++) { var f = this.falls[i]; if (s > f.s && s < f.to && (soon || f.open && this.time >= f.open)) return f; } return null; };
  P.caught = function () {
    var self = this; this.trucks.forEach(function (t) { if (t.home || t.out || t.far || t.s > self.front) return; t.out = self.time; t.down = 0; t.push = false; t.input = { steer: 0, gas: false, push: false, brake: false }; self.tell('out', { truck: t.i }); });
  };

  P.drive = function (t, input) {
    var r = this.road; if (!DRIVE.move(this, t, input) || this.big.length && !this.through(t)) return;
    // Off the road. A drop comes sooner than the bushes.
    var out = Math.abs(t.x) - r.get('w', t.s), side = r.edge(t.s), over = side === 2 || side && side === Math.sign(t.x);
    var hole = t.air <= 0 && t.down <= 0 && this.hole(t.s); if (hole && !t.clear[hole.i] && t.x * hole.side > FALL.from && !t.home) { this.roll(t, 'hole'); return; }
    var trap = this.traps.length && t.air <= 0 && t.down <= 0 && !t.home && this.trapped(t); if (trap) { this.roll(t, trap.what); return; }
    if (this.forks.length && !this.parted(t)) return;
    if (this.traps.length && !this.buried(t)) return;
    if (out > (r.over(t.s) ? RAIL : over ? DROP : OFF)) this.roll(t, over ? 'drop' : 'bushes');
    if (!t.home && !t.far && t.s >= r.finish && this.time >= 0) {
      t.home = this.time; t.x = clamp(t.x, -4, 4); this.homes++; this.tell('home', { truck: t.i, n: this.homes, time: t.home });
    }
  };
  // Past an island. Says no if the truck ran straight into it. A touch only scrapes
  P.parted = function (t) {
    if (t.far) return true;
    for (var i = 0; i < this.forks.length; i++) {
      var f = this.forks[i]; if (t.s < f.s || t.s > f.to) continue; var side = Math.sign(t.x - f.x) || -f.short, room = this.island(f, t.s) + 0.85, deep = room - Math.abs(t.x - f.x); if (deep <= 0) continue;
      if (deep > CLIP && !t.safe && t.v > HARD) { this.roll(t, 'fork'); return false; }
      t.x = f.x + side * room; t.v -= t.v * 0.8 * STEP; if (t.course * side < 0) { if (t.course * side < -0.06) { t.bump = 0.5; this.tell('knock', { truck: t.i }); } t.course = side * 0.03; t.head = Math.max(t.head * side, -0.02) * side; }
    }
    return true;
  };
  // How far out from its edge a slide has got at s, in metres. It's deepest in the middle, and tapers off at both ends
  P.rubble = function (f, s) {
    var A = TRAPS.slide; if (!f.open || s < f.s || s > f.to) return 0;
    return clamp((this.time - f.open + A.spill) / A.spill, 0, 1) * (A.deep - Math.max(0, Math.abs(s - f.s - A.long / 2) - 4.5) * 0.95);
  };
  // Past a slide. Says no if it tipped the truck over
  P.buried = function (t) {
    if (t.far || t.air > 0 || t.down > 0 || t.home) return true;
    for (var i = 0; i < this.traps.length; i++) {
      var f = this.traps[i], A = TRAPS[f.what]; if (!A.deep) continue; var out = this.rubble(f, t.s); if (!out) continue;
      var edge = this.road.get('w', t.s) - out - 0.85, into = t.x * f.side - edge; if (into <= 0) continue;
      if (into > CLIP && !t.safe && t.v > HARD) { this.roll(t, 'slide'); return false; }
      if (!t.past['r' + i]) { t.past['r' + i] = true; if (!t.safe) { t.v *= t.v > HARD ? 0.7 : 0.5; t.heat = Math.min(0.97, t.heat + A.heat); t.bump = 1; this.tell('knock', { truck: t.i, rocks: true }); } }
      // Shoved out of the way, and slow going until it is. A fast truck keeps its speed for longer, so one that turns into the heap still rolls
      t.v -= Math.max(0, t.v - 2) * (t.v > HARD ? 1.5 : 5) * STEP; t.x -= f.side * Math.min(into, (0.7 + t.v * 0.2) * STEP); if (t.course * f.side > 0) { t.course = -f.side * 0.03; t.head = Math.min(t.head * f.side, 0.02) * f.side; }
    }
    return true;
  };
  // Trees and houses with the road running through them, and the washing. Says no if the truck hit one.
  P.through = function (t) {
    if (t.pants) t.pants = Math.max(0, t.pants - STEP - (t.driver >= 0 ? Math.abs(t.steer - t.waved) * SHAKE : 0)); t.waved = t.steer;
    for (var i = 0; i < this.big.length; i++) {
      var o = this.big[i], A = THINGS[o.what], d = t.s - o.s, reach = A.deep / 2 + 1.9; if (d < -reach) return true; if (d > reach + 12) continue;
      if (A.wash) { if (d >= 0 && !t.past[o.i]) { t.past[o.i] = true; if (t.x * o.side < 1) { t.pants = t.driver >= 0 ? WEAR : SHOW; this.tell('pants', { truck: t.i }); } } continue; }
      if (d > reach) { if (t.inside === o.i) t.inside = -1; continue; }
      var side = Math.sign(t.x - o.x) || 1, room = A.gate - 0.85, over = Math.abs(t.x - o.x) - room; if (t.far) over = 0;
      if (t.inside === o.i) { // Scraping along the furniture
        if (over > 0) { t.x = o.x + side * room; t.v -= t.v * 0.8 * STEP; if (t.course * side > 0) { if (t.course * side > 0.06) { t.bump = 0.5; this.tell('knock', { truck: t.i }); } t.course = -side * 0.03; t.head = clamp(t.head * side, -1, 0.02) * side; } }
      } else if (over < CLIP || t.safe > 0) {
        if (over > 0) { t.x = o.x + side * room; if (!t.safe) { t.v *= 0.75; t.bump = 1; this.tell('knock', { truck: t.i }); } }
        t.inside = o.i; if (!t.past[o.i]) { t.past[o.i] = true; this.tell('through', { truck: t.i, what: o.what }); }
      } else if (t.v > HARD) { this.roll(t, o.what); return false; }
      else { t.v = Math.min(t.v, 3); t.s = Math.min(t.s, o.s - reach + 0.3); t.x -= side * 2.4 * STEP; }
    }
    return true;
  };
  // It tumbles, the driver swears, and it's back on the road a moment later. Never the end of it.
  P.roll = function (t, why) {
    if (t.down > 0 || t.home || t.far && !t.quiet) return;
    t.down = ROLL; t.lost = why; t.air = 0; t.kick = 0; t.push = false; t.stuck = 0; t.rolls++; this.tell('roll', { truck: t.i, why: why });
  };
  P.right = function (t) {
    t.down = 0; t.safe = SAFE; t.x = 0; t.head = t.course = t.steer = t.slip = 0; t.v = 5; t.air = 0; t.vy = 0; if (t.lost === 'gap' && t.gap) t.s = t.gap.to + 5; t.lost = ''; t.wade = 0; t.y = this.road.get('y', t.s);
    // Not back on top of whatever did it
    this.things.forEach(function (o) { if (!o.gone && THINGS[o.what].stop && Math.abs(o.s - t.s) < 9) t.x = o.x > 0 ? Math.min(t.x, o.x - 3) : Math.max(t.x, o.x + 3); });
    var hole = this.hole(t.s + 12, true) || this.hole(t.s, true); if (hole) t.x = -hole.side * this.road.get('w', t.s) * 0.5;
    var self = this; this.traps.forEach(function (f) { if (t.s > f.s - 16 && t.s < f.to + 2) t.x = -f.side * self.beside(f, t.s); }); this.forks.forEach(function (f) { if (t.s > f.s - 12 && t.s < f.to) t.x = self.lane(f, t.s, -f.short); });
    this.big.forEach(function (o) { if (THINGS[o.what].gate && Math.abs(o.s - t.s) < 20) t.x = o.x; });
    this.tell('back', { truck: t.i });
  };
  // How far over to be to pass a trap on its safe side
  P.beside = function (f, s) { var w = this.road.get('w', s); var A = TRAPS[f.what]; return A.tall ? w - 1.5 : A.deep ? A.deep / 2 : w * 0.5; };
  P.sheltered = function (t) {
    if (t.v < 12 || t.home) return false;
    return this.trucks.some(function (o) { var d = o.s - t.s; return o !== t && !o.out && d > TOW.near && d < TOW.far && Math.abs(o.x - t.x) < 1.8 && !o.down; });
  };

  // Elk wander about on the road until someone honks, and side-by-sides drive from one side of the trail to the other.
  // Where they are depends only on the clock, so every screen agrees.
  P.animals = function () {
    var time = this.time, road = this.road;
    this.things.forEach(function (o) {
      if (THINGS[o.what].drives) {
        if (o.gone && time < o.gone) return; o.gone = 0;
        var b = time * 0.8 + o.i * 1.9; o.x = sin(b) * road.get('w', o.s) * 1.05; o.face = clamp(cos(b) * 3, -1, 1); // It swings round at each side
        return;
      }
      if (!THINGS[o.what].alive) return;
      if (o.gone) { o.x += o.way * 7 * STEP; return; }
      var a = time * 0.35 + o.i * 2.1; o.x = o.x0 + sin(a) * 2.2; o.way = cos(a) < 0 ? -1 : 1;
    });
  };
  P.scare = function (o) { if (o.gone) return; o.gone = this.time + 4; this.tell('elk', { thing: o.i }); };

  P.touch = function () {
    var self = this, T = this.trucks, road = this.road, i, j;
    T.forEach(function (t) {
      if (t.down > 0 || t.air > 0.12 || t.out || t.far) return;
      for (var n = 0; n < self.things.length; n++) {
        var o = self.things[n], A = THINGS[o.what]; if (o.s < t.s - 6 || A.secret) continue; if (o.s > t.s + 6) break;
        if (o.gone) continue;
        var ds = Math.abs(o.s - t.s) - 1.9, dx = Math.abs(o.x - t.x) - 0.85 - (A.long || A.r); if (ds > (A.long ? 0.4 : A.r) || dx > 0) continue;
        if (A.boost && t.driver < 0) continue; // Only people can clip one, or the rivals out in front would take them all
        if (A.boost) { o.gone = self.time + 4; o.way = Math.sign(o.x - t.x) || 1; DRIVE.kick(t); t.bump = 0.6; self.tell('kick', { truck: t.i, thing: n }); continue; }
        if (A.dip) { if (!t.past[o.i]) { t.past[o.i] = true; if (Math.abs(o.s - t.s) < 3 && t.v > 5) { t.v *= 0.93 + 0.03 * Math.min(1, t.kind.soft); t.bump = 0.8; self.tell('knock', { truck: t.i, dip: true }); } } continue; }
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
      if (Math.abs(ds) > 3 && back.v > front.v) { if (back.v - front.v > 4) { this.tell('knock', { truck: back.i, mate: front.i }); back.bump = 0.4; DRIVE.shove(this, front); } var d = (back.v - front.v) * 0.12; back.v -= d; front.v += d * 0.5; }
      else if (Math.abs(ds) <= 3 && Math.abs(dx) > 1 && this.time > (a.rub || 0)) { a.rub = b.rub = this.time + 0.5; this.tell('knock', { truck: a.i, mate: b.i }); this.tell('knock', { truck: b.i, mate: a.i }); }
    }
  };

  // ---------- What players do ----------

  P.honk = function (n, always) {
    var t = this.trucks[n], self = this, p = this.players[t.driver]; if (t.far) return false; if (p && !always) { if (p.honk > 0) return false; p.honk = 0.5; } t.honks++;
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
    var kk = r.get('k', t.s + v * 1.1), x = Math.abs(kk) > 0.003 ? clamp(kk * 150, -1, 1) * (w - 2) : (t.i % 2 ? 1 : -1) * Math.min(1.6, w * 0.35), lim = 99; if (r.track && r.pressed(t.s + v * 0.5)) x = r.track(t.s + v * 0.5);
    // Races whoever it's near: a little quicker when it's behind the first person, a little slower when it's ahead
    t.pace = how.pace;
    if (t.driver < 0 && !how.alone) { var lead = -1; this.trucks.forEach(function (o) { if (o.driver >= 0 && !o.out) lead = Math.max(lead, o.s); }); if (lead > 0) t.pace *= 1 + clamp((lead - t.s) / (lead > t.s ? 1400 : 700), -how.ease, 0.04); }
    // Now and then it carries too much speed into a bend
    var dareBend = how.bend * (t.driver < 0 && this.stage.calm || 1) * (t.pace / how.pace) * (t.pace / how.pace), ahead = this.bend(t.s + 25); if (how.lapse && ahead && this.whim(t.i, ahead.from) < how.lapse) dareBend *= 1.45;
    // Slow enough for every bend within braking distance
    for (d = 0; d < 80; d += 5) {
      var k = Math.abs(r.get('k', t.s + d)), g = GROUNDS[r.ground(t.s + d, t.x)] || GROUNDS.gravel, dare = K.grip * g.grip * DRIVE.hold(r, t.s + d, t.v, K) * dareBend;
      var most = k > 0.002 ? Math.sqrt(dare / k) : 99; 
      lim = Math.min(lim, Math.sqrt(most * most + 2 * Math.max(3, 10 * g.grip + (r.haul ? G * r.haul * Math.min(0, r.get('g', t.s + d)) : 0)) * Math.max(0, d - 4)));
    }
    var top = Math.min(lim, K.top * t.pace), gap, need;
    // Sit in the shelter of whoever is in front, then pull out and pass once closing on them
    for (i = 0; i < this.trucks.length; i++) {
      o = this.trucks[i]; gap = o.s - t.s; if (o === t || o.home || o.out || o.down > 0) continue;
      if (gap > 0 && gap < 26 && Math.abs(o.x - t.x) < 2.6) {
        if (gap > 12 && o.v > t.v - 1) x = this.stage.dusty ? o.x + (o.x > 0 ? -2.6 : 2.6) : o.x; else { x = o.x > 0 ? o.x - 2.7 : o.x + 2.7; if (gap < 6.5 && Math.abs(o.x - t.x) < 1.9) top = Math.min(top, o.v); }
      } else if (how.block && gap < -5 && gap > -15 && o.v > t.v && Math.abs(kk) < 0.004) x = clamp(o.x, t.x - 1.4, t.x + 1.4);
      else if (Math.abs(gap) < 5 && Math.abs(o.x - x) < 2.3) x = o.x + (t.x > o.x ? 2.4 : -2.4);
    }
    x = clamp(x, -w + 1.1, w - 1.1);
    // Half the road ahead is mud or sand, so keep to the better half
    for (d = 0; d < 12 + v * 1.6; d += 6) { var bad = r.half[Math.min(r.n - 1, Math.floor((t.s + d) / r.ds))]; if (bad) { x = -bad * clamp(-x * bad, w * 0.22, w - 1.2); break; } }
    // Half the road ahead is going
    // Half the road ahead is going. Rivals react where anyone would see it go, so they lose as much swerving as you do.
    for (i = 0; i < this.falls.length; i++) { o = this.falls[i]; if (o.to > t.s && o.from - t.s < this.reach(t)) { x = -o.side * clamp(-x * o.side, w * 0.42, w - 1.2); break; } }
    for (i = 0; i < this.traps.length; i++) {
      o = this.traps[i]; gap = o.s - t.s; if (o.to < t.s || gap > 20 + v * 1.8) continue; var late = false;
      if (TRAPS[o.what].warn) { if (!o.open) continue; late = t.s + v * Math.max(0, o.open - this.time) < o.to + 3; if (late && Math.abs(t.x + o.side * this.beside(o, t.s)) > 2 && gap < 40) top = Math.min(top, 8 + gap * 0.5); }
      else late = gap > 0 && (o.open || v < 22 || this.trucks.some(function (q) { return q !== t && !q.out && q.s > t.s && q.s < o.to && q.s > t.s + 2; }));
      if (late) x = -o.side * this.beside(o, t.s);
      break;
    }
    // Through the middle of whatever the road goes through
    for (i = 0; i < this.big.length; i++) { o = this.big[i]; gap = o.s + THINGS[o.what].deep / 2 - t.s; if (THINGS[o.what].gate && gap > -2 && gap < 24 + v * 2.2) { x = clamp(x, o.x - 0.7, o.x + 0.7); break; } }
    if (t.stuck) return { steer: Math.floor(this.time * 2.2 + t.i * 0.3) % 2 ? 1 : -1, gas: true, brake: false, push: false };
    var honk = false;
    for (i = 0; i < this.things.length; i++) {
      o = this.things[i]; var A = THINGS[o.what]; gap = o.s - t.s; if (gap < -3) continue; if (gap > 80) break; if (o.gone || !A.stop) continue;
      need = 1.7 + (A.long || A.r);
      if (A.alive) { if (gap < 60) { honk = true; top = Math.min(top, Math.max(0, gap - 13) * 0.6); if (gap < 16 && t.v < 2) { t.wait += STEP; if (t.wait > 4) { t.wait = 0; honk = true; } } } }
      else if (gap < 12 + v * 1.6 && Math.abs(o.x - x) < need) { var left = o.x - need, right = o.x + need; x = left < -w + 0.8 ? right : right > w - 0.8 ? left : Math.abs(left - t.x) < Math.abs(right - t.x) ? left : right; if (gap < 30 && Math.abs(o.x - t.x) < need) top = Math.min(top, 9 + gap * 0.3); }
    }
    // Which way round an island: the short one if it's bold
    for (i = 0; i < this.forks.length; i++) { o = this.forks[i]; gap = o.s - t.s; if (o.to < t.s || gap > 24 + v * 1.6) continue; var way = gap < 0 ? Math.sign(t.x - o.x) || 1 : how.bend > 0.7 || this.whim(t.i, o.s) < 0.4 ? o.short : -o.short, at = clamp(t.s + v * 0.5, o.s + NOSE, o.to - NOSE), edge = o.x + way * (this.island(o, at) + 1.5), far = way * (r.get('w', at) - 1.1); x = way > 0 ? clamp(x, edge, Math.max(edge, far)) : clamp(x, Math.min(edge, far), edge); break; }
    if (honk && !this.told['h' + t.i]) { this.honk(t.i, true); }
    // Boost in one go down a straight, not in dribbles. Real trails have few straights, so there (keen) it's out of bends and up hills too.
    if (t.burn && (t.heat > 0.9 || lim < t.v + 2) || t.boil) t.burn = false; else if (!t.burn && this.time > 1.5 && (t.heat < 0.12 && lim > K.boost + 6 || this.stage.keen && t.heat < 0.5 && lim > t.v + 6)) t.burn = true;
    var held = top < K.top * t.pace - 0.1 && top < lim - 0.1;
    return { steer: this.aim(t, x, look), brake: t.v > (t.burn && !held ? lim : Math.max(top, Math.min(lim, t.v - 0.8))) + 1.2, gas: t.v < top + 0.4 || t.burn && !held, push: !!t.burn && !held && !how.steady && Math.abs(t.slip) < 0.2 };
  };
  // Steering that brings a truck to x, look metres ahead
  P.aim = function (t, x, look) {
    var r = this.road, K = t.kind, gr = GROUNDS[t.ground] || GROUNDS.gravel, v = Math.max(4, t.v), want = clamp((x - t.x) / look - r.get('flow', t.s + v * 0.2) / v, -0.5, 0.5);
    var yaw = r.get('k', t.s + v * 0.22) * v + (want - t.course) * 2.6 - (t.head - t.course) * 0.4, most = Math.min(K.turn, K.grip * gr.grip * DRIVE.hold(r, t.s, t.v, K) * 1.3 / v);
    return clamp(yaw / most, -1, 1);
  };
  // The bend at s, and what a truck makes of it: a number from 0 to 1 that's the same every time
  P.bend = function (s) { return this.road.bends.filter(function (b) { return s > b.from && s < b.to; })[0]; };
  P.whim = function (i, s) { var h = sin(i * 12.9898 + s * 78.233) * 43758.5453; return h - Math.floor(h); };
  P.arrived = function (t) { return this.trucks.filter(function (o) { return o.home && o.home < t.home; }).length; };
  // Trucks from first to last: those home, then those still racing, then those that went down with the road
  P.places = function () { return this.trucks.slice().sort(function (a, b) { return (a.out ? 1 : 0) - (b.out ? 1 : 0) || (a.home || 1e6) - (b.home || 1e6) || b.s - a.s || a.i - b.i; }).map(function (t) { return t.i; }); };

  return { STEP: STEP, TRUCKS: TRUCKS, GROUNDS: GROUNDS, FACES: DRIVE.FACES, THINGS: THINGS, TRAPS: TRAPS, POINTS: POINTS, FALL: FALL, FRONT: FRONT, RIVALS: RIVALS, ROLL: ROLL, Sim: Sim };
})();
