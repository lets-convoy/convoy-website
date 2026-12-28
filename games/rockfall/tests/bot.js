// Scripted players for Rockfall, in plain Node: `node bot.js`. The good one drives the plan the timetable was drawn up for,
// so it should hit every group. Ones that do nothing, hold one speed or react slowly should miss some.
global.window = global;
require('../land.js'); require('../sim.js');
const SIM = global.ROCKFALL;

// late: frames before its presses count. pace: a speed to hold, in place of the plan's. slam: false to never slam
function hunter(o) {
  o = o || {};
  const held = [];
  return function (s) {
    if (s.phase === 'aim') { held.length = 0; return { go: s.t >= (o.t || 0) }; }
    const input = SIM.follow(s);
    // It comes down hard on the group it's flying at
    if (o.slam !== false && SIM.can(s)) { const to = SIM.slamSpot(s); if (s.groups.some(g => g.cars.some(c => c.state === 'drive' && Math.hypot(c.x - to.x, c.z - to.z) < 9))) input.boom = true; }
    if (o.straight) input.steer = 0;
    if (o.pace !== undefined) input.speed = o.pace;
    held.push(input);
    return held.length > (o.late || 0) ? held.shift() : {};
  };
}
function play(map, player) {
  const s = SIM.create(map);
  let n = 0;
  while (!s.over && n++ < 60 * 200) SIM.step(s, player(s));
  return { score: s.score, wrecked: s.wrecked, total: s.total, hits: s.hits, of: s.crossings, found: s.found, which: s.groups.map(g => g.hit ? '1' : '0').join(''), why: s.why, t: Math.round(s.t), slides: s.slides.filter(x => x.state !== 'set').length, slams: s.slams, bumps: s.bumps };
}
module.exports = { SIM, hunter, play };

if (require.main === module) {
  const show = r => 'hit ' + r.hits + '/' + r.of + ' [' + r.which + '] ' + r.wrecked + '/' + r.total + ' $' + Math.round(r.score / 1000) + 'k slides ' + r.slides + ' t' + r.t + ' bumps ' + r.bumps + ' slams ' + r.slams;
  for (const map of SIM.ORDER) {
    console.log(map, SIM.timetable(map).beats.map(b => b.by + (b.pile ? ' pile t' + b.pile.t.toFixed(1) + ' z' + Math.round(b.pile.z) : '') + ' -> x' + Math.round(b.x) + ' z' + Math.round(b.z) + ' t' + b.t.toFixed(1)).join(' | '));
    console.log('  nothing:      ', show(play(map, () => ({}))));
    console.log('  the plan:     ', show(play(map, hunter())));
    console.log('  no speed:     ', show(play(map, hunter({ pace: 0 }))));
    console.log('  always push:  ', show(play(map, hunter({ pace: 1 }))));
    console.log('  always brake: ', show(play(map, hunter({ pace: -1 }))));
    console.log('  no slam:      ', show(play(map, hunter({ slam: false }))));
    console.log('  never lean:   ', show(play(map, hunter({ straight: true }))));
    for (const late of [8, 18, 30]) console.log('  ' + Math.round(late * 1000 / 60) + ' ms late: ', show(play(map, hunter({ late }))));
  }
}
