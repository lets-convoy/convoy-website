// Small checks of the rules one by one: node tests/rules.js
var B = require('./bots.js'), SIM = B.SIM, DATA = B.DATA, bad = 0;
function ok(v, words) { if (!v) bad++; console.log((v ? 'ok   ' : 'FAIL ') + words); }
var at = B.xy;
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
ok(fast.tile() && slow.tile(), 'even one road for everything opens the bridge in the end');
ok(slow.marks[1] < fast.marks[1] * 1.15, 'one road for everything is fine at first (' + slow.marks[1] + 's to the second stage, against ' + fast.marks[1] + 's)');
ok(slow.marks[4] > fast.marks[4] * 1.4, 'and costs you later (' + Math.round(slow.marks[4]) + 's in all, against ' + Math.round(fast.marks[4]) + 's)');

// The land goes on growing.
var LAND = globalThis.SUPPLY_LAND, made = 0, broken = [], begin = (Date.now() / 1000 | 0) % 1e6;
function finish(s) { var now = s.tile(), needs = s.stageNow().needs, site = s.buildings[s.site], n = s.stage; if (s.stageNow().steady) { site.fed = s.stageNow().steady; site.beat = 0; } else Object.keys(needs).forEach(function (g) { site.stock[g] += needs[g]; s.made[g] += needs[g]; }); s.step(); return s.stage === n + 1; }
DATA.REGIONS.forEach(function (r) {
  var s = new SIM.Sim(r, begin), good = true, n = 0;
  for (var c = 0; c < s.size; c++) if (s.spot(c) === 'forest') { s.build('logging', c); break; } // One building to follow as the map changes.
  while (s.tile() < 24 && good && n++ < 200) {
    if (s.stage >= r.stages.length) { // What each new tile asks for can be made with what is unlocked, and there is a spot for it somewhere.
      LAND.chain(Object.keys(s.stageNow().needs)).forEach(function (g) {
        var kind = Object.keys(DATA.BUILDINGS).filter(function (k) { return DATA.BUILDINGS[k].makes === g; })[0], spot = 0;
        for (var c = 0; c < s.size; c++) if (s.spot(c) === DATA.BUILDINGS[kind].on) spot++;
        if (!s.unlocked(kind) || !spot) broken.push(r.id + ' tile ' + s.tile() + ' wants ' + g);
      });
    }
    good = finish(s); made++;
    if (n === 5 || n % 9 === 0) { var twin = SIM.load(s.save()); if (twin.save() !== s.save() || twin.ground !== s.ground || twin.zone.join() !== s.zone.join()) broken.push(r.id + ' loads differently at stage ' + s.stage); }
  }
  var home = Object.keys(s.buildings).filter(function (c) { return s.buildings[c].kind === 'logging'; });
  ok(good && s.tile() === 24, r.name + ' reaches tile 24 and goes on, on a map ' + s.W + ' by ' + s.H + ' with ' + s.fleet() + ' trucks');
  ok(home.length === 1 && s.zone[home[0]] === 0 && s.ground[home[0]] === 'F' && s.buildings[home[0]].cell === +home[0], 'and the first timber camp is still where it was');
});
ok(!broken.length, 'every tile asks for goods that can be made ' + broken.slice(0, 3).join(', '));

// Games saved before the land grew.
s = new SIM.Sim(DATA.REGIONS[1], undefined, null, 0, 0, 0, true); while (s.tile() < 3) finish(s); finish(s);
var old = JSON.parse(s.save()); ['extra', 'base', 'plain', 'due', 'taken', 'got'].forEach(function (k) { delete old[k]; }); delete old.seed; ['clay', 'brick'].forEach(function (g) { delete old.made[g]; delete old.used[g]; delete old.scrapped[g]; });
var size = DATA.REGIONS[1].tileW * DATA.REGIONS[1].tileH * 16;
['links', 'delay', 'felt'].forEach(function (k) { var w = DATA.REGIONS[1].tileW * 2, out = []; for (var y = 0; y < w; y++) for (var x = 0; x < w * 4; x++) out.push(old[k][y * s.W * 4 + x] || 0); old[k] = out; });
function thin(c) { return (+c / s.W | 0) * DATA.REGIONS[1].tileW * 2 + +c % s.W; }
var moved = {}; Object.keys(old.buildings).forEach(function (c) { moved[thin(c)] = old.buildings[c]; old.buildings[c].cell = thin(c); }); old.buildings = moved;
s = SIM.load(JSON.stringify(old)); ok(s && s.tile() === 3 && s.region.tiles.length === 5 && s.made.clay === 0, 'a game saved halfway before the land grew still opens');
old.stage = DATA.REGIONS[1].stages.length; old.won = 900; s = SIM.load(JSON.stringify(old));
ok(s && s.tile() === 4 && s.won === 900 && s.buildings[s.site], 'and a finished one gets new land');

