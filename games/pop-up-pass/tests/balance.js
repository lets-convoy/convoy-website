// How hard is it to be the mountain? Plays many games with the real rules: node games/pop-up-pass/tests/balance.js
'use strict';
var P = require('../sim.js');
function play(bot, seed) {
  var s = new P.Sim(), r = seed, think = 0, late = [];
  function rnd() { r = (r * 16807) % 2147483647; return r / 2147483647; }
  while (!s.over) {
    s.step(1 / 60);
    think -= 1 / 60;
    if (think <= 0) think = bot(s, rnd);
    s.events.length = 0;
  }
  return s;
}
function ahead(s, tk, t) { var v = P.TUNE.speed; return [tk.x + tk.dx * v * t, tk.z + tk.dz * v * t]; }
// Flip a truck that is about to reach a spot; otherwise shut the road just ahead of the leader.
function good(noise, block) {
  return function (s, rnd) {
    var trucks = s.trucks.filter(function (t) { return t.state === 'drive'; });
    for (var i = 0; i < s.spots.length; i++) {
      var sp = s.spots[i];
      for (var k = 0; k < trucks.length; k++) {
        var p = ahead(s, trucks[k], P.TUNE.rise + (rnd() - 0.5) * noise);
        if (Math.hypot(p[0] - sp.x, p[1] - sp.z) < P.TUNE.hit * 0.8 && s.fold(i)) return 0.25;
      }
    }
    if (block && trucks.length) {
      var lead = trucks.slice().sort(function (a, b) { return a.z - b.z; })[0];
      for (var j = 0; j < s.spots.length; j++) {
        var q = s.spots[j], rx = q.x - lead.x, rz = q.z - lead.z, d = Math.hypot(rx, rz);
        if (d > 1.6 && d < 3.4 && rx * lead.dx + rz * lead.dz > d * 0.85 && s.fold(j)) return 0.25;
      }
    }
    return 0.05;
  };
}
var bots = {
  'does nothing': function () { return 1; },
  'taps at random': function (s, rnd) { s.fold((rnd() * s.spots.length) | 0); return 0.8 + rnd(); },
  'only blocks, slowly': function (s, rnd) { good(0.6, true)(s, rnd); return 1.6; },
  'decent': good(0.45, true),
  'flips only, sharp': good(0.05, false),
  'sharp': good(0.05, true)
};
Object.keys(bots).forEach(function (name) {
  var wins = 0, time = 0, flips = 0, N = 200;
  for (var i = 1; i <= N; i++) { var s = play(bots[name], i * 7919); if (s.over === 'mountain') wins++; time += s.time; flips += s.flips; }
  console.log(name.padEnd(22), 'mountain wins', String(Math.round(wins / N * 100)).padStart(3) + '%', ' seconds', (time / N).toFixed(1), ' flips', (flips / N).toFixed(1));
});
