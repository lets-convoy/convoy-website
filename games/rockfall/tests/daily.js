// Today's Mountain, in plain Node. `node daily.js` checks the next month of days.js, and `node daily.js all` every day.
// `node daily.js make` fills the list out to two years: days up to today are never touched, and later ones are only
// replaced if they no longer pass. Run it after changing the rules or daily.js. It uses every processor, for some minutes.
global.window = global;
require('../land.js'); require('../sim.js'); require('../daily.js');
const fs = require('fs'), path = require('path'), os = require('os'), { fork } = require('child_process');
const B = require('./bot.js'), SIM = global.ROCKFALL, DAILY = global.ROCKFALL_DAILY, FILE = path.join(__dirname, '../days.js'), DAYS = 730;

// What's wrong with a day's mountain, or '' if it's good to go
function wrong(n) {
  const id = 'try-' + n, m = DAILY.make(n);
  SIM.MAPS[id] = m; window.ROCKFALL_LAND[id] = window.ROCKFALL_LAND[m.base];
  try { return judge(id); } finally { delete SIM.MAPS[id]; delete window.ROCKFALL_LAND[id]; }
}
// The same for any mountain that's in SIM.MAPS. packs.js checks its own this way
function judge(id) {
  if (B.game(id, [0]).hits > 5) return 'too easy: letting it go straight is enough';
  // Late and rough steering, which is nearer to a person's
  let got = 0, every = false;
  for (let k = 1; k <= 6; k++) { const s = B.steered(id, 0.3, 7, k * 97); got += s.hits; every = every || s.hits === s.crossings && s.found; }
  if (got / 6 < 4.5) return 'too hard: rough steering catches ' + (got / 6).toFixed(1) + ' groups';
  // Every group can be caught by one boulder, the hidden camp too
  const whole = s => s.hits === s.crossings && s.found;
  if (!every && !whole(B.steered(id, 0, 0, 1, true)) && !whole(B.steered(id)) && ![1, 2, 3, 4, 5, 6].some(k => whole(B.steered(id, 0.15, 5, k * 31, true)))) return 'nothing caught every group';
  return '';
}
const list = () => { global.ROCKFALL_DAYS = []; if (fs.existsSync(FILE)) require(FILE); return global.ROCKFALL_DAYS.slice(); };
module.exports = { wrong, judge, list };

if (process.argv[2] === 'worker') {
  // Day i takes its pieces from pass i % 5, so it only tries numbers that do
  process.on('message', ({ i, from }) => { let n = from; while (wrong(n)) n += DAILY.BASES.length; process.send({ i, n }); });
} else if (require.main === module) {
  const days = list(), now = DAILY.count(DAILY.today()) - DAILY.count(DAILY.FIRST), kinds = DAILY.BASES.length;
  if (process.argv[2] === 'make') {
    const need = [];
    for (let i = Math.max(0, now + 1); i < Math.max(DAYS, now + 365); i++) need.push(i);
    for (let i = 0; i <= now; i++) if (days[i] === undefined) need.push(i);
    let left = need.length, at = 0;
    // Each day searches its own stretch of numbers, so the list comes out the same however many processors there are
    const next = w => { if (at >= need.length) return w.kill(); const i = need[at++], had = days[i]; w.send({ i, from: had !== undefined ? had : i % kinds + kinds * 100 * i }); };
    for (let k = 0; k < os.cpus().length; k++) {
      const w = fork(__filename, ['worker']);
      w.on('message', m => {
        days[m.i] = m.n; if (--left % 50 === 0) console.log(left + ' days to go');
        if (!left) { fs.writeFileSync(FILE, '// The number of each day\'s mountain, from ' + DAILY.FIRST + '. Made by tests/daily.js: don\'t edit days that have been\nwindow.ROCKFALL_DAYS = [\n' + days.join(',').replace(/((?:\d+,){16})/g, '$1\n') + '\n];\n'); console.log('wrote ' + days.length + ' days'); }
        next(w);
      });
      next(w);
    }
  } else {
    const all = process.argv[2] === 'all', from = all ? 0 : Math.max(0, now), to = all ? days.length : from + 30;
    let bad = 0;
    for (let i = from; i < to; i++) {
      const why = days[i] === undefined ? 'no mountain listed' : days[i] % kinds !== i % kinds ? 'wrong kind of day' : wrong(days[i]);
      if (why) { bad++; console.log(DAILY.date(DAILY.count(DAILY.FIRST) + i) + ' ' + why); }
    }
    if (days.length - now < 60) { bad++; console.log('Fewer than 60 days left: run `node daily.js make`'); }
    console.log(bad ? bad + ' problems' : 'days ' + from + ' to ' + (to - 1) + ' all pass'); process.exitCode = bad ? 1 : 0;
  }
}
