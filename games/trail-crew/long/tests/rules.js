// Tries to break the rules: random play with up to four trucks, hand-overs, tows, people dropping out, messages that lie,
// and saving and loading. node tests/rules.js [rounds]
var M = require('../map.js'), S = require('../sim.js'), Bot = require('./bot.js'), bad = 0;
function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); return ok; }
function sound(w) {
  var ok = w.tally().join() === w.count.made.join() && w.money === w.count.earned - w.count.spent && w.money >= 0 && w.money % 1 === 0;
  // What's broken off so far plus what's still standing is what the map started with, or more once wind has blown.
  M.blocks.forEach(function (b, i) { if (w.left[i] < 0 || w.left[i] > b.n) ok = false; });
  w.trucks.forEach(function (t) { if (!(t.gas >= 0 && t.gas <= w.stats.tank + 0.001) || t.cargo.length > w.stats.bed || !isFinite(t.x + t.y + t.a)) ok = false; if (!t.tow) { var k = M.keep(t.x, t.y); if (Math.hypot(k[0] - t.x, k[1] - t.y) > 0.01) ok = false; } });
  w.helpers.forEach(function (h) { if (h.cargo.length > w.stats.rigs || !isFinite(h.x + h.y + h.a)) ok = false; });
  return ok;
}
var rounds = +process.argv[2] || 12, good = 0, gave = 0, stuck = 0, joins = 0, moves = 0, same = 0;
for (var r = 0; r < rounds; r++) {
  var w = new S.World(), roll = M.dice(100 + r), bots = [], fine = true;
  w.join(1); bots.push(new Bot(w, 1, { careless: r % 2, seed: r + 1 }));
  w.reached = 3; w.enter(r % 4); w.earn(Math.floor(roll() * 9000000 * Math.pow(6, r % 4))); // Some start rich, so late upgrades get used too.
  for (var i = 0; i < 30 * 60 * 9 && fine; i++) {
    if (i % 6 === 0) bots.forEach(function (b) { b.think(); });
    if (i % 2 === 0) bots.forEach(function (b) { b.work(); });
    if (i % 5000 === 4999) { var to = Math.floor(roll() * 5) - 0; w.trucks[0].x = 0; w.trucks[0].y = 0; w.act(1, 'move', String(to)); bots.forEach(function (b) { b.goal = null; b.fk = ''; }); moves++; }
    if (i % 15 === 0) bots.forEach(function (b) {
      var t = b.me(), q = roll();
      if (q < 0.5) w.act(b.id, 'give'); else if (q < 0.6) w.act(b.id, 'drop'); else if (q < 0.7) w.act(b.id, 'take'); else if (q < 0.704) w.act(b.id, 'tow'); else if (q < 0.76) w.act(b.id, 'gas');
      else if (q < 0.77) w.act(b.id, ['buy', 'give', 'nonsense', '__proto__'][Math.floor(roll() * 4)], ['constructor', 'bed', '__proto__', undefined][Math.floor(roll() * 4)]);
      else if (q < 0.79) w.report(b.id, { x: t.x + roll() * 9, y: roll() < 0.3 ? NaN : t.y - roll() * 9, a: 0, w: t.warp });
    });
    if (roll() < 0.0012 && bots.length < 4) { for (var id = 2; w.truck(id); id++); w.join(id); bots.push(new Bot(w, id, { careless: roll() < 0.5, seed: id + i })); joins++; }
    if (roll() < 0.0008 && bots.length > 1) { var gone = bots.splice(1 + Math.floor(roll() * (bots.length - 1)), 1)[0]; w.leave(gone.id); }
    w.step(1 / 30); w.events.length = 0;
    fine = sound(w);
    // Now and then, carry on from a saved copy beside the original and see that they stay the same.
    if (i % 4000 === 1000) { var a = new S.World(w.save()), b2 = new S.World(w.save()), c = new S.World(b2.save()); for (var n = 0; n < 900; n++) { a.step(1 / 30); c.step(1 / 30); } if (JSON.stringify(a.save()) !== JSON.stringify(c.save())) { fine = false; console.log('loading changed the game at ' + w.time); } else same++; }
  }
  gave += w.count.given; if (fine) good++; else console.log('round ' + r + ' went wrong at ' + w.time.toFixed(1), w.tally().join(), w.count.made.join(), w.money);
}
check(good === rounds, good + ' of ' + rounds + ' rounds kept every piece and cent (' + moves + ' moves between maps, ' + joins + ' joins, ' + gave + ' pieces handed over)');
check(same > rounds, same + ' saved games carried on exactly the same as the original');