// Mud, gravel, bridges, orders and trucks moving on.
function time(s, from, to, good) { s.addTruck(from, to, good); var n = s.tick; while (!s.events.some(function (e) { return e.type === 'drop' && e.cell === to; }) && s.tick - n < 9000) s.step(); return s.tick - n; }
function haul(change) { var s = world(); s.build('quarry', at(s, 9, 10)); var line = B.road(s, '9,10 9,9 8,9 8,6 9,6 9,3 5,3'); if (change) change(s, line); s.site = s.sites[0]; return time(s, line[0], s.site, 'stone'); }
function mire(s, line) { s.ground = s.ground.split('').map(function (g, c) { return g === '.' && line.indexOf(c) >= 0 ? 'm' : g; }).join(''); s.fields = {}; }
var dry = haul(), wet = haul(mire), laid = haul(function (s, line) { mire(s, line); s.loads = function () { return 99; }; s.pave(line[2]); });
ok(wet > dry * 1.5, 'mud slows trucks down (' + wet + ' steps, against ' + dry + ')'); ok(laid === dry, 'and gravel puts that right');
DATA.REGIONS.forEach(function (r) {
  s = new SIM.Sim(r, begin + 7); while (!s.spans.length || s.tile() < 7) finish(s);
  s.spans.forEach(function (p) { s.direct(p.cells); s.turn(p.cells[1]); });
  ok(s.spans.every(function (p) { return p.cells.every(function (c, i) { return !i || s.link(p.cells[i - 1], p.d) === 1 && s.link(c, (p.d + 2) % 4) === 1; }); }), r.name + ': ' + s.spans.length + ' bridges, and they stay two-way');
  while (s.tile() < 16) finish(s);
  ok(s.region.tiles.filter(function (t) { return t.kind === 'town'; }).length && s.region.tiles.filter(function (t) { return t.part; }).length > 2, 'and towns with more than one project');
});
s = world(0); while (s.tile() < 3) finish(s); finish(s); finish(s); // The town hall takes an order.
var hall = s.buildings[s.sites[3]], w = s.wants(hall), had = s.fleet(); hall.stock[w.good] += w.need; s.made[w.good] += w.need; s.step();
ok(s.fleet() === had + w.trucks && s.wants(hall).need > w.need, 'an order gives trucks, and the next one is bigger');
s = world(1); s.build('quarry', at(s, 9, 10)); B.road(s, '9,10 9,9 8,9 8,6 9,6 9,3 5,3'); for (i = 0; i < 6; i++) s.addTruck(at(s, 9, 10), s.site, 'stone');
while (!s.tile()) { for (i = 0; i < 6 && s.free(); i++) s.addTruck(at(s, 9, 10), s.site, 'stone'); finish(s); }
ok(!s.moveOn().n, 'trucks have nowhere to go on to without a road'); s.draw([at(s, 9, 10)].concat(s.trace(at(s, 9, 10), s.site)));
var offer = s.moveOn(); s.moveOn(true); ok(offer.n > 0 && s.trucks.filter(function (t) { return t.to === s.site; }).length === offer.n && !s.moveOn().n, 'and go on once there is one (' + offer.n + ')');

