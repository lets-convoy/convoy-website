// Trail Boss: the rules, with no drawing in them, and a solver. Runs in the page and in Node.
//
// A level is a list of rows:  . ground   # rock   o boulder   ~ gap   % mud   C camp spot   j jeep   w wagon   p pickup
// A state is [jeep, wagon, pickup, holes still open (one bit each), boulders...]. Cells count from the top left, row by row.
(function (home) {
  'use strict';
  var GONE = 255, JEEP = 0, WAGON = 1, PICKUP = 2;
  var DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // Up, right, down, left

  function read(rows) {
    var W = rows[0].length, H = rows.length, n = W * H, L = { W: W, H: H, rows: rows, rock: new Uint8Array(n), camp: new Uint8Array(n), hole: new Int8Array(n).fill(-1), gap: new Uint8Array(n), holes: [], spots: [], next: [] };
    var trucks = [0, 0, 0], boulders = [];
    rows.join('').split('').forEach(function (ch, c) {
      if (ch === '#') L.rock[c] = 1;
      else if (ch === 'C') { L.camp[c] = 1; L.spots.push(c); }
      else if (ch === '~' || ch === '%') { L.hole[c] = L.holes.length; L.holes.push(c); if (ch === '~') L.gap[c] = 1; }
      else if (ch === 'o') boulders.push(c);
      else if ('jwp'.indexOf(ch) >= 0) trucks['jwp'.indexOf(ch)] = c;
    });
    DIRS.forEach(function (d) {
      var to = new Int16Array(n);
      for (var c = 0; c < n; c++) { var x = c % W + d[0], y = (c / W | 0) + d[1]; to[c] = x < 0 || y < 0 || x >= W || y >= H ? -1 : y * W + x; }
      L.next.push(to);
    });
    L.start = trucks.concat([(1 << L.holes.length) - 1], boulders);
    return L;
  }

  function open(L, s, c) { return L.hole[c] >= 0 && (s[3] >> L.hole[c] & 1) === 1; }
  function truckAt(s, c) { return s[0] === c ? 0 : s[1] === c ? 1 : s[2] === c ? 2 : -1; }
  function boulderAt(s, c) { for (var i = 4; i < s.length; i++) if (s[i] === c) return i; return -1; }

  // Drive truck i one way until something stops it. Answers with the new state, or null if it can't go.
  // `trace`, if given, is filled in with what happened, for the drawing and the tests.
  // `ban` turns off one rule ('push', 'fill', 'jump', 'tow'), to prove that a puzzle needs it.
  function move(L, s, i, d, trace, ban) {
    var from = s[i], pos = from, to = L.next[d], steps = 0, stop = '', o = s, towed = -1, n, m, b;
    if (L.camp[from]) stop = 'parked';
    else if (open(L, s, from)) stop = 'stuck';
    while (!stop) {
      n = to[pos];
      if (n < 0) { stop = 'edge'; break; }
      if (L.rock[n]) { stop = 'rock'; break; }
      if (truckAt(o, n) >= 0) { stop = 'truck'; if (trace) trace.against = truckAt(o, n); break; }
      b = boulderAt(o, n);
      if (b > 0) {
        m = to[n];
        if (i !== WAGON || ban === 'push' || m < 0 || L.rock[m] || L.camp[m] || truckAt(o, m) >= 0 || boulderAt(o, m) > 0 || (ban === 'fill' && open(L, o, m))) { stop = 'boulder'; break; }
        if (o === s) o = s.slice();
        var fell = open(L, o, m);
        if (trace) trace.push.push({ step: steps, from: n, to: m, fell: fell });
        if (fell) { o[3] &= ~(1 << L.hole[m]); o[b] = GONE; } else o[b] = m;
      }
      if (open(L, o, n)) {
        if (L.gap[n]) {
          m = to[n];
          if (i !== JEEP || ban === 'jump' || m < 0 || L.rock[m] || truckAt(o, m) >= 0 || boulderAt(o, m) > 0 || (open(L, o, m) && L.gap[m])) { stop = 'gap'; break; }
          if (trace) trace.jumps.push(steps);
          pos = m; steps += 2;
        } else { pos = n; steps++; }
        if (open(L, o, pos)) stop = 'mud'; else if (L.camp[pos]) stop = 'camp';
        continue;
      }
      pos = n; steps++;
      if (L.camp[pos]) stop = 'camp';
    }
    if (trace) { trace.stop = stop; trace.steps = steps; trace.from = from; trace.to = pos; trace.truck = i; trace.dir = d; trace.towed = -1; }
    if (!steps) return null;
    if (o === s) o = s.slice();
    if (i === PICKUP && ban !== 'tow') {
      n = L.next[(d + 2) % 4][from];
      if (n >= 0) towed = truckAt(s, n);
      if (towed >= 0 && L.camp[n]) towed = -1; // Parked for good.
      if (towed >= 0) { if (trace) { trace.towed = towed; trace.pulled = open(L, s, n); } o[towed] = L.next[(d + 2) % 4][pos]; }
    }
    o[i] = pos;
    // Boulders are all alike, so keep them in order.
    for (var a = 5; a < o.length; a++) for (b = a; b > 4 && o[b] < o[b - 1]; b--) { m = o[b]; o[b] = o[b - 1]; o[b - 1] = m; }
    return o;
  }
  function trace() { return { push: [], jumps: [] }; }
  function won(L, s) { return L.camp[s[0]] === 1 && L.camp[s[1]] === 1 && L.camp[s[2]] === 1; }

  // Breadth first, so the first way found is the shortest. Answers { moves: [[truck, direction]...], seen }, with moves null
  // if there is no way, or `gaveUp` if it looked at `limit` positions first.
  function solve(L, from, limit, ban) {
    var start = from || L.start, seen = new Map(), list = [start], back = [-1], how = [-1], i, t, d;
    if (won(L, start)) return { moves: [], seen: 1 };
    seen.set(String.fromCharCode.apply(null, start), 0);
    for (i = 0; i < list.length; i++) {
      for (t = 0; t < 3; t++) for (d = 0; d < 4; d++) {
        var o = move(L, list[i], t, d, null, ban);
        if (!o) continue;
        var key = String.fromCharCode.apply(null, o);
        if (seen.has(key)) continue;
        seen.set(key, list.length); list.push(o); back.push(i); how.push(t * 4 + d);
        if (won(L, o)) { var moves = []; for (var k = list.length - 1; k > 0; k = back[k]) moves.unshift([how[k] >> 2, how[k] & 3]); return { moves: moves, seen: list.length }; }
      }
      if (limit && list.length > limit) return { moves: null, gaveUp: true, seen: list.length };
    }
    return { moves: null, seen: list.length };
  }

  home.TRAIL_SIM = { DIRS: DIRS, GONE: GONE, JEEP: JEEP, WAGON: WAGON, PICKUP: PICKUP, read: read, open: open, truckAt: truckAt, boulderAt: boulderAt, move: move, trace: trace, won: won, solve: solve };
})(typeof window === 'undefined' ? module.exports : window);
