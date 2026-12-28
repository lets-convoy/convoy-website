// Neighbors: the rules for playing side by side online, on top of sim.js. Each player runs one of the three maps on their own
// device, and only goods cross the border. No drawing or page access here, so scripts can play it.
//
// Every map makes things the others can't: steel, planks or glass from the start, and engines, bricks or bread from its
// fifth project. Trucks bring them to the border depot. From there they go by themselves to whoever asked, or else to
// whoever has least, and land in a depot of their own on that map. The game ends when every map has its grand project.
//
// Nothing depends on a single message. Each map says how much it has ever sent to each neighbor, and each neighbor remembers
// how much of that has arrived. The difference is what is on its way.
(function (root) {
  'use strict';
  var DATA = root.SUPPLY_DATA, SIM = root.SUPPLY_SIM, LAND = root.SUPPLY_LAND, K = DATA.BUILDINGS, P = SIM.Sim.prototype, STEP = SIM.STEP;
  var SPECIAL = ['steel', 'plank', 'glass'], SECOND = ['engine', 'brick', 'bread'], ALL = SPECIAL.concat(SECOND); // A map's own two are at its number, and three further on.
  var CHAIN = { steel: ['mine', 'smelter'], plank: ['sawmill'], glass: ['sandpit', 'glassworks'], engine: ['engineshop'], brick: ['claypit', 'kiln'], bread: ['farm', 'bakery'] };
  var LATER = 4; // How many projects come before the second goods. Their makers come with the next one.
  var ASK = 20, FULL = 30, MOST = 60, START = 12, EARNS = 20; // How many a request is for, what a depot is kept filled to, the most it holds, what it opens with, and the most trucks requests can bring.
  // The trading post: seconds for each load, and how many it keeps there. The first is while a neighbor sends. The second is
  // for when they're away, far behind, can't make it yet, or a depot has stood nearly empty, so nobody waits on anyone.
  var POST = [[10, 4], [3.5, 15]], BEHIND = 2, DRY = 30;
  var RAIL = { stone: 40, special: 30 }; // What each map's part of the railway takes: stone, and some of every specialty.
  var MARKS = { seam: 'O', dune: 'S', clay: 'C', field: 'W' }; // How those two spots are written in a map.
  // Where the depots stand, along edges that never get more land. Column and row on the first tile.
  var PLACES = [
    { border: [0, 4], plank: [0, 7], glass: [0, 9], rail: [0, 11], brick: [0, 5], bread: [0, 3] },
    { border: [0, 1], steel: [0, 4], glass: [0, 8], rail: [0, 10], engine: [2, 9], bread: [2, 3] },
    { border: [0, 5], steel: [0, 6], plank: [0, 9], rail: [3, 11], engine: [0, 11], brick: [2, 7] }
  ];

  K.border = { name: 'Border depot', on: 'depot', fixed: true, out: true, room: 20 };
  K.rail = { name: 'Railway', on: 'depot', fixed: true, rail: true };
  ALL.forEach(function (g) { K['in-' + g] = { name: DATA.GOODS[g].name + ' depot', on: 'depot', makes: g, fixed: true, in: true, room: MOST }; });
  DATA.SPOTS.depot = { name: 'Border depot' };

  function copy(o) { return JSON.parse(JSON.stringify(o)); }
  var MAPS = DATA.REGIONS.slice(0, 3).map(function (r, n) {
    var own = SPECIAL[n], others = ALL.filter(function (g) { return ALL.indexOf(g) % 3 !== n; }), banned = [], tiles = copy(r.tiles), home = tiles[0], w = r.tileW, h = r.tileH, ox = home.at[0] * w, oy = home.at[1] * h;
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
  // From the second goods on there are four to bring in. Each stage takes one from each neighbor, half each, and the next
  // stage takes their other ones.
  function paired(n, needs, turn) {
    var out = {}, all = 0;
    Object.keys(needs).forEach(function (g) { var i = ALL.indexOf(g); if (i >= 0 && i % 3 !== n) all += needs[g]; else out[g] = needs[g]; });
    var near = [0, 1, 2].filter(function (m) { return m !== n; }), first = Math.round(all / 4) * 2;
    if (first) out[ALL[near[0] + 3 * (turn % 2)]] = first;
    if (all - first) out[ALL[near[1] + 3 * (1 - turn % 2)]] = all - first;
    return out;
  }
  var fit = P.fit;
  P.fit = function (t, i) {
    var s = this, n = s.region.near - 1;
    t = fit.call(s, t, i);
    if (!(n >= 0) || i < s.uncut) return t;
    // The first two stages teach where things come from, so they stay as written.
    return Object.assign({}, t, { stages: t.stages.map(function (g, k) {
      if (i === 0 && k < 2) return g;
      if (i < LATER) return Object.assign({}, g, { needs: evened(n, g.needs) });
      // Land made before the second goods may still offer what now belongs to a neighbor.
      return Object.assign({}, g, { needs: paired(n, g.needs, i + k), unlock: g.unlock.filter(function (u) { return s.region.banned.indexOf(u) < 0; }) });
    }) });
  };

  // ---------- The rules of a depot ----------

  function wrap(name, f) { var old = P[name]; P[name] = function () { var K1 = arguments[0] && arguments[0].kind && K[arguments[0].kind]; return f.call(this, old, arguments, K1); }; }
  wrap('takes', function (old, a, k) { return !k || !k.fixed ? old.apply(this, a) : k.out ? ALL.indexOf(a[1]) % 3 === this.region.near - 1 : k.rail ? !!(a[0].needs && a[0].needs[a[1]]) : false; });
  wrap('room', function (old, a, k) { return !k || !k.fixed ? old.apply(this, a) : k.rail ? a[0].needs ? a[0].needs[a[1]] - a[0].stock[a[1]] : 1 : k.room - a[0].stock[a[1]]; });
  wrap('status', function (old, a, k) { return k && k.fixed ? { state: 'site' } : old.apply(this, a); });
  wrap('work', function (old, a, k) { if (!k || !k.fixed) old.apply(this, a); });
  wrap('clear', function (old, a) { var b = this.buildings[a[0]]; return b && K[b.kind].fixed ? false : old.apply(this, a); });
  wrap('spot', function (old, a) { return this.ground[a[0]] === 'D' ? this.locked(a[0]) ? '' : 'depot' : old.apply(this, a); });
  wrap('choices', function (old, a) { return this.ground[a[0]] === 'D' ? [] : old.apply(this, a); }); // Depots put themselves there.
  wrap('people', function (old, a) { return old.apply(this, a) + (this.trade ? this.trade.people : 0); });
  wrap('perk', function (old, a) { var n = old.apply(this, a); return a[1] === 'speed' && this.trade && this.trade.won ? Math.max(n, 1.2) : n; });
  wrap('save', function (old, a) { var text = old.apply(this, a); return this.trade ? '{"trade":' + JSON.stringify(this.trade) + ',' + text.slice(1) : text; });
  var load = SIM.load;
  SIM.load = function (text) { var s = load(text), t = s && s.region.near && JSON.parse(text).trade; if (t) s.trade = pad(t); return s && s.region.near && !t ? null : s; };
  // Games saved before the second goods counted three loads each way.
  function pad(t) { ['sent', 'got', 'thanked'].forEach(function (k) { while (t[k].length < 6) t[k].push(0); }); t.dry = t.dry || {}; return t; }

  // ---------- A map of your own ----------

  function cellOf(s, k) { var t = s.region.tiles[0].at, p = s.region.spots[k]; return (t[1] * s.region.tileH + p[1]) * s.W + t[0] * s.region.tileW + p[0]; }
  function depot(s, g) { return s.buildings[cellOf(s, g)]; }
  function others(s) { return [0, 1, 2].filter(function (n) { return n !== s.region.near - 1; }); }
  function start(n, seed) {
    var s = new SIM.Sim(MAPS[n], seed);
    s.trade = { sent: [0, 0, 0, 0, 0, 0], got: [0, 0, 0, 0, 0, 0], ask: {}, filled: {}, thanked: [0, 0, 0, 0, 0, 0], people: 0, earned: 0, post: {}, dry: {}, rail: 0, won: false };
    var border = s.put('border', cellOf(s, 'border'));
    border.stock[SPECIAL[n]] = border.stock[SECOND[n]] = 0;
    s.put('rail', cellOf(s, 'rail'));
    others(s).forEach(function (m) { s.put('in-' + SPECIAL[m], cellOf(s, SPECIAL[m])).stock[SPECIAL[m]] = START; });
    return s;
  }
  // The depots for the second goods go up when the map gets that far, over any road that was there.
  function later(s) {
    if (s.tile() < LATER || depot(s, SECOND[others(s)[0]])) return;
    var border = s.buildings[cellOf(s, 'border')];
    border.stock[SECOND[s.region.near - 1]] = border.stock[SECOND[s.region.near - 1]] || 0;
    others(s).forEach(function (m) { var c = cellOf(s, SECOND[m]); if (s.isRoad(c)) s.remove([c]); s.put('in-' + SECOND[m], c).stock[SECOND[m]] = START; });
    s.fields = {}; s.events.push({ type: 'depots' });
  }
  // What the others need to know about a map.
  function tell(s) {
    var t = s.trade, have = {}, rail = s.buildings[cellOf(s, 'rail')], part = 0, k;
    ALL.forEach(function (g) { var b = ALL.indexOf(g) % 3 !== s.region.near - 1 && depot(s, g); if (b && K[b.kind].in) have[g] = b.stock[g]; });
    if (rail.needs) { k = Object.keys(rail.needs); k.forEach(function (g) { part += Math.min(1, rail.stock[g] / rail.needs[g]) / k.length; }); }
    return { tile: s.tile(), done: s.grand ? 1 : 0, people: s.people(), sent: t.sent.slice(), got: t.got.slice(), have: have, ask: copy(t.ask), filled: copy(t.filled), rail: t.rail, part: t.rail === 2 ? 1 : part };
  }
  // It comes from someone else's device, so only numbers get through, and only sensible ones.
  function clean(p) {
    if (!p || typeof p !== 'object') return null;
    function n(v, most) { v = Math.floor(+v); return v >= 0 && v <= (most || 1e7) ? v : 0; }
    function six(l) { return [0, 1, 2, 3, 4, 5].map(function (i) { return n(Array.isArray(l) ? l[i] : 0); }); }
    function goods(o, f) { var out = {}; ALL.forEach(function (g) { if (o && typeof o === 'object' && o[g] !== undefined && o[g] !== null) out[g] = f(o[g]); }); return out; }
    return { tile: n(p.tile), done: n(p.done, 1), people: n(p.people), sent: six(p.sent), got: six(p.got), have: goods(p.have, function (v) { return n(v, 999); }), ask: goods(p.ask, function (v) { return { need: n(v.need, 99), have: n(v.have, 99) }; }), filled: goods(p.filled, function (v) { return n(v); }), rail: n(p.rail, 2), part: Math.max(0, Math.min(1, +p.part || 0)) };
  }
  function ask(s, good) {
    var i = ALL.indexOf(good), b = i >= 0 && i % 3 !== s.region.near - 1 && depot(s, good);
    if (!b || s.trade.ask[good] || b.stock[good] >= FULL) return false;
    s.trade.ask[good] = { need: ASK, have: 0 }; return true;
  }
  function thank(s, what, who) {
    var t = s.trade, trucks = t.earned < EARNS ? 1 : 0, o = {}; o[what] = ASK;
    var people = Math.round(s.settlers(o) / 10) * 10; t.earned += trucks; s.bonus += trucks; t.people += people;
    s.events.push({ type: 'traded', good: what, who: who, people: people, trucks: trucks });
  }

  // One step of trading, after each step of the map. all is what every map said last, by number, or null where nobody plays.
  // Loads are counted by neighbor, with the second goods three further on.
  function step(s, all) {
    var t = s.trade, me = s.region.near - 1;
    later(s);
    if (s.tick % 15 === 0) [0, 3].forEach(function (tier) { // One load of each over the border.
      var own = ALL[me + tier], b = s.buildings[cellOf(s, 'border')], best = -1, least = 1e9;
      if (b.stock[own] > 0) {
        others(s).forEach(function (m) {
          var o = all[m]; if (!o || tier && o.tile < LATER) return;
          var way = Math.max(0, t.sent[m + tier] - o.got[me + tier]), want = o.ask[own], due = want ? want.need - want.have - way : 0, has = (o.have[own] || 0) + way;
          if (due <= 0 && has >= FULL || has >= MOST) return;
          var rank = has - (due > 0 ? 1000 : 0); if (rank < least) { least = rank; best = m; }
        });
        if (best >= 0) { b.stock[own]--; s.used[own]++; t.sent[best + tier]++; }
      }
      // They got what they asked for.
      others(s).forEach(function (m) { var n = all[m] ? all[m].filled[own] || 0 : 0; if (n > t.thanked[m + tier]) { t.thanked[m + tier] = n; thank(s, own, m); } });
    });
    others(s).forEach(function (m) {
      [0, 3].forEach(function (tier) {
        var g = ALL[m + tier], b = depot(s, g), q = t.ask[g], o = all[m];
        if (!b) return;
        if (s.tick % 10 === 5 && o && o.sent[me + tier] > t.got[m + tier] && b.stock[g] < MOST) { // Loads coming in take a moment on the way.
          t.got[m + tier]++; b.stock[g]++; s.made[g]++;
          if (q && ++q.have >= q.need) { delete t.ask[g]; t.filled[g] = (t.filled[g] || 0) + 1; thank(s, g, me); q = null; }
        }
        var cant = !o || tier && o.tile <= LATER;
        t.dry[g] = b.stock[g] < POST[0][1] ? (t.dry[g] || 0) + STEP : b.stock[g] >= POST[1][1] ? 0 : t.dry[g] || 0;
        var post = POST[cant || o.tile + BEHIND <= s.tile() || t.dry[g] > DRY ? 1 : 0];
        if (b.stock[g] >= post[1] && !(q && cant)) { t.post[g] = 0; return; }
        if ((t.post[g] = (t.post[g] || 0) + STEP) < post[0]) return;
        t.post[g] = 0; b.stock[g]++; s.made[g]++;
        if (q && cant && ++q.have >= q.need) { delete t.ask[g]; t.filled[g] = (t.filled[g] || 0) + 1; }
      });
    });
    if (s.tick % 30 === 0) { rail(s, all); finale(s, all); }
  }
  // The end: every map that's being played has built its grand project.
  function finale(s, all) {
    var me = s.region.near - 1;
    var t = s.trade;
    // A neighbor who has sent something but hasn't been heard from since the page opened may not be done.
    if (t.finale || !s.grand || !all.every(function (o, m) { return m === me || (o ? o.done : !t.got[m] && !t.got[m + 3]); })) return;
    s.trade.finale = true; s.events.push({ type: 'finale' });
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

  root.SUPPLY_NEAR = { MAPS: MAPS, SPECIAL: SPECIAL, SECOND: SECOND, ALL: ALL, LATER: LATER, ASK: ASK, start: start, step: step, tell: tell, clean: clean, ask: ask, FULL: FULL, cell: cellOf, depot: depot, others: others };
  if (typeof module !== 'undefined') module.exports = root.SUPPLY_NEAR;
})(typeof window === 'undefined' ? globalThis : window);