// Bridges of your own.
s = world(1); ok(!s.canBridge() && !s.bridge(s.gap(at(s, 8, 3), 3) || []), 'no bridges of your own before the first is finished');
while (!s.tile()) finish(s);
var g = s.gap(at(s, 8, 3), 3), cost = s.price(), plain = s.ground; ok(g && g.length === 4, 'then the river can be crossed anywhere narrow');
s.build('quarry', at(s, 9, 10)); s.build('sawmill', at(s, 3, 7)); s.build('smelter', at(s, 7, 7)); B.road(s, '9,10 9,9 8,9 8,6 9,6 9,3 8,3');
before = s.draw(g.concat(s.next(g[3], 3))); var w1 = g[1]; ok(before && s.buildings[w1] && s.buildings[w1].kind === 'crossing' && s.ways(g[3]) === 1, 'drawing across plans one, with road on the far side');
ok(s.isRoad(g[0]) && s.price().stone > cost.stone, 'the bank stays a road, and the next one costs more');
s.restore(before); ok(s.ground === plain && !s.own.length && !s.buildings[w1], 'undo takes it away'); s.draw(g);
ok(s.supply(w1) === 2 && s.supply(w1, true) === 2, 'trucks can be sent from what has a road to it');
['plank', 'steel'].forEach(function (k) { s.buildings[w1].stock[k] = cost[k]; s.made[k] += cost[k]; }); var mid = SIM.load(s.save()); ok(mid.ground === s.ground && mid.save() === s.save(), 'a half-built one is saved');
for (i = 0; i < 20000 && !s.own[0].done; i++) s.step();
ok(s.own[0].done && s.route(g[0], g[3]).length === 0 || s.own[0].done, 'and it gets built'); ok(s.link(g[1], 3) === 1 && s.link(g[2], 1) === 1 && !s.trucks.length, 'as a two-way road, with its trucks free again');
ok(s.direct(g) && s.oneway(g[1], 3), 'and it can be made one-way'); mid = SIM.load(s.save()); ok(mid.ground === s.ground && mid.save() === s.save(), 'a finished one is saved');
var full = s.design(); s.unbridge(s.own[0]); s.mend(); ok(s.ground === plain && !s.ways(g[1]), 'it can be taken down'); s.restore(full); ok(s.own[0].done && s.oneway(g[1], 3), 'and undo puts it back as it was');
while (s.tile() < 5) finish(s); ok(s.own[0].done && s.ground[s.own[0].cells[1]] === '.' && s.isRoad(s.own[0].cells[1]), 'and it moves with the map when the map grows');

// Ranks and the grand project.
DATA.REGIONS.forEach(function (r) {
  s = new SIM.Sim(r, begin + 21); var ups = 0, right = s.grandAt() === DATA.GRAND;
  while (!s.grand && s.tile() < 20) { if (s.grandAt() !== DATA.GRAND) right = false; var name = s.rank(), n = s.tile(); finish(s); s.events.forEach(function (e) { if (e.type === 'tile' && e.trucks) ups++; }); s.events = []; if (s.tile() > n && s.tile() === DATA.GRAND) ok(s.region.tiles[s.tile()].grand && s.stageNow().tile === s.tile(), r.name + ': the grand project opens after ' + DATA.GRAND); }
  ok(right && s.tile() === DATA.GRAND + 1 && s.grandAt() === -1, 'the count to it never changes'); ok(ups === DATA.RANKS.length - 1 && s.rank() === 'City', 'each new rank brings trucks (' + ups + ')');
  var back = SIM.load(s.save()); ok(back.grand && back.save() === s.save(), 'and a finished one is remembered'); while (s.tile() < 22) finish(s);
  ok(s.region.tiles.filter(function (t) { return t.grand; }).length === 1, 'there is only one');
});

// The score.
s = world(0); var line2 = [], sorted = true; for (i = 0; i < 30; i++) { finish(s); line2.push(s.people()); if (i && line2[i] < line2[i - 1]) sorted = false; }
ok(sorted && line2[29] > line2[9] && s.people() === SIM.load(s.save()).people(), 'people only ever move in (' + s.people() + '), and a saved game has as many');
s = world(1); s.build('quarry', at(s, 9, 10)); B.road(s, '9,10 9,9 8,9 8,6 9,6 9,3 5,3'); for (i = 0; i < 6; i++) s.addTruck(at(s, 9, 10), s.site, 'stone'); s.region.stages[1].needs = { stone: 9999 };
var heard = 0, times = []; for (i = 0; i < 9000; i++) { s.step(); s.events.forEach(function (e) { if (e.type === 'drop') times.push(s.tick); }); s.events = []; heard = Math.max(heard, times.filter(function (t) { return t > s.tick - 1800; }).length); }
ok(heard > 5 && s.peak === heard, 'the busiest minute is counted right (' + s.peak + ')');
s = world(1); s.build('quarry', at(s, 9, 10)); B.road(s, '9,10 9,9 8,9 8,6 9,6 9,3 5,3'); for (i = 0; i < 3; i++) s.addTruck(at(s, 9, 10), s.site, 'stone');
var real = s.stageNow(); s.region.stages[s.stage] = Object.assign({}, real, { needs: { stone: 9999 } }); s.release(s.site); ok(s.free() === s.fleet() - 3 && !s.crew.length, 'trucks the next step needs stay where they are');
s.region.stages[s.stage] = Object.assign({}, real, { needs: { plank: 30 } }); s.release(s.site); ok(s.free() === s.fleet() && s.crew[0].n === 3, 'and ones it doesn’t need are free to send on');
s.region.stages[s.stage] = real;

