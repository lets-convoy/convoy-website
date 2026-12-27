// Scripted players for Rockfall, in plain Node: `node bot.js`. They choose where the boulder starts, when to let go,
// and whether to light it. A good one should do several times better than one that holds nothing and never lights up.
global.window = global;
require('../land.js'); require('../sim.js');
const SIM = global.ROCKFALL;

// o: x (from the middle of the crossing), t (when to let go), light (whether to), wait (how long it dithers once it can)
function hunter(o) {
  let ready = 0;
  return function (s) {
    const b = s.ball, input = { steer: 0 };
    if (s.phase === 'aim') { input.steer = Math.max(-1, Math.min(1, (s.g.x + o.x - b.x) / 4)); input.go = s.t >= o.t; return input; }
    // On the way in, and in the air, lean toward the thick of it
    const to = s.leap || { x: s.g.x, z: s.g.z };
    if (o.lean && (s.leap || b.z > s.g.z + 30)) input.steer = Math.max(-1, Math.min(1, (s.g.x - (s.leap ? s.leap.x : b.x)) / 12));
    const may = SIM.can(s); if (may === "ignite" && o.light) { if (++ready > o.wait) { input.boom = true; ready = 0; } } else if (may === "hop" && o.hop) input.boom = true;
    return input;
  };
}
function play(map, player) {
  const s = SIM.create(map), stats = { booms: 0, byBall: 0, byWreck: 0, byBlast: 0, byRock: 0, first: 0 };
  let n = 0;
  while (!s.over && n++ < 60 * 200) {
    SIM.step(s, player(s));
    for (const e of s.events) { if (e.type === 'wreck') { stats[e.by === 'boulder' || e.by === 'wall' ? 'byBall' : e.by === 'wreck' || e.by === 'pileup' ? 'byWreck' : e.by === 'rock' ? 'byRock' : 'byBlast']++; if (!stats.first) stats.first = +s.t.toFixed(1); } if (e.type === 'boom') stats.booms++; }
  }
  return Object.assign(stats, { score: s.score, wrecked: s.wrecked, total: s.total, fines: s.fines, t: Math.round(s.t), combo: s.best });
}
module.exports = { SIM, hunter, play };

if (require.main === module) {
  for (const map of SIM.ORDER) {
    const nothing = play(map, () => ({})), aside = play(map, hunter({ x: 90, t: 0.5 }));
    const all = [], dry = [];
    for (const x of [-50, -25, 0, 25, 50]) for (const t of [0.5, 3, 6, 10, 14]) { const r = play(map, hunter({ x, t, light: true, wait: 30, lean: true, hop: true })); r.x = x; r.at = t; all.push(r); dry.push(play(map, hunter({ x, t }))); }
    all.sort((a, b) => a.score - b.score); dry.sort((a, b) => a.score - b.score);
    const slow = [-25, 0, 25].map(x => play(map, hunter({ x, t: 8, light: true, wait: 180 })));
    console.log(map, '\n  nothing', nothing.score, nothing.wrecked + '/' + nothing.total, ' aside', aside.wrecked,
      '\n  never lit: median', dry[12].score, dry[12].wrecked, 'best', dry[24].wrecked, '\n  slow', slow.map(r => r.wrecked + ' x' + r.booms),
      '\n  good: worst', all[0].wrecked, 'median', all[12].score, all[12].wrecked, 'booms', all[12].booms, '\n  best', JSON.stringify(all[24]));
  }
}
