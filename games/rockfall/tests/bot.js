// Scripted players for Rockfall, in plain Node: `node bot.js`. All a player does is aim each boulder, so every aim can
// be tried. The best one for each boulder in turn should catch every group on every mountain, and a middling aim shouldn't.
global.window = global;
require('../land.js'); require('../sim.js');
const SIM = global.ROCKFALL;

// Rolls one boulder at this aim, until it's time for the next or the go is over
function roll(s, aim) {
  const turn = s.turn; let n = 0;
  SIM.step(s, { aim, go: true });
  while (!s.over && s.turn === turn && n++ < 60 * 60) SIM.step(s, {});
  return s;
}
const AIMS = 45, aimAt = k => -SIM.AIM.most + 2 * SIM.AIM.most * k / (AIMS - 1);
const result = s => ({ hits: s.hits, of: s.crossings, found: s.found, wrecked: s.wrecked, total: s.total, score: s.score, which: s.groups.map(g => g.hit ? '1' : '0').join('') });
function game(map, aims) { const s = SIM.create(map); for (const a of aims) if (!s.over) roll(s, a); return s; }
// The best aim for each boulder, given the ones before
function best(map) {
  const aims = [];
  for (let t = 0; t < SIM.THROWS; t++) {
    let top = null;
    for (let k = 0; k < AIMS; k++) {
      const s = game(map, aims.concat(aimAt(k))), v = s.groups.filter(g => g.hit).length * 1000 + s.wrecked;
      if (!top || v > top.v) top = { v, a: aimAt(k), s };
    }
    aims.push(top.a); if (top.s.over) break;
  }
  return aims;
}
module.exports = { SIM, roll, game, best, result, aimAt, AIMS };

if (require.main === module) {
  const show = r => 'groups ' + r.hits + '/' + r.of + (r.found ? ' +camp' : '') + ' [' + r.which + '] ' + r.wrecked + '/' + r.total + ' $' + Math.round(r.score / 1000) + 'k';
  for (const map of SIM.ORDER) {
    const singles = []; for (let k = 0; k < AIMS; k++) singles.push(result(game(map, [aimAt(k)])));
    const mean = key => (singles.reduce((n, r) => n + r[key], 0) / AIMS).toFixed(1);
    console.log(map, 'one boulder: mean ' + mean('hits') + ' groups, ' + mean('wrecked') + ' wrecked. best ' + Math.max(...singles.map(r => r.hits)));
    console.log('  straight x3:  ', show(result(game(map, [0, 0, 0]))));
    console.log('  left, mid, right:', show(result(game(map, [-0.3, 0, 0.3]))));
    const aims = best(map);
    console.log('  best aims:    ', show(result(game(map, aims))), aims.map(a => a.toFixed(3)).join(' '));
  }
}