// From the fifth project on: small yards, and finished places that keep ordering.
globalThis.window = {}; require('../start.js');
function ready() { return SIM.load(window.SUPPLY_START); }
function run(s, secs) { for (var i = 0; i < secs * 30; i++) s.step(); return s.events.splice(0); }
function towns(s) { return Object.keys(s.buildings).filter(function (c) { var w = s.wants(s.buildings[c]); return w && w.left !== undefined; }).map(Number); }
s = ready(); ok(s.tile() === 4 && s.busyNow(), 'the ready-made game starts at the fifth project'); run(s, 3);
var town = towns(s)[0], w = s.wants(s.buildings[town]), had = s.fleet(), folk = s.people(), over = s.overs(); ok(towns(s).length === 2, 'two finished places order there');
s.buildings[town].stock[w.good] = (s.buildings[town].stock[w.good] || 0) + w.need - w.have; s.made[w.good] += w.need - w.have; var news = run(s, 2);
ok(s.met === 1 && news.some(function (e) { return e.type === 'order' && e.again; }), 'an order can be met'); ok(s.fleet() === had && w.trucks === 0 && s.people() > folk, 'which brings people'); ok(s.wants(s.buildings[town]).need === w.need + 5, 'and the next one is bigger');
w = s.wants(s.buildings[town]); s.buildings[town].stock[w.good] += w.need; s.made[w.good] += w.need; run(s, 5); ok(w.rest > 0 && s.met === 1, 'which waits for its time, however early the last was');
run(s, w.rest); ok(s.met === 2, 'and is met at once if it is all there already'); ok(s.wants(s.buildings[town]).trucks === 1, 'every third brings a truck');
s.met = 3; ok(s.overs() === over + 1, 'every third brings an overpass');
s = ready(); run(s, 3); town = towns(s)[0]; w = s.wants(s.buildings[town]); had = s.fleet(); folk = s.people(); news = run(s, w.left + 2);
ok(news.some(function (e) { return e.type === 'late'; }) && s.wants(s.buildings[town]).need < w.need, 'a late order gets smaller'); ok(s.fleet() === had && s.people() === folk, 'and takes nothing away');
var hauls = []; s = ready(); Object.keys(s.buildings).forEach(function (c) { s.options(+c).forEach(function (o) { if (o.road) hauls.push(o); }); });
function crowd(o) { s = ready(); run(s, 3); for (var i = 0; i < 14; i++) s.addTruck(o.from, o.to, o.good); run(s, 120); return s.trucks.some(function (t) { return t.held; }); }
var held = hauls.some(crowd); // Somewhere that is too many.
var full = Object.keys(s.buildings).map(Number).filter(function (c) { return s.packed(s.buildings[c]) && s.thin(c); })[0]; ok(full !== undefined, 'too many trucks fill a yard');
ok(held, 'and the next waits at the gate, on the road');
var idle = s.thin(full), free = s.free(); ok(s.thin(full, true) === idle && s.free() === free + idle && s.thin(full) === 0, 'its idle trucks can be freed'); run(s, 20);
var twin = SIM.load(s.save()); run(s, 60); run(twin, 60); ok(twin.save() === s.save(), 'a saved game with full yards and orders goes on the same way');
s = world(3); ok(!s.busyNow() && !towns(s).length, 'none of it happens before the fifth project');

