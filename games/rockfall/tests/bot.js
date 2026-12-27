// Scripted players for Rockfall, in plain Node: `node bot.js`. They drive the truck down the trail, choose where to
// crash and whether to ignite. Holding nothing should go over the edge, and where you crash should change the score a lot.
global.window = global;
require('../sim.js');
const SIM = global.ROCKFALL;

// Keys, so it's all or nothing. late: frames before it acts on what it sees. weave: how far ahead it dodges traffic, in meters
// until: keep clear of traffic down to this z, then drive into the thick of it
function pilot(o) {
  const late = o.late || 0, held = [], until = o.until === undefined ? 90 : o.until, weave = o.weave === undefined ? 34 : o.weave;
  return function (s) {
    const p = s.ball, g = s.g, wait = late / 60, x = p.x + p.vx * wait, z = p.z - p.speed * wait;
    let want = SIM.middle(g, z - p.speed * 0.3) + g.half / 2;
    const blocked = lane => s.cars.some(c => c.state !== 'gone' && c.state !== 'fallen' && z - c.z > -4 && z - c.z < weave && Math.abs(c.x + c.vx * (z - c.z) / Math.max(10, p.speed) - lane) < (c.kind === 'bus' ? 6 : 3.6) + Math.abs(Math.sin(c.h)) * 2);
    if (z > until) {
      const mid = SIM.middle(g, z - p.speed * 0.3);
      for (const off of [g.half / 2, -g.half / 2, 0, g.half - 2.5, 2.5 - g.half]) if (!blocked(mid + off)) { want = mid + off; break; }
    } else {
      let best = null;
      for (const c of s.cars) if (c.state === 'drive' && z - c.z > 0 && z - c.z < 45 && Math.abs(c.x - x) < (z - c.z) * 0.5 + 3 && (!best || c.z > best.z)) best = c;
      if (best) want = best.x + best.vx * (z - best.z) / p.speed;
    }
    const need = (want - x) * 4;
    held.push(need - p.vx > 4 ? 1 : need - p.vx < -4 ? -1 : need > 4 ? 1 : need < -4 ? -1 : 0);
    return held.length > late ? held.shift() : 0;
  };
}
function hunter(o) {
  let ready = 0, drive = pilot(o);
  return function (s) {
    const input = { steer: 0 };
    if (s.phase === 'aim') { drive = pilot(o); input.go = s.t >= (o.t === undefined ? 0.5 : o.t); return input; }
    if (!s.ball.crashed) input.steer = drive(s);
    if (SIM.can(s) === 'ignite' && o.light) { if (++ready > o.wait) { input.boom = true; ready = 0; } }
    return input;
  };
}
function play(map, player) {
  const s = SIM.create(map), stats = { booms: 0, out: 0, clips: 0, crashZ: null };
  let n = 0;
  while (!s.over && n++ < 60 * 200) {
    SIM.step(s, player(s));
    for (const e of s.events) { if (e.type === 'boom') stats.booms++; if (e.type === 'out') stats.out++; if (e.type === 'clip') stats.clips++; if (e.type === 'crash') stats.crashZ = Math.round(e.z); }
  }
  return Object.assign(stats, { score: s.score, wrecked: s.wrecked, total: s.total, t: Math.round(s.t), over: s.over });
}
module.exports = { SIM, pilot, hunter, play };

if (require.main === module) {
  for (const map of SIM.ORDER) {
    const show = r => r.wrecked + '/' + r.total + ' $' + Math.round(r.score / 1000) + 'k crash ' + r.crashZ + ' clips ' + r.clips + ' out ' + r.out + ' boom ' + r.booms + ' t' + r.t + (r.over ? '' : ' NOT OVER');
    console.log(map, '\n  holding nothing:', show(play(map, () => ({}))));
    // Where you crash is the choice: the junctions are at z = 60, -110 and -280
    for (const until of [400, 90, -80, -250, -400]) console.log('  dodge down to ' + until + ':', show(play(map, hunter({ until, light: true, wait: 20 }))));
    console.log('  no ignite:', show(play(map, hunter({ until: -80 }))));
    for (const late of [8, 14]) console.log('  ' + Math.round(late / .06) + ' ms slow:', show(play(map, hunter({ late, until: -80, light: true, wait: 20 }))));
  }
}
