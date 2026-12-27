// Scripted players for Rockfall, in plain Node: `node bot.js`. A good one looks ahead for the nearest side by sides,
// a careless one holds nothing, or one button.
global.window = global;
require('../land.js'); require('../sim.js');
const SIM = global.ROCKFALL;

// Steer for where the closest one ahead will be when the boulder gets there
function hunter(o) {
  let aimAt = null, wait = 0, held = 0;
  return function (s) {
    const b = s.ball, input = { steer: 0 };
    if (s.phase === 'aim') { input.steer = Math.max(-1, Math.min(1, (o.x - b.x) / 8)); input.go = s.t >= o.t; return input; }
    if (wait-- <= 0) { // How often it looks again: slow reactions for a worse player
      wait = o.react; const sp = Math.max(6, Math.hypot(b.vx, b.vz)), heading = b.resting ? b.aim : Math.atan2(b.vx, -b.vz);
      let best = null, score = 1e9;
      for (const c of s.cars) {
        if (c.state !== 'drive' && !(c.state === 'wait' && c.start - s.t < 12)) continue;
        const eta = Math.hypot(c.x - b.x, c.z - b.z) / sp, d = (s.t + eta + 10 - c.start) * c.speed; if (d < 0 || d > c.line.len) continue;
        const i = c.line.at.findIndex(a => a > d), p = c.line.pts[Math.max(0, i - 1)], dx = p[0] - b.x, dz = p[1] - b.z, far = Math.hypot(dx, dz);
        let turn = Math.atan2(dx, -dz) - heading; turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        const cost = far * (b.resting ? 1 : 1 + Math.abs(turn) * 2.5); if (cost < score) { score = cost; best = turn; }
      }
      aimAt = best;
    }
    if (aimAt != null) input.steer = Math.max(-1, Math.min(1, aimAt * 3));
    if (s.meter >= s.need && o.boom) { held++; const near = s.cars.filter(c => c.state === 'drive' && Math.hypot(c.x - b.x, c.z - b.z) < 22).length; if (b.resting || near >= o.boom || held > 60 * 8) { input.boom = true; held = 0; if (b.resting) input.steer = 0; } }
    return input;
  };
}
function play(map, player) {
  const s = SIM.create(map), stats = { booms: 0, byBall: 0, byWreck: 0, byBoom: 0, stops: [], first: 0 };
  let n = 0;
  while (!s.over && n++ < 60 * 200) {
    SIM.step(s, player(s));
    for (const e of s.events) { if (e.type === 'wreck') { stats[e.by === 'boulder' || e.by === 'wall' ? 'byBall' : e.by === 'boom' ? 'byBoom' : 'byWreck']++; if (!stats.first) stats.first = +s.t.toFixed(1); } if (e.type === 'stop') stats.stops.push(Math.round(s.t)); if (e.type === 'boom') stats.booms++; }
  }
  return Object.assign(stats, { score: s.score, wrecked: s.wrecked, total: s.total, fines: s.fines, t: Math.round(s.t), combo: s.best });
}
module.exports = { SIM, hunter, play };

if (require.main === module) {
  for (const map of SIM.ORDER) {
    const nothing = play(map, () => ({})), held = play(map, () => ({ steer: 1, boom: true }));
    let best = null; const all = [];
    for (const x of [-180, -90, 0, 90, 180]) for (const t of [0.5, 4, 8, 12]) { const r = play(map, hunter({ x, t, react: 6, boom: 2 })); r.x = x; r.at = t; all.push(r); if (!best || r.score > best.score) best = r; }
    all.sort((a, b) => a.score - b.score); const slow = []; for (const x of [-90, 0, 90]) slow.push(play(map, hunter({ x, t: 3, react: 45, boom: 1 })));
    console.log(map, '\n  nothing', nothing.score, nothing.wrecked + '/' + nothing.total, 'stops', nothing.stops, 't', nothing.t, '\n  held', held.score, held.wrecked, '\n  slow', slow.map(r => r.wrecked), '\n  good median', all[10].score, all[10].wrecked, 'booms', all[10].booms, '\n  best', JSON.stringify(best));
  }
}
