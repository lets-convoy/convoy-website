// The camp over the wire. The host runs the real game and sends it out about 12 times a second.
//   pack(sim) and unpack(sim, message)   the whole camp, small enough to send often
//   Ahead   keeps a guest's own cook moving at once, without waiting for the host to answer
// Everything that arrives came from someone else's device, so nothing is believed until it's checked.
window.KITCHEN_CREW = (function () {
  'use strict';
  var SIM = window.KITCHEN_SIM, FOOD = Object.keys(SIM.FOODS), PLACES = Object.keys(SIM.MAPS.tall.places), COLS = SIM.EVENING.length;
  var STATES = ['playing', 'won', 'lost'], TRUCK = ['arriving', 'waiting', 'eating', 'leaving'], COON = ['eyes', 'creeping', 'running'], BEAR = ['eyes', 'coming', 'raiding', 'leaving'], DONE = ['', 'ready', 'crisp'], OTHER = ['walk', 'grill', 'truck', 'raccoon', 'fire'], KINDS = OTHER.concat(PLACES);

  function r(v) { return Math.round(v * 1000) / 1000; }
  function num(v, a, b) { v = +v; return v >= a ? Math.min(v, b) : a; } // Also catches anything that isn't a number.
  function int(v, a, b) { return Math.floor(num(v, a, b)); }
  function of(list, i) { return list[int(i, 0, list.length - 1)]; }
  function arr(v, most) { if (!Array.isArray(v)) throw new Error('not a list'); return v.slice(0, most); }

  function aim(t) { return t.type === 'walk' ? [0, r(t.x), r(t.y)] : [KINDS.indexOf(t.type), t.type === 'raccoon' ? t.id : t.i || 0]; }
  // What a cook was told to do, or null if it makes no sense
  function target(a) {
    if (!Array.isArray(a) || !(a[0] >= 0 && a[0] < KINDS.length)) return null;
    var type = of(KINDS, a[0]);
    if (type === 'walk') return { type: type, x: num(a[1], 0, 20), y: num(a[2], 0, 20) };
    if (type === 'grill' || type === 'truck' || type === 'fire') return { type: type, i: int(a[1], 0, 3) };
    if (type === 'raccoon') return { type: type, id: int(a[1], 0, 1e6) };
    return { type: type };
  }
  function handOut(h) { return !h ? 0 : h.kind === 'log' ? [1] : h.kind === 'dirty' ? [2, h.n] : [3, FOOD.indexOf(h.food), h.prepped ? 1 : 0, r(h.done), h.plated ? 1 : 0, h.flipped ? 1 : 0, h.n || 0]; }
  function handIn(s, a) {
    if (!a) return null; a = arr(a, 7);
    if (a[0] === 1) return { kind: 'log' }; if (a[0] === 2) return { kind: 'dirty', n: int(a[1], 1, 12) };
    var h = { kind: 'food', food: of(FOOD, a[1]), prepped: !!a[2], done: num(a[3], 0, 9), plated: !!a[4] }; h.stage = s.stage(h); if (a[5]) h.flipped = true; if (a[6]) h.n = int(a[6], 1, 3); return h;
  }

  function pack(s) {
    return {
      w: [r(s.time), r(s.fire), r(s.burning), r(s.wind), r(s.blow), s.plates], n: [STATES.indexOf(s.state), s.score, s.fed, s.hungry, s.perfect, s.convoy, s.trash, s.between ? 1 : 0],
      b: s.bear ? [BEAR.indexOf(s.bear.state), r(s.bear.t), r(s.bear.x), r(s.bear.y), s.bear.hit] : 0,
      u: s.buggy ? [s.buggy.side, r(s.buggy.t), r(s.buggy.x), s.buggy.hit] : 0,
      g: s.grill.map(function (g) { return g ? [FOOD.indexOf(g.food), r(g.done), g.flipped ? 1 : 0, g.n || 0] : 0; }), f: s.sparks.map(function (x) { return [PLACES.indexOf(x.at), r(x.t)]; }),
      a: s.raccoons.map(function (x) { return [x.id, COON.indexOf(x.state), r(x.t), x.side, r(x.x), r(x.y), x.food ? FOOD.indexOf(x.food) : -1]; }),
      l: s.slots.map(function (x) { var t = x.truck; return [x.dirty, t ? [t.kind, t.convoy, TRUCK.indexOf(t.state), r(t.t), r(t.wait), r(t.patience), t.orders.map(function (o) { return [FOOD.indexOf(o.food), DONE.indexOf(o.done)]; })] : 0]; }),
      q: s.queue.slice(0, 3).map(function (t) { return [t.kind, t.orders.map(function (o) { return FOOD.indexOf(o.food); }), t.convoy]; }),
      c: s.cooks.map(function (c) { return [r(c.x), r(c.y), handOut(c.hand), c.plan.map(aim), r(c.work), c.face, c.drive ? [r(c.drive.x), r(c.drive.y)] : 0, c.just ? aim(c.just) : 0, r(c.justAt), r(c.down)]; })
    };
  }
  // Everything is read before anything is changed, so a bad message leaves the camp as it was.
  function unpack(s, m) {
    var w = arr(m.w, 6), n = arr(m.n, 8), map = SIM.MAPS[s.map], o = {};
    o.time = num(w[0], 0, 1e5); o.fire = num(w[1], 0, 105); o.burning = num(w[2], 0, 500); o.wind = num(w[3], -1, 1); o.blow = num(w[4], -1, 1); o.plates = int(w[5], 0, 20);
    o.state = of(STATES, n[0]); o.score = int(n[1], 0, 1e6); o.fed = int(n[2], 0, 99); o.hungry = int(n[3], 0, SIM.STRIKES); o.perfect = int(n[4], 0, 999); o.convoy = int(n[5], -1, COLS - 1); o.trash = int(n[6], 0, SIM.TRASH); o.between = !!n[7];
    o.bear = m.b ? { state: of(BEAR, m.b[0]), t: num(m.b[1], 0, 99), x: num(m.b[2], 0, map.w + 3), y: num(m.b[3], 0, map.h), hit: int(m.b[4], 0, 15) } : null;
    o.grill = [0, 1, 2, 3].map(function (i) { var g = arr(m.g, 4)[i]; if (!g) return null; var more = g; g = { food: of(FOOD, g[0]), done: num(g[1], 0, 9), was: '' }; if (more[2]) g.flipped = true; if (more[3]) g.n = int(more[3], 1, 3); g.was = s.stage(g); return g; });
    o.buggy = m.u ? { side: m.u[0] < 0 ? -1 : 1, t: num(m.u[1], 0, 99), x: num(m.u[2], -4, map.w + 4), hit: int(m.u[3], 0, 15) } : null;
    o.sparks = arr(m.f, 6).map(function (x) { return { at: of(PLACES, x[0]), t: num(x[1], 0, 60) }; });
    o.raccoons = arr(m.a, 5).map(function (x) { return { id: int(x[0], 0, 1e6), state: of(COON, x[1]), t: num(x[2], 0, 99), side: x[3] < 0 ? -1 : 1, x: num(x[4], -3, map.w + 3), y: num(x[5], 0, map.h), food: x[6] >= 0 ? of(FOOD, x[6]) : null }; });
    var slots = arr(m.l, 4); if (slots.length !== s.slots.length) throw new Error('wrong places');
    o.slots = slots.map(function (x) {
      var t = x[1]; if (t) t = { kind: int(t[0], 0, 2), convoy: int(t[1], 0, COLS - 1), state: of(TRUCK, t[2]), t: num(t[3], 0, 999), wait: num(t[4], 1, 999), patience: num(t[5], 0, 999), warned: true, orders: arr(t[6], 2).map(function (d) { return { food: of(FOOD, d[0]), done: of(DONE, d[1]) }; }) };
      return { dirty: int(x[0], 0, 20), truck: t || null, wait: 9 };
    });
    o.queue = arr(m.q, 3).map(function (t) { return { kind: int(t[0], 0, 2), convoy: int(t[2], 0, COLS - 1), orders: arr(t[1], 2).map(function (f) { return { food: of(FOOD, f), done: '' }; }) }; });
    var cooks = arr(m.c, 4); if (cooks.length !== s.cooks.length) throw new Error('wrong cooks');
    o.cooks = cooks.map(function (c) {
      return { x: num(c[0], 0, map.w), y: num(c[1], 0, map.h), hand: handIn(s, c[2]), plan: arr(c[3], 2).map(target).filter(Boolean), work: num(c[4], 0, 30), need: 0, face: c[5] < 0 ? -1 : 1, moving: false, drive: c[6] ? { x: num(c[6][0], -1, 1), y: num(c[6][1], -1, 1) } : null, just: c[7] ? target(c[7]) : null, justAt: num(c[8], -9, 1e5), down: num(c[9], 0, SIM.BEAR.down) };
    });
    Object.keys(o).forEach(function (k) { s[k] = o[k]; });
  }

  // Things that happened, for the sounds and words on a guest's screen
  var EVENTS = 'call parked arrive honk put grab drop cleared took early spat caught washed chopped prepped no ready burnt scraped toss serve fed convoy hungry stoke low wind eyes spark stamped shoo stolen end emptied bear tipped raid swat camped flip buggy crash fresh'.split(' ');
  function events(list) {
    return arr(list || [], 40).filter(function (e) { return e && EVENTS.indexOf(e.type) >= 0; }).map(function (e) {
      var o = { type: e.type };
      ['slot', 'spot', 'cook'].forEach(function (k) { if (e[k] != null) o[k] = int(e[k], 0, 3); }); ['points', 'tip', 'n'].forEach(function (k) { if (e[k] != null) o[k] = int(e[k], 0, 9999); }); ['x', 'y'].forEach(function (k) { if (e[k] != null) o[k] = num(e[k], 0, 20); });
      if (e.kind != null) o.kind = int(e.kind, 0, 2); if (e.convoy != null) o.convoy = int(e.convoy, 0, COLS - 1);
      if (e.at != null) o.at = PLACES.indexOf(e.at) >= 0 ? e.at : 'wood'; if (e.stage != null) o.stage = e.stage === 'ready' ? 'ready' : 'crisp'; if (e.food != null) o.food = FOOD.indexOf(e.food) >= 0 ? e.food : FOOD[0];
      if (e.why != null) o.why = String(e.why).slice(0, 40); if (e.name != null) o.name = String(e.name).slice(0, 24); if (e.won != null) o.won = !!e.won;
      return o;
    });
  }

  // An order is { n, c: cook, to: target } or { n, c, go: [x, y] } for keys and sticks. The same ones are used on both ends.
  function apply(s, n, o) { if (o.go) s.steer(n, num(o.go[0], -1, 1), num(o.go[1], -1, 1)); else if (o.to) { var t = target(o.to); if (t) s.send(n, t, !!o.now); } }

  // A guest's cooks, one for each person on that device. Orders are followed here at once and numbered. When the host's picture of the camp arrives it's a moment old,
  // so the cook is taken forward again by that moment, with any orders the host hadn't heard yet.
  function Ahead() { this.tick = 0; this.n = 0; this.open = []; this.at = {}; this.lag = 0; this.off = []; }
  Ahead.prototype.order = function (s, cook, o) { o.n = ++this.n; o.c = cook; this.at[o.n] = this.tick; this.open.push(o); if (this.open.length > 40) this.open.shift(); apply(s, cook, o); };
  Ahead.prototype.step = function (s) { this.tick++; s.step(); s.events.length = 0; };
  // heard: the newest order the host had followed, and since: how many steps ago that was
  Ahead.prototype.take = function (s, mine, m, heard, since) {
    var self = this, shown = s.cooks.map(function (c, i) { var o = self.off[i] || [0, 0]; return [c.x + o[0], c.y + o[1]]; });
    unpack(s, m);
    if (this.at[heard] != null) { this.lag = Math.max(0, Math.min(60, this.tick - this.at[heard] - since)); for (var k in this.at) if (k <= heard) delete this.at[k]; }
    this.open = this.open.filter(function (o) { return o.n > heard; });
    var waiting = this.open.slice(), own = mine.filter(function (n) { return s.cooks[n]; });
    if (s.state === 'playing' && !s.between) for (var i = this.tick - this.lag; i <= this.tick; i++) { while (waiting.length && (this.at[waiting[0].n] || 0) <= i) { var next = waiting.shift(); if (own.indexOf(next.c) >= 0) apply(s, next.c, next); } if (i < this.tick) own.forEach(function (n) { s.act(s.cooks[n], n); }); }
    s.events.length = 0;
    this.off = s.cooks.map(function (c, i) { var x = shown[i][0] - c.x, y = shown[i][1] - c.y; return Math.hypot(x, y) > 2.5 ? [0, 0] : [x, y]; });
  };
  Ahead.prototype.settle = function (dt) { var k = Math.exp(-dt * 11); this.off.forEach(function (o) { o[0] *= k; o[1] *= k; }); };
  // Draws with the corrections spread out, so nobody jumps
  Ahead.prototype.smooth = function (s, paint) { var off = this.off; function add(k) { s.cooks.forEach(function (c, i) { var o = off[i]; if (o) { c.x += o[0] * k; c.y += o[1] * k; } }); } add(1); try { paint(); } finally { add(-1); } };

  return { pack: pack, unpack: unpack, events: events, apply: apply, aim: aim, target: target, Ahead: Ahead, num: num, int: int };
})();