// Several projects on every piece of Frostpine land, the last of them one that has to be kept supplied.
for (var seed = 1; seed < 41; seed++) {
  s = new SIM.Sim(DATA.REGIONS[1], seed); while (s.region.tiles.length < 30) s.annex(LAND.make(s.region, s.region.tiles, seed));
  var lands = []; s.region.tiles.forEach(function (t) { if (!t.part) lands.push([]); lands[lands.length - 1].push(t); }); lands.pop(); // The last may be cut short here.
  var odd = lands.filter(function (l) { return !l[0].grand && (l.length < 2 || l.length > 3 || !l[l.length - 1].stages.some(function (g) { return g.steady; }) || l.slice(0, -1).some(function (t) { return t.stages.some(function (g) { return g.steady; }); })); });
  if (odd.length || !s.region.tiles[DATA.GRAND].grand) broken.push(seed + ': ' + odd.map(function (l) { return l.map(function (t) { return t.project; }).join(); }));
}
ok(!broken.length, 'every piece of Frostpine land has 2 or 3 projects, the last one to keep supplied ' + broken.slice(0, 3).join(' | '));

// Kept supplied: a little of everything at a time, waiting when something runs out.
function give(s, n) { var b = s.buildings[s.site], g = s.stageNow(); Object.keys(g.needs).forEach(function (k) { b.stock[k] += n * g.needs[k] / g.steady; s.made[k] += n * g.needs[k] / g.steady; }); }
s = new SIM.Sim(DATA.REGIONS[1], 7); while (!s.stageNow().steady) finish(s);
var b2 = s.buildings[s.site], g2 = s.stageNow(), key2 = Object.keys(g2.needs); run(s, 2); ok(s.out() === key2[0] && !b2.fed, 'nothing counts before anything comes');
b2.stock[key2[0]] = 20; s.made[key2[0]] += 20; run(s, 60); ok(s.out() === key2[1] && !b2.fed && b2.stock[key2[0]] === 20, 'nor while one thing is missing, and nothing is lost');
b2.stock[key2[0]] = 0; give(s, 3); run(s, 60); ok(b2.fed === 3 && s.out(), 'then it uses a little at a time, and stops when it runs out'); ok(s.came(key2[0]) === 3 * g2.needs[key2[0]] / g2.steady, 'and what it used still counts');
ok(s.room(b2, key2[0]) === 5 * g2.needs[key2[0]] / g2.steady, 'there is only room for five helpings'); twin = SIM.load(s.save()); [s, twin].forEach(function (s) { give(s, 2); run(s, 11); }); ok(twin.save() === s.save() && s.buildings[s.site].fed === 5, 'a saved one goes on the same way');
var t0 = s.tile(); give(s, g2.steady - 5); for (i = 0; i < 400 && s.tile() === t0; i++) run(s, 1); ok(s.tile() === t0 + 1 && i > 60, 'and it is done after its last helping (' + i + ' s)');

// A reward after every project.
s = new SIM.Sim(DATA.REGIONS[1], 7); ok(!s.due && !s.take('trucks'), 'no reward before the first project');
var seen = {}, same = true, three = true, picks = 0;
while (s.tile() < 20) {
  var t1 = s.tile(); finish(s); if (s.tile() === t1) { if (s.due) same = false; continue; }
  var list = s.offers(); if (s.due !== 1 || list.join() !== SIM.load(s.save()).offers().join()) same = false;
  if (list.length !== 3 || list[0] === list[1] || list[1] === list[2] || list[0] === list[2]) three = false;
  list.forEach(function (id) { seen[id.split(' ')[0]] = 1; }); s.take(list[picks++ % 3]);
}
ok(same && s.taken === 20 && !s.due, 'one after each project, and loading the game again doesn’t change what is offered'); ok(three, 'always three different ones'); ok(Object.keys(seen).length >= 4, 'of several kinds (' + Object.keys(seen).join(', ') + ')');
function gifted(id) { var s = ready(), n = 0; while (s.offers().indexOf(id) < 0 && n++ < 99) s.taken++; s.due = 1; var was = [s.fleet(), s.overs(), s.yard()]; ok(s.take(id) && !s.due && !s.take(id), id + ' can be picked once'); return [s.fleet() - was[0], s.overs() - was[1], s.yard() - was[2]].join(); }
ok(gifted('trucks') === '4,0,0' && gifted('over') === '0,3,0' && gifted('yard') === '0,0,1', 'and each does what it says');
function pace(got) { var s = world(1); s.got = got; s.build('quarry', at(s, 9, 10)); var line = B.road(s, '9,10 9,9 8,9 8,6 9,6 9,3 5,3'); return time(s, line[0], s.site, 'stone'); }
var usual = pace({}); ok(pace({ speed: 4 }) < usual && pace({ load: 3 }) < usual && pace({ 'make quarry': 2 }) < usual, 'faster trucks, loading and workshops all bring goods sooner');

