// The rules of Supply Line, with no drawing or input in them. game.js steps this and draws it.
//
// How trucks move. Every road tile is four quarters, and a quarter holds one truck. Trucks keep to the right, so the two
// directions never share a quarter except where roads meet. A truck claims the quarters ahead before it drives into them:
// one at a time along a road, but at a junction all the way across, exit included, so nobody stops in the middle.
// Whoever has waited longest goes first. On a one-way road both lanes run the same way.
//
// Why it can't lock up for good. A waiting truck waits for exactly one other truck. Follow that chain and it ends at a truck
// that is moving, at one being loaded (which takes a set time, because trucks with nothing to do wait off the road), or it
// comes back round to where it began. unlock() finds those rings and moves every truck in them forward one place at once.
(function (root) {
  'use strict';
  var DATA = root.SUPPLY_DATA || (typeof require !== 'undefined' && require('./regions.js'));
  var LAND = root.SUPPLY_LAND || (typeof require !== 'undefined' && require('./land.js'));
  var GOODS = DATA.GOODS, BUILDINGS = DATA.BUILDINGS;
  var STEP = 1 / 30, SPEED = 1.6, LOADED = 0.88, CROSSING = 0.55, SQUEEZE = 0.45; // Tiles a second, and what slows it.
  var GATE = 1.15;   // Seconds to load or unload. One truck at a time for each road into a building.
  var LET_GO = 0.4;  // How far into its next quarter a truck gives up the last one.
  var PATIENCE = 3;  // Seconds before a ring of waiting trucks squeezes through.
  var UTURN = 40, FAR = 1e9;
  var DX = [1, 0, -1, 0], DY = [0, 1, 0, -1]; // Headings: right along the map, forward, left, back.
  var SPOT = { F: 'forest', R: 'rock', O: 'seam', S: 'dune', C: 'clay', W: 'field', P: 'pad', B: 'site' };
  var OFFSET = [[-0.25, 0.25], [0.25, 0.25], [0.25, -0.25], [-0.25, -0.25]]; // The middle of each quarter.

  // Quarters across a tile, by lane in (0 right, 1 left), turn (0 straight, 1 right, 2 back, 3 left) and lane out.
  // 0 is behind on the right, then counterclockwise: ahead on the right, ahead on the left, behind on the left.
  var ACROSS = [
    [[[0, 1], [0, 2]], [[0], [0, 1]], [[0, 1, 2, 3]], [[0, 1, 2]]],
    [[[3, 1], [3, 2]], [[3, 0], [3, 1]], [[3]], [[3, 2], [3]]]
  ];

  // seed is for the land that opens once the region's own four tiles are built. extra is that land, from a saved game.
  function Sim(region, seed, extra) {
    var s = this;
    // Its own copy of the region, because the land grows.
    s.region = Object.create(region); s.region.tiles = region.tiles.slice(); s.region.stages = region.stages.slice();
    s.seed = seed || 1; s.rev = 0; // rev goes up when there is something new to draw on the ground.
    s.over = {};       // Tiles where one road goes over another: 1 if the road along x is on top, 2 for y.
    s.buildings = {}; s.trucks = []; s.hauls = [];
    s.tick = 0; s.time = 0; s.stage = 0; s.ids = 1; s.won = 0; // won is when the region's own tiles were all built.
    s.hold = {}; s.fields = {}; s.events = []; s.flow = 1;
    s.made = {}; s.used = {}; s.scrapped = {}; s.marks = [];
    Object.keys(GOODS).forEach(function (g) { s.made[g] = s.used[g] = s.scrapped[g] = 0; });
    s.decks = {}; s.span = null; // The river cells under a finished bridge.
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
  P.annex = function (t) {
    var s = this, i = s.region.tiles.length;
    s.region.tiles.push(t);
    t.stages.forEach(function (g) { g.tile = i; s.region.stages.push(g); });
  };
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
      t.map.forEach(function (row, y) { for (var x = 0; x < w; x++) { n = (t.at[1] * h + y) * W + t.at[0] * w + x; ground[n] = row[x]; s.zone[n] = i; if (row[x] === 'B') s.sites[i] = n; } });
    });
    if (was) for (n = 0; n < old.length; n++) if (old[n] !== ' ') ground[to(n)] = old[n]; // The bridge made some of it road.
    s.W = W; s.H = H; s.size = W * H; s.ground = ground.join(''); s.rev++;
    s.links = wide(s.links); s.delay = wide(s.delay); s.felt = wide(s.felt); s.fields = {};
    if (!was || was === W) return;
    s.over = keys(s.over); s.decks = keys(s.decks); s.buildings = keys(s.buildings);
    if (s.span) s.span = s.span.map(to);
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
      if (t.project === 'bridge' && i < now) {
        if (s.span) return;
        var c = s.sites[i], line = [c];
        if (s.buildings[c]) { var left = s.buildings[c].stock; Object.keys(left).forEach(function (g) { s.scrapped[g] += left[g]; }); delete s.buildings[c]; }
        while (s.ground[c - s.W] === '~') line.push(c -= s.W);
        s.ground = s.ground.split('').map(function (g, n) { return line.indexOf(n) >= 0 ? '.' : g; }).join('');
        line.slice(1).forEach(function (n) { s.decks[n] = 1; });
        line.push(c - s.W);
        s.span = line;
      } else if (!s.buildings[s.sites[i]]) s.put('site', s.sites[i]);
    });
    s.rev++;
  };
  // One thing is built. Its trucks are free, and the next tile opens. Cells can have new numbers after this.
  P.advance = function (cell) {
    var s = this, bridge = s.region.tiles[s.zone[cell]].project === 'bridge';
    s.trucks.slice().forEach(function (t) {
      if (t.to !== cell) return;
      if (t.cargo && !bridge) { t.quit = true; return; } // It delivers what it has first.
      if (t.cargo) s.scrapped[t.cargo]++;
      s.drop(t);
    });
    s.settle();
    if (bridge) for (var i = 1; i < s.span.length; i++) { s.links[s.span[i - 1] * 4 + 3] = 1; s.links[s.span[i] * 4 + 1] = 1; }
    s.mend();
  };

  // ---------- The map ----------

  P.spot = function (c) { return !this.locked(c) && SPOT[this.ground[c]] || ''; };
  P.open = function (c) { return this.ground[c] === '.' && !this.locked(c); };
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
  P.stageNow = function () { return this.region.stages[Math.min(this.stage, this.region.stages.length - 1)]; };
  P.unlocked = function (what) { return this.region.stages.slice(0, this.stage + 1).some(function (g) { return g.unlock.indexOf(what) >= 0; }); };

  // ---------- Building ----------

  P.put = function (kind, c) {
    var K = BUILDINGS[kind], b = { kind: kind, cell: c, stock: {}, busy: 0, yard: [] };
    if (K.makes) b.stock[K.makes] = 0;
    Object.keys(K.from || {}).forEach(function (g) { b.stock[g] = 0; });
    if (K.site) this.region.tiles[this.zone[c]].stages.forEach(function (g) { Object.keys(g.needs).forEach(function (n) { b.stock[n] = 0; }); });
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
    while (open.length) {
      open.sort(function (p, q) { return p[0] - q[0]; });
      var o = open.shift(), key = o[1] * 5 + o[2] + 1;
      if (best[key]) continue;
      best[key] = 1;
      if (o[1] === b) { end = o; break; }
      if (o[1] !== a && !s.open(o[1])) continue;
      for (var d = 0; d < 4; d++) {
        var n = s.next(o[1], d);
        if (n >= 0 && (s.open(n) || n === b && s.spot(n))) open.push([o[0] + 1 + (o[2] >= 0 && o[2] !== d ? 0.2 : 0), n, d, o]);
      }
    }
    var out = [];
    for (; end && end[3]; end = end[3]) out.unshift(end[1]);
    return out;
  };

  // cells is a line of neighbors. Drawing over a road joins it, and leaves its direction alone.
  P.draw = function (cells, over) {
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
  P.passable = function (c) { return c >= 0 && (this.open(c) || !!this.spot(c)); };

  // Runs a stretch of road one way, along the line of tiles given.
  P.direct = function (cells) {
    var before = this.design(), any = false;
    for (var i = 1; i < cells.length; i++) {
      var a = cells[i - 1], b = cells[i], d = this.heading(a, b);
      if (d < 0 || !this.link(a, d)) continue;
      if (this.link(a, d) !== 1 || this.link(b, (d + 2) % 4) !== 2) any = true;
      this.links[a * 4 + d] = 1; this.links[b * 4 + (d + 2) % 4] = 2;
    }
    if (any) this.mend();
    return any ? before : null;
  };
  // The road through a tile, as far as the next junction or building each way.
  P.stretch = function (c) {
    var s = this, line = [c], ends = [], d;
    if (!s.isRoad(c) || s.junction(c)) return [];
    for (d = 0; d < 4; d++) if (s.link(c, d)) ends.push(d);
    if (s.over[c]) ends = s.over[c] === 1 ? [0, 2] : [1, 3];
    ends.forEach(function (d, side) {
      var at = c, go = d;
      for (var i = 0; i < s.size; i++) {
        at = s.next(at, go);
        if (at === c) return;
        if (side) line.unshift(at); else line.push(at);
        if (!s.open(at) || s.junction(at) || s.ways(at) < 2) return;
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

  P.overs = function () { return this.region.overpasses * (this.tile() + 1); };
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
  P.clear = function (c) {
    var s = this, b = s.buildings[c];
    if (!b || BUILDINGS[b.kind].site) return false;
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
    return { links: s.links.slice(), over: JSON.parse(JSON.stringify(s.over)), buildings: b, hauls: s.hauls.map(function (h) { return [h.from, h.to, h.good, s.count(h)]; }) };
  };
  P.restore = function (was) {
    var s = this;
    Object.keys(s.buildings).forEach(function (c) { if (!was.buildings[c]) s.clear(+c); });
    Object.keys(was.buildings).forEach(function (c) { if (!s.buildings[c]) s.put(was.buildings[c], +c); });
    s.links = was.links.slice(); s.over = JSON.parse(JSON.stringify(was.over));
    was.hauls.forEach(function (h) { while (s.count(s.haul(h[0], h[1], h[2])) < h[3] && s.free() > 0) if (!s.addTruck(h[0], h[1], h[2])) break; });
    s.mend();
  };

  // After any change: trucks whose road went from under them are towed back to where they load.
  P.mend = function () {
    var s = this;
    s.fields = {}; s.rev++;
    Object.keys(s.over).forEach(function (c) { if (!s.canOver(+c)) delete s.over[c]; });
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
    t.at = b.cell; t.cur = t.plan = null; t.q = []; t.p = 0; t.gate = 0; t.sq = false; t.since = -1; t.why = ''; t.block = 0; t.v = 0;
    b.yard.push(t.id);
  };
  P.letGo = function (t) { for (var n in this.hold) if (this.hold[n] === t.id) delete this.hold[n]; };
  P.drop = function (t) {
    this.letGo(t);
    if (t.at >= 0 && this.buildings[t.at]) this.buildings[t.at].yard = this.buildings[t.at].yard.filter(function (i) { return i !== t.id; });
    this.trucks.splice(this.trucks.indexOf(t), 1);
  };

  // ---------- Hauls ----------

  P.fleet = function () { var n = 0; for (var i = 0; i <= Math.min(this.stage, this.region.stages.length - 1); i++) n += this.region.stages[i].trucks; return n; };
  P.free = function () { return this.fleet() - this.trucks.filter(function (t) { return !t.quit; }).length; };
  P.haul = function (from, to, good) {
    var h = this.hauls.filter(function (h) { return h.from === from && h.to === to && h.good === good; })[0];
    if (!h) this.hauls.push(h = { id: this.ids++, from: from, to: to, good: good });
    return h;
  };
  P.count = function (h) { return this.trucks.filter(function (t) { return t.haul === h.id && !t.quit; }).length; };
  P.takes = function (b, good) {
    var K = BUILDINGS[b.kind];
    return K.site ? b.cell === this.site && this.region.tiles[this.tile()].stages.some(function (g) { return g.needs[good]; }) : !!(K.from && K.from[good]);
  };
  // Everywhere this building's goods could go.
  P.options = function (c) {
    var s = this, b = s.buildings[c], good = b && BUILDINGS[b.kind].makes;
    if (!good) return [];
    return Object.keys(s.buildings).map(Number).filter(function (to) { return to !== c && s.takes(s.buildings[to], good); }).map(function (to) {
      return { from: c, to: to, good: good, trucks: s.hauls.reduce(function (n, h) { return n + (h.from === c && h.to === to ? s.count(h) : 0); }, 0), road: s.leave(c, to) >= 0 && s.leave(to, c) >= 0 };
    });
  };
  P.addTruck = function (from, to, good) {
    var a = this.buildings[from], b = this.buildings[to];
    if (!a || !b || this.free() <= 0 || BUILDINGS[a.kind].makes !== good || !this.takes(b, good)) return false;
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

  P.cost = function (c, turn, out) { // Seconds to drive from one tile to the next.
    return 1 / SPEED + (this.junction(c) ? 0.5 + (turn === 3 ? 0.25 : 0) : 0) + (turn === 2 ? UTURN : 0) + this.felt[c * 4 + out];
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
    var s = this, a = s.place(t.cur), to = t.q[0], b = s.place(to), length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    var top = SPEED * (t.cargo ? LOADED : 1) * (t.sq ? SQUEEZE : !to.gate && s.junction(to.c) ? CROSSING : 1);
    if (t.q.length === 1 && t.since >= 0) top = Math.min(top, SPEED * (0.25 + (1 - t.p) * 0.9)); // Nowhere to go next: slow down.
    t.v = t.v < top ? Math.min(top, t.v + 3.6 * STEP) : Math.max(top, t.v - 9 * STEP);
    t.p += t.v * STEP / length;
    if (t.p > LET_GO && s.hold[t.cur.n] === t.id && !t.q.some(function (n) { return n.n === t.cur.n; })) delete s.hold[t.cur.n];
    if (t.p < 1) return;
    t.cur = t.q.shift(); t.p = t.q.length ? Math.min(0.9, (t.p - 1)) : 0;
    if (t.sq && !t.q.length && !t.plan && !t.cur.gate && !s.junction(t.cur.c)) t.sq = false;
    if (t.cur.gate) { t.gate = GATE; t.at = t.cur.c; t.v = 0; t.since = -1; t.why = ''; }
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
      if (!ring.every(function (r) { return r.sq; })) {
        ring.forEach(function (r) { r.sq = !!r.cur; });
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
    if (!K.site) return K.room - b.stock[good];
    if (b.cell !== this.site) return 1;
    // The site takes what this stage needs, and a little ahead if a later one needs it too.
    var tile = this.tile(), later = this.region.stages.slice(this.stage + 1).some(function (g) { return g.tile === tile && g.needs[good]; });
    return (this.stageNow().needs[good] || 0) + (later ? 10 : 0) - b.stock[good];
  };
  // working, or what stops it: empty (with what's missing), full, or idle.
  P.status = function (b) {
    var K = BUILDINGS[b.kind], missing = Object.keys(K.from || {}).filter(function (g) { return b.stock[g] < K.from[g]; });
    if (K.site) return { state: 'site' };
    if (b.busy) return { state: 'working' };
    if (b.stock[K.makes] >= K.room) return { state: 'full', good: K.makes };
    return missing.length ? { state: 'empty', good: missing[0] } : { state: 'working' };
  };
  P.work = function (b) {
    var s = this, K = BUILDINGS[b.kind];
    if (K.site) {
      if (b.cell !== s.site) return;
      var needs = s.stageNow().needs;
      if (!Object.keys(needs).every(function (g) { return b.stock[g] >= needs[g]; })) return;
      Object.keys(needs).forEach(function (g) { b.stock[g] -= needs[g]; s.used[g] += needs[g]; });
      var was = s.tile();
      s.marks.push(Math.round(s.time)); s.stage++;
      if (s.tile() !== was) {
        s.advance(b.cell); s.events.push({ type: 'tile' });
        if (was === 3) { s.won = s.time; s.events.push({ type: 'won' }); } // The region's own land is built. The rest is extra.
      }
      else s.events.push({ type: 'stage' });
      return;
    }
    if (!b.busy) {
      if (s.status(b).state !== 'working') return;
      Object.keys(K.from || {}).forEach(function (g) { b.stock[g] -= K.from[g]; s.used[g] += K.from[g]; });
      b.busy = K.every;
    }
    b.busy = Math.max(0, b.busy - STEP);
    if (b.busy < 1e-6) { b.busy = 0; b.stock[K.makes]++; s.made[K.makes]++; }
  };

  // Loads or unloads if it can. Then the truck knows where to go next.
  P.serve = function (t, b) {
    if (t.cargo) {
      if (t.at !== t.dest) return true;
      if (t.dest === t.from) { b.stock[t.cargo]++; t.cargo = ''; } // Brought back.
      else if (this.room(b, t.cargo) > 0) { b.stock[t.cargo]++; t.cargo = ''; t.dest = t.from; this.events.push({ type: 'drop', cell: b.cell, good: t.good }); return true; }
      else { t.why = 'room'; return false; }
    }
    if (t.quit) return true;
    if (t.at !== t.from) { t.dest = t.from; return true; }
    if (this.leave(t.from, t.to) < 0) { t.why = 'road'; return false; }
    if (!b.stock[t.good]) { t.why = 'load'; return false; }
    b.stock[t.good]--; t.cargo = t.good; t.dest = t.to;
    return true;
  };
  P.yards = function () {
    var s = this, by = {};
    s.trucks.forEach(function (t) { by[t.id] = t; });
    s.trucks.slice().forEach(function (t) {
      if (t.at < 0 || !t.cur) return;
      if (t.cur.gate && (t.gate -= STEP) <= 0) {
        // Loaded or not, it pulls into the yard, and the next truck can use the gate.
        delete s.hold[t.cur.n]; t.cur = null; t.gate = 0;
        s.buildings[t.at].yard.push(t.id);
      }
    });
    Object.keys(s.buildings).forEach(function (c) {
      var b = s.buildings[c], tried = {};
      b.yard.slice().forEach(function (id) {
        var t = by[id];
        if (!s.serve(t, b)) { t.since = t.since < 0 ? s.time : t.since; return; }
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

  var KEEP = ['links', 'over', 'buildings', 'trucks', 'hauls', 'tick', 'time', 'stage', 'ids', 'won', 'delay', 'felt', 'hold', 'flow', 'made', 'used', 'scrapped', 'marks'];
  // The new land is saved whole, so a game keeps its map when the way land is made changes.
  P.save = function () {
    var s = this, out = { v: 1, region: s.region.id, seed: s.seed, extra: s.region.tiles.slice(4) };
    KEEP.forEach(function (k) { out[k] = s[k]; });
    return JSON.stringify(out);
  };
  function load(text) {
    var d = JSON.parse(text), region = DATA.REGIONS.filter(function (r) { return r.id === d.region; })[0];
    if (!region || d.v !== 1) return null;
    if (d.links.length === region.tileW * region.tileH * 4) return grow(new Sim(region, d.seed), d);
    // Saved before the land went on growing, with everything built: open the first new tile.
    var done = !d.extra && d.stage >= region.stages.length, s = new Sim(region, d.seed, d.extra);
    if (d.links.length !== s.links.length) return null;
    KEEP.forEach(function (k) { if (['made', 'used', 'scrapped'].indexOf(k) >= 0) Object.keys(d[k]).forEach(function (g) { s[k][g] = d[k][g]; }); else s[k] = d[k]; });
    if (done) s.stage = region.stages.length - 1;
    s.settle();
    if (done) { s.stage++; s.advance(s.sites[3]); s.events = []; }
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

  root.SUPPLY_SIM = { Sim: Sim, load: load, STEP: STEP, SPEED: SPEED, GATE: GATE, DX: DX, DY: DY };
  if (typeof module !== 'undefined') module.exports = root.SUPPLY_SIM;
})(typeof window === 'undefined' ? globalThis : window);