// Handing a load over, cut off halfway.
w = new S.World(); w.up.bed = 2; w.changed(); w.left[0] = 0; w.changed();
var one = w.join(1), two = w.join(2), p = M.along(0, 14); one.x = two.x = p.x; one.y = p.y; two.y = p.y + 0.3; one.cargo = [0, 0, 0, 0, 1, 1, 1, 1]; w.count.made = [4, 4, 0, 0, 0, 0, 0, 0];
check(w.act(1, 'give'), 'a truck can hand over its load'); for (i = 0; i < 12; i++) w.step(1 / 30);
check(two.cargo.length > 0 && one.cargo.length > 0, 'halfway: ' + one.cargo.length + ' and ' + two.cargo.length); w.leave(2);
check(sound(w), 'dropping out halfway loses nothing'); for (i = 0; i < 90; i++) { w.act(1, 'load'); w.step(1 / 30); }
check(one.cargo.length === 8, 'what the friend had can be picked up again: ' + one.cargo.length);

// A friend out of gas.
two = w.join(2); two.x = one.x; two.y = one.y; two.gas = 0; two.out = 1; one.gas = 50; w.act(1, 'gas');
check(Math.abs(one.gas + two.gas - 50) < 1e-9 && two.gas === 25 && !two.out, 'sharing gas splits it, and adds none');

// Broke, empty and far from home.
w = new S.World(); w.reached = 3; w.enter(3); w.left = w.left.map(function () { return 0; }); w.left[3] = 1; w.changed(); one = w.join(1); one.x = 5; one.y = -161; one.gas = 0; one.out = 1; one.iy = 1;
for (i = 0; i < 60; i++) w.step(1 / 30); check(one.y === -161, 'an empty tank stops the truck'); one.iy = 0; w.act(1, 'tow'); for (i = 0; i < 30 * 40 && (one.tow || one.gas < 47); i++) w.step(1 / 30);
check(M.inCamp(one.x, one.y) && one.gas >= 47 && w.money === 0, 'a tow and the free pump get you going with no money, in ' + (i / 30).toFixed(0) + ' s');

// Lies from another device.
w = new S.World(); one = w.join(1); one.remote = true; w.step(0.05); w.report(1, { x: 0, y: -60, a: 0, w: 1 }); check(one.y > -10 && one.warp === 2, 'a truck can’t jump across the map');
var before = JSON.stringify([one.x, one.y]); w.report(1, { x: one.x, y: one.y - 0.1, a: 0, w: 1 }); check(before === JSON.stringify([one.x, one.y]), 'old positions are ignored after a move is refused');
check(!w.act(1, 'buy', 'bed') && w.up.bed === 0, 'nobody can buy without money');
['{}', '{"v":1}', 'null', '{"v":1,"left":[1]}'].forEach(function (text) { var threw = false; try { new S.World(JSON.parse(text) || {}); } catch (e) { threw = true; } if (!threw) check(false, 'a broken save is refused: ' + text); });
// Every blockage can be reached and removed in some order, on every map.
M.names.forEach(function (name, m) {
  w = new S.World(); w.reached = 3; w.enter(m); for (var pass = 0; pass < 90; pass++) w.left.forEach(function (n, i) { var b = M.blocks[i]; if (n && (w.open(b.e, b.s - 2) || w.open(b.e, b.s + 2))) { w.left[i] = 0; w.changed(); } });
  check(w.cleared === M.blocks.length && M.photos.every(function (p) { var n = M.nearest(p.x, p.y); return w.open(n.e, n.s); }), name + ': every blockage and picture can be reached');
});

