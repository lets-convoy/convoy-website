// The rules of Trail Badges, with no drawing and no page access. The cards and numbers are the tables at the top.
// Everyone takes their turn in the same round. Then the round ends: hands are thrown in, new ones drawn, and obstacles land.
// Chance is only shuffling, from a seed, with one stream for each player, so the order players act in changes nothing.
(function (root) {
  'use strict';
  var RULES = {
    hand: 5, trucks: 3, camp: 4,          // cards drawn, trucks that can work, and the most wood or rock camp holds
    rounds: 25,                           // every game ends by here
    badges: { few: 6, many: 10 },         // badge cards of each kind, for one or two players and for three or four
    bear: 8, jobs: 10, fuel: 40,
    start: { jerry: 6, hatchet: 1, prybar: 1, creek: 2 }
  };
  var TRUCKS = ['Rust', 'Slate', 'Ochre'];

  // kind: 'fuel' counts by itself, 'job' takes a truck, 'badge' is points and does nothing else, 'mud' is nothing.
  // bonus: when a job does more. 'lead' first truck, 'tail' last truck, 'follow' the truck ahead did something.
  var CARDS = {
    jerry:   { name: 'Jerry can', kind: 'fuel', cost: 0, fuel: 1 },
    drum:    { name: 'Fuel drum', kind: 'fuel', cost: 3, fuel: 2 },
    tanker:  { name: 'Tanker', kind: 'fuel', cost: 6, fuel: 3 },
    creek:   { name: 'Fordyce Creek', kind: 'badge', cost: 2, points: 1 },
    imogene: { name: 'Imogene Pass', kind: 'badge', cost: 5, points: 3 },
    rubicon: { name: 'Rubicon', kind: 'badge', cost: 7, wood: 1, rock: 1, points: 6 },
    bear:    { name: 'Black Bear Pass', kind: 'badge', cost: 2, wood: 2, rock: 2, points: 3 },
    mud:     { name: 'Mud', kind: 'mud', cost: 0, text: 'Does nothing. It only gets in the way.' },
    hatchet: { name: 'Hatchet', kind: 'job', cost: 2, text: '+1 wood, +1 fuel.' },
    prybar:  { name: 'Pry bar', kind: 'job', cost: 2, text: '+1 rock, +1 fuel.' },

    spotter:  { name: 'Spotter', kind: 'job', cost: 3, bonus: 'lead', text: '+2 cards.', more: 'Lead truck: +1 more card.' },
    helper:   { name: 'Helper', kind: 'job', cost: 4, free: true, text: '+1 card, +1 fuel. Takes no truck.' },
    firewood: { name: 'Firewood stack', kind: 'job', cost: 3, bonus: 'follow', text: '+2 wood, +1 fuel.', more: 'After a truck that got wood or rock: +1 card.' },
    crusher:  { name: 'Rock crusher', kind: 'job', cost: 3, bonus: 'lead', text: '+2 rock, +1 fuel.', more: 'Lead truck: +2 fuel.' },
    kitchen:  { name: 'Camp kitchen', kind: 'job', cost: 3, text: '+1 fuel. Burn 1 wood: +3 cards, +1 buy. No wood: +1 card.' },
    supply:   { name: 'Supply line', kind: 'job', cost: 3, text: '+1 buy. Trade up to 2 wood or rock for 2 fuel each.' },
    winch:    { name: 'Winch', kind: 'job', cost: 4, bonus: 'follow', text: '+2 fuel.', more: '+1 fuel for each truck ahead of it.' },
    towrope:  { name: 'Tow rope', kind: 'job', cost: 4, bonus: 'follow', text: 'Does the job of the truck ahead again, +2 fuel.', more: 'Lead truck: just +1 fuel.' },
    lights:   { name: 'Headlights', kind: 'job', cost: 3, bonus: 'tail', text: '+1 card, +1 fuel.', more: 'Tail truck: +2 more fuel.' },
    shortcut: { name: 'Shortcut', kind: 'job', cost: 3, text: '+1 fuel, +1 buy. Cards cost 1 less fuel this turn.' },
    tuneup:   { name: 'Tune-up', kind: 'job', cost: 2, trash: 2, text: 'Throw away up to 2 cards from your hand for good. +2 cards, +1 fuel.' },
    skirun:   { name: 'Ski run', kind: 'job', cost: 5, bonus: 'follow', text: '+3 fuel.', more: 'After a truck that drew cards: +2 cards.' },
    flare:    { name: 'Flare', kind: 'job', cost: 2, guard: true, text: '+2 fuel. In your hand, obstacles miss you.' },
    radio:    { name: 'Radio mast', kind: 'job', cost: 4, guard: true, text: '+2 cards, +1 fuel. In your hand, obstacles miss you.' },
    weeds:    { name: 'Tumbleweeds', kind: 'job', cost: 4, attack: 'weeds', text: '+2 fuel. Others lose a card from their next hand.' },
    elk:      { name: 'Elk crossing', kind: 'job', cost: 5, attack: 'elk', text: '+1 card, +1 fuel. Others get only 2 trucks next turn.' },
    mudpit:   { name: 'Mud hole', kind: 'job', cost: 5, attack: 'mud', text: '+1 card, +1 fuel. Others pick up a Mud card.' }
  };
  var POOL = ['spotter', 'helper', 'firewood', 'crusher', 'kitchen', 'supply', 'winch', 'towrope', 'lights', 'shortcut', 'tuneup', 'skirun', 'flare', 'radio', 'weeds', 'elk', 'mudpit'];
  var BADGES = ['creek', 'imogene', 'rubicon', 'bear'];
  var MARKET = 8;
  // The market for a first game: one of each idea, and one obstacle with the card that stops it.
  var FIRST = ['flare', 'firewood', 'crusher', 'spotter', 'winch', 'tuneup', 'weeds', 'towrope'];

  function rng(seed) {
    var a = seed >>> 0;
    return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function shuffle(list, random) { for (var i = list.length - 1; i > 0; i--) { var j = Math.floor(random() * (i + 1)), t = list[i]; list[i] = list[j]; list[j] = t; } return list; }

  // A market for this seed: eight cards, always the two that gather wood and rock, a way to draw cards, at most two obstacles,
  // and if there's an obstacle, something that stops it.
  function market(seed) {
    var random = rng(seed ^ 0x51ED270B);
    for (var tries = 0; tries < 500; tries++) {
      var m = ['firewood', 'crusher'].concat(shuffle(POOL.filter(function (id) { return id !== 'firewood' && id !== 'crusher'; }), random).slice(0, MARKET - 2));
      var has = function (list) { return list.some(function (id) { return m.indexOf(id) >= 0; }); };
      var attacks = m.filter(function (id) { return CARDS[id].attack; }).length;
      if (!has(['firewood']) || !has(['crusher']) || !has(['spotter', 'radio', 'kitchen']) || attacks > 2) continue;
      if (attacks && !has(['flare', 'radio'])) continue;
      return sorted(m);
    }
    return sorted(FIRST);
  }
  function sorted(m) { return m.slice().sort(function (a, b) { return CARDS[a].cost - CARDS[b].cost || (CARDS[a].name < CARDS[b].name ? -1 : 1); }); }

  // o: { seed, players (1 to 4), market (ids), convoy (false turns the convoy rules off, for tests), trucks, rounds }
  function Game(o) {
    o = o || {};
    this.seed = (o.seed >>> 0) || 1;
    this.convoy = o.convoy !== false;
    this.trucks = o.trucks || RULES.trucks;
    this.limit = o.rounds || RULES.rounds;
    this.market = o.market ? sorted(o.market) : market(this.seed);
    var n = o.players || 2, badge = n > 2 ? RULES.badges.many : RULES.badges.few, supply = this.supply = {};
    supply.drum = supply.tanker = RULES.fuel;
    BADGES.forEach(function (id) { supply[id] = id === 'bear' ? RULES.bear : badge; });
    this.market.forEach(function (id) { supply[id] = RULES.jobs; });
    this.round = 1; this.over = false; this.players = [];
    this.events = [];
    for (var i = 0; i < n; i++) {
      var p = { random: rng(this.seed + 7919 * (i + 1)), deck: [], hand: [], discard: [], played: [], wood: 0, rock: 0, hit: {}, out: {}, did: [], got: [], lastDid: [], lastGot: [], lastHit: [], lastGuard: [] };
      for (var id in RULES.start) for (var k = 0; k < RULES.start[id]; k++) p.deck.push(id);
      shuffle(p.deck, p.random); this.players.push(p); this.fresh(p);
      this.draw(p, RULES.hand);
    }
    this.open = this.piles();
  }
  // What a turn starts with.
  Game.prototype.fresh = function (p) { p.jobs = []; p.bonus = 0; p.buys = 1; p.off = 0; p.done = false; p.spent = 0; p.trucks = this.trucks; p.did = []; p.got = []; p.out = {}; };
  Game.prototype.draw = function (p, n) {
    var got = 0;
    for (; got < n; got++) {
      if (!p.deck.length) { if (!p.discard.length) break; p.deck = shuffle(p.discard, p.random); p.discard = []; }
      p.hand.push(p.deck.pop());
    }
    return got;
  };
  // What's on sale this round. Decided when the round starts, so being quick buys nothing.
  Game.prototype.piles = function () { var o = {}; for (var id in this.supply) o[id] = this.supply[id] > 0; return o; };

  Game.prototype.fuel = function (seat) {
    var p = this.players[seat];
    return p.hand.reduce(function (n, id) { return n + (CARDS[id].fuel || 0); }, p.bonus - p.spent);
  };
  Game.prototype.price = function (seat, id) { var c = CARDS[id]; return { fuel: Math.max(0, c.cost - this.players[seat].off), wood: c.wood || 0, rock: c.rock || 0 }; };
  Game.prototype.can = function (seat, id) {
    var p = this.players[seat];
    if (this.over || !p || p.done || !p.buys || !this.open[id]) return false;
    var c = this.price(seat, id);
    return this.fuel(seat) >= c.fuel && p.wood >= c.wood && p.rock >= c.rock;
  };
  // Why a job can't be played now, or '' if it can.
  Game.prototype.no = function (seat, i) {
    var p = this.players[seat], c = p && CARDS[p.hand[i]];
    if (!c || this.over || p.done) return 'Not now';
    if (c.kind === 'fuel') return 'Fuel counts by itself';
    if (c.kind === 'badge') return 'Badges are for keeping';
    if (c.kind === 'mud') return 'Mud does nothing';
    if (!c.free && p.jobs.length >= p.trucks) return 'All your trucks are busy';
    return '';
  };
  // Would this job's bonus count if it were played next?
  Game.prototype.lit = function (seat, id) {
    var p = this.players[seat], c = CARDS[id], pos = p.jobs.length, ahead = p.jobs[pos - 1];
    if (!this.convoy || !c.bonus || pos >= p.trucks) return false;
    if (c.bonus === 'lead') return pos === 0;
    if (c.bonus === 'tail') return pos === p.trucks - 1;
    if (id === 'firewood') return !!ahead && (ahead.wood > 0 || ahead.rock > 0);
    if (id === 'skirun') return !!ahead && ahead.cards > 0;
    return !!ahead;
  };

  // Plays the job at place i in the hand. trash: places in the hand, after the job has left it, to throw away (Tune-up).
  Game.prototype.play = function (seat, i, trash) {
    if (this.no(seat, i)) return false;
    var p = this.players[seat], id = p.hand.splice(i, 1)[0], c = CARDS[id];
    p.played.push(id); p.did.push(id);
    var done = { id: id, wood: 0, rock: 0, cards: 0, fuel: 0, lit: false };
    this.run(seat, id, done, trash);
    if (!c.free) p.jobs.push(done);
    this.events.push({ type: 'job', seat: seat, id: id, truck: c.free ? -1 : p.jobs.length - 1, wood: done.wood, rock: done.rock, cards: done.cards, fuel: done.fuel, lit: done.lit });
    return true;
  };
  Game.prototype.run = function (seat, id, done, trash, again) {
    var g = this, p = this.players[seat], c = CARDS[id], on = this.convoy;
    var pos = p.jobs.length, ahead = p.jobs[pos - 1], lead = on && pos === 0, tail = on && pos === p.trucks - 1, follow = on && ahead;
    function fuel(n) { p.bonus += n; done.fuel += n; }
    function cards(n) { done.cards += g.draw(p, n); }
    function gain(what, n) { var was = p[what]; p[what] = Math.min(RULES.camp, was + n); done[what] += p[what] - was; }
    function lit() { done.lit = true; }
    if (c.attack) p.out[c.attack] = true;
    if (id === 'hatchet') { gain('wood', 1); fuel(1); }
    else if (id === 'prybar') { gain('rock', 1); fuel(1); }
    else if (id === 'spotter') { cards(2); if (lead) { cards(1); lit(); } }
    else if (id === 'helper') { cards(1); fuel(1); }
    else if (id === 'firewood') { var warm = follow && (ahead.wood > 0 || ahead.rock > 0); gain('wood', 2); fuel(1); if (warm) { cards(1); lit(); } }
    else if (id === 'crusher') { gain('rock', 2); fuel(1); if (lead) { fuel(2); lit(); } }
    else if (id === 'kitchen') { fuel(1); if (p.wood) { p.wood--; cards(3); p.buys++; } else cards(1); }
    else if (id === 'supply') { p.buys++; for (var k = 0; k < 2 && p.wood + p.rock > 0; k++) { if (p.wood >= p.rock) p.wood--; else p.rock--; fuel(2); } }
    else if (id === 'winch') { fuel(2); if (follow) { fuel(pos); lit(); } }
    else if (id === 'towrope') {
      if (follow && !again) { lit(); this.run(seat, ahead.id, done, trash, true); fuel(2); }
      else fuel(1);
    }
    else if (id === 'lights') { cards(1); fuel(1); if (tail) { fuel(2); lit(); } }
    else if (id === 'shortcut') { p.buys++; p.off++; fuel(1); }
    else if (id === 'tuneup') {
      var seen = {}, out = (Array.isArray(trash) ? trash : []).filter(function (n) { var ok = n === Math.floor(n) && n >= 0 && n < p.hand.length && !seen[n] && CARDS[p.hand[n]].kind !== 'badge'; seen[n] = true; return ok; }).slice(0, c.trash);
      out.sort(function (a, b) { return b - a; }).forEach(function (n) { p.hand.splice(n, 1); });
      if (out.length) this.events.push({ type: 'trash', seat: seat, n: out.length });
      cards(2); fuel(1);
    }
    else if (id === 'skirun') { var fresh = follow && ahead.cards > 0; fuel(3); if (fresh) { cards(2); lit(); } }
    else if (id === 'flare') fuel(2);
    else if (id === 'radio') { cards(2); fuel(1); }
    else if (id === 'weeds') fuel(2);
    else if (id === 'elk') { cards(1); fuel(1); }
    else if (id === 'mudpit') { cards(1); fuel(1); }
  };
  Game.prototype.buy = function (seat, id) {
    if (!CARDS[id] || !this.can(seat, id)) return false;
    var p = this.players[seat], c = this.price(seat, id);
    p.spent += c.fuel; p.wood -= c.wood; p.rock -= c.rock; p.buys--;
    this.supply[id]--; p.discard.push(id); p.got.push(id);
    this.events.push({ type: 'buy', seat: seat, id: id });
    return true;
  };
  // This player's turn is over. When everyone's is, so is the round.
  Game.prototype.end = function (seat) {
    var p = this.players[seat];
    if (this.over || !p || p.done) return false;
    p.done = true;
    if (this.players.every(function (q) { return q.done; })) this.next();
    return true;
  };
  Game.prototype.ending = function () {
    var supply = this.supply, empty = Object.keys(supply).filter(function (id) { return supply[id] <= 0; }).length;
    return supply.rubicon <= 0 || supply.imogene <= 0 || empty >= 3 || this.round >= this.limit;
  };
  Game.prototype.next = function () {
    var g = this, last = this.ending();
    this.players.forEach(function (p) { p.lastDid = p.did; p.lastGot = p.got; });
    var out = this.players.map(function (p) { return p.out; });
    this.players.forEach(function (p, seat) {
      p.discard = p.discard.concat(p.hand, p.played); p.hand = []; p.played = [];
      g.fresh(p); p.lastHit = []; p.lastGuard = [];
      if (last) return;
      var hit = {};
      out.forEach(function (o, from) { if (from !== seat) for (var k in o) hit[k] = true; });
      if (hit.mud) p.discard.push('mud');
      g.draw(p, RULES.hand);
      var kinds = Object.keys(hit);
      if (!kinds.length) return;
      // Mud is picked up before the draw, so a flare can't stop it unless it's checked here too.
      if (p.hand.some(function (id) { return CARDS[id].guard; })) {
        if (hit.mud) { var at = p.discard.lastIndexOf('mud'); if (at >= 0) p.discard.splice(at, 1); else { at = p.hand.lastIndexOf('mud'); if (at >= 0) { p.hand.splice(at, 1); g.draw(p, 1); } else { at = p.deck.lastIndexOf('mud'); if (at >= 0) p.deck.splice(at, 1); } } }
        p.lastGuard = kinds; g.events.push({ type: 'guard', seat: seat, kinds: kinds }); return;
      }
      if (hit.weeds && p.hand.length) p.discard.push(p.hand.splice(Math.floor(p.random() * p.hand.length), 1)[0]);
      if (hit.elk && p.trucks > 1) p.trucks--;
      p.lastHit = kinds;
      g.events.push({ type: 'hit', seat: seat, kinds: kinds });
    });
    if (last) { this.over = true; this.events.push({ type: 'end' }); return; }
    this.round++; this.open = this.piles();
    this.events.push({ type: 'round', round: this.round });
  };

  Game.prototype.all = function (seat) { var p = this.players[seat]; return p.deck.concat(p.hand, p.discard, p.played); };
  Game.prototype.points = function (seat) { return this.all(seat).reduce(function (n, id) { return n + (CARDS[id].points || 0); }, 0); };
  Game.prototype.badges = function (seat) { var o = { creek: 0, imogene: 0, rubicon: 0, bear: 0 }; this.all(seat).forEach(function (id) { if (o[id] !== undefined) o[id]++; }); return o; };
  // Most points wins. A tie goes to whoever carries the fewest cards, and a tie there is shared.
  Game.prototype.winners = function () {
    var g = this, best = null, list = [];
    this.players.forEach(function (p, i) {
      var v = g.points(i) * 1000 - g.all(i).length;
      if (best === null || v > best) { best = v; list = [i]; } else if (v === best) list.push(i);
    });
    return list;
  };

  var api = { RULES: RULES, CARDS: CARDS, POOL: POOL, BADGES: BADGES, TRUCKS: TRUCKS, FIRST: FIRST, Game: Game, market: market, rng: rng, shuffle: shuffle };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.BADGES_SIM = api;
})(typeof window !== 'undefined' ? window : this);
