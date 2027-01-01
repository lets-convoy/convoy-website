// The rules of Supply Line, with no drawing or input in them. game.js steps this and draws it.
//
// How trucks move. Every road tile is four quarters, and a quarter holds one truck. Trucks keep to the right, so the two
// directions never share a quarter except where roads meet. A truck claims the quarters ahead before it drives into them:
// one at a time along a road, but at a junction all the way across, exit included, so nobody stops in the middle.
// Whoever has waited longest goes first. On a one-way road both lanes run the same way.
//
// Why it can't lock up for good. A waiting truck waits for exactly one other truck. Follow that chain and it ends at a truck
// that is moving, at one being loaded (which takes a set time, because trucks with nothing to do wait off the road,
// or at a gate that opens after a while even when the yard is full), or it
// comes back round to where it began. unlock() finds those rings and moves every truck in them forward one place at once.
(function (root) {
  'use strict';
  var DATA = root.SUPPLY_DATA || (typeof require !== 'undefined' && require('./regions.js'));
  var LAND = root.SUPPLY_LAND || (typeof require !== 'undefined' && require('./land.js'));
  var GOODS = DATA.GOODS, BUILDINGS = DATA.BUILDINGS;
  var STEP = 1 / 30, SPEED = 1.6, LOADED = 0.88, CROSSING = 0.55, SQUEEZE = 0.45, FLOWING = 1.35, MIRE = 0.5, RICH = 1.5; // Tiles a second, and what slows it.
  var GATE = 1.15;   // Seconds to load or unload. One truck at a time for each road into a building.
  var LET_GO = 0.4;  // How far into its next quarter a truck gives up the last one.
  var PATIENCE = 3;  // Seconds before a ring of waiting trucks squeezes through.
  var UTURN = 40, FAR = 1e9;
  var DX = [1, 0, -1, 0], DY = [0, 1, 0, -1]; // Headings: right along the map, forward, left, back.
  var ORDERS = [40, 60, 80], REWARD = 2, PROMOTED = 3, LOADS = 4; // What a finished project asks for, the trucks it gives, and the gravel that comes with muddy land.
  // From the fifth project on, there is room for a few waiting trucks in a yard, and finished places go on ordering.
  // YARD: trucks that fit. When it's full, the gate stays shut to a truck with nothing to do for HELD seconds, and twice as long for each truck too many,
  // up to PACKED. A place that has stopped may be waiting for something in this very line, so there SLOWEST is the most.
  // The gate always opens in the end, so a full yard slows the road down but can't stop it for good.
  var BUSY = 4, YARD = 3, HELD = 3, PACKED = 30, SLOWEST = 8;
  // TOWNS: how many places order at once, the newest ones. FIRST: loads in the first order. Each one met makes the next
  // MORE, and each one missed makes it less. TERM: seconds to bring it. One met early
  // rests until its time is up, so trucks and overpasses don't pour in. EXTRA: orders met for each extra overpass.
  var TOWNS = 5, FIRST = 20, MORE = 5, LEAST = 10, MOST = 60, TERM = 300, EXTRA = 3, THANKS = 1, AHEAD = 10;
  // On a map with bays, that many trucks can work from each building, so moving more of something takes another building.
  // Trucks are fewer there too: orders bring one only with every extra overpass.
  // Some steps are about keeping up, not piling up: everything is used a little at a time, so many times over (steady).
  // When something runs out it waits, and nothing is lost. There is only room for STORE beats' worth, so it can't all be brought first.
  var BEAT = LAND.BEAT, STORE = 5;
  // What can be picked after each project, and how often. Some are for one kind of workshop (make).
  var GIFTS = { trucks: { most: 99, n: 4 }, over: { most: 99, n: 3 }, speed: { most: 4, n: 0.05 }, load: { most: 3, n: 0.15 }, yard: { most: 2, n: 1 }, make: { most: 2, n: 0.25 } };
  var MARK = { F: 'timber', R: 'stone', O: 'ore', S: 'sand', C: 'clay', W: 'wheat' };
  var WALLS = { bridge: '~', pass: '^' }; // What a project that leads somewhere gets across.
  // What a bridge of your own takes, how much more each one costs than the last, and the most water it can cross.
  var CROSSING_COST = { stone: 12, plank: 12, steel: 6 }, DEARER = 0.25, WIDEST = 3;
  var SPOT = { x: 'crossing', b: 'site', F: 'forest', R: 'rock', O: 'seam', S: 'dune', C: 'clay', W: 'field', P: 'pad', B: 'site' };
  var OFFSET = [[-0.25, 0.25], [0.25, 0.25], [0.25, -0.25], [-0.25, -0.25]]; // The middle of each quarter.

  // Quarters across a tile, by lane in (0 right, 1 left), turn (0 straight, 1 right, 2 back, 3 left) and lane out.
  // 0 is behind on the right, then counterclockwise: ahead on the right, ahead on the left, behind on the left.
  var ACROSS = [
    [[[0, 1], [0, 2]], [[0], [0, 1]], [[0, 1, 2, 3]], [[0, 1, 2]]],
    [[[3, 1], [3, 2]], [[3, 0], [3, 1]], [[3]], [[3, 2], [3]]]
  ];

  // seed is for the land that opens once the region's own four tiles are built. extra is that land, from a saved game.
  // kept: how many tiles were open in a game from before some land lacked things. Those keep all they had.
  // old: the same, for tiles that have become something else since. uncut: the same, for tiles that have only been
  // touched up (a longer river, or other amounts), which a game in progress mustn't see change.
  // lean: a game from before there was more than one project on the region's own tiles.
  function Sim(region, seed, extra, kept, old, uncut, lean) {
    var s = this;
    // Its own copy of the region, because the land grows.
    s.region = Object.create(region); s.old = old || 0; s.uncut = uncut || 0;
    s.region.tiles = []; s.region.stages = [];
    region.tiles.forEach(function (t, i) {
      s.region.tiles.push(s.fit(t.anew && i >= s.old ? Object.assign({}, t, t.anew) : t, i));
      if (!lean) (t.also || []).forEach(function (a) { s.region.tiles.push(Object.assign({ at: t.at }, a, { stages: a.stages.map(function (g) { return Object.assign({}, g); }) })); });
    });
    s.base = s.region.tiles.length; s.plain = lean ? s.base : 0; // base: the region's own projects. plain: how many are from before finished places had to be kept supplied.
    s.due = 0; s.taken = 0; s.got = {}; // Rewards to pick, how many were picked, and which.
    s.region.tiles.forEach(function (t, i) { t.stages.forEach(function (g) { g.tile = i; s.region.stages.push(g); }); });
    s.seed = seed || 1; s.kept = kept || 0; s.rev = 0; // rev goes up when there is something new to draw on the ground.
    s.over = {};       // Tiles where one road goes over another: 1 if the road along x is on top, 2 for y.
    s.buildings = {}; s.trucks = []; s.hauls = [];
    s.tick = 0; s.time = 0; s.stage = 0; s.ids = 1; s.won = 0; // won is when the region's own tiles were all built.
    s.hold = {}; s.fields = {}; s.events = []; s.flow = 1;
    s.made = {}; s.used = {}; s.scrapped = {}; s.marks = [];
    Object.keys(GOODS).forEach(function (g) { s.made[g] = s.used[g] = s.scrapped[g] = 0; });
    s.decks = {}; s.spans = []; // The river cells under finished bridges, and each bridge from bank to bank.
    s.gravel = {}; s.bonus = 0; s.crew = []; s.sent = []; s.own = []; s.recent = []; s.peak = 0; s.met = 0; s.grand = false; s.perks = []; // crew: the trucks that worked on the last project.
    // recent: when loads were dropped off in the last minute. peak: the most there ever were.
    s.links = []; s.delay = []; s.felt = []; // By tile and heading. links: 0 no road, 1 open, 2 road, but one-way against you.
    // delay: seconds lost lately at each exit. felt: what drivers know of it.
    s.W = 0;
    (extra || []).forEach(function (t) { s.annex(t); });
    s.lay();
    s.settle();
  }
  var P = Sim.prototype;

  // ---------- Land that opens up ----------

  P.tile = function () { return this.stageNow().tile; };
  P.locked = function (c) { return !(this.zone[c] <= this.stageNow().tile); }; // Not land at all is locked too.
  P.siteOf = function (c) { return this.sites.indexOf(c); };
  P.annex = function (t) {
    var s = this, i = s.region.tiles.length;
    t = s.fit(t, i); t = Object.assign({}, t, { stages: t.stages.map(function (g) { return Object.assign({}, g); }) }); // Its own copy: the land before it lists this one too.
    s.region.tiles.push(t);
    t.stages.forEach(function (g) { g.tile = i; s.region.stages.push(g); });
  };
  // A tile as this game has it.
  P.fit = function (t, i) { return t.recut && i >= this.uncut ? Object.assign({}, t, t.recut) : t; };
  // Joins the tiles into one map. When it gets wider every cell has a new number, so everything that has one moves with it.
  P.lay = function () {
    var s = this, w = s.region.tileW, h = s.region.tileH, was = s.W, old = s.ground, W = 0, H = 0;
    s.region.tiles.forEach(function (t) { W = Math.max(W, (t.at[0] + 1) * w); H = Math.max(H, (t.at[1] + 1) * h); });
    var ground = new Array(W * H).fill(' '), n;
    function to(c) { return +c < 0 || !was ? +c : (+c / was | 0) * W + +c % was; }
    function keys(o) { var out = {}; Object.keys(o).forEach(function (c) { out[to(c)] = o[c]; }); return out; }
    function wide(list) { var out = new Array(W * H * 4).fill(0); list.forEach(function (v, i) { out[to(i >> 2) * 4 + i % 4] = v; }); return out; }
    s.zone = []; s.sites = [];
    s.region.tiles.forEach(function (t, i) {
      if (t.part) { n = (t.at[1] * h + t.spot[1]) * W + t.at[0] * w + t.spot[0]; ground[n] = 'B'; s.sites[i] = n; return; } // Another project on the same land.
      t.map.forEach(function (row, y) { for (var x = 0; x < w; x++) { n = (t.at[1] * h + y) * W + t.at[0] * w + x; ground[n] = t.lacks && i >= s.kept && t.lacks.indexOf(row[x]) >= 0 ? '.' : row[x]; s.zone[n] = i; if (row[x] === 'B') s.sites[i] = n; } });
    });
    if (was) for (n = 0; n < old.length; n++) if (old[n] !== ' ' && old[n] !== 'b') ground[to(n)] = old[n]; // The bridge made some of it road.
    s.W = W; s.H = H; s.size = W * H; s.ground = ground.join(''); s.rev++;
    s.links = wide(s.links); s.delay = wide(s.delay); s.felt = wide(s.felt); s.fields = {};
    if (!was || was === W) return;
    s.over = keys(s.over); s.decks = keys(s.decks); s.buildings = keys(s.buildings); s.gravel = keys(s.gravel);
    s.spans.concat(s.own).forEach(function (p) { p.cells = p.cells.map(to); }); s.crew.forEach(function (o) { o.from = to(o.from); });
    Object.keys(s.buildings).forEach(function (c) { s.buildings[c].cell = +c; });
    s.hauls.forEach(function (o) { o.from = to(o.from); o.to = to(o.to); });
    var hold = s.hold;
    s.hold = {};
    Object.keys(hold).forEach(function (n) { s.hold[to(n / 8 | 0) * 8 + n % 8] = hold[n]; });
    s.trucks.forEach(function (t) {
      t.from = to(t.from); t.to = to(t.to); t.dest = to(t.dest); t.at = to(t.at); if (t.spot !== undefined) t.spot = to(t.spot);
      (t.cur ? [t.cur] : []).concat(t.q).forEach(function (o) {
        var c = to(o.c);
        if (o.n >= 0) o.n += (c - o.c) * 8;
        o.c = c;
      });
    });
  };
  // Makes the ground fit the stage: a site on every open tile, a road where the finished bridge is, and always more land to come.
  P.settle = function () {
    var s = this, now = s.tile(), n = s.region.tiles.length;
    while (now >= n - 1) { s.annex(LAND.make(s.region, s.region.tiles, s.seed)); n++; }
    if (n > s.sites.length) s.lay();
    s.site = s.sites[now];
    s.region.tiles.forEach(function (t, i) {
      if (i > now) return;
      var wall = WALLS[t.project];
      if (wall && i < now) {
        if (s.spans.some(function (p) { return p.i === i; })) return;
        var c = s.sites[i], line = [c], on = t.down ? s.W : -s.W;
        if (s.buildings[c]) { var left = s.buildings[c].stock; Object.keys(left).forEach(function (g) { s.scrapped[g] += left[g]; }); delete s.buildings[c]; }
        while (s.ground[c + on] === wall) line.push(c += on);
        s.ground = s.ground.split('').map(function (g, n) { return line.indexOf(n) >= 0 ? '.' : g; }).join('');
        if (wall === '~') line.slice(1).forEach(function (n) { s.decks[n] = i + 1; });
        line.push(c + on);
        s.spans.push({ i: i, cells: line, d: t.down ? 1 : 3 });
      } else {
        if (!s.buildings[s.sites[i]]) s.put('site', s.sites[i]);
        if (i < now) s.finished(t, s.buildings[s.sites[i]]);
      }
    });
    s.rev++;
  };
  // What is built goes on being of use.
  P.finished = function (t, b) {
    if (t.grand) this.grand = true;
    var s = this, perk = DATA.PERKS[t.project], land = s.zone[b.cell], p = s.perks[land] = s.perks[land] || { speed: 1, work: 1, cross: 1 };
    if (!perk) return;
    ['speed', 'work', 'cross'].forEach(function (k) { if (perk[k]) p[k] = perk[k]; });
    if (!perk.order || b.order) return;
    var good = perk.order.filter(function (g) { return Object.keys(BUILDINGS).some(function (k) { return BUILDINGS[k].makes === g && s.unlocked(k); }); })[0];
    if (!good) return;
    b.order = { good: good, done: 0 }; b.stock[good] = b.stock[good] || 0;
  };
  P.wants = function (b) {
    var o = b.order;
    if (!o || o.over || b.cell === this.site) return null;
    if (o.due) return { good: o.good, need: o.need, have: b.stock[o.good], trucks: this.fleet() < LAND.LIMIT + 10 && (!this.region.bays || (this.met + 1) % EXTRA === 0) ? THANKS : 0, left: Math.max(0, o.due - this.time), rest: Math.max(0, o.due - TERM - this.time) };
    return this.asks(b);
  };
  // Before the fifth project: a few orders, each for more trucks.
  P.asks = function (b) { return b.order && b.cell !== this.site && b.order.done < ORDERS.length && this.fleet() < LAND.LIMIT + 10 ? { good: b.order.good, need: ORDERS[b.order.done], have: b.stock[b.order.good], trucks: REWARD } : null; };
  // Whether a project ends with being kept supplied. Those go on ordering. In older games everything does.
  P.steady = function (i) { return i < this.plain || this.region.tiles[i].stages.some(function (g) { return g.steady; }); };
  P.busyNow = function () { return this.tile() >= BUSY; };
  // The newest finished places order, over and over. When one more is finished, the oldest has all it needs.
  P.towns = function () {
    var s = this, now = s.tile(), list = [], used = {};
    if (!s.busyNow()) return;
    for (var i = 0; i < now; i++) { var b = s.buildings[s.sites[i]]; if (b && b.kind === 'site' && (s.steady(i) || b.order && b.order.due)) list.push({ i: i, b: b }); }
    var on = list.slice(-Math.min(TOWNS, now - 2));
    list.forEach(function (o) { if (on.indexOf(o) < 0 && o.b.order && !o.b.order.over) { o.b.order.kept = s.thanks(o.b.order); o.b.order.over = true; s.loose(); } });
    on.forEach(function (o) { if (o.b.order && o.b.order.due) used[o.b.order.good] = (used[o.b.order.good] || 0) + 1; });
    on.forEach(function (o) {
      var was = o.b.order;
      if (was && (was.due || was.over)) return;
      // Something that went into it, so there are roads for it already. The good the fewest others want.
      var all = s.region.tiles[o.i].stages, keep = all.filter(function (g) { return g.steady; });
      var goods = Object.keys((keep.length ? keep : all).reduce(function (n, g) { Object.keys(g.needs).forEach(function (k) { n[k] = 1; }); return n; }, {}));
      var good = was ? was.good : goods.reduce(function (a, g) { return (used[g] || 0) < (used[a] || 0) ? g : a; });
      used[good] = (used[good] || 0) + 1;
      o.b.order = { good: good, done: was ? was.done : 0, kept: was ? s.thanks(was) : 0, need: FIRST, due: s.time + TERM };
      o.b.stock[good] = o.b.stock[good] || 0;
      s.events.push({ type: 'asks', cell: o.b.cell, good: good });
    });
  };
  // How many people an order has brought so far.
  P.thanks = function (o) {
    if (o.kept !== undefined) return o.kept;
    for (var k = 0, n = 0; k < o.done; k++) { var g = {}; g[o.good] = ORDERS[k]; n += this.settlers(g); }
    return n;
  };
  // Trucks on an order that is over are free.
  P.loose = function () {
    var s = this;
    s.trucks.slice().forEach(function (t) { var o = s.buildings[t.to]; if (o && o.order && t.to !== s.site && !s.wants(o)) { if (t.cargo) t.quit = true; else s.drop(t); } });
  };
  P.stalled = function (b) { return !BUILDINGS[b.kind].makes || this.status(b).state !== 'working'; };
  // Whether a truck at the gate has something to do inside: drop off its load, or pick one up that nobody else is waiting for.
  P.useful = function (t, b) {
    if (t.cargo) return t.at === t.dest && this.room(b, t.cargo) > 0;
    return !t.quit && (t.at !== t.from || b.stock[t.good] > 0);
  };
  // The trucks with nothing to do in the yard and in the line outside: empty ones that belong here, but for two, and full
  // ones that can't unload, but for one from each place. Only counts them unless go is set.
  P.thin = function (c, go) {
    var s = this, left = {}, idle = s.trucks.filter(function (t) {
      if (t.quit || t.dest !== c || (t.cargo ? s.room(s.buildings[c], t.cargo) > 0 : t.from !== c)) return false;
      if (t.at === c ? !t.held && t.why !== 'load' && t.why !== 'room' : !t.cur || t.q.length || s.front(t).spot !== c || s.front(t).why !== 'gate') return false;
      var key = t.cargo ? t.haul : 'own'; left[key] = (left[key] || 0) + 1;
      return left[key] > (t.cargo ? 1 : 2);
    });
    if (go) idle.forEach(function (t) { if (t.cargo) s.scrapped[t.cargo]++; s.drop(t); });
    return idle.length;
  };
  P.packed = function (b) { return this.busyNow() && (b.wait || 0) >= this.yard(); };
  P.yard = function () { return YARD + this.gift('yard'); }; // No room in the yard for a truck with nothing to do.
  // Trucks that can work from one building, and how many more this one can take.
  P.bays = function () { return this.region.bays ? this.region.bays + this.gift('yard') : Infinity; };
  P.takesMore = function (c) { return Math.max(0, this.bays() - this.trucks.filter(function (t) { return t.from === c && !t.quit; }).length); };
  // Whether everything that makes this has all the trucks it can take, so only another building can move more.
  P.crowded = function (good) {
    var s = this, all = Object.keys(s.buildings).filter(function (c) { return BUILDINGS[s.buildings[c].kind].makes === good; });
    return all.length > 0 && all.every(function (c) { return !s.takesMore(+c); });
  };
  P.perk = function (c, k) { var p = this.perks[this.zone[c]], n = p ? p[k] : 1; return k === 'speed' && this.grand ? Math.max(n, 1.2) : n; }; // The grand project speeds up every truck.
  // The score: how many people live here. Every load that went into a finished project or order brings some, more for goods
  // that take more work. It is counted afresh from what is built, so it never goes down.
  P.settlers = function (needs) { return Object.keys(needs).reduce(function (n, g) { return n + needs[g] * (LAND.chain([g]).length + 1); }, 0); };
  P.worth = function (i) { var s = this; return Math.round(s.region.tiles[i].stages.reduce(function (n, g) { return n + s.settlers(g.needs); }, 0) / 10) * 10; };
  P.people = function () {
    var s = this, n = 0, key = s.tile() + '/' + s.bonus + '/' + s.met;
    if (s.census && s.census.key === key) return s.census.n;
    for (var i = 0; i < s.tile(); i++) {
      n += s.worth(i); var b = s.buildings[s.sites[i]];
      if (b && b.order) n += s.thanks(b.order);
    }
    s.census = { key: key, n: n };
    return n;
  };
  // How far the map has come: its name, and when the grand project opens (or -1 once it is done).
  P.rank = function (n) { n = n === undefined ? this.tile() : n; return DATA.RANKS.filter(function (r) { return r[0] <= n; }).pop()[1]; };
  P.grandAt = function () {
    var all = this.region.tiles, i = all.map(function (t) { return !!t.grand; }).indexOf(true), last = all[all.length - 1];
    return this.grand ? -1 : i >= 0 ? i : Math.max(DATA.GRAND, all.length + (last.parts || []).length);
  };
  // What the ground there is best for. Land from older games has it worked out from its map.
  P.rich = function (c) {
    var t = this.region.tiles[this.zone[c]]; if (!t || !this.zone[c]) return '';
    if (t.rich === undefined) { var n = {}, best = ''; t.map.join('').split('').forEach(function (g) { if (MARK[g]) { n[g] = (n[g] || 0) + 1; if (!best || n[g] > n[best]) best = g; } }); t.rich = MARK[best] || ''; }
    return t.rich;
  };
  // Sends the trucks that built the last thing on to this one: a share for each good, once a road from somewhere that
  // makes it gets here. Says how many, and for what. Nothing moves unless go is set.
  P.moveOn = function (go) {
    var s = this, goods = Object.keys(s.stageNow().needs), all = s.crew.reduce(function (n, o) { return n + o.n; }, 0), out = { n: 0, goods: [] };
    if (!all || !s.free()) return out;
    goods.forEach(function (g) {
      if (s.sent.indexOf(g) >= 0) return;
      var from = Object.keys(s.buildings).map(Number).filter(function (c) { return BUILDINGS[s.buildings[c].kind].makes === g && s.leave(c, s.site) >= 0 && s.leave(s.site, c) >= 0; }), n = Math.min(s.free() - (go ? 0 : out.n), Math.ceil(all / goods.length), from.reduce(function (n, c) { return n + s.takesMore(c); }, 0));
      if (!from.length || n <= 0) return;
      if (go) { for (var i = 0, k = 0; i < n && k < 999; k++) if (s.addTruck(from[k % from.length], s.site, g)) i++; s.sent.push(g); }
      out.n += n; out.goods.push(g);
    });
    if (go && s.sent.length === goods.length) s.crew = [];
    return out;
  };
  // A step of a project is done. Trucks bringing what the next step doesn't need are free, to be sent on again.
  P.release = function (cell) {
    var s = this, b = s.buildings[cell], needs = s.stageNow().needs;
    function spare(good) { return !(b.stock[good] < (needs[good] || 0)); }
    s.crew = s.hauls.filter(function (h) { return h.to === cell && spare(h.good) && s.count(h); }).map(function (h) { return { from: h.from, good: h.good, n: s.count(h) }; }); s.sent = [];
    s.trucks.slice().forEach(function (t) {
      if (t.to !== cell || !spare(t.good)) return;
      if (t.cargo) t.quit = true; else s.drop(t); // A full one makes its delivery first.
    });
  };
  // One thing is built. Its trucks are free, and the next tile opens. Cells can have new numbers after this.
  P.advance = function (cell) {
    var s = this, i = s.siteOf(cell), bridge = !!WALLS[s.region.tiles[i].project];
    s.crew = s.hauls.filter(function (h) { return h.to === cell && s.count(h); }).map(function (h) { return { from: h.from, good: h.good, n: s.count(h) }; }); s.sent = [];
    s.trucks.slice().forEach(function (t) {
      if (t.to !== cell) return;
      if (t.cargo && !bridge) { t.quit = true; return; } // It delivers what it has first.
      if (t.cargo) s.scrapped[t.cargo]++;
      s.drop(t);
    });
    s.settle();
    if (bridge) s.spans.forEach(function (p) { if (p.i === i) for (var n = 1; n < p.cells.length; n++) { s.links[p.cells[n - 1] * 4 + p.d] = 1; s.links[p.cells[n] * 4 + (p.d + 2) % 4] = 1; } });
    s.mend();
  };

  // ---------- Bridges of your own ----------

  // Once one bridge is finished, the player can build more, over any water that is narrow enough. The site stands on the
  // first cell of water, so it never blocks a road along the bank. own: { id, cells from bank to bank, d, done, needs, was }.
  // A bank with trees on it is cleared if there is open land right behind. was: what the two banks were before.
  P.canBridge = function () { var now = this.tile(); return this.region.tiles.some(function (t, i) { return i < now && t.project === 'bridge'; }); };
  P.water = function (c) { return this.ground[c] === '~' && !this.locked(c); };
  P.bank = function (c, d) { return c >= 0 && !this.decks[c] && (this.open(c) || this.ground[c] === '-' && !this.locked(c) && this.next(c, d) >= 0 && this.open(this.next(c, d))); }; // d: away from the water.
  // From the bank at a, heading d: the cells to the far bank, or null.
  P.gap = function (a, d) {
    if (!this.bank(a, (d + 2) % 4)) return null;
    for (var c = this.next(a, d), out = [a]; c >= 0 && out.length <= WIDEST && this.water(c); c = this.next(c, d)) out.push(c);
    return out.length > 1 && this.bank(c, d) ? out.concat(c) : null;
  };
  // The shortest way over the water at c, from the bank that has more going on.
  P.crossing = function (c) {
    var s = this, best = null;
    if (!s.water(c)) return null;
    [0, 1].forEach(function (d) { for (var a = c, n = 0; n < WIDEST && a >= 0 && s.water(a); n++) a = s.next(a, d + 2); var g = s.gap(a, d); if (g && g.indexOf(c) > 0 && (!best || g.length < best.length)) best = g; });
    if (best && s.busy(best[best.length - 1]) > s.busy(best[0])) best.reverse();
    return best;
  };
  P.busy = function (a) { // Roads right here count most, then how many buildings can be reached.
    var s = this, seen = {}, todo = [a], n = s.isRoad(a) ? 1000 : 0; // A bank that needs clearing counts what is behind it.
    seen[a] = 1;
    while (todo.length) { var c = todo.pop(); for (var d = 0; d < 4; d++) { var b = s.next(c, d); if (b < 0 || seen[b]) continue; seen[b] = 1; if (s.buildings[b]) n++; if (s.open(b)) todo.push(b); } }
    return n;
  };
  P.price = function () { var k = 1 + this.own.length * DEARER, out = {}; Object.keys(CROSSING_COST).forEach(function (g) { out[g] = Math.round(CROSSING_COST[g] * k / 2) * 2; }); return out; };
  P.ownAt = function (c) { return this.own.filter(function (o) { return o.cells.indexOf(c) > 0 && o.cells.indexOf(c) < o.cells.length - 1; })[0] || null; };
  P.paint = function (cells, mark) { this.ground = this.ground.split('').map(function (g, c) { return cells.indexOf(c) >= 0 ? mark : g; }).join(''); this.rev++; };
  P.bridge = function (cells) {
    var s = this, before = s.design(), d = s.heading(cells[0], cells[1]), g = s.canBridge() && d >= 0 && s.gap(cells[0], d);
    if (!g || g.join() !== cells.join()) return null;
    s.stand({ id: s.ids++, cells: cells.slice(), d: d, done: false, needs: s.price(), was: [s.ground[cells[0]], s.ground[cells[cells.length - 1]]] });
    s.mend();
    return before;
  };
  // Puts one there: the site, or the whole bridge if it is done.
  P.stand = function (o) {
    var s = this, w = o.cells[1];
    if (s.own.indexOf(o) < 0) s.own.push(o);
    s.clearBanks(o);
    if (o.done) { s.deck(o); s.join(o); return; }
    s.paint([w], 'x'); s.put('crossing', w, o.needs);
    s.links[o.cells[0] * 4 + o.d] = 1; s.links[w * 4 + (o.d + 2) % 4] = 1;
  };
  P.clearBanks = function (o) { this.paint([0, o.cells.length - 1].filter(function (i, n) { return o.was[n] === '-'; }).map(function (i) { return o.cells[i]; }), '.'); };
  P.deck = function (o) { var s = this, over = o.cells.slice(1, -1); s.paint(over, '.'); over.forEach(function (c) { s.decks[c] = -1; }); };
  P.join = function (o) { for (var i = 1; i < o.cells.length; i++) { var a = o.cells[i - 1] * 4 + o.d, b = o.cells[i] * 4 + (o.d + 2) % 4; if (!this.links[a] || !this.links[b]) this.links[a] = this.links[b] = 1; } };
  P.finish = function (o) {
    var s = this, w = o.cells[1], b = s.buildings[w], heard = s.events.length;
    Object.keys(o.needs).forEach(function (g) { b.stock[g] -= o.needs[g]; s.used[g] += o.needs[g]; });
    s.vacate(w); o.done = true; s.stand(o); s.mend();
    s.events = s.events.slice(0, heard).concat(s.events.slice(heard).filter(function (e) { return e.type !== 'tow'; }), { type: 'bridged', cell: w });
  };
  P.unbridge = function (o) {
    var s = this;
    if (!o.done && s.buildings[o.cells[1]]) s.vacate(o.cells[1]);
    s.own.splice(s.own.indexOf(o), 1);
    o.cells.slice(1, -1).forEach(function (c) { delete s.decks[c]; for (var d = 0; d < 4; d++) { var n = s.next(c, d); s.links[c * 4 + d] = 0; if (n >= 0) s.links[n * 4 + (d + 2) % 4] = 0; } });
    s.paint(o.cells.slice(1, -1), '~');
    [0, o.cells.length - 1].forEach(function (i, n) { // The trees come back, unless another bridge lands there.
      var c = o.cells[i], other = null;
      if (o.was[n] !== '-') return;
      s.own.forEach(function (p) { [0, p.cells.length - 1].forEach(function (k, m) { if (p.cells[k] === c) { p.was[m] = '-'; other = p; } }); });
      if (other) return;
      for (var d = 0; d < 4; d++) { var b = s.next(c, d); s.links[c * 4 + d] = 0; if (b >= 0) s.links[b * 4 + (d + 2) % 4] = 0; }
      s.paint([c], '-');
    });
  };
  // Two trucks for each good a bridge site still needs, or three for a place that orders, from the nearest place with a road to it. Only counts them unless go is set.
  P.supply = function (c, go) {
    var s = this, b = s.buildings[c], n = 0, w = !b.needs && s.wants(b), needs = b.needs || {}, each = w ? 3 : 2;
    if (w) { needs = {}; needs[w.good] = Infinity; } // A place that orders goes on needing it.
    Object.keys(needs).forEach(function (g) {
      if (b.stock[g] >= needs[g] || s.trucks.some(function (t) { return t.to === c && t.good === g && !t.quit; })) return;
      var from = Object.keys(s.buildings).map(Number).filter(function (f) { return BUILDINGS[s.buildings[f].kind].makes === g && s.takesMore(f) && s.leave(f, c) >= 0 && s.leave(c, f) >= 0; }).sort(function (p, q) { return s.route(p, c).length - s.route(q, c).length; })[0];
      if (from === undefined) return;
      for (var i = 0, most = Math.min(each, s.takesMore(from)); i < most && s.free() - (go ? 0 : n) > 0; i++) { if (go) s.addTruck(from, c, g); n++; }
    });
    return n;
  };

  // ---------- The map ----------

  P.spot = function (c) { return !this.locked(c) && SPOT[this.ground[c]] || ''; };
  P.open = function (c) { return (this.ground[c] === '.' || this.ground[c] === 'm') && !this.locked(c); };
  // Mud, until there is gravel on it.
  P.mud = function (c) { return this.ground[c] === 'm' && !this.gravel[c] && !this.over[c]; };
  P.loads = function () { var s = this, now = s.tile(); return s.region.tiles.reduce(function (n, t, i) { return n + (i <= now && t.map && !t.part && t.map.join('').indexOf('m') >= 0 ? LOADS : 0); }, 0) - Object.keys(s.gravel).length; };
  // Lays gravel on the muddy road at c and on along it, as far as it goes. On gravel, takes it all up again.
  P.pave = function (c) {
    var s = this, before = s.design(), up = !!s.gravel[c], todo = [c], seen = {}, any = false;
    if (s.ground[c] !== 'm' || !s.isRoad(c)) return null;
    seen[c] = 1;
    while (todo.length) {
      var o = todo.shift();
      if (up) delete s.gravel[o]; else if (!s.gravel[o] && s.mud(o)) { if (s.loads() <= 0) break; s.gravel[o] = 1; }
      any = true;
      for (var d = 0; d < 4; d++) { var n = s.next(o, d); if (n >= 0 && s.link(o, d) && !seen[n] && s.ground[n] === 'm' && s.isRoad(n) && !!s.gravel[n] === up) { seen[n] = 1; todo.push(n); } }
    }
    if (s.design().gravel === before.gravel) any = false;
    if (any) s.mend();
    return any ? before : null;
  };
  P.next = function (c, d) {
    var x = c % this.W + DX[d], y = ((c / this.W) | 0) + DY[d];
    return x < 0 || y < 0 || x >= this.W || y >= this.H ? -1 : y * this.W + x;
  };
  P.heading = function (a, b) { for (var d = 0; d < 4; d++) if (this.next(a, d) === b) return d; return -1; };
  P.link = function (c, d) { return this.links[c * 4 + d]; };
  P.ways = function (c) { var n = 0; for (var d = 0; d < 4; d++) if (this.links[c * 4 + d]) n++; return n; };
  P.isRoad = function (c) { return this.open(c) && this.ways(c) > 0; };
  P.junction = function (c) { return !this.over[c] && this.ways(c) > 2; };
  P.oneway = function (c, d) { var b = this.next(c, d); return b >= 0 && this.links[c * 4 + d] + this.links[b * 4 + (d + 2) % 4] === 3; };
  // One way only, so nothing comes the other way and trucks can go faster.
  P.fast = function (c) { var k = c * 4, l = this.links; return (l[k] === 2 || l[k + 1] === 2 || l[k + 2] === 2 || l[k + 3] === 2) && !this.over[c] && !this.junction(c); };
  P.stageNow = function () { return this.region.stages[Math.min(this.stage, this.region.stages.length - 1)]; };
  P.unlocked = function (what) { return this.region.stages.slice(0, this.stage + 1).some(function (g) { return g.unlock.indexOf(what) >= 0; }); };

  // ---------- Building ----------

  P.put = function (kind, c, needs) {
    var K = BUILDINGS[kind], b = { kind: kind, cell: c, stock: {}, busy: 0, yard: [] };
    if (K.makes) b.stock[K.makes] = 0;
    Object.keys(K.from || {}).forEach(function (g) { b.stock[g] = 0; });
    if (K.cross) { b.needs = needs; Object.keys(needs).forEach(function (g) { b.stock[g] = 0; }); }
    if (K.site) this.region.tiles[this.siteOf(c)].stages.forEach(function (g) { Object.keys(g.needs).forEach(function (n) { b.stock[n] = 0; }); });
    return this.buildings[c] = b;
  };
  P.choices = function (c) {
    var s = this, spot = s.spot(c);
    if (!spot || s.buildings[c]) return [];
    return Object.keys(BUILDINGS).filter(function (k) { return BUILDINGS[k].on === spot && s.unlocked(k); });
  };
  P.build = function (kind, c) {
    if (this.choices(c).indexOf(kind) < 0) return false;
    this.put(kind, c); this.fields = {};
    return true;
  };

  // A way for a road from a to b, around whatever is in the way: short, with few turns.
  P.trace = function (a, b, from) {
    var s = this, best = {}, open = [[0, a, from === undefined ? -1 : from, null]], end = null;
    if (a === b) return [];
    // Crossing another road straight is fine. Turning on one that isn't part of this line would join it by accident.
    function brush(o, d) { return o[1] !== a && s.isRoad(o[1]) && !(s.link(o[1], (o[2] + 2) % 4) && s.link(o[1], d)); }
    while (open.length) {
      open.sort(function (p, q) { return p[0] - q[0]; });
      var o = open.shift(), key = o[1] * 5 + o[2] + 1;
      if (best[key]) continue;
      best[key] = 1;
      if (o[1] === b) { end = o; break; }
      if (o[1] !== a && !s.open(o[1])) continue;
      for (var d = 0; d < 4; d++) {
        var n = s.next(o[1], d);
        if (n >= 0 && (s.open(n) || n === b && s.spot(n))) open.push([o[0] + 1 + (o[2] >= 0 && o[2] !== d ? 0.2 + (brush(o, d) ? 1.5 : 0) : 0), n, d, o]);
      }
    }
    var out = [];
    for (; end && end[3]; end = end[3]) out.unshift(end[1]);
    return out;
  };

  // cells is a line of neighbors. Drawing over a road joins it, and leaves its direction alone.
  P.draw = function (cells, over) {
    var s = this, before = s.design(), any = false, part = [];
    if (!cells.some(function (c) { return s.water(c); })) return s.pour(cells, over);
    for (var i = 0; i < cells.length; i++) { // Over water it plans a bridge, with road on both sides.
      if (!s.water(cells[i])) { part.push(cells[i]); continue; }
      for (var j = i; j < cells.length && s.water(cells[j]);) j++;
      if (part.length > 1 && s.pour(part, over)) any = true;
      if (i && j < cells.length && s.bridge(cells.slice(i - 1, j + 1))) any = true;
      part = []; i = j - 1;
    }
    if (part.length > 1 && s.pour(part, over)) any = true;
    return any ? before : null;
  };
  P.pour = function (cells, over) {
    var s = this, i, was = s.links.slice(), old = {}, before = s.design();
    cells.forEach(function (c) { old[c] = s.ways(c); });
    for (i = 1; i < cells.length; i++) {
      var d = s.heading(cells[i - 1], cells[i]);
      if (d < 0 || !s.passable(cells[i - 1]) || !s.passable(cells[i]) || s.spot(cells[i - 1]) && s.spot(cells[i])) return null;
      if (!s.link(cells[i - 1], d)) { s.links[cells[i - 1] * 4 + d] = 1; s.links[cells[i] * 4 + (d + 2) % 4] = 1; }
    }
    if (over) for (i = 1; i < cells.length - 1; i++) if (old[cells[i]] === 2 && s.canOver(cells[i]) && s.spare() > 0) s.over[cells[i]] = s.heading(cells[i - 1], cells[i]) % 2 + 1;
    if (was.join() === s.links.join()) return null;
    s.mend();
    return before;
  };
  // What drawing this line would do to the roads already there: where they would join, and where it would go over.
  P.plan = function (cells, over) {
    var s = this, left = s.spare(), out = { joins: [], overs: [] };
    cells.forEach(function (c, i) {
      if (!s.open(c) || !s.isRoad(c) || s.over[c]) return;
      var d = i ? s.heading(cells[i - 1], c) : -1, e = i < cells.length - 1 ? s.heading(c, cells[i + 1]) : -1, was = s.ways(c), more = 0;
      if (d >= 0 && !s.link(c, (d + 2) % 4)) more++;
      if (e >= 0 && !s.link(c, e)) more++;
      if (!more || was + more < 3) return;
      if (over && was === 2 && more === 2 && left > 0) { left--; out.overs.push(c); } else out.joins.push(c);
    });
    return out;
  };
  P.passable = function (c) { return c >= 0 && (this.open(c) || !!this.spot(c)); };

  // The finished bridge is the only way over the river, so it always runs both ways.
  P.onSpan = function (c) { return this.spans.some(function (p) { return p.cells.indexOf(c) >= 0; }); };
  P.bothWays = function () {
    var l = this.links;
    this.spans.forEach(function (p) { for (var i = 1; i < p.cells.length; i++) { var a = p.cells[i - 1] * 4 + p.d, b = p.cells[i] * 4 + (p.d + 2) % 4; if (l[a] && l[b]) l[a] = l[b] = 1; } });
  };
  // Runs a stretch of road one way, along the line of tiles given.
  P.direct = function (cells) {
    var before = this.design(), any = false;
    for (var i = 1; i < cells.length; i++) {
      var a = cells[i - 1], b = cells[i], d = this.heading(a, b);
      if (d < 0 || !this.link(a, d) || this.onSpan(a) && this.onSpan(b)) continue;
      if (this.link(a, d) !== 1 || this.link(b, (d + 2) % 4) !== 2) any = true;
      this.links[a * 4 + d] = 1; this.links[b * 4 + (d + 2) % 4] = 2;
    }
    if (any) this.mend();
    return any ? before : null;
  };
  // The road through a tile, as far as the next junction or building each way.
  P.stretch = function (c) {
    var s = this, line = [c], ends = [], d;
    if (!s.isRoad(c) || s.junction(c) || s.onSpan(c)) return [];
    for (d = 0; d < 4; d++) if (s.link(c, d)) ends.push(d);
    if (s.over[c]) ends = s.over[c] === 1 ? [0, 2] : [1, 3];
    ends.forEach(function (d, side) {
      var at = c, go = d;
      for (var i = 0; i < s.size; i++) {
        at = s.next(at, go);
        if (at === c) return;
        if (side) line.unshift(at); else line.push(at);
        if (!s.open(at) || s.junction(at) || s.onSpan(at) || s.ways(at) < 2) return;
        if (!s.over[at]) for (var e = 0; e < 4; e++) if (s.link(at, e) && e !== (go + 2) % 4) { go = e; break; }
      }
    });
    return line;
  };
  // Tapping a road: both ways, one way, the other way, and round again.
  P.turn = function (c) {
    var s = this, line = s.stretch(c), before = s.design();
    if (line.length < 2) return null;
    var at = Math.max(1, line.indexOf(c)), a = line[at - 1], b = line[at], d = s.heading(a, b), now = s.link(a, d) * 10 + s.link(b, (d + 2) % 4);
    if (now === 12) s.direct(line.slice().reverse());
    else if (now === 11) s.direct(line);
    else for (var i = 1; i < line.length; i++) { d = s.heading(line[i - 1], line[i]); s.links[line[i - 1] * 4 + d] = s.links[line[i] * 4 + (d + 2) % 4] = 1; }
    s.mend();
    return before;
  };

  P.overs = function () {
    var s = this, now = s.tile(), lands = s.region.tiles.filter(function (t, i) { return i <= now && (!t.part || i < s.plain); }).length;
    return s.region.overpasses * lands + Math.floor(s.met / EXTRA) + s.gift('over');
  };
  P.spare = function () { return this.overs() - Object.keys(this.over).length; };
  P.canOver = function (c) { return this.open(c) && this.ways(c) === 4; };
  P.overpass = function (c) {
    if (!this.over[c] && (!this.canOver(c) || !this.spare())) return null;
    var before = this.design();
    if (this.over[c]) delete this.over[c]; else this.over[c] = 1;
    this.mend();
    return before;
  };

  // Takes the road off a tile, or the building off a spot. Everything comes back.
  P.remove = function (cells) {
    var s = this, before = s.design(), any = false;
    cells.forEach(function (c) {
      if (s.buildings[c]) { if (cells.length === 1 && s.clear(c)) any = true; return; }
      if (!s.open(c)) return;
      for (var d = 0; d < 4; d++) if (s.link(c, d)) { any = true; s.links[c * 4 + d] = 0; s.links[s.next(c, d) * 4 + (d + 2) % 4] = 0; }
    });
    if (any) s.mend();
    return any ? before : null;
  };
  // Clearing along a line follows that road alone. A road it crosses stays, and so does a junction it starts or ends at.
  // For each tile: the arms that go, or null for all of it.
  P.rubbed = function (cells) {
    var s = this, out = [];
    cells.forEach(function (c, i) {
      if (!s.isRoad(c)) return;
      var d = i ? s.heading(c, cells[i - 1]) : -1, e = i < cells.length - 1 ? s.heading(c, cells[i + 1]) : -1, arms = [d, e].filter(function (k) { return k >= 0 && s.link(c, k); });
      var ends = cells.length > 1 && (!i || i === cells.length - 1);
      out.push({ c: c, arms: (s.junction(c) || s.over[c]) && (ends ? arms.length === 1 : arms.length === 2 && s.ways(c) === 4 && (d + 2) % 4 === e) ? arms : null });
    });
    return out;
  };
  P.rub = function (cells) {
    var s = this, before = s.design(), list = s.rubbed(cells);
    list.forEach(function (r) {
      (r.arms || [0, 1, 2, 3]).forEach(function (d) { if (s.link(r.c, d)) { s.links[r.c * 4 + d] = 0; s.links[s.next(r.c, d) * 4 + (d + 2) % 4] = 0; } });
    });
    if (list.length) s.mend();
    return list.length ? before : null;
  };
  P.clear = function (c) {
    var s = this, b = s.buildings[c];
    if (!b || BUILDINGS[b.kind].site) return false;
    if (BUILDINGS[b.kind].cross) { s.unbridge(s.ownAt(c)); s.fields = {}; return true; }
    return s.vacate(c);
  };
  // The building goes, and its trucks are free or take their loads back.
  P.vacate = function (c) {
    var s = this, b = s.buildings[c];
    delete s.buildings[c];
    Object.keys(b.stock).forEach(function (g) { s.scrapped[g] += b.stock[g]; });
    s.hauls.filter(function (h) { return h.from === c || h.to === c; }).forEach(function (h) {
      s.trucks.slice().forEach(function (t) {
        if (t.haul !== h.id) return;
        var inside = t.at === c;
        t.quit = true;
        // A full truck takes its load on, or back if there is nowhere to take it.
        if (!t.cargo || inside) { if (t.cargo) s.scrapped[t.cargo]++; s.drop(t); }
        else if (t.dest === c && h.to === c && s.buildings[h.from]) t.dest = h.from;
        else if (t.dest === c) { s.scrapped[t.cargo]++; s.drop(t); }
      });
    });
    s.fields = {};
    return true;
  };

  // What the player laid out, for undo: roads, overpasses, buildings and trucks for each haul.
  P.design = function () {
    var s = this, b = {};
    Object.keys(s.buildings).forEach(function (c) { b[c] = s.buildings[c].kind; });
    return { own: JSON.stringify(s.own), gravel: Object.keys(s.gravel).join(), links: s.links.slice(), over: JSON.parse(JSON.stringify(s.over)), buildings: b, hauls: s.hauls.map(function (h) { return [h.from, h.to, h.good, s.count(h)]; }) };
  };
  P.restore = function (was) {
    var s = this, own = JSON.parse(was.own || '[]');
    s.own.slice().forEach(function (o) { if (!own.some(function (w) { return w.id === o.id; })) s.unbridge(o); });
    own.forEach(function (w) { if (!s.own.some(function (o) { return o.id === w.id; })) s.stand(w); });
    Object.keys(s.buildings).forEach(function (c) { if (!was.buildings[c]) s.clear(+c); });
    Object.keys(was.buildings).forEach(function (c) { if (!s.buildings[c] && was.buildings[c] !== 'crossing') s.put(was.buildings[c], +c); });
    s.links = was.links.slice(); s.own.forEach(function (o) { if (o.done && !own.some(function (w) { return w.id === o.id && w.done; })) s.join(o); }); s.over = JSON.parse(JSON.stringify(was.over)); s.gravel = {}; (was.gravel || '').split(',').forEach(function (c) { if (c) s.gravel[c] = 1; });
    was.hauls.forEach(function (h) { while (s.count(s.haul(h[0], h[1], h[2])) < h[3] && s.free() > 0) if (!s.addTruck(h[0], h[1], h[2])) break; });
    s.mend();
  };

  // After any change: trucks whose road went from under them are towed back to where they load.
  P.mend = function () {
    var s = this;
    s.fields = {}; s.rev++; s.bothWays();
    Object.keys(s.over).forEach(function (c) { if (!s.canOver(+c)) delete s.over[c]; });
    Object.keys(s.gravel).forEach(function (c) { if (!s.isRoad(+c)) delete s.gravel[c]; });
    s.trucks.forEach(function (t) {
      if (!t.cur) return;
      var last = null, ok = [t.cur].concat(t.q).every(function (n) {
        var fine = n.gate || n.out ? !!s.buildings[n.c] : s.isRoad(n.c) && n.n === s.node(n.c, n.d, n.k);
        if (last && last.c !== n.c && !s.link(last.c, s.heading(last.c, n.c))) fine = false;
        last = n;
        return fine;
      });
      if (!ok) s.tow(t);
      else if (t.plan && last && s.link(last.c, t.plan.out) !== 1) t.plan = null;
    });
  };
  P.tow = function (t) {
    var p = this.where(t), b = this.buildings[t.cargo && t.dest === t.from ? t.dest : t.from] || this.buildings[t.dest];
    this.letGo(t);
    this.events.push({ type: 'tow', x: p[0], y: p[1] });
    if (!b) { if (t.cargo) this.scrapped[t.cargo]++; this.drop(t); return; }
    t.at = b.cell; t.cur = t.plan = null; t.q = []; t.p = 0; t.gate = 0; t.sq = false; t.since = -1; t.why = ''; t.block = 0; t.v = 0; t.held = false;
    b.yard.push(t.id);
  };
  P.letGo = function (t) { for (var n in this.hold) if (this.hold[n] === t.id) delete this.hold[n]; };
  P.drop = function (t) {
    this.letGo(t);
    if (t.at >= 0 && this.buildings[t.at]) this.buildings[t.at].yard = this.buildings[t.at].yard.filter(function (i) { return i !== t.id; });
    this.trucks.splice(this.trucks.indexOf(t), 1);
  };

  // ---------- Hauls ----------

  P.fleet = function () { var n = this.bonus; for (var i = 0; i <= Math.min(this.stage, this.region.stages.length - 1); i++) n += this.region.stages[i].trucks; return n; };
  P.free = function () { return this.fleet() - this.trucks.filter(function (t) { return !t.quit; }).length; };
  P.haul = function (from, to, good) {
    var h = this.hauls.filter(function (h) { return h.from === from && h.to === to && h.good === good; })[0];
    if (!h) this.hauls.push(h = { id: this.ids++, from: from, to: to, good: good });
    return h;
  };
  P.count = function (h) { return this.trucks.filter(function (t) { return t.haul === h.id && !t.quit; }).length; };
  P.takes = function (b, good) {
    var K = BUILDINGS[b.kind];
    if (K.cross) return !!b.needs[good];
    return K.site ? b.cell === this.site ? this.region.tiles[this.tile()].stages.some(function (g) { return g.needs[good]; }) : (this.wants(b) || {}).good === good : !!(K.from && K.from[good]);
  };
  // Everywhere this building's goods could go.
  P.options = function (c) {
    var s = this, b = s.buildings[c], good = b && BUILDINGS[b.kind].makes;
    if (!good) return [];
    var list = Object.keys(s.buildings).map(Number).filter(function (to) { return to !== c && s.takes(s.buildings[to], good); }).map(function (to) {
      return { from: c, to: to, good: good, trucks: s.hauls.reduce(function (n, h) { return n + (h.from === c && h.to === to ? s.count(h) : 0); }, 0), there: s.leave(c, to) >= 0, back: s.leave(to, c) >= 0 };
    });
    list.forEach(function (o) { o.road = o.there && o.back; });
    return list;
  };
  P.addTruck = function (from, to, good) {
    var a = this.buildings[from], b = this.buildings[to];
    if (!a || !b || this.free() <= 0 || BUILDINGS[a.kind].makes !== good || !this.takes(b, good) || !this.takesMore(from)) return false;
    // One that was told to stop is still out there: it stays on instead.
    var h = this.haul(from, to, good), back = this.trucks.filter(function (t) { return t.haul === h.id && t.quit && t.dest === to; })[0];
    if (back) { back.quit = false; return true; }
    var t = { id: this.ids++, haul: h.id, from: from, to: to, good: good, cargo: '', dest: from, at: from, cur: null, q: [], p: 0, v: 0, plan: null, gate: 0, since: -1, why: '', block: 0, sq: false, quit: false };
    this.trucks.push(t); a.yard.push(t.id);
    return true;
  };
  P.takeTruck = function (from, to, good) {
    var h = this.haul(from, to, good), mine = this.trucks.filter(function (t) { return t.haul === h.id && !t.quit; });
    if (!mine.length) return false;
    mine.sort(function (a, b) { return (a.cargo ? 2 : a.cur ? 1 : 0) - (b.cargo ? 2 : b.cur ? 1 : 0); });
    if (mine[0].cargo) mine[0].quit = true; else this.drop(mine[0]); // A full one makes its delivery first.
    return true;
  };

  // ---------- Finding the way ----------

  // The road trucks take from one building to another, tile by tile.
  P.route = function (from, to) {
    var d = this.leave(from, to), c = from, out = [from];
    while (d >= 0 && out.length < 400) { c = this.next(c, d); out.push(c); if (c === to) return out; d = this.choose(c, d, to); }
    return [];
  };

  // What is the matter with a junction, going by the ways its trucks take:
  // 'tight' is a one-way loop too small to hold them, 'offset' two side roads that should meet, 'straight' a crossing that could be an overpass.
  P.knot = function (c) {
    var s = this, all = 0, across = 0, axis = [0, 0], turns = 0;
    if (!s.junction(c)) return null;
    for (var x = 0; x < 2; x++) for (var y = 0; y < 2; y++) {
      var a = c - x - y * s.W, ring = [a, a + 1, a + s.W + 1, a + s.W];
      if (a < 0 || ring.some(function (n) { return n >= s.size; })) continue;
      var round = ring.map(function (n, i) { return s.next(n, i) === ring[(i + 1) % 4] && s.oneway(n, i) ? s.link(n, i) : 0; });
      if (round[0] && round.every(function (k) { return k === round[0]; }) && ring.filter(function (n) { return s.junction(n); }).length > 2) return { why: 'tight' };
    }
    function stem(n) { for (var d = 0; d < 4; d++) if (s.junction(n) && s.ways(n) === 3 && !s.link(n, (d + 2) % 4)) return d; return -1; }
    var side = stem(c);
    function offset(way, i) { // Out of this side road, along a little, and into one on the other side.
      if (side < 0 || !i || way[i - 1] !== s.next(c, side)) return false;
      for (var k = i + 1; k < way.length - 1 && k < i + 5; k++) if (stem(way[k]) === (side + 2) % 4 && way[k + 1] === s.next(way[k], (side + 2) % 4)) return true;
      return false;
    }
    s.hauls.forEach(function (h) {
      var n = s.count(h);
      if (n) [s.route(h.from, h.to), s.route(h.to, h.from)].forEach(function (way) {
        var i = way.indexOf(c);
        if (i < 1 || i > way.length - 2) return;
        var d = s.heading(way[i - 1], c);
        all += n;
        if (d === s.heading(c, way[i + 1])) axis[d % 2] += n; else turns += n;
        if (offset(way, i) || offset(way.slice().reverse(), way.length - 1 - i)) across += n;
      });
    });
    if (all && across >= all * 0.4) return { why: 'offset' };
    if (s.canOver(c) && axis[0] && axis[1] && axis[0] + axis[1] >= all * 0.6) return { why: 'straight', turns: turns };
    return null;
  };

  P.cost = function (c, turn, out) { // Seconds to drive from one tile to the next.
    return 1 / ((this.fast(c) ? SPEED * FLOWING : SPEED) * (this.mud(c) ? MIRE : 1) * this.perk(c, 'speed')) + (this.junction(c) ? 0.5 / this.perk(c, 'cross') + (turn === 3 ? 0.25 : 0) : 0) + (turn === 2 ? UTURN : 0) + this.felt[c * 4 + out];
  };
  // For every tile and heading, how long it is to a building. Slow spots count, so trucks spread over the roads you give them.
  P.field = function (dest) {
    var s = this, F = s.fields[dest];
    if (F) return F;
    F = s.fields[dest] = new Float64Array(s.size * 4).fill(FAR);
    var heap = [];
    function push(k, v) { var i = heap.length, up; heap.push([k, v]); while (i && heap[up = (i - 1) >> 1][1] > heap[i][1]) { var x = heap[up]; heap[up] = heap[i]; heap[i] = x; i = up; } }
    function pop() {
      var top = heap[0], end = heap.pop(), i = 0, k;
      if (heap.length) { heap[0] = end; while ((k = i * 2 + 1) < heap.length) { if (k + 1 < heap.length && heap[k + 1][1] < heap[k][1]) k++; if (heap[k][1] >= heap[i][1]) break; var x = heap[k]; heap[k] = heap[i]; heap[i] = x; i = k; } }
      return top;
    }
    function relax(b, out, value) { // value: from having driven into tile b with this heading.
      var c = s.next(b, (out + 2) % 4);
      if (c < 0 || s.link(c, out) !== 1 || !s.open(c)) return;
      for (var d = 0; d < 4; d++) {
        if (s.over[c] && d !== out) continue;
        var v = value + s.cost(c, (out - d + 4) % 4, out);
        if (v < F[c * 4 + d] - 1e-9) { F[c * 4 + d] = v; push(c * 4 + d, v); }
      }
    }
    for (var d = 0; d < 4; d++) relax(dest, d, 0);
    while (heap.length) { var o = pop(); if (o[1] <= F[o[0]]) relax((o[0] / 4) | 0, o[0] % 4, o[1]); }
    return F;
  };
  // Which way to go on from tile c, having come in with heading d. -1 if there is no way.
  P.choose = function (c, d, dest) {
    var F = this.field(dest), best = -1, least = FAR;
    for (var out = 0; out < 4; out++) {
      if (this.link(c, out) !== 1 || this.over[c] && out !== d) continue;
      var b = this.next(c, out), v = this.cost(c, (out - d + 4) % 4, out) + (b === dest ? 0 : this.open(b) ? F[b * 4 + out] : FAR);
      if (v < least) { least = v; best = out; }
    }
    return best;
  };
  P.leave = function (c, dest) {
    var F = this.field(dest), best = -1, least = FAR;
    for (var out = 0; out < 4; out++) if (this.link(c, out) === 1) {
      var b = this.next(c, out), v = this.open(b) ? F[b * 4 + out] + this.felt[c * 4 + out] : FAR;
      if (v < least) { least = v; best = out; }
    }
    return best;
  };

  // ---------- Driving ----------

  P.node = function (c, d, k) { return c * 8 + (this.over[c] ? d % 2 * 4 : 0) + ((4 - d) % 4 + k) % 4; };
  P.place = function (n) { // Where a truck is, once it reaches a step.
    var x = n.c % this.W + 0.5, y = ((n.c / this.W) | 0) + 0.5;
    if (n.gate || n.out) { var f = n.gate ? -0.3 : 0.3; return [x + DX[n.d] * f - DY[n.d] * 0.25, y + DY[n.d] * f + DX[n.d] * 0.25]; }
    var o = OFFSET[((4 - n.d) % 4 + n.k) % 4];
    return [x + o[0], y + o[1]];
  };
  P.where = function (t) {
    if (!t.cur) return [t.at % this.W + 0.5, ((t.at / this.W) | 0) + 0.5];
    var a = this.place(t.cur), b = t.q[0] && this.place(t.q[0]);
    return b ? [a[0] + (b[0] - a[0]) * t.p, a[1] + (b[1] - a[1]) * t.p] : a;
  };
  P.step1 = function (c, d, k) { return { c: c, d: d, k: k, n: this.node(c, d, k) }; };
  P.entry = function (c, out, lane) {
    var b = this.next(c, out);
    return this.open(b) ? this.step1(b, out, lane ? 3 : 0) : { c: b, d: out, n: b * 8 + out, gate: true };
  };
  function across(k, turn, lane) {
    if (k === 0 || k === 3) return ACROSS[k ? 1 : 0][turn][lane];
    if (lane) return null;
    var to = [1, 0, 3, 2][turn], path = [k];
    while (k !== to) path.push(k = (k + 1) % 4);
    return path;
  }

  // The steps a truck could claim next, best first. Null if there is no road to where it's going.
  P.ahead = function (t, at, plan) {
    var s = this, list = [];
    function lanes(c, out, first) { return s.oneway(c, out) ? [first, 1 - first] : [0]; }
    function cross(c, d, k, from) { // All the way over a junction.
      var out = s.choose(c, d, t.dest);
      if (out < 0) return false;
      lanes(c, out, k === 3 ? 1 : 0).forEach(function (lane) {
        var path = across(k, (out - d + 4) % 4, lane);
        if (path) list.push({ steps: path.slice(from).map(function (q) { return s.step1(c, d, q); }).concat([s.entry(c, out, lane)]), plan: null, junction: c });
      });
      return true;
    }
    if (!plan) {
      if (s.junction(at.c) && !t.sq) return cross(at.c, at.d, at.k, 1) ? list : null;
      var out = s.choose(at.c, at.d, t.dest);
      if (out < 0) return null;
      lanes(at.c, out, at.k === 3 ? 1 : 0).forEach(function (lane) {
        var path = across(at.k, (out - at.d + 4) % 4, lane);
        if (!path) return;
        if (path.length > 1) list.push({ steps: [s.step1(at.c, at.d, path[1])], plan: { out: out, lane: lane, more: path.slice(2) } });
        else list = list.concat(s.ahead(t, at, { out: out, lane: lane, more: [] }) || []);
      });
      return list.length ? list : null;
    }
    if (plan.more.length) return [{ steps: [s.step1(at.c, at.d, plan.more[0])], plan: { out: plan.out, lane: plan.lane, more: plan.more.slice(1) } }];
    var b = s.next(at.c, plan.out);
    if (!s.open(b)) return b === t.dest ? [{ steps: [s.entry(at.c, plan.out, 0)], plan: null }] : null;
    var ok = true;
    lanes(at.c, plan.out, plan.lane).forEach(function (lane) {
      if (s.junction(b) && !t.sq) ok = cross(b, plan.out, lane ? 3 : 0, 0) && ok;
      else if (s.field(t.dest)[b * 4 + plan.out] >= FAR) ok = false;
      else list.push({ steps: [s.entry(at.c, plan.out, lane)], plan: null });
    });
    return ok && list.length ? list : null;
  };

  P.claim = function (t, wanted) {
    var s = this, at = t.q.length ? t.q[t.q.length - 1] : t.cur;
    if (at.gate) return;
    var list = s.ahead(t, at, t.plan), i, j, n, who, stop = null;
    if (!list && t.plan && !at.out) { t.plan = null; list = s.ahead(t, at, null); } // The road ahead went: think again from here.
    if (t.since < 0) t.since = s.time;
    if (!list || !list.length) { t.why = 'road'; t.block = 0; return; }
    for (i = 0; i < list.length; i++) {
      var o = list[i], bad = null;
      for (j = 0; j < o.steps.length && !bad; j++) {
        n = o.steps[j].n; who = s.hold[n];
        if (who === t.id) who = 0;
        if (!who && !t.sq && wanted[n] && wanted[n] !== t.id) who = wanted[n];
        if (who) bad = { who: who, step: o.steps[j], last: j === o.steps.length - 1 };
      }
      if (!bad) {
        var e = at.c * 4 + (t.plan ? t.plan.out : at.d);
        s.delay[e] += (s.time - t.since - s.delay[e]) * 0.2;
        o.steps.forEach(function (p) { s.hold[p.n] = t.id; t.q.push(p); });
        t.plan = o.plan; t.since = -1; t.why = ''; t.block = 0;
        return;
      }
      if (!stop) stop = { o: o, bad: bad };
    }
    var end = stop.o.steps[stop.o.steps.length - 1];
    t.block = stop.bad.who;
    t.why = stop.bad.step.gate ? 'gate' : stop.o.junction === undefined ? 'ahead' : stop.bad.last ? 'exit' : 'junction';
    t.spot = stop.bad.step.gate ? stop.bad.step.c : stop.o.junction === undefined ? at.c : stop.o.junction;
    // First in line for a junction with a clear way out: nobody cuts in.
    if (stop.o.junction !== undefined && !s.hold[end.n]) stop.o.steps.forEach(function (p) { if (!wanted[p.n]) wanted[p.n] = t.id; });
  };

  P.drive = function (t) {
    if (!t.q.length) { t.v = 0; return; }
    var s = this, a = s.place(t.cur), to = t.q[0], b = s.place(to), dx = b[0] - a[0], dy = b[1] - a[1], length = Math.sqrt(dx * dx + dy * dy); // Not hypot, which can differ in the last digit from one browser to another.
    var top = SPEED * (1 + s.gift('speed')) * (t.cargo ? LOADED : 1) * (t.sq && !(t.clear >= 2 && !s.junction(to.c)) ? SQUEEZE : to.gate ? 1 : s.junction(to.c) ? CROSSING * s.perk(to.c, 'cross') : s.fast(to.c) ? FLOWING : 1) * (to.gate ? 1 : (s.mud(to.c) ? MIRE : 1) * s.perk(to.c, 'speed'));
    if (t.q.length === 1 && t.since >= 0) top = Math.min(top, SPEED * (0.25 + (1 - t.p) * 0.9)); // Nowhere to go next: slow down.
    t.v = t.v < top ? Math.min(top, t.v + 3.6 * STEP) : Math.max(top, t.v - 9 * STEP);
    t.p += t.v * STEP / length;
    if (t.p > LET_GO && s.hold[t.cur.n] === t.id && !t.q.some(function (n) { return n.n === t.cur.n; })) delete s.hold[t.cur.n];
    if (t.p < 1) return;
    var from = t.cur.c;
    t.cur = t.q.shift(); t.p = t.q.length ? Math.min(0.9, (t.p - 1)) : 0;
    if (t.sq) s.unsqueeze(t, from);
    if (t.cur.gate) { t.gate = GATE / (1 + s.gift('load')); t.at = t.cur.c; t.v = 0; t.since = -1; t.why = ''; }
  };

  // Squeezing lasts until a truck stops off a junction with nothing claimed. One that never has to stop, as on a
  // one-way road, would crawl for good, so two tiles without waiting give it its speed back, except on a junction.
  // It keeps its right to squeeze through, or the same ring forms again.
  P.unsqueeze = function (t, from) {
    var s = this, mid = s.junction(t.cur.c) || t.q.some(function (n) { return !n.gate && s.junction(n.c); });
    if (!t.cur.gate && !t.q.length && !t.plan && !s.junction(t.cur.c)) t.sq = false;
    if (!t.sq || t.since >= 0) t.clear = 0;
    else if (t.cur.c !== from) t.clear = (t.clear || 0) + 1;
  };

  // Rings of trucks that all wait for each other.
  P.unlock = function () {
    var s = this, by = {}, seen = {};
    s.trucks.forEach(function (t) { by[t.id] = t; });
    s.trucks.forEach(function (t) {
      if (!t.cur || t.q.length || !t.block || s.time - t.since < PATIENCE || seen[t.id]) return;
      var line = [], o = t;
      while (o && !o.q.length && o.block && line.indexOf(o) < 0) { line.push(o); o = by[o.block]; }
      if (!o || line.indexOf(o) < 0) return;
      var ring = line.slice(line.indexOf(o));
      ring.forEach(function (r) { seen[r.id] = 1; });
      var road = ring.filter(function (r) { return r.cur; });
      if (!road.length) return;
      // One in a yard can be part of it by being next in line. It holds nothing, so the others stop waiting for it.
      if (!ring.every(function (r) { return r.cur && r.sq; })) {
        ring.forEach(function (r) { r.sq = !!r.cur; r.clear = 0; });
        s.events.push({ type: 'gridlock', cell: road[0].cur.c, count: ring.length });
        return;
      }
      // Squeezing already, so each waits for just one quarter: they all move up together.
      var moves = ring.map(function (r) { return (s.ahead(r, r.cur, r.plan) || [])[0]; });
      if (!moves.every(function (m, i) { return m && m.steps.length === 1 && s.hold[m.steps[0].n] === ring[(i + 1) % ring.length].id; })) return;
      ring.forEach(function (r, i) { r.q.push(moves[i].steps[0]); r.plan = moves[i].plan; r.since = -1; r.why = ''; r.block = 0; });
      ring.forEach(function (r) { s.hold[r.q[0].n] = r.id; });
    });
  };

  // ---------- Buildings at work ----------

  P.room = function (b, good) {
    var K = BUILDINGS[b.kind];
    if (K.cross) return b.needs[good] - b.stock[good];
    if (!K.site) return K.room - b.stock[good];
    if (b.cell !== this.site) { var w = this.wants(b); return w && w.good === good ? w.need + (w.left === undefined ? 0 : AHEAD) - w.have : 1; }
    // The site takes what this stage needs, and a little ahead if a later one needs it too.
    var tile = this.tile(), later = this.region.stages.slice(this.stage + 1).some(function (g) { return g.tile === tile && g.needs[good]; });
    var g = this.stageNow(), need = g.needs[good] || 0;
    if (g.steady && need) return Math.min((g.steady - (b.fed || 0)) * need / g.steady, STORE * need / g.steady) - b.stock[good];
    return need + (later ? 10 : 0) - b.stock[good];
  };
  // How much of what this step takes has come, counting what is used already.
  P.came = function (good) { var g = this.stageNow(), b = this.buildings[this.site]; return Math.min(g.needs[good], b.stock[good] + (g.steady ? (b.fed || 0) * g.needs[good] / g.steady : 0)); };
  // What a place that must be kept supplied has run out of, if it has.
  P.out = function () {
    var g = this.stageNow(), b = this.buildings[this.site];
    return g.steady && !(b.beat > 0) && Object.keys(g.needs).filter(function (k) { return b.stock[k] < g.needs[k] / g.steady; })[0] || '';
  };
  // working, or what stops it: empty (with what's missing), full, or idle.
  P.status = function (b) {
    var K = BUILDINGS[b.kind], missing = Object.keys(K.from || {}).filter(function (g) { return b.stock[g] < K.from[g]; });
    if (K.site || K.cross) return { state: 'site' };
    if (b.busy) return { state: 'working' };
    if (b.stock[K.makes] >= K.room) return { state: 'full', good: K.makes };
    return missing.length ? { state: 'empty', good: missing[0] } : { state: 'working' };
  };
  P.work = function (b) {
    var s = this, K = BUILDINGS[b.kind];
    if (K.cross) { if (Object.keys(b.needs).every(function (g) { return b.stock[g] >= b.needs[g]; })) s.finish(s.ownAt(b.cell)); return; }
    if (K.site) {
      if (b.cell !== s.site) {
        var w = s.wants(b);
        if (w && w.have < w.need && w.left === 0) { // Too late. Nothing is lost, and the next one is smaller. What came counts toward it.
          b.order.need = Math.max(LEAST, w.need - MORE); b.order.due = s.time + TERM;
          s.events.push({ type: 'late', cell: b.cell, good: w.good }); return;
        }
        if (!w || w.rest || w.have < w.need) return;
        b.stock[w.good] -= w.need; s.used[w.good] += w.need; b.order.done++; s.bonus += w.trucks;
        if (b.order.due) {
          var came = {}; came[w.good] = w.need; b.order.kept += s.settlers(came); s.met++;
          b.order.need = Math.min(MOST, w.need + MORE); b.order.due += TERM;
          s.events.push({ type: 'order', cell: b.cell, trucks: w.trucks, again: true, over: s.met % EXTRA === 0 }); return;
        }
        s.events.push({ type: 'order', cell: b.cell, trucks: w.trucks });
        s.loose();
        return;
      }
      var step = s.stageNow(), needs = step.needs, once = step.steady || 1;
      if (b.beat > 0) { b.beat = Math.max(0, b.beat - STEP); return; }
      if (!step.steady || (b.fed || 0) < once) {
        if (!Object.keys(needs).every(function (g) { return b.stock[g] >= needs[g] / once; })) return;
        Object.keys(needs).forEach(function (g) { b.stock[g] -= needs[g] / once; s.used[g] += needs[g] / once; });
        if (step.steady) { b.fed = (b.fed || 0) + 1; b.beat = BEAT; return; }
      }
      delete b.fed; delete b.beat;
      var was = s.tile();
      s.marks.push(Math.round(s.time)); s.stage++; s.crew = [];
      if (s.tile() !== was) {
        s.due++;
        var up = s.rank(was) !== s.rank() && s.fleet() < LAND.LIMIT ? PROMOTED : 0;
        s.bonus += up;
        s.advance(b.cell); s.events.push({ type: 'tile', trucks: up });
        if (was === s.base - 1) s.won = s.time; // The region's own land is built.
        if (s.region.tiles[was].grand) s.events.push({ type: 'won' });
      }
      else { s.release(b.cell); s.events.push({ type: 'stage' }); }
      return;
    }
    if (!b.busy) {
      if (s.status(b).state !== 'working') return;
      Object.keys(K.from || {}).forEach(function (g) { b.stock[g] -= K.from[g]; s.used[g] += K.from[g]; });
      b.busy = K.every / (1 + s.gift('make ' + b.kind)) / s.perk(b.cell, 'work') / (s.rich(b.cell) === K.makes ? RICH : 1);
    }
    b.busy = Math.max(0, b.busy - STEP);
    if (b.busy < 1e-6) { b.busy = 0; b.stock[K.makes]++; s.made[K.makes]++; }
  };

  // ---------- Rewards ----------

  // What a kind of reward adds up to so far. 'make sawmill' is for sawmills.
  P.gift = function (id) { return (this.got[id] || 0) * GIFTS[id.split(' ')[0]].n; };
  // Three to pick from. The same game always offers the same ones, so loading it again doesn't change them.
  P.offers = function () {
    var s = this, seed = (s.seed * 31 + s.taken * 7907) | 0, all, kinds;
    function rnd(n) { seed = Math.imul(seed ^ seed >>> 15, 0x2C1B3C6D) + 0x6D2B79F5 | 0; seed = Math.imul(seed ^ seed >>> 12, 0x297A2D39); return ((seed ^ seed >>> 15) >>> 0) % n; }
    function can(id) { return (s.got[id] || 0) < GIFTS[id.split(' ')[0]].most; }
    kinds = Object.keys(BUILDINGS).filter(function (k) { return BUILDINGS[k].makes && can('make ' + k) && Object.keys(s.buildings).some(function (c) { return s.buildings[c].kind === k; }); });
    all = ['trucks', 'over', 'speed', 'load', 'yard'].filter(function (id) { return can(id) && (id !== 'trucks' || s.fleet() < LAND.LIMIT + 10) && (id !== 'yard' || s.region.bays || s.busyNow()) && (id !== 'over' || s.unlocked('overpass')); });
    if (kinds.length) all.push('make ' + kinds[rnd(kinds.length)]);
    for (var out = []; out.length < 3 && all.length;) out.push(all.splice(rnd(all.length), 1)[0]);
    return out;
  };
  P.take = function (id) {
    var s = this;
    if (!s.due || s.offers().indexOf(id) < 0) return false;
    if (id === 'trucks') s.bonus += GIFTS.trucks.n;
    s.got[id] = (s.got[id] || 0) + 1; s.taken++; s.due--;
    return true;
  };

  // Loads or unloads if it can. Then the truck knows where to go next.
  P.serve = function (t, b) {
    if (t.cargo) {
      if (t.at !== t.dest) return true;
      if (t.dest === t.from) { b.stock[t.cargo]++; t.cargo = ''; } // Brought back.
      else if (this.room(b, t.cargo) > 0) { b.stock[t.cargo]++; t.cargo = ''; t.dest = t.from; this.events.push({ type: 'drop', cell: b.cell, good: t.good }); this.dropped(); return true; }
      else { t.why = 'room'; return false; }
    }
    if (t.quit) return true;
    if (t.at !== t.from) { t.dest = t.from; return true; }
    if (this.leave(t.from, t.to) < 0) { t.why = 'road'; return false; }
    if (!b.stock[t.good]) { t.why = 'load'; return false; }
    b.stock[t.good]--; t.cargo = t.good; t.dest = t.to;
    return true;
  };
  P.dropped = function () {
    var r = this.recent, from = this.tick - 60 / STEP;
    r.push(this.tick); while (r[0] <= from) r.shift();
    this.peak = Math.max(this.peak, r.length);
  };
  P.yards = function () {
    var s = this, by = {};
    s.trucks.forEach(function (t) { by[t.id] = t; });
    s.trucks.slice().forEach(function (t) {
      if (t.at < 0 || !t.cur) return;
      if (t.cur.gate) {
        var at = s.buildings[t.at];
        t.gate = t.held && (!s.packed(at) || s.useful(t, at)) ? 0 : t.gate - STEP;
        if (t.gate > 0) return;
        // One with something to do always gets in. Any other waits at the gate while the yard is full, longer the fuller it is.
        if (!t.held && s.packed(at) && !s.useful(t, at)) { t.held = true; t.gate = Math.min(s.stalled(at) ? SLOWEST : PACKED, HELD * Math.pow(2, at.wait - s.yard())); return; }
        t.held = false;
        // Loaded or not, it pulls into the yard, and the next truck can use the gate.
        delete s.hold[t.cur.n]; t.cur = null; t.gate = 0;
        at.yard.push(t.id);
      }
    });
    Object.keys(s.buildings).forEach(function (c) {
      var b = s.buildings[c], tried = {};
      b.yard.slice().forEach(function (id) {
        var t = by[id];
        // One that was let go but can't unload would keep its place for good, so its load is written off.
        if (!s.serve(t, b)) { if (t.quit && t.why === 'room' && s.busyNow()) { s.scrapped[t.cargo]++; s.drop(t); return; } t.since = t.since < 0 ? s.time : t.since; return; }
        if (t.quit && !t.cargo) { s.drop(t); return; }
        var out = s.leave(b.cell, t.dest);
        if (out < 0) { t.why = 'road'; return; }
        if (tried[out]) { t.why = 'exit'; return; }
        tried[out] = 1;
        t.cur = { c: b.cell, d: out, n: -1, k: 0, out: true }; t.plan = { out: out, lane: 0, more: [] };
        if (t.since < 0 || t.why !== 'exit' && t.why !== 'junction' && t.why !== 'ahead') t.since = s.time;
        s.claim(t, s.wanted);
        if (t.q.length) { t.at = -1; b.yard.splice(b.yard.indexOf(id), 1); } else { t.cur = null; t.plan = null; if (!t.why) t.why = 'exit'; }
      });
      b.wait = b.yard.filter(function (id) { return by[id] && /load|room/.test(by[id].why); }).length;
    });
  };

  P.step = function () {
    var s = this;
    s.tick++; s.time = s.tick * STEP; s.wanted = {};
    Object.keys(s.buildings).map(function (c) { return s.buildings[c]; }).forEach(function (b) { s.work(b); }); // New land can give them new numbers halfway.
    s.trucks.forEach(function (t) { if (t.cur && !t.gate) s.drive(t); });
    // Longest wait first.
    s.trucks.filter(function (t) { return t.cur && !t.gate && (!t.q.length || t.q.length === 1 && t.p > 0.5); })
      .sort(function (a, b) { return (a.since < 0 ? FAR : a.since) - (b.since < 0 ? FAR : b.since) || a.id - b.id; })
      .forEach(function (t) { s.claim(t, s.wanted); });
    s.yards();
    if (s.tick % 6 === 0) {
      s.unlock();
      s.trucks.slice().forEach(function (t) { if (t.cur && t.why === 'road' && s.time - t.since > PATIENCE) s.tow(t); });
    }
    if (s.tick % 30 === 0) {
      s.towns();
      var out = s.trucks.filter(function (t) { return t.cur && !t.gate; }), going = out.filter(function (t) { return t.q.length; }).length;
      s.flow += ((out.length ? going / out.length : 1) - s.flow) * 0.12;
      for (var i = 0; i < s.delay.length; i++) { s.delay[i] = s.delay[i] < 0.01 ? 0 : s.delay[i] * 0.96; s.felt[i] = s.delay[i]; }
      out.forEach(function (t) { if (t.since >= 0) { var e = t.cur.c * 4 + (t.plan ? t.plan.out : t.cur.d); s.felt[e] = Math.max(s.felt[e], s.time - t.since); } });
      s.fields = {};
    }
  };

  // ---------- Why is it waiting? ----------

  // The truck at the front of the line this one is in.
  P.front = function (t) {
    var by = {}, seen = {}, o = t;
    this.trucks.forEach(function (x) { by[x.id] = x; });
    while (o.block && by[o.block] && by[o.block].cur && !by[o.block].q.length && by[o.block].why && !seen[o.id]) { seen[o.id] = 1; o = by[o.block]; }
    return o;
  };
  // Every spot that is holding trucks up: where, why and how many wait because of it.
  P.jams = function () {
    var s = this, at = {};
    s.trucks.forEach(function (t) {
      if (!t.cur || t.q.length || !t.why || s.time - t.since < 0.6) return;
      var f = s.front(t), key = f.spot === undefined ? t.cur.c : f.spot, why = f.sq ? 'gridlock' : f.why === 'exit' || f.why === 'ahead' ? 'junction' : f.why;
      var j = at[key] = at[key] || { cell: key, why: why, count: 0, longest: 0 };
      j.count++; j.longest = Math.max(j.longest, s.time - t.since);
    });
    return Object.keys(at).map(function (k) { return at[k]; });
  };

  // ---------- Saving ----------

  var KEEP = ['links', 'over', 'buildings', 'trucks', 'hauls', 'tick', 'time', 'stage', 'ids', 'won', 'delay', 'felt', 'hold', 'flow', 'made', 'used', 'scrapped', 'marks', 'gravel', 'bonus', 'crew', 'sent', 'own', 'recent', 'peak', 'met', 'due', 'taken', 'got'];
  // The new land is saved whole, so a game keeps its map when the way land is made changes.
  P.save = function () {
    var s = this, out = { v: 1, region: s.region.id, seed: s.seed, kept: s.kept, old: s.old, uncut: s.uncut, base: s.base, plain: s.plain, bays: s.region.bays, extra: s.region.tiles.slice(s.base) };
    KEEP.forEach(function (k) { out[k] = s[k]; });
    return JSON.stringify(out);
  };
  function load(text) {
    var d = JSON.parse(text), region = DATA.REGIONS.filter(function (r) { return r.id === d.region; })[0];
    if (!region || d.v !== 1) return null;
    if (d.links.length === region.tileW * region.tileH * 4) return grow(new Sim(region, d.seed, null, 1, 1, 1, true), d);
    // Saved before the land went on growing, with everything built: open the first new tile.
    var lean = d.base === undefined || d.base === region.tiles.length, home = lean ? region : new Sim(region, d.seed).region;
    var done = !d.extra && d.stage >= home.stages.length, base = home.tiles.length, now = base, n = home.stages.length, extra = d.extra || [], s;
    if (d.stage < n) now = home.stages[d.stage].tile; else for (var i = 0; i < extra.length; i++) { if (d.stage < (n += extra[i].stages.length)) { now = base + i; break; } }
    function start(list) { return new Sim(region, d.seed, list, d.kept === undefined ? now + 1 : d.kept, d.old === undefined ? now + 1 : d.old, d.uncut === undefined ? now + 1 : d.uncut, lean); }
    if (d.plain !== undefined) { s = start(extra); s.plain = d.plain; }
    else {
      // From before a piece of land had several projects: what is open stays as it was, and land that hasn't opened yet is made again.
      var keep = Math.max(0, now + 1 - base), next = extra[keep];
      if (next && (next.part || next.grand) && now >= base) keep++;
      s = start(extra.slice(0, keep));
      s.plain = base + keep + (extra[keep - 1] && extra[keep - 1].parts || []).length;
      for (i = 0; i < 9 && s.links.length < d.links.length; i++) { s.annex(LAND.make(s.region, s.region.tiles, s.seed)); s.W = 0; s.links = []; s.delay = []; s.felt = []; s.buildings = {}; s.spans = []; s.lay(); }
      if (s.links.length !== d.links.length) { s = start(extra); s.plain = base + extra.length; }
    }
    if (d.links.length !== s.links.length) return null;
    KEEP.forEach(function (k) { if (['made', 'used', 'scrapped'].indexOf(k) >= 0) Object.keys(d[k]).forEach(function (g) { s[k][g] = d[k][g]; }); else if (d[k] !== undefined) s[k] = d[k]; });
    // From before trucks came more slowly: the ones it had stay.
    if (region.bays && d.bays === undefined) s.region.stages.forEach(function (g, i) { if (i <= s.stage && g.had) s.bonus += g.had - g.trucks; });
    if (done) s.stage = home.stages.length - 1;
    s.settle(); s.own.forEach(function (o) { s.clearBanks(o); if (o.done) s.deck(o); else s.paint([o.cells[1]], 'x'); }); s.bothWays();
    if (done) { s.stage++; s.advance(s.sites[base - 1]); s.events = []; }
    return s;
  }
  // A game from when a region was just its first tile: the same roads, buildings and trucks, on the bigger map.
  function grow(s, d) {
    var r = s.region, w = r.tileW, ox = r.tiles[0].at[0] * w, oy = r.tiles[0].at[1] * r.tileH, first = r.tiles[0].stages.length;
    function to(c) { c = +c; return ((c / w | 0) + oy) * s.W + c % w + ox; }
    d.links.forEach(function (l, i) { s.links[to(i / 4 | 0) * 4 + i % 4] = l; });
    Object.keys(d.over).forEach(function (c) { s.over[to(c)] = d.over[c]; });
    ['tick', 'time', 'marks'].forEach(function (k) { s[k] = d[k]; });
    s.stage = Math.min(d.stage, first - 1);
    Object.keys(d.buildings).forEach(function (c) { var b = s.put(d.buildings[c].kind, to(c)); Object.keys(b.stock).forEach(function (g) { b.stock[g] = d.buildings[c].stock[g] || 0; }); });
    d.trucks.forEach(function (t) { if (!t.quit) s.addTruck(to(t.from), to(t.to), t.good); });
    if (d.stage >= first) { s.stage = first; s.advance(s.sites[0]); }
    s.mend(); s.events = [];
    return s;
  }

  root.SUPPLY_SIM = { Sim: Sim, load: load, STEP: STEP, BEAT: BEAT, SPEED: SPEED, GATE: GATE, DX: DX, DY: DY };
  if (typeof module !== 'undefined') module.exports = root.SUPPLY_SIM;
})(typeof window === 'undefined' ? globalThis : window);