// Working by hand.
function atTree() { w = new S.World(); var t = w.join(1), p = M.along(0, 8); t.x = p.x; t.y = p.y; t.gas = 40; return t; }
one = atTree(); for (i = 0; i < 30 * 60; i++) w.step(1 / 30); check(w.left[0] === M.blocks[0].n && w.work[0] === 0, 'waiting beside a tree does nothing');
function swings(gap, clean) { atTree(); var n = 0; for (var i = 0; i < 30 * 20; i++) { if (i % gap === 0 && w.act(1, 'swing', clean ? 'clean' : '')) n++; w.step(1 / 30); } return { n: n, done: M.blocks[0].n - w.left[0] + w.work[0] }; }
var beat = swings(21, true), mash = swings(1), lie = swings(1, true); check(beat.done > mash.done * 1.5 && beat.n < mash.n, 'keeping the beat breaks ' + beat.done.toFixed(1) + ' in 20 s with ' + beat.n + ' presses, hammering ' + mash.done.toFixed(1) + ' with ' + mash.n); check(lie.done <= mash.done * 1.01, 'calling every press clean gains nothing');
w = new S.World(); w.earn(1e9); Object.keys(w.up).forEach(function (k) { if (k !== 'ram' && k !== 'god') w.up[k] = S.UP[k].top; }); w.changed(); w.join(1); for (i = 0; i < 30 * 60 * 20; i++) { w.step(1 / 30); w.events.length = 0; } check(w.cleared === 0 && w.left.some(function (n) { return n === 1; }), 'forty helpers alone open no trails, and leave the last piece');
check(!w.act(1, 'move', '1') && !w.act(1, 'move', '-1') && !w.act(1, 'move', 'x') && w.map === 0, 'maps that aren’t open yet can’t be visited');

// Late levels wait for The Great Divide, need no campsite, and blasting charges let helpers open trails.
(function () {
  var w = new S.World(); w.join(1); w.earn(1e10);
  Object.keys(w.up).forEach(function (k) { w.up[k] = k === 'god' ? 0 : S.UP[k].top; }); w.changed();
  check(S.ORDER.every(function (k) { return k === 'god' || !w.price(k); }), 'nothing more is for sale before The Great Divide');
  w.reached = 3; w.enter(3);
  var late = S.ORDER.filter(function (k) { return k !== 'god' && w.price(k); }), total = 0;
  late.forEach(function (k) { check(!w.campFor(k) && !w.needs(k), k + ' goes further at home camp'); for (var l = w.up[k]; l < S.UP[k].cost.length; l++) total += S.UP[k].cost[l]; });
  check(total > 4e6, late.length + ' upgrades go further there, $' + total + ' in all');
  check(!w.price('stand'), 'the stand is already fast enough');
  var arm = S.UP.ram.cost.slice(S.UP.ram.top).reduce(function (a, b) { return a + b; }); check(arm < S.UP.god.cost[0], 'the whole breaker arm costs $' + arm + ', less than the first Summit horn');
  var was = [w.worth(6), w.worth(7)], speed = w.stats.splitter; w.trucks[0].x = M.spots.splitter[0]; w.trucks[0].y = M.spots.splitter[1];
  check(w.act(1, 'buy', 'splitter') && w.worth(6) === Math.round(was[0] * 1.15) && w.worth(7) === was[1] && w.stats.splitter === speed, 'a late splitter makes firewood, and only firewood, worth more');
  // Saves from when the stand had two late levels get back what those cost. New Game+ never paid for them.
  [[9, 60000], [10, 230000]].forEach(function (l) {
    [false, true].forEach(function (plus) {
      var o = w.save(); o.up.stand = l[0]; o.plus = plus; var n = new S.World(o), again = new S.World(n.save()), back = plus ? 0 : l[1] * 100;
      check(n.up.stand === 8 && n.money - w.money === back && n.money === n.count.earned - n.count.spent && again.money === n.money, 'an older ' + (plus ? 'New Game+' : 'save') + ' with stand level ' + l[0] + ' gets $' + back / 100 + ' back, once');
    });
  });
  w.up.ram = 0; w.up.skill = S.UP.skill.top + 1; w.changed();
  for (var i = 0; i < 30 * 60 * 10; i++) { w.step(1 / 30); w.events.length = 0; }
  check(w.cleared > 0, 'with blasting charges, helpers alone opened ' + w.cleared + ' trails');
  // Including a blockage already down to its last piece, which is what an older save is full of.
  w.enter(2); w.left.forEach(function (n, k) { if (n) w.left[k] = 1; }); w.changed();
  for (i = 0; i < 30 * 60 * 10; i++) { w.step(1 / 30); w.events.length = 0; }
  check(!w.left.some(function (n, k) { var b = M.blocks[k]; return n && (w.open(b.e, b.s - 2.3) || w.open(b.e, b.s + 2.3)); }), 'they finish off blockages left at one piece, ' + w.cleared + ' trails open');
})();

