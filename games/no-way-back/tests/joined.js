// Checks the roads that join a circuit's stages, with the rules alone: node games/no-way-back/tests/joined.js (about half a minute)
'use strict';
var path = require('path'); global.window = global;
['../../../assets/3d/road.js', '../../../assets/3d/drive.js', '../sim.js', '../stages.js', '../joined.js'].forEach(function (f) { require(path.join(__dirname, f)); });
var SIM = window.HOT_SIM, ROAD = window.CONVOY_ROAD, JOINED = window.HOT_JOINED, by = {}, bad = 0, pairs = []; window.HOT_STAGES.forEach(function (s) { by[s.id] = s; });
function check(ok, words, more) { if (!ok) { bad++; console.log('FAIL ' + words + (more === undefined ? '' : ' ' + JSON.stringify(more))); } return ok; }
window.HOT_CIRCUITS.forEach(function (c) { for (var i = 1; i < c.stages.length; i++) { var a = by[c.stages[i - 1]], b = by[c.stages[i]]; if (check(JOINED.can(a, b), c.id + ': ' + a.id + ' should lead to ' + b.id)) pairs.push([a, b]); } });
check(!JOINED.can(by.shortcut, by.sunday), 'a stage that ends in the river leads nowhere');

// The link, driven from A's finish. hands: what the player does at each step, or nothing. Returns what happened
function ride(A, a, B, how) {
  how = how || {}; var o = { players: how.players || 1, guest: how.guest }, was = null;
  if (!how.late) { was = new SIM.Sim(A, { road: ROAD.build(A), players: o.players }); while (was.time < 0) was.step(); was.trucks.forEach(function (t, n) { t.s = was.road.finish + 60 - n * 25; t.v = 20; t.home = n + 1; }); if (how.fell) { was.trucks[0].out = 50; was.trucks[0].home = 0; was.trucks[0].s = 400; } }
  var J = JOINED.make(A, a, B), next = new SIM.Sim(B, o), s = JOINED.link(J, was, next, o), out = { J: J, s: s, off: 0, log: '' }, n = 0;
  while (!s.over && n++ < 60 * 90) { if (how.hands) how.hands(s, n); s.step(); s.trucks.forEach(function (t) { if (!isFinite(t.s + t.x) || t.out || t.down > 0) out.off++; }); if (n % 30 === 0) out.log += s.trucks.map(function (t) { return t.s.toFixed(4) + ',' + t.x.toFixed(4); }).join(' '); }
  out.places = s.trucks.map(function (t, i) { return Math.max(Math.abs(t.s - J.far - next.trucks[i].s), Math.abs(t.x - next.trucks[i].x)); }); return out;
}

pairs.forEach(function (p, n) {
  var A = p[0], B = p[1], name = A.id + ' > ' + B.id, a = ROAD.build(A), b = ROAD.build(B), J = JOINED.make(A, a, B), r = J.road, i, most = 0;
  // Nothing in the road may jump, and it must meet both stages where it says it does
  for (i = 1; i < r.n; i++) most = Math.max(most, Math.abs(Math.hypot(r.x[i] - r.x[i - 1], r.z[i] - r.z[i - 1]) - ROAD.DS), Math.abs(r.y[i] - r.y[i - 1]) - 0.8); check(most < 0.6, name + ': the road has a break in it', most);
  check(J.room > 60, name + ': the next stage runs into this one', J.room);
  check(J.next.n === b.n && ['k', 'g', 'w', 'drop', 'wall'].every(function (k) { return J.next[k].every(function (v, m) { return v === b[k][m]; }); }), name + ': the next stage’s road is not its own');
  // Drawn somewhere else, as when it's the third stage of a trip, it still turns the same way
  var far = JOINED.make(A, JOINED.moved(A, 1.1, 500, 20, -300), B); check([80, 200, 300].every(function (m) { return Math.abs(far.road.k[m] - r.k[m]) < 1e-6; }), name + ': another place gives another road');
  // A driver, someone who lets go, and someone who went down with the road all get to their place in line
  [['driving', { hands: function (s) { s.trucks[0].input = s.mate(s.trucks[0], SIM.RIVALS[1]); } }], ['letting go', {}], ['after a fall', { fell: true }], ['arriving late', { late: true }]].forEach(function (h) {
    if (h[0] !== 'driving' && n % 4) return; var out = ride(A, a, B, h[1]); check(out.s.over === 'done' && out.s.time < 61 && !out.off && Math.max.apply(null, out.places) < 0.6, name + ', ' + h[0], [out.s.over, +out.s.time.toFixed(1), out.off, out.places]);
  });
});

var A = pairs[0][0], B = pairs[0][1], a = ROAD.build(A), flat = { hands: function (s) { s.trucks[0].input = { steer: 1, gas: true, push: true, brake: false }; } }, stop = { hands: function (s) { s.trucks[0].input = { steer: 0, gas: false, push: false, brake: true }; } };
var x = ride(A, a, B, flat), y = ride(A, a, B, flat); check(x.log === y.log, 'the same hands should drive the same road'); check(x.s.over && !x.off, 'leaning on the bank all the way still gets there', [x.s.time, x.off]);
var z = ride(A, a, B, stop); check(z.s.over && z.s.time <= 60.1 && Math.max.apply(null, z.places) < 0.6, 'sitting on the brake holds nobody up for long', [z.s.time, z.places]);
var skip = ride(A, a, B, { hands: function (s, n) { if (n === 60) s.skip = true; } }); check(skip.s.time < 1.2 && Math.max.apply(null, skip.places) < 0.01, 'skipping puts everyone in line at once', [skip.s.time, skip.places]);
var two = ride(A, a, B, { players: 2 }); check(two.s.over && Math.max.apply(null, two.places) < 0.6, 'two on one keyboard both get in line', two.places);
var guest = ride(A, a, B, { guest: true }); check(!guest.s.over, 'a guest waits for the host to say it’s over');
console.log(bad ? bad + ' problems' : 'All good: ' + pairs.length + ' links'); process.exit(bad ? 1 : 0);
