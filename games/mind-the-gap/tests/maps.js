// Drives the bare map of every stage, at every size of party, for days ahead: node tests/maps.js [days]
var path = require('path');
global.window = {};
['sim', 'trails', 'maps', 'pieces', 'rules', 'bots'].forEach(function (f) { require(path.join(__dirname, '..', f + '.js')); });
var P = window.BAD_ROAD_PIECES, B = window.BAD_ROAD_BOTS, R = window.BAD_ROAD_RULES, M = window.BAD_ROAD_MAPS;
var days = +process.argv[2] || 30, first = Date.parse(M.today() + 'T00:00:00Z'), failed = 0;

window.BAD_ROAD_TRAILS.forEach(function (stage) {
  var bad = [], least = 1e9, most = 0, spare = 1e9, count = 0;
  for (var d = 0; d < days; d++) [2, 4, 6, 8].forEach(function (drivers) {
    var date = new Date(first + d * 864e5).toISOString().slice(0, 10), trail = M.make(stage, drivers, date);
    if (JSON.stringify(trail) !== JSON.stringify(M.make(stage, drivers, date))) bad.push(date + ' came out differently twice');
    var world = P.world(trail, []), plan = new B.Plan(world, R.waiting(world), {});
    plan.run(1e9); count++;
    if (!plan.solved) { bad.push(date + ' for ' + drivers); return; }
    least = Math.min(least, plan.time); most = Math.max(most, plan.time); spare = Math.min(spare, trail.limit - plan.time);
  });
  failed += bad.length;
  console.log((bad.length ? 'FAIL ' : 'ok   ') + stage.name + ': ' + count + ' maps, ' + least.toFixed(1) + ' to ' + most.toFixed(1) + ' s, at least ' + spare.toFixed(0) + ' s to spare' + (bad.length ? '. Cannot be finished: ' + bad.slice(0, 8).join(', ') : ''));
});
process.exit(failed ? 1 : 0);
