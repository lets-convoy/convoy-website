// Checks the physics on small made-up trails: node tests/physics.js
var L = require('./load.js'), S = L.SIM, bad = 0;
function trail(points, extra) { return Object.assign({ points: points, mud: [], trees: [], starts: [14, 8, 2.5], finish: 1e9, par: 60 }, extra); }
function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); }
function run(s, sec, each) { for (var i = 0; i < sec * 60; i++) { if (each) each(i / 60); s.step(); } }
function f(n) { return n.toFixed(3); }

var s = new S.Sim(trail([[-5, 0], [200, 0]])), y = s.trucks.map(function (t) { return t.body.y; }), x = s.trucks.map(function (t) { return t.body.x; });
run(s, 10);
s.trucks.forEach(function (t, i) { check(Math.abs(t.body.y - S.TRUCKS[i].high) < 0.02 && Math.abs(t.body.x - x[i]) < 0.01, S.TRUCKS[i].name + ' rests level: height off by ' + f(t.body.y - S.TRUCKS[i].high) + ', crept ' + f(t.body.x - x[i])); });
[0, 1, 2].forEach(function (i) {
  var s = new S.Sim(trail([[-5, 0], [200, 0]], { starts: [[60, 40, 20], [20, 60, 40], [20, 40, 60]][i] })), t = s.trucks[i]; s.active = i; s.input.gas = 1; var lift = 0;
  run(s, 4, function () { lift = Math.max(lift, t.body.a); });
  var v = t.body.vx, at = t.body.x; s.input.gas = 0; run(s, 3);
  check(v > 3.5 && Math.abs(t.body.vx) < 0.01, S.TRUCKS[i].name + ' reaches ' + f(v) + ' m/s, nose lifts ' + f(lift) + ' rad, stops in ' + f(t.body.x - at) + ' m');
});
// Parked on slopes for a minute, then climbing them.
[20, 25, 30, 35, 40, 45].forEach(function (deg) {
  var k = Math.tan(deg * Math.PI / 180), line = 'slope ' + deg + ': ';
  [0, 1, 2].forEach(function (i) {
    var st = [6, 0, -6]; st[i] = 32; var s = new S.Sim(trail([[-15, 0], [20, 0], [60, 40 * k], [120, 40 * k]], { starts: st })), t = s.trucks[i], a = t.body.x;
    run(s, 20); line += S.TRUCKS[i].name + ' crept ' + f(t.body.x - a);
    s.trucks[i]; s = new S.Sim(trail([[-15, 0], [20, 0], [60, 40 * k], [120, 40 * k]], { starts: [[13, 0, -6], [-6, 13, 0], [-6, 0, 13]][i] })); s.active = i; s.input.gas = 1; t = s.trucks[i];
    run(s, 14); line += ', climbs to ' + f(t.body.x) + (s.over ? ' ' + s.over : '') + '; ';
  });
  console.log(line);
});
// Ledges by driving, and with a cable to a tree above.
[0.3, 0.6, 0.75, 0.9, 1.1, 1.4, 1.8, 2.4].forEach(function (h) {
  var line = 'ledge ' + h + ': ';
  [0, 1, 2].forEach(function (i) {
    [0, 1].forEach(function (cable) {
      var s = new S.Sim(trail([[-15, 0], [20, 0], [20 + h * 0.4, h - 0.06], [20.12 + h * 0.4, h], [120, h]], { starts: [[15, 0, -6], [-6, 15, 0], [-6, 0, 15]][i], trees: [{ x: 27, y: h, eye: 1.5 }] })), t = s.trucks[i], worst = 0, max = 0, pull = 0;
      s.active = i; if (cable) { s.attach(s.targets().filter(function (c) { return c.tree >= 0; })[0]); s.input.reel = 1; }
      s.input.gas = 1;
      run(s, 14, function () { worst = Math.max(worst, Math.abs(t.body.a)); max = Math.max(max, Math.hypot(t.body.vx, t.body.vy)); if (s.cables[i]) pull = Math.max(pull, s.cables[i].pull); });
      line += (cable ? ' winch ' : S.TRUCKS[i].name + ' ') + (s.over || (t.body.x - S.TRUCKS[i].half > 20 ? 'up' : 'no')) + ' ' + worst.toFixed(2) + (cable ? ' ' + Math.round(pull) + 'N v' + max.toFixed(1) + '; ' : '');
    });
  });
  console.log(line);
});
module.exports = { trail: trail, run: run, check: check };
process.on('exit', function () { if (bad) { console.log(bad + ' failed'); process.exitCode = 1; } });
