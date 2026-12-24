// The rules of Trail Crew, with no drawing in them. Any number of trucks share one world, so playing alone and playing
// together run the same code. Money is in whole cents, and every piece moves one at a time from one list to another,
// which is what keeps cargo and money from being lost or doubled.
(function (root) {
  'use strict';
  var MAP = root.CREW_MAP || require('./map.js');
  // Six kinds of cargo: wood and rock from each part of the map. `pay` is in cents, after the camp has worked on it.
  var KINDS = [
    { name: 'pine', wood: true, pay: 400, tough: 1 }, { name: 'rock', pay: 500, tough: 1.15 },
    { name: 'juniper', wood: true, pay: 1400, tough: 2.2 }, { name: 'red rock', pay: 1700, tough: 2.6 },
    { name: 'spruce', wood: true, pay: 4000, tough: 5 }, { name: 'granite', pay: 4800, tough: 6 }
  ];
  // Everything for sale. cost[i] is the price in dollars of going from level i to i + 1, and `is` is what each level gives.
  var UP = {
    bed: { spot: 'garage', name: 'Bigger bed', cost: [30, 100, 240, 550, 1200], is: [6, 10, 16, 24, 36, 50], tell: 'Holds ' },
    tank: { spot: 'garage', name: 'Bigger tank', cost: [40, 100, 220, 420, 850], is: [70, 115, 185, 300, 400, 520], tell: 'Gas ' },
    engine: { spot: 'garage', name: 'Faster engine', cost: [35, 100, 260, 580, 1200], is: [4.2, 5, 5.9, 6.8, 7.7, 8.6], tell: 'Speed ', show: function (v) { return Math.round(v * 10); } },
    tools: { spot: 'garage', name: 'Better tools', cost: [35, 110, 270, 600, 1300], is: [1, 1.7, 3, 5, 8.5, 14], tell: 'Power ', show: function (v) { return Math.round(v * 10); } },
    unload: { spot: 'yard', name: 'Unloading crew', cost: [70, 300], is: [0.22, 0.09, 0.035], says: ['Unloads for you, anywhere in camp', 'Unloads even faster'] },
    pump: { spot: 'pump', name: 'Bigger free pump', cost: [60, 200, 450], is: [70, 110, 170, 260], tell: 'Free gas up to ' },
    drums: { spot: 'pump', name: 'Gas at the landings', cost: [300], is: [0, 1], says: ['Buy gas at all four landings'] },
    splitter: { spot: 'splitter', name: 'Better splitter', cost: [45, 150, 380, 850], is: [0.4, 0.8, 1.5, 3, 6], tell: 'Logs a minute ', show: function (v) { return Math.round(v * 60); } },
    crusher: { spot: 'crusher', name: 'Better crusher', cost: [45, 150, 380, 850], is: [0.4, 0.8, 1.5, 3, 6], tell: 'Rocks a minute ', show: function (v) { return Math.round(v * 60); } },
    stand: { spot: 'stand', name: 'Bigger stand', cost: [50, 160, 420, 900], is: [0.6, 1.2, 2.2, 4.5, 9], tell: 'Sales a minute ', show: function (v) { return Math.round(v * 60); } },
    tents: { spot: 'stand', name: 'More tents', cost: [60, 170, 400, 800, 1400], is: [0, 10, 20, 35, 50, 70], tell: 'Campers pay +', show: function (v) { return v + '%'; } },
    helpers: { spot: 'bunk', name: 'Hire a helper', cost: [140, 400, 900], is: [0, 1, 2, 3], says: ['Hauls what’s left on the trails. You pay for the gas', 'A second helper', 'A third helper'] },
    rigs: { spot: 'bunk', name: 'Better helper trucks', cost: [160, 450, 1000], is: [8, 14, 22, 34], tell: 'Each holds ' }
  };
  var ORDER = ['bed', 'tank', 'engine', 'tools', 'unload', 'pump', 'drums', 'splitter', 'crusher', 'stand', 'tents', 'helpers', 'rigs'];
  var GAS = 8;             // Cents for each unit of gas past the free fill.
  var BLOCK = 1.75, TOUCH = 1.1, REACH = 3.1, NEAR = 3.4, SPOT = 1.6;
  var CREW = 4;            // Most people in one world.
  var YARD = MAP.spots.yard, PUMP = MAP.spots.pump, BAYS = [[-2.9, 10.4], [2.9, 10.4], [2.1, 12.2]], GATE = MAP.nodes[0];

  function zeros() { return [0, 0, 0, 0, 0, 0]; }
  function sum(list) { return list.reduce(function (a, b) { return a + b; }, 0); }
  function away(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

  // How far everywhere is from one place, along open trails. blocked(e, s0, s1) says whether something is in the way.
  function Field(e, s, blocked) {
    var N = MAP.nodes, E = MAP.edges, dist = N.map(function () { return Infinity; }), via = [], done = [], edge = E[e];
    if (!blocked(e, 0, s)) dist[edge.a] = s;
    if (!blocked(e, s, edge.len) && edge.len - s < dist[edge.b]) dist[edge.b] = edge.len - s;
    for (;;) {
      var n = -1;
      dist.forEach(function (d, i) { if (!done[i] && d < Infinity && (n < 0 || d < dist[n])) n = i; });
      if (n < 0) break;
      done[n] = true;
      N[n].ends.forEach(function (id) {
        var o = E[id], to = o.a === n ? o.b : o.a;
        if (dist[n] + o.len < dist[to] && !blocked(id, 0, o.len)) { dist[to] = dist[n] + o.len; via[to] = id; }
      });
    }
    this.e = e; this.s = s; this.dist = dist; this.via = via; this.blocked = blocked;
  }
  // Which way to go from a place: straight there (0), or by the edge's start (-1) or end (1).
  Field.prototype.from = function (e, s) {
    var edge = MAP.edges[e], best = { d: Infinity, way: 0 };
    if (e === this.e && !this.blocked(e, Math.min(s, this.s), Math.max(s, this.s))) best = { d: Math.abs(s - this.s), way: 0 };
    if (this.dist[edge.a] + s < best.d && !this.blocked(e, 0, s)) best = { d: this.dist[edge.a] + s, way: -1 };
    if (this.dist[edge.b] + edge.len - s < best.d && !this.blocked(e, s, edge.len)) best = { d: this.dist[edge.b] + edge.len - s, way: 1 };
    return best;
  };
  // The whole way, as legs of [edge, from, to].
  Field.prototype.path = function (e, s) {
    var legs = [], b = this.from(e, s), edge = MAP.edges[e], n;
    if (b.d === Infinity) return null;
    if (!b.way) return [[e, s, this.s]];
    legs.push([e, s, b.way < 0 ? 0 : edge.len]); n = b.way < 0 ? edge.a : edge.b;
    for (var guard = 0; guard < 99; guard++) {
      edge = MAP.edges[this.e];
      var here = this.via[n];
      if (here === undefined) { legs.push([this.e, n === edge.a && (n !== edge.b) ? 0 : edge.len, this.s]); return legs; }
      edge = MAP.edges[here];
      legs.push([here, edge.a === n ? 0 : edge.len, edge.a === n ? edge.len : 0]); n = edge.a === n ? edge.b : edge.a;
    }
    return null;
  };
  function length(legs) { return legs.reduce(function (n, l) { return n + Math.abs(l[2] - l[1]); }, 0); }
  // Where someone is after going d along some legs.
  function onPath(legs, d) {
    for (var i = 0; i < legs.length; i++) {
      var l = legs[i], n = Math.abs(l[2] - l[1]);
      if (d <= n || i === legs.length - 1) { var way = l[2] < l[1] ? -1 : 1, p = MAP.along(l[0], l[1] + way * Math.min(n, d)); return { x: p.x, y: p.y, dx: p.dx * way, dy: p.dy * way, e: l[0], s: l[1] + way * Math.min(n, d) }; }
      d -= n;
    }
  }

  function World(save) {
    this.events = [];
    if (save) this.load(save); else this.fresh();
  }
  var W = World.prototype;
  W.fresh = function () {
    this.time = 0; this.money = 0; this.seed = 7;
    this.up = {}; ORDER.forEach(function (k) { this.up[k] = 0; }, this);
    this.left = MAP.blocks.map(function (b) { return b.n; }); // Pieces still in each blockage,
    this.work = MAP.blocks.map(function () { return 0; });    // and how far along the next one is.
    this.photos = MAP.photos.map(function () { return 0; });
    this.raw = zeros(); this.ready = zeros();                 // In the yard, and at the stand.
    this.busy = [0, 0, 0];                                    // The splitter, the crusher and the stand.
    this.piles = MAP.landings.map(function (l, i) { return { id: i + 1, x: l.x, y: l.y, n: zeros(), land: 1 }; });
    this.next = 10; this.wind = 40;
    this.trucks = []; this.helpers = [];
    this.count = { made: zeros(), sold: zeros(), earned: 0, spent: 0, gas: 0, tows: 0, trips: 0, given: 0 };
    this.won = false;
    this.changed();
  };
  // Everything that matters, as plain data. `parts` keeps it small for sending.
  var KEEP = ['time', 'money', 'seed', 'up', 'left', 'work', 'photos', 'raw', 'ready', 'busy', 'piles', 'next', 'wind', 'trucks', 'helpers', 'count', 'won'];
  W.save = function () { var o = { v: 1 }; KEEP.forEach(function (k) { o[k] = this[k]; }, this); return JSON.parse(JSON.stringify(o)); };
  W.load = function (o) {
    if (!o || o.v !== 1 || !Array.isArray(o.left) || o.left.length !== MAP.blocks.length || !o.trucks || !o.count || !(o.money >= 0)) throw new Error('Not a Trail Crew save');
    o = JSON.parse(JSON.stringify(o));
    KEEP.forEach(function (k) { this[k] = o[k]; }, this);
    ORDER.forEach(function (k) { this.up[k] = Math.max(0, Math.min(UP[k].cost.length, this.up[k] | 0)); }, this);
    this.changed();
  };
  // Works out what follows from the upgrades, photos and open trails. Call it after any of those change.
  W.changed = function () {
    var up = this.up, has = {}, self = this, s = this.stats = {};
    MAP.photos.forEach(function (p, i) { has[p.id] = !!self.photos[i]; });
    ORDER.forEach(function (k) { s[k] = UP[k].is[up[k]]; });
    s.bed += has.cabin ? 3 : 0; s.use = has.arch ? 0.85 : 1; s.tools *= has.falls ? 1.2 : 1; s.engine *= has.spring ? 1.1 : 1;
    s.free = Math.min(s.tank, s.pump + (has.lake ? 60 : 0));
    s.pay = 1 + s.tents / 100 + (has.elk ? 0.1 : 0) + (has.balance ? 0.1 : 0) + (has.summit ? 0.25 : 0);
    s.haul = [4.6, 5.4, 6.4, 7.4][up.rigs];
    this.on = MAP.edges.map(function () { return []; });
    MAP.blocks.forEach(function (b, i) { if (self.left[i] > 0) self.on[b.e].push(i); });
    this.home = this.field(0, 0);
    this.cleared = this.left.filter(function (n) { return n === 0; }).length;
  };
  W.blocked = function (e, a, b) { return this.on[e].some(function (i) { var s = MAP.blocks[i].s; return s > a && s < b; }); };
  W.field = function (e, s) { return new Field(e, s, this.blocked.bind(this)); };
  // How much gas it takes to get back to the gate from here.
  W.toHome = function (x, y) { if (MAP.inCamp(x, y)) return 0; var n = MAP.nearest(x, y); return n ? this.home.from(n.e, n.s).d * this.stats.use : Infinity; };
  W.open = function (e, s) { return this.home.from(e, s).d < Infinity; };
  W.roll = function () { this.seed = (this.seed * 1103515245 + 12345) % 2147483648; return this.seed / 2147483648; };
  W.tell = function (type, more) { if (this.events.length < 400) this.events.push(Object.assign({ type: type }, more)); };
  W.truck = function (id) { return this.trucks.filter(function (t) { return t.id === id; })[0]; };
  W.pile = function (id) { return this.piles.filter(function (p) { return p.id === id; })[0]; };

  // ---------- Money ----------

  W.earn = function (cents) { this.money += cents; this.count.earned += cents; };
  W.pay = function (cents) { if (cents > this.money) return false; this.money -= cents; this.count.spent += cents; return true; };
  W.price = function (id) { var c = UP[id] && UP[id].cost[this.up[id]]; return c === undefined ? 0 : c * 100; };
  W.worth = function (kind) { return Math.round(KINDS[kind].pay * this.stats.pay); };
  W.buy = function (id) {
    var cost = this.price(id);
    if (!cost || !this.pay(cost)) return false;
    this.up[id]++; this.changed(); this.tell('bought', { id: id });
    return true;
  };

  // ---------- Trucks ----------

  W.join = function (id, name) {
    var t = { id: id, name: name || '', x: (this.trucks.length % 3 - 1) * 2, y: 3 + this.trucks.length % 2 * 3, vx: 0, vy: 0, a: -Math.PI / 2, ix: 0, iy: 0, gas: this.stats.free, cargo: [], clock: 0, still: 0, out: 0, tow: null, to: 0, warp: 1 };
    this.trucks.push(t);
    return t;
  };
  // Whatever someone was carrying stays behind: in the yard if they left from camp, or on the trail.
  W.leave = function (id) {
    var t = this.truck(id);
    if (!t) return;
    this.trucks.splice(this.trucks.indexOf(t), 1);
    if (MAP.inCamp(t.x, t.y)) t.cargo.forEach(function (k) { this.raw[k]++; }, this); else this.spill(t.x, t.y, t.cargo);
    this.trucks.forEach(function (o) { if (o.to === id) o.to = 0; });
  };
  // Puts pieces on the ground, on the pile that's there if there is one.
  W.spill = function (x, y, list) {
    if (!list.length) return;
    var p = this.piles.filter(function (p) { return !p.land && Math.hypot(p.x - x, p.y - y) < 1; })[0];
    if (!p) { p = { id: this.next++, x: x, y: y, n: zeros() }; this.piles.push(p); }
    list.forEach(function (k) { p.n[k]++; });
  };
  function best(n) { for (var k = 5; k >= 0; k--) if (n[k] > 0) return k; return -1; }

  // Moves a truck for one step and returns how far it went. Players' own devices run this too, so there is no lag.
  W.drive = function (t, dt) {
    var can = !t.tow && (t.gas > 0 || MAP.inCamp(t.x, t.y)), push = can ? Math.min(1, Math.hypot(t.ix, t.iy)) : 0, top = this.stats.engine, k = Math.min(1, dt * 7), self = this;
    if (push < 0.08) push = 0;
    var l = Math.hypot(t.ix, t.iy) || 1;
    t.vx += (t.ix / l * push * top - t.vx) * k; t.vy += (t.iy / l * push * top - t.vy) * k;
    if (Math.hypot(t.vx, t.vy) < 0.03) { t.vx = t.vy = 0; return 0; }
    var x = t.x, y = t.y, to = [x + t.vx * dt, y + t.vy * dt], n = MAP.nearest(x, y);
    function wall(p) {
      return MAP.blocks.filter(function (b, i) { return self.left[i] > 0 && Math.abs(b.x - p[0]) < BLOCK && Math.abs(b.y - p[1]) < BLOCK && Math.hypot(b.x - p[0], b.y - p[1]) < BLOCK && Math.hypot(b.x - p[0], b.y - p[1]) < Math.hypot(b.x - x, b.y - y); })[0];
    }
    to = MAP.keep(to[0], to[1]);
    if (wall(to)) to = [x, y];
    t.x = to[0]; t.y = to[1];
    var gone = Math.hypot(t.x - x, t.y - y);
    t.vx = (t.x - x) / dt; t.vy = (t.y - y) / dt;
    // Face the way it's being steered, or along the trail while sliding against its edge.
    if (push) {
      var want = gone > 0.3 * top * dt ? Math.atan2(t.vy, t.vx) : Math.atan2(t.iy, t.ix), turn = Math.atan2(Math.sin(want - t.a), Math.cos(want - t.a));
      t.a += turn * Math.min(1, dt * 11);
    }
    return gone;
  };
  W.burn = function (t, gone) {
    if (!gone || MAP.inCamp(t.x, t.y)) return;
    var use = Math.min(t.gas, gone * this.stats.use);
    t.gas -= use; this.count.gas += use;
    if (t.gas < 1e-9) { t.gas = 0; t.out = 1; this.tell('out', { who: t.id }); }
  };
  // A truck driven on another device says where it is. Impossible moves are turned down.
  W.report = function (id, m) {
    var t = this.truck(id), x = +m.x, y = +m.y;
    if (!t || t.tow || m.w !== t.warp || !isFinite(x) || !isFinite(y) || !isFinite(+m.a)) return;
    var gone = Math.hypot(x - t.x, y - t.y), k = MAP.keep(x, y), self = this;
    var wrong = gone > this.stats.engine * Math.max(0.3, this.time - (t.told || 0)) * 1.6 + 0.6 || Math.hypot(k[0] - x, k[1] - y) > 0.3 || t.gas <= 0 && gone > 0.4 && !MAP.inCamp(x, y)
      || MAP.blocks.some(function (b, i) { return self.left[i] > 0 && Math.hypot(b.x - x, b.y - y) < BLOCK - 0.4; });
    if (wrong) { t.warp++; return; }
    t.told = this.time; t.vx = (x - t.x) * 20; t.vy = (y - t.y) * 20; t.x = x; t.y = y; t.a = +m.a; t.moved = m.m ? 1 : 0;
    this.burn(t, gone);
  };

  W.atSpot = function (t) {
    if (!MAP.inCamp(t.x, t.y)) return '';
    for (var k in MAP.spots) if (Math.hypot(MAP.spots[k][0] - t.x, MAP.spots[k][1] - t.y) < SPOT) return k;
    return '';
  };
  W.atLanding = function (t) { for (var i = 0; i < MAP.landings.length; i++) if (away(MAP.landings[i], t) < 3) return this.pile(i + 1); return null; };
  // Who this truck could hand its load, or its gas, to: the closest truck or helper with room.
  W.partner = function (t) {
    var found = null, self = this;
    if (t.tow || MAP.inCamp(t.x, t.y)) return null;
    this.trucks.concat(this.helpers).forEach(function (o) {
      if (o === t || o.tow || MAP.inCamp(o.x, o.y) || away(o, t) > NEAR) return;
      var out = o.gas === 0, room = o.cargo.length < self.room(o);
      if (out ? t.gas > 2 : room && t.cargo.length) { if (!found || out && !found.out || away(o, t) < away(found.o, t)) found = { o: o, out: out }; }
    });
    return found;
  };
  W.room = function (o) { return o.helper ? this.stats.rigs : this.stats.bed; };

  // What a player can ask for. Everything goes through here, whichever device it came from.
  W.act = function (id, what, arg) {
    var t = this.truck(id), p;
    if (!t) return false;
    if (what === 'buy') return UP[arg] && this.atSpot(t) === UP[arg].spot ? this.buy(arg) : false;
    if (t.tow) return false;
    if (what === 'tow') { if (MAP.inCamp(t.x, t.y)) return false; this.towHome(t); return true; }
    if (what === 'give') { p = this.partner(t); if (!p || p.out) return false; t.to = p.o.id; return true; }
    if (what === 'gas') {
      p = this.partner(t); if (!p || !p.out) return false;
      var give = Math.min(t.gas / 2, this.stats.tank - p.o.gas);
      t.gas -= give; p.o.gas += give; p.o.out = 0; this.tell('gas', { x: p.o.x, y: p.o.y, n: Math.round(give) });
      return true;
    }
    if (what === 'drop' || what === 'take') { if (!this.atLanding(t)) return false; t.to = what; return true; }
    if (what === 'stop') { t.to = 0; return true; }
    return false;
  };

  // A tow costs half the load, which stays on the trail to be picked up another time.
  W.towHome = function (t) {
    var n = MAP.nearest(t.x, t.y), legs = this.home.path(n.e, n.s);
    var leave = t.cargo.splice(0, Math.ceil(t.cargo.length / 2));
    this.spill(t.x, t.y, leave);
    t.tow = { legs: legs || [[0, 1, 0]], d: 0 }; t.warp++; t.vx = t.vy = 0; t.to = 0; this.count.tows++;
    this.tell('tow', { who: t.id, n: leave.length });
  };

  W.tick = function (t, dt) {
    var self = this, s = this.stats, i;
    if (t.tow) {
      var far = length(t.tow.legs);
      t.tow.d += dt * Math.max(9, far / 9);
      if (t.tow.d >= far) { t.tow = null; t.out = 0; t.x = PUMP[0]; t.y = PUMP[1]; t.a = -Math.PI / 2; t.warp++; t.gas = Math.max(t.gas, 1); this.tell('towed', { who: t.id }); }
      else { var p = onPath(t.tow.legs, t.tow.d); t.x = p.x; t.y = p.y; t.a = Math.atan2(p.dy, p.dx); }
      return;
    }
    if (!t.remote) this.burn(t, this.drive(t, dt));
    var speed = Math.hypot(t.vx, t.vy), camp = MAP.inCamp(t.x, t.y);
    if (t.remote) { t.vx *= 0.9; t.vy *= 0.9; }
    t.still = speed < 0.5 ? t.still + dt : 0;
    if (camp && t.out) t.out = 0;
    t.clock -= dt;

    // Breaking whatever is in the way.
    t.hit = -1;
    if (!camp) MAP.blocks.forEach(function (b, i) {
      if (self.left[i] < 1 || t.hit >= 0 || Math.abs(b.x - t.x) > 3 || Math.hypot(b.x - t.x, b.y - t.y) > BLOCK + TOUCH) return;
      t.hit = i; self.work[i] += dt * s.tools / KINDS[b.kind].tough;
      while (self.work[i] >= 1 && self.left[i] > 0) {
        self.work[i] -= 1; self.left[i]--; self.count.made[b.kind]++; self.spill(b.x, b.y, [b.kind]); self.tell('chip', { x: b.x, y: b.y, kind: b.kind });
      }
      if (!self.left[i]) {
        self.work[i] = 0; self.changed(); self.tell('open', { x: b.x, y: b.y, i: i });
        if (self.cleared === MAP.blocks.length && !self.won) { self.won = true; self.tell('won'); }
      }
    });

    // Pictures.
    MAP.photos.forEach(function (p, i) {
      if (self.photos[i] || Math.hypot(p.x - t.x, p.y - t.y) > 1.6) return;
      self.photos[i] = 1; self.earn(p.pay * 100); self.changed(); self.tell('photo', { i: i, who: t.id });
    });

    if (t.clock > 0) return;
    // Handing pieces over, one at a time.
    if (t.to) {
      var land = this.atLanding(t), o = t.to;
      if (o === 'drop' && land && t.cargo.length) { land.n[t.cargo.pop()]++; t.clock = 0.07; this.tell('move', { x: t.x, y: t.y, u: land.x, v: land.y }); return; }
      if (o === 'take' && land && t.cargo.length < s.bed && best(land.n) >= 0) { i = best(land.n); land.n[i]--; t.cargo.push(i); t.clock = 0.07; this.tell('move', { x: land.x, y: land.y, u: t.x, v: t.y, kind: i }); return; }
      if (typeof o === 'number') {
        var to = this.trucks.concat(this.helpers).filter(function (h) { return h.id === o; })[0];
        if (to && t.cargo.length && !to.tow && away(t, to) < NEAR + 0.6 && to.cargo.length < this.room(to)) {
          i = t.cargo.pop(); to.cargo.push(i); this.count.given++; t.clock = 0.09; if (to.helper) to.hold = 1;
          this.tell('move', { x: t.x, y: t.y, u: to.x, v: to.y, kind: i }); return;
        }
      }
      t.to = 0;
    }
    var spot = camp && this.atSpot(t);
    // Unloading: parked in the yard, or anywhere in camp once there's a crew to do it.
    if (t.cargo.length && camp && (spot === 'yard' || this.up.unload)) {
      i = t.cargo.pop(); this.raw[i]++; t.clock = s.unload; this.tell('unload', { x: t.x, y: t.y, kind: i });
      if (!t.cargo.length) this.count.trips++;
      return;
    }
    // Picking up what's loose on the trail.
    if (t.cargo.length < s.bed && !camp) {
      var p2 = this.piles.filter(function (p) { return !p.land && away(p, t) < REACH; })[0];
      if (p2) {
        i = best(p2.n); p2.n[i]--; t.cargo.push(i); t.clock = 0.09;
        if (!sum(p2.n)) this.piles.splice(this.piles.indexOf(p2), 1);
        this.tell('move', { x: p2.x, y: p2.y, u: t.x, v: t.y, kind: i });
        if (t.cargo.length === s.bed) this.tell('full', { who: t.id });
      }
    }
  };
  // Gas. The first part of the tank is free, so nobody is ever stuck at camp.
  W.fill = function (t, dt) {
    if (t.tow || t.gas >= this.stats.tank) return;
    var spot = this.atSpot(t), land = !spot && this.stats.drums && t.still > 0.3 && this.atLanding(t);
    if (spot !== 'pump' && !land) return;
    var add = Math.min(this.stats.tank - t.gas, dt * Math.max(45, this.stats.tank / 4)), free = land ? 0 : Math.max(0, Math.min(add, this.stats.free - t.gas));
    t.owe = t.owe || 0;
    var paid = add - free;
    if (paid > 0) {
      // Whole cents only: what's left over is owed on the next drop.
      var cents = Math.floor(t.owe + paid * GAS);
      if (cents > this.money) paid = 0; else { this.pay(cents); t.owe = t.owe + paid * GAS - cents; }
    }
    if (free + paid > 0) { t.gas += free + paid; t.out = 0; t.filling = 1; }
  };

  // ---------- Helpers ----------

  W.crew = function (dt) {
    var self = this, s = this.stats;
    while (this.helpers.length < s.helpers) { var n = this.helpers.length; this.helpers.push({ id: 101 + n, helper: 1, x: BAYS[n][0], y: BAYS[n][1], a: -Math.PI / 2, cargo: [], is: 'camp', wait: 2 + n * 2, legs: null, d: 0, goal: 0, hold: 0, clock: 0 }); }
    this.helpers.forEach(function (h, n) {
      h.clock -= dt; h.moving = 0;
      function go(x, y) {
        var d = Math.hypot(x - h.x, y - h.y), step = dt * s.haul;
        if (d <= step) { h.x = x; h.y = y; return true; }
        h.x += (x - h.x) / d * step; h.y += (y - h.y) / d * step; h.a = Math.atan2(y - h.y, x - h.x); h.moving = 1;
        return false;
      }
      function roll(way) {
        h.d = Math.max(0, Math.min(length(h.legs), h.d + way * dt * s.haul));
        var p = onPath(h.legs, h.d); h.x = p.x - p.dy * way * 0.55; h.y = p.y + p.dx * way * 0.55; h.a = Math.atan2(p.dy * way, p.dx * way); h.moving = 1;
      }
      if (h.is === 'camp') {
        if (!go(BAYS[n][0], BAYS[n][1])) return;
        h.a = -Math.PI / 2; h.wait -= dt;
        if (h.wait > 0) return;
        h.wait = 1.5;
        var job = self.job(h);
        if (!job) { h.why = self.short ? 'gas' : ''; return; }
        h.why = ''; self.pay(job.cost); self.tell('hired', { x: h.x, y: h.y, cents: job.cost });
        h.goal = job.p.id; h.legs = job.legs; h.d = 0; h.is = 'leave';
      } else if (h.is === 'leave') { if (go(GATE.x, GATE.y)) h.is = 'out'; }
      else if (h.is === 'out') {
        if (h.hold > 0) { h.hold -= dt; return; }
        // A player filled it up on the way, or somebody else got there first.
        if (h.cargo.length >= s.rigs || !self.pile(h.goal)) { h.is = 'back'; return; }
        roll(1);
        if (h.d >= length(h.legs)) h.is = 'load';
      } else if (h.is === 'load') {
        if (h.clock > 0) return;
        var p = self.pile(h.goal), k = p ? best(p.n) : -1;
        if (k < 0 || h.cargo.length >= s.rigs) { h.is = 'back'; return; }
        p.n[k]--; h.cargo.push(k); h.clock = 0.14; self.tell('move', { x: p.x, y: p.y, u: h.x, v: h.y, kind: k });
        if (!p.land && !sum(p.n)) self.piles.splice(self.piles.indexOf(p), 1);
      } else if (h.is === 'back') {
        if (h.hold > 0) { h.hold -= dt; return; }
        roll(-1);
        // Anything loose on the way home is worth stopping for.
        if (h.cargo.length < s.rigs && h.clock <= 0) {
          var q = self.piles.filter(function (p) { return away(p, h) < REACH; })[0], kk = q ? best(q.n) : -1;
          if (kk >= 0) { q.n[kk]--; h.cargo.push(kk); h.clock = 0.1; h.hold = 0.12; self.tell('move', { x: q.x, y: q.y, u: h.x, v: h.y, kind: kk }); if (!q.land && !sum(q.n)) self.piles.splice(self.piles.indexOf(q), 1); }
        }
        if (h.d <= 0) h.is = 'yard';
      } else if (h.is === 'yard') {
        if (!go(YARD[0], YARD[1]) || h.clock > 0) return;
        if (h.cargo.length) { var c = h.cargo.pop(); self.raw[c]++; h.clock = 0.1; self.tell('unload', { x: h.x, y: h.y, kind: c }); }
        else { h.is = 'camp'; h.wait = 1; h.goal = 0; h.legs = null; }
      }
    });
  };
  // The load that pays best for the drive. Helpers never take one that costs more in gas than it brings in.
  W.job = function (h) {
    var self = this, s = this.stats, found = null, taken = {};
    this.short = false;
    this.helpers.forEach(function (o) { if (o !== h && o.goal) taken[o.goal] = (taken[o.goal] || 0) + s.rigs; });
    this.piles.forEach(function (p) {
      var n = p.n.slice(), left = s.rigs, value = 0, skip = taken[p.id] || 0, count = 0;
      for (var k = 5; k >= 0; k--) { var cut = Math.min(skip, n[k]); n[k] -= cut; skip -= cut; var got = Math.min(left, n[k]); left -= got; count += got; value += got * self.worth(k); }
      if (!count) return;
      var at = MAP.nearest(p.x, p.y), f = self.home.from(at.e, at.s);
      if (f.d === Infinity) return;
      var cost = Math.ceil(f.d * 2 * s.use * GAS), score = (value - cost) / (f.d * 2 + 30);
      if (value < cost * 1.25) return;
      if (cost > self.money) { self.short = true; return; }
      if (!found || score > found.score) found = { p: p, at: at, cost: cost, score: score };
    });
    if (found) { this.short = false; found.legs = this.home.path(found.at.e, found.at.s).reverse().map(function (l) { return [l[0], l[2], l[1]]; }); }
    return found;
  };

  // ---------- Camp ----------

  W.camp = function (dt) {
    var self = this, s = this.stats, spots = this.trucks.map(function (t) { return self.atSpot(t); });
    [['splitter', 0], ['crusher', 1]].forEach(function (m, i) {
      var k = [0, 2, 4].map(function (g) { return g + m[1]; }).filter(function (k) { return self.raw[k] > 0; })[0];
      if (k === undefined) { self.busy[i] = 0; return; }
      // Parking beside a machine lends it a hand.
      self.busy[i] += dt * s[m[0]] * (spots.indexOf(m[0]) >= 0 ? 2 : 1);
      while (self.busy[i] >= 1 && self.raw[k] > 0) { self.busy[i]--; self.raw[k]--; self.ready[k]++; self.tell('made', { kind: k }); }
    });
    var sell = best(this.ready);
    if (sell < 0) { this.busy[2] = 0; return; }
    this.busy[2] += dt * s.stand * (spots.indexOf('stand') >= 0 ? 2 : 1);
    while (this.busy[2] >= 1 && (sell = best(this.ready)) >= 0) { this.busy[2]--; this.ready[sell]--; this.count.sold[sell]++; var c = this.worth(sell); this.earn(c); this.tell('sold', { kind: sell, cents: c }); }
  };
  // Wind drops a few branches and stones on open trails, so there is always something to haul and money to be made.
  W.blow = function (dt) {
    this.wind -= dt;
    if (this.wind > 0) return;
    this.wind = 20 / Math.max(1, Math.min(CREW, this.trucks.length));
    var self = this, reach = (this.stats.free - 10) / 2, near = 0, out = 0;
    var spots = MAP.falls.filter(function (f) { return self.open(f.e, f.s) && !self.piles.some(function (p) { return Math.hypot(p.x - f.x, p.y - f.y) < 1; }); });
    function close(f) { return self.toHome(f.x, f.y) < reach; }
    this.piles.forEach(function (p) { if (p.wind) { out++; if (close(p)) near++; } });
    // Some always land within reach of the free fill, and a bigger crew gets more.
    if (near < 3 + this.trucks.length) spots = spots.filter(close); else if (out >= 7 + this.trucks.length) return;
    if (!spots.length) return;
    var f = spots[Math.floor(this.roll() * spots.length)], n = 3 + Math.floor(this.roll() * 3), list = [];
    while (n--) { var k = f.grade * 2 + (this.roll() < 0.6 ? 0 : 1); list.push(k); this.count.made[k]++; }
    this.spill(f.x, f.y, list); this.piles[this.piles.length - 1].wind = 1;
    this.tell('wind', { x: f.x, y: f.y });
  };

  W.step = function (dt) {
    this.time += dt;
    this.trucks.forEach(function (t) { t.filling = 0; this.tick(t, dt); this.fill(t, dt); }, this);
    this.crew(dt); this.camp(dt); this.blow(dt);
  };

  // Where every piece is, for the tests. For each kind, this adds up to what has been broken or blown down.
  W.tally = function () {
    var n = zeros(), self = this;
    n.forEach(function (_, k) {
      n[k] = self.raw[k] + self.ready[k] + self.count.sold[k];
      self.piles.forEach(function (p) { n[k] += p.n[k]; });
      self.trucks.concat(self.helpers).forEach(function (t) { t.cargo.forEach(function (c) { if (c === k) n[k]++; }); });
    });
    return n;
  };

  root.CREW_SIM = { World: World, KINDS: KINDS, UP: UP, ORDER: ORDER, GAS: GAS, CREW: CREW, BLOCK: BLOCK, SPOT: SPOT, length: length, onPath: onPath, sum: sum, best: best };
  if (typeof module !== 'undefined') module.exports = root.CREW_SIM;
})(typeof window === 'undefined' ? globalThis : window);
