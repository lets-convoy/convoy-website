// Plays any land by itself, to prove that every tile can be done: node tests/auto.js [region] [seed] [tiles]
// It isn't clever. It digs at the nearest spots, joins everything with the shortest roads and shares out the trucks by distance.
require('../regions.js');
var SIM = require('../sim.js'), DATA = globalThis.SUPPLY_DATA, B = DATA.BUILDINGS;

function makers(good) { return Object.keys(B).filter(function (k) { return B[k].makes === good; })[0]; }
// Decides what is made where for the stages on this tile, builds it, and joins it up. Returns the hauls.
function plan(s) {
  var needs = s.stageNow().needs, hauls = [], using = {}, W = s.W;
  function far(a, b) { return Math.abs(a % W - b % W) + Math.abs((a / W | 0) - (b / W | 0)); }
  function supply(good, to, amount) {
    var kind = makers(good), K = B[kind], best = -1, least = 1e9, spare = [];
    for (var c = 0; c < s.size; c++) {
      if (s.spot(c) !== K.on) continue;
      var b = s.buildings[c], v = far(c, to) + (using[c] ? 12 : 0);
      if (b && b.kind !== kind) { if (!using[c]) spare.push(c); continue; }
      if (s.trace(c, to).length && v < least) { least = v; best = c; }
    }
    spare.forEach(function (c) { var v = far(c, to) + 3; if (v < least && s.trace(c, to).length) { least = v; best = c; } });
    if (best < 0) throw new Error('nowhere to make ' + good + ' on tile ' + s.tile());
    if (s.buildings[best] && s.buildings[best].kind !== kind) s.clear(best);
    if (!s.buildings[best] && !s.build(kind, best)) throw new Error('cannot build ' + kind);
    using[best] = 1;
    s.draw([best].concat(s.trace(best, to)), true);
    if (s.leave(best, to) < 0) { // The road only passes over another on its way: make it a crossroads again.
      s.trace(best, to).forEach(function (c) { if (s.over[c]) s.overpass(c); });
      if (s.leave(best, to) < 0) throw new Error('no way from ' + best + ' to ' + to);
    }
    hauls.push({ from: best, to: to, good: good, work: amount * (s.trace(best, to).length + 6), n: 0 });
    Object.keys(K.from || {}).forEach(function (g) { supply(g, best, amount * K.from[g]); });
  }
  Object.keys(needs).forEach(function (g) { supply(g, s.site, needs[g]); });
  return hauls;
}
function share(s, hauls) {
  s.hauls.forEach(function (h) { if (!hauls.some(function (p) { return p.from === h.from && p.to === h.to; }) && !(s.buildings[h.to] && s.wants(s.buildings[h.to]))) while (s.takeTruck(h.from, h.to, h.good)); });
  var total = hauls.reduce(function (n, h) { return n + h.work; }, 0), fleet = Math.min(s.fleet(), 60);
  hauls.forEach(function (h) {
    var want = Math.max(1, Math.min(14, Math.floor(fleet * h.work / total))), have = s.options(h.from).filter(function (o) { return o.to === h.to; })[0].trucks;
    for (; have > want; have--) s.takeTruck(h.from, h.to, h.good);
    for (; have < want && s.free() > 0; have++) s.addTruck(h.from, h.to, h.good);
  });
}
module.exports = function (region, seed, tiles, limit, each) {
  var s = new SIM.Sim(region, seed), stage = -1, hauls, since = 0;
  while (s.tile() < tiles) {
    if (s.stage !== stage) { stage = s.stage; since = s.time; hauls = plan(s); }
    while (s.due) s.take(s.offers()[0]);
    if (s.tick % 60 === 0) { if (!module.exports.lazy) Object.keys(s.buildings).forEach(function (c) { if (s.wants(s.buildings[c])) s.supply(+c, true); }); share(s, hauls); }
    s.step();
    if (each) each(s);
    if (s.time - since > limit) return { s: s, stuck: true };
  }
  return { s: s, stuck: false };
};
module.exports.plan = plan; module.exports.share = share;
if (require.main === module) {
  var r = DATA.REGIONS[+(process.argv[2] || 0)], seed = +(process.argv[3] || Date.now() % 1e6), began = Date.now(), grid = 0;
  var out = module.exports(r, seed, +(process.argv[4] || 10), 1500, function (s) { s.events.splice(0).forEach(function (e) { if (e.type === 'gridlock') grid++; }); }), s = out.s;
  console.log(r.id, 'seed', seed, out.stuck ? 'STUCK at ' + s.region.tiles[s.tile()].name + ' ' + s.stageNow().name + ' ' + JSON.stringify(s.stageNow().needs) + JSON.stringify(s.buildings[s.site].stock) : 'fine', 'fleet', s.fleet(), 'ms', Date.now() - began, 'gridlocks', grid);
  console.log(s.region.stages.slice(0, s.marks.length).map(function (g, i) { return g.tile + ':' + (s.marks[i] - (s.marks[i - 1] || 0)) + '/' + g.par; }).join('  '));
  if (out.stuck) process.exit(1);
}
