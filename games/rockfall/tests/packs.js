// The map packs, in plain Node. `node packs.js` checks that every mountain in packs.js can be beaten, the same way the daily
// ones are. `node packs.js make` finds a new number for any that fail, or that have none. Run it after changing the rules,
// daily.js's generator or a mountain's pieces, but never to move one that's live: its high scores would stop being fair.
// The mountains laid out by hand have a line each that catches every group and the hidden camp with one boulder, to prove it
// can be done. `node packs.js lines` searches for new ones, for some minutes.
global.window = global;
require('../land.js'); require('../sim.js'); require('../daily.js'); require('../packs.js');
const fs = require('fs'), path = require('path');
const { judge } = require('./daily.js'), B = require('./bot.js'), PACKS = global.ROCKFALL_PACKS, FILE = path.join(__dirname, '../packs.js');

// Where the boulder should be across the hill, as metres from the river, at each of these heights
const SIM = global.ROCKFALL, AT = [340, 280, 220, 160, 100, 40, -20, -80, -140, -200, -260, -325];
const LINES = {
  blackcanyonrim: [-50,44,-19,-21,16,-41,-14,-11,38,49,-16,-9],
  hotbrake: [15,-1,-6,-55,-11,-49,-49,18,-11,47,30,-3],
  nosebleednotch: [2,17,24,-21,16,-47,-26,-11,-30,-26,42,10],
  pancakeridges: [40,-26,-49,40,50,12,-5,8,-46,16,47,21],
  potatosaladhill: [-55,27,-27,-5,27,25,-26,-11,-18,7,42,10],
  quickbottomwash: [22,30,45,-49,-2,25,7,13,-29,50,48,4],
  scorpionsporch: [18,-8,-34,5,-46,34,-30,27,-3,44,-15,37],
  soggycrossing: [13,32,46,-50,-39,36,-28,-9,-24,-18,-1,19],
  surveyorsregret: [13,8,55,-49,16,-41,41,13,-10,55,29,-11],
  cottonwoodcreek: [17,16,28,-34,10,-28,-26,-11,16,7,48,11],
  grandpas: [17,38,28,-30,-14,-18,4,-11,36,1,15,-9],
  wetsockfork: [5,30,45,-48,16,-49,-26,13,-10,-6,21,10],
};
function follow(line) {
  return s => {
    const b = s.ball; let i = AT.findIndex(z => z < b.z - 14); if (i < 0) i = AT.length - 1;
    const x = SIM.river(s.map, AT[i]) + line[i], when = Math.max(0.3, (b.z - AT[i]) / Math.max(12, -b.vz)), lag = 1 / SIM.STEER.quick;
    return Math.max(-1, Math.min(1, (x - b.x - b.vx * lag) / Math.max(0.3, when - lag * 0.6) / SIM.STEER.across * 1.3));
  };
}
function ride(id, line) {
  const s = SIM.create(id), turn = follow(line); let n = 0;
  SIM.step(s, { aim: Math.max(-0.55, Math.min(0.55, Math.atan2(line[0], 80))), go: true });
  while (!s.over && n++ < 3600) SIM.step(s, { turn: turn(s) });
  return s;
}
// Tries small changes to the best line so far, and starts again when that stops helping
function search(id) {
  let n = 5, best = null, line = null, value = -1, stale = 0;
  const rnd = () => (n = n * 16807 % 2147483647) / 2147483647, any = () => Math.round(rnd() * 100 - 50), end = Date.now() + 400000;
  while (Date.now() < end) {
    let next;
    if (!line || stale > 120) { next = AT.map(any); line = null; stale = 0; value = -1; } else {
      next = line.slice();
      for (let k = Math.floor(rnd() * 3); k >= 0; k--) { const i = Math.floor(rnd() * AT.length); next[i] = rnd() < 0.4 ? any() : Math.max(-55, Math.min(55, next[i] + Math.round(rnd() * 24 - 12))); }
    }
    const s = ride(id, next), v = s.hits * 1000 + (s.found ? 600 : 0) + s.wrecked * 10;
    if (v >= value) { stale = v === value ? stale + 1 : 0; value = v; line = next; } else stale++;
    if (s.hits === s.crossings && s.found) return next;
    if (best === null || v > best.v) best = { v, line: next };
  }
  return null;
}

const make = process.argv[2] === 'make', only = process.argv[3], found = {};
let bad = 0;
function why(m, n) { const id = 'try-' + m[0] + '-' + n; PACKS.add(m, n, id); return judge(id); }
if (process.argv[2] === 'lines') { PACKS.hand.filter(id => !only || process.argv.indexOf(id) > 2).forEach(id => console.log('  ' + id + ': ' + JSON.stringify(search(id)) + ',')); process.exit(); }
PACKS.hand.forEach(id => {
  const s = LINES[id] && ride(id, LINES[id]);
  if (!s || s.hits < s.crossings || !s.found) { bad++; console.log(id, 'its line no longer catches everything'); }
  if (B.game(id, [0]).hits > s.crossings / 2) { bad++; console.log(id, 'too easy: letting it go straight catches ' + B.game(id, [0]).hits); }
});
PACKS.recipes.forEach((m, i) => {
  const id = m[0], had = PACKS.numbers[id];
  if (only && id !== only) { found[id] = had; return; }
  let wrong = had ? why(m, had) : 'it has no number';
  if (wrong && make) {
    // Each searches its own stretch, so adding a mountain doesn't move the others
    let n = 1000 * (i + 1), tries = 0;
    do { wrong = why(m, ++n); } while (wrong && ++tries < 300);
    if (!wrong) found[id] = n;
    console.log(id, wrong ? 'nothing passed: ' + wrong : n + ' after ' + (tries + 1));
  } else { found[id] = had; if (wrong) console.log(id, wrong); }
  if (wrong) bad++;
});
if (make) {
  const rows = PACKS.recipes.map(m => m[0]).filter(id => found[id]).map(id => id + ': ' + found[id]);
  fs.writeFileSync(FILE, fs.readFileSync(FILE, 'utf8').replace(/var NUMBERS = \{[\s\S]*?\n  \};/, 'var NUMBERS = {\n' + rows.join(', ').replace(/((?:[^,]+, ){5})/g, '    $1\n').replace(/^(?=\S)/gm, '    ').replace(/ +\n/g, '\n') + '\n  };'));
}
console.log(bad ? bad + ' problems' : 'all ' + (PACKS.recipes.length + PACKS.hand.length) + ' mountains pass'); process.exitCode = bad ? 1 : 0;
