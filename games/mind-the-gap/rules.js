// The rules of a game: what is on offer, who picks first, and who scores.
window.BAD_ROAD_RULES = (function () {
  'use strict';
  var SIM = window.BAD_ROAD_SIM, PIECES = window.BAD_ROAD_PIECES;
  var TARGET = 15, ROUNDS = 12, PICK = 20, PLACE = 30; // points to win, most rounds, then seconds to pick and to place. Seconds to finish are each map's own.

  // One more piece than there are drivers (two more in a big party), with at least one trap and one helper. Dynamite turns up when a trail is blocked, or now and then later on.
  // The more pieces on the trail (`built`), the more of it there is, and one stick becomes a big bomb when it's packed.
  var CROWDED = [8, 14, 20], PACKED = 16; // pieces for one, two and three sticks, and for the bomb
  function offers(drivers, round, hopeless, random, trail, built) {
    var list = [], count = drivers + (drivers > 5 ? 2 : 1), room = trail.len / 40; // a longer road holds more before it's crowded
    function odds(k) { return PIECES.on(trail, k).odds; }
    function draw(type) {
      var kinds = Object.keys(PIECES.KINDS).filter(function (k) { return odds(k) && (!type || PIECES.KINDS[k].type === type) && list.filter(function (o) { return o.kind === k; }).length < (count > 8 ? 3 : count > 4 ? 2 : 1); });
      var sum = kinds.reduce(function (s, k) { return s + odds(k); }, 0), at = random() * sum;
      for (var i = 0; i < kinds.length - 1 && (at -= odds(kinds[i])) > 0; i++);
      list.push({ kind: kinds[i], taken: false });
    }
    draw('trap'); draw('help');
    var sticks = Math.max(hopeless || round > 3 && random() < 0.35 ? 1 : 0, CROWDED.filter(function (n) { return built >= n * room; }).length);
    sticks = Math.min(sticks, count - 2);
    for (var s = 0; s < sticks; s++) list.push({ kind: !s && built >= PACKED * room ? 'bomb' : 'blast', taken: false });
    while (list.length < count) draw();
    for (var i = list.length - 1; i > 0; i--) { var j = Math.floor(random() * (i + 1)), o = list[i]; list[i] = list[j]; list[j] = o; }
    return list;
  }
  // Whoever is behind picks first.
  function order(points) { return points.map(function (p, i) { return i; }).sort(function (a, b) { return points[a] - points[b] || a - b; }); }

  // trucks: { done, at, dead, killer }, one per driver. Nobody scores if everybody gets through.
  function score(trucks) {
    var won = trucks.filter(function (t) { return t.done; }), all = won.length === trucks.length, none = !won.length;
    var out = { all: all, none: none, points: [], parts: [] }, first = won.slice().sort(function (a, b) { return a.at - b.at; })[0];
    trucks.forEach(function (t, i) {
      var parts = [];
      if (!all) {
        if (t.done) parts.push(['Finished', 3]);
        if (t.done && won.length === 1 && trucks.length > 2) parts.push(['Only one through', 1]);
        else if (t === first) parts.push(['First', 1]);
        var caught = trucks.filter(function (o, j) { return j !== i && o.dead && o.killer && o.killer.owner === i; }).length;
        if (caught) parts.push([caught === 1 ? 'Trapped a rival' : 'Trapped ' + caught + ' rivals', caught]);
      }
      out.parts.push(parts); out.points.push(parts.reduce(function (s, p) { return s + p[1]; }, 0));
    });
    return out;
  }

  // The game ends when someone has enough points and is alone in front, or when the rounds run out.
  function over(points, round) {
    var most = Math.max.apply(null, points);
    return round >= ROUNDS || most >= TARGET && points.filter(function (p) { return p === most; }).length === 1;
  }

  // A truck settled at the start line.
  function waiting(world) {
    var s = world.trail.start, t = SIM.truck(s[0] * SIM.CELL, s[1] * SIM.CELL - 30);
    for (var i = 0; i < 90; i++) SIM.step(t, 0, false, world, 0);
    t.t = 0; t.hard = 0;
    return t;
  }
  return { TARGET: TARGET, ROUNDS: ROUNDS, PICK: PICK, PLACE: PLACE, offers: offers, order: order, score: score, over: over, waiting: waiting };
})();
