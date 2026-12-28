// Scripted players run neighboring maps together, to prove that trading works and nobody gets stuck: node games/supply-line/tests/near.js [seed]
require('../regions.js'); require('../land.js'); require('../sim.js');
const bot = require('./auto.js'), NEAR = require('../near.js'), DATA = globalThis.SUPPLY_DATA, SIM = globalThis.SUPPLY_SIM, B = DATA.BUILDINGS;
let bad = 0; const check = (ok, words) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); };
const seed = +(process.argv[2] || Date.now() % 1e6);
// The bot looks for the nearest place that makes something. Here some things come from a depot.
function plan(s, extra) {
  const W = s.W, using = {}, hauls = [], far = (a, b) => Math.abs(a % W - b % W) + Math.abs((a / W | 0) - (b / W | 0));
  function supply(good, to, amount) {
    const kind = NEAR.ALL.includes(good) && NEAR.ALL.indexOf(good) % 3 !== s.region.near - 1 ? 'in-' + good : Object.keys(B).find(k => B[k].makes === good), K = B[kind]; let best = -1, least = 1e9;
    if (K.in) best = NEAR.cell(s, good);
    else for (let c = 0; c < s.size; c++) { if (s.spot(c) !== K.on) continue; const b = s.buildings[c], v = far(c, to) + (using[c] ? 12 : 0) + (b && b.kind !== kind ? 6 : 0); if (b && b.kind !== kind && using[c]) continue; if (v < least && s.trace(c, to).length) { least = v; best = c; } }
    if (best < 0) throw new Error('nowhere to make ' + good);
    if (s.buildings[best] && s.buildings[best].kind !== kind) s.clear(best);
    if (!s.buildings[best] && !s.build(kind, best)) throw new Error('cannot build ' + kind + ' on ' + s.region.id + ' ' + s.tile());
    using[best] = 1; s.draw([best].concat(s.trace(best, to)), true);
    if (s.leave(best, to) < 0 || s.leave(to, best) < 0) s.trace(best, to).forEach(c => { if (s.over[c]) s.overpass(c); });
    hauls.push({ from: best, to, good, work: amount * (s.trace(best, to).length + 6), n: 0 });
    Object.keys(K.from || {}).forEach(g => supply(g, best, amount * K.from[g]));
  }
  const needs = s.stageNow().needs; Object.keys(needs).forEach(g => supply(g, s.site, needs[g]));
  supply(s.region.special, NEAR.cell(s, 'border'), 30);
  const second = NEAR.SECOND[s.region.near - 1], maker = second === 'engine' ? 'engineshop' : second === 'brick' ? 'kiln' : 'bakery';
  if (s.tile() >= NEAR.LATER && s.unlocked(maker) && !needs[second]) supply(second, NEAR.cell(s, 'border'), 30);
  const rail = s.buildings[NEAR.cell(s, 'rail')]; if (rail.needs) Object.keys(rail.needs).forEach(g => supply(g, rail.cell, rail.needs[g]));
  return hauls;
}
function region(who, tiles, limit) {
  const all = [null, null, null], maps = who.map(n => ({ n, s: NEAR.start(n, seed + n), key: '' })), log = {}; let t = 0;
  for (; t < limit * 30; t++) {
    if (t % 15 === 0) maps.forEach(m => { all[m.n] = NEAR.clean(JSON.parse(JSON.stringify(NEAR.tell(m.s)))); });
    maps.forEach(m => {
      const s = m.s, key = s.stage + '/' + s.trade.rail; if (m.key !== key) { m.key = key; m.hauls = plan(s); }
      if (s.tick % 60 === 0) bot.share(s, m.hauls.filter(h => s.takes(s.buildings[h.to], h.good)));
      if (s.tick % 900 === 0) NEAR.others(s).forEach(o => { NEAR.ask(s, NEAR.SPECIAL[o]); NEAR.ask(s, NEAR.SECOND[o]); });
      s.step(); NEAR.step(s, all);
      s.events.splice(0).forEach(e => { if (e.type === 'rail') log[m.n + e.what] = Math.round(s.time / 60 * 10) / 10; if (e.type === 'finale') log[m.n + 'finale'] = Math.round(s.time / 6) / 10; if (e.type === 'depots') log[m.n + 'depots'] = Math.round(s.time / 6) / 10; if (e.type === 'traded') log.traded = (log.traded || 0) + 1; });
      if (t % 9000 === 0) { const r = SIM.load(s.save()); if (!r || r.save() !== s.save()) check(false, 'a save came back different on ' + s.region.id); }
    });
    if (maps.every(m => m.s.tile() >= tiles && m.s.trade.won && (tiles < 13 || m.s.trade.finale))) break;
  }
  const words = maps.map(m => m.s.region.id + ' ' + m.s.tile() + ' built, ' + m.s.people() + ' people, sent ' + m.s.trade.sent.join('/')).join('; ');
  check(maps.every(m => m.s.tile() >= tiles && m.s.trade.won), who.length + ' playing: everyone built ' + tiles + ' and the railway, in ' + (t / 1800).toFixed(1) + ' minutes. ' + words + ' ' + JSON.stringify(log));
  check(who.every(a => who.every(b => a === b || maps.find(m => m.n === a).s.trade.sent[b] > 20)) , 'and every map sent goods to every other');
}
console.log('seed', seed);
region([0, 1, 2], 6, 7200); region([0, 1], 6, 7200); region([1, 2], 5, 7200); region([2], 4, 7200);
// To the end: every grand project, with the second goods going round.
region([0, 1, 2], 13, 14400);
// Every depot can be reached from everything else
NEAR.MAPS.forEach((r, n) => { const s = NEAR.start(n, 1); check(Object.keys(r.spots).filter(k => NEAR.SECOND.indexOf(k) !== n).every(k => s.trace(NEAR.cell(s, k), s.site).length > 0), 'every depot on ' + r.name + ' has a way out'); });
// Nonsense
check(NEAR.clean('x') === null && JSON.stringify(NEAR.clean({ tile: -4, people: 'a', sent: 'b', ask: { steel: 5, gold: 1 }, part: 1e9 })).indexOf('gold') < 0, 'nonsense from another device is cleaned');
const s = NEAR.start(0, 3), d = NEAR.cell(s, 'border'); check(!s.clear(d) && !!s.buildings[d], 'a depot can’t be removed'); check(s.choices(NEAR.cell(s, 'rail')).length === 0, 'or built on');
// No ore seam or dune on a map that can never use it, on new land too.
NEAR.MAPS.forEach((region, n) => {
  let s = NEAR.start(n, seed);
  for (let tile = 0; tile < 8; tile++) { let k = -1; s.region.stages.forEach((g, i) => { if (g.tile === s.tile()) k = i; }); s.stage = k + 1; s.advance(s.sites[tile]); }
  const dead = x => [...x.ground].some((mark, c) => (mark === 'O' && region.banned.includes('mine')) || (mark === 'S' && region.banned.includes('sandpit')));
  check(!dead(s) && !dead(SIM.load(s.save())), 'no unbuildable spots on ' + region.name + ', through 8 new tiles');
});