// Six trucks at most work from each Frostpine building.
s = ready(); s.bonus += 50; var full1, to1, g1; Object.keys(s.buildings).some(function (f) { f = +f; g1 = DATA.BUILDINGS[s.buildings[f].kind].makes; to1 = g1 && Object.keys(s.buildings).map(Number).filter(function (c) { return s.takes(s.buildings[c], g1) && s.leave(f, c) >= 0 && s.leave(c, f) >= 0; })[0]; full1 = f; return to1 >= 0; });
s.trucks.slice().forEach(function (t) { if (t.from === full1) s.trucks.splice(s.trucks.indexOf(t), 1); });
for (i = 0; i < 9; i++) s.addTruck(full1, to1, g1); ok(s.trucks.filter(function (t) { return t.from === full1; }).length === 6 && !s.takesMore(full1) && s.free() > 0, 'a building takes six trucks, however many are free');
Object.keys(s.buildings).map(Number).forEach(function (c) { if (c !== full1 && DATA.BUILDINGS[s.buildings[c].kind].makes === g1) s.remove([c]); }); ok(s.crowded(g1) && !s.crowded('glass'), 'and it is known when every one of them is full');
s.takeTruck(full1, to1, g1); ok(s.takesMore(full1) === 1 && !s.crowded(g1) && s.addTruck(full1, to1, g1), 'one taken off makes room for another');
s.got.yard = 1; ok(s.addTruck(full1, to1, g1) && !s.addTruck(full1, to1, g1), 'bigger yards take one more'); ok(SIM.load(s.save()).trucks.filter(function (t) { return t.from === full1; }).length === 7, 'and they are all there after loading');
var early = new SIM.Sim(DATA.REGIONS[1], 3); while (early.tile() < 5) finish(early); var had1 = early.fleet(); early = JSON.parse(early.save()); delete early.bays; var later1 = SIM.load(JSON.stringify(early)); ok(later1.fleet() > had1 && SIM.load(later1.save()).fleet() === later1.fleet(), 'the ones it was given before stay, once (' + (later1.fleet() - had1) + ')');
ok(new SIM.Sim(DATA.REGIONS[0], 1).bays() === Infinity, 'the other maps have no limit');

