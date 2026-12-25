// The computer player. It plays through the same rules as a person, and never looks at the order of its own deck.
//   next(game, seat, plan)  one step: { do: 'play', i, trash }, { do: 'buy', id } or { do: 'end' }
//   act(game, seat, step)   does it
//   turn(game, seat, plan)  the whole turn
(function (root) {
  'use strict';
  var SIM = typeof module !== 'undefined' && module.exports ? require('./sim.js') : root.BADGES_SIM, CARDS = SIM.CARDS;

  // What each plan likes. most: how many copies it wants. green: the round it starts on the middle badge.
  // Higher numbers are bought first.
  var PLANS = {
    // The computer players in the game: a bit of everything.
    ranger: { green: 11, small: 3, want: { tanker: 60, drum: 30, towrope: 34, skirun: 36, spotter: 33, radio: 29, kitchen: 28, winch: 32, helper: 31, lights: 26, shortcut: 22, supply: 24, crusher: 27, firewood: 25, weeds: 23, elk: 30, mudpit: 29, flare: 20, tuneup: 26 }, most: { tanker: 3, drum: 4, jobs: 2, all: 6 } },
    builder: { green: 12, small: 3, want: { spotter: 46, helper: 48, kitchen: 44, skirun: 45, towrope: 38, radio: 40, firewood: 36, winch: 37, lights: 35, shortcut: 30, supply: 28, crusher: 34, tanker: 42, drum: 26 }, most: { jobs: 3, tanker: 2, drum: 3, all: 10 } },
    scrapper: { green: 11, small: 3, want: { tuneup: 70, tanker: 62, drum: 32, spotter: 40, helper: 38, winch: 30, towrope: 30, skirun: 36, radio: 31 }, most: { jobs: 1, tanker: 3, drum: 3, all: 4 } },
    rowdy: { green: 11, small: 3, want: { elk: 66, mudpit: 65, weeds: 58, tanker: 55, drum: 30, towrope: 40, spotter: 35, winch: 28 }, most: { jobs: 2, tanker: 3, drum: 4, all: 6 } },
    hauler: { green: 10, small: 3, bear: true, want: { crusher: 55, firewood: 56, towrope: 45, tanker: 36, drum: 34, spotter: 30, winch: 26, supply: 18 }, most: { jobs: 2, tanker: 2, drum: 4, all: 5 } },
    // Only fuel and badges, never a job.
    miser: { green: 10, small: 3, want: { tanker: 60, drum: 30 }, most: { tanker: 8, drum: 20, all: 0 } }
  };

  function count(g, seat, id) { return g.all(seat).filter(function (c) { return c === id; }).length; }
  // How much a plan wants to buy this right now. 0 or less is not at all.
  function want(g, seat, plan, id) {
    var p = PLANS[plan], left = g.supply.rubicon, c = CARDS[id];
    if (c.kind === 'badge') {
      // Working together, only a badge nobody has yet is worth anything, and the dear ones are saved up for.
      if (g.goal) return g.collected().indexOf(id) < 0 ? 100 : 0;
      if (id === 'rubicon') return 100;
      if (id === 'bear') return p.bear ? 90 : 46;
      if (id === 'imogene') return g.round >= p.green || left <= 5 ? 80 : 0;
      return g.round >= g.limit - 3 || left <= p.small - 1 ? 40 : 0;
    }
    var v = p.want[id];
    if (!v) return 0;
    var have = count(g, seat, id), most = p.most[id] !== undefined ? p.most[id] : p.most.jobs;
    if (have >= (c.kind === 'fuel' ? p.most[id] : most)) return 0;
    if (c.kind === 'job') {
      var jobs = g.all(seat).filter(function (x) { return CARDS[x].kind === 'job' && x !== 'hatchet' && x !== 'prybar'; }).length;
      if (jobs >= p.most.all) return 0;
      // Late in the game, a new job hardly comes round again.
      if (left <= 2) return 0;
    }
    // Fewer of the same, and something to stop obstacles once someone uses them.
    if (c.guard && have === 0 && g.players.some(function (q, i) { return i !== seat && q.lastDid.some(function (d) { return CARDS[d].attack; }); })) v += 25;
    return v - have * (c.kind === 'job' ? 6 : 1);
  }
  function bestBuy(g, seat, plan) {
    var best = null, most = 0;
    Object.keys(g.supply).forEach(function (id) {
      if (!g.can(seat, id)) return;
      var v = want(g, seat, plan, id);
      // Between two it wants the same, the dearer one.
      if (v > 0) v += g.price(seat, id).fuel / 100;
      if (v > most) { most = v; best = id; }
    });
    return best;
  }

  // A copy to try things out on, with the deck shuffled afresh so it can't peek.
  function copy(g, seat, random) {
    var c = Object.create(SIM.Game.prototype), p = g.players[seat];
    for (var k in g) if (Object.prototype.hasOwnProperty.call(g, k)) c[k] = g[k];
    c.feed = [];
    // An obstacle touches the others, so they're all copied.
    c.players = g.players.map(function (p) {
      var q = {};
      for (var key in p) q[key] = Array.isArray(p[key]) ? p[key].slice() : p[key];
      q.out = Object.assign({}, p.out); q.random = random; return q;
    });
    SIM.shuffle(c.players[seat].deck, random);
    return c;
  }
  // What to throw away with a Tune-up: mud, then jerry cans once there's better fuel.
  function junk(g, seat, i) {
    var hand = g.players[seat].hand.slice(); hand.splice(i, 1);
    var all = g.all(seat), money = all.reduce(function (n, id) { return n + (CARDS[id].fuel || 0); }, 0);
    var out = [];
    hand.forEach(function (id, n) { if (out.length < 2 && id === 'mud') out.push(n); });
    hand.forEach(function (id, n) { if (out.length < 2 && id === 'jerry' && money - out.filter(function (x) { return hand[x] === 'jerry'; }).length > 5) out.push(n); });
    hand.forEach(function (id, n) { if (out.length < 2 && (id === 'hatchet' || id === 'prybar') && all.length > 11) out.push(n); });
    return out;
  }
  // How good things look: what could be bought now, and what's been made.
  function value(g, seat, plan) {
    var p = g.players[seat], fuel = g.fuel(seat), buy = bestBuy(g, seat, plan), v = buy ? want(g, seat, plan, buy) : 0;
    var miner = PLANS[plan].bear ? 1.6 : 1;
    return v + Math.min(fuel, 10) * 2 + (p.wood + p.rock) * 1.2 * miner + p.hand.length * 1.1 + (p.buys - 1) * 2 + p.off * 2 + Object.keys(p.out).length * 5;
  }
  // The best first job, looking as far ahead as there are trucks.
  function search(g, seat, plan, random, depth) {
    var p = g.players[seat], best = { v: value(g, seat, plan), step: null }, tried = {};
    if (depth > 4) return best;
    for (var i = 0; i < p.hand.length; i++) {
      var id = p.hand[i];
      if (tried[id] || g.no(seat, i)) continue;
      tried[id] = true;
      var trash = CARDS[id].trash ? junk(g, seat, i) : null, c = copy(g, seat, random);
      c.play(seat, i, trash);
      var r = search(c, seat, plan, random, depth + 1), v = r.v + (trash ? trash.length * 9 : 0) + (CARDS[id].free ? 0.5 : 0);
      if (v > best.v + 0.01) best = { v: v, step: { do: 'play', i: i, trash: trash } };
    }
    return best;
  }

  function next(g, seat, plan) {
    var p = g.players[seat];
    if (g.over || g.turn !== seat) return null;
    if (plan === 'idle') return { do: 'end' };
    var random = SIM.rng(g.seed + g.round * 977 + seat * 31 + p.played.length * 7 + p.got.length);
    if (plan === 'careless') {
      // Plays jobs from left to right, then buys anything at all.
      for (var i = 0; i < p.hand.length; i++) if (!g.no(seat, i)) return { do: 'play', i: i, trash: null };
      var any = Object.keys(g.supply).filter(function (id) { return g.can(seat, id); });
      return any.length && random() < 0.85 ? { do: 'buy', id: any[Math.floor(random() * any.length)] } : { do: 'end' };
    }
    if (!p.got.length) { var s = search(g, seat, plan, random, 0); if (s.step) return s.step; }
    var buy = bestBuy(g, seat, plan);
    return buy ? { do: 'buy', id: buy } : { do: 'end' };
  }
  function act(g, seat, step) {
    if (!step) return false;
    if (step.do === 'play') return g.play(seat, step.i, step.trash);
    if (step.do === 'buy') return g.buy(seat, step.id);
    return g.end(seat);
  }
  function turn(g, seat, plan) {
    var n = 0;
    for (; n < 40 && !g.over && g.turn === seat; n++) if (!act(g, seat, next(g, seat, plan))) g.end(seat);
  }

  var api = { PLANS: PLANS, next: next, act: act, turn: turn, want: want };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.BADGES_BOT = api;
})(typeof window !== 'undefined' ? window : this);
