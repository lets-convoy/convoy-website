// Checks every Hot Seat stage's road, then drives it with scripted players: node games/hot-seat/tests/drive.js
// STAGE=glamis runs one stage. ROLLS=1 says where trucks came to grief.
'use strict';
var path = require('path');
global.window = global;
['road.js', 'sim.js', 'stages.js'].forEach(function (f) { require(path.join(__dirname, '..', f)); });
var SIM = window.HOT_SIM, STAGES = window.HOT_STAGES, STEP = SIM.STEP;

var failed = 0;
function check(ok, what) { if (!ok) { failed++; console.log('  FAIL ' + what); } }
function solid(what) { return !!SIM.THINGS[what].stop; }

// ---------- The road itself ----------

function checkRoad(st, r) {
  var id = st.id, L = r.finish - r.start, i, j;
  check(L >= 2200 && L <= 2900, id + ': ' + Math.round(L) + ' m long, wanted 2200 to 2900');
  check(st.gold < st.silver && st.silver < st.limit, id + ': gold, silver and limit out of order');
  var soft = 0; for (i = r.start; i < r.finish; i += 2) if (/mud|water/.test(r.ground(i))) soft += 2;
  check(soft / L <= 0.125, id + ': ' + (100 * soft / L).toFixed(0) + '% in mud or water');
  var steep = 0; for (i = 0; i < r.n; i++) steep = Math.max(steep, Math.abs(r.g[i]));
  check(steep <= 0.16, id + ': grade of ' + (steep * 100).toFixed(0) + '%');
  // Far apart along the road must be far apart on the map, or one part shows up beside another
  var nearest = 1e9, where = '';
  for (i = 0; i < r.n; i++) for (j = i + 81; j < r.n; j++) { var d = Math.hypot(r.x[i] - r.x[j], r.z[i] - r.z[j]); if (d < nearest) { nearest = d; where = i * 2 + ' and ' + j * 2; } }
  check(nearest >= 75, id + ': the road comes within ' + nearest.toFixed(0) + ' m of itself (s ' + where + ')');

  var things = st.things.filter(function (t) { return solid(t[1]); }).sort(function (a, b) { return a[0] - b[0]; });
  things.forEach(function (t, n) {
    var name = id + ': ' + t[1] + ' at ' + t[0], A = SIM.THINGS[t[1]], s = r.start + t[0], w = r.get('w', s), half = A.long || A.r;
    check(t[0] >= 120 && t[0] <= L - 100, name + ' is too near the start or finish');
    if (n) check(t[0] - things[n - 1][0] >= 40, name + ' is within 40 m of the one before');
    // Elk wander 2.2 m each way, so try everywhere they get to
    for (var m = A.alive ? -2.2 : 0; m <= (A.alive ? 2.2 : 0); m += 0.2) { var x = t[2] * w + m; check(Math.max(x - half + w, w - x - half) >= 3, name + ' leaves less than 3 m open'); }
    r.bends.forEach(function (b) { if (b.tight <= 2) check(s < b.from || s >= b.from + 45, name + ' is hidden in the tight bend at ' + Math.round(b.from - r.start)); });
  });
}

// How long a driver goes with nothing new: a bend, a change of ground, a crest, or something on the road
function quiet(st, r) {
  var at = [0, r.finish - r.start], i;
  r.bends.forEach(function (b) { at.push(b.from - r.start, b.to - r.start); });
  st.things.forEach(function (t) { at.push(t[0]); });
  for (i = r.start + 2; i < r.finish; i += 2) { if (r.ground(i) !== r.ground(i - 2)) at.push(i - r.start); if (r.get('g', i - 8) - r.get('g', i + 8) > 0.07) at.push(i - r.start); }
  at.sort(function (a, b) { return a - b; });
  var most = 0, from = 0; for (i = 1; i < at.length; i++) if (at[i] - at[i - 1] > most && at[i] <= r.finish - r.start) { most = at[i] - at[i - 1]; from = at[i - 1]; }
  return { m: most, from: from };
}

// ---------- The drivers ----------

