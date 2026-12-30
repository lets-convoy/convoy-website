// The rules: one person on foot, one truck, and snow that packs down where they've been. No drawing in here.
//   WINTER_SIM.make(land)   sim.step(input) moves everything on by 1/60 of a second. sim.events is what happened in it
// input: { x: right, y: ahead, run, brake, shoes, use }, with x and y from -1 to 1. The person walks the way they look: sim.me.look, set by whoever reads the mouse
// Snow is a share of what fell: `left` is 1 where nobody has been, down to FIRM where it's packed as hard as it goes. The marks people see are drawn from sim.marks.
window.WINTER_SIM = (function () {
  'use strict';
  var DT = 1 / 60, G = 9.8, FIRM = 0.35, EYE = 1.62, FEET = 3.28084;
  var clamp = window.WINTER_LAND.clamp, ease = window.WINTER_LAND.ease;
  var AXLE = 0.99, SIDE = 0.78, CLEAR = 0.42, NOSE = 1.95, HALFWIDE = 0.92, DROOP = 0.2; // The Jeep's wheels, and how far its belly is off the ground they stand on
  function wrap(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }

  // Snow through the year, in metres on open ground. 0 is June 1, and each month is 1
  var YEAR = [0, 0, 0, 0.02, 0.12, 0.42, 0.85, 1.3, 1.65, 1.75, 1.2, 0.35, 0];
  var MONTHS = ['June', 'July', 'August', 'September', 'October', 'November', 'December', 'January', 'February', 'March', 'April', 'May'];
  function fallen(month) { var i = Math.floor(month) % 12, f = month - Math.floor(month); return YEAR[i] + (YEAR[i + 1] - YEAR[i]) * f; }

  function make(land) {
    var sim = { land: land, chains: false, filled: 0, extra: [], floors: [], away: [], rooms: [], snowfall: snowfall, place: place, wake: wake, shovel: shovel, dug: dugIn, trail: trail, trample: trample, indoors: indoors, below: below, rim: rim, roll: roll, solid: solid, time: 0, month: 7.5, snow: 0, me: null, truck: null, events: [], marks: [], depth: depth, left: left, top: top, setMonth: setMonth, step: step, toCamp: toCamp, inTruck: function () { return sim.me.riding; } };
    var packed = new Map(), INNER = 64;
    // New snow fills old tracks. filled only ever grows, and each square catches up when somebody next looks at it
    function snowfall(k) { sim.filled += k; }
    function fresh(p) { var k = Math.exp(p.at - sim.filled); p.at = sim.filled; for (var i = 0; i < p.length; i++) if (p[i] < 255) p[i] = Math.min(255, Math.round(255 - (255 - p[i]) * k)); return p; }
    // Everything solid nearby: trees and rocks, and whatever has been built or left standing. extra: { x, z, r }
    function solid(x, z, see) { land.solid(x, z, see); for (var i = 0; i < sim.extra.length; i++) { var e = sim.extra[i]; if (Math.abs(e.x - x) < 16 && Math.abs(e.z - z) < 16) see(e.x, e.z, e.r, 1, e.room); } }
    // How far it is to snow packed hard enough to run along, or to a clear road when there's little snow. 99 if there's none within 60 m
    function trail(x, z) { if (sim.snow < 0.15) return Math.max(0, land.edge(x, z)); var best = 99; for (var a = -60; a <= 60; a++) for (var b = -60; b <= 60; b++) { var d = Math.hypot(a, b); if (d < best && left(x + a, z + b) < 0.468) best = d; } return best; }
    function left(x, z) { var i = Math.floor(x + 4096), j = Math.floor(z + 4096), p = packed.get((i >> 6) * 4096 + (j >> 6)); if (!p) return 1; if (sim.filled - p.at > 0.02) fresh(p); return p[(j & 63) * INNER + (i & 63)] / 255; }
    function press(x, z, to) { var i = Math.floor(x + 4096), j = Math.floor(z + 4096), k = (i >> 6) * 4096 + (j >> 6), p = packed.get(k); if (!p) { packed.set(k, p = new Uint8Array(INNER * INNER).fill(255)); p.at = sim.filled; } var at = (j & 63) * INNER + (i & 63); p[at] = Math.min(p[at], Math.round(to * 255)); }
    // Melting snow goes in patches. shaders.js has the same sum
    function depth(x, z) { var s = land.share(x, z) * sim.snow; if (sim.snow < 0.5) s -= (1 - sim.snow * 2) * 0.16 * land.nz(x / 9, z / 9); for (var j = 0; j < sim.away.length; j++) { var w = sim.away[j]; if (Math.abs(x - w[0]) < 5 && Math.abs(z - w[1]) < 5) s *= window.WINTER_LAND.ease((Math.hypot(x - w[0], z - w[1]) - w[2]) / 0.7); } if (sim.floors.length && x * x + z * z < 1700) for (var i = 0; i < sim.floors.length; i++) { var b = sim.floors[i]; if (b[3]) s *= window.WINTER_LAND.ease((Math.hypot(x - b[0], z - b[1]) - b[2]) / 0.7); } return Math.max(0, s); }
    // A cabin's floor is flat, a step up from the ground. rooms: { x, z, turn, y }
    function indoors(x, z) { for (var i = 0; i < sim.rooms.length; i++) { var q = sim.rooms[i]; if (Math.abs(x - q.x) < 3.4 && Math.abs(z - q.z) < 3.4 && window.WINTER_ROOMS.within(q, x, z)) return q; } return null; }
    function top(x, z) { var q = sim.rooms.length ? indoors(x, z) : null; return q ? q.y + 0.07 : land.ground(x, z) + depth(x, z) * left(x, z); }
    function setMonth(m) { sim.month = ((m % 12) + 12) % 12; sim.snow = fallen(sim.month); }
    function mark(x0, z0, x1, z1, wide, to, lip) { var m = { x0: x0, z0: z0, x1: x1, z1: z1, w: wide, left: to, lip: lip, t: sim.filled, drop: depth((x0 + x1) / 2, (z0 + z1) / 2) * (1 - to) }; sim.marks.push(m); }
    function tell(what, o) { o = o || {}; o.what = what; sim.events.push(o); }

    function toCamp() {
      // You're by the fire, looking across it at the Jeep on the first road out
      var j = land.yard[0], k = 4, x = j.x[k], z = j.z[k], l = Math.hypot(x, z), ux = x / l, uz = z / l, h = Math.atan2(ux, -uz);
      var me = sim.me = { x: -ux * 3.9 - uz * 1.1, z: -uz * 3.9 + ux * 1.1, y: 0, look: 0, tip: -0.05, vx: 0, vz: 0, speed: 0, foot: 1, gone: 0, riding: false, shoes: sim.me ? sim.me.shoes : false, sunk: 0, feet: [], push: 0, stride: 0 }; me.look = Math.atan2(x - me.x, -(z - me.z)); me.y = top(me.x, me.z);
      sim.truck = { x: x, z: z, head: h, course: h, v: 0, steer: 0, y: 0, fall: 0, pitch: 0, roll: 0, sunk: 0, hung: 0, stuck: 0, gas: 0, gone: 0, wheels: [0, 0, 0, 0], turn: 0, air: false, spin: 0 }; settle(sim.truck); sim.truck.y = sim.truck.want; sim.truck.pitch = sim.truck.wantPitch; sim.truck.roll = sim.truck.wantRoll; track(sim.truck, 1);
    }

    // Puts the Jeep, or you, somewhere else
    function place(x, z, head) { var t = sim.truck; t.x = x; t.z = z; t.head = t.course = head; t.v = t.fall = 0; t.bed = undefined; t.was = undefined; t.last = null; settle(t); t.y = t.want; t.pitch = t.wantPitch; t.roll = t.wantRoll; }
    function wake(x, z) { var me = sim.me; me.riding = false; me.x = x; me.z = z; me.y = top(x, z); me.look = Math.atan2(-x, z); me.tip = 0; me.vx = me.vz = 0; me.feet = []; me.stride = 0; me.sunk = me.push = 0; me.shoes = false; }

    // The far wall of the gorge. Until there's a bridge nobody gets up it, by any run-up or in any depth of snow
    var ours = land.across(0, 0) < 0 ? -1 : 1, U = land.out.u; function wall(o) { var d = land.across(o.x, o.z) * -ours - 16.5; if (d <= 0) return false; o.x += U[0] * d * ours; o.z += U[1] * d * ours; return true; }
    // Down in the gorge, and the nearest spot back up on our side
    function below(o) { return land.river(o.x, o.z) < 21 && land.ground(o.x, o.z) < land.bed + 26; }
    function rim(o) { var d = land.across(o.x, o.z) * ours; for (var want = 27; want < 60; want += 2) { var x = o.x + U[0] * (want - d) * ours, z = o.z + U[1] * (want - d) * ours; if (land.river(x, z) > 26 && Math.abs(land.ground(x + 2, z) - land.ground(x - 2, z)) + Math.abs(land.ground(x, z + 2) - land.ground(x, z - 2)) < 2.4) return { x: x, z: z, head: Math.atan2(U[0] * ours, -U[1] * ours) }; } return { x: x, z: z, head: 0 }; }

    // ---- On foot ----
    function walk(input) {
      var me = sim.me, D = depth(me.x, me.z), L = left(me.x, me.z), push = me.shoes ? 0.24 : 0.78, L2 = L - Math.max(0, L - FIRM) * push, sink = D * (L - L2), wade;
      var fx = Math.sin(me.look), fz = -Math.cos(me.look), ix = clamp(input.x || 0, -1, 1), iy = clamp(input.y || 0, -1, 1), l = Math.hypot(ix, iy); if (l > 1) { ix /= l; iy /= l; l = 1; }
      var wx = fx * iy + Math.cos(me.look) * ix, wz = fz * iy + Math.sin(me.look) * ix;
      if (l > 0.05) { var hx = me.x + wx / l * 0.75, hz = me.z + wz / l * 0.75; wade = depth(hx, hz) * Math.max(0, left(hx, hz) - FIRM) * push; sink = Math.max(sink, wade); } // what's in front of your legs counts, not only what's under you
      var most = input.run && sink < 0.3 ? 4.1 : 2.1; if (me.shoes) most *= D > 0.1 ? 0.86 : 0.62; if (iy < 0) most *= 0.7;
      most /= 1 + Math.pow(sink / 0.34, 1.5) * 0.75; // Up to the shins it's a nuisance. Up to the waist you wade
      if (l > 0.05) { var e = 0.6, ux = wx / l, uz = wz / l, grade = (land.ground(me.x + ux * e, me.z + uz * e) - land.ground(me.x - ux * e, me.z - uz * e)) / (2 * e); if (grade > 0) most /= 1 + grade * 1.9 + Math.max(0, grade - 0.7) * 14; else most /= 1 - grade * 0.5; }
      var quick = sink > 0.25 ? 5 : 11; me.vx += (wx * most - me.vx) * Math.min(1, quick * DT); me.vz += (wz * most - me.vz) * Math.min(1, quick * DT);
      // Too steep to stand on: down you go
      var gx = (land.ground(me.x + 0.8, me.z) - land.ground(me.x - 0.8, me.z)) / 1.6, gz = (land.ground(me.x, me.z + 0.8) - land.ground(me.x, me.z - 0.8)) / 1.6, steep = Math.hypot(gx, gz); if (steep > 1) { me.vx -= gx / steep * (steep - 0.9) * 14 * DT; me.vz -= gz / steep * (steep - 0.9) * 14 * DT; }
      var ox = me.x, oz = me.z; me.x += me.vx * DT; me.z += me.vz * DT;
      solid(me.x, me.z, function (x, z, r, rock, room) { if (room) return; var dx = me.x - x, dz = me.z - z, d = Math.hypot(dx, dz), need = r + (rock ? 0.32 : 0.44); /* a trunk stays far enough off that you never look out from inside it */ if (d < need && d > 0.001) { me.x = x + dx / d * need; me.z = z + dz / d * need; } });
      sim.rooms.forEach(function (q) { window.WINTER_ROOMS.hold(q, me, 0.26); }); bump(me); me.x = clamp(me.x, -2600, 2600); me.z = clamp(me.z, -2600, 2600); if (wall(me)) me.vx = me.vz = 0;
      var went = Math.hypot(me.x - ox, me.z - oz); me.speed = went / DT; me.gone += went; me.stride += went;
      var pace = sink > 0.4 ? 0.52 : input.run && sink < 0.3 ? 1.05 : 0.72;
      if (me.stride > pace && went > 0) {
        me.stride = 0; me.foot = -me.foot; var ax = (me.x - ox) / went, az = (me.z - oz) / went, wide = me.shoes ? 0.2 : 0.14, on = pace * 0.5 - 0.06, px = me.x - az * wide * me.foot + ax * on, pz = me.z + ax * wide * me.foot + az * on, long = me.shoes ? 0.26 : 0.1;
        var way = Math.atan2(ax, -az), PD = depth(px, pz), P0 = left(px, pz), P2 = P0 - Math.max(0, P0 - FIRM) * push;
        me.feet.push({ x: px, z: pz, side: me.foot, way: way, y: PD > 0 || !sim.rooms.length ? land.ground(px, pz) + PD * P2 : top(px, pz) }); me.pace = pace; if (me.feet.length > 2) me.feet.shift();
        if (PD > 0.015) {
          mark(px - ax * long, pz - az * long, px + ax * long, pz + az * long, me.shoes ? 0.15 : 0.075, P2, me.shoes ? 0.05 : 0.12); press(px, pz, P2);
          if (sink > 0.3 && !me.shoes) { mark(ox - ax * 0.35, oz - az * 0.35, me.x + ax * 0.12, me.z + az * 0.12, 0.2 + sink * 0.12, P2 + (P0 - P2) * 0.22, 0.22); press(me.x, me.z, P2 + (P0 - P2) * 0.1); }
        }
        tell('step', { x: px, y: me.y, z: pz, deep: PD, sink: sink, shoes: me.shoes, run: !!input.run, side: me.foot });
      }
      if (D > 0.02) { L2 = Math.min(L2, L); }
      me.sunk = D * (1 - L2); me.push = sink;
      var y = sim.rooms.length && indoors(me.x, me.z) ? top(me.x, me.z) : land.ground(me.x, me.z) + D * Math.max(L2, FIRM * 0.95); /* a wheel's pit is too narrow to stand in */ me.y += (y - me.y) * Math.min(1, DT * 9);
      me.warm = Math.hypot(me.x, me.z) < 5;
    }
    // The truck is solid too
    function bump(me) {
      var t = sim.truck, dx = me.x - t.x, dz = me.z - t.z, c = Math.cos(t.head), s = Math.sin(t.head), a = dx * c + dz * s, b = -dx * s + dz * c, w = HALFWIDE + 0.28, l = NOSE + 0.25; // a: to its right. b: behind it
      if (Math.abs(a) < w && Math.abs(b) < l) { if (w - Math.abs(a) < l - Math.abs(b)) a = a < 0 ? -w : w; else b = b < 0 ? -l : l; me.x = t.x + a * c - b * s; me.z = t.z + a * s + b * c; }
    }

    // ---- At the wheel ----
    // Where the four wheels would stand, and how far each one has sunk into snow nobody has pressed yet
    function settle(t, backing) {
      // Everything that holds it back is measured on the side it's heading for. Standing still, that's whichever way it's trying to go,
      // so snow piled up in front never keeps it from its own tracks behind
      var c = Math.cos(t.head), s = Math.sin(t.head), y = [], sunk = 0, snow = 0, way = t.v < -0.1 || (backing && t.v < 0.3) ? 1 : -1, ruts = 0;
      for (var i = 0; i < 4; i++) {
        var a = (i % 2 ? 1 : -1) * SIDE, b = i < 2 ? -AXLE : AXLE, x = t.x + a * c - b * s, z = t.z + a * s + b * c, D = depth(x, z), L = left(x, z), L2 = L - Math.max(0, L - FIRM) * 0.84; y.push(land.ground(x, z) + D * L2); snow += D * L2 / 4; t.wheels[i] = { x: x, z: z, to: L2, was: L, deep: D, y: y[i] };
        var nx = x - way * s * 0.6, nz = z + way * c * 0.6; sunk += depth(nx, nz) * Math.max(0, left(nx, nz) - FIRM) * 0.84 / 4;
      }
      t.bed = t.bed === undefined || Math.abs(snow - t.bed) > 1.5 ? snow : t.bed + (snow - t.bed) * 0.09; // it settles into snow, and doesn't drop into each new bit of it
      t.want = (y[0] + y[1] + y[2] + y[3]) / 4 - snow + t.bed; t.wantPitch = Math.atan2((y[0] + y[1] - y[2] - y[3]) / 2, AXLE * 2); t.wantRoll = Math.atan2((y[0] + y[2] - y[1] - y[3]) / 2, SIDE * 2); t.sunk = sunk;
      // Its belly drags once the snow it's heading into stands higher than that. Where wheels have been, a belly has been too
      var px = t.x - way * NOSE * s, pz = t.z + way * NOSE * c, D3 = depth(px, pz), L3 = left(px, pz); for (i = -1; i < 2; i += 2) ruts += left(px + i * SIDE * c, pz + i * SIDE * s) / 2;
      // A pit under the wheels has to be climbed out of. It's measured from each wheel to the ground just past it, on the side it's heading for
      var climb = 0; for (i = 0; i < 4; i++) { var w = t.wheels[i], ax = w.x - way * s * 1.25, az = w.z + way * c * 1.25, D4 = w.deep, L4 = left(ax, az); L4 -= Math.max(0, L4 - FIRM) * 0.84; climb += Math.max(0, L4 - w.to - 0.02) * D4 / 4; } t.climb = w.deep > 0.1 ? climb : 0;
      t.hung = Math.max(0, land.ground(px, pz) + D3 * L3 - (t.want - way * Math.tan(t.wantPitch) * NOSE) - CLEAR) * clamp((ruts - 0.5) / 0.4, 0, 1); t.ahead = D3 * L3;
    }
    function drive(input) {
      var t = sim.truck, K = window.CONVOY_DRIVE.TRUCKS[0], GR = window.CONVOY_DRIVE.GROUNDS, backing = (input.y || 0) < -0.1; settle(t, backing);
      var D = depth(t.x, t.z), L = (t.wheels[0].was + t.wheels[1].was + t.wheels[2].was + t.wheels[3].was) / 4, road = land.edge(t.x, t.z) < 0.4;
      var name = D > 0.04 ? (L < 0.55 ? 'packed' : 'snow') : road ? 'gravel' : 'rough'; if (land.river(t.x, t.z) < 17) name = 'ice'; t.ground = name; var gr = GR[name];
      var gas = clamp(input.y || 0, 0, 1), back = clamp(-(input.y || 0), 0, 1), brake = !!input.brake; if (t.air) { gas = back = 0; brake = false; }
      t.steer += clamp(clamp(input.x || 0, -1, 1) - t.steer, -DT * 6, DT * 6);
      var kept = gr.speed + (1 - gr.speed) * (gr.speed < 0.9 ? K.soft * 0.7 : 0), most = K.top * 0.82 * kept, pull = Math.min(K.gas, G * gr.grip * 0.74) * (sim.chains && D > 0.03 ? 1.3 : 1) * (sim.towing ? 0.8 : 1), v = t.v; if (sim.towing) most *= 0.75;
      var fx = Math.sin(t.course), fz = -Math.cos(t.course), e = 1.2, gx = (land.ground(t.x + e, t.z) - land.ground(t.x - e, t.z)) / (2 * e), gz = (land.ground(t.x, t.z + e) - land.ground(t.x, t.z - e)) / (2 * e), grade = gx * fx + gz * fz, side = gx * Math.cos(t.course) + gz * Math.sin(t.course);
      if (!t.air) {
        if (gas && v > -0.3) v += pull * gas * Math.max(0, 1 - (v / most) * (v / most)) * DT; else if (gas) v += Math.min(-v, 13 * gr.grip * DT);
        if (back && v > 0.3) v -= Math.min(v, 13 * gr.grip * back * DT); else if (back) v -= pull * 0.85 * back * Math.max(0, 1 - v * v / 49) * DT;
        if (brake) v -= Math.sign(v) * Math.min(Math.abs(v), 15 * gr.grip * DT);
        var drag = (gas || back ? 0.25 : 2.2) + Math.abs(v) * 0.09; drag += G * (t.sunk * 0.9 + t.hung * 1.3) + Math.abs(v) * (t.sunk * 1.3 + t.hung * 0.5) + G * Math.min(1, t.climb * CLIMB); // Snow it has to push down, and snow it has to shove along
        var hill = G * grade; if (Math.abs(v) < 0.15 && !gas && !back && Math.abs(hill) < 5 + drag) v = 0; else { v -= hill * DT; v -= Math.sign(v) * Math.min(Math.abs(v), drag * DT); }
      }
      if (v > most) v -= Math.min(v - most, 7 * DT);
      var held = K.grip * gr.grip, q = Math.abs(v), turn = Math.min(K.turn, held * (brake && q > 7 ? 1.75 : 1.3) / Math.max(4, q)) * Math.min(1, q / 5) * (v < 0 ? -1 : 1), slip = wrap(t.head - t.course);
      if (!t.air) {
        t.head += (t.steer * turn - (v > 0 ? slip * (Math.abs(t.steer) > 0.1 ? 0.6 : 3) : 0)) * DT; slip = wrap(t.head - t.course); var sd = held / Math.max(3, q);
        if (q < 3 || v < 0) t.course = t.head; else t.course += clamp(slip * K.bite, -sd, sd) * DT + clamp(-side * G * 0.3 / Math.max(6, q), -0.6, 0.6) * DT; v -= v * Math.min(0.9, slip * slip * 1.6) * DT;
      }
      t.v = v; t.slip = slip; var ox = t.x, oz = t.z; t.x += Math.sin(t.course) * v * DT; t.z -= Math.cos(t.course) * v * DT;
      solid(t.x, t.z, function (x, z, r, rock) {
        [-1.05, 1.05].forEach(function (k) { var cx = t.x + Math.sin(t.head) * k, cz = t.z - Math.cos(t.head) * k, dx = cx - x, dz = cz - z, d = Math.hypot(dx, dz), need = r + 0.86; if (d >= need || d < 0.001) return; t.x += dx / d * (need - d); t.z += dz / d * (need - d); var into = -(Math.sin(t.course) * dx / d - Math.cos(t.course) * dz / d) * Math.sign(t.v || 1); if (into > 0.25) { if (Math.abs(t.v) > 2) tell('hit', { hard: Math.abs(t.v) * into, x: x, z: z }); t.v *= into > 0.7 ? -0.22 : 1 - into * 0.6; if (into > 0.7) t.course = t.head; } });
      });
      t.x = clamp(t.x, -2580, 2580); t.z = clamp(t.z, -2580, 2580); if (wall(t)) { if (Math.abs(t.v) > 2) tell('hit', { hard: Math.abs(t.v), x: t.x, z: t.z }); t.v *= -0.2; }
      var went = Math.hypot(t.x - ox, t.z - oz); t.gone += went; t.turn += went * (v < 0 ? -1 : 1) / 0.5; var fast = Math.abs(v), held2 = (gas || back) && !t.air && fast < 0.7 && D > 0.1; t.spin = held2 && (t.sunk + t.hung + t.climb > 0.06) ? Math.max(gas, back) : gas && fast < 1.5 && t.sunk + t.hung > 0.1 ? 0.6 : 0; if (t.spin) t.turn += DT * 17 * t.spin * (back ? -1 : 1);
      settle(t, backing);
      // It rides on springs that follow the ground, up and down alike. They reach down DROOP metres. It leaves the ground only when that drops away
      // faster than anything can fall for long enough to get past them, as it does over a real crest
      var speed = (t.want - (t.was === undefined ? t.want : t.was)) / DT; t.was = t.want; if (Math.abs(speed) > 14) speed = 0; t.lie = (t.lie || 0) + (speed - (t.lie || 0)) * Math.min(1, DT * 14); // how fast the ground under it is rising
      var gap = t.y - t.want, was = t.air; if (was && gap < DROOP * 0.5) { t.air = false; if (t.lie - t.fall > 3) tell('land', { hard: t.lie - t.fall }); t.since = 1; } else if (!was && gap > DROOP) t.air = true;
      if (t.air) t.fall -= G * DT; else t.fall += Math.max(-G, -170 * gap - 24 * (t.fall - t.lie)) * DT;
      t.y += t.fall * DT; if (t.y < t.want - 0.3) { if (t.y < t.want - 0.7) t.v *= 0.9; t.y = t.want - 0.3; t.fall = Math.max(t.fall, t.lie); }
      if (!t.air) { t.pitch += (t.wantPitch - t.pitch) * Math.min(1, DT * 9); t.roll += (t.wantRoll - t.roll) * Math.min(1, DT * 9); }
      if (!t.air) track(t, went);
      // Wheels that spin without going anywhere throw out the snow under them, and the Jeep goes down with them. Caught early, reverse still digs a way back
      // out along your own tracks. Once it's deep, reverse only makes it worse, and it takes a shovel
      if (t.spin && Math.abs(t.v) < 0.5) { if (backing && t.climb < STUCK) dig(t); else sinkIn(t); }
      t.stuck = (gas || back) && Math.abs(t.v) < 0.35 ? t.stuck + DT : 0; if (t.stuck > 1.2 && t.stuck - DT <= 1.2) tell('stuck', { hung: t.hung > 0.05, dug: t.climb }); var deep = t.climb > STUCK ? 2 : t.climb > 0.1 ? 1 : 0; if (deep > (t.told || 0) && t.spin) tell('digging in', { step: deep }); if (deep > (t.told || 0) || t.climb < 0.05) t.told = deep; t.gas = gas || back * 0.6; t.braking = brake || (back && v > 0.3);
      var me = sim.me; me.x = t.x; me.z = t.z; me.y = t.y; me.speed = Math.abs(t.v); me.sunk = 0;
    }
    // Wheels leave two ruts, and a belly that drags leaves everything between them flat
    function track(t, went) {
      t.since = (t.since || 0) + went; if (t.since < 0.42 && !(t.spin && Math.floor(sim.time * 6) !== Math.floor((sim.time - DT) * 6))) return; var last = t.last || {}, c = Math.cos(t.head), s = Math.sin(t.head), now = { x: t.x, z: t.z, head: t.head }; t.since = 0;
      for (var i = 0; i < 4; i++) { var w = t.wheels[i]; if (w.deep < 0.01) continue; var p = last['w' + i]; if (!p || Math.hypot(p.x - w.x, p.z - w.z) > 1.6) p = { x: w.x, z: w.z }; if (w.was - w.to > 0.012) { mark(p.x, p.z, w.x, w.z, 0.17, w.to, 0.16); press(w.x, w.z, w.to); press((p.x + w.x) / 2, (p.z + w.z) / 2, w.to); } last['w' + i] = { x: w.x, z: w.z }; }
      var D = depth(t.x, t.z), floor = t.want + CLEAR - 0.06 - land.ground(t.x, t.z); if (D > 0.05 && floor < D * left(t.x, t.z)) { var to = Math.max(FIRM, floor / D); mark(t.x + s * NOSE * 0.98, t.z - c * NOSE * 0.98, t.x - s * NOSE * 0.8, t.z + c * NOSE * 0.8, 0.82, to, 0.3); for (var a = -0.6; a < 0.7; a += 0.6) for (var b = -1.8; b < 1.9; b += 0.9) press(t.x + a * c + b * s, t.z + a * s - b * c, to); }
      t.last = last;
      if (t.sunk + t.hung > 0.03 && (Math.abs(t.v) > 1.2 || t.spin)) tell('spray', { much: Math.min(1, (t.sunk * 1.5 + t.hung * 2.5) * (0.3 + Math.abs(t.v) / 9) + t.spin * 0.45), spin: Math.abs(t.v) < 0.7 ? t.spin : 0, x: t.x, z: t.z });
    }
    var CLIMB = 2.6, STUCK = 0.2;
    function sinkIn(t) {
      if (Math.floor(sim.time * 8) === Math.floor((sim.time - DT) * 8)) return; for (var i = 0; i < 4; i++) { var w = t.wheels[i], L = left(w.x, w.z), D = w.deep, to = Math.max(0.04, Math.min(L, w.to) - 0.055 / 8 * (0.4 + t.spin * 0.6) / Math.max(0.12, D)); if (D < 0.1 || L - to < 0.003) continue; press(w.x, w.z, to); var s = Math.sin(t.head), c = Math.cos(t.head); mark(w.x - s * 0.3, w.z + c * 0.3, w.x + s * 0.3, w.z - c * 0.3, 0.2, to, 0.3); }
    }
    // Snow trodden down around a spot, for anyone standing and working there
    function tread(x, z, wide, to) { if (depth(x, z) < 0.1) return; if (left(x, z) > to) press(x, z, to); mark(x - 0.05, z, x + 0.05, z, wide, to, 0.25); }
    // Anyone else's step, and any other truck's wheels. They pack the snow the same way yours do, however far off they are
    function trample(x, z, ux, uz, side, light) {
      var px = x - uz * 0.12 * side, pz = z + ux * 0.12 * side, D = depth(px, pz); if (D < 0.015) return; var L = left(px, pz), to = L - Math.max(0, L - FIRM) * (light ? 0.3 : 0.78); press(px, pz, to); if (Math.hypot(px - sim.me.x, pz - sim.me.z) > 170) return;
      mark(px - ux * 0.1, pz - uz * 0.1, px + ux * 0.1, pz + uz * 0.1, light ? 0.15 : 0.08, to, 0.12); if (D * (L - to) > 0.3 && !light) mark(x - ux * 0.75, z - uz * 0.75, x, z, 0.24, L + (to - L) * 0.7, 0.2);
    }
    function roll(x, z, head, long) {
      var c = Math.cos(head), s = Math.sin(head), seen = Math.hypot(x - sim.me.x, z - sim.me.z) < 170; for (var i = -1; i < 2; i += 2) { var wx = x + i * SIDE * c, wz = z + i * SIDE * s, D = depth(wx, wz); if (D < 0.02) continue; var L = left(wx, wz), to = L - Math.max(0, L - FIRM) * 0.84; press(wx, wz, to); if (seen) mark(wx - s * long * 0.55, wz + c * long * 0.55, wx + s * long * 0.55, wz - c * long * 0.55, 0.15, to, 0.12); }
      var b = depth(x, z), m = left(x, z); if (b * m > 0.42 && m > 0.6) { press(x, z, Math.max(0.42 / b, FIRM)); if (seen) mark(x - s * long * 0.55, z + c * long * 0.55, x + s * long * 0.55, z - c * long * 0.55, 0.6, Math.max(0.42 / b, FIRM), 0.05); }
    }
    // How far in it is: 0 not at all, 1 when only a shovel gets it out
    function dugIn() { return clamp(sim.truck.climb / STUCK, 0, 2); }
    // One wheel dug free: a ramp out of its pit, ahead and behind, and the snow in front of the nose cleared
    function shovel() {
      var t = sim.truck, c = Math.cos(t.head), s = Math.sin(t.head), n = t.dugOut = ((t.dugOut || 0) + 1) % 4, w = t.wheels[n], low = left(w.x, w.z), side = n % 2 ? 1 : -1, X = side * SIDE;
      for (var k = -7; k <= 7; k++) { var b = k * 0.65, x = w.x - b * s, z = w.z + b * c, D = depth(x, z), L = left(x, z), to = low + (Math.max(low, 0.42) - low) * Math.min(1, Math.abs(b) / 4.2); if (D < 0.05 || L - to < 0.01) continue; press(x, z, to); mark(x + s * 0.4, z - c * 0.4, x - s * 0.4, z + c * 0.4, 0.45, to, 0.35); }
      for (k = -1; k <= 1; k += 2) for (b = 1.2; b < 4.6; b += 0.65) { x = t.x + X * 0.45 * c - k * b * s; z = t.z + X * 0.45 * s + k * b * c; D = depth(x, z); if (D > 0.3) { to = Math.max(low, 0.42) * 0.9; press(x, z, to); mark(x + s * 0.4, z - c * 0.4, x - s * 0.4, z + c * 0.4, 0.45, to, 0.35); } }
      tread(sim.me.x, sim.me.z, 0.7, 0.45); tread((sim.me.x + t.x) / 2, (sim.me.z + t.z) / 2, 0.7, 0.42); settle(t); return t.climb;
    }
    function dig(t) {
      if (Math.floor(sim.time * 6) === Math.floor((sim.time - DT) * 6)) return; var c = Math.cos(t.head), s = Math.sin(t.head);
      [[-SIDE, AXLE + 0.6], [SIDE, AXLE + 0.6], [-SIDE, -AXLE + 0.6], [SIDE, -AXLE + 0.6], [-SIDE, NOSE], [SIDE, NOSE], [0, NOSE]].forEach(function (p, i) { var x = t.x + p[0] * c - p[1] * s, z = t.z + p[0] * s + p[1] * c, L = left(x, z), to = Math.max(0.45, L - 0.06); if (L < 0.45) return; if (L - to < 0.005) return; press(x, z, to); mark(x + s * 0.3, z - c * 0.3, x - s * 0.3, z + c * 0.3, p[0] ? 0.2 : 0.6, to, 0.1); });
    }
    function use() {
      var me = sim.me, t = sim.truck;
      if (me.riding) { if (Math.abs(t.v) > 2.5) return tell('no', { why: 'fast' }); me.riding = false; var c = Math.cos(t.head), s = Math.sin(t.head); me.x = t.x - c * 1.45 - s * -0.2; me.z = t.z - s * 1.45 + c * -0.2; me.look = t.head; me.tip = 0; me.vx = me.vz = 0; me.feet = []; me.y = top(me.x, me.z) + 0.3; me.stride = 0; tread(me.x, me.z, 0.55, 0.6); tell('out'); }
      else if (reach() < 3.4) { me.riding = true; me.look = 0; me.tip = 0; tell('in'); }
    }
    function reach() { return Math.hypot(sim.me.x - sim.truck.x, sim.me.z - sim.truck.z); } sim.reach = reach;

    function step(input) {
      sim.events.length = 0; sim.time += DT; if (input.use) use(); if (input.shoes && !sim.me.riding) { sim.me.shoes = !sim.me.shoes; tell('shoes'); }
      if (sim.me.riding) drive(input); else { walk(input); if (Math.abs(sim.truck.v) > 0.01 || sim.truck.air) { var me = sim.me, was = { x: me.x, z: me.z, y: me.y, s: me.speed, k: me.sunk }; drive({ x: 0, y: 0, brake: true }); me.x = was.x; me.z = was.z; me.y = was.y; me.speed = was.s; me.sunk = was.k; } }
    }
    setMonth(7.5); toCamp(); return sim;
  }
  return { make: make, DT: DT, EYE: EYE, FEET: FEET, FIRM: FIRM, MONTHS: MONTHS, fallen: fallen, wrap: wrap };
})();
