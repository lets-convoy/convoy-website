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

  var api = { view: view, apply: apply };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.BADGES_CREW = api;
})(typeof window !== 'undefined' ? window : this);
