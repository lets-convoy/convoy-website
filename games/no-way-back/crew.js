// What No Way Back needs to be played online: how the race is set up and checked, what each player's presses are, and how
// to save a race and put it back. assets/rewind.js does the timing, and online.js the rest.
window.HOT_CREW = (function () {
  'use strict';
  function num(v, a, b) { v = +v; return v >= a ? Math.min(v, b) : a; } // Also catches anything that isn't a number
  function int(v, a, b) { return Math.floor(num(v, a, b)); }
  function list(v, most) { if (!Array.isArray(v)) throw new Error('not a list'); return v.slice(0, most); }

  // Everyone's vehicle, color and finish. looks: what each of the five places asked for, { kind, paint, coat }, or null for a rival.
  // Two friends can drive the same vehicle, but never in the same color: whoever comes first in the lobby gets it.
  function line(looks, paints) {
    var used = [], kinds = [], colors = [], free = function (c) { return used.indexOf(c) < 0; };
    function give(n, kind, want) { var c = [want, kind].filter(free)[0]; if (c === undefined) for (c = 0; !free(c); c++); kinds[n] = kind; colors[n] = c; used.push(c); }
    looks.forEach(function (l, n) { if (l) give(n, int(l.kind, 0, 4), int(l.paint, 0, paints - 1)); });
    var spare = [0, 1, 2, 3, 4].filter(function (k) { return kinds.indexOf(k) < 0; }); looks.forEach(function (l, n) { if (!l) { var k = spare.shift(); give(n, k, k); } });
    return { kinds: kinds, paints: colors, coats: looks.map(function (l) { return l ? int(l.coat || 0, 0, 4) : 0; }) };
  }

  // The start of a stage, or of the road that leads on from it (link). first: the stage the circuit began on. who: which trucks have people in them. done: how the stages before this one went, by truck
  function setup(o) { return { day: o.day || '', first: o.first, leg: o.leg, link: !!o.link, kinds: o.kinds, paints: o.paints, coats: o.coats, people: o.people, who: o.who, done: o.done }; }
  // A day's race goes by its date, and everyone builds the same roads from it. A day ahead is fine, because clocks differ.
  function readDay(v) { if (!v) return ''; var DAY = window.HOT_DAILY; if (typeof v !== 'string' || !DAY || !DAY.real(v, Date.now() + 864e5)) throw new Error('no such day'); return v; }
  function readSetup(m, stages, paints, legs) {
    var five = function (v, a, b) { v = list(v, 5); if (v.length !== 5) throw new Error('not five trucks'); return v.map(function (x) { return int(x, a, b); }); };
    var day = readDay(m.day), first = day ? int(m.first, stages, stages + 3) : int(m.first, 0, stages - 1), leg = int(m.leg, 0, (day ? 4 : legs(first)) - 1), link = m.link === true, past = leg + (link ? 1 : 0), done = list(m.done, past); if (done.length !== past || link && past >= (day ? 4 : legs(first))) throw new Error('missing stages');
    return { day: day, first: first, leg: leg, link: link, kinds: five(m.kinds, 0, 4), paints: five(m.paints, 0, paints - 1), coats: five(m.coats, 0, 4), people: int(m.people, 1, 5), who: five(m.who, 0, 1).map(Boolean), done: done.map(function (d) { return { points: five(d.points, 0, 10), homes: five(d.homes, 0, 1e6) }; }) };
  }

  // ---------- Only the presses (assets/rewind.js) ----------

  // Every device runs the whole race. A seat is a truck, and what's sent about it is one number: the wheel, the pedals,
  // skip, and a count of honks, so a quick one isn't missed. null is nobody, and the computer drives
  var TICK = 2; // steps of the rules in one tick of the clock
  function press(input, honks, skip) { return (Math.round(Math.max(-1, Math.min(1, input.steer || 0)) * 100) + 100) | (input.gas ? 256 : 0) | (input.push ? 512 : 0) | (input.brake ? 1024 : 0) | (skip ? 2048 : 0) | ((honks & 15) << 12); }
  function pressed(v) { return { steer: (Math.min(200, v & 255) - 100) / 100, gas: !!(v & 256), push: !!(v & 512), brake: !!(v & 1024) }; }
  // A truck with somebody's presses is theirs, and one without is the computer's. after: called after each step of the rules
  function tick(s, inputs, after) {
    var T = s.trucks, i, n;
    for (i = 0; i < T.length; i++) {
      var t = T[i], v = inputs[i]; (t.old || (t.old = [0, 0, 0, 0])); t.old[0] = t.s; t.old[1] = t.x; t.old[2] = t.y; t.old[3] = t.head;
      if (v === null) { if (t.driver >= 0) s.hand(i, false); continue; }
      if (t.driver < 0) s.hand(i, true);
      t.input = pressed(v); var honks = v >>> 12 & 15; if (honks !== (t.beeps || 0)) { t.beeps = honks; s.honk(i); }
      if (s.link && i === 0 && v & 2048) s.skip = true; // The host's say
    }
    for (n = 0; n < TICK; n++) { s.step(); if (after) after(); }
  }

  // What each seat was pressing, as another device says it
  function held(v) { return list(v, 5).map(function (x) { return x === null ? null : int(x, 0, 65535); }); }

  // Where the trucks were when the last race ended, as the host says it: numbers, and yes or no
  function ended(v) { return list(v, 5).map(function (t) { var c = {}; Object.keys(t || {}).slice(0, 60).forEach(function (k) { var x = t[k]; if (typeof x === 'number' || typeof x === 'boolean') c[k] = x; }); return c; }); }

  // Everything a step can change, as plain data, so it can be put back and compared
  var FIXED = { kind: 1, how: 1, paint: 1, old: 1 }, NESTED = { input: 1, does: 1, saw: 1, clear: 1, past: 1 };
  var WHOLE = ['time', 'over', 'order', 'homes', 'front', 'rush', 'wait', 'counted', 'skip'];
  function copy(a) { if (!a) return a; var b = {}; for (var k in a) b[k] = a[k]; return b; }
  function save(s) {
    var out = { w: [], t: [], o: [], f: [], p: [], h: [] };
    WHOLE.forEach(function (k) { out.w.push(s[k] === undefined ? null : s[k]); });
    s.trucks.forEach(function (t) { var c = {}; for (var k in t) { if (FIXED[k]) continue; var v = t[k]; c[k] = k === 'gap' ? (v ? s.road.gaps.indexOf(v) : -1) : NESTED[k] ? copy(v) : v; } out.t.push(c); });
    s.things.forEach(function (o) { out.o.push(o.x, o.gone, o.way, o.face || 0); });
    s.falls.forEach(function (f) { out.f.push(f.open, !!f.known); });
    s.traps.forEach(function (f) { out.p.push(f.open); });
    for (var i = 0; i < s.trucks.length; i++) out.h.push(s.players[i] ? s.players[i].honk : null);
    return out;
  }
  function load(s, was) {
    WHOLE.forEach(function (k, i) { if (was.w[i] !== null || s[k] !== undefined) s[k] = was.w[i] === null ? undefined : was.w[i]; });
    s.trucks.forEach(function (t, n) {
      var c = was.t[n], k; for (k in t) if (!FIXED[k] && !(k in c)) t[k] = undefined;
      for (k in c) t[k] = k === 'gap' ? s.road.gaps[c[k]] : NESTED[k] ? copy(c[k]) : c[k];
    });
    s.things.forEach(function (o, i) { o.x = was.o[i * 4]; o.gone = was.o[i * 4 + 1]; o.way = was.o[i * 4 + 2]; o.face = was.o[i * 4 + 3]; });
    s.falls.forEach(function (f, i) { f.open = was.f[i * 2]; f.known = was.f[i * 2 + 1]; });
    s.traps.forEach(function (f, i) { f.open = was.p[i]; });
    s.players = []; was.h.forEach(function (h, i) { if (h !== null) s.players[i] = { truck: i, honk: h }; });
  }
  // A short number that differs when two saved races do. Winding back can set things in another order, so names are sorted
  function sorted(k, v) { if (!v || typeof v !== 'object' || Array.isArray(v)) return v; var b = {}; Object.keys(v).sort().forEach(function (k) { b[k] = v[k]; }); return b; }
  function hash(saved) { var str = JSON.stringify(saved, sorted), h = 0x811c9dc5, i; for (i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 0x01000193); return h >>> 0; }

  return { TICK: TICK, press: press, pressed: pressed, tick: tick, save: save, load: load, hash: hash, num: num, int: int, line: line, setup: setup, readSetup: readSetup, readDay: readDay, held: held, ended: ended };
})();
