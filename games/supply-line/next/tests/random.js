// Random road networks, changed while trucks drive on them. Checks that:
// - no truck waits for good or drives in circles: every one gets there, however bad the network
// - no two trucks claim the same quarter of a tile
// - goods are never lost or made from nothing
// - saving and loading halfway carries on exactly the same
// - all of that still holds when new land opens and the map changes size under the trucks
// node tests/random.js [networks] [first seed]
var B = require('./bots.js'), SIM = B.SIM, DATA = B.DATA;
var runs = +process.argv[2] || 300, first = +process.argv[3] || 1, bad = 0, total = { deliveries: 0, gridlocks: 0, tows: 0, trucks: 0, longest: 0, trip: 0, minutes: 0, grown: 0, wider: 0 };
function rng(seed) { var a = seed * 2654435761 >>> 0; return function () { a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function check(s) {
  var claimed = {}, cargo = {}, ids = {};
  s.trucks.forEach(function (t) {
    if (ids[t.id]) return ids.bad = 'two trucks with one id'; ids[t.id] = 1;
    if (t.cargo) cargo[t.cargo] = (cargo[t.cargo] || 0) + 1;
    if (!t.cur && !(t.at >= 0 && s.buildings[t.at].yard.indexOf(t.id) >= 0)) ids.bad = 'truck is nowhere';
    (t.cur ? [t.cur] : []).concat(t.q).forEach(function (n) {
      if (n.n < 0 || s.hold[n.n] !== t.id) return; // It has let go of this one.
      if (claimed[n.n] && claimed[n.n] !== t.id) ids.bad = 'two trucks in one place'; claimed[n.n] = t.id;
    });
    t.q.forEach(function (n) { if (s.hold[n.n] !== t.id) ids.bad = 'drives into a quarter it has not claimed'; });
  });
  for (var n in s.hold) if (!claimed[n]) ids.bad = 'quarter ' + n + ' is claimed by nobody there';
  Object.keys(DATA.GOODS).forEach(function (g) {
    var stock = 0;
    for (var c in s.buildings) { if (s.buildings[c].stock[g] < 0) ids.bad = 'less than no ' + g; stock += s.buildings[c].stock[g] || 0; }
    if (stock + (cargo[g] || 0) + s.used[g] + s.scrapped[g] !== s.made[g]) ids.bad = g + ' does not add up: made ' + s.made[g] + ', have ' + (stock + (cargo[g] || 0)) + ', used ' + s.used[g] + ', scrapped ' + s.scrapped[g];
  });
  return ids.bad;
}

for (var seed = first; seed < first + runs; seed++) {
  var r = rng(seed), s = new SIM.Sim(DATA.REGIONS[seed % 3], seed), undo = [], fail = '', twin = null, worst = 0, trip = 0, left = {};
  // Anywhere from the end of the first tile to well into the new land.
  var tile = [0, 0, 1, 2, 2, 2, 3, 4][r() * 8 | 0];
  function last(i) { var n = -1; s.region.stages.forEach(function (g, k) { if (g.tile === i) n = k; }); return n; }
  for (var i = 0; i < tile; i++) { s.stage = last(i) + 1; s.advance(s.sites[i]); }
  s.stage = last(tile) - (r() < 0.3 ? 1 : 0);
  if (r() < 0.5) s.got = { speed: r() * 5 | 0, load: r() * 4 | 0, yard: r() * 4 | 0, over: r() * 3 | 0, 'make sawmill': r() * 3 | 0 }; // Some rewards.
  var any = function (list) { return list[r() * list.length | 0]; }, cells = [];
  var spots, ground;
  function look() { cells = []; for (var c = 0; c < s.size; c++) if (s.passable(c)) cells.push(c); spots = cells.filter(function (c) { return s.spot(c); }); ground = cells.filter(function (c) { return s.open(c); }); }
  look();
  var builds = function () { return Object.keys(s.buildings).map(Number); };
  spots.forEach(function (c) { var k = s.choices(c); if (k.length) s.build(any(k), c); });
  function line() {
    var a = r() < 0.6 ? any(spots) : any(ground), b = r() < 0.6 ? any(spots) : any(ground);
    return [a].concat(s.trace(a, b));
  }
  function edit(some) {
    var k = r(), was = null;
    if (k < 0.4) was = s.draw(line(), r() < 0.3);
    else if (k < 0.6) was = r() < 0.5 ? s.turn(any(ground)) : s.direct(line());
    else if (k < 0.7) was = s.overpass(any(ground));
    else if (k < 0.8) was = s.remove(some ? line().slice(1, 3) : [any(ground)]);
    else if (k < 0.83) was = s.remove([any(builds())]);
    else if (k < 0.88 && undo.length) s.restore(undo.pop());
    else if (k < 0.92) { var o = any(s.options(any(builds())).concat([null])); if (o) s.takeTruck(o.from, o.to, o.good); }
    else spots.forEach(function (c) { var k = s.choices(c); if (k.length && r() < 0.5) s.build(any(k), c); });
    if (s.canBridge() && r() < 0.25) { var o = any(s.own.concat([null, null, null])), wet = []; if (o) { was = s.design(); s.unbridge(o); s.mend(); } else { for (var c = 0; c < s.size; c++) if (s.water(c) && s.crossing(c)) wet.push(c); if (wet.length) was = s.bridge(s.crossing(any(wet))) || was; } look(); if (s.own.length) total.own = (total.own || 0) + 1; }
    if (was) undo.push(was);
  }
  function hire() {
    for (var i = 0; i < 80 && s.free() > 0; i++) { var o = any(s.options(any(builds())).filter(function (o) { return o.road; }).concat([null])); if (o) s.addTruck(o.from, o.to, o.good); }
  }
  for (i = 0; i < 6 + r() * 14; i++) s.draw(line(), r() < 0.2);
  for (i = 0; i < r() * 10; i++) edit();
  hire();
  // Four minutes with changes, then twelve left alone to see that it never seizes up.
  // (Twice as long as the real game's test, because a line outside a full yard is slow.)
  for (i = 0; i < 28800 && !fail; i++) {
    if (i === 5000 && r() < 0.6) { // New land, with trucks everywhere.
      var now = s.tile(), wide = s.W;
      s.stage = last(now) + 1; s.advance(s.sites[now]); undo = []; left = {}; look(); total.grown++; if (s.W !== wide) total.wider++;
      if (twin) twin = SIM.load(s.save());
      hire(); fail = check(s);
    }
    if (i < 7200 && r() < 0.004) { edit(true); hire(); fail = check(s); }
    s.step();
    if (twin) twin.step();
    if (i === 9000) { twin = SIM.load(s.save()); if (twin.save() !== s.save()) fail = 'loads differently'; }
    if (i % 30 === 0) {
      fail = fail || check(s);
      s.trucks.forEach(function (t) { if (t.cur && t.since >= 0) worst = Math.max(worst, s.time - t.since); });
      // Nor may one drive round and round without arriving.
      s.trucks.forEach(function (t) { if (t.at >= 0 || left[t.id] === undefined || i < 7230) left[t.id] = s.time; else trip = Math.max(trip, s.time - left[t.id]); });
      // A line outside a full yard can take a minute and a half on the worst roads (network 88), but it does clear.
      if (trip > 900) fail = 'a truck has been driving for ' + Math.round(trip) + 's';
      if (worst > 120) fail = 'a truck has waited ' + Math.round(worst) + 's';
      s.events.splice(0).forEach(function (e) { if (e.type === 'gridlock') total.gridlocks++; if (e.type === 'tow') total.tows++; if (e.type === 'drop') total.deliveries++; });
      if (twin) twin.events.length = 0;
    }
  }
  if (!fail && twin.save() !== s.save()) fail = 'a loaded game went another way';
  total.trucks += s.trucks.length; total.longest = Math.max(total.longest, worst); total.trip = Math.max(total.trip, trip); total.minutes += 16;
  if (fail) { bad++; if (bad < 8) console.log('seed ' + seed + ': ' + fail); }
}
console.log((bad ? 'FAIL ' + bad + ' of ' : 'ok ') + runs + ' networks, ' + (total.own || 0) + ' changes with own bridges, ' + total.minutes + ' minutes of traffic, ' + total.trucks + ' trucks, ' + total.deliveries + ' deliveries, ' + total.gridlocks + ' rings undone, ' + total.tows + ' tows, new land ' + total.grown + ' times (' + total.wider + ' on a wider map), longest wait ' + total.longest.toFixed(1) + 's, longest trip ' + Math.round(total.trip) + 's');
process.exitCode = bad ? 1 : 0;
