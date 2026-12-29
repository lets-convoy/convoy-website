// The physics: one truck at a time on a trail made of convex solids. Nothing here draws or makes a sound.
// Everything that moves on a trail is worked out from the time alone, so the same inputs always give the same run.
// That is what lets bots.js plan ahead by driving copies of a truck.
window.BAD_ROAD_SIM = (function () {
  'use strict';
  var CELL = 40, STEP = 1 / 120;
  var GRAVITY = 1500, TOP = 400, JUMP = 680, LAUNCH = 1010;
  var BASE = 54, WHEEL = 12.5, REACH = 20, TRAVEL = 12; // wheelbase, wheel radius, how far the wheels hang, how far they compress
  var CLING = 5000;                                     // how hard a flying eagle's back holds a truck's wheels
  var SPRING = 230, DAMP = 11, TURN = 620;              // suspension, and how hard the body is to turn
  // The body as circles, relative to its middle: tail, cabin, nose.
  var BODY = [[-29, -4, 12], [-8, -13, 14], [29, -1, 11]];
  var HIT = [0, 0, 0, false]; // depth, normal x, normal y, is it a corner

  function box(x, y, w, h) { return [x, y, x + w, y, x + w, y + h, x, y + h]; }
  function solid(pts, extra) {
    var s = Object.assign({ pts: pts, nx: [], ny: [], len: [], shared: [], x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9, lift: null }, extra), n = pts.length / 2;
    for (var i = 0; i < n; i++) {
      var x = pts[i * 2], y = pts[i * 2 + 1], j = (i + 1) % n, dx = pts[j * 2] - x, dy = pts[j * 2 + 1] - y, l = Math.hypot(dx, dy);
      s.nx.push(dy / l); s.ny.push(-dx / l); s.len.push(l); s.shared.push(false);
      s.x0 = Math.min(s.x0, x); s.x1 = Math.max(s.x1, x); s.y0 = Math.min(s.y0, y); s.y1 = Math.max(s.y1, y);
    }
    return s;
  }
  function inside(s, x, y, slack) {
    for (var i = 0; i < s.nx.length; i++) if ((x - s.pts[i * 2]) * s.nx[i] + (y - s.pts[i * 2 + 1]) * s.ny[i] > slack) return false;
    return true;
  }
  // Mark corners that butt up against another solid, so wheels don't catch on the joins.
  function join(solids) {
    solids.forEach(function (s) {
      for (var i = 0; i < s.nx.length; i++) s.shared[i] = !s.lift && solids.some(function (o) { return o !== s && !o.lift && inside(o, s.pts[i * 2], s.pts[i * 2 + 1], 1); });
    });
  }

  function touch(s, cx, cy, r) {
    var n = s.nx.length, best = -1e9, at = 0, i, d;
    for (i = 0; i < n; i++) {
      d = (cx - s.pts[i * 2]) * s.nx[i] + (cy - s.pts[i * 2 + 1]) * s.ny[i];
      if (d > r) return false;
      if (d > best) { best = d; at = i; }
    }
    var px = s.pts[at * 2], py = s.pts[at * 2 + 1], along = (cx - px) * -s.ny[at] + (cy - py) * s.nx[at];
    if (best > 0 && (along < 0 || along > s.len[at])) {
      if (along > 0) { at = (at + 1) % n; px = s.pts[at * 2]; py = s.pts[at * 2 + 1]; }
      d = Math.hypot(cx - px, cy - py);
      if (d >= r) return false;
      HIT[0] = r - d; HIT[1] = (cx - px) / d; HIT[2] = (cy - py) / d; HIT[3] = s.shared[at];
      return true;
    }
    HIT[0] = r - best; HIT[1] = s.nx[at]; HIT[2] = s.ny[at]; HIT[3] = false;
    return true;
  }

  // How far a winch lift or an eagle has moved at time t, and how fast it's going. Sets x, y, vx, v, and `off` while it's not there.
  // A lift rests at each end.
  function liftAt(l, t) {
    if (l.fly) return flyAt(l, t);
    var k = ((t + l.phase) / l.period) % 1, u, m = 0.32, r = 0.18; // move, rest, move, rest
    if (k < m) { u = k / m; l.y = -l.rise * u * u * (3 - 2 * u); l.v = -l.rise * 6 * u * (1 - u) / (m * l.period); }
    else if (k < m + r) { l.y = -l.rise; l.v = 0; }
    else if (k < m * 2 + r) { u = (k - m - r) / m; l.y = -l.rise * (1 - u * u * (3 - 2 * u)); l.v = l.rise * 6 * u * (1 - u) / (m * l.period); }
    else { l.y = 0; l.v = 0; }
    return l;
  }
  // An eagle climbs out of its nest, perches, then flies level until something's in the way (`range`). Then it's off into the sky,
  // too high to touch, and the next one climbs out. The first is already perched when a round starts. `gone` is how long it's been leaving.
  var CLIMB = 0.5, PERCH = 0.5, PICKUP = 0.4;
  function flyAt(l, t) {
    var period = Math.max(3, CLIMB + PERCH + PICKUP + l.range / l.speed + 1), u = t - l.delay, c = u < 0 ? CLIMB : (u + CLIMB) % period, age = c - CLIMB - PERCH, k;
    l.x = l.y = l.v = l.vx = l.gone = 0; l.off = false;
    if (c < CLIMB) { k = c / CLIMB; l.y = l.deep * (1 - k * k * (3 - 2 * k)); l.v = -l.deep * 6 * k * (1 - k) / CLIMB; return l; }
    if (age <= 0) return l;
    var gone = age < PICKUP ? l.speed * age * age / PICKUP / 2 : l.speed * (age - PICKUP / 2);
    l.vx = l.dx * l.speed * Math.min(1, age / PICKUP); l.x = l.dx * gone;
    if (gone > l.range) { l.off = true; l.gone = (gone - l.range) / l.speed; }
    return l;
  }
  // Where a tumbleweed or falling rock is, or null between throws. `age` is the time since it set off.
  // Launchers take turns: the first shots leave a fifth of a second apart, soon after the start.
  function turnOf(id, period) { return (period - id % 5 * 0.2) % period; }
  function shotAt(h, t) {
    var age = ((t + h.phase) % h.period) - h.wait;
    if (age < 0 || age > t) return null; // Nothing sets off before the round does, or it would start in mid-air.
    var gone = h.accel ? h.accel * age * age / 2 : h.speed * age;
    if (gone > h.range) return null;
    // Some bounce (`hop`), some flutter (`wave`), and snowballs get bigger as they go (`grow`).
    var r = h.r + (h.grow ? Math.min(h.grow, gone / 22) : 0), up = (h.hop ? Math.abs(Math.sin(gone / 62)) * h.hop : 0) + (h.wave ? Math.sin(gone / 52) * h.wave : 0) + r - h.r;
    return { x: h.x + h.dx * gone, y: h.y + h.dy * gone - up, r: r, age: age, gone: gone };
  }
  function elkAt(e, t) {
    var span = e.x1 - e.x0, k = span ? ((t * e.speed + e.phase) % (span * 2)) : 0;
    return { x: e.x0 + (k < span ? k : span * 2 - k), face: k < span ? 1 : -1 };
  }

  function truck(x, y) {
    return { x: x, y: y, a: 0, vx: 0, vy: 0, w: 0, t: 0, ground: 0, buffer: 0, rising: false, held: false, mud: null, deep: 0, snag: false, stun: 0, cool: 0,
      sink: [0, 0], wheels: 0, roof: 0, dead: null, done: false, by: null, byAt: -9, event: null, hard: 0, spin: 0, jumped: false };
  }
  function copy(t) { var c = Object.assign({}, t); c.sink = [t.sink[0], t.sink[1]]; return c; }

  function push(t, nx, ny, rx, ry, j) { t.vx += nx * j; t.vy += ny * j; t.w += (rx * ny - ry * nx) * j / TURN; }

  // One step of 1/120 s. dir is -1, 0 or 1. pad makes traps a little bigger, which keeps a planner from cutting it too fine.
  function step(t, dir, jump, world, pad) {
    if (t.dead) return;
    var dt = STEP, time = t.t += dt, i, k, s, solids = world.solids, mudNow = t.mud;
    t.event = null; t.hard = 0; t.jumped = false;
    if (t.stun > 0) { t.stun -= dt; dir = 0; }
    if (t.cool > 0) t.cool -= dt;
    if (jump && !t.held) t.buffer = 0.13; else t.buffer -= dt;
    t.held = jump;
    if (t.rising && t.vy >= 0) t.rising = false;
    t.vy += GRAVITY * (t.rising && !jump ? 2.3 : 1) * dt;
    t.vy = Math.min(t.vy, 1000);
    t.x += t.vx * dt; t.y += t.vy * dt; t.a += t.w * dt;
    if (t.a > Math.PI) t.a -= Math.PI * 2; else if (t.a < -Math.PI) t.a += Math.PI * 2;

    var near = world.near; near.length = 0;
    for (i = 0; i < solids.length; i++) {
      s = solids[i];
      var ox = 0, oy = 0;
      if (s.lift) { if (liftAt(s.lift, time).off) continue; ox = s.lift.x; oy = s.lift.y; }
      if (t.x > s.x0 + ox - 60 && t.x < s.x1 + ox + 60 && t.y > s.y0 + oy - 60 && t.y < s.y1 + oy + 60) near.push(s);
    }

    // Wheels: a spring along whatever they rest on, and a hard stop once they run out of travel.
    var wheels = 0, mud = null, cos = Math.cos(t.a), sin = Math.sin(t.a), top = mudNow ? TOP * mudNow.top : TOP;
    for (k = 0; k < 2; k++) {
      var lx = (k ? 0.5 : -0.5) * BASE, wx = t.x + lx * cos - REACH * sin, wy = t.y + lx * sin + REACH * cos, sink = 0, face = false, kept = null, pass;
      for (pass = 0; pass < 2; pass++) for (i = 0; i < near.length; i++) {
        s = near[i];
        var mx = 0, ly = 0, lu = 0, lv = 0;
        if (s.lift) { mx = s.lift.x; ly = s.lift.y; lu = s.lift.vx; lv = s.lift.v; }
        if (!touch(s, wx - mx, wy - ly, WHEEL)) continue;
        if (!pass) { if (!HIT[3]) face = true; continue; }
        if (HIT[3] && face) continue; // The join between two solids, already covered by the flat of one of them.
        var d = HIT[0], nx = HIT[1], ny = HIT[2], up = nx * sin - ny * cos;
        var rx = wx - nx * (WHEEL - d) - t.x, ry = wy - ny * (WHEEL - d) - t.y;
        var vx = t.vx - t.w * ry - lu, vy = t.vy + t.w * rx - lv, vn = vx * nx + vy * ny, arm = rx * ny - ry * nx;
        if (up > 0.35 && ny < -0.2) {
          wheels++;
          sink = Math.max(sink, Math.min(d, TRAVEL));
          var force = Math.max(0, SPRING * Math.min(d, TRAVEL) - DAMP * vn);
          push(t, nx, ny, rx, ry, force * dt);
          if (d > TRAVEL) {
            t.x += nx * (d - TRAVEL) * 0.7; t.y += ny * (d - TRAVEL) * 0.7;
            if (vn < 0) { t.hard = Math.max(t.hard, -vn); push(t, nx, ny, rx, ry, -vn * 0.85 / (1 + arm * arm / TURN)); }
          }
          // Drive along the surface. It acts at the middle of the truck, with a little squat, so nobody loops out.
          // An eagle's back holds on to a truck, on ice too, so holding a direction can't drive off it. Jumping lets go.
          var riding = s.lift && s.lift.fly && !t.rising;
          var gx = -ny, gy = nx, speed = (t.vx - lu) * gx + (t.vy - lv) * gy, want = riding ? 0 : dir * top;
          var most = (riding ? CLING : (dir ? (dir * speed < 0 ? 2600 : 1250) : 1700) * (mudNow ? 0.8 : 1) * (world.grip || 1) * (s.slick || 1)) / 2 * dt;
          var gain = Math.max(-most, Math.min(most, (want - speed) * 0.5));
          t.vx += gx * gain; t.vy += gy * gain;
          t.w -= gain * 0.0028 * (dir || 0.4);
        } else {
          t.x += nx * d * 0.8; t.y += ny * d * 0.8;
          if (lu) shove(t, s, nx);
          if (vn < 0) push(t, nx, ny, rx, ry, -vn / (1 + arm * arm / TURN));
        }
      }
      t.sink[k] = sink;
      for (i = 0; i < world.zones.length; i++) {
        var z = world.zones[i], bottom = wy + WHEEL;
        if (wx < z.x0 || wx > z.x1 || bottom < z.y0 - 4 || bottom > z.y1 + 14) continue;
        if (z.kind === 'mud') { mud = z; blame(t, z.piece); }
        else if (z.kind === 'spring' && t.cool <= 0 && t.vy > -150) {
          t.vy = -LAUNCH; t.w *= 0.3; t.rising = false; t.cool = 0.25; t.ground = 0; t.buffer = 0; t.event = 'spring'; blame(t, z.piece);
        }
      }
    }
    t.mud = mud;
    t.deep = mud && mud.sinks ? t.deep + dt : 0;
    if (t.deep > 0 && t.deep > mud.sinks) return die(t, 'mud', mud.piece);

    // Body.
    var roof = false;
    for (k = 0; k < BODY.length; k++) {
      var b = BODY[k], bx = t.x + b[0] * cos - b[1] * sin, by = t.y + b[0] * sin + b[1] * cos;
      for (i = 0; i < near.length; i++) {
        s = near[i];
        var hx = 0, hy = 0, hu = 0, hv = 0;
        if (s.lift) { hx = s.lift.x; hy = s.lift.y; hu = s.lift.vx; hv = s.lift.v; }
        if (!touch(s, bx - hx, by - hy, b[2])) continue;
        if (hu) shove(t, s, HIT[1]);
        var qx = bx - HIT[1] * b[2] - t.x, qy = by - HIT[2] * b[2] - t.y, ux = t.vx - t.w * qy - hu, uy = t.vy + t.w * qx - hv, un = ux * HIT[1] + uy * HIT[2], ar = qx * HIT[2] - qy * HIT[1];
        t.x += HIT[1] * HIT[0] * 0.8; t.y += HIT[2] * HIT[0] * 0.8;
        if (HIT[2] < -0.5) roof = true;
        if (un < 0) {
          if (-un > 260) t.hard = Math.max(t.hard, -un);
          push(t, HIT[1], HIT[2], qx, qy, -un * 1.12 / (1 + ar * ar / TURN));
          var tx = -HIT[2], ty = HIT[1], ut = ux * tx + uy * ty;
          t.vx -= tx * ut * 0.03; t.vy -= ty * ut * 0.03;
        }
      }
    }

    t.wheels = wheels;
    t.roof = roof && !wheels ? t.roof + dt : 0;
    if (wheels) t.ground = 0.1; else t.ground -= dt;
    if (!wheels) {
      if (dir) { var lack = dir * TOP - t.vx; t.vx += Math.max(-1050 * dt, Math.min(1050 * dt, lack)); }
      else if (t.stun <= 0) t.vx -= t.vx * 0.9 * dt;
      var level = Math.max(-0.3, Math.min(0.3, t.vy / 3200 * (t.vx < 0 ? -1 : 1)));
      t.w += ((level - t.a) * 55 - t.w * 9) * dt;
      if (t.roof > 0.35) { t.vy = -260; t.w += t.a > 0 ? -7 : 7; t.roof = 0; }
    } else t.w += (-t.w * 5 - (wheels < 2 ? t.a * 14 : 0)) * dt;

    if (t.buffer > 0 && t.ground > 0 && t.stun <= 0 && !(mudNow && !mudNow.jump)) {
      t.vy = Math.min(t.vy, 0) * 0.35 - JUMP * (mudNow ? mudNow.jump : 1);
      t.w *= 0.4; t.w -= 0.5 * (dir || 0); t.rising = true; t.buffer = 0; t.ground = 0; t.jumped = true;
    }

    // Things that hurt.
    pad = pad || 0;
    for (i = 0; i < world.elk.length; i++) {
      var e = world.elk[i], q = elkAt(e, time);
      if (t.cool <= 0 && over(t, q.x - 24 - pad, e.y - 56 - pad, q.x + 24 + pad, e.y, 0)) {
        if (e.bites) return die(t, 'elk', e.piece);
        var side = t.x < q.x ? -1 : 1;
        t.vx = side * e.kick[0]; t.vy = -e.kick[1]; t.w = side * 5; t.rising = false; t.stun = 0.4; t.cool = 0.5; t.ground = 0; t.event = 'elk'; blame(t, e.piece);
      }
    }
    t.snag = false;
    for (i = 0; i < world.spikes.length; i++) {
      var c = world.spikes[i];
      if (!over(t, c.x0 - pad, c.y0 - pad, c.x1 + pad, c.y1, 0)) continue;
      if (!c.tangles) return die(t, 'cactus', c.piece);
      t.vx *= 0.9; t.vy *= 0.94; t.w *= 0.94; t.snag = true; blame(t, c.piece);
    }
    for (i = 0; i < world.shots.length; i++) {
      var h = world.shots[i], p;
      if (h.dx ? Math.abs(t.y - h.y) > 70 + (h.hop || h.wave || h.grow || 0) * 2 : Math.abs(t.x - h.x) > 80) continue;
      if (!(p = shotAt(h, time)) || !over(t, p.x, p.y, p.x, p.y, p.r + pad)) continue;
      if (!h.flings && !h.dumps) return die(t, h.kind, h.piece);
      if (t.cool > 0 || t.done) continue;
      if (h.flings) { t.vx = h.dx * 300; t.vy = -820; t.w = h.dx * 9; } else { t.vx *= 0.2; t.vy = Math.max(0, t.vy) + 420; }
      t.rising = false; t.stun = 0.5; t.cool = 0.8; t.ground = 0; t.event = h.kind; blame(t, h.piece);
    }
    if (t.y > world.floor) return die(t, 'fell', t.t - t.byAt < 2.5 ? t.by : null);
    if (t.x < 24) { t.x = 24; t.vx = Math.max(0, t.vx); }
    var g = world.goal;
    if (!t.done && t.x >= g.x0 && t.x <= g.x1 && t.y >= g.y0 && t.y <= g.y1) { t.done = true; t.at = time; }
    t.spin += t.vx * dt / WHEEL;
  }
  function blame(t, piece) { t.by = piece; t.byAt = t.t; }
  // An eagle's owner gets the credit for whoever it pushes, but not for a rider who falls off.
  function shove(t, s, nx) { if (nx * s.lift.vx > 0 && Math.abs(nx) > 0.5) blame(t, s.piece); }
  function die(t, how, piece) { if (!t.done) { t.dead = how; t.killer = piece || null; } }
  // Is any part of the truck within r of this box?
  function over(t, x0, y0, x1, y1, r) {
    if (t.x < x0 - r - 60 || t.x > x1 + r + 60 || t.y < y0 - r - 60 || t.y > y1 + r + 60) return false;
    var cos = Math.cos(t.a), sin = Math.sin(t.a);
    for (var k = 0; k < 5; k++) {
      var lx = k < 3 ? BODY[k][0] : (k - 3.5) * BASE, ly = k < 3 ? BODY[k][1] : REACH - 3, rad = (k < 3 ? BODY[k][2] : WHEEL) - 2;
      var cx = t.x + lx * cos - ly * sin, cy = t.y + lx * sin + ly * cos;
      var dx = cx - Math.max(x0, Math.min(x1, cx)), dy = cy - Math.max(y0, Math.min(y1, cy));
      if (dx * dx + dy * dy < (rad + r) * (rad + r)) return true;
    }
    return false;
  }

  return { CELL: CELL, STEP: STEP, BASE: BASE, WHEEL: WHEEL, REACH: REACH, box: box, solid: solid, join: join, liftAt: liftAt, shotAt: shotAt, turnOf: turnOf, elkAt: elkAt, truck: truck, copy: copy, step: step };
})();
