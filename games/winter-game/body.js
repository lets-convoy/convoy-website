// Where every bit of you is: one joined-up body, bent at the hips, knees, shoulders and elbows so the feet stay where they stepped and the hands stay on what they hold.
//   WINTER_BODY.walk(o)   { x, y, z of your feet, yaw, eye, feet, ... } to a list of { part, at }.   WINTER_BODY.sit(o)   the same at the wheel
window.WINTER_BODY = (function () {
  'use strict';
  var THIGH = 0.43, SHIN = 0.43, UPPER = 0.3, FORE = 0.26;
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; } function add(a, b, k) { return [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]; } function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; } function norm(a) { var l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  // A piece that hangs down from `a`, pointed at `b` instead. front: which way its front (-z) should face. long: stretch it to reach
  function hang(a, b, front, long) { var y = norm(sub(a, b)), x = norm(cross(y, [-front[0], -front[1], -front[2]])), z = cross(x, y), k = long || 1; return [x[0], x[1], x[2], 0, y[0] * k, y[1] * k, y[2] * k, 0, z[0], z[1], z[2], 0, a[0], a[1], a[2], 1]; }
  // Two bones from a to b. Returns the joint between them, bent toward `way`, and where the end really gets to
  function bend(a, b, l1, l2, way) { var v = sub(b, a), d = Math.hypot(v[0], v[1], v[2]) || 0.001, most = (l1 + l2) * 0.995, u = norm(v); if (d > most) { b = add(a, u, most); d = most; } d = Math.max(d, Math.abs(l1 - l2) + 0.02); var k = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)), w = norm(add(way, u, -dot(way, u))); return { mid: add(add(a, u, k), w, h), end: b }; }
  function leg(out, hip, ankle, front, foot, shoes, y) { var j = bend(hip, ankle, THIGH, SHIN, front); out.push({ part: 'thigh', at: hang(hip, j.mid, front) }, { part: 'shin', at: hang(j.mid, j.end, front, Math.hypot.apply(null, sub(j.mid, j.end)) / SHIN) }); if (foot) out.push({ part: 'boot', at: foot }); }
  // kind: what the hands wear: { fore, hand, fist }. grip: closed round something at `hand`, so the wrist stops short of it
  function arm(out, shoulder, hand, way, front, warm, left, kind, grip, who) {
    kind = kind || { fore: 'fore' + (warm ? 'Warm' : ''), hand: 'mitt', fist: 'mittFist' }; var j = bend(shoulder, hand, UPPER, FORE, way), d, at = hand; if (grip) for (var i = 0; i < 3; i++) { d = norm(sub(j.end, j.mid)); at = add(hand, d, -0.085); j = bend(shoulder, at, UPPER, FORE, way); }
    out.push({ part: who ? who + 'upper' : 'upper' + (warm ? 'Warm' : ''), at: hang(shoulder, j.mid, front) }, { part: who ? who + 'fore' : kind.fore, at: hang(j.mid, j.end, front) }); d = norm(sub(j.end, j.mid)); out.push({ part: grip ? kind.fist : kind.hand, at: hang(j.end, add(j.end, d, 1), grip && grip.along ? fistFront(d, grip.along) : front) }); return j.end;
  }
  // Turns a closed hand so that what it holds (along) runs through it from side to side
  function fistFront(d, along) { var f = cross(along, d); return dot(f, f) < 0.02 ? [0, 0, -1] : norm(f); }
  // A tool held at a, pointing along `dir`, with its lower side toward `edge`
  function lay(a, dir, edge) { var z = norm([-dir[0], -dir[1], -dir[2]]), y = norm(add([-edge[0], -edge[1], -edge[2]], z, dot(edge, z))), x = cross(y, z); return [x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, a[0], a[1], a[2], 1]; }
  function flat(yaw) { return [Math.sin(yaw), 0, -Math.cos(yaw)]; } function side(yaw) { return [Math.cos(yaw), 0, Math.sin(yaw)]; }
  function set(p, yaw, tip) { var c = Math.cos(yaw), s = Math.sin(yaw), a = Math.cos(tip || 0), b = Math.sin(tip || 0); return [c, 0, s, 0, -s * b, a, c * b, 0, -s * a, -b, c * a, 0, p[0], p[1], p[2], 1]; }

  // One walker's two feet. A foot that's down stays exactly where it was put until the other one is down too, whatever the pace, so nothing slides.
  //   f: kept between frames.   o: { x, z, yaw, way: where they're heading, went: metres since last time, pace: metres a step, wide, lift, dt, top(x, z) }
  //   For you, the rules decide when a foot lands and where, because that's also where the footprint is: { foot, phase, at }
  function gait(f, o) {
    var dx = Math.sin(o.way), dz = -Math.cos(o.way), half = o.pace * 0.5 - (o.short || 0), moving = o.went > 0.0006, jump = !f.at || Math.hypot(o.x - f.bx, o.z - f.bz) > Math.max(0.9, o.went + 0.6);
    function beside(s) { var x = o.x + Math.cos(o.yaw) * s * o.wide - Math.sin(o.yaw) * (o.short || 0), z = o.z + Math.sin(o.yaw) * s * o.wide + Math.cos(o.yaw) * (o.short || 0); return { x: x, z: z, way: o.yaw + s * 0.12 }; }
    function put(s, q) { f.at[s] = { x: q.x, z: q.z, way: q.way, y: q.y === undefined ? o.top(q.x, q.z) : q.y }; }
    function begin(s, p0) { var a = f.now[s]; f.up = s; f.p0 = p0; f.from = { x: a.x, z: a.z, way: a.way, y: a.y }; f.q = 0; }
    if (jump) { f.at = {}; f.now = {}; [-1, 1].forEach(function (s) { put(s, beside(s)); f.now[s] = f.at[s]; }); f.p = 0; f.up = 0; f.go = false; f.foot = o.foot; }
    f.bx = o.x; f.bz = o.z; var to = null;
    if (moving) {
      if (!f.go) { f.go = true; var s0 = o.foot !== undefined ? -o.foot : f.up || (f.next || 1); f.p = o.phase !== undefined ? o.phase : f.up ? f.p : 0.45; begin(s0, Math.min(0.9, f.p)); }
      if (o.foot !== undefined) { if (o.foot !== f.foot) { f.foot = o.foot; put(o.foot, o.at || beside(o.foot)); f.now[o.foot] = f.at[o.foot]; begin(-o.foot, 0); } f.p = Math.min(1, o.phase); }
      else { f.p += o.went / o.pace; if (f.p >= 1) { f.p = Math.min(0.99, f.p - 1); put(f.up, { x: o.x + dx * (half - f.p * o.pace) - dz * f.up * o.wide * 0.8, z: o.z + dz * (half - f.p * o.pace) + dx * f.up * o.wide * 0.8, way: o.way + f.up * 0.08 }); f.now[f.up] = f.at[f.up]; f.fell = f.up; begin(-f.up, 0); } }
      var on = o.pace * (1 - f.p) + half; to = { x: o.x + dx * on - dz * f.up * o.wide * 0.8, z: o.z + dz * on + dx * f.up * o.wide * 0.8, way: o.way + f.up * 0.08 }; f.k = Math.min(1, (f.p - f.p0) / (1 - f.p0));
    } else {
      // Come to a stop: the foot in the air comes down, and then the other one joins it if it was left behind
      if (f.go) { f.go = false; begin(f.up, 0); }
      if (!f.up) [-1, 1].forEach(function (s) { var b = beside(s), a = f.at[s]; if (!f.up && (Math.hypot(a.x - b.x, a.z - b.z) > 0.16 || Math.abs(Math.atan2(Math.sin(a.way - b.way), Math.cos(a.way - b.way))) > 0.5)) begin(s, 0); });
      if (f.up) { f.q = Math.min(1, f.q + o.dt * 3.4); f.k = f.q; to = beside(f.up); if (f.q >= 1) { put(f.up, to); f.now[f.up] = f.at[f.up]; f.next = f.up; f.up = 0; f.p = 0; to = null; } }
    }
    return [-1, 1].map(function (s) {
      var a = f.at[s], x = a.x, z = a.z, y = a.y, way = a.way, tip = 0;
      if (s === f.up && to) {
        var k = f.k, e = k * k * (3 - 2 * k), ty = o.top(to.x, to.z); x = f.from.x + (to.x - f.from.x) * e; z = f.from.z + (to.z - f.from.z) * e; y = f.from.y + (ty - f.from.y) * e + Math.sin(k * Math.PI) * ((moving ? 0.075 : 0.05) + (o.lift || 0)); way = f.from.way + Math.atan2(Math.sin(to.way - f.from.way), Math.cos(to.way - f.from.way)) * e;
        if (moving) tip = k < 0.45 ? -0.62 * (1 - k / 0.45) : 0.28 * (k - 0.45) / 0.55;
      } else if (moving) { var back = (o.x - x) * dx + (o.z - z) * dz, ahead = Math.max(0, -back / Math.max(0.1, half) - 0.72) / 0.28; tip = back > 0.05 ? -0.62 * Math.pow(Math.min(1, (back - 0.05) / Math.max(0.1, half)), 1.6) : 0.28 * Math.min(1, ahead); }
      f.now[s] = { x: x, y: y, z: z, way: way };
      // It rolls: up on the toes behind, and down on the heel in front
      var F = [Math.sin(way), -Math.cos(way)], arm = tip < 0 ? 0.17 : -0.08, c = arm * (1 - Math.cos(tip)), up = Math.abs(arm * Math.sin(tip)); return { x: x + F[0] * c, y: y + up, z: z + F[1] * c, way: way, side: s, tip: tip };
    });
  }

  function walk(o) {
    var out = [], F = flat(o.yaw), R = side(o.yaw), tw = o.twist || 0, deep = o.deep || 0, seen = !o.who, lean = (seen ? 0.05 : 0.03) + deep * 0.12 + (o.stoop || 0) * 0.5 + (o.fast || 0) * 0.14, back = seen ? 0.12 + lean * 0.3 : 0.02 + (o.stoop || 0) * 0.12, low = o.sit || 0, high = o.y + (seen ? 0.89 : 0.925) - (o.stoop || 0) * 0.25 - low, hip = [o.x - F[0] * back, high, o.z - F[2] * back], who = o.who ? o.who + ':' : '';
    var legs = o.feet.map(function (f) { var at = set([f.x, f.y + (o.shoes ? 0.03 : 0), f.z], f.way, f.tip || 0); return { f: f, at: at, ankle: [at[4] * 0.1 + at[8] * 0.02 + at[12], at[5] * 0.1 + at[9] * 0.02 + at[13], at[6] * 0.1 + at[10] * 0.02 + at[14]] }; });
    // Hips ride only as high as the longer leg can reach
    legs.forEach(function (l) { var h = add(hip, R, l.f.side * 0.095), d = Math.hypot(l.ankle[0] - h[0], l.ankle[2] - h[2]); hip[1] = Math.min(hip[1], l.ankle[1] + Math.sqrt(Math.max(0.12, 0.73 - d * d)) + 0.02); }); var ahead = legs.map(function (l) { return (l.f.x - hip[0]) * F[0] + (l.f.z - hip[2]) * F[2]; }), stride = o.still ? 0 : (ahead[0] - ahead[1]); if (!o.hold && !o.hold2) tw += stride * 0.16; var R2 = side(o.yaw + tw);
    out.push({ part: who ? who + 'torso' : o.warm ? 'torsoWarm' : 'torso', at: set(hip, o.yaw + tw * 0.7, -lean) }); var up = [F[0] * Math.sin(lean), Math.cos(lean), F[2] * Math.sin(lean)];
    legs.forEach(function (l) { var f = l.f, h = add(add(hip, R, f.side * 0.095), [0, 1, 0], -0.02); leg(out, h, l.ankle, norm(add(add(F, R, f.side * 0.12), [0, 1, 0], low ? 0.7 : 0.1)), l.at); if (o.shoes) out.push({ part: 'shoe', at: set([f.x, f.y, f.z], f.way, (f.tip || 0) * 0.5) }); });
    [-1, 1].forEach(function (s) {
      // Arms go the other way from the legs, and bend more the faster you go
      var sh = add(add(hip, up, 0.46), R2, s * (who ? 0.215 : 0.235)), sw = stride * s * 0.62, run = o.fast || 0, hand, held = s > 0 ? o.hold : o.hold2;
      hand = held || add(add(add(sh, R, s * (0.05 + deep * 0.16) - s * run * 0.06), F, 0.05 + deep * 0.2 + run * 0.12 + sw * (0.72 + run * 0.15)), [0, 1, 0], -0.505 + deep * 0.26 + run * 0.24 + Math.abs(sw) * 0.14); if (o.shake) hand = add(hand, R, o.shake * s);
      arm(out, sh, hand, norm([-F[0] * 0.55 + R[0] * s * 0.6, -0.75, -F[2] * 0.55 + R[2] * s * 0.6]), F, o.warm, s < 0, o.hands, held && (s > 0 ? o.gripR : o.gripL) ? { along: s > 0 ? o.gripR : o.gripL } : null, who);
    });
    if (who) out.push({ part: who + 'head', at: set(add(hip, up, 0.53), o.yaw + (o.turn || 0), (o.nod || 0) - lean * 0.4) }); return out;
  }
  // In a seat. at: the truck's own table of numbers. grip: where the hands go, on the wheel's rim, or nothing for a passenger. seat: [across, up, back] from the driver's
  function sit(o) {
    var m = o.at, th = function (p) { return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]]; }, F = norm([-m[8], -m[9], -m[10]]), R = norm([m[0], m[1], m[2]]), U = norm([m[4], m[5], m[6]]), out = [], q = o.seat || [0, 0, 0], x = -0.24 + q[0], hip = th([x, 1.02 + q[1], 0.52 + q[2]]), who = o.who ? o.who + ':' : '';
    var b = 0.12, c = Math.cos(b), s = Math.sin(b), y = add(add([0, 0, 0], U, c), F, -s), z = add(add([0, 0, 0], F, -c), U, -s); out.push({ part: who ? who + 'torso' : o.warm ? 'torsoWarm' : 'torso', at: [R[0], R[1], R[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, hip[0], hip[1], hip[2], 1] });
    [-1, 1].forEach(function (s) {
      var h = th([x + s * 0.1, 0.99 + q[1], 0.46 + q[2]]), a = th([x + s * 0.11 + (s > 0 ? (o.pedal || 0) * 0.02 : 0), 0.78 + q[1], -0.4 + q[2] + (o.seat ? 0.22 : 0)]); leg(out, h, a, norm(add(U, F, 0.4)), null); out.push({ part: 'boot', at: (function () { var t = m.slice(), p = th([x + s * 0.11, 0.68 + q[1], -0.42 + q[2] + (o.seat ? 0.22 : 0)]); t[12] = p[0]; t[13] = p[1]; t[14] = p[2]; return t; })() });
      arm(out, add(add(hip, y, 0.46), R, s * 0.225), o.grip ? o.grip[s > 0 ? 1 : 0] : th([x + s * 0.13, 1.17 + q[1], 0.16 + q[2]]), norm(add(add([0, 0, 0], U, -1), R, s * 0.7)), F, o.warm, s < 0, o.hands, o.grip ? { along: o.rim[s > 0 ? 1 : 0] } : null, who);
    });
    if (who) { var n = add(hip, y, 0.53), t = o.turn || 0, X = add(add([0, 0, 0], R, Math.cos(t)), F, -Math.sin(t)), Z = cross(X, U); out.push({ part: who + 'head', at: [X[0], X[1], X[2], 0, U[0], U[1], U[2], 0, Z[0], Z[1], Z[2], 0, n[0], n[1], n[2], 1] }); } return out;
  }
  return { walk: walk, gait: gait, sit: sit, lay: lay, hang: hang, norm: norm, set: set, flat: flat, side: side };
})();
