// Plays every trail without a page: node tests/check.js [trail id] [v to see what the driver did]
var L = require('./load.js'), S = L.SIM, bad = 0; require('./bot.js');
L.TRAILS.forEach(function (T) {
  if (process.argv[2] && process.argv[2] !== 'all' && process.argv[2] !== T.id) return;
  var s = new S.Sim(T), b = Object.assign(new window.WINCH_BOT(s), { bold: process.argv[3] === "bold" }), fast = 0, start = Date.now(), knocks = 0, pull = 0;
  while (s.over !== 'won' && s.time < 900) {
    b.think(); s.step();
    s.trucks.forEach(function (t) { fast = Math.max(fast, Math.hypot(t.body.vx, t.body.vy)); }); s.cables.forEach(function (c) { if (c) pull = Math.max(pull, c.pull); });
    knocks += s.events.splice(0).filter(function (e) { return e.type === 'knock'; }).length;
  }
  if (s.over !== 'won') bad++;
  var r = s.result();
  console.log((s.over === 'won' ? 'ok   ' : 'FAIL ') + T.name + ': ' + s.time.toFixed(0) + ' s (par ' + T.par + '), score ' + r.score + ', rolled ' + b.rewinds + ', fastest ' + fast.toFixed(1) + ' m/s, hardest pull ' + Math.round(pull) + ' N, ' + (T.end).toFixed(0) + ' m, x' + (s.time / ((Date.now() - start) / 1000)).toFixed(0) + ' real time' + (s.over === 'won' ? '' : ', trucks at ' + s.trucks.map(function (t) { return t.body.x.toFixed(1); })));
  if (process.argv[3]) console.log(b.log.join('\n'));
});
process.exitCode = bad ? 1 : 0;
