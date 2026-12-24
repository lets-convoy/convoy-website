// Mashes the controls at random on every trail, and fails if anything ever flies off, sinks into the ground or stops
// being a number: node tests/chaos.js [runs per trail] [first seed]
var L = require('./load.js'), S = L.SIM, bad = 0, runs = +process.argv[2] || 6, first = +process.argv[3] || 1, top = 0, pull = 0, deep = 0, rolls = 0, turn = 0;
L.TRAILS.forEach(function (T) {
  for (var seed = first; seed < first + runs; seed++) {
    var n = seed * 7919, s = new S.Sim(T), wrong = '';
    var rnd = function () { n = (n * 1103515245 + 12345) & 0x7fffffff; return n / 0x7fffffff; };
    // Start from anywhere on the trail.
    s.trucks.forEach(function (t, i) { var x = 5 + rnd() * (T.end - 25), dy = -1e9; x = x + i * 6; for (var m = -2.5; m < 2.6; m += 0.25) dy = Math.max(dy, s.ground.height(x + m)); dy += 1.3 - t.body.y; var dx = x - t.body.x; [t.body].concat(t.wheels).forEach(function (b) { b.x += dx; b.y += dy; }); });
    for (var f = 0; f < 60 * 60 && !wrong; f++) {
      if (rnd() < 0.03) s.input.gas = [1, 1, 0, -1][rnd() * 4 | 0];
      if (rnd() < 0.03) s.input.reel = [1, 1, 0, -1][rnd() * 4 | 0];
      if (rnd() < 0.01) s.pick(rnd() * 3 | 0);
      if (rnd() < 0.02) { var t = s.targets(); s.attach(t[rnd() * t.length | 0]); }
      if (rnd() < 0.004) s.detach();
      if (s.over === 'rolled') { rolls++; s.rewind(3); }
      if (s.over === 'won') break;
      s.step(); s.events.length = 0;
      s.trucks.forEach(function (t, i) {
        var v = Math.hypot(t.body.vx, t.body.vy), under = s.ground.height(t.body.x) - t.body.y;
        if (f > 120) { top = Math.max(top, v); turn = Math.max(turn, Math.abs(t.body.w)); }
        deep = Math.max(deep, under);
        if (!(v < 16)) wrong = 'speed ' + v; else if (!(under < 0.2)) wrong = 'in the ground by ' + under; else if (!(Math.abs(t.body.w) < 14)) wrong = 'spin ' + t.body.w;
        t.wheels.forEach(function (w, k) { if (!(Math.abs(t.sag[k]) < 0.6)) wrong = 'wheel off by ' + t.sag[k]; if (!(s.ground.height(w.x) - w.y < 0.3)) wrong = 'wheel in the ground'; });
        if (wrong && wrong.indexOf('truck') < 0) wrong += ' truck ' + i + ' at ' + t.body.x.toFixed(1) + ' time ' + s.time.toFixed(1);
      });
      s.cables.forEach(function (c) { if (c) { pull = Math.max(pull, c.pull); if (!(c.pull < 43000)) wrong = 'pull ' + c.pull; } });
    }
    if (wrong) { bad++; console.log('FAIL ' + T.name + ' seed ' + seed + ': ' + wrong); }
  }
});
console.log((bad ? bad + ' failed' : 'ok') + ': fastest ' + top.toFixed(1) + ' m/s, fastest spin ' + turn.toFixed(1) + ', hardest pull ' + Math.round(pull) + ' N, rolled ' + rolls + ' times');
process.exitCode = bad ? 1 : 0;
