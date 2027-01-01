// Everything on the canvas. The backdrop, outline and trucks are adapted from Hold the Pass.
// Map positions are u, v in tiles. project() turns them into canvas units, where a tile is 64 wide.
// The ground is drawn once and kept, and so is each building and each truck heading, because a busy network has many.
window.SUPPLY_DRAW = (function () {
  'use strict';
  var DATA = window.SUPPLY_DATA, SIM = window.SUPPLY_SIM, DX = SIM.DX, DY = SIM.DY;
  var LOOKS = {
    ophir: { sky: '#F3E6CB', far: '#8FA3AB', mid: '#3C5361', near: '#22333F', land: '#C98529', ground: ['#E0A23A', '#DB9C33'], road: '#F0CF92', edge: '#C98529', mark: '#A9672F', mud: ['#A06A2C', '#87561F'], left: '#C98529', right: '#A9672F', band: '#7E4A26', stone: ['#8FA3AB', '#3C5361'], leaf: '#22333F', water: '#4F8597', shine: '#CFE0DF', bank: '#C98529', pale: '#FBF6EA' },
    frost: { sky: '#DCE6EA', far: '#B3C4CC', mid: '#7F98A5', near: '#4F6976', land: '#C3D2D9', ground: ['#F1F5F6', '#E6EDF0'], road: '#CDBB9E', edge: '#A08B6C', mark: '#7A6447', mud: ['#A39684', '#8B7D6B'], left: '#B4C5CD', right: '#8DA2AD', band: '#5F7683', stone: ['#8FA3AB', '#3C5361'], leaf: '#2B4F4A', snow: true, water: '#5E93A8', shine: '#E6F2F4', bank: '#A9C3CE', pale: '#FFFFFF' },
    coast: { sky: '#E3EDE2', far: '#A9C2BC', mid: '#6B958B', near: '#3B6A60', land: '#5FA3B0', ground: ['#A3BF70', '#9AB767'], road: '#EFDDAE', edge: '#7D9A50', mark: '#9C8347', mud: ['#846A41', '#6C5533'], left: '#B5884B', right: '#936A38', band: '#6B4A28', stone: ['#8FA3AB', '#3C5361'], leaf: '#2F5B45', water: '#3F8E9E', shine: '#D5EEEA', bank: '#EAD59A', shore: 0.17, pale: '#FBF6EA' }
  };
  var SKYLINE = [0, 0.35, 150, 1, 215, 0.72, 262, 0.86, 430, 0.1, 520, 0.5, 580, 0.36, 700, 0.8, 760, 0.6];
  var R = 0.56, UP = 36, INK = '#22333F', CREAM = '#FBF6EA', RED = '#A3352A', RUST = '#A9672F', GOLD = '#E0A23A';
  // Roads by what uses them: 1 supplies buildings, 2 goes to projects, and 3 is a main road, which does both or is shared by several hauls.
  var USES = [null, { road: '#8FA3AB', edge: '#66808C', mark: INK, arrow: INK }, { road: GOLD, edge: RUST, mark: '#7E4A26', arrow: INK }, { road: '#3C5361', edge: INK, mark: CREAM, arrow: CREAM }];
  var tint = null;
  function use(c, d) { return tint ? tint.at[c * 4 + d] : 0; }
  function used(c) { return use(c, 0) | use(c, 1) | use(c, 2) | use(c, 3); }
  function hue(n, what) { return n ? USES[n][what] : what === 'arrow' ? INK : look[what]; }
  var ctx, look = LOOKS.ophir, pass = 0, time = 0, sharp = 1, sprites = {}, lands = [];

  function hash(n) { return Math.abs(Math.sin(n * 12.9898 + 4.1) * 43758.5453) % 1; }
  function shade(hex, k) {
    var n = parseInt(hex.slice(1), 16), f = function (v) { return Math.max(0, Math.min(255, Math.round(k < 1 ? v * k : v + (255 - v) * (k - 1)))); };
    return 'rgb(' + f(n >> 16) + ',' + f(n >> 8 & 255) + ',' + f(n & 255) + ')';
  }
  function project(u, v, h) { return [(u - v) * 32, (u + v) * 32 * R - (h || 0) * UP]; }
  function path(points) { ctx.beginPath(); points.forEach(function (p) { ctx.lineTo(p[0], p[1]); }); ctx.closePath(); }
  function poly(color, points) { ctx.fillStyle = color; path(points); ctx.fill(); }
  function shape(color, list) { var p = []; for (var i = 0; i < list.length; i += 2) p.push([list[i], list[i + 1]]); poly(color, p); }
  function disc(color, x, y, r) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
  function lines(color, width, list) {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath();
    list.forEach(function (l) { for (var i = 0; i < l.length; i += 2) if (i) ctx.lineTo(l[i], l[i + 1]); else ctx.moveTo(l[0], l[1]); });
    ctx.stroke();
  }
  // The rule from Convoy: every solid thing gets one thin pale outline, and the ground stays flat.
  // It paints twice, first widened into one silhouette, then as normal on top.
  function outlined(paint, rim) {
    var full = ctx.getTransform(), unit = Math.hypot(full.a, full.b), stroke = ctx.stroke;
    function wide(draw, extra) {
      var t = ctx.getTransform(), color = ctx.strokeStyle, width = ctx.lineWidth, join = ctx.lineJoin;
      ctx.strokeStyle = look.pale; ctx.lineJoin = 'round';
      ctx.lineWidth = (extra ? width : 0) + (rim || 1.5) * 2 * unit / Math.hypot(t.a, t.b);
      draw();
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = join;
    }
    pass = 1;
    ctx.fill = function () { wide(function () { stroke.call(ctx); }); };
    ctx.stroke = function () { wide(function () { stroke.call(ctx); }, true); };
    try { paint(); } finally { delete ctx.fill; delete ctx.stroke; }
    pass = 2; paint(); pass = 0;
  }
  function shadow(x, y, a) {
    if (pass === 2) return;
    ctx.fillStyle = 'rgba(17,27,34,.2)'; ctx.beginPath(); ctx.ellipse(x, y, a, a * R, 0, 0, 7); CanvasRenderingContext2D.prototype.fill.call(ctx);
  }

  // Something drawn once and kept. w is half its width, up and down how far it reaches from its middle.
  function sprite(key, w, up, down, paint) {
    var s = sprites[key];
    if (!s) {
      s = sprites[key] = document.createElement('canvas');
      s.width = Math.ceil(w * 2 * sharp); s.height = Math.ceil((up + down) * sharp);
      var keep = ctx;
      ctx = s.getContext('2d'); ctx.setTransform(sharp, 0, 0, sharp, w * sharp, up * sharp);
      paint();
      ctx = keep;
    }
    ctx.drawImage(s, -w, -up, s.width / sharp, s.height / sharp);
  }

  // ---------- Solid shapes, around the middle of a tile ----------

  function at(u, v, h) { return project(u, v, h); }
  function box(u0, v0, u1, v1, h0, h1, color, inset) {
    var i = inset || 0;
    poly(shade(color, 0.96), [at(u0, v1, h0), at(u1, v1, h0), at(u1 - i, v1 - i, h1), at(u0 + i, v1 - i, h1)]);
    poly(shade(color, 0.78), [at(u1, v0, h0), at(u1, v1, h0), at(u1 - i, v1 - i, h1), at(u1 - i, v0 + i, h1)]);
    poly(shade(color, 1.16), [at(u0 + i, v0 + i, h1), at(u1 - i, v0 + i, h1), at(u1 - i, v1 - i, h1), at(u0 + i, v1 - i, h1)]);
  }
  var SOLID = box;
  function gable(u0, v0, u1, v1, h0, h1, color, wall) { // The ridge runs along u.
    var m = (v0 + v1) / 2;
    poly(shade(color, 1.16), [at(u0, v0, h0), at(u1, v0, h0), at(u1, m, h1), at(u0, m, h1)]);
    poly(shade(wall, 0.78), [at(u1 - 0.03, v0, h0), at(u1 - 0.03, v1, h0), at(u1 - 0.03, m, h1)]);
    poly(shade(color, 0.98), [at(u0, v1, h0), at(u1, v1, h0), at(u1, m, h1), at(u0, m, h1)]);
  }
  function pine(x, y, k, color) { shape(color || look.leaf, [x, y - 40 * k, x + 9 * k, y - 21 * k, x + 5 * k, y - 21 * k, x + 13 * k, y + 2, x - 13 * k, y + 2, x - 5 * k, y - 21 * k, x - 9 * k, y - 21 * k]); if (look.snow && !color) shape('#FFFFFF', [x, y - 40 * k, x + 6 * k, y - 27 * k, x + 2 * k, y - 30 * k, x - 1 * k, y - 25 * k, x - 6 * k, y - 27 * k]); }
  function boulder(x, y, r, spin, c) {
    ctx.save(); ctx.translate(x, y - r); ctx.rotate(spin || 0);
    shape(c[1], [-r, -r * 0.16, -r * 0.6, -r * 0.8, r * 0.12, -r, r * 0.8, -r * 0.6, r, r * 0.16, r * 0.55, r * 0.85, -r * 0.16, r, -r * 0.8, r * 0.6]);
    shape(c[0], [-r * 0.78, -r * 0.2, -r * 0.5, -r * 0.68, r * 0.1, -r * 0.85, r * 0.55, -r * 0.35, -r * 0.1, r * 0.15]);
    ctx.restore();
  }
  function peak(x, y, w, h, lean, c) {
    var top = [x + lean, y - h], l = [x - w, y], r = [x + w, y], f = [x + w * 0.06, y + w * R], mid = [x + lean * 0.4 + w * 0.12, y - h * 0.42];
    poly(c[0], [l, [x - w * 0.55 + lean * 0.4, y - h * 0.5], top, mid, f]);
    poly(c[1], [top, [x + w * 0.5 + lean * 0.5, y - h * 0.52], r, f, mid]);
    return top;
  }
  function logs(x, y, k) {
    [[0, 0], [9, 5], [4.5, -5]].forEach(function (o) {
      var a = x + o[0] * k, b = y + o[1] * k;
      lines('#7E4A26', 8 * k, [[a, b, a + 15 * k, b - 8.4 * k]]);
      disc('#EDC08A', a, b, 3.2 * k);
    });
  }

  function mound(x, y, w, h) {
    shape('#EAD59A', [x - w, y, x - w * 0.55, y - h * 0.62, x - w * 0.1, y - h, x + w * 0.45, y - h * 0.55, x + w, y, x + w * 0.4, y + w * 0.26, x - w * 0.4, y + w * 0.26]);
    shape('#D1B473', [x - w * 0.1, y - h, x + w * 0.45, y - h * 0.55, x + w, y, x + w * 0.4, y + w * 0.26, x + w * 0.12, y - h * 0.35]);
  }
  // Round things, standing in the middle of a tile. r0 is the radius at the foot and r1 at the top, in tiles.
  function arc(r, h, from, to) { var p = []; for (var n = 0; n <= 14; n++) { var a = from + (to - from) * n / 14; p.push([Math.cos(a) * r * 45, Math.sin(a) * r * 45 * R - h * UP]); } return p; }
  function drum(r0, r1, h0, h1, color) {
    poly(shade(color, 0.96), arc(r1, h1, 0, Math.PI).concat(arc(r0, h0, Math.PI, 0)));
    poly(shade(color, 0.78), arc(r1, h1, 0, 1.25).concat(arc(r0, h0, 1.25, 0)));
    poly(shade(color, 1.16), arc(r1, h1, 0, Math.PI * 2));
  }

  var ART = {
    // What was there already.
    '^': function (s) { shadow(0, 2, 29); var t = peak(3, 0, 25, 32 + s * 8, -3 + s * 6, look.stone); shape(CREAM, [t[0], t[1], t[0] + 8, t[1] + 10, t[0] + 3, t[1] + 8, t[0] - 1, t[1] + 13, t[0] - 4, t[1] + 8, t[0] - 9, t[1] + 11]); peak(-13, 7, 14, 15 + s * 4, -2, look.stone); },
    't': function (s) { shadow(0, 3, 24); pine(-11, 1, 0.62 + s * 0.12); pine(11, -2, 0.7); pine(2, 10, 0.55); },
    forest: function () { shadow(0, 2, 30); pine(-2, -8, 0.85); pine(-17, 0, 0.85); pine(16, -1, 0.95); pine(-7, 9, 0.8); pine(9, 13, 0.75); },
    rock: function () { shadow(0, 3, 30); boulder(-9, 4, 15, 0, ['#C3D0D6', '#66808C']); boulder(11, 5, 13, 1, ['#C3D0D6', '#66808C']); boulder(1, 15, 8, 2, ['#C3D0D6', '#66808C']); },
    seam: function () { shadow(0, 3, 30); boulder(-8, 5, 15, 0.3, ['#7E3B27', '#5A2A1D']); boulder(11, 6, 12, 1.4, ['#7E3B27', '#5A2A1D']); boulder(1, 15, 7, 2, ['#C9602B', RED]); disc('#C9602B', -9, -8, 2.6); disc('#C9602B', 12, -5, 2.2); disc('#C9602B', -2, -1, 2); },
    dune: function () { shadow(0, 4, 30); mound(-8, 6, 20, 20); mound(12, 9, 16, 14); mound(-2, 15, 15, 8); },
    clay: function () { shadow(0, 3, 30); shape('#C79A78', [-29, 4, -21, -9, -3, -14, 15, -11, 28, 1, 22, 10, 2, 18, -19, 13]); shape('#93674A', [-19, 13, -13, 1, 4, -4, 20, 0, 28, 1, 22, 10, 2, 18]); shape('#B98A6A', [-13, 1, 4, -4, 20, 0, 9, 7, -5, 7]); disc('#93674A', -14, -4, 2.2); disc('#93674A', 7, -9, 1.8); },
    field: function () {
      shadow(0, 3, 30);
      for (var i = 0; i < 4; i++) { var v = -0.36 + i * 0.22; box(-0.42, v, 0.42, v + 0.13, 0, 0.2, i % 2 ? '#D9B44A' : '#E6C565'); }
    },
    // What the player builds.
    claypit: function () {
      shadow(0, 2, 31);
      shape('#C79A78', [-29, 2, -20, -12, -4, -17, 10, -12, 4, 4, -8, 15, -21, 12]); shape('#93674A', [-19, 10, -14, 0, -1, -4, 4, 4, -8, 15]);
      lines(INK, 5, [[4, 14, 15, -14, -4, -24]]); lines('#C4633C', 2, [[4, 14, 15, -14, -4, -24]]); shape(INK, [-10, -25, -1, -26, -3, -16, -9, -17]);
      box(0.12, 0.08, 0.4, 0.36, 0, 0.2, GOLD); box(0.16, 0.12, 0.3, 0.26, 0.2, 0.38, INK);
    },
    kiln: function () {
      shadow(0, 2, 32);
      ctx.save(); ctx.translate(-7, -5); drum(0.36, 0.3, 0, 0.42, '#C4633C'); drum(0.3, 0.13, 0.42, 1.0, '#C4633C'); drum(0.15, 0.15, 1.0, 1.24, INK); ctx.restore();
      shape('#3A2418', [-15, 13, -15, 3, -11, -2, -6, 0, -4, 5, -4, 15]); shape(GOLD, [-12, 14, -12, 7, -9.500, 4, -7, 8, -7, 14.5]);
      for (var i = 0; i < 3; i++) box(0.16 + i * 0.03, 0.1, 0.44, 0.38 - i * 0.03, i * 0.11, i * 0.11 + 0.1, i % 2 ? '#B2552F' : '#D07850');
    },
    farm: function () {
      shadow(0, 2, 31);
      box(-0.42, -0.4, 0.06, -0.06, 0, 0.36, RED); gable(-0.46, -0.45, 0.11, 0, 0.36, 0.68, INK, RED);
      drum(0.001, 0.001, 0, 0, RED); ctx.save(); ctx.translate(18, -9); drum(0.14, 0.14, 0, 0.78, '#C3D0D6'); drum(0.14, 0.02, 0.78, 0.95, '#8FA3AB'); ctx.restore();
      for (var i = 0; i < 2; i++) box(-0.42, 0.1 + i * 0.18, 0.42, 0.21 + i * 0.18, 0, 0.17, i ? '#E6C565' : '#D9B44A');
    },
    bakery: function () {
      shadow(0, 2, 32);
      box(-0.36, -0.36, -0.14, -0.14, 0, 1.12, '#8F452C', 0.03); box(-0.38, -0.38, -0.12, -0.12, 1.08, 1.17, INK);
      box(-0.38, -0.2, 0.3, 0.26, 0, 0.44, '#F3E6CB'); gable(-0.43, -0.26, 0.35, 0.32, 0.44, 0.78, '#B5793A', '#F3E6CB');
      poly('#3A2418', [at(0.04, 0.26, 0), at(0.2, 0.26, 0), at(0.2, 0.26, 0.3), at(0.04, 0.26, 0.3)]); panes(GOLD, [[-0.3, 0.26, 0.24, 0.14, 0.3]]);
      box(-0.34, 0.3, 0, 0.44, 0, 0.13, '#7E4A26'); disc('#D9A05E', -21, 6, 3.6); disc('#D9A05E', -15, 9, 3.6);
    },
    engineshop: function () {
      shadow(0, 2, 32);
      box(-0.42, -0.36, 0.3, 0.22, 0, 0.46, '#4F7F86');
      [-0.42, -0.18, 0.06].forEach(function (u) { poly(INK, [at(u, 0.22, 0.46), at(u + 0.24, 0.22, 0.46), at(u + 0.24, 0.22, 0.52), at(u, 0.22, 0.74)]); poly(shade('#4F6672', 1.1), [at(u, -0.36, 0.74), at(u + 0.24, -0.36, 0.52), at(u + 0.24, 0.22, 0.52), at(u, 0.22, 0.74)]); });
      poly('#3A2418', [at(-0.3, 0.22, 0), at(0.06, 0.22, 0), at(0.06, 0.22, 0.34), at(-0.3, 0.22, 0.34)]);
      box(0.14, 0.24, 0.44, 0.44, 0, 0.16, '#C9602B'); box(0.18, 0.28, 0.34, 0.4, 0.16, 0.3, '#8FA3AB');
    },
    lampworks: function () {
      shadow(0, 2, 32);
      box(-0.4, -0.34, 0.2, 0.18, 0, 0.44, '#3C5361'); box(-0.42, -0.36, 0.22, 0.2, 0.44, 0.52, INK); panes('#F6D980', [[-0.32, 0.18, 0.18, 0.14, 0.34], [-0.06, 0.18, 0.18, 0.14, 0.34]]);
      ctx.save(); ctx.translate(-6, -5); drum(0.16, 0.16, 0.52, 0.86, '#F6D980'); drum(0.2, 0.03, 0.86, 1.04, RUST); ctx.restore();
      lines(INK, 2.4, [[22, 10, 22, -17]]); disc('#F6D980', 22, -21, 5); shape(INK, [16, -24, 22, -30, 28, -24]);
    },
    sandpit: function () {
      shadow(0, 2, 31);
      mound(-10, 2, 18, 19); mound(-14, 13, 13, 9);
      lines(INK, 5, [[-6, 8, 17, -20]]); lines(GOLD, 2, [[-6, 8, 17, -20]]); lines(INK, 2.4, [[17, -20, 20, 5], [8, -9, 10, 11]]);
      box(0.2, -0.02, 0.44, 0.3, 0, 0.24, RUST);
    },
    glassworks: function () {
      shadow(0, 2, 32);
      box(-0.38, -0.36, -0.12, -0.1, 0, 1.25, '#8FA3AB', 0.03); box(-0.4, -0.38, -0.1, -0.08, 1.2, 1.3, INK);
      box(-0.36, -0.12, 0.3, 0.3, 0, 0.46, '#C3D0D6'); gable(-0.4, -0.18, 0.35, 0.36, 0.46, 0.76, '#7CC0BE', '#C3D0D6');
      poly('#3A2418', [at(-0.16, 0.3, 0), at(0.12, 0.3, 0), at(0.12, 0.3, 0.28), at(-0.16, 0.3, 0.28)]);
      poly('#E0A23A', [at(-0.11, 0.3, 0), at(0.07, 0.3, 0), at(0.07, 0.3, 0.17), at(-0.11, 0.3, 0.17)]);
      [0.24, 0.33, 0.42].forEach(function (u) { box(u, 0.34, u + 0.04, 0.46, 0, 0.26, '#7CC0BE'); });
    },
    logging: function () {
      shadow(0, 2, 31);
      pine(-15, -5, 0.9); pine(-2, -12, 0.95);
      box(-0.02, -0.4, 0.38, -0.02, 0, 0.34, RUST); gable(-0.06, -0.44, 0.42, 0.02, 0.34, 0.62, INK, RUST);
      logs(-15, 11, 0.95);
    },
    quarry: function () {
      shadow(0, 2, 31);
      boulder(-12, -2, 12, 0, ['#C3D0D6', '#66808C']); boulder(4, -8, 11, 1, ['#C3D0D6', '#66808C']);
      box(-0.12, 0.08, 0.2, 0.4, 0, 0.26, '#C3D0D6'); box(-0.06, 0.12, 0.14, 0.32, 0.26, 0.48, '#C3D0D6');
      lines(INK, 2.6, [[19, 6, 14, -28], [19, 6, 25, -4], [14, -28, -2, -23]]); lines(INK, 1.4, [[-2, -23, -2, -12]]);
    },
    mine: function () {
      shadow(0, 2, 31);
      shape('#7E3B27', [-29, 4, -20, -18, -4, -31, 13, -23, 27, -3, 24, 8, 2, 19, -20, 13]); shape('#5A2A1D', [13, -23, 27, -3, 24, 8, 2, 19, 4, -8]);
      shape('#3A2418', [-20, 9, -20, -7, -11, -10, -5, -1, -5, 15]);
      lines('#EDC08A', 3, [[-20, 9, -20, -8, -5, -1, -5, 16]]);
      box(-0.02, 0.24, 0.2, 0.44, 0.06, 0.2, INK); disc('#C9602B', -1, 5, 3.4); disc(RED, -6, 6, 3);
    },
    sawmill: function () {
      shadow(0, 2, 32);
      box(-0.4, -0.34, 0.22, 0.12, 0, 0.42, RUST); gable(-0.45, -0.4, 0.27, 0.18, 0.42, 0.78, INK, RUST);
      poly('#3A2418', [at(-0.28, 0.12, 0), at(0.02, 0.12, 0), at(0.02, 0.12, 0.3), at(-0.28, 0.12, 0.3)]);
      var b = at(-0.13, 0.2, 0.12); disc('#8FA3AB', b[0], b[1], 7); disc(INK, b[0], b[1], 1.8);
      for (var i = 0; i < 3; i++) box(0.02, 0.24, 0.42, 0.44, i * 0.08, i * 0.08 + 0.07, GOLD);
    },
    smelter: function () {
      shadow(0, 2, 32);
      box(-0.38, -0.36, -0.12, -0.1, 0, 1.25, '#7E3B27', 0.03); box(-0.4, -0.38, -0.1, -0.08, 1.2, 1.3, INK);
      box(-0.36, -0.12, 0.3, 0.3, 0, 0.5, '#8F452C'); box(-0.3, -0.06, 0.24, 0.24, 0.5, 0.62, INK);
      poly('#3A2418', [at(-0.16, 0.3, 0), at(0.12, 0.3, 0), at(0.12, 0.3, 0.28), at(-0.16, 0.3, 0.28)]);
      poly('#E0A23A', [at(-0.11, 0.3, 0), at(0.07, 0.3, 0), at(0.07, 0.3, 0.17), at(-0.11, 0.3, 0.17)]);
      box(0.2, 0.32, 0.46, 0.4, 0, 0.09, '#8FA3AB'); box(0.2, 0.32, 0.46, 0.4, 0.09, 0.17, '#8FA3AB');
    },
    site: function () {
      shadow(0, 2, 31);
      box(-0.42, -0.42, 0.42, -0.2, 0, 0.18, '#8FA3AB');
      box(-0.38, 0.1, 0.02, 0.36, 0, 0.12, GOLD); box(0.16, 0.12, 0.4, 0.36, 0, 0.2, '#C3D0D6');
      lines(INK, 3, [[-20, -8, -20, -58], [-20, -52, 14, -58], [-20, -58, -29, -50]]); lines(INK, 1.4, [[-20, -58, 14, -58], [10, -58, 10, -34]]);
      shape('#C9602B', [5, -34, 15, -34, 15, -27, 5, -27]);
    }
  };

  ART.crossing = function () {
    shadow(0, 2, 26);
    box(-0.4, -0.4, 0.4, 0.4, -0.2, 0.05, '#8FA3AB');
    box(-0.32, 0.02, 0.04, 0.3, 0.05, 0.17, GOLD); box(0.12, 0.06, 0.34, 0.3, 0.05, 0.22, '#C3D0D6');
    lines(INK, 3, [[-14, -8, -14, -44], [-14, -38, 12, -44], [-14, -44, -21, -37]]); lines(INK, 1.4, [[-14, -44, 12, -44], [9, -44, 9, -30]]);
    shape('#C9602B', [5, -30, 13, -30, 13, -24, 5, -24]);
  };

  // Depots, for playing with neighbors: a long shed with an open side, and what goes through it in front.
  function shed(roof, load) {
    shadow(0, 2, 30); box(-0.44, -0.4, 0.44, 0.06, 0, 0.42, '#8FA3AB'); gable(-0.48, -0.44, 0.48, 0.1, 0.42, 0.72, roof, '#C3D0D6');
    panes(INK, [[-0.3, 0.06, 0.24, 0, 0.32], [0.06, 0.06, 0.24, 0, 0.32]]); box(-0.44, 0.1, 0.44, 0.4, 0, 0.07, '#C3D0D6');
    if (load) { ctx.save(); var p = at(0, 0.28, 0.2); ctx.translate(p[0], p[1]); ctx.scale(0.62, 0.62); ICON[load](); ctx.restore(); }
  }
  ART.border = function () { shed('#C9602B', ''); flag(0.36, -0.3, 0.66, GOLD); box(-0.3, 0.14, -0.06, 0.34, 0.07, 0.24, GOLD); box(0.04, 0.14, 0.3, 0.34, 0.07, 0.3, '#6F8894'); };
  ART['in-steel'] = function () { shed('#6F8894', 'steel'); };
  ART['in-plank'] = function () { shed('#D6962F', 'plank'); };
  ART['in-glass'] = function () { shed('#5FA6A5', 'glass'); };
  ART['in-engine'] = function () { shed('#4F7F86', 'engine'); };
  ART['in-brick'] = function () { shed('#C4633C', 'brick'); };
  ART['in-bread'] = function () { shed('#B5793A', 'bread'); };
  // One map's part of the railway: the bed, the rails, then a platform and the train.
  ART.rail = function (done) {
    var f = Math.min(1, done * 2), g = Math.max(0, done * 2 - 1), n;
    shadow(0, 2, 30); box(-0.46, -0.3, 0.46, 0.14, 0, 0.05, '#8FA3AB');
    for (n = 0; n < 7 * f; n++) box(-0.42 + n * 0.125, -0.26, -0.36 + n * 0.125, 0.1, 0.05, 0.08, '#7E4A26');
    if (f) [-0.2, 0.02].forEach(function (v) { box(-0.45, v, -0.45 + 0.9 * f, v + 0.04, 0.08, 0.12, '#C3D0D6'); });
    if (g) box(-0.44, 0.18, -0.44 + 0.88 * g, 0.4, 0, 0.14, GOLD);
    if (done >= 1) { box(-0.36, -0.22, 0.02, 0.06, 0.12, 0.46, '#C9602B'); box(0.06, -0.22, 0.4, 0.06, 0.12, 0.36, '#4F7F86'); box(0.28, -0.12, 0.35, -0.04, 0.36, 0.52, INK); }
    if (!done) { box(-0.3, 0.2, 0, 0.36, 0, 0.12, '#7E4A26'); box(0.1, 0.2, 0.34, 0.36, 0, 0.16, '#C3D0D6'); }
  };

  // The bridge from the site to the far bank, as far as it has been built. done runs from 0 to 5. It goes back from the
  // site, or toward the player if down is set.
  function bridge(done, down) {
    var flip = down ? -1 : 1;
    function at(u, v, h) { return project(u, v * flip, h); }
    function box(u0, v0, u1, v1, h0, h1, color) { SOLID(u0, down ? -v1 : v0, u1, down ? -v0 : v1, h0, h1, color); }
    function order(list) { return down ? list.slice() : list.slice().reverse(); }
    function part(n) { return Math.max(0, Math.min(1, done - n)); }
    var i, W = 0.44, H = 0.18, far = -2.55, near = -0.45;
    var piers = [-0.95, -1.95];
    order(piers).forEach(function (v) {
      if (part(0)) box(-0.54, v - 0.16, 0.54, v + 0.16, -0.22, -0.22 + 0.16 * part(0), '#8FA3AB');
      if (part(1)) box(-0.5, v - 0.1, 0.5, v + 0.1, -0.06, -0.06 + (H + 0.02) * part(1), '#C3D0D6');
    });
    var planks = Math.round(14 * part(2)), size = (near - far) / 14;
    for (var k = 0; k < planks; k++) { i = down ? 14 - planks + k : 13 - k; box(-W, far + size * (13 - i) , W, far + size * (14 - i) - 0.02, H - 0.05, H, i % 2 ? '#D6962F' : GOLD); }
    var towers = part(3), high = 1.25 * towers;
    order(piers).forEach(function (v) {
      if (!towers) return;
      [-0.52, 0.45].forEach(function (u) { box(u, v - 0.04, u + 0.07, v + 0.04, H, H + high, '#6F8894'); });
      if (towers === 1) box(-0.52, v - 0.03, 0.52, v + 0.03, H + high - 0.12, H + high, '#6F8894');
    });
    var strung = part(4);
    if (strung) [-0.48, 0.49].forEach(function (u) {
      var spans = [[far, H, -1.95, H + 1.2], [-1.95, H + 1.2, -0.95, H + 1.2], [-0.95, H + 1.2, near, H]], list = [], n = 0, all = Math.ceil(21 * strung);
      spans.forEach(function (s, k) {
        var line = [];
        for (var a = 0; a <= 7 && n <= all; a++, n++) {
          var f = a / 7, v = s[0] + (s[2] - s[0]) * f, h = s[1] + (s[3] - s[1]) * f - Math.sin(f * Math.PI) * (k === 1 ? 0.65 : 0.12), p = at(u, v, h), q = at(u, v, H);
          line.push(p[0], p[1]);
          if (a % 2 && h > H + 0.05) list.push([p[0], p[1], q[0], q[1]]);
        }
        list.push(line);
      });
      lines(RED, 1.6, list);
    });
  }

  // A road cut through the ridge, from the site to the far side: rubble cleared, then walls, a gate at each end and flags.
  function cutting(done, down) {
    var flip = down ? -1 : 1;
    function box(u0, v0, u1, v1, h0, h1, color) { SOLID(u0, down ? -v1 : v0, u1, down ? -v0 : v1, h0, h1, color); }
    function part(n) { return Math.max(0, Math.min(1, done - n)); }
    var far = -2.55, near = -0.45, ends = down ? [near, far] : [far, near], i, n;
    if (part(0)) box(-0.4, near - (near - far) * part(0), 0.4, near, -0.02, 0.05, '#B79A6C');
    for (n = Math.round(7 * part(1)), i = 0; i < n; i++) { var v = down ? near - 0.3 * (i + 1) : far + 0.3 * (i + 7 - n); box(-0.56, v, -0.42, v + 0.28, 0, i % 2 ? 0.3 : 0.38, '#8FA3AB'); }
    ends.forEach(function (v) { // The far one first, so the near one stands in front.
      if (part(2)) { [-0.56, 0.42].forEach(function (u) { box(u, v - 0.07, u + 0.14, v + 0.07, 0, 0.95 * part(2), '#C3D0D6'); }); }
      if (part(3)) box(-0.62, v - 0.09, 0.62, v + 0.09, 0.95, 0.95 + 0.18 * part(3), '#C9602B');
    });
    for (n = Math.round(7 * part(1)), i = 0; i < n; i++) { v = down ? near - 0.3 * (i + 1) : far + 0.3 * (i + 7 - n); box(0.44, v, 0.54, v + 0.28, 0, 0.14, '#8FA3AB'); }
    if (part(4) === 1) { var p = project(0, (ends[1]) * flip, 1.13); lines(INK, 1.6, [[p[0], p[1], p[0], p[1] - 22]]); shape(GOLD, [p[0], p[1] - 22, p[0] + 12, p[1] - 18, p[0], p[1] - 14]); }
  }

  // The other things to build stand on the site itself. While there is work left, so does a crane.
  function parts(project) { return project === 'bridge' || project === 'pass' || GRANDS[project] ? 5 : project === 'observatory' || project === 'lighthouse' ? 4 : 2; }
  function crane() {
    box(-0.42, -0.42, 0.42, 0.42, 0, 0.06, '#8FA3AB');
    lines(INK, 3, [[-24, -4, -24, -92], [-24, -84, 12, -92], [-24, -92, -33, -82]]); lines(INK, 1.4, [[-24, -92, 12, -92], [8, -92, 8, -72]]);
    shape('#C9602B', [3, -72, 13, -72, 13, -65, 3, -65]);
  }
  function observatory(done) {
    function part(n) { return Math.max(0, Math.min(1, done - n)); }
    shadow(0, 2, 31);
    if (done < 4) crane();
    if (part(0)) drum(0.46, 0.44, 0, 0.18 * part(0), '#8FA3AB');
    if (part(1)) drum(0.36, 0.36, 0.18, 0.18 + 0.62 * part(1), '#C3D0D6');
    if (part(1) === 1) { drum(0.39, 0.39, 0.78, 0.86, RUST); shape('#3A2418', [-10, 6, -2, 9, -2, -5, -10, -8]); }
    if (part(2)) { // The dome closes from the bottom up.
      var up = part(2), body = arc(0.36, 0.86, 0, Math.PI), dark = arc(0.36, 0.86, 0, 1.2), n, a, H = 27, top = -0.86 * UP;
      for (n = 0; n <= 14; n++) { a = Math.PI - n / 14 * Math.PI; body.push([Math.cos(a) * 16.2, top - Math.min(up, Math.sin(a)) * H]); }
      for (n = 0; n <= 7; n++) { a = Math.PI * 0.42 * (1 - n / 7); dark.push([Math.cos(a) * 16.2, top - Math.min(up, Math.sin(a)) * H]); }
      poly('#8FA3AB', body); poly('#6F8894', dark);
    }
    if (part(3)) { // A slit in the dome, and the telescope sliding out of it.
      var f = part(3); shape(INK, [-9, -36, -2, -35, 3, -55, -4, -57]);
      lines('#C9602B', 7, [[-3, -45, -3 - 15 * f, -45 - 14 * f]]); lines(GOLD, 7.5, [[-3 - 14 * f, -45 - 13 * f, -3 - 17 * f, -45 - 16 * f]]);
    }
  }
  function lighthouse(done) {
    function part(n) { return Math.max(0, Math.min(1, done - n)); }
    shadow(0, 2, 31);
    if (done < 4) crane();
    if (part(0)) { boulder(-22, 6, 7, 0, ['#C3D0D6', '#66808C']); drum(0.44, 0.4, 0, 0.22 * part(0), '#8FA3AB'); boulder(16, 15, 6, 1, ['#C3D0D6', '#66808C']); }
    var tall = 1.7 * part(1), n;
    for (n = 0; n < 5; n++) { var lo = n * 0.34, hi = Math.min(tall, lo + 0.34); if (hi > lo) drum(0.29 - lo * 0.07, 0.29 - hi * 0.07, 0.22 + lo, 0.22 + hi, n % 2 ? RED : CREAM); }
    if (tall > 0.3) shape('#3A2418', [-7, 3, -1, 5, -1, -7, -7, -9]);
    if (part(2)) { drum(0.27, 0.27, 1.92, 1.92 + 0.1 * part(2), '#4F6672'); if (part(2) === 1) lines(INK, 1.4, [[-12, -73, -12, -80], [-6, -68, -6, -75], [1, -66, 1, -73], [8, -68, 8, -75], [12, -73, 12, -80], [-12, -80, -6, -75, 1, -73, 8, -75, 12, -80]]); }
    if (part(3)) { drum(0.14, 0.14, 2.02, 2.02 + 0.4 * part(3), done === 4 ? '#F6D980' : '#7CC0BE'); if (part(3) === 1) { drum(0.2, 0.02, 2.42, 2.72, RED); disc(GOLD, 0, -99, 2.4); } }
  }
  // The smaller ones have two stages each: the body, then the top.
  function two(body, top) {
    return function (done) {
      var a = Math.min(1, done), b = Math.max(0, Math.min(1, done - 1));
      shadow(0, 2, 31); if (done < 2) crane();
      if (a) body(a); if (b) top(b);
    };
  }
  function panes(color, list) { list.forEach(function (p) { poly(color, [at(p[0], p[1], p[3]), at(p[0] + p[2], p[1], p[3]), at(p[0] + p[2], p[1], p[4]), at(p[0], p[1], p[4])]); }); }
  var watertower = two(function (f) {
    var h = 1.15 * f;
    box(-0.36, -0.36, 0.36, 0.36, 0, 0.08, '#8FA3AB');
    lines(INK, 3, [[-0.28, -0.28], [0.28, -0.28], [-0.28, 0.28], [0.28, 0.28]].map(function (p) { var q = at(p[0], p[1], 0.08), r = at(p[0] * 0.8, p[1] * 0.8, h); return [q[0], q[1], r[0], r[1]]; }));
    if (f === 1) lines(INK, 1.4, [[-15, -6, 13, -34], [15, -6, -13, -34]]);
  }, function (f) {
    drum(0.36, 0.36, 1.1, 1.18, INK); drum(0.32, 0.32, 1.18, 1.18 + 0.72 * f, RUST);
    if (f === 1) { drum(0.325, 0.325, 1.48, 1.54, CREAM); drum(0.37, 0.02, 1.9, 2.25, INK); }
  });
  var station = two(function (f) {
    box(-0.46, -0.4, 0.46, 0.44, 0, 0.14 * f, '#C3D0D6');
    if (f === 1) lines(INK, 2, [[at(-0.42, 0.4, 0.14)[0], at(-0.42, 0.4, 0.14)[1], at(0.42, 0.4, 0.14)[0], at(0.42, 0.4, 0.14)[1]]]);
  }, function (f) {
    box(-0.4, -0.32, 0.36, 0.16, 0.14, 0.14 + 0.5 * f, '#C9602B');
    if (f < 1) return;
    panes('#A6DAD7', [[-0.34, 0.16, 0.12, 0.26, 0.52], [-0.14, 0.16, 0.12, 0.26, 0.52], [0.18, 0.16, 0.12, 0.26, 0.52]]); panes('#3A2418', [[0.02, 0.16, 0.11, 0.14, 0.48]]);
    gable(-0.45, -0.38, 0.41, 0.24, 0.64, 0.98, INK, '#C9602B');
    box(-0.14, -0.2, 0.12, 0.06, 0.8, 1.5, CREAM); box(-0.17, -0.23, 0.15, 0.09, 1.5, 1.86, INK, 0.15);
    var q = at(-0.01, 0.06, 1.26); disc(INK, q[0], q[1], 4.4); disc(CREAM, q[0], q[1], 3.2); lines(INK, 1.1, [[q[0], q[1] - 2.2, q[0], q[1], q[0] + 1.7, q[1] + 0.8]]);
  });
  var townhall = two(function (f) {
    box(-0.45, -0.42, 0.45, 0.42, 0, 0.12, '#8FA3AB'); box(-0.38, -0.36, 0.38, 0.3, 0.12, 0.12 + 0.62 * f, CREAM);
    if (f < 1) return;
    panes('#3A2418', [[-0.07, 0.3, 0.14, 0.12, 0.5]]); panes('#7CC0BE', [[-0.32, 0.3, 0.12, 0.3, 0.58], [0.2, 0.3, 0.12, 0.3, 0.58]]);
    [-0.36, -0.13, 0.1, 0.32].forEach(function (u) { box(u, 0.32, u + 0.05, 0.37, 0.12, 0.74, '#C3D0D6'); });
    box(-0.42, -0.4, 0.42, 0.4, 0.74, 0.84, GOLD);
  }, function (f) {
    drum(0.26, 0.26, 0.84, 0.84 + 0.24 * f, '#C3D0D6'); if (f < 0.4) return;
    [[0.27, 0.25, 1.08, 1.2], [0.25, 0.18, 1.2, 1.34], [0.18, 0.05, 1.34, 1.45]].forEach(function (d, i) { if (f > 0.4 + i * 0.2) drum(d[0], d[1], d[2], d[3], '#7CC0BE'); });
    if (f === 1) { lines(INK, 2, [[0, -51, 0, -75]]); shape('#C9602B', [0, -75, 13, -71, 0, -66]); }
  });
  var lodge = two(function (f) {
    box(-0.42, -0.36, 0.4, 0.36, 0, 0.16, '#8FA3AB'); box(-0.38, -0.32, 0.36, 0.32, 0.16, 0.16 + 0.5 * f, RUST);
    if (f === 1) { panes('#F6D980', [[-0.3, 0.32, 0.15, 0.32, 0.54], [0.14, 0.32, 0.15, 0.32, 0.54]]); panes('#3A2418', [[-0.07, 0.32, 0.13, 0.16, 0.54]]); }
  }, function (f) {
    box(0.1, -0.24, 0.24, -0.1, 0.66, 0.66 + 0.95 * f, '#8FA3AB');
    gable(-0.48, -0.44, 0.46, 0.44, 0.66, 0.66 + 0.72 * f, f === 1 ? '#F1F5F6' : INK, RUST);
  });
  var mast = two(function (f) {
    box(-0.36, -0.36, 0.36, 0.36, 0, 0.14 * f, '#8FA3AB'); if (f === 1) { box(0.08, 0.06, 0.34, 0.32, 0.14, 0.44, '#C9602B'); lines(INK, 1.2, [[-28, 0, -3, -46], [28, 0, 3, -46]]); }
  }, function (f) {
    var top = -8 - 92 * f, list = [[-9, -4, -1.5, top], [9, -4, 1.5, top]], y, i = 0;
    function w(y) { return 1.5 + 7.5 * (y - top) / (-4 - top); }
    for (y = -4; y - 9 > top; y -= 9, i++) list.push([(i % 2 ? 1 : -1) * w(y), y, (i % 2 ? -1 : 1) * w(y - 9), y - 9]);
    lines(RED, 2, list);
    if (f === 1) { lines(INK, 1.2, [[-28, 0, -2, -80], [28, 0, 2, -80]]); disc(CREAM, 6, -74, 6); disc('#8FA3AB', 6, -74, 3); disc(CREAM, -5, -60, 5); disc(GOLD, 0, -102, 3); }
  });
  // A ski lift: a hut at the bottom, a tall tower up the slope, and a loop of cable with chairs going round it.
  var LIFT = [[-32, -44, 14, -92], [-14, -33, 32, -81]]; // The cable going up, and the one coming down.
  var cableway = two(function (f) {
    box(-0.12, -0.04, 0.4, 0.42, 0, 0.08, '#8FA3AB'); box(-0.08, 0, 0.36, 0.38, 0.08, 0.08 + 0.3 * f, CREAM);
    if (f === 1) { panes('#7CC0BE', [[-0.02, 0.38, 0.12, 0.16, 0.3], [0.17, 0.38, 0.12, 0.16, 0.3]]); gable(-0.13, -0.05, 0.41, 0.43, 0.38, 0.58, '#C9602B', CREAM); }
  }, function (f) {
    var x = 23, y = -86;
    lines(INK, 4.5, [[x, 0, x, y * f]]); if (f < 1) return;
    lines(INK, 4, [[-23, -4, -23, -39]]); // The post at the bottom end.
    lines(INK, 1.6, [[x, -52, x + 9, 0], [x, -52, x - 9, -6]]); // Its legs.
    lines(INK, 3, [[-32, -44, -14, -33], [14, -92, 32, -81]]); lines(INK, 1.5, LIFT);
    LIFT.forEach(function (l) { disc(INK, l[0], l[1], 3); disc(INK, l[2], l[3], 3); });
  });
  // The chairs move, so they're drawn each time, over the rest.
  function chairs() {
    LIFT.forEach(function (l, side) {
      for (var i = 0; i < 3; i++) {
        var k = (time * 0.09 + i / 3 + side / 6) % 1, t = side ? 1 - k : k;
        var x = l[0] + (l[2] - l[0]) * t, y = l[1] + (l[3] - l[1]) * t, coat = [RED, GOLD, '#3C6E8A'][i];
        lines(INK, 1.2, [[x, y, x, y + 7], [x, y + 7, x - 5, y + 9], [x - 5, y + 9, x - 5, y + 17]]); // The hanger and the back.
        if (!side) { disc(INK, x, y + 9, 3.4); disc('#EDC08A', x, y + 9, 2.4); shape(coat, [x - 3.5, y + 11.5, x + 3, y + 11.5, x + 3, y + 16, x - 3.5, y + 16]); } // Skiers ride up, and ski down.
        lines(INK, 2.4, [[x - 6, y + 17, x + 6, y + 17]]);
        if (!side) lines(INK, 1.3, [[x + 4, y + 17, x + 4, y + 22], [x - 1, y + 22, x + 10, y + 21]]); // Legs and skis.
      }
    });
  }
  var market = two(function (f) {
    box(-0.44, -0.4, 0.44, 0.42, 0, 0.1, '#C3D0D6'); box(-0.38, -0.34, 0.36, 0.1, 0.1, 0.1 + 0.46 * f, CREAM);
    if (f < 1) return;
    for (var i = 0; i < 6; i++) { var u = -0.42 + i * 0.14; poly(i % 2 ? CREAM : RED, [at(u, 0.08, 0.62), at(u + 0.14, 0.08, 0.62), at(u + 0.14, 0.4, 0.42), at(u, 0.4, 0.42)]); }
    box(-0.36, 0.2, -0.04, 0.34, 0.1, 0.24, RUST); box(0.04, 0.2, 0.36, 0.34, 0.1, 0.24, RUST);
    [[-0.28, '#C9602B'], [-0.14, GOLD], [0.12, '#6F9A5B'], [0.27, RED]].forEach(function (g) { var q = at(g[0], 0.27, 0.28); disc(g[1], q[0], q[1], 3); });
  }, function (f) {
    gable(-0.42, -0.4, 0.4, 0.12, 0.58, 0.58 + 0.5 * f, '#7CC0BE', CREAM);
    if (f === 1) lines(CREAM, 1.3, [-0.2, 0, 0.2].map(function (u) { var q = at(u, 0.12, 0.58), r = at(u, -0.14, 1.08); return [q[0], q[1], r[0], r[1]]; }));
  });
  var windmill = two(function (f) {
    drum(0.42, 0.4, 0, 0.1, '#8FA3AB'); drum(0.33, 0.33 - 0.1 * f, 0.1, 0.1 + 1.35 * f, CREAM);
    if (f === 1) { shape('#3A2418', [-6, 9, 1, 10, 1, -5, -6, -6]); disc('#7CC0BE', 3, -24, 3); }
  }, function (f) {
    drum(0.26, 0.04, 1.45, 1.85, RUST);
    var x = 3, y = -54, r = 34 * f, i;
    for (i = 0; i < 4; i++) { var a = 0.5 + i * Math.PI / 2, c = Math.cos(a), n = Math.sin(a); lines(INK, 2.2, [[x, y, x + c * r, y + n * r]]); shape(i % 2 ? '#F3E6CB' : '#EDC08A', [x + c * r * 0.2, y + n * r * 0.2, x + c * r, y + n * r, x + c * r - n * 8, y + n * r + c * 8, x + c * r * 0.2 - n * 6, y + n * r * 0.2 + c * 6]); }
    disc(INK, x, y, 3);
  });
  var wheel = two(function (f) {
    box(-0.42, -0.3, 0.42, 0.34, 0, 0.12, '#C3D0D6'); lines(INK, 3.4, [[-18, 4, 0, 4 - 58 * f], [18, 4, 0, 4 - 58 * f]]);
    if (f < 1) return;
    var list = [], ring = [], i; for (i = 0; i <= 24; i++) ring.push(Math.cos(i * Math.PI / 12) * 35, -56 + Math.sin(i * Math.PI / 12) * 35);
    for (i = 0; i < 8; i++) list.push([0, -56, Math.cos(i * Math.PI / 4) * 35, -56 + Math.sin(i * Math.PI / 4) * 35]);
    lines('#6F8894', 1.4, list); lines('#6F8894', 3, [ring]); disc(GOLD, 0, -56, 4);
  }, function (f) {
    for (var i = 0; i < Math.round(8 * f); i++) { var x = Math.cos(i * Math.PI / 4) * 35, y = -56 + Math.sin(i * Math.PI / 4) * 35; box2(x, y, [RED, GOLD, '#7CC0BE', '#C9602B'][i % 4]); }
  });
  function box2(x, y, color) { shape(color, [x - 5.5, y - 1, x + 5.5, y - 1, x + 4.5, y + 8, x - 4.5, y + 8]); shape(CREAM, [x - 3.5, y + 1, x + 3.5, y + 1, x + 3, y + 4, x - 3, y + 4]); }
  var clocktower = two(function (f) {
    box(-0.34, -0.34, 0.34, 0.34, 0, 0.14, '#8FA3AB'); box(-0.24, -0.24, 0.24, 0.24, 0.14, 0.14 + 1.5 * f, '#C4633C');
    if (f === 1) { panes('#3A2418', [[-0.07, 0.24, 0.14, 0.14, 0.46]]); panes(CREAM, [[-0.05, 0.24, 0.1, 0.75, 0.95], [-0.05, 0.24, 0.1, 1.15, 1.35]]); }
  }, function (f) {
    box(-0.28, -0.28, 0.28, 0.28, 1.64, 1.64 + 0.56 * f, '#F3E6CB');
    if (f < 1) return;
    [[-1, at(0, 0.28, 1.92)], [1, at(0.28, 0, 1.92)]].forEach(function (c) { var x = c[1][0], y = c[1][1]; disc(INK, x, y, 6); disc(CREAM, x, y, 4.6); lines(INK, 1.3, [[x, y, x, y - 3.6], [x, y, x + 2.6, y + 1.2]]); });
    poly(shade(INK, 1.1), [at(-0.32, 0.32, 2.2), at(0.32, 0.32, 2.2), at(0, 0, 2.85)]); poly(INK, [at(0.32, -0.32, 2.2), at(0.32, 0.32, 2.2), at(0, 0, 2.85)]); disc(GOLD, 0, -103, 2.4);
  });
  var greenhouse = two(function (f) {
    box(-0.45, -0.38, 0.45, 0.38, 0, 0.14, '#C4633C'); box(-0.4, -0.33, 0.4, 0.33, 0.14, 0.17, '#5B4030');
    for (var i = 0; i < Math.round(8 * f); i++) { var p = at(-0.3 + (i % 4) * 0.2, i < 4 ? -0.14 : 0.16, 0.17); shape('#5C8A4A', [p[0] - 5, p[1], p[0], p[1] - 9, p[0] + 5, p[1]]); if (i % 3 === 0) disc(RED, p[0], p[1] - 3, 1.7); }
  }, function (f) {
    var h = 0.14 + 0.44 * f, i, bars = [];
    ctx.globalAlpha = pass === 1 ? 1 : 0.6;
    if (pass !== 1 || f) { box(-0.44, -0.37, 0.44, 0.37, 0.14, h, '#A6DAD7'); if (f === 1) gable(-0.44, -0.37, 0.44, 0.37, h, 1.0, '#A6DAD7', '#A6DAD7'); }
    ctx.globalAlpha = 1;
    for (i = 0; i <= 4; i++) { var u = -0.44 + i * 0.22, a = at(u, 0.37, 0.14), b = at(u, 0.37, h), c = at(u, 0, 1); bars.push(f === 1 ? [a[0], a[1], b[0], b[1], c[0], c[1]] : [a[0], a[1], b[0], b[1]]); }
    if (f === 1) { a = at(-0.44, 0, 1); b = at(0.44, 0, 1); c = at(-0.44, 0.37, h); var d = at(0.44, 0.37, h), e = at(0.44, -0.37, h); bars.push([a[0], a[1], b[0], b[1]], [c[0], c[1], d[0], d[1], e[0], e[1], b[0], b[1]]); }
    lines(CREAM, 1.8, bars);
  });
  var monument = two(function (f) {
    box(-0.44, -0.44, 0.44, 0.44, 0, 0.12, '#8FA3AB'); box(-0.34, -0.34, 0.34, 0.34, 0.12, 0.12 + 0.5 * f, '#C3D0D6');
    if (f === 1) panes(GOLD, [[-0.18, 0.34, 0.36, 0.26, 0.46]]);
  }, function (f) {
    ctx.save(); ctx.translate(0, -0.62 * UP); ctx.scale(1, f); statue(); ctx.restore();
  });
  // A jeep in bronze, nose up on a rock.
  function statue() {
    boulder(4, 5, 11, 0.4, ['#8FA3AB', '#66808C']);
    ctx.save(); ctx.translate(0, -12); ctx.rotate(-0.32);
    shape('#B5793A', [-22, 0, -22, -12, -14, -13, -11, -25, 6, -25, 10, -13, 21, -11, 21, 0]); shape('#8C5A28', [-22, 0, -22, -5, 21, -5, 21, 0]); shape('#EDC08A', [-8, -14, -6, -21, 3, -21, 6, -14]);
    disc('#5B3A1C', -12, 1, 6.5); disc('#5B3A1C', 12, 1, 6.5); disc('#B5793A', -12, 1, 2.6); disc('#B5793A', 12, 1, 2.6);
    ctx.restore();
  }
  var museum = two(function (f) {
    box(-0.46, -0.4, 0.46, 0.4, 0, 0.1, '#8FA3AB'); box(-0.42, -0.38, 0.42, 0, 0.1, 0.1 + 0.7 * f, '#E9D7AE');
    if (f === 1) { [-0.34, -0.14, 0.06, 0.26].forEach(function (u) { box(u, 0.02, u + 0.07, 0.09, 0.1, 0.72, CREAM); }); gable(-0.46, -0.42, 0.46, 0.12, 0.74, 1.08, '#A3352A', '#E9D7AE'); }
  }, function (f) { // A long neck, in bones.
    var p = at(0.05, 0.34, 0.1), x = p[0], y = p[1];
    ctx.save(); ctx.translate(x, y); ctx.scale(1, f);
    lines(INK, 6, [[-16, -2, -13, -16, 0, -19, 9, -16, 13, -32, 20, -36], [-6, -18, -7, 0], [6, -16, 8, 0], [-13, -16, -24, -7]]);
    lines(CREAM, 3, [[-16, -2, -13, -16, 0, -19, 9, -16, 13, -32, 20, -36], [-6, -18, -7, 0], [6, -16, 8, 0], [-13, -16, -24, -7], [-6, -14, -2, -10], [0, -16, 3, -12]]);
    shape(CREAM, [18, -40, 28, -37, 27, -33, 18, -33]); disc(INK, 21, -37, 1.2);
    ctx.restore();
  });
  var balloon = two(function (f) {
    box(-0.44, -0.44, 0.44, 0.44, 0, 0.08 * f, '#B79A6C'); if (f === 1) { box(-0.14, -0.14, 0.14, 0.14, 0.08, 0.3, '#8C5A28'); flag(0.36, -0.36, 0.08, '#C9602B'); }
  }, function (f) {
    var lift = -34 - 40 * f, r = 8 + 17 * f;
    lines(INK, 1.2, [[-7, -20, -r * 0.6, lift + r * 0.7], [7, -20, r * 0.6, lift + r * 0.7]]);
    ball(RED, 0, lift, r, r * 1.1); if (f === 1) { ball(GOLD, 0, lift, r * 0.62, r * 1.1); ball(CREAM, 0, lift, r * 0.22, r * 1.1); }
  });
  function ball(color, x, y, rx, ry) { var p = []; for (var i = 0; i < 20; i++) { var a = i * Math.PI / 10; p.push(x + Math.cos(a) * rx, y + Math.sin(a) * ry); } shape(color, p); }
  // A statue on a plinth, like the jeep's.
  function onPlinth(figure) {
    return two(function (f) {
      box(-0.44, -0.44, 0.44, 0.44, 0, 0.12, '#8FA3AB'); box(-0.34, -0.34, 0.34, 0.34, 0.12, 0.12 + 0.5 * f, '#C3D0D6');
      if (f === 1) panes(GOLD, [[-0.18, 0.34, 0.36, 0.26, 0.46]]);
    }, function (f) { ctx.save(); ctx.translate(0, -0.62 * UP); ctx.scale(1, f); figure(); ctx.restore(); });
  }
  var yeti = onPlinth(function () { // Waving.
    var fur = '#F3F7F8', dim = '#C3D0D6';
    lines(INK, 9, [[-9, -26, -20, -16], [9, -26, 19, -34, 20, -45]]); lines(fur, 6, [[-9, -26, -20, -16], [9, -26, 19, -34, 20, -45]]);
    shape(fur, [-13, 0, -15, -18, -10, -31, 10, -31, 15, -18, 13, 0, 4, 0, 0, -7, -4, 0]);
    ball(fur, 0, -37, 9, 9); shape(dim, [-6, -40, 6, -40, 5, -32, -5, -32]); disc(INK, -3, -37, 1.4); disc(INK, 3, -37, 1.4); lines(INK, 1.2, [[-3, -33.5, 3, -33.5]]);
  });
  var boat = onPlinth(function () { // Under full sail.
    shape('#8C5A28', [-24, -12, 24, -12, 16, 0, -16, 0]); shape('#B5793A', [-24, -12, 24, -12, 22, -9, -22, -9]);
    lines(INK, 2, [[-1, -12, -1, -50]]); shape(CREAM, [1, -48, 20, -17, 1, -17]); shape('#EDC08A', [-3, -44, -19, -17, -3, -17]); shape(RED, [-1, -50, 9, -47, -1, -44]);
  });
  var icerink = two(function (f) {
    box(-0.48, -0.48, 0.48, 0.48, 0, 0.06, '#8FA3AB');
    for (var i = 0; i < Math.round(4 * f); i++) { var w = [[-0.46, -0.46, 0.46, -0.4], [-0.46, -0.4, -0.4, 0.46], [0.4, -0.4, 0.46, 0.46], [-0.4, 0.4, 0.4, 0.46]][i]; box(w[0], w[1], w[2], w[3], 0.06, 0.2, i < 2 ? '#A3352A' : '#C9602B'); }
  }, function (f) {
    if (f < 0.3) return;
    poly('#BFE6EA', [at(-0.4, -0.4, 0.08), at(0.4, -0.4, 0.08), at(0.4, 0.4, 0.08), at(-0.4, 0.4, 0.08)]);
    if (f < 1) return;
    var p = at(0, 0, 0.1); lines(CREAM, 1.2, [[p[0] - 14, p[1] + 3, p[0] - 2, p[1] - 5, p[0] + 12, p[1] + 2]]);
    [[-7, 0, RED], [9, 5, GOLD]].forEach(function (k) { var x = p[0] + k[0], y = p[1] + k[1]; lines(INK, 1.6, [[x - 3, y, x, y - 6, x + 3, y]]); shape(k[2], [x - 3, y - 6, x + 3, y - 6, x + 2, y - 14, x - 2, y - 14]); disc(CREAM, x, y - 17, 3); });
    flag(-0.43, -0.43, 0.2, GOLD); flag(0.43, -0.43, 0.2, '#7CC0BE');
  });
  var hotspring = two(function (f) {
    box(-0.46, -0.46, 0.46, 0.46, 0, 0.14 * f, '#8FA3AB');
    if (f === 1) poly('#7CC0BE', [at(-0.3, 0, 0.15), at(0.36, 0, 0.15), at(0.36, 0.36, 0.15), at(-0.3, 0.36, 0.15)]);
  }, function (f) {
    box(-0.4, -0.42, 0.4, -0.08, 0.14, 0.14 + 0.55 * f, '#A9672F'); if (f < 1) return;
    panes('#F0C75E', [[-0.28, -0.08, 0.16, 0.3, 0.52], [0.14, -0.08, 0.16, 0.3, 0.52]]); gable(-0.46, -0.48, 0.46, -0.02, 0.69, 1.05, INK, '#A9672F');
    var p = at(0.02, 0.18, 0.15); [[-10, 0], [2, -3], [13, 1]].forEach(function (k) { var x = p[0] + k[0], y = p[1] + k[1]; lines(CREAM, 2.2, [[x, y, x - 3, y - 7, x + 2, y - 13, x - 1, y - 19]]); });
  });
  var bandstand = two(function (f) {
    box(-0.42, -0.42, 0.42, 0.42, 0, 0.22 * f, '#C98952'); if (f === 1) [[-0.38, -0.38], [0.32, -0.38], [-0.38, 0.32], [0.32, 0.32]].forEach(function (c) { box(c[0], c[1], c[0] + 0.06, c[1] + 0.06, 0.22, 0.86, CREAM); });
  }, function (f) {
    if (f === 1) { [[-0.14, 0.08, RED], [0.12, -0.02, '#7CC0BE']].forEach(function (k) { var p = at(k[0], k[1], 0.22), x = p[0], y = p[1]; shape(k[2], [x - 4, y, x + 4, y, x + 3, y - 12, x - 3, y - 12]); disc(CREAM, x, y - 16, 3.4); disc(GOLD, x + 6, y - 8, 3); }); }
    var top = 0.86 + 0.55 * f, a = at(0, 0, top);
    poly('#A3352A', [at(-0.46, 0.46, 0.86), at(0.46, 0.46, 0.86), a]); poly('#7C2820', [at(0.46, -0.46, 0.86), at(0.46, 0.46, 0.86), a]); disc(GOLD, a[0], a[1] - 2, 3);
  });
  var aquarium = two(function (f) {
    box(-0.46, -0.4, 0.46, 0.4, 0, 0.12, '#8FA3AB'); box(-0.42, -0.36, 0.42, 0.36, 0.12, 0.12 + 0.62 * f, '#4E8397');
    if (f === 1) { panes('#A6DAD7', [[-0.34, 0.36, 0.68, 0.24, 0.62]]); [[-0.18, 0.36, GOLD], [0.06, 0.5, '#C9602B'], [0.2, 0.34, CREAM]].forEach(function (k) { var p = at(k[0], 0.36, k[1]), x = p[0], y = p[1]; shape(k[2], [x - 5, y, x, y - 3, x + 4, y, x + 8, y - 3, x + 8, y + 3, x + 4, y, x, y + 3]); }); }
  }, function (f) {
    box(-0.46, -0.4, 0.46, 0.4, 0.74, 0.74 + 0.1 * f, CREAM); if (f === 1) { gable(-0.4, -0.34, 0.4, 0.34, 0.84, 1.25, '#4F7F86', CREAM); flag(0, 0, 1.25, '#C9602B'); }
  });

  // The grand projects. They fill the plot behind the site, three cells wide and two deep, and done runs from 0 to 5.
  function stagesOf(done) { return function (i) { return Math.max(0, Math.min(1, done - i)); }; }
  function flag(u, v, h, color) { var p = at(u, v, h), q = at(u, v, h + 0.55); lines(INK, 1.6, [[p[0], p[1], q[0], q[1]]]); shape(color, [q[0], q[1], q[0] + 11, q[1] + 3.5, q[0], q[1] + 7]); }
  function row(color, v, u0, n, gap, w, h0, h1) { for (var i = 0; i < n; i++) panes(color, [[u0 + i * gap, v, w, h0, h1]]); }
  function railway(done) {
    var f = stagesOf(done), n, k;
    box(-1.46, -2.44, 1.46, -0.56, 0, 0.1 * f(0), '#B79A6C');
    if (f(2)) { box(-1.4, -2.36, -0.5, -1.62, 0.1, 0.1 + 0.66 * f(2), RUST); if (f(2) === 1) { panes('#3A2418', [[-1.24, -1.62, 0.26, 0.1, 0.56], [-0.88, -1.62, 0.26, 0.1, 0.56]]); gable(-1.45, -2.42, -0.45, -1.55, 0.76, 1.16, INK, RUST); } }
    if (f(3)) {
      box(-0.3, -2.36, 1.36, -1.66, 0.1, 0.1 + 0.72 * f(3), CREAM);
      if (f(3) === 1) {
        row('#7CC0BE', -1.66, -0.2, 3, 0.2, 0.13, 0.28, 0.62); row('#7CC0BE', -1.66, 0.82, 3, 0.18, 0.12, 0.28, 0.62); panes('#3A2418', [[0.48, -1.66, 0.2, 0.1, 0.6]]);
        gable(-0.36, -2.42, 1.42, -1.58, 0.82, 1.24, '#A3352A', CREAM);
        box(0.42, -2.1, 0.74, -1.78, 0.9, 1.8, CREAM); box(0.38, -2.14, 0.78, -1.74, 1.8, 2.2, INK, 0.2);
        var q = at(0.58, -1.78, 1.56); disc(INK, q[0], q[1], 5.4); disc(CREAM, q[0], q[1], 4.1); lines(INK, 1.3, [[q[0], q[1] - 2.8, q[0], q[1], q[0] + 2.2, q[1] + 1]]);
      }
    }
    if (f(1)) {
      if (f(3) === 1) box(-0.4, -1.5, 1.4, -1.3, 0.1, 0.2, '#C3D0D6');
      for (n = 0; n < 16 * f(1); n++) box(-1.42 + n * 0.18, -1.2, -1.34 + n * 0.18, -0.68, 0.1, 0.13, '#5C3A1E');
      [-1.08, -0.8].forEach(function (v) { box(-1.44, v - 0.025, -1.44 + 2.88 * f(1), v + 0.025, 0.13, 0.18, '#8FA3AB'); });
    }
    if (f(4)) for (n = 0, k = f(4); n < 3; n++) {
      var u = -1.3 + n * 0.86 + (1 - k) * -0.2, last = n === 2;
      box(u, -1.14, u + 0.74, -0.74, 0.2, 0.32, INK);
      if (!last) { box(u + 0.02, -1.13, u + 0.72, -0.75, 0.32, 0.72, n ? GOLD : '#7CC0BE'); row(CREAM, -0.75, u + 0.08, 4, 0.16, 0.1, 0.46, 0.62); }
      else { box(u, -1.13, u + 0.28, -0.75, 0.32, 0.86, '#A3352A'); box(u - 0.03, -1.16, u + 0.31, -0.72, 0.86, 0.93, INK); panes('#A6DAD7', [[u + 0.06, -0.75, 0.15, 0.56, 0.78]]); box(u + 0.28, -1.08, u + 0.76, -0.8, 0.32, 0.62, INK); box(u + 0.56, -1.0, u + 0.68, -0.88, 0.62, 0.9, INK); box(u + 0.36, -1.0, u + 0.46, -0.88, 0.62, 0.74, GOLD); }
      [0.14, 0.4, 0.62].forEach(function (w) { var p = at(u + w, -0.74, 0.22); disc(INK, p[0], p[1], 3.4); disc('#8FA3AB', p[0], p[1], 1.5); });
    }
  }
  function resort(done) {
    var f = stagesOf(done), n, p, q, night = f(4) === 1;
    box(-1.46, -2.44, 1.46, -0.56, 0, 0.14 * f(0), '#8FA3AB'); if (f(0) === 1) box(-1.38, -2.36, 1.38, -0.66, 0.14, 0.18, '#C3D0D6');
    if (f(3)) { box(-1.24, -2.3, -1.16, -2.22, 0.18, 0.18 + 1.75 * f(3), INK); if (f(3) === 1) box(-1.34, -2.3, -1.06, -2.22, 1.86, 1.94, INK); } // The ski lift runs up beside the hotel.
    if (f(1)) {
      box(-0.62, -2.2, 1.24, -1.44, 0.18, 0.18 + 0.95 * f(1), '#A9672F'); box(-0.2, -1.5, 0.5, -1.1, 0.18, 0.18 + 1.15 * f(1), '#C98952');
      if (f(1) === 1) [0.32, 0.72].forEach(function (h) { row(night ? '#F0C75E' : '#7CC0BE', -1.44, -0.56, 2, 0.2, 0.12, h, h + 0.22); row(night ? '#F0C75E' : '#7CC0BE', -1.44, 0.6, 3, 0.2, 0.12, h, h + 0.22); row(night ? '#F0C75E' : '#7CC0BE', -1.1, -0.12, 3, 0.21, 0.13, h + 0.12, h + 0.36); });
      if (f(1) === 1) panes('#3A2418', [[0.06, -1.1, 0.18, 0.18, 0.42]]);
    }
    if (f(2)) {
      gable(-0.7, -2.28, 1.32, -1.36, 1.13, 1.13 + 0.6 * f(2), INK, '#A9672F'); if (f(2) === 1) { box(0.86, -2.0, 1.02, -1.86, 1.4, 1.95, '#8FA3AB'); box(-0.26, -1.56, 0.56, -1.04, 1.33, 1.95, '#A3352A', 0.26); }
    }
    if (f(3)) {
      box(-1.24, -0.88, -1.16, -0.8, 0.18, 0.18 + 0.85 * f(3), INK); if (f(3) === 1) box(-1.34, -0.88, -1.06, -0.8, 0.96, 1.04, INK);
      if (f(3) === 1) {
        p = at(-1.2, -2.26, 1.94); q = at(-1.2, -0.84, 1.04); lines(INK, 1.6, [[p[0], p[1], q[0], q[1]]]);
        [0.3, 0.72].forEach(function (k, i) { var x = p[0] + (q[0] - p[0]) * k, y = p[1] + (q[1] - p[1]) * k; lines(INK, 1.4, [[x, y, x, y + 7]]); shape(i ? GOLD : '#C9602B', [x - 7, y + 7, x + 7, y + 7, x + 6, y + 17, x - 6, y + 17]); shape(CREAM, [x - 5, y + 9, x + 5, y + 9, x + 4.6, y + 13, x - 4.6, y + 13]); });
      }
    }
    if (f(4)) { [-0.72, 0.84, 1.26].forEach(function (u, i) { p = at(u, -0.86, 0.18); pine(p[0], p[1], 0.42); if (night) for (n = 0; n < 3; n++) disc(n % 2 ? '#C9602B' : '#F0C75E', p[0] - 3 + n * 3, p[1] - 4 - n * 3.4, 1.5); }); flag(-0.2, -0.72, 0.18, '#C9602B'); flag(0.44, -0.72, 0.18, GOLD); }
  }
  function harbor(done) {
    var f = stagesOf(done), n, p, q;
    if (!done) return;
    box(-1.46, -2.44, 1.46, -0.56, 0, 0.12 * f(0), '#8FA3AB');
    if (f(0) === 1) { poly('#4E8397', [at(-1.36, -1.5, 0.12), at(1.36, -1.5, 0.12), at(1.36, -0.66, 0.12), at(-1.36, -0.66, 0.12)]); poly('#3C5361', [at(-1.36, -1.5, 0.12), at(1.36, -1.5, 0.12), at(1.36, -1.44, 0.12), at(-1.36, -1.44, 0.12)]); }
    if (f(3)) {
      box(-1.36, -2.36, -0.1, -1.74, 0.12, 0.12 + 0.62 * f(3), '#A3352A');
      if (f(3) === 1) { panes('#3A2418', [[-1.2, -1.74, 0.26, 0.12, 0.52], [-0.8, -1.74, 0.26, 0.12, 0.52], [-0.4, -1.74, 0.18, 0.12, 0.52]]); gable(-1.42, -2.42, -0.04, -1.66, 0.74, 1.12, INK, '#A3352A'); }
    }
    if (f(1)) { for (n = 0; n < 14 * f(1); n++) box(-1.4 + n * 0.2, -1.66, -1.22 + n * 0.2, -1.4, 0.12, 0.2, n % 2 ? '#D6962F' : GOLD); if (f(1) === 1) [[0.1, '#C9602B'], [0.32, '#7CC0BE'], [1.1, GOLD]].forEach(function (b) { box(b[0], -2.2, b[0] + 0.18, -1.9, 0.12, 0.34, b[1]); }); }
    if (f(2)) {
      var h = 0.2 + 1.7 * f(2); [[0.5, -2.1], [0.9, -2.1], [0.5, -1.62], [0.9, -1.62]].forEach(function (c) { box(c[0], c[1], c[0] + 0.07, c[1] + 0.07, 0.12, h, '#C9602B'); });
      if (f(2) === 1) { box(0.46, -2.3, 1.02, -1.5, 1.9, 2.04, '#C9602B'); box(0.66, -1.5, 0.8, -0.66, 1.92, 2.02, '#C9602B'); box(0.6, -2.0, 0.88, -1.72, 2.04, 2.3, INK); p = at(0.73, -1.0, 1.92); lines(INK, 1.5, [[p[0], p[1], p[0], p[1] + 20]]); shape(GOLD, [p[0] - 5, p[1] + 20, p[0] + 5, p[1] + 20, p[0] + 5, p[1] + 27, p[0] - 5, p[1] + 27]); }
    }
    if (f(4)) {
      var x = -1.2 - (1 - f(4)) * 0.1;
      poly(INK, [at(x, -1.24, 0.42), at(x + 1.75, -1.24, 0.42), at(x + 2.1, -1.0, 0.5), at(x + 1.75, -0.76, 0.42), at(x + 1.62, -0.78, 0.13), at(x + 0.08, -0.78, 0.13), at(x, -0.76, 0.42)]);
      poly('#C98952', [at(x, -1.24, 0.43), at(x + 1.75, -1.24, 0.43), at(x + 2.1, -1.0, 0.51), at(x + 1.75, -0.76, 0.43), at(x, -0.76, 0.43)]);
      box(x + 0.08, -1.18, x + 0.5, -0.82, 0.43, 0.86, CREAM); row('#7CC0BE', -0.82, x + 0.12, 3, 0.12, 0.08, 0.6, 0.76); box(x + 0.2, -1.08, x + 0.36, -0.92, 0.86, 1.2, '#A3352A');
      [[0.62, '#7CC0BE'], [0.92, GOLD], [1.22, '#C9602B']].forEach(function (b, i) { box(x + b[0], -1.16, x + b[0] + 0.26, -0.84, 0.43, i === 1 ? 0.8 : 0.64, b[1]); });
    }
  }
  var GRANDS = { railway: railway, resort: resort, harbor: harbor };
  var PROJECTS = {
    clocktower: clocktower, greenhouse: greenhouse, monument: monument,
    observatory: observatory, lighthouse: lighthouse, watertower: watertower, station: station, townhall: townhall, lodge: lodge, mast: mast, cableway: cableway, market: market, windmill: windmill, wheel: wheel,
    museum: museum, balloon: balloon, yeti: yeti, boat: boat, icerink: icerink, hotspring: hotspring, bandstand: bandstand, aquarium: aquarium
  }; // The bridge reaches off its tile, so it is drawn apart.

  // ---------- Goods ----------

  var ICON = {
    timber: function () { logs(-10, 6, 1.05); },
    plank: function () { [[-0.3, -0.2], [0.02, -0.2], [-0.14, 0]].forEach(function (o) { box(o[0] + 0.02, -0.46, o[0] + 0.28, 0.46, o[1], o[1] + 0.13, GOLD); }); },
    stone: function () { box(-0.3, -0.26, 0.26, 0.26, -0.24, 0.12, '#C3D0D6'); box(-0.16, -0.16, 0.14, 0.12, 0.12, 0.38, '#C3D0D6'); },
    ore: function () { boulder(-4, 9, 9, 0.2, ['#C9602B', RED]); boulder(7, 10, 6, 1.2, ['#C9602B', RED]); },
    steel: function () { // An I-beam, seen from its end.
      shape('#4F6672', [-3, -12, 13, -20, 13, -15, 7, -12, 7, -1, 13, -4, 13, 2, -3, 12]);
      shape('#8FA3AB', [-16, -13, 2, -13, 2, -7, -4, -7, -4, 6, 2, 6, 2, 12, -16, 12, -16, 6, -10, 6, -10, -7, -16, -7]);
      shape('#B9C3C8', [-16, -13, -5, -20, 13, -20, 2, -13]);
    },
    sand: function () { mound(-3, 7, 15, 19); mound(8, 11, 10, 8); },
    glass: function () { shape('#5FA6A5', [-12, -10, 8, -18, 8, 8, -12, 16]); shape('#A6DAD7', [-9, -7.500, 5, -13, 5, 5.500, -9, 11.500]); shape('#FBF6EA', [-6, 3, 2, -11, 4, -11.500, 4, -8, -6, 9]); },
    clay: function () { shape('#C79A78', [-16, 8, -13, -5, -3, -11, 8, -9, 16, 2, 14, 11, 0, 14]); shape('#93674A', [-3, 3, 16, 2, 14, 11, 0, 14, -16, 8]); },
    brick: function () { box(-0.4, -0.16, 0.12, 0.24, -0.26, 0.04, '#C4633C'); box(0.16, -0.2, 0.44, 0.2, -0.26, 0.04, '#C4633C'); box(-0.18, -0.16, 0.3, 0.2, 0.04, 0.36, '#D07850'); },
    wheat: function () {
      lines('#A87C22', 2.6, [[0, 16, 0, -4], [-1, 16, -9, -2], [1, 16, 9, -2]]);
      [[0, -14, 0], [-10, -9, -0.4], [10, -9, 0.4]].forEach(function (o) { ctx.save(); ctx.translate(o[0], o[1]); ctx.rotate(o[2]); shape('#E6C565', [0, -6, 5, 0, 4, 9, 0, 13, -4, 9, -5, 0]); lines('#A87C22', 1.1, [[0, -3, 0, 11], [-3, 2, 0, 5, 3, 2]]); ctx.restore(); });
    },
    bread: function () { shape('#B5793A', [-17, 9, -18, 0, -13, -9, 0, -13, 13, -9, 18, 0, 17, 9, 0, 13]); shape('#D9A05E', [-15, 1, -11, -7, 0, -11, 11, -7, 15, 1, 0, 5]); lines('#F3E6CB', 2.4, [[-8, -6, -5, 1], [0, -8, 2, 0], [8, -6, 9, 0]]); },
    engine: function () { // A block with its fan.
      shape('#4F7F86', [-14, -6, 6, -6, 6, 11, -14, 11]); shape('#3A6067', [6, -6, 14, -11, 14, 5, 6, 11]); shape('#6D9BA1', [-14, -6, -6, -11, 14, -11, 6, -6]);
      [-9, -2].forEach(function (x) { shape('#C3D0D6', [x, -17, x + 6, -17, x + 6, -8, x, -8]); }); disc(INK, -4, 3, 6.2); disc(GOLD, -4, 3, 2.2); lines(GOLD, 1.8, [[-8.5, 3, 0.5, 3], [-4, -1.5, -4, 7.5]]);
    },
    lamp: function () { lines(INK, 2.4, [[-7, -10, -6, -17, 6, -17, 7, -10]]); shape(INK, [-9, -7, 0, -14, 9, -7]); shape('#F6D980', [-8, -7, 8, -7, 10, 9, -10, 9]); shape(GOLD, [0, -4, 4, 4, 0, 8, -4, 4]); shape(INK, [-11, 9, 11, 9, 11, 14, -11, 14]); },
    truck: function () { hauler(0.5, INK, '', null, 2.1); }
  };
  function icon(canvas, name) {
    var keep = [ctx, look], w = canvas.width;
    ctx = canvas.getContext('2d'); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, w, canvas.height); ctx.setTransform(w / 46, 0, 0, w / 46, w / 2, canvas.height / 2);
    look = LOOKS.ophir; outlined(ICON[name], 1.3); ctx = keep[0]; look = keep[1];
  }

  // ---------- Trucks ----------

  // l runs along the truck, w across it and h up, in tiles. Adapted from Hold the Pass.
  function hauler(angle, paint, load, good, k) {
    k = k || 1;
    var cos = Math.cos(angle), sin = Math.sin(angle), side = cos - sin >= 0 ? 1 : -1, trim = good ? DATA.GOODS[good].color : '#8FA3AB';
    function p(l, w, h) { l *= k; w *= k; return project(l * cos - w * sin, l * sin + w * cos, h * k); }
    function facing(q) { var a = 0; for (var i = 0; i < q.length; i++) { var m = q[i], n = q[(i + 1) % q.length]; a += m[0] * n[1] - n[0] * m[1]; } return a > 0; }
    function block(b) {
      var lo = b.b, hi = b.t || b.b;
      function low(l, w) { return p(l ? lo[1] : lo[0], w * lo[2], b.h[0]); }
      function high(l, w) { return p(l ? hi[1] : hi[0], w * hi[2], b.h[1]); }
      function face(q, tone, glass) {
        if (!facing(q)) return;
        poly(shade(b.paint, tone), q);
        if (!glass) return;
        function mix(s, t) { var a = [q[0][0] + (q[1][0] - q[0][0]) * s, q[0][1] + (q[1][1] - q[0][1]) * s], c = [q[3][0] + (q[2][0] - q[3][0]) * s, q[3][1] + (q[2][1] - q[3][1]) * s]; return [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t]; }
        poly('#F3E6CB', [mix(0.14, 0.16), mix(0.86, 0.16), mix(0.86, 0.58), mix(0.14, 0.58)]);
      }
      face([high(0, 1), high(1, 1), low(1, 1), low(0, 1)], sin > 0 ? 0.8 : 0.95, b.glass);
      face([high(1, -1), high(0, -1), low(0, -1), low(1, -1)], sin > 0 ? 0.95 : 0.8, b.glass);
      face([high(1, 1), high(1, -1), low(1, -1), low(1, 1)], cos > 0.5 ? 0.78 : 0.92, b.glass);
      face([high(0, -1), high(0, 1), low(0, 1), low(0, -1)], cos < -0.5 ? 0.78 : 0.92);
      face([high(0, -1), high(1, -1), high(1, 1), high(0, 1)], 1.14);
    }
    function wheel(l, s, r) { var q = []; for (var a = 0; a < 10; a++) q.push(p(l + Math.cos(a * 0.628) * r, s * 0.115, 0.06 + Math.sin(a * 0.628) * r)); return q; }
    outlined(function () {
      shadow(0, 0, 11 * k);
      [-0.15, 0.14].forEach(function (l) { poly('#111B22', wheel(l, -side, 0.06)); });
      var blocks = [{ b: [-0.235, 0.235, 0.115], h: [0.07, 0.13], paint: good || !load ? trim : INK }, { b: [0.055, 0.225, 0.115], t: [0.065, 0.19, 0.1], h: [0.13, 0.35], paint: paint, glass: true }];
      if (load) blocks.push({ b: [-0.225, 0.03, 0.11], h: [0.13, 0.31], paint: DATA.GOODS[load].color });
      var toward = cos + sin;
      blocks.sort(function (a, b) { if (a.h[0] !== b.h[0]) return a.h[0] - b.h[0]; return (a.b[0] + a.b[1] - b.b[0] - b.b[1]) * toward; }).forEach(block);
      [-0.15, 0.14].forEach(function (l) { poly('#111B22', wheel(l, side, 0.06)); });
    }, 1.1 * k);
  }
  var PAINTS = ['#3C5361', '#C9602B', '#22333F'];
  function truck(x, y, angle, t) {
    var step = ((Math.round(angle / Math.PI * 16) % 32) + 32) % 32, paint = PAINTS[t.id % 3];
    ctx.save(); ctx.translate(x, y);
    sprite('truck' + step + paint + t.cargo + t.good, 17, 24, 14, function () { hauler(step * Math.PI / 16, paint, t.cargo, t.good); });
    ctx.restore();
  }

  // ---------- The ground ----------

  // The sky, the mountains and the plain in front of them. line is the horizon and high the tallest peak above it: the horizon
  // sits just behind the land, so nothing on the map covers the mountains. slide moves them a little as the view goes sideways.
  function backdrop(c, w, h, line, high, slide) {
    ctx = c;
    ctx.fillStyle = look.sky; ctx.fillRect(0, 0, w, h);
    if (line > 0) {
      disc('#FBF6EA', w * 0.8, line - high * 0.92, Math.max(18, high * 0.2));
      [[look.far, 1, 1.3, 300, 0.04], [look.mid, 0.65, 1, 0, 0.08], [look.near, 0.35, 0.8, 520, 0.14]].forEach(function (r) {
        var k = r[2] * Math.max(0.75, w / 1400), wide = 860 * k, pts = [], from = (((slide || 0) * r[4] - r[3] * k) % wide - wide) % wide;
        pts.push([from - 10, line + 1]);
        for (var base = from; base < w + 10; base += wide) for (var i = 0; i < SKYLINE.length; i += 2) pts.push([base + SKYLINE[i] * k, line - 3 - SKYLINE[i + 1] * r[1] * (high - 3)]);
        pts.push([w + 900 * k, line + 1]);
        poly(r[0], pts);
      });
    }
    ctx.fillStyle = look.land; ctx.fillRect(0, Math.max(0, line), w, h);
  }

  // Draws in tiles, flat on the ground.
  function flat(paint) { ctx.save(); ctx.transform(32, 32 * R, -32, 32 * R, 0, 0); paint(); ctx.restore(); }
  // The corners of a tile of land, in cells.
  function plot(s, i) { var r = s.region, a = r.tiles[i].at, u = a[0] * r.tileW, v = a[1] * r.tileH; return [u, v, u + r.tileW, v + r.tileH]; }
  // Around the land that is open. all takes in the next tile too. back is where the land begins, for the horizon.
  function bounds(s, all) {
    var b = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, back: 1e9 };
    s.region.tiles.forEach(function (t, i) {
      if (i > s.tile() + (all ? 1 : 0)) return;
      var p = plot(s, i);
      b.back = Math.min(b.back, (p[0] + p[1]) * 32 * R);
      b.x0 = Math.min(b.x0, (p[0] - p[3]) * 32 - 12); b.x1 = Math.max(b.x1, (p[2] - p[1]) * 32 + 12);
      b.y0 = Math.min(b.y0, (p[0] + p[1]) * 32 * R - 30); b.y1 = Math.max(b.y1, (p[2] + p[3]) * 32 * R + 46);
    });
    return b;
  }

  // Where the sign for the next tile stands: a little way in from the edge it shares with open land.
  function gate(s) {
    if (s.region.tiles[s.tile() + 1].part) { var q = s.sites[s.tile()]; return project(q % s.W, (q / s.W) | 0); } // Nothing is locked: there is more to do here first.
    var i = s.tile() + 1, p = plot(s, i), at = s.region.tiles[i].at, mid = [(p[0] + p[2]) / 2, (p[1] + p[3]) / 2], by = null;
    s.region.tiles.forEach(function (t, n) { var dx = t.at[0] - at[0], dy = t.at[1] - at[1]; if (n < i && Math.abs(dx) + Math.abs(dy) === 1) by = by && by[0] + by[1] > dx + dy ? by : [dx, dy]; });
    return project(mid[0] + by[0] * (s.region.tileW / 2 - 2), mid[1] + by[1] * (s.region.tileH / 2 - 2), -0.8);
  }

  // The middle line of the road through a tile: from one side to the other, or from the middle out.
  function lane(s, c, trace) {
    var x = c % s.W + 0.5, y = ((c / s.W) | 0) + 0.5, on = [0, 1, 2, 3].filter(function (d) { return s.link(c, d); });
    if (on.length === 2) { trace.moveTo(x + DX[on[0]] / 2, y + DY[on[0]] / 2); if (on[1] - on[0] === 2) trace.lineTo(x + DX[on[1]] / 2, y + DY[on[1]] / 2); else trace.quadraticCurveTo(x, y, x + DX[on[1]] / 2, y + DY[on[1]] / 2); return; }
    on.forEach(function (d) { trace.moveTo(x, y); trace.lineTo(x + DX[d] / 2, y + DY[d] / 2); });
  }
  // Each tile of land has its own canvas, because the map keeps growing and phones only allow a canvas so many dots.
  function fine() { return Math.min(sharp, 2.6); }
  function shape4(s, i) { var p = plot(s, i); return { x0: (p[0] - p[3]) * 32 - 4, x1: (p[2] - p[1]) * 32 + 4, y0: (p[0] + p[1]) * 32 * R - 4, y1: (p[2] + p[3]) * 32 * R + 36 }; }
  // Draws the open tiles that are in sight, back to front, repainting any whose roads or neighbors changed.
  function grounds(s, seen) {
    var rev = s.region.id + s.rev + '/' + sharp + '/' + (tint ? tint.rev : ''), all = [];
    s.region.tiles.forEach(function (t, i) { if (i <= s.tile() && !t.part) all.push(i); });
    all.sort(function (a, b) { var p = s.region.tiles[a].at, q = s.region.tiles[b].at; return p[0] + p[1] - q[0] - q[1]; }).forEach(function (i) {
      var b = shape4(s, i), l = lands[i];
      if (!seen(b.x0, b.y0, b.x1, b.y1)) { if (l && !l.away++) l.left = time; if (l && time - l.left > 20) { l.canvas.width = l.canvas.height = 0; lands[i] = null; } return; }
      if (!l) l = lands[i] = { canvas: document.createElement('canvas'), key: '', away: 0, left: 0 };
      l.away = 0;
      if (l.rev !== rev || !l.key) { // Kept for each one, as some are out of sight when things change.
        l.rev = rev;
        var p = plot(s, i), key = s.region.id + s.tile() + '/' + sharp + '/' + s.W + '/' + Object.keys(s.gravel).join() + '/' + s.own.map(function (o) { return o.id + (o.done ? 'd' : ''); }).join();
        for (var y = p[1] - 1; y <= p[3]; y++) if (y >= 0 && y < s.H) key += s.links.slice((y * s.W + Math.max(0, p[0] - 1)) * 4, (y * s.W + Math.min(s.W, p[2] + 1)) * 4).join('') + (tint ? [].slice.call(tint.at, (y * s.W + Math.max(0, p[0] - 1)) * 4, (y * s.W + Math.min(s.W, p[2] + 1)) * 4).join('') : '');
        if (key !== l.key) { l.key = key; ground(s, i, l.canvas, b); }
      }
      ctx.drawImage(l.canvas, b.x0, b.y0, l.canvas.width / fine(), l.canvas.height / fine());
    });
  }
  // Land that isn't open yet lies low, in outline.
  function outline(s, i) {
    var BASE = -0.8, p = plot(s, i), g = 0.12, q = [project(p[0] + g, p[1] + g, BASE), project(p[2] - g, p[1] + g, BASE), project(p[2] - g, p[3] - g, BASE), project(p[0] + g, p[3] - g, BASE)];
    ctx.globalAlpha = 0.18; poly(look.ground[0], q); ctx.globalAlpha = 0.6; ctx.strokeStyle = look.pale; ctx.lineWidth = 2; ctx.setLineDash([9, 8]); path(q); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
  }
  function ground(s, tile, canvas, b) {
    var sharp = fine(), c, keep = ctx, N = s.W, M = s.H, BASE = -0.8, P = plot(s, tile), cells = [];
    for (var cy = Math.max(0, P[1] - 1); cy < Math.min(M, P[3] + 1); cy++) for (var cx = Math.max(0, P[0] - 1); cx < Math.min(N, P[2] + 1); cx++) cells.push(cy * N + cx);
    canvas.width = Math.ceil((b.x1 - b.x0) * sharp); canvas.height = Math.ceil((b.y1 - b.y0) * sharp);
    ctx = canvas.getContext('2d'); ctx.setTransform(sharp, 0, 0, sharp, -b.x0 * sharp, -b.y0 * sharp);
    // The cut sides, where the land ends or the next tile isn't open.
    function side(u0, v0, u1, v1, color, band, k) {
      poly(color, [project(u0, v0), project(u1, v1), project(u1, v1, BASE), project(u0, v0, BASE)]);
      poly(band, [project(u0, v0, BASE), project(u1, v1, BASE), project(u1, v1, BASE + k), project(u0, v0, BASE + k)]);
    }
    // Where the water runs out over the edge.
    function fall(c, e) {
      if (s.ground[c] !== '~') return;
      var x = c % N, y = (c / N) | 0, u0 = e ? x : x + 1, v0 = e ? y + 1 : y, u1 = x + 1, v1 = y + 1;
      poly(shade(look.water, 0.85), [project(u0, v0), project(u1, v1), project(u1, v1, BASE), project(u0, v0, BASE)]);
      lines(look.shine, 1.5, [0.3, 0.75].map(function (f) { var a = project(u0 + (u1 - u0) * f, v0 + (v1 - v0) * f, -0.1), z = project(u0 + (u1 - u0) * f, v0 + (v1 - v0) * f, -0.55); return [a[0], a[1], z[0], z[1]]; }));
    }
    function shut(x, y) { return x >= N || y >= M || s.locked(y * N + x); }
    var p = P, n;
    if (shut(p[0], p[3])) { side(p[0], p[3], p[2], p[3], look.left, look.band, 0.4); for (n = p[0]; n < p[2]; n++) fall((p[3] - 1) * N + n, 1); }
    if (shut(p[2], p[1])) { side(p[2], p[1], p[2], p[3], look.right, shade(look.band, 0.85), 0.4); for (n = p[1]; n < p[3]; n++) fall(n * N + p[2] - 1, 0); }
    flat(function () {
      // Only this tile, and a sliver of the next one so that no gap shows between them.
      var lap = 0.03, u1 = shut(P[2], P[1]) ? 0.01 : lap, v1 = shut(P[0], P[3]) ? 0.01 : lap;
      ctx.beginPath(); ctx.rect(P[0] - 0.01, P[1] - 0.01, P[2] - P[0] + 0.01 + u1, P[3] - P[1] + 0.01 + v1); ctx.clip();
      for (n = 0; n < cells.length; n++) {
        c = cells[n];
        if (s.locked(c)) continue;
        var x = c % N, y = (c / N) | 0, g = s.ground[c], right = x === N - 1 || s.locked(c + 1), under = y === M - 1 || s.locked(c + N);
        ctx.fillStyle = g === '~' || g === 'x' || s.decks[c] ? look.water : look.ground[(x + y) % 2];
        ctx.fillRect(x - 0.01, y - 0.01, right ? 1.01 : 1.02, under ? 1.01 : 1.02);
      }
      // Mud, in overlapping blots so that a patch has no corners.
      if (look.mud) [[look.mud[0], 0.62, 1], [look.mud[1], 0.3, 7]].forEach(function (m) {
        ctx.fillStyle = m[0];
        for (n = 0; n < cells.length; n++) if ((c = cells[n]) >= 0 && s.ground[c] === 'm' && !s.locked(c)) {
          ctx.beginPath(); ctx.ellipse(c % N + 0.5 + (hash(c * m[2]) - 0.5) * 0.3, ((c / N) | 0) + 0.5 + (hash(c * m[2] + 3) - 0.5) * 0.3, m[1], m[1] * 0.86, hash(c) * 3, 0, 7); ctx.fill();
        }
      });
      // The bank, on every side of the land that meets water.
      var shore = look.shore || 0.09;
      ctx.fillStyle = look.bank;
      for (n = 0; n < cells.length; n++) if ((c = cells[n]) >= 0 && s.ground[c] !== '~' && s.ground[c] !== 'x' && !s.decks[c] && !s.locked(c)) for (var e = 0; e < 4; e++) {
        var by = s.next(c, e), bx = c % N, bv = (c / N) | 0;
        if (by >= 0 && !s.locked(by) && (s.ground[by] === '~' || s.ground[by] === 'x' || s.decks[by])) ctx.fillRect(e ? bx : bx + 1 - shore, e === 1 ? bv + 1 - shore : bv, e % 2 ? 1 : shore, e % 2 ? shore : 1);
      }
      for (n = 0; n < cells.length; n++) if ((c = cells[n]) >= 0 && s.ground[c] === 'g' && !s.locked(c)) { ctx.fillStyle = look.pale; ctx.fillRect(c % N, (c / N) | 0, 1, 1); }
      // Where something will be built later on this land.
      for (n = 0; n < cells.length; n++) if ((c = cells[n]) >= 0 && s.spot(c) === 'site' && !s.buildings[c]) {
        ctx.fillStyle = look.pale; ctx.globalAlpha = 0.55; ctx.fillRect(c % N + 0.06, ((c / N) | 0) + 0.06, 0.88, 0.88); ctx.globalAlpha = 1;
        ctx.strokeStyle = INK; ctx.lineWidth = 0.05; ctx.setLineDash([0.16, 0.12]); ctx.strokeRect(c % N + 0.1, ((c / N) | 0) + 0.1, 0.8, 0.8); ctx.setLineDash([]);
      }
      // Building plots.
      for (n = 0; n < cells.length; n++) if ((c = cells[n]) >= 0 && s.spot(c) && s.ground[c] === 'P') {
        x = c % N; y = (c / N) | 0;
        ctx.fillStyle = '#EDC08A'; ctx.fillRect(x + 0.08, y + 0.08, 0.84, 0.84);
        ctx.strokeStyle = RUST; ctx.lineWidth = 0.045; ctx.setLineDash([0.13, 0.1]); ctx.strokeRect(x + 0.12, y + 0.12, 0.76, 0.76); ctx.setLineDash([]);
      }
      // Roads: the edge, the surface, then the line down the middle or the arrows.
      ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
      [['edge', 0.94], ['road', 0.84]].forEach(function (l) {
        ctx.lineWidth = l[1];
        for (n = 0; n < cells.length; n++) if ((c = cells[n]) >= 0 && s.ways(c) && !s.decks[c]) {
          var x = c % N + 0.5, y = ((c / N) | 0) + 0.5;
          var d, arms = [0, 1, 2, 3].filter(function (d) { return s.link(c, d); });
          if (s.open(c) && arms.length === 2) { ctx.strokeStyle = hue(used(c), l[0]); ctx.beginPath(); lane(s, c, ctx); ctx.stroke(); }
          else { // Each arm of a junction in its own color, the main road last. Also up to a building's door.
            arms.sort(function (a, b) { return use(c, a) - use(c, b); }).forEach(function (d) { ctx.strokeStyle = hue(use(c, d), l[0]); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + DX[d] / 2, y + DY[d] / 2); ctx.stroke(); });
            if (!s.open(c)) continue;
            ctx.fillStyle = hue(use(c, arms[arms.length - 1]), l[0]); ctx.beginPath(); ctx.arc(x, y, l[1] / 2, 0, 7); ctx.fill();
          }
          // Over the joins, which otherwise show as hairlines.
          for (d = 0; d < 4; d++) if (s.link(c, d)) ctx.fillStyle = hue(use(c, d), l[0]), ctx.fillRect(x + DX[d] / 2 - (d % 2 ? l[1] / 2 : 0.03), y + DY[d] / 2 - (d % 2 ? 0.03 : l[1] / 2), d % 2 ? l[1] : 0.06, d % 2 ? 0.06 : l[1]);
        }
      });
      // Mud over the road, with ruts in it, or gravel.
      for (n = 0; n < cells.length; n++) if ((c = cells[n]) >= 0 && s.ground[c] === 'm' && s.isRoad(c)) {
        var mx = c % N, my = (c / N) | 0;
        if (s.gravel[c]) { for (var g1 = 0; g1 < 26; g1++) { ctx.fillStyle = g1 % 2 ? '#8FA3AB' : '#66808C'; ctx.fillRect(mx + 0.12 + hash(c + g1 * 7) * 0.72, my + 0.12 + hash(c * 3 + g1 * 5) * 0.72, 0.06, 0.06); } continue; }
        ctx.globalAlpha = 0.75; ctx.strokeStyle = look.mud[0]; ctx.lineWidth = 0.8; ctx.beginPath(); lane(s, c, ctx); ctx.stroke(); ctx.globalAlpha = 1;
        for (var g2 = 0; g2 < 4; g2++) { ctx.fillStyle = look.mud[1]; ctx.beginPath(); ctx.ellipse(mx + 0.2 + hash(c + g2 * 9) * 0.6, my + 0.2 + hash(c * 5 + g2 * 4) * 0.6, 0.13, 0.08, hash(c + g2) * 3, 0, 7); ctx.fill(); }
      }
      for (n = 0; n < cells.length; n++) if ((c = cells[n]) >= 0 && s.isRoad(c) && !s.decks[c]) {
        var x = c % N + 0.5, y = ((c / N) | 0) + 0.5, one = [0, 1, 2, 3].filter(function (d) { return s.oneway(c, d); });
        ctx.strokeStyle = hue(used(c), 'mark');
        if (!one.length && s.ways(c) === 2) { ctx.lineWidth = 0.05; ctx.setLineDash([0.17, 0.165]); ctx.lineDashOffset = -0.08; ctx.beginPath(); lane(s, c, ctx); ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0; }
        one.forEach(function (d) { // Arrows across each border, drawn from the side the traffic leaves.
          if (s.link(c, d) !== 1) return;
          ctx.fillStyle = hue(use(c, d), 'arrow');
          [-0.21, 0.21].forEach(function (off) { ctx.save(); ctx.translate(x + DX[d] * 0.42, y + DY[d] * 0.42); ctx.rotate(d * Math.PI / 2); ctx.beginPath(); ctx.moveTo(-0.13, off - 0.13); ctx.lineTo(0.13, off); ctx.lineTo(-0.13, off + 0.13); ctx.lineTo(-0.05, off); ctx.fill(); ctx.restore(); });
        });
      }
    });
    ctx = keep;
  }

  // A hump-backed bridge, where one road goes over another.
  function hump(f) { return 0.46 * Math.min(1, Math.max(0, (0.5 - Math.abs(f)) / 0.3)); }
  function overpass(s, c) {
    var alongX = s.over[c] === 1, on = use(c, alongX ? 0 : 1) | use(c, alongX ? 2 : 3), road = hue(on, 'road');
    function p(f, w, h) { return alongX ? project(f, w, h) : project(w, f, h); }
    var a = [], b = [], n;
    for (n = 0; n <= 12; n++) { var f = n / 12 - 0.5; a.push(p(f, -0.45, hump(f))); b.push(p(f, 0.45, hump(f))); }
    sprite('over' + alongX + on, 40, 40, 30, function () {
      outlined(function () {
        poly(road, a.concat(b.slice().reverse()));
        // The near side, with an arch for the road below.
        var side = b.slice(), arch = [];
        for (n = 0; n <= 8; n++) { var g = 0.3 - n / 8 * 0.6; arch.push(p(g, 0.45, Math.sqrt(Math.max(0, 1 - g * g / 0.09)) * 0.32)); }
        poly('#8FA3AB', side.concat([p(0.5, 0.45, 0), p(0.3, 0.45, 0)], arch, [p(-0.3, 0.45, 0), p(-0.5, 0.45, 0)]));
      }, 1.2);
      poly(road, a.concat(b.slice().reverse()));
      var mid = []; for (n = 2; n <= 10; n++) { f = n / 12 - 0.5; var q = p(f, 0, hump(f)); mid.push(q[0], q[1]); }
      ctx.setLineDash([5, 5]); ctx.lineCap = 'butt'; ctx.strokeStyle = hue(on, 'mark'); ctx.lineWidth = 1.6; ctx.beginPath(); for (n = 0; n < mid.length; n += 2) ctx.lineTo(mid[n], mid[n + 1]); ctx.stroke(); ctx.setLineDash([]);
    });
  }

  // One cell of a bridge the player built: planks on stone, with steel rails. way is -1 for both ways, or the heading.
  function span(along, way) {
    function p(f, w, h) { return along ? project(f, w, h) : project(w, f, h); }
    function slab(f0, w0, f1, w1, h0, h1, color) { if (along) box(f0, w0, f1, w1, h0, h1, color); else box(w0, f0, w1, f1, h0, h1, color); }
    var H = 0.18, n;
    slab(-0.14, -0.4, 0.14, 0.4, -0.22, H - 0.05, '#8FA3AB');
    for (n = 0; n < 6; n++) slab(-0.5 + n / 6, -0.45, -0.5 + (n + 1) / 6 - 0.012, 0.45, H - 0.05, H, n % 2 ? '#D6962F' : GOLD);
    [-0.45, 0.42].forEach(function (w) {
      [-0.3, 0.3].forEach(function (f) { slab(f - 0.02, w, f + 0.02, w + 0.03, H, H + 0.17, '#6F8894'); });
      var a = p(-0.5, w + 0.015, H + 0.17), b = p(0.5, w + 0.015, H + 0.17); lines('#6F8894', 2, [[a[0], a[1], b[0], b[1]]]);
    });
    if (way >= 0) [-0.2, 0.2].forEach(function (w) { var k = way < 2 ? 1 : -1, a = p(-0.1 * k, w - 0.1, H), b = p(0.12 * k, w, H), c = p(-0.1 * k, w + 0.1, H); poly(INK, [a, b, c]); });
  }

  // ---------- Signs over the map ----------

  function bubble(x, y, r, color, rim) {
    ctx.fillStyle = color; ctx.strokeStyle = rim; ctx.lineWidth = r * 0.17;
    ctx.beginPath(); ctx.arc(x, y - r * 1.45, r, 0.9, 2.24, true); ctx.lineTo(x, y); ctx.closePath(); ctx.fill(); ctx.stroke();
  }

  // ---------- Everything, once a frame ----------

  // o: view { x, y, k, dpr }, clock, tool, plus what is being pointed at or drawn (see game.js).
  // Changing maps changes the colors, so nothing kept from the last one will do.
  function wear(name) { if (look !== LOOKS[name]) { look = LOOKS[name]; fresh(); } }
  function fresh() { sprites = {}; lands.forEach(function (l) { if (l) l.key = ''; }); }
  function frame(context, s, o) {
    var v = o.view, S = v.k * v.dpr, items = [], c, N = s.W, sign = Math.max(1, 1 / v.k);
    ctx = context; wear(s.region.look); time = o.clock; tint = o.tint || null;
    var left = -v.x / v.k, top = -v.y / v.k, right = left + context.canvas.width / S, bottom = top + context.canvas.height / S;
    function seen(x0, y0, x1, y1) { return x1 > left && x0 < right && y1 > top && y0 < bottom; }
    function near(p, m) { return seen(p[0] - m, p[1] - m, p[0] + m, p[1] + m); }
    ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
    backdrop(ctx, context.canvas.width / v.dpr, context.canvas.height / v.dpr, o.horizon, o.high, v.x);
    ctx.setTransform(S, 0, 0, S, v.x * v.dpr, v.y * v.dpr);
    // The next tile, where the plain begins and nearer: the rest of it is still behind the mountains.
    var next = s.tile() + 1, sky = (o.horizon - v.y) / v.k;
    var shut = o.lock && !s.region.tiles[next].part;
    if (shut) { ctx.save(); ctx.beginPath(); ctx.rect(left, Math.max(top, sky), right - left, bottom - top); ctx.clip(); outline(s, next); ctx.restore(); }
    grounds(s, seen);

    // The river moves, and slow roads turn red.
    var list = [];
    for (c = 0; c < s.size; c++) if (s.ground[c] === '~' && !s.locked(c)) { var k = (hash(c) + time * 0.16) % 1, w = hash(c * 3), p = project(c % N + k * 0.7, ((c / N) | 0) + 0.15 + w * 0.7), q; if (!near(p, 30)) continue; q = project(c % N + k * 0.7 + 0.22, ((c / N) | 0) + 0.15 + w * 0.7); list.push([p[0], p[1], q[0], q[1]]); }
    lines(look.shine, 1.5, list);
    flat(function () {
      ctx.lineCap = 'round';
      for (c = 0; c < s.size; c++) for (var d = 0; d < 4; d++) {
        var slow = s.felt[c * 4 + d];
        if (slow < 1.2 || !s.link(c, d) || !s.open(c)) continue;
        var x = c % N + 0.5 - DY[d] * 0.25, y = ((c / N) | 0) + 0.5 + DX[d] * 0.25;
        ctx.strokeStyle = 'rgba(163,53,42,' + Math.min(0.6, slow * 0.09) + ')'; ctx.lineWidth = 0.34;
        ctx.beginPath(); ctx.moveTo(x - DX[d] * 0.3, y - DY[d] * 0.3); ctx.lineTo(x + DX[d] * 0.3, y + DY[d] * 0.3); ctx.stroke();
      }
      if (o.under) o.under(ctx, s);
    });

    function add(d, paint) { items.push({ d: d, paint: paint }); }
    function put(c, name, paint, dx) { var p = project(c % N + 0.5, ((c / N) | 0) + 0.5); ctx.save(); ctx.translate(p[0], p[1]); sprite(name, 40, 82, 26, function () { outlined(paint); }); ctx.restore(); }
    for (c = 0; c < s.size; c++) if (s.ground[c] !== '.' && s.ground[c] !== 'm' && !s.locked(c) && near(project(c % N + 0.5, (c / N | 0) + 0.5), 90)) (function (c) {
      var g = s.ground[c], x = c % N, y = (c / N) | 0, art = g === '^' || g === 't' ? g : g === '-' ? (x % 3 ? 't' : '^') : s.buildings[c] ? s.buildings[c].kind : s.spot(c);
      if (!ART[art] || art === 'site' && (!s.buildings[c] || s.region.tiles[s.siteOf(c)].project !== 'bridge' && s.region.tiles[s.siteOf(c)].project !== 'pass')) return;
      if (art === 'rail') { var laid = Math.round((o.rail || 0) * 14) / 14; add(x + y + 1, function () { put(c, art + laid, function () { ART.rail(laid); }); }); return; }
      add(x + y + 1, function () { put(c, art + (s.buildings[c] ? '' : Math.round(hash(c) * 3)), function () { ART[art](Math.round(hash(c) * 3) / 3); }); });
    })(c);
    // What is being built, and what has been.
    var lit = null;
    s.region.tiles.forEach(function (t, i) {
      if (i > s.tile()) return;
      if (!near(project(s.sites[i] % N, (s.sites[i] / N) | 0), 260)) return;
      var x = s.sites[i] % N, y = (s.sites[i] / N) | 0, mark = Math.round(o.built[i] * 28) / 28, tower = PROJECTS[t.project];
      if (GRANDS[t.project]) {
        add(x + y - 0.7, function () { var p = project(x + 0.5, y + 0.5); ctx.save(); ctx.translate(p[0], p[1]); if (mark) sprite(t.project + mark, 142, 175, 24, function () { outlined(function () { GRANDS[t.project](mark); }); }); ctx.restore(); });
        if (i === s.tile()) add(x + y + 1, function () { put(s.sites[i], 'depot', function () { ART.crossing(); }); });
        return;
      }
      add(tower ? x + y + 1 : t.down ? x + y + 1.1 : x + y - 0.5, function () {
        var p = project(x + 0.5, y + 0.5); ctx.save(); ctx.translate(p[0], p[1]);
        if (tower) { sprite(t.project + mark, 50, 125, 40, function () { outlined(function () { tower(mark); }); }); if (t.project === 'cableway' && mark === 2) chairs(); }
        else if (mark) sprite(t.project + mark + !!t.down, 110, 125, 90, function () { outlined(function () { (t.project === 'pass' ? cutting : bridge)(mark, t.down); }); });
        ctx.restore();
      });
      if (tower === lighthouse && mark === 4) lit = project(x + 0.5, y + 0.5, 2.22);
    });
    s.own.forEach(function (o) {
      if (!o.done) return;
      o.cells.slice(1, -1).forEach(function (c) {
        var x = c % N, y = (c / N) | 0, p = project(x + 0.5, y + 0.5), along = o.d % 2 === 0, way = s.oneway(c, o.d) ? s.link(c, o.d) === 1 ? o.d : (o.d + 2) % 4 : -1;
        if (near(p, 60)) add(x + y + 0.5, function () { ctx.save(); ctx.translate(p[0], p[1]); sprite('span' + along + way, 48, 40, 34, function () { outlined(function () { span(along, way); }, 1.2); }); ctx.restore(); });
      });
    });
    Object.keys(s.over).forEach(function (c) { var x = c % N, y = (c / N) | 0; add(x + y + 1, function () { var p = project(x + 0.5, y + 0.5); ctx.save(); ctx.translate(p[0], p[1]); overpass(s, +c); ctx.restore(); }); });
    o.trucks.forEach(function (t) {
      if (!near(project(t.u, t.v), 40)) return;
      var h = t.h || 0, d = t.d || t.u + t.v, c = (t.v | 0) * N + (t.u | 0), top = s.over[c];
      if (s.decks[c] === -1) { h = 0.18; d = c % N + ((c / N) | 0) + 0.55 + (t.u % 1 + t.v % 1) * 0.2; }
      else if (s.decks[c]) { var on = s.decks[c] - 1, pier = s.sites[on] % N + ((s.sites[on] / N) | 0); h = 0.18; d = pier + (s.region.tiles[on].down ? 1.15 : -0.45) + (t.v % N) * 0.001; }
      if (top) {
        var fu = t.u % 1 - 0.5, fv = t.v % 1 - 0.5, alongX = Math.abs(Math.cos(t.angle)) > 0.7, mid = c % N + ((c / N) | 0) + 1;
        if (alongX === (top === 1)) { h = hump(alongX ? fu : fv); d = mid + 0.05 + (fu + fv) * 0.1; }
        else d = (alongX ? fu : fv) > 0.36 ? mid + 0.02 : Math.min(d, mid - 0.05);
      }
      add(d, function () {
        var p = project(t.u, t.v, h);
        ctx.globalAlpha = t.fade;
        if (o.picked && o.picked.truck === t.t.id) { ctx.strokeStyle = INK; ctx.lineWidth = 2 * sign; ctx.beginPath(); ctx.ellipse(p[0], p[1] - 3, 17, 13, 0, 0, 7); ctx.stroke(); }
        truck(p[0], p[1] + (t.moving ? Math.sin(time * 19 + t.t.id) * 0.3 : 0), t.angle, t.t);
        ctx.globalAlpha = 1;
      });
    });
    items.sort(function (a, b) { return a.d - b.d; }).forEach(function (i) { i.paint(); });

    if (lit) { // The beam goes round.
      var lamp = lit, turn = o.still ? 0.4 : time * 0.7;
      [0, Math.PI].forEach(function (half) { var a = turn + half, far = 230; ctx.globalAlpha = 0.34; poly('#FFF3C4', [lamp, [lamp[0] + Math.cos(a - 0.13) * far, lamp[1] + Math.sin(a - 0.13) * far * R], [lamp[0] + Math.cos(a + 0.13) * far, lamp[1] + Math.sin(a + 0.13) * far * R]]); });
      ctx.globalAlpha = 1;
    }

    // Smoke from anything at work.
    Object.keys(s.buildings).forEach(function (c) {
      var B = s.buildings[c];
      var tall = ['smelter', 'glassworks', 'bakery', 'kiln'].indexOf(B.kind) >= 0;
      if (!tall && B.kind !== 'sawmill' || !B.busy || !near(project(c % N, (c / N) | 0), 90)) return;
      for (var n = 0; n < 3; n++) { var f = (time * 0.45 + n / 3) % 1, p = tall ? project(c % N + (B.kind === 'kiln' ? 0.32 : 0.25), ((c / N) | 0) + (B.kind === 'kiln' ? 0.32 : 0.27), 1.35 + f * 0.9) : project(c % N + 0.4 + f * 0.2, ((c / N) | 0) + 0.75, 0.15 + f * 0.3); ctx.globalAlpha = 0.7 * (1 - f); disc(tall ? '#66737C' : look.road, p[0] + Math.sin(f * 5 + n) * 2, p[1], (tall ? 2.5 : 1.2) + f * 4); }
      ctx.globalAlpha = 1;
    });
    o.puffs.forEach(function (p) { var q = project(p.u, p.v, p.age * 0.5); ctx.globalAlpha = 0.65 * (1 - p.age); disc(CREAM, q[0], q[1], p.r * (1 + 1.6 * p.age)); });
    ctx.globalAlpha = 1;
    if (o.above) o.above(ctx, s);

    // The next tile, still locked. The sign is on the part nearest the land that is open.
    if (shut) {
      var m = gate(s);
      ctx.save(); ctx.translate(m[0], m[1]); ctx.scale(sign * 1.5, sign * 1.5);
      disc(INK, 0, 0, 17); lines(CREAM, 2.6, [[-4.5, -1, -4.5, -6, -2.500, -9, 2.500, -9, 4.5, -6, 4.5, -1]]); shape(CREAM, [-7.5, -2, 7.5, -2, 7.5, 9, -7.5, 9]); disc(INK, 0, 3, 1.9);
      ctx.restore();
    }

    // Buildings that have stopped say what they are missing.
    o.signs.forEach(function (g) {
      var p = project(g.cell % N + 0.5, ((g.cell / N) | 0) + 0.5, g.high), r = 11.5 * sign;
      bubble(p[0], p[1], r, CREAM, INK);
      if (g.state === 'order' && g.part) { ctx.strokeStyle = GOLD; ctx.lineWidth = r * 0.3; ctx.beginPath(); ctx.arc(p[0], p[1] - r * 1.45, r * 0.78, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * g.part); ctx.stroke(); }
      ctx.save(); ctx.translate(p[0], p[1] - r * 1.45); ctx.scale(sign, sign);
      if (g.good) { ctx.save(); ctx.scale(0.38, 0.38); sprite('icon' + g.good, 30, 30, 30, function () { outlined(ICON[g.good], 1.3); }); ctx.restore(); if (g.state === 'empty' || g.alone) { disc(RED, 8, -8, 5); lines(CREAM, 1.7, [[8, -10.6, 8, -8], [8, -5.7, 8, -5.6]]); } else if (g.state === 'full') { disc(GOLD, 8, -8, 5); lines(INK, 1.7, [[5.8, -8, 10.2, -8], [8, -10.2, 8, -5.8]]); } }
      ctx.restore();
    });
    // How many trucks work from each building, on a tag at its front corner.
    (o.crews || []).forEach(function (w) {
      var p = project(w.cell % N + 0.8, ((w.cell / N) | 0) + 0.8), z = Math.max(1, 0.75 / v.k), wide = w.n > 9 ? 33 : 28; // Gold when it has all the trucks it can take.
      if (!near(p, 40)) return;
      ctx.save(); ctx.translate(p[0], p[1]); ctx.scale(z, z); ctx.lineJoin = 'round';
      ctx.fillStyle = w.full ? GOLD : CREAM; ctx.strokeStyle = INK; ctx.lineWidth = 1.8; ctx.beginPath();
      ctx.arc(-wide / 2 + 8, 0, 8, Math.PI / 2, Math.PI * 1.5); ctx.arc(wide / 2 - 8, 0, 8, -Math.PI / 2, Math.PI / 2); ctx.closePath(); ctx.fill(); ctx.stroke();
      var x = 4 - wide / 2; // A little truck, so the number can't be read as anything else.
      shape(INK, [x, -4, x + 8, -4, x + 8, -1.5, x + 11, -1.5, x + 13, 1, x + 13, 2.5, x, 2.5]); disc(INK, x + 3, 3, 2); disc(INK, x + 10, 3, 2);
      ctx.fillStyle = INK; ctx.font = '800 13px Rokkitt, Rockwell, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(w.n, wide / 2 - 7.5, 0.8);
      ctx.restore();
    });
    // Jams, with how many are waiting. The front of the line is the cause.
    o.jams.forEach(function (j) {
      var p = project(j.cell % N + 0.5, ((j.cell / N) | 0) + 0.5, 0.35), r = (11 + Math.min(5, j.count * 0.5)) * sign, beat = 1 + Math.sin(time * 5) * 0.04;
      bubble(p[0], p[1], r * beat, j.why === 'gridlock' ? INK : RED, CREAM);
      ctx.fillStyle = CREAM; ctx.font = '800 ' + r * 1.35 + 'px Rokkitt, Rockwell, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(j.count, p[0], p[1] - r * 1.4);
      ctx.textBaseline = 'alphabetic';
    });
    o.pops.forEach(function (n) {
      var p = project(n.u, n.v, 1.2 + n.age * 0.8), size = 17 * sign;
      ctx.globalAlpha = 1 - n.age * n.age; ctx.font = '700 ' + size + 'px Rokkitt, Rockwell, serif'; ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.lineWidth = size / 4.5;
      ctx.strokeStyle = CREAM; ctx.fillStyle = INK; ctx.strokeText(n.text, p[0], p[1]); ctx.fillText(n.text, p[0], p[1]);
    });
    ctx.globalAlpha = 1;
  }

  return {
    LOOKS: LOOKS, RATIO: R, parts: parts, project: project, frame: frame, wear: wear, backdrop: backdrop, icon: icon, bounds: bounds, plot: plot, gate: gate, hash: hash, bubble: bubble,
    tile: function (c, N) { var x = c % N, y = (c / N) | 0; return [project(x, y), project(x + 1, y), project(x + 1, y + 1), project(x, y + 1)]; },
    // How finely to draw what is kept: call once a zoom has settled.
    sharpen: function (n) { n = Math.min(3.2, Math.max(0.5, n)); if (Math.abs(n - sharp) < 0.01) return; sharp = n; sprites = {}; },
    fresh: fresh
  };
})();
