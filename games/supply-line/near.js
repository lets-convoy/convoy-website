// Neighbors: the rules for playing side by side online, on top of sim.js. Each player runs one of the three maps on their own
// device, and only goods cross the border. No drawing or page access here, so scripts can play it.
//
// Every map makes one thing the others can't: steel, planks or glass. Trucks bring it to the border depot. From there it
// goes by itself to whoever asked for it, or else to whoever has least, and lands in a depot of its own on their map.
//
// Nothing depends on a single message. Each map says how much it has ever sent to each neighbor, and each neighbor remembers
// how much of that has arrived. The difference is what is on its way.
(function (root) {
  'use strict';
  var DATA = root.SUPPLY_DATA, SIM = root.SUPPLY_SIM, LAND = root.SUPPLY_LAND, K = DATA.BUILDINGS, P = SIM.Sim.prototype, STEP = SIM.STEP;
  var SPECIAL = ['steel', 'plank', 'glass'], CHAIN = { steel: ['mine', 'smelter'], plank: ['sawmill'], glass: ['sandpit', 'glassworks'] };
  var ASK = 20, FULL = 30, MOST = 60, START = 12, EARNS = 20; // How many a request is for, what a depot is kept filled to, the most it holds, what it opens with, and the most trucks requests can bring.
  // The trading post, for when nobody sends anything: seconds for each load, and how many it keeps there. With a neighbor, then without one.
  var POST = [[10, 4], [3.5, 15]];
  var RAIL = { stone: 40, special: 30 }; // What each map's part of the railway takes: stone, and some of every specialty.
  var MARKS = { seam: 'O', dune: 'S' }; // How those two spots are written in a map.
  // Where the depots stand, along edges that never get more land. Column and row on the first tile.
  var PLACES = [
    { border: [0, 4], plank: [0, 7], glass: [0, 9], rail: [0, 11] },
    { border: [0, 1], steel: [0, 4], glass: [0, 8], rail: [0, 10] },
    { border: [0, 5], steel: [0, 6], plank: [0, 9], rail: [3, 11] }
  ];

  K.border = { name: 'Border depot', on: 'depot', fixed: true, out: true, room: 20 };
  K.rail = { name: 'Railway', on: 'depot', fixed: true, rail: true };
  SPECIAL.forEach(function (g) { K['in-' + g] = { name: DATA.GOODS[g].name + ' depot', on: 'depot', makes: g, fixed: true, in: true, room: MOST }; });
  DATA.SPOTS.depot = { name: 'Border depot' };

  function copy(o) { return JSON.parse(JSON.stringify(o)); }
  var MAPS = DATA.REGIONS.slice(0, 3).map(function (r, n) {
    var own = SPECIAL[n], others = SPECIAL.filter(function (g) { return g !== own; }), banned = [], tiles = copy(r.tiles), home = tiles[0], w = r.tileW, h = r.tileH, ox = home.at[0] * w, oy = home.at[1] * h;
    others.forEach(function (g) { banned = banned.concat(CHAIN[g]); });
    var spots = PLACES[n], rows = home.map.map(function (row) { return row.split(''); });
    Object.keys(spots).forEach(function (k) { rows[spots[k][1]][spots[k][0]] = 'D'; });
    home.map = rows.map(function (row) { return row.join(''); });
    // The neighbors' kinds of building are never opened, and your own are there from the start.
    var first = ['road', 'remove', 'oneway', 'logging', 'quarry'].concat(CHAIN[own], others.map(function (g) { return 'in-' + g; })), had = {};
    // Anything else the region starts with comes too, or it would never come at all.
    home.stages[0].unlock.forEach(function (u) { if (banned.indexOf(u) < 0 && first.indexOf(u) < 0) first.push(u); });
    tiles.forEach(function (t, i) { t.stages.concat(t.anew ? t.anew.stages || [] : []).forEach(function (g) { g.unlock = (g === home.stages[0] ? first : g.unlock).filter(function (u) { return banned.indexOf(u) < 0 && (g === home.stages[0] || first.indexOf(u) < 0); }); }); });
    function spot(mark) { for (var y = 0; y < h; y++) { var x = home.map[y].indexOf(mark); if (x >= 0) return [x + ox, y + oy]; } return null; }
    function lessons() {
      var list = [], name = DATA.GOODS[own].name.toLowerCase(), thing = home.thing, maker = CHAIN[own][CHAIN[own].length - 1], raw = CHAIN[own].length > 1 ? CHAIN[own][0] : 'logging', what = { steel: ['Tap the ore seam to open a mine.', 'O', 'a smelter', 'ore'], plank: ['Tap the forest to set up a timber camp.', 'F', 'a sawmill', 'timber'], glass: ['Tap the dune to open a sand pit.', 'S', 'a glassworks', 'sand'] }[own];
      if (own !== 'plank') list.push(
        { say: 'Planks come from your neighbor. A few are waiting in the plank depot by the left edge. Draw a road from it to the ' + thing + '.', road: ['in-plank', 'site'] },
        { say: 'Tap the plank depot and send 2 trucks to the ' + thing + '.', trucks: ['in-plank', 'site', 2] },
        { say: 'Your neighbors can’t make ' + name + ', and you can. ' + what[0], built: raw, at: spot(what[1]) });
      else list.push({ say: 'You make the planks for everyone. ' + what[0], built: raw, at: spot(what[1]) });
      list.push({ say: 'Tap a plot to build ' + what[2] + '.', built: maker, at: spot('P') }, { say: 'Draw a road for the ' + what[3] + '.', road: [raw, maker] }, { say: 'Send trucks to bring it the ' + what[3] + '.', trucks: [raw, maker, 1] });
      if (own !== 'plank') list.push({ say: 'It needs timber too. Tap a forest.', built: 'logging', at: spot('F') }, { say: 'Bring the timber over.', road: ['logging', maker] }, { say: 'And a truck for it.', trucks: ['logging', maker, 1] });
      else list.push({ say: 'Now a road from the sawmill to the ' + thing + '.', road: ['sawmill', 'site'] }, { say: 'Send trucks along it.', trucks: ['sawmill', 'site', 1] });
      if (n) list.push({ say: 'The ' + thing + ' needs stone. Tap the rock face.', built: 'quarry', at: spot('R') }, { say: 'Give the quarry a road to the ' + thing + '.', road: ['quarry', 'site'] }, { say: 'Send trucks for the stone.', trucks: ['quarry', 'site', 2] });
      list.push({ say: 'Draw a road from ' + what[2].replace(/^an? /, 'the ') + ' to the border depot, by the left edge.', road: [maker, 'border'] }, { say: 'Send ' + name + ' to the border. It goes to whoever needs it most.', trucks: [maker, 'border', 1] });
      return list;
    }
    // Lessons that are done skip themselves, so each of the first stages can carry on with whatever is left.
    home.stages.forEach(function (g, k) { var more = (g.lessons || []).filter(function (l) { return l.ok; }); g.lessons = (k < 3 ? lessons() : []).concat(more); });
    home.hello = 'Build the ' + home.thing + ', and send your neighbors ' + DATA.GOODS[own].name.toLowerCase() + '.';
    var id = r.id + '-near', out = Object.assign({}, r, { id: id, near: n + 1, special: own, tiles: tiles, stages: [], demo: null, spots: spots, banned: banned });
    tiles.forEach(function (t, i) { t.stages.forEach(function (g) { g.tile = i; out.stages.push(g); }); });
    LAND.PLACES[id] = LAND.PLACES[r.id];
    DATA.REGIONS.push(out);
    return out;
  });

  // New land shouldn't have the ground for things this map can't make.
  var make = LAND.make;
  LAND.make = function (region, tiles, seed) {
    if (!region.near) return make(region, tiles, seed);
    var was = {};
    region.banned.forEach(function (k) { was[k] = K[k].from; if (K[k].from) K[k].from = {}; });
    try { return make(region, tiles, seed); } finally { region.banned.forEach(function (k) { if (was[k]) K[k].from = was[k]; }); }
  };

  // Ore seams and dunes are bare ground on a map that can never use them. Done here so it covers new land and saved games.
  var lay = P.lay;
  P.lay = function () {
    var s = this;
    if (s.region.near) {
      var marks = Object.keys(MARKS).filter(function (spot) { return s.region.banned.some(function (k) { return K[k].on === spot; }); });
      s.region.tiles = s.region.tiles.map(function (t) {
        if (!t.map) return t;
        var map = t.map.map(function (row) { return marks.reduce(function (r, spot) { return r.split(MARKS[spot]).join('.'); }, row); });
        return map.join() === t.map.join() ? t : Object.assign({}, t, { map: map });
      });
    }
    return lay.apply(s, arguments);
  };

  // The stages were written for one player with every building, so neighbors would want planks all day and hardly ever
  // glass. What a stage takes from next door is split again between the two neighbors. The share is the first one's.
  var SHARE = [{ plank: 0.45 }, { steel: 0.45 }, { steel: 0.55 }];
  function evened(n, needs) {
    var first = Object.keys(SHARE[n])[0], second = SPECIAL.filter(function (g) { return g !== first && g !== SPECIAL[n]; })[0];
    var all = (needs[first] || 0) + (needs[second] || 0), a = Math.round(all * SHARE[n][first] / 2) * 2, out = Object.assign({}, needs);
    delete out[first]; delete out[second];
    if (a) out[first] = a;
    if (all - a) out[second] = all - a;
    return out;
  }
  var fit = P.fit;
  P.fit = function (t, i) {
    var s = this, n = s.region.near - 1;
    t = fit.call(s, t, i);
    if (!(n >= 0) || i < s.uncut) return t;
    // The first two stages teach where things come from, so they stay as written.
    return Object.assign({}, t, { stages: t.stages.map(function (g, k) { return i === 0 && k < 2 ? g : Object.assign({}, g, { needs: evened(n, g.needs) }); }) });
  };

  // ---------- The rules of a depot ----------

  function wrap(name, f) { var old = P[name]; P[name] = function () { var K1 = arguments[0] && arguments[0].kind && K[arguments[0].kind]; return f.call(this, old, arguments, K1); }; }
  wrap('takes', function (old, a, k) { return !k || !k.fixed ? old.apply(this, a) : k.out ? a[1] === this.region.special : k.rail ? !!(a[0].needs && a[0].needs[a[1]]) : false; });
  wrap('room', function (old, a, k) { return !k || !k.fixed ? old.apply(this, a) : k.rail ? a[0].needs ? a[0].needs[a[1]] - a[0].stock[a[1]] : 1 : k.room - a[0].stock[a[1]]; });
  wrap('status', function (old, a, k) { return k && k.fixed ? { state: 'site' } : old.apply(this, a); });
  wrap('work', function (old, a, k) { if (!k || !k.fixed) old.apply(this, a); });
  wrap('clear', function (old, a) { var b = this.buildings[a[0]]; return b && K[b.kind].fixed ? false : old.apply(this, a); });
  wrap('spot', function (old, a) { return this.ground[a[0]] === 'D' ? this.locked(a[0]) ? '' : 'depot' : old.apply(this, a); });
  wrap('people', function (old, a) { return old.apply(this, a) + (this.trade ? this.trade.people : 0); });
  wrap('perk', function (old, a) { var n = old.apply(this, a); return a[1] === 'speed' && this.trade && this.trade.won ? Math.max(n, 1.2) : n; });
  wrap('save', function (old, a) { var text = old.apply(this, a); return this.trade ? '{"trade":' + JSON.stringify(this.trade) + ',' + text.slice(1) : text; });
  var load = SIM.load;
  SIM.load = function (text) { var s = load(text), t = s && s.region.near && JSON.parse(text).trade; if (t) s.trade = t; return s && s.region.near && !t ? null : s; };

  // ---------- A map of your own ----------

  function cellOf(s, k) { var t = s.region.tiles[0].at, p = s.region.spots[k]; return (t[1] * s.region.tileH + p[1]) * s.W + t[0] * s.region.tileW + p[0]; }
  function depot(s, g) { return s.buildings[cellOf(s, g)]; }
  function others(s) { return [0, 1, 2].filter(function (n) { return n !== s.region.near - 1; }); }
  function start(n, seed) {
    var s = new SIM.Sim(MAPS[n], seed);
    s.trade = { sent: [0, 0, 0], got: [0, 0, 0], ask: {}, filled: {}, thanked: [0, 0, 0], people: 0, earned: 0, post: {}, rail: 0, won: false };
    s.put('border', cellOf(s, 'border')).stock[MAPS[n].special] = 0;
    s.put('rail', cellOf(s, 'rail'));
    others(s).forEach(function (m) { s.put('in-' + SPECIAL[m], cellOf(s, SPECIAL[m])).stock[SPECIAL[m]] = START; });
    return s;
  }
  // What the others need to know about a map.
  function tell(s) {
    var t = s.trade, have = {}, rail = s.buildings[cellOf(s, 'rail')], part = 0, k;
    others(s).forEach(function (m) { have[SPECIAL[m]] = depot(s, SPECIAL[m]).stock[SPECIAL[m]]; });
    if (rail.needs) { k = Object.keys(rail.needs); k.forEach(function (g) { part += Math.min(1, rail.stock[g] / rail.needs[g]) / k.length; }); }
    return { tile: s.tile(), people: s.people(), sent: t.sent.slice(), got: t.got.slice(), have: have, ask: copy(t.ask), filled: copy(t.filled), rail: t.rail, part: t.rail === 2 ? 1 : part };
  }
  // It comes from someone else's device, so only numbers get through, and only sensible ones.
  function clean(p) {
    if (!p || typeof p !== 'object') return null;
    function n(v, most) { v = Math.floor(+v); return v >= 0 && v <= (most || 1e7) ? v : 0; }
    function three(l) { return [0, 1, 2].map(function (i) { return n(Array.isArray(l) ? l[i] : 0); }); }
    function goods(o, f) { var out = {}; SPECIAL.forEach(function (g) { if (o && typeof o === 'object' && o[g] !== undefined && o[g] !== null) out[g] = f(o[g]); }); return out; }
    return { tile: n(p.tile), people: n(p.people), sent: three(p.sent), got: three(p.got), have: goods(p.have, function (v) { return n(v, 999); }), ask: goods(p.ask, function (v) { return { need: n(v.need, 99), have: n(v.have, 99) }; }), filled: goods(p.filled, function (v) { return n(v); }), rail: n(p.rail, 2), part: Math.max(0, Math.min(1, +p.part || 0)) };
  }
  function ask(s, good) { if (s.trade.ask[good] || SPECIAL.indexOf(good) >= 0 && good !== s.region.special && depot(s, good).stock[good] >= FULL || good === s.region.special || SPECIAL.indexOf(good) < 0) return false; s.trade.ask[good] = { need: ASK, have: 0 }; return true; }
  function thank(s, what, who) {
    var t = s.trade, trucks = t.earned < EARNS ? 1 : 0, o = {}; o[what] = ASK;
    var people = Math.round(s.settlers(o) / 10) * 10; t.earned += trucks; s.bonus += trucks; t.people += people;
    s.events.push({ type: 'traded', good: what, who: who, people: people, trucks: trucks });
  }

  // One step of trading, after each step of the map. all is what every map said last, by number, or null where nobody plays.
  function step(s, all) {
    var t = s.trade, me = s.region.near - 1, own = s.region.special, b, m;
    if (s.tick % 15 === 0) { // One load over the border.
      b = depot(s, 'border'); var best = -1, least = 1e9;
      if (b.stock[own] > 0) {
        others(s).forEach(function (m) {
          var o = all[m]; if (!o) return;
          var way = Math.max(0, t.sent[m] - o.got[me]), want = o.ask[own], due = want ? want.need - want.have - way : 0, has = (o.have[own] || 0) + way;
          if (due <= 0 && has >= FULL || has >= MOST) return;
          var rank = has - (due > 0 ? 1000 : 0); if (rank < least) { least = rank; best = m; }
        });
        if (best >= 0) { b.stock[own]--; s.used[own]++; t.sent[best]++; }
      }
      // They got what they asked for.
      others(s).forEach(function (m) { var n = all[m] ? all[m].filled[own] || 0 : 0; if (n > t.thanked[m]) { t.thanked[m] = n; thank(s, own, m); } });
    }
    if (s.tick % 10 === 5) for (var i = 0; i < 2; i++) { // Loads coming in take a moment on the way.
      m = others(s)[i]; var g = SPECIAL[m], q = t.ask[g]; b = depot(s, g);
      if (!all[m] || all[m].sent[me] <= t.got[m] || b.stock[g] >= MOST) continue;
      t.got[m]++; b.stock[g]++; s.made[g]++;
      if (q && ++q.have >= q.need) { delete t.ask[g]; t.filled[g] = (t.filled[g] || 0) + 1; thank(s, g, me); }
    }
    others(s).forEach(function (m) {
      var g = SPECIAL[m], post = POST[all[m] ? 0 : 1], b = depot(s, g), q = t.ask[g];
      if (b.stock[g] >= post[1] && !(q && !all[m])) { t.post[g] = 0; return; }
      if ((t.post[g] = (t.post[g] || 0) + STEP) < post[0]) return;
      t.post[g] = 0; b.stock[g]++; s.made[g]++;
      if (q && !all[m] && ++q.have >= q.need) { delete t.ask[g]; t.filled[g] = (t.filled[g] || 0) + 1; }
    });
    if (s.tick % 30 === 0) rail(s, all);
  }
  // The railway starts once everyone has finished a project, and runs once everyone has built their part.
  function rail(s, all) {
    var t = s.trade, here = [0, 1, 2].filter(function (m) { return all[m]; }), b = s.buildings[cellOf(s, 'rail')];
    if (!t.rail && s.tile() > 0 && here.every(function (m) { return all[m].tile > 0; })) {
      t.rail = 1; b.needs = { stone: RAIL.stone }; b.stock = { stone: 0 };
      // With fewer maps there is less to share.
      (here.length > 1 ? here : [0, 1]).forEach(function (m) { b.needs[SPECIAL[m]] = RAIL.special; b.stock[SPECIAL[m]] = 0; });
      s.events.push({ type: 'rail', what: 'open' });
    }
    if (t.rail === 1 && Object.keys(b.needs).every(function (g) { return b.stock[g] >= b.needs[g]; })) {
      Object.keys(b.needs).forEach(function (g) { s.used[g] += b.stock[g]; }); t.people += Math.round(s.settlers(b.needs) / 10) * 10;
      t.rail = 2; b.needs = null; b.stock = {};
      s.trucks.slice().forEach(function (o) { if (o.to !== b.cell) return; if (o.cargo) s.scrapped[o.cargo]++; s.drop(o); });
      s.fields = {}; s.events.push({ type: 'rail', what: 'done' });
    }
    if (t.rail === 2 && !t.won && here.every(function (m) { return m === s.region.near - 1 || all[m].rail === 2; })) { t.won = true; s.fields = {}; s.events.push({ type: 'rail', what: 'won' }); }
  }

  root.SUPPLY_NEAR = { MAPS: MAPS, SPECIAL: SPECIAL, ASK: ASK, start: start, step: step, tell: tell, clean: clean, ask: ask, FULL: FULL, cell: cellOf, depot: depot, others: others };
  if (typeof module !== 'undefined') module.exports = root.SUPPLY_NEAR;
})(typeof window === 'undefined' ? globalThis : window);
