// Scripted players for Rockfall, in plain Node: `node bot.js`. One only aims and lets go. One also steers at whichever
// group is next below it, looking a moment ahead, late and roughly if asked to. Steering should catch every group on
// every mountain, and be worth far more than aiming alone.
global.window = global;
require('../land.js'); require('../sim.js');
const SIM = global.ROCKFALL;

// Rolls one boulder at this aim, until it's time for the next or the go is over
function roll(s, aim, steer) {
  let n = 0;
  SIM.step(s, { aim, go: true });
  while (!s.over && n++ < 60 * 60) SIM.step(s, { turn: steer ? steer(s) : 0 });
  return s;
}
const AIMS = 45, aimAt = k => -SIM.AIM.most + 2 * SIM.AIM.most * k / (AIMS - 1);
const result = s => ({ hits: s.hits, of: s.crossings, found: s.found, wrecked: s.wrecked, total: s.total, score: s.score, which: s.groups.map(g => g.hit ? '1' : '0').join('') });
function game(map, aims) { const s = SIM.create(map); for (const a of aims) if (!s.over) roll(s, a); return s; }
// The best aim for each boulder, given the ones before
function best(map) {
  const aims = [];
  for (let t = 0; t < 1; t++) {
    let top = null;
    for (let k = 0; k < AIMS; k++) {
      const s = game(map, aims.concat(aimAt(k))), v = s.groups.filter(g => g.hit).length * 1000 + s.wrecked;
      if (!top || v > top.v) top = { v, a: aimAt(k), s };
    }
    aims.push(top.a); if (top.s.over) break;
  }
  return aims;
}
// Where a car going round its oval will be, t seconds from now
function ahead(s, c, t) {
  const g = c.patrol; if (!g || c.state !== 'drive') return c;
  const p = g.loop, d = ((g.v * (s.rt + t) + c.off + g.n * 17) % p.len + p.len) % p.len;
  let i = 0; while (p.at[i + 1] < d) i++;
  const a = p.pts[i], b = p.pts[i + 1], k = (d - p.at[i]) / (p.at[i + 1] - p.at[i] || 1);
  return { x: a[0] + (b[0] - a[0]) * k, z: a[1] + (b[1] - a[1]) * k };
}
// Steers for the next group down the hill that hasn't been hit: for whichever of them will take the least leaning to meet.
// slow: seconds between looks. rough: how far out its guess can be, in metres
function hunter(slow, rough, seed, all) {
  let t = 0, held = 0, miss = 0, at = null, n = seed || 1;
  const rnd = () => (n = n * 16807 % 2147483647) / 2147483647;
  return s => {
    if ((t -= SIM.DT) > 0) return held;
    t = slow || 0;
    const b = s.ball, next = s.groups.filter(g => !g.hit && (all || !g.secret) && g.z < b.z + 2).sort((p, q) => q.z - p.z)[0];
    if (next !== at) { at = next; miss = (rnd() * 2 - 1) * (rough || 0); }
    if (!next) return (held = 0);
    let need = null;
    for (const c of next.cars) {
      if (c.state !== 'drive') continue;
      const when = Math.max(0.25, (b.z - c.z) / Math.max(12, -b.vz)), there = ahead(s, c, when), lag = 1 / SIM.STEER.quick, lean = (there.x + miss - b.x - b.vx * lag) / Math.max(0.3, when - lag * 0.6) / SIM.STEER.across; // It's heavy, so allow for the way it's already going
      if (b.z > there.z && (need === null || Math.abs(lean) < Math.abs(need))) need = lean;
    }
    return (held = Math.max(-1, Math.min(1, (need || 0) * 1.3)));
  };
}
// A whole go, steering all the way
function steered(map, slow, rough, seed, all) { const s = SIM.create(map), h = hunter(slow, rough, seed, all); while (!s.over) roll(s, 0, h); return s; }
module.exports = { SIM, roll, game, best, result, aimAt, hunter, steered, AIMS };

if (require.main === module) {
  const show = r => 'groups ' + r.hits + '/' + r.of + (r.found ? ' +camp' : '') + ' [' + r.which + '] ' + r.wrecked + '/' + r.total + ' $' + Math.round(r.score / 1000) + 'k';
  for (const map of SIM.ORDER) {
    const singles = []; for (let k = 0; k < AIMS; k++) singles.push(result(game(map, [aimAt(k)])));
    const mean = key => (singles.reduce((n, r) => n + r[key], 0) / AIMS).toFixed(1);
    console.log(map, 'one boulder: mean ' + mean('hits') + ' groups, ' + mean('wrecked') + ' wrecked. best ' + Math.max(...singles.map(r => r.hits)));
    console.log('  steering:      ', show(result(steered(map))));
    let got = 0, all = 0; for (let n = 1; n <= 20; n++) { const r = result(steered(map, 0.3, 7, n * 97)); got += r.hits; all += r.hits === r.of; }
    console.log('  steering late and roughly: mean ' + (got / 20).toFixed(1) + ' groups, all of them ' + all + '/20');
    console.log('  straight:     ', show(result(game(map, [0]))));
    const aims = best(map);
    console.log('  best aim:     ', show(result(game(map, aims))), aims.map(a => a.toFixed(3)).join(' '));
  }
}
