// Camp Kitchen: the rules. No drawing and no page here, so scripts can play it too.
// Cooks run around a camp, carry one thing at a time and do each job by hand. Any number of cooks can share a camp.
window.KITCHEN_SIM = (function () {
  'use strict';
  var STEP = 1 / 60, SPOTS = 4, STRIKES = 5, SPEED = 5, PLATES = 6;

  // cook: seconds on an average spot. keep: how much longer it stays good, as a share of cook. from: where it comes from. prep: needs the board first.
  var FOODS = {
    sausage: { name: 'Sausages', cook: 7, keep: 1, points: 60, from: 'sausage' },
    beans: { name: 'Beans', cook: 11, keep: 0.9, points: 80, from: 'beans' },
    corn: { name: 'Corn', cook: 8, keep: 0.85, points: 100, from: 'corn', prep: true },
    trout: { name: 'Trout', cook: 6, keep: 0.8, points: 120, from: 'creek' },
    // flip: has to be turned over halfway, or it burns on that side
    steak: { name: 'Steaks', cook: 12, keep: 0.8, points: 140, from: 'steak', flip: true },
    // bowls: one pot on one burner, served out a bowl at a time
    chili: { name: 'Chili', cook: 15, keep: 1.4, points: 90, from: 'chili', bowls: 3 }
  };
  // A steak can be flipped from here, and burns if it's still not turned by late
  var FLIP = { from: 0.45, late: 0.85 };
  // Side-by-sides cut through camp. warn: seconds of headlights before they set off. down: how long a cook they hit lies there.
  var BUGGY = { warn: 2.2, speed: 8, wide: 0.95, deep: 0.45, down: 1.5 };
  // The level where the high country starts, and trucks that left hungry before it are forgotten
  var FRESH = 8;
  var CRATES = ['sausage', 'beans', 'corn'];
  // The most the wind adds to how fast raw food cooks, at the end of the grill it blows to. It fades to nothing by the third spot.
  var BONUS = 0.5;
  // Sparks are switched off for now, because it was too much at once. Set to true to bring them back.
  var SPARKS = false;
  // Seconds of standing there and working
  var WORK = { board: 1.3, creek: 1.8, wood: 1.1, wash: 0.8, haul: 2.5, stamp: 0.8, scrape: 0.6 };
  // Each kind of truck has its own temper: seconds it waits, and how many dishes it orders.
  var TRUCKS = [
    { name: 'Jeep', wait: 27, dishes: 1, mood: 'In a hurry!' },
    { name: 'Wagon', wait: 60, dishes: 2, mood: '' },
    { name: 'Pickup', wait: 41, dishes: 1, mood: '' }
  ];
  // How patient trucks are with 1, 2, 3 or 4 cooks: more hands, less patience
  var PATIENCE = [0, 1.49, 0.96, 0.64, 0.53];
  // Every level starts at a clean camp with nothing piled up, so trucks are less patient than the table says
  var TIGHT = [0, 0.66, 0.63, 0.72, 0.79];
  // Each thing left burning smokes everyone out this much faster
  var SMOKE = 0.18;
  // Food pulled off early cools down to this share of its cooking. A raw dish costs its truck this share of its patience.
  var COOLS = 0.5, SPIT = 0.35;
  // This much in the trash can brings a bear. wait: seconds of eyes in the dark before it sets off. down: how long a swatted cook lies there.
  var TRASH = 4, BEAR = { wait: 5, speed: 2.6, reach: 1.3, down: 3 };

  // One evening. Every convoy is one of each truck. gap: seconds before a free place fills. patience: how long they wait, compared with the table above.
  // Each level is a round of its own, at a camp of its own. first happens soon after it arrives. every: seconds between more trouble after that.
  // burn: how much faster the fire burns down. buggy: seconds between side-by-sides. Where each camp is, draw.js decides.
  var S = 'sausage', B = 'beans', C = 'corn', T = 'trout', K = 'steak', H = 'chili';
  var EVENING = [
    { name: 'Black Bear', foods: [S], gap: 3.5, patience: 1.7 },
    { name: 'Hells Gate', foods: [S, B], gap: 3, patience: 1.4 },
    { name: 'Lockhart', foods: [C, S, B], gap: 2.5, patience: 1.25, first: 'raccoon' },
    { name: 'Imogene', foods: [C, B, S], gap: 2, patience: 1.15, first: 'wind', every: 17 },
    { name: 'Mosquito', foods: [T, S, C], gap: 1.6, patience: 1.1, first: 'wind', every: 15 },
    { name: 'Moab Rim', foods: [T, C, B], gap: 1.2, patience: 1.05, first: 'raccoon', every: 12 },
    { name: 'Fordyce', foods: [T, B, C, S], gap: 0.9, patience: 1, first: 'wind', every: 10 },
    { name: 'Rubicon', foods: [T, C, B, S], gap: 0.6, patience: 0.95, first: 'wind', every: 8 },
    // The high country. Each level brings one new thing.
    { name: 'Engineer Pass', foods: [K, S, B], gap: 2, patience: 1.25, every: 14 },
    { name: 'Ophir Pass', foods: [K, B, C], gap: 1.6, patience: 1.15, first: 'raccoon', every: 13, burn: 1.6 },
    { name: 'Poison Spider', foods: [C, T, S, K], gap: 1.4, patience: 1.15, first: 'raccoon', every: 13, buggy: 9 },
    { name: 'Holy Cross', foods: [H, K, S, C], gap: 1.2, patience: 1.15, first: 'wind', every: 11 },
    { name: 'Pritchett Canyon', foods: [H, K, T, C], gap: 0.8, patience: 1.1, first: 'wind', every: 10, burn: 1.25, buggy: 13 }
  ];

  // Where everything is, for upright and sideways screens. at: the thing. stand: where a cook works at it. Only the fire is in the way.
  // lane: where side-by-sides drive, clear of everywhere a cook stands to work
  var MAPS = {
    tall: { w: 10, h: 12, road: 3, lane: 8.65, fire: { x: 5, y: 6, wide: 1.52 }, slots: { 3: [1.7, 5, 8.3], 4: [1.3, 3.77, 6.23, 8.7] }, serve: 3.75, places: {
      board: { at: [0.95, 7.0], stand: [1.05, 7.75] }, trash: { at: [9.05, 6.9], stand: [8.95, 7.75] }, wood: { at: [1.2, 9.5], stand: [2.4, 9.5] }, wash: { at: [8.8, 9.3], stand: [7.6, 9.4] },
      sausage: { at: [1.2, 11.5], stand: [1.4, 10.7] }, beans: { at: [3.5, 11.5], stand: [3.5, 10.6] }, corn: { at: [5.8, 11.5], stand: [5.8, 10.6] }, creek: { at: [8.6, 11.5], stand: [7.9, 10.7] },
      steak: { at: [3.7, 9.55], stand: [4.55, 9.65] }, chili: { at: [6.3, 9.55], stand: [5.45, 9.65] } } },
    wide: { w: 17, h: 8, road: 2.75, lane: 6.25, rare: 1.7, fire: { x: 8.5, y: 5, wide: 1.52 }, slots: { 3: [4.7, 8.5, 12.3], 4: [3.4, 6.8, 10.2, 13.6] }, serve: 3.5, places: {
      board: { at: [3.2, 5.2], stand: [4.2, 5.4] }, trash: { at: [12.8, 4.9], stand: [12.6, 5.7] }, wood: { at: [1.6, 6.9], stand: [2.8, 6.9] }, wash: { at: [15.2, 5.0], stand: [14.1, 5.2] },
      sausage: { at: [5.0, 7.5], stand: [5.1, 6.75] }, beans: { at: [7.4, 7.5], stand: [7.4, 6.75] }, corn: { at: [9.8, 7.5], stand: [9.8, 6.75] }, creek: { at: [14.2, 7.3], stand: [13.1, 6.9] },
      steak: { at: [12.0, 7.5], stand: [12.0, 6.75] }, chili: { at: [1.1, 4.95], stand: [1.95, 5.3] } } }
  };
  var BURNS = ['board', 'wood', 'sausage', 'beans', 'corn']; // What sparks can land on

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function far(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

  function Sim(seed, options) {
    options = options || {};
    this.seed = seed >>> 0 || 1; this.time = 0; this.state = 'playing'; this.events = [];
    this.crew = clamp(options.cooks || 1, 1, 4); this.map = MAPS[options.map] ? options.map : 'tall';
    this.fire = 70; this.burning = 0; this.wind = 0; this.blow = 0; this.buggy = null; this.buggyIn = 0; this.between = false; // Between rounds, the clock stops until next()
    this.grill = [null, null, null, null]; this.trash = 0; this.bear = null; this.sparks = []; this.sparkIn = 5; this.raccoons = []; this.ids = 1;
    this.plates = PLATES + (this.crew > 2 ? 2 : 0);
    this.score = 0; this.fed = 0; this.hungry = 0; this.perfect = 0; this.convoy = -1; this.due = []; this.trouble = 0;
    this.queue = this.plan(); this.total = this.queue.length; this.left = EVENING.map(function () { return 3; }); this.missed = EVENING.map(function () { return 0; });
    var n = this.crew > 1 ? 4 : 3; this.slots = []; while (this.slots.length < n) this.slots.push({ truck: null, dirty: 0, wait: 0.5 + this.slots.length * 2.2 });
    this.cooks = []; for (var i = 0; i < this.crew; i++) this.cooks.push({ x: 0, y: 0, hand: null, plan: [], work: 0, need: 0, down: 0, face: 1, moving: false, drive: null, just: null, justAt: -9 });
    this.follow = false; // A guest's copy of the host's game. It guesses what happens next, but starts nothing new by itself.
    this.place();
  }
  var P = Sim.prototype;
  P.random = function () { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; };
  P.pick = function (list) { return list[Math.floor(this.random() * list.length)]; };
  P.say = function (type, more) { more = more || {}; more.type = type; this.events.push(more); };
  P.place = function () { var m = MAPS[this.map], n = this.crew; this.cooks.forEach(function (c, i) { c.x = m.fire.x + (i - (n - 1) / 2) * 1.4; c.y = m.fire.y + 2.4 > m.h - 1 ? m.h - 1.3 : m.fire.y + 2.4; c.plan = []; c.work = 0; }); if (this.bear) { var b = this.prowl(); this.bear.x = b.x; this.bear.y = b.y; } };
  // Where a bear shows up: at the edge of camp, on the trash can's side
  P.prowl = function () { var m = MAPS[this.map]; return { x: m.w - 0.6, y: m.places.trash.stand[1] + 0.55 }; };
  // The phone was turned
  P.turn = function (map) { if (map !== this.map) { this.map = map; this.place(); } };

  // The whole evening's trucks, shuffled so the one in a hurry isn't always first
  P.plan = function () {
    var self = this, list = [];
    EVENING.forEach(function (e, n) {
      var order = [0, 1, 2], foods = e.foods.slice();
      for (var i = 2; i > 0; i--) { var j = Math.floor(self.random() * (i + 1)), t = order[i]; order[i] = order[j]; order[j] = t; }
      order.forEach(function (kind) {
        var k = TRUCKS[kind], many = n === 0 ? 1 : k.dishes, orders = [];
        // Everything the convoy is there to show gets ordered once before anything repeats
        while (orders.length < many) orders.push({ food: foods.length ? foods.shift() : self.pick(e.foods), done: '' });
        var wait = k.wait * e.patience * PATIENCE[self.crew] * TIGHT[self.crew] * (n ? 1 : 1.3) * (n >= FRESH && self.crew > 2 ? 1.15 : 1); // A big crew gets in its own way up there
        list.push({ kind: kind, convoy: n, orders: orders, wait: wait, patience: wait, state: 'arriving', t: 0, warned: false });
      });
    });
    return list;
  };

  // Every spot cooks the same. How fast is up to the fire alone.
  P.heat = function () { return this.fire < 6 ? 0 : clamp(this.fire / 62, 0.25, 1.6); };
  // A new convoy, and whatever its camp brings
  P.begin = function (n) {
    var e = EVENING[n]; this.convoy = n; if (e.first) this.due.push({ left: 3, what: e.first }); this.trouble = e.every || 0; this.buggyIn = e.buggy ? 4 : 0;
    this.say('call', { name: e.name, convoy: n }); if (n === FRESH) { this.hungry = 0; this.say('fresh'); }
  };
  // The round is over. Break camp, drive on, and set up clean at the next one. The score and the hungry count come along.
  P.next = function () {
    if (!this.between || this.state !== 'playing') return false;
    this.between = false; this.grill = [null, null, null, null]; this.bear = null; this.buggy = null; this.raccoons = []; this.sparks = []; this.due = []; this.wind = 0; this.blow = 0; this.fire = 75; this.burning = 0;
    // Plates and trash are packed up and come along, clean or not
    this.slots.forEach(function (x, i) { x.truck = null; x.wait = 0.4 + i * 1.6; });
    var self = this; this.cooks.forEach(function (c) { var h = c.hand; if (h && h.kind === 'dirty') self.slots[0].dirty += h.n; else if (h && h.plated) self.plates++; c.hand = null; c.plan = []; c.work = 0; c.down = 0; c.drive = null; c.just = null; c.moving = false; }); this.place();
    this.begin(this.convoy + 1); return true;
  };
  // Is there a steak here that wants turning?
  P.unflipped = function (i) { var g = this.grill[i]; return !!g && !!FOODS[g.food].flip && !g.flipped && g.done >= FLIP.from && g.done < FLIP.late; };
  // How much faster the wind cooks a spot. It only ever helps.
  P.boost = function (spot) { var end = this.wind > 0 ? SPOTS - 1 : 0; return Math.abs(this.wind) * BONUS * clamp(1 - Math.abs(spot - end) / 2, 0, 1); };
  P.stage = function (item) {
    if (item.done < 1) return 'raw';
    var k = (item.done - 1) / FOODS[item.food].keep;
    return k < 0.6 ? 'ready' : k < 1 ? 'crisp' : 'burnt';
  };
  P.menu = function () { var seen = {}; for (var i = 0; i <= Math.max(0, this.convoy); i++) EVENING[i].foods.forEach(function (f) { seen[f] = 1; }); return Object.keys(FOODS).filter(function (f) { return seen[f]; }); };
  P.spot = function (i) { var m = MAPS[this.map]; return { x: m.fire.x + (i - 1.5) * m.fire.wide, y: m.fire.y }; };
  P.slotX = function (i) { return MAPS[this.map].slots[this.slots.length][i]; };
  P.waiting = function (i) { var t = this.slots[i].truck; return t && t.state === 'waiting' ? t : null; };
  P.wants = function (i, food) { var t = this.waiting(i); return !!t && t.orders.some(function (o) { return o.food === food && !o.done; }); };
  P.spark = function (key) { return this.sparks.find(function (s) { return s.at === key; }); };

  // ---------- Getting around ----------

  // Cooks can't walk through the fire. These are the edges they keep to.
  P.block = function () { var f = MAPS[this.map].fire, w = f.wide * 2 + 0.25; return { l: f.x - w, r: f.x + w, t: f.y - 0.75, b: f.y + 1.15 }; };
  function crosses(a, b, k) { // Does the line from a to b go through the inside of k?
    var t0 = 0, t1 = 1, dx = b.x - a.x, dy = b.y - a.y, e = 0.02, p = [-dx, dx, -dy, dy], q = [a.x - k.l - e, k.r - e - a.x, a.y - k.t - e, k.b - e - a.y];
    for (var i = 0; i < 4; i++) { if (!p[i]) { if (q[i] < 0) return false; } else { var r = q[i] / p[i]; if (p[i] < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r); } }
    return t0 < t1;
  }
  // How far it is to b, and where to head first
  P.route = function (a, b) {
    var k = this.block(); if (!crosses(a, b, k)) return { far: far(a, b), via: b };
    var c = [{ x: k.l, y: k.t }, { x: k.r, y: k.t }, { x: k.r, y: k.b }, { x: k.l, y: k.b }], best = { far: Infinity, via: b };
    c.forEach(function (p, i) {
      if (crosses(a, p, k)) return;
      if (!crosses(p, b, k)) { var d = far(a, p) + far(p, b); if (d < best.far) best = { far: d, via: far(a, p) < 0.03 ? b : p }; }
      [1, 3].forEach(function (s) { var q = c[(i + s) % 4]; if (crosses(q, b, k)) return; var d = far(a, p) + far(p, q) + far(q, b); if (d < best.far) best = { far: d, via: far(a, p) < 0.03 ? q : p }; });
    });
    return best;
  };
  P.stand = function (t, c) {
    var m = MAPS[this.map], k = this.block(), self = this;
    if (t.type === 'walk') { var x = clamp(t.x, 0.3, m.w - 0.3), y = clamp(t.y, m.serve, m.h - 0.5); if (x > k.l && x < k.r && y > k.t && y < k.b) y = y - k.t < k.b - y ? k.t : k.b; return { x: x, y: y }; }
    if (t.type === 'truck') return { x: this.slotX(t.i), y: m.serve };
    if (t.type === 'raccoon') { var r = this.raccoons.find(function (r) { return r.id === t.id; }); return r ? this.stand({ type: 'walk', x: r.x, y: r.y }) : { x: c.x, y: c.y }; }
    if (t.type === 'grill' || t.type === 'fire') { var sx = t.i != null ? this.spot(t.i).x : clamp(c.x, k.l + 1, k.r - 1), a = { x: sx, y: k.t }, b = { x: sx, y: k.b }; return self.route(c, a).far < self.route(c, b).far ? a : b; }
    var p = m.places[t.type].stand; return { x: p[0], y: p[1] };
  };

  // ---------- Jobs. What a cook would do at a target right now: { no: why not } or { time, run }. ----------

  P.job = function (c, t) {
    var self = this, h = c.hand;
    function no(why) { return { no: why }; }
    if (t.type === 'walk') return { time: 0, run: function () {} };
    var spark = this.spark(t.type);
    if (spark) return { time: WORK.stamp, stay: true, run: function () { self.sparks.splice(self.sparks.indexOf(spark), 1); self.score += 15; self.say('stamped', { at: t.type }); } };
    if (t.type === 'raccoon') {
      var r = this.raccoons.find(function (r) { return r.id === t.id; }); if (!r || r.state === 'running') return no('');
      return { time: 0, run: function () { r.state = 'running'; r.t = 0; self.score += 25; self.say('shoo', { x: r.x, y: r.y }); } };
    }
    if (FOODS[t.type]) { // A crate
      if (this.menu().indexOf(t.type) < 0) return no('Not on tonight yet');
      if (h && h.kind === 'food' && h.food === t.type && !h.prepped && !h.done) return { time: 0, run: function () { c.hand = null; self.say('drop'); } };
      if (h) return no('Hands full');
      return { time: 0, run: function () { c.hand = { kind: 'food', food: t.type, prepped: !FOODS[t.type].prep, done: 0, plated: false }; self.say('grab', { food: t.type }); } };
    }
    if (t.type === 'creek') {
      if (h) return no('Hands full'); if (this.menu().indexOf('trout') < 0) return no('Nothing’s biting yet');
      return { time: WORK.creek, run: function () { c.hand = { kind: 'food', food: 'trout', prepped: true, done: 0, plated: false }; self.say('caught'); } };
    }
    if (t.type === 'wood') { if (h) return no('Hands full'); return { time: WORK.wood, run: function () { c.hand = { kind: 'log' }; self.say('chopped'); } }; }
    if (t.type === 'board') {
      if (!h || h.kind !== 'food' || h.prepped) return no(h ? 'No need' : 'Bring corn here');
      return { time: WORK.board, run: function () { h.prepped = true; self.say('prepped'); } };
    }
    if (t.type === 'wash') {
      if (!h || h.kind !== 'dirty') return no('Bring dirty plates here');
      return { time: WORK.wash * h.n, run: function () { self.plates += h.n; c.hand = null; self.say('washed', { n: h.n }); } };
    }
    // Flipping takes one hand, so it works whatever else is in the other
    if (t.type === 'grill' && this.unflipped(t.i)) return { time: 0, run: function () { self.grill[t.i].flipped = true; self.say('flip', { spot: t.i }); } };
    // Food can't go in the fire at all: tap the flames with some and it goes on a burner. Unwanted food goes in the trash.
    if (t.type === 'fire' && h && h.kind === 'food') {
      var spot = t.i != null ? t.i : clamp(Math.round((c.x - MAPS[this.map].fire.x) / MAPS[this.map].fire.wide + 1.5), 0, SPOTS - 1);
      return this.job(c, { type: 'grill', i: spot });
    }
    if (t.type === 'trash') {
      if (h) {
        if (h.kind !== 'food') return no(h.kind === 'log' ? 'Put that on the fire' : 'Wash those');
        return { time: 0, run: function () {
          if (h.plated) self.plates++; c.hand = null; self.trash = Math.min(TRASH, self.trash + 1); self.say('toss');
          if (self.trash >= TRASH && !self.bear) { var at = self.prowl(); self.bear = { state: 'eyes', t: 0, x: at.x, y: at.y, hit: 0 }; self.say('bear'); }
        } };
      }
      if (!this.trash) return no('');
      return { time: WORK.haul, run: function () {
        self.trash = 0; self.say('emptied');
        if (self.bear && self.bear.state === 'eyes') self.bear = null; else if (self.bear && self.bear.state === 'coming') { self.bear.state = 'leaving'; self.bear.hit = 15; } // Nothing there, so it wanders off
      } };
    }
    if (t.type === 'fire' || (t.type === 'grill' && h && h.kind === 'log')) {
      if (!h) return no('Bring a log'); if (h.kind === 'dirty') return no('Wash those');
      return { time: 0, run: function () { c.hand = null; self.burning += 34; self.say('stoke'); } };
    }
    if (t.type === 'grill') {
      var item = this.grill[t.i];
      if (h) {
        if (h.kind !== 'food') return no('Hands full'); if (!h.prepped) return no('Shuck it first'); 
        var i = t.i; if (item) this.grill.forEach(function (g, n) { if (!g && (self.grill[i] || Math.abs(n - t.i) < Math.abs(i - t.i))) i = n; }); // Taken? The nearest free spot, then.
        if (this.grill[i]) return no('Grill’s full');
        return { time: 0, run: function () { if (h.plated) self.plates++; self.grill[i] = { food: h.food, done: h.done, was: '' }; if (FOODS[h.food].flip) self.grill[i].flipped = !!h.flipped; if (FOODS[h.food].bowls) self.grill[i].n = h.plated ? 1 : h.n || FOODS[h.food].bowls; self.grill[i].was = self.stage(self.grill[i]); c.hand = null; self.say('put', { spot: i, food: h.food }); } };
      }
      if (!item) return no('');
      var stage = this.stage(item);
      if (stage === 'burnt') return { time: WORK.scrape, run: function () { self.grill[t.i] = null; self.say('scraped', { spot: t.i }); } };
      if (stage !== 'raw' && !this.plates) return no('No clean plates');
      return { time: 0, run: function () { // It comes off as it is, cooked or not
        var raw = stage === 'raw'; if (!raw) self.plates--;
        if (raw || !item.n || --item.n <= 0) self.grill[t.i] = null; // A pot stays on until its last bowl
        c.hand = { kind: 'food', food: item.food, prepped: true, done: raw ? item.done * COOLS : item.done, plated: !raw, stage: stage };
        if (item.flipped) c.hand.flipped = true; if (raw && item.n) c.hand.n = item.n;
        self.say(raw ? 'early' : 'took', { spot: t.i });
      } };
    }
    // A truck
    var slot = this.slots[t.i], truck = this.waiting(t.i);
    if (slot.dirty && (!h || h.kind === 'dirty')) return { time: 0, run: function () { c.hand = { kind: 'dirty', n: slot.dirty + (h ? h.n : 0) }; slot.dirty = 0; self.say('cleared', { slot: t.i }); } };
    if (!h) return no(''); if (h.kind !== 'food') return no(h.kind === 'log' ? 'They can’t eat that' : 'Hands full');
    if (!truck) return no('Nobody’s here yet'); if (!this.wants(t.i, h.food)) return no('They didn’t order that');
    return { time: 0, run: function () {
      c.hand = null;
      if (!h.plated) { // Raw. They spit it out, and like you less.
        truck.patience = Math.max(0.01, truck.patience - truck.wait * SPIT); self.say('spat', { slot: t.i }); return;
      }
      var points = Math.round(FOODS[h.food].points * (h.stage === 'crisp' ? 0.5 : 1));
      truck.orders.find(function (o) { return o.food === h.food && !o.done; }).done = h.stage; if (h.stage === 'ready') self.perfect++;
      self.score += points; self.say('serve', { slot: t.i, stage: h.stage, points: points });
      if (truck.orders.every(function (o) { return o.done; })) {
        var tip = Math.round(truck.patience / truck.wait * 6) * 10; self.score += tip; self.fed++; truck.state = 'eating'; truck.t = 0; self.say('fed', { slot: t.i, tip: tip }); self.gone(truck, true);
      }
    } };
  };
  // A convoy that all got fed is worth extra
  P.gone = function (truck, happy) {
    if (this.follow) return;
    var n = truck.convoy; if (!happy) this.missed[n]++;
    if (--this.left[n] === 0 && !this.missed[n]) { this.score += 150; this.say('convoy', { name: EVENING[n].name }); }
  };

  function same(a, b) { return !!a && !!b && a.type === b.type && a.i === b.i && a.id === b.id && a.type !== 'walk'; }
  // Send a cook somewhere. It does what it's doing, then this. A third order replaces the second.
  P.send = function (n, t, now) {
    var c = this.cooks[n]; if (this.state !== 'playing' || !c) return false;
    if (same(t, c.just) && this.time - c.justAt < 0.35) return false; // A double tap shouldn't undo the first
    if (now || !c.plan.length || c.plan[0].type === 'walk') { c.plan = [t]; c.work = 0; return true; }
    if (same(t, c.plan[c.plan.length - 1])) return false;
    c.plan = [c.plan[0], t]; return true;
  };
  P.steer = function (n, x, y) { var c = this.cooks[n], l = Math.hypot(x, y); if (!l) { c.drive = null; return; } c.drive = { x: x / Math.max(1, l), y: y / Math.max(1, l) }; c.plan = []; c.work = 0; };

  P.act = function (c, n) {
    var m = MAPS[this.map], k = this.block(), dt = STEP; c.moving = false; c.need = 0;
    if (c.down > 0) { c.down = Math.max(0, c.down - dt); return; }
    if (c.drive) {
      var x = clamp(c.x + c.drive.x * SPEED * dt, 0.3, m.w - 0.3), y = clamp(c.y + c.drive.y * SPEED * dt, m.serve, m.h - 0.5);
      if (x > k.l && x < k.r && y > k.t && y < k.b) { if (c.x <= k.l || c.x >= k.r) x = c.x; else y = c.y; }
      c.moving = true; if (c.drive.x) c.face = c.drive.x < 0 ? -1 : 1; c.x = x; c.y = y; return;
    }
    var t = c.plan[0]; if (!t) return;
    var to = this.stand(t, c), d = far(c, to), reach = t.type === 'raccoon' ? 1.1 : 0.04;
    if (d > reach) {
      var via = this.route(c, to).via, l = far(c, via), go = Math.min(l, SPEED * dt);
      if (l > 0.0001) { if (Math.abs(via.x - c.x) > 0.05) c.face = via.x < c.x ? -1 : 1; c.x += (via.x - c.x) / l * go; c.y += (via.y - c.y) / l * go; }
      c.moving = true; c.work = 0; return;
    }
    var j = this.job(c, t);
    if (j.no != null) { c.plan.shift(); c.work = 0; if (j.no) this.say('no', { why: j.no, cook: n }); return; }
    c.need = j.time; c.work += dt;
    if (c.work < j.time) return;
    c.work = 0; j.run(); c.just = t; c.justAt = this.time; if (!j.stay || c.plan.length > 1) c.plan.shift(); else { c.plan = []; }
  };

  // ---------- Time ----------

  P.cause = function (what) {
    if (what === 'buggy' && !this.buggy) { var from = this.random() < 0.5 ? -1 : 1; this.buggy = { side: from, t: 0, x: from < 0 ? -1.4 : MAPS[this.map].w + 1.4, hit: 0 }; this.say('buggy'); }
    if (what === 'wind') { this.blow = (this.blow > 0 ? -1 : this.blow < 0 ? 1 : this.random() < 0.5 ? -1 : 1) * (0.7 + this.random() * 0.3); this.say('wind'); }
    if (what === 'raccoon' && this.raccoons.length < 2 + (this.crew > 2)) { var side = this.random() < 0.5 ? -1 : 1, m = MAPS[this.map]; this.raccoons.push({ id: this.ids++, state: 'eyes', t: 0, side: side, x: side < 0 ? 0.35 : m.w - 0.35, y: m.fire.y + 2.1, food: null }); this.say('eyes'); }
  };
  P.end = function (won) { if (this.state !== 'playing') return; this.state = won ? 'won' : 'lost'; this.say('end', { won: won }); };

  P.step = function () {
    if (this.state !== 'playing' || this.between) return;
    var dt = STEP, self = this, m = MAPS[this.map]; this.time += dt;
    this.cooks.forEach(function (c, i) { self.act(c, i); });

    // Trucks
    this.slots.forEach(function (slot, i) {
      var t = slot.truck;
      if (!t) {
        if (self.follow || !self.queue.length || self.queue[0].convoy > Math.max(0, self.convoy) || (slot.wait -= dt) > 0) return;
        t = slot.truck = self.queue.shift(); self.say('arrive', { slot: i, kind: t.kind });
        if (t.convoy > self.convoy) self.begin(t.convoy);
        return;
      }
      t.t += dt;
      if (t.state === 'arriving' && t.t >= 1.2) { t.state = 'waiting'; t.t = 0; self.say('parked', { slot: i, kind: t.kind }); }
      else if (t.state === 'waiting') {
        t.patience -= dt * (1 + self.sparks.length * SMOKE);
        if (self.follow) { t.patience = Math.max(0.05, t.patience); return; }
        if (!t.warned && t.patience < t.wait * 0.3) { t.warned = true; self.say('honk', { slot: i, kind: t.kind }); }
        if (t.patience <= 0) {
          t.state = 'leaving'; t.angry = true; t.t = 0; self.hungry++; slot.dirty += t.orders.filter(function (o) { return o.done; }).length; self.say('hungry', { slot: i }); self.gone(t, false);
          if (self.hungry >= STRIKES) self.end(false);
        }
      } else if (t.state === 'eating' && t.t >= 1) { t.state = 'leaving'; t.t = 0; slot.dirty += t.orders.length; }
      else if (t.state === 'leaving' && t.t >= 1.1) { slot.truck = null; slot.wait = EVENING[Math.max(0, self.convoy)].gap * (self.crew > 1 ? 0.6 : 1); }
    });
    if (this.state !== 'playing') return;
    if (!this.follow && this.slots.every(function (s) { return !s.truck; })) {
      if (!this.queue.length) { this.end(true); return; }
      if (this.convoy >= 0 && this.queue[0].convoy > this.convoy) { this.between = true; this.say('camped', { convoy: this.convoy }); return; }
    }

    // Trouble
    this.due = this.due.filter(function (d) { if ((d.left -= dt) > 0) return true; self.cause(d.what); return false; });
    if (!this.follow && this.trouble > 0 && (this.trouble -= dt) <= 0) { this.trouble = EVENING[this.convoy].every * (0.8 + this.random() * 0.4) / (0.8 + (this.crew - 1) * 0.5); this.cause(this.pick(['raccoon', 'wind'])); }
    if (!this.follow && this.buggyIn > 0 && !this.buggy && (this.buggyIn -= dt) <= 0) { this.buggyIn = EVENING[this.convoy].buggy * (m.rare || 1) * (0.8 + this.random() * 0.4); this.cause('buggy'); }
    if (this.buggy) this.tear(dt);
    this.wind += clamp(this.blow - this.wind, -dt * 0.5, dt * 0.5);
    // A strong wind throws sparks, and a fire left alone spreads
    if (SPARKS && !this.follow && Math.abs(this.wind) > 0.6 && this.fire > 30 && (this.sparkIn -= dt) <= 0) { this.sparkIn = 11 / (1 + (this.crew - 1) * 0.4); this.light(); }
    this.sparks.forEach(function (s) { if ((s.t += dt) > 12 && !self.follow) { s.t = 0; self.light(); } });

    // The fire burns down, and logs build it back up
    var add = Math.min(this.burning, dt * 24), was = this.fire; this.burning -= add;
    this.fire = clamp(this.fire + add - 1.9 * (EVENING[Math.max(0, this.convoy)].burn || 1) * dt, 0, 105);
    if (was >= 32 && this.fire < 32) this.say('low');

    this.grill.forEach(function (g, i) {
      if (!g) return;
      g.done += self.heat(i) * (g.done < 1 ? 1 + self.boost(i) : 1) * dt / FOODS[g.food].cook;
      if (FOODS[g.food].flip && !g.flipped && g.done >= FLIP.late && g.done < 1) g.done = 1 + FOODS[g.food].keep; // Never turned, so it's black underneath
      var now = self.stage(g);
      if (now !== g.was) { g.was = now; if (now === 'ready' || now === 'burnt') self.say(now, { spot: i, food: g.food }); }
    });

    if (this.bear) this.maul(dt);

    // Raccoons: eyes in the dark, then a walk to the most cooked food on the grill
    this.raccoons = this.raccoons.filter(function (r) {
      r.t += dt;
      if (r.state === 'eyes') { if (r.t >= 1.5) { r.state = 'creeping'; r.t = 0; } return true; }
      if (r.state === 'running') { r.x += r.side * 7 * dt; return r.x > -1.5 && r.x < m.w + 1.5; }
      var pick = -1, best = -1; self.grill.forEach(function (g, i) { if (g && self.stage(g) !== 'burnt' && g.done > best) { best = g.done; pick = i; } });
      var to = pick >= 0 ? self.spot(pick).x : m.fire.x + r.side * (m.fire.wide * 2 + 0.6), y = m.fire.y + 1.35, d = Math.hypot(to - r.x, y - r.y), go = Math.min(d, 1.55 * dt);
      if (d > 0.05) { r.x += (to - r.x) / d * go; r.y += (y - r.y) / d * go; }
      else if (pick >= 0) { r.food = self.grill[pick].food; self.grill[pick] = null; r.state = 'running'; r.t = 0; self.say('stolen', { spot: pick }); }
      else if (r.t > 14) r.state = 'running';
      return true;
    });
  };
  // A full trash can: eyes in the dark, then the can, then everything on the grill. Cooks in its way get swatted flat.
  P.maul = function (dt) {
    var b = this.bear, m = MAPS[this.map], self = this; b.t += dt;
    if (b.state === 'eyes') { if (b.t >= BEAR.wait) { b.state = 'coming'; b.t = 0; } return; }
    var can = m.places.trash.stand, to = b.state === 'coming' ? { x: can[0], y: can[1] } : b.state === 'raiding' ? { x: m.fire.x, y: m.fire.y + 1.4 } : { x: m.w + 2, y: m.fire.y + 2.2 };
    var d = far(b, to), go = Math.min(d, BEAR.speed * dt);
    if (d > 0.05) { b.x += (to.x - b.x) / d * go; b.y += (to.y - b.y) / d * go; }
    else if (b.state === 'coming') { b.state = 'raiding'; this.trash = 0; this.say('tipped'); }
    else if (b.state === 'raiding') { b.state = 'leaving'; var n = this.grill.filter(Boolean).length; this.grill = [null, null, null, null]; this.say('raid', { n: n }); }
    else { this.bear = null; return; }
    this.cooks.forEach(function (c, i) {
      if (b.hit >> i & 1 || far(b, c) > BEAR.reach) return;
      b.hit |= 1 << i; c.down = BEAR.down; c.plan = []; c.work = 0;
      if (c.hand && c.hand.kind === 'food') { if (c.hand.plated) self.plates++; c.hand = null; }
      self.say('swat', { cook: i });
    });
  };
  // A side-by-side tearing through camp: headlights first, then it flattens any cook on its tracks and scares off raccoons
  P.tear = function (dt) {
    var b = this.buggy, m = MAPS[this.map], self = this; b.t += dt; if (b.t < BUGGY.warn) return;
    b.x -= b.side * BUGGY.speed * dt;
    if (b.x < -2 || b.x > m.w + 2) { this.buggy = null; return; }
    function under(p) { return Math.abs(p.x - b.x) < BUGGY.wide && Math.abs(p.y - m.lane) < BUGGY.deep; }
    this.cooks.forEach(function (c, i) {
      if (b.hit >> i & 1 || c.down > 0 || !under(c)) return;
      b.hit |= 1 << i; c.down = BUGGY.down; c.plan = []; c.work = 0;
      if (c.hand && c.hand.kind === 'food') { if (c.hand.plated) self.plates++; c.hand = null; }
      self.say('crash', { cook: i });
    });
    this.raccoons.forEach(function (r) { if (r.state === 'creeping' && under(r)) { r.state = 'running'; r.t = 0; } });
  };
  P.light = function () {
    var self = this, free = BURNS.filter(function (b) { return !self.spark(b); });
    if (this.sparks.length < 2 + (this.crew > 1) && free.length) { var at = this.pick(free); this.sparks.push({ at: at, t: 0 }); this.say('spark', { at: at }); }
  };

  return { FLIP: FLIP, BUGGY: BUGGY, FRESH: FRESH, Sim: Sim, STEP: STEP, SPOTS: SPOTS, STRIKES: STRIKES, TRASH: TRASH, BEAR: BEAR, FOODS: FOODS, CRATES: CRATES, WORK: WORK, TRUCKS: TRUCKS, EVENING: EVENING, MAPS: MAPS };
})();
