// Everything on the canvas: the backdrop, the board and the trucks. Adapted from Hold the Pass.
// Board positions are u (right), v (down) in cells, and h (up) in tiles. project() turns them into canvas units,
// where a tile is 64 wide. The board is seen from in front, so a swipe to the right drives to the right.
window.TRAIL_DRAW = (function () {
  'use strict';
  var SIM = window.TRAIL_SIM, TILT = 0.76, UP = 46, DEEP = 0.85, HEAD = 0.75;
  var LOOKS = {
    pass: { ridge: 'peak', sky: '#F3E6CB', far: '#8FA3AB', mid: '#3C5361', near: '#22333F', land: '#C98529', ground: ['#E0A23A', '#DA9A31'], pad: '#F0CF92', rut: '#C98529', front: '#A9672F', band: '#7E4A26', stone: ['#8FA3AB', '#3C5361'], leaf: '#22333F', dust: '#F3E6CB', pale: '#FBF6EA', pit: ['#7E4A26', '#3A2418'], mud: ['#6B4226', '#85552F'], line: '#22333F' },
    mesa: { ridge: 'mesa', sky: '#F4D29C', far: '#DC9C6B', mid: '#B8623A', near: '#7E3B27', land: '#C4803F', ground: ['#CF7F50', '#C97648'], pad: '#EDC08A', rut: '#A9522F', front: '#A9522F', band: '#5A2A1D', stone: ['#E0A070', '#7E3B27'], leaf: '#2F5446', dust: '#F4D29C', pale: '#FBF6EA', pit: ['#7E3B27', '#3A1B14'], mud: ['#5A2A1D', '#7A4230'], line: '#22333F' },
    winter: { ridge: 'peak', snow: true, sky: '#C9D8DF', far: '#A9BCC6', mid: '#7390A0', near: '#4F6672', land: '#DCE6EA', ground: ['#F1F5F6', '#E5EDF0'], pad: '#B9CBD3', rut: '#8FA3AB', front: '#A3B8C2', band: '#5E7684', stone: ['#C3D0D6', '#4F6672'], leaf: '#22333F', dust: '#FFFFFF', pale: '#7390A0', pit: ['#5E8496', '#22333F'], mud: ['#6B4F3C', '#8A6B52'], line: '#22333F' }
  };
  var SKYLINES = {
    peak: [0, 0.35, 150, 1, 215, 0.72, 262, 0.86, 430, 0.1, 520, 0.5, 580, 0.36, 700, 0.8, 760, 0.6],
    mesa: [0, 0.18, 80, 0.18, 104, 0.74, 250, 0.74, 262, 0.5, 300, 0.42, 420, 0.3, 440, 1, 556, 1, 580, 0.24, 740, 0.18, 756, 0.52, 820, 0.52, 836, 0.18]
  };
  var ctx, look = LOOKS.pass, time = 0, pass = 0;

  function hash(n) { return Math.abs(Math.sin(n * 12.9898 + 4.1) * 43758.5453) % 1; }
  function shade(hex, k) {
    var n = parseInt(hex.slice(1), 16), f = function (v) { return Math.max(0, Math.min(255, Math.round(k < 1 ? v * k : v + (255 - v) * (k - 1)))); };
    return 'rgb(' + f(n >> 16) + ',' + f(n >> 8 & 255) + ',' + f(n & 255) + ')';
  }
  function project(u, v, h) { return [u * 64, v * 64 * TILT - (h || 0) * UP]; }

  function path(points) { ctx.beginPath(); points.forEach(function (p) { ctx.lineTo(p[0], p[1]); }); ctx.closePath(); }
  function poly(color, points) { ctx.fillStyle = color; path(points); ctx.fill(); }
  function shape(color, list) { var p = []; for (var i = 0; i < list.length; i += 2) p.push([list[i], list[i + 1]]); poly(color, p); }
  function disc(color, x, y, r) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
  function oval(color, x, y, a, b) { ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, a, b, 0, 0, 7); ctx.fill(); }
  function lines(color, width, list) {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath();
    list.forEach(function (l) { for (var i = 0; i < l.length; i += 2) if (i) ctx.lineTo(l[i], l[i + 1]); else ctx.moveTo(l[0], l[1]); });
    ctx.stroke();
  }

  // The rule from Convoy: every solid thing gets one thin pale outline, and the ground stays flat.
  // It paints twice, first widened into one silhouette, then as normal on top.
  var RIM = 1.7;
  function outlined(paint) {
    var pale = look.pale, full = ctx.getTransform(), unit = Math.hypot(full.a, full.b);
    function wide(draw, extra) {
      var t = ctx.getTransform(), color = ctx.strokeStyle, width = ctx.lineWidth, join = ctx.lineJoin;
      ctx.strokeStyle = pale; ctx.lineJoin = 'round';
      ctx.lineWidth = (extra ? width : 0) + RIM * 2 * unit / Math.hypot(t.a, t.b);
      draw();
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = join;
    }
    var stroke = ctx.stroke;
    pass = 1;
    ctx.fill = function () { wide(function () { stroke.call(ctx); }); };
    ctx.stroke = function () { wide(function () { stroke.call(ctx); }, true); };
    try { paint(); } finally { delete ctx.fill; delete ctx.stroke; }
    pass = 2; paint(); pass = 0;
  }
  function shadow(x, y, a) {
    if (pass === 2) return;
    ctx.fillStyle = 'rgba(17,27,34,.2)'; ctx.beginPath(); ctx.ellipse(x, y, a, a * 0.55, 0, 0, 7); CanvasRenderingContext2D.prototype.fill.call(ctx);
  }

  // ---------- Backdrop and board ----------

  // `line` is where the land meets the mountains.
  function backdrop(w, h, line) {
    ctx.fillStyle = look.sky; ctx.fillRect(0, 0, w, h);
    if (!look.snow) disc('#FBF6EA', w * 0.82, line * 0.42, Math.min(w, h) * 0.055);
    var tall = Math.min(h, line * 2.4);
    [[look.far, 0.34, 1.3, 300], [look.mid, 0.23, 1, 0], [look.near, 0.13, 0.8, 520]].forEach(function (r) {
      var s = SKYLINES[look.ridge], k = r[2] * Math.max(0.6, tall / 700), pts = [[-10, line + 4]];
      for (var base = -r[3] * k; base < w + 10; base += 860 * k) for (var i = 0; i < s.length; i += 2) pts.push([base + s[i] * k, line - 4 - s[i + 1] * r[1] * tall]);
      pts.push([w + 900 * k, line + 4]);
      poly(r[0], pts);
    });
    ctx.fillStyle = look.land; ctx.fillRect(0, line, w, h - line);
    // Bands in the land, and a few flat trees along the far edge.
    var wave = [[0, h]], low = shade(look.land, look.snow ? 0.95 : 0.93);
    for (var x = 0; x <= w + 40; x += 40) wave.push([x, line + (h - line) * 0.62 + Math.sin(x / 170) * 14 - x * 0.03]);
    wave.push([w + 40, h]); poly(low, wave);
    for (var n = 0; n < w / 34; n++) if (hash(n * 3.7) > 0.52) {
      var tx = n * 34 + hash(n) * 26, ty = line + 3 + hash(n + 9) * 8, k = 0.35 + hash(n * 2) * 0.35;
      if (look.ridge === 'mesa') lines(look.leaf, 3 * k * 2, [[tx, ty, tx, ty - 26 * k], [tx - 9 * k, ty - 18 * k, tx - 9 * k, ty - 11 * k, tx, ty - 9 * k]]);
      else pine(tx, ty, k, look.leaf);
    }
  }

  function quad(u0, v0, u1, v1) { return [project(u0, v0), project(u1, v0), project(u1, v1), project(u0, v1)]; }
  // One shape for a patch that joins up with the same thing in the cells around it. grow makes it a little bigger.
  function patch(color, x, y, same, m, grow) {
    var l = same(-1, 0) ? 0 : m - grow, r = same(1, 0) ? 1 : 1 - m + grow, t = same(0, -1) ? 0 : m - grow, b = same(0, 1) ? 1 : 1 - m + grow, c = 0.1;
    var pts = [];
    function corner(cx, cy, open, ax, ay, bx, by) { if (open) pts.push(project(x + cx, y + cy)); else pts.push(project(x + cx + ax, y + cy + ay), project(x + cx + bx, y + cy + by)); }
    corner(l, t, !l || !t, 0, c, c, 0); corner(r, t, r === 1 || !t, -c, 0, 0, c); corner(r, b, r === 1 || b === 1, 0, -c, -c, 0); corner(l, b, !l || b === 1, c, 0, 0, -c);
    ctx.fillStyle = ctx.strokeStyle = color; ctx.lineWidth = 0.7; path(pts); ctx.fill(); ctx.stroke();
  }

  // The part that never changes: the block of land, its checks and camp.
  function board(L) {
    var W = L.W, H = L.H, x, y, a = project(0, H), b = project(W, H), d = DEEP * UP, i;
    poly('rgba(17,27,34,.16)', [[a[0] - 8, a[1] + d - 12], [b[0] + 8, b[1] + d - 12], [b[0] + 16, b[1] + d + 7], [a[0] - 16, a[1] + d + 7]]);
    poly(look.front, [a, b, [b[0], b[1] + d], [a[0], a[1] + d]]);
    var rough = [[a[0], a[1] + d]];
    for (i = 0; i <= W * 2; i++) rough.push([i * 32, a[1] + d * (0.52 + hash(i + W) * 0.2)]);
    rough.push([b[0], b[1] + d]); poly(look.band, rough);
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) { ctx.fillStyle = ctx.strokeStyle = look.ground[(x + y) % 2]; ctx.lineWidth = 0.6; path(quad(x, y, x + 1, y + 1)); ctx.fill(); ctx.stroke(); }
    function camp(x, y) { return function (dx, dy) { var u = x + dx, v = y + dy; return u >= 0 && v >= 0 && u < W && v < H && L.camp[v * W + u] === 1; }; }
    [0, 1].forEach(function (layer) { L.spots.forEach(function (c) { var x = c % W, y = c / W | 0; patch(layer ? look.pad : look.rut, x, y, camp(x, y), 0.05, layer ? 0 : 0.045); }); });
  }

  // Gaps and mud, and the stones where a boulder has filled one.
  function hole(L, s, c, filled) {
    var x = c % L.W, y = c / L.W | 0, gap = L.gap[c] === 1;
    function same(dx, dy) { var u = x + dx, v = y + dy, n = v * L.W + u; return u >= 0 && v >= 0 && u < L.W && v < L.H && SIM.open(L, s, n) && (L.gap[n] === 1) === gap; }
    if (filled) {
      patch(look.rut, x, y, function () { return false; }, 0.07, 0);
      [[0.3, 0.33, 0.2], [0.68, 0.3, 0.19], [0.5, 0.62, 0.24], [0.21, 0.72, 0.13], [0.8, 0.7, 0.14]].forEach(function (o, i) { var p = project(x + o[0], y + o[1]); oval(i % 2 ? '#B8623A' : '#C9774B', p[0], p[1], o[2] * 58, o[2] * 58 * TILT); });
      return;
    }
    if (gap) {
      patch(look.rut, x, y, same, 0.06, 0.035);
      patch(look.pit[1], x, y, same, 0.06, 0);
      // The far wall shows below the edge.
      if (!same(0, -1)) {
        var l = same(-1, 0) ? 0 : 0.09, r = same(1, 0) ? 1 : 0.91, wall = [project(x + l, y + 0.1), project(x + r, y + 0.1)];
        for (var i = 4; i >= 0; i--) wall.push(project(x + l + (r - l) * i / 4, y + (i % 4 ? 0.42 + hash(c + i) * 0.16 : 0.42)));
        poly(look.pit[0], wall);
      }
    } else {
      patch(shade(look.mud[0], 0.8), x, y, same, 0.07, 0.03);
      patch(look.mud[0], x, y, same, 0.07, 0);
      for (var n = 0; n < 3; n++) { var p = project(x + 0.28 + hash(c + n) * 0.44, y + 0.26 + n * 0.24); oval(look.mud[1], p[0], p[1], 8 + hash(c * 3 + n) * 6, 3.4); }
      var q = project(x + 0.3 + 0.4 * hash(c * 7), y + 0.5), k = (time * 0.45 + hash(c)) % 1;
      if (k < 0.7) oval(look.mud[1], q[0], q[1], 5 * k + 1, 3.4 * k + 0.6);
    }
  }

  // A tent painted on an empty camp spot, and a flag on one that is taken.
  function spot(x, y) {
    var p = project(x + 0.5, y + 0.5), c = look.snow ? '#5E7684' : look.rut;
    shape(c, [p[0], p[1] - 14, p[0] + 19, p[1] + 13, p[0] - 19, p[1] + 13]);
    shape(look.pad, [p[0], p[1] - 2, p[0] + 6, p[1] + 13, p[0] - 6, p[1] + 13]);
  }
  function flag(x, y, color, age) {
    var p = project(x + 0.12, y + 0.16), h = 46 * Math.min(1, age * 3), w = Math.sin(time * 5 + x) * 2;
    outlined(function () { lines('#22333F', 2.4, [[p[0], p[1], p[0], p[1] - h]]); shape(color, [p[0] + 1, p[1] - h, p[0] + 17, p[1] - h + 6 + w, p[0] + 1, p[1] - h + 13]); });
  }

  // ---------- Things on the board ----------

  function pine(x, y, k, color) {
    shape(color, [x, y - 40 * k, x + 9 * k, y - 21 * k, x + 5 * k, y - 21 * k, x + 13 * k, y + 2, x - 13 * k, y + 2, x - 5 * k, y - 21 * k, x - 9 * k, y - 21 * k]);
  }
  function peak(x, y, w, h, lean, c) {
    var top = [x + lean, y - h], l = [x - w, y], r = [x + w, y], f = [x + w * 0.06, y + w * 0.4], mid = [x + lean * 0.4 + w * 0.12, y - h * 0.42];
    poly(c[0], [l, [x - w * 0.55 + lean * 0.4, y - h * 0.5], top, mid, f]);
    poly(c[1], [top, [x + w * 0.5 + lean * 0.5, y - h * 0.52], r, f, mid]);
    return top;
  }
  function butte(x, y, w, h, c) {
    shape(c[0], [x - w, y, x - w * 0.72, y - h, x + w * 0.1, y - h, x + w * 0.05, y + w * 0.32, x - w * 0.8, y + w * 0.2]);
    shape(c[1], [x + w * 0.1, y - h, x + w * 0.7, y - h + 2, x + w, y, x + w * 0.7, y + w * 0.22, x + w * 0.05, y + w * 0.32]);
    shape(shade(c[0], 1.35), [x - w * 0.72, y - h, x - w * 0.4, y - h - 6, x + w * 0.45, y - h - 5, x + w * 0.7, y - h + 2, x + w * 0.1, y - h + 5]);
  }
  // Whatever never moves: peaks, buttes and pines. Boulders are the only round things, because those do move.
  function rock(x, y, c) {
    var p = project(x + 0.5, y + 0.62), s = hash(c + 3), t;
    ctx.save(); ctx.translate(p[0], p[1]);
    outlined(function () {
      shadow(0, 4, 29);
      if (look.ridge === 'mesa') {
        if (s < 0.35) { lines(look.leaf, 9, [[0, 4, 0, -36]]); lines(look.leaf, 7, [[-15, -20, -15, -10, 0, -7], [15, -28, 15, -16, 0, -13]]); butte(16, 7, 9, 9, look.stone); }
        else { butte(1, 0, 25, 28 + s * 14, look.stone); butte(-16, 8, 11, 12, look.stone); }
      } else if (s < 0.5) { pine(-12, 3, 0.95, look.leaf); pine(12, 0, 1.15, look.leaf); pine(1, 11, 0.8, look.leaf); }
      else {
        t = peak(2, 2, 26, 44 + s * 10, -4 + s * 6, look.stone);
        shape(look.snow ? '#FFFFFF' : '#FBF6EA', [t[0], t[1], t[0] + 8, t[1] + 14, t[0] + 3, t[1] + 12, t[0] - 1, t[1] + 19, t[0] - 4, t[1] + 12, t[0] - 9, t[1] + 16]);
        peak(-13, 9, 14, 21 + s * 6, -2, look.stone);
      }
    });
    ctx.restore();
  }
  // u, v is the middle. sink is how far it has dropped into a hole.
  function boulder(u, v, spin, sink) {
    var p = project(u, v + 0.3), r = 23 * (1 - (sink || 0) * 0.35), c = ['#D98A5B', '#A3522F'];
    outlined(function () {
      if (!sink) shadow(p[0], p[1] - 4, 25);
      ctx.save(); ctx.translate(p[0], p[1] - r + (sink || 0) * 22); ctx.rotate(spin || 0);
      shape(c[1], [-r, -r * 0.16, -r * 0.6, -r * 0.8, r * 0.12, -r, r * 0.8, -r * 0.6, r, r * 0.16, r * 0.55, r * 0.85, -r * 0.16, r, -r * 0.8, r * 0.6]);
      shape(c[0], [-r * 0.78, -r * 0.2, -r * 0.5, -r * 0.68, r * 0.1, -r * 0.85, r * 0.55, -r * 0.35, -r * 0.1, r * 0.15]);
      ctx.restore();
    });
  }

  // ---------- Trucks ----------

  // l runs along the truck, w across it and h up, all in tiles. A block is a box whose top can be smaller than its base.
  var BODY = [
    { paint: '#A9672F', wheels: [-0.17, 0.17], r: 0.09, w: 0.17, blocks: [{ b: [-0.27, 0.29, 0.17], h: [0.09, 0.27], nose: true }, { b: [-0.26, 0.09, 0.155], t: [-0.24, 0.03, 0.14], h: [0.27, 0.46], glass: true }], spare: true },
    { paint: '#3C5361', wheels: [-0.21, 0.21], r: 0.09, w: 0.18, blocks: [{ b: [-0.37, 0.35, 0.18], h: [0.09, 0.27], nose: true }, { b: [-0.35, 0.16, 0.165], t: [-0.33, 0.1, 0.15], h: [0.27, 0.46], glass: true }], bar: true },
    { paint: '#22333F', wheels: [-0.2, 0.2], r: 0.09, w: 0.17, blocks: [{ b: [-0.35, 0.35, 0.17], h: [0.09, 0.25], nose: true }, { b: [-0.02, 0.2, 0.155], t: [0, 0.13, 0.14], h: [0.25, 0.44], glass: true }, { b: [-0.33, -0.05, 0.16], h: [0.37, 0.47], paint: '#E0A23A' }], hook: true }
  ];

  // opt: h height off the ground, moving, sunk (in mud)
  function truck(i, u, v, angle, opt) {
    opt = opt || {};
    var B = BODY[i], cos = Math.cos(angle), sin = Math.sin(angle), k = 1.22, h0 = (opt.h || 0) - (opt.sunk || 0) * 0.13;
    var bounce = opt.moving ? Math.sin(time * 34 + i * 2) * 0.008 : 0, pitch = opt.pitch || 0;
    function at(l, w, h) { l *= k; w *= k; h *= k; return project(u + l * cos - w * sin, v + 0.1 + l * sin + w * cos, h0 + h + l * pitch); }
    function facing(q) { var a = 0; for (var n = 0; n < q.length; n++) { var p = q[n], m = q[(n + 1) % q.length]; a += p[0] * m[1] - m[0] * p[1]; } return a > 0.5; }
    function within(q, s, t) { var a = [q[0][0] + (q[1][0] - q[0][0]) * s, q[0][1] + (q[1][1] - q[0][1]) * s], c = [q[3][0] + (q[2][0] - q[3][0]) * s, q[3][1] + (q[2][1] - q[3][1]) * s]; return [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t]; }
    function panel(color, q, a, b, c, d) { poly(color, [within(q, a, c), within(q, b, c), within(q, b, d), within(q, a, d)]); }
    function block(b) {
      var lo = b.b, hi = b.t || b.b, z0 = b.h[0] + bounce, z1 = b.h[1] + bounce, color = b.paint || B.paint;
      function low(l, w) { return at(l ? lo[1] : lo[0], w * lo[2], z0); }
      function high(l, w) { return at(l ? hi[1] : hi[0], w * hi[2], z1); }
      function face(q, tone, windows, lights) {
        if (!facing(q)) return;
        poly(shade(color, tone), q);
        (windows || []).forEach(function (n) { panel('#F3E6CB', q, n[0], n[1], 0.16, 0.84); });
        if (lights) { panel(lights, q, 0.06, 0.24, 0.2, 0.6); panel(lights, q, 0.76, 0.94, 0.2, 0.6); }
      }
      var two = b.glass && (i === 1 ? [[0.06, 0.32], [0.38, 0.62], [0.68, 0.94]] : i === 2 ? [[0.12, 0.88]] : [[0.08, 0.46], [0.54, 0.92]]), one = b.glass && [[0.1, 0.9]];
      // Corners go top edge first, clockwise as seen from outside.
      face([high(0, 1), high(1, 1), low(1, 1), low(0, 1)], 0.92, two);
      face([high(1, -1), high(0, -1), low(0, -1), low(1, -1)], 0.92, two);
      face([high(1, 1), high(1, -1), low(1, -1), low(1, 1)], 0.92, one, b.nose && '#FBF6EA');
      face([high(0, -1), high(0, 1), low(0, 1), low(0, -1)], 0.92, one, b.nose && '#C9602B');
      face([high(0, -1), high(1, -1), high(1, 1), high(0, 1)], 1.16);
    }
    // A wheel with some width to it, so it looks right from the front too.
    function wheel(l, side, cap) {
      function ring(r, w) { var q = []; for (var a = 0; a < 12; a++) q.push(at(l + Math.cos(a * 0.5236) * r, side * w, B.r + Math.sin(a * 0.5236) * r)); return q; }
      var out = ring(B.r * 1.12, B.w + 0.012), inn = ring(B.r * 1.12, B.w - 0.05);
      for (var a = 0; a < 12; a++) { var b = (a + 1) % 12; poly('#111B22', [out[a], out[b], inn[b], inn[a]]); }
      poly('#111B22', out);
      if (cap && Math.abs(cos) > 0.3) poly('#8FA3AB', ring(B.r * 0.52, B.w + 0.02));
    }
    outlined(function () {
      var p = project(u, v + 0.12);
      if (!opt.sunk) shadow(p[0], p[1] + 2, Math.abs(cos) > 0.5 ? 31 : 23);
      var near = cos >= 0 ? 1 : -1;
      B.wheels.forEach(function (l) { wheel(l, -near); }); B.wheels.forEach(function (l) { wheel(l, near); });
      function bar() { var a = at(0.4, -0.13, 0.12), b = at(0.4, -0.13, 0.3), c = at(0.4, 0.13, 0.3), d = at(0.4, 0.13, 0.12), e = at(0.4, -0.13, 0.21), f = at(0.4, 0.13, 0.21); lines('#8FA3AB', 3, [[a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1]], [e[0], e[1], f[0], f[1]]]); }
      function spare() { var q = [], r = []; for (var a = 0; a < 12; a++) { q.push(at(-0.29, Math.cos(a * 0.5236) * 0.095, 0.25 + Math.sin(a * 0.5236) * 0.095)); r.push(at(-0.34, Math.cos(a * 0.5236) * 0.095, 0.25 + Math.sin(a * 0.5236) * 0.095)); } for (a = 0; a < 12; a++) { var b = (a + 1) % 12; poly('#111B22', [q[a], q[b], r[b], r[a]]); } if (sin < -0.3) { poly('#111B22', r); q = at(-0.35, 0, 0.25); disc('#8FA3AB', q[0], q[1], 3); } }
      function hook() { var a = at(-0.34, 0, 0.16), b = at(-0.42, 0, 0.16), c = at(-0.42, 0, 0.24); lines('#C9602B', 3.4, [[a[0], a[1], b[0], b[1], c[0], c[1]]]); }
      if (B.bar && sin <= 0.3) bar();
      if (B.spare && sin > -0.3) spare();
      if (B.hook && sin > -0.3) hook();
      // Blocks further from us first. A higher one always covers the one it stands on.
      B.blocks.slice().sort(function (a, b) {
        if (a.h[0] !== b.h[0] && Math.min(a.b[1], b.b[1]) > Math.max(a.b[0], b.b[0])) return a.h[0] - b.h[0];
        return (a.b[0] + a.b[1] - b.b[0] - b.b[1]) * sin;
      }).forEach(block);
      if (i === 2) { [-0.3, -0.08].forEach(function (l) { [1, -1].forEach(function (w) { if (w === near || Math.abs(cos) < 0.3) { var a = at(l, 0.15 * w, 0.25), b = at(l, 0.15 * w, 0.37); lines('#8FA3AB', 2, [[a[0], a[1], b[0], b[1]]]); } }); }); }
      if (Math.abs(cos) > 0.3) B.wheels.forEach(function (l) { wheel(l, near, true); });
      if (B.bar && sin > 0.3) bar();
      if (B.spare && sin <= -0.3) spare();
      if (B.hook && sin <= -0.3) hook();
    });
    if (opt.sunk) { // Mud up over the wheels.
      var m = project(u, v + 0.33), wide = Math.abs(cos) > 0.5 ? 27 : 17;
      ctx.globalAlpha *= Math.min(1, opt.sunk); oval(look.mud[0], m[0], m[1] - 2, wide, 5.5); oval(look.mud[1], m[0] - 9, m[1] - 1, 7, 2.2); ctx.globalAlpha = 1;
    }
  }

  // The chain between the pickup and whoever it is towing.
  function chain(a, b) {
    var p = project(a[0], a[1] + 0.12, 0.2), q = project(b[0], b[1] + 0.12, 0.2);
    outlined(function () { lines('#111B22', 2.6, [[p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 4, q[0], q[1]]]); });
  }

  // ---------- Aiming ----------

  function ring(u, v) {
    var p = project(u, v + 0.12), grow = Math.sin(time * 4) * 1.2;
    ctx.lineWidth = 7; ctx.strokeStyle = look.line; ctx.beginPath(); ctx.ellipse(p[0], p[1], 33 + grow, 25 + grow * 0.8, 0, 0, 7); ctx.stroke();
    ctx.lineWidth = 3.4; ctx.strokeStyle = '#FBF6EA'; ctx.stroke();
  }
  function arrow(u, v, d, strong) {
    var p = project(u, v + 0.05), k = strong ? 1.35 + Math.sin(time * 7) * 0.15 : 1;
    ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate((d - 1) * Math.PI / 2); ctx.scale(k, k);
    ctx.lineJoin = 'round'; ctx.strokeStyle = '#22333F'; ctx.lineWidth = 6;
    path([[9, 0], [-5, -10], [-5, 10]]); ctx.stroke(); ctx.fillStyle = strong ? '#E0A23A' : '#FBF6EA'; ctx.fill();
    ctx.restore();
  }
  function way(u, v, u2, v2) {
    var a = project(u, v + 0.05), b = project(u2, v2 + 0.05);
    ctx.lineCap = 'butt'; ctx.setLineDash([9, 7]);
    [[look.line, 7], ['#FBF6EA', 3.4]].forEach(function (s) { ctx.strokeStyle = s[0]; ctx.lineWidth = s[1]; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); });
    ctx.setLineDash([]);
  }

  return {
    TILT: TILT, DEEP: DEEP, UP: UP, HEAD: HEAD, LOOKS: LOOKS,
    use: function (context, name) { ctx = context; look = LOOKS[name]; return look; },
    clock: function (t) { time = t; },
    project: project, backdrop: backdrop, board: board, hole: hole, spot: spot, flag: flag, rock: rock, boulder: boulder, truck: truck, chain: chain,
    ring: ring, arrow: arrow, way: way, disc: disc, poly: poly, quad: quad,
    // A truck from the side, for its button.
    icon: function (canvas, i) {
      var keep = [ctx, look, time], c = canvas.getContext('2d'), k = canvas.width / 66;
      ctx = c; look = LOOKS.pass; time = 0;
      c.setTransform(k, 0, 0, k, canvas.width / 2 + (i === 1 ? -1 : i ? 2 : 1) * k, canvas.height - 9 * k);
      truck(i, 0, -0.12, 0);
      ctx = keep[0]; look = keep[1]; time = keep[2];
    }
  };
})();
