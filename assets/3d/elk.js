// Elk: how they stand, walk, gallop and get out of the way. Only for show: where one can be hit is up to the game's rules.
//   var herd = CONVOY_ELK.herd(road, land, MODELS)
//   herd.tick(id, o, dt)      once a frame. o: { s, x: where the rules have it on the road, way: which side it faces (-1 or 1),
//                             run: it's been scared, eye: { x, z } what it watches, or null }
//   herd.parts(id)            [{ mesh, at }] to draw, or nothing. herd.where(id): { x, y, z, off } or null
// A scared elk makes for the nearest side with ground to stand on, never over a drop, off a bridge or into a canyon wall. Where
// neither side will do, it runs along the edge of the road until one does. Then it stops a little way off and watches.
window.CONVOY_ELK = (function () {
  'use strict';
  var TURN = Math.PI * 2;
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function mix(a, b, k) { return a + (b - a) * k; }
  function ease(k) { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }
  function around(a) { return Math.atan2(Math.sin(a), Math.cos(a)); } // The short way round
  // When in the stride each foot comes down: near hind, off hind, near front, off front. A walk is one foot at a time, a gallop two and two
  var WALK = [0, 0.5, 0.25, 0.75], RUN = [0, 0.11, 0.5, 0.62];

  function herd(road, land, MODELS) {
    var M = window.CONVOY_GL.M, all = {}, at = {}, kit = null;
    function turned(a, x, y, z) { var c = Math.cos(a), s = Math.sin(a), m = M.make(); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; m[12] = x || 0; m[13] = y || 0; m[14] = z || 0; return m; }

    // Can it leave the road here, and keep its feet for a while?
    function open(s, side) {
      for (var d = -3; d <= 9; d += 6) { var e = road.edge(s + d); if (road.over(s + d) || road.walled(s + d) || road.missing(s + d) || e === 2 || e === side) return false; }
      road.at(s, at); var c = Math.cos(at.th), k = Math.sin(at.th), was = at.y - 0.35;
      for (d = 3; d <= 13; d += 2.5) { var out = side * (at.w + d), p = land.floor(at.x + c * out, at.z + k * out); if (!p || p.wet || Math.abs(p.h - was) > 2.5 * 0.85) return false; was = p.h; }
      return true;
    }
    // The road's surface, going down into the ground at its edge
    function surface(s, x) { road.at(s, at); return at.y - 0.35 * ease((Math.abs(x) - at.w) / (at.w * 0.22)); }

    function tick(id, o, dt) {
      var e = all[id], left = Math.min(dt, 0.1); road.at(o.s, at);
      if (!e) { e = all[id] = { s: o.s, x: o.x, face: at.th + (o.way > 0 ? 0 : Math.PI), step: (o.s * 0.37) % 1, v: 0, run: 0, look: 0, neck: 0, tilt: 0, y: at.y, mode: 'road' }; place(e); }
      if (!e.run && o.run) { e.run = 0.001; e.side = o.way || 1; if (!open(e.s, e.side) && open(e.s, -e.side)) e.side = -e.side; }
      if (e.run) while (left > 0) { var bit = Math.min(left, 0.025); left -= bit; flee(e, bit); }
      else if (dt > 0) {
        // The rules walk it from side to side. It turns round at each end, on its feet
        var moved = clamp(o.x - e.x, -1, 1), speed = Math.abs(moved) / dt, goal = at.th + (o.way > 0 ? 0 : Math.PI), turn = clamp(around(goal - e.face), -1.9 * dt, 1.9 * dt);
        if (Math.abs(around(goal - e.face)) > 3) turn = 1.9 * dt; // Always the same way round, or it dithers
        e.face += turn; e.s = o.s; e.x = o.x; e.v += (Math.max(speed, Math.abs(turn) / dt * 0.45) - e.v) * Math.min(1, dt * 8); place(e);
      }
      stride(e, dt); watch(e, o.eye, dt);
    }
    function flee(e, dt) {
      e.run += dt; var top = 10.5, goal, d;
      if (e.mode === 'road') {
        var free = false; road.at(e.s, at); var w = at.w, th = at.th;
        if (!(Math.abs(e.s - e.tried) < 2)) { e.tried = e.s; e.free = open(e.s, e.side) ? e.side : open(e.s, -e.side) ? -e.side : 0; if (e.free) e.side = e.free; } free = e.free;
        // Out and a little forward, or along the edge while there's no way off
        var rel = free ? free * 1.2 : clamp((e.side * (w - 0.9) - e.x) * 0.5, -0.9, 0.9), ends = !free && (road.missing(e.s + 7) || e.s + 9 > road.len); if (!free) top = 14.5; if (ends) top = 0;
        head(e, th - Math.PI / 2 + rel, 5.5, dt); e.v = quicken(e.v, top, dt); var way = around(e.face - th + Math.PI / 2);
        e.s += Math.cos(way) * e.v * dt; e.x += Math.sin(way) * e.v * dt; if (!free) e.x = clamp(e.x, 0.7 - w, w - 0.7);
        place(e); if (Math.abs(e.x) > w * 1.225 + 0.5) { e.mode = 'off'; e.rest = 24 + (Math.abs(Math.round(e.s)) % 5) * 3; }
        return;
      }
      var here = land.floor(e.px, e.pz); if (!here) { e.v = 0; return; }
      var from = Math.atan2(e.pz - here.z, e.px - here.x), done = e.stop || here.out > e.rest;
      if (!done) {
        // Straight away from the road, round anything too steep, and never back to the road
        goal = null; [0.35, 0, -0.35, 0.75, -0.75, 1.15, -1.15].some(function (d) { var a = from + d * -e.side, p = land.floor(e.px + Math.cos(a) * 4.5, e.pz + Math.sin(a) * 4.5); if (!p || p.wet || p.out < here.out + 0.8 || p.h - here.h > 3.4 || p.h - here.h < -2.6) return false; goal = a; return true; });
        if (goal === null) { e.stop = done = true; } else { head(e, goal, 3.2, dt); top *= 1 - 0.45 * ease((here.out - e.rest + 14) / 14); }
      }
      if (done) { e.stop = true; top = 0; if (e.v < 0.6) { var back = from + Math.PI + 0.7 * e.side, by = around(back - e.face); if (Math.abs(by) > 0.08) { e.face += clamp(by, -1.6 * dt, 1.6 * dt); e.shuffle = 0.7; } else e.shuffle = 0; } }
      e.v = quicken(e.v, top, dt); var nx = e.px + Math.cos(e.face) * e.v * dt, nz = e.pz + Math.sin(e.face) * e.v * dt, next = land.floor(nx, nz);
      if (next && !next.wet) { e.px = nx; e.pz = nz; e.high = next.h; } else { e.stop = true; e.v = 0; } settle(e, dt);
    }
    function quicken(v, top, dt) { return v < top ? Math.min(top, v + 13 * dt) : Math.max(top, v - 11 * dt); }
    function head(e, goal, rate, dt) { e.face += clamp(around(goal - e.face), -rate * dt, rate * dt); }
    function place(e) {
      road.at(e.s, at); var c = Math.cos(at.th), k = Math.sin(at.th); e.px = at.x + c * e.x; e.pz = at.z + k * e.x; e.y = e.high = surface(e.s, e.x);
      e.tilt = Math.atan(at.g) * Math.cos(e.face - at.th + Math.PI / 2);
    }
    // Off the road, the ground is in big flat pieces. It leans with the slope, and takes the folds between them smoothly
    function settle(e, dt) {
      var c = Math.cos(e.face) * 0.9, k = Math.sin(e.face) * 0.9, a = land.floor(e.px + c, e.pz + k), b = land.floor(e.px - c, e.pz - k), k2 = Math.min(1, dt * 14);
      if (a && b) { e.tilt += (Math.atan2(a.h - b.h, 1.8) - e.tilt) * Math.min(1, dt * 9); e.high = Math.min(e.high, (a.h + b.h) / 2); } e.y += (e.high - e.y) * k2;
    }
    function stride(e, dt) { var v = Math.max(e.v, e.shuffle || 0); e.pace = v; e.gait = ease((v - 1.6) / 4.5); e.step = (e.step + v * dt / mix(1.35, 3.9, e.gait)) % 1; }
    // It turns its head to whatever's coming, as far as a neck goes
    function watch(e, eye, dt) {
      var want = 0, neck = -0.12; if (eye) { var d = Math.hypot(eye.x - e.px, eye.z - e.pz), a = around(Math.atan2(eye.z - e.pz, eye.x - e.px) - e.face); if (d < 75) { want = clamp(a, -1.25, 1.25); if (Math.abs(a) > 2.6) want = e.look < 0 ? -1.25 : 1.25; neck = 0.1; } }
      e.look += (want * (1 - e.gait * 0.8) - e.look) * Math.min(1, dt * 4); e.neck += (mix(neck, -0.42, e.gait) - e.neck) * Math.min(1, dt * 5);
    }

    function parts(id) {
      var e = all[id]; if (!e) return []; kit = kit || MODELS.elk(); var g = e.gait || 0, t = e.step * TURN, awake = clamp((e.pace || 0) / 0.35, 0, 1), list = [];
      var bob = mix(Math.sin(t * 2) * 0.018, Math.sin(t + 0.6) * 0.1, g) * awake - 0.02 - g * 0.05, rock = mix(Math.sin(t * 2 + 1) * 0.012, Math.sin(t - 0.9) * 0.1, g) * awake;
      var base = M.mul(M.pose(e.px, e.y, e.pz, e.face, 0, 0), turned(e.tilt)), body = M.mul(base, turned(rock, 0, bob, 0));
      list.push({ mesh: kit.body, at: body });
      var n = kit.neck, nod = e.neck - rock * 0.7 + mix(Math.sin(t * 2 + 2) * 0.03, Math.sin(t + 2.4) * 0.07, g) * awake, neck = M.mul(body, M.mul(M.pose(n[0], n[1], n[2], e.look * 0.55, 0, 0), turned(nod)));
      list.push({ mesh: kit.throat, at: neck }); list.push({ mesh: kit.head, at: M.mul(neck, M.mul(M.pose(kit.poll[0], kit.poll[1], 0, e.look * 0.45, 0, 0), turned(-nod * 0.7))) });
      kit.legs.forEach(function (l, i) {
        // Where the foot goes: back along the ground while it carries weight, then up and forward
        var p = (e.step + mix(WALK[i], RUN[i], g)) % 1, on = mix(0.64, 0.34, g), reach = mix(1.35, 3.9, g) * on / 2 * awake, x, y = 0, k;
        if (p < on) x = reach * (1 - 2 * p / on); else { k = (p - on) / (1 - on); x = -reach * Math.cos(Math.PI * k); y = Math.sin(Math.PI * k) * mix(0.17, 0.42, g) * awake; }
        // The body rocks and the feet don't, so the leg is worked out from hip to foot, with the joint bending the way an elk's does
        var c = Math.cos(rock), s = Math.sin(rock), hx = l.at[0] * c - l.at[1] * s, hy = l.at[0] * s + l.at[1] * c + bob, dx = l.at[0] + l.stand + x - hx, dy = y - hy, A = l.upper, B = l.lower, d = clamp(Math.hypot(dx, dy), Math.abs(A - B) + 0.02, A + B - 0.004);
        var line = Math.atan2(dy, dx) + Math.PI / 2, a = Math.acos(clamp((A * A + d * d - B * B) / (2 * A * d), -1, 1)) * (l.front ? 1 : -1), one = line + a, jx = hx + Math.sin(one) * A, jy = hy - Math.cos(one) * A;
        var ex = hx + Math.sin(line) * d, ey = hy - Math.cos(line) * d, two = Math.atan2(ex - jx, jy - ey);
        list.push({ mesh: l.front ? kit.arm : kit.thigh, at: M.mul(base, turned(one, hx, hy, l.at[2])) }); list.push({ mesh: kit.shin, at: M.mul(base, turned(two, jx, jy, l.at[2])) });
      });
      return list;
    }
    return {
      tick: tick, parts: parts, open: open, clear: function () { all = {}; },
      where: function (id) { var e = all[id]; return e ? { x: e.px, y: e.y, z: e.pz, s: e.s, side: e.x, face: e.face, off: e.mode === 'off', run: e.run > 0, still: e.v < 0.1 && !e.shuffle, v: e.v } : null; }
    };
  }
  return { herd: herd };
})();
