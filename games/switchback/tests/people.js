// Drives like people do: keys that are only on or off, seen and pressed a little late. Run: node games/switchback/tests/people.js
require('../sim.js');
const { ROADS, Sim, Driver } = globalThis.SWITCHBACK_SIM;
let seed = 1; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
function person(road, o) {
  const s = new Sim(road, { wait: 0 }), d = new Driver(o), queue = [], keys = { input: 0, brake: false }; let steps = 0, held = 0; const lost = [];
  while (!s.over && steps++ < 60 * 240) {
    if (o.mash) { if (steps % 12 === 0) { keys.input = Math.floor(random() * 3) - 1; keys.brake = random() < 0.3; } }
    else {
      d.o.tight = o.tight + (o.wander || 0) * Math.sin(s.clock * 1.3 + steps * 0.002);
      d.drive(s); queue.push([s.input, s.brake]);
      if (queue.length > o.late * 60) { const [i, b] = queue.shift(); if (--held <= 0) { const w = Math.abs(i) < 0.33 ? 0 : Math.sign(i); if (w !== keys.input) { keys.input = w; held = 5; } } keys.brake = o.nobrake ? false : b; }
    }
    s.input = keys.input; s.brake = keys.brake; s.step(1 / 60);
    s.events.splice(0).forEach(e => { if (e.type === 'lost') lost.push(e.kind + ':' + e.why); });
  }
  return [s.over || 'STUCK', s.clock.toFixed(1), s.marks.join(''), lost.join(' ')];
}
ROADS.forEach(r => {
  console.log('\n' + r.name);
  for (const [n, o] of Object.entries({
    'good, 0.12 s late': { tight: -6, pace: 0.93, late: 0.12 }, 'ok, 0.2 s late': { tight: -4, pace: 0.85, late: 0.2, wander: 6 }, 'cuts in, 0.2 s late': { tight: 9, pace: 0.88, late: 0.2, wander: 5 },
    'cuts in, never saves': { tight: 9, pace: 0.88, late: 0.2, wander: 5, save: false }, 'never brakes': { tight: -4, late: 0.15, nobrake: true }, 'mashes keys': { mash: true } })) console.log('  ' + n.padEnd(24), person(r, o).join('  '));
});
