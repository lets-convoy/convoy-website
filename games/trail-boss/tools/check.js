// Proves every puzzle: node tools/check.js, or with -v to print the shortest way through each.
// Each must have three trucks and three camp spots, be solvable, have the right `fewest`, and be impossible without the rules in `needs`.
'use strict';
var T = require('./study.js'), SIM = T.SIM, list = require('../puzzles.js').TRAIL_PUZZLES, bad = 0, ids = {}, boards = {}, verbose = process.argv[2] === '-v';
function wrong(p, what) { bad++; console.log('WRONG  ' + p.name + ': ' + what); }
// The same board turned or flipped counts as the same puzzle.
function forms(rows) { var g = rows.map(function (r) { return r.split(''); }), out = []; for (var i = 0; i < 8; i++) { out.push(g.map(function (r) { return r.join(''); }).join('/')); g = i === 3 ? g.map(function (r) { return r.slice().reverse(); }) : g[0].map(function (_, x) { return g.map(function (r) { return r[x]; }).reverse(); }); } return out.sort()[0]; }

list.forEach(function (p, n) {
  var all = p.rows.join(''), L = SIM.read(p.rows), v = T.survey(L, 400000), r = SIM.solve(L), key = forms(p.rows);
  if (ids[p.id]) wrong(p, 'id used twice'); ids[p.id] = 1;
  if (boards[key]) wrong(p, 'same board as ' + boards[key]); boards[key] = p.name;
  if (p.rows.some(function (row) { return row.length !== L.W; }) || /[^.#o~%Cjwp]/.test(all)) wrong(p, 'bad rows');
  if ('jwp'.split('').some(function (c) { return all.split(c).length !== 2; }) || L.spots.length !== 3) wrong(p, 'needs one of each truck and three spots');
  if (!r.moves) { wrong(p, 'no way through'); return; }
  if (r.moves.length !== p.fewest || v.fewest !== p.fewest) wrong(p, 'fewest is ' + r.moves.length + ', not ' + p.fewest);
  if (!T.play(L, r.moves).won) wrong(p, 'the solver’s own answer doesn’t work');
  p.needs.forEach(function (ban) { var q = SIM.solve(L, null, 400000, ban); if (q.moves || q.gaveUp) wrong(p, 'can be solved without ' + ban); });
  var e = T.events(T.play(L, r.moves).steps), without = SIM.solve(L, null, 400000, 'tow').moves;
  if (Math.min.apply(null, e.used) < 1) wrong(p, 'a truck never drives');
  console.log(String(n + 1).padStart(2) + ' ' + p.name.padEnd(16) + String(p.fewest).padStart(3) + ' moves  ' + String(v.ways).padStart(3) + ' shortest ways  ' + String(v.seen).padStart(6) + ' positions  ' + String(Math.round(v.dead * 100)).padStart(3) + '% lost  ' + (without ? without.length + ' without towing' : 'must tow'));
  if (verbose) console.log('     ' + r.moves.map(function (m) { return 'JWP'[m[0]] + '↑→↓←'[m[1]]; }).join(' '));
});
console.log(bad ? bad + ' wrong' : 'All ' + list.length + ' puzzles check out.');
process.exit(bad ? 1 : 0);
