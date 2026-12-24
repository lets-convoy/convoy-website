// Drives every road with scripted drivers and prints what happened. Run: node games/switchback/tests/drive.js
require('../sim.js');
const { ROADS, Sim, Driver, build, STEP } = globalThis.SWITCHBACK_SIM;
function run(road, options) {
  const s = new Sim(road, { wait: 0 }), d = new Driver(options), lost = [];
  let steps = 0;
  while (!s.over && steps++ < 60 * 200) { d.drive(s); s.step(1 / 60); s.events.splice(0).forEach(e => { if (e.type === 'lost') lost.push(e.kind + ':' + e.why); }); }
  return { how: s.over || 'stuck', time: s.clock.toFixed(1), marks: s.marks.join(''), lost: lost.join(' ') };
}
module.exports = { run };
if (require.main === module) ROADS.forEach(r => {
  build(r);
  // The narrowest gap between two parts of the road that aren't next to each other.
  let gap = 1e9; const P = r.points;
  for (let i = 0; i < P.length; i += 3) for (let j = i + 70; j < P.length; j += 3) gap = Math.min(gap, Math.hypot(P[i].x - P[j].x, P[i].y - P[j].y));
  console.log('\n' + r.name, 'length', P.length * STEP, 'gap between legs', Math.round(gap - 2 * r.wide), 'hairpins', r.bends.length);
  for (const [name, o] of Object.entries({
    'wide, easy': { tight: -10, pace: 0.8 }, 'wide, quick': { tight: -8, pace: 0.97 }, 'middle': { tight: 0, pace: 0.95 }, 'middle, never brakes to save': { tight: 0, pace: 0.95, save: false },
    'a bit tight': { tight: 6, pace: 0.97 }, 'tight': { tight: 14, pace: 0.97 }, 'tight, no saving': { tight: 14, pace: 0.97, save: false }, 'very tight': { tight: 20, pace: 0.97 } })) {
    const x = run(r, o); console.log(' ', name.padEnd(30), x.how.padEnd(6), x.time.padStart(6), x.marks.padEnd(8), x.lost);
  }
});
