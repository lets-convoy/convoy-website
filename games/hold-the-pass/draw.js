// Everything on the canvas: the backdrop, the mountain, the pieces and the trucks.
// Board positions are u, v (cells, from the summit corner) and height. project() turns them into canvas units,
// where a tile is 64 wide.
window.PASS_DRAW = (function () {
  'use strict';
  var SIM = window.PASS_SIM, N = SIM.N, TOP = 3.3, BASE = -0.75, RAMP = 1.35;
  var LOOKS = {
    ophir: { ridge: 'peak', sky: '#F3E6CB', far: '#8FA3AB', mid: '#3C5361', near: '#22333F', land: '#C98529', ground: ['#E0A23A', '#DA9A31'], trail: '#F0CF92', rut: '#C98529', left: '#C98529', right: '#A9672F', band: '#7E4A26', stone: ['#8FA3AB', '#3C5361'], leaf: '#22333F', dust: '#F3E6CB', pale: '#FBF6EA' },
    mesa: { ridge: 'mesa', sky: '#F4D29C', far: '#DC9C6B', mid: '#B8623A', near: '#7E3B27', land: '#C4803F', ground: ['#CF7F50', '#C97648'], trail: '#EDC08A', rut: '#B8623A', left: '#A9522F', right: '#8F452C', band: '#5A2A1D', stone: ['#E0A070', '#7E3B27'], leaf: '#2F5446', dust: '#F4D29C', pale: '#FBF6EA' },
    winter: { ridge: 'peak', snow: true, sky: '#C9D8DF', far: '#A9BCC6', mid: '#7390A0', near: '#4F6672', land: '#DCE6EA', ground: ['#F1F5F6', '#E8EFF1'], trail: '#BCCCD3', rut: '#8FA3AB', left: '#B3C5CE', right: '#8FA3AB', band: '#5E7684', stone: ['#C3D0D6', '#4F6672'], leaf: '#22333F', dust: '#FFFFFF', pale: '#7390A0' }
  };
  var SKYLINES = {
    peak: [0, 0.35, 150, 1, 215, 0.72, 262, 0.86, 430, 0.1, 520, 0.5, 580, 0.36, 700, 0.8, 760, 0.6],
    mesa: [0, 0.18, 80, 0.18, 104, 0.74, 250, 0.74, 262, 0.5, 300, 0.42, 420, 0.3, 440, 1, 556, 1, 580, 0.24, 740, 0.18, 756, 0.52, 820, 0.52, 836, 0.18]
  };
  var ctx, look = LOOKS.ophir, ratio = 0.5, rise = 38, UP = 38, time = 0, played = 0, pass = 0;

  function hash(n) { return Math.abs(Math.sin(n * 12.9898 + 4.1) * 43758.5453) % 1; }
  function shade(hex, k) {
    var n = parseInt(hex.slice(1), 16), f = function (v) { return Math.max(0, Math.min(255, Math.round(k < 1 ? v * k : v + (255 - v) * (k - 1)))); };
    return 'rgb(' + f(n >> 16) + ',' + f(n >> 8 & 255) + ',' + f(n & 255) + ')';
  }

  // The slope: smooth, steeper near the top, a little uneven.
  function corner(i, j) {
    var d = 1 - (i + j) / (2 * N);
    return TOP * Math.pow(d, 1.2) + (i && j && i < N && j < N ? (hash(i * 7 + j * 31) - 0.5) * 0.16 : 0);
  }
  function height(u, v) {
    var out = Math.min(1, Math.max(0, u - N, v - N) / RAMP);
    if (out > 0) return height(Math.min(N, u), Math.min(N, v)) * (1 - out) + BASE * out;
    u = Math.max(0, Math.min(N, u)); v = Math.max(0, Math.min(N, v));
    var i = Math.min(N - 1, u | 0), j = Math.min(N - 1, v | 0), a = u - i, b = v - j;
    return (corner(i, j) * (1 - a) + corner(i + 1, j) * a) * (1 - b) + (corner(i, j + 1) * (1 - a) + corner(i + 1, j + 1) * a) * b;
  }
  // z is in ground units, and h is how far above the ground, in tiles.
  function project(u, v, z, h) { return [(u - v) * 32, (u + v) * 32 * ratio - z * rise - (h || 0) * UP]; }
  function onGround(u, v, h) { return project(u, v, height(u, v), h); }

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

  // ---------- Backdrop and mountain ----------

  function backdrop(w, h) {
    var line = h * 0.5;
    ctx.fillStyle = look.sky; ctx.fillRect(0, 0, w, h);
    if (look.snow === undefined) disc('#FBF6EA', w * 0.8, h * 0.2, Math.min(w, h) * 0.055);
    [[look.far, 0.34, 1.3, 300], [look.mid, 0.23, 1, 0], [look.near, 0.13, 0.8, 520]].forEach(function (r) {
      var s = SKYLINES[look.ridge], k = r[2] * Math.max(1, h / 700), pts = [[-10, line + 4]];
      for (var base = -r[3] * k; base < w + 10; base += 860 * k) for (var i = 0; i < s.length; i += 2) pts.push([base + s[i] * k, line - 6 - s[i + 1] * r[1] * h]);
      pts.push([w + 900 * k, line + 4]);
      poly(r[0], pts);
    });
    ctx.fillStyle = look.land; ctx.fillRect(0, line, w, h - line);
  }

  function tile(x, y) { return [project(x, y, corner(x, y)), project(x + 1, y, corner(x + 1, y)), project(x + 1, y + 1, corner(x + 1, y + 1)), project(x, y + 1, corner(x, y + 1))]; }

  function mountain(starts) {
    var x, y, base = BASE, i;
    function down(u, v, z) { return project(u, v, z); }
    // The cut sides, with a darker band of rock along the bottom.
    var left = [], right = [];
    for (i = 0; i <= N; i++) { left.push(project(i, N, corner(i, N))); right.push(project(N, i, corner(N, i))); }
    poly(look.left, left.concat([down(N, N, base), down(0, N, base)]));
    poly(look.right, right.concat([down(N, N, base), down(N, 0, base)]));
    poly(look.band, [down(0, N, base), down(N, N, base), down(N, N, base + 0.3), down(0, N, base + 0.55)]);
    poly(shade(look.band, 0.85), [down(N, 0, base), down(N, N, base), down(N, N, base + 0.3), down(N, 0, base + 0.55)]);
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) {
      var q = tile(x, y);
      ctx.fillStyle = ctx.strokeStyle = look.ground[(x + y) % 2]; ctx.lineWidth = 0.6;
      path(q); ctx.fill(); ctx.stroke();
    }
    // A ramp of trail up from the flat, where trucks drive on.
    starts.forEach(function (c) {
      var sx = c % N, sy = (c / N) | 0, east = sx === N - 1, a = 0.2, b = 0.8;
      function at(out, side, low) { var u = east ? N + out : sx + side, v = east ? sy + side : N + out; return project(u, v, low ? base : height(u, v)); }
      poly(east ? look.left : look.right, [at(0, b), at(RAMP, b), at(0, b, true)]);
      poly(look.trail, [at(0, a), at(RAMP, a), at(RAMP, b), at(0, b)]);
    });
  }

  function trail(route, color, width, dash) {
    if (!route.length) return;
    var pts = [], c = route[0], x = c % N, y = (c / N) | 0;
    pts.push(x === N - 1 ? [N, y + 0.5] : [x + 0.5, N]);
    route.forEach(function (c) { pts.push([c % N + 0.5, ((c / N) | 0) + 0.5]); });
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.lineCap = dash ? 'butt' : 'round';
    ctx.setLineDash(dash || []);
    ctx.beginPath();
    pts.forEach(function (p, i) {
      if (!i) { var s = onGround(p[0], p[1]); ctx.moveTo(s[0], s[1]); return; }
      var q = pts[i - 1];
      for (var k = 0.5; k <= 1; k += 0.5) { var a = onGround(q[0] + (p[0] - q[0]) * k, q[1] + (p[1] - q[1]) * k); ctx.lineTo(a[0], a[1]); }
    });
    ctx.stroke(); ctx.setLineDash([]);
  }

  // A river fills its cell, and runs into any river next to it.
  function river(o, board, ghost) {
    var x = o.cell % N, y = (o.cell / N) | 0, m = 0.14;
    function wet(dx, dy) { var c = (y + dy) * N + x + dx; return x + dx >= 0 && x + dx < N && y + dy >= 0 && y + dy < N && board[c] && board[c].kind === 'river'; }
    var a = wet(-1, 0) ? 0 : m, b = wet(1, 0) ? 1 : 1 - m, c = wet(0, -1) ? 0 : m, d = wet(0, 1) ? 1 : 1 - m;
    // Off the sides of the mountain too.
    if (!ghost) { if (x === N - 1) b = 1; if (y === N - 1) d = 1; }
    function at(u, v) { return onGround(x + u, y + v); }
    function pool(color, g) {
      var l = a ? a - g : 0, r = b < 1 ? b + g : 1, t = c ? c - g : 0, f = d < 1 ? d + g : 1;
      poly(color, [at(l + 0.06, t), at(r - 0.06, t), at(r, t + 0.06), at(r, f - 0.06), at(r - 0.06, f), at(l + 0.06, f), at(l, f - 0.06), at(l, t + 0.06)]);
    }
    pool(look.snow ? '#8FA3AB' : look.rut, 0.07);
    pool(['#6FA0B0', '#4F8597', '#2F5F73'][o.level - 1], 0);
    var list = [];
    for (var n = 0; n < 5; n++) {
      var k = (hash(o.cell + n * 9) + time * 0.35 * o.level) % 1, side = 0.22 + hash(o.cell * 3 + n) * 0.5, p = at(side, 0.12 + k * 0.6), q = at(side, 0.24 + k * 0.6);
      list.push([p[0], p[1], q[0], q[1]]);
    }
    lines('#CFE0DF', 1.8, list);
  }

  // ---------- Pieces, drawn around the middle of their cell ----------

  function shadow(x, y, a) {
    if (pass === 2) return;
    ctx.fillStyle = 'rgba(17,27,34,.2)'; ctx.beginPath(); ctx.ellipse(x, y, a, a * ratio, 0, 0, 7); CanvasRenderingContext2D.prototype.fill.call(ctx);
  }
  function pine(x, y, k, color) {
    shape(color, [x, y - 40 * k, x + 9 * k, y - 21 * k, x + 5 * k, y - 21 * k, x + 13 * k, y + 2, x - 13 * k, y + 2, x - 5 * k, y - 21 * k, x - 9 * k, y - 21 * k]);
  }
  function peak(x, y, w, h, lean, c) {
    var top = [x + lean, y - h], l = [x - w, y], r = [x + w, y], f = [x + w * 0.06, y + w * ratio], mid = [x + lean * 0.4 + w * 0.12, y - h * 0.42];
    poly(c[0], [l, [x - w * 0.55 + lean * 0.4, y - h * 0.5], top, mid, f]);
    poly(c[1], [top, [x + w * 0.5 + lean * 0.5, y - h * 0.52], r, f, mid]);
    return top;
  }
  function boulder(x, y, r, spin, c) {
    ctx.save(); ctx.translate(x, y - r); ctx.rotate(spin || 0);
    shape(c[1], [-r, -r * 0.16, -r * 0.6, -r * 0.8, r * 0.12, -r, r * 0.8, -r * 0.6, r, r * 0.16, r * 0.55, r * 0.85, -r * 0.16, r, -r * 0.8, r * 0.6]);
    shape(c[0], [-r * 0.78, -r * 0.2, -r * 0.5, -r * 0.68, r * 0.1, -r * 0.85, r * 0.55, -r * 0.35, -r * 0.1, r * 0.15]);
    ctx.restore();
  }
  function weed(x, y, r, spin) {
    ctx.save(); ctx.translate(x, y - r); ctx.rotate(spin || 0);
    disc('#C98529', 0, 0, r);
    if (pass !== 1) { ctx.strokeStyle = '#5A2A1D'; ctx.lineWidth = r * 0.14; for (var a = 0; a < 4; a++) { ctx.rotate(0.785); ctx.beginPath(); ctx.ellipse(0, 0, r * 0.95, r * 0.42, 0, 0, 7); ctx.stroke(); } }
    ctx.restore();
  }
  function elk(x, y, k, face) {
    ctx.save(); ctx.translate(x, y); ctx.scale(k * face, k);
    lines('#3A2418', 5, [[-20, -26, -20, 0], [-13, -26, -13, 0], [13, -26, 13, 0], [20, -26, 20, 0]]);
    shape('#7A4A2B', [-28, -46, 14, -48, 26, -68, 34, -72, 46, -64, 45, -58, 34, -58, 27, -30, 18, -22, -22, -22, -29, -32]);
    shape('#3A2418', [14, -48, 26, -68, 34, -60, 27, -30, 18, -30]);
    shape('#F3E6CB', [-28, -46, -20, -45, -22, -30, -29, -32]);
    lines('#3A2418', 3.5, [[30, -71, 24, -86, 28, -102], [25, -84, 12, -94], [35, -71, 42, -86, 40, -102], [41, -84, 53, -94]]);
    ctx.restore();
  }
  function cloud(x, y, k, dark) {
    var c = dark ? '#3C5361' : '#4F6672';
    [[-15, 0, 9], [15, 0, 9], [-5, -7, 12], [8, -5, 10], [0, 1, 10]].forEach(function (b) { disc(c, x + b[0] * k, y + b[1] * k, b[2] * k); });
  }

  var ART = {
    stone: function (o, s) {
      shadow(0, 2, 27);
      if (look.ridge === 'peak' && s > 0.4) { pine(-13, 3, 0.8, look.leaf); pine(11, -3, 0.95, look.leaf); boulder(3, 13, 8, 0, look.stone); }
      else { boulder(-8, 5, 14, 0, look.stone); boulder(12, 9, 10, 1, look.stone); boulder(3, 15, 6, 2, look.stone); }
    },
    peak: function (o, s) {
      shadow(0, 2, 29);
      var c = look.stone, big = 50 + s * 12;
      var t = peak(3, 0, 25, big, -3 + s * 6, c);
      shape(look.snow ? '#FFFFFF' : '#FBF6EA', [t[0], t[1], t[0] + 8, t[1] + 14, t[0] + 3, t[1] + 12, t[0] - 1, t[1] + 19, t[0] - 4, t[1] + 12, t[0] - 9, t[1] + 16]);
      peak(-13, 7, 14, 21 + s * 6, -2, c);
    },
    weed: function (o, s) {
      shadow(0, 3, 26);
      var hop = o.fired !== undefined && played - o.fired < 0.3 ? 4 : 0;
      lines(look.snow ? '#4F6672' : '#5A3A26', 3, [[-20, 6, -20, -14], [0, 14, 0, -6], [20, 6, 20, -14], [-22, -8, 0, 1, 22, -8]]);
      weed(-9, 5, 10, hop); if (o.level > 1) weed(-1, -7, 9, 1); weed(9, 6 - hop, 11 + o.level, 2 + hop);
    },
    elk: function (o, s) {
      shadow(0, 3, 26);
      pine(-14, 1, 0.95, look.leaf); if (o.level > 1) pine(15, -4, 1.05, look.leaf);
      elk(4, 12, 0.36 + o.level * 0.03, s > 0.5 ? 1 : -1);
      if (o.level > 2) elk(-12, 16, 0.3, -1);
    },
    ledge: function (o, s) {
      shadow(0, 3, 28);
      var c = look.stone, h = 24 + o.level * 5;
      shape(c[0], [-24, 2, -20, -h, 2, -h + 9, 2, 16]); shape(c[1], [2, 16, 2, -h + 9, 23, -h - 1, 25, 2]);
      shape(shade(c[0], 1.35), [-20, -h, 1, -h - 10, 23, -h - 1, 2, -h + 9]);
      if (o.fired === undefined || played - o.fired > 0.9) boulder(2, -h + 5, 9 + o.level * 1.5, 0, ['#C9774B', '#7E3B27']);
    },
    storm: function (o, s) {
      shadow(0, 3, 26);
      pine(-9, 6, 0.8, '#22333F'); pine(10, 8, 0.65, '#22333F');
      shape('#FBF6EA', [-9, -26, -4, -15, -9, -17, -14, -15]); shape('#FBF6EA', [10, -18, 14, -9, 10, -11, 6, -9]);
      cloud(Math.sin(time * 1.3 + s * 6) * 2, -48, 1 + o.level * 0.13, o.level > 1);
    }
  };

  function piece(o, ghost) {
    var x = o.cell % N, y = (o.cell / N) | 0, p = onGround(x + 0.5, y + 0.5), s = hash(o.cell + 3);
    ctx.save(); ctx.translate(p[0], p[1]);
    var age = o.born === undefined || ghost ? 1 : Math.min(1, (o.age = (o.age || 0) + 0.06));
    if (age < 1) { var k = 1 + Math.sin(age * Math.PI) * 0.16; ctx.scale(2 - k, k * Math.min(1, age * 2)); }
    outlined(function () { ART[o.kind](o, s); });
    if (o.kind === 'storm') for (var n = 0; n < 9 * o.level; n++) {
      var a = n * 2.4, r = Math.sqrt(hash(n + o.cell)) * 60, f = (hash(n * 5) + time * 0.7) % 1;
      disc(look.snow ? '#8FA3AB' : '#FFFFFF', Math.cos(a) * r, Math.sin(a) * r * ratio - 34 + f * 38, 1.3 + hash(n) * 1.2);
    }
    if (o.level > 1) for (n = 0; n < o.level; n++) { disc('#22333F', (n - (o.level - 1) / 2) * 9, 23 * ratio * 2 - 4, 4); disc('#E0A23A', (n - (o.level - 1) / 2) * 9, 23 * ratio * 2 - 4, 2.6); }
    ctx.restore();
  }

  // The summit, with a cairn and whatever flags have been planted.
  function summit(flags) {
    var p = onGround(0.5, 0.5);
    ctx.save(); ctx.translate(p[0], p[1]);
    outlined(function () {
      shadow(0, 2, 24);
      boulder(-6, 6, 9, 0, look.stone); boulder(7, 7, 8, 1, look.stone); boulder(1, -3, 7, 2, look.stone);
      for (var i = 0; i < flags; i++) {
        var x = -24 + i % 5 * 12, y = i < 5 ? -2 : 9, h = 34 + hash(i) * 8, w = Math.sin(time * 5 + i) * 2;
        lines('#22333F', 2, [[x, y, x, y - h]]);
        shape(i % 2 ? '#A3352A' : '#C9602B', [x, y - h, x + 13, y - h + 5 + w, x, y - h + 10]);
      }
    });
    ctx.restore();
  }

  // ---------- Trucks ----------

  // l runs along the truck, w across it and h up, all in tiles. A block is a box whose top can be smaller than its base.
  var BODY = {
    j: { paint: '#A9672F', wheels: [-0.17, 0.17], r: 0.085, w: 0.17, blocks: [{ b: [-0.29, 0.29, 0.17], h: [0.09, 0.27] }, { b: [-0.27, 0.1, 0.155], t: [-0.25, 0.03, 0.14], h: [0.27, 0.45], glass: true }], spare: [-0.31, 0.085, 0.24] },
    b: { paint: '#E0A23A', wheels: [-0.16, 0.17], r: 0.095, w: 0.15, blocks: [{ b: [-0.23, 0.26, 0.12], t: [-0.2, 0.2, 0.1], h: [0.11, 0.23] }, { b: [-0.15, 0.08, 0.1], t: [-0.12, 0, 0.08], h: [0.23, 0.36], paint: '#22333F' }] },
    p: { paint: '#22333F', wheels: [-0.2, 0.2], r: 0.085, w: 0.17, blocks: [{ b: [-0.35, 0.35, 0.17], h: [0.09, 0.25] }, { b: [-0.02, 0.2, 0.155], t: [0, 0.13, 0.14], h: [0.25, 0.43], glass: true }, { b: [-0.33, -0.05, 0.16], h: [0.36, 0.45], paint: '#E0A23A', back: true }] },
    w: { paint: '#3C5361', wheels: [-0.22, 0.22], r: 0.09, w: 0.18, blocks: [{ b: [-0.38, 0.38, 0.18], h: [0.09, 0.27] }, { b: [-0.36, 0.17, 0.165], t: [-0.34, 0.1, 0.15], h: [0.27, 0.46], glass: true }] },
    t: { paint: '#FBF6EA', wheels: [-0.22, 0.22], r: 0.09, w: 0.18, blocks: [{ b: [-0.38, 0.38, 0.18], h: [0.09, 0.25] }, { b: [0.02, 0.25, 0.165], t: [0.04, 0.19, 0.15], h: [0.25, 0.45], glass: true, paint: '#C9602B' }], crane: true },
    // The expedition truck: a six-wheeled camper on big tires, with a loaded roof rack and a spare on the back.
    r: { paint: '#2F5446', wheels: [-0.4, -0.12, 0.36], r: 0.13, w: 0.2, blocks: [{ b: [-0.54, 0.54, 0.18], h: [0.16, 0.26], paint: '#22333F' }, { b: [-0.54, 0.16, 0.21], h: [0.26, 0.66], paint: '#FBF6EA', glass: true, pane: 0.5 }, { b: [0.2, 0.54, 0.2], t: [0.2, 0.46, 0.18], h: [0.26, 0.58], glass: true, pane: 0.6 }, { b: [-0.48, 0.08, 0.16], h: [0.66, 0.74], paint: '#C98529' }], spare: [-0.56, 0.12, 0.42] }
  };

  function truck(kind, u, v, angle, opt) {
    opt = opt || {};
    var B = BODY[kind], cos = Math.cos(angle), sin = Math.sin(angle), flat = opt.flat, k = kind === 'r' ? 1.12 : 1.25;
    var z = flat ? 0 : height(u, v), pitch = flat ? 0 : (height(u + cos * 0.3, v + sin * 0.3) - height(u - cos * 0.3, v - sin * 0.3)) / 0.6;
    var bounce = opt.moving ? Math.sin(time * 19 + u * 9) * 0.006 : 0;
    function at(l, w, h) { l *= k; w *= k; h *= k; return project(u + l * cos - w * sin, v + l * sin + w * cos, z + l * pitch, h); }
    function facing(q) { var a = 0; for (var i = 0; i < q.length; i++) { var p = q[i], n = q[(i + 1) % q.length]; a += p[0] * n[1] - n[0] * p[1]; } return a > 0; }
    var side = cos - sin >= 0 ? 1 : -1; // The side facing us: across is (-sin, cos), and we are towards (1, 1).
    function block(b) {
      var lo = b.b, hi = b.t || b.b, h0 = b.h[0] + bounce, h1 = b.h[1] + bounce, color = opt.flash ? '#FBF6EA' : opt.down ? '#66737C' : b.paint || B.paint;
      function low(l, w) { return at(l ? lo[1] : lo[0], w * lo[2], h0); }
      function high(l, w) { return at(l ? hi[1] : hi[0], w * hi[2], h1); }
      function face(q, tone, windows) {
        if (!facing(q)) return;
        poly(shade(color, tone), q);
        if (!windows) return;
        windows.forEach(function (n) {
          function mix(s, t) { var a = [q[0][0] + (q[1][0] - q[0][0]) * s, q[0][1] + (q[1][1] - q[0][1]) * s], c = [q[3][0] + (q[2][0] - q[3][0]) * s, q[3][1] + (q[2][1] - q[3][1]) * s]; return [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t]; }
          poly(opt.down ? '#B9C3C8' : color === '#FBF6EA' ? '#22333F' : '#F3E6CB', [mix(n[0], 0.18), mix(n[1], 0.18), mix(n[1], b.pane || 0.85), mix(n[0], b.pane || 0.85)]);
        });
      }
      var two = b.glass && [[0.08, 0.46], [0.54, 0.92]], one = b.glass && [[0.1, 0.9]];
      // Corners go top edge first, clockwise as seen from outside.
      face([high(0, 1), high(1, 1), low(1, 1), low(0, 1)], sin > 0 ? 0.8 : 0.95, two);
      face([high(1, -1), high(0, -1), low(0, -1), low(1, -1)], sin > 0 ? 0.95 : 0.8, two);
      face([high(1, 1), high(1, -1), low(1, -1), low(1, 1)], cos > 0.5 ? 0.78 : 0.92, one);
      face([high(0, -1), high(0, 1), low(0, 1), low(0, -1)], cos < -0.5 ? 0.78 : 0.92, one);
      face([high(0, -1), high(1, -1), high(1, 1), high(0, 1)], 1.14);
    }
    function wheel(l) {
      function ring(r, w) { var q = []; for (var a = 0; a < 12; a++) q.push(at(l + Math.cos(a * 0.5236) * r, side * (B.w + w), B.r + Math.sin(a * 0.5236) * r)); return q; }
      poly('#111B22', ring(B.r * 1.12, 0)); poly('#8FA3AB', ring(B.r * 0.55, 0.012));
    }
    outlined(function () {
      var p = at(0, 0, 0);
      shadow(p[0], p[1], kind === 'r' ? 32 : 20);
      // The far wheels peek out below the body.
      B.wheels.forEach(function (l) { var q = []; for (var a = 0; a < 10; a++) q.push(at(l + Math.cos(a * 0.628) * B.r, -side * B.w * 0.8, B.r + Math.sin(a * 0.628) * B.r)); poly('#111B22', q); });
      // Blocks further from us first. A higher one always covers the one it stands on.
      var toward = cos + sin;
      B.blocks.slice().sort(function (a, b) {
        if (a.h[0] !== b.h[0] && Math.min(a.b[1], b.b[1]) > Math.max(a.b[0], b.b[0])) return a.h[0] - b.h[0];
        return (a.b[0] + a.b[1] - b.b[0] - b.b[1]) * toward;
      }).forEach(block);
      if (B.spare && toward < 0) { var q = []; for (var a = 0; a < 12; a++) q.push(at(B.spare[0], Math.cos(a * 0.5236) * B.spare[1], B.spare[2] + Math.sin(a * 0.5236) * B.spare[1])); poly('#111B22', q); }
      if (B.crane) { var a1 = at(-0.02, 0, 0.27), a2 = at(-0.4, 0, 0.56), a3 = at(-0.4, 0, 0.36); lines('#22333F', 3, [[a1[0], a1[1], a2[0], a2[1], a3[0], a3[1]]]); }
      B.wheels.forEach(wheel);
    });
  }

  return {
    LOOKS: LOOKS, onGround: onGround, height: height, hash: hash, tile: tile, backdrop: backdrop, mountain: mountain, trail: trail, river: river, piece: piece, summit: summit, truck: truck,
    boulder: function () { var a = arguments; outlined(function () { boulder.apply(null, a); }); }, weed: function () { var a = arguments; outlined(function () { weed.apply(null, a); }); },
    elk: function () { var a = arguments; outlined(function () { elk.apply(null, a); }); }, poly: poly, disc: disc, lines: lines,
    use: function (context, mapId) { ctx = context; if (mapId) look = LOOKS[mapId]; return look; },
    tilt: function (r) { if (r) { ratio = r; rise = 38 + (r - 0.5) * 90; } return ratio; },
    // Two clocks: one for things that always move, and the game's own, which pauses and can run at double speed.
    clock: function (t, game) { time = t; played = game; },
    TOP: TOP,
    // A picture of a piece for its button.
    icon: function (canvas, kind) {
      var keep = [ctx, ratio, rise, look, time], big = document.createElement('canvas'), c = big.getContext('2d', { willReadFrequently: true }), W = 480, x, y;
      ctx = c; big.width = big.height = W; ratio = 0.5; rise = 38; look = LOOKS.ophir; time = 9;
      c.setTransform(4, 0, 0, 4, W / 2, W * 0.7);
      if (kind === 'river') { poly('#C98529', [[0, -17], [34, 0], [0, 17], [-34, 0]]); poly('#4F8597', [[0, -14], [28, 0], [0, 14], [-28, 0]]); lines('#CFE0DF', 2, [[-14, 0, -4, 5], [0, -7, 10, -2], [2, 4, 10, 8]]); }
      else outlined(function () { ART[kind]({ level: 1, cell: 0 }, 0.6); });
      ctx = keep[0]; ratio = keep[1]; rise = keep[2]; look = keep[3]; time = keep[4];
      // Trim to what was drawn, then fit all of it inside the button.
      var d = c.getImageData(0, 0, W, W).data, l = W, r = 0, t = W, b = 0;
      for (y = 0; y < W; y++) for (x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3]) { l = Math.min(l, x); r = Math.max(r, x + 1); t = Math.min(t, y); b = Math.max(b, y + 1); }
      var k = Math.min((canvas.width - 4) / (r - l), (canvas.height - 4) / (b - t)), w = (r - l) * k, h = (b - t) * k;
      canvas.getContext('2d').drawImage(big, l, t, r - l, b - t, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
    }
  };
})();
