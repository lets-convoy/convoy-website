// What makes a stage fair, and the scripted players that find out. drive.js uses it for the stages in stages.js, and daily.js for the days ahead.
// `failed` holds what was wrong. `want` is where the average player should come, and `easy` is for stages that good steering alone may win. Set `quiet` to say nothing, and `hasty` to stop at the first problem.
'use strict';
var path = require('path');
global.window = global;
['../../../assets/3d/road.js', '../../../assets/3d/drive.js', '../sim.js', '../stages.js', '../daily.js'].forEach(function (f) { require(path.join(__dirname, f)); });
var SIM = window.HOT_SIM, STEP = SIM.STEP, it = module.exports = { failed: [], quiet: false, hasty: false, luck: 0, want: [1.5, 4], easy: false, checkRoad: checkRoad, mountains: mountains, stage: stage, race: race };
function say(text) { if (!it.quiet) console.log(text); }
function check(ok, what) { if (ok) return; it.failed.push(what); say('  FAIL ' + what); if (it.hasty) throw it; }
function random(seed) { return function () { seed = (seed + 0x6D2B79F5) | 0; var t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- The road ----------

function checkRoad(st, r) {
  var L = r.finish - r.start, solid = st.things.filter(function (t) { return SIM.THINGS[t[1]].stop; });
  st.falls.forEach(function (f) {
    var name = st.id + ': the fall at ' + f[0], s = r.start + f[0];
    check(f[0] > 150 && f[0] < L - 120, name + ' is too near the start or finish');
    solid.forEach(function (t) { check(t[0] < f[0] - 20 || t[0] > f[0] + SIM.FALL.long + 20, name + ' has a ' + t[1] + ' beside it'); });
    r.bends.forEach(function (b) { if (b.tight < 4) check(s + SIM.FALL.long <= b.from || s >= b.to, name + ' is in a tight bend'); });
  });
  // Surprises have a clear road up to them and past them
  st.things.filter(function (t) { return SIM.THINGS[t[1]].secret; }).forEach(function (g) {
    var A = SIM.THINGS[g[1]], name = st.id + ': the ' + g[1] + ' at ' + g[0], from = g[0] - 45, to = g[0] + (A.wash ? 100 : 30);
    st.falls.forEach(function (f) { check(f[0] + SIM.FALL.long < from || f[0] > to + 40, name + ' has a fall near it'); }); solid.forEach(function (t) { check(t[0] < from || t[0] > to, name + ' has a ' + t[1] + ' near it'); });
    for (var m = from; m < to; m += 2) if (Math.abs(r.get('k', r.start + m)) > 1 / 80) { check(false, name + ' is on a bend'); break; }
  });
  // Always the same order: tree, cabin, washing, and round again
  st.things.filter(function (t) { return SIM.THINGS[t[1]].secret; }).sort(function (a, b) { return a[0] - b[0]; }).forEach(function (g, i, all) { check(g[1] === ['bigtree', 'drivethru', 'washing'][i % 3] && all.length % 3 === 0, st.id + ': the ' + g[1] + ' is out of order'); });
  // The road mustn't run into itself
  var worst = 1e9, where = ''; for (var i = 0; i < r.n; i += 3) for (var j = i + 35; j < r.n; j += 3) { var d = Math.hypot(r.x[i] - r.x[j], r.z[i] - r.z[j]) - Math.abs(r.y[i] - r.y[j]) * 0.3; if (d < worst) { worst = d; where = Math.round(i * 2 - 40) + ' and ' + Math.round(j * 2 - 40); } }
  if (process.env.WHY) say('  closest to itself: ' + worst.toFixed(0) + ' m, at ' + where + ', highest ' + Math.max.apply(null, r.y).toFixed(0) + ', lowest ' + Math.min.apply(null, r.y).toFixed(0) + ', falls ' + st.falls.length + ', things ' + st.things.length); if (st.haul) check(worst > 22, st.id + ': the road comes within ' + worst.toFixed(0) + ' m of itself at ' + where);
  solid.forEach(function (t) { var A = SIM.THINGS[t[1]], w = r.get('w', r.start + t[0]), x = Math.abs(t[2] * w) - (A.alive ? 2.2 : 0), half = A.long || A.r; check(Math.max(w + x - half, w - x - half) >= 3, st.id + ': ' + t[1] + ' at ' + t[0] + ' leaves less than 3 m open'); });
}

// ---------- The drivers ----------

var GOOD = { pace: 1, bend: 0.8, alone: true }, OK = { pace: 1, bend: 0.62, alone: true };
function good(how) { return function (s, t) { return s.mate(t, how); }; }
// Sees things late, wobbles, and now and then misses a braking point
function average(seed) {
  var rnd = random(seed), seen = [], wobble = 0, wait = 0, late = 0, next = 0;
  return function (s, t) {
    seen.push(s.mate(t, OK)); var i = seen.length > 12 ? seen.shift() : seen[0]; if ((wait -= STEP) <= 0) { wait = 0.3; wobble = (rnd() - 0.5) * 0.4; }
    if (i.brake && s.time > next) { next = s.time + 3; if (rnd() < 0.25) late = s.time + 0.5; } var missed = s.time < late;
    return { steer: Math.max(-1, Math.min(1, i.steer + wobble)), gas: i.gas || missed, push: i.push, brake: i.brake && !missed };
  };
}
// All or nothing steering, chosen 8 times a second from what the road looked like 0.18 s ago, and hardly any boost
function newcomer(seed) {
  var rnd = random(seed), seen = [], next = 0, now = { steer: 0 }, how = { pace: 0.95, bend: 0.5, alone: true };
  return function (s, t) {
    seen.push(s.mate(t, how)); if (seen.length > 11) seen.shift();
    if (s.time >= next) { next = s.time + 0.12 * (0.7 + rnd() * 0.6); var o = seen[0], w = o.steer + (rnd() - 0.5) * 0.2; now = { steer: Math.abs(w) < 0.28 ? 0 : Math.sign(w), gas: o.gas, push: o.push && seed % 2, brake: o.brake }; }
    return now;
  };
}
function nothing() { return {}; }
function gasOnly() { return { gas: true }; }
function boostOnly(s, t) { return { steer: s.mate(t, OK).steer, gas: true, push: true }; }
function hugger(way) { return function (s, t) { return { steer: s.aim(t, way * (s.road.get('w', t.s) - 0.7), 7 + Math.max(3, t.v) * 0.55), gas: true }; }; }

function race(st, road, hand, kind) {
  var kinds = [kind || 0]; for (var i = 0; i < 5; i++) if (i !== kinds[0]) kinds.push(i);
  var s = new SIM.Sim(st, { road: road, kinds: kinds, players: hand ? 1 : 0 }), me = s.trucks[0]; if (it.luck) s.trucks.forEach(function (t) { t.x += it.luck * 0.01 * (t.i + 1); }); var out = { why: [], boils: 0, near: 1e9, passes: 0, draft: 0 }, was = 0, last = 0;
  while (!s.over && s.time < 400) {
    if (hand) me.input = hand(s, me); s.step(); if (s.time > 8 && !me.home && !me.out) { out.near = Math.min(out.near, me.s - s.front); if (me.tow) out.draft += STEP; var p = s.place(0); if (p !== was && s.time - last > 1) { out.passes++; was = p; last = s.time; } }
    s.events.splice(0).forEach(function (e) { if (e.type === 'roll') out.why.push(s.trucks[e.truck].kind.id + ' ' + e.why + '@' + Math.round(s.trucks[e.truck].s - road.start)); if (e.type === 'out') out.why.push(s.trucks[e.truck].kind.id + ' OUT@' + Math.round(s.trucks[e.truck].s - road.start)); if (e.type === 'boil' && e.truck === 0) out.boils++; });
  }
  out.place = s.place(0); out.points = s.points(0); out.time = me.home || 0; out.outs = s.trucks.filter(function (t) { return t.out; }).length; out.gone = !!me.out; out.times = s.trucks.map(function (t) { return t.home ? +t.home.toFixed(1) : t.out ? 'out' : 0; }); out.over = s.over; out.rolls = out.why.filter(function (w) { return w.indexOf(s.trucks[0].kind.id) === 0; }).length; return out;
}

// ---------- What the mountains do: rivers, jumps and hills. Each must matter, and each must have a way through ----------

function mountains(st) {
  var road = window.CONVOY_ROAD.build(st), i, from;
  // One truck alone from s, holding x, until it's past `to`
  function go(s, to, v, x, push, kind, slow) { var sim = new SIM.Sim(st, { road: road, kinds: [kind || 0, 1], players: 1 }), t = sim.trucks[0], seen = { t: t }; sim.trucks.length = 1; sim.falls = []; sim.things = []; sim.time = 5; t.s = s; t.x = x; t.v = v; t.y = road.get('y', s); while (t.s < to && sim.time < 60) { t.input = { steer: sim.aim(t, x, 12), gas: !slow || t.v < slow, push: push }; sim.step(); sim.events.splice(0).forEach(function (e) { seen[e.type] = (seen[e.type] || 0) + 1; if (e.why) seen.why = e.why; }); } seen.time = sim.time - 5; return seen; }
  for (i = 1; i < road.n; i++) if (i * 2 < road.finish && road.on[i] === 'river' && road.on[i - 1] !== 'river') {
    from = i * 2; var to = from; while (road.on[to / 2] === 'river') to += 2; var deep = road.half[i], where = st.id + ': the river at ' + (from - 40), w = road.get('w', from), shallow = go(from - 20, to + 4, 18, -deep * w * 0.55, false), sunk = go(from - 20, to + 4, 18, deep * w * 0.6, false), rushed = go(from - 20, to + 4, 24, deep * w * 0.6, true);
    check(!shallow.stuck && !shallow.roll, where + ' has no safe side'); check(sunk.stuck, where + ' lets anyone through the deep side'); check(rushed.time < sunk.time, where + ' is no better with boost'); check(sunk.time < 14, where + ' holds a truck for ' + sunk.time.toFixed(0) + ' s');
  }
  road.gaps.forEach(function (g) { var where = st.id + ': the jump at ' + (g.s - 40); [0, 1, 2, 3, 4].forEach(function (k) { var a = go(g.s - 60, g.to + 30, 20, 0, false, k), b = go(g.s - 60, g.to + 60, 34, 0, true, k); check(!a.roll, where + ' is too far at an ordinary speed for ' + SIM.TRUCKS[k].name + ' (' + a.why + ')'); check(!b.roll, where + ' can’t be landed at full tilt by ' + SIM.TRUCKS[k].name + ' (' + b.why + ')'); }); check(go(g.s - 14, g.to + 20, 5, 0, false, 0, 6).why === 'gap', where + ' can be crawled across'); });
  // The newer ways to come to grief. A truck on its own, at a steady speed, holding the line `x` gives. `road` is the stage's, so it has what it always has
  function alone(s, to, v, x, kind) { var sim = new SIM.Sim(st, { road: road, kinds: [kind || 0, 1], players: 1 }), t = sim.trucks[0], seen = { sim: sim }; sim.trucks.length = 1; sim.falls = []; sim.things = []; sim.time = 5; t.s = s; t.v = v; t.x = x(s); t.y = road.get('y', s); while (t.s < to && sim.time < 40 && !seen.why) { t.input = { steer: sim.aim(t, x(t.s + 9), 9), gas: t.v < v, brake: t.v > v + 2 }; sim.step(); sim.events.splice(0).forEach(function (e) { if (e.type === 'roll') seen.why = e.why; }); } seen.time = sim.time - 5; return seen; }
  var plan = new SIM.Sim(st, { road: road, players: 1 });
  plan.traps.forEach(function (f) {
    var w = road.get('w', f.s), where = st.id + ': the ' + f.what + ' at ' + (f.s - 40), ends = f.to + 10, from = f.s - 60, tower = f.what === 'tower'; function on() { return f.side * w * 0.5; } function off(s) { return -f.side * plan.beside(f, s); }
    // A slide only tips over anyone going fast. The rest lose time
    if (f.what === 'slide') {
      var room = 2 * w - SIM.TRAPS.slide.deep, slow = alone(from, ends, 11, on), clear = alone(from, ends, 11, off); check(room >= 7, where + ' leaves only ' + room.toFixed(1) + ' m open'); check(road.edge(f.s) !== f.side && road.edge(f.to) !== f.side, where + ' has no hill to come down');
      [0, 2, 4].forEach(function (k) { check(!alone(from, ends, 24, off, k).why, where + ' has no safe side'); check(alone(from, ends, 22, on, k).why === 'slide', where + ' lets fast trucks through'); });
      check(!slow.why && slow.time < clear.time + 6, where + ' stops slow trucks (' + (slow.why || (slow.time - clear.time).toFixed(1) + ' s') + ')'); check(slow.time > clear.time + 1, where + ' costs a slow truck nothing'); check(!alone(f.s - 40, ends, 32, on, 1).why, where + ' can’t be outrun'); return;
    }
    [0, 2, 4].forEach(function (k) { check(!alone(from, ends, 18, off, k).why, where + ' has no safe side'); check(alone(from, ends, 13, on, k).why === f.what, where + ' lets slow trucks by'); });
    check(!alone(tower ? f.s - 40 : from, ends, 30, on, 1).why, where + ' can’t be outrun'); check(!tower || w + f.at >= 3.4, where + ' leaves less than 3 m open (' + (w + f.at).toFixed(1) + ')');
  });
  plan.forks.forEach(function (f) {
    var where = st.id + ': the fork at ' + (f.s - 40); function way(side) { return function (s) { return plan.lane(f, Math.max(f.s + 12, Math.min(f.to - 12, s)), side); }; }
    var quick = alone(f.s - 40, f.to + 20, 19, way(f.short)), long = alone(f.s - 40, f.to + 20, 19, way(-f.short)); check(!quick.why && !long.why, where + ' can’t be driven both ways'); check(quick.time < long.time * 0.95, where + ' has no shorter way: ' + quick.time.toFixed(1) + ' and ' + long.time.toFixed(1));
    check(alone(f.s - 40, f.to, 22, function () { return f.x; }).why === 'fork', where + ' can be driven straight through'); for (var s = f.s + 12; s < f.to - 12; s += 2) if (road.get('w', s) - Math.abs(f.x) - f.r < 3.5) { check(false, where + ' is too narrow'); break; }
  });
  if (st.track) { var best = null; for (i = road.start; i < road.finish - 90; i += 10) { var ok = true; for (var j = i - 10; j < i + 90; j += 2) if (!road.pressed(j) || Math.abs(road.get('k', j)) > 0.004 || Math.abs(road.track(j)) > 1) ok = false; if (ok) { best = i; break; } } check(best !== null, st.id + ': nowhere straight to try its track'); if (best !== null) { var kept = go(best, best + 80, 15, 0, false), left = go(best, best + 80, 15, 4.2, false); check(kept.time < left.time * 0.97, st.id + ': its track is no quicker than the loose stuff'); } }
  function climb(haul) { var was = road.haul, top = 0, at = 0, i; for (i = 25; i < road.n - 100; i++) if (road.g[i] > top) { top = road.g[i]; at = i * 2; } road.haul = haul; var o = go(at - 30, at + 40, 15, 0, false); road.haul = was; return o.time; }
  check(Math.max.apply(null, road.g) < 0.31 || climb(st.haul) > climb(0) * 1.05, st.id + ': its steepest hill is hardly noticed');
}

// One bump in the pack can decide a race, so a stage that fails is raced twice more, from starts a finger's width apart. It has to fail most of the three to count
function stage(st, n) {
  if (it.hasty) return once(st, n);
  var before = it.failed.slice(), first; once(st, n); first = it.failed.slice(before.length); if (!first.length) return;
  var bad = 1; for (it.luck = 1; it.luck < 3; it.luck++) { say('  again, with other luck'); it.failed.length = before.length; once(st, n); if (it.failed.length > before.length) bad++; } it.luck = 0;
  it.failed.length = before.length; if (bad > 1) it.failed.push.apply(it.failed, first); else say('  Fine: that was only luck');
}

// Races a stage every way there is. n: which stage it is, so each gets different luck. The first is allowed to be easy
function once(st, n) {
  var road = window.CONVOY_ROAD.build(st); say('\n' + (n + 1) + ' ' + st.name + ', ' + (road.finish - road.start) + ' m'); checkRoad(st, road);
  function show(name, list) { say('  ' + name.padEnd(10) + list.map(function (o) { return (o.gone ? 'gone' : o.place + ' in ' + o.time.toFixed(0)).padEnd(9); }).join('') + ' near ' + Math.round(Math.min.apply(null, list.map(function (o) { return o.near; }))) + ' m, passes ' + list.map(function (o) { return o.passes; }).join(' ') + ', rolls ' + list.map(function (o) { return o.rolls; }).join(' ') + ', others out ' + list.map(function (o) { return o.outs - (o.gone ? 1 : 0); }).join(' ')); if (process.env.WHY) list.forEach(function (o) { say('     ' + o.times.join(' ') + ' | ' + o.why.join(', ')); }); return list; }
  var alone = show('computer', [race(st, road, null)]), best = show('good', [0, 1, 2, 3, 4].map(function (k) { return race(st, road, good(GOOD), k); }));
  var seeds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], av = show('average', seeds.map(function (i) { return race(st, road, average(i * 7919 + n), i % 5); })), young = show('newcomer', seeds.map(function (i) { return race(st, road, newcomer(i * 31 + n), i % 5); }));
  var lazy = show('lazy', [race(st, road, nothing), race(st, road, gasOnly), race(st, road, boostOnly), race(st, road, hugger(-1)), race(st, road, hugger(1))]);
  // Nobody else about: every vehicle should be worth picking somewhere, and none the best by miles
  var solo = [0, 1, 2, 3, 4].map(function (k) { var kinds = [k]; for (var i = 0; i < 5; i++) if (i !== k) kinds.push(i); var s = new SIM.Sim(st, { road: road, kinds: kinds }); s.trucks.length = 1; while (!s.over && s.time < 300) { s.trucks[0].input = s.mate(s.trucks[0], OK); s.step(); } return s.trucks[0].home; });
  say('  alone     ' + solo.map(function (t, k) { return SIM.TRUCKS[k].name + ' ' + t.toFixed(1); }).join(', ')); check(Math.max.apply(null, solo) / Math.min.apply(null, solo) < (st.haul ? 1.055 : 1.045), st.id + ': one vehicle is much better than another');
  function mean(l) { return l.reduce(function (a, o) { return a + (o.gone ? 5 : o.place); }, 0) / l.length; }
  check(alone[0].outs <= 1, st.id + ': the computer loses ' + alone[0].outs + ' trucks to the road by itself');
  best.forEach(function (o, k) { check(o.place <= 2, st.id + ': a good driver in ' + SIM.TRUCKS[k].name + ' came ' + o.place); check(!o.rolls, st.id + ': a good driver rolls'); });
  check(best.filter(function (o) { return o.place === 1; }).length >= 4, st.id + ': a good driver should win in nearly anything');
  check(mean(av) > it.want[0] && mean(av) < it.want[1], st.id + ': the average player comes ' + mean(av).toFixed(1)); check(av.filter(function (o) { return o.gone; }).length <= 1, st.id + ': the average player is caught too often');
  check(young.filter(function (o) { return o.gone; }).length <= 3, st.id + ': a newcomer is caught too often'); check(mean(young) > mean(av), st.id + ': a newcomer beats the average player');
  check(av.reduce(function (a, o) { return a + o.passes; }, 0) / av.length >= 3, st.id + ': places hardly change');
  lazy.forEach(function (o, i) { // Way 2 steers like an expert and never brakes, so all it has to do is not win, or at least be slower than people who brake
    check(o.gone || o.place > (i === 2 ? 1 : 2) || i === 2 && (!n || it.easy || o.time > best.reduce(function (a, b) { return a + b.time; }, 0) / best.length), st.id + ': lazy way ' + i + ' comes ' + o.place); }); check(lazy[0].gone && lazy[1].gone, st.id + ': no steering gets home');
}
