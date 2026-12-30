// Plays whole games on today's maps without a screen: node tests/check.js [games] [easy|normal|hard] [part of a stage's name]
// DRIVERS=8 plays them with eight.
// Checks that every trail can be finished bare, and reports how the rounds turn out.
var fs = require('fs'), path = require('path');
global.window = {};
['sim', 'trails', 'maps', 'pieces', 'rules', 'bots'].forEach(function (f) { require(path.join(__dirname, '..', f + '.js')); });
var S = window.BAD_ROAD_SIM, P = window.BAD_ROAD_PIECES, B = window.BAD_ROAD_BOTS, R = window.BAD_ROAD_RULES;
var games = +process.argv[2] || 3, skill = process.argv[3] || 'normal', failed = false;

var DRIVERS = +process.env.DRIVERS || 4;
window.BAD_ROAD_TRAILS.filter(function (t) { return !process.argv[4] || t.name.indexOf(process.argv[4]) >= 0; }).forEach(function (stage) {
  var trail = window.BAD_ROAD_MAPS.make(stage, DRIVERS, window.BAD_ROAD_MAPS.today()), SEATS = [];
  for (var seat = 0; seat < DRIVERS; seat++) SEATS.push(seat);
  var bare = P.world(trail, []), start = R.waiting(bare), plan = new B.Plan(bare, start, {});
  plan.run(1e9);
  console.log(trail.name + ': bare trail ' + (plan.solved ? 'finished in ' + plan.time.toFixed(1) + ' s' : 'CANNOT BE FINISHED'));
  if (!plan.solved) failed = true;
  var tally = { rounds: 0, all: 0, none: 0, shut: 0, wins: SEATS.map(function () { return 0; }), dead: {}, time: 0, done: 0, placed: 0, bad: 0, slow: 0, place: 0, laps: [] };
  for (var g = 0; g < games; g++) {
    var pieces = [], points = SEATS.map(function () { return 0; }), line = plan.path, id = 1, hopeless = false, round = 0;
    while (!R.over(points, round)) {
      round++; tally.rounds++;
      var offers = R.offers(DRIVERS, round, hopeless, Math.random, trail, pieces.length);
      R.order(points).forEach(function (who) {
        var i = B.choose(offers, hopeless, pieces.length), o = offers[i]; o.taken = true;
        var place = new B.Placer(trail, pieces, o.kind, line, start), at = performance.now();
        place.run(1e9); tally.slow = Math.max(tally.slow, performance.now() - at); tally.place += performance.now() - at;
        tally.placed++;
        if (!place.best) { tally.bad++; return; }
        if (P.KINDS[o.kind].type === 'tool') pieces = pieces.filter(function (p) { return place.best.hits.indexOf(p) < 0; });
        else pieces.push(Object.assign({ id: id++, owner: who }, place.best));
      });
      var world = P.world(trail, pieces), open = new B.Plan(world, start, {});
      open.run(1e9); hopeless = !open.solved; if (hopeless) tally.shut++; else { line = open.path; tally.laps.push(open.time); }
      var trucks = SEATS.map(function () { var t = S.copy(start); t.driver = new B.Driver(world, t, skill); t.driver.think(1e9); return t; });
      for (var n = 0; n < trail.limit * 120 && trucks.some(function (t) { return !t.done && !t.dead; }); n++) trucks.forEach(function (t) {
        if (t.done || t.dead) return;
        var m = t.driver.drive(t); if (m[1] === 'again') t.held = false;
        S.step(t, m[0], !!m[1], world, 0); t.driver.tick(t, 1e9);
      });
      var result = R.score(trucks);
      if (result.all) tally.all++; if (result.none) tally.none++;
      trucks.forEach(function (t, i) { points[i] += result.points[i]; if (t.done) { tally.done++; tally.time += t.at; } var h = t.done ? 'finished' : t.dead || 'time'; tally.dead[h] = (tally.dead[h] || 0) + 1; });
    }
    tally.wins[points.indexOf(Math.max.apply(null, points))]++;
    console.log('  game ' + (g + 1) + ': ' + round + ' rounds, ' + pieces.length + ' pieces, ' + points.join(' '));
  }
  tally.laps = Math.max.apply(null, tally.laps).toFixed(1) + ' s longest line'; tally.time = (tally.time / tally.done).toFixed(1); tally.place = Math.round(tally.place / tally.placed) + ' ms'; tally.slow = Math.round(tally.slow) + ' ms';
  console.log(' ', JSON.stringify(tally));
});
process.exit(failed ? 1 : 0);
