// What one player may see of a game, and what they may ask to do. The screen is drawn only from this, so a guest
// online gets exactly what someone at the table would: their own hand, never anyone else's or the order of a deck.
(function (root) {
  'use strict';
  var SIM = typeof module !== 'undefined' && module.exports ? require('./sim.js') : root.BADGES_SIM, CARDS = SIM.CARDS;

  // names: one for each seat. done: the last events worth telling, already filtered to public ones.
  function view(g, seat, names) {
    var p = g.players[seat];
    var v = {
      round: g.round, limit: g.limit, over: g.over, seat: seat, market: g.market.slice(), supply: Object.assign({}, g.supply), open: Object.assign({}, g.open),
      me: {
        hand: p.hand.slice(), played: p.played.slice(), jobs: p.jobs.map(function (j) { return { id: j.id, wood: j.wood, rock: j.rock, cards: j.cards, fuel: j.fuel, lit: j.lit }; }),
        deck: p.deck.length, discard: p.discard.length, trucks: p.trucks, wood: p.wood, rock: p.rock, fuel: g.fuel(seat), buys: p.buys, off: p.off, done: p.done,
        got: p.got.slice(), did: p.did.slice(), hit: p.lastHit.slice(), guard: p.lastGuard.slice(),
        // Why each card can't be played, and whether its bonus would count if played now.
        no: p.hand.map(function (_, i) { return g.no(seat, i); }), lit: p.hand.map(function (id, i) { return !g.no(seat, i) && g.lit(seat, id); })
      },
      can: {},
      players: g.players.map(function (q, i) {
        return { name: names[i], points: g.points(i), cards: g.all(i).length, badges: g.badges(i), done: q.done, got: q.lastGot.slice(), did: q.lastDid.slice(), hit: q.lastHit.slice() };
      })
    };
    Object.keys(g.supply).forEach(function (id) { v.can[id] = g.can(seat, id); });
    if (g.over) v.winners = g.winners();
    return v;
  }
  // An order from a player, checked against the rules. Anything odd is simply not done.
  function apply(g, seat, o) {
    if (!o || typeof o !== 'object' || !g.players[seat]) return false;
    if (o.do === 'play') {
      var trash = Array.isArray(o.trash) && o.trash.length <= 2 ? o.trash : null;
      return typeof o.i === 'number' && o.i === Math.floor(o.i) && o.i >= 0 && o.i < g.players[seat].hand.length && g.play(seat, o.i, trash);
    }
    if (o.do === 'buy') return typeof o.id === 'string' && Object.prototype.hasOwnProperty.call(CARDS, o.id) && Object.prototype.hasOwnProperty.call(g.supply, o.id) && g.buy(seat, o.id);
    if (o.do === 'end') return g.end(seat);
    return false;
  }

  // A view that came over the network, rebuilt from only what's expected, so nothing odd reaches the screen.
  // Names are never taken from another device. Answers null if it can't be a real table.
  var BADGES = ['creek', 'imogene', 'rubicon', 'bear'], BLOWS = ['weeds', 'elk', 'mud'];
  function int(x, low, high) { x = Math.floor(+x); return x >= low ? Math.min(high, x) : low; }
  function known(id) { return typeof id === 'string' && Object.prototype.hasOwnProperty.call(CARDS, id); }
  function ids(a, most) { return Array.isArray(a) ? a.slice(0, most).filter(known) : []; }
  function clean(x) {
    if (!x || typeof x !== 'object' || !x.me || !Array.isArray(x.players) || x.players.length < 2 || x.players.length > 4) return null;
    var m = x.me, hand = ids(m.hand, 200), market = ids(x.market, 12), supply = {}, open = {}, can = {};
    if (!Array.isArray(m.hand) || hand.length !== Math.min(200, m.hand.length) || market.length < 1) return null;
    BADGES.concat(market, ['drum', 'tanker']).forEach(function (id) { supply[id] = int(x.supply && x.supply[id], 0, 99); open[id] = !!(x.open && x.open[id]); can[id] = !!(x.can && x.can[id]); });
    var v = {
      round: int(x.round, 1, 99), limit: int(x.limit, 1, 99), over: !!x.over, seat: int(x.seat, 0, x.players.length - 1), market: market, supply: supply, open: open, can: can,
      me: {
        hand: hand, played: ids(m.played, 200),
        jobs: (Array.isArray(m.jobs) ? m.jobs : []).slice(0, 12).filter(function (j) { return j && known(j.id); }).map(function (j) { return { id: j.id, wood: int(j.wood, 0, 99), rock: int(j.rock, 0, 99), cards: int(j.cards, 0, 99), fuel: int(j.fuel, 0, 99), lit: !!j.lit }; }),
        deck: int(m.deck, 0, 999), discard: int(m.discard, 0, 999), trucks: int(m.trucks, 0, 3), wood: int(m.wood, 0, 99), rock: int(m.rock, 0, 99), fuel: int(m.fuel, 0, 999), buys: int(m.buys, 0, 99), off: int(m.off, 0, 99), done: !!m.done,
        got: ids(m.got, 20), did: ids(m.did, 20), hit: blows(m.hit), guard: blows(m.guard),
        no: hand.map(function (_, i) { return !!(m.no && m.no[i]); }), lit: hand.map(function (_, i) { return !!(m.lit && m.lit[i]); })
      },
      players: x.players.map(function (q) {
        q = q || {}; var badges = {};
        BADGES.forEach(function (id) { badges[id] = int(q.badges && q.badges[id], 0, 99); });
        return { points: int(q.points, 0, 999), cards: int(q.cards, 0, 999), badges: badges, done: !!q.done, got: ids(q.got, 20), did: ids(q.did, 20), hit: blows(q.hit) };
      })
    };
    if (v.over) v.winners = (Array.isArray(x.winners) ? x.winners : []).slice(0, 4).map(function (w) { return int(w, 0, v.players.length - 1); });
    return v;
  }
  function blows(a) { return Array.isArray(a) ? a.slice(0, 6).filter(function (k) { return BLOWS.indexOf(k) >= 0; }) : []; }

  var api = { view: view, apply: apply, clean: clean, int: int };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.BADGES_CREW = api;
})(typeof window !== 'undefined' ? window : this);
