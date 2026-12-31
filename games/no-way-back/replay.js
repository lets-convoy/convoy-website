// Replays: what happened in a race, small enough to share. The recording is of what each truck did, not which keys were pressed,
// so it looks the same in every browser and still plays after the rules change. README.md has the format.
//   HOT_REPLAY.recorder(about) -> { leg(n, sim), step(), empty(), data() }
//   HOT_REPLAY.pack(data) -> promise of text, HOT_REPLAY.unpack(text) -> promise of data, checked, or an error with `why`: 'bad', 'new' or 'old'
//   HOT_REPLAY.tape(leg, { road, stage, kinds, paints, who }) -> something draw.js can draw at any moment: at(time), happened(from, to)
window.HOT_REPLAY = (function () {
  'use strict';
  var SIM = window.HOT_SIM, VERSION = 1, MARK = [78, 87, 82], START = -3, EACH = 0.1, TICK = 60, EVERY = 5; // EACH: seconds between samples. TICK: events are timed to a 60th. EVERY: how many samples between those of the road going
  var MOST = { legs: 6, time: 1200, bytes: 1048576, list: 4000 }; // Nothing a real race comes near
  // What's kept of each truck at every sample. by: how finely. order: how it's guessed from the samples before, so only the difference is written.
  var LINES = [
    { of: 'v', by: 10, from: 0, to: 80, order: 2 }, { of: 's', by: 50, from: -300, to: 9999, order: 0 }, { of: 'x', by: 40, from: -80, to: 80, order: 2 }, { of: 'up', by: 25, from: -400, to: 400, order: 1 },
    { of: 'head', by: 100, from: -1.6, to: 1.6, order: 2 }, { of: 'steer', by: 10, from: -1, to: 1, order: 1 }, { of: 'heat', by: 20, from: 0, to: 1, order: 1 }
  ];
  var FLAGS = ['push', 'kick', 'brake', 'gas', 'air', 'boil', 'stuck', 'pants'];
  // Add to the end of these, never in between: they're written as numbers
  var WHY = ['', 'gap', 'hole', 'drop', 'bushes', 'rock', 'log', 'elk', 'bigtree', 'drivethru', 'ice', 'tower', 'fork', 'slide'], EVENTS = ['count', 'splash', 'land', 'through', 'kick', 'boil', 'knock', 'free', 'honk', 'stuck', 'rock', 'pants', 'elk', 'fall', 'hot', 'cool', 'trap'], WHAT = ['', 'bigtree', 'drivethru'];

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function wrong(why, what) { var e = new Error(what || why); e.why = why; return e; }
  function ticks(time) { return Math.max(0, Math.round((time - START) * TICK)); }
  function spot(road) { var p = {}; road.at(road.finish, p); return [p.x, p.y, p.z, road.finish - road.start].map(function (v) { return Math.round(v); }); } // Where the finish is, to know the road by

  // ---------- Recording ----------

  // about: { kinds, paints, coats, date or '', circuit: its id }
  function recorder(about) {
    var legs = [], on = null, sim = null, who = [false, false, false, false, false];
    function lines() { return [0, 1, 2, 3, 4].map(function () { var t = { flags: [] }; LINES.forEach(function (l) { t[l.of] = []; }); return t; }); }
    function sample() {
      on.front.push(Math.round(sim.front * 10));
      sim.trucks.forEach(function (t, n) {
        var to = on.trucks[n], bits = 0; LINES.forEach(function (l) { to[l.of].push(Math.round(clamp(l.of === 'up' ? t.y - sim.road.get('y', t.s) : t[l.of] || 0, l.from, l.to) * l.by)); });
        FLAGS.forEach(function (f, i) { if (f === 'air' ? t.air > 0 : t[f]) bits |= 1 << i; }); to.flags.push(bits);
      });
    }
    return {
      // Stage n of the race begins. Driven again, it takes the place of the last go.
      leg: function (n, s) {
        s.players.forEach(function (p) { if (p) who[p.truck] = true; });
        sim = s; on = legs[n] = { stage: s.stage.id, spot: spot(s.road), things: s.things.length, falls: s.falls.map(function () { return { open: 0, saw: [] }; }), traps: s.traps.map(function () { return 0; }), forks: s.forks.length, begun: -1, front: [], trucks: lines(), rolls: [], gone: [], events: [], home: [0, 0, 0, 0, 0], out: [0, 0, 0, 0, 0], over: 0, order: [0, 1, 2, 3, 4] };
        on.was = { down: [], gone: [] }; legs.length = n + 1;
      },
      // After every step of the rules, before anyone empties its list of events
      step: function () {
        if (!on || sim.time > MOST.time - 5) return; var now = ticks(sim.time), n = Math.floor((sim.time - START) / EACH + 1e-6), was = on.was; if (on.begun < 0) on.begun = n;
        for (var room = 50; on.begun + on.front.length <= n && room--;) sample(); // Online, the clock can jump
        sim.trucks.forEach(function (t, i) {
          if (t.down > 0 && !was.down[i]) on.rolls.push(was.down[i] = { truck: i, from: now, to: 0, why: Math.max(0, WHY.indexOf(t.lost)) }); else if (!(t.down > 0) && was.down[i]) { was.down[i].to = now; was.down[i] = null; }
          if (t.home) on.home[i] = Math.round(t.home * 1000); if (t.out && !on.out[i]) on.out[i] = now;
          sim.falls.forEach(function (f) { if (t.saw[f.i] !== undefined && on.falls[f.i].saw[i] === undefined) on.falls[f.i].saw[i] = ticks(t.saw[f.i]); });
        });
        if (sim.over && !on.over) { on.over = now; on.order = sim.places(); }
        sim.falls.forEach(function (f) { if (f.open) on.falls[f.i].open = ticks(f.open); });
        sim.traps.forEach(function (f) { if (f.open) on.traps[f.i] = ticks(f.open); });
        sim.things.forEach(function (g) { if (g.gone && g.gone !== was.gone[g.i]) { was.gone[g.i] = g.gone; on.gone.push({ thing: g.i, at: ticks(g.gone - 4), way: g.way < 0 ? 0 : 1 }); } });
        sim.events.forEach(function (e) {
          var k = EVENTS.indexOf(e.type); if (k < 0 || on.events.length >= MOST.list) return;
          on.events.push({ at: now, type: k, truck: e.truck != null ? e.truck : 5, more: e.type === 'count' ? e.n : e.type === 'land' ? Math.round(clamp(e.hard || 0, 0, 1) * 10) : e.type === 'through' ? Math.max(0, WHAT.indexOf(e.what)) : e.type === 'fall' ? e.fall : e.type === 'trap' ? e.trap : 0 });
        });
      },
      empty: function () { return !legs.some(function (l) { return l && l.front.length > 1; }); },
      data: function () { return Object.assign({}, about, { who: who, legs: legs.filter(function (l) { return l && l.front.length > 1; }) }); }
    };
  }

  // ---------- Packing ----------

  function writer() {
    var b = []; return { b: b,
      u: function (v) { v = Math.max(0, Math.round(v)); while (v > 127) { b.push(v % 128 + 128); v = Math.floor(v / 128); } b.push(v); },
      z: function (v) { this.u(v < 0 ? -v * 2 - 1 : v * 2); }, text: function (t) { this.u(t.length); for (var i = 0; i < t.length; i++) b.push(t.charCodeAt(i) & 127); },
      part: function (w) { this.u(w.b.length); for (var i = 0; i < w.b.length; i++) b.push(w.b[i]); } };
  }
  // The changes from sample to sample. Speed says nearly how far a truck went, so its place is only what's left over
  function line(list, order, v) {
    var last = 0, step = 0, out = []; list.forEach(function (q, i) {
      if (order === 0) { var left = i ? q - list[i - 1] - moved(v, i) : q; out.push(left - (i > 1 ? step : 0)); step = i ? left : 0; }
      else { var d = q - last; out.push(order === 2 ? d - step : d); step = i ? d : 0; last = q; }
    }); return out;
  }
  function unline(out, order, v) {
    var last = 0, step = 0; return out.map(function (d, i) {
      if (order === 0) { var left = d + (i > 1 ? step : 0); step = i ? left : 0; return (last = i ? last + left + moved(v, i) : left); }
      var by = order === 2 ? d + step : d; step = i ? by : 0; return (last += by);
    });
  }
  function moved(v, i) { return Math.round((v[i] + v[i - 1]) / 2 * EACH * LINES[1].by / LINES[0].by); }

  function header(d) {
    var w = writer(); d.kinds.concat(d.paints, d.coats).forEach(function (n) { w.u(n); }); w.u(d.who.reduce(function (a, is, i) { return a + (is ? 1 << i : 0); }, 0)); w.u(d.date ? +d.date.replace(/-/g, '') : 0); w.text(d.circuit || ''); return w;
  }
  function chapter(l) {
    var w = writer(), last; w.text(l.stage); l.spot.forEach(function (n) { w.z(n); }); w.u(l.things); w.u(l.falls.length); w.u(l.traps.length); w.u(l.forks); w.u(l.begun); w.u(l.front.length);
    LINES.forEach(function (c) { l.trucks.forEach(function (t) { line(t[c.of], c.order, t.v).forEach(function (n) { w.z(n); }); }); }); // Alike beside alike squeezes better
    l.trucks.forEach(function (t) {
      for (var i = 0, run; i < t.flags.length; i += run) { run = 1; while (t.flags[i + run] === t.flags[i]) run++; w.u(run); w.u(t.flags[i]); } // How long, then which
    });
    var front = l.front.filter(function (_, i) { return i % EVERY === 0; }).concat(l.front[l.front.length - 1]); line(front, 2).forEach(function (n) { w.z(n); });
    l.home.concat(l.out, l.over, l.order).forEach(function (n) { w.u(n); });
    l.falls.forEach(function (f) { w.u(f.open); for (var i = 0; i < 5; i++) w.u(f.saw[i] === undefined ? 0 : f.saw[i] + 1); });
    l.traps.forEach(function (n) { w.u(n); });
    last = 0; w.u(l.rolls.length); l.rolls.forEach(function (r) { w.u(r.from - last); last = r.from; w.u(r.to ? r.to - r.from : 0); w.u(r.truck * 16 + r.why); });
    last = 0; w.u(l.gone.length); l.gone.slice().sort(function (a, b) { return a.at - b.at; }).forEach(function (g) { w.u(g.at - last); last = g.at; w.u(g.thing * 2 + g.way); });
    last = 0; w.u(l.events.length); l.events.forEach(function (e) { w.u(e.at - last); last = e.at; w.u(e.type * 6 + e.truck); if (more(e.type)) w.u(e.more); });
    return w;
  }
  function more(type) { return ['count', 'land', 'through', 'fall', 'trap'].indexOf(EVENTS[type]) >= 0; }

  // Squeezed by the browser, if it can. Otherwise it goes as it is, and the server squeezes it.
  function through(bytes, stream, most) {
    var w = stream.writable.getWriter(), r = stream.readable.getReader(), all = [], size = 0; w.write(bytes).catch(function () {}); w.close().catch(function () {});
    return r.read().then(function next(p) {
      if (p.done) { var out = new Uint8Array(size), at = 0; all.forEach(function (a) { out.set(a, at); at += a.length; }); return out; }
      size += p.value.length; if (size > most) { r.cancel().catch(function () {}); throw wrong('bad', 'too big'); } all.push(p.value); return r.read().then(next);
    });
  }
  function squeeze(bytes) { try { return through(bytes, new CompressionStream('deflate-raw'), MOST.bytes).then(function (b) { return [1, b]; }, function () { return [0, bytes]; }); } catch (e) { return Promise.resolve([0, bytes]); } }
  function flat(d) { var w = writer(); w.part(header(d)); d.legs.forEach(function (l) { w.part(chapter(l)); }); return new Uint8Array(w.b); }
  function pack(d) {
    return squeeze(flat(d)).then(function (r) { var t = String.fromCharCode.apply(null, MARK.concat(VERSION, r[0])); for (var i = 0; i < r[1].length; i += 4096) t += String.fromCharCode.apply(null, r[1].subarray(i, i + 4096)); return btoa(t); });
  }

  // ---------- Unpacking. Anybody can send the server anything, so every number is checked before it's used ----------

  function reader(b) {
    var i = 0; return {
      u: function (most) { var v = 0, k = 1, c; do { if (i >= b.length || k > 4e9) throw wrong('bad', 'cut short'); c = b[i++]; v += (c & 127) * k; k *= 128; } while (c > 127); if (v > most) throw wrong('bad', v + ' is more than ' + most); return v; },
      z: function (most) { var v = this.u(most * 2 + 1); return v % 2 ? -(v + 1) / 2 : v / 2; },
      text: function () { var n = this.u(48), t = ''; while (n--) t += String.fromCharCode(this.u(127)); if (!/^[a-z0-9-]*$/.test(t)) throw wrong('bad', 'odd name'); return t; },
      part: function () { var n = this.u(b.length); if (i + n > b.length) throw wrong('bad', 'cut short'); i += n; return reader(b.subarray(i - n, i)); }, done: function () { return i >= b.length; } };
  }
  function many(n, f) { var out = []; for (var i = 0; i < n; i++) out.push(f(i)); return out; }
  function unheader(r) {
    var d = {}; d.kinds = many(5, function () { return r.u(SIM.TRUCKS.length - 1); }); d.paints = many(5, function () { return r.u(7); }); d.coats = many(5, function () { return r.u(4); }); var who = r.u(31); d.who = many(5, function (i) { return !!(who >> i & 1); });
    var date = r.u(99991231), t = String(date); d.date = date ? t.slice(0, 4) + '-' + t.slice(4, 6) + '-' + t.slice(6) : ''; if (d.date && !/^\d{4}-\d\d-\d\d$/.test(d.date)) throw wrong('bad', 'no such day'); d.circuit = r.text(); return d;
  }
  function unchapter(r) {
    var most = MOST.time * TICK, l = { stage: r.text(), spot: many(4, function () { return r.z(1e5); }), things: r.u(5000) }, falls = r.u(200), traps = r.u(40); l.forks = r.u(40); l.begun = r.u(MOST.time / EACH); var n = r.u(MOST.time / EACH); if (n < 2) throw wrong('bad', 'nothing in it');
    l.trucks = many(5, function () { return { flags: [] }; }); LINES.forEach(function (c) { l.trucks.forEach(function (t) { t[c.of] = unline(many(n, function () { return r.z(1e7); }), c.order, t.v); t[c.of].forEach(function (q) { if (!(q >= c.from * c.by - 1 && q <= c.to * c.by + 1)) throw wrong('bad', c.of + ' of ' + q); }); }); });
    l.trucks.forEach(function (t) {
      while (t.flags.length < n) { var run = r.u(n - t.flags.length), f = r.u(255); if (!run) throw wrong('bad', 'an empty run'); while (run--) t.flags.push(f); }
    });
    l.front = unline(many(Math.ceil(n / EVERY) + 1, function () { return r.z(1e6); }), 2); l.front.forEach(function (q) { if (!(q >= -5000 && q <= 99990)) throw wrong('bad', 'front of ' + q); });
    l.home = many(5, function () { return r.u(MOST.time * 1000); }); l.out = many(5, function () { return r.u(most); }); l.over = r.u(most); l.order = many(5, function () { return r.u(4); }); if (new Set(l.order).size < 5) throw wrong('bad', 'a truck finished twice');
    l.falls = many(falls, function () { var f = { open: r.u(most), saw: [] }; for (var i = 0; i < 5; i++) { var v = r.u(most); if (v) f.saw[i] = v - 1; } return f; });
    l.traps = many(traps, function () { return r.u(most); });
    var last = 0; function when() { last += r.u(most); if (last > most) throw wrong('bad', 'too late'); return last; } function list(f) { last = 0; return many(r.u(MOST.list), f); }
    l.rolls = list(function () { var o = { from: when() }, long = r.u(most), k = r.u(4 * 16 + 15); o.to = long ? o.from + long : 0; o.truck = k >> 4; o.why = k & 15; if (o.why >= WHY.length) throw wrong('bad', 'no such reason'); return o; });
    l.gone = list(function () { var o = { at: when() }, k = r.u(l.things * 2 - 1); o.way = k % 2; o.thing = k >> 1; return o; });
    l.events = list(function () { var o = { at: when() }, k = r.u(EVENTS.length * 6 - 1); o.type = Math.floor(k / 6); o.truck = k % 6; o.more = more(o.type) ? r.u(EVENTS[o.type] === 'fall' ? falls - 1 : EVENTS[o.type] === 'trap' ? traps - 1 : EVENTS[o.type] === 'land' ? 10 : EVENTS[o.type] === 'count' ? 3 : 2) : 0; if (o.truck > 4 && ['count', 'elk'].indexOf(EVENTS[o.type]) < 0) throw wrong('bad', 'nobody did it'); return o; });
    if (!r.done()) throw wrong('bad', 'more than there should be'); return l;
  }
  function read(b) { var r = reader(b), h = r.part(), d = unheader(h); if (!h.done()) throw wrong('bad'); d.legs = []; while (!r.done()) { if (d.legs.length >= MOST.legs) throw wrong('bad', 'too many stages'); d.legs.push(unchapter(r.part())); } if (!d.legs.length) throw wrong('bad', 'no stages'); return d; }
  function unpack(text) {
    return new Promise(function (ok) {
      var t; try { t = atob(String(text)); } catch (e) { throw wrong('bad', 'not a replay'); } if (t.length < 8 || t.length > MOST.bytes || MARK.some(function (c, i) { return t.charCodeAt(i) !== c; })) throw wrong('bad', 'not a replay');
      var v = t.charCodeAt(3), kind = t.charCodeAt(4), b = new Uint8Array(t.length - 5); if (v !== VERSION) throw wrong(v > VERSION ? 'new' : 'bad', 'version ' + v); if (kind > 1) throw wrong('bad'); for (var i = 0; i < b.length; i++) b[i] = t.charCodeAt(i + 5);
      if (!kind) return ok(b); if (!window.DecompressionStream) throw wrong('old'); var s; try { s = new DecompressionStream('deflate-raw'); } catch (e) { throw wrong('old'); } ok(through(b, s, MOST.bytes).catch(function () { throw wrong('bad', 'broken'); }));
    }).then(read);
  }

  // ---------- Playing ----------

  // Is the road the replay was made on still the same one?
  function fits(leg, road, stage) { var now = spot(road), probe = new SIM.Sim(stage, { road: road }); return leg.things === probe.things.length && leg.falls.length === probe.falls.length && leg.traps.length === probe.traps.length && leg.forks === probe.forks.length && now.every(function (v, i) { return Math.abs(v - leg.spot[i]) <= 2; }); }
  // The rules are never run. This only fills in what they would have said, for whatever moment is asked for.
  function tape(leg, o) {
    var s = new SIM.Sim(o.stage, { road: o.road, kinds: o.kinds, paints: o.paints, who: o.who }), n = leg.trucks[0].v.length, from = START + leg.begun * EACH, end = from + (n - 1) * EACH, first = s.things.map(function (g) { return g.x; }), sim = s;
    function sec(t) { return START + t / TICK; }
    // A truck can get home after the last sample, as the stage ends. It still has to be seen getting home
    function arrives(m) { return Math.min(leg.home[m] / 1000, end - EACH); }
    var said = leg.events.map(function (e) { var k = EVENTS[e.type], m = { type: k }; if (e.truck < 5) m.truck = e.truck; if (k === 'count') m.n = e.more; if (k === 'land') m.hard = e.more / 10; if (k === 'through') m.what = WHAT[e.more]; if (k === 'fall') m.fall = e.more; if (k === 'trap') m.trap = e.more; return [sec(e.at), m]; })
      .concat(leg.rolls.map(function (r) { return [sec(r.from), { type: 'roll', truck: r.truck, why: WHY[r.why] }]; }), leg.out.map(function (t, i) { return t ? [sec(t), { type: 'out', truck: i }] : null; }).filter(Boolean), leg.home.map(function (t, i) { return t ? [arrives(i), { type: 'home', truck: i, n: leg.home.filter(function (h) { return h && h < t; }).length + 1, time: t / 1000 }] : null; }).filter(Boolean)).sort(function (a, b) { return a[0] - b[0]; });
    // A smooth line through the samples, unless the truck was put back on the road between two of them
    function curve(a, i, k) { var p = a[Math.max(0, i - 1)], q = a[i], r = a[Math.min(n - 1, i + 1)], t = a[Math.min(n - 1, i + 2)]; return q + 0.5 * k * (r - p + k * (2 * p - 5 * q + 4 * r - t + k * (3 * (q - r) + t - p))); }
    function place(t, d, i, k) {
      var j = Math.min(n - 1, i + 1), jump = Math.abs(d.s[j] - d.s[i]) > 9 * 50 || Math.abs(d.x[j] - d.x[i]) > 0.95 * 40, near = k < 0.5 ? i : j;
      function wild(a) { return jump || Math.abs(d.x[Math.min(n - 1, j + 1)] - d.x[j]) > 38 || Math.abs(d.x[i] - d.x[Math.max(0, i - 1)]) > 38 || Math.abs(d.s[Math.min(n - 1, j + 1)] - d.s[j]) > 450 || Math.abs(d.s[i] - d.s[Math.max(0, i - 1)]) > 450; }
      var plain = wild(), at = {}; LINES.forEach(function (c) { var a = d[c.of]; at[c.of] = (jump ? a[near] : !plain && (c.of === 's' || c.of === 'x' || c.of === 'head' || c.of === 'v') ? curve(a, i, k) : a[i] + (a[j] - a[i]) * k) / c.by; });
      t.s = clamp(at.s, 0, o.road.len - 3); t.x = at.x; t.v = Math.max(0, at.v); t.head = at.head; t.steer = at.steer; t.course = jump || t.v < 4 ? t.head : Math.asin(clamp((d.x[j] - d.x[i]) / 40 / EACH / t.v, -0.9, 0.9)); t.slip = t.head - t.course; t.heat = clamp(at.heat, 0, 1); t.y = o.road.get('y', t.s) + at.up;
      var f = d.flags[i], on = {}; FLAGS.forEach(function (name, b) { on[name] = !!(f >> b & 1); }); t.push = on.push; t.kick = on.kick ? 0.5 : 0; t.brake = on.brake; t.gas = on.gas; t.air = on.air ? 0.5 : 0; t.boil = on.boil ? 1 : 0; t.stuck = on.stuck ? 0.5 : 0; t.does = t.input = { steer: at.steer, gas: on.gas, push: on.push, brake: on.brake };
      var past = clamp(t.s - t.v * EACH, 0, o.road.len - 3); t.vy = on.air && !jump ? (t.y - o.road.get('y', past) - (d.up[Math.max(0, i - 1)] + (d.up[i] - d.up[Math.max(0, i - 1)]) * k) / 25) / EACH : 0;
      for (var b = i, left = 0; b < n && d.flags[b] >> 7 & 1; b++) left += EACH; t.pants = Math.max(0, left - k * EACH); // How long until they blow off
      var name = Math.abs(t.x) > o.road.get('w', t.s) + 0.3 ? 'rough' : o.road.ground(t.s, t.x); t.ground = name;
    }
    function at(time) {
      time = clamp(time, from, end); var i = clamp(Math.floor((time - from) / EACH + 1e-6), 0, n - 1), k = clamp((time - from) / EACH - i, 0, 1);
      // The road's last sample is the leg's last moment, which can come sooner than the rest
      var f = (time - from) / EACH, j = Math.min(leg.front.length - 2, Math.floor(f / EVERY)), next = leg.front[j + 1], gap = Math.max(1, Math.min(EVERY, n - 1 - j * EVERY));
      s.time = time; s.front = (leg.front[j] + (next - leg.front[j]) * clamp((f - j * EVERY) / gap, 0, 1)) / 10; s.rush = Math.max(0, (next - leg.front[j]) / 10 / EACH / gap); s.order = leg.over && time >= sec(leg.over) ? leg.order : null;
      s.trucks.forEach(function (t, m) { place(t, leg.trucks[m], i, k); t.home = leg.home[m] && time >= arrives(m) ? leg.home[m] / 1000 : 0; t.out = leg.out[m] && time >= sec(leg.out[m]) ? Math.max(0.01, sec(leg.out[m])) : 0; t.down = 0; t.lost = ''; t.saw = {}; });
      leg.rolls.forEach(function (r) { var a = sec(r.from), b = r.to ? sec(r.to) : a + SIM.ROLL, t = s.trucks[r.truck]; if (time >= a && time < b) { t.down = SIM.ROLL * (1 - (time - a) / (b - a)); t.lost = WHY[r.why]; } });
      leg.falls.forEach(function (f, m) { var open = f.open ? sec(f.open) : 0; s.falls[m].open = open && time >= open - SIM.FALL.drop ? open : 0; f.saw.forEach(function (w, q) { if (w !== undefined && time >= sec(w)) s.trucks[q].saw[m] = sec(w); }); });
      leg.traps.forEach(function (n, m) { var f = s.traps[m], open = n ? sec(n) : 0; f.open = open && time >= open - SIM.TRAPS[f.what].drop ? open : 0; });
      s.things.forEach(function (g, m) { g.gone = 0; g.x = first[m]; }); s.animals();
      leg.gone.forEach(function (g) {
        var a = sec(g.at), t = s.things[g.thing], A = SIM.THINGS[t.what]; if (time < a || A.drives && time > a + 4) return;
        if (A.alive || A.drives) { s.time = a; t.gone = 0; s.animals.call({ time: a, road: o.road, things: [t] }); s.time = time; } t.way = g.way ? 1 : -1; t.gone = a + 4; if (A.alive) t.x += t.way * 7 * (time - a);
      });
      s.over = ''; return s;
    }
    at(from);
    return { sim: sim, from: from, end: end, at: at, happened: function (a, b) { return said.filter(function (e) { return e[0] > a && e[0] <= b; }).map(function (e) { return Object.assign({}, e[1]); }); } };
  }
  return { VERSION: VERSION, EACH: EACH, START: START, recorder: recorder, pack: pack, unpack: unpack, fits: fits, tape: tape, flat: flat, read: read, LINES: LINES, WHY: WHY };
})();
