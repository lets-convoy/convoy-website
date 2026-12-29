// What each stage's pieces do to a truck: node tests/ways.js
var path = require('path'), bad = 0; global.window = {};
['sim', 'trails', 'maps', 'pieces', 'rules', 'bots'].forEach(function (f) { require(path.join(__dirname, '..', f + '.js')); });
var S = window.BAD_ROAD_SIM, P = window.BAD_ROAD_PIECES, C = S.CELL;
function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); }
// A long flat road in one stage's style, with one piece on it.
function road(theme, kind, x, y) { var T = { name: 'Test', theme: theme, start: [2, 20], wide: 48, tall: 27, len: 40, goal: { x0: 1840, x1: 1e9, y0: 0, y1: 800 }, keep: [], blocks: [], water: 27, ground: [[-10, 20, 80]], slabs: [], slopes: [] }, f = P.fit(T, [], kind, x, y, 0); if (!f.ok) throw new Error(kind + ' ' + f.why); return P.world(T, [Object.assign({ id: 1, owner: 0 }, f)]); }
function drive(W, x, y, seconds, input, vx) {
  var t = S.truck(x, y), o = { top: 1e9, fast: 0, events: {}, snag: 0, jumps: 0 }; t.vx = vx || 0;
  for (var i = 0; i < seconds * 120 && !t.dead; i++) { var m = input(t, i); S.step(t, m[0], m[1], W, 0); o.top = Math.min(o.top, t.y); o.fast = Math.max(o.fast, Math.abs(t.vx)); if (t.event) o.events[t.event] = 1; if (t.snag) o.snag++; if (t.jumped) o.jumps++; }
  o.t = t; return o;
}
var go = function () { return [1, false]; }, stay = function () { return [0, false]; }, G = 20 * C - 30;
['snow', 'forest'].forEach(function (s) { check(drive(road(s, 'elk', 20, 18), 700, G, 5, go).t.dead === 'elk', s + ': the bear wrecks you'); });
var elk = drive(road('alpine', 'elk', 20, 18), 700, G, 2.5, go), ram = drive(road('redrock', 'elk', 20, 18), 700, G, 2.5, go), camel = drive(road('dunes', 'elk', 20, 18), 700, G, 2.5, go);
check(!elk.t.dead && elk.events.elk, 'an elk only kicks'); check(!ram.t.dead && ram.fast > elk.fast + 200, 'a bighorn butts further'); check(!camel.t.dead && camel.top < elk.top - 100, 'a camel throws higher');
check(drive(road('redrock', 'mud', 20, 18), 900, G, 4, stay).t.dead === 'mud', 'quicksand swallows a truck that stops'); check(!drive(road('redrock', 'mud', 20, 18), 500, G, 4, go).t.dead, 'but not one that keeps going');
check(!drive(road('alpine', 'mud', 20, 18), 900, G, 4, stay).t.dead, 'mud never does');
var hop = function (t, i) { return [0, i % 60 < 20 && i > 60]; };
check(!drive(road('forest', 'mud', 20, 18), 900, G, 2, hop).jumps && drive(road('alpine', 'mud', 20, 18), 900, G, 2, hop).jumps > 0, 'no jumping out of a bog, unlike mud');
var bush = drive(road('forest', 'cactus', 20, 18), 700, G, 5, go); check(!bush.t.dead && bush.snag > 60 && bush.t.x > 1000, 'brambles hold you up for ' + (bush.snag / 120).toFixed(1) + ' s'); check(drive(road('redrock', 'cactus', 20, 18), 700, G, 5, go).t.dead === 'cactus', 'a cactus wrecks you');
var devil = drive(road('dunes', 'weed', 8, 18), 700, G, 4, stay), weed = drive(road('redrock', 'weed', 8, 18), 700, G, 4, stay); check(!devil.t.dead && devil.top < G - 120, 'a dust devil flings you up'); check(weed.t.dead === 'weed', 'a tumbleweed wrecks you');
var sand = drive(road('dunes', 'slide', 20, 12), 840, G, 5, stay); check(!sand.t.dead && sand.events.rock, 'a sandfall knocks you, no more'); check(drive(road('forest', 'slide', 20, 12), 840, G, 5, stay).t.dead === 'rock', 'an acorn wrecks you');
function flight(theme) { var h = road(theme, 'weed', 8, 14).shots[0], list = []; for (var t = 2.6; t < 5.2; t += 0.02) { var s = S.shotAt(h, t); if (s) list.push(s); } var ys = list.map(function (s) { return s.y; }), rs = list.map(function (s) { return s.r; }); return { tall: Math.max.apply(0, ys) - Math.min.apply(0, ys), grown: Math.max.apply(0, rs) - Math.min.apply(0, rs) }; }
check(flight('alpine').tall > 60 && flight('night').tall > 80 && flight('redrock').tall === 0, 'tires bounce, bats flutter, tumbleweeds don’t'); check(flight('snow').grown > 15, 'snowballs grow');
// Eagles: you can stand on one and be carried, and one flying at you pushes you along.
function ledge(turn, x) { var T = { name: 'Test', theme: 'alpine', start: [2, 20], wide: 48, tall: 27, len: 40, goal: { x0: 1840, x1: 1e9, y0: 0, y1: 800 }, keep: [], blocks: [], water: 27, ground: [[-10, 20, 30], [30, 20, 40]], slabs: [], slopes: [] }, f = P.fit(T, [], 'eagle', x, 18, turn); if (!f.ok) throw new Error(f.why); return P.world(T, [Object.assign({ id: 5, owner: 0 }, f)]); }
var ride = drive(ledge(0, 10), 440, 20 * C - 52 - 34, 3.5, stay); check(!ride.t.dead && ride.t.x > 780 && ride.t.y < G - 30, 'an eagle carries a truck out over the gap, to ' + Math.round(ride.t.x));
var held = drive(ledge(0, 10), 440, 20 * C - 52 - 34, 3.5, go); check(!held.t.dead && Math.abs(held.t.x - ride.t.x) < 20, 'holding forward doesn’t drive off its back');
var off = drive(ledge(0, 10), 440, 20 * C - 52 - 34, 3.5, function (t) { return [1, t.t > 2]; }); check(off.jumps === 1 && off.t.x > ride.t.x, 'but a jump gets off');
var shoved = drive(ledge(0, 10), 600, G, 6, stay); check(shoved.t.dead === 'fell' && shoved.t.killer && shoved.t.killer.kind === 'eagle', 'an eagle pushes a parked truck off a ledge, and gets the credit');
var fight = drive(ledge(1, 36), 1300, G, 4, go); check(fight.t.dead === 'fell' && fight.t.killer, 'full throttle can’t hold one back');
// Launchers take turns, but a round starts with nothing in the air, and every shot sets off from its launcher.
var early = 0, away = 0, idle = 0;
window.BAD_ROAD_TRAILS.forEach(function (trail) {
  ['weed', 'slide'].forEach(function (kind) {
    for (var id = 1; id < 6; id++) {
      var T = { name: 'Test', theme: trail.theme, start: [2, 20], wide: 48, tall: 27, len: 40, goal: { x0: 1840, x1: 1e9, y0: 0, y1: 800 }, keep: [], blocks: [], water: 27, ground: [[-10, 20, 80]], slabs: [], slopes: [] };
      var h = P.world(T, [Object.assign({ id: id, owner: 0 }, P.fit(T, [], kind, 20, 8, 0))]).shots[0], first = null;
      if (S.shotAt(h, 0)) early++;
      for (var n = 0; n * S.STEP < h.wait + 0.9 && !first; n++) first = S.shotAt(h, n * S.STEP);
      if (!first) idle++; else if (first.gone > h.speed * S.STEP * 1.01 + 1) away++;
    }
  });
});
check(!early, 'nothing is in the air when a round starts'); check(!away && !idle, 'every first shot sets off from its launcher, within a second or so');
process.exit(bad ? 1 : 0);
