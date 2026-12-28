// Scripted cooks play whole evenings with the rules alone: node games/camp-kitchen/tests/bots.js [evenings]
// Shows whether it's hard enough, whether more cooks still have enough to do, and that careless cooking doesn't pay.
global.window = {}; require('../sim.js'); require('../bot.js');
const { Sim, STEP, EVENING } = window.KITCHEN_SIM, BOT = window.KITCHEN_BOT, runs = +process.argv[2] || 60;
// think: seconds before each decision
const SKILLS = {
  perfect: { think: 0.05 }, sharp: { think: 0.35 }, average: { think: 0.8, ahead: false }, slow: { think: 1.5, ahead: false },
  'ignores timers': { think: 0.35, order: false }, 'spams the grill': { think: 0.1, raw: true }, 'no shoo': { think: 0.35, shoo: false }, 'no wood': { think: 0.35, wood: false },
  'no washing': { think: 0.35, wash: false }, 'no flipping': { think: 0.35, flip: false }
};
function play(crew, map, skill, seed) {
  const s = new Sim(seed, { cooks: crew, map }), wait = Array(crew).fill(0); let r = seed * 31 + 7, idle = 0; const rnd = () => (r = (r * 1664525 + 1013904223) >>> 0) / 4294967296, lost = Array(EVENING.length).fill(0); let stole = 0, spat = 0, end = s.time;
  while (s.state === 'playing') {
    s.next(); s.step(); if (s.time > 1500) throw Error('never ends');
    s.events.splice(0).forEach(e => { if (e.type === 'hungry') lost[s.slots[e.slot].truck.convoy]++; stole += e.type === 'stolen'; spat += e.type === 'spat'; });
    for (let n = 0; n < crew; n++) if (!s.cooks[n].plan.length) { if ((wait[n] -= STEP) <= 0) { const t = BOT.next(s, n, skill); if (t) { s.send(n, t); wait[n] = skill.think * (0.6 + rnd() * 0.8); } else idle += STEP; } }
  }
  return { high: s.convoy >= window.KITCHEN_SIM.FRESH, won: s.state === 'won', score: s.score, hungry: s.hungry, time: s.time, idle: idle / crew / s.time, lost, stole, spat };
}
function row(crew, map, name) {
  const all = []; for (let i = 0; i < runs; i++) all.push(play(crew, map, SKILLS[name], i * 7919 + 13));
  const avg = f => all.reduce((a, b) => a + f(b), 0) / runs, o = { won: avg(a => a.won) * 100, score: avg(a => a.score), hungry: avg(a => a.hungry), idle: avg(a => a.idle) * 100, high: avg(a => a.high) * 100 };
  console.log(String(crew), map, name.padEnd(16), (o.won.toFixed(0) + '%').padStart(5), 'score', o.score.toFixed(0).padStart(5), 'hungry', o.hungry.toFixed(1), 'min', (avg(a => a.time) / 60).toFixed(1), 'idle', o.idle.toFixed(0) + '%', '| hungry by convoy', EVENING.map((_, i) => avg(a => a.lost[i]).toFixed(1)).join(' '), '| stolen', avg(a => a.stole).toFixed(1), 'raw', avg(a => a.spat).toFixed(1));
  return o;
}
const out = {}; for (const n in SKILLS) out[n] = row(1, 'tall', n);
for (const n of ['sharp', 'average']) { row(1, 'wide', n); for (const c of [2, 3, 4]) out[n + c] = row(c, 'tall', n); }
const bad = [];
if (out.perfect.won < 95) bad.push('a perfect cook should finish');
if (out.sharp.won < 80) bad.push('a sharp cook should usually finish');
if (out.average.won > 75 || out.average.won < 15) bad.push('an average cook alone should finish some evenings');
for (const n of ['ignores timers', 'spams the grill', 'no wood', 'no washing', 'no shoo', 'no flipping']) if (out[n].hungry < out.sharp.hungry + 0.8) bad.push(n + ' does too well');
for (const c of [2, 3, 4]) { if (out['average' + c].won > 97) bad.push(c + ' average cooks have it too easy'); if (out['sharp' + c].won < 80) bad.push(c + ' sharp cooks should usually finish'); }
if (out.sharp.high < 95 || out.average.high < 60) bad.push('most cooks should get to see the high country');
console.log(bad.length ? 'FAILED: ' + bad.join('; ') : 'OK'); process.exit(bad.length ? 1 : 0);
