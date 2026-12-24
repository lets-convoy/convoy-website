// Looks for puzzles: node tools/make.js <recipe> <seconds> <seed> [most moves] [files]. Prints the best it found, to pick from by hand.
// It starts from random boards (or from boards in files it printed before), throws away anything that doesn't change the answer, and keeps changes that score better.
'use strict';
var T = require('./study.js'), SIM = T.SIM;
var RECIPES = {
  stop: { size: [5, 6], rock: 8, len: [4, 9], must: [] },
  push: { size: [5, 6], rock: 8, boulder: 2, len: [5, 11], must: ['push'] },
  gap: { size: [5, 7], rock: 7, gap: 5, len: [5, 11], must: ['jump'] },
  fill: { size: [5, 7], rock: 7, boulder: 2, gap: 4, river: 0.8, len: [6, 12], must: ['fill'] },
  bridge: { size: [5, 7], rock: 8, boulder: 2, gap: 5, river: 0.8, len: [7, 13], must: ['fill', 'jump'] },
  tow: { size: [5, 6], rock: 11, len: [3, 9], must: [], saves: 2 },
  towgap: { size: [5, 7], rock: 8, boulder: 1, gap: 5, len: [6, 12], must: ['jump'], saves: 3 },
  mud: { size: [5, 7], rock: 8, mud: 4, len: [5, 12], must: ['tow'], pulled: 1 },
  mudfill: { size: [5, 7], rock: 8, boulder: 2, mud: 4, len: [7, 13], must: ['tow', 'fill'] },
  all: { size: [6, 7], rock: 9, boulder: 2, gap: 5, mud: 3, river: 0.6, len: [9, 15], must: ['tow', 'fill', 'jump'] }
};
var name = process.argv[2], R = RECIPES[name], seconds = +process.argv[3] || 60, seed = +process.argv[4] || 1;
if (process.argv[5]) R.len[1] = +process.argv[5];
function rnd() { seed = (seed + 0x6D2B79F5) | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
function pick(n) { return Math.floor(rnd() * n); }
function size() { return R.size[0] + pick(R.size[1] - R.size[0] + 1); }

function random() {
  var W = size(), H = size(), g = new Array(W * H).fill('.');
  function put(ch) { for (var i = 0; i < 99; i++) { var c = pick(W * H); if (g[c] === '.') { g[c] = ch; return; } } }
  // Camp: three spots together, against a side.
  var shapes = [[[0, 0], [1, 0], [2, 0]], [[0, 0], [1, 0], [0, 1]], [[0, 0], [1, 0], [1, 1]], [[0, 0], [0, 1], [0, 2]], [[0, 0], [0, 1], [1, 1]], [[1, 0], [0, 1], [1, 1]]], sh = shapes[pick(6)];
  for (;;) { var x = pick(W), y = pick(H), cells = sh.map(function (p) { return [x + p[0], y + p[1]]; }); if (cells.every(function (p) { return p[0] < W && p[1] < H; }) && (rnd() < 0.3 || cells.some(function (p) { return !p[0] || !p[1] || p[0] === W - 1 || p[1] === H - 1; }))) { cells.forEach(function (p) { g[p[1] * W + p[0]] = 'C'; }); break; } }
  if (R.river && rnd() < R.river) { var across = rnd() < 0.5, at = 1 + pick((across ? H : W) - 2); for (var i = 0; i < (across ? W : H); i++) { var c = across ? at * W + i : i * W + at; if (g[c] === '.') g[c] = '~'; } }
  else for (i = 0; i < (R.gap || 0); i++) put('~');
  'jwp'.split('').forEach(put);
  for (i = 0; i < (R.boulder || 0); i++) put('o');
  for (i = 0; i < (R.mud || 0); i++) put('%');
  for (i = 2 + pick(R.rock); i > 0; i--) put('#');
  return { W: W, g: g };
}
function rows(b) { var out = []; for (var i = 0; i < b.g.length; i += b.W) out.push(b.g.slice(i, i + b.W).join('')); return out; }
function count(b, ch) { return b.g.filter(function (c) { return c === ch; }).length; }

function judge(b) {
  var L = SIM.read(rows(b)), r = SIM.solve(L, null, 9000);
  if (!r.moves || r.moves.length < R.len[0] || r.moves.length > R.len[1]) return null;
  for (var i = 0; i < R.must.length; i++) { var q = SIM.solve(L, null, 20000, R.must[i]); if (q.moves || q.gaveUp) return null; }
  // Towing is rarely the only way, so it has to save at least this many moves.
  if (R.saves) { q = SIM.solve(L, null, 40000, 'tow'); if (q.gaveUp || (q.moves && q.moves.length < r.moves.length + R.saves)) return null; }
  var e = T.events(T.play(L, r.moves).steps), n = r.moves.length;
  if (R.pulled && !e.pulled) return null;
  if (Math.min.apply(null, e.used.map(function (u, t) { return u + (t < 2 ? e.tow : 0); })) < 1) return null;
  var stuff = b.g.filter(function (c) { return '#o~%'.indexOf(c) >= 0; }).length;
  var v = T.survey(L, 40000, true);
  if (!v || v.ways > 12) return null;
  return { n: n, seen: r.seen, e: e, score: n - Math.log2(v.ways) * 0.9 + e.lean * 1.6 + e.swaps * 0.7 + Math.min(3, e.push) * 0.6 + e.fill + Math.min(3, e.jump) * 0.6 + Math.min(3, e.tow) * 1.2 + e.pulled * 1.2 - Math.log2(r.seen) * 0.6 - stuff * 0.25 };
}
// Take away whatever isn't doing anything.
function trim(b, j) {
  for (var again = true; again;) { again = false; for (var c = 0; c < b.g.length; c++) if ('#o~%'.indexOf(b.g[c]) >= 0) { var was = b.g[c]; b.g[c] = '.'; var k = judge(b); if (k && k.score >= j.score) { j = k; again = true; } else b.g[c] = was; } }
  return j;
}
function mutate(b) {
  var o = { W: b.W, g: b.g.slice() }, times = 1 + pick(3);
  while (times--) {
    var a = pick(o.g.length), c = pick(o.g.length), kind = rnd();
    if (o.g[a] === 'C' || o.g[c] === 'C') continue;
    if (kind < 0.65) { var t = o.g[a]; o.g[a] = o.g[c]; o.g[c] = t; }
    else if (o.g[a] === '.') { var kinds = '#' + (R.gap ? '~' : '') + (R.mud ? '%' : '') + (R.boulder && count(o, 'o') < R.boulder + 1 ? 'o' : ''); o.g[a] = kinds[pick(kinds.length)]; }
    else if ('#o~%'.indexOf(o.g[a]) >= 0) o.g[a] = '.';
  }
  return o;
}

var seeds = [];
process.argv.slice(6).forEach(function (f) { require('fs').readFileSync(f, 'utf8').split('\n').filter(Boolean).forEach(function (l) { var r = JSON.parse(l).rows; seeds.push({ W: r[0].length, g: r.join('').split('') }); }); });
// Change a board that already works a little at a time until it meets the recipe.
function grow() {
  var b = seeds[pick(seeds.length)];
  for (var i = 0; i < 600; i++) { var o = mutate(b); if (rnd() < 0.5) o = mutate(o); if (judge(o)) return o; }
  return b;
}

var end = Date.now() + seconds * 1000, found = {};
while (Date.now() < end) {
  var b = seeds.length ? grow() : random(), j = judge(b);
  if (!j) continue;
  j = trim(b, j);
  for (var dry = 0; dry < 250 && Date.now() < end; dry++) { var o = mutate(b), k = judge(o); if (k && k.score > j.score) { k = trim(o, k); b = o; j = k; dry = 0; } }
  var L = SIM.read(rows(b)), v = T.survey(L, 40000);
  if (!v) continue;
  found[rows(b).join('/')] = { rows: rows(b), n: j.n, ways: v.ways, seen: v.seen, dead: +v.dead.toFixed(2), e: j.e, score: +j.score.toFixed(1), need: T.needs(L, j.n) };
}
Object.keys(found).map(function (k) { return found[k]; }).sort(function (a, b) { return b.score - a.score; }).slice(0, 14).forEach(function (f) { console.log(JSON.stringify(f)); });
