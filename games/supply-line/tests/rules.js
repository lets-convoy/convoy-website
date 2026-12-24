// Small checks of the rules one by one: node tests/rules.js
var B = require('./bots.js'), SIM = B.SIM, DATA = B.DATA, bad = 0;
function ok(v, words) { if (!v) bad++; console.log((v ? 'ok   ' : 'FAIL ') + words); }
function at(s, x, y) { return y * s.W + x; }
function world(stage) { var s = new SIM.Sim(DATA.REGIONS[0]); s.stage = stage === undefined ? 4 : stage; return s; }
function truckAt(s, c, d, from, to) { // Puts a full truck on the road at c, heading d.
  s.addTruck(from, to, 'timber'); var t = s.trucks[s.trucks.length - 1];
  s.buildings[from].yard.pop(); s.made.timber++; t.cargo = 'timber'; t.dest = to; t.at = -1; t.cur = s.step1(c, d, 0); s.hold[t.cur.n] = t.id;
  return t;
}
var s = world(), a = at(s, 1, 10), b = at(s, 10, 6), mill = at(s, 3, 7), smelt = at(s, 7, 7);
s.build('logging', a); s.build('logging', b); s.build('sawmill', mill); s.build('smelter', smelt);
B.road(s, '3,7 4,7 7,7'); B.road(s, '6,7 6,9 2,9 2,10 1,10');
// Two trucks reach the junction at 6,7 together, and a third is right behind: one turns left across the other.
var one = truckAt(s, at(s, 5, 7), 0, a, smelt), two = truckAt(s, at(s, 6, 8), 3, a, mill), three = truckAt(s, at(s, 6, 9), 0, a, mill), near = 9, arrived = 0;
for (var i = 0; i < 420; i++) { s.step(); var p = s.trucks.filter(function (t) { return t.cur && !t.gate; }).map(function (t) { return s.where(t); }); p.forEach(function (x, i) { p.slice(i + 1).forEach(function (y) { near = Math.min(near, Math.hypot(x[0] - y[0], x[1] - y[1])); }); }); }
var drops = s.events.filter(function (e) { return e.type === 'drop'; }).map(function (e) { return e.cell; });
ok(drops.filter(function (c) { return c === mill; }).length >= 2 && drops.indexOf(smelt) >= 0, 'three trucks meet at a junction and all get through');
ok(near > 0.32, 'and never drive into each other (closest ' + near.toFixed(2) + ' tiles)');

s = world(); s.build('logging', a); s.build('sawmill', mill); B.road(s, '1,10 2,10 2,7 3,7');
var was = JSON.stringify(s.links), before = s.turn(at(s, 2, 8));
ok(s.oneway(at(s, 2, 8), 1) || s.oneway(at(s, 2, 8), 3), 'tapping a road makes it one-way');
ok(!s.options(a)[0].road, 'and a haul with no way back says so');
s.turn(at(s, 2, 8)); s.turn(at(s, 2, 8)); ok(JSON.stringify(s.links) === was, 'three taps bring it back');
s.turn(at(s, 2, 8)); s.restore(before); ok(JSON.stringify(s.links) === was, 'undo brings back both ways');
for (i = 0; i < 3; i++) s.addTruck(a, mill, 'timber');
for (i = 0; i < 1200; i++) s.step();
before = s.remove([mill]); ok(!s.buildings[mill], 'a building can go with trucks on their way to it');
for (i = 0; i < 300; i++) s.step();
s.restore(before); ok(s.buildings[mill] && s.options(a)[0].trucks === 3, 'undo brings back the building and its trucks');

s = world(); B.road(s, '4,9 8,9'); B.road(s, '6,7 6,11');
ok(s.junction(at(s, 6, 9)), 'crossing a road makes a junction'); s.overpass(at(s, 6, 9)); ok(!s.junction(at(s, 6, 9)) && s.spare() === 2, 'an overpass ends it');
s.remove([at(s, 6, 8)]); ok(s.spare() === 3, 'and comes back when the road goes');

var fast = B.play(B.LAYOUTS.careful, 3600), slow = B.play(B.LAYOUTS.careless, 3600);
ok(fast.won && slow.won, 'even one road for everything opens the bridge in the end');
ok(slow.marks[1] < fast.marks[1] * 1.15, 'one road for everything is fine at first (' + slow.marks[1] + 's to the second stage, against ' + fast.marks[1] + 's)');
ok(slow.won > fast.won * 1.4, 'and costs you later (' + Math.round(slow.won) + 's in all, against ' + Math.round(fast.won) + 's)');
console.log(bad ? 'FAIL ' + bad : 'all fine'); process.exitCode = bad ? 1 : 0;