// Campsites: a level of the game opens one, and each level after lets more be built.
(function () {
  var w = new S.World(), t = w.join(1), p = M.photos.filter(function (p) { return p.id === 'elk'; })[0], seen = [];
  w.earn(1e9);
  check(!w.act(1, 'unlock', 'elk') && !w.act(1, 'buy', 'helpers'), 'a campsite needs you there, and nothing can be built before it opens');
  t.x = p.x; t.y = p.y;
  for (var level = 1; level <= S.LEVELS; level++) {
    w.act(1, 'unlock', 'elk'); while (w.act(1, 'buy', 'helpers')); seen.push(w.up.helpers);
    check(w.found.elk === level && (level === S.LEVELS ? !w.needs('helpers') : w.needs('helpers') === level + 1), 'level ' + level + ' allows ' + w.up.helpers + ' hires and then asks for more');
  }
  check(seen[0] < seen[1] && seen[1] < seen[2] && seen[2] === S.UP.helpers.top && !w.act(1, 'unlock', 'elk') && !w.act(1, 'unlock', '__proto__') && !w.act(1, 'unlock'), 'all of it can be built by level ' + S.LEVELS + ', and no further levels are given');
  // An older save had campsites simply open. That counts as level 1.
  var o = JSON.parse(JSON.stringify(w.save())); o.found.elk = 1;
  check(new S.World(o).found.elk === 1, 'an open campground from an older save is a level 1 campsite');
})();

// Helpers and tows follow the road: never further in one step than they can drive.
(function () {
  var w = new S.World(), b = (w.join(1), new Bot(w, 1, {})), last = {}, jumps = 0;
  w.found = { elk: 3, cabin: 3 };
  for (var i = 0; i < 30 * 60 * 12; i++) {
    if (i % 6 === 0) b.think(); if (i % 2 === 0) b.work(); if (i === 30 * 60) { w.earn(1e8); w.up.helpers = 6; w.up.skill = 3; w.changed(); } w.step(1 / 30); w.events.length = 0;
    w.helpers.forEach(function (h) { var l = last[h.id]; if (l && Math.hypot(h.x - l.x, h.y - l.y) > w.stats.pace / 30 + 1.3) jumps++; last[h.id] = { x: h.x, y: h.y }; });
  }
  check(w.helpers.length && !jumps, w.helpers.length + ' helpers drove 12 minutes with ' + jumps + ' jumps');
})();

// The Summit horn, from a save like an old one: the campground just open, and money to spare.
(function () {
  var w = new S.World(), t = w.join(1), p;
  w.reached = 3; w.enter(3); w.found = { summit: 1 }; w.earn(268000000); p = M.photos.filter(function (p) { return p.id === 'summit'; })[0];
  t.x = p.x; t.y = p.y; w.changed();
  check(w.act(1, 'buy', 'god') && !w.act(1, 'buy', 'god') && w.needs('god') === 2, 'the horn is for sale at The Summit at level 1, and the next needs level 2');
  function wait(secs) { for (var i = 0; i < 30 * secs; i++) { w.step(1 / 30); w.events.length = 0; } }
  wait(20); check(w.cleared === 0 && w.work.every(function (v) { return !v; }), 'nothing comes down from a distance');
  // Drive up to the first blockage, without a breaker arm to help.
  var k = 0, at = M.blocks[k]; t.x = at.x; t.y = at.y; wait(1);
  check(w.left[k] > 0 && w.left[k] < at.n, 'it starts breaking when you arrive');
  wait(1); check(w.left[k] === 0 && w.cleared === 1 && sound(w), 'and the whole blockage is down within two seconds');
})();

