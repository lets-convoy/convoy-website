// Scripted players for Rockfall, in plain Node: `node bot.js`. They choose where the boulder starts, when to let go,
// and whether to light it. A good one should do several times better than one that holds nothing and never lights up.
global.window = global;
require('../land.js'); require('../sim.js');
const SIM = global.ROCKFALL;

// Keys, so it's all or nothing. late: frames before it acts on what it sees. ahead: how far down the chute it looks, in seconds
function pilot(o) {
  const late = o.late || 0, ahead = o.ahead === undefined ? 0.2 : o.ahead, held = [];
  return function (s) {
    // It allows for its own slowness, as a person does, going by where the boulder will be
    const b = s.ball, wait = late / 60, v = -b.vz, z = b.z - s.g.z - v * wait, x = b.x + b.vx * wait;
    const there = SIM.middle(s.map, z - v * ahead), turn = (there - SIM.middle(s.map, z)) / Math.max(0.05, ahead);
    const want = turn + (there - x) * 2.5;
    held.push(want - b.vx > 3 ? 1 : want - b.vx < -3 ? -1 : 0);
    return held.length > late ? held.shift() : 0;
  };
}
// o: x (from the middle of the chute), t (when to let go), light (whether to), wait (how long it dithers once it can)
function hunter(o) {
  let ready = 0, drive = pilot(o);
  return function (s) {
    const b = s.ball, input = { steer: 0 };
    if (s.phase === 'aim') { drive = pilot(o); input.steer = Math.max(-1, Math.min(1, (s.g.x + (o.x || 0) - b.x) / 2)); input.go = s.t >= o.t; return input; }
    if (b.chute) { input.steer = drive(s); return input; }
    // Once it's through, and in the air, lean toward the thick of it
    if (o.lean && s.leap) input.steer = Math.max(-1, Math.min(1, (s.g.x - s.leap.x) / 12));
    const may = SIM.can(s); if (may === 'ignite' && o.light) { if (++ready > o.wait) { input.boom = true; ready = 0; } } else if (may === 'hop' && o.hop) input.boom = true;
    return input;
  };
}
function play(map, player) {
  const s = SIM.create(map), stats = { out: 0, booms: 0, byBall: 0, byWreck: 0, byBlast: 0, byRock: 0, first: 0 };
  let n = 0;
  while (!s.over && n++ < 60 * 200) {
    SIM.step(s, player(s));
    for (const e of s.events) { if (e.type === 'wreck') { stats[e.by === 'boulder' || e.by === 'wall' ? 'byBall' : e.by === 'wreck' || e.by === 'pileup' ? 'byWreck' : e.by === 'rock' ? 'byRock' : 'byBlast']++; if (!stats.first) stats.first = +s.t.toFixed(1); } if (e.type === 'boom') stats.booms++; if (e.type === 'out') stats.out++; }
  }
  return Object.assign(stats, { score: s.score, wrecked: s.wrecked, total: s.total, fines: s.fines, t: Math.round(s.t), combo: s.best });
}
module.exports = { SIM, hunter, play };

if (require.main === module) {
  for (const map of SIM.ORDER) {
    const nothing = play(map, () => ({})), keys = [-3, -1.5, 0, 1.5, 3];
    const all = [], dry = [];
    for (const x of keys) for (const t of [0.5, 3, 6, 10, 14]) { const r = play(map, hunter({ x, t, light: true, wait: 30, lean: true, hop: true })); r.x = x; r.at = t; all.push(r); dry.push(play(map, hunter({ x, t }))); }
    all.sort((a, b) => a.score - b.score); dry.sort((a, b) => a.score - b.score);
    console.log(map, '\n  holding nothing', nothing.wrecked + '/' + nothing.total, 'out', nothing.out,
      '\n  never lit: median', dry[12].score, dry[12].wrecked, 'best', dry[24].wrecked,
      '\n  good: worst', all[0].wrecked, 'median', all[12].score, all[12].wrecked, 'booms', all[12].booms, '\n  best', JSON.stringify(all[24]));
    // How hard the chute is: boulders lost, and runs that never got through, the slower the player is
    for (const late of [0, 6, 10, 14, 18]) {
      const runs = keys.map(x => play(map, hunter({ x, t: 3, late, light: true, wait: 30, hop: true })));
      console.log('  ' + Math.round(late / 60 * 1000) + ' ms slow: lost', runs.map(r => r.out).join(' '), ' wrecked', runs.map(r => r.wrecked).join(' '));
    }
  }
}
