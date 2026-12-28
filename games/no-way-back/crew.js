// What No Way Back sends when it's played online, and how it checks what arrives. assets/drivers.js does the trucks and the timing.
window.HOT_CREW = (function () {
  'use strict';
  var L = window.CONVOY_DRIVERS, int = L.int, num = L.num, list = L.list;

  // Everything about a truck that another device needs to draw it and drive it on for a moment, with limits
  var SHAPE = {
    s: [-200, 9999], x: [-80, 80], y: [-3000, 9000], v: [0, 80], vy: [-150, 150], head: [-1.6, 1.6], course: [-1.6, 1.6], steer: [-1, 1], slip: [-3.2, 3.2],
    heat: [0, 1], boil: [0, 10], air: [0, 30], down: [0, 6], safe: [0, 6], stuck: [0, 9], wade: [0, 20], honks: [0, 1e6], gas: true, push: true, brake: true
  };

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

  // What the host decides during a stage: the road, what's been knocked over, and who is home or gone
  // Side-by-sides aren't sent: they come back after a moment, so each device knocks over its own
  function pack(s) {
    return {
      front: Math.round(s.front * 100) / 100, rush: Math.round(s.rush * 100) / 100, falls: s.falls.map(function (f) { return Math.round(f.open * 100) / 100; }), traps: s.traps.map(function (f) { return Math.round(f.open * 100) / 100; }),
      gone: s.things.filter(function (o) { return o.gone && o.what !== 'utv'; }).map(function (o) { return (o.i + 1) * (o.way < 0 ? -1 : 1); }), racers: s.trucks.map(function (t) { return [t.home, t.out]; }), order: s.over ? s.order : null
    };
  }
  function gone(s, v, old) {
    list(v, 400).forEach(function (n) { var o = s.things[Math.abs(int(n, -1e4, 1e4)) - 1]; if (!o || o.gone) return; o.way = n < 0 ? -1 : 1; o.gone = old ? 0.01 : s.time + 4; if (!old && o.what === 'elk') s.tell('elk', { thing: o.i }); });
  }
  // A guest hears it. old: just arrived, so it isn't news
  function take(s, m, age, old) {
    var front = num(m.front, -500, s.road.finish), rush = num(m.rush, 0, 60), falls = list(m.falls, 100), traps = list(m.traps, 40), racers = list(m.racers, 5), order = Array.isArray(m.order) ? m.order.slice(0, 5) : null; list(m.gone, 400);
    if (falls.length !== s.falls.length || traps.length !== s.traps.length || racers.length !== 5 || !racers.every(Array.isArray) || order && [0, 1, 2, 3, 4].some(function (n) { return order.indexOf(n) < 0; })) throw new Error('not this stage');
    s.front = Math.min(s.road.finish - 14, front + rush * age); s.rush = rush;
    s.traps.forEach(function (f, i) { var open = num(traps[i], 0, 1e5); if (open || !f.mine) f.open = open; });
    s.falls.forEach(function (f, i) { var open = num(falls[i], 0, 1e5); if (open || !f.mine) f.open = open; }); // One we opened ourselves stays open while the host catches up
    gone(s, m.gone, old); var said = [];
    s.trucks.forEach(function (t, i) {
      var home = num(racers[i][0], 0, 1e5), out = num(racers[i][1], 0, 1e5);
      if (home && !t.sure) { t.sure = true; t.home = home; said.push(t); } // Crossing the line only counts once the host has said so
      if (out && !t.out && !t.sure) { t.out = out; t.down = 0; t.push = false; if (!old) s.tell('out', { truck: i }); }
    });
    if (!old) said.forEach(function (t) { s.tell('home', { truck: t.i, n: s.places().indexOf(t.i) + 1, time: t.home, sure: true }); });
    if (order && !s.over) { s.over = 'done'; s.order = order; s.tell('over'); }
  }

  // What a guest says about itself, on top of where its truck is
  function report(s, n) { var t = s.trucks[n]; return { home: t.home, out: t.out ? 1 : 0, gone: pack(s).gone }; }
  function heard(s, n, m) {
    var t = s.trucks[n]; if (s.over) return; gone(s, m.gone || [], false); if (t.home || t.out) return;
    var home = num(m.home, 0, 1e5); if (home && s.time > 0 && t.s > s.road.finish - 5) { t.home = Math.max(s.time - 10, Math.min(s.time + 0.5, home)); s.homes++; s.tell('home', { truck: n, n: s.places().indexOf(n) + 1, time: t.home }); }
    else if (m.out === 1 && t.s < s.front + 60) { t.out = s.time; t.down = 0; t.push = false; s.tell('out', { truck: n }); }
  }

  // Where a truck on another device is now, and what that sounds like
  function put(s, t, state) {
    if (state.honks > t.honks && t.honks >= 0) s.tell('honk', { truck: t.i }); if (state.down > 0 && t.down <= 0) s.tell('roll', { truck: t.i }); if (state.stuck > 0 && !t.stuck) s.tell('stuck', { truck: t.i });
    Object.keys(SHAPE).forEach(function (k) { t[k] = state[k]; }); t.s = Math.min(t.s, s.road.finish + 150);
    t.input = { steer: t.steer, gas: t.gas, push: t.push, brake: t.brake };
  }
  return { num: num, SHAPE: SHAPE, line: line, setup: setup, readSetup: readSetup, readDay: readDay, pack: pack, take: take, report: report, heard: heard, put: put };
})();
