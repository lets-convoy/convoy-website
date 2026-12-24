// Builds lots of courses and skis them without a screen: node tests/check.js [courses] [first seed]
// Fails if a course can't be built in full or can't be finished. The table shows whether racing, tricks and a mix can each win.
var SIM = require('../sim.js'), BOTS = require('../bots.js');
var COURSES = +process.argv[2] || 60, FIRST = +process.argv[3] || Math.floor(Math.random() * 1e6);
var failed = 0;
function ski(course, style, level, seed, par, solo) {
  var run = new SIM.Run(course, [0]), bot = style === 'idle' ? null : new BOTS.Skier(style, level, seed), inputs = {};
  while (!run.over) { inputs[0] = bot ? bot.step(run, run.skiers[0], SIM.STEP) : { x: 0, y: 0 }; run.step(inputs); run.events.length = 0; }
  return SIM.standings([SIM.result(run.skiers[0], par)])[0];
}
// Crash anywhere on the slope during a chase, or just before it, and the bear still comes for you.
[-12, 0, 12].forEach(function (x) {
  ['warn', 'chase'].forEach(function (when) {
    var run = new SIM.Run({ pieces: [{ kind: 'den', x: 13, y: 120 }] }, [0]), done = false, s = run.skiers[0];
    while (!run.over && !s.caught) {
      if (!done && run.bear.state === when) { done = true; run.crash(s, 'test'); s.x = x; }
      run.step({}); run.events.length = 0;
    }
    if (!s.caught) { console.log('the bear missed a skier who crashed at', x, 'during the', when); failed++; }
  });
});
var table = {};
['race', 'mix', 'trick', 'idle'].forEach(function (style) {
  ['expert', 'normal', 'easy'].forEach(function (level) { table[style + ' ' + level] = { total: 0, time: 0, style: 0, speed: 0, crashes: 0, caught: 0, wins: 0 }; });
});
for (var i = 0; i < COURSES; i++) {
  var seed = FIRST + i, pieces = BOTS.fill([], BOTS.hand(), BOTS.seeded(seed)), course = { pieces: pieces };
  if (pieces.length < BOTS.hand().length - 1) { console.log('seed', seed, 'only placed', pieces.length); failed++; }
  if (!SIM.laneOpen(pieces)) { console.log('seed', seed, 'has no way through'); failed++; }
  var par = BOTS.par(course), best = {};
  if (par > 60) { console.log('seed', seed, 'par is', par); failed++; }
  Object.keys(table).forEach(function (k) {
    var r = ski(course, k.split(' ')[0], k.split(' ')[1], seed, par), t = table[k], level = k.split(' ')[1];
    ['total', 'time', 'style', 'speed', 'crashes', 'caught'].forEach(function (f) { t[f] += r[f]; });
    if (k.indexOf('idle') < 0 && (!best[level] || r.total > best[level].total)) best[level] = { total: r.total, k: k };
  });
  Object.keys(best).forEach(function (l) { table[best[l].k].wins++; });
}
console.log('seeds from', FIRST);
Object.keys(table).forEach(function (k) {
  var t = table[k], n = function (f, d) { return (t[f] / COURSES).toFixed(d || 0); };
  console.log(k.padEnd(14), 'total', n('total').padStart(5), ' time', n('time', 1), ' tricks', n('style').padStart(5), ' speed', n('speed').padStart(4), ' crashes', n('crashes', 1), ' caught', n('caught', 2), ' best on', t.wins);
});
if (failed) { console.log(failed, 'problems'); process.exit(1); }