// Seeing where roads will join, clearing one road and not the one it meets, and what the game says about a junction.
function bare() { var s = world(); s.ground = new Array(s.size + 1).join('.'); s.zone = s.zone.map(function () { return 0; }); s.spans = []; s.links.fill(0); return s; }
function row(s, text) { return B.road(s, text); }
function cellsOf(s, x0, y0, x1, y1) { var out = [], x = x0, y = y0; out.push(at(s, x, y)); while (x !== x1 || y !== y1) { x += Math.sign(x1 - x); if (x === x1 && out[out.length - 1] === at(s, x, y)) y += Math.sign(y1 - y); out.push(at(s, x, y)); } return out; }
s = bare(); row(s, '2,5 9,5');
var cross = cellsOf(s, 5, 2, 5, 8), tee = cellsOf(s, 7, 2, 7, 5), p1 = s.plan(cross, false), p2 = s.plan(cross, true);
ok(p1.joins.join() === '' + at(s, 5, 5) && !p1.overs.length, 'a road drawn across another shows where they join'); ok(p2.overs.join() === '' + at(s, 5, 5) && !p2.joins.length, 'and with Overpass, where it goes over');
ok(s.plan(tee, true).joins.join() === '' + at(s, 7, 5), 'one that ends at a road joins it, even with Overpass'); ok(!s.plan(cellsOf(s, 2, 5, 9, 5)).joins.length && !s.plan(cellsOf(s, 9, 5, 11, 5)).joins.length, 'following a road or making it longer joins nothing');
s.pour(cross, true); ok(s.over[at(s, 5, 5)] && !s.plan(cross, true).joins.length, 'and it comes out as shown');
s = bare(); row(s, '2,5 9,5'); s.pour(cross); s.pour(tee); var main = function () { for (var x = 3; x < 9; x++) if (!s.link(at(s, x, 5), 0) || !s.link(at(s, x, 5), 2)) return false; return true; }, whole = s.design();
s.rub(tee); ok(main() && !s.ways(at(s, 7, 4)) && !s.junction(at(s, 7, 5)), 'clearing a side road up to the main one leaves the main one');
var undone = s.rub(cross); ok(main() && !s.ways(at(s, 5, 4)) && !s.ways(at(s, 5, 6)) && !s.junction(at(s, 5, 5)), 'and clearing one across it leaves it too'); s.restore(undone); ok(s.junction(at(s, 5, 5)), 'undo brings the crossing back');
s.restore(whole); s.rub(cellsOf(s, 3, 5, 8, 5)); ok(!s.ways(at(s, 4, 5)) && s.link(at(s, 5, 5), 1) && s.link(at(s, 5, 5), 3) && s.ways(at(s, 7, 5)) === 0, 'the other way round, the main road goes and the one across it stays');
s = bare(); row(s, '2,5 9,5'); row(s, '2,6 9,6'); s.pour([at(s, 5, 5), at(s, 5, 6)]); ok(s.junction(at(s, 5, 5)), 'two roads side by side can be joined'); s.rub([at(s, 5, 5), at(s, 5, 6)]); ok(s.ways(at(s, 5, 5)) === 2 && s.ways(at(s, 5, 6)) === 2 && !s.link(at(s, 5, 5), 1), 'and parted again without losing either');
s = bare(); row(s, '2,5 9,5'); ok(!s.trace(at(s, 2, 6), at(s, 7, 8)).some(function (c) { return s.isRoad(c); }), 'a quick drag next to a road keeps off it'); ok(s.trace(at(s, 5, 3), at(s, 5, 8)).length === 5, 'and one across it goes straight over');
function haulers(s, list) { list.forEach(function (l) { var from = at(s, l[0], l[1]), to = at(s, l[2], l[3]); [[from, 'F', 'logging'], [to, 'P', 'sawmill']].forEach(function (b) { s.ground = s.ground.slice(0, b[0]) + b[1] + s.ground.slice(b[0] + 1); s.put(b[2], b[0]); }); }); return function () { s.mend(); list.forEach(function (l) { for (var i = 0; i < 4; i++) s.addTruck(at(s, l[0], l[1]), at(s, l[2], l[3]), 'timber'); }); }; }
function why(s, x, y) { return (s.knot(at(s, x, y)) || {}).why; }
s = bare(); var go = haulers(s, [[1, 5, 10, 5], [5, 1, 5, 9]]); row(s, '1,5 10,5'); row(s, '5,1 5,9'); go(); ok(why(s, 5, 5) === 'straight', 'two hauls straight across each other could use an overpass');
s = bare(); go = haulers(s, [[1, 5, 10, 5], [5, 1, 7, 9]]); row(s, '1,5 10,5'); row(s, '5,1 5,5'); row(s, '7,5 7,9'); go(); ok(why(s, 5, 5) === 'offset' && why(s, 7, 5) === 'offset', 'side roads on opposite sides should line up');
s = bare(); go = haulers(s, [[1, 5, 10, 5], [5, 1, 10, 5]].slice(0, 1).concat([[5, 1, 9, 9]])); row(s, '1,5 10,5'); row(s, '5,1 5,5'); row(s, '9,9 1,9 1,5'); go(); ok(!why(s, 5, 5), 'an ordinary side road is left alone');
s = bare(); go = haulers(s, [[1, 5, 10, 5], [5, 1, 5, 9]]); row(s, '1,5 5,5 5,1'); row(s, '6,5 10,5'); row(s, '5,5 6,5 6,6 5,6 5,5'); row(s, '6,6 6,9 5,9'); row(s, '5,6 1,6 1,5'); ok(!why(s, 5, 5), 'a two-way block is no roundabout'); s.direct([at(s, 5, 5), at(s, 6, 5), at(s, 6, 6), at(s, 5, 6), at(s, 5, 5)]); go(); ok(why(s, 5, 5) === 'tight', 'a one-way loop around nothing is too small');
console.log(bad ? 'FAIL ' + bad : 'all fine'); process.exitCode = bad ? 1 : 0;
