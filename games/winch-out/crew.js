// Playing together: who is in which truck, and how a run travels between devices. No drawing and no page here.
//
// The host runs the one real physics world, because a cable joins two trucks and two devices can't each own one end.
// Guests run the same physics ahead of it: they take the host's last state and replay their own pedals since then, so
// their truck answers at once. The others are assumed to keep doing what they were doing, which in a crawl they mostly are.
window.WINCH_CREW = (function () {
  'use strict';
  var SIM = window.WINCH_SIM, AHEAD = 40; // Never predicts more than two thirds of a second.
  var AWAY = 30; // seconds

  // ---------- Seats ----------

  // A seat is one person: the truck they are in and what their hands are doing.
  function seat(truck, more) { return Object.assign({ truck: truck, input: { gas: 0, reel: 0 } }, more); }
  function taken(seats, i) { return seats.some(function (o) { return o.truck === i; }); }
  // The first truck nobody is in, starting from the one asked for.
  function free(seats, from) { for (var n = 0; n < 3; n++) { var i = ((from || 0) + n) % 3; if (!taken(seats, i)) return i; } return -1; }
  // Someone who hasn't touched anything for a long while may have wandered off, and mustn't strand the others.
  function still(seats, dt) { seats.forEach(function (o) { o.still = o.input.gas || o.input.reel ? 0 : (o.still || 0) + dt; o.away = o.still >= AWAY; }); }
  function touch(o) { o.still = 0; o.away = false; }
  function owner(seats, i) { return seats.filter(function (o) { return o.truck === i; })[0]; }
  function open(seats, i) { var o = owner(seats, i); return !o || !!o.away; }
  // Moves someone to truck i, unless somebody else is in it. Taking it from someone who's away gives them yours.
  function claim(seats, who, i) {
    var me = seats[who], them = owner(seats, i);
    if (!me || !(i === 0 || i === 1 || i === 2) || them === me || !open(seats, i)) return false;
    if (them) { them.truck = me.truck; them.input = { gas: 0, reel: 0 }; }
    me.truck = i; me.input = { gas: 0, reel: 0 }; touch(me);
    return true;
  }

  // ---------- Sending a run ----------

  var PARTS = ['x', 'y', 'a', 'vx', 'vy', 'w'];
  function round(v) { return Math.round(v * 1e4) / 1e4; }
  function pack(s) {
    function body(b) { return PARTS.map(function (k) { return round(b[k]); }); }
    return [s.ticks, round(s.time), s.rewinds, s.over, s.rolled || 0,
      s.trucks.map(function (t) {
        return [body(t.body), body(t.wheels[0]), body(t.wheels[1]), [t.gas, t.brake, t.free ? 1 : 0, t.lay, t.home ? 1 : 0, t.hit, t.help, t.belly ? 1 : 0].map(round),
          t.ground.concat(t.slip, t.mud, t.sag, t.load).map(round)];
      }),
      s.cables.map(function (c) { return c && [c.from, c.end, c.tree, c.truck, c.other || 0].concat([c.length, c.len, c.pull, c.strain, c.stall].map(round)); })];
  }
  function fine(a, n) { return Array.isArray(a) && a.length === n && a.every(function (v) { return typeof v === 'number' && isFinite(v); }); }
  function index(v, n) { return v === Math.floor(v) && v >= 0 && v < n; }
  // Puts a packed run into s, changing its trucks where they are. Anything that doesn't add up is refused whole.
  function unpack(s, d) {
    if (!Array.isArray(d) || !fine(d.slice(0, 3), 3) || !fine([d[4]], 1) || ['', 'rolled', 'won'].indexOf(d[3]) < 0) return false;
    var trucks = d[5], cables = d[6];
    if (!Array.isArray(trucks) || trucks.length !== 3 || !Array.isArray(cables) || cables.length !== 3) return false;
    if (!trucks.every(function (t) { return Array.isArray(t) && fine(t[0], 6) && fine(t[1], 6) && fine(t[2], 6) && fine(t[3], 8) && fine(t[4], 10); })) return false;
    if (!cables.every(function (c, i) { return c === null || fine(c, 10) && c[0] === i && index(c[1], 2) && (index(c[2], s.trees.length) || c[2] === -1 && index(c[3], 3) && c[3] !== i && index(c[4], 2)); })) return false;
    s.ticks = d[0]; s.time = d[1]; s.rewinds = d[2]; s.over = d[3]; s.rolled = index(d[4], 3) ? d[4] : 0;
    trucks.forEach(function (from, i) {
      var t = s.trucks[i], T = SIM.TRUCKS[i];
      [t.body, t.wheels[0], t.wheels[1]].forEach(function (b, n) { PARTS.forEach(function (k, j) { b[k] = from[n][j]; }); });
      var f = from[3]; t.gas = f[0]; t.brake = f[1]; t.free = !!f[2]; t.lay = f[3]; t.home = !!f[4]; t.hit = f[5]; t.help = f[6]; t.belly = !!f[7];
      ['ground', 'slip', 'mud', 'sag', 'load'].forEach(function (k, n) { t[k] = [from[4][n * 2], from[4][n * 2 + 1]]; });
      t.pts = T.shape.map(function (p) { return SIM.place(t, p); });
    });
    s.cables = cables.map(function (c) { return c && { from: c[0], end: c[1], tree: c[2], truck: c[3], other: c[4], length: c[5], len: c[6], pull: c[7], strain: c[8], stall: c[9] }; });
    return true;
  }

  // ---------- Running ahead of the host ----------

  // Remembers this device's pedals by frame number.
  function Ahead() { this.frame = 0; this.log = []; }
  Ahead.prototype.note = function (input) {
    this.frame++;
    this.log.push({ f: this.frame, gas: input.gas, reel: input.reel });
    if (this.log.length > AHEAD) this.log.shift();
  };
  // `me` is this device's seat in s.team, and `from` the last of its frames the host had used when it packed the run.
  Ahead.prototype.replay = function (s, me, from) {
    var mine = s.team[me], now = mine && mine.input, events = s.events.length;
    if (!mine) return 0;
    var list = this.log.filter(function (o) { return o.f > from; });
    list.forEach(function (o) { mine.input = { gas: o.gas, reel: o.reel }; s.step(); });
    mine.input = now;
    s.events.length = events; // Only the host says what happened.
    return list.length;
  };

  return { seat: seat, taken: taken, free: free, open: open, owner: owner, still: still, touch: touch, claim: claim, AWAY: AWAY, pack: pack, unpack: unpack, Ahead: Ahead, AHEAD: AHEAD };
})();
