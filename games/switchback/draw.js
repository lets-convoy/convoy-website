// Everything on the canvas: the mountainside, the road, the trucks and the marks that warn you.
window.SWITCHBACK_DRAW = (function () {
  'use strict';
  var SIM = window.SWITCHBACK_SIM, STEP = SIM.STEP, TRACK = SIM.TRACK, DROP = 26;
  // ground is the two tones of the mountainside. face and foot are the cliff under the road, and lip is the road's edge.
  var LOOKS = {
    ophir: { ground: ['#D2912F', '#C98529'], shade: '#A9672F', face: '#A9672F', foot: '#7E4A26', road: '#F0CF92', lip: '#D9AC62', rut: '#D3A65C', stone: ['#8FA3AB', '#3C5361'], leaf: '#22333F', trees: 0.55, dust: '#FBF6EA', pale: '#FBF6EA' },
    pines: { ground: ['#4C6573', '#3C5361'], shade: '#22333F', face: '#7E4A26', foot: '#5A3A26', road: '#EBCB92', lip: '#C99A55', rut: '#CFA260', stone: ['#8FA3AB', '#5E7684'], leaf: '#22333F', trees: 0.95, dust: '#F3E6CB', pale: '#FBF6EA' },
    mesa: { ground: ['#C97648', '#BE6A3E'], shade: '#8F452C', face: '#9A4B2F', foot: '#6B3122', road: '#F0C893', lip: '#D79A63', rut: '#D8A069', stone: ['#E0A070', '#7E3B27'], leaf: '#2F5446', trees: 0.12, dust: '#F4D29C', pale: '#FBF6EA' },
    dusk: { ground: ['#2F4452', '#273A47'], shade: '#17242D', face: '#8A5230', foot: '#53341F', road: '#E3B877', lip: '#BD8644', rut: '#C6954F', stone: ['#7390A0', '#4F6672'], leaf: '#5E7684', trees: 0.5, dust: '#F3E6CB', pale: '#FBF6EA' },
    winter: { ground: ['#E6EDF0', '#DAE4E8'], shade: '#A9BCC6', face: '#8FA3AB', foot: '#5E7684', road: '#C3D1D8', lip: '#F7FAFB', rut: '#A3B6C0', stone: ['#B3C5CE', '#4F6672'], leaf: '#22333F', trees: 0.7, dust: '#FFFFFF', pale: '#7390A0', snow: true }
  };
  var ctx, look = LOOKS.ophir, pass = 0;

  function hash(n) { return Math.abs(Math.sin(n * 12.9898 + 4.1) * 43758.5453) % 1; }
  function shape(color, list) { ctx.fillStyle = color; ctx.beginPath(); for (var i = 0; i < list.length; i += 2) ctx.lineTo(list[i], list[i + 1]); ctx.closePath(); ctx.fill(); }
  function disc(color, x, y, r) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
  // A box from x1 to x2 with rounded corners, centered on y = 0 unless it is moved.
  function box(color, x1, x2, half, round, y) {
    var t = (y || 0) - half, h = half * 2, r = Math.min(round || 0, half, (x2 - x1) / 2);
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x1 + r, t);
    ctx.arcTo(x2, t, x2, t + h, r); ctx.arcTo(x2, t + h, x1, t + h, r); ctx.arcTo(x1, t + h, x1, t, r); ctx.arcTo(x1, t, x2, t, r);
    ctx.closePath(); ctx.fill();
  }

  // The rule from Convoy: every solid thing gets one thin pale outline, and the ground stays flat.
  // It paints twice, first widened into one silhouette, then as normal on top.
  var RIM = 1.6;
  function outlined(paint) {
    var pale = look.pale, full = ctx.getTransform(), unit = Math.hypot(full.a, full.b), stroke = ctx.stroke;
    pass = 1;
    ctx.fill = function () {
      var t = ctx.getTransform();
      ctx.strokeStyle = pale; ctx.lineJoin = 'round'; ctx.lineWidth = RIM * 2 * unit / Math.hypot(t.a, t.b);
      stroke.call(ctx);
    };
    try { paint(); } finally { delete ctx.fill; }
    pass = 2; paint(); pass = 0;
  }

  // ---------- The mountainside ----------

  // Trees and rocks, kept clear of the road. Worked out once for each road.
  function prepare(road) {
    if (road.scenery) return;
    SIM.build(road);
    var P = road.points, L = 1e9, R = -1e9, T = 1e9, B = -1e9, items = [], cell = 74, look = LOOKS[road.look];
    P.slice(road.start - 25, road.finish + 25).forEach(function (p) { L = Math.min(L, p.x); R = Math.max(R, p.x); T = Math.min(T, p.y); B = Math.max(B, p.y); });
    road.box = { l: L, r: R, t: T, b: B };
    var n = 0, seed = road.id.length * 31 + P.length;
    for (var y = T - 700; y < B + 700; y += cell) for (var x = L - 900; x < R + 900; x += cell) {
      n++;
      var h = hash(n + seed); if (h > 0.62) continue;
      var px = x + hash(n * 3 + seed) * cell, py = y + hash(n * 7 + seed) * cell, near = 1e9;
      for (var i = 0; i < P.length; i += 3) { var dy = py - P[i].y, dx = px - P[i].x; near = Math.min(near, Math.hypot(dx, dy > 0 ? Math.max(0, dy - DROP - 36) : dy * 0.82)); }
      if (near < road.wide + 17) continue;
      var tree = hash(n * 11 + seed) < look.trees;
      items.push({ x: px, y: py, kind: tree ? 'pine' : hash(n * 5) < 0.3 && !look.snow ? 'bush' : 'rock', k: 0.75 + hash(n * 13) * 0.65, turn: hash(n * 17) * 6, near: near });
    }
    items.sort(function (a, b) { return a.y - b.y; });
    road.scenery = items;
  }

  function pine(x, y, k) {
    if (pass !== 2) { ctx.save(); ctx.fillStyle = look.shade; ctx.beginPath(); ctx.ellipse(x + 7 * k, y + 3 * k, 15 * k, 6 * k, 0, 0, 7); CanvasRenderingContext2D.prototype.fill.call(ctx); ctx.restore(); }
    shape(look.leaf, [x, y - 40 * k, x + 9 * k, y - 21 * k, x + 5 * k, y - 21 * k, x + 13 * k, y + 2, x - 13 * k, y + 2, x - 5 * k, y - 21 * k, x - 9 * k, y - 21 * k]);
  }
  function boulder(x, y, r, turn) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(turn);
    shape(look.stone[1], [-r, -r * 0.16, -r * 0.6, -r * 0.8, r * 0.12, -r, r * 0.8, -r * 0.6, r, r * 0.16, r * 0.55, r * 0.85, -r * 0.16, r, -r * 0.8, r * 0.6]);
    shape(look.stone[0], [-r * 0.78, -r * 0.2, -r * 0.5, -r * 0.68, r * 0.1, -r * 0.85, r * 0.55, -r * 0.35, -r * 0.1, r * 0.15]);
    ctx.restore();
  }

  // Wavy bands of two tones, like the contour lines on a map.
  function ground(v) {
    ctx.fillStyle = look.ground[0]; ctx.fillRect(v.l, v.t, v.r - v.l, v.b - v.t);
    ctx.fillStyle = look.ground[1];
    function edge(n, x) { return n * 130 + Math.sin(x / 170 + n * 1.7) * 34 + Math.sin(x / 71 + n) * 11; }
    for (var n = Math.floor((v.t - 60) / 260) * 2; n * 130 < v.b + 60; n += 2) {
      ctx.beginPath();
      for (var x = v.l; x < v.r + 24; x += 24) ctx.lineTo(x, edge(n, x));
      for (; x > v.l - 24; x -= 24) ctx.lineTo(x, edge(n + 1, x));
      ctx.fill();
    }
  }

  // The road's outline from point a to point b, pulled in from its edges by `inset`.
  function strip(road, a, b, inset, s) {
    var P = road.points, W = road.wide - inset, i, p, w;
    ctx.beginPath();
    for (i = a; i <= b; i++) { p = P[i]; w = W - bite(s, 1, i); ctx.lineTo(p.x - Math.sin(p.a) * w, p.y + Math.cos(p.a) * w); }
    for (i = b; i >= a; i--) { p = P[i]; w = W - bite(s, 0, i); ctx.lineTo(p.x + Math.sin(p.a) * w, p.y - Math.cos(p.a) * w); }
    ctx.closePath();
  }
  function bite(s, right, i) {
    if (!s || !s.road.points[i].loose) return 0;
    var gone = s.broken(right, i);
    return gone ? gone + (hash(i * 7 + right) - 0.5) * 3.5 : 0;
  }
  // The parts of the road that are in view, as [from, to].
  function visible(road, v, rough) {
    var P = road.points, out = [], run = null, gap = road.wide + 60, by = rough ? 2 : 1;
    for (var i = 0; i < P.length; i += by) {
      var p = P[i];
      if (p.x > v.l - gap && p.x < v.r + gap && p.y > v.t - gap && p.y < v.b + gap) { if (!run) out.push(run = [Math.max(0, i - 1), i]); run[1] = Math.min(P.length - 1, i + 1); } else run = null;
    }
    return out;
  }

  function roadway(road, v, s) {
    var parts = visible(road, v), P = road.points;
    function paint(color, inset, dx, dy) {
      ctx.fillStyle = color;
      if (dx || dy) ctx.translate(dx, dy);
      parts.forEach(function (p) { strip(road, p[0], p[1], inset, s); ctx.fill(); });
      if (dx || dy) ctx.translate(-dx, -dy);
    }
    // The shade it casts, the cliff under it, then the top.
    paint(look.shade, -4, 15, DROP + 9);
    for (var h = DROP; h > 0; h -= 4) paint(h > DROP * 0.5 ? look.foot : look.face, 0, 0, h);
    paint(look.lip, 0, 0, 0);
    paint(look.road, 5, 0, 0);
    // Cracks along a loose edge.
    ctx.strokeStyle = look.foot; ctx.lineWidth = 1.5; ctx.lineCap = 'round'; ctx.beginPath();
    parts.forEach(function (part) {
      for (var i = part[0]; i < part[1]; i++) if (P[i].loose && i % 3 === 0) for (var r = 0; r < 2; r++) {
        var p = P[i], w = road.wide - bite(s, r, i), k = r ? 1 : -1, d = 5 + hash(i + r) * 6, slant = (hash(i * 3 + r) - 0.5) * 7;
        ctx.moveTo(p.x - Math.sin(p.a) * w * k, p.y + Math.cos(p.a) * w * k);
        ctx.lineTo(p.x - Math.sin(p.a) * (w - d) * k + Math.cos(p.a) * slant, p.y + Math.cos(p.a) * (w - d) * k + Math.sin(p.a) * slant);
      }
    });
    ctx.stroke();
    line(road, road.start); line(road, road.finish);
  }
  // A checkered line across the road.
  function line(road, at) {
    var p = road.points[at], n = 10, size = road.wide * 2 / n;
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a);
    for (var i = 0; i < n; i++) for (var j = 0; j < 2; j++) { ctx.fillStyle = (i + j) % 2 ? '#22333F' : '#FBF6EA'; ctx.fillRect(j * 7 - 7, -road.wide + i * size, 7.3, size + 0.2); }
    ctx.restore();
  }
  function gate(road, at, flag) {
    var p = road.points[at];
    [-1, 1].forEach(function (k) {
      var x = p.x - Math.sin(p.a) * (road.wide - 1) * k, y = p.y + Math.cos(p.a) * (road.wide - 1) * k, w = Math.sin(clock * 5 + k) * 2;
      outlined(function () {
        shape('#22333F', [x - 1.6, y + 1, x - 1.6, y - 34, x + 1.6, y - 34, x + 1.6, y + 1]);
        shape(flag, [x + 1.6, y - 34, x + 20, y - 28 + w, x + 1.6, y - 21]);
      });
    });
  }

  // ---------- Trucks, seen from above ----------

  // x runs along the truck with the front axle at 0.
  function wheels(base, turn, extra) {
    [0, -base].concat(extra || []).forEach(function (x, i) {
      [-1, 1].forEach(function (k) {
        ctx.save(); ctx.translate(x, k * TRACK); if (!i) ctx.rotate(turn);
        box('#111B22', -5.5, 5.5, 2.7, 1.6); ctx.restore();
      });
    });
  }
  function glass(x1, x2, a, b) { shape('#FBF6EA', [x1, -a, x2, -b, x2, b, x1, a]); }
  var ART = {
    jeep: function (T, turn) {
      wheels(T.base, turn);
      box('#111B22', -T.base - 14, -T.base - 8, 5.5, 2.5);
      box('#A9672F', -T.base - 10, 8, 9.5, 3);
      box('#C07C40', -5, 7, 6, 2);
      glass(-11, -6.5, 7, 8);
      box('#7E4A26', -T.base - 7, -12, 7.6, 2);
      box('#F3E6CB', -T.base - 5, -T.base + 1, 5.5, 1);
    },
    wagon: function (T, turn) {
      wheels(T.base, turn);
      box('#3C5361', -T.base - 13, 10, 10, 3.5);
      box('#4F6672', -5, 8.5, 7, 2);
      glass(-11.5, -6.5, 7.4, 8.6);
      box('#2C404D', -T.base - 10.5, -13, 8.2, 2);
      box('#8FA3AB', -T.base - 6, -17, 5.6, 1);
      [-T.base, -T.base + 7, -T.base + 14].forEach(function (x) { box('#2C404D', x, x + 1.8, 5.6, 0); });
    },
    pickup: function (T, turn) {
      wheels(T.base, turn);
      box('#22333F', -T.base - 13, 10, 10, 3.5);
      box('#33485A', -5, 8.5, 7, 2);
      glass(-11.5, -6.5, 7.4, 8.6);
      box('#33485A', -19, -13, 8, 1.5);
      box('#E0A23A', -T.base - 11, -21, 8.8, 2);
      box('#C98529', -T.base - 11, -21, 1, 0);
    },
    hauler: function (T, turn) {
      wheels(T.base, turn, [-T.base + 12.5]);
      box('#3A2A20', -T.base - 17, -16, 10.5, 1.5);
      [-6.6, 0, 6.6].forEach(function (y, i) { box(['#A9672F', '#BC7A3E', '#A9672F'][i], -T.base - 14, -19, 3, 3, y); box('#F0CF92', -T.base - 14, -T.base - 11.5, 2.4, 1.2, y); });
      box('#22333F', -T.base, -T.base + 2.4, 10, 0); box('#22333F', -30, -27.6, 10, 0);
      box('#E0A23A', -16, 11, 10.5, 3.5);
      box('#C98529', -14, -7, 8.4, 2);
      glass(-5.5, 0, 7.6, 9);
    }
  };
  function truck(kind, x, y, a, turn, size, flat) {
    var T = SIM.TRUCKS[kind];
    if (!flat) { ctx.save(); ctx.translate(x + 3, y + 5); ctx.rotate(a); box('rgba(17,27,34,.22)', -T.base - T.tail, T.nose, 11, 4); ctx.restore(); }
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); if (size) ctx.scale(size, size);
    outlined(function () { ART[kind](T, Math.max(-0.6, Math.min(0.6, turn || 0))); });
    ctx.restore();
  }

  // ---------- The line, and what it will do to the last truck ----------

  function wheelLine(t, from, to, side) {
    ctx.beginPath();
    for (var i = Math.max(1, from); i <= to; i += 2) {
      var f = line_[i], rx = t.rx[i], ry = t.ry[i], dx = f.x - rx, dy = f.y - ry, d = Math.hypot(dx, dy) || 1;
      ctx.lineTo(rx - dy / d * TRACK * side, ry + dx / d * TRACK * side);
    }
    ctx.stroke();
  }
  var line_ = [];
  function tracks(s) {
    line_ = s.line;
    ctx.lineCap = 'butt'; ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = look.rut;
    s.trucks.forEach(function (t) { var to = Math.min(t.i, s.line.length - 1); [-1, 1].forEach(function (k) { wheelLine(t, to - 330, to, k); }); });
  }
  // Dashes show where the longest truck's back wheels will go. Red means one will go over the edge at this speed.
  function forecast(s) {
    if (s.trucks.length < 2 || s.over) return;
    var last = s.trucks[s.trucks.length - 1], n = s.line.length - 1, room = s.slack();
    line_ = s.line;
    ctx.strokeStyle = '#22333F'; ctx.lineWidth = 1.8; ctx.setLineDash([6, 6]);
    [-1, 1].forEach(function (k) { wheelLine(last, last.i, n, k); });
    ctx.setLineDash([]);
    s.risks().forEach(function (r) {
      var bad = r.hang > room, side = r.spot.right ? 1 : -1, t = r.truck;
      ctx.lineCap = 'round'; ctx.lineWidth = bad ? 6 : 4; ctx.strokeStyle = bad ? '#A3352A' : '#E0A23A';
      ctx.beginPath();
      for (var i = r.from; i <= r.to; i++) { var q = t.spot[i]; if (q.right === r.spot.right) ctx.lineTo(q.x, q.y); }
      ctx.stroke();
      var p = s.road.points[r.spot.road], x = r.spot.x - Math.sin(p.a) * 24 * side, y = r.spot.y + Math.cos(p.a) * 24 * side, k = bad ? 1 + Math.sin(clock * 14) * 0.1 : 0.85;
      outlined(function () { disc(bad ? '#A3352A' : '#E0A23A', x, y, 12 * k); });
      ctx.fillStyle = bad ? '#FBF6EA' : '#22333F'; ctx.font = '800 ' + 20 * k + 'px Rokkitt, Rockwell, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', x, y + 1); ctx.textBaseline = 'alphabetic';
      if (bad) label('Brake', x, y - 18, 1);
    });
  }
  function label(words, x, y, alpha) {
    var unit = ctx.getTransform().a / ratio, size = Math.max(16, 17 / unit);
    ctx.globalAlpha = alpha; ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.font = '700 ' + size + 'px Rokkitt, Rockwell, serif'; ctx.lineWidth = size / 4;
    ctx.strokeStyle = '#FBF6EA'; ctx.fillStyle = '#22333F'; ctx.strokeText(words, x, y); ctx.fillText(words, x, y); ctx.globalAlpha = 1;
  }

  // ---------- Putting it together ----------

  var clock = 0, ratio = 1;
  // view is { w, h, dpr, k, x, y }: the size in CSS pixels, how big a unit is, and the middle of the picture in units.
  // cx and cy say where on the canvas that middle goes. more is { clock, ghost, puffs, pops, plain }.
  function scene(context, view, road, s, more) {
    ctx = context; look = LOOKS[road.look]; more = more || {}; clock = more.clock || 0; ratio = view.dpr;
    prepare(road);
    var k = view.k, cx = view.cx === undefined ? view.w / 2 : view.cx, cy = view.cy === undefined ? view.h / 2 : view.cy;
    var v = { l: view.x - cx / k, t: view.y - cy / k };
    v.r = v.l + view.w / k; v.b = v.t + view.h / k;
    ctx.setTransform(k * view.dpr, 0, 0, k * view.dpr, (cx - view.x * k) * view.dpr, (cy - view.y * k) * view.dpr);
    ground(v);
    // Rocks and trees stand on the slope below the road, so they go under it. The road's cliff never reaches one that's in front.
    var wrecks = s ? s.wrecks : [];
    wrecks.forEach(function (w) { if (w.age >= FALL) wreck(w); });
    road.scenery.forEach(function (o) {
      if (o.x < v.l - 40 || o.x > v.r + 40 || o.y < v.t - 20 || o.y > v.b + 60) return;
      outlined(function () {
        if (o.kind === 'pine') pine(o.x, o.y, o.k);
        else if (o.kind === 'bush') { disc(look.leaf, o.x, o.y, 6 * o.k); disc(look.leaf, o.x + 7 * o.k, o.y + 2, 4.5 * o.k); }
        else { boulder(o.x, o.y, 11 * o.k, o.turn); if (o.k > 1.05) boulder(o.x + 13, o.y + 5, 6, o.turn * 2); }
      });
    });
    roadway(road, v, s);
    if (!s) return;
    tracks(s);
    if (!more.plain) forecast(s);
    if (more.ghost) { ctx.globalAlpha = 0.42; truck('jeep', more.ghost.x, more.ghost.y, more.ghost.a, 0, 1, true); ctx.globalAlpha = 1; }
    (more.puffs || []).forEach(function (p) { ctx.globalAlpha = 0.55 * (1 - p.age); disc(p.color || look.dust, p.x, p.y, p.r * (1 + 1.8 * p.age)); });
    ctx.globalAlpha = 1;
    s.trucks.slice().reverse().forEach(function (t) { var p = s.pose(t); truck(t.kind, p.x, p.y, p.a, SIM.wrap(p.dir - p.a)); });
    gate(road, road.start, '#E0A23A'); gate(road, road.finish, '#A3352A');
    wrecks.forEach(function (w) { if (w.age < FALL) wreck(w); });
    (more.pops || []).forEach(function (p) { label(p.text, p.x, p.y - 26 * p.age, 1 - p.age * p.age); });
  }

  // A truck going over the edge, then lying below it.
  var FALL = 0.75;
  function wreck(w) {
    var k = Math.min(1, w.age / FALL), T = SIM.TRUCKS[w.kind], a = w.a + w.spin * 0.9 * k, size = 1 - 0.3 * k;
    var x = w.x + (w.ox * 58 + Math.cos(w.a) * w.v * 0.25) * k, y = w.y + (w.oy * 58 + Math.sin(w.a) * w.v * 0.25) * k + DROP * k * k;
    truck(w.kind, x + Math.cos(a) * T.base / 2 * size, y + Math.sin(a) * T.base / 2 * size, a, 0.4, size, true);
  }

  return {
    LOOKS: LOOKS, FALL: FALL, scene: scene, prepare: prepare,
    // The whole road on one small canvas.
    map: function (canvas, road) {
      prepare(road);
      var b = road.box, pad = road.wide + 45, w = b.r - b.l + pad * 2 - 120, h = b.b - b.t + pad * 2, k = Math.min(canvas.width / w, canvas.height / h);
      scene(canvas.getContext('2d'), { w: canvas.width, h: canvas.height, dpr: 1, k: k, x: (b.l + b.r) / 2, y: (b.t + b.b) / 2 + 8 }, road, null, {});
    }
  };
})();
