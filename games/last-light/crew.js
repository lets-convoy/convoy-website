// The rules for a crew: two to four trucks searching the same desert, on one screen or on several. No drawing or input.
// The desert, the stranded trucks, the cans and the score are one Sim from sim.js. Each player has a truck of their own,
// and is swapped into that Sim to be driven, so it drives exactly as it does alone.
//
// Online, each device drives its own truck and the host decides everything shared. A guest sends report() and the host
// sends snapshot(). Both say how things stand, not what just happened, so a lost or late one does no harm.
(function (root) {
  'use strict';
  var SIM = root.LIGHT_SIM, TRUCKS = SIM.TRUCKS, CAMP = SIM.CAMP, NOSE = SIM.NOSE, ROPE = SIM.ROPE, KINDS = SIM.KINDS, UPGRADES = SIM.UPGRADES, clamp = SIM.clamp, wrap = SIM.wrap, TAU = Math.PI * 2;

  // By crew size. More searchers clear a desert sooner, so everyone is farther out and fuel goes faster.
  var STRETCH = [1, 1, 1.26, 1.3, 1.34], THIRST = [1, 1, 1.05, 1.05, 1.05];
  var MAX_TOW = 3, GIFT = 30, KEEP = 10, WALK_AFTER = 40, IDLE = 30, WALK_COST = 200, PICK_TIME = 15;
  // What each player's truck has to itself.
  var OWN = ['me', 'towed', 'fuel', 'state', 'dry', 'eyes', 'lights', 'hornRest', 'out', 'spares', 'hookFor', 'hooking'];

  function near(a, b, r) { var x = a.x - b.x, y = a.y - b.y; return x * x + y * y < r * r; }
  function num(v, a, b) { v = +v; return v === v ? clamp(v, a, b) : a; }
  function r1(v) { return Math.round(v * 10) / 10; }
  function r3(v) { return Math.round(v * 1000) / 1000; }
  var FAR = 1e6;

  // o: { night, carry: { score, home, levels, marks }, host: decides the shared things, local: which players drive here }
  function Crew(seed, place, count, o) {
    o = o || {};
    this.count = count = clamp(count | 0, 1, 4);
    this.host = o.host !== false;
    var w = this.w = Object.create(SIM.Sim.prototype), c = o.carry || {};
    w.seed = seed >>> 0; w.night = o.night || 1; w.wanted = place; w.time = 0; w.farthest = 0; w.cansFound = 0;
    w.score = c.score || 0; w.home = c.home || 0; w.levels = Object.assign({}, c.levels); w.marks = (c.marks || []).slice();
    w.stretch = STRETCH[count]; w.thirst = THIRST[count];
    w.events = []; w.dawn(); w.events = [];
    w.trucks.forEach(function (t) { t.stuckAt = { x: t.x, y: t.y }; t.by = -1; });
    this.phase = 'driving'; this.seq = 0; this.events = []; this.log = []; this.seen = 0; this.lostFor = 0; this.cool = [];
    var first = w.me, face = first.angle;
    this.players = [];
    for (var i = 0; i < count; i++) {
      var a = face + [0, 1.25, -1.25, Math.PI][i];
      this.players.push({
        i: i, me: { x: Math.cos(a) * 95, y: Math.sin(a) * 95, angle: a, vx: 0, vy: 0, steer: 0, speed: 0, gas: 0, sand: false, slip: 0 },
        towed: [], fuel: w.tank(), state: 'driving', dry: 0, eyes: 0, lights: true, hornRest: 0, out: false, spares: w.level('spare'), hookFor: 0, hooking: null,
        local: !o.local || o.local.indexOf(i) >= 0, gone: false, given: 0, taken: 0, honks: 0, heard: 0, walks: 0, walked: 0,
        still: 0, owed: 0, picks: null, pickId: 0, pickFor: 0, chose: null, drops: {}, giving: -1, giveFor: 0, target: null, honkAt: 0
      });
    }
  }
  var P = Crew.prototype;

  // Puts a player's truck into the Sim, runs something, and takes it out again.
  P.as = function (p, f) {
    var w = this.w, i;
    for (i = 0; i < OWN.length; i++) w[OWN[i]] = p[OWN[i]];
    var out = f.call(this, w, p);
    for (i = 0; i < OWN.length; i++) p[OWN[i]] = w[OWN[i]];
    return out;
  };
  P.emit = function (e) { e.seq = ++this.seq; this.events.push(e); this.log.push(e); if (this.log.length > 24) this.log.shift(); };
  P.present = function () { return this.players.filter(function (p) { return !p.gone; }); };

  // What the Sim noticed while driving one player's truck.
  P.collect = function (p) {
    var s = this, w = this.w;
    w.events.splice(0).forEach(function (e) {
      if (e.type === 'snap') s.dropped(p);
      e.who = p.i; e.local = true; delete e.truck; s.events.push(e);
    });
  };
  // The rope broke. Whatever is no longer on it has to be let go by the host too.
  P.dropped = function (p) {
    var s = this;
    this.w.trucks.forEach(function (t) {
      if (t.by !== p.i || t.state !== 'stuck') return;
      t.by = -1;
      if (!s.host) p.drops[t.id] = [r1(t.x), r1(t.y), r3(t.angle)];
    });
  };

  // inputs[i] is what player i is pressing, as for Sim.step.
  P.step = function (dt, inputs) {
    if (this.phase !== 'driving') return;
    var w = this.w, s = this;
    w.time += dt;
    this.players.forEach(function (p) {
      if (p.gone) return;
      p.hornRest = Math.max(0, p.hornRest - dt);
      if (p.local) s.move(p, dt, inputs[p.i] || {});
      p.still = Math.abs(p.me.speed) < 14 ? p.still + dt : 0;
    });
    if (this.host) this.decide(dt);
    else this.players.forEach(function (p) { if (p.local && !p.gone) s.ring(p, dt); });
  };

  P.move = function (p, dt, input) {
    var w = this.w, s = this;
    var more = p.given - p.taken; // Fuel a friend handed over, or was handed.
    if (more) {
      p.taken = p.given; p.fuel = clamp(p.fuel + more, 0, w.tank());
      if (p.state === 'dry' && p.fuel > 0) { p.state = 'driving'; p.dry = 0; }
    }
    this.as(p, function () {
      var gas = w.drive(dt, input), m = w.me, out = Math.hypot(m.x, m.y);
      s.bump(p);
      w.farthest = Math.max(w.farthest, out);
      if (out < CAMP) {
        if (w.fuel < w.tank()) w.fuel = Math.min(w.tank(), w.fuel + 70 * dt);
        if (w.state === 'dry') { w.state = 'driving'; w.dry = 0; w.events.push({ type: 'rolledIn' }); }
        w.out = false; w.spares = w.level('spare');
      } else {
        if (out > CAMP + 120) w.out = true;
        if (w.state === 'driving') w.burn(dt, gas); else w.dry += dt;
      }
    });
    this.collect(p);
  };
  // Friends are solid too.
  P.bump = function (p) {
    var m = this.w.me;
    this.players.forEach(function (o) {
      if (o === p || o.gone) return;
      var dx = m.x - o.me.x, dy = m.y - o.me.y, d = Math.hypot(dx, dy);
      if (d >= 30 || !d) return;
      var push = (30 - d) * (o.local ? 0.5 : 1), into = -(m.vx * dx + m.vy * dy) / d;
      m.x += dx / d * push; m.y += dy / d * push;
      if (into > 0) { m.vx += dx / d * into; m.vy += dy / d * into; }
    });
  };

  // ---------- What the host decides ----------

  P.hookable = function (p) {
    var by = null;
    if (p.towed.length < MAX_TOW && p.state === 'driving') this.w.trucks.forEach(function (t) { if (t.state === 'stuck' && !t.calm && near(t, p.me, 82)) by = t; });
    return by;
  };
  // A guest's own screen fills the ring while the host does the counting.
  P.ring = function (p, dt) {
    var by = this.hookable(p);
    if (by && Math.abs(p.me.speed) < 70) { p.hooking = by; p.hookFor = Math.min(0.8, p.hookFor + dt); } else { p.hooking = null; p.hookFor = 0; }
  };

  P.decide = function (dt) {
    var w = this.w, s = this, here = this.present();
    here.forEach(function (p) {
      var m = p.me, slow = Math.abs(m.speed) < 70, out = Math.hypot(m.x, m.y);
      w.cans.forEach(function (c) {
        if (c.taken || p.state !== 'driving' || !near(c, m, 40)) return;
        c.taken = true; p.given += 22; w.score += 10; w.cansFound++;
        s.emit({ type: 'can', x: c.x, y: c.y, who: p.i });
      });
      w.spots.forEach(function (o) {
        if (o.used || !slow || p.state !== 'driving' || !near(o, m, 135)) return;
        o.used = true;
        // The gas station fills whoever is there.
        if (o.kind === 'station') { here.forEach(function (q) { if (near(o, q.me, 260)) q.given += w.tank(); }); w.score += 50; }
        else w.trucks.forEach(function (t, i) { if (t.state === 'stuck') t.reply = 0.5 + i * 0.35; });
        s.emit({ type: o.kind, x: o.x, y: o.y, who: p.i });
      });

      // Hooking up. Whoever has waited beside it longest gets it.
      var by = s.hookable(p);
      if (by && slow) {
        p.hooking = by; p.hookFor += dt;
        if (p.hookFor > 0.8) {
          var last = p.towed[p.towed.length - 1] || m;
          by.state = 'towed'; by.by = p.i; p.towed.push(by); p.hookFor = 0; p.hooking = null;
          by.rope = Math.max(ROPE, Math.hypot(last.x - Math.cos(last.angle) * NOSE - by.x - Math.cos(by.angle) * NOSE, last.y - Math.sin(last.angle) * NOSE - by.y - Math.sin(by.angle) * NOSE));
          s.emit({ type: 'hook', truck: by.id, x: by.x, y: by.y, count: p.towed.length, who: p.i });
        }
      } else { p.hookFor = 0; p.hooking = null; }

      if (out < CAMP && p.towed.length) s.deliver(p);
      if (out > CAMP + 120) { if (!p.left && w.level('lookout')) s.lookout(p); p.left = true; } else if (out < CAMP) p.left = false;
    });

    // Sharing fuel: stop beside a friend who has run dry.
    here.forEach(function (p) {
      s.cool[p.i] = Math.max(0, (s.cool[p.i] || 0) - dt);
      var friend = null;
      if (p.state === 'driving' && p.fuel > KEEP + 4 && Math.abs(p.me.speed) < 70) here.forEach(function (q) { if (q !== p && q.state === 'dry' && !s.cool[q.i] && near(q.me, p.me, 85)) friend = q; });
      if (!friend) { p.giving = -1; p.giveFor = 0; return; }
      if (p.giving !== friend.i) { p.giving = friend.i; p.giveFor = 0; }
      if ((p.giveFor += dt) < 0.8) return;
      var amount = Math.round(Math.min(GIFT, p.fuel - KEEP));
      friend.given += amount; p.given -= amount; s.cool[friend.i] = 2.5; p.giving = -1; p.giveFor = 0;
      s.emit({ type: 'gift', x: friend.me.x, y: friend.me.y, who: p.i, to: friend.i, amount: amount });
    });

    this.drivers(dt);

    // Upgrades are the crew's. Whoever brought a truck in picks, without stopping anyone else.
    here.forEach(function (p) {
      if (p.picks && (p.pickFor -= dt) <= 0) s.choose(p.i, 0);
      else if (!p.picks && p.owed > 0) s.offer(p);
    });

    // The night is lost only when nobody can go on.
    if (here.length && here.every(function (p) { return p.state === 'dry' && p.given === p.taken && Math.abs(p.me.speed) < 14; })) {
      if ((this.lostFor += dt) > 3) { this.phase = 'lost'; this.emit({ type: 'lost' }); }
    } else this.lostFor = 0;
  };

  P.drivers = function (dt) {
    var w = this.w, here = this.present();
    w.trucks.forEach(function (t) {
      if (t.state === 'home') { if (t.parked < 1) { t.parked = Math.min(1, t.parked + dt * 0.8); var k = t.parked * t.parked * (3 - 2 * t.parked); t.x = t.fromX + (t.toX - t.fromX) * k; t.y = t.fromY + (t.toY - t.fromY) * k; t.angle = t.fromA + wrap(t.toA - t.fromA) * k; } return; }
      if (t.state !== 'stuck') return;
      t.rest = Math.max(0, t.rest - dt); t.calm = Math.max(0, (t.calm || 0) - dt);
      var d = FAR;
      here.forEach(function (p) { if (p.out) d = Math.min(d, Math.hypot(t.x - p.me.x, t.y - p.me.y)); });
      if (t.reply > 0 && (t.reply -= dt) <= 0) this.fire(t);
      if (d < 3000 && d > 700 && (t.wait -= dt) <= 0) { t.wait = 38 + w.rnd() * 25; if (!t.rest) this.fire(t); }
    }, this);
    w.flares.forEach(function (f) { f.age += dt; });
    w.flares = w.flares.filter(function (f) { return f.age < 6.5; });
  };
  P.fire = function (t) {
    var w = this.w;
    t.rest = 11; t.reply = 0; t.wait = Math.max(t.wait, 25);
    w.flares.push({ x: t.x, y: t.y, age: 0, drift: (w.rnd() - 0.5) * 40, id: this.seq + 1 });
    this.emit({ type: 'flare', x: t.x, y: t.y });
  };
  P.lookout = function (p) {
    var best = null, d = FAR;
    this.w.trucks.forEach(function (t) { var e = Math.hypot(t.x - p.me.x, t.y - p.me.y); if (t.state === 'stuck' && e < d) { d = e; best = t; } });
    if (best && !best.rest) { this.fire(best); this.emit({ type: 'lookout', who: p.i }); }
  };

  P.deliver = function (p) {
    var w = this.w, s = this, n = p.towed.length, pay = 0;
    p.towed.splice(0).forEach(function (t) {
      var best = -1, d = -1;
      for (var i = 0; i < TRUCKS; i++) {
        var a = (i + 0.5) / TRUCKS * TAU, at = { x: Math.cos(a) * SIM.SLOT, y: Math.sin(a) * SIM.SLOT }, e = Math.min.apply(null, s.present().map(function (q) { return Math.hypot(at.x - q.me.x, at.y - q.me.y); }));
        if (e > d && !w.trucks.some(function (o) { return o.slot === i; })) { d = e; best = i; }
      }
      t.state = 'home'; t.by = -1; t.slot = best; t.parked = 0; t.fromX = t.x; t.fromY = t.y; t.fromA = t.angle; t.toA = (best + 0.5) / TRUCKS * TAU; t.toX = Math.cos(t.toA) * SIM.SLOT; t.toY = Math.sin(t.toA) * SIM.SLOT;
      pay += Math.round(t.far / 100) * 10 * KINDS[t.kind].pay;
      w.home++; w.delivered++; w.marks.push(n);
    });
    pay = Math.round(pay * (1 + 0.5 * (n - 1)) / 5) * 5;
    w.score += pay; p.owed += n;
    this.emit({ type: 'home', count: n, pay: pay, x: p.me.x, y: p.me.y, who: p.i });
    if (w.delivered >= TRUCKS) {
      w.score += 1000 * w.night; this.phase = 'won';
      this.players.forEach(function (q) { q.picks = null; q.owed = 0; });
      this.emit({ type: 'won' });
    }
  };
  P.offer = function (p) {
    var w = this.w, taken = this.players.reduce(function (list, q) { return list.concat(q.picks || []); }, []);
    var open = Object.keys(UPGRADES).filter(function (k) { return w.level(k) + taken.filter(function (n) { return n === k; }).length < UPGRADES[k].top; }), picks = [];
    while (open.length && picks.length < 3) picks.push(open.splice(Math.floor(w.rnd() * open.length), 1)[0]);
    if (!picks.length) { p.owed = 0; return; }
    p.picks = picks; p.pickId++; p.pickFor = PICK_TIME;
  };
  P.choose = function (i, n) {
    var p = this.players[i], w = this.w;
    if (!p || !p.picks || !p.picks[n]) return false;
    // A guest asks, and keeps asking until the host's answer takes the choice away.
    if (!this.host) { p.chose = [p.pickId, n]; return true; }
    var name = p.picks[n];
    w.levels[name] = Math.min(UPGRADES[name].top, w.level(name) + 1); p.picks = null; p.owed--;
    this.emit({ type: 'upgrade', name: name, who: i });
    return true;
  };

  // ---------- What a player does ----------

  P.honk = function (i) {
    var p = this.players[i];
    if (!p || p.gone || p.hornRest > 0 || this.phase !== 'driving') return false;
    p.hornRest = 3; p.honks++;
    if (this.host) this.answer(p);
    else this.events.push({ type: 'honk', who: i, x: p.me.x, y: p.me.y, local: true });
    return true;
  };
  P.answer = function (p) {
    var w = this.w, heard = 0, m = p.me;
    // A dry battery still sounds a horn, but drivers only answer a truck that can come.
    if (p.state === 'driving') w.trucks.forEach(function (t) { var d = Math.hypot(t.x - m.x, t.y - m.y); if (t.state === 'stuck' && d < w.hearing() && !t.rest && !t.reply) { heard++; t.reply = 0.7 + d / 2600; } });
    this.emit({ type: 'honk', who: p.i, x: m.x, y: m.y, heard: heard });
  };
  P.flick = function (i) {
    var p = this.players[i];
    if (!p || p.state !== 'driving') return;
    p.lights = !p.lights; this.events.push({ type: 'lights', who: i, local: true });
  };
  // Only when nobody is coming: every friend who could has sat still for a long while, as if they'd wandered off.
  // A friend who is out searching has to be waited for, or nobody would need anybody.
  P.canWalk = function (i) {
    var p = this.players[i];
    if (!p || p.state !== 'dry' || p.dry <= WALK_AFTER || this.phase !== 'driving') return false;
    var can = this.present().filter(function (q) { return q !== p && q.state !== 'dry'; });
    return can.length > 0 && can.every(function (q) { return q.still > IDLE; });
  };
  // So leave the truck and ride home with whoever's at camp. It costs, and the rope is left behind.
  P.walk = function (i) {
    if (!this.canWalk(i)) return false;
    var p = this.players[i];
    p.walks++;
    this.home(p);
    if (this.host) this.walked(p); else this.dropped(p);
    return true;
  };
  P.home = function (p) {
    var a = [0, 1.25, -1.25, Math.PI][p.i], w = this.w;
    p.towed.splice(0).forEach(function (t) { t.state = 'stuck'; t.rest = 6; t.calm = 1.5; t.wait = 25; });
    var m = p.me; m.x = Math.cos(a) * 95; m.y = Math.sin(a) * 95; m.angle = a; m.vx = m.vy = m.speed = 0;
    p.state = 'driving'; p.dry = 0; p.fuel = w.tank(); p.lights = true; p.out = false;
  };
  P.walked = function (p) {
    var w = this.w;
    this.dropped(p);
    p.walked = p.walks; w.score = Math.max(0, w.score - WALK_COST);
    this.emit({ type: 'walk', who: p.i });
  };
  // Someone left. Whatever they were towing stays where it is, to be found again.
  P.leave = function (i) {
    var p = this.players[i];
    if (!p || p.gone) return;
    p.towed.splice(0).forEach(function (t) { t.state = 'stuck'; t.by = -1; t.rest = 0; t.calm = 1.5; t.wait = 4; });
    p.gone = true; p.picks = null; p.owed = 0; p.hooking = null; p.giving = -1; p.drops = {};
    this.emit({ type: 'left', who: i });
  };
  P.rejoin = function (i) {
    var p = this.players[i];
    if (!p || !p.gone) return;
    p.gone = false; p.heard = p.honks = 0; p.walks = p.walked = 0; p.chose = null; p.taken = 0; p.given = 0;
    this.emit({ type: 'back', who: i });
  };

  // ---------- The messages ----------

  function pose(m) { return [r1(m.x), r1(m.y), r3(m.angle), Math.round(m.speed), r3(m.steer || 0)]; }
  function place(m, a) {
    m.x = num(a[0], -FAR, FAR); m.y = num(a[1], -FAR, FAR); m.angle = num(a[2], -7, 7); m.speed = num(a[3], -500, 500); m.steer = num(a[4], -1, 1);
    m.vx = Math.cos(m.angle) * m.speed; m.vy = Math.sin(m.angle) * m.speed;
  }
  function spot(t, a) { t.x = num(a[0], -FAR, FAR); t.y = num(a[1], -FAR, FAR); t.angle = num(a[2], -7, 7); }

  // Guest to host.
  P.report = function (i) {
    var p = this.players[i];
    return {
      night: this.w.night, at: pose(p.me), gas: r1(p.me.gas), sand: p.me.sand ? 1 : 0, lights: p.lights ? 1 : 0, fuel: r1(p.fuel), dry: p.state === 'dry' ? 1 : 0, age: r1(p.dry), taken: p.taken,
      honks: p.honks, walks: p.walks, chose: p.chose, drops: p.drops,
      tow: p.towed.map(function (t) { return [t.id, r1(t.x), r1(t.y), r3(t.angle)]; })
    };
  };
  P.hear = function (i, r) {
    var p = this.players[i], w = this.w, s = this;
    if (!this.host || !p || p.gone || !r || r.night !== w.night || !Array.isArray(r.at)) return;
    var walks = num(r.walks, 0, 1e4);
    // Until a guest's walk home is counted, their reports say they're already there.
    if (walks > p.walked) { p.walks = walks; p.towed.splice(0).forEach(function (t) { t.state = 'stuck'; t.by = -1; t.calm = 1.5; }); p.walked = walks; w.score = Math.max(0, w.score - WALK_COST); this.emit({ type: 'walk', who: i }); }
    p.to = r.at;
    if (!p.placed || Math.hypot(r.at[0] - p.me.x, r.at[1] - p.me.y) > 300) place(p.me, r.at);
    p.placed = true; p.me.gas = num(r.gas, -1, 1); p.me.sand = !!r.sand; p.lights = !!r.lights;
    p.fuel = num(r.fuel, 0, w.tank()); p.state = r.dry ? 'dry' : 'driving'; p.dry = num(r.age, 0, 1e4); p.taken = num(r.taken, -1e6, 1e6);
    if (r.drops && typeof r.drops === 'object') Object.keys(r.drops).forEach(function (id) {
      var t = w.trucks[id | 0], a = r.drops[id];
      if (!t || t.by !== i || t.state !== 'towed' || !Array.isArray(a)) return;
      spot(t, a); t.state = 'stuck'; t.by = -1; t.rest = 6; t.calm = 1.5; t.wait = 25; p.towed.splice(p.towed.indexOf(t), 1);
      s.emit({ type: 'snap', who: i });
    });
    if (Array.isArray(r.tow)) r.tow.slice(0, MAX_TOW).forEach(function (a) { var t = Array.isArray(a) && w.trucks[a[0] | 0]; if (t && t.by === i && t.state === 'towed') spot(t, a.slice(1)); });
    var honks = num(r.honks, 0, 1e6);
    if (honks > p.heard) { p.heard = honks; this.answer(p); }
    if (Array.isArray(r.chose) && r.chose[0] === p.pickId) this.choose(i, r.chose[1] | 0);
  };

  // Host to everyone.
  P.snapshot = function () {
    var w = this.w;
    return {
      night: w.night, phase: this.phase, score: w.score, home: w.home, done: w.delivered, levels: w.levels, marks: w.marks,
      trucks: w.trucks.map(function (t) { return [t.state, t.by, r1(t.x), r1(t.y), r3(t.angle), t.slot === undefined ? -1 : t.slot, t.parked === undefined ? 0 : r3(t.parked), r1(t.calm || 0)]; }),
      cans: w.cans.map(function (c) { return c.taken ? 1 : 0; }).join(''), spots: w.spots.map(function (o) { return o.used ? 1 : 0; }).join(''),
      flares: w.flares.map(function (f) { return [f.id, r1(f.x), r1(f.y), r3(f.age), r1(f.drift)]; }),
      players: this.players.map(function (p) {
        return {
          at: pose(p.me), gas: r1(p.me.gas), lights: p.lights ? 1 : 0, fuel: r1(p.fuel), dry: p.state === 'dry' ? 1 : 0, age: r1(p.dry), gone: p.gone ? 1 : 0, given: p.given, walked: p.walked,
          tow: p.towed.map(function (t) { return t.id; }), picks: p.picks, pickId: p.pickId, pickFor: Math.ceil(p.pickFor), honks: p.honks, giving: p.giving, giveFor: r1(p.giveFor)
        };
      }),
      log: this.log
    };
  };
  // A guest takes in a snapshot. Their own truck stays theirs: only what the host decides about it is read.
  P.apply = function (m) {
    var w = this.w, s = this;
    if (this.host || !m || m.night !== w.night || !Array.isArray(m.trucks) || !Array.isArray(m.players)) return;
    this.phase = m.phase === 'won' || m.phase === 'lost' ? m.phase : 'driving';
    w.score = num(m.score, 0, 1e8); w.home = num(m.home, 0, 1e5); w.delivered = num(m.done, 0, TRUCKS);
    w.marks = Array.isArray(m.marks) ? m.marks.slice(0, 400).map(function (n) { return num(n, 1, MAX_TOW); }) : [];
    w.levels = {}; Object.keys(UPGRADES).forEach(function (k) { var v = m.levels && m.levels[k]; if (v) w.levels[k] = num(v, 0, UPGRADES[k].top) | 0; });
    var mine = this.players.filter(function (p) { return p.local; });
    w.trucks.forEach(function (t, n) {
      var a = m.trucks[n]; if (!Array.isArray(a)) return;
      var state = a[0] === 'towed' || a[0] === 'home' ? a[0] : 'stuck', by = num(a[1], -1, s.count - 1) | 0;
      // A rope that broke here, before the host has heard.
      var let_go = mine.some(function (p) { if (!p.drops[t.id]) return false; if (state === 'towed' && by === p.i) return true; delete p.drops[t.id]; return false; });
      if (let_go) return;
      var held = state === 'towed' && mine.some(function (p) { return p.i === by; }) && t.state === 'towed' && t.by === by;
      t.state = state; t.by = by; t.calm = num(a[7], 0, 60);
      if (a[5] >= 0) t.slot = a[5] | 0;
      t.parked = num(a[6], 0, 1);
      if (!held) spot(t, a.slice(2, 5));
    });
    w.cans.forEach(function (c, n) { c.taken = String(m.cans).charAt(n) === '1'; });
    w.spots.forEach(function (o, n) { o.used = String(m.spots).charAt(n) === '1'; });
    w.flares = (Array.isArray(m.flares) ? m.flares.slice(0, 12) : []).map(function (f) { return { id: f[0], x: num(f[1], -FAR, FAR), y: num(f[2], -FAR, FAR), age: num(f[3], 0, 7), drift: num(f[4], -40, 40) }; });
    this.players.forEach(function (p, n) {
      var a = m.players[n]; if (!a || !Array.isArray(a.at) || !Array.isArray(a.tow)) return;
      p.gone = !!a.gone; p.given = num(a.given, -1e6, 1e6); p.giving = num(a.giving, -1, 3) | 0; p.giveFor = num(a.giveFor, 0, 1);
      var picks = Array.isArray(a.picks) ? a.picks.filter(function (k) { return UPGRADES[k]; }).slice(0, 3) : null;
      p.picks = picks && picks.length ? picks : null; p.pickId = a.pickId | 0; p.pickFor = num(a.pickFor, 0, PICK_TIME);
      if (p.chose && (!p.picks || p.chose[0] !== p.pickId)) p.chose = null;
      // The list of who is on the rope, in order.
      var was = p.towed, ids = a.tow.slice(0, MAX_TOW).filter(function (id) { return w.trucks[id] && !p.drops[id] && w.trucks[id].state === 'towed'; });
      p.towed = ids.map(function (id) {
        var t = w.trucks[id];
        if (p.local && was.indexOf(t) < 0) {
          var at = ids.indexOf(id), last = at ? w.trucks[ids[at - 1]] : p.me;
          t.rope = Math.max(ROPE, Math.hypot(last.x - Math.cos(last.angle) * NOSE - t.x - Math.cos(t.angle) * NOSE, last.y - Math.sin(last.angle) * NOSE - t.y - Math.sin(t.angle) * NOSE));
        }
        return t;
      });
      if (p.local) {
        // A message from before we came back would leave the truck at camp.
        return;
      }
      p.to = a.at; p.me.gas = num(a.gas, -1, 1); p.lights = !!a.lights; p.fuel = num(a.fuel, 0, w.tank()); p.state = a.dry ? 'dry' : 'driving'; p.dry = num(a.age, 0, 1e4); p.honks = num(a.honks, 0, 1e6);
      if (!p.placed || Math.hypot(a.at[0] - p.me.x, a.at[1] - p.me.y) > 300) place(p.me, a.at);
      p.placed = true;
    });
    // What happened, for sounds and words. Each is used once.
    (Array.isArray(m.log) ? m.log : []).forEach(function (e) {
      if (!e || !(e.seq > s.seen)) return;
      s.seen = e.seq;
      if (e.type === 'honk' && s.players[e.who] && s.players[e.who].local) return; // Already heard.
      s.events.push(e);
    });
  };
  // Where a guest's truck was when it dropped out.
  P.resume = function (i, a) {
    var p = this.players[i];
    if (!a) return;
    place(p.me, a.at); p.fuel = num(a.fuel, 0, this.w.tank()); p.state = a.dry ? 'dry' : 'driving'; p.dry = num(a.age, 0, 1e4); p.lights = !!a.lights;
    p.given = p.taken = num(a.given, -1e6, 1e6);
  };
  // Trucks driven elsewhere glide toward where they were last said to be.
  P.glide = function (dt) {
    var s = this;
    this.players.forEach(function (p) {
      if (p.local || p.gone) return;
      var m = p.me, to = p.to;
      if (to) {
        var k = Math.min(1, dt * 12), x = num(to[0], -FAR, FAR) + Math.cos(to[2]) * to[3] * 0.05, y = num(to[1], -FAR, FAR) + Math.sin(to[2]) * to[3] * 0.05;
        m.x += (x - m.x) * k; m.y += (y - m.y) * k; m.angle = wrap(m.angle + wrap(to[2] - m.angle) * k); m.speed = num(to[3], -500, 500); m.steer = num(to[4], -1, 1);
      }
      s.flatten(p);
    });
  };
  // Cactus goes down under a friend's truck on every screen.
  P.flatten = function (p) {
    var w = this.w, m = p.me;
    if (Math.abs(m.speed) < 50) return;
    w.around(m.x - 30, m.y - 30, m.x + 30, m.y + 30, function (c) { c.things.forEach(function (o) { if (o.kind === 'cactus' && near(o, m, 22)) w.broken[o.id] = true; }); });
  };

  // One player's own view of it all, to draw and to write tips from.
  P.view = function (i) {
    var p = this.players[i], v = Object.create(this.w), k;
    for (k = 0; k < OWN.length; k++) v[OWN[k]] = p[OWN[k]];
    if (this.phase === 'lost') v.state = 'over';
    return v;
  };

  root.LIGHT_CREW = { Crew: Crew, STRETCH: STRETCH, THIRST: THIRST, PICK_TIME: PICK_TIME, WALK_AFTER: WALK_AFTER, WALK_COST: WALK_COST };
})(typeof window === 'undefined' ? globalThis : window);