function random(seed) { return function () { seed = (seed + 0x6D2B79F5) | 0; var t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

var PERFECT = { pace: 1, bend: 0.85, soft: 1, push: true, honk: true, pass: true, cut: true };
var AVERAGE = { pace: 0.92, bend: 0.62, soft: 1, push: true, honk: true, pass: true, heat: 0.97 };
var CAREFUL = { pace: 0.98, bend: 0.65, soft: 1, push: false, honk: true, pass: true };

// The truck player p should move to now, or -1. Stay put until this one is home, too hot, or well ahead of another.
function move(s, p, gap, hot) {
  if (s.time <= 0) return -1;
  var t = s.trucks[s.players[p].truck], n = s.needy(p); if (n < 0) return -1;
  var o = s.trucks[n];
  return t.home || t.heat > hot || t.boil || (o.s < t.s - gap && o.heat < 0.4 && !o.boil) ? n : -1;
}
function expert(gap, hot) { return function (s, p) { var n = move(s, p, gap, hot); if (n >= 0) s.hop(p, n); var t = s.trucks[s.players[p].truck]; t.input = s.mate(t, PERFECT); }; }
// The best of a few habits, since no one rule for when to hop suits every stage
var EXPERTS = [[60, 0.85], [30, 0.85], [100, 0.85], [50, 0.7]].map(function (h) { return function () { return expert(h[0], h[1]); }; });
function stayer() { return function (s, p) { var t = s.trucks[s.players[p].truck]; t.input = s.mate(t, PERFECT); }; }
function careful() { return function (s, p) { var n = move(s, p, 40, 2); if (n >= 0) s.hop(p, n); var t = s.trucks[s.players[p].truck]; t.input = s.mate(t, CAREFUL); }; }
// Sees things 0.2 s late, wobbles, now and then misses the braking point, and takes a second or more to hop
function average(seed) {
  return function () {
    var rnd = random(seed), seen = [], wobble = 0, wait = 0, late = 0, next = 0, due = 0;
    return function (s, p) {
      var n = move(s, p, 100, 0.93);
      if (n < 0) due = 0; else { if (!due) due = s.time + 1.5 + rnd() * 2; if (s.time >= due && s.hop(p, n)) { seen = []; due = 0; } }
      var t = s.trucks[s.players[p].truck];
      seen.push(s.mate(t, AVERAGE)); var i = seen.length > 12 ? seen.shift() : { steer: 0, push: false, brake: false };
      if ((wait -= STEP) <= 0) { wait = 0.3; wobble = (rnd() - 0.5) * 0.4; }
      if (i.brake && s.time > next) { next = s.time + 3; if (rnd() < 0.25) late = s.time + 0.5; }
      var missed = s.time < late;
      t.input = { steer: Math.max(-1, Math.min(1, i.steer + wobble)), push: i.push || (missed && !t.boil), brake: i.brake && !missed };
    };
  };
}
// All or nothing steering, chosen 8 times a second from what the road looked like 0.18 s ago, and a second or two to notice it's time to hop
function newcomer(seed) {
  return function () {
    var rnd = random(seed), seen = [], next = 0, due = 0, now = { steer: 0, push: false, brake: false }, how = { pace: 0.92, bend: 0.55, soft: 1, push: true, honk: true, pass: true };
    return function (s, p) {
      var t = s.trucks[s.players[p].truck]; seen.push(s.mate(t, how)); if (seen.length > 11) seen.shift();
      if (s.time >= next) { next = s.time + 0.12 * (0.7 + rnd() * 0.6); var o = seen[0], w = o.steer + (rnd() - 0.5) * 0.2; now = { steer: Math.abs(w) < 0.28 ? 0 : Math.sign(w), push: o.push, brake: o.brake }; }
      t.input = now; if (move(s, p, 100, 0.85) < 0) due = 0; else if (!due) due = s.time + 0.8 + rnd() * 1.5; else if (s.time >= due && s.hop(p, s.needy(p))) { seen = []; due = 0; }
    };
  };
}
function nothing() { return function () {}; }
function pushOnly() { return function (s, p) { s.trucks[s.players[p].truck].input = { steer: 0, push: true, brake: false }; }; }
// One key, held: always drifting the same way
function oneKey(way) { return function () { return function (s, p) { s.trucks[s.players[p].truck].input = { steer: way * 0.3, push: false, brake: false }; }; }; }
// Follows the road hard against one edge, flat out, and never lifts or hops
function hugger(way) { return function () { return function (s, p) { var t = s.trucks[s.players[p].truck]; t.input = { steer: s.aim(t, way * (s.road.get('w', t.s) - 0.7), 7 + Math.max(3, t.v) * 0.55), push: true, brake: false }; }; }; }
// Never steers, but hops to whichever truck has straight road ahead and pushes it
function pushHopper() {
  return function () {
    return function (s, p) {
      var r = s.road, straight = function (t) { for (var d = 0; d < 60; d += 10) if (Math.abs(r.get('k', t.s + d)) > 0.004) return false; return true; };
      var t = s.trucks[s.players[p].truck];
      if (s.time > 0 && (!straight(t) || t.heat > 0.85)) for (var n = 0; n < s.trucks.length; n++) if (s.free(n) && straight(s.trucks[n]) && s.hop(p, n)) break;
      t = s.trucks[s.players[p].truck]; t.input = { steer: 0, push: straight(t), brake: false };
    };
  };
}

// Mashes the hop button with the throttle held and never steers, leaving the computer to do the driving in between
function masher() {
  var next = 0;
  return function (s, p) {
    if (s.time > 0 && s.time >= next) { next = s.time + SIM.HOP; var n = s.needy(p); if (n >= 0 && s.hop(p, n)) s.honk(n); }
    s.trucks[s.players[p].truck].input = { steer: 0, push: true, brake: false };
  };
}

function run(st, road, make, trucks, players) {
  trucks = trucks || 3; if (players == null) players = 1;
  var drivers = []; for (var i = 0; i < players; i++) drivers.push(i);
  var s = new SIM.Sim(st, { road: road, trucks: trucks, drivers: drivers }), hands = drivers.map(function () { return make(); });
  var out = { rolls: [], boils: 0, air: [], tight: [] }, up = [];
  while (!s.over && s.time < st.limit * 2.5) {
    for (var p = 0; p < players; p++) hands[p](s, p);
    // Let it run past the limit, to see how late it would have been
    var limit = st.limit; st.limit = limit * 2.5; s.step(); st.limit = limit;
    s.trucks.forEach(function (t, i) {
      if (t.air > 0) up[i] = t.air;
      else if (up[i]) {
        if (up[i] > 0.3) { out.air.push(up[i]); if (road.bends.some(function (b) { return b.tight <= 2 && b.from > t.s - up[i] * t.v && b.from < t.s + 45; })) out.tight.push(Math.round(t.s - road.start)); }
        up[i] = 0;
      }
    });
    s.events.splice(0).forEach(function (e) { if (e.type === 'roll') out.rolls.push(e.why + '@' + Math.round(s.trucks[e.truck].s - road.start)); if (e.type === 'boil') out.boils++; });
  }
  out.time = s.over === 'home' ? Math.max.apply(null, s.trucks.map(function (t) { return t.home; })) : Infinity;
  return out;
}
// The perfect driver also tries each truck a few seconds ahead on a copy of the stage, and hops to whichever turns out best.
// No habit comes close to that on the busier stages, and gold set without it was too easy.
function copy(s) {
  var c = Object.create(SIM.Sim.prototype); Object.assign(c, s); c.events = []; c.told = {};
  ['trucks', 'things', 'players'].forEach(function (k) { c[k] = s[k].map(function (o) { return Object.assign({}, o); }); });
  return c;
}
function worth(s) {
  var v = s.trucks.map(function (t) { return t.home ? 1e4 - t.home * 20 : t.s - t.heat * 30 - (t.boil ? 80 : 0) - (t.down > 0 ? 30 : 0); });
  return Math.min.apply(null, v) + v.reduce(function (a, b) { return a + b; });
}
function planner(every, ahead) {
  return function () {
    var next = 0, flat = function (s) { var t = s.trucks[s.players[0].truck]; t.input = s.mate(t, PERFECT); };
    return function (s, p) {
      if (s.time > 0 && s.time >= next) {
        next = s.time + every; var most = -Infinity, to = -1, mine = s.players[0].truck;
        for (var n = 0; n < s.trucks.length; n++) {
          var c = copy(s); if (n !== mine && !c.hop(0, n)) continue;
          for (var i = 0; i < ahead * 60 && !c.over; i++) { flat(c); c.step(); }
          var v = worth(c) + (n === mine ? 3 : 0); if (v > most) { most = v; to = n; }
        }
        if (to !== mine) s.hop(0, to);
      }
      flat(s);
    };
  };
}
function best(st, road, trucks, players) {
  var ways = players > 1 ? EXPERTS : EXPERTS.concat([planner(1, 4), planner(2, 6), planner(0.7, 5)]);
  return ways.map(function (e) { return run(st, road, e, trucks, players); }).sort(function (a, b) { return a.time - b.time; })[0];
}

// ---------- Every stage ----------

var rows = [], notes = [];
STAGES.forEach(function (st, n) {
  if (process.env.STAGE && st.id !== process.env.STAGE) return;
  var road = window.HOT_ROAD.build(st), no = n + 1;
  console.log(no + ' ' + st.name);
  checkRoad(st, road);
  var q = quiet(st, road); check(q.m <= 150, st.id + ': ' + q.m.toFixed(0) + ' m with nothing new, from ' + q.from.toFixed(0));

  var perfect = best(st, road), stay = run(st, road, stayer), care = run(st, road, careful), idle = run(st, road, nothing), push = run(st, road, pushOnly), alone = run(st, road, nothing, 3, 0);
  var avs = [1, 2, 3, 4, 5, 6, 7].map(function (seed) { return run(st, road, average(seed * 7919 + n)); }).sort(function (a, b) { return a.time - b.time; }), av = avs[3];
  var lazy = [run(st, road, oneKey(-1)), run(st, road, oneKey(1)), run(st, road, hugger(-1)), run(st, road, hugger(1)), run(st, road, pushHopper()), run(st, road, masher)];
  var more = [best(st, road, 3, 2), best(st, road, 4, 3), best(st, road, 5, 4)];
  var t = function (o) { return o.time === Infinity ? 'never' : o.time.toFixed(1); };

  check(perfect.time <= st.gold / 1.03 && perfect.time >= st.gold / 1.09, st.id + ': gold should be about 5% over the perfect ' + t(perfect));
  more.forEach(function (m, i) { check(m.time <= st.gold, st.id + ': ' + [3, 4, 5][i] + ' trucks with ' + [2, 3, 4][i] + ' players miss gold, ' + t(m)); });
  check(av.time > st.gold && av.time <= st.silver + 1, st.id + ': the average player should get about silver, got ' + t(av));
  check(avs[5].time <= st.limit, st.id + ': the average player should nearly always get home, got ' + avs.map(t).join(' '));
  // The first two are for learning, so good driving is enough. After that, a perfect driver who stays in one truck is too late.
  if (no <= 2) check(stay.time <= st.limit && care.time <= st.limit, st.id + ': should be hard to fail, never hopping ' + t(stay) + ', careful ' + t(care));
  else check(stay.time > st.limit, st.id + ': never hopping gets home, ' + t(stay));
  // Someone new to it, with keys that are all or nothing. Bronze at the start, and not hopeless later.
  var thumbs = [1, 2, 3, 4, 5].map(function (seed) { return run(st, road, newcomer(seed * 31 + n)); }).sort(function (a, b) { return a.time - b.time; });
  check(thumbs[2].time <= st.limit, st.id + ': someone on keys should usually get home, got ' + thumbs.map(t).join(' '));
  check(idle.time > st.limit, st.id + ': doing nothing gets home, ' + t(idle));
  check(push.time > st.limit, st.id + ': holding push without steering gets home, ' + t(push));
  lazy.forEach(function (o, i) { check(o.time > st.limit || (no <= 2 && i === 4), st.id + ': lazy way ' + i + ' gets home, ' + t(o)); });
  check(!alone.rolls.length, st.id + ': the computer rolls over, ' + alone.rolls.join(' '));
  check(alone.time > st.limit * 0.96 && alone.time < st.limit * 1.8, st.id + ': the computer alone should be late or nearly, ' + t(alone));
  check(!perfect.rolls.length, st.id + ': the perfect player rolls, ' + perfect.rolls.join(' '));
  var flights = [perfect, stay].concat(avs);
  flights.forEach(function (o) { check(!o.tight.length, st.id + ': lands into a tight bend near ' + o.tight.join(' ')); });
  if (st.look === 'dunes') {
    var air = flights.reduce(function (a, o) { return a.concat(o.air); }, []), long = Math.max.apply(null, air.concat(0));
    check(long >= 0.6 && long <= 1.3, st.id + ': longest jump ' + long.toFixed(2) + ' s');
    check(!care.air.some(function (a) { return a > 0.6; }), st.id + ': a truck that is not pushing flies far');
  }

  var jump = Math.max.apply(null, flights.reduce(function (a, o) { return a.concat(o.air); }, [0]));
  rows.push([no + ' ' + st.name, Math.round(road.finish - road.start), t(perfect), t(stay), t(av), t(care), t(idle), t(push), t(alone), st.gold, st.silver, st.limit]);
  notes.push(no + ' more players ' + more.map(t).join(' ') + ' | average ' + avs.map(t).join(' ') + ' (rolls ' + av.rolls.length + ', boils ' + av.boils + ') | lazy ' + lazy.map(t).join(' ') + ' | jump ' + jump.toFixed(2) + ' s | quiet ' + q.m.toFixed(0) + ' m');
  if (process.env.ROLLS) notes.push('  average ' + av.rolls.join(' ') + '\n  never hops ' + stay.rolls.join(' ') + '\n  careful ' + care.rolls.join(' ') + '\n  computer ' + alone.rolls.join(' '));
});

var head = ['stage', 'metres', 'perfect', 'no hop', 'average', 'careful', 'nothing', 'push only', 'computer', 'gold', 'silver', 'limit'];
[head].concat(rows).forEach(function (row) { console.log(row.map(function (c, i) { return i ? String(c).padStart(9) : String(c).padEnd(20); }).join('')); });
console.log(notes.join('\n'));
console.log(failed ? failed + ' checks failed' : 'All good');
process.exitCode = failed ? 1 : 0;
