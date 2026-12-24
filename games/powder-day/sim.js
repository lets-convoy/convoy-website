// The rules of Powder Day, with no drawing or input in them. game.js steps this and draws it.
// Everything is in metres: x runs across the slope (0 is the middle), y runs downhill, z is height above the snow.
// Nothing here is random, so the same inputs always give the same run.
(function (root) {
  'use strict';
  var HALF = 15, LENGTH = 420, STEP = 1 / 120, CLEAR_TOP = 30, CLEAR_END = 20, LIMIT = 90;

  // How the skiing feels. drag sets the top speed: about 16 m/s standing, 22 tucked.
  var SKI = {
    push: 9, friction: 1, drag: 0.030, tuckDrag: 0.016, brake: 9, turn: 2.6, tuckTurn: 1.7, settle: 1.2, maxTurn: 1.45,
    hop: 4.2, gravity: 12, spin: 7.6, flip: 7.2, assist: 4.5, spinSlack: 0.65, flipSlack: 0.8, down: 1.3, safe: 1.4, radius: 0.35, fast: 18
  };
  var BEAR = { speed: 18.5, side: 7, warn: 1.3, chase: 8, start: 11, lunge: 28, lungeFor: 0.6, rest: 3, reach: 1.1 };
  var SCORE = {
    pace: 1600, drop: 2, place: [500, 250, 100, 50], fast: 30, crash: 150, caught: 600, catchPay: 250, trap: 40,
    spin: [0, 50, 110, 200, 320, 460], flip: [0, 170, 440, 800], grab: 60, grabRate: 110, rail: 70, gate: 70, close: 30,
    hold: 3, maxMult: 3
  };

  // What a course is built from. w and h are the space a piece takes up, and hand is how many each designer gets.
  var PIECES = {
    kicker: { name: 'Jump', w: 4, h: 3, hand: 4, tip: 'Sends a skier flying. Land your tricks straight.' },
    rail: { name: 'Rail', w: 1, h: 14, hand: 3, tip: 'Ride it from the top end for points. Hitting its side hurts.' },
    gate: { name: 'Gate', w: 5, h: 1, hand: 4, tip: 'Ski between the flags for points.' },
    grove: { name: 'Trees', w: 5, h: 3, hand: 8, tip: 'Three trees. Go around.' },
    rocks: { name: 'Rocks', w: 4, h: 2, hand: 5, tip: 'Low enough to jump.' },
    moguls: { name: 'Moguls', w: 8, h: 12, hand: 3, tip: 'Bumps that slow a skier down.' },
    ice: { name: 'Ice', w: 8, h: 14, hand: 2, tip: 'Hard to turn and no braking.' },
    den: { name: 'Bear den', w: 3, h: 3, hand: 1, tip: 'The bear wakes when a skier passes it.' }
  };
  var ORDER = ['kicker', 'rail', 'gate', 'grove', 'rocks', 'moguls', 'ice', 'den'];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  // Trees and rocks are what can knock a skier over.
  function solids(p) {
    if (p.kind === 'grove') return [{ x: p.x - 1.6, y: p.y, r: 0.6, h: 3.5, kind: 'tree' }, { x: p.x + 0.1, y: p.y + 1.6, r: 0.6, h: 3.5, kind: 'tree' }, { x: p.x + 1.7, y: p.y - 0.4, r: 0.6, h: 3.5, kind: 'tree' }];
    if (p.kind === 'rocks') return [{ x: p.x - 1, y: p.y, r: 0.8, h: 0.8, kind: 'rock' }, { x: p.x + 1, y: p.y + 0.5, r: 0.7, h: 0.8, kind: 'rock' }];
    return [];
  }

  function overlap(a, b) {
    var A = PIECES[a.kind], B = PIECES[b.kind];
    return Math.abs(a.x - b.x) < (A.w + B.w) / 2 && Math.abs(a.y - b.y) < (A.h + B.h) / 2;
  }

  // Is there always a way down? Walks the slope in rows, moving across no faster than a skier can.
  function laneOpen(pieces) {
    var blocked = [];
    pieces.forEach(function (p) { solids(p).forEach(function (s) { blocked.push(s); }); if (p.kind === 'rail') blocked.push({ rail: p }); });
    var W = HALF * 2, open = [], x, y, i;
    for (x = 0; x < W; x++) open.push(true);
    for (y = 0; y <= LENGTH; y += 2) {
      var next = [], count = 0;
      for (x = 0; x < W; x++) {
        var cx = x - HALF + 0.5, ok = open[x] || open[x - 1] || open[x - 2] || open[x + 1] || open[x + 2];
        for (i = 0; ok && i < blocked.length; i++) {
          var b = blocked[i];
          if (b.rail) { if (Math.abs(y - b.rail.y) <= 7 && Math.abs(cx - b.rail.x) < 0.9) ok = false; }
          else if (Math.abs(b.y - y) < b.r + 1 && Math.abs(b.x - cx) < b.r + 0.8) ok = false;
        }
        next.push(!!ok); if (ok) count++;
      }
      if (count < 4) return false;
      open = next;
    }
    return true;
  }

  // Why a piece can't go here, or nothing if it can.
  function refuse(pieces, p) {
    var P = PIECES[p.kind];
    if (Math.abs(p.x) + P.w / 2 > HALF + 0.01) return 'Too close to the edge';
    if (p.y - P.h / 2 < CLEAR_TOP) return 'Leave the start clear';
    if (p.y + P.h / 2 > LENGTH - CLEAR_END) return 'Leave the finish clear';
    for (var i = 0; i < pieces.length; i++) if (overlap(pieces[i], p)) return 'Something’s already there';
    // A skier in the air can't steer, so what's under a jump stays clear.
    var all = pieces.concat([p]);
    for (i = 0; i < all.length; i++) {
      if (all[i].kind !== 'kicker') continue;
      for (var k = 0; k < all.length; k++) {
        var o = all[k], O = PIECES[o.kind];
        if ((o.kind === 'grove' || o.kind === 'rocks' || o.kind === 'kicker') && o !== all[i] && o.y - O.h / 2 < all[i].y + 22 && o.y + O.h / 2 > all[i].y && Math.abs(o.x - all[i].x) < (O.w + 4) / 2) return 'Keep the jump’s landing clear';
      }
    }
    if (!laneOpen(all)) return 'Always leave a way through';
    return '';
  }

  function skier(i, x) {
    return {
      id: i, x: x, y: 0, z: 0, vz: 0, a: 0, v: 3, air: false, rail: null, spin: 0, flip: 0, grabT: 0, grabbing: false,
      down: 0, safe: 0, done: false, time: 0, style: 0, pending: 0, chain: 0, hold: 0, fast: 0, speed: 0,
      crashes: 0, caught: 0, seen: {}, used: {}, held: { x: 0, y: 0 }, jumpWas: false, tuck: false
    };
  }

  // One heat: a course and whoever is skiing it. owner is who built it.
  function Run(course, ids) {
    this.course = course; this.time = 0; this.over = false; this.events = [];
    var n = ids.length;
    this.skiers = ids.map(function (id, i) { return skier(id, (i - (n - 1) / 2) * 2.2); });
    var things = [], den = null;
    course.pieces.forEach(function (p, i) {
      solids(p).forEach(function (s) { s.i = i; things.push(s); });
      if (p.kind === 'den') den = p;
    });
    things.sort(function (a, b) { return a.y - b.y; });
    this.things = things;
    this.den = den || { kind: 'den', x: -HALF + 2, y: LENGTH * 0.55 };
    this.bear = { state: 'asleep', x: this.den.x, y: this.den.y, t: 0, target: -1, lunge: 0, rest: 0, got: {}, had: {} };
  }
  var R = Run.prototype;

  R.say = function (type, s, data) { var e = { type: type, who: s ? s.id : -1 }; for (var k in data) e[k] = data[k]; this.events.push(e); };

  // A trick goes into the combo. It only counts once the skier has stayed on their feet.
  R.trick = function (s, name, points) {
    if (s.used[name]) points = Math.round(points / 2);
    s.used[name] = true; s.chain++; s.pending += points; s.hold = SCORE.hold;
    this.say('trick', s, { name: name, points: points, mult: mult(s.chain) });
  };
  function mult(chain) { return chain ? Math.min(SCORE.maxMult, 1 + (chain - 1) * 0.5) : 1; }
  R.bank = function (s) {
    if (!s.chain) return;
    var points = Math.round(s.pending * mult(s.chain));
    s.style += points; this.say('bank', s, { points: points, chain: s.chain });
    s.pending = 0; s.chain = 0; s.hold = 0;
  };
  R.crash = function (s, why, piece) {
    if (s.safe > 0 || s.down > 0) return;
    s.crashes++; s.down = SKI.down; s.safe = SKI.down + SKI.safe; s.pending = 0; s.chain = 0; s.hold = 0;
    s.air = false; s.z = 0; s.vz = 0; s.rail = null; s.v = 2; s.a = 0; s.grabbing = false;
    this.say('crash', s, { why: why, piece: piece });
  };

  R.takeoff = function (s, vz, input) {
    s.air = true; s.vz = vz; s.spin = 0; s.flip = 0; s.grabT = 0; s.rail = null;
    // Keys already held for steering or tucking don't start a trick until they're pressed again.
    s.held = { x: input.x, y: input.y };
    this.say('jump', s, { vz: vz });
  };

  R.land = function (s) {
    s.air = false; s.z = 0; s.vz = 0;
    var half = Math.round(s.spin / Math.PI), turns = Math.round(s.flip / (Math.PI * 2));
    var off = Math.abs(s.spin - half * Math.PI), tip = Math.abs(s.flip - turns * Math.PI * 2);
    if (off > SKI.spinSlack || tip > SKI.flipSlack) return this.crash(s, off > SKI.spinSlack ? 'Landed sideways' : 'Landed on your head');
    if (s.grabbing) return this.crash(s, 'Still holding your skis');
    var spins = Math.min(5, Math.abs(half)), flips = Math.min(3, Math.abs(turns)), grab = s.grabT > 0.12 ? Math.round(SCORE.grab + s.grabT * SCORE.grabRate) : 0;
    if (spins || flips || grab) {
      var name = [flips > 1 ? 'Double' : '', flips ? (turns < 0 ? 'backflip' : 'frontflip') : '', spins ? String(spins * 180) : '', grab ? 'grab' : ''].filter(Boolean).join(' ');
      this.trick(s, name.charAt(0).toUpperCase() + name.slice(1), SCORE.spin[spins] + SCORE.flip[flips] + grab);
    } else if (s.hold > 0) s.hold = SCORE.hold / 2;
    s.spin = 0; s.flip = 0;
    this.say('land', s);
  };

  function patch(course, s, kind) {
    for (var i = 0; i < course.pieces.length; i++) {
      var p = course.pieces[i];
      if (p.kind === kind && Math.abs(p.x - s.x) < PIECES[kind].w / 2 && Math.abs(p.y - s.y) < PIECES[kind].h / 2) return p;
    }
    return null;
  }

  R.stepSkier = function (s, input, dt) {
    if (s.done) return;
    s.time = this.time;
    var jump = input.jump && !s.jumpWas; s.jumpWas = !!input.jump;
    if (s.safe > 0) s.safe -= dt;
    if (s.down > 0) { s.down -= dt; s.speed = 0; return; }
    var wasX = s.x, wasY = s.y, c = this.course, i;
    var ice = !s.air && !s.rail && patch(c, s, 'ice'), mog = !s.air && !s.rail && patch(c, s, 'moguls');
    s.tuck = input.y > 0.4 && !s.air;

    if (s.air) {
      if (input.x !== s.held.x) s.held.x = null;
      if (input.y !== s.held.y) s.held.y = null;
      var sx = s.held.x === null ? input.x : 0, fy = s.held.y === null ? input.y : 0;
      s.grabbing = !!input.grab;
      if (s.grabbing) s.grabT += dt;
      // Let go and the skier squares up to the nearest clean landing.
      if (Math.abs(sx) > 0.3) s.spin += sx * SKI.spin * dt;
      else s.spin += clamp(Math.round(s.spin / Math.PI) * Math.PI - s.spin, -SKI.assist * dt, SKI.assist * dt);
      if (Math.abs(fy) > 0.5) s.flip += fy * SKI.flip * dt;
      else s.flip += clamp(Math.round(s.flip / (2 * Math.PI)) * 2 * Math.PI - s.flip, -SKI.assist * dt, SKI.assist * dt);
      s.x += Math.sin(s.a) * s.v * dt; s.y += Math.cos(s.a) * s.v * dt;
      s.vz -= SKI.gravity * dt; s.z += s.vz * dt;
      if (s.z <= 0) this.land(s);
    } else if (s.rail) {
      s.x = s.rail.x; s.z = 0.7; s.a = 0;
      s.v = Math.max(9, s.v); s.y += s.v * dt;
      s.grind += dt;
      if (jump || s.y > s.rail.y + PIECES.rail.h / 2) {
        this.trick(s, 'Rail slide', Math.round(SCORE.rail * Math.max(0.3, s.grind)));
        this.takeoff(s, jump ? SKI.hop : 2, input);
      }
    } else {
      var turn = (s.tuck ? SKI.tuckTurn : SKI.turn) * (ice ? 0.35 : 1);
      if (Math.abs(input.x) > 0.05) s.a += input.x * turn * dt;
      else if (!ice) s.a -= clamp(s.a, -SKI.settle * dt, SKI.settle * dt);
      s.a = clamp(s.a, -SKI.maxTurn, SKI.maxTurn);
      var acc = SKI.push * Math.cos(s.a) - (ice ? 0.2 : SKI.friction) - (s.tuck ? SKI.tuckDrag : SKI.drag) * s.v * s.v;
      if (input.y < -0.4 && !ice) acc -= SKI.brake;
      if (mog && s.v > 9) acc -= 8;
      s.v += acc * dt;
      // Poling along, so nobody is ever stuck.
      if (s.v < 2.5) s.v = Math.min(2.5, s.v + 6 * dt);
      s.x += Math.sin(s.a) * s.v * dt; s.y += Math.cos(s.a) * s.v * dt;
      if (jump) this.takeoff(s, SKI.hop + (mog ? 1.4 : 0), input);
      if (s.chain) { s.hold -= dt; if (s.hold <= 0) this.bank(s); }
    }
    if (Math.abs(s.x) > HALF) { s.x = clamp(s.x, -HALF, HALF); s.a = 0; }
    s.speed = s.v;
    if (s.v >= SKI.fast && !s.air) { s.fast += SCORE.fast * dt; }

    // Jumps, rails and gates are crossed going downhill.
    for (i = 0; i < c.pieces.length; i++) {
      var p = c.pieces[i], dx = Math.abs(s.x - p.x);
      if (p.kind === 'kicker' && wasY < p.y && s.y >= p.y && dx < 2 && s.z < 0.5 && !s.rail) {
        // Pressing jump right at the lip pops higher.
        this.takeoff(s, 3 + s.v * 0.27 + (input.jump ? 0.9 : 0), input);
      } else if (p.kind === 'rail' && !s.rail) {
        var top = p.y - PIECES.rail.h / 2;
        if (wasY < top && s.y >= top && dx < 1 && s.z < 1.5) this.mount(s, p);
        else if (s.air && s.vz < 0 && s.z < 0.8 && s.z > 0.2 && dx < 0.7 && s.y > top && s.y < p.y + 5) this.mount(s, p);
        else if (!s.air && s.y > top && s.y < p.y + 7 && (wasX - p.x) * (s.x - p.x) <= 0) this.crash(s, 'Clipped a rail', i);
      } else if (p.kind === 'gate' && wasY < p.y && s.y >= p.y && dx < 2.3 && !s.used['gate' + i]) {
        s.used['gate' + i] = true; this.trick(s, 'Gate', SCORE.gate);
        delete s.used.Gate; // Every gate is worth the same.
      }
    }
    // Trees and rocks.
    for (i = 0; i < this.things.length; i++) {
      var t = this.things[i];
      if (t.y < s.y - 3) continue;
      if (t.y > s.y + 3) break;
      var gap = Math.hypot(t.x - s.x, (t.y - s.y) * 1.3) - t.r - SKI.radius;
      if (s.z >= t.h) continue;
      if (gap < 0) { this.crash(s, t.kind === 'tree' ? 'Hugged a tree' : 'Met a rock', t.i); break; }
      if (gap < 0.5 && s.v > 12 && s.safe <= 0 && wasY < t.y && s.y >= t.y) this.trick(s, 'Close call', SCORE.close), delete s.used['Close call'];
    }
    if (s.y >= LENGTH) {
      if (s.air) this.land(s);
      this.bank(s); s.done = true; s.y = LENGTH; this.say('finish', s);
    }
  };

  R.mount = function (s, p) {
    if (s.air && (Math.abs(s.flip) > SKI.flipSlack)) return;
    if (s.air) this.land(s);
    if (s.down > 0) return;
    s.rail = p; s.air = false; s.grind = 0; this.say('grind', s);
  };

  // The bear. Whoever built the course may steer it: input.x from -1 to 1, and input.jump to lunge.
  // It hunts each skier once: after a chase it lies in wait for the next one past its den.
  R.stepBear = function (input, dt) {
    var b = this.bear, self = this;
    function free(s) { return !s.done && !b.got[s.id]; }
    function byId(id) { for (var i = 0; i < self.skiers.length; i++) if (self.skiers[i].id === id) return self.skiers[i]; return null; }
    if (b.state === 'asleep') {
      var first = this.skiers.filter(function (s) { return free(s) && !b.had[s.id] && s.y > self.den.y + 3; })[0];
      if (first) { b.state = 'warn'; b.t = BEAR.warn; b.target = first.id; this.say('wake', first); }
      return;
    }
    var s = byId(b.target);
    if (b.state === 'warn') {
      b.t -= dt;
      if (b.t <= 0) { b.state = 'chase'; b.t = BEAR.chase; b.x = this.den.x; b.y = s.y - BEAR.start; b.lunge = 0; b.had[s.id] = true; this.say('chase', s); }
      return;
    }
    if (b.state === 'eat') { b.t -= dt; if (b.t <= 0) b.state = 'asleep'; return; }
    // Chasing: a skier who's down comes first, then the nearest one ahead. With nobody ahead it goes back for its own.
    var down = null, near = null;
    this.skiers.forEach(function (o) {
      if (!free(o) || o.y < self.den.y) return;
      if (o.down > 0 && (!down || Math.abs(o.y - b.y) < Math.abs(down.y - b.y))) down = o;
      if (o.y > b.y - 1 && (!near || o.y < near.y)) near = o;
    });
    if (down || near) { s = down || near; b.target = s.id; b.had[s.id] = true; }
    b.t -= dt;
    if (b.t <= 0 || !free(s)) { b.state = 'asleep'; this.say('tired', s); return; }
    var steer = input ? clamp(input.x, -1, 1) : clamp((s.x - b.x) / 2, -1, 1);
    if (b.rest > 0) b.rest -= dt;
    var want = input ? input.jump : Math.abs(s.x - b.x) < 2 && s.y - b.y < 7 && s.y > b.y;
    if (want && b.rest <= 0 && b.lunge <= 0) { b.lunge = BEAR.lungeFor; b.rest = BEAR.rest; this.say('lunge', s); }
    var speed = BEAR.speed;
    if (b.lunge > 0) { b.lunge -= dt; speed = BEAR.lunge; }
    b.x = clamp(b.x + steer * BEAR.side * dt, -HALF, HALF);
    // It can't run past someone lying in the snow, or leave them behind: it pulls up level and comes for them.
    if (s.down > 0 || s.y < b.y - 1) b.y += clamp(s.y - b.y, -speed * dt, speed * dt);
    else b.y += speed * dt;
    // It never falls hopelessly behind.
    b.y = Math.max(b.y, s.y - BEAR.start - 5);
    for (var i = 0; i < this.skiers.length; i++) {
      var o = this.skiers[i], lying = o.down > 0;
      // Up in the air, on a rail, or just back on their feet, a skier is safe.
      if (!free(o) || Math.hypot(o.x - b.x, o.y - b.y) >= BEAR.reach + SKI.radius || !lying && (o.z >= 0.6 || o.rail || o.safe > SKI.safe)) continue;
      b.got[o.id] = true; o.caught++;
      if (!lying) { o.safe = 0; this.crash(o, 'The bear got you'); o.crashes--; }
      o.down = 3; o.safe = 3 + SKI.safe;
      this.say('caught', o);
      b.state = 'eat'; b.t = 2.5; b.lunge = 0;
      return;
    }
  };

  // inputs is by skier id: { x, y, jump, grab }. bear is the builder's input, or nothing to let it hunt by itself.
  R.step = function (inputs, bear) {
    if (this.over) return;
    var dt = STEP, self = this;
    this.time += dt;
    this.skiers.forEach(function (s) { self.stepSkier(s, inputs[s.id] || { x: 0, y: 0 }, dt); });
    this.stepBear(bear, dt);
    if (this.time >= LIMIT) this.skiers.forEach(function (s) { if (!s.done) { s.done = true; s.time = LIMIT; self.bank(s); } });
    this.over = this.skiers.every(function (s) { return s.done; });
  };

  // What a finished run is worth. par is the computer's time on a clean line.
  function result(s, par) {
    var pace = s.y >= LENGTH ? Math.round(SCORE.pace * clamp(1 - SCORE.drop * (s.time / par - 1), 0, 1.3)) : 0;
    var r = { id: s.id, time: s.time, pace: pace, speed: Math.round(s.fast), style: s.style, crashes: s.crashes, caught: s.caught, place: 0 };
    r.lost = s.crashes * SCORE.crash + s.caught * SCORE.caught;
    return r;
  }
  // Adds the points for finishing order, when there's someone to beat, and totals each run.
  function standings(results) {
    var order = results.slice().sort(function (a, b) { return a.time - b.time; });
    if (order.length > 1) order.forEach(function (r, i) { r.place = SCORE.place[i] || 0; });
    results.forEach(function (r) { r.total = Math.max(0, r.pace + r.speed + r.style + r.place - r.lost); });
    return results;
  }

  var api = { HALF: HALF, LENGTH: LENGTH, STEP: STEP, LIMIT: LIMIT, CLEAR_TOP: CLEAR_TOP, CLEAR_END: CLEAR_END, SKI: SKI, BEAR: BEAR, SCORE: SCORE, PIECES: PIECES, ORDER: ORDER,
    solids: solids, overlap: overlap, laneOpen: laneOpen, refuse: refuse, Run: Run, result: result, standings: standings, mult: mult };
  root.POWDER_SIM = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : global);
