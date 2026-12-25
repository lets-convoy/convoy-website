// Scripted cooks play whole evenings with the rules alone: node games/camp-kitchen/tests/bots.js
// Good and average cooks should finish, and careless ones shouldn't.
global.window = {}; require('../sim.js');
const { Sim, STEP, SPOTS, FOODS, STRIKES } = window.KITCHEN_SIM;
const BOTS = {
  // delay: seconds between actions. slip: how often it dithers. The rest are things it knows how to do.
  sharp: { delay: 0.45, slip: 0, ahead: 1, move: 1, wood: 1, tarp: 1, shoo: 1 },
  average: { delay: 1.1, slip: 0.2, ahead: 0, move: 0, wood: 1, tarp: 1, shoo: 1 },
  slow: { delay: 2, slip: 0.3, ahead: 0, move: 0, wood: 1, tarp: 1, shoo: 1 },
  'no tarp': { delay: 1.1, slip: 0.2, wood: 1, shoo: 1 },
  'no wood': { delay: 1.1, slip: 0.2, tarp: 1, shoo: 1 },
  'no shoo': { delay: 1.1, slip: 0.2, wood: 1, tarp: 1 },
  'tarp always up': { delay: 1.1, slip: 0.2, wood: 1, shoo: 1, always: 1 },
  'random food': { delay: 0.6, slip: 0, wood: 1, tarp: 1, shoo: 1, guess: 1 },
  'does nothing': null
};
function act(s, b, rnd) {
  if (b.shoo && s.raccoon && s.raccoon.state === 'creeping' && s.shoo()) return;
  for (let i = 0; i < SPOTS; i++) { const g = s.grill[i]; if (g && (s.stage(g) === 'burnt' || (s.stage(g) !== 'raw' && s.wants(g.food) >= 0))) { s.take(i); return; } }
  if (b.always) { if (!s.tarp && s.mending <= 0) { s.cover(); return; } } else if (b.tarp && s.tarp !== s.rain > 0 && s.mending <= 0) { s.cover(); return; }
  if (b.wood && s.fire + s.burning < 50 && s.logs) { s.stoke(); return; }
  if (b.guess) { const m = s.menu(); if (s.grill.includes(null)) s.put(m[Math.floor(rnd() * m.length)]); else if (rnd() < 0.1) s.trash(Math.floor(rnd() * 4)); return; }
  const need = [], have = s.grill.filter(Boolean).map(g => g.food);
  if (s.convoy && s.convoy.state !== 'leaving') s.convoy.trucks.forEach(t => t.forEach(o => { if (!o.done) need.push(o.food); }));
  else if (b.ahead && s.next()) s.next().orders.forEach(t => t.forEach(f => { if (s.menu().includes(f)) need.push(f); }));
  have.forEach(f => { const i = need.indexOf(f); if (i >= 0) need.splice(i, 1); });
  need.sort((a, c) => FOODS[c].cook - FOODS[a].cook);
  if (need.length && s.grill.includes(null)) { s.put(need[0]); return; }
  if (b.move) { // Swap the least cooked food onto the hottest spot
    const order = [0, 1, 2, 3].sort((a, c) => s.heat(c) - s.heat(a)), left = i => s.grill[i] ? (1 - s.grill[i].done) * FOODS[s.grill[i].food].cook : -9;
    for (const i of order) for (const j of order) if (s.heat(i) > s.heat(j) + 0.25 && left(j) > left(i) + 2.5) { s.move(j, i); return; }
  }
}
const out = {};
for (const name in BOTS) {
  const b = BOTS[name], runs = +process.argv[2] || 200; let won = 0, score = 0, hungry = 0, time = 0, by = Array(8).fill(0), spare = Array(8).fill(0), best = 0;
  for (let n = 0; n < runs; n++) {
    const s = new Sim(n * 7919 + 13); let seed = n * 31 + 7, wait = 0; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
    while (s.state === 'playing' && s.time < 900) {
      s.step(); s.events.forEach(e => { if (e.type === 'left') { if (!e.happy) by[s.index]++; spare[s.index] += s.convoy.patience / runs; } }); s.events = [];
      if (b && (wait -= STEP) <= 0) { wait = b.delay * (0.7 + rnd() * 0.6); if (rnd() >= b.slip) act(s, b, rnd); }
    }
    if (s.state === 'playing') throw Error('never ends');
    won += s.state === 'won'; score += s.score; best = Math.max(best, s.score); hungry += s.hungry; time += s.time;
  }
  const pct = won / runs * 100;
  console.log(name.padEnd(15), (pct.toFixed(0) + '%').padStart(5), 'score', (score / runs).toFixed(0).padStart(5), 'best', String(best).padStart(5), 'hungry', (hungry / runs).toFixed(2), 'min', (time / runs / 60).toFixed(1), 'left hungry', by.join(' '), '| spare', spare.map(x => x.toFixed(0)).join(' '));
  out[name] = { pct, score: score / runs };
}
const lazy = ['no tarp', 'no wood', 'no shoo', 'tarp always up', 'random food', 'does nothing'].filter(n => out[n].score > out.average.score - 100);
const bad = lazy.map(n => n + ' scores too well');
if (out.sharp.pct < 98) bad.push('a sharp cook should finish');
if (out.average.pct < 80) bad.push('an average cook should usually finish');
if (out['no wood'].pct + out['does nothing'].pct) bad.push('ignoring the fire should lose');
console.log(bad.length ? 'FAILED: ' + bad.join(', ') : 'OK');
process.exit(bad.length ? 1 : 0);
