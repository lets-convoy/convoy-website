// Camp Kitchen: the rules. No drawing and no page here, so scripts can play it too.
window.KITCHEN_SIM = (function () {
  'use strict';
  var STEP = 1 / 60, SPOTS = 4, LOGS = 5, STRIKES = 3;

  // cook: seconds on an average spot. keep: how much longer it stays good, as a share of cook. points: when it's just right.
  var FOODS = {
    sausage: { name: 'Sausages', cook: 7, keep: 0.95, points: 60 },
    beans: { name: 'Beans', cook: 11, keep: 0.9, points: 90 },
    corn: { name: 'Corn', cook: 9, keep: 0.65, points: 80 },
    trout: { name: 'Trout', cook: 5.5, keep: 0.6, points: 100 }
  };
  var CRATE = ['sausage', 'beans', 'corn', 'trout'];

  // One evening. Each convoy orders together and leaves together. wait is how long it stays, in seconds.
  // events happen that many seconds after it parks. `tip` shows once, as it arrives.
  var S = 'sausage', B = 'beans', C = 'corn', T = 'trout';
  var EVENING = [
    { name: 'Black Bear', orders: [[S], [S], [S]], wait: 48, tip: 'food' },
    { name: 'Hells Gate', orders: [[B], [S], [B]], wait: 44, tip: 'wood' },
    { name: 'Lockhart', orders: [[C], [B], [C, S]], wait: 44, tip: 'wind', events: [{ at: 3, wind: 0.9 }, { at: 16, wind: -0.7 }] },
    { name: 'Imogene', orders: [[S], [T, B], [T]], wait: 40, tip: 'raccoon', events: [{ at: 0, wind: 0 }, { at: 6, raccoon: 1 }, { at: 19, raccoon: 1 }] },
    { name: 'Mosquito', orders: [[B, S], [C], [T]], wait: 42, tip: 'rain', events: [{ at: 2, rain: 22 }, { at: 14, raccoon: 1 }] },
    { name: 'Moab Rim', orders: [[T], [C, B], [T, S]], wait: 42, events: [{ at: 0, wind: 1 }, { at: 8, raccoon: 1 }, { at: 14, wind: -1 }] },
    { name: 'Fordyce', orders: [[C, T], [B], [S, C]], wait: 41, events: [{ at: 1, rain: 20 }, { at: 8, wind: -0.8 }, { at: 12, raccoon: 1 }, { at: 20, wind: 0.5 }] },
    { name: 'Rubicon', orders: [[T, S], [B, C], [T, C]], wait: 43, events: [{ at: 0, wind: 0.9 }, { at: 8, rain: 18 }, { at: 9, raccoon: 1 }, { at: 17, wind: -1 }, { at: 23, raccoon: 1 }] }
  ];

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function Sim(seed) {
    this.seed = seed >>> 0 || 1; this.time = 0; this.state = 'playing'; this.events = [];
    this.fire = 62; this.burning = 0; this.logs = LOGS; this.growing = 0;
    this.wind = 0; this.blow = 0; this.rain = 0; this.wet = 0; this.tarp = false; this.scorch = 0; this.mending = 0; // scorch: how close the tarp is to catching (0 to 1). mending: seconds until there's a new one.
    this.grill = [null, null, null, null];
    this.raccoon = null; this.due = [];
    this.score = 0; this.hungry = 0; this.fed = 0; this.perfect = 0; this.results = [];
    this.index = -1; this.convoy = null; this.gap = 0.6;
  }
  var P = Sim.prototype;
  P.random = function () { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; };
  P.say = function (type, more) { more = more || {}; more.type = type; this.events.push(more); };

  // Where the flames lean to, in spots from the left, and how fast each spot cooks (1 is average).
  P.hot = function () { return 1.5 + this.wind * 1.5; };
  P.heat = function (spot) {
    if (this.fire < 6) return 0;
    var far = Math.abs(spot - this.hot());
    return clamp(this.fire / 62, 0.25, 1.6) * clamp(1.3 - far * 0.32, 0.3, 1.3);
  };
  P.top = function (food) { return 1 + FOODS[food].keep; };
  // raw, ready, crisp (still good, worth less) or burnt
  P.stage = function (item) {
    if (item.done < 1) return 'raw';
    var k = (item.done - 1) / FOODS[item.food].keep;
    return k < 0.6 ? 'ready' : k < 1 ? 'crisp' : 'burnt';
  };
  P.menu = function () { // What's in the crate so far
    var n = Math.max(0, this.index), seen = {};
    for (var i = 0; i <= Math.min(n, EVENING.length - 1); i++) EVENING[i].orders.forEach(function (o) { o.forEach(function (f) { seen[f] = 1; }); });
    return CRATE.filter(function (f) { return seen[f]; });
  };
  P.next = function () { var e = EVENING[this.index + 1]; return e || null; };
  P.wants = function (food) {
    if (!this.convoy || this.convoy.state !== 'parked') return -1;
    return this.convoy.trucks.findIndex(function (t) { return t.some(function (o) { return o.food === food && !o.done; }); });
  };

  // ---------- What the cook can do. Each returns whether it worked. ----------

  P.put = function (food, spot) {
    if (this.state !== 'playing' || this.menu().indexOf(food) < 0) return false;
    if (spot == null) { // The best free spot is the hottest one
      var self = this, best = -1;
      this.grill.forEach(function (g, i) { if (!g && (best < 0 || self.heat(i) > self.heat(best))) best = i; });
      spot = best;
    }
    if (!(spot >= 0 && spot < SPOTS) || this.grill[spot]) { this.say('full'); return false; }
    this.grill[spot] = { food: food, done: 0, was: 'raw' };
    this.say('put', { spot: spot, food: food });
    return true;
  };
  P.move = function (from, to) {
    if (this.state !== 'playing' || from === to || !this.grill[from] || !(to >= 0 && to < SPOTS)) return false;
    var a = this.grill[from]; this.grill[from] = this.grill[to]; this.grill[to] = a;
    this.say('move', { spot: to });
    return true;
  };
  // Serve it if it's cooked and someone wants it. Toss it if it's burnt.
  P.take = function (spot) {
    var item = this.grill[spot];
    if (this.state !== 'playing' || !item) return false;
    var stage = this.stage(item);
    if (stage === 'raw') { this.say('raw', { spot: spot }); return false; }
    if (stage === 'burnt') { this.grill[spot] = null; this.say('toss', { spot: spot }); return true; }
    var truck = this.wants(item.food);
    if (truck < 0) { this.say('unwanted', { spot: spot, soon: !!this.convoy && this.convoy.state !== 'parked' }); return false; }
    var points = Math.round(FOODS[item.food].points * (stage === 'ready' ? 1 : 0.5));
    this.convoy.trucks[truck].find(function (o) { return o.food === item.food && !o.done; }).done = stage;
    if (stage === 'ready') this.perfect++;
    this.score += points; this.grill[spot] = null;
    this.say('serve', { spot: spot, truck: truck, food: item.food, stage: stage, points: points });
    if (this.convoy.trucks.every(function (t) { return t.every(function (o) { return o.done; }); })) this.leave(true);
    return true;
  };
  P.trash = function (spot) { if (this.state !== 'playing' || !this.grill[spot]) return false; this.grill[spot] = null; this.say('toss', { spot: spot }); return true; };
  P.stoke = function () {
    if (this.state !== 'playing') return false;
    if (!this.logs) { this.say('nologs'); return false; }
    this.logs--; this.burning += 24; this.say('stoke');
    return true;
  };
  P.cover = function () {
    if (this.state !== 'playing') return false;
    if (this.mending > 0) { this.say('notarp'); return false; }
    this.tarp = !this.tarp; this.say('tarp', { on: this.tarp });
    return true;
  };
  P.shoo = function () {
    var r = this.raccoon;
    if (this.state !== 'playing' || !r || r.state === 'running') return false;
    r.state = 'running'; r.t = 0; this.score += 25; this.say('shoo', { points: 25 });
    return true;
  };

  // ---------- Time ----------

  P.leave = function (happy) {
    var c = this.convoy, bonus = 0;
    c.state = 'leaving'; c.t = 0; c.happy = happy;
    if (happy) {
      bonus = Math.round(c.patience / c.wait * 20) * 10; this.score += bonus; this.fed++;
      var all = c.trucks.every(function (t) { return t.every(function (o) { return o.done === 'ready'; }); });
      this.results.push(all ? 2 : 1);
    } else { this.hungry++; this.results.push(0); }
    this.due = []; // What was coming for this convoy doesn't pile onto the next
    this.say('left', { happy: happy, bonus: bonus });
    if (this.hungry >= STRIKES) this.end(false);
  };
  P.end = function (won) { if (this.state !== 'playing') return; this.state = won ? 'won' : 'lost'; this.say('end', { won: won }); };
  P.arrive = function () {
    var e = EVENING[++this.index];
    this.convoy = { name: e.name, state: 'arriving', t: 0, wait: e.wait, patience: e.wait, tip: e.tip,
      trucks: e.orders.map(function (o) { return o.map(function (f) { return { food: f, done: '' }; }); }) };
    this.say('arrive', { name: e.name, tip: e.tip });
  };

  P.step = function () {
    if (this.state !== 'playing') return;
    var dt = STEP, self = this, c = this.convoy;
    this.time += dt;

    if (!c) { if ((this.gap -= dt) <= 0) this.arrive(); }
    else {
      c.t += dt;
      if (c.state === 'arriving' && c.t >= 2) {
        c.state = 'parked'; c.t = 0; this.say('parked');
        this.due = (EVENING[this.index].events || []).map(function (e) { return { left: e.at, e: e }; });
      } else if (c.state === 'parked') {
        c.patience -= dt;
        if (c.patience <= 0) { c.patience = 0; this.leave(false); if (this.state !== 'playing') return; }
      } else if (c.state === 'leaving' && c.t >= 2.2) {
        this.convoy = null; this.gap = 0.4;
        if (this.index >= EVENING.length - 1) { this.end(true); return; }
      }
    }
    this.due = this.due.filter(function (d) {
      if ((d.left -= dt) > 0) return true;
      if (d.e.wind != null) { self.blow = d.e.wind; self.say('wind', { to: d.e.wind }); }
      if (d.e.rain) { self.rain = d.e.rain; self.say('rain'); }
      if (d.e.raccoon && !self.raccoon) { self.raccoon = { state: 'eyes', t: 0, side: self.random() < 0.5 ? -1 : 1, spot: -1, x: 0, food: null }; self.say('eyes'); }
      return false;
    });

    // Weather
    this.wind += clamp(this.blow - this.wind, -dt * 0.45, dt * 0.45);
    if (this.rain > 0 && (this.rain -= dt) <= 0) { this.rain = 0; this.say('dry'); }
    this.wet = clamp(this.wet + (this.rain > 0 ? dt : -dt), 0, 1);

    // The fire. A tarp keeps the rain off, but traps the heat when it's dry.
    var add = Math.min(this.burning, dt * 14); this.burning -= add;
    var rate = this.rain > 0 ? (this.tarp ? -1.9 : -11) : (this.tarp ? 3 : -2.1);
    var was = this.fire;
    this.fire = clamp(this.fire + add + rate * dt, 0, 105);
    if (was >= 28 && this.fire < 28) this.say('low');
    if (was < 88 && this.fire >= 88) this.say('fierce');
    // Over a fierce fire, the tarp smokes, then burns up and lands on the food
    this.scorch = clamp(this.scorch + (this.tarp && this.fire >= 88 ? dt / 3 : -dt / 2), 0, 1);
    if (this.mending > 0) this.mending -= dt;
    if (this.scorch >= 1) { this.tarp = false; this.scorch = 0; this.mending = 14; this.say('scorched');
      this.grill.forEach(function (g) { if (g) g.done = Math.max(g.done, self.top(g.food) + 0.01); }); // It lands on the food
    }
    if (this.logs < LOGS && (this.growing += dt) >= 6.5) { this.growing = 0; this.logs++; }

    // The food
    this.grill.forEach(function (g, i) {
      if (!g) return;
      g.done += self.heat(i) * dt / FOODS[g.food].cook;
      var now = self.stage(g);
      if (now !== g.was) { g.was = now; if (now !== 'crisp') self.say(now, { spot: i, food: g.food }); }
    });

    // The raccoon: eyes in the dark, then a walk to whatever is cooked, or the nearest thing on the grill
    var r = this.raccoon;
    if (r) {
      r.t += dt;
      if (r.state === 'eyes' && r.t >= 1.8) { r.state = 'creeping'; r.t = 0; }
      else if (r.state === 'creeping') {
        r.x = clamp(r.t / 3.4, 0, 1);
        if (r.x >= 1) {
          var pick = -1, best = -1;
          this.grill.forEach(function (g, i) { if (g && self.stage(g) !== 'burnt' && g.done > best) { best = g.done; pick = i; } });
          if (pick >= 0) { r.food = this.grill[pick].food; r.spot = pick; this.grill[pick] = null; r.state = 'running'; r.t = 0; this.say('stolen', { spot: pick, food: r.food }); }
          else if (r.t > 8) { r.state = 'running'; r.t = 0; }
        }
      } else if (r.state === 'running' && r.t >= 1.4) this.raccoon = null;
    }
  };

  return { Sim: Sim, STEP: STEP, SPOTS: SPOTS, LOGS: LOGS, STRIKES: STRIKES, FOODS: FOODS, CRATE: CRATE, EVENING: EVENING };
})();
