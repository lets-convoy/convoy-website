// Joining a circuit's stages into one trip: the road from one finish to the next start. No drawing in here, and no chance, so every screen gets the same road.
//   var J = HOT_JOINED.make(stageA, roadA, stageB)    roadA is as drawn, which may already have been moved
//   J.road      from just before A's finish, through a cutting with a double bend, to just past B's start. For drawing
//   J.rules     the same road for the rules, with banks all the way, so nobody can fall off
//   J.next      B's road, moved so it carries on where the cutting ends. For drawing. B's own rules never see it
//   J.stage     what the rules need to know: no clock that counts, no road falling away
//   J.from, J.to   where the cutting starts and ends, in points of J.road. `middle` is where neither end can be seen, in meters
//   J.near, J.far  add these to a place on A's or B's road, to get it on J.road
window.HOT_JOINED = (function () {
  'use strict';
  var ROAD = window.CONVOY_ROAD, DS = ROAD.DS, TAIL = 100, LONG = 240, HEAD = 60, SIGNS = [1, -1], TURNS = [[80, 80], [95, 80], [80, 95], [105, 105], [70, 100], [100, 70]], SETS = ['x', 'y', 'z', 'th', 'k', 'g', 'w', 'drop', 'wall', 'bridge', 'half', 'flow', 'gap', 'on', 'face', 'step'];
  // The cutting: straight on past the camp, down round one bend, up round the other, and out. It adds up to LONG points
  function cutting(a, b) { return { id: 'cutting', road: [[30, 0, 0, { wall: 1, wide: 5.6 }], [130, a, -3], [130, -b, -1]], after: [[50, 0, 1.5], [100, 0, 2.5]] }; }
  // The same road somewhere else: turned by `turn`, and starting at x, y, z
  function moved(stage, turn, x, y, z) {
    var r = ROAD.build(stage), c = Math.cos(turn), s = Math.sin(turn), x0 = r.x[0], y0 = r.y[0], z0 = r.z[0];
    for (var i = 0; i < r.n; i++) { var dx = r.x[i] - x0, dz = r.z[i] - z0; r.x[i] = x + dx * c - dz * s; r.z[i] = z + dx * s + dz * c; r.y[i] += y - y0; r.th[i] += turn; } r.turn = turn; r.up = y - y0; return r;
  }
  function after(end, stage) { var i = end.n - 1; return moved(stage, end.th[i], end.x[i], end.y[i], end.z[i]); }
  // How near two roads come to each other, looking only at every few points
  function gap(a, a0, a1, b, b0, b1) { var least = 1e9; for (var i = a0; i < a1; i += 6) for (var j = b0; j < b1; j += 6) { var x = a.x[i] - b.x[j], z = a.z[i] - b.z[j]; least = Math.min(least, x * x + z * z); } return Math.sqrt(least); }

  // Can these two be joined? Not after a stage that ends somewhere of its own, like in a river
  function can(a, b) { return !!a && !!b && !a.after && !(a.road.concat(b.road)).some(function (p) { return p[3] && p[3].gag; }); }
  // Which cutting: whichever keeps farthest from the rest of both roads. Worked out with A where its own rules have it, so it's the same
  // cutting on every device, wherever each one has drawn the road. A generator, since trying them all takes a moment
  var picked = {};
  function* picking(A, B) {
    var key = A.id + '>' + B.id, a, most = -1, best = null; if (picked[key]) return picked[key]; a = ROAD.build(A); yield;
    for (var n = 0; n < TURNS.length; n++) for (var q = 0; q < 2; q++) {
      var t = TURNS[n], turns = [t[0] * SIGNS[q], t[1] * SIGNS[q]], c = after(a, cutting(turns[0], turns[1])), mid = after(c, B);
      var room = Math.min(200, gap(c, 20, c.n, a, 0, a.n - 90), gap(c, 0, c.n - 20, mid, 90, mid.n), gap(a, a.n - 90, a.n, mid, 0, 200)) - n; if (room > most + 1) { most = room; best = turns; }
      yield;
    }
    return (picked[key] = { turns: best, room: most });
  }
  function run(go) { var was; do was = go.next(); while (!was.done); return was.value; }
  function make(A, a, B) { return run(making(A, a, B)); }
  function* making(A, a, B) {
    var best = yield* picking(A, B);
    var c = after(a, cutting(best.turns[0], best.turns[1])), b = after(c, B), total = TAIL + LONG + HEAD + 1, road = whole(), rules = whole(); for (var i = 0; i < total; i++) { rules.wall[i] = 1; rules.drop[i] = 0; rules.bridge[i] = 0; rules.step[i] = 0; rules.face[i] = 0; }
    function whole() {
      var r = ROAD.build({ id: 'cutting', road: [[(total - 1) * DS - ROAD.LEAD - 150, 0, 0]] }); r.base = a.base;
      for (var i = 0; i < total; i++) { var from = i < TAIL ? a : i <= TAIL + LONG ? c : b, j = i < TAIL ? a.n - 1 - TAIL + i : i <= TAIL + LONG ? i - TAIL : i - TAIL - LONG; SETS.forEach(function (k) { r[k][i] = from[k][j]; }); if (from === c) r.on[i] = i < TAIL + LONG / 2 ? a.base : b.base; }
      // Widths meet gradually
      var w = Array.prototype.slice.call(r.w); for (i = TAIL; i < TAIL + LONG; i++) { var k = Math.min(1, (i - TAIL) / 20), q = Math.min(1, (TAIL + LONG - i) / 20); r.w[i] = Math.min(k, q) * w[i] + (1 - Math.min(k, q)) * (k < 1 ? w[TAIL - 1] : w[TAIL + LONG + 1]); }
      r.gaps = []; r.bends = []; r.steps = []; r.haul = 0; r.start = TAIL * DS; r.finish = (TAIL + LONG) * DS - 60; return r;
    }
    return { a: A, b: B, stage: { id: 'cutting', look: A.look, link: true, crumble: 0, road: [], things: [], on: A.on }, road: road, rules: rules, next: b, cut: c, from: TAIL, to: TAIL + LONG, middle: (TAIL + LONG / 2 - 6) * DS, near: (TAIL - a.n + 1) * DS, far: (TAIL + LONG) * DS, room: best.room };
  }

  // ---------- Driving it ----------

  // Whoever lets go of everything for NAP seconds is driven, and so is everyone after LATE. Nobody waits longer than LIMIT
  var NAP = 3, LATE = 30, LIMIT = 60, SLOTS = ['x', 'v', 'head', 'course', 'steer', 'slip', 'heat', 'boil'];
  // The drive from A's finish to B's grid, as a race with nothing at stake: no clock, no crumbling, no places. It's over when everyone is in line.
  //   was: A's race, just finished, or null to start from the arch. next: B's race, waiting to start, which says where everyone lines up
  //   o: what the race itself was made with
  function link(J, was, next, o) {
    var SIM = window.HOT_SIM, STEP = SIM.STEP, s = new SIM.Sim(J.stage, { road: J.rules, players: o.players, who: o.who, kinds: o.kinds, paints: o.paints, guest: o.guest }), tell = s.tell, mate = s.mate, arch = J.near + (was ? was.road.finish : J.b ? ROAD.build(J.a).finish : 0), back = 0;
    s.link = J; s.time = 0; s.front = -1e9; s.rush = 0; s.next = next;
    s.seats = next.trucks.map(function (t) { return { s: t.s + J.far, x: t.x }; });
    s.trucks.map(function (t) { return { t: t, q: was && was.trucks[t.i] }; }).sort(function (a, b) { return (b.q ? b.q.out ? -1 : b.q.s : 0) - (a.q ? a.q.out ? -1 : a.q.s : 0) || a.t.i - b.t.i; }).forEach(function (p) {
      var t = p.t, q = p.q, at = q && !q.out ? q.s + J.near : 0;
      // Whoever is still a way back, or went down with the road, joins on behind
      if (at > arch - 6) { t.s = at; SLOTS.forEach(function (k) { t[k] = q[k]; }); t.boil = 0; } else { t.s = Math.max(3, arch - 8 - back * 8); t.x = back % 2 ? 1.8 : -1.8; t.v = 12; back++; }
      t.home = 0; t.y = J.rules.get('y', t.s);
    });
    s.tell = function (type, e) { if (type !== 'home' && type !== 'count') tell.call(s, type, e); };
    s.crumble = s.caught = s.animals = function () {};
    s.input = function (t) {
      var i = t.input; t.nap = i.gas || i.push || i.brake || i.steer ? 0 : (t.nap || 0) + STEP;
      if (t.home || t.driver < 0 || t.quiet || t.nap > NAP || s.time > LATE) return s.mate(t, t.how || SIM.RIVALS[1]); t.pace = 1; return i;
    };
    // Down the middle, past whoever is in line already, then over to its own place
    s.mate = function (t, how) {
      if (!t.home) return mate.call(s, t, how); var seat = s.seats[t.i], room = seat.s - t.s;
      return { steer: s.aim(t, room > 15 ? 0 : seat.x, 6 + t.v * 0.4), brake: t.v > Math.max(0, room) * 0.55 + 0.6, gas: room > 0.6 && t.v < Math.min(17, 1.5 + room * 0.5), push: false };
    };
    // The last bit is eased, so everyone stands straight
    function settle(t) {
      var seat = s.seats[t.i], room = seat.s - t.s; t.safe = 1; if (Math.abs(room) > 2.5 && room > 0) return; var k = STEP * 4; t.v *= 1 - k; t.s += room * k * 0.6; t.x += (seat.x - t.x) * k; t.head -= t.head * k; t.course = t.head; t.steer -= t.steer * k; t.slip = 0;
      if (Math.abs(room) < 0.1 && Math.abs(seat.x - t.x) < 0.1 && t.v < 0.3) t.still = true;
    }
    s.line = function () { s.trucks.forEach(function (t) { var seat = s.seats[t.i]; t.s = seat.s; t.x = seat.x; t.v = t.head = t.course = t.steer = t.slip = 0; t.home = t.home || s.time || 1; t.still = true; t.y = J.rules.get('y', t.s); }); };
    s.step = function () {
      if (s.over) return; s.time += STEP; s.players.forEach(function (p) { p.honk = Math.max(0, p.honk - STEP); });
      s.trucks.forEach(function (t) { s.drive(t, t.does = s.input(t)); if (t.home && !t.far) settle(t); }); s.touch();
      if (s.guest) return; if (s.skip || s.time > LIMIT) s.line(); if (s.skip || s.trucks.every(function (t) { return t.far ? t.s > s.seats[t.i].s - 1 && t.v < 0.5 : t.still; })) { s.over = 'done'; tell.call(s, 'over'); }
    };
    return s;
  }
  return { can: can, make: make, making: making, link: link, moved: moved, gap: gap };
})();
