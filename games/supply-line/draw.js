// Everything on the canvas. The backdrop, outline and trucks are adapted from Hold the Pass.
// Map positions are u, v in tiles. project() turns them into canvas units, where a tile is 64 wide.
// The ground is drawn once and kept, and so is each building and each truck heading, because a busy network has many.
window.SUPPLY_DRAW = (function () {
  'use strict';
  var DATA = window.SUPPLY_DATA, SIM = window.SUPPLY_SIM, DX = SIM.DX, DY = SIM.DY;
  var LOOKS = {
    ophir: { sky: '#F3E6CB', far: '#8FA3AB', mid: '#3C5361', near: '#22333F', land: '#C98529', ground: ['#E0A23A', '#DB9C33'], road: '#F0CF92', edge: '#C98529', mark: '#A9672F', left: '#C98529', right: '#A9672F', band: '#7E4A26', stone: ['#8FA3AB', '#3C5361'], leaf: '#22333F', water: '#4F8597', shine: '#CFE0DF', bank: '#C98529', pale: '#FBF6EA' }
  };
  var SKYLINE = [0, 0.35, 150, 1, 215, 0.72, 262, 0.86, 430, 0.1, 520, 0.5, 580, 0.36, 700, 0.8, 760, 0.6];
  var R = 0.56, UP = 36, INK = '#22333F', CREAM = '#FBF6EA', RED = '#A3352A', RUST = '#A9672F', GOLD = '#E0A23A';
  var ctx, look = LOOKS.ophir, pass = 0, time = 0, sharp = 1, sprites = {}, land = null, landKey = '';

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
  function gable(u0, v0, u1, v1, h0, h1, color, wall) { // The ridge runs along u.
    var m = (v0 + v1) / 2;
    poly(shade(color, 1.16), [at(u0, v0, h0), at(u1, v0, h0), at(u1, m, h1), at(u0, m, h1)]);
    poly(shade(wall, 0.78), [at(u1 - 0.03, v0, h0), at(u1 - 0.03, v1, h0), at(u1 - 0.03, m, h1)]);
    poly(shade(color, 0.98), [at(u0, v1, h0), at(u1, v1, h0), at(u1, m, h1), at(u0, m, h1)]);
  }
  function pine(x, y, k, color) { shape(color || look.leaf, [x, y - 40 * k, x + 9 * k, y - 21 * k, x + 5 * k, y - 21 * k, x + 13 * k, y + 2, x - 13 * k, y + 2, x - 5 * k, y - 21 * k, x - 9 * k, y - 21 * k]); }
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

  var ART = {
    // What was there already.
    '^': function (s) { shadow(0, 2, 29); var t = peak(3, 0, 25, 32 + s * 8, -3 + s * 6, look.stone); shape(CREAM, [t[0], t[1], t[0] + 8, t[1] + 10, t[0] + 3, t[1] + 8, t[0] - 1, t[1] + 13, t[0] - 4, t[1] + 8, t[0] - 9, t[1] + 11]); peak(-13, 7, 14, 15 + s * 4, -2, look.stone); },
    't': function (s) { shadow(0, 3, 24); pine(-11, 1, 0.62 + s * 0.12); pine(11, -2, 0.7); pine(2, 10, 0.55); },
    forest: function () { shadow(0, 2, 30); pine(-2, -8, 0.85); pine(-17, 0, 0.85); pine(16, -1, 0.95); pine(-7, 9, 0.8); pine(9, 13, 0.75); },
    rock: function () { shadow(0, 3, 30); boulder(-9, 4, 15, 0, ['#C3D0D6', '#66808C']); boulder(11, 5, 13, 1, ['#C3D0D6', '#66808C']); boulder(1, 15, 8, 2, ['#C3D0D6', '#66808C']); },
    seam: function () { shadow(0, 3, 30); boulder(-8, 5, 15, 0.3, ['#7E3B27', '#5A2A1D']); boulder(11, 6, 12, 1.4, ['#7E3B27', '#5A2A1D']); boulder(1, 15, 7, 2, ['#C9602B', RED]); disc('#C9602B', -9, -8, 2.6); disc('#C9602B', 12, -5, 2.2); disc('#C9602B', -2, -1, 2); },
    // What the player builds.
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

  // The bridge from the site to the far bank, as far as it has been built. done runs from 0 to the number of stages.
  function bridge(done) {
    function part(n) { return Math.max(0, Math.min(1, done - n)); }
    var i, W = 0.3, H = 0.18, far = -2.55, near = -0.45;
    var piers = [-0.95, -1.95];
    piers.slice().reverse().forEach(function (v) {
      if (part(0)) box(-0.42, v - 0.16, 0.42, v + 0.16, -0.22, -0.22 + 0.16 * part(0), '#8FA3AB');
      if (part(1)) box(-0.36, v - 0.1, 0.36, v + 0.1, -0.06, -0.06 + (H + 0.02) * part(1), '#C3D0D6');
    });
    var planks = Math.round(14 * part(2)), size = (near - far) / 14;
    for (i = 13; i >= 14 - planks; i--) box(-W, far + size * (13 - i) , W, far + size * (14 - i) - 0.02, H - 0.05, H, i % 2 ? '#D6962F' : GOLD);
    var towers = part(3), high = 1.25 * towers;
    piers.slice().reverse().forEach(function (v) {
      if (!towers) return;
      [-0.36, 0.3].forEach(function (u) { box(u, v - 0.04, u + 0.07, v + 0.04, H, H + high, '#6F8894'); });
      if (towers === 1) box(-0.36, v - 0.03, 0.37, v + 0.03, H + high - 0.12, H + high, '#6F8894');
    });
    var strung = part(4);
    if (strung) [-0.33, 0.34].forEach(function (u) {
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

  function backdrop(c, w, h, line) {
    ctx = c;
    ctx.fillStyle = look.sky; ctx.fillRect(0, 0, w, h);
    disc('#FBF6EA', w * 0.8, line * 0.45, Math.min(w, h) * 0.05);
    [[look.far, 0.8, 1.3, 300], [look.mid, 0.52, 1, 0], [look.near, 0.28, 0.8, 520]].forEach(function (r) {
      var k = r[2] * Math.max(0.75, w / 1400), pts = [[-10, line + 4]];
      for (var base = -r[3] * k; base < w + 10; base += 860 * k) for (var i = 0; i < SKYLINE.length; i += 2) pts.push([base + SKYLINE[i] * k, line - 4 - SKYLINE[i + 1] * r[1] * line]);
      pts.push([w + 900 * k, line + 4]);
      poly(r[0], pts);
    });
    ctx.fillStyle = look.land; ctx.fillRect(0, line, w, h - line);
  }

  // Draws in tiles, flat on the ground.
  function flat(paint) { ctx.save(); ctx.transform(32, 32 * R, -32, 32 * R, 0, 0); paint(); ctx.restore(); }
  function bounds(s) { return { x0: -s.H * 32 - 12, x1: s.W * 32 + 12, y0: -30, y1: (s.W + s.H) * 32 * R + 46 }; }

  // The middle line of the road through a tile: from one side to the other, or from the middle out.
  function lane(s, c, trace) {
    var x = c % s.W + 0.5, y = ((c / s.W) | 0) + 0.5, on = [0, 1, 2, 3].filter(function (d) { return s.link(c, d); });
    if (on.length === 2) { trace.moveTo(x + DX[on[0]] / 2, y + DY[on[0]] / 2); if (on[1] - on[0] === 2) trace.lineTo(x + DX[on[1]] / 2, y + DY[on[1]] / 2); else trace.quadraticCurveTo(x, y, x + DX[on[1]] / 2, y + DY[on[1]] / 2); return; }
    on.forEach(function (d) { trace.moveTo(x, y); trace.lineTo(x + DX[d] / 2, y + DY[d] / 2); });
  }
  function ground(s) {
    var b = bounds(s), c, keep = ctx, N = s.W, M = s.H, BASE = -0.8;
    land = land || document.createElement('canvas');
    land.width = Math.ceil((b.x1 - b.x0) * sharp); land.height = Math.ceil((b.y1 - b.y0) * sharp);
    ctx = land.getContext('2d'); ctx.setTransform(sharp, 0, 0, sharp, -b.x0 * sharp, -b.y0 * sharp);
    // The cut sides.
    poly(look.left, [project(0, M), project(N, M), project(N, M, BASE), project(0, M, BASE)]);
    poly(look.right, [project(N, 0), project(N, M), project(N, M, BASE), project(N, 0, BASE)]);
    poly(look.band, [project(0, M, BASE), project(N, M, BASE), project(N, M, BASE + 0.32), project(0, M, BASE + 0.5)]);
    poly(shade(look.band, 0.85), [project(N, 0, BASE), project(N, M, BASE), project(N, M, BASE + 0.32), project(N, 0, BASE + 0.45)]);
    // Where the river runs out over the edge.
    var wet = []; for (var y = 0; y < M; y++) if (s.ground[y * N + N - 1] === '~') wet.push(y);
    if (wet.length) { var w0 = wet[0], w1 = wet[wet.length - 1] + 1; poly(shade(look.water, 0.85), [project(N, w0), project(N, w1), project(N, w1, BASE), project(N, w0, BASE)]); lines(look.shine, 1.5, [0.3, 0.62, 0.85].map(function (f) { var a = project(N, w0 + (w1 - w0) * f, -0.1), z = project(N, w0 + (w1 - w0) * f, -0.55); return [a[0], a[1], z[0], z[1]]; })); }
    flat(function () {
      for (c = 0; c < s.size; c++) {
        var x = c % N, y = (c / N) | 0, g = s.ground[c];
        ctx.fillStyle = g === '~' ? look.water : look.ground[(x + y) % 2];
        ctx.fillRect(x - 0.01, y - 0.01, x === N - 1 ? 1.01 : 1.02, y === M - 1 ? 1.01 : 1.02);
      }
      if (wet.length) {
        ctx.fillStyle = look.bank; ctx.fillRect(0, wet[0] - 0.09, N, 0.09); ctx.fillRect(0, wet[wet.length - 1] + 1, N, 0.09);
        // The way on, over there.
        ctx.fillStyle = look.road; ctx.fillRect(s.site % N + 0.12, 0, 0.76, wet[0]);
      }
      // Building plots.
      for (c = 0; c < s.size; c++) if (s.spot(c) && s.ground[c] === 'P') {
        x = c % N; y = (c / N) | 0;
        ctx.fillStyle = '#EDC08A'; ctx.fillRect(x + 0.08, y + 0.08, 0.84, 0.84);
        ctx.strokeStyle = RUST; ctx.lineWidth = 0.045; ctx.setLineDash([0.13, 0.1]); ctx.strokeRect(x + 0.12, y + 0.12, 0.76, 0.76); ctx.setLineDash([]);
      }
      // Roads: the edge, the surface, then the line down the middle or the arrows.
      ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
      [[look.edge, 0.94], [look.road, 0.84]].forEach(function (l) {
        ctx.strokeStyle = ctx.fillStyle = l[0]; ctx.lineWidth = l[1];
        for (c = 0; c < s.size; c++) if (s.ways(c)) {
          var x = c % N + 0.5, y = ((c / N) | 0) + 0.5;
          if (!s.open(c)) { // Up to a building's door.
            ctx.beginPath(); for (var d = 0; d < 4; d++) if (s.link(c, d)) { ctx.moveTo(x, y); ctx.lineTo(x + DX[d] / 2, y + DY[d] / 2); } ctx.stroke(); continue;
          }
          ctx.beginPath(); lane(s, c, ctx); ctx.stroke();
          if (s.ways(c) !== 2) { ctx.beginPath(); ctx.arc(x, y, l[1] / 2, 0, 7); ctx.fill(); }
        }
      });
      for (c = 0; c < s.size; c++) if (s.isRoad(c)) {
        var x = c % N + 0.5, y = ((c / N) | 0) + 0.5, one = [0, 1, 2, 3].filter(function (d) { return s.oneway(c, d); });
        ctx.strokeStyle = look.mark;
        if (!one.length && s.ways(c) === 2) { ctx.lineWidth = 0.05; ctx.setLineDash([0.17, 0.165]); ctx.lineDashOffset = -0.08; ctx.beginPath(); lane(s, c, ctx); ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0; }
        ctx.fillStyle = INK;
        one.forEach(function (d) { // Arrows across each border, drawn from the side the traffic leaves.
          if (s.link(c, d) !== 1) return;
          [-0.21, 0.21].forEach(function (off) { ctx.save(); ctx.translate(x + DX[d] * 0.42, y + DY[d] * 0.42); ctx.rotate(d * Math.PI / 2); ctx.beginPath(); ctx.moveTo(-0.13, off - 0.13); ctx.lineTo(0.13, off); ctx.lineTo(-0.13, off + 0.13); ctx.lineTo(-0.05, off); ctx.fill(); ctx.restore(); });
        });
      }
    });
    ctx = keep;
  }

  // A hump-backed bridge, where one road goes over another.
  function hump(f) { return 0.46 * Math.min(1, Math.max(0, (0.5 - Math.abs(f)) / 0.3)); }
  function overpass(s, c) {
    var alongX = s.over[c] === 1;
    function p(f, w, h) { return alongX ? project(f, w, h) : project(w, f, h); }
    var a = [], b = [], n;
    for (n = 0; n <= 12; n++) { var f = n / 12 - 0.5; a.push(p(f, -0.45, hump(f))); b.push(p(f, 0.45, hump(f))); }
    sprite('over' + alongX, 40, 40, 30, function () {
      outlined(function () {
        poly(look.road, a.concat(b.slice().reverse()));
        // The near side, with an arch for the road below.
        var side = b.slice(), arch = [];
        for (n = 0; n <= 8; n++) { var g = 0.3 - n / 8 * 0.6; arch.push(p(g, 0.45, Math.sqrt(Math.max(0, 1 - g * g / 0.09)) * 0.32)); }
        poly('#8FA3AB', side.concat([p(0.5, 0.45, 0), p(0.3, 0.45, 0)], arch, [p(-0.3, 0.45, 0), p(-0.5, 0.45, 0)]));
      }, 1.2);
      poly(look.road, a.concat(b.slice().reverse()));
      var mid = []; for (n = 2; n <= 10; n++) { f = n / 12 - 0.5; var q = p(f, 0, hump(f)); mid.push(q[0], q[1]); }
      ctx.setLineDash([5, 5]); ctx.lineCap = 'butt'; ctx.strokeStyle = look.mark; ctx.lineWidth = 1.6; ctx.beginPath(); for (n = 0; n < mid.length; n += 2) ctx.lineTo(mid[n], mid[n + 1]); ctx.stroke(); ctx.setLineDash([]);
    });
  }

  // ---------- Signs over the map ----------

  function bubble(x, y, r, color, rim) {
    ctx.fillStyle = color; ctx.strokeStyle = rim; ctx.lineWidth = r * 0.17;
    ctx.beginPath(); ctx.arc(x, y - r * 1.45, r, 0.9, 2.24, true); ctx.lineTo(x, y); ctx.closePath(); ctx.fill(); ctx.stroke();
  }

  // ---------- Everything, once a frame ----------

  // o: view { x, y, k, dpr }, clock, tool, plus what is being pointed at or drawn (see game.js).
  function frame(context, s, o) {
    var v = o.view, S = v.k * v.dpr, items = [], c, N = s.W, sign = Math.max(1, 1 / v.k);
    ctx = context; look = LOOKS[s.region.look]; time = o.clock;
    var key = s.links.join('') + sharp;
    if (key !== landKey) { landKey = key; ground(s); }
    ctx.setTransform(S, 0, 0, S, v.x * v.dpr, v.y * v.dpr);
    var b = bounds(s);
    ctx.drawImage(land, b.x0, b.y0, land.width / sharp, land.height / sharp);

    // The river moves, and slow roads turn red.
    var list = [];
    for (c = 0; c < s.size; c++) if (s.ground[c] === '~') { var k = (hash(c) + time * 0.16) % 1, w = hash(c * 3), p = project(c % N + k * 0.7, ((c / N) | 0) + 0.15 + w * 0.7), q = project(c % N + k * 0.7 + 0.22, ((c / N) | 0) + 0.15 + w * 0.7); list.push([p[0], p[1], q[0], q[1]]); }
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
    for (c = 0; c < s.size; c++) (function (c) {
      var g = s.ground[c], x = c % N, y = (c / N) | 0, art = g === '^' || g === 't' ? g : g === '-' && Math.abs(x - s.site % N) > 1 ? (x % 3 ? 't' : '^') : s.buildings[c] ? s.buildings[c].kind : s.spot(c);
      if (!ART[art]) return;
      add(x + y + 1, function () { put(c, art + (s.buildings[c] ? '' : Math.round(hash(c) * 3)), function () { ART[art](Math.round(hash(c) * 3) / 3); }); });
    })(c);
    var sx = s.site % N, sy = (s.site / N) | 0, mark = Math.round(o.built * 28) / 28;
    add(sx + sy - 0.5, function () { var p = project(sx + 0.5, sy + 0.5); ctx.save(); ctx.translate(p[0], p[1]); if (mark) sprite('bridge' + mark, 100, 120, 50, function () { outlined(function () { bridge(mark); }); }); ctx.restore(); });
    Object.keys(s.over).forEach(function (c) { var x = c % N, y = (c / N) | 0; add(x + y + 1, function () { var p = project(x + 0.5, y + 0.5); ctx.save(); ctx.translate(p[0], p[1]); overpass(s, +c); ctx.restore(); }); });
    o.trucks.forEach(function (t) {
      var h = t.h || 0, d = t.d || t.u + t.v, c = (t.v | 0) * N + (t.u | 0), top = s.over[c];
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

    // Smoke from anything at work.
    Object.keys(s.buildings).forEach(function (c) {
      var B = s.buildings[c];
      if (B.kind !== 'smelter' && B.kind !== 'sawmill' || !B.busy) return;
      for (var n = 0; n < 3; n++) { var f = (time * 0.45 + n / 3) % 1, p = B.kind === 'smelter' ? project(c % N + 0.25, ((c / N) | 0) + 0.27, 1.35 + f * 0.9) : project(c % N + 0.4 + f * 0.2, ((c / N) | 0) + 0.75, 0.15 + f * 0.3); ctx.globalAlpha = 0.7 * (1 - f); disc(B.kind === 'smelter' ? '#66737C' : look.road, p[0] + Math.sin(f * 5 + n) * 2, p[1], (B.kind === 'smelter' ? 2.5 : 1.2) + f * 4); }
      ctx.globalAlpha = 1;
    });
    o.puffs.forEach(function (p) { var q = project(p.u, p.v, p.age * 0.5); ctx.globalAlpha = 0.65 * (1 - p.age); disc(CREAM, q[0], q[1], p.r * (1 + 1.6 * p.age)); });
    ctx.globalAlpha = 1;
    if (o.above) o.above(ctx, s);

    // Buildings that have stopped say what they are missing.
    o.signs.forEach(function (g) {
      var p = project(g.cell % N + 0.5, ((g.cell / N) | 0) + 0.5, g.high), r = 11.5 * sign;
      bubble(p[0], p[1], r, CREAM, INK);
      ctx.save(); ctx.translate(p[0], p[1] - r * 1.45); ctx.scale(sign, sign);
      if (g.good) { ctx.save(); ctx.scale(0.38, 0.38); sprite('icon' + g.good, 30, 30, 30, function () { outlined(ICON[g.good], 1.3); }); ctx.restore(); if (g.state === 'empty') { disc(RED, 8, -8, 5); lines(CREAM, 1.7, [[8, -10.6, 8, -8], [8, -5.7, 8, -5.6]]); } else if (g.state === 'full') { disc(GOLD, 8, -8, 5); lines(INK, 1.7, [[5.8, -8, 10.2, -8], [8, -10.2, 8, -5.8]]); } }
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
    LOOKS: LOOKS, RATIO: R, project: project, frame: frame, backdrop: backdrop, icon: icon, bounds: bounds, hash: hash, bubble: bubble,
    tile: function (c, N) { var x = c % N, y = (c / N) | 0; return [project(x, y), project(x + 1, y), project(x + 1, y + 1), project(x, y + 1)]; },
    // How finely to draw what is kept: call once a zoom has settled.
    sharpen: function (n) { n = Math.min(3.2, Math.max(0.5, n)); if (Math.abs(n - sharp) < 0.01) return; sharp = n; sprites = {}; },
    fresh: function () { sprites = {}; landKey = ''; }
  };
})();
