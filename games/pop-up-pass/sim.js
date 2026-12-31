// The rules of Pop-Up Pass, with no drawing or input. One person is the mountain and folds peaks up out of the page;
// the convoy drives itself to the summit, around whatever it can see.
(function (root) {
  'use strict';
  var TUNE = {
    speed: 3.3,      // truck speed, units a second
    dusk: 60,        // seconds the mountain has to hold out
    up: 2,           // peaks that can stand at once: raising another lays the oldest flat
    rise: 0.45,      // seconds a peak takes to stand up
    hold: 5,         // seconds before a standing peak falls flat by itself
    cool: 4,         // seconds before a fallen peak can stand again
    sight: 3.6,      // how close a driver has to be to steer round a standing peak
    hit: 1.05,       // a truck this close when a peak stands up gets flipped
    reflex: 0.35,    // seconds before a driver stamps the brakes at a peak starting to rise ahead
    torn: 9,         // seconds a crease needs after flipping a truck
    shield: 2.5,     // seconds a truck back from a tumble can't be flipped
    stop: 1.25,      // how far short of a peak a truck pulls up
    turn: 0.7,       // seconds to turn around
    back: 2.5,       // seconds before a flipped truck is back at the trailhead
    gap: 2.1,        // room a truck leaves behind the one ahead
    brake: 5         // seconds of braking, when a second person drives
  };
  var NODES = { S: [0, 11.5], L1: [-3.4, 8], R1: [3.4, 8], L2: [-3.4, 2], R2: [3.4, 2], L3: [-3.4, -4.5], R3: [3.4, -4.5], T: [0, -9] };
  var EDGES = [['S', 'L1'], ['S', 'R1'], ['L1', 'L2'], ['R1', 'R2'], ['L2', 'R2'], ['L2', 'L3'], ['R2', 'R3'], ['L3', 'R3'], ['L3', 'T'], ['R3', 'T']];
  var SPOTS = [['L1', 'L2'], ['R1', 'R2'], ['L2', 'R2'], ['L2', 'L3'], ['R2', 'R3'], ['L3', 'T'], ['R3', 'T']];
  function len(a, b) { return Math.hypot(NODES[a][0] - NODES[b][0], NODES[a][1] - NODES[b][1]); }
  function key(a, b) { return a < b ? a + '-' + b : b + '-' + a; }

  function Sim() {
    this.time = 0; this.over = ''; this.events = []; this.flips = 0; this.brake = false; this.fuel = TUNE.brake; this.order = 0;
    this.spots = SPOTS.map(function (e, i) {
      var a = NODES[e[0]], b = NODES[e[1]];
      return { i: i, a: e[0], b: e[1], edge: key(e[0], e[1]), x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, up: false, t: 0, cool: 0, order: 0 };
    });
    this.trucks = [0, 1, 2].map(function (i) { return { i: i, state: 'wait', wait: 0.3 + i * 0.9, a: 'S', b: 'S', d: 0, x: NODES.S[0], z: NODES.S[1], dx: 0, dz: -1, turning: 0, seen: {} }; });
  }
  var P = Sim.prototype;
  P.say = function (type, data) { this.events.push({ type: type, data: data }); };

  // Distance from every junction to the summit, with some edges closed.
  P.field = function (closed) {
    var dist = { T: 0 }, todo = ['T'];
    while (todo.length) {
      todo.sort(function (m, n) { return dist[m] - dist[n]; });
      var c = todo.shift();
      EDGES.forEach(function (e) {
        var n = e[0] === c ? e[1] : e[1] === c ? e[0] : null;
        if (!n || closed[key(c, n)]) return;
        var d = dist[c] + len(c, n);
        if (dist[n] === undefined || d < dist[n]) { dist[n] = d; if (todo.indexOf(n) < 0) todo.push(n); }
      });
    }
    return dist;
  };

  // The best way on from where a truck is: forward to b, or back to a. Null if every way is shut.
  P.plan = function (tk, closed) {
    var dist = this.field(closed), self = this;
    if (tk.a === tk.b) {
      var best = null;
      EDGES.forEach(function (e) {
        var n = e[0] === tk.a ? e[1] : e[1] === tk.a ? e[0] : null;
        if (!n || closed[key(tk.a, n)] || dist[n] === undefined) return;
        var c = len(tk.a, n) + dist[n];
        if (!best || c < best.cost) best = { to: n, cost: c };
      });
      return best;
    }
    var L = len(tk.a, tk.b), edge = key(tk.a, tk.b), spot = null;
    self.spots.forEach(function (s) { if (s.edge === edge && closed[edge]) spot = s; });
    var sd = L / 2; // peaks stand at the middle of their edge
    var ahead = !spot || tk.d > sd, behind = !spot || tk.d < sd;
    var f = ahead && dist[tk.b] !== undefined ? L - tk.d + dist[tk.b] : Infinity;
    var r = behind && dist[tk.a] !== undefined ? tk.d + dist[tk.a] + 2.5 : Infinity;
    if (f === Infinity && r === Infinity) return null;
    return f <= r ? { to: tk.b, cost: f } : { to: tk.a, cost: r, turn: true };
  };

  P.standing = function () { return this.spots.filter(function (s) { return s.up; }); };

  // Why a peak can't stand up now, or '' if it can.
  P.why = function (i) {
    var s = this.spots[i];
    if (this.over) return 'over';
    if (s.up) return 'up';
    if (s.cool > 0) return 'cool';
    var up = this.standing().sort(function (a, b) { return a.order - b.order; });
    if (up.length >= TUNE.up) up = up.slice(up.length - TUNE.up + 1);
    var closed = {};
    up.concat([s]).forEach(function (o) { closed[o.edge] = true; });
    var self = this, shut = !this.plan({ a: 'S', b: 'S', d: 0 }, closed) || this.trucks.some(function (tk) { return tk.state === 'drive' && !self.plan(tk, closed); });
    return shut ? 'shut' : '';
  };
  P.fold = function (i) {
    var why = this.why(i);
    if (why) { if (why === 'shut' || why === 'cool') this.say(why, i); return false; }
    var up = this.standing().sort(function (a, b) { return a.order - b.order; });
    while (up.length >= TUNE.up) this.drop(up.shift());
    var s = this.spots[i];
    s.up = true; s.t = 0; s.hit = false; s.order = ++this.order;
    this.say('rise', i);
    return true;
  };
  P.drop = function (s) { s.up = false; s.cool = s.torn ? TUNE.torn : TUNE.cool; s.torn = false; this.say('fall', s.i); };

  P.flip = function (tk) {
    this.say('flip', { truck: tk.i, x: tk.x, z: tk.z });
    this.flips++; tk.state = 'down'; tk.wait = TUNE.back; tk.seen = {};
  };

  P.step = function (dt) {
    if (this.over) return;
    var self = this;
    this.time += dt;
    this.spots.forEach(function (s) {
      if (s.cool > 0) s.cool -= dt;
      if (!s.up) return;
      s.t += dt;
      if (!s.hit && s.t >= TUNE.rise) {
        s.hit = true; self.say('stood', s.i);
        self.trucks.forEach(function (tk) { if (tk.state === 'drive' && !(tk.safe > 0) && Math.hypot(tk.x - s.x, tk.z - s.z) < TUNE.hit) { self.flip(tk); s.torn = true; } });
      }
      if (s.t >= TUNE.hold) self.drop(s);
    });
    if (this.brake && this.fuel > 0) this.fuel = Math.max(0, this.fuel - dt); else this.fuel = Math.min(TUNE.brake, this.fuel + dt * 0.3);
    var braking = this.brake && this.fuel > 0;
    this.trucks.forEach(function (tk) {
      if (tk.state === 'home') return;
      if (tk.state !== 'drive') {
        tk.wait -= dt;
        if (tk.wait <= 0) { tk.state = 'drive'; tk.a = tk.b = 'S'; tk.d = 0; tk.x = NODES.S[0]; tk.z = NODES.S[1]; tk.seen = {}; tk.safe = self.time > 3 ? TUNE.shield : 0; }
        return;
      }
      if (tk.safe > 0) tk.safe -= dt;
      if (tk.turning > 0) { tk.turning -= dt; return; }
      if (braking) return;
      var closed = {};
      self.spots.forEach(function (s) {
        if (!s.up) { delete tk.seen[s.i]; return; }
        if (s.t >= TUNE.rise && Math.hypot(tk.x - s.x, tk.z - s.z) < TUNE.sight) tk.seen[s.i] = true;
        if (tk.seen[s.i]) closed[s.edge] = true;
      });
      var way = self.plan(tk, closed);
      if (!way) return;
      if (tk.a === tk.b) tk.b = way.to;
      else if (way.turn) { var a = tk.a; tk.a = tk.b; tk.b = a; tk.d = len(tk.a, tk.b) - tk.d; tk.turning = TUNE.turn; tk.dx = -tk.dx; tk.dz = -tk.dz; return; }
      var L = len(tk.a, tk.b), edge = key(tk.a, tk.b), move = TUNE.speed * dt, nd = tk.d + move;
      self.spots.forEach(function (s) {
        if (s.up && s.edge === edge && s.t >= TUNE.rise && tk.d <= L / 2 && nd > L / 2 - TUNE.stop) nd = Math.max(tk.d, L / 2 - TUNE.stop);
      });
      // Nobody passes: wait behind a truck ahead, going the same way.
      self.trucks.forEach(function (o) {
        if (o === tk || o.state !== 'drive') return;
        var rx = o.x - tk.x, rz = o.z - tk.z, gap = Math.hypot(rx, rz);
        if (gap < TUNE.gap && rx * tk.dx + rz * tk.dz > 0 && o.dx * tk.dx + o.dz * tk.dz > 0.3 && (gap > 0.05 || o.i < tk.i)) nd = tk.d;
      });
      // A peak starting to rise in front: the driver reacts, and pulls up if there's still room.
      self.spots.forEach(function (s) {
        if (s.up && s.edge === edge && s.t >= TUNE.reflex && s.t < TUNE.rise && tk.d < L / 2 - TUNE.hit && nd > L / 2 - TUNE.stop) nd = Math.max(tk.d, Math.min(nd, L / 2 - TUNE.stop));
      });
      tk.d = Math.min(L, nd);
      var p = NODES[tk.a], q = NODES[tk.b], k = tk.d / L;
      tk.x = p[0] + (q[0] - p[0]) * k; tk.z = p[1] + (q[1] - p[1]) * k;
      tk.dx = (q[0] - p[0]) / L; tk.dz = (q[1] - p[1]) / L;
      if (tk.d >= L - 1e-6) {
        tk.a = tk.b; tk.d = 0;
        if (tk.a === 'T') { tk.state = 'home'; self.say('home', tk.i); }
      }
    });
    if (this.trucks.every(function (tk) { return tk.state === 'home'; })) { this.over = 'convoy'; this.say('over'); }
    else if (this.time >= TUNE.dusk) { this.over = 'mountain'; this.say('over'); }
  };

  var api = { Sim: Sim, TUNE: TUNE, NODES: NODES, EDGES: EDGES, SPOTS: SPOTS };
  if (typeof module !== 'undefined') module.exports = api; else root.PASS = api;
})(this);
