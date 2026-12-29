// Online play where only what people press is sent. Every device runs the whole game. A clock (our server, or one player's
// browser when the server is down) closes a tick about 30 times a second and sends everyone the same inputs, in the same order.
// It never waits, and it knows nothing about the game. Your own controls act at once. Others are guessed to be doing what they
// were doing, and a wrong guess winds the game back to the last tick the clock closed and runs it again.
//
// The rules have to give the same result on every device, to the last digit: no chance, no real time, and no Math.sin.
//
//   var net = CONVOY_REWIND({
//     seats: 5, me: 0, rate: 30,
//     step: function (inputs, tick) {},  // run one tick. inputs: one whole number a seat, or null if nobody is in it
//     save: function () {}, load: function (saved) {},   // everything a tick can change, as plain data
//     input: function () {},             // what this player is pressing now, as a whole number
//     send: function (message) {},       // to the clock
//     hash: function (saved) {},         // optional: a number that differs when two saved games do
//     look: function () {}, corrected: function (before, after) {},  // optional: where things are, and that winding back moved them
//     apart: function (tick) {}          // optional: somebody's game differs
//   });
//   net.message(m)      what the clock sent
//   net.frame(seconds)  every frame. Runs as many ticks as are due, and says how many it had to run again
//
// CONVOY_REWIND.clock() is that clock, for a browser and for tests. convoy-scores has the same one in Go: keep them in step.
(function (root) {
  'use strict';
  var AHEAD = 45;    // the most ticks run past the last one the clock closed. Further than that and the game waits
  var MARGIN = 1.5;  // ticks to spare, so an input that's a little slow still arrives in time
  var CHECK = 60;    // ticks between comparing notes
  var CATCH = 400;   // the most ticks run in one frame when catching up
  var QUIET = 1.5;   // seconds without a word before the clock says nobody is at a seat
  var GAP = 0.3;     // seconds with a tick missing before it's asked for again
  var AGAIN = 90;    // the most ticks sent again at once

  function create(o) {
    var rate = o.rate || 30, closed = 0, present = 0, saved = [], used = [], mine = [], last = [], inbox = [], logged = {}, sent = null, wrong = -1, owed = 0;
    var seen = 0, seenAt = 0, trip = 0.1, clock = 0, pinged = -9, going = false, history = 0, gap = 0, gone = 0;
    var net = { rewinds: 0, again: 0, apart: 0, worst: 0 };
    for (var i = 0; i < o.seats; i++) last[i] = null;
    saved[0] = o.save();

    function same(a, b) { for (var i = 0; i < o.seats; i++) if (a[i] !== b[i]) return false; return true; }
    // What tick k is run with: what's known, and otherwise everyone carrying on as before
    function guess(k) { var g = last.slice(); if (g[o.me] !== null && mine[k] !== undefined) g[o.me] = mine[k]; return g; }
    function run(k, inputs) { used[k] = inputs; o.step(inputs, k); saved[k + 1] = o.save(); }

    // The closed ticks that have arrived, in order. Ones that came early wait for those before them. A guess that was right
    // costs nothing
    function take() {
      inbox.sort(function (a, b) { return a.n - b.n; });
      while (inbox.length && inbox[0].n <= closed) {
        var m = inbox.shift(), k = closed; if (m.n !== k) continue;
        (m.g || []).forEach(function (s) { last[s] = null; }); (m.j || []).forEach(function (s) { if (last[s] === null) last[s] = 0; if (s === o.me) sent = null; }); // Back, so say again what's held
        (m.c || []).forEach(function (c) { last[c[0]] = c[1]; });
        var real = last.slice(); logged[k] = real;
        if (k >= present) { if (wrong >= 0) redo(); run(k, real); present = k + 1; }
        else if (wrong < 0 && !same(used[k], real)) wrong = k;
        closed = k + 1;
        if (wrong < 0) { drop(k); check(closed); }
      }
    }
    // A few seconds of closed ticks are kept, in case someone's game has to be put right
    function drop(k) { delete saved[k]; delete used[k]; delete mine[k]; delete logged[k - rate * 5]; }
    // From the first tick that was guessed wrong, up to where we were
    function redo() {
      if (wrong < 0) return 0; var k = wrong, n = present - k, before = o.look && o.look(); wrong = -1; o.load(saved[k]); net.rewinds++; net.again += n; net.worst = Math.max(net.worst, n);
      for (; k < present; k++) { run(k, logged[k] || guess(k)); if (k < closed) { drop(k); check(k + 1); } }
      if (before) o.corrected(before, o.look());
      return n;
    }
    function check(k) { if (o.hash && k % CHECK === 0 && saved[k]) o.send({ h: [k, o.hash(saved[k])] }); }

    net.message = function (m) {
      if (m.w) { going = going || m.w.n > 0; sent = null; (m.w.log || []).forEach(function (t) { inbox.push(t); }); seen = history = m.w.n; seenAt = clock; return; } // Joining, maybe late
      if (m.p !== undefined) { trip += (Math.max(0, clock - m.p) - trip) * 0.3; return; }
      if (m.d !== undefined) { net.apart++; if (o.apart) o.apart(m.d); return; }
      if (m.n !== undefined) { going = true; inbox.push(m); var at = m.n + 1; if (at >= seen + (clock - seenAt) * rate - 0.5 || clock - seenAt > 1) { seen = at; seenAt = clock; } }
    };
    net.frame = function (dt) {
      clock += dt;
      // Twice a second, say what's held again, in case it was lost the first time
      if (clock - pinged > 0.5) { pinged = clock; o.send({ p: clock, a: gone }); if (sent !== null) o.send({ i: sent, t: present }); }
      var was = net.again; take(); redo();
      gap = inbox.length ? gap + dt : 0; if (gap > GAP) { gap = 0; o.send({ r: closed }); } // One got lost on the way
      if (!going) return 0;
      // Run a little ahead of the clock, by as long as an input takes to get there and news takes to come back
      var want = seen + (clock - seenAt + trip) * rate + MARGIN, behind = want - present - owed, n;
      if (behind > AHEAD) owed = Math.min(behind, CATCH); else owed += dt * rate * (1 + Math.max(-0.15, Math.min(0.15, behind * 0.05)));
      for (n = 0; owed >= 1 && n < CATCH; n++) {
        if (present - closed >= AHEAD) { owed = 0; break; }
        owed -= 1; var v = o.input(); mine[present] = v; if (v !== sent) { sent = v; o.send({ i: v, t: present }); }
        run(present, guess(present)); present++;
      }
      return net.again - was;
    };
    // Somebody else's copy of the game as it was before tick k, and what everyone held then. Ours takes it and catches up
    net.fix = function (k, state, held) {
      if (k > closed || k < closed - rate * 4) return false; var upTo = closed, i;
      for (i = k; i < upTo; i++) if (!logged[i]) return false;
      o.load(state); saved = []; used = []; wrong = -1; saved[k] = state; last = held.slice();
      for (i = k; i < upTo; i++) { run(i, logged[i]); last = logged[i].slice(); delete saved[i]; }
      for (i = upTo; i < present; i++) run(i, guess(i));
      return true;
    };
    net.held = function () { return last.slice(); };
    net.away = function (is) { gone = is ? 1 : 0; o.send({ a: gone }); };
    // How far through the next tick we are, for drawing between the two
    net.part = function () { return Math.max(0, Math.min(1, owed)); };
    // Whether what's being run happened before we arrived
    net.old = function (k) { return k < history; };
    net.tick = function () { return present; };
    net.closed = function () { return closed; };
    net.trip = function () { return trip; };
    // The game as it was at tick k, for tests. Only the last closed tick and later are kept
    net.saved = function (k) { return saved[k]; };
    return net;
  }

  // The clock. o: { seats, rate, send: function (seat, message) {} }. Messages from a seat come in by `message`, and `join`
  // and `leave` say who is there. It closes ticks as `frame(seconds)` is called, once `start()` has been
  create.clock = function (o) {
    var rate = o.rate || 30, n = 0, owed = 0, on = false, log = [], here = [], latest = [], hidden = [], driving = [], heard = [], time = 0, came = [], went = [], queue = [], hashes = {};
    function everyone(m) { for (var i = 0; i < o.seats; i++) if (here[i]) o.send(i, m); }
    function close() {
      var m = { n: n }, c = {}, keep = [];
      queue.forEach(function (q) { if (q.t <= n) c[q.seat] = q.i; else keep.push(q); }); queue = keep;
      var list = Object.keys(c).map(function (s) { return [+s, c[s]]; });
      if (list.length) m.c = list; if (came.length) m.j = came; if (went.length) m.g = went; came = []; went = [];
      log.push(m); n++; everyone(m);
    }
    // Whether somebody has their hands on seat s: there, looking, and heard from lately
    function settle(s) {
      var is = !!here[s] && !hidden[s] && time - heard[s] < QUIET; if (is === !!driving[s]) return; driving[s] = is;
      if (is) { came.push(s); return; }
      queue = queue.filter(function (q) { return q.seat !== s; }); var at = came.indexOf(s); if (at >= 0) came.splice(at, 1); went.push(s);
    }
    return {
      start: function () { on = true; for (var s = 0; s < o.seats; s++) heard[s] = time; },
      started: function () { return on; },
      tick: function () { return n; },
      here: function () { return here.filter(Boolean).length; },
      // A seat taken again, after a reload or by someone new, hears the whole game so far
      join: function (seat) { if (seat < 0 || seat >= o.seats) return; if (driving[seat]) { driving[seat] = false; went.push(seat); } here[seat] = true; latest[seat] = 0; hidden[seat] = false; heard[seat] = time; o.send(seat, { w: { n: n, log: log.slice() } }); settle(seat); },
      leave: function (seat) { here[seat] = false; settle(seat); },
      message: function (seat, m) {
        if (!here[seat] || !m) return;
        heard[seat] = time; if (m.a !== undefined) hidden[seat] = !!m.a; settle(seat);
        if (m.p !== undefined) o.send(seat, { p: m.p });
        else if (m.r !== undefined) { for (var j = Math.max(0, m.r | 0), end = Math.min(n, j + AGAIN); j < end; j++) o.send(seat, log[j]); }
        // Late ones count from the next tick. One older than the last is a copy that took the long way
        else if (m.i !== undefined && !hidden[seat] && (m.t | 0) >= latest[seat] && queue.length < 600) { latest[seat] = m.t | 0; queue.push({ seat: seat, i: m.i | 0, t: Math.min(m.t | 0, n + AHEAD) }); }
        else if (m.h) { var k = m.h[0] | 0, first = hashes[k]; if (first === undefined) hashes[k] = m.h[1]; else if (first !== m.h[1]) everyone({ d: k }); delete hashes[k - CHECK * 20]; }
      },
      frame: function (dt) { if (!on) return; time += dt; for (var s = 0; s < o.seats; s++) if (here[s]) settle(s); owed = Math.min(owed + dt * rate, rate * 2); while (owed >= 1) { owed -= 1; close(); } }
    };
  };

  // A second way from our server's clock, one that may lose messages but never holds later ones back behind a lost one.
  // It goes through our relay, so nobody's address is shown. The socket carries everything too: whichever is first counts,
  // and if this never opens nothing changes. servers: the relay's way in, as /ice gives it. hear: gets each closed tick.
  //   channel.answer(sdp)  what the clock said back ({ s: sdp })     channel.send(message)     channel.close()
  create.channel = function (socket, servers, hear) {
    var RTC = root.RTCPeerConnection, pc = null, dc = null;
    // Only the UDP way in: through TCP it would wait for lost packets just as the socket does
    var turn = (servers || []).filter(function (s) { return s.username; }).map(function (s) { return { urls: [].concat(s.urls).filter(function (u) { return /transport=udp/.test(u); }), username: s.username, credential: s.credential }; }).filter(function (s) { return s.urls.length; });
    function shut() { if (pc) try { pc.close(); } catch (e) {} pc = dc = null; }
    function offer() { if (!pc || pc.sent || !/a=candidate:/.test(pc.localDescription.sdp) || socket.readyState !== 1) return; pc.sent = true; socket.send(JSON.stringify({ o: pc.localDescription.sdp })); }
    if (RTC && turn.length) try {
      pc = new RTC({ iceServers: turn, iceTransportPolicy: 'relay' });
      dc = pc.createDataChannel('tick', { ordered: false, maxRetransmits: 0 });
      dc.onmessage = function (e) { var list; try { list = JSON.parse(e.data); } catch (x) { return; } if (Array.isArray(list)) list.forEach(function (t) { if (t && typeof t.n === 'number') hear(t); }); };
      pc.onicegatheringstatechange = function () { if (pc && pc.iceGatheringState === 'complete') offer(); };
      setTimeout(offer, 1500); // One way in is enough, without waiting for the rest
      pc.createOffer().then(function (d) { return pc.setLocalDescription(d); }).catch(shut);
    } catch (e) { shut(); }
    return {
      answer: function (sdp) { if (pc && typeof sdp === 'string') pc.setRemoteDescription({ type: 'answer', sdp: sdp }).catch(shut); },
      open: function () { return !!dc && dc.readyState === 'open'; },
      send: function (m) { if (this.open()) try { dc.send(JSON.stringify(m)); } catch (e) {} },
      close: shut
    };
  };

  root.CONVOY_REWIND = create;
})(typeof window !== 'undefined' ? window : this);
