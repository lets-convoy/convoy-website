// Hot Seat's rules. No drawing, no page and no chance in here, so the same driving always gives the same stage.
// Everything happens on the road: `s` is metres along it, `x` is metres right of its middle.
window.HOT_SIM = (function () {
  'use strict';
  var STEP = 1 / 60, G = 9.8;

  // ---------- Tuning ----------

  // cruise and push: metres a second. gas: how hard it pulls. turn: how fast it can swing round. grip: sideways hold.
  // bite: how quickly it goes where it points, so a low one slides more. warm: seconds of pushing until it boils. soft: how well it takes mud, sand and rough ground.
  var TRUCKS = [
    { id: 'rust', name: 'Rust', about: 'Quick to turn, quick to boil', cruise: 24, push: 33, gas: 11, turn: 1.75, grip: 12, bite: 6.5, warm: 8, soft: 0.6 },
    { id: 'slate', name: 'Slate', about: 'Fast in a straight line, wide in a bend', cruise: 25, push: 35, gas: 9, turn: 1.4, grip: 11, bite: 4.5, warm: 10, soft: 0.5 },
    { id: 'ochre', name: 'Ochre', about: 'Slow to start, unbothered by mud', cruise: 24, push: 32, gas: 8, turn: 1.5, grip: 11.5, bite: 5.5, warm: 11, soft: 0.95 },
    { id: 'mist', name: 'Mist', about: 'Quick to turn, quick to boil', cruise: 24, push: 33, gas: 11, turn: 1.75, grip: 12, bite: 6.5, warm: 8, soft: 0.6 },
    { id: 'sage', name: 'Sage', about: 'Fast in a straight line, wide in a bend', cruise: 25, push: 35, gas: 9, turn: 1.4, grip: 11, bite: 4.5, warm: 10, soft: 0.5 }
  ];
  // speed: how much of a truck's speed is left on it (`soft` trucks keep more). grip: of the truck's own. cool: heat lost a second.
  var GROUNDS = {
    gravel: { speed: 1, grip: 1 }, rock: { speed: 1, grip: 1.05 }, mud: { speed: 0.55, grip: 0.7 }, sand: { speed: 0.86, grip: 0.78 },
    snow: { speed: 0.97, grip: 0.68 }, ice: { speed: 1, grip: 0.42 }, water: { speed: 0.6, grip: 0.8, cool: 0.3 }, rough: { speed: 0.5, grip: 0.75 }
  };
  // Things on the road. r: how big. stop: hitting it fast rolls the truck. Otherwise it's knocked over, and costs a little speed.
  var THINGS = { rock: { r: 0.95, stop: true }, log: { r: 0.7, long: 2, stop: true }, elk: { r: 1, stop: true, alive: true }, hay: { r: 0.8 }, cone: { r: 0.4 }, post: { r: 0.3 }, chevron: { r: 0.6 } };
  var HARD = 13;          // faster than this into something solid, and it rolls
  var CLIP = 0.55;        // metres of overlap that only count as a scrape
  var ROLL = 2.4, SAFE = 2; // seconds rolling, and seconds nothing can hurt it after
  var OFF = 5.5, DROP = 2.1;  // metres past the edge before it's lost: into the bushes, and over a drop
  var REST = 1 / 13;      // heat a truck loses each second with the computer in it
  var EASY = 1 / 30;      // and with a driver who isn't pushing
  var TOW = { near: 4, far: 26, cool: 0.05, speed: 1.05 }; // close behind another truck, out of the wind
  var BOIL = 6;           // seconds a boiled engine takes to recover
  var HONK = 75, HOP = 0.6;
  // The computer drives safely and never pushes. On rough stuff it's slower still, which is where it needs you.
  var MATE = { pace: 0.72, bend: 0.5, soft: 0.8 };
  var POINTS = { home: 1000, second: 40, clean: 200, gold: 600, silver: 300, bronze: 100 };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  // Signs on the outside of the tight bends. They can be knocked over, like everything else that isn't rock.
  function signs(road) {
    var list = []; road.bends.forEach(function (b) { if (b.tight > 4 || b.from < road.start + 20 || b.to > road.finish) return; for (var s = b.from + 6; s < b.to - 4; s += b.tight < 3 ? 9 : 14) { var x = -b.way * (road.get('w', s) + 1.1); list.push({ s: s, what: 'chevron', x: x, x0: x, gone: 0, way: b.way, left: b.way < 0 }); } });
    return list;
  }

  // ---------- A stage ----------

  // o: { trucks: 3 to 5, drivers: [the truck each player starts in], road: one built earlier }
  function Sim(stage, o) {
    o = o || {}; var self = this;
    this.stage = stage; this.road = o.road || window.HOT_ROAD.build(stage); this.time = -3; this.over = ''; this.events = []; this.told = {}; this.homes = 0; this.score = 0;
    var n = o.trucks || 3, start = this.road.start;
    this.trucks = []; for (var i = 0; i < n; i++) this.trucks.push({ i: i, kind: TRUCKS[i], s: start - 2 - (i === 0 ? n - 1 : i - 1) * 9, x: i % 2 ? 1.7 : -1.7, y: 0, vy: 0, v: 0, head: 0, course: 0, steer: 0, slip: 0, heat: 0, boil: 0, air: 0, down: 0, safe: 0, home: 0, driver: -1, push: false, brake: false, tow: false, ground: 'gravel', aside: 0, wait: 0, rolls: 0, bump: 0, lost: '', input: { steer: 0, push: false, brake: false } });
    this.things = (stage.things || []).map(function (t, i) { var s = start + t[0]; return { i: i, s: s, what: t[1], x: t[2] * self.road.get('w', s), x0: t[2] * self.road.get('w', s), gone: 0, way: 1 }; }).concat(signs(this.road)).sort(function (a, b) { return a.s - b.s; });
    this.things.forEach(function (t, i) { t.i = i; });
    this.trucks.forEach(function (t) { t.y = self.road.get('y', t.s); });
    this.players = (o.drivers || [0]).map(function (t, p) { self.trucks[t].driver = p; return { truck: t, hop: 0, honk: 0 }; });
  }
  var P = Sim.prototype;
  P.tell = function (type, o) { o = o || {}; o.type = type; this.events.push(o); };

  P.step = function () {
    var self = this, was = this.time; if (this.over) { this.after(); return; }
    this.time += STEP;
    if (Math.ceil(-was) !== Math.ceil(-this.time) || was === -3) { if (this.time <= STEP) this.tell('count', { n: Math.max(0, was === -3 ? 3 : Math.ceil(-this.time)) }); }
    this.players.forEach(function (p) { p.hop = Math.max(0, p.hop - STEP); p.honk = Math.max(0, p.honk - STEP); });
    this.animals();
    this.trucks.forEach(function (t) { if (!t.remote) self.drive(t, t.home || t.driver < 0 ? self.mate(t, MATE) : t.input); });
    this.touch();
    if (this.remote) return; // Someone else's device decides when it's over
    if (this.homes === this.trucks.length) this.end('home');
    else if (this.time > this.stage.limit) this.end('closed');
  };
  // Once it's over, everyone rolls to a stop.
  P.after = function () { var self = this; this.time += STEP; this.trucks.forEach(function (t) { if (!t.remote) self.drive(t, t.home ? self.mate(t, MATE) : { steer: clamp(-t.x * 0.05 - t.head * 2, -1, 1), brake: true }); }); };
  P.end = function (how) {
    if (this.over) return; this.over = how; this.last = how === 'home' ? Math.max.apply(null, this.trucks.map(function (t) { return t.home; })) : 0;
    var r = this.result(); this.score = r.points; this.tell('over', { how: how });
  };
  // What a stage was worth. Every screen that shows a number gets it from here.
  P.result = function () {
    var st = this.stage, t = this.last, medal = this.over !== 'home' ? '' : t <= st.gold ? 'gold' : t <= st.silver ? 'silver' : 'bronze', clean = this.trucks.filter(function (t) { return t.home && !t.rolls; }).length;
    if (!medal) return { medal: '', time: 0, left: 0, clean: clean, points: 0 };
    var left = Math.max(0, Math.floor(st.limit - t));
    // Out of three trucks, however many there are, so a bigger convoy isn't worth more.
    return { medal: medal, time: t, left: left, clean: clean, points: POINTS.home + left * POINTS.second + Math.round(clean * POINTS.clean * 3 / this.trucks.length) + POINTS[medal] };
  };

  P.drive = function (t, input) {
    var r = this.road, K = t.kind, go = this.time >= 0, dt = STEP;
    t.safe = Math.max(0, t.safe - dt); t.bump = Math.max(0, t.bump - dt * 3); t.aside = Math.max(0, t.aside - dt);
    if (t.down > 0) { t.down -= dt; t.v *= 0.97; t.heat = Math.max(0, t.heat - REST * dt); if (t.down <= 0) this.right(t); return; }

    var k = r.get('k', t.s), w = r.get('w', t.s), name = Math.abs(t.x) > w + 0.3 ? 'rough' : r.ground(t.s), gr = GROUNDS[name] || GROUNDS.gravel, grade = r.get('g', t.s);
    if (name !== t.ground) { if (name === 'water' && !t.air) this.tell('splash', { truck: t.i }); t.ground = name; }
    t.push = !!input.push && go && !t.boil && !t.home; t.brake = !!input.brake || !go;
    t.steer += clamp((input.steer || 0) - t.steer, -dt * 6, dt * 6);

    // Heat. Boiling isn't the end, only slow and embarrassing.
    var alone = t.driver < 0 || t.home, tow = this.sheltered(t); t.tow = tow;
    if (t.push) { t.heat += dt / K.warm; if (tow) t.heat -= dt * TOW.cool; } else if (go) t.heat -= dt * ((alone ? REST : EASY) + (tow ? TOW.cool : 0));
    if (gr.cool && !t.air) t.heat -= gr.cool * dt;
    if (t.boil) { t.boil = Math.max(0, t.boil - dt); if (!t.boil) { t.heat = Math.min(t.heat, 0.45); this.tell('cool', { truck: t.i }); } }
    else if (t.heat >= 1) { t.boil = BOIL; t.push = false; this.tell('boil', { truck: t.i }); }
    if (t.heat > 0.78 && !t.warned && t.push) { t.warned = true; this.tell('hot', { truck: t.i }); } if (t.heat < 0.6) t.warned = false;
    t.heat = clamp(t.heat, 0, 1);

    var kept = gr.speed + (1 - gr.speed) * (gr.speed < 0.9 ? K.soft * 0.7 : 0), top = (t.push ? K.push : K.cruise) * kept * (tow ? TOW.speed : 1) * (t.boil ? 0.55 : 1);
    if (t.air <= 0) {
      if (t.brake) t.v -= Math.min(t.v, (go ? 15 : 30) * gr.grip * dt);
      else if (t.v < top) t.v += K.gas * (t.push ? 1.35 : 1) * (1 - Math.pow(t.v / top, 2)) * dt + 0.02 * dt;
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

    // Over a crest faster than the ground falls away, and it flies.
    var h = r.get('y', t.s), down = r.get('g', t.s) * along;
    if (t.air > 0) {
      t.vy -= G * dt; t.y += t.vy * dt; t.air += dt;
      if (t.y <= h) { var hit = clamp((down - t.vy) / 9, 0, 1); if (t.air > 0.3) { this.tell('land', { truck: t.i, hard: hit }); t.bump = hit; } t.y = h; t.vy = down; t.air = 0; }
    } else if (h < t.y + (t.vy - G * dt) * dt - 0.004 && t.v > 12) { t.vy -= G * dt; t.y += t.vy * dt; t.air = dt; }
    else { t.vy = down; t.y = h; }

    // Off the road. A drop comes sooner than the bushes.
    var out = Math.abs(t.x) - r.get('w', t.s), side = r.edge(t.s);
    if (out > (side && side === Math.sign(t.x) ? DROP : OFF)) this.roll(t, side && side === Math.sign(t.x) ? 'drop' : 'bushes');
    if (!this.remote && !t.home && t.s >= r.finish && go) { // Online, only the host says who's home
      t.home = this.time; this.homes++; this.tell('home', { truck: t.i, n: this.homes, time: t.home });
    }
  };
  // It tumbles, the driver swears, and it's back on the road a moment later. Never the end of it.
  P.roll = function (t, why) {
    if (t.down > 0 || t.home) return;
    t.down = ROLL; t.lost = why; t.rolls++; t.air = 0; t.push = false; this.tell('roll', { truck: t.i, why: why });
  };
  P.right = function (t) {
    t.down = 0; t.safe = SAFE; t.x = 0; t.head = t.course = t.steer = t.slip = 0; t.v = 7; t.air = 0; t.vy = 0; t.y = this.road.get('y', t.s);
    // Not back on top of whatever did it
    this.things.forEach(function (o) { if (!o.gone && THINGS[o.what].stop && Math.abs(o.s - t.s) < 9) t.x = o.x > 0 ? Math.min(t.x, o.x - 3) : Math.max(t.x, o.x + 3); });
    this.tell('back', { truck: t.i });
  };
  P.sheltered = function (t) {
    if (t.v < 14 || t.home) return false;
    return this.trucks.some(function (o) { var d = o.s - t.s; return o !== t && d > TOW.near && d < TOW.far && Math.abs(o.x - t.x) < 1.7 && !o.down; });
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
      if (t.down > 0 || t.air > 0.12 || t.remote) return;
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
    // Trucks lean on each other, but never wreck each other. The one behind gives way.
    for (i = 0; i < T.length; i++) for (j = i + 1; j < T.length; j++) {
      var a = T[i], b = T[j]; if (a.down > 0 || b.down > 0 || a.safe > 0 || b.safe > 0 || Math.abs(a.y - b.y) > 1.6) continue;
      var ds = b.s - a.s, dx = b.x - a.x; if (Math.abs(ds) > 4.7 || Math.abs(dx) > 1.95) continue;
      var way = dx === 0 ? (i % 2 ? 1 : -1) : Math.sign(dx), push = (1.95 - Math.abs(dx)) * 6 * STEP;
      if (!a.remote) a.x = clamp(a.x - way * push, -road.get('w', a.s) - 1, road.get('w', a.s) + 1); if (!b.remote) b.x = clamp(b.x + way * push, -road.get('w', b.s) - 1, road.get('w', b.s) + 1);
      var back = ds > 0 ? a : b, front = ds > 0 ? b : a;
      if (Math.abs(ds) > 3 && back.v > front.v && !back.remote) { if (back.v - front.v > 4) { this.tell('knock', { truck: back.i, mate: front.i }); back.bump = 0.4; } back.v += (front.v - back.v) * 0.12; }
    }
  };

  // ---------- What players do ----------

  // True if player p can have truck n: nobody's in it, and it isn't home yet.
  P.free = function (n) { var t = this.trucks[n]; return !!t && t.driver < 0 && !t.home; };
  P.hop = function (p, n) {
    var me = this.players[p]; if (!me || me.hop > 0 || !this.free(n) || this.over) return false;
    var from = this.trucks[me.truck]; if (from.driver === p) { from.driver = -1; from.input = { steer: 0, push: false, brake: false }; }
    var t = this.trucks[n]; t.driver = p; t.input = { steer: 0, push: false, brake: false }; me.truck = n; me.hop = HOP; this.tell('hop', { player: p, truck: n, from: from.i }); return true;
  };
  // A friend dropped out: the computer takes their truck. Or came back: they get whichever needs them.
  P.leave = function (p) { var me = this.players[p], t = this.trucks[me.truck]; if (t.driver === p) { t.driver = -1; t.input = { steer: 0, push: false, brake: false }; } me.away = true; };
  P.enter = function (p) { var me = this.players[p]; me.away = false; me.hop = 0; if (this.trucks[me.truck].driver === p) return; if (this.free(me.truck)) this.trucks[me.truck].driver = p; else { var n = this.needy(p); if (n >= 0) { me.truck = n; this.trucks[n].driver = p; } } };
  // The truck that needs you most: the one furthest behind that isn't yours. A boiled one can't use you.
  P.needy = function (p) {
    var self = this, mine = this.players[p].truck, best = -1, least = Infinity;
    this.trucks.forEach(function (t, i) { if (i === mine || !self.free(i)) return; var c = t.s + (t.boil ? 150 : t.heat * 60); if (c < least) { least = c; best = i; } });
    return best;
  };
  P.honk = function (n, always) {
    var t = this.trucks[n], self = this, p = this.players[t.driver]; if (p && !always) { if (p.honk > 0) return false; p.honk = 0.5; }
    this.tell('honk', { truck: n });
    this.things.forEach(function (o) { if (THINGS[o.what].alive && !o.gone && o.s > t.s - 5 && o.s < t.s + HONK) self.scare(o); });
    this.trucks.forEach(function (o) { if (o !== t && o.driver < 0 && !o.home && o.s > t.s - 3 && o.s < t.s + 45) { o.aside = 3.5; o.side = t.x > o.x ? -1 : t.x < o.x ? 1 : o.x < 0 ? -1 : 1; } });
    return true;
  };

  // ---------- The computer's driving, also used for the test drivers ----------

  // how: { pace: of top speed, bend: of the grip it dares to use, soft: extra care on mud and such, push: may push, cut: uses the whole road }
  P.mate = function (t, how) {
    var r = this.road, K = t.kind, w = r.get('w', t.s), v = Math.max(3, t.v), look = 7 + v * 0.55;
    // Home: carry on past the arch and park in a row
    if (t.home) { var spot = r.finish + 100 - this.order(t) * 9, room = spot - t.s; return { steer: this.aim(t, (t.i % 2 ? 1 : -1) * 1.8, look), brake: t.v > Math.max(0, room) * 0.45 || room < 1, push: false }; }
    var x = (t.i % 2 ? 1 : -1) * Math.min(1.8, w * 0.4), top = (how.push ? K.push : K.cruise) * how.pace, i, o;
    if (how.cut) { var kk = r.get('k', t.s + v * 1.1); x = clamp(kk * 160, -1, 1) * (w - 1.8); }
    if (t.aside > 0) { x = t.side * (w - 1); top *= 0.8; }
    // Slow enough for every bend within braking distance
    for (var d = 0; d < 70; d += 5) {
      var k = Math.abs(r.get('k', t.s + d)), g = GROUNDS[r.ground(t.s + d)] || GROUNDS.gravel, dare = K.grip * g.grip * how.bend;
      var most = k > 0.002 ? Math.sqrt(dare / k) : 99; if (g.speed < 0.7) most = Math.min(most, K.cruise * how.soft); if (how.crest && r.get('g', t.s + d) - r.get('g', t.s + d + 16) > how.crest) most = Math.min(most, 21);
      top = Math.min(top, Math.sqrt(most * most + 2 * 10 * g.grip * Math.max(0, d - 4)));
    }
    // Don't run into whoever is in front
    for (i = 0; i < this.trucks.length; i++) { o = this.trucks[i]; var room2 = o.s - t.s; if (o !== t && room2 > 0 && room2 < 22 && Math.abs(o.x - t.x) < 2.3 && !o.home) { if (how.pass) { x = o.x > 0 ? o.x - 2.9 : o.x + 2.9; } else if (room2 < 14) top = Math.min(top, o.v * 0.97); } }
    var stop = false, honk = false;
    for (i = 0; i < this.things.length; i++) {
      o = this.things[i]; var A = THINGS[o.what], gap = o.s - t.s; if (gap < -3) continue; if (gap > 80) break; if (o.gone || !A.stop) continue;
      var need = 1.7 + (A.long || A.r);
      if (A.alive) { if (gap < 60) { honk = !!how.honk; top = Math.min(top, Math.max(0, gap - 13) * 0.6); if (gap < 16 && t.v < 2) { t.wait += STEP; if (t.wait > 4) { t.wait = 0; honk = true; } } } }
      else if (gap < 12 + v * 1.6 && Math.abs(o.x - x) < need) { var left = o.x - need, right = o.x + need; x = left < -w + 0.8 ? right : right > w - 0.8 ? left : Math.abs(left - t.x) < Math.abs(right - t.x) ? left : right; if (gap < 30 && Math.abs(o.x - t.x) < need) top = Math.min(top, 9 + gap * 0.3); }
    }
    if (honk && !this.told['h' + t.i]) { this.honk(t.i, true); }
    return { steer: this.aim(t, x, look), brake: stop || t.v > top + 1.2, push: !!how.push && t.v < top - 0.5 && t.heat < (how.heat || 0.9) && Math.abs(t.slip) < 0.2 };
  };
  // Steering that brings a truck to x, look metres ahead
  P.aim = function (t, x, look) {
    var r = this.road, K = t.kind, gr = GROUNDS[t.ground] || GROUNDS.gravel, v = Math.max(4, t.v), want = clamp((x - t.x) / look, -0.5, 0.5);
    var yaw = r.get('k', t.s + v * 0.22) * v + (want - t.course) * 2.6 - (t.head - t.course) * 0.4, most = Math.min(K.turn, K.grip * gr.grip * 1.3 / v);
    return clamp(yaw / most, -1, 1);
  };
  P.order = function (t) { return this.trucks.filter(function (o) { return o.home && o.home < t.home; }).length; };
  // Trucks from the front of the convoy to the back
  P.places = function () { return this.trucks.slice().sort(function (a, b) { return (a.home || 1e6) - (b.home || 1e6) || b.s - a.s; }).map(function (t) { return t.i; }); };

  return { STEP: STEP, TRUCKS: TRUCKS, GROUNDS: GROUNDS, THINGS: THINGS, POINTS: POINTS, HOP: HOP, MATE: MATE, ROLL: ROLL, Sim: Sim };
})();
