// Scripted players run neighboring maps together, to prove that trading works and nobody gets stuck: node games/supply-line/tests/near.js [seed]
require('../regions.js'); require('../land.js'); require('../sim.js');
const bot = require('./auto.js'), NEAR = require('../near.js'), DATA = globalThis.SUPPLY_DATA, SIM = globalThis.SUPPLY_SIM, B = DATA.BUILDINGS;
let bad = 0; const check = (ok, words) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); };
const seed = +(process.argv[2] || Date.now() % 1e6);
// The bot looks for the nearest place that makes something. Here some things come from a depot.
function plan(s, extra) {
  const W = s.W, using = {}, hauls = [], far = (a, b) => Math.abs(a % W - b % W) + Math.abs((a / W | 0) - (b / W | 0));
  function supply(good, to, amount) {
    const kind = NEAR.SPECIAL.includes(good) && good !== s.region.special ? 'in-' + good : Object.keys(B).find(k => B[k].makes === good), K = B[kind]; let best = -1, least = 1e9;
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
      if (s.tick % 900 === 0) NEAR.others(s).forEach(o => NEAR.ask(s, NEAR.SPECIAL[o]));
      s.step(); NEAR.step(s, all);
      s.events.splice(0).forEach(e => { if (e.type === 'rail') log[m.n + e.what] = Math.round(s.time / 60 * 10) / 10; if (e.type === 'traded') log.traded = (log.traded || 0) + 1; });
      if (t % 9000 === 0) { const r = SIM.load(s.save()); if (!r || r.save() !== s.save()) check(false, 'a save came back different on ' + s.region.id); }
    });
    if (maps.every(m => m.s.tile() >= tiles && m.s.trade.won)) break;
  }
  const words = maps.map(m => m.s.region.id + ' ' + m.s.tile() + ' built, ' + m.s.people() + ' people, sent ' + m.s.trade.sent.join('/')).join('; ');
  check(maps.every(m => m.s.tile() >= tiles && m.s.trade.won), who.length + ' playing: everyone built ' + tiles + ' and the railway, in ' + (t / 1800).toFixed(1) + ' minutes. ' + words + ' ' + JSON.stringify(log));
  check(who.every(a => who.every(b => a === b || maps.find(m => m.n === a).s.trade.sent[b] > 20)) , 'and every map sent goods to every other');
}
console.log('seed', seed);
region([0, 1, 2], 6, 7200); region([0, 1], 6, 7200); region([1, 2], 5, 7200); region([2], 4, 7200);
// Every depot can be reached from everything else
NEAR.MAPS.forEach((r, n) => { const s = NEAR.start(n, 1); check(Object.keys(r.spots).every(k => s.trace(NEAR.cell(s, k), s.site).length > 0), 'every depot on ' + r.name + ' has a way out'); });
// Nonsense
check(NEAR.clean('x') === null && JSON.stringify(NEAR.clean({ tile: -4, people: 'a', sent: 'b', ask: { steel: 5, gold: 1 }, part: 1e9 })).indexOf('gold') < 0, 'nonsense from another device is cleaned');
const s = NEAR.start(0, 3), d = NEAR.cell(s, 'border'); check(!s.clear(d) && !!s.buildings[d], 'a depot can’t be removed'); check(s.choices(NEAR.cell(s, 'rail')).length === 0, 'or built on');
console.log(bad ? bad + ' problems' : 'all ok'); process.exit(bad ? 1 : 0);
