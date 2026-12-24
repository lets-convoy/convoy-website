// A driver for the tests. It steers with the same stick a person has, so what it can do, they can do.
var M = require('../map.js'), S = require('../sim.js');
function Bot(world, id, o) { this.w = world; this.id = id; this.o = o || {}; this.goal = null; this.log = []; this.lost = 0; var seed = this.o.seed || 1; this.roll = M.dice(seed); }
Bot.prototype.me = function () { return this.w.truck(this.id); };
// Steers for a place along the trails, or straight there inside camp.
Bot.prototype.head = function (x, y) {
  var t = this.me(), tx = x, ty = y, d;
  var here = M.inCamp(t.x, t.y), there = M.inCamp(x, y);
  if (here && !there) { tx = M.nodes[0].x; ty = M.nodes[0].y - 0.6; if (Math.hypot(tx - t.x, ty - t.y) < 1.3) here = false; }
  if (!here) {
    var n = M.nearest(t.x, t.y), f, legs;
    if (there) { if (n.e < 3 && n.s < 1.5) { tx = x; ty = y; } else { legs = this.w.home.path(n.e, n.s); } }
    else { var g = M.nearest(x, y); if (this.fk !== g.e + ',' + g.s.toFixed(2) + ',' + this.w.cleared) { this.fk = g.e + ',' + g.s.toFixed(2) + ',' + this.w.cleared; var free = this.w; this.f = this.w.field(g.e, g.s); } legs = this.f.path(n.e, n.s); }
    if (legs) { var ahead = M.nodes.some(function (o) { return Math.hypot(o.x - t.x, o.y - t.y) < 2.6; }) ? 2.8 : 1.3, p = S.onPath(legs, ahead); if (S.length(legs) < ahead && !there) { tx = x; ty = y; } else { tx = p.x; ty = p.y; } }
  }
  d = Math.hypot(tx - t.x, ty - t.y); var pace = this.o.pace || 1;
  if (d < 0.12) { t.ix = t.iy = 0; } else { t.ix = (tx - t.x) / d * pace; t.iy = (ty - t.y) / d * pace; }
  return Math.hypot(x - t.x, y - t.y);
};
// Works by hand the way a person does: mostly on the beat, sometimes early, and never faster than a thumb can go.
Bot.prototype.work = function () {
  var w = this.w, t = this.me(), o = this.o, what = w.task(t), gap = w.time - t.swung;
  if (!what || o.lazy) return what;
  if (what === 'load' || what === 'unload') { if (w.time - t.lifted > 0.24) w.act(this.id, 'load'); return what; }
  if (o.mash) { if (gap >= 0.3) w.act(this.id, 'swing'); return what; }
  if (this.miss === undefined) this.miss = this.roll() < (o.slip || 0.15);
  if (gap > (this.miss ? 0.45 : 0.7)) { w.act(this.id, 'swing', this.miss || gap > S.BEAT.to ? '' : 'clean'); this.miss = undefined; }
  return what;
};
Bot.prototype.rest = function () { var t = this.me(); t.ix = t.iy = 0; };
// How far to the near side of a blockage, if it can be reached.
Bot.prototype.reach = function (i) {
  var b = M.blocks[i], best = null, w = this.w;
  [-1, 1].forEach(function (k) { var s = b.s + k * 2.3, f = w.home.from(b.e, s); if (f.d < Infinity && (!best || f.d < best.d)) { var p = M.along(b.e, s); best = { d: f.d, x: p.x, y: p.y, i: i }; } });
  return best;
};
Bot.prototype.choose = function () {
  var w = this.w, st = w.stats, range = (this.me().gas * 0.94 - 6) / st.use / 2, self = this, list = [];
  w.left.forEach(function (n, i) { if (n) { var r = self.reach(i); if (r) { var b = M.blocks[i]; r.v = (w.cleared > M.blocks.length * 0.7 ? 9 : 2.5) * Math.min(n, st.bed) * w.worth(b.kind) / (r.d * 2 / st.engine + Math.min(n, st.bed) * S.KINDS[b.kind].tough * b.hard / st.tools / (4.5 + st.ram) + 12); list.push(r); } } });
  w.piles.forEach(function (p) { if (p.land) return; var n = M.nearest(p.x, p.y), f = w.home.from(n.e, n.s); if (f.d < Infinity) { var c = Math.min(S.sum(p.n), st.bed); list.push({ d: f.d, x: p.x, y: p.y, pile: p.id, v: c * w.worth(S.best(p.n)) / (f.d * 2 / st.engine + 14) }); } });
  // Campgrounds are worth going for as soon as they can be reached.
  M.photos.forEach(function (p, i) { if (!w.photos[i]) { var n = M.nearest(p.x, p.y), f = w.home.from(n.e, n.s); if (f.d < Infinity) list.push({ d: f.d, x: p.x, y: p.y, photo: i, v: 1e6 }); } });
  M.photos.forEach(function (p) { if (self.wants(p.id)) { var n = M.nearest(p.x, p.y), f = w.home.from(n.e, n.s); if (f.d < Infinity) list.push({ d: f.d, x: p.x, y: p.y, level: p.id, was: w.found[p.id], v: 1e5 }); } });
  if (this.o.careless) return list[Math.floor(this.roll() * list.length)];
  var near = list.filter(function (r) { return r.d <= range; });
  this.stuckFar = w.cleared < M.blocks.length && !near.some(function (r) { return r.i >= 0; });
  near.sort(function (a, b) { return b.v - a.v; });
  return near[0];
};
Bot.prototype.shop = function () {
  // What to buy next: the cheapest thing, or anything at all when careless. Out of reach means a bigger tank first.
  var w = this.w, self = this, can = S.ORDER.filter(function (k) { var c = w.campFor(k); return w.price(k) && (!c || w.found[c]) && !w.needs(k) && !(self.o.skip || []).includes(k); });
  if (this.o.careless) { can = can.filter(function (k) { return w.price(k) <= w.money; }); return can[Math.floor(this.roll() * can.length)]; }
  if (this.stuckFar && w.price('tank')) return 'tank';
  can.sort(function (a, b) { return w.price(a) - w.price(b); });
  return can[0];
};
// A campsite is worth another level of its game when something there is waiting on one.
Bot.prototype.wants = function (id) { var w = this.w, skip = this.o.skip || []; return !!w.found[id] && S.ORDER.some(function (k) { return w.campFor(k) === id && w.needs(k) && !skip.includes(k); }); };
// Where on this map to drive to for it, if it's sold at a campground here.
Bot.prototype.campOf = function (k) { var w = this.w, id = w.campFor(k); return id && M.campMap[id] === w.map ? M.photos.filter(function (p) { return p.id === id; })[0] : null; };
Bot.prototype.think = function () {
  var w = this.w, t = this.me(), st = w.stats, o = this.o, g = this.goal, camp = M.inCamp(t.x, t.y);
  if (t.tow) { this.goal = null; return; }
  if (t.out && !camp) { this.rest(); this.lost++; w.act(this.id, 'tow'); this.goal = null; return; }
  if (camp && !(g && g.go)) {
    // Campsites left behind are played for from home.
    for (var id in S.CAMPS) if (M.campMap[id] !== w.map && this.wants(id)) w.act(this.id, 'unlock', id);
    if (t.cargo.length) { if (this.head(M.spots.yard[0], M.spots.yard[1]) < 0.5) this.rest(); return; }
    // Buying means driving to the right spot, like anyone else.
    var k = this.shop();
    var far = k && this.campOf(k);
    if (far && w.price(k) <= w.money) {
      var n = M.nearest(far.x, far.y);
      if (w.home.from(n.e, n.s).d * st.use < st.tank - 8) {
        if (t.gas < st.tank - 0.5 && (this.head(M.spots.pump[0], M.spots.pump[1]) > 1 || t.filling)) return;
        this.goal = { x: far.x, y: far.y, shop: far.id, go: true }; return;
      }
      k = w.price('tank') ? 'tank' : null;
    }
    if (k && w.price(k) <= w.money && !this.campOf(k)) {
      var s = M.spots[S.UP[k].spot];
      if (this.head(s[0], s[1]) < 1.2) { if (w.act(this.id, 'buy', k)) this.log.push([w.time, k, w.up[k]]); }
      return;
    }
    // With work waiting at a machine and money short, do it by hand for a while.
    if (!o.lazy && !(this.shift > 40)) {
      var logs = w.raw.filter(function (n, i) { return i % 2 === 0; }), rocks = w.raw.filter(function (n, i) { return i % 2; }), jobs = [['splitter', S.sum(logs), st.splitter], ['crusher', S.sum(rocks), st.crusher], ['stand', S.sum(w.ready), st.stand]].filter(function (j) { return j[1] / j[2] > 45; });
      if (jobs.length) { if (this.head(M.spots[jobs[0][0]][0], M.spots[jobs[0][0]][1]) < 1) { this.rest(); this.shift = (this.shift || 0) + 0.2; } return; }
    }
    var want = o.careless && w.cleared > 3 ? st.tank * (0.3 + 0.7 * this.roll()) : st.tank;
    if (t.gas < want - 0.5) { if (this.head(M.spots.pump[0], M.spots.pump[1]) > 1 || t.filling) return; }
    this.goal = this.choose(); 
    if (!this.goal) { this.head(M.spots[(this.waits = (this.waits || 0) + 1) % 600 < 300 ? 'stand' : 'splitter'][0], 0.8); this.idle = (this.idle || 0) + 1; return; }
    this.goal.go = true; this.shift = 0; return;
  }
  if (!g) {
    // Out on the trail with nothing in mind: more, or home?
    if (t.cargo.length >= st.bed) { this.goal = { home: true }; return; }
    var next = this.choose();
    if (next) { var n = M.nearest(t.x, t.y), m = M.nearest(next.x, next.y), far = w.field(m.e, m.s).from(n.e, n.s).d; if (o.careless || (far + next.d) * st.use * 1.07 < t.gas - 5 && (far < 45 || !t.cargo.length)) { this.goal = next; return; } }
    this.goal = { home: true }; return;
  }
  var here = !camp && w.found[w.atCamp(t)]; if (here && t.gas < Math.min(st.tank, st.free) - 0.5 && g.home) { this.rest(); return; }
  if (g.home) { if (!camp && t.cargo.length < st.bed && w.loose(t)) { this.rest(); return; } this.head(M.spots.yard[0], M.spots.yard[1]); if (camp) this.goal = null; return; }
  if (!camp) g.go = false;
  // At a campground: open it, or buy what was come for.
  if (g.photo >= 0 && w.atCamp(t) === M.photos[g.photo].id) w.act(this.id, 'unlock', M.photos[g.photo].id);
  if (g.level && w.atCamp(t) === g.level) w.act(this.id, 'unlock', g.level);
  if (g.shop) {
    if (w.atCamp(t) === g.shop) { var self = this; S.ORDER.forEach(function (k) { if (w.campFor(k) === g.shop && !(self.o.skip || []).includes(k) && w.act(self.id, 'buy', k)) self.log.push([w.time, k, w.up[k]]); }); this.goal = { home: true, from: g.shop }; return; }
    this.head(g.x, g.y); return;
  }
  if (!o.careless && !camp && t.gas < w.toHome(t.x, t.y) * 1.07 + 4 || t.cargo.length >= st.bed) { this.goal = { home: true }; return; }
  if (g.pile && !w.pile(g.pile) || g.photo >= 0 && w.photos[g.photo] || g.level && w.found[g.level] > g.was || g.i >= 0 && !w.left[g.i]) {
    // Let the last pieces come aboard before moving on.
    if (w.piles.some(function (p) { return !p.land && Math.hypot(p.x - t.x, p.y - t.y) < 2.4; }) && t.cargo.length < st.bed) { this.rest(); return; }
    this.goal = null; return;
  }
  if (this.head(g.x, g.y) < 0.3) this.rest();
};
module.exports = Bot;
