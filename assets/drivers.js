// Racing online, for any game where everyone drives at once. Load it after together.js, which gets people into the same game.
// Each device drives its own truck, so steering never lags. It tells the host where that truck is about 12 times a second. The host
// decides everything that's shared, drives for whoever is away, and tells everyone about every truck, just as often.
// No message matters by itself: each one says everything, so a lost one is put right by the next.
//
//   var line = CONVOY_DRIVERS({
//     room: room,                  // from CONVOY_ROOM
//     step: 1 / 60,                // seconds in one step of your rules
//     shape: { s: [0, 9000], x: [-60, 60], steer: [-1, 1], push: true },   // what to send about a truck: a number and its limits, or true for a yes or no
//     trucks: function () {},      // the trucks being raced, always the same ones in the same order
//     time: function (t) {},       // answers the race's clock, and sets it if given a time
//     where: ['s', 'x', 'y'],      // which of `shape` say where a truck is drawn, so corrections are eased in
//     jump: 20,                    // further off than this in the first of those, a truck is put right at once
//     ahead: function (truck, steps) {},   // drive a truck on by itself for a few steps. What arrives is a moment old
//     put: function (truck, state, n) {},  // optional: copy what arrived onto a truck. Without it, everything in `shape` is
//     hand: function (n, person, first) {},   // truck n is now driven by a person, or by the computer. first: the race is only just starting here
//     setup: function () {},       // the host: all a newcomer needs to start the same race. Plain data
//     begin: function (setup, o) {},   // a guest: start that race. o: { you: which truck, late: seconds into it, again: only a new part of the same game }. Answer false if it makes no sense
//     shared: function () {},      // the host: whatever else it decides, such as things knocked over
//     take: function (shared, age) {},  // a guest: here it is, `age` seconds old
//     report: function (n) {}, heard: function (n, report) {}   // optional: what a guest adds about itself, and the host hearing it
//   })
//
// Then: line.start(people) and line.part(n) for the host, line.message(n, m) from the room, line.wire(dt, slow) every frame, and line.stop() when
// you leave. line.stop(true) when the game is finished, so its last few messages don't open it again.
// Put `hold: true` in `shared` while the host's clock is stopped, so nobody's runs on without it.
//   line.pace(dt)        a guest's clock, run a little faster or slower to keep up with the host's
//   line.smooth(paint)   draws with the corrections spread out, so no truck jumps
//   line.hand(n, person) the host: from `took`, `left` and `away`
//   line.waiting()       the host: somebody is still getting ready for this part. Never for long
// Trucks get two marks for your rules. `far`: another device decides what happens to it, so don't wreck it or bring it home here.
// `quiet`: nothing has been heard from it for a while, so let the computer drive it on.
// Everything that arrives came from someone else's device. CONVOY_DRIVERS.num, int, pick and list check it, and so should your `begin`, `take` and `heard`.
window.CONVOY_DRIVERS = (function () {
  'use strict';
  var EVERY = 0.08, REST = 0.5; // seconds between messages while racing, and when nobody is
  var QUIET = 0.7;              // seconds without news before the computer drives a truck on
  var OLD = 0.5;                // the most seconds a truck is taken forward
  var READY = 8;                // the longest anyone waits for a slow device

  function num(v, a, b) { v = +v; return v >= a ? Math.min(v, b) : a; } // Also catches anything that isn't a number
  function int(v, a, b) { return Math.floor(num(v, a, b)); }
  function pick(list, i) { return list[int(i, 0, list.length - 1)]; }
  function list(v, most) { if (!Array.isArray(v)) throw new Error('not a list'); return v.slice(0, most); }

  function create(o) {
    var KEYS = Object.keys(o.shape), room = o.room, on = false, run = null, part = 0, you = 0, wait = 0, clock = 0;
    var people = [], turn = [], ready = [], last = [], stamps = [], off = [], partAt = 0, delay = 0, timed = false, host = null, mineTurn = -1, done = null;

    function now() { return performance.now() / 1000; }
    function pack(t) { return KEYS.map(function (k) { return o.shape[k] === true ? (t[k] ? 1 : 0) : Math.round((+t[k] || 0) * 1000) / 1000; }); }
    function unpack(a) { a = list(a, KEYS.length); if (a.length !== KEYS.length || !a.every(isFinite)) throw new Error('not a truck'); var t = {}; KEYS.forEach(function (k, i) { var r = o.shape[k]; t[k] = r === true ? !!a[i] : num(a[i], r[0], r[1]); }); return t; }
    // Puts a truck where it's said to be, `age` seconds on. What's on screen moves there gently.
    function put(n, state, age, atOnce) {
      var t = o.trucks()[n], was = o.where.map(function (k) { return t[k]; }), e = off[n] || (off[n] = o.where.map(function () { return 0; }));
      if (o.put) o.put(t, state, n); else KEYS.forEach(function (k) { t[k] = state[k]; });
      var steps = Math.round(num(age, 0, OLD) / o.step); if (steps) o.ahead(t, steps);
      var moved = o.where.map(function (k, i) { return was[i] - t[k]; }), far = atOnce || Math.abs(moved[0] + e[0]) > o.jump;
      off[n] = moved.map(function (d, i) { return far ? 0 : e[i] + d; });
      // Drawing goes part of the way from the last step to this one, so that moves too
      if (t.old) t.old = far ? null : t.old.map(function (v, i) { return i < moved.length ? v - moved[i] : v; });
    }
    function marks() { o.trucks().forEach(function (t, n) { t.far = room.hosting ? !!people[n] && n !== you : n !== you || mineTurn !== turn[n]; t.quiet = t.far && clock - (last[n] || 0) > QUIET; }); }
    function reset() { last = o.trucks().map(function () { return clock; }); off = []; partAt = clock; wait = 0; }

    var line = {
      on: function () { return on; }, you: function () { return you; }, person: function (n) { return !!people[n]; }, people: function () { return people.slice(); }, delay: function () { return delay; },
      stop: function (finished) { done = finished ? run : null; on = false; run = null; host = null; off = []; },

      // ---------- The host ----------

      // who: true for each truck with a person in it, the host's first. Call it once room.start() has been.
      start: function (who) { on = true; run = room.run; you = 0; people = who.slice(); turn = who.map(function () { return 0; }); part = -1; ready = []; stamps = []; },
      // A new part of the same game, such as the next stage. Everyone starts from where the host has put them.
      part: function (n) { part = n; turn = turn.map(function (t) { return t + 1; }); ready = []; reset(); marks(); },
      hand: function (n, person) { if (!on || !(n in people)) return; people[n] = !!person; turn[n]++; last[n] = clock; o.hand(n, people[n], false); marks(); wait = 0; },
      waiting: function () { return on && room.hosting && clock - partAt < READY && people.some(function (p, n) { return p && n && !ready[n]; }); },

      // ---------- Both ----------

      message: function (n, m) { if (n >= 0) fromGuest(n, m); else if (m.t === 'drivers') fromHost(m); },
      // Every frame, whether the race is on or not. slow: nobody is racing right now
      wire: function (dt, slow) {
        clock += dt; if (!on) return; marks();
        var k = Math.exp(-dt * 9); off.forEach(function (e) { if (e) for (var i = 0; i < e.length; i++) e[i] *= k; });
        if ((wait -= dt) > 0) return; wait = slow ? REST : EVERY;
        if (!room.hosting) { room.send({ t: 'driver', run: run, part: part, turn: mineTurn, at: o.time(), stamp: now(), me: pack(o.trucks()[you]), more: o.report ? o.report(you) : 0 }); return; }
        var all = { t: 'drivers', run: run, part: part, now: o.time(), all: o.trucks().map(pack), who: people.map(function (p) { return p ? 1 : 0; }), turn: turn, setup: o.setup(), shared: o.shared() };
        people.forEach(function (p, n) { var s = stamps[n]; if (!n) return; all.you = n; all.stamp = s ? s[0] : 0; all.held = s ? now() - s[1] : 0; room.tell(n, all); });
      },
      pace: function (dt) {
        if (!on || room.hosting || !host) return dt; var d = host.time + now() - host.at - o.time();
        return dt * (1 + (Math.abs(d) > 0.5 ? Math.sign(d) * 0.15 : d * 0.12));
      },
      smooth: function (paint) {
        if (!on) { paint(); return; }
        function add(k) { o.trucks().forEach(function (t, n) { var e = off[n]; if (e && t.far) o.where.forEach(function (w, i) { t[w] += e[i] * k; }); }); } var was = o.trucks().map(function (t) { return o.where.map(function (w) { return t[w]; }); });
        add(1); try { paint(); } finally { o.trucks().forEach(function (t, n) { o.where.forEach(function (w, i) { t[w] = was[n][i]; }); }); }
      }
    };

    function fromGuest(n, m) {
      if (m.t !== 'driver' || !on || m.run !== run || !people[n]) return;
      stamps[n] = [num(m.stamp, 0, 1e9), now()]; if (m.part !== part || m.turn !== turn[n]) return; // From before they were given this truck
      var state = unpack(m.me); ready[n] = true; last[n] = clock; o.trucks()[n].quiet = false;
      put(n, state, o.time() - num(m.at, -99, 1e5)); if (o.heard && m.more) o.heard(n, m.more);
    }
    function fromHost(m) {
      // Everything is read before anything is changed, so a bad message leaves the race as it was.
      var states = list(m.all, 12).map(unpack), who = list(m.who, 12), turns = list(m.turn, 12).map(function (v) { return int(v, 0, 1e9); }), me = int(m.you, 1, states.length - 1), at = num(m.now, -99, 1e5), fresh = m.run !== run || m.part !== part;
      if (!states.length || who.length !== states.length || turns.length !== states.length || !m.shared || typeof m.shared !== 'object') throw new Error('not a race');
      if (fresh) { // The first news of a race starts it, so there's no one message to miss
        if (!m.setup || typeof m.setup !== 'object') throw new Error('not a race');
        var again = m.run === run && on; if (!again && m.run === done) return;
        if (o.begin(m.setup, { you: me, late: Math.max(0, at), again: again }) === false) return;
        if (o.trucks().length !== states.length) throw new Error('wrong trucks');
        run = m.run; part = m.part; on = true; you = me; mineTurn = -1; if (!again) { timed = false; delay = 0; } room.run = m.run; room.playing(me); people = []; reset(); o.time(at);
      }
      if (!on || states.length !== o.trucks().length) return; you = me;
      if (m.stamp > 0) { var trip = num(now() - m.stamp - num(m.held, 0, 60), 0, 4) / 2; delay = timed ? delay + (trip - delay) * 0.2 : trip; timed = true; }
      host = { time: at + delay, at: now() }; if (m.shared.hold) host.time = at;
      // Before the start, and after being away, the clock is simply set. During a race that would change someone's time.
      if (at < 0 ? Math.abs(host.time - o.time()) > 0.12 : fresh || mineTurn !== turns[you] || host.time - o.time() > 3) o.time(host.time);
      who.forEach(function (p, n) { if (people[n] !== !!p) { people[n] = !!p; o.hand(n, !!p, fresh); } }); turn = turns;
      states.forEach(function (s, n) { last[n] = clock; o.trucks()[n].quiet = false; if (n !== you || mineTurn !== turn[n]) { var t = o.trucks()[n]; t.far = true; put(n, s, o.time() - at, fresh || n === you); } });
      if (people[you]) mineTurn = turn[you]; marks(); o.take(m.shared, num(o.time() - at, 0, OLD));
    }
    return line;
  }
  create.num = num; create.int = int; create.pick = pick; create.list = list;
  return create;
})();
