// Finds when each stream should set off so that the traffic weaves through itself: `node tools/starts.js`.
// Side by sides still driving don't collide, so two in the same place would pass through each other. Paste what it prints into STARTS in sim.js.
global.window = global;
require('../land.js'); require('../sim.js');
const SIM = global.ROCKFALL, NEAR = 3.6, STEP = 0.2;

for (const id of SIM.ORDER) {
  const packs = SIM.MAPS[id].packs, lines = SIM.routes(id);
  // Where each pack's side by sides are at every moment, for a given start
  const places = (n, start) => {
    const p = packs[n], line = lines[n], out = [];
    for (let t = 0; t < 70; t += STEP) {
      const now = [];
      for (let k = 0; k < p[2]; k++) {
        const d = (t + SIM.HEAD - start - k * p[4]) * p[3]; if (d < 0 || d >= line.len) continue;
        let i = 1; while (line.at[i] < d) i++;
        const a = line.pts[i - 1], b = line.pts[i], f = (d - line.at[i - 1]) / (line.at[i] - line.at[i - 1] || 1);
        now.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
      }
      out.push(now);
    }
    return out;
  };
  const clash = (a, b) => { let n = 0; for (let t = 0; t < a.length; t++) for (const p of a[t]) for (const q of b[t]) if (Math.abs(p[0] - q[0]) < NEAR && Math.hypot(p[0] - q[0], p[1] - q[1]) < NEAR) n++; return n; };
  const starts = packs.map(() => 0), now = starts.map((v, n) => places(n, v));
  const total = () => { let n = 0; for (let i = 0; i < packs.length; i++) for (let j = 0; j < i; j++) n += clash(now[i], now[j]); return n; };
  const before = total();
  for (let round = 0; round < 6; round++) for (let n = 0; n < packs.length; n++) {
    let best = null;
    for (let v = 0; v < Math.min(6, packs[n][4] * (packs[n][0] === 'ring' ? 4 : 1)); v += 0.1) {
      const tried = places(n, v); let cost = 0; for (let m = 0; m < packs.length; m++) if (m !== n) cost += clash(tried, now[m]);
      if (!best || cost < best.cost) best = { cost, v, tried };
    }
    starts[n] = Math.round(best.v * 10) / 10; now[n] = best.tried;
  }
  console.log(`    ${id}: [${starts.join(', ')}],  // moments too close: ${before} before, ${total()} after`);
}
