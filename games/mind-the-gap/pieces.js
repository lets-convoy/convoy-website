// The pieces players place. Sizes are in cells. `ground` pieces drop onto whatever is below them, and the rest can hang in the air.
// `sits` pieces can hang too, but the computer mostly stands them on something.
// `turns` is how many ways a piece can face. build() adds the piece to the world in sim.js's terms,
// from numbers here (such as `speed`) that a stage can change.
// To add one: an entry here, a picture in draw.js, and its place in the offers (`odds`).
window.BAD_ROAD_PIECES = (function () {
  'use strict';
  var SIM = window.BAD_ROAD_SIM, C = SIM.CELL;
  // Each trail keeps a box clear at the start and at the flag (`keep`, in maps.js), so nobody is trapped at either end.

  var KINDS = {
    log: { name: 'Log', type: 'help', w: 5, h: 1, turns: 2, odds: 3, about: 'Drive on it, or stand it up as a wall',
      build: function (p, W, x, y, w, h, k) { W.solids.push(SIM.solid(p.turn ? SIM.box(x + 8, y, 24, h) : SIM.box(x, y, w, 24), { piece: p })); } },
    ramp: { name: 'Ramp', type: 'help', w: 3, h: 1, turns: 2, sits: true, odds: 2, about: 'Hit it fast to fly further',
      build: function (p, W, x, y, w, h, k) { W.solids.push(SIM.solid(p.turn ? [x, y, x + w, y + h, x, y + h] : [x + w, y, x + w, y + h, x, y + h], { piece: p })); } },
    boulder: { name: 'Boulder', type: 'help', w: 2, h: 2, turns: 1, odds: 2, about: 'A step up, or something in the way',
      build: function (p, W, x, y, w, h, k) { W.solids.push(SIM.solid([x + 12, y, x + 68, y, x + 80, y + 22, x + 78, y + h, x + 2, y + h, x, y + 22], { piece: p, slick: k.slick })); } },
    lift: { name: 'Winch lift', type: 'help', w: 4, h: 5, turns: 1, odds: 2, about: 'A deck on a cable that goes up and down',
      build: function (p, W, x, y, w, h, k) {
        W.solids.push(SIM.solid(SIM.box(x, y + h - 20, w, 20), { piece: p, lift: { rise: h - C, period: 5, phase: p.id % 4 * 1.25, x: 0, y: 0, vx: 0, v: 0 } })); } },
    eagle: { name: 'Eagle nest', type: 'help', w: 2, h: 2, turns: 2, sits: true, odds: 3, about: 'Ride on an eagle’s back, or get pushed off a ledge', speed: 170, back: 4,
      build: function (p, W, x, y, w, h, k) {
        var back = k.back * C, fly = { fly: true, dx: p.turn ? -1 : 1, speed: k.speed, range: 0, deep: 30, delay: p.id % 5 * 0.2, x: 0, y: 0, vx: 0, v: 0 };
        W.solids.push(SIM.solid(SIM.box(x + 4, y + h - 22, w - 8, 22), { piece: p }));
        W.solids.push(SIM.solid(SIM.box(x + (w - back) / 2, y + h - 52, back, 30), { piece: p, lift: fly })); // Longer than its nest.
        W.birds.push({ piece: p, x: x + w / 2, y: y + h - 52, back: back, fly: fly }); } },
    spring: { name: 'Leaf spring', type: 'help', w: 2, h: 1, turns: 1, sits: true, odds: 2, about: 'Throws trucks high in the air',
      build: function (p, W, x, y, w, h, k) { W.zones.push({ kind: 'spring', piece: p, x0: x + 4, x1: x + w - 4, y0: y + h - 16, y1: y + h }); } },
    cactus: { name: 'Cactus', type: 'trap', w: 1, h: 2, turns: 1, sits: true, odds: 3, about: 'Don’t touch it', hit: 'hit a cactus',
      build: function (p, W, x, y, w, h, k) { W.spikes.push({ piece: p, x0: x + 10, x1: x + w - 10, y0: y + 12, y1: y + h, tangles: k.tangles }); } },
    weed: { name: 'Tumbleweeds', type: 'trap', w: 2, h: 1, turns: 2, odds: 3, about: 'Blow across until they hit something', hit: 'hit by a tumbleweed', speed: 300, r: 15,
      build: function (p, W, x, y, w, h, k) {
        var dx = p.turn ? -1 : 1, from = dx > 0 ? x + w - 10 : x + 10;
        W.solids.push(SIM.solid(SIM.box(x, y, w, h), { piece: p }));
        W.shots.push({ kind: 'weed', piece: p, x: from, y: y + h / 2, dx: dx, dy: 0, speed: k.speed, accel: 0, r: k.r, period: 2.6, wait: 0.5, phase: SIM.turnOf(p.id, 2.6), range: 0, hop: k.hop, wave: k.wave, grow: k.grow, flings: k.flings }); } },
    slide: { name: 'Rockslide', type: 'trap', w: 2, h: 1, turns: 1, odds: 3, about: 'Drops a rock every few seconds', hit: 'hit by a rock', accel: 1100, r: 20, period: 2.8, wait: 0.9,
      build: function (p, W, x, y, w, h, k) {
        W.solids.push(SIM.solid(SIM.box(x, y, w, 14), { piece: p }));
        W.shots.push({ kind: 'rock', piece: p, x: x + w / 2, y: y + 32, dx: 0, dy: 1, speed: 0, accel: k.accel, r: k.r, period: k.period, wait: k.wait, phase: SIM.turnOf(p.id, k.period), range: 0, dumps: k.dumps }); } },
    mud: { name: 'Mud', type: 'trap', w: 4, h: 1, turns: 1, ground: true, odds: 2, about: 'Slow, and hard to jump from', hit: 'got stuck', top: 0.42, jump: 0.76,
      build: function (p, W, x, y, w, h, k) { W.zones.push({ kind: 'mud', piece: p, top: k.top, jump: k.jump, sinks: k.sinks, x0: x + 4, x1: x + w - 4, y0: y + h - 6, y1: y + h }); } },
    elk: { name: 'Elk', type: 'trap', w: 2, h: 2, turns: 1, ground: true, odds: 2, about: 'Wanders about and kicks', hit: 'got too close', speed: 62, kick: [560, 430],
      build: function (p, W, x, y, w, h, k) { W.elk.push({ piece: p, x0: x + 28, x1: x + w - 28, y: y + h, speed: k.speed, phase: p.id * 37 % 90, kick: k.kick, bites: k.bites }); } },
    blast: { name: 'Dynamite', type: 'tool', w: 3, h: 3, turns: 1, odds: 0, about: 'Clears away what others have built', build: function () {} },
    bomb: { name: 'Big bomb', type: 'tool', w: 7, h: 7, turns: 1, odds: 0, about: 'Clears a huge area. Only when the trail is packed', build: function () {} }
  };

  // A piece as a stage has it: the entry above, with that stage's name, look, odds and ways from trails.js.
  function on(trail, kind) { return Object.assign({ look: kind }, KINDS[kind], (window.BAD_ROAD_KITS[trail.theme] || {})[kind]); }
  function size(kind, turn) { var k = KINDS[kind]; return kind === 'log' && turn ? { w: k.h, h: k.w } : { w: k.w, h: k.h }; }
  function rect(p) { var s = size(p.kind, p.turn); return { x: p.x, y: p.y, w: s.w, h: s.h }; }
  function meet(a, b) { return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h; }
  function kept(trail) { return trail.keep.map(function (k) { return { x: k[0], y: k[1], w: k[2], h: k[3] }; }); }
  function land(trail) {
    return trail.ground.map(function (g) { return { x: g[0], y: g[1], w: g[2], h: 80 }; }).concat(trail.blocks.map(function (b) { return { x: b[0], y: b[1], w: b[2], h: b[3] }; }), trail.slabs.map(function (s) { return { x: s[0], y: s[1], w: s[2], h: 1, thin: true }; }),
      trail.slopes.map(function (s) { return { x: Math.min(s[0], s[0] + s[2]), y: s[1], w: Math.abs(s[2]), h: s[3], slope: true }; }));
  }
  // Flat tops that a ground piece can stand on.
  function tops(trail, pieces) {
    return land(trail).filter(function (r) { return !r.slope; }).concat(pieces.filter(function (p) { return p.kind === 'log' && !p.turn || p.kind === 'boulder' || p.kind === 'slide' || p.kind === 'weed'; }).map(rect));
  }

  // Where a piece held at x, y would go: ground pieces drop to the surface below. `ok` says if it may go there.
  // `drop` stands any piece on the surface below.
  function fit(trail, pieces, kind, x, y, turn, drop) {
    var s = size(kind, turn), k = KINDS[kind], out = { kind: kind, x: Math.round(x), y: Math.round(y), turn: turn || 0, ok: true };
    out.x = Math.max(1, Math.min(trail.wide - 1 - s.w, out.x)); out.y = Math.max(2, Math.min(trail.tall - 2 - s.h, out.y));
    if (k.ground || drop) {
      var rests = [], list = tops(trail, pieces);
      for (var c = out.x; c < out.x + s.w; c++) {
        var best = 99;
        list.forEach(function (r) { if (c >= r.x && c < r.x + r.w && r.y >= out.y + 1 && r.y < best) best = r.y; });
        rests.push(best);
      }
      if (rests.some(function (r) { return r !== rests[0]; }) || rests[0] > trail.tall - 2) { out.ok = false; out.why = 'Needs flat ground below'; return out; }
      out.y = rests[0] - s.h;
    }
    var me = { x: out.x, y: out.y, w: s.w, h: s.h };
    function blocked() { return land(trail).some(function (r) { return meet(me, r); }) || pieces.some(function (p) { return meet(me, rect(p)); }); }
    // Held a little too low, it steps up onto the surface.
    if (k.sits && blocked()) { me.y--; if (me.y > 1 && !blocked()) out.y = me.y; else me.y++; }
    if (k.type === 'tool') {
      out.hits = pieces.filter(function (p) { return meet(me, rect(p)); });
      if (!out.hits.length && pieces.length) { out.ok = false; out.why = 'Nothing to clear here'; }
      return out;
    }
    var near = kept(trail).map(function (k) { return meet(me, k); });
    if (near[0] || near[1]) { out.ok = false; out.why = near[0] ? 'Too close to the start' : 'Too close to the finish'; }
    else if (blocked()) { out.ok = false; out.why = 'Something’s in the way'; }
    return out;
  }

  // Everything on the trail, ready to drive.
  function world(trail, pieces) {
    var W = { solids: [], zones: [], elk: [], spikes: [], shots: [], birds: [], near: [], goal: trail.goal, limit: trail.limit, floor: trail.water * C + 20, trail: trail, pieces: pieces, grip: trail.grip || 1 };
    land(trail).forEach(function (r) { if (!r.slope) W.solids.push(SIM.solid(SIM.box(r.x * C, r.y * C, r.w * C, r.thin ? 26 : r.h * C))); });
    trail.slopes.forEach(function (s) {
      var x = s[0] * C, y = s[1] * C, w = s[2] * C, h = s[3] * C;
      W.solids.push(SIM.solid(w > 0 ? [x + w, y, x + w, y + h, x, y + h] : [x + w, y, x, y + h, x + w, y + h]));
    });
    pieces.forEach(function (p) { var r = rect(p); if (KINDS[p.kind]) KINDS[p.kind].build(p, W, r.x * C, r.y * C, r.w * C, r.h * C, on(trail, p.kind)); });
    SIM.join(W.solids);
    var still = W.solids.filter(function (s) { return !s.lift; });
    // Nothing thrown or flown gets into the start or the finish either.
    var walls = still.concat(kept(trail).map(function (k) { return { x0: k.x * C, y0: k.y * C, x1: (k.x + k.w) * C, y1: (k.y + k.h) * C }; }));
    // How far each throw goes before something solid, the start or the finish stops it.
    W.shots.forEach(function (h) {
      h.range = h.dx > 0 ? trail.wide * C - h.x : h.dx < 0 ? h.x : W.floor + 30 - h.y;
      walls.forEach(function (s) {
        if (s.piece === h.piece) return;
        if (h.dx) { if (s.y0 < h.y + h.r - 3 && s.y1 > h.y - h.r + 3) { var gap = h.dx > 0 ? s.x0 - h.x : h.x - s.x1; if (gap > -h.r) h.range = Math.min(h.range, gap - h.r); } }
        else if (s.x0 < h.x + h.r - 3 && s.x1 > h.x - h.r + 3 && s.y0 > h.y - 10) h.range = Math.min(h.range, s.y0 - h.y - h.r);
      });
      h.range = Math.max(0, h.range);
    });
    // Eagles fly up to 16 cells, and leave room for a truck so they never crush one against a wall.
    W.birds.forEach(function (b) {
      var f = b.fly, half = b.back / 2, nose = b.x + f.dx * half;
      f.range = Math.min(16 * C, f.dx > 0 ? trail.wide * C - nose : nose);
      walls.forEach(function (s) {
        if (s.piece === b.piece || s.y0 > b.y + 27 || s.y1 < b.y + 3) return;
        var gap = f.dx > 0 ? s.x0 - nose : nose - s.x1; if (gap > -half) f.range = Math.min(f.range, gap - 90);
      });
      f.range = Math.max(0, f.range);
    });
    // Elk wander up to three cells each way along level ground.
    var flats = tops(trail, pieces), blocks = land(trail).concat(pieces.filter(function (p) { return p.kind !== 'mud' && p.kind !== 'elk'; }).map(rect));
    W.elk.forEach(function (e) {
      var row = Math.round(e.y / C), from = e.piece.x, to = from + 2;
      function clear(c) {
        return !kept(trail).some(function (k) { return meet({ x: c, y: row - 2, w: 1, h: 2 }, k); }) && flats.some(function (r) { return r.y === row && c >= r.x && c < r.x + r.w; }) && !blocks.some(function (r) { return meet({ x: c, y: row - 2, w: 1, h: 2 }, r); });
      }
      for (var n = 0; n < 3 && clear(from - 1); n++) from--;
      for (n = 0; n < 3 && clear(to); n++) to++;
      e.x0 = from * C + 28; e.x1 = to * C - 28;
    });
    return W;
  }

  return { KINDS: KINDS, on: on, land: land, size: size, rect: rect, fit: fit, world: world };
})();
