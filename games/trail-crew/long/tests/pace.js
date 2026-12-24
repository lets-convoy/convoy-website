// Plays whole games without a screen and says how long everything takes. node tests/pace.js [seconds per decision]
// Every step also checks that no piece and no cent has gone missing.
var M = require('../map.js'), S = require('../sim.js'), Bot = require('./bot.js'), bad = 0;
function check(w, who) {
  if (w.tally().join() !== w.count.made.join()) { bad++; throw new Error(who + ': pieces went missing at ' + w.time + ': ' + w.tally() + ' of ' + w.count.made); }
  if (w.money !== w.count.earned - w.count.spent || w.money < 0 || w.money % 1) { bad++; throw new Error(who + ': money does not add up'); }
}
function played(w) { return Object.keys(w.found).reduce(function (n, id) { return n + +w.found[id]; }, 0); }
function clock(s) { return Math.floor(s / 60) + ':' + ('0' + Math.floor(s % 60)).slice(-2); }
function play(name, o, limit) {
  var w = new S.World(), n = o.people || 1, bots = [], i, step = 0, gap = 0, last = 0, longest = 0, when = 0, marks = [];
  for (i = 0; i < n; i++) { w.join(i + 1); bots.push(new Bot(w, i + 1, Object.assign({}, o, { seed: (o.seed || 1) + i }))); }
  while (w.time < limit * 60) {
    if (step % 6 === 0) bots.forEach(function (b) { b.think(); });
    if (step % 2 === 0) bots.forEach(function (b) { b.work(); });
    w.step(1 / 30); step++;
    w.events.forEach(function (e) { if (e.type === 'open' || e.type === 'bought' || e.type === 'photo' || e.type === 'stars') { if (w.time - last > longest) { longest = w.time - last; when = last; } last = w.time; } if (e.type === 'open' && (w.cleared === 1 || w.cleared % 10 === 0)) marks.push(w.cleared + ' at ' + clock(w.time)); if (e.type === 'mapped') { marks.push('\n  ' + M.name + ' DONE at ' + clock(w.time) + ' with $' + Math.round(w.money / 100) + ', ' + w.stats.helpers + ' helpers\n '); w.enter(w.map + 1); bots.forEach(function (b) { b.goal = null; b.fk = ''; }); } });
    w.events.length = 0;
    if (step % 30 === 0) check(w, name);
    if (w.won) break;
  }
  console.log('\n' + name + ': ' + (w.won ? 'cleared in ' + clock(w.time) : 'NOT cleared, ' + M.name + ' ' + w.cleared + ' of ' + M.blocks.length) + ', earned $' + Math.round(w.count.earned / 100) + ', tows ' + w.count.tows + ', trips ' + w.count.trips + ', campsites ' + Object.keys(w.found).length + ', game levels ' + played(w) + ' (plus about ' + played(w) * 4 + ' min playing them)' + ', longest wait for something new ' + clock(longest) + ' (from ' + clock(when) + ')');
  console.log('  ' + marks.join(', '));
  if (o.log) console.log('  ' + bots[0].log.map(function (l) { return clock(l[0]) + ' ' + l[1] + l[2]; }).join(', '));
  if (!w.won) bad++;
  return w;
}
var only = process.argv[2];
[['careful', { log: 1 }, 480], ['unhurried', { pace: 0.7, slip: 0.4 }, 700], ['mashing', { mash: 1 }, 700], ['careless', { careless: 1, seed: 4 }, 1500], ['no helpers', { skip: ['helpers', 'rigs', 'pace', 'skill'] }, 900], ['two together', { people: 2 }, 400], ['three together', { people: 3 }, 400]]
  .forEach(function (r) { if (!only || r[0].replace(' ', '-') === only) play(r[0], r[1], r[2]); });
if (!only || only === 'never') {
  // Never buying a thing must still leave gas and something to do.
  var w = new S.World(); w.join(1); var b = new Bot(w, 1, { careless: 1, seed: 9, skip: S.ORDER }), was = 0, dry = 0;
  for (var i = 0; i < 30 * 60 * 60; i++) { if (i % 6 === 0) b.think(); if (i % 2 === 0) b.work(); w.step(1 / 30); w.events.length = 0; if (i % (30 * 600) === 0) { check(w, 'never buys'); if (i && w.count.earned === was) dry++; was = w.count.earned; } }
  console.log('\nnever buys anything: after an hour, $' + Math.round(w.money / 100) + ', ' + w.count.tows + ' tows, ' + dry + ' spells of ten minutes without earning'); if (dry) bad++;
}
process.exit(bad ? 1 : 0);
