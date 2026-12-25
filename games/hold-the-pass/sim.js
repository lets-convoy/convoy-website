// The rules of Hold the Pass, with no drawing or input in them. game.js steps this and draws it.
// Cells are numbered y * N + x. The summit is cell 0, at the back of the board, and trucks start at the front.
(function (root) {
  'use strict';
  var N = 9, SUMMIT = 0, FLAGS = 10, WAVES = 20;

  // What the mountain can place. Every piece except the river blocks the way.
  // reach is in cells, every in seconds, and hit is the grit it takes. Each level multiplies hit by 1.75.
  var PIECES = {
    peak: { name: 'Peak', cost: 10, top: 1, tip: 'Blocks the way, so trucks have to go around. Build walls to make the trail longer.' },
    river: { name: 'River', cost: 25, top: 3, slow: [0.55, 0.45, 0.36], drain: 5, tip: 'Trucks can cross, but it slows them and wears them down. Joined rivers run stronger.' },
    weed: { name: 'Tumbleweeds', short: 'Weeds', cost: 30, top: 3, reach: 2.3, every: 0.95, hit: 6.3, speed: 5.5, tip: 'Sends tumbleweeds at the lead truck, one after another.' },
    elk: { name: 'Elk', cost: 45, top: 3, reach: 1.7, every: 4.5, hit: 9, hold: [1.5, 2, 2.6], tip: 'An elk steps out and stops a truck until it moves on. Everyone behind has to wait.' },
    ledge: { name: 'Rockslide', short: 'Rocks', cost: 55, top: 3, reach: 2.8, every: 3.1, hit: 27, speed: 3.6, splash: 0.85, tip: 'Rolls a boulder that hits every truck near where it lands.' },
    storm: { name: 'Snowstorm', short: 'Storm', cost: 70, top: 3, reach: 1.9, drain: 10, slow: [0.8, 0.72, 0.64], tip: 'Slows and wears down every truck around it, all the time.' }
  };
  var ORDER = ['peak', 'river', 'weed', 'elk', 'ledge', 'storm'];

  // grit is how much a truck can take. pay is the power for stopping it, and flags is what it plants at the summit.
  var TRUCKS = {
    j: { name: 'Jeep', grit: 46, speed: 1, pay: 6, flags: 1 },
    b: { name: 'Buggy', grit: 25, speed: 1.5, pay: 5, flags: 1, pass: true },
    p: { name: 'Pickup', grit: 74, speed: 0.95, pay: 8, flags: 1 },
    w: { name: 'Wagon', grit: 130, speed: 0.75, pay: 11, flags: 1 },
    t: { name: 'Tow truck', grit: 115, speed: 0.85, pay: 14, flags: 1, tow: true },
    r: { name: 'Expedition truck', grit: 560, speed: 0.5, pay: 45, flags: 3 }
  };
  var CONVOYS = ['jjj', 'jpj', 'jpjp', 'bbbb', 'jpwjp', 'wtjj', 'bbbbppp', 'wwtwj', 'jpwjpwt', 'rjj', 'bbbbbbbbb', 'pptppwpp',
    'wwwtwwww', 'bbbbppppjjjj', 'rtwwj', 'jpwtjpwtjpw', 'bbbbbbbwwtww', 'wwtwwtwwpp', 'rtrbbbbb', 'rwtwrtwwr'];
  var NEWS = { 1: 'Three trucks want your summit.', 4: 'Buggies: quick, and they pass everyone.', 6: 'Tow trucks get broken-down trucks going again.', 10: 'An expedition truck. It plants three flags.', 20: 'The last convoy before winter.' };

  // Starts are where trails begin. Stones and lakes were there before you.
  var MAPS = [
    { id: 'ophir', name: 'Ophir Pass', note: 'One trail up', power: 175, starts: [80], stones: [20, 42, 58], lakes: [] },
    { id: 'mesa', name: 'Red Mesa', note: 'Two trails up', power: 145, starts: [44, 76], stones: [22, 30, 50], lakes: [] },
    { id: 'winter', name: 'Winter Ridge', note: 'A river runs through it', power: 115, starts: [80], stones: [12, 34, 60, 64], lakes: [38, 39, 40, 41] }
  ];

  // Between equally short routes, drivers keep towards the middle and wander a little.
  var LEAN = [];
  for (var i = 0; i < N * N; i++) LEAN.push(0.008 * Math.abs(i % N - ((i / N) | 0)) + 0.03 * (Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1));

  function near(c) {
    var x = c % N, y = (c / N) | 0, out = [];
    if (x) out.push(c - 1); if (y) out.push(c - N); if (x < N - 1) out.push(c + 1); if (y < N - 1) out.push(c + N);
    return out;
  }

  function convoy(n) {
    if (n <= WAVES) return CONVOYS[n - 1];
    var out = '', kinds = 'wpbtwrwpbt', size = 9 + Math.floor((n - WAVES) * 0.8);
    for (var i = 0; i < size; i++) out += kinds[(i * 3 + n) % kinds.length];
    return out;
  }
  function toughness(n) { return 0.85 + 0.07 * (n - 1) + 0.0135 * (n - 1) * (n - 1); }

  function Sim(map) {
    this.map = map; this.time = 0; this.wave = 0; this.power = map.power; this.flags = 0; this.score = 0; this.stopped = 0;
    this.board = {}; this.trucks = []; this.shots = []; this.queue = []; this.events = []; this.marks = [];
    this.rumble = 0; this.over = ''; this.running = false; this.through = 0;
    var b = this.board;
    map.stones.forEach(function (c) { b[c] = { kind: 'stone', cell: c, fixed: true, level: 1 }; });
    map.lakes.forEach(function (c) { b[c] = { kind: 'river', cell: c, fixed: true, level: 1, spent: 0 }; });
    this.reroute();
  }
  var P = Sim.prototype;

  P.blocks = function (c) { var o = this.board[c]; return !!o && o.kind !== 'river'; };

  // How far every cell is from the summit, by the route a driver would choose. A river counts as almost two cells.
  P.field = function (extra) {
    var dist = [], todo = [SUMMIT], i;
    for (i = 0; i < N * N; i++) dist.push(Infinity);
    dist[SUMMIT] = 0;
    while (todo.length) {
      for (var best = 0, k = 1; k < todo.length; k++) if (dist[todo[k]] < dist[todo[best]]) best = k;
      var c = todo.splice(best, 1)[0], step = (this.board[c] && this.board[c].kind === 'river' ? 1.9 : 1) + LEAN[c], list = near(c);
      for (i = 0; i < list.length; i++) {
        var n = list[i];
        if (n === extra || this.blocks(n) || dist[c] + step >= dist[n]) continue;
        if (dist[n] === Infinity) todo.push(n);
        dist[n] = dist[c] + step;
      }
    }
    return dist;
  };
  P.next = function (c, dist, from) {
    var best = -1, straight = from === undefined ? -1 : c + (c - from);
    near(c).forEach(function (n) {
      if (dist[n] === Infinity) return;
      if (best < 0 || dist[n] < dist[best] - 1e-6 || (Math.abs(dist[n] - dist[best]) < 1e-6 && n === straight)) best = n;
    });
    return best;
  };
  P.route = function (start, dist) {
    var out = [start], c = start, from;
    dist = dist || this.dist;
    if (dist[c] === Infinity) return [];
    while (c !== SUMMIT && out.length < 99) { var n = this.next(c, dist, from); from = c; c = n; out.push(c); }
    return out;
  };
  P.reroute = function () {
    this.dist = this.field();
    var s = this;
    this.routes = this.map.starts.map(function (c) { return s.route(c); });
    // Joined river cells share their strength.
    var seen = {};
    Object.keys(this.board).forEach(function (k) {
      if (s.board[k].kind !== 'river' || seen[k]) return;
      var group = [], todo = [+k];
      seen[k] = true;
      while (todo.length) { var c = todo.pop(); group.push(c); near(c).forEach(function (n) { if (!seen[n] && s.board[n] && s.board[n].kind === 'river') { seen[n] = true; todo.push(n); } }); }
      group.forEach(function (c) { s.board[c].joined = group.length; });
    });
  };

  // Why a piece can't go somewhere, or nothing if it can.
  P.refuse = function (kind, c) {
    if (this.over) return 'Too late';
    if (c === SUMMIT) return 'That’s your summit';
    if (this.map.starts.indexOf(c) >= 0) return 'The trail starts here';
    if (this.board[c]) return 'Something is already there';
    if (kind !== 'river') {
      if (this.trucks.some(function (t) { return t.from === c || t.to === c; })) return 'A truck is in the way';
      var dist = this.field(c);
      if (this.map.starts.concat(this.trucks.map(function (t) { return t.to; })).some(function (s) { return dist[s] === Infinity; })) return 'Leave them one way up';
    }
    if (this.power < PIECES[kind].cost) return 'Not enough power';
    return '';
  };
  P.place = function (kind, c) {
    var no = this.refuse(kind, c);
    if (no) return no;
    this.power -= PIECES[kind].cost;
    this.board[c] = { kind: kind, cell: c, level: 1, spent: PIECES[kind].cost, wait: 0.4, born: this.time, wave: this.running ? -1 : this.wave, joined: 1 };
    this.reroute();
    return '';
  };
  P.upgradeCost = function (o) { return o.fixed || o.level >= PIECES[o.kind].top ? 0 : Math.round(PIECES[o.kind].cost * (o.level === 1 ? 1 : 1.7) / 5) * 5; };
  P.upgrade = function (c) {
    var o = this.board[c], cost = o && this.upgradeCost(o);
    if (!cost || cost > this.power || this.over) return false;
    this.power -= cost; o.spent += cost; o.level++;
    return true;
  };
  // Full price back until it has seen a convoy, then most of it.
  P.refund = function (o) { return !this.running && o.wave === this.wave ? o.spent : Math.floor(o.spent * 0.7); };
  P.remove = function (c) {
    var o = this.board[c];
    if (!o || o.fixed || this.over) return false;
    this.power += this.refund(o);
    delete this.board[c];
    this.reroute();
    return true;
  };

  P.send = function () {
    if (this.running || this.over) return false;
    this.wave++; this.running = true; this.through = 0;
    var s = this, at = 0;
    convoy(this.wave).split('').forEach(function (k, i) {
      s.queue.push({ kind: k, at: at, start: s.map.starts[i % s.map.starts.length] });
      at += (TRUCKS[k].pass ? 0.5 : k === 'r' ? 2.2 : 1.05) / (s.map.starts.length > 1 ? 1.4 : 1);
    });
    this.clock = 0;
    return true;
  };

  P.spawn = function (q) {
    var T = TRUCKS[q.kind], x = q.start % N, y = (q.start / N) | 0, off = x === N - 1 ? [1, 0] : [0, 1];
    var grit = T.grit * toughness(this.wave);
    var t = { kind: q.kind, type: T, grit: grit, max: grit, from: q.start, to: q.start, t: 0, x: x + off[0], y: y + off[1], ax: x + off[0], ay: y + off[1], held: 0, calm: 0, slow: 1, down: 0, id: this.trucks.length + this.time, gone: false };
    t.angle = Math.atan2(-off[1], -off[0]);
    this.trucks.push(t);
  };

  P.left = function (t) { return this.dist[t.to] + 1 - t.t; };

  P.hurt = function (t, amount, by) {
    if (t.down || t.gone) return;
    t.grit -= amount; t.flash = by === 'drain' ? t.flash : 0.15;
    if (t.grit > 0) return;
    t.grit = 0; t.down = 5; t.held = 0;
    if (!t.paid) {
      t.paid = true; this.stopped++;
      this.power += t.type.pay; this.score += Math.round(t.max / 5) * 5;
      this.rumble = Math.min(1, this.rumble + (t.kind === 'r' ? 0.3 : 0.075));
    }
    this.events.push({ type: 'stop', x: t.x, y: t.y, truck: t });
  };

  P.useRumble = function () {
    if (this.rumble < 1 || !this.running || this.over) return false;
    var s = this;
    this.rumble = 0;
    this.trucks.forEach(function (t) { if (!t.down) { t.held = Math.max(t.held, 2); s.hurt(t, t.max * 0.22); } });
    return true;
  };

  function dist2(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

  P.step = function (dt) {
    if (this.over) return;
    this.time += dt;
    if (!this.running) return;
    var s = this;
    this.clock += dt;
    while (this.queue.length && this.queue[0].at <= this.clock) this.spawn(this.queue.shift());

    this.trucks.forEach(function (t) { t.slow = 1; t.wet = false; });
    Object.keys(this.board).forEach(function (k) {
      var o = s.board[k], K = PIECES[o.kind];
      if (!K || o.kind === 'peak') return;
      var at = { x: k % N, y: (k / N) | 0 }, power = Math.pow(1.75, o.level - 1) * (o.kind === 'river' ? 1 + 0.12 * Math.min(7, o.joined - 1) : 1);
      if (o.kind === 'river' || o.kind === 'storm') {
        s.trucks.forEach(function (t) {
          if (t.down || t.gone) return;
          if (o.kind === 'river' ? Math.abs(t.x - at.x) > 0.5 || Math.abs(t.y - at.y) > 0.5 : dist2(t, at) > K.reach) return;
          if (o.kind === 'river') t.wet = true;
          t.slow = Math.min(t.slow, K.slow[o.level - 1]);
          s.hurt(t, K.drain * power * dt, 'drain');
        });
        return;
      }
      o.wait -= dt;
      if (o.wait > 0) return;
      var target = null;
      s.trucks.forEach(function (t) {
        if (t.down || t.gone || dist2(t, at) > K.reach) return;
        if (o.kind === 'elk' && (t.held > 0 || t.calm > 0)) return;
        if (!target || s.left(t) < s.left(target)) target = t;
      });
      if (!target) return;
      o.wait = K.every; o.fired = s.time;
      if (o.kind === 'elk') {
        target.held = K.hold[o.level - 1] * (target.kind === 'r' ? 0.6 : 1); target.elk = target.held; target.calm = target.held + 2.5;
        s.hurt(target, K.hit * power);
        s.events.push({ type: 'elk', x: target.x, y: target.y });
      } else s.shots.push({ kind: o.kind, x: at.x, y: at.y, sx: at.x, sy: at.y, target: target, tx: target.x, ty: target.y, hit: K.hit * power, speed: K.speed, level: o.level, spin: 0 });
      if (o.kind === 'ledge') s.events.push({ type: 'slide', x: at.x, y: at.y });
    });

    this.shots.forEach(function (o) {
      if (!o.target.gone && !o.target.down) { o.tx = o.target.x; o.ty = o.target.y; }
      var d = Math.hypot(o.tx - o.x, o.ty - o.y), go = o.speed * dt;
      o.spin += go * 5;
      if (d > go + 0.05) { o.x += (o.tx - o.x) / d * go; o.y += (o.ty - o.y) / d * go; return; }
      o.gone = true;
      var splash = PIECES[o.kind].splash;
      if (splash) s.trucks.forEach(function (t) { if (dist2(t, { x: o.tx, y: o.ty }) < splash) s.hurt(t, o.hit); });
      else s.hurt(o.target, o.hit);
      s.events.push({ type: 'hit', kind: o.kind, x: o.tx, y: o.ty });
    });
    this.shots = this.shots.filter(function (o) { return !o.gone; });

    this.trucks.forEach(function (t) { s.drive(t, dt); });
    this.trucks = this.trucks.filter(function (t) { return !t.gone; });

    if (this.flags >= FLAGS) { this.end('lost'); return; }
    if (!this.queue.length && !this.trucks.length) {
      this.running = false; this.shots = [];
      this.marks.push(this.through);
      var bonus = 16 + 2 * this.wave + (this.through ? 0 : 10);
      this.power += bonus; this.score += 50 + (this.through ? 0 : 50);
      this.events.push({ type: 'clear', bonus: bonus, clean: !this.through });
      if (this.wave === WAVES) this.end('won');
    }
  };
  P.end = function (how) {
    this.over = how;
    if (how === 'lost') this.marks.push(this.through);
    else this.score += 100 * (FLAGS - this.flags);
    this.events.push({ type: how });
  };
  P.carryOn = function () { if (this.over === 'won') this.over = ''; };

  P.drive = function (t, dt) {
    var s = this;
    t.flash = Math.max(0, (t.flash || 0) - dt);
    if (t.down) { t.down -= dt; if (t.down <= 0) t.gone = true; return; }
    t.calm = Math.max(0, t.calm - dt);
    if (t.held > 0) { t.held -= dt; if (t.held <= 0) t.elk = 0; return; }
    if (t.type.tow) {
      if (t.towing) {
        t.hook -= dt;
        if (t.hook > 0) return;
        var saved = t.towing; t.towing = null;
        if (!saved.gone && saved.down) { saved.down = 0; saved.grit = saved.max * 0.5; saved.towed = true; this.events.push({ type: 'towed', x: saved.x, y: saved.y }); }
      } else {
        var stuck = this.trucks.filter(function (o) { return o.down && !o.towed && !o.type.tow && dist2(o, t) < 1.1; })[0];
        if (stuck) { t.towing = stuck; t.hook = 1.2; stuck.down = Math.max(stuck.down, 2); return; }
      }
    }
    var speed = t.type.speed * t.slow * 0.8, mine = this.left(t);
    // Wait behind whoever is ahead. Buggies squeeze past.
    if (!t.type.pass) this.trucks.forEach(function (o) {
      if (o === t || o.down || o.type.pass || dist2(o, t) > (o.kind === 'r' || t.kind === 'r' ? 1.05 : 0.8)) return;
      var theirs = s.left(o);
      if (theirs < mine || (theirs === mine && o.id < t.id)) speed = 0;
    });
    t.moving = speed > 0;
    t.t += speed * dt;
    while (t.t >= 1) {
      if (t.to === SUMMIT) {
        t.gone = true; this.flags = Math.min(FLAGS, this.flags + t.type.flags); this.through++;
        this.events.push({ type: 'flag', x: 0, y: 0, count: t.type.flags });
        return;
      }
      t.t -= 1; t.ax = t.to % N; t.ay = (t.to / N) | 0;
      var from = t.from === t.to ? undefined : t.from;
      t.from = t.to; t.to = this.next(t.to, this.dist, from);
    }
    var bx = t.to % N, by = (t.to / N) | 0;
    t.x = t.ax + (bx - t.ax) * t.t; t.y = t.ay + (by - t.ay) * t.t;
    var want = Math.atan2(by - t.ay, bx - t.ax), turn = Math.atan2(Math.sin(want - t.angle), Math.cos(want - t.angle));
    t.angle += turn * Math.min(1, dt * 9 * t.type.speed);
  };

  root.PASS_SIM = { N: N, FLAGS: FLAGS, WAVES: WAVES, PIECES: PIECES, ORDER: ORDER, TRUCKS: TRUCKS, MAPS: MAPS, NEWS: NEWS, convoy: convoy, near: near, Sim: Sim };
})(typeof window === 'undefined' ? globalThis : window);