// The rivers go right across, so it takes a bridge to get over them.
const build = (s, tiles) => { for (let tile = 0; tile < tiles; tile++) { let k = -1; s.region.stages.forEach((g, i) => { if (g.tile === s.tile()) k = i; }); s.stage = k + 1; s.advance(s.sites[tile]); } return s; };
function dry(s, from, to) {
  const seen = new Set([from]), todo = [from];
  while (todo.length) { const c = todo.pop(); [c % s.W ? c - 1 : -1, c % s.W < s.W - 1 ? c + 1 : -1, c - s.W, c + s.W].forEach(n => { if (n >= 0 && n < s.size && !seen.has(n) && !'~ '.includes(s.ground[n])) { seen.add(n); todo.push(n); } }); }
  return seen.has(to);
}
DATA.REGIONS.slice(1, 3).forEach(region => { const s = new SIM.Sim(region, 1); check(!dry(s, s.sites[0], s.sites[2]), 'the river on ' + region.name + ' can’t be driven around'); });
// A game saved before the rivers got longer keeps the land it had open, and gets the new river on land it hasn't seen.
DATA.REGIONS.slice(1, 3).forEach(region => {
  const water = (s, i) => { return s.region.tiles[i].map.join('').split('~').length - 1; };
  [1, 2].forEach(open => {
    const old = build(new SIM.Sim(region, 1, null, 0, 0, 4), open), d = JSON.parse(old.save()); delete d.uncut;
    const back = SIM.load(JSON.stringify(d));
    check(back && Array.from(old.ground).every((g, c) => old.locked(c) || back.ground[c] === g) && (water(back, 2) > water(old, 2)) === (open < 2), 'an old ' + region.name + ' save with ' + (open + 1) + ' tiles open ' + (open < 2 ? 'gets the longer river later' : 'keeps its river'));
  });
});
// Neighbors want much the same from each other.
const wanted = { steel: 0, plank: 0, glass: 0 };
NEAR.MAPS.forEach((region, n) => NEAR.start(n, 1).region.stages.forEach(g => Object.keys(g.needs).forEach(k => { if (k in wanted && k !== region.special) wanted[k] += g.needs[k]; })));
check(Math.max(...Object.values(wanted)) < Math.min(...Object.values(wanted)) * 1.4, 'no neighbor’s goods are wanted much more than another’s ' + JSON.stringify(wanted));

// Every tool the region has when played alone, neighbors get too.
NEAR.MAPS.forEach((region, n) => {
  const tools = r => r.tiles.flatMap(t => t.stages.flatMap(g => g.unlock)), mine = tools(region);
  const missing = tools(DATA.REGIONS[n]).filter(u => !region.banned.includes(u) && !mine.includes(u));
  check(!missing.length, 'every tool arrives on ' + region.name + ' ' + missing.join());
});

console.log(bad ? bad + ' problems' : 'all ok'); process.exit(bad ? 1 : 0);
