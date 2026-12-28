// The map packs, in plain Node. `node packs.js` checks that every mountain in packs.js can be beaten, the same way the daily
// ones are. `node packs.js make` finds a new number for any that fail, or that have none. Run it after changing the rules,
// daily.js's generator or a mountain's pieces, but never to move one that's live: its high scores would stop being fair.
global.window = global;
require('../land.js'); require('../sim.js'); require('../daily.js'); require('../packs.js');
const fs = require('fs'), path = require('path');
const { judge } = require('./daily.js'), PACKS = global.ROCKFALL_PACKS, FILE = path.join(__dirname, '../packs.js');

const make = process.argv[2] === 'make', only = process.argv[3], found = {};
let bad = 0;
function why(m, n) { const id = 'try-' + m[0] + '-' + n; PACKS.add(m, n, id); return judge(id); }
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
console.log(bad ? bad + ' problems' : 'all ' + PACKS.recipes.length + ' mountains pass'); process.exitCode = bad ? 1 : 0;
