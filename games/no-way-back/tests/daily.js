// Checks Today's race: the dates, and that every day's roads are what they were and can be driven: node games/no-way-back/tests/daily.js
//   FROM=2027-03-01 DAYS=30    also races those days, every way there is. About 20 seconds a day
//   MAKE=2027-01-01 DAYS=730 JOBS=3    races them, makes unfair stages again, and saves the answer in daily.js. Takes hours. Only for days that haven't happened yet
'use strict';
var RACE = require('./race.js'), fs = require('fs'), path = require('path'), crypto = require('crypto'), child = require('child_process'), DAY = window.HOT_DAILY, FILE = path.join(__dirname, '../daily.js'), failed = 0;
function check(ok, what) { if (!ok) { failed++; console.log('  FAIL ' + what); } }
function races(st, luck) { RACE.failed.length = 0; RACE.quiet = true; RACE.hasty = !!process.env.PART; try { RACE.mountains(st); RACE.stage(st, luck); } catch (e) { if (e !== RACE) throw e; } return RACE.failed.slice(); }
function days(from, many) { var n = DAY.count(from), list = []; for (var i = 0; i < many; i++) list.push(DAY.date(n + i)); return list; }
// The same luck for a day's drivers whichever day the test starts from
function lucky(date) { return (DAY.count(date) - DAY.count('2027-01-01')) * 4 + 1; }
function print(date) { return crypto.createHash('sha1').update(JSON.stringify(DAY.circuit(date).stages.map(function (s) { return [s.name, s.look, s.on, s.haul, s.sharp, s.calm, s.crumble, s.road, s.things, s.falls]; }))).digest('hex').slice(0, 10); }

// One worker's share of the days, printed as they're done
if (process.env.PART) {
  var part = process.env.PART.split('/').map(Number);
  days(process.env.MAKE, +process.env.DAYS).forEach(function (date, k) {
    if (k % part[1] !== part[0]) return; var rolls = '', luck = lucky(date);
    for (var i = 0; i < 4; i++) { for (var roll = 0; roll < 36; roll++) { var tag = '0000'.slice(0, i) + roll.toString(36) + '0000'.slice(i + 1); if (!races(DAY.circuit(date, tag).stages[i], luck + i).length) break; } if (roll === 36) { console.log('NONE ' + date + ' ' + i); roll = 0; } rolls += roll.toString(36); }
    console.log('DAY ' + date + ' ' + rolls);
  });
  process.exit();
}
if (process.env.MAKE) { make(); return; }
function make() {
  var jobs = +process.env.JOBS || 3, left = jobs, found = {}, none = 0, done = 0, began = Date.now(), all = +process.env.DAYS;
  for (var j = 0; j < jobs; j++) (function (j) {
    var p = child.spawn(process.execPath, [__filename], { env: Object.assign({}, process.env, { PART: j + '/' + jobs }), stdio: ['ignore', 'pipe', 'inherit'] }), rest = '';
    p.stdout.on('data', function (d) { var lines = (rest + d).split('\n'); rest = lines.pop(); lines.forEach(function (l) { var w = l.split(' '); if (w[0] === 'NONE') { none++; console.log(l); } if (w[0] === 'DAY') { found[w[1]] = w[2]; if (++done % 20 === 0) console.log(done + ' of ' + all + ' days, ' + Math.round((Date.now() - began) / 60000) + ' minutes'); } }); });
    p.on('exit', function (code) { if (code) process.exitCode = 1; if (--left) return; if (done !== all) { console.log('Only ' + done + ' days were made, so nothing was saved'); process.exitCode = 1; return; } save(found); console.log(none ? none + ' stages had no fair road' : 'Saved'); });
  })(j);
}
function save(found) {
  var all = Object.assign({}, DAY.ROLLS, found), text = fs.readFileSync(FILE, 'utf8'), keys = Object.keys(all).sort().filter(function (d) { return all[d] !== '0000'; }), lines = [];
  for (var i = 0; i < keys.length; i += 8) lines.push('    ' + keys.slice(i, i + 8).map(function (d) { return "'" + d + "': '" + all[d] + "'"; }).join(', ') + ',');
  var last = Object.keys(found).sort().pop();
  text = text.replace(/(\/\/ ROLLS BEGIN\n)[\s\S]*?(    \/\/ ROLLS END)/, function (_, a, b) { return a + lines.join('\n').replace(/,$/, '') + '\n' + b; }).replace(/var CHECKED = '[^']*'/, "var CHECKED = '" + last + "'");
  fs.writeFileSync(FILE, text);
}

// ---------- The dates ----------

