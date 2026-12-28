// Scripted players for Rockfall, in plain Node: `node bot.js`. They keep the boulder in the chute, gather what they can,
// aim for the jumps, and choose when to slam down. A good one should do several times better than one that does nothing.
global.window = global;
require('../land.js'); require('../sim.js');
const SIM = global.ROCKFALL;

// Keys, so it's all or nothing. late: frames before it acts on what it sees. gather: whether it goes after the perched boulders
// slam: the share of the best crowd within reach it waits for. aim: whether it leans toward them in the air
function hunter(o) {
  const late = o.late || 0, held = [];
  let ready = 0;
  const lean = want => want > 1.5 ? 1 : want < -1.5 ? -1 : 0;
  const crowd = (s, x, z) => s.cars.filter(c => c.state === 'drive' && Math.hypot(c.x - x, c.z - z) < SIM.DROP.reach).length;
  return function (s) {
    const b = s.ball, map = SIM.MAPS[s.map], input = { steer: 0 };
    if (s.phase === 'aim') { held.length = 0; input.go = s.t >= (o.t === undefined ? 0.5 : o.t); return input; }
    const may = SIM.can(s);
    let steer = 0;
    if (b.ledge) {
      let next = null;
      if (o.gather !== false) for (const p of s.props) if (p.state === 'perch' && p.z < b.z + 2 && (!next || p.z > next.z)) next = p;
      const z = next && b.z - next.z < 30 ? next.z : b.z - 14, room = map.chute.half - 3, mid = SIM.chute(s.map, z);
      const there = next && b.z - next.z < 30 ? Math.max(mid - room, Math.min(mid + room, next.x)) : mid;
      const want = (there - b.x) / Math.max(0.25, (b.z - z) / Math.max(10, -b.vz));
      steer = lean(want - b.vx);
    } else if (s.leap) {
      if (o.aim !== false) {
        // The thickest of them that's still ahead
        let best = 0, x = 0;
        for (const c of s.cars) if (c.state === 'drive' && c.z < b.z - 4 && c.z > s.leap.z - 10) { const n = crowd(s, c.x, c.z); if (n > best) { best = n; x = c.x; } }
        if (best) steer = lean((x - b.x) / 1.2 - b.vx);
      }
      if (may === 'slam' && o.slam !== undefined) {
        const at = SIM.slamSpot(s), now = crowd(s, at.x, at.z);
        let ahead = 0; // what's still to come along the way it's going
        for (let d = 8; d < b.z - s.leap.z; d += 8) ahead = Math.max(ahead, crowd(s, at.x + b.vx * d / 40, at.z - d));
        if (now >= 3 && now >= ahead * o.slam) input.boom = true;
      }
    } else {
      const j = map.jumps.find(j => j.w && j.z < b.z - 2);
      const last = SIM.routes(s.map).slice(-1)[0].pts[12][0]; // the big camp at the bottom
      const x = j && o.jumps !== false ? j.x : b.z < -260 ? last + 12 : 0;
      steer = lean((x - b.x) - b.vx * 0.6);
    }
    held.push(steer); input.steer = held.length > late ? held.shift() : 0;
    if (may === 'ignite' && o.light) { if (++ready > o.wait) { input.boom = true; ready = 0; } }
    return input;
  };
}
function play(map, player) {
  const s = SIM.create(map), stats = { with: 0, why: '', zones: [0, 0, 0, 0] };
  let n = 0;
  while (!s.over && n++ < 60 * 200) {
    SIM.step(s, player(s));
    for (const e of s.events) { if (e.type === 'wreck') stats.zones[e.z > 0 ? 0 : e.z > -150 ? 1 : e.z > -285 ? 2 : 3]++; if (e.type === 'drop') { stats.with = e.with; stats.why = e.why; } }
  }
  return Object.assign(stats, { score: s.score, wrecked: s.wrecked, total: s.total, fines: s.fines, t: Math.round(s.t), jumps: s.jumps, slams: s.slams, booms: s.booms });
}
module.exports = { SIM, hunter, play };

if (require.main === module) {
  const show = r => r.wrecked + ' $' + Math.round(r.score / 1000) + 'k z' + r.zones.join('/') + ' j' + r.jumps + ' s' + r.slams + ' b' + r.booms + ' r' + r.with + ' t' + r.t + (r.why === 'edge' ? ' EDGE' : '');
  for (const map of SIM.ORDER) {
    console.log(map, SIM.create(map).total);
    console.log('  nothing:    ', show(play(map, () => ({}))));
    console.log('  no slam:    ', show(play(map, hunter({ light: true, wait: 20 }))));
    for (const slam of [0.4, 0.8, 1]) console.log('  slam at ' + slam + ':', [0.5, 2].map(t => show(play(map, hunter({ slam, t, light: true, wait: 20 })))).join(' | '));
    console.log('  no ignite:  ', show(play(map, hunter({ slam: 0.8 }))));
    console.log('  200 ms slow:', show(play(map, hunter({ slam: 0.8, late: 12, light: true, wait: 30 }))));
  }
}
