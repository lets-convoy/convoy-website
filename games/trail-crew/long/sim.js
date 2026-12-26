// The rules of Trail Crew, with no drawing in them. Any number of trucks share one world, so playing alone and playing
// together run the same code. Money is in whole cents, and every piece moves one at a time from one list to another,
// which is what keeps cargo and money from being lost or doubled.
(function (root) {
  'use strict';
  var MAP = root.CREW_MAP || require('./map.js');
  // Eight kinds of cargo: wood and rock from each map. `pay` is in cents, after the camp has worked on it, and `tough` is
  // how much work each piece takes to break off.
  var KINDS = [
    { name: 'pine', wood: true, pay: 400, tough: 27 }, { name: 'rock', pay: 500, tough: 32 },
    { name: 'juniper', wood: true, pay: 1800, tough: 80 }, { name: 'red rock', pay: 2200, tough: 92 },
    { name: 'spruce', wood: true, pay: 7500, tough: 340 }, { name: 'granite', pay: 9000, tough: 390 },
    { name: 'old cedar', wood: true, pay: 30000, tough: 1100 }, { name: 'ironstone', pay: 36000, tough: 1300 }
  ];
  // Everything for sale. Prices multiply by `grow` each level, while what you get multiplies by less, so it takes every
  // upgrade working together to keep up. `is` is what each level gives, and cost[i] is the price of going from i to i + 1.
  var PRICE = 0.3; // Turns every price up or down together, to set how long a game is.
  var EARLY = [3, 2.2, 1.6, 1.25]; // The first levels cost extra, so a load early on buys one thing and not a handful.
  function costs(base, grow, levels) { return Array.apply(null, Array(levels)).map(function (_, i) { var c = base * PRICE * Math.pow(grow, i) * (EARLY[i] || 1), p = Math.pow(10, Math.max(0, Math.floor(Math.log10(c)) - 1)); return Math.round(c / p) * p; }); }
  function up(spot, name, base, grow, is, more) {
    return Object.assign({ spot: spot, name: name, cost: costs(base, grow, is.length - 1), is: is, start: base, grow: grow }, more);
  }
  function tens(v) { return Math.round(v * 10); }
  function minute(v) { return Math.round(v * 60); }
  var UP = {
    bed: up('garage', 'Bigger bed', 25, 2.7, [4, 6, 9, 13, 19, 27, 38, 54, 76, 105], { tell: 'Holds ' }),
    tank: up('garage', 'Bigger tank', 22, 2.3, [48, 72, 108, 160, 230, 300, 380, 470, 580], { tell: 'Gas ' }),
    engine: up('garage', 'Faster engine', 30, 3, [3.6, 4.1, 4.7, 5.4, 6.2, 7, 7.9, 8.8], { tell: 'Speed ', show: tens }),
    tools: up('shop', 'Better tools', 20, 2.45, [1, 1.6, 2.5, 4, 6.4, 10, 16, 25, 40, 62, 95], { tell: 'Power ', show: tens }),
    ram: up('shop', 'Breaker arm', 160, 3.1, [0, 2, 3.6, 6, 9, 13, 18], { says: ['Breaks what’s beside you by itself. Your swings still count', 'A faster arm', 'Faster again', 'Faster again', 'Faster again', 'Faster again'] }),
    grab: up('yard', 'Loading arm', 90, 4, [0, 2.5, 6, 14, 30], { says: ['Picks up loose pieces by itself', 'Loads faster', 'Loads much faster', 'Loads in a blink'] }),
    unload: up('yard', 'Unloading crew', 60, 5, [0, 4, 11, 30, 80], { says: ['Unloads for you, anywhere in camp', 'Unloads faster', 'Unloads much faster', 'Unloads in a blink'] }),
    pump: up('pump', 'Bigger free pump', 45, 3.4, [48, 66, 90, 130, 190, 280, 400], { tell: 'Free gas up to ' }),
    drums: up('pump', 'Gas at the landings', 400, 1, [0, 1], { says: ['Buy gas at every landing'] }),
    splitter: up('splitter', 'Better splitter', 35, 2.9, [0.05, 0.12, 0.25, 0.5, 1, 2, 4, 8, 15], { goods: 'Firewood', tell: 'Logs a minute ', show: minute }),
    crusher: up('crusher', 'Better crusher', 35, 2.9, [0.05, 0.12, 0.25, 0.5, 1, 2, 4, 8, 15], { goods: 'Gravel', tell: 'Rocks a minute ', show: minute }),
    stand: up('stand', 'Bigger stand', 40, 2.9, [0.07, 0.16, 0.34, 0.7, 1.5, 3, 6, 12, 24], { tell: 'Sales a minute ', show: minute }),
    tents: up('stand', 'More tents', 55, 3, [0, 12, 26, 42, 60, 85, 115, 150, 200], { tell: 'Campers pay +', show: function (v) { return v + '%'; } }),
    helpers: up('bunk', 'Hire helpers', 50, 2.25, [0, 1, 2, 4, 7, 10, 14, 19, 25, 32, 40], { tell: 'Helpers ' }),
    rigs: up('bunk', 'Bigger helper trucks', 70, 2.75, [4, 6, 9, 14, 21, 32, 48, 70, 100], { tell: 'Each holds ' }),
    pace: up('bunk', 'Faster helpers', 75, 2.9, [3, 3.8, 4.8, 6, 7.4, 9, 11, 13], { tell: 'Helper speed ', show: tens }),
    skill: up('bunk', 'Train helpers', 240, 2.75, [0, 3, 9, 25, 65, 160, 380, 850], { says: ['Helpers break things up too, and leave the last piece to you', 'They hit harder', 'Harder again', 'Harder again', 'Harder again', 'Harder again', 'Harder again'] })
  };
  // What The Summit is for. A truck with the horn brings down any blockage it's parked at, in the seconds given here.
  UP.god = up('garage', 'Summit horn', 1, 1, [0, 1.5, 0.6, 0.1], { says: ['Any blockage you drive up to comes down in seconds. Faster trucks, no gas used', 'They come down faster', 'They come down the moment you arrive'] });
  UP.god.cost = [250000, 600000, 1200000];
  // More of the same for The Great Divide, so there's always something to put the money into. No campsite is needed for
  // these. `top` is where each one stops before then.
  var LATE = {
    bed: [140, 190, 260], tank: [700, 850], engine: [9.8, 11], tools: [140, 210, 320], ram: [28, 42, 60], splitter: [15, 15], crusher: [15, 15],
    tents: [260, 330, 400], helpers: [48, 56, 64], rigs: [140, 200, 280], pace: [15, 17], skill: [1600, 3000, 5500]
  };
  var SAYS = { ram: ['Faster than before', 'Faster again', 'As fast as they come'], skill: ['Blasting charges: helpers take the last piece and open trails themselves', 'They hit harder', 'As strong as they come'] };
  // By then the camp keeps up with anything a crew can bring in, so its machines stop getting faster. The splitter's and
  // crusher's late levels raise what their goods sell for instead, by this many percent. The stand has none.
  var FINER = [15, 30];
  // The arm and the tools have to come well before the Summit horn, which outdoes them, so their late levels cost less.
  var SOONER = { ram: [18000, 40000, 90000], tools: [35000, 70000, 140000] };
  // What the stand's two late levels cost before they were taken out. Saves that bought them get the money back.
  var REFUND = [60000, 170000];
  Object.keys(UP).forEach(function (k) {
    var u = UP[k]; u.top = u.is.length - 1;
    if (!LATE[k]) return;
    u.is = u.is.concat(LATE[k]); u.cost = costs(u.start, u.grow, u.is.length - 1);
    if (SOONER[k]) u.cost = u.cost.slice(0, u.top).concat(SOONER[k]);
    if (k === 'splitter' || k === 'crusher') u.more = u.is.map(function (_, i) { return i > u.top ? FINER[i - u.top - 1] : 0; });
    if (u.says) u.says = u.says.slice(0, u.top).concat(SAYS[k]); // says[i] is what going from i to i + 1 does.
  });
  var HIRED = { helpers: 1, rigs: 1, pace: 1, skill: 1 }, HIRE = 4; // Everything about the helpers, and what New Game+ asks for it.
  var BLAST = 1600; // Helpers trained this far finish a blockage off.

  var ORDER = ['bed', 'tank', 'engine', 'tools', 'ram', 'unload', 'grab', 'pump', 'drums', 'splitter', 'crusher', 'stand', 'tents', 'helpers', 'rigs', 'pace', 'skill', 'god'];
  // Working by hand. Swings can't come faster than `rest`. One that lands between `from` and `to` seconds after the last is a
  // clean hit, worth more, and each in a row adds to that. So a steady rhythm beats hammering the button.
  var BEAT = { rest: 0.26, from: 0.55, to: 0.88, clean: 2.5, each: 0.1, most: 10 };
  var CROWD = [1, 2.5, 3, 3.5]; // More trucks make everything tougher, so a crew's game lasts as long as one person's.
  // New Game+ has a tank for each map, only just big enough to get from one place with gas to the next campsite.
  var RANGE = [110, 150, 184, 216];
  var GAS = 8;             // Cents for each unit of gas past the free fill.
  var BLOCK = 1.75, TOUCH = 1.1, REACH = 3.1, NEAR = 3.4, SPOT = 1.6;
  var CREW = 4;            // Most people in one world.
  var YARD = MAP.spots.yard, PUMP = MAP.spots.pump, GATE = MAP.nodes[0]; // The same on every map.
  function bay(n) { var c = n % 8, side = c % 2 ? 1 : -1; return [side * (3 + (c >> 1) * 1.6), 15 + Math.floor(n / 8) * 1.7]; }

  function zeros() { return KINDS.map(function () { return 0; }); }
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
  // Campsites, and what each can have built on it: from which level of an upgrade. Everything else is built at home.
  var CAMPS = {
    elk: { helpers: 0, rigs: 0 }, cabin: { grab: 0, unload: 0 }, arch: { ram: 0 }, balance: { pace: 0, skill: 0 },
    lake: { tents: 0, pump: 3 }, spring: { drums: 0, splitter: 6, crusher: 6, stand: 6 }, falls: { tools: 7 }, summit: { god: 0, bed: 7 }
  };
  // Each campsite has three levels, one for each level of its game played. A level lets another third be built.
  var LEVELS = 3;

  var W = World.prototype;
  // The campsite where the next level of this gets built, if it isn't built at home.
  W.campFor = function (key) { for (var id in CAMPS) if (CAMPS[id][key] !== undefined && this.up[key] >= CAMPS[id][key] && this.up[key] < UP[key].top) return id; return null; };
  // How far this campsite's levels let an upgrade go.
  W.cap = function (id, key, stars) { var from = CAMPS[id][key], most = UP[key].top; if (stars === undefined) stars = this.found[id] || 0; return stars ? from + Math.ceil((most - from) * stars / LEVELS) : 0; };
  // The campsite level needed before the next of this can be built, or 0 if nothing is in the way.
  W.needs = function (key) {
    var id = this.campFor(key);
    if (!id || this.up[key] < this.cap(id, key)) return 0;
    for (var n = 1; n < LEVELS && this.cap(id, key, n) <= this.up[key]; n++);
    return n;
  };
  // The campsite a truck is parked at, if any.
  W.atCamp = function (t) { var p = MAP.photos.filter(function (p) { return Math.hypot(p.x - t.x, p.y - t.y) <= 2.2; })[0]; return p ? p.id : ''; };
  // Whether this truck can pay for that here. A campsite on a map you've moved on from is looked after from home.
  W.sells = function (t, key) {
    var u = UP[key], id = this.campFor(key);
    if (!Object.prototype.hasOwnProperty.call(UP, key)) return false;
    if (!id) return this.atSpot(t) === u.spot;
    if (!this.found[id] || this.needs(key)) return false;
    return MAP.campMap[id] === this.map ? this.atCamp(t) === id : this.atSpot(t) === u.spot;
  };
  // Whether a level of this campsite's game can be played from where the truck is.
  W.canPlay = function (t, id) {
    if (!Object.prototype.hasOwnProperty.call(CAMPS, id) || (this.found[id] || 0) >= LEVELS) return false;
    return this.atCamp(t) === id || !!this.found[id] && MAP.campMap[id] !== this.map && MAP.inCamp(t.x, t.y);
  };
  // A level has been played. The first one opens the campsite.
  W.unlock = function (t, id) {
    var self = this;
    if (!this.canPlay(t, id)) return false;
    if (this.found[id]) { this.found[id]++; this.changed(); this.tell('stars', { camp: id, n: this.found[id], who: t.id }); }
    else MAP.photos.forEach(function (p, i) { if (p.id === id) { self.photos[i] = 1; self.found[id] = 1; self.earn(p.pay * 100); self.changed(); self.tell('photo', { i: i, who: t.id }); } });
    this.progress();
    return true;
  };
  W.fresh = function () {
    this.time = 0; this.money = 0; this.seed = 7;
    this.map = 0; this.reached = 0; this.stash = []; this.found = {}; MAP.use(0); this.stage();
    this.up = {}; ORDER.forEach(function (k) { this.up[k] = 0; }, this);
    this.raw = zeros(); this.ready = zeros();                 // In the yard, and at the stand.
    this.busy = [0, 0, 0];                                    // The splitter, the crusher and the stand.
    this.next = 10; this.wind = 40;
    this.trucks = []; this.helpers = [];
    this.count = { made: zeros(), sold: zeros(), earned: 0, spent: 0, gas: 0, tows: 0, trips: 0, given: 0 };
    this.won = false; this.plus = false;
    this.changed();
  };
  // New Game+, for someone who has finished: the trails blocked again, with nearly everything already yours. Every upgrade
  // is at its top and every campsite and map is open, except the helpers: they're hired from nothing, at HIRE times the price.
  // The Summit horn starts at its first level. The other two can be bought.
  W.newPlus = function () {
    this.fresh(); this.plus = true;
    ORDER.forEach(function (k) { this.up[k] = HIRED[k] ? 0 : k === 'god' ? 1 : UP[k].cost.length; }, this);
    this.stage(); this.changed();
  };
  // A map nobody has touched yet.
  W.stage = function () {
    this.left = MAP.blocks.map(function (b) { return b.n; }); // Pieces still in each blockage,
    this.work = MAP.blocks.map(function () { return 0; });    // and how far along the next one is.
    this.photos = MAP.photos.map(function (p) { return this.found[p.id] ? 1 : 0; }, this);
    this.piles = MAP.landings.map(function (l, i) { return { id: i + 1, x: l.x, y: l.y, n: zeros(), land: 1 }; });
  };
  // Moves the whole camp to another map. Money, upgrades and helpers come along, and the old map stays as it was left.
  W.enter = function (i) {
    if (!(i >= 0 && i <= this.reached) || i % 1 || i === this.map) return false;
    var self = this, parts = ['left', 'work', 'photos', 'piles'], was = {};
    this.trucks.concat(this.helpers).forEach(function (t) { t.cargo.forEach(function (k) { self.raw[k]++; }); t.cargo = []; });
    parts.forEach(function (k) { was[k] = self[k]; }); this.stash[this.map] = was;
    this.map = i; MAP.use(i); this.helpers = [];
    if (this.stash[i]) { parts.forEach(function (k) { self[k] = self.stash[i][k]; }); this.stash[i] = null; } else this.stage();
    this.changed();
    this.trucks.forEach(function (t, n) { t.x = (n % 3 - 1) * 2; t.y = 3 + n % 2 * 3; t.vx = t.vy = 0; t.a = -Math.PI / 2; t.tow = null; t.out = 0; t.to = 0; t.hit = -1; t.warp++; t.gas = Math.min(self.stats.tank, Math.max(t.gas, self.stats.free)); });
    this.tell('moved', { map: i });
    return true;
  };
  // Everything that matters, as plain data. `parts` keeps it small for sending.
  var KEEP = ['map', 'reached', 'stash', 'found', 'time', 'money', 'seed', 'up', 'left', 'work', 'photos', 'raw', 'ready', 'busy', 'piles', 'next', 'wind', 'trucks', 'helpers', 'count', 'won', 'plus'];
  W.save = function () { var o = { v: 2 }; KEEP.forEach(function (k) { o[k] = this[k]; }, this); return JSON.parse(JSON.stringify(o)); };
  W.load = function (o) {
    if (!o || o.v !== 2 || !(o.map >= 0 && o.map < MAP.names.length) || !Array.isArray(o.stash) || !o.found) throw new Error('Not a Trail Crew save');
    MAP.use(o.map);
    if (!Array.isArray(o.left) || o.left.length !== MAP.blocks.length || !o.trucks || !o.count || !(o.money >= 0)) throw new Error('Not a Trail Crew save');
    o = JSON.parse(JSON.stringify(o));
    KEEP.forEach(function (k) { this[k] = o[k]; }, this);
    // New Game+ was given those levels, so there's nothing to pay back.
    if (!this.plus) for (var n = UP.stand.cost.length, i = 0; i < REFUND.length && this.up.stand > n + i; i++) { this.money += REFUND[i] * 100; this.count.spent -= REFUND[i] * 100; }
    ORDER.forEach(function (k) { this.up[k] = Math.max(0, Math.min(UP[k].cost.length, this.up[k] | 0)); }, this);
    this.changed();
    (this.trucks || []).forEach(function (t) { t.gas = Math.min(t.gas, this.stats.tank); }, this);
  };
  // Works out what follows from the upgrades, photos and open trails. Call it after any of those change.
  W.changed = function () {
    var up = this.up, has, self = this, s = this.stats = {};
    has = this.found;
    ORDER.forEach(function (k) { s[k] = UP[k].is[up[k]]; });
    s.bed += has.cabin ? 3 : 0; s.use = has.arch ? 0.85 : 1; s.tools *= has.falls ? 1.2 : 1; s.engine *= has.spring ? 1.1 : 1;
    s.free = Math.min(s.tank, s.pump + (has.lake ? 60 : 0));
    if (s.god) { s.engine *= 1.5; s.use = 0; }
    // Gas stations only, so no drums, and nothing that stretches a tank.
    if (this.plus) { s.tank = s.free = RANGE[this.map]; s.use = 1; s.drums = 0; }
    s.pay = 1 + s.tents / 100 + (has.elk ? 0.1 : 0) + (has.balance ? 0.1 : 0) + (has.summit ? 0.25 : 0);
    this.on = MAP.edges.map(function () { return []; });
    MAP.blocks.forEach(function (b, i) { if (self.left[i] > 0) self.on[b.e].push(i); });
    this.home = this.field(0, 0);
    this.stations = MAP.photos.filter(function (p) { return has[p.id]; }).map(function (p) { var n = MAP.nearest(p.x, p.y); return self.field(n.e, n.s); });
    this.cleared = this.left.filter(function (n) { return n === 0; }).length;
  };
  W.blocked = function (e, a, b) { return this.on[e].some(function (i) { var s = MAP.blocks[i].s; return s > a && s < b; }); };
  W.field = function (e, s) { return new Field(e, s, this.blocked.bind(this)); };
  // How much gas it takes to get back to the gate from here.
  W.toHome = function (x, y) { if (MAP.inCamp(x, y)) return 0; var n = MAP.nearest(x, y); return n ? this.home.from(n.e, n.s).d * this.stats.use : Infinity; };
  // The nearest place that will fill a tank, home or an opened campsite, and the gas it takes to get there.
  W.toFuel = function (x, y) {
    if (MAP.inCamp(x, y)) return { d: 0 };
    var n = MAP.nearest(x, y), near = { d: Infinity };
    if (n) [this.home].concat(this.stations).forEach(function (f) { var d = f.from(n.e, n.s).d; if (d < near.d) near = { d: d, field: f }; });
    near.d *= this.stats.use;
    return near;
  };
  W.open = function (e, s) { return this.home.from(e, s).d < Infinity; };
  W.roll = function () { this.seed = (this.seed * 1103515245 + 12345) % 2147483648; return this.seed / 2147483648; };
  W.tell = function (type, more) { if (this.events.length < 400) this.events.push(Object.assign({ type: type }, more)); };
  W.truck = function (id) { return this.trucks.filter(function (t) { return t.id === id; })[0]; };
  W.pile = function (id) { return this.piles.filter(function (p) { return p.id === id; })[0]; };

  // ---------- Money ----------

  W.earn = function (cents) { this.money += cents; this.count.earned += cents; };
  W.pay = function (cents) { if (cents > this.money) return false; this.money -= cents; this.count.spent += cents; return true; };
  W.price = function (id) { var u = UP[id], c = u && (this.up[id] < u.top || this.reached >= 3 || this.plus) ? u.cost[this.up[id]] : undefined; return c === undefined ? 0 : c * 100 * (this.plus && HIRED[id] ? HIRE : 1); };
  W.worth = function (kind) { var k = KINDS[kind], m = k.wood ? 'splitter' : 'crusher'; return Math.round(k.pay * this.stats.pay * (1 + UP[m].more[this.up[m]] / 100)); };
  W.buy = function (id) {
    var cost = this.price(id);
    if (!cost || !this.pay(cost)) return false;
    this.up[id]++; this.changed(); this.tell('bought', { id: id });
    return true;
  };

  // ---------- Trucks ----------

  W.join = function (id, name) {
    var t = { id: id, name: name || '', x: (this.trucks.length % 3 - 1) * 2, y: 3 + this.trucks.length % 2 * 3, vx: 0, vy: 0, a: -Math.PI / 2, ix: 0, iy: 0, gas: this.stats.free, cargo: [], clock: 0, still: 0, out: 0, tow: null, to: 0, warp: 1, hit: -1, swung: -9, lifted: -9, streak: 0, jolt: 0 };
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
  function best(n) { for (var k = n.length - 1; k >= 0; k--) if (n[k] > 0) return k; return -1; }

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
    t.told = this.time; t.vx = (x - t.x) * 20; t.vy = (y - t.y) * 20; t.x = k[0]; t.y = k[1]; t.a = +m.a; t.moved = m.m ? 1 : 0;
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

  // ---------- Working by hand ----------

  W.beside = function (t) { var self = this; return MAP.blocks.findIndex(function (b, i) { return self.left[i] > 0 && Math.abs(b.x - t.x) < 3 && Math.hypot(b.x - t.x, b.y - t.y) <= BLOCK + TOUCH; }); };
  W.loose = function (t) { return t.tow || t.cargo.length >= this.stats.bed || MAP.inCamp(t.x, t.y) ? null : this.piles.filter(function (p) { return !p.land && away(p, t) < REACH; })[0] || null; };
  function some(n, odd) { for (var k = odd; k < n.length; k += 2) if (n[k] > 0) return true; return false; }
  // What pressing the work button would do here, if anything.
  W.task = function (t) {
    if (t.tow) return '';
    if (MAP.inCamp(t.x, t.y)) {
      var s = this.atSpot(t);
      return s === 'yard' && t.cargo.length ? 'unload' : s === 'splitter' && some(this.raw, 0) ? 'split' : s === 'crusher' && some(this.raw, 1) ? 'crush' : s === 'stand' && best(this.ready) >= 0 ? 'sell' : '';
    }
    return this.beside(t) >= 0 ? 'break' : this.loose(t) ? 'load' : '';
  };
  // How many pieces of a blockage helpers won't touch.
  W.leaves = function () { return this.stats.skill < BLAST ? 1 : 0; };
  // Works on a blockage. Helpers leave the last piece, so only a player opens a trail, until they have blasting charges.
  W.hurt = function (i, much, helper) {
    var b = MAP.blocks[i], tough = KINDS[b.kind].tough * b.hard * CROWD[Math.min(3, this.trucks.length - 1)], last = helper ? this.leaves() : 0;
    if (this.left[i] <= last) return;
    this.work[i] += much / tough;
    while (this.work[i] >= 1 && this.left[i] > last) { this.work[i] -= 1; this.left[i]--; this.count.made[b.kind]++; this.spill(b.x, b.y, [b.kind]); this.tell('chip', { x: b.x, y: b.y, kind: b.kind }); }
    if (this.left[i] === last && helper) this.work[i] = 0;
    if (this.left[i]) return;
    this.opened(i);
  };
  W.opened = function (i) {
    var b = MAP.blocks[i];
    this.work[i] = 0; this.changed(); this.tell('open', { x: b.x, y: b.y, i: i });
    this.progress();
  };
  // Campsites on this map that still hold it up. Only New Game+ asks for them to be built all the way.
  W.waiting = function () {
    var found = this.found;
    return this.plus ? MAP.photos.filter(function (p) { return (found[p.id] || 0) < LEVELS; }).map(function (p) { return p.id; }) : [];
  };
  // How many more upgrades a campsite has to sell.
  W.toBuy = function (id) {
    var up = this.up, plus = this.plus;
    return Object.keys(CAMPS[id]).reduce(function (n, k) { return n + (k === 'god' && !plus ? 0 : Math.max(0, UP[k].top - Math.max(up[k], CAMPS[id][k]))); }, 0);
  };
  // Opens the next map, or wins, once this one is done.
  W.progress = function () {
    if (this.cleared < MAP.blocks.length || this.waiting().length) return;
    if (this.map === MAP.names.length - 1) { if (!this.won) { this.won = true; this.tell('won'); } }
    else if (this.reached === this.map) { this.reached++; this.tell('mapped', { map: this.map }); }
  };
  W.lift = function (t, p, many) {
    while (many-- && t.cargo.length < this.stats.bed && sum(p.n)) { var k = best(p.n); p.n[k]--; t.cargo.push(k); this.tell('move', { x: p.x, y: p.y, u: t.x, v: t.y, kind: k }); }
    if (!sum(p.n)) this.piles.splice(this.piles.indexOf(p), 1);
    if (t.cargo.length === this.stats.bed) this.tell('full', { who: t.id });
  };
  W.lower = function (t, many) {
    while (many-- && t.cargo.length) { var k = t.cargo.pop(); this.raw[k]++; this.tell('unload', { x: t.x, y: t.y, kind: k }); }
    if (!t.cargo.length) this.count.trips++;
  };
  // One press. `clean` is whether the player's own device saw it land on the beat, which has to be at least possible.
  W.swing = function (t, clean) {
    var what = this.task(t), gap = this.time - t.swung, s = this.stats;
    if (!what) return false;
    if (what === 'load' || what === 'unload') return this.carry(t);
    if (gap < BEAT.rest) return false;
    clean = clean && gap > BEAT.from - 0.12 && gap < BEAT.to + 0.25;
    t.streak = clean ? Math.min(BEAT.most, t.streak + 1) : 0; t.swung = this.time; t.jolt = 0.22;
    var q = (clean ? BEAT.clean : 1) * (1 + t.streak * BEAT.each), i, x = t.x, y = t.y;
    if (what === 'break') { i = this.beside(t); x = MAP.blocks[i].x; y = MAP.blocks[i].y; this.hurt(i, q * s.tools); }
    // By hand is quicker than the first machines, and better machines make each pull do more.
    else { i = { split: 0, crush: 1, sell: 2 }[what]; this.busy[i] += q * (0.3 + 0.35 * s[['splitter', 'crusher', 'stand'][i]]); }
    this.tell('swing', { who: t.id, x: x, y: y, what: what, clean: clean ? 1 : 0, streak: t.streak, i: what === 'break' ? i : undefined });
    return true;
  };
  W.carry = function (t) {
    var camp = MAP.inCamp(t.x, t.y), p = !camp && this.loose(t);
    if (t.tow || this.time - t.lifted < 0.1) return false;
    if (camp ? this.atSpot(t) !== 'yard' || !t.cargo.length : !p) return false;
    t.lifted = this.time;
    if (camp) this.lower(t, 1 + this.up.unload * 2); else this.lift(t, p, 1 + this.up.grab * 2);
    return true;
  };

  // What a player can ask for. Everything goes through here, whichever device it came from.
  W.act = function (id, what, arg) {
    var t = this.truck(id), p;
    if (!t) return false;
    if (what === 'buy') return this.sells(t, arg) ? this.buy(arg) : false;
    if (what === 'move') { if (id !== 1) return false; if (!MAP.inCamp(t.x, t.y) && this.cleared < MAP.blocks.length) return false; return this.enter(+arg); }
    if (t.tow) return false;
    if (what === 'hop') return this.hop(t, arg);
    if (what === 'unlock') return this.unlock(t, arg);
    if (what === 'swing') return this.swing(t, arg === 'clean');
    if (what === 'load') return this.carry(t);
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
  // A free tow between camps: from home or any campsite, to home or a campsite that's open on this map.
  W.canHop = function (t, to) {
    var from = MAP.inCamp(t.x, t.y) ? 'home' : this.atCamp(t), found = this.found;
    if (!from || t.tow || from === to) return false;
    return to === 'home' || MAP.photos.some(function (p) { return p.id === to && !!found[to]; });
  };
  W.hop = function (t, to) {
    if (!this.canHop(t, to)) return false;
    var p = MAP.photos.filter(function (p) { return p.id === to; })[0] || { x: 0, y: 3 };
    t.x = p.x; t.y = p.y; t.vx = t.vy = 0; t.out = 0; t.to = 0; t.hit = -1; t.warp++; t.gas = Math.max(t.gas, this.stats.free);
    this.tell('hop', { who: t.id });
    return true;
  };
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

    // The breaker arm works on whatever is beside the truck. Without one, it takes swings.
    t.jolt = Math.max(0, t.jolt - dt); t.hit = -1; i = camp ? -1 : this.beside(t);
    if (i >= 0) { if (s.ram || t.jolt) t.hit = i; if (s.ram) this.hurt(i, dt * s.tools * s.ram); }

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
    // Once there's a crew, unloading happens anywhere in camp, and a loading arm picks up what's loose. Until then, by hand.
    if (t.cargo.length && camp && s.unload) { this.lower(t, Math.ceil(s.unload / 15)); t.clock = Math.ceil(s.unload / 15) / s.unload; return; }
    var p2 = s.grab && this.loose(t);
    if (p2) { this.lift(t, p2, Math.ceil(s.grab / 15)); t.clock = Math.ceil(s.grab / 15) / s.grab; }
  };
  // Gas. The first part of the tank is free, so nobody is ever stuck at camp.
  W.fill = function (t, dt) {
    if (t.tow || t.gas >= this.stats.tank) return;
    var spot = this.atSpot(t), land = !spot && this.stats.drums && t.still > 0.3 && this.atLanding(t);
    var camp = !spot && !land && this.found[this.atCamp(t)];
    if (spot !== 'pump' && !land && !camp) return;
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
    while (this.helpers.length < s.helpers) { var n = this.helpers.length; this.helpers.push({ id: 101 + n, helper: 1, x: bay(n)[0], y: bay(n)[1], a: -Math.PI / 2, cargo: [], is: 'camp', wait: 1 + n * 0.7, legs: null, d: 0, goal: 0, block: -1, hold: 0, clock: 0 }); }
    this.helpers.forEach(function (h, n) {
      h.clock -= dt; h.moving = 0;
      function go(x, y) {
        var d = Math.hypot(x - h.x, y - h.y), step = dt * s.pace;
        if (d <= step) { h.x = x; h.y = y; return true; }
        h.x += (x - h.x) / d * step; h.y += (y - h.y) / d * step; h.a = Math.atan2(y - h.y, x - h.x); h.moving = 1;
        return false;
      }
      function roll(way) {
        h.d = Math.max(0, Math.min(length(h.legs), h.d + way * dt * s.pace));
        var p = onPath(h.legs, h.d); h.x = p.x - p.dy * way * 0.55; h.y = p.y + p.dx * way * 0.55; h.a = Math.atan2(p.dy * way, p.dx * way); h.moving = 1;
      }
      // Bigger trucks load more at a time.
      function take(p, rest) {
        for (var m = Math.ceil(s.rigs / 12); m-- && h.cargo.length < s.rigs && sum(p.n);) { var k = best(p.n); p.n[k]--; h.cargo.push(k); self.tell('move', { x: p.x, y: p.y, u: h.x, v: h.y, kind: k }); }
        h.clock = rest; if (!p.land && !sum(p.n)) self.piles.splice(self.piles.indexOf(p), 1);
      }
      h.busy = 0;
      if (h.is === 'camp') {
        if (!go(bay(n)[0], bay(n)[1])) return;
        h.a = -Math.PI / 2; h.wait -= dt;
        if (h.wait > 0) return;
        h.wait = 1.5;
        var job = self.job(h);
        if (!job) { h.why = self.short ? 'gas' : ''; return; }
        h.why = ''; self.pay(job.cost); self.tell('hired', { x: h.x, y: h.y, cents: job.cost });
        h.goal = job.p ? job.p.id : 0; h.block = job.p ? -1 : job.i; h.legs = job.legs; h.d = 0; h.is = 'leave';
      } else if (h.is === 'leave') { if (go(GATE.x, GATE.y)) h.is = 'out'; }
      else if (h.is === 'out') {
        if (h.hold > 0) { h.hold -= dt; return; }
        // A player filled it up on the way, or somebody else got there first.
        if (h.cargo.length >= s.rigs || (h.block < 0 ? !self.pile(h.goal) : self.left[h.block] <= self.leaves())) { h.is = 'back'; return; }
        roll(1);
        if (h.d >= length(h.legs)) h.is = h.block < 0 ? 'load' : 'break';
      } else if (h.is === 'break') {
        // Breaking pieces off and loading them as they fall.
        var bl = MAP.blocks[h.block], heap = self.piles.filter(function (p) { return !p.land && Math.hypot(p.x - bl.x, p.y - bl.y) < 1; })[0], more = self.left[h.block] > self.leaves();
        if (h.cargo.length >= s.rigs || !more && !heap) { h.is = 'back'; return; }
        h.moving = 0; h.busy = 1; h.a = Math.atan2(bl.y - h.y, bl.x - h.x); if (more) self.hurt(h.block, dt * s.skill, true);
        if (heap && h.clock <= 0) take(heap, 0.14);
      } else if (h.is === 'load') {
        if (h.clock > 0) return;
        var p = self.pile(h.goal);
        if (!p || !sum(p.n) || h.cargo.length >= s.rigs) { h.is = 'back'; return; }
        take(p, 0.14);
      } else if (h.is === 'back') {
        if (h.hold > 0) { h.hold -= dt; return; }
        roll(-1);
        // Anything loose on the way home is worth stopping for.
        if (h.cargo.length < s.rigs && h.clock <= 0) {
          var q = self.piles.filter(function (p) { return away(p, h) < REACH && sum(p.n); })[0];
          if (q) { take(q, 0.1); h.hold = 0.12; }
        }
        if (h.d <= 0) h.is = 'yard';
      } else if (h.is === 'yard') {
        if (!go(YARD[0], YARD[1]) || h.clock > 0) return;
        if (h.cargo.length) { for (var m = Math.ceil(s.rigs / 12); m-- && h.cargo.length;) { var c = h.cargo.pop(); self.raw[c]++; self.tell('unload', { x: h.x, y: h.y, kind: c }); } h.clock = 0.1; }
        else { h.is = 'camp'; h.wait = 1; h.goal = 0; h.block = -1; h.legs = null; }
      }
    });
  };
  // The load that pays best for the drive. Helpers never take one that costs more in gas than it brings in.
  W.job = function (h) {
    var self = this, s = this.stats, found = null, taken = {};
    this.short = false;
    this.helpers.forEach(function (o) { if (o === h) return; var g = o.block >= 0 ? 'b' + o.block : o.goal; if (g) taken[g] = (taken[g] || 0) + Math.max(0, s.rigs - o.cargo.length); });
    function offer(e, at, value, wait, job) {
      var d = self.home.from(e, at).d;
      if (d === Infinity) return;
      var cost = Math.ceil(d * 2 * s.use * GAS), score = (value - cost) / (d * 2 / s.pace + wait + 12);
      if (value < cost * 1.25 || found && score <= found.score) return;
      if (cost > self.money) { self.short = true; return; }
      found = Object.assign(job, { at: { e: e, s: at }, cost: cost, score: score });
    }
    this.piles.forEach(function (p) {
      var n = p.n.slice(), left = s.rigs, value = 0, skip = taken[p.id] || 0, count = 0;
      for (var k = n.length - 1; k >= 0; k--) { var cut = Math.min(skip, n[k]); n[k] -= cut; skip -= cut; var got = Math.min(left, n[k]); left -= got; count += got; value += got * self.worth(k); }
      if (count) { var at = MAP.nearest(p.x, p.y); offer(at.e, at.s, value, 0, { p: p }); }
    });
    if (s.skill) MAP.blocks.forEach(function (b, i) {
      var n = Math.min(s.rigs, self.left[i] - self.leaves() - (taken['b' + i] || 0));
      if (n < 1) return;
      [-2.3, 2.3].forEach(function (o) { offer(b.e, b.s + o, n * self.worth(b.kind), n * KINDS[b.kind].tough * b.hard / s.skill, { i: i }); });
    });
    if (found) { this.short = false; found.legs = this.home.path(found.at.e, found.at.s).reverse().map(function (l) { return [l[0], l[2], l[1]]; }); }
    return found;
  };

  // ---------- Camp ----------

  W.camp = function (dt) {
    var self = this, s = this.stats, spare = 1 + 0.06 * this.helpers.filter(function (h) { return h.is === 'camp'; }).length; // Helpers with nothing to haul lend a hand here.
    [['splitter', 0], ['crusher', 1]].forEach(function (m, i) {
      var k = [0, 2, 4, 6].map(function (g) { return g + m[1]; }).filter(function (k) { return self.raw[k] > 0; })[0];
      if (k === undefined) { self.busy[i] = 0; return; }
      self.busy[i] += dt * s[m[0]] * spare;
      while (self.busy[i] >= 1 && self.raw[k] > 0) { self.busy[i]--; self.raw[k]--; self.ready[k]++; self.tell('made', { kind: k }); }
    });
    var sell = best(this.ready);
    if (sell < 0) { this.busy[2] = 0; return; }
    this.busy[2] += dt * s.stand * spare;
    while (this.busy[2] >= 1 && (sell = best(this.ready)) >= 0) { this.busy[2]--; this.ready[sell]--; this.count.sold[sell]++; var c = this.worth(sell); this.earn(c); this.tell('sold', { kind: sell, cents: c }); }
  };
  // Wind drops a few branches and stones on open trails, so there is always something to haul and money to be made.
  W.blow = function (dt) {
    this.wind -= dt;
    if (this.wind > 0) return;
    this.wind = 38 / Math.max(1, Math.min(CREW, this.trucks.length));
    var self = this, reach = (this.stats.free - 10) / 2, near = 0, out = 0;
    var spots = MAP.falls.filter(function (f) { return self.open(f.e, f.s) && !self.piles.some(function (p) { return Math.hypot(p.x - f.x, p.y - f.y) < 1; }); });
    function close(f) { return self.toHome(f.x, f.y) < reach; }
    this.piles.forEach(function (p) { if (p.wind) { out++; if (close(p)) near++; } });
    // Some always land within reach of the free fill, and a bigger crew gets more.
    if (near < 1 + this.trucks.length) spots = spots.filter(close); else if (out >= 5 + this.trucks.length) return;
    if (!spots.length) return;
    var f = spots[Math.floor(this.roll() * spots.length)], n = 3 + Math.floor(this.roll() * 3), list = [];
    while (n--) { var k = f.grade * 2 + (this.roll() < 0.6 ? 0 : 1); list.push(k); this.count.made[k]++; }
    this.spill(f.x, f.y, list); this.piles[this.piles.length - 1].wind = 1;
    this.tell('wind', { x: f.x, y: f.y });
  };

  // The Summit horn. A blockage you drive up to comes down in seconds, whatever it is, and goes straight to camp to be
  // worked. `stats.god` is how many seconds a whole one takes.
  W.smite = function (dt) {
    if (!this.stats.god) return;
    this.trucks.forEach(function (t) {
      var i = t.tow || MAP.inCamp(t.x, t.y) ? -1 : this.beside(t);
      if (i < 0) return;
      var b = MAP.blocks[i];
      this.work[i] += dt * b.n / this.stats.god;
      while (this.work[i] >= 1 && this.left[i]) { this.work[i]--; this.left[i]--; this.raw[b.kind]++; this.count.made[b.kind]++; this.tell('chip', { x: b.x, y: b.y, kind: b.kind }); }
      if (!this.left[i]) this.opened(i);
    }, this);
  };

  W.step = function (dt) {
    this.time += dt;
    this.smite(dt);
    this.trucks.forEach(function (t) { t.filling = 0; this.tick(t, dt); this.fill(t, dt); }, this);
    this.crew(dt); this.camp(dt); this.blow(dt);
  };

  // Where every piece is, for the tests. For each kind, this adds up to what has been broken or blown down.
  W.tally = function () {
    var n = zeros(), self = this;
    n.forEach(function (_, k) {
      n[k] = self.raw[k] + self.ready[k] + self.count.sold[k];
      self.stash.forEach(function (m) { if (m) m.piles.forEach(function (p) { n[k] += p.n[k]; }); });
      self.piles.forEach(function (p) { n[k] += p.n[k]; });
      self.trucks.concat(self.helpers).forEach(function (t) { t.cargo.forEach(function (c) { if (c === k) n[k]++; }); });
    });
    return n;
  };

  root.CREW_SIM = { World: World, KINDS: KINDS, UP: UP, ORDER: ORDER, BEAT: BEAT, CAMPS: CAMPS, LEVELS: LEVELS, GAS: GAS, CREW: CREW, BLOCK: BLOCK, SPOT: SPOT, length: length, onPath: onPath, sum: sum, best: best };
  if (typeof module !== 'undefined') module.exports = root.CREW_SIM;
})(typeof window === 'undefined' ? globalThis : window);
