// Checks on the rules themselves: node games/trail-badges/tests/rules.js
var SIM = require('../sim.js'), BOT = require('../bot.js'), play = require('./balance.js').play;
var failed = 0;
function check(ok, what) { if (!ok) { failed++; console.log('FAIL ' + what); } }

// A game where the first player holds exactly these cards.
function table(hand, o) {
  var g = new SIM.Game(Object.assign({ seed: 5, players: 2 }, o)), p = g.players[0];
  p.hand = hand.slice(); p.deck = ['jerry', 'jerry', 'jerry', 'jerry', 'jerry', 'jerry']; p.discard = [];
  return g;
}

var g = table(['spotter', 'spotter', 'winch', 'hatchet', 'jerry']), p = g.players[0];
g.play(0, 0); check(p.hand.length === 7, 'the lead Spotter draws three');
g.play(0, 0); check(p.hand.length === 8, 'the next Spotter draws two');
var before = g.fuel(0); g.play(0, p.hand.indexOf('winch'));
check(g.fuel(0) - before === 4, 'a Winch in the tail truck pulls 2, and 1 for each truck ahead');
check(!g.play(0, p.hand.indexOf('hatchet')), 'only three trucks');

g = table(['helper', 'crusher', 'towrope', 'flare']); p = g.players[0];
g.play(0, 0); check(p.jobs.length === 0, 'a Helper takes no truck');
g.play(0, p.hand.indexOf('crusher')); check(p.rock === 2 && p.bonus === 1 + 3, 'the lead crusher burns less');
g.play(0, p.hand.indexOf('towrope')); check(p.rock === 4, 'a Tow rope does the job ahead again');
g.play(0, p.hand.indexOf('flare')); check(p.rock <= SIM.RULES.camp, 'camp holds only so much');

g = table(['tuneup', 'creek', 'mud', 'jerry']); p = g.players[0];
g.play(0, 0, [0, 1, 1, 99]);
check(p.hand.indexOf('creek') >= 0 && p.hand.indexOf('mud') < 0, 'a Tune-up throws away mud but never badges');

// Obstacles land with the next hand, and a guard stops them.
g = table(['mudpit'], { market: SIM.FIRST }); g.play(0, 0); g.players[1].deck = ['jerry', 'jerry', 'jerry', 'jerry', 'jerry']; g.players[1].discard = []; g.players[1].hand = [];
g.end(1); g.end(0); check(g.all(1).indexOf('mud') >= 0 && g.players[1].lastHit.indexOf('mud') >= 0, 'mud lands');
g = table(['elk']); g.play(0, 0); g.end(0); g.end(1); check(g.players[1].trucks === 2, 'elk stop a truck');
g.end(0); g.end(1); check(g.players[1].trucks === 3, 'for one turn');
g = table(['mudpit']); g.play(0, 0); var q = g.players[1]; q.hand = []; q.discard = []; q.deck = ['jerry', 'jerry', 'jerry', 'jerry', 'flare'];
g.end(0); g.end(1); check(g.all(1).indexOf('mud') < 0 && !q.lastHit.length, 'a flare in hand stops it');

// Being quick buys nothing: a pile on sale at the start of the round sells to everyone that round.
g = new SIM.Game({ seed: 3, players: 2 }); g.supply.creek = 1;
g.players.forEach(function (p) { p.hand = ['drum']; });
check(g.buy(0, 'creek') && g.buy(1, 'creek'), 'both get the last one');

// Every market: the two gathering cards, something that draws, a guard if there's an obstacle.
var markets = {};
for (var seed = 1; seed <= 4000; seed++) {
  var m = SIM.market(seed), attacks = m.filter(function (id) { return SIM.CARDS[id].attack; }).length;
  markets[m.join()] = true;
  check(m.length === 8 && new Set(m).size === 8 && m.indexOf('firewood') >= 0 && m.indexOf('crusher') >= 0 && attacks <= 2 && (!attacks || m.indexOf('flare') >= 0 || m.indexOf('radio') >= 0), 'market ' + seed);
}
check(Object.keys(markets).length > 500, 'markets vary');

// The same seed and moves give the same game, whoever moves first. Points never fall. Every market ends.
var long = 0;
for (seed = 1; seed <= 600; seed++) {
  var plans = seed % 3 ? ['ranger', 'rowdy'] : ['builder', 'hauler', 'scrapper', 'rowdy'];
  var a = new SIM.Game({ seed: seed, players: plans.length }), had = plans.map(function () { return 0; });
  for (var n = 0; !a.over && n < 100; n++) {
    plans.forEach(function (plan, i) { BOT.turn(a, i, plan); var now = a.points(i); check(now >= had[i], 'points fell, seed ' + seed); had[i] = now; });
  }
  check(a.over, 'seed ' + seed + ' never ended');
  if (a.round >= a.limit) long++;
  if (seed % 50 === 0) {
    var b = play(seed, plans);
    check(JSON.stringify(plans.map(function (_, i) { return b.all(i); })) === JSON.stringify(plans.map(function (_, i) { return a.all(i); })), 'seed ' + seed + ' repeats');
  }
}
check(long < 6, long + ' games ran to the last round');

console.log(failed ? failed + ' checks failed' : 'All rules checks passed');
process.exit(failed ? 1 : 0);
