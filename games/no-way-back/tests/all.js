// Runs all of No Way Back's tests, several at once, leaving out those that passed before with the same files: node games/no-way-back/tests/all.js
// --all runs everything, and a name runs only that one, such as `play` or `drive elephant`. More in assets/tests/run.js. Needs Playwright and `npm install peer`.
'use strict';
const path = require('path'), run = require('../../../assets/tests/run.js'), HERE = 'games/no-way-back/', T = HERE + 'tests/';
global.window = global; ['../../../assets/3d/road', '../../../assets/3d/drive', '../sim', '../stages', '../daily', '../campaign'].forEach(f => require(path.join(__dirname, f + '.js')));
// What a test depends on: the rules, the shape of the land, or the whole page
const RULES = ['assets/3d/road.js', 'assets/3d/drive.js', HERE + 'sim.js', HERE + 'stages.js', HERE + 'daily.js', HERE + 'campaign.js', T + 'race.js'], LAND = RULES.concat('assets/3d', HERE + 'look');
const PAGE = ['assets', 'games/hot-seat', HERE + 'index.html', HERE + 'style.css', HERE + 'look', HERE + 'sounds', T + 'online-lib.js'].concat(require('fs').readdirSync(path.join(__dirname, '..')).filter(f => /\.js$/.test(f)).map(f => HERE + f));
const list = [], add = (name, file, args, uses, size, more) => list.push(Object.assign({ name, run: [file].concat(args), uses, size }, more));
const spread = (name, days, parts, size) => { const n = Math.ceil(days / parts), D = window.HOT_DAILY, from = D.count(D.FIRST); add(name + ' stages', T + name + '.js', ['0'], LAND, size); for (let i = 0; i < parts; i++) add(name + ' days ' + (i + 1), T + name + '.js', [String(Math.min(n, days - i * n)), D.date(from + i * n)], LAND, size); };

window.HOT_STAGES.forEach(s => add('drive ' + s.id, T + 'drive.js', [], RULES, 6, { env: { STAGE: s.id } })); add('drive mountains', T + 'drive.js', [], RULES, 8, { env: { STAGE: 'mountains' } });
window.HOT_CAMPAIGN.stages.forEach(s => add('campaign ' + s.id.slice(5), T + 'campaign.js', [s.id.slice(5)], RULES, 8));
add('joined', T + 'joined.js', [], RULES.concat(HERE + 'joined.js'), 4); add('daily', T + 'daily.js', [], RULES, 10); add('models', T + 'models.js', [], LAND, 1); add('elk', T + 'elk.js', [], LAND, 6); spread('canyon', 365, 4, 16); spread('edges', 20, 2, 16);
['phone', 'side', 'small', 'smallside', 'tablet', 'desk', 'wide', 'circuits'].forEach(s => add('play ' + s, T + 'play.js', ['PICTURES', s], PAGE, 30));
[['online', 120], ['online-traps', 45], ['today-online', 50], ['campaign-screens', 55], ['today', 45], ['feel', 5], ['pad', 13]].forEach(([n, size]) => add(n, T + n + '.js', n === 'feel' || n === 'pad' ? [] : ['PICTURES'], PAGE, size, { needs: /online/.test(n) ? 3 : 1 }));
add('trip', T + 'trip.js', ['PICTURES'], PAGE, 60, { alone: true });
add('online-slides', T + 'online-traps.js', ['PICTURES'], PAGE, 45, { needs: 3, env: { CIRCUIT: 'loose-ground' } });
add('online-avalanches', T + 'online-traps.js', ['PICTURES'], PAGE, 45, { needs: 3, env: { CIRCUIT: 'deep-trouble' } });
add('scores races', T + 'scores.js', ['PICTURES'], PAGE, 65, { env: { PART: 'races' } }); [1, 2, 3, 4].forEach(n => add('scores limits ' + n, T + 'scores.js', [], RULES, 60, { env: { PART: 'limits', SHARE: n + '/4' } }));
add('rewind', T + 'rewind.js', [], RULES.concat(HERE + 'crew.js', 'assets/rewind.js'), 20); add('line', T + 'line.js', [], RULES.concat(HERE + 'crew.js', HERE + 'online.js', 'assets/rewind.js'), 20);
add('replay', T + 'replay.js', [], RULES.concat(HERE + 'replay.js'), 24); add('watching replays', T + 'replay-watch.js', ['PICTURES'], PAGE.concat(HERE + 'replay.css'), 100);
add('stats', 'assets/tests/stats-games.js', ['no-way-back'], PAGE, 20); add('music', 'assets/tests/music.js', ['no-way-back'], PAGE, 20, { alone: true }); add('sound', T + 'sound.js', [], PAGE, 90, { alone: true });
run('no-way-back', list);
