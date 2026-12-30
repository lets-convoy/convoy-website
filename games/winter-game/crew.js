// The rules for everyone who isn't you: where they are, what they walk to, what they carry, and the trucks they drive home. No drawing, so it goes on just the same when nobody is looking, and when you sleep.
//   WINTER_CREW.make(Y, F)   Y: the year. F: the mountain, from ways.js.   crew.step(dt) moves everyone on.   crew.lead(jeep) tells it where the Jeep is
//   Each person c has { x, z, yaw, v, leg, act, has }, and each truck in Y.trucks has { x, z, head, v, st }: lost, follow, tow, home, parked or out
window.WINTER_CREW = (function () {
  'use strict';
  var R = window.WINTER_ROOMS, YEAR = window.WINTER_YEAR, HOUR = YEAR.HOUR, DAY = YEAR.DAY, GAP = 8.6, FROM = 7, TO = 18.5;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; } function wrap(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }

  function make(Y, F) {
    var T = {}, P = F.P, tell = Y.tell; if (F.real && !Y.placed) { Y.placed = true; Y.trucks = Y.line = Y.trail = null; } if (!Y.trucks) Y.trucks = {}; if (!Y.line) Y.line = []; if (!Y.trail) Y.trail = [];
    Y.lost.forEach(function (p, i) { var at = P.lost && P.lost[p.id], t = Y.trucks[p.id]; if (!t) { t = Y.trucks[p.id] = { x: at ? at.x : 0, z: at ? at.z : 0, head: at ? at.turn : 0, v: 0, st: 'lost', slot: i, runs: !p.broken }; if (p.home) park(t); } if (p.home && !t.runs && !t.fixed) t.fixed = Y.t + DAY; /* somebody home from before this was a rule */ });
    function person(id) { return Y.crew.filter(function (c) { return c.id === id; })[0]; } function lost(id) { return Y.lost.filter(function (p) { return p.id === id; })[0]; }
    function park(t) { var s = P.parks[t.slot]; t.x = s.x; t.z = s.z; t.head = s.turn; t.v = 0; t.st = 'parked'; t.leg = null; }
    function weight(h) { return (h.logs || 0) + (h.fresh || 0) * 0.5; }

    // ---- Getting about ----
    function dark() { return 1 - Y.dark * 0.22; }
    // Once there's a workbench everyone has snowshoes of their own
    function shod() { return !!Y.built.bench && Y.month > 4.6 && Y.month < 10.4; } T.shod = shod;
    function strides(c, x, z, ux, uz) { // metres a second on foot
      var s = F.sink(x + ux * 0.6, z + uz * 0.6, shod() ? 0.3 : 0.78), v = (c.has.logs > 3 ? 1.28 : 1.45) / (1 + Math.pow(s / 0.34, 1.5) * 0.75), g = F.grade(x, z, ux, uz); return Math.max(0.22, v / (1 + Math.max(0, g) * 1.6 + Math.max(0, -g) * 0.4) * (1 - Y.storm * 0.42) * dark() * (c.hungry ? 0.75 : 1) * (c.poorly ? 0.6 : 1));
    }
    // Under the wheels, where the last truck packed it, not down the middle
    function ruts(t, x, z) { var c = Math.cos(t.head) * 0.78, s = Math.sin(t.head) * 0.78; return (F.sink(x + c, z + s, 0.84) + F.sink(x - c, z - s, 0.84)) / 2; }
    function rolling(t, x, z, top) { return Math.max(0.5, top / (1 + Math.pow(ruts(t, x, z) / 0.26, 1.5)) * (1 - Y.storm * 0.35) * dark()); }
    // Moves something along a line of points. how(x, z, ux, uz) gives the speed. Returns the time left over once it's there
    function along(o, leg, dt, how, did) {
      while (dt > 1e-6) {
        var a = leg.p[leg.i], b = leg.p[leg.i + 1]; if (!b) return dt; var l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.01) { leg.i++; leg.d = 0; continue; } var ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, v = how(o.x, o.z, ux, uz, leg), ds = Math.min(1, l - leg.d, v * dt); leg.d += ds; dt -= ds / v; o.x = a[0] + ux * leg.d; o.z = a[1] + uz * leg.d; o.v = v; if (did) did(ux, uz, ds); if (leg.d >= l - 1e-4) { leg.i++; leg.d = 0; }
      } return 0;
    }
    function on(p, i, d) { // a point d metres further along (or back) from where a leg has got to
      while (d > 0 && i < p.p.length - 1) { var l = Math.hypot(p.p[i + 1][0] - p.p[i][0], p.p[i + 1][1] - p.p[i][1]); if (d <= l) { var k = d / (l || 1); return [p.p[i][0] + (p.p[i + 1][0] - p.p[i][0]) * k, p.p[i][1] + (p.p[i + 1][1] - p.p[i][1]) * k]; } d -= l; i++; } return p.p[Math.min(i, p.p.length - 1)];
    }
    // Which cabin someone is standing in, and a spot in it. In and out is by the door
    function room(c) { return R.IDS.filter(function (k) { return Y.built[k] && R.within(P.plots[k], c.x, c.z); })[0] || null; } T.room = room;
    function inn(k, p) { return R.at(P.plots[k], p); }
    function off(c, p, then) { c.act = null; c.hide = null; c.abed = false; c.sit = -1; c.leg = Math.hypot(p[p.length - 1][0] - c.x, p[p.length - 1][1] - c.z) < 0.25 ? null : { p: p, i: 0, d: 0 }; c.then = then || null; if (!c.leg) arrive(c); }
    function go(c, x, z, then) { var k = room(c), o = k && inn(k, R.S.out); off(c, k ? [[c.x, c.z], inn(k, R.S.door)].concat(F.path(o[0], o[1], x, z)) : F.path(c.x, c.z, x, z), then); }
    function into(c, k, p, then) { var q = inn(k, p), o = inn(k, R.S.out); if (room(c) === k) return off(c, [[c.x, c.z], q], then); var from = room(c), a = from ? inn(from, R.S.out) : [c.x, c.z]; off(c, (from ? [[c.x, c.z], inn(from, R.S.door)] : []).concat(F.path(a[0], a[1], o[0], o[1]), [inn(k, R.S.door), q]), then); }
    function arrive(c) { c.leg = null; c.act = c.then; c.then = null; if (!c.act) c.v = 0; }
    // A spot an arm's length from something, on the side they're coming from
    function near(c, x, z, r) { var dx = c.x - x, dz = c.z - z, l = Math.hypot(dx, dz) || 1; return [x + dx / l * r, z + dz / l * r]; }
    // By truck. The front follows the line, and it backs out of where it's parked
    function wheel(t, leg, dt, top) {
      // If the Jeep has been left in the way, they go round it
      if (jeep && !jeep.on && Math.abs(jeep.v) < 0.1 && blocked(t)) { t.held = (t.held || 0) + dt; if (t.held > 3) { t.held = 0; F.around = jeep; var i = leg.i + 1, far = 0; while (i < leg.p.length - 1 && (far < 16 || Math.hypot(leg.p[i][0] - jeep.x, leg.p[i][1] - jeep.z) < 7)) { far += Math.hypot(leg.p[i + 1][0] - leg.p[i][0], leg.p[i + 1][1] - leg.p[i][1]); i++; } leg.p = F.path(t.x, t.z, leg.p[i][0], leg.p[i][1], 1.15).concat(leg.p.slice(i + 1)); leg.i = 0; leg.d = 0; leg.back = false; leg.free = 5; F.around = null; } } else t.held = 0;
      var left = along(t, leg, dt, function (x, z) { var done = 0; if (leg.i === 0 && leg.back) return 1.8; var end = 0; for (var i = leg.i; i < leg.p.length - 1 && end < 30; i++) end += Math.hypot(leg.p[i + 1][0] - leg.p[i][0], leg.p[i + 1][1] - leg.p[i][1]); end -= leg.d; var want = Math.min(rolling(t, x, z, top), 1.4 + end * 0.45, leg.free > 0 ? 2 : blocked(t) ? 0.02 : 99); t.w = (t.w || 0) + clamp(want - (t.w || 0), -9 * Math.min(dt, 0.2), 2.6 * Math.min(dt, 0.2)); return Math.max(0.02, t.w); }, function (ux, uz, ds) { t.roll = (t.roll || 0) + (leg.back && leg.i === 0 ? -ds : ds); F.wheels(t.x, t.z, t.head, ds, t); });
      if (!(leg.back && leg.i === 0)) { var A = on(leg, leg.i, leg.d + 2.2), dx = A[0] - t.x, dz = A[1] - t.z; if (Math.hypot(dx, dz) > 0.5) t.head += wrap(Math.atan2(dx, -dz) - t.head) * Math.min(1, dt * 2.4); } if (!leg.p[leg.i + 1]) t.v = t.w = 0; if (leg.free > 0) leg.free -= dt; return left;
    }
    // Never drive into the Jeep, into you, or into the truck in front
    var jeep = null, you = null; function blocked(t) { if (t.st === 'out' && Y.crew.some(function (q) { var o = q.ride === q.id && Y.trucks[q.id]; if (!o || o === t || !o.leg || Math.cos(o.head - t.head) < 0.3) return false; var dx = o.x - t.x, dz = o.z - t.z, a = dx * Math.sin(t.head) - dz * Math.cos(t.head); return a > 0.5 && a < 8 && Math.abs(-dx * Math.cos(t.head) - dz * Math.sin(t.head)) < 2.4; })) return true; var fx = Math.sin(t.head), fz = -Math.cos(t.head); return [jeep, you].some(function (o) { if (!o) return false; var dx = o.x - t.x, dz = o.z - t.z, a = dx * fx + dz * fz, b = Math.abs(dx * fz - dz * fx); return a > 0 && a < 6.4 && b < 2.1; }); }

    // ---- The day's work ----
    function hands(c) { return c.hungry ? 1.7 : 1; }
    function used() { var o = {}; Y.crew.forEach(function (c) { if (c.tree) o[c.tree.id] = 1; (c.more || []).forEach(function (t) { o[t.id] = 1; }); }); return o; }
    function light() { return (TO - Y.hour) * HOUR; }
    // A storm that would get here before they're home
    function soon(c) { return !!Y.coming && Y.coming < Math.hypot(c.x, c.z) / 1.15 + 6; }
    // Is there time to go that far and back, before dark and before the weather that's on its way?
    function time(c, need) { return Y.hour >= FROM && Y.hour < TO && need < light() + 25 && Y.storm < 0.15 && !(Y.coming && Y.coming < need); }
    function pile() { return Y.built.shed ? P.plots.shed : P.plots.pile; }
    function stack(c) { var h = pile(), a = Math.atan2(h.z, h.x), n = c.slot * 0.5 - 1, r = h.r + 0.55, q = [h.x - Math.cos(a + n * 0.7) * r, h.z - Math.sin(a + n * 0.7) * r]; go(c, q[0], q[1], { do: 'stack', left: 2.2, face: [h.x, h.z] }); }
    function put(c) { var h = P.plots.store, a = Math.atan2(h.z, h.x) + (c.slot % 3 - 1) * 0.5, r = h.r + 0.6; go(c, h.x - Math.cos(a) * r, h.z - Math.sin(a) * r, { do: 'put', left: 1.6, face: [h.x, h.z] }); }
    function chop(c, t) { c.tree = t; var q = near(c, t.x, t.z, t.r + 0.95); go(c, q[0], q[1], { do: 'chop', left: 10.5 * hands(c) * (c.does === 'carpenter' ? 0.68 : 1), face: [t.x, t.z] }); }
    function wood(c) {
      if (c.has.logs) { if (c.more && c.more.length && Y.storm < 0.15 && !soon(c) && light() > 40) return chop(c, c.more.shift()); return stack(c); }
      if (Y.store.logs >= Y.room()) return idle(c); var skip = used(), t = F.trees(c.x, c.z, function (id) { return skip[id]; }); if (!t.length) { c.none = 'Stopped: there are no trees left within reach'; return idle(c); } c.none = null; var d = Math.hypot(t[0].x, t[0].z); if (!time(c, d * 2 / 1.3 + 14)) return idle(c, true);
      // Far from camp it's worth bringing back two trees' worth
      c.more = []; if (d > (c.does === 'carpenter' ? 20 : 48)) { var u = F.trees(t[0].x, t[0].z, function (id) { return skip[id] || id === t[0].id; }).filter(function (q) { return q.d < 34; }); if (u.length) c.more = [u.sort(function (a, b) { return a.d - b.d; })[0]]; } c.set = Y.t; chop(c, t[0]);
    }
    function pick(c) { // berries, one bush after another. False if there are none to be had
      var best = -1, low = 1e9; F.bushes.forEach(function (b, i) { if (!F.ripe(i, Y.t) || Y.crew.some(function (q) { return q !== c && q.bush === i; })) return; var d = Math.hypot(b.x - c.x, b.z - c.z) + (c.has.fresh ? Math.hypot(b.x, b.z) * 0.5 : 0); if (d < low) { low = d; best = i; } }); if (best < 0 || !time(c, (Math.hypot(F.bushes[best].x, F.bushes[best].z) + low) / 1.35 + 14)) return false;
      var b = F.bushes[best], q = near(c, b.x, b.z, 1.0); c.bush = best; go(c, q[0], q[1], { do: 'pick', left: 9 * hands(c), face: [b.x, b.z] }); return true;
    }
    function bites(c) { var ice = Y.month > 5.4 && Y.month < 9.8; return (c.does === 'angler' ? 11.5 : 19) * (ice ? 1.45 : 1) * hands(c); }
    // How long the drive to the pool takes with the snow as it lies now, tried every so often along the way
    var way = null; function trip() {
      if (way && Y.t - way.t < 40) return way; var p = F.road('water', P.pool.x, P.pool.z), far = F.long(p), sec = 0, n = 0, d = 0; for (var i = 1; i < p.length; i++) { var l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); d += l; if (d > 30 || i === p.length - 1) { var ux = (p[i][0] - p[i - 1][0]) / (l || 1), uz = (p[i][1] - p[i - 1][1]) / (l || 1); sec += d / rolling({ head: Math.atan2(ux, -uz) }, p[i][0], p[i][1], 9.5); d = 0; n++; } }
      way = { t: Y.t, far: far, sec: sec * 1.06 + 8, top: far / Math.max(1, sec) }; return way;
    } T.trip = trip;
    function fishing(c) { // The pool is far, so they go by truck. In deep snow the first one breaks the trail, the rest follow in its tracks, and if there's no getting back by dark they sleep in the trucks and come home with a bigger catch
      var t = Y.trucks[c.id], D = trip(), h = Y.hour, there = D.sec, back = D.sec * (F.real ? 0.55 : 0.6), bait = bites(c) * 2 + 20; if (!t || Y.storm > 0.1) return false; if (Y.coming && Y.coming < there + back + bait) { c.none = 'Staying in: a storm is coming'; return false; } var day = there + back + bait * (there > 90 ? 2 : 1) < light() + 25 && h >= FROM, night = !day && h >= FROM - 0.5 && there < (TO + 1.5 - h) * HOUR && h < 14;
      if (!day && !night) { c.none = 'Too late to set off for the pool today. They’ll go at first light'; return false; } c.none = null;
      if (t.st !== 'parked' || !t.runs) { // no truck of their own that runs, so they ride with somebody who's going
        var d = Y.crew.filter(function (q) { var a = q.act || q.then; return q !== c && q.job === 'food' && !q.poorly && a && a.do === 'in' && !q.with && Y.crew.filter(function (o) { return o.with === q.id; }).length < 2; })[0]; if (!d) { c.none = Y.crew.some(function (q) { return q !== c && q.job === 'food' && Y.trucks[q.id].runs; }) ? 'Waiting for a ride to the pool' : 'Stopped: the pool is too far to walk to, and ' + (t.runs ? 'their truck isn’t here' : 'their truck won’t run' + mended(t)); return false; }
        c.with = d.id; c.road = night; var w = Y.trucks[d.id]; go(c, w.x + Math.cos(w.head) * 1.5, w.z + Math.sin(w.head) * 1.5, { do: 'hop', left: 40 }); return true;
      }
      c.with = null; c.road = night; go(c, t.x - Math.cos(t.head) * 1.5, t.z - Math.sin(t.head) * 1.5, { do: 'in', left: 1.2 + (Y.crew.some(function (q) { return q !== c && q.job === 'food' && !q.poorly && !Y.trucks[q.id].runs && !q.with; }) ? 6 : 0), far: there }); return true;
    }
    // A truck that won't run. Left to themselves its owner gets it going in a while. Anyone with a hammer and three scrap can do it now, and whoever knows engines is quickest
    T.mend = function (id, s) { var t = Y.trucks[id]; if (!t || t.runs || t.st !== 'parked') return false; if (!t.fix) { if (Y.store.scrap < 3) return false; Y.store.scrap -= 3; t.fix = { left: 40, work: 40 }; } t.fix.left -= s; if (t.fix.left <= 0) { t.runs = true; t.fix = null; tell('fixed', { name: lost(id).name }); } return true; };
    function broken() { return Y.crew.filter(function (q) { var t = Y.trucks[q.id]; return t && t.st === 'parked' && !t.runs && (t.fix || Y.store.scrap >= 3); })[0]; }
    function mend(c, q) { var t = Y.trucks[q.id], s = c.slot % 2 ? 0.75 : -0.75; go(c, t.x + Math.sin(t.head) * 2.5 + Math.cos(t.head) * s, t.z - Math.cos(t.head) * 2.5 + Math.sin(t.head) * s, { do: 'mend', id: q.id, left: 1e9, face: [t.x + Math.sin(t.head), t.z - Math.cos(t.head)] }); }
    function car(c) { return Y.trucks[c.with || c.id]; } function riders(id) { return Y.crew.filter(function (q) { return q.with === id; }); }
    function mended(t) { return t.fixed ? '. They’ll have it going on day ' + (Math.floor(t.fixed / DAY) + 1) + ', or fix it now with 3 scrap' : ''; }
    function food(c) {
      if (c.has.fresh) { if (Y.month < 5 && c.has.fresh < 6 && Y.storm < 0.15 && !soon(c) && pick(c)) return; c.bush = -1; return put(c); } c.bush = -1; c.none = null; if (c.does !== 'angler' && Y.month < 5 && pick(c)) return; if (fishing(c)) return; if (c.does === 'angler' && Y.month < 5 && pick(c)) return; if (!c.none && Y.hour < 15 && Y.hour > FROM + 1 && Y.storm < 0.15 && !Y.coming && !c.set0) c.none = null; idle(c, true);
    }
    function site(id) { var k = YEAR.MAKE[id].gear ? 'bench' : id, b = P.plots[k]; return b ? { x: b.at ? b.at[0] : b.x, z: b.at ? b.at[1] : b.z, r: b.at ? 0.5 : b.r } : null; }
    // Whichever has nobody on it yet, and of those the one nearest done
    function build(c) {
      if (Y.hour < FROM || Y.hour > TO || Y.storm > 0.5) return idle(c); if (!Y.sites.length) { var bk = broken(); return bk ? mend(c, bk) : idle(c); } var best = null, low = 1e9; Y.sites.forEach(function (m) { var on = Y.crew.filter(function (q) { var a = q.act || q.then; return q !== c && a && a.do === 'build' && a.id === m.id; }).length, v = on * 1000 + m.left; if (site(m.id) && v < low) { low = v; best = m; } }); if (!best) return idle(c);
      var s = site(best.id), a = Math.atan2(-s.z, -s.x) + ((c.slot * 0.83) % 2.2 - 1.1), r = s.r + 0.75; go(c, s.x + Math.cos(a) * r, s.z + Math.sin(a) * r, { do: 'build', left: 1e9, face: [s.x, s.z], id: best.id });
    }
    // Which fire wants logs. The stoves come first when it's cold. The campfire is for meals in mild weather, for anyone without a bed when it isn't, and for company when there's wood to spare
    function wants() {
      var cold = Y.temp < 8, r = Object.keys(Y.rooms).filter(function (k) { return cold && Y.rooms[k].left < 5 * HOUR && (k === 'cabin' || Y.crew.some(function (c) { return c.bed && c.bed[0] === k; })); }).sort(function (a, b) { return Y.rooms[a].left - Y.rooms[b].left; })[0]; if (r) return r;
      if (Y.temp > 7) return Y.fire.left < 0.8 * HOUR && !Y.resting() ? 'fire' : null; var open = !Y.built.cabin || Y.crew.some(function (c) { return !c.bed; }) || (Y.store.logs > Y.room() * 0.45 && Y.hour > FROM - 1 && Y.hour < TO && Y.storm < 0.3); return open && Y.fire.left < (Y.built.cabin && Y.crew.every(function (c) { return c.bed; }) ? 1.5 : 5) * HOUR ? 'fire' : null;
    } T.wants = wants;
    function fire(c) { // logs come off the pile, two at a time
      var need = wants(); if (c.has.logs) { var w = c.for && (c.for === 'fire' || Y.rooms[c.for]) ? c.for : need || 'fire'; if (w !== 'fire') return into(c, w, R.S.stove, { do: 'feed', left: 1.4, at: w, face: inn(w, R.S.oven) }); var q = near(c, 0, 0, 1.15); return go(c, q[0], q[1], { do: 'feed', left: 1.4, at: 'fire', face: [0, 0] }); } if (need && Y.store.logs >= 1) { c.for = need; var h = pile(), p = near(c, h.x, h.z, h.r + 0.5); return go(c, p[0], p[1], { do: 'fetch', left: 1.1, face: [h.x, h.z] }); } idle(c);
    }
    // With nothing to do: by the fire, in the cabin, or asleep
    function idle(c, wait) {
      var night = Y.dark > 0.6, late = Y.hour > 21.5 || Y.hour < 6, bad = Y.storm > 0.55; c.wait = !!wait; var t = Y.trucks[c.id];
      // Indoors: by the stove, at the table or on a bunk until it's late, and then in bed
      if (c.bed && (night || bad || late || c.poorly)) {
        var k = c.bed[0], n = c.bed[1], bed = late || c.poorly; if (c.hide === k && !!c.abed === bed) return; if (bed) return into(c, k, R.S.beside[n], { do: 'inside', left: 0.5, into: k, bed: true }); var s = R.S.rest[n]; return into(c, k, s.at, { do: 'inside', left: 0.3, into: k, face: inn(k, s.face) });
      }
      if (!c.bed && (late || bad) && (c.job !== 'fire' || bad)) { if (c.hide === 'tent') return; var tp = P.tents[c.slot], o = R.at(tp, [0, -1.75]); return go(c, o[0], o[1], { do: 'inside', left: 0.7, into: 'tent', face: [tp.x, tp.z] }); }
      var a = 1.1 + c.slot * 0.83, r = c.job === 'fire' ? 1.75 : 2.9, x = Math.cos(a) * r, z = Math.sin(a) * r; if (c.hide || Math.hypot(c.x - x, c.z - z) > 0.6) { return go(c, x, z, { do: 'stand', left: 3 + (c.slot * 1.7) % 3, face: [0, 0] }); } c.act = { do: 'stand', left: 3 + (c.slot * 1.7) % 3, face: [0, 0] };
    }
    function finish(c, a) {
      var W = Y.store; c.act = null;
      if (a.do === 'chop') { var t = c.tree; c.tree = null; if (t && F.standing(t)) { F.fell(t, c); c.has.logs = (c.has.logs || 0) + 3; } } // if somebody else had it first, they look for the next one
      else if (a.do === 'stack') { var n = Math.min(c.has.logs, Math.max(0, Y.room() + 6 - W.logs)); W.logs += n; Y.count.logs += n; Y.book('cut', n); c.has.logs = 0; c.trips = (c.trips || 0) + 1; }
      else if (a.do === 'put') { W.fresh += c.has.fresh; Y.book('found', c.has.fresh); c.has.fresh = 0; }
      else if (a.do === 'pick') { if (F.ripe(c.bush, Y.t)) { F.pick(c.bush, Y.t); c.has.fresh = (c.has.fresh || 0) + 2; } c.bush = -1; }
      else if (a.do === 'fetch') { if (W.logs >= 1) { var k = Math.min(2, Math.floor(W.logs)); W.logs -= k; c.has.logs = k; } }
      else if (a.do === 'feed') { var H = Y.hearth(a.at || 'fire'); if (H.left <= 0) tell('lit', { name: c.name, where: a.at || 'fire' }); H.left = Math.min(YEAR.KEEP, H.left + YEAR.LOG * c.has.logs); c.for = null; Y.book('burned', c.has.logs); c.has.logs = 0; }
      else if (a.do === 'inside') { c.hide = a.into; c.abed = !!a.bed; }
      else if (a.do === 'hop') { c.with = null; } // they never came
      else if (a.do === 'in' && !a.late && riders(c.id).some(function (q) { return Math.hypot(q.x - c.x, q.z - c.z) > 4.5; })) { c.act = { do: 'in', left: 4, far: a.far, late: (a.wait || 0) > 6, wait: (a.wait || 0) + 1 }; }
      else if (a.do === 'in') { riders(c.id).forEach(function (q) { q.leg = q.act = q.then = null; q.ride = c.id; q.hide = 'ride'; q.home = a.far; }); var tr = Y.trucks[c.id], s = P.parks[tr.slot], way = F.road('water', P.pool.x, P.pool.z), g = way.slice(Math.min(way.length - 2, 6)); c.ride = c.id; c.hide = 'ride'; tr.st = 'out'; tr.leg = { p: [[tr.x, tr.z], [s.mx, s.mz]].concat(F.path(s.mx, s.mz, g[0][0], g[0][1], 1.15).slice(1), g.slice(1)), i: 0, d: 0, back: true, out: true }; c.home = a.far; }
      else if (a.do === 'fish') { c.has.fresh = (c.has.fresh || 0) + 1; }
      else if (a.do === 'board' && c.with) { c.ride = c.with; c.hide = 'ride'; }
      else if (a.do === 'board' && !a.late && riders(c.id).some(function (q) { return q.ride !== c.id; })) { riders(c.id).forEach(function (q) { if (!q.ride && !(q.then && q.then.do === 'board') && !(q.act && q.act.do === 'board')) q.off = true; }); c.act = { do: 'board', left: 3, late: (a.wait || 0) > 10, wait: (a.wait || 0) + 1 }; }
      else if (a.do === 'board') { riders(c.id).forEach(function (q) { q.leg = q.act = q.then = null; q.ride = c.id; q.hide = 'ride'; }); var t2 = Y.trucks[c.id], s2 = P.parks[t2.slot], w2 = F.road('water', P.pool.x, P.pool.z).reverse(), g2 = w2.slice(0, w2.length - 6), e = g2[g2.length - 1]; c.ride = c.id; c.hide = 'ride'; t2.leg = { p: [[t2.x, t2.z]].concat(g2.slice(2), F.path(e[0], e[1], s2.mx, s2.mz, 1.15).slice(1), [[s2.x, s2.z]]), i: 0, d: 0 }; }
    }
    // What next? Anyone carrying something brings it home first
    function next(c) {
      if (c.ride) return; var out = Math.hypot(c.x, c.z) > 26, t = Y.trucks[c.id];
      var v = car(c); if (v && v.st === 'out' && Math.hypot(c.x - P.pool.x, c.z - P.pool.z) < 40) { // at the pool
        var home = trip().sec, full = c.road ? 11 : 7, b = v.x - Math.cos(v.head) * 1.5 * (c.with ? -1 : 1), e = v.z - Math.sin(v.head) * 1.5 * (c.with ? -1 : 1), night = Y.hour > TO + 0.6 || Y.hour < FROM - 0.6, stay = c.road || light() < home * 0.75; if (Y.storm > 0.1 || (night && stay)) { if (c.hide === 'truck') return; return go(c, b, e, { do: 'inside', left: 0.8, into: 'truck' }); }
        var off = c.off || weight(c.has) >= full || c.poorly || c.job !== 'food' || (light() > home + 10 ? Y.hour > 13 && c.nights : light() < home + 25 && !stay && !c.road) || (Y.coming && Y.coming < home + 20); if (Y.coming && Y.coming < home) off = false; if (off && light() < home) off = false;
        if (!off) { c.act = { do: 'fish', left: bites(c) * (0.75 + 0.5 * Math.abs(Math.sin(Y.t * 7.7 + c.slot))), face: [P.pool.x, P.pool.z] }; return; } c.off = false;
        return go(c, b, e, { do: 'board', left: 1.2 });
      }
      if (c.has.logs && c.job !== 'fire' && !(c.job === 'wood' && !c.poorly)) return stack(c); if (c.has.fresh && !(c.job === 'food' && !c.poorly)) return put(c); if (c.poorly || Y.over) return idle(c); if (c.job === 'fire') return fire(c); if (c.job === 'rest') return idle(c);
      if (Y.hour < FROM || Y.hour > TO || Y.storm > 0.5) { if (c.has.logs) return stack(c); if (c.has.fresh) return put(c); return idle(c); } if (out && Y.storm > 0.15 && !c.has.logs && !c.has.fresh) return idle(c);
      if (c.job === 'wood') wood(c); else if (c.job === 'food') food(c); else if (c.job === 'build') build(c); else idle(c);
    }
    function live(c, dt) {
      if (c.x === undefined || c.x === null) { var a = 1.1 + c.slot * 0.83; c.x = Math.cos(a) * 2.9; c.z = Math.sin(a) * 2.9; c.yaw = 0; } var guard = 0, spent = dt; c.v = 0;
      while (dt > 1e-6 && guard++ < 40) {
        if (c.ride && c.ride !== c.id) { // in somebody else's truck
          var o = Y.trucks[c.ride]; c.x = o.x; c.z = o.z; if (o.leg) return; c.ride = null; c.hide = null; c.nights = 0; if (Math.hypot(o.x, o.z) < 60) { c.with = null; c.x = o.x + Math.cos(o.head) * 1.5; c.z = o.z + Math.sin(o.head) * 1.5; } else { var n0 = c.slot % 4, a0 = Math.atan2(P.pool.sz - P.pool.z, P.pool.sx - P.pool.x) + (n0 - 1.5) * 0.42; c.x = o.x + Math.cos(o.head) * 1.5; c.z = o.z + Math.sin(o.head) * 1.5; go(c, P.pool.x + Math.cos(a0) * 3.2, P.pool.z + Math.sin(a0) * 3.2, null); } continue;
        }
        if (c.ride) { var t = Y.trucks[c.ride]; if (!t.leg) { c.ride = null; c.hide = null; continue; } if (t.leg.out && (Y.storm > 0.1 || (Y.coming && Y.coming < Math.hypot(t.x, t.z) / 5 + 6))) { /* a storm on the way out: turn round and come home the way they went */ var home = t.leg.p.slice(0, t.leg.i + 1).reverse(); t.leg = { p: [[t.x, t.z]].concat(home), i: 0, d: 0 }; } dt = wheel(t, t.leg, dt, 9.5); c.x = t.x; c.z = t.z; if (!t.leg.p[t.leg.i + 1]) { t.leg = null; t.v = 0; c.ride = null; c.hide = null; c.nights = 0; way = null; c.x = t.x - Math.cos(t.head) * 1.5; c.z = t.z - Math.sin(t.head) * 1.5; if (Math.hypot(t.x, t.z) < 60) { t.st = 'parked'; } else { var n = c.slot % 4, tn = Math.atan2(P.pool.sz - P.pool.z, P.pool.sx - P.pool.x) + (n - 1.5) * 0.42; go(c, P.pool.x + Math.cos(tn) * 3.2, P.pool.z + Math.sin(tn) * 3.2, null); } } continue; }
        if (c.leg) { // turn for home if the weather breaks while they're on the way out
          if (c.then && (c.then.do === 'chop' || c.then.do === 'pick') && (Y.storm > 0.3 || soon(c)) && Math.hypot(c.x, c.z) > 26) { c.tree = null; c.bush = -1; c.more = []; c.leg = null; c.then = null; if (!c.caught && Y.storm > 0.3) { c.caught = true; tell('caught', { name: c.name }); } c.has.logs ? stack(c) : c.has.fresh ? put(c) : idle(c); continue; }
          dt = along(c, c.leg, dt, function (x, z, ux, uz) { return strides(c, x, z, ux, uz); }, function (ux, uz, ds) { var way = Math.atan2(ux, -uz); c.yaw += wrap(way - c.yaw) * Math.min(1, ds * 2.6); c.gone = (c.gone || 0) + ds; c.trod = (c.trod || 0) + ds; if (c.trod > 0.7) { c.trod = 0; c.foot = -(c.foot || 1); F.press(c.x, c.z, ux, uz, c.foot, shod()); } }); if (!c.leg.p[c.leg.i + 1]) arrive(c); continue;
        }
        if (c.act) {
          var A = c.act; if (A.face) c.yaw += wrap(Math.atan2(A.face[0] - c.x, -(A.face[1] - c.z)) - c.yaw) * Math.min(1, spent * 5); if (A.do === 'build' && (!Y.site(A.id) || c.job !== 'build' || Y.hour > TO || Y.storm > 0.5)) { c.act = null; continue; }
          if (A.do === 'mend' && (c.job !== 'build' || Y.hour > TO || Y.storm > 0.5 || Y.sites.length || !T.mend(A.id, Math.min(dt, 1) * (c.id === 'mechanic' ? 2 : c.does === 'carpenter' ? 1.5 : 1)))) { c.act = null; continue; } if (A.do === 'fish' && Y.storm > 0.3) { c.act = null; continue; } var u = Math.min(dt, A.left); A.left -= u; dt -= u; A.t = (A.t || 0) + u; if (A.do === 'build') { Y.lend(u, c.does === 'carpenter' ? 1.5 : 1, A.id); continue; } if (A.left <= 1e-6) finish(c, A); continue;
        }
        if (c.hide && c.hide !== 'ride') { // stay in until there's a reason to come out
          var away = c.hide === 'truck' && Math.hypot(c.x, c.z) > 60, up = !c.poorly && Y.hour > 6.6 && Y.hour < 21.5 && Y.storm < 0.5 && !(c.bed && Y.dark > 0.6), stir = c.job === 'fire' && !c.poorly && Y.store.logs >= 1 && wants(), turn = c.bed && c.hide === c.bed[0] && !!c.abed !== (Y.hour > 21.5 || Y.hour < 6 || c.poorly); if (away) { if (Y.hour < FROM - 0.4 || Y.hour > TO || Y.storm > 0.08) return; c.nights = (c.nights || 0) + 1; c.hide = null; next(c); continue; } if (!up && !stir && !turn && !(c.bed && c.hide === 'tent')) return; if (stir && Y.dark > 0.6 && Y.crew.some(function (q) { return q !== c && q.job === 'fire' && !q.poorly && !q.hide; })) return; c.hide = null; c.abed = false; }
        next(c); if (!c.leg && !c.act && !c.ride && !c.hide) return;
      }
    }

    // ---- Following you home ----
    // The Jeep leaves a line of points behind it, and they drive along that same line, so in deep snow they use the trail it broke
    T.lead = function (j, me) { jeep = j; you = me && !me.riding ? me : null; var L = Y.trail, n = L.length; if (!Y.line.length) { if (n > 60) L.splice(0, n - 60); n = L.length; } if (!n || Math.hypot(j.x - L[n - 1][0], j.z - L[n - 1][1]) > 1.1) { if (j.v < -0.3 && n > 3) { var most = Y.line.reduce(function (m, id) { return Math.max(m, Y.trucks[id].k || 0); }, 0); while (L.length > Math.max(3, most + 3) && Math.hypot(j.x - L[L.length - 2][0], j.z - L[L.length - 2][1]) < Math.hypot(L[L.length - 1][0] - L[L.length - 2][0], L[L.length - 1][1] - L[L.length - 2][1]) + 0.6) L.pop(); } L.push([+j.x.toFixed(2), +j.z.toFixed(2)]); }
      if (n > 40 && Y.line.length) { var low = Y.line.reduce(function (m, id) { var t = Y.trucks[id]; return t.st === 'follow' && !t.leg ? Math.min(m, Math.floor(t.k)) : m; }, n), cut = Math.min(low - 8, n - 30); if (cut > 40 && !Y.line.some(function (id) { return Y.trucks[id].leg && Y.trucks[id].st === 'follow'; })) { L.splice(0, cut); Y.line.forEach(function (id) { if (Y.trucks[id].k !== undefined) Y.trucks[id].k -= cut; }); } } };
    function gapTo(k) { var L = Y.trail, d = 0, i = Math.floor(k); if (i >= L.length - 1) return Math.hypot(jeep.x - L[L.length - 1][0], jeep.z - L[L.length - 1][1]); d = Math.hypot(L[i + 1][0] - L[i][0], L[i + 1][1] - L[i][1]) * (1 - (k - i)); for (i++; i < L.length - 1; i++) d += Math.hypot(L[i + 1][0] - L[i][0], L[i + 1][1] - L[i][1]); return d + Math.hypot(jeep.x - L[L.length - 1][0], jeep.z - L[L.length - 1][1]); }
    function spot(k) { var L = Y.trail, i = clamp(Math.floor(k), 0, L.length - 1), a = L[i], b = L[i + 1] || [jeep.x, jeep.z], f = clamp(k - i, 0, 1); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; }
    function shift(k, d) { var L = Y.trail, s = d < 0 ? -1 : 1; d = Math.abs(d); for (var n = 0; n < 400 && d > 1e-4; n++) { var i = s > 0 ? Math.floor(k) : Math.ceil(k) - 1; if (i < 0 || i >= L.length - 1) return clamp(k, 0, L.length - 1); var l = Math.hypot(L[i + 1][0] - L[i][0], L[i + 1][1] - L[i][1]) || 0.01, room = s > 0 ? (i + 1 - k) * l : (k - i) * l; if (d < room) return k + s * d / l; d -= room; k = s > 0 ? i + 1 : i; } return k; }
    // tow: on a rope behind the Jeep, for a truck that can't drive
    T.join = function (id) {
      var p = lost(id), t = Y.trucks[id]; if (!p || p.home || p.aboard || t.st !== 'lost' || !jeep) return false; p.aboard = true; t.v = t.w = 0; t.stuck = false; t.told = 0; t.since = Y.t; if (p.broken || p.noCan) { t.st = 'tow'; t.runs = !p.broken; Y.line.unshift(id); }
      else { t.st = 'follow'; Y.line.push(id); var L = Y.trail, best = 0, low = 1e9; for (var i = Math.max(0, L.length - 60); i < L.length; i++) { var d = Math.hypot(L[i][0] - t.x, L[i][1] - t.z) - i * 0.02; if (d < low) { low = d; best = i; } } t.k = best; t.leg = { p: F.path(t.x, t.z, L[best][0], L[best][1], 1.0), i: 0, d: 0 }; } tell('found', { name: p.name, says: p.says, tow: t.st === 'tow', noCan: !!p.noCan && !p.broken }); return true;
    };
    T.towing = function () { return Y.line.some(function (id) { return Y.trucks[id].st === 'tow'; }); };
    function parked(id) { var t = Y.trucks[id], p = lost(id), W = Y.store; park(t); Y.line = Y.line.filter(function (q) { return q !== id; }); if (!p || p.home) return; Object.keys(p.cargo).forEach(function (k) { W[k] = (W[k] || 0) + p.cargo[k]; }); if (!p.noCan) W.fuel++; var got = p.cargo; p.cargo = {}; Y.arrive(id, got); var c = person(id); if (c) { c.x = t.x - Math.cos(t.head) * 1.5; c.z = t.z - Math.sin(t.head) * 1.5; c.yaw = t.head; } t.fixed = Y.t + (p.broken ? DAY : HOUR * 3); }
    function headHome(id, from) { var t = Y.trucks[id], s = P.parks[t.slot]; t.st = 'home'; t.leg = { p: (from || [[t.x, t.z]]).concat(F.path((from ? from[from.length - 1] : [t.x, t.z])[0], (from ? from[from.length - 1] : [t.x, t.z])[1], s.mx, s.mz, 1.15).slice(1), [[s.x, s.z]]), i: 0, d: 0 }; }
    function drive(dt) {
      if (!jeep) return; var ahead = 0, L = Y.trail;
      Y.line.slice().forEach(function (id, n) {
        var t = Y.trucks[id], p = lost(id), close = Math.hypot(t.x, t.z) < 40, sunk;
        if (t.st === 'home') { var slow = p.broken || p.noCan ? 1.7 : 5; wheel(t, t.leg, dt, Math.hypot(t.x, t.z) > 45 ? 9 : slow); if (!t.leg.p[t.leg.i + 1]) parked(id); return; }
        if (t.st === 'tow') {
          var jx = Math.sin(jeep.head), jz = -Math.cos(jeep.head), hx = jeep.x - jx * 1.95, hz = jeep.z - jz * 1.95, fx = t.x + Math.sin(t.head) * 1.95, fz = t.z - Math.cos(t.head) * 1.95, d = Math.hypot(hx - fx, hz - fz), ox = t.x, oz = t.z; t.rope = d; if (d > 3.6) { if (d > 14) { fx = hx - jx * 3.6; fz = hz - jz * 3.6; t.x = fx - jx * 1.95; t.z = fz - jz * 1.95; t.head = jeep.head; } else { fx = hx - (hx - fx) / d * 3.6; fz = hz - (hz - fz) / d * 3.6; var bx = fx - t.x, bz = fz - t.z, l = Math.hypot(bx, bz) || 1; t.head = Math.atan2(bx, -bz); t.x = fx - bx / l * 1.95; t.z = fz - bz / l * 1.95; } }
          var went = Math.hypot(t.x - ox, t.z - oz); t.v = went / dt; t.roll = (t.roll || 0) + went; if (went) F.wheels(t.x, t.z, t.head, went, t); ahead += GAP; if (close && Math.abs(jeep.v) < 0.6 && Math.hypot(jeep.x, jeep.z) < 45) headHome(id); return;
        }
        // Following. First over to your tracks, and then along them
        if (t.leg) { if (blocked(t)) { t.v = t.w = 0; return; } wheel(t, t.leg, dt, 3.2); if (!t.leg.p[t.leg.i + 1]) { t.leg = null; t.v = 1; } return; }
        var far = gapTo(t.k) - ahead, wait = GAP + (n - (Y.line[0] && Y.trucks[Y.line[0]].st === 'tow' ? 1 : 0)) * GAP; far = gapTo(t.k); sunk = ruts(t, t.x, t.z); wait += T.towing() ? GAP : 0; if (T.towing()) wait -= 0;
        // Coming back towards them? They pull over to their right and stop until you're past
        var hx1 = Math.sin(t.head), hz1 = -Math.cos(t.head), dx = jeep.x - t.x, dz = jeep.z - t.z, near1 = Math.hypot(dx, dz), front = dx * hx1 + dz * hz1, meets = near1 < 26 && front > -3 && Math.sin(jeep.head) * hx1 - Math.cos(jeep.head) * hz1 < -0.2 && Math.abs(jeep.v) > 0.4 && jeep.on; if (meets) t.yield = Y.t + 1.2; var give = t.yield > Y.t; t.off = (t.off || 0) + clamp((give ? 2.5 : 0) - (t.off || 0), -dt * 1.6, dt * 2.2);
        if (far > 60 && near1 < 7 && !give) { var q = L.length - 1; for (var i = L.length - 1; i > t.k + 12; i--) if (Math.hypot(L[i][0] - t.x, L[i][1] - t.z) < 5) { t.k = i; break; } if (t.k !== q) far = gapTo(t.k); }
        var top = rolling(t, t.x, t.z, 12.5), pace = Math.max(0, jeep.on ? jeep.v : 0), over = far - wait - pace * 0.75, want = clamp(pace * (over > -4 ? 1 : 0.5) + over * 0.6, far < wait - 1.6 ? -1.8 : 0, top); if (Math.abs(far - wait) < 0.5 && pace < 0.5) want = 0; if (give) want = Math.min(want, (t.off || 0) < 2.2 ? 2 : 0); if (blocked(t) && want > 0) want = 0; if (!give && near1 < 5.4 && front > 0 && jeep.v < -0.2) want = -2.2;
        if (sunk > 0.4) { if (!t.stuck) { t.stuck = true; tell('truck stuck', { name: p.name }); } } else if (sunk < 0.3) t.stuck = false; if (t.stuck) want = 0;
        t.v = t.v + clamp(want - t.v, -8 * dt, 3.4 * dt); var ox2 = t.x, oz2 = t.z; t.k = shift(t.k, t.v * dt); var A = spot(t.k), C1 = spot(shift(t.k, 1.5)), B = spot(shift(t.k, -1.5)), ux = C1[0] - B[0], uz = C1[1] - B[1], ln = Math.hypot(ux, uz); if (ln > 0.6) { t.head += clamp(wrap(Math.atan2(ux, -uz) - t.head), -dt * 2.2, dt * 2.2); } var rx = Math.cos(t.head) * (t.off || 0), rz = Math.sin(t.head) * (t.off || 0); t.x = A[0] + rx; t.z = A[1] + rz; var step = Math.hypot(t.x - ox2, t.z - oz2); t.roll = (t.roll || 0) + step * (t.v < 0 ? -1 : 1); if (step > 1e-4) F.wheels(t.x, t.z, t.head, step, t);
        // Dropped a long way back, and caught up again
        if (near1 > 130 && !t.told) { t.told = 1; tell('behind', { name: p.name, stuck: t.stuck }); } else if (near1 < 50) t.told = 0;
        if (close && Math.hypot(jeep.x, jeep.z) < 46) return headHome(id);
        // If you've gone home without the Jeep, they give it a while and then come in by road
        if (Math.abs(t.v) > 0.3 || jeep.on || !(me0 && Math.hypot(me0.x, me0.z) < 45) || t.stuck) t.since = Y.t; else if (Y.t - t.since > 2 * HOUR && F.homeward) { headHome(id, F.homeward(t.x, t.z)); }
      });
    }
    var me0 = null; T.where = function (me) { me0 = me; };

    T.step = function (dt) {
      Y.crew.forEach(function (c, i) { if (!c.has) c.has = {}; if (c.slot === undefined) c.slot = i; var t = Y.trucks[c.id]; if (t && t.st === 'parked' && !t.runs && t.fixed < Y.t) { t.runs = true; tell('fixed', { name: c.name }); } live(c, dt); if (Y.storm > 0.4 && !c.hide && Math.hypot(c.x, c.z) > 26) { if (!c.caught) { c.caught = true; tell('caught', { name: c.name }); } c.cold = Math.min(14 * HOUR, c.cold + dt * 1.5); } else if (Y.storm < 0.05) c.caught = false; });
      for (var left = dt; left > 1e-6;) { var s = Math.min(0.1, left); left -= s; if (Y.line.length) drive(s); else break; }
    };
    // A new job: drop what they were doing, unless there's something in their arms
    T.told = function (c) { if (c.ride || (Y.trucks[c.id] && Y.trucks[c.id].st === 'out')) return; c.leg = c.act = c.then = null; c.tree = null; c.bush = -1; c.more = []; c.none = null; if (c.hide === 'ride') c.hide = null; };
    T.dig = function (id) { var t = Y.trucks[id]; for (var k = -5; k <= 5; k++) for (var s = -1; s < 2; s++) for (var n = 0; n < 5; n++) F.wheels(t.x + Math.sin(t.head) * k + Math.cos(t.head) * s, t.z - Math.cos(t.head) * k + Math.sin(t.head) * s, t.head, 1); t.stuck = false; };
    // What someone is doing this minute, in a few words
    T.doing = function (c) {
      var t = Y.trucks[c.id], a = c.act || c.then, d = a && a.do, h = Y.hour, W = Y.store, n = weight(c.has), slow = c.hungry ? ', slowly, because they’re hungry' : ''; if (c.poorly) return (c.abed ? 'In bed, too ' : 'Too ') + (c.hungry >= 3 ? 'hungry' : 'cold') + ' to work';
      var tv = car(c), far = tv && tv.st === 'out' && Math.hypot(c.x, c.z) > 60; if (c.hide === 'truck' && far) return (Y.storm > 0.1 ? 'Sitting out the storm in ' : 'Asleep in ') + (c.with ? 'a' : 'their') + ' truck at the pool' + (c.has.fresh ? ', with ' + c.has.fresh + ' fish' : ''); if (d === 'hop') return 'Getting a ride to the pool with ' + (person(c.with) || {}).name; if (c.ride && c.ride !== c.id) return 'Riding with ' + person(c.ride).name + (tv.leg && tv.leg.out ? ' to the pool' : ' home from the pool'); t = tv; if (t && t.st === 'out') return c.ride ? (c.has.fresh ? 'Driving back from the pool with ' + c.has.fresh + ' fish' : t.leg && t.leg.out ? (ruts(t, t.x + Math.sin(t.head) * 2.5, t.z - Math.cos(t.head) * 2.5) > 0.2 && !Y.crew.some(function (q) { var o = q.ride === q.id && Y.trucks[q.id]; return o && o !== t && o.leg && o.leg.out && Math.hypot(o.x - P.pool.x, o.z - P.pool.z) < Math.hypot(t.x - P.pool.x, t.z - P.pool.z); }) ? 'Breaking a trail to the pool through the snow' : 'Driving to the pool to fish') : 'Driving back from the pool') : 'Fishing at the pool' + (c.has.fresh ? ', ' + c.has.fresh + ' so far' : ''); if (d === 'in') return 'Getting ready to drive to the pool';
      function house(k) { return k === 'tent' ? 'their tent' : k === 'cabin' ? 'the cabin' : 'the ' + YEAR.MAKE[k].name.toLowerCase(); } if (c.hide && c.hide !== 'ride' && !c.leg) return (c.abed || (c.hide === 'tent' && (h > 21.5 || h < 6)) ? 'Asleep in ' : 'In ') + house(c.hide) + (Y.storm > 0.3 ? ', out of the storm' : c.abed ? '' : ', in for the night'); if (d === 'inside') return (a.bed ? 'Going to bed' : 'Going into ' + house(a.into)) + (Y.storm > 0.3 ? ', out of the storm' : a.bed ? '' : ' for the night');
      if (d === 'chop') return (c.act ? 'Cutting a tree down' : 'Walking to a tree') + slow; if (d === 'stack') return 'Carrying ' + c.has.logs + ' logs back' + slow; if (d === 'pick') return c.act ? 'Picking berries' : 'Going for berries'; if (d === 'put') return 'Bringing ' + (c.has.fresh || 0) + ' food to the stores'; if (d === 'fetch' || d === 'feed') return 'Getting logs for the fire'; if (d === 'mend') return 'Fixing ' + (a.id === c.id ? 'their' : person(a.id).name + '’s') + ' truck'; if (d === 'build') return 'Building the ' + YEAR.MAKE[a.id].name.toLowerCase() + slow;
      if (c.job === 'fire') return Y.fire.left > 0 || Y.hearths().some(function (k) { return Y.hearth(k).left > 0; }) ? 'Minding the ' + (Y.built.cabin && Y.temp < 8 ? 'stove' : 'fire') : W.logs < 1 ? 'Stopped: there are no logs for the fire' : 'Letting the fire rest until the next meal'; if (c.job === 'rest') return 'Resting'; if (Y.storm > 0.15) return 'Waiting for the storm to pass'; if (h > TO || h < FROM) return 'Done for the day. Starts again at 7 am'; if (c.job === 'build' && !Y.sites.length) { if (broken()) return 'Building'; var ready = Object.keys(YEAR.MAKE).filter(function (k) { return Y.open(k) && Y.stocked(k); })[0]; return 'Stopped: nothing has been started. ' + (ready ? 'You have enough for the ' + YEAR.MAKE[ready].name.toLowerCase() : 'Pick something in Build'); } if (c.job === 'wood' && W.logs >= Y.room()) return 'Stopped: no room for more logs' + (Y.built.shed ? '' : ' until there’s a woodshed'); if (c.none) return c.none;
      if (c.wait) return Y.coming ? 'Staying in: a storm is coming' : 'Done for today: too far to go and be back by dark'; return YEAR.JOBS[c.job] + slow;
    };
    // For the scripted years, which have no roads to follow anyone along
    T.bring = function (id) { var p = lost(id); if (!p || p.home) return false; p.aboard = true; tell('found', { name: p.name, says: p.says }); parked(id); return true; };
    T.F = F; return T;
  }
  return { make: make };
})();
