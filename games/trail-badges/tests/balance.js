// Plays thousands of games between scripted players: node games/trail-badges/tests/balance.js [games, 1500 by default]
var SIM = require('../sim.js'), BOT = require('../bot.js');
var GAMES = +process.argv[2] || 1500;
var PLANS = ['ranger', 'builder', 'scrapper', 'rowdy', 'hauler', 'miser'];

// plans: one for each seat. o: passed to the game
function play(seed, plans, o) {
  var g = new SIM.Game(Object.assign({ seed: seed, players: plans.length }, o));
  for (var guard = 0; !g.over && guard < 100; guard++) for (var i = 0; i < plans.length && !g.over; i++) BOT.turn(g, i, plans[i]);
  return g;
}
function pick(random, n) { return SIM.shuffle(PLANS.slice(), random).slice(0, n); }
function pct(a, b) { return (b ? Math.round(1000 * a / b) / 10 : 0) + '%'; }

// Random tables of different plans on random markets. A shared win counts in shares.
function league(players, o, games) {
  var random = SIM.rng(players * 101 + 5), won = {}, sat = {}, seats = [], rounds = 0, ends = {}, points = 0, stuck = 0;
  for (var n = 0; n < games; n++) {
    var plans = pick(random, players), g = play(n + 1, plans, o), w = g.winners();
    rounds += g.round; if (g.round >= g.limit) stuck++;
    plans.forEach(function (p, i) { sat[p] = (sat[p] || 0) + 1; points += g.points(i); if (w.indexOf(i) >= 0) { won[p] = (won[p] || 0) + 1 / w.length; seats[i] = (seats[i] || 0) + 1 / w.length; } });
  }
  return { won: won, sat: sat, seats: seats, rounds: rounds / games, points: points / games / players, stuck: stuck / games, games: games };
}
function report(label, r) {
  console.log(label + ': ' + r.rounds.toFixed(1) + ' rounds, ' + r.points.toFixed(1) + ' points each, ' + pct(r.stuck, 1) + ' reached round ' + SIM.RULES.rounds);
  console.log('   wins by plan (' + Object.keys(r.sat).map(function (p) { return p + ' ' + pct(r.won[p] || 0, r.sat[p]); }).join(', ') + ')');
  console.log('   wins by seat (' + r.seats.map(function (s) { return pct(s || 0, r.games); }).join(', ') + ')');
}

if (require.main === module) {
  [2, 3, 4].forEach(function (n) { report(n + ' players', league(n, {}, GAMES)); });
  report('2 players, no convoy bonuses', league(2, { convoy: false }, GAMES));
  report('2 players, one job a turn and no bonuses', league(2, { convoy: false, trucks: 1 }, GAMES));
  report('2 players, the first market', league(2, { market: SIM.FIRST }, GAMES));

  // Careless players and ones who do nothing: every game still ends.
  [['careless', 'careless'], ['idle', 'idle'], ['idle', 'ranger'], ['careless', 'ranger', 'idle', 'miser']].forEach(function (plans) {
    var rounds = 0, wins = plans.map(function () { return 0; }), over = 0;
    for (var n = 0; n < 200; n++) { var g = play(n + 1, plans); rounds += g.round; if (g.over) over++; var w = g.winners(); w.forEach(function (i) { wins[i] += 1 / w.length; }); }
    console.log(plans.join(' v ') + ': ' + over + '/200 ended, ' + (rounds / 200).toFixed(1) + ' rounds, wins ' + wins.map(function (x) { return pct(x, 200); }).join(', '));
  });
}
module.exports = { play: play, league: league, PLANS: PLANS };
