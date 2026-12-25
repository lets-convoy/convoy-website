// The physics and the rules of Winch Out, with no drawing in them. Meters, kilograms and seconds, and y points up.
// Nothing here is random, so the same inputs always give the same run.
//
// A truck is three bodies: a chassis and two wheels that slide up and down on springs. Every other force is a "row":
// one line of push between two bodies with a limit on how hard it may push. Contacts, grip, brakes, engines and
// winch cables are all rows, solved together a few times in each small step. No row can push harder than its limit,
// which is what keeps a cable from ever exploding.
window.WINCH_SIM = (function () {
  'use strict';
  var STEP = 1 / 240, TURNS = 12, G = 9.8, R = 0.5, SKIN = 0.06;
  var TOP = 3.8, BACK = 2.6;                       // Fastest crawl, forward and in reverse.
  var REACH = 14, LONGEST = 17, SHORTEST = 1.3;    // Cable: how far it can be hooked, let out and reeled in.
  var REEL = 1.15, PAY = 1.3, PULL = 24000, HOLD = 42000; // Winch speed, and how hard it pulls and holds.
  var BUMP = 0.15, DROOP = 0.17;                   // How far a wheel moves up and down from where it rests.

  // Shapes are in the units of the truck art, where a wheel is 25 across the middle and y points down.
  // grip: how well the tires hold. drive: share of the engine at the rear and front wheels. high: center of mass.
  var TRUCKS = [
    { name: 'Rust', about: 'Short and light. Climbs best.', mass: 950, high: 0.8, grip: 1.06, force: 9400, drive: [0.5, 0.5], rear: 34, front: 130,
      hull: [[8, -31], [-13, -46], [-13, -74], [5, -97], [94, -97], [153, -62], [162, -48], [150, -31]], hooks: [[-8, -38], [161, -36]] },
    { name: 'Slate', about: 'Long and heavy. A good anchor.', mass: 1500, high: 0.82, grip: 0.86, force: 11000, drive: [0.5, 0.5], rear: 42, front: 180,
      hull: [[12, -30], [-5, -46], [0, -62], [5, -95], [146, -95], [209, -60], [216, -48], [202, -30]], hooks: [[-5, -36], [216, -36]] },
    { name: 'Ochre', about: 'Top-heavy, and only its back wheels drive.', mass: 1150, high: 0.95, grip: 0.95, force: 8600, drive: [1, 0], rear: 42, front: 160,
      hull: [[12, -29], [-4, -44], [0, -62], [4, -104], [80, -104], [126, -92], [194, -58], [201, -46], [182, -29]], hooks: [[-4, -34], [200, -34]] }
  ];
  TRUCKS.forEach(function (T) {
    var mid = (T.rear + T.front) / 2;
    function local(p) { return [(p[0] - mid) / 50, -p[1] / 50 - T.high]; }
    T.mid = mid; T.half = (T.front - T.rear) / 100; T.rest = R - T.high;
    T.shape = T.hull.map(local).reverse(); // Counterclockwise with y up.
    T.hook = T.hooks.map(local);
    T.inertia = T.mass * 1.15 * (Math.pow(4 * T.half * 0.75, 2) + 1.4) / 12;
    var w = Math.PI * 2 * 1.75;
    T.k = T.mass / 2 * w * w; T.c = T.mass / 2 * w * 2 * 0.42;
  });
  var WHEEL = 55;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function toward(v, to, by) { return v < to ? Math.min(to, v + by) : Math.max(to, v - by); }
  function body(x, y, m, i) { return { x: x, y: y, a: 0, vx: 0, vy: 0, w: 0, im: 1 / m, ii: 1 / i }; }

  // ---------- The ground: points from left to right, solid below ----------

  function Ground(points) {
    this.p = points; this.cell = 1; this.first = [];
    for (var i = 0, x = Math.floor(points[0][0]); x <= points[points.length - 1][0] + 1; x++) {
      while (i < points.length - 2 && points[i + 1][0] < x) i++;
      this.first.push(i);
    }
    this.x0 = points[0][0]; this.x1 = points[points.length - 1][0];
  }
  Ground.prototype.at = function (x) { return this.first[clamp(Math.floor(x - this.x0) , 0, this.first.length - 1)]; };
  Ground.prototype.height = function (x) {
    var p = this.p, i = this.at(x);
    while (i < p.length - 2 && p[i + 1][0] < x) i++;
    var a = p[i], b = p[i + 1];
    return a[1] + (b[1] - a[1]) * clamp((x - a[0]) / (b[0] - a[0] || 1), 0, 1);
  };
  // Every place a circle touches the ground, as [x, y, normal x, normal y, gap].
  Ground.prototype.touch = function (cx, cy, r, out) {
    var p = this.p, i = this.at(cx - r - 0.1), near = r + 0.03, under = cy < this.height(cx);
    out.length = 0;
    for (; i < p.length - 1 && p[i][0] <= cx + near; i++) {
      var a = p[i], b = p[i + 1];
      if (b[0] < cx - near) continue;
      var dx = b[0] - a[0], dy = b[1] - a[1], k = clamp(((cx - a[0]) * dx + (cy - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1);
      var qx = a[0] + dx * k, qy = a[1] + dy * k, nx = cx - qx, ny = cy - qy, d = Math.hypot(nx, ny), l = Math.hypot(dx, dy) || 1;
      if (under) { // The middle is in the ground, so only the nearest way out counts.
        if (!out.length || d < out[0][5]) out[0] = [qx, qy, -dy / l, dx / l, -d - r, d, i];
        continue;
      }
      if (d > near) continue;
      if (d < 1e-6) { nx = -dy / l; ny = dx / l; } else { nx /= d; ny /= d; }
      for (var j = 0; j < out.length; j++) if (Math.abs(out[j][0] - qx) + Math.abs(out[j][1] - qy) < 0.02) break;
      if (j === out.length) out.push([qx, qy, nx, ny, d - r, d, i]);
    }
    return out;
  };

  // The shortest way for a cable between two points without going through the ground: the upper hull of what lies between.
  function cablePath(ground, x1, y1, x2, y2) {
    var flip = x1 > x2, p = ground.p, list = [], out = [], i;
    if (flip) { i = x1; x1 = x2; x2 = i; i = y1; y1 = y2; y2 = i; }
    list.push([x1, y1]);
    for (i = ground.at(x1); i < p.length && p[i][0] < x2; i++) if (p[i][0] > x1) list.push([p[i][0], p[i][1] + 0.03]);
    list.push([x2, y2]);
    list.forEach(function (c) {
      while (out.length > 1) {
        var a = out[out.length - 2], b = out[out.length - 1];
        if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) >= 0) out.pop(); else break;
      }
      out.push(c);
    });
    if (flip) out.reverse();
    return out;
  }
  function pathLength(p) { for (var i = 1, l = 0; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return l; }

  // ---------- One run of a trail ----------

  function Sim(trail) {
    this.trail = trail; this.ground = new Ground(trail.points); this.mud = trail.mud; this.trees = trail.trees;
    this.time = 0; this.active = 0; this.cables = [null, null, null]; this.rewinds = 0; this.events = []; this.ticks = 0;
    this.input = { gas: 0, reel: 0 }; this.team = null; this.over = ''; this.past = []; this.touched = []; this.warm = new Map();
    var self = this;
    this.trucks = TRUCKS.map(function (T, i) {
      var x = trail.starts[i], y0 = self.ground.height(x - T.half), y1 = self.ground.height(x + T.half), a = Math.atan2(y1 - y0, 2 * T.half), c = Math.cos(a), s = Math.sin(a);
      function at(px, py) { return [x + px * c - py * s, (y0 + y1) / 2 + 0.02 + px * s + py * c]; }
      var m = at(0, T.high), b = body(m[0], m[1], T.mass, T.inertia); b.a = a;
      var t = { id: i, body: b, wheels: [-1, 1].map(function (s) { var p = at(s * T.half, R); return body(p[0], p[1], WHEEL, WHEEL * R * R * 0.6); }),
        gas: 0, brake: 1, free: false, lay: 0, home: false, ground: [0, 0], slip: [0, 0], mud: [0, 0], hit: 0, sag: [0, 0], load: [0, 0] };
      return t;
    });
    for (var n = 0; n < 240; n++) this.tick(); // Settle on the springs.
    this.time = 0; this.events.length = 0; this.keep();
  }

  // Where a point fixed to the chassis is now.
  function place(t, p) { var c = Math.cos(t.body.a), s = Math.sin(t.body.a); return [t.body.x + p[0] * c - p[1] * s, t.body.y + p[0] * s + p[1] * c]; }
  Sim.prototype.hook = function (truck, end) { return place(this.trucks[truck], TRUCKS[truck].hook[end]); };

  // ---------- Who is driving ----------

  // One person drives one truck at a time: `active`, with `input`. Played together, `team` is a list of
  // { truck, input: { gas, reel } }, one for each person, and no truck is in it twice.
  Sim.prototype.drivers = function () { return this.team || [{ truck: this.active, input: this.input }]; };

  // ---------- The winch ----------

  // A cable belongs to the truck whose winch it is: { from, end, tree } or { from, end, truck, other }.
  Sim.prototype.ends = function (c) {
    var b = c.tree >= 0 ? this.trees[c.tree] : this.hook(c.truck, c.other);
    return [this.hook(c.from, c.end), c.tree >= 0 ? [b.x, b.y + b.eye] : b];
  };
  Sim.prototype.pathOf = function (c) { var e = this.ends(c); return cablePath(this.ground, e[0][0], e[0][1], e[1][0], e[1][1]); };
  // The cable the active truck can work: its own, or one hooked to it.
  Sim.prototype.cable = function (i) {
    if (i === undefined) i = this.active;
    if (this.cables[i]) return this.cables[i];
    for (var j = 0; j < 3; j++) if (this.cables[j] && this.cables[j].truck === i) return this.cables[j];
    return null;
  };
  // Everything a truck could hook to from here, best first. Without a number, the active one.
  Sim.prototype.targets = function (i) {
    if (i === undefined) i = this.active;
    var self = this, list = [], me = this.trucks[i].body;
    if (this.busy(i)) return list;
    function add(c, x) {
      c.from = i; c.end = x > me.x ? 1 : 0;
      var len = pathLength(self.pathOf(c));
      if (len > REACH || len < SHORTEST) return;
      c.ahead = x > me.x; c.len = len; c.at = self.ends(c)[1]; list.push(c);
    }
    this.trees.forEach(function (t, k) { add({ tree: k, truck: -1 }, t.x); });
    this.trucks.forEach(function (t, k) {
      if (k === i || self.cables[k] && self.cables[k].truck === i) return;
      // Not through a truck in between.
      if (self.trucks.some(function (o, n) { return n !== i && n !== k && (o.body.x - me.x) * (o.body.x - t.body.x) < 0; })) return;
      add({ tree: -1, truck: k, other: t.body.x > me.x ? 0 : 1 }, t.body.x);
    });
    // Trees ahead come first, as they never slip, then trucks ahead, then whatever is behind.
    function rank(c) { return c.ahead ? (c.tree >= 0 && c.len > 3.5 ? 0 : 1) : 2; }
    return list.sort(function (a, b) { return rank(a) - rank(b) || (a.ahead ? b.len - a.len : a.len - b.len); });
  };
  // Alone, one cable at a truck is enough. Played together, the truck someone is hooked to still has its own winch free,
  // or the person anchoring would be stuck watching.
  Sim.prototype.busy = function (i) { return this.team ? this.cables[i] : this.cable(i); };
  Sim.prototype.attach = function (c, i) {
    if (i === undefined) i = this.active;
    if (!c || this.busy(i)) return false;
    var back = c.truck >= 0 && this.cables[c.truck];
    if (back && back.truck === i) return false; // Two trucks can't be hooked to each other.
    var len = pathLength(this.pathOf(c));
    this.cables[i] = { from: i, end: c.end, tree: c.tree, truck: c.truck, other: c.other, length: len + 0.03, len: len, pull: 0, strain: 0, stall: 0 };
    this.events.push({ type: 'hook' });
    return true;
  };
  Sim.prototype.detach = function (i) {
    var c = this.cable(i);
    if (!c) return false;
    this.cables[c.from] = null; this.events.push({ type: 'unhook', pull: c.pull });
    return true;
  };
  Sim.prototype.pick = function (i) { if (i === this.active || !this.trucks[i]) return false; this.active = i; return true; };

  // Which end of a cable gives. The stuck one does: whoever is in mud, then whoever is lower, then whoever is behind.
  Sim.prototype.gives = function (c) {
    if (c.tree >= 0) return c.from;
    var self = this, a = c.from, b = c.truck, says = -1, agreed = true;
    function depth(i) { var t = self.trucks[i]; return t.body.y - (t.mud[0] + t.mud[1] > 0.3 ? 4 : 0); }
    this.drivers().forEach(function (o) {
      var me = o.truck, gas = o.input.gas;
      if (!gas || a !== me && b !== me) return;
      var other = a === me ? b : a, gives = gas * (self.trucks[other].body.x - self.trucks[me].body.x) > 0 ? me : other; // Driving away tows the other one.
      if (says >= 0 && says !== gives) agreed = false;
      says = gives;
    });
    if (says >= 0 && agreed) return says;
    var d = depth(a) - depth(b);
    if (Math.abs(d) > 0.6) return d < 0 ? a : b;
    return this.trucks[a].body.x < this.trucks[b].body.x ? a : b;
  };

  // ---------- Rows ----------

  // a and b are bodies (b may be null). j is how the row's speed depends on each: x, y and turn.
  function row(list, a, ax, ay, aw, b, bx, by, bw, bias, lo, hi) {
    var k = (ax * ax + ay * ay) * a.im + aw * aw * a.ii + (b ? (bx * bx + by * by) * b.im + bw * bw * b.ii : 0);
    var r = { a: a, ax: ax, ay: ay, aw: aw, b: b, bx: bx, by: by, bw: bw, m: 1 / k, bias: bias, lo: lo, hi: hi, sum: 0, on: null, mu: 0, soft: 0 };
    list.push(r);
    return r;
  }
  // Each row starts from what it did last step, so a parked truck stays exactly where it is.
  function warm(r, key, old, now) {
    now.set(key, r);
    var o = old.get(key);
    if (!o) return r;
    var d = clamp(o.sum * 0.95, r.on ? -Infinity : r.lo, r.on ? Infinity : r.hi), a = r.a, b = r.b;
    r.sum = d;
    a.vx += r.ax * d * a.im; a.vy += r.ay * d * a.im; a.w += r.aw * d * a.ii;
    if (b) { b.vx += r.bx * d * b.im; b.vy += r.by * d * b.im; b.w += r.bw * d * b.ii; }
    return r;
  }
  function solve(r) {
    var a = r.a, b = r.b, v = r.ax * a.vx + r.ay * a.vy + r.aw * a.w + (b ? r.bx * b.vx + r.by * b.vy + r.bw * b.w : 0);
    if (r.on) { r.hi = r.on.sum * r.mu; r.lo = -r.hi; }
    var next = clamp(r.sum - (v + r.bias) * r.m, r.lo, r.hi), d = next - r.sum;
    if (!d) return;
    r.sum = next;
    a.vx += r.ax * d * a.im; a.vy += r.ay * d * a.im; a.w += r.aw * d * a.ii;
    if (b) { b.vx += r.bx * d * b.im; b.vy += r.by * d * b.im; b.w += r.bw * d * b.ii; }
  }
  // How fast a contact may close, or must open. A gap may close exactly, and an overlap eases out.
  function mend(gap) { return gap > 0 ? gap / STEP : Math.max(-1.2, (Math.min(0, gap + 0.006)) * 0.15 / STEP); }
  function contact(list, a, b, px, py, nx, ny, gap, mu, key, old, now) {
    var rx = px - a.x, ry = py - a.y, sx = b ? px - b.x : 0, sy = b ? py - b.y : 0;
    var n = row(list, a, nx, ny, rx * ny - ry * nx, b, -nx, -ny, -(sx * ny - sy * nx), mend(gap), 0, Infinity);
    var tx = ny, ty = -nx, f = row(list, a, tx, ty, rx * ty - ry * tx, b, -tx, -ty, -(sx * ty - sy * tx), 0, 0, 0);
    f.on = n; f.mu = mu;
    warm(n, key, old, now); warm(f, key + 0.5, old, now);
    return n;
  }

  Sim.prototype.inMud = function (x, low) {
    for (var i = 0; i < this.mud.length; i++) { var m = this.mud[i]; if (x > m.x0 && x < m.x1 && low < m.y) return m.y - low; }
    return 0;
  };

  Sim.prototype.tick = function () {
    var self = this, h = STEP, rows = [], cableRows = [], tires = [], trucks = this.trucks, ground = this.ground, touched = this.touched, old = this.warm, now = new Map(), i;
    this.ticks++; this.warm = now;

    // Decide who drives, who holds and who rolls.
    trucks.forEach(function (t) { t.free = false; t.help = 0; });
    var drivers = this.drivers(), pedal = [0, 0, 0], worked = new Map();
    drivers.forEach(function (o) {
      var i = o.truck, c = self.cable(i), w;
      pedal[i] = o.input.gas;
      if (!c) return;
      if (!(w = worked.get(c))) worked.set(c, w = { reel: 0, gas: [] });
      w.reel = clamp(w.reel + o.input.reel, -1, 1);
      if (o.input.gas) w.gas.push(i);
    });
    worked.forEach(function (w, c) {
      var giver = self.gives(c), g = trucks[giver];
      if (w.reel || w.gas.some(function (i) { return i !== giver; })) {
        g.free = true;
        if (w.reel > 0) { var e = self.ends(c), to = c.from === giver ? 1 : 0; g.help = e[to][0] > g.body.x ? 1 : -1; }
      }
    });

    this.cables.forEach(function (c) {
      if (!c) return;
      var path = self.pathOf(c), len = pathLength(path), n = path.length, a = trucks[c.from].body, b = c.tree >= 0 ? null : trucks[c.truck].body;
      c.len = len;
      c.busy = worked.has(c) ? worked.get(c).reel : 0;
      if (c.busy > 0) {
        // Slack comes in fast. Under load the drum slows, and at its limit it stalls.
        var load = clamp(c.pull / PULL, 0, 1), next = c.length - (c.length > len + 0.1 ? 5 : REEL * (1 - load * 0.45)) * h;
        c.length = Math.max(SHORTEST, Math.min(c.length, Math.max(next, len - 0.12)));
      } else if (c.busy < 0) c.length = Math.min(LONGEST, Math.max(c.length, Math.min(c.length + PAY * h, len + 0.6)));
      var p = path[0], q = path[1], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, ux = (p[0] - q[0]) / l, uy = (p[1] - q[1]) / l;
      var P = path[n - 1], Q = path[n - 2], L = Math.hypot(Q[0] - P[0], Q[1] - P[1]) || 1, wx = (P[0] - Q[0]) / L, wy = (P[1] - Q[1]) / L;
      var over = len - c.length, r;
      r = row(cableRows, a, ux, uy, (p[0] - a.x) * uy - (p[1] - a.y) * ux, b, wx, wy, b ? (P[0] - b.x) * wy - (P[1] - b.y) * wx : 0,
        over > 0 ? Math.min(REEL * 1.1, over * 9) : over / h, -(c.busy > 0 ? PULL : HOLD) * h, 0);
      c.row = warm(r, 1e7 + c.from, old, now);
      if (over > 0.5) c.length = len - 0.5; // The drum slips before anything breaks.
    });

    trucks.forEach(function (t, i) {
      var T = TRUCKS[i], c = t.body, cos = Math.cos(c.a), sin = Math.sin(c.a), gas = pedal[i], driving = gas && !self.over;
      c.vy -= G * h;
      c.w *= 1 - 0.25 * h;
      var speed = c.vx * cos + c.vy * sin;
      // The pedal eases on, so a tap is a nudge and a hold is a run-up.
      t.gas = toward(t.gas, driving ? gas : t.free ? t.help * 0.32 : 0, (driving && gas * t.gas >= 0 ? 1.5 : 5) * h);
      var against = driving && gas * speed < -0.35, brake = driving ? (against ? 0.8 : 0) : t.free ? 0 : 1;
      t.brake = toward(t.brake, brake, (brake ? 2.2 : 9) * h);

      t.wheels.forEach(function (w, k) {
        var key = (i * 4 + k) * 1e5;
        w.vy -= G * h;
        // The strut: a spring and damper along it, a stop at each end, and nothing sideways.
        var dx = w.x - c.x, dy = w.y - c.y, ux = -sin, uy = cos, s = dx * ux + dy * uy, arm = dx * uy - dy * ux;
        var v = ux * (w.vx - c.vx) + uy * (w.vy - c.vy) - arm * c.w, f = (T.k * (T.rest - s) - T.c * v - T.mass * G / 2) * h;
        w.vx += ux * f * w.im; w.vy += uy * f * w.im; c.vx -= ux * f * c.im; c.vy -= uy * f * c.im; c.w -= arm * f * c.ii;
        t.sag[k] = s - T.rest;
        warm(row(rows, w, cos, sin, 0, c, -cos, -sin, -(dx * sin - dy * cos), (dx * cos + dy * sin - (k ? T.half : -T.half)) * 0.25 / h, -Infinity, Infinity), key + 1, old, now);
        if (t.sag[k] > BUMP - 0.03) row(rows, w, -ux, -uy, 0, c, ux, uy, arm, t.sag[k] < BUMP ? (BUMP - t.sag[k]) / h : (BUMP - t.sag[k]) * 0.15 / h, 0, Infinity);
        if (t.sag[k] < -DROOP + 0.03) row(rows, w, ux, uy, 0, c, -ux, -uy, -arm, t.sag[k] > -DROOP ? (t.sag[k] + DROOP) / h : (t.sag[k] + DROOP) * 0.15 / h, 0, Infinity);

        // The engine and the brakes, both turning the wheel against the chassis.
        var want = -t.gas * (t.gas > 0 ? TOP : BACK) / R, force = t.free ? 5000 : T.force;
        var turn = Math.abs(t.gas) > 0.02 && t.brake < 0.5 ? force * R * T.drive[k] * (0.35 + 0.65 * Math.abs(t.gas)) : 0;
        if (t.free) turn = Math.abs(t.gas) > 0.02 ? 5000 * R * 0.5 : 0;
        if (turn) warm(row(rows, w, 0, 0, 1, c, 0, 0, -1, -want, -turn * h, turn * h), key + 2, old, now);
        else if (t.brake > 0.05) { turn = 26000 * R * t.brake * t.brake; warm(row(rows, w, 0, 0, 1, c, 0, 0, -1, 0, -turn * h, turn * h), key + 2, old, now); }

        // Mud holds the wheel back and takes most of its grip.
        var deep = clamp(self.inMud(w.x, w.y - R) / R, 0, 1.4), drag = Math.exp(-deep * 1500 * h * w.im * 0.05);
        t.mud[k] = deep;
        if (deep) {
          var push = -deep * deep * 1900 * h;
          c.vx += push * clamp(w.vx, -3, 3) * c.im; w.vy *= drag; w.w *= Math.exp(-deep * 1.6 * h);
        }
        ground.touch(w.x, w.y, R, touched);
        t.load[k] = 0;
        for (var n = 0; n < touched.length; n++) {
          var q = touched[n], N = contact(rows, w, null, q[0], q[1], q[2], q[3], q[4], T.grip * (deep ? 1 - 0.7 * Math.min(1, deep * 1.3) : 1) * (self.trail.slick || 1), key + 10 + q[6], old, now);
          tires.push({ t: t, k: k, n: N });
        }
      });

      // The body: its corners against the ground, and the ground's corners against its edges.
      var pts = T.shape.map(function (p) { return [c.x + p[0] * cos - p[1] * sin, c.y + p[0] * sin + p[1] * cos]; }), left = Infinity, right = -Infinity, was = rows.length, n;
      t.pts = pts;
      pts.forEach(function (p, m) {
        var key = (i * 4 + 2) * 1e5 + m * 1e4 + 10;
        left = Math.min(left, p[0]); right = Math.max(right, p[0]);
        ground.touch(p[0], p[1], SKIN, touched);
        for (n = 0; n < touched.length; n++) contact(rows, c, null, touched[n][0], touched[n][1], touched[n][2], touched[n][3], touched[n][4], 0.4, key + touched[n][6], old, now);
        if (p[0] < ground.x0 + 0.5) contact(rows, c, null, p[0], p[1], 1, 0, p[0] - ground.x0 - 0.2, 0.1, key - 5, old, now);
        if (p[0] > ground.x1 - 0.5) contact(rows, c, null, p[0], p[1], -1, 0, ground.x1 - 0.2 - p[0], 0.1, key - 4, old, now);
      });
      for (var j = ground.at(left - 0.1); j < ground.p.length && ground.p[j][0] < right + 0.1; j++) {
        var g = ground.p[j], hit = g[0] > left - 0.1 && nearest(pts, g[0], g[1]);
        if (hit && hit[2] < SKIN + 0.03 && hit[2] > -0.5) contact(rows, c, null, g[0], g[1], -hit[0], -hit[1], hit[2] - SKIN, 0.4, (i * 4 + 3) * 1e5 + j, old, now);
      }
      t.belly = rows.length > was;
      t.first = was; t.last = rows.length;
    });

    // Truck against truck.
    for (i = 0; i < 3; i++) for (var j = 0; j < 3; j++) if (i !== j && Math.abs(trucks[i].body.x - trucks[j].body.x) < 6) {
      trucks[i].pts.forEach(function (p, m) {
        var hit = nearest(trucks[j].pts, p[0], p[1]);
        if (hit[2] < 0.05) contact(rows, trucks[i].body, trucks[j].body, p[0], p[1], hit[0], hit[1], hit[2], 0.25, 2e7 + i * 100 + j * 10 + m, old, now);
      });
    }

    var speeds = trucks.map(function (t) { return [t.body.vx, t.body.vy]; });
    for (i = 0; i < TURNS; i++) {
      for (j = 0; j < cableRows.length; j++) solve(cableRows[j]);
      for (j = 0; j < rows.length; j++) solve(rows[j]);
    }

    this.cables.forEach(function (c) {
      if (!c) return;
      c.pull += (-c.row.sum / h - c.pull) * 0.08; c.row = null;
      c.stall = c.busy > 0 && c.pull > PULL * 0.93 ? c.stall + h : 0;
    });
    tires.forEach(function (o) { o.t.load[o.k] += o.n.sum / h; });
    trucks.forEach(function (t, i) {
      var c = t.body, all = [c].concat(t.wheels), T = TRUCKS[i], cos = Math.cos(c.a), sin = Math.sin(c.a);
      all.forEach(function (b) { b.x += b.vx * h; b.y += b.vy * h; b.a += b.w * h; });
      var hit = Math.hypot(c.vx - speeds[i][0], c.vy - speeds[i][1]);
      t.hit = Math.max(t.hit * 0.97, hit);
      if (hit > 0.35 && t.belly && self.ticks > 240) self.events.push({ type: 'knock', truck: i, force: hit });
      t.wheels.forEach(function (w, k) { t.ground[k] = t.load[k] > 50 ? 0.08 : t.ground[k] - h; t.slip[k] = t.ground[k] > 0 ? -w.w * R - (w.vx * cos + w.vy * sin) : 0; });
      // On its side or its roof for a moment, and it's over.
      var lean = Math.abs(Math.atan2(sin, cos));
      t.lay = lean > 1.45 ? t.lay + h * (lean > 2.2 ? 2.5 : 1) : 0;
      if (t.lay > 0.8 && !self.over) { self.over = 'rolled'; self.rolled = i; self.events.push({ type: 'rolled', truck: i }); }
      var home = c.x - T.half > self.trail.finish;
      if (home && !t.home) self.events.push({ type: 'home', truck: i });
      t.home = home;
    });
    if (!this.over) this.time += h;
    if (!this.over && trucks.every(function (t) { return t.home && Math.abs(t.body.a) < 1; })) { this.over = 'won'; this.events.push({ type: 'won' }); }

    // A cable that has done its job lets go: the truck has reached its tree.
    this.cables.forEach(function (c, i) {
      if (!c || c.tree < 0) return;
      var e = self.ends(c), past = c.end ? e[0][0] - e[1][0] : e[1][0] - e[0][0];
      if (past > 0.4) { self.cables[i] = null; self.events.push({ type: 'unhook', reached: true }); }
    });
  };

  // The way out of a convex shape and how far away it is (negative inside).
  function nearest(pts, x, y) {
    var best = -Infinity, bx = 0, by = 0, near = Infinity, qx = 0, qy = 0;
    for (var i = 0; i < pts.length; i++) {
      var a = pts[i], b = pts[(i + 1) % pts.length], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), d = ((x - a[0]) * dy - (y - a[1]) * dx) / l;
      if (d > best) { best = d; bx = dy / l; by = -dx / l; }
      if (d > 0) {
        var k = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (l * l), 0, 1), ex = x - a[0] - dx * k, ey = y - a[1] - dy * k, e = Math.hypot(ex, ey);
        if (e < near) { near = e; qx = ex / (e || 1); qy = ey / (e || 1); }
      }
    }
    return near < Infinity && near > 1e-6 ? [qx, qy, near] : [bx, by, best];
  }

  // Moves everything on by one frame of 1/60 s.
  Sim.prototype.step = function () {
    for (var i = 0; i < 4; i++) this.tick();
    if (!this.over && this.time - this.past[this.past.length - 1].time > 0.5) this.keep();
  };

  // ---------- Rewinding ----------

  Sim.prototype.keep = function () {
    this.past.push({ time: this.time, state: JSON.stringify([this.trucks.map(function (t) { var o = {}; Object.keys(t).forEach(function (k) { if (k !== 'pts') o[k] = t[k]; }); return o; }), this.cables, this.active]) });
    if (this.past.length > 600) this.past.splice(1, 1); // The start is always kept.
  };
  Sim.prototype.rewind = function (seconds) {
    var to = this.time - (seconds || 5), p = this.past;
    while (p.length > 1 && p[p.length - 1].time > to) p.pop();
    var s = JSON.parse(p[p.length - 1].state), now = this.time;
    this.trucks = s[0]; this.cables = s[1]; this.active = s[2];
    // The clock keeps what was spent, so rewinding never saves time.
    this.past.forEach(function (k) { k.time += now - p[p.length - 1].time; }, this);
    this.time = now; this.over = ''; this.rewinds++; this.events.length = 0; this.input = { gas: 0, reel: 0 }; this.warm = new Map();
    if (this.team) this.team.forEach(function (o) { o.input = { gas: 0, reel: 0 }; });
  };

  // ---------- Scoring ----------

  // 1,000 for each truck, up to 2,000 for time and 1,000 for never rewinding.
  Sim.prototype.result = function () {
    var par = this.trail.par, quick = Math.round(2000 * clamp((par * 2.5 - this.time) / (par * 1.5), 0, 1) / 10) * 10, clean = Math.max(0, 1000 - this.rewinds * 250);
    return { time: this.time, quick: quick, clean: clean, score: 3000 + quick + clean, par: this.time <= par, spotless: !this.rewinds,
      marks: 1 + (this.time <= par ? 1 : 0) + (this.rewinds ? 0 : 1) };
  };

  return { TRUCKS: TRUCKS, Sim: Sim, Ground: Ground, R: R, STEP: STEP, REACH: REACH, PULL: PULL, TOP: TOP, pathLength: pathLength, place: place, clamp: clamp };
})();
