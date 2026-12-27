// Scripted players for Rockfall, in plain Node: `node bot.js`. They choose where the boulder starts, when to let go,
// and whether to light it. A good one should do several times better than one that holds nothing and never lights up.
global.window = global;
require('../land.js'); require('../sim.js');
const SIM = global.ROCKFALL;

// Keys, so it's all or nothing. late: frames before it acts on what it sees. gather: whether it goes after the perched boulders
function pilot(o) {
  const late = o.late || 0, held = [];
  return function (s) {
    const b = s.ball, g = s.g, wait = late / 60, x = b.x + b.vx * wait, z = b.z + b.vz * wait;
    let next = null;
    if (o.gather !== false) for (const p of s.props) if (p.state === 'perch' && p.x > x - 2 && (!next || p.x < next.x)) next = p;
    const tx = next && next.x - x < 40 ? next.x : x + 12;
    const mid = g.z + SIM.shelf(s.map, tx - g.x), room = SIM.MAPS[s.map].ledge.half - 3;
    const there = next && next.x - x < 40 ? Math.max(mid - room, Math.min(mid + room, next.z)) : mid;
    const want = (there - z) / Math.max(0.25, (tx - x) / Math.max(10, b.vx));
    held.push(want - b.vz > 2 ? 1 : want - b.vz < -2 ? -1 : 0);
    return held.length > late ? held.shift() : 0;
  };
}
// o: drop (meters across from the crossing where it goes over), light (whether to ignite), wait (how long it dithers once it can)
function hunter(o) {
  let ready = 0, drive = pilot(o);
  return function (s) {
    const b = s.ball, input = { steer: 0 };
    if (s.phase === 'aim') { drive = pilot(o); input.go = s.t >= (o.t === undefined ? 0.5 : o.t); return input; }
    if (b.ledge) { input.steer = drive(s); if (b.x - s.g.x >= (o.drop === undefined ? -60 : o.drop) && SIM.can(s) === 'drop') input.boom = true; return input; }
    // In the air, lean toward the thick of it
    if (o.lean && s.leap) input.steer = Math.max(-1, Math.min(1, (s.g.x - s.leap.x) / 12));
    const may = SIM.can(s); if (may === 'ignite' && o.light) { if (++ready > o.wait) { input.boom = true; ready = 0; } } else if (may === 'hop' && o.hop) input.boom = true;
    return input;
  };
}
function play(map, player) {
  const s = SIM.create(map), stats = { with: 0, why: '', booms: 0, byBall: 0, byWreck: 0, byBlast: 0, byRock: 0, first: 0 };
  let n = 0;
  while (!s.over && n++ < 60 * 200) {
    SIM.step(s, player(s));
    for (const e of s.events) { if (e.type === 'wreck') { stats[e.by === 'boulder' || e.by === 'wall' ? 'byBall' : e.by === 'wreck' || e.by === 'pileup' ? 'byWreck' : e.by === 'rock' ? 'byRock' : 'byBlast']++; if (!stats.first) stats.first = +s.t.toFixed(1); } if (e.type === 'boom') stats.booms++; if (e.type === 'drop') { stats.with = e.with; stats.why = e.why; } }
  }
  return Object.assign(stats, { score: s.score, wrecked: s.wrecked, total: s.total, fines: s.fines, t: Math.round(s.t), combo: s.best });
}
module.exports = { SIM, hunter, play };

if (require.main === module) {
  for (const map of SIM.ORDER) {
    const nothing = play(map, () => ({}));
    console.log(map, '\n  holding nothing', nothing.wrecked + '/' + nothing.total, nothing.why, 'with', nothing.with);
    // Where along the cliff to go over is the choice, so it had better matter
    for (const drop of [-200, -150, -110, -80, -60, -40, -10, 30, 90]) {
      const runs = [0.5, 3, 6].map(t => play(map, hunter({ drop, t, light: true, wait: 30, lean: true, hop: true })));
      console.log('  drop at ' + drop + ': wrecked', runs.map(r => r.wrecked).join(' '), ' with', runs.map(r => r.with).join(' '), ' $', runs.map(r => r.score).join(' '), 't', runs[0].t);
    }
    console.log('  gathering none, drop at -60:', [0.5, 3, 6].map(t => play(map, hunter({ gather: false, t, light: true, wait: 30 })).wrecked).join(' '));
    console.log('  200 ms slow:', [0.5, 3, 6].map(t => { const r = play(map, hunter({ late: 12, t, light: true, wait: 30 })); return r.wrecked + ' with ' + r.with + ' ' + r.why; }).join(', '));
  }
}
