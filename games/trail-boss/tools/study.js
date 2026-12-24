// What makes a puzzle good or dull, measured. Shared by make.js and check.js.
'use strict';
var SIM = require('../sim.js').TRAIL_SIM;
var BANS = ['push', 'fill', 'jump', 'tow'];

// Play a list of moves and note what each one did.
function play(L, moves) {
  var s = L.start, steps = [];
  moves.forEach(function (m) { var t = SIM.trace(), o = SIM.move(L, s, m[0], m[1], t); if (!o) throw new Error('Not a move'); t.before = s; t.after = o; steps.push(t); s = o; });
  return { steps: steps, won: SIM.won(L, s) };
}

// How many different shortest ways there are, and how many positions can be reached, and how many of those are lost causes.
// `quick` stops once the shortest ways are counted.
function survey(L, limit, quick) {
  var key = function (s) { return String.fromCharCode.apply(null, s); };
  var seen = new Map(), list = [L.start], depth = [0], ways = [1], into = [[]], goals = [], i, t, d, end = 1e9;
  seen.set(key(L.start), 0);
  for (i = 0; i < list.length; i++) {
    if (SIM.won(L, list[i])) { goals.push(i); if (quick) end = Math.min(end, depth[i]); continue; }
    if (depth[i] >= end) continue;
    for (t = 0; t < 3; t++) for (d = 0; d < 4; d++) {
      var o = SIM.move(L, list[i], t, d);
      if (!o) continue;
      var k = key(o), j = seen.get(k);
      if (j === undefined) { j = list.length; seen.set(k, j); list.push(o); depth.push(depth[i] + 1); ways.push(0); into.push([]); }
      if (depth[j] === depth[i] + 1) ways[j] += ways[i];
      into[j].push(i);
    }
    if (list.length > limit) return null;
  }
  if (!goals.length) return { fewest: 0, ways: 0, seen: list.length, dead: 1 };
  var fewest = Math.min.apply(null, goals.map(function (g) { return depth[g]; })), good = new Uint8Array(list.length), stack = goals.slice();
  goals.forEach(function (g) { good[g] = 1; });
  while (stack.length) into[stack.pop()].forEach(function (p) { if (!good[p]) { good[p] = 1; stack.push(p); } });
  return { fewest: fewest, ways: goals.reduce(function (n, g) { return n + (depth[g] === fewest ? ways[g] : 0); }, 0), seen: list.length, dead: 1 - good.reduce(function (a, b) { return a + b; }, 0) / list.length };
}

// Which rules a puzzle can't be solved without, and which only make it shorter.
function needs(L, fewest) {
  var out = { must: [], helps: [] };
  BANS.forEach(function (ban) { var r = SIM.solve(L, null, 60000, ban); if (r.gaveUp) return; if (!r.moves) out.must.push(ban); else if (r.moves.length > fewest) out.helps.push(ban); });
  return out;
}

function events(steps) {
  var e = { push: 0, fill: 0, jump: 0, tow: 0, pulled: 0, lean: 0, swaps: 0, used: [0, 0, 0] }, moved = {};
  steps.forEach(function (t, i) {
    t.push.forEach(function (p) { e.push++; if (p.fell) e.fill++; });
    e.jump += t.jumps.length;
    if (t.towed >= 0) { e.tow++; if (t.pulled) e.pulled++; }
    if (t.stop === 'truck' && (moved[t.against])) e.lean++; // Stopped by a truck that was put there.
    moved[t.truck] = 1; if (t.towed >= 0) moved[t.towed] = 1;
    e.used[t.truck]++;
    if (i && steps[i - 1].truck !== t.truck) e.swaps++;
  });
  return e;
}
module.exports = { SIM: SIM, BANS: BANS, play: play, survey: survey, needs: needs, events: events };