// Midnight in New York, in winter, in summer, and either side of both changes of the clocks
[['2027-01-15T04:59:59Z', '2027-01-14'], ['2027-01-15T05:00:00Z', '2027-01-15'], ['2027-07-04T03:59:59Z', '2027-07-03'], ['2027-07-04T04:00:00Z', '2027-07-04'], ['2027-03-14T04:59:59Z', '2027-03-13'], ['2027-03-14T05:00:00Z', '2027-03-14'], ['2027-03-15T03:59:59Z', '2027-03-14'], ['2027-03-15T04:00:00Z', '2027-03-15'],
  ['2027-11-07T04:00:00Z', '2027-11-07'], ['2027-11-08T04:59:59Z', '2027-11-07'], ['2027-11-08T05:00:00Z', '2027-11-08'], ['2028-02-29T05:00:00Z', '2028-02-29'], ['2028-01-01T04:59:59Z', '2027-12-31']].forEach(function (t) { check(DAY.today(Date.parse(t[0])) === t[1], t[0] + ' is ' + DAY.today(Date.parse(t[0])) + ' in New York, not ' + t[1]); });
var then = Date.parse('2027-06-10T16:00:00Z');
check(DAY.real('2027-06-10', then) && DAY.real(DAY.FIRST, then), 'a day that has come isn’t there'); ['2027-06-11', '2026-01-01', '2027-02-30', '2027-6-1', 'today', '', null, '2027-06-10<b>'].forEach(function (d) { check(!DAY.real(d, then), d + ' counts as a day'); });
check(DAY.circuit('2027-02-30') === null, 'the 30th of February has a race');

// ---------- Every day for three years ----------

var LONGEST = 24, names = {}, was = null;
days(DAY.FIRST, 1095).forEach(function (date, n) {
  var c = DAY.circuit(date), looks = c.stages.map(function (s) { return s.look; }), kin = c.stages.map(function (s) { return Object.keys(DAY.LANDS).filter(function (k) { return DAY.LANDS[k].look === s.look; }).map(function (k) { return DAY.LANDS[k].kin; })[0]; });
  check(c.stages.length === 4 && new Set(kin).size === 4, date + ' has two of a kind: ' + looks); check(looks[0] !== was, date + ' opens like the day before'); was = looks[0];
  check(c.stages.some(function (s) { return s.used.steep || s.used.hairpins; }), date + ' has no mountain'); check(c.stages.some(function (s) { return s.used.river || s.used.braid || s.used.jump || s.used.ford; }), date + ' has no water or jump');
  c.stages.forEach(function (s, i) {
    var len = s.road.reduce(function (a, p) { return a + p[0]; }, 0), what = date + ' stage ' + (i + 1); check(len >= 1940 && len <= 2360, what + ' is ' + len + ' m'); check(s.falls.length >= 3, what + ' hardly falls apart');
    check(s.name.length <= LONGEST + 4, what + ' has a long name: ' + s.name); check(names[s.name] === undefined || n - names[s.name] > 60, s.name + ' comes back too soon'); names[s.name] = n;
    check(s.road.every(function (p) { return p[3] && p[3].lip || p.slice(0, 3).every(function (v) { return Number.isInteger(v); }); }), what + ' isn’t in whole numbers');
  });
});
// What some days are made of. If this fails, people's times would be for a road that's gone. A new version has to start on a later day
var KNOWN = { '2026-12-27': '8b61359b91', '2027-01-01': '436ffc814e', '2027-01-07': 'a8bdc3c333', '2027-01-30': 'cd1ddf1733', '2027-03-04': '8bb34dbf63', '2027-07-04': '5c43b9860b', '2027-11-07': 'a784e4cc0a', '2028-02-29': '4594aa3c43', '2028-12-30': 'e42ed4c0c0' };
Object.keys(KNOWN).forEach(function (d) { check(print(d) === KNOWN[d], 'the roads of ' + d + ' have changed: ' + print(d)); });
var months = (DAY.count(DAY.CHECKED) - DAY.count(DAY.today())) / 30; console.log('Days are checked until ' + DAY.CHECKED); if (months < 6) console.log('  WARNING: that is ' + Math.max(0, months).toFixed(1) + ' months away. Make more with MAKE=');
if (process.env.PRINT) process.env.PRINT.split(',').forEach(function (d) { console.log("'" + d + "': '" + print(d) + "'"); });

if (process.env.FROM) days(process.env.FROM, +process.env.DAYS || 7).forEach(function (date) { DAY.circuit(date).stages.forEach(function (s, i) { var bad = races(s, lucky(date) + i); console.log(date + ' ' + s.name + (bad.length ? '' : ': good')); bad.forEach(function (b) { check(false, b); }); }); });
console.log(failed ? '\n' + failed + ' checks failed' : '\nAll good'); process.exitCode = failed ? 1 : 0;
