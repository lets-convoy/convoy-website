// The rules of Switchback, with no drawing or input in them. game.js steps this and draw.js draws it.
//
// You drive the front wheels of the lead truck, and they leave a line. Every truck behind puts its front wheels on
// exactly that line, and its back wheels are pulled along after them, as on a real truck. The longer the truck, the more
// its back wheels cut the corner. Where each truck will go is therefore known as soon as you have driven the line,
// which is how the game can show you a mistake before the last truck reaches it.
//
// Distances are in units: a jeep is about 44 long. y runs down the screen and roads run up it, so a left turn is negative.
(function (root) {
  'use strict';
  var STEP = 4;      // between points on the road
  var LAY = 2;       // between points on the line you drive
  var TRACK = 10;    // from the middle of a truck to its wheels
  var TOP = 178, CREEP = 42, GAS = 66, BRAKE = 175, GRIP = 122, TIGHT = 1 / 33;
  var SLACK = [3, 12], SLACK_AT = [110, 46]; // how far a wheel can hang over the edge at speed, and when creeping
  var BITE = 5.5, NEAR = 9;                  // a loose edge breaks off this much each time a wheel comes this close
  var LEAD_IN = 640, RUN_OUT = 660;

  // base is between the axles, nose and tail stick out past them.
  var TRUCKS = {
    jeep: { name: 'jeep', base: 24, nose: 9, tail: 11 },
    pickup: { name: 'pickup', base: 32, nose: 10, tail: 13 },
    wagon: { name: 'wagon', base: 37, nose: 10, tail: 13 },
    hauler: { name: 'flatbed', base: 54, nose: 11, tail: 17 }
  };
  var ROOM = 22; // between bumpers

  // Each piece of road is [length] for a straight or [degrees, radius] for a bend, with left as positive.
  // wide is from the middle to the edge. A third value of 1 makes the edges of that piece loose.
  var ROADS = [
    { id: 'grade', name: 'Easy Grade', note: 'Three wide hairpins', look: 'ophir', wide: 40, trucks: ['jeep', 'wagon', 'hauler'], star: 21,
      line: [[220], [180, 84], [330], [-180, 80], [150], [35, 160], [-35, 160], [130], [180, 76], [280]] },
    { id: 'ladder', name: 'The Ladder', note: 'Six in a row', look: 'pines', wide: 34, trucks: ['jeep', 'wagon', 'hauler'], star: 31,
      line: [[220], [180, 72], [230], [-180, 70], [200], [180, 68], [260], [-180, 70], [150], [180, 67], [220], [-180, 66], [240]] },
    { id: 'mesa', name: 'Loose Mesa', note: 'The edge breaks off', look: 'mesa', wide: 40, trucks: ['jeep', 'wagon', 'hauler'], star: 33,
      line: [[160], [30, 170, 1], [60], [150, 76, 1], [300, 0, 1], [-190, 74, 1], [200], [50, 130, 1], [-40, 130, 1], [60], [180, 70, 1], [90], [-60, 120, 1], [60, 120, 1], [110], [-180, 74, 1], [150], [90, 72, 1], [120], [-90, 72, 1], [200]] },
    { id: 'long', name: 'Long Haul', note: 'Four trucks', look: 'dusk', wide: 34, trucks: ['jeep', 'pickup', 'wagon', 'hauler'], star: 39.5,
      line: [[200], [90, 72], [70], [90, 70], [240], [-50, 110], [50, 110], [120], [-180, 70], [190], [45, 110], [-45, 110], [120], [180, 66], [330], [-90, 70], [60], [-90, 68], [90], [40, 100], [-40, 100], [100], [180, 66], [120], [-180, 67], [240]] },
    { id: 'winter', name: 'Winter Ridge', note: 'Four trucks on snow', look: 'winter', wide: 36, trucks: ['jeep', 'pickup', 'wagon', 'hauler'], grip: 0.72, star: 42,
      line: [[200], [180, 84], [260], [-70, 110], [-110, 76], [220], [40, 140], [-40, 140], [60], [180, 74], [320], [-180, 72], [120], [55, 110], [-55, 110], [90], [190, 72], [-10, 200], [120], [-180, 74], [260]] }
  ];

  function wrap(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }

  // Turns a road into points: x, y, the way it runs, how sharply it bends and whether its edge is loose.
  function build(road) {
    if (road.points) return road;
    var pts = [], x = 0, y = 0, a = 0, bends = [];
    function add(length, bend, loose) {
      var n = Math.max(1, Math.round(length / STEP)), d = length / n;
      for (var i = 0; i < n; i++) {
        pts.push({ x: x, y: y, a: a, bend: bend, loose: loose });
        a += bend * d / 2; x += Math.cos(a) * d; y += Math.sin(a) * d; a += bend * d / 2;
      }
    }
    x = -LEAD_IN; add(LEAD_IN, 0, false); road.start = pts.length;
    road.line.forEach(function (p) {
      if (p.length === 1 || !p[1]) { add(p[0], 0, !!p[2]); return; }
      var angle = Math.abs(p[0]) * Math.PI / 180, from = pts.length;
      add(angle * p[1], (p[0] > 0 ? -1 : 1) / p[1], !!p[2]);
      if (Math.abs(p[0]) >= 90) {
        var last = bends[bends.length - 1];
        // Two halves of one hairpin count once.
        if (last && last.to > from - 40 && last.left === p[0] > 0) last.to = pts.length;
        else bends.push({ from: from, to: pts.length, left: p[0] > 0 });
      }
    });
    road.finish = pts.length; add(RUN_OUT, 0, false);
    road.points = pts; road.bends = bends; road.length = pts.length;
    // Splits are taken as the lead truck leaves each hairpin.
    road.splits = bends.map(function (b) { return Math.min(road.finish - 1, b.to + 6); });
    return road;
  }

  function Sim(road, options) {
    options = options || {};
    this.road = build(road); this.grip = GRIP * (road.grip || 1);
    this.time = 0; this.clock = 0; this.wait = options.wait === undefined ? 1 : options.wait;
    this.speed = 0; this.steer = 0; this.input = 0; this.brake = false; this.skid = 0; this.scrape = 0;
    this.over = ''; this.events = []; this.wrecks = []; this.splits = []; this.marks = []; this.home = false; this.crumbled = 0;
    var s = this, at = 0, P = road.points, start = P[road.start];
    // The convoy waits in a row behind the line, with the lead truck's front wheels just short of it.
    this.trucks = road.trucks.map(function (kind, i) {
      var T = TRUCKS[kind], before = i && TRUCKS[road.trucks[i - 1]];
      if (i) at += before.base + before.tail + ROOM + T.nose;
      return { kind: kind, type: T, id: i, behind: at, rx: [], ry: [], over: [], spot: [], bite: [new Int32Array(road.length), new Int32Array(road.length)], safe: 0 };
    });
    this.all = this.trucks.slice();
    this.count = this.trucks.length;
    this.x = start.x - 12; this.y = start.y; this.dir = start.a; this.near = road.start - 3;
    // Lay the line they are already standing on.
    this.line = []; this.lost = 0; this.laid = 0;
    var from = this.x - at - 6;
    this.trucks.forEach(function (t) { t.ex = from - t.type.base; t.ey = 0; });
    this.near = Math.max(0, Math.round((from + LEAD_IN) / STEP));
    for (var x = from; x <= this.x + 0.001; x += LAY) this.lay(x, 0, 0);
    this.rest = 0;
    this.trucks.forEach(function (t) { t.i = s.line.length - 1 - Math.round(t.behind / LAY); });
  }
  var S = Sim.prototype;

  // Where a point is on the road: the nearest piece, and how far to the side (left is negative).
  // Only looks near `hint`, so the next leg down can't be mistaken for this one.
  S.locate = function (x, y, hint, reach) {
    var P = this.road.points, best = 1e9, at = hint, lo = Math.max(0, hint - (reach || 14)), hi = Math.min(P.length - 1, hint + (reach || 14));
    for (var i = lo; i <= hi; i++) { var dx = x - P[i].x, dy = y - P[i].y, d = dx * dx + dy * dy; if (d < best) { best = d; at = i; } }
    var p = P[at];
    return { i: at, side: -(x - p.x) * Math.sin(p.a) + (y - p.y) * Math.cos(p.a), far: Math.sqrt(best) };
  };

  // Adds a point to the line and works out where every truck's wheels will be when its front reaches it.
  S.lay = function (x, y, dir) {
    var s = this, n = this.line.length, W = this.road.wide, P = this.road.points;
    var here = this.locate(x, y, this.near);
    this.near = here.i;
    this.line.push({ x: x, y: y, dir: dir, road: here.i, side: here.side });
    this.trucks.forEach(function (t, order) {
      var L = t.type.base, dx = t.ex - x, dy = t.ey - y, d = Math.hypot(dx, dy) || 1;
      t.ex = x + dx * L / d; t.ey = y + dy * L / d;
      t.rx[n] = t.ex; t.ry[n] = t.ey;
      var nx = dy / d, ny = -dx / d, worst = -99, spot = null; // Across the truck, to its right.
      for (var w = 0; w < 4; w++) {
        var rear = w > 1, k = w % 2 ? 1 : -1, wx = (rear ? t.ex : x) + nx * TRACK * k, wy = (rear ? t.ey : y) + ny * TRACK * k;
        var q = s.locate(wx, wy, here.i - (rear ? Math.round(L / STEP) : 0), 16), right = q.side > 0 ? 1 : 0, bite = 0;
        // Pieces of the edge that the trucks ahead will have broken off by then.
        for (var j = 0; j < order; j++) if (s.trucks[j].bite[right][q.i]) bite += BITE;
        var out = Math.abs(q.side) - W + bite;
        if (out > worst) { worst = out; spot = { x: wx, y: wy, rear: rear, right: right, road: q.i, bite: bite }; }
        if (P[q.i].loose && out > -NEAR) for (var e = Math.max(0, q.i - 3); e <= Math.min(P.length - 1, q.i + 3); e++) if (P[e].loose && !t.bite[right][e]) t.bite[right][e] = n + 1;
      }
      t.over[n] = worst; t.spot[n] = spot;
    });
  };

  // How far a wheel can hang over at this speed.
  function slack(v) {
    var k = (SLACK_AT[0] - v) / (SLACK_AT[0] - SLACK_AT[1]);
    return SLACK[0] + (SLACK[1] - SLACK[0]) * Math.max(0, Math.min(1, k));
  }
  S.slack = function () { return slack(this.speed); };

  // How much of the edge is missing right now, from trucks that have really been past.
  S.broken = function (right, i) {
    var gone = 0;
    this.all.forEach(function (t) { var n = t.bite[right][i]; if (n && n <= (t.lostAt || t.i + 1)) gone += BITE; });
    return gone;
  };

  S.pose = function (t) {
    if (t === this.trucks[0]) return this.head(t);
    var i = Math.min(t.i, this.line.length - 1), f = t.f || 0, a = this.line[i], b = this.line[Math.min(i + 1, this.line.length - 1)], j = Math.min(i + 1, this.line.length - 1);
    var fx = a.x + (b.x - a.x) * f, fy = a.y + (b.y - a.y) * f, rx = t.rx[i] + (t.rx[j] - t.rx[i]) * f, ry = t.ry[i] + (t.ry[j] - t.ry[i]) * f;
    return { x: fx, y: fy, rx: rx, ry: ry, a: Math.atan2(fy - ry, fx - rx), dir: a.dir };
  };
  S.head = function (t) {
    var dx = t.ex - this.x, dy = t.ey - this.y, d = Math.hypot(dx, dy) || 1, L = t.type.base, rx = this.x + dx * L / d, ry = this.y + dy * L / d;
    return { x: this.x, y: this.y, rx: rx, ry: ry, a: Math.atan2(this.y - ry, this.x - rx), dir: this.dir };
  };

  S.lose = function (t, spot, why) {
    var pose = this.pose(t), p = this.road.points[spot.road], out = (spot.right ? 1 : -1);
    var i = this.trucks.indexOf(t), lead = i === 0;
    t.lostAt = Math.min(t.i + 1, this.line.length);
    this.trucks.splice(i, 1); this.lost++;
    this.wrecks.push({ kind: t.kind, x: (pose.x + pose.rx) / 2, y: (pose.y + pose.ry) / 2, a: pose.a, ox: -Math.sin(p.a) * out, oy: Math.cos(p.a) * out, v: this.speed, age: 0, spin: (spot.rear ? 1 : -1) * out });
    this.events.push({ type: 'lost', kind: t.kind, why: why, lead: lead, x: spot.x, y: spot.y, left: this.trucks.length });
    this.dropped = true;
    if (!this.trucks.length) { this.end(); return; }
    if (lead) this.promote();
  };

  // The lead truck is gone, so the next one takes over from where it stands.
  S.promote = function () {
    var t = this.trucks[0], n = Math.max(1, t.i), at = this.line[n], shift = t.behind;
    this.line.length = n + 1;
    this.x = at.x; this.y = at.y; this.dir = at.dir; this.near = at.road; this.rest = 0;
    this.speed = Math.min(this.speed, 20); this.steer = 0;
    this.trucks.forEach(function (o) {
      o.behind -= shift; o.ex = o.rx[n]; o.ey = o.ry[n];
      o.rx.length = o.ry.length = o.over.length = o.spot.length = n + 1;
      for (var r = 0; r < 2; r++) for (var i = 0; i < o.bite[r].length; i++) if (o.bite[r][i] > n + 1) o.bite[r][i] = 0;
    });
    t.safe = 1.2; t.i = n; t.f = 0;
    this.wait = 0.9; // A moment to let go of the wheel, so one mistake doesn't take two trucks.
  };

  // Moves the front wheels along, leaving the line behind them.
  S.roll = function (go, bend) {
    while (go > 0) {
      var d = Math.min(go, LAY - this.rest);
      this.dir += bend * d / 2; this.x += Math.cos(this.dir) * d; this.y += Math.sin(this.dir) * d; this.dir += bend * d / 2;
      this.rest += d; go -= d;
      if (this.rest >= LAY - 1e-9) { this.rest = 0; this.lay(this.x, this.y, this.dir); }
    }
    this.dir = wrap(this.dir);
  };
  // Where a truck is along the line, now that the lead truck has moved.
  S.follow = function (o) {
    var n = this.line.length - 1, at = n + this.rest / LAY - o.behind / LAY;
    if (this.trucks[0] === o) { o.i = n; o.f = 0; } else { o.i = Math.max(0, Math.floor(at)); o.f = Math.max(0, at - o.i); }
  };
  // Once it's over, whoever is left pulls up.
  S.coast = function (dt) {
    this.speed = Math.max(0, this.speed - BRAKE * dt); this.skid = this.scrape = 0;
    if (!this.trucks.length || !this.speed) return;
    this.roll(this.speed * dt, 0);
    this.trucks.forEach(this.follow, this);
  };

  S.end = function () {
    if (this.over) return;
    this.over = this.trucks.length === this.count ? 'clean' : this.trucks.length ? 'short' : 'lost';
    this.events.push({ type: 'end', how: this.over });
  };

  S.step = function (dt) {
    var s = this;
    this.time += dt;
    this.wrecks.forEach(function (w) { w.age += dt; });
    if (this.over) { this.coast(dt); return; }
    if (this.wait > 0) { this.wait -= dt; if (this.wait > 0) return; this.events.push({ type: 'go' }); }
    this.clock += dt;
    var t = this.trucks[0], P = this.road.points, W = this.road.wide, want = this.home ? 0 : Math.max(-1, Math.min(1, this.input));

    // The wheel takes a moment to turn, and straightens a little faster.
    var rate = (Math.abs(want) < Math.abs(this.steer) || want * this.steer < 0 ? 8 : 4.6) * dt;
    this.steer += Math.max(-rate, Math.min(rate, want - this.steer));

    // Tires hold only so much. Ask for more and the truck runs wide and slows until it can turn.
    var v = this.speed, hold = this.grip / Math.max(1, v * v), bend = this.steer * Math.min(TIGHT, hold);
    var slip = Math.abs(this.steer) > 0.85 && hold < TIGHT ? Math.min(1, (TIGHT / hold - 1) / 6) : 0;
    this.skid = slip > 0.25 ? slip : 0;

    var here = this.line[this.line.length - 1], q = this.locate(this.x, this.y, here.road), p = P[q.i];
    var aim = wrap(p.a - this.dir);
    if (this.home) {
      // Past the finish, the trucks see themselves in.
      bend = Math.max(-TIGHT, Math.min(TIGHT, (aim - q.side * 0.012) * 0.05));
    } else if (Math.abs(want) < 0.06 && Math.abs(aim) < 0.7) this.dir += aim * 1.1 * dt; // Hands off, it settles along the road.

    var n = this.line.length - 1, out = t.over[n];
    this.scrape = t.safe > 0 ? 0 : Math.max(0, out);
    if (this.scrape) this.dir += Math.max(-0.6, Math.min(0.6, aim - q.side / W * 0.5)) * Math.min(1, this.scrape / 6) * 3 * dt;

    var pull = this.brake ? -BRAKE * (this.road.grip ? 0.8 : 1) : GAS * (1 - Math.pow(v / TOP, 3)) * (v < 60 ? 1.5 : 1);
    if (!this.brake) pull -= slip * 75 + (this.scrape ? 60 + this.scrape * 14 : 0);
    v += pull * dt;
    v = Math.max(this.brake || this.scrape ? Math.min(CREEP, this.speed + GAS * 1.5 * dt) : 0, Math.min(TOP, v));
    this.speed = v;

    this.roll(v * dt, bend);
    n = this.line.length - 1;
    var room = slack(v), road = this.line[n].road;

    // The lead truck: you can feel the edge, so it only goes if you push it right over.
    this.trucks.slice().forEach(function (o, i) {
      if (s.over || s.trucks.indexOf(o) < 0) return;
      o.safe = Math.max(0, o.safe - dt);
      var was = o.i;
      s.follow(o);
      for (var k = Math.max(0, was + 1); k <= o.i; k++) {
        var hang = o.over[k], spot = o.spot[k];
        if (o.safe > 0) continue;
        if (i === 0 ? hang > SLACK[1] : hang > room) { s.lose(o, spot, i === 0 ? 'lead' : spot.bite && hang - spot.bite <= room ? 'edge' : spot.rear ? 'cut' : 'line'); return; }
        if (hang > SLACK[0] && i) s.close = true;
      }
      for (var r = 0; r < 2; r++) for (var e = Math.max(0, s.line[Math.min(o.i, s.line.length - 1)].road - 30), z = Math.min(P.length, e + 40); e < z; e++) if (o.bite[r][e] > was + 1 && o.bite[r][e] <= o.i + 1) { s.crumbled++; if (s.crumbled % 4 === 1) s.events.push({ type: 'crumble', road: e, right: r }); }
    });
    if (this.over) return;

    while (this.splits.length < this.road.splits.length && road >= this.road.splits[this.splits.length]) {
      this.splits.push(this.clock);
      this.events.push({ type: 'split', n: this.splits.length - 1, time: this.clock });
    }
    // A hairpin is marked once the last truck is out of it: 0 clean, 1 a wheel over the edge, 2 lost a truck.
    var last = this.trucks[this.trucks.length - 1], tail = this.line[Math.max(0, last.i)].road;
    if (this.marks.length < this.road.splits.length && tail >= this.road.splits[this.marks.length]) {
      this.marks.push(this.dropped ? 2 : this.close ? 1 : 0); this.dropped = this.close = false;
    }
    if (!this.home && road >= this.road.finish) { this.home = true; this.events.push({ type: 'home' }); }
    if (tail >= this.road.finish) {
      if ((this.dropped || this.close) && this.marks.length) this.marks[this.marks.length - 1] = Math.max(this.marks[this.marks.length - 1], this.dropped ? 2 : 1);
      this.end();
    }
  };

  // The places ahead of the trucks where one of them will have a wheel over the edge.
  // Each is { from, to, truck, spot, hang }, with from and to along the line.
  S.risks = function () {
    var s = this, found = [];
    this.trucks.forEach(function (t, order) {
      if (!order) return;
      var run = null;
      for (var i = Math.max(0, t.i); i < s.line.length; i++) {
        if (t.over[i] > SLACK[0]) {
          if (!run) { run = { from: i, truck: t, hang: 0 }; found.push(run); }
          run.to = i;
          if (t.over[i] > run.hang) { run.hang = t.over[i]; run.spot = t.spot[i]; }
        } else if (run && i - run.to > 6) run = null;
      }
    });
    return found;
  };

  // A simple driver, for the menu, for testing and for setting the times to beat.
  // tight is how far it goes from the middle towards the inside of bends, and pace is how hard it drives.
  function Driver(options) { this.o = Object.assign({ tight: -8, pace: 0.9, save: true }, options); }
  Driver.prototype.drive = function (s) {
    var P = s.road.points, W = s.road.wide, here = s.near, ahead = Math.round((26 + s.speed * 0.2) / STEP), o = this.o;
    var at = Math.min(P.length - 1, here + ahead), p = P[at], bend = 0, i;
    // Where to be: smoothed, so that it swings out before a bend and back after it.
    for (i = at - 5; i <= at + 9; i++) bend += P[Math.max(0, Math.min(P.length - 1, i))].bend / 15;
    var side = Math.max(-W + 14, Math.min(W - 14, Math.max(-1, Math.min(1, bend * 70)) * o.tight));
    var tx = p.x - Math.sin(p.a) * side, ty = p.y + Math.cos(p.a) * side;
    var turn = wrap(Math.atan2(ty - s.y, tx - s.x) - s.dir), d = Math.hypot(tx - s.x, ty - s.y);
    var need = 2 * Math.sin(turn) / d, can = Math.min(TIGHT, s.grip / Math.max(1, s.speed * s.speed));
    s.input = Math.max(-1, Math.min(1, need / can));
    var fast = TOP;
    for (i = 0; i < 45; i++) {
      var c = Math.abs(P[Math.min(P.length - 1, here + i)].bend);
      if (!c) continue;
      var r = 1 / c - o.tight, ok = Math.sqrt(s.grip * Math.max(20, r)) * o.pace;
      fast = Math.min(fast, Math.sqrt(ok * ok + 2 * BRAKE * 0.7 * Math.max(0, i * STEP - 8)));
    }
    s.brake = s.speed > fast;
    if (o.save && s.risks().some(function (k) { return k.hang > s.slack() - 1 && k.from - k.truck.i < s.speed * 0.45; })) s.brake = true;
  };

  root.SWITCHBACK_SIM = { STEP: STEP, LAY: LAY, TRACK: TRACK, SLACK: SLACK, TOP: TOP, CREEP: CREEP, TRUCKS: TRUCKS, ROADS: ROADS, build: build, slack: slack, wrap: wrap, Sim: Sim, Driver: Driver };
})(typeof window === 'undefined' ? globalThis : window);
