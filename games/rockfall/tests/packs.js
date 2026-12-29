// Every mountain, in plain Node. `node packs.js` checks that each can be beaten: it has a line that catches every group and
// the hidden camp with one boulder, and letting go straight down catches no more than half. `node packs.js lines [ids]`
// searches for new lines, some minutes each. Run it after changing a mountain, a shape or the rules. If a mountain that
// hasn't gone live has no line, give it another number. Don't change one that's live: its high scores would stop being fair.
global.window = global;
require('../land.js'); require('../sim.js'); require('../packs.js');
const B = require('./bot.js'), PACKS = global.ROCKFALL_PACKS;

// Where the boulder should be across the hill, as metres from the river, at each of these heights
const SIM = global.ROCKFALL, AT = [340, 280, 220, 160, 100, 40, -20, -80, -140, -200, -260, -325];
const LINES = {
  ophirpass: [15,-1,-6,-55,-11,-49,-49,18,-11,47,30,-3],
  engineerpass: [6,22,-36,44,-48,41,13,-2,-27,-27,-49,-30],
  imogenepass: [5,-32,-29,-34,22,-37,-26,-11,-22,-15,48,4],
  blackbearpass: [-45,55,34,-25,19,-34,-12,44,-36,39,-44,-43],
  poughkeepsiegulch: [7,32,-54,12,-24,33,-35,32,10,45,-37,-39],
  cottonwoodcreek: [17,16,28,-34,10,-28,-26,-11,16,7,48,11],
  grandpas: [17,38,28,-30,-14,-18,4,-11,36,1,15,-9],
  wetsockfork: [5,30,45,-48,16,-49,-26,13,-10,-6,21,10],
  nosebleednotch: [2,17,24,-21,16,-47,-26,-11,-30,-26,42,10],
  surveyorsregret: [13,8,55,-49,16,-41,41,13,-10,55,29,-11],
  hotbrake: [15,-1,-6,-55,-11,-49,-49,18,-11,47,30,-3],
  soggycrossing: [13,32,46,-50,-39,36,-28,-9,-24,-18,-1,19],
  quickbottomwash: [22,30,45,-49,-2,25,7,13,-29,50,48,4],
  blackcanyonrim: [-50,44,-19,-21,16,-41,-14,-11,38,49,-16,-9],
  pancakeridges: [40,-26,-49,40,50,12,-5,8,-46,16,47,21],
  potatosaladhill: [-55,27,-27,-5,27,25,-26,-11,-18,7,42,10],
  scorpionsporch: [18,-8,-34,5,-46,34,-30,27,-3,44,-15,37],
  mustache2: [17,21,-6,-18,-8,32,11,13,16,50,25,11],
  mirrorlake2: [17,29,49,-10,23,31,-41,-43,20,55,48,-3],
  coldcoffee2: [-50,-18,-38,-34,10,-26,-24,42,-28,-14,-43,-43],
  cinder2: [5,30,45,-10,29,27,-41,13,0,-26,25,7],
  devils2: [17,30,-29,-34,-13,15,4,-11,-10,19,48,4],
  crater2: [4,37,-38,-5,-7,17,-26,3,20,55,42,6],
  glamis2: [-50,16,-29,-21,16,3,-26,-11,-10,28,42,10],
  gullet2: [17,27,27,1,10,-28,-26,-11,16,7,42,17],
  grumbler2: [-9,-43,-17,34,5,45,-37,18,-3,55,51,5],
  lantern2: [-1,22,11,-53,41,-29,25,11,-46,-27,19,15],
  elephant2: [-55,-53,-40,26,32,-46,-38,33,5,44,51,-8],
  longcanyon2: [-41,11,45,-43,16,-29,4,-19,16,53,40,6],
  fins2: [32,-21,39,24,26,11,-32,39,4,2,48,-33],
  spider2: [-50,2,-28,-5,17,-29,-49,-18,-22,45,36,0],
  slate2: [4,-1,13,48,10,-17,-41,-17,-37,-29,-10,6],
  redcone2: [13,30,-33,55,-1,-6,-53,-8,-47,45,-33,-13],
  hagerman2: [5,19,45,-49,16,-49,4,9,20,0,21,7],
  medano2: [17,30,-29,-34,16,15,-26,-11,-10,19,48,4],
  rubicon2: [-29,-42,-21,-11,22,7,39,36,28,20,42,22],
  dusy2: [5,27,15,-21,-13,-49,-26,-11,-18,-35,42,10],
  sundaydrive: [5,21,45,-48,10,-42,4,13,16,17,42,10],
  leftfork: [-9,42,32,-54,39,-48,-36,34,-23,-10,-20,-23],
  shortcut: [-10,-2,-23,23,35,5,-43,10,-31,44,-39,-21],
  canary: [15,-40,-15,-47,16,14,-26,-36,-16,34,55,-29],
  argument: [12,46,39,18,-31,-29,-36,-40,-37,-40,35,-3],
  mydust: [18,26,44,-16,7,-27,25,-19,-15,-22,43,-42],
  secondgear: [17,27,-27,-31,-2,27,-26,-11,-37,50,21,4],
  dontstop: [5,18,45,-48,-13,-49,-26,13,-7,-26,42,14],
  breakup: [-50,13,15,-21,-31,-41,-49,-18,20,49,42,-1],
  headsup: [16,15,38,-26,-31,51,25,-17,22,-36,7,29],
  loosechange: [-50,16,45,-48,16,-41,-26,13,-25,-26,48,11],
  gravity: [5,30,-29,1,-13,-49,4,-11,-10,19,42,10],
  heavylid: [5,27,17,-34,27,25,4,-11,-10,7,48,4],
  shovel: [5,-17,-22,-38,-17,-5,-35,-27,41,-22,-26,-19],
  seeyou: [17,16,27,1,-13,-35,4,-11,-10,8,42,10],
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

const every = [].concat(...PACKS.map(p => p.maps)), asked = process.argv.slice(3);
if (process.argv[2] === 'lines') { every.filter(id => !asked.length || asked.includes(id)).forEach(id => console.log('  ' + id + ': ' + JSON.stringify(search(id)) + ',')); process.exit(); }
let bad = 0;
every.forEach(id => {
  const s = LINES[id] && ride(id, LINES[id]);
  if (!s || s.hits < s.crossings || !s.found) { bad++; console.log(id, 'its line no longer catches everything'); }
  const straight = B.game(id, [0]).hits;
  if (straight > s.crossings / 2) { bad++; console.log(id, 'too easy: letting it go straight catches ' + straight); }
});
console.log(bad ? bad + ' problems' : 'all ' + every.length + ' mountains pass'); process.exitCode = bad ? 1 : 0;
