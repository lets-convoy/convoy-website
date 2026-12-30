// The computer-driven trucks. A planner finds a way through by driving copies of a truck with the real physics,
// trying the most promising line first. The same planner tells whether a trail can still be finished.
window.BAD_ROAD_BOTS = (function () {
  'use strict';
  var SIM = window.BAD_ROAD_SIM, PIECES = window.BAD_ROAD_PIECES, C = SIM.CELL, BITE = 20; // steps per move, 1/6 s
  var MOVES = [[1, 0], [1, 1], [0, 0], [-1, 0], [0, 1], [-1, 1]];

  function Heap() { this.a = []; }
  Heap.prototype.push = function (n) { var a = this.a, i = a.length, p; a.push(n); while (i && a[p = (i - 1) >> 1].f > n.f) { a[i] = a[p]; i = p; } a[i] = n; };
  Heap.prototype.pop = function () {
    var a = this.a, top = a[0], n = a.pop(), i = 0, k;
    if (!a.length) return top;
    while ((k = i * 2 + 1) < a.length) { if (k + 1 < a.length && a[k + 1].f < a[k].f) k++; if (a[k].f >= n.f) break; a[i] = a[k]; i = k; }
    a[i] = n; return top;
  };

  // How far each cell is from the flag, going round whatever is solid: the way the planner leans. Climbing costs
  // more than falling, and open air more than staying near the ground.
  function field(world) {
    var trail = world.trail, W = trail.wide, H = trail.tall + 2, n = W * H, wall = new Uint8Array(n), near = new Uint8Array(n), far = new Float64Array(n).fill(1e5), heap = new Heap(), x, y;
    world.solids.forEach(function (s) {
      if (s.lift) return;
      for (y = Math.max(0, Math.floor((s.y0 + 20) / C)); y * C + 20 < s.y1 && y < H; y++)
        for (x = Math.max(0, Math.floor((s.x0 + 20) / C)); x * C + 20 < s.x1 && x < W; x++) wall[y * W + x] = 1;
    });
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) if (wall[y * W + x]) for (var up = 1; up <= 4 && y - up >= 0; up++) near[(y - up) * W + x] = 1;
    var g = world.goal;
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      var i = y * W + x, cx = x * C + 20, cy = y * C + 20;
      if (!wall[i] && cx >= g.x0 && cx <= g.x1 && cy >= g.y0 && cy <= g.y1) { far[i] = 0; heap.push({ f: 0, i: i }); }
    }
    while (heap.a.length) {
      var at = heap.pop();
      if (at.f > far[at.i]) continue;
      x = at.i % W; y = (at.i - x) / W;
      [[1, 0, 1], [-1, 0, 1], [0, 1, 1.8], [0, -1, 0.7]].forEach(function (d) { // [to the neighbor, what it costs to come back from there]
        var nx = x + d[0], ny = y + d[1], j = ny * W + nx;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || wall[j] || ny >= trail.water) return;
        if (d[1] > 0 && !near[at.i]) return; // No truck climbs through thin air.
        var f = at.f + d[2] * (near[j] ? 1 : 1.7);
        if (f < far[j]) { far[j] = f; heap.push({ f: f, i: j }); }
      });
    }
    return { W: W, H: H, far: far };
  }
  function ahead(world, t) {
    var m = world.field || (world.field = field(world));
    var x = Math.max(0, Math.min(m.W - 1, Math.floor(t.x / C))), y = Math.max(0, Math.min(m.H - 1, Math.floor(t.y / C)));
    var fx = t.x / C - x - 0.5, x2 = Math.max(0, Math.min(m.W - 1, x + (fx > 0 ? 1 : -1))), a = m.far[y * m.W + x], b = m.far[y * m.W + x2];
    if (a >= 1e5) a = m.far[Math.max(0, y - 1) * m.W + x];
    return b < 1e5 && a < 1e5 ? a + (b - a) * Math.abs(fx) : a;
  }

  // opts: limit (most moves to try), pad (how much room to leave around traps), mess (0 to 1, how odd a line to take), until (time limit)
  function Plan(world, truck, opts) {
    var big = Math.max(1, world.trail.len / 36); // A longer road takes more looking.
    this.world = world; this.opts = Object.assign({ pad: 4, mess: 0, until: world.limit - 3 }, opts);
    this.opts.limit = Math.round((this.opts.limit || 9000) * big);
    this.seen = {}; this.heap = new Heap(); this.tried = 0; this.over = false; this.moves = null; this.solved = false; this.time = 0;
    this.moving = world.solids.some(function (s) { return s.lift; }) || world.shots.length || world.elk.length;
    this.root = { t: SIM.copy(truck), f: 0, from: null, move: 0, hops: 0 };
    this.best = this.root; this.bestFar = ahead(world, truck);
    this.heap.push(this.root);
  }
  Plan.prototype.key = function (t) {
    return Math.round(t.x / 26) + ',' + Math.round(t.y / 24) + ',' + Math.round(t.vx / 130) + ',' + Math.round(t.vy / 170) + ',' + (t.rising ? 1 : 0) + (this.moving ? ',' + Math.round(t.t / 0.35) : '');
  };
  // Works for about `ms` milliseconds. True once it has an answer.
  Plan.prototype.run = function (ms) {
    var end = performance.now() + ms, o = this.opts, w = this.world, n, m, k, t, key;
    while (!this.over) {
      if (!this.heap.a.length || this.tried > o.limit) { this.finish(this.best); break; }
      n = this.heap.pop();
      for (m = 0; m < MOVES.length; m++) {
        if (MOVES[m][1] && !(n.t.ground > 0 || n.t.rising || n.t.vy > 0) ) continue;
        t = SIM.copy(n.t);
        // A new press needs a let-go first, or the truck won't jump again.
        if (MOVES[m][1] && n.move && MOVES[n.move - 1][1] && !t.rising) t.held = false;
        for (k = 0; k < BITE && !t.dead && !t.done; k++) SIM.step(t, MOVES[m][0], !!MOVES[m][1], w, o.pad);
        this.tried++;
        if (t.dead || t.t > o.until) continue;
        var c = { t: t, from: n, move: m + 1, hops: n.hops + (t.rising && !n.t.rising ? 1 : 0), f: 0 };
        if (t.done) { this.solved = true; this.time = t.at; this.finish(c); break; }
        key = this.key(t);
        if (this.seen[key]) continue;
        this.seen[key] = 1;
        var far = ahead(w, t);
        if (far < this.bestFar && t.wheels) { this.bestFar = far; this.best = c; }
        c.f = t.t + far * C / 400 * 1.7 + Math.max(0, t.y - 760) / 500 + c.hops * 0.12 + (o.mess ? Math.random() * o.mess : 0);
        this.heap.push(c);
      }
      if (performance.now() > end) break;
    }
    return this.over;
  };
  Plan.prototype.finish = function (n) {
    var list = [], path = [];
    for (; n && n.move; n = n.from) { list.unshift(n.move - 1); path.unshift([n.t.x, n.t.y, n.t.wheels]); }
    this.moves = list; this.path = path; this.over = true; this.heap = this.seen = this.best = null;
  };

  // How often a driver fluffs a jump, and by how much.
  var SKILL = { easy: { slip: 0.24, late: 13, mess: 0.7 }, normal: { slip: 0.12, late: 11, mess: 0.45 }, hard: { slip: 0.035, late: 8, mess: 0.25 } };

  // Drives one truck by a plan. Now and then it's late on a jump, and then has to think of something else.
  function Driver(world, truck, skill) {
    this.world = world; this.skill = SKILL[skill]; this.wait = Math.round(6 + Math.random() * 40);
    var t = SIM.copy(truck);
    for (var i = 0; i < this.wait; i++) SIM.step(t, 0, false, world, 0);
    this.moves = null; this.at = 0; this.slip = 0; this.next = null; this.held = false;
    this.plan = new Plan(world, t, { mess: this.skill.mess, pad: 3 + Math.random() * 6 });
  }
  // Called while the trucks wait at the start. True when ready.
  Driver.prototype.think = function (ms) {
    if (!this.plan) return true;
    if (this.plan.run(ms)) { this.moves = this.plan.moves; this.plan = null; return true; }
    return false;
  };
  Driver.prototype.read = function (state) { // The input for one step, from { at, slip, held }.
    var i = Math.floor(state.at / BITE), m = this.moves && this.moves[i] !== undefined ? MOVES[this.moves[i]] : [this.moves ? 0 : 1, 0], jump = !!m[1];
    state.at++;
    // Let go for one step before a second jump, as the planner does.
    if (jump && state.at % BITE === 1 && i && MOVES[this.moves[i - 1]][1] && !state.rising) jump = 'again';
    return [m[0], jump];
  };
  Driver.prototype.drive = function (t) {
    if (this.wait > 0) { this.wait--; return [0, false]; }
    var i = this.at / BITE;
    if (this.slip > 0) { this.slip--; if (!this.slip) this.lost = true; return [this.dir, false]; }
    if (this.moves && i % 1 === 0 && MOVES[this.moves[i]] && MOVES[this.moves[i]][1] && !(i && MOVES[this.moves[i - 1]][1]) && Math.random() < this.skill.slip) {
      this.slip = Math.round(this.skill.late * (0.5 + Math.random() * 0.8)); this.dir = MOVES[this.moves[i]][0];
    }
    if (this.moves && !this.next && i >= this.moves.length && t.wheels) this.lost = true; // Out of ideas: look again from here.
    if (this.lost && t.wheels) this.replan(t);
    var state = { at: this.at, rising: t.rising }, out = this.read(state);
    this.at = state.at; this.dir = out[0];
    return out;
  };
  // Plans again from where the truck will be shortly, and takes over from there.
  Driver.prototype.replan = function (t) {
    this.lost = false;
    var c = SIM.copy(t), state = { at: this.at }, ahead = this.slow ? 90 : 24;
    for (var i = 0; i < ahead && !c.dead; i++) { state.rising = c.rising; var m = this.read(state); if (m[1] === 'again') c.held = false; SIM.step(c, m[0], !!m[1], this.world, 0); }
    if (c.dead) { ahead = 1; c = SIM.copy(t); SIM.step(c, 0, false, this.world, 0); this.moves = []; this.at = 0; }
    this.next = { plan: new Plan(this.world, c, { limit: 4000, pad: 3, mess: 0.2, until: this.world.limit - 0.5 }), in: ahead };
  };
  Driver.prototype.tick = function (t, ms) { // Between steps: carry on thinking.
    var n = this.next;
    if (!n) return;
    n.plan.run(ms);
    if (--n.in > 0) return;
    if (n.plan.over) { this.moves = n.plan.moves; this.at = 0; this.next = null; this.slow = false; }
    else { this.next = null; this.lost = this.slow = true; }
  };

  // Choosing: traps when in front or level, a mix otherwise. Which of the offers to take.
  // The more there is on the trail (`count` pieces), the keener they are on dynamite.
  function choose(offers, hopeless, count) {
    var best = -1, score = -1, crowd = Math.min(1.2, Math.max(0, ((count || 0) - 6) * 0.08));
    offers.forEach(function (o, i) {
      if (o.taken) return;
      var type = PIECES.KINDS[o.kind].type, s = Math.random() + (type === 'trap' ? 0.45 : type === 'tool' ? (hopeless ? 2 : crowd - 0.3) : hopeless ? 0.8 : 0.1);
      if (s > score) { score = s; best = i; }
    });
    return best;
  }
  // Finds a spot on or near the line the trucks take that is awkward but still leaves a way through.
  function Placer(trail, pieces, kind, path, start) {
    this.trail = trail; this.pieces = pieces; this.kind = kind; this.path = path && path.length ? path : null; this.start = start;
    this.tries = 0; this.found = 0; this.score = -1; this.plan = null; this.spot = null; this.best = null; this.over = false;
  }
  Placer.prototype.guess = function () {
    var kind = this.kind, k = PIECES.KINDS[kind], turn = k.turns > 1 && Math.random() < 0.5 ? 1 : 0, s = PIECES.size(kind, turn), x, y;
    if (k.type === 'tool') { // Of a few spots, the one that clears the most.
      var most = null;
      for (var i = 0; i < 4 && this.pieces.length; i++) {
        var r = PIECES.rect(this.pieces[Math.floor(Math.random() * this.pieces.length)]);
        var spot = PIECES.fit(this.trail, this.pieces, kind, r.x + (r.w - s.w) / 2, r.y + (r.h - s.h) / 2, 0);
        if (spot.ok && (!most || spot.hits.length > most.hits.length)) most = spot;
      }
      return most;
    }
    for (var n = 0; n < 200; n++) {
      var at = this.path && n < 50 && Math.random() < 0.85 ? this.path[Math.floor(Math.random() * this.path.length)] : [Math.random() * this.trail.wide * C, (Math.random() * (this.trail.tall - 8) + 4) * C];
      x = at[0] / C - s.w / 2; y = at[1] / C - s.h / 2;
      if (k.ground || k.sits) y -= 1;
      else if (kind === 'slide') y -= 5 + Math.random() * 3;
      else if (kind === 'weed') { turn = Math.random() < 0.7 ? 1 : 0; x += turn ? 5 + Math.random() * 6 : -6; }
      else if (k.type === 'help') { x += Math.random() * 6 - 3; y += Math.random() * 5 - 2; }
      var f = PIECES.fit(this.trail, this.pieces, kind, x, y, turn, k.sits && Math.random() < 0.65);
      if (f.ok) return f;
    }
    return null;
  };
  Placer.prototype.run = function (ms) {
    var end = performance.now() + ms;
    while (!this.over && performance.now() < end) {
      if (!this.plan) {
        this.spot = this.guess();
        if (!this.spot) { this.over = true; break; }
        if (!this.best) this.best = this.spot;
        var gone = this.spot.hits || [], next = this.pieces.filter(function (p) { return gone.indexOf(p) < 0; }).concat(Object.assign({ id: 1 + this.pieces.length, owner: 9 }, this.spot));
        this.plan = new Plan(PIECES.world(this.trail, next), this.start, { limit: 3000 });
      }
      if (this.plan.run(end - performance.now())) {
        this.tries++;
        // Of up to three spots that leave a way through, a trap goes wherever the way through takes longest to find.
        if (this.plan.solved && this.plan.tried > this.score) { this.best = this.spot; this.score = this.plan.tried; this.found++; }
        this.plan = null;
        if (this.tries > 5 || this.found && (this.found > 2 || PIECES.KINDS[this.kind].type !== 'trap')) this.over = true;
      }
    }
    return this.over;
  };

  return { Plan: Plan, Driver: Driver, Placer: Placer, choose: choose, MOVES: MOVES, BITE: BITE };
})();
