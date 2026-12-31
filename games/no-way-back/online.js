// No Way Back online. Every device runs the whole race, and only what people press is sent (assets/rewind.js). The clock
// that puts the presses in order is our server's. If it can't be reached, the host's browser keeps the time instead, over
// the same connection the lobby uses. The host only says which race is on and who has which truck.
//
//   var line = HOT_ONLINE({
//     room: room,                        // from CONVOY_ROOM
//     sim: function () {},               // the race being run
//     setup: function () {},             // the host: all a newcomer needs to build the same race, as plain data
//     begin: function (setup, o) {},     // a guest: build it. o: { you, late, again, from }. Answer false if it makes no sense
//     press: function () {},             // what this player is pressing, as HOT_CREW.press makes it
//     ran: function () {},               // after a step of the rules that hadn't been run before
//     events: function () {},            // there's something new in sim.events
//     over: function () {},              // the race is over, for certain
//     hand: function (n, person, first) {}  // truck n is now driven by a person, or by the computer
//   })
window.HOT_ONLINE = function (o) {
  'use strict';
  var CREW = window.HOT_CREW, num = CREW.num, int = CREW.int, TICK = CREW.TICK;
  var EVERY = 0.5, READY = 8, GIVE_UP = 4, DOWN = 120; // seconds between the host's word on the race, waiting for slow devices, for the server at the start, and for it to come back
  var on = false, run = null, you = 0, done = null, part = -1, name = '', keys = [], key = '', people = [], where = 'host';
  var net = null, socket = null, fast = null, clock = null, waited = 0, since = 0, lost = 0, down = 0, reached = 0, still = 0, say = 0, off = [], shown = {}, ran = 0, ticked = 0, start = null, final = null, from = null, hands = [], hidden = false, seen = 0, why = '';
  var queue = [], room = o.room;

  function random() { return Math.random().toString(36).slice(2, 10); }
  function server() { var S = window.CONVOY_SERVER; return S && S.clock ? S.clock(room.code) : ''; }
  function look() { return o.sim().trucks.map(function (t) { return [t.s, t.x, t.y]; }); }
  function need() { return Math.max(1, people.filter(Boolean).length); }

  // ---------- The line to the clock ----------

  function hangUp() { var s = socket; socket = null; if (fast) { fast.close(); fast = null; } if (s) { s.onopen = s.onmessage = s.onclose = s.onerror = null; try { s.close(); } catch (e) {} } }
  function send(m) {
    if (where === 'server') { if (socket && socket.readyState === 1) socket.send(JSON.stringify(m)); if (fast && m.i !== undefined) fast.send(m); return; }
    if (room.hosting) { if (clock) queue.push(function () { clock.message(0, m); }); } else room.send({ t: 'press', run: run, part: part, name: name, m: m });
  }
  function hear(m) { if (net) net.message(m); }

  // The server is gone for good, or has forgotten the race: the host starts this stage again, keeping the time itself
  function over(because) { why = because; lost = 0; if (room.hosting) { CREW.load(o.sim(), start); open('host'); } else hangUp(); }

  function dial() {
    var url = server(); hangUp(); waited = 0; if (!url) return;
    var s = socket = new WebSocket(url + '?room=' + name + '&seats=5&need=' + need() + '&seat=' + you + '&key=' + key), mine = net;
    s.onmessage = function (e) {
      if (socket !== s || mine !== net) return; var m; try { m = JSON.parse(e.data); } catch (x) { return; }
      if (m.s) { if (fast) fast.answer(m.s); return; }
      if (m.w && m.w.n < net.closed()) { over('forgotten'); return; } // Not the race we were in
      down = lost = 0; hear(m); if (m.w && hidden) net.away(true);
    };
    // The second way, once the first is up
    s.onopen = function () { var S = window.CONVOY_SERVER; if (S.channel) S.channel().then(function (ways) { if (socket === s) fast = window.CONVOY_REWIND.channel(s, ways, function (t) { if (socket === s && mine === net) hear(t); }); }); };
    s.onclose = s.onerror = function () { if (socket !== s) return; hangUp(); lost = 1; };
  }

  // The race from its first tick. Called again when a line is picked up, which brings everything said so far
  function fresh() {
    var sim = o.sim(); CREW.load(sim, start); sim.events.length = 0; off = []; shown = {}; ran = 0; final = null; since = 0;
    hands = sim.trucks.map(function (t) { return t.driver >= 0; });
    var mine = net = window.CONVOY_REWIND({
      seats: 5, me: you, rate: 60 / TICK,
      step: function (inputs, tick) { if (net === mine || !net) step(inputs, tick); },
      save: function () { return CREW.save(o.sim()); }, load: function (v) { CREW.load(o.sim(), v); },
      input: function () { return o.press(); }, send: send, hash: CREW.hash, look: look,
      corrected: function (before, after) { before.forEach(function (b, n) { var e = off[n] || (off[n] = [0, 0, 0]), a = after[n], i, far = Math.abs(b[0] - a[0] + e[0]) > 20; for (i = 0; i < 3; i++) e[i] = far ? 0 : e[i] + b[i] - a[i]; }); },
      // Somebody's copy has gone wrong, and the host's puts it right
      apart: function () { var k = net.closed(); if (room.hosting && net.saved(k)) room.send({ t: 'fix', run: run, part: part, name: name, k: k, state: net.saved(k), held: net.held() }); }
    });
  }
  // A tick can be run more than once, so what it says is only passed on the first time
  function step(inputs, tick) {
    var sim = o.sim(), first = tick >= ran, old = net && net.old(tick);
    CREW.tick(sim, inputs, function () { if (first) o.ran(old); }); if (first) ran = tick + 1;
    var news = sim.events.filter(function (e) {
      if (e.type === 'over') return false; // Only the clock's word on that
      var k = [e.type, e.truck, e.fall, e.trap, e.thing, e.why, e.type === 'count' ? e.n : ''].join(), was = shown[k]; shown[k] = tick; return was === undefined || Math.abs(tick - was) > 40;
    });
    sim.events = old ? [] : news; if (sim.events.length) o.events();
  }
  function attach() { start = CREW.save(o.sim()); lost = 0; fresh(); if (where === 'server') dial(); else { hangUp(); if (!room.hosting) send({ join: 1 }); } }

  // ---------- The host ----------

  function clocked() {
    var mine = clock = window.CONVOY_REWIND.clock({ seats: 5, rate: 60 / TICK, send: function (n, m) { if (mine !== clock) return; if (!n) { var text = JSON.stringify(m); queue.push(function () { hear(JSON.parse(text)); }); } else room.tell(n, { t: 'tick', run: run, part: part, name: name, m: m }); } });
    queue = []; clock.join(0);
  }
  function announce(n) {
    if (!on || !n || !people[n]) return;
    room.tell(n, { t: 'race', run: run, part: part, name: name, key: keys[n], you: n, where: where, need: need(), at: net ? net.closed() : 0, setup: o.setup(), from: from });
  }
  function tellAll() { say = 0; people.forEach(function (_, n) { announce(n); }); }
  function open(at) {
    name = (room.code || 'X') + '-' + run + '-' + part + '-' + random(); where = at; clock = null; key = keys[0];
    if (at === 'host') clocked(); attach(); tellAll();
  }

  var line = {
    on: function () { return on; }, you: function () { return you; }, people: function () { return people.slice(); },
    person: function (n) { return net && net.closed() ? o.sim().trucks[n].driver >= 0 : !!people[n]; },
    // At the start line until everyone is there
    waiting: function () { return on && !!net && !net.closed(); },
    // What to tell the player when no steps have come for a moment, or nothing
    stalled: function () { return on && reached && !final && still > 1.2 ? 'Waiting for the ' + (where === 'server' ? 'server' : 'host') : ''; },
    // How far through the next tick we are, for drawing
    between: function () { return net ? net.part() : 0; },
    stats: function () { return net && { closed: net.closed(), tick: net.tick(), rewinds: net.rewinds, apart: net.apart, where: where, why: why, trip: net.trip() }; },
    // Where the trucks were when the race ended, the same on every device, for the road that leads on
    from: function () { return from; },
    stop: function (finished) { done = finished ? run : null; on = false; run = null; net = null; clock = null; part = -1; name = ''; off = []; from = null; hangUp(); },

    // who: true for each truck with a person in it, the host's first
    start: function (who) { on = true; run = room.run; you = 0; people = who.slice(); keys = people.map(random); while (keys.length < 5) keys.push(random()); from = null; },
    // A new part of the same game, such as the next stage. The race for it has just been built
    next: function (n) { part = n; open(server() ? 'server' : 'host'); },
    // Keeps what the next part starts from: call before building it
    ended: function () { from = room.hosting ? final && final.t : from; return from; },
    hand: function (n, person) { if (!on || n < 0 || n > 4) return; people[n] = !!person; if (!person && clock) clock.leave(n); if (person) announce(n); },
    away: function (is) { hidden = is; if (on && net) net.away(is); },

    message: function (n, m) {
      if (n >= 0) { // From a guest
        if (!on || !people[n] || m.run !== run) return;
        if (m.t === 'noclock') { if (where === 'server' && net && net.closed() < 90 && m.name === name) { why = 'noclock'; CREW.load(o.sim(), start); open('host'); } return; }
        if (m.t !== 'press' || m.name !== name || !clock || !m.m || typeof m.m !== 'object') return;
        if (m.m.join) clock.join(n); else clock.message(n, m.m);
        return;
      }
      if (m.t === 'tick') { if (on && m.name === name && m.m) hear(m.m); return; }
      if (m.t === 'fix') { if (on && net && m.name === name && m.state) net.fix(int(m.k, 0, 1e7), m.state, CREW.held(m.held)); return; }
      if (m.t !== 'race' || typeof m.name !== 'string' || !/^[A-Za-z0-9-]{1,64}$/.test(m.name) || !/^[a-z0-9]{1,16}$/.test(m.key)) return;
      if (on && m.run === run && m.name === name) {
        if (room.on !== 'joining' && room.on !== 'lobby') return;
        on = false; net = null; // Back after losing the host: build the race again, as after a reload
      }
      var again = on && m.run === run; if (!again && m.run === done) return;
      var seat = int(m.you, 1, 4), at = int(m.at, 0, 1e7), there = m.where === 'server' ? 'server' : 'host';
      if (there === 'server' && !server()) return;
      var p = int(m.part, 0, 99), count = int(m.need, 1, 5);
      // The same part on another clock: the race is already built
      if (again && p === part) { name = m.name; where = there; CREW.load(o.sim(), start); attach(); return; }
      var held = [on, net, from]; from = Array.isArray(m.from) ? CREW.ended(m.from) : null; on = false; net = null;
      // Nonsense leaves the race that's on alone
      if (o.begin(m.setup, { you: seat, late: at > 90, again: again, from: from }) === false) { on = held[0]; net = held[1]; from = held[2]; return; }
      run = m.run; part = p; name = m.name; key = m.key; you = seat; where = there; people = [0, 1, 2, 3, 4].map(function (i) { return i < count; }); on = true; room.run = m.run; room.playing(seat); attach();
    },
    // Every frame of a race
    frame: function (dt) {
      if (!on || !net) return;
      net.frame(dt);
      var sim = o.sim(); sim.trucks.forEach(function (t, n) { var is = t.driver >= 0; if (is !== hands[n]) { hands[n] = is; o.hand(n, is, net.old(net.closed())); } });
      var k = net.closed(), was = net.saved(k); still = k === reached ? still + dt : 0; reached = k;
      if (!final && k && was && was.w[1]) { final = was; o.over(); }
    },
    // Every frame, whether the race is on or not
    wire: function (dt) {
      if (!on) return;
      var fade = Math.exp(-dt * 9); off.forEach(function (e) { if (e) for (var i = 0; i < e.length; i++) e[i] *= fade; });
      if (room.hosting) {
        if ((say += dt) > EVERY) tellAll();
        if (clock) {
          since += dt; if (!clock.started() && (clock.here() >= need() || since > READY)) clock.start();
          queue.splice(0).forEach(function (f) { f(); }); clock.frame(Math.min(dt, 0.5)); queue.splice(0).forEach(function (f) { f(); });
        }
      }
      if (where !== 'server' || !net) { if (!room.hosting && net && !net.tick() && !net.closed() && (waited += dt) > 2) { waited = 0; send({ join: 1 }); } return; }
      // A restart takes the server away for a few seconds. The race waits, and picks up where it was
      var now = Date.now(), real = Math.min(2, (now - seen) / 1000); seen = now; // By the clock on the wall, however often we're called
      if (lost) { down += real; if (net.closed() && down > DOWN) { down = 0; over('down'); return; } if ((lost += dt) > 2 && (!socket || lost > 11)) { dial(); lost = 1; } } // A browser can take seconds over a new line after many failures, so one that's on its way is left to it
      if (!net.closed() && (waited += dt) > GIVE_UP) { waited = 0; if (room.hosting) { why = 'nostart'; CREW.load(o.sim(), start); open('host'); } else room.send({ t: 'noclock', run: run, part: part, name: name }); }
    },
    // Draws with what was put right spread out, so no truck jumps
    smooth: function (paint) {
      if (!on) { paint(); return; }
      var T = o.sim().trucks, was = look();
      T.forEach(function (t, n) { var e = off[n]; if (e) { t.s += e[0]; t.x += e[1]; t.y += e[2]; } });
      try { paint(); } finally { T.forEach(function (t, n) { t.s = was[n][0]; t.x = was[n][1]; t.y = was[n][2]; }); }
    }
  };
  return line;
};