// New Game+ blocks the trails again, with everything already owned and the campsites to build up once more.
(function () {
  var w = new S.World(); w.newPlus(); var t = w.join(1);
  check(w.money === 0 && w.cleared === 0 && w.map === 0 && w.reached === 0 && !Object.keys(w.found).length && !w.photos.some(Boolean), 'New Game+ starts with no money, nothing cleared and no campsite open');
  var hired = ['helpers', 'rigs', 'pace', 'skill'];
  check(S.ORDER.every(function (k) { return w.up[k] === (hired.indexOf(k) >= 0 ? 0 : k === 'god' ? 1 : S.UP[k].cost.length); }) && !w.helpers.length && t.gas === w.stats.free, 'everything but the helpers is already owned, with the first Summit horn');
  check(hired.every(function (k) { return w.price(k) === S.UP[k].cost[0] * 400; }), 'helpers cost four times as much');
  check(w.stats.free === w.stats.tank && w.stats.use === 1 && !w.stats.drums, 'gas is a small free tank, filled only at camps');
  var again = new S.World(JSON.parse(JSON.stringify(w.save())));
  check(again.plus && again.up.god === 1 && again.reached === 0 && again.stats.tank === w.stats.tank, 'it survives saving');
  check(!w.act(1, 'move', '1'), 'the next map is shut');
  w.left = w.left.map(function () { return 0; }); w.changed(); w.progress();
  check(w.reached === 0 && w.waiting().length === 2, 'clearing the trails is not enough');
  var camps = M.photos.map(function (p) { return p; });
  camps.forEach(function (p) { t.x = p.x; t.y = p.y; for (var n = 0; n < S.LEVELS; n++) w.act(1, 'unlock', p.id); });
  check(w.reached === 1 && !w.waiting().length && w.events.some(function (e) { return e.type === 'mapped'; }), 'building both campsites to level ' + S.LEVELS + ' opens the next map');

  // Free tows between camps.
  var a = camps[0], b = camps[1];
  t.x = 30; t.y = -30; check(!w.act(1, 'hop', 'home'), 'no free tow from out on the trail');
  t.x = a.x; t.y = a.y; t.gas = 0; t.out = 1;
  check(w.act(1, 'hop', b.id) && t.x === b.x && t.y === b.y && !t.out && t.gas === w.stats.tank, 'a free tow goes from one campsite to another, even out of gas');
  check(w.act(1, 'hop', 'home') && M.inCamp(t.x, t.y) && w.act(1, 'hop', a.id), 'and to camp and back');
  check(!w.act(1, 'hop', 'summit') && !w.act(1, 'hop', '__proto__') && !w.act(1, 'hop', a.id), 'but not to another map, nowhere, or where you are');
  delete w.found[b.id]; w.changed(); check(!w.act(1, 'hop', b.id), 'or to a campsite that isn’t open');
})();

// New Game+ tanks are only just big enough: every map can still be finished filling up at camps, and not with much less.
(function () {
  [0, 1, 2, 3].forEach(function (m) {
    var w = new S.World(); w.newPlus(); w.reached = 3; if (m) w.enter(m);
    var tank = w.stats.tank, spots = M.photos.map(function (p) { var n = M.nearest(p.x, p.y); return [n.e, n.s]; });
    function can(range) {
      var left = M.blocks.map(function () { return 1; }), fuel = [[0, 0]], got = [];
      function shut(e, a, b) { return M.blocks.some(function (k, i) { return left[i] && k.e === e && k.s > a && k.s < b; }); }
      for (var again = true; again;) {
        again = false; var f = fuel.map(function (p) { return new w.home.constructor(p[0], p[1], shut); });
        var near = function (e, s) { return f.some(function (x) { return x.from(e, s).d <= range; }); };
        spots.forEach(function (p, i) { if (!got[i] && near(p[0], p[1])) { got[i] = 1; fuel.push(p); again = true; } });
        M.blocks.forEach(function (b, i) { if (left[i] && near(b.e, b.s)) { left[i] = 0; again = true; } });
      }
      return got[0] === 1 && got[1] === 1 && !left.some(Boolean);
    }
    check(can(tank - 4) && !can(tank * 0.85), M.names[m] + ': a tank of ' + tank + ' only just does it');
  });
})();

console.log(bad ? bad + ' problems' : 'all ok'); process.exit(bad ? 1 : 0);
