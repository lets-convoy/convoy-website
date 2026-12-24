// All the pictures. The mountain is seen from above at a slant: across is to scale, downhill is foreshortened,
// and height goes straight up the screen.
window.POWDER_DRAW = (function () {
  'use strict';
  var SIM = window.POWDER_SIM, SQUASH = 0.75, RIM_COLOR = '#7390A0';
  var SNOW = '#F1F5F6', SHADE = '#E3ECEF', TRACK = '#C6D5DC', NIGHT = '#22333F', PALE = '#FBF6EA';

  // Five friends. Told apart, even when tiny, by jacket, helmet and goggles.
  var LOOKS = [
    { name: 'Gray', jacket: '#9A9DA1', trim: '#7F8287', helmet: '#6F8290', frame: '#1B242B', lens: '#111B22', strap: PALE, pants: '#3C4650', warmer: '#22282E', glove: '#22282E', pole: '#111B22', grip: '#E0772F', ski: '#3C5361', mask: true },
    { name: 'Sage', jacket: '#8FA283', trim: '#748669', helmet: '#FBFAF4', frame: '#FBFAF4', lens: '#3FA98F', strap: '#FBFAF4', pants: '#4A5458', warmer: '#A9B89D', glove: '#3A4247', pole: '#FBFAF4', grip: '#3A4247', ski: '#748669', cords: true },
    { name: 'Burgundy', jacket: '#7C2E42', trim: '#621F31', helmet: '#3F454B', frame: '#FBFAF4', lens: '#C3CDD4', strap: '#FBFAF4', pants: '#AFC6D6', warmer: '#1B2126', glove: '#1B2126', stripe: '#E58FA8', pole: '#FBFAF4', grip: '#3F454B', ski: '#7C2E42' },
    { name: 'Red', jacket: '#C0392B', trim: '#1B242B', helmet: '#1B2126', frame: '#5B666E', lens: '#D5DEE3', strap: '#1B242B', pants: '#1B2126', warmer: '#1B2126', glove: '#1B2126', pole: '#1B2126', grip: '#E6C23A', ski: '#C0392B', panel: '#9A9DA1', vents: true, mustache: '#4A2F22' },
    { name: 'Navy', jacket: '#26345A', trim: '#3D4E7C', helmet: '#171D22', frame: '#171D22', lens: '#2E8BE0', strap: '#171D22', pants: '#6C7342', warmer: '#1B2126', glove: '#1B2126', pole: '#1B2126', grip: '#3A4247', ski: '#2E6FB0', plaid: true, beard: '#A4512A' }
  ];

  var ctx;
  // The canvas never draws finer than two pixels to one.
  function dpr() { return Math.min(2, window.devicePixelRatio || 1); }
  function use(c) { ctx = c; }
  function hash(n) { return Math.abs(Math.sin(n * 12.9898 + 4.1) * 43758.5453) % 1; }
  function shape(color, list) { ctx.fillStyle = color; ctx.beginPath(); for (var i = 0; i < list.length; i += 2) ctx.lineTo(list[i], list[i + 1]); ctx.closePath(); ctx.fill(); }
  function disc(color, x, y, r) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
  function oval(color, x, y, a, b, turn) { ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, a, b, turn || 0, 0, 7); ctx.fill(); }
  function line(color, width, list) {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath();
    ctx.moveTo(list[0], list[1]); for (var i = 2; i < list.length; i += 2) ctx.lineTo(list[i], list[i + 1]);
    ctx.stroke();
  }

  // The rule from Convoy: every solid thing gets one thin outline. It paints twice, first widened into one
  // silhouette, then as normal on top. On snow the outline is blue-gray.
  function outlined(paint, rim) {
    var c = ctx;
    var stroke = CanvasRenderingContext2D.prototype.stroke;
    function wide(extra) {
      var t = c.getTransform(), color = c.strokeStyle, width = c.lineWidth, join = c.lineJoin;
      c.strokeStyle = RIM_COLOR; c.lineJoin = 'round';
      c.lineWidth = (extra ? width : 0) + (rim || 1.6) * 2 * dpr() / Math.hypot(t.a, t.b);
      stroke.call(c);
      c.strokeStyle = color; c.lineWidth = width; c.lineJoin = join;
    }
    c.fill = function () { wide(false); };
    c.stroke = function () { wide(true); };
    try { paint(); } finally { delete c.fill; delete c.stroke; }
    paint();
  }

  // ---------- Skiers ----------

  // Drawn about 2 units tall, standing on (0, 0). p: heading (radians), flip, air, tuck, grab, down (seconds crashed), time
  function skierBody(L, p) {
    var front = Math.cos(p.heading) > -0.15, turn = Math.sin(p.heading), crouch = p.tuck ? 0.28 : p.grab ? 0.3 : 0;
    var hip = -0.62 + crouch * 0.6, neck = -1.3 + crouch, head = -1.55 + crouch;
    // Skis point where the skier is heading. Downhill is down the screen.
    [-0.2, 0.2].forEach(function (side) {
      var dx = Math.sin(p.heading), dy = Math.cos(p.heading) * SQUASH, ox = Math.cos(p.heading) * side, oy = -Math.sin(p.heading) * side * SQUASH;
      var lift = p.grab ? -0.22 : 0;
      line(L.ski, 0.13, [ox - dx * 0.75, oy - dy * 0.75 + lift, ox + dx * 0.85, oy + dy * 0.85 + lift]);
      line(L.ski, 0.09, [ox + dx * 0.85, oy + dy * 0.85 + lift, ox + dx * 1.02, oy + dy * 1.02 + lift - 0.09]);
    });
    line(L.pants, 0.2, [-0.19, -0.05 + (p.grab ? -0.2 : 0), -0.2 - crouch * 0.3, -0.34, -0.11, hip]);
    line(L.pants, 0.2, [0.19, -0.05 + (p.grab ? -0.2 : 0), 0.2 + crouch * 0.3, -0.34, 0.11, hip]);
    // Poles, then arms and body over them.
    var hand = p.tuck ? 0.24 : 0.52, hy = p.tuck ? -0.82 : p.air ? -1.15 : -0.78;
    [-1, 1].forEach(function (s) {
      var gx = s * hand, gy = hy, reach = p.grab && s === 1;
      if (reach) { gx = 0.42; gy = -0.2; }
      line(L.pole, 0.05, [gx, gy, gx + s * 0.28 - turn * 0.4, gy + (p.tuck ? 0.1 : 0.72) - (p.air ? 0.2 : 0)]);
      line(L.jacket === '#C0392B' ? L.trim : L.jacket, 0.17, [s * 0.24, neck + 0.12, s * (hand * 0.85), (neck + gy) / 2 + 0.12, gx, gy]);
      disc(L.glove, gx, gy, 0.1);
      if (L.stripe) line(L.stripe, 0.03, [gx - 0.06, gy, gx + 0.06, gy]);
      line(L.grip, 0.055, [gx, gy - 0.08, gx, gy - 0.16]);
    });
    shape(L.jacket, [-0.33, neck, 0.33, neck, 0.28, hip + 0.08, -0.28, hip + 0.08]);
    if (L.panel) { shape(L.trim, [-0.33, neck, 0.33, neck, 0.31, neck + 0.18, -0.31, neck + 0.18]); if (front) shape(L.panel, [-0.2, neck + 0.2, 0.2, neck + 0.2, 0.18, neck + 0.4, -0.18, neck + 0.4]); }
    if (L.plaid) { [-0.14, 0.14].forEach(function (x) { line(L.trim, 0.04, [x, neck + 0.05, x, hip + 0.04]); }); line(L.trim, 0.04, [-0.28, neck + 0.32, 0.28, neck + 0.32]); }
    if (front) {
      line(L.trim, 0.04, [0, neck + 0.08, 0, hip + 0.04]);
      if (L.name === 'Gray') { line(L.trim, 0.09, [-0.22, neck + 0.24, -0.08, neck + 0.24]); line(L.trim, 0.09, [0.08, neck + 0.24, 0.22, neck + 0.24]); }
      if (L.cords) { line(PALE, 0.03, [-0.07, neck + 0.04, -0.09, neck + 0.3]); line(PALE, 0.03, [0.07, neck + 0.04, 0.09, neck + 0.3]); }
    }
    // Head: warmer, face, helmet, goggles.
    oval(L.warmer, 0, head + 0.2, 0.2, 0.13);
    if (front) {
      var fx = turn * 0.06;
      disc('#E8B894', fx, head, 0.23);
      if (L.mask) shape(L.warmer, [fx - 0.22, head + 0.03, fx + 0.22, head + 0.03, fx + 0.14, head + 0.22, fx - 0.14, head + 0.22]);
      else oval(L.warmer, fx, head + 0.19, 0.19, 0.09);
      if (L.beard) shape(L.beard, [fx - 0.1, head + 0.12, fx + 0.1, head + 0.12, fx, head + 0.24]);
      if (L.mustache) line(L.mustache, 0.05, [fx - 0.09, head + 0.12, fx, head + 0.095, fx + 0.09, head + 0.12]);
    }
    ctx.fillStyle = L.helmet; ctx.beginPath();
    if (front) ctx.arc(0, head - 0.04, 0.27, Math.PI * 0.98, Math.PI * 2.02);
    else ctx.arc(0, head, 0.27, 0, 7);
    ctx.closePath(); ctx.fill();
    if (L.vents) { line('#5B666E', 0.035, [-0.1, head - 0.23, -0.07, head - 0.17]); line('#5B666E', 0.035, [0.1, head - 0.23, 0.07, head - 0.17]); }
    if (front) {
      line(L.strap, 0.1, [-0.27, head - 0.07, 0.27, head - 0.07]);
      var gx = turn * 0.07;
      shape(L.frame, [gx - 0.22, head - 0.14, gx + 0.22, head - 0.14, gx + 0.21, head + 0.03, gx + 0.05, head + 0.05, gx, head + 0.01, gx - 0.05, head + 0.05, gx - 0.21, head + 0.03]);
      shape(L.lens, [gx - 0.18, head - 0.11, gx + 0.18, head - 0.11, gx + 0.17, head, gx + 0.06, head + 0.015, gx, head - 0.03, gx - 0.06, head + 0.015, gx - 0.17, head]);
      line(PALE, 0.025, [gx - 0.13, head - 0.08, gx - 0.07, head - 0.08]);
    } else line(L.strap, 0.09, [-0.27, head, 0.27, head]);
  }

  // At (x, y) on the screen, with u pixels to a unit.
  function skier(look, x, y, u, p) {
    var L = LOOKS[look];
    ctx.save(); ctx.translate(x, y); ctx.scale(u, u);
    if (p.down > 0) {
      // Head over heels, skis flying.
      var k = Math.min(1, p.down), spin = p.down * 11;
      outlined(function () {
        line(L.ski, 0.13, [-1.1 * k, -0.1, -0.2 * k - 0.2, -0.7 * k]);
        line(L.ski, 0.13, [0.5, -0.9 * k, 1.3 * k, -0.2]);
        ctx.save(); ctx.translate(0, -0.45); ctx.rotate(spin);
        oval(L.jacket, 0, 0, 0.32, 0.45); line(L.pants, 0.2, [-0.1, 0.3, -0.45, 0.7]); line(L.pants, 0.2, [0.1, 0.3, 0.5, 0.55]);
        disc(L.helmet, 0, -0.6, 0.27); line(L.lens, 0.11, [-0.17, -0.58, 0.17, -0.58]);
        ctx.restore();
      });
    } else {
      // A flip turns the whole skier over their middle.
      if (p.flip) { ctx.translate(0, -0.8); ctx.rotate(p.flip); ctx.translate(0, 0.8); }
      outlined(function () { skierBody(L, p); });
    }
    ctx.restore();
  }

  // A face for the menus.
  function portrait(canvas, look) {
    var keep = ctx, c = canvas.getContext('2d');
    ctx = c; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, canvas.width, canvas.height);
    var u = canvas.height * 1.05;
    c.setTransform(u, 0, 0, u, canvas.width / 2, canvas.height * 2.05);
    outlined(function () { skierBody(LOOKS[look], { heading: 0, flip: 0 }); });
    ctx = keep;
  }

  // ---------- Things on the slope. Drawn around (0, 0) on the snow, one unit to a metre ----------

  function pine(x, y, k) {
    line('#5A3A26', 0.35 * k, [x, y, x, y - 0.6 * k]);
    shape('#2F5446', [x, y - 4.2 * k, x + 0.85 * k, y - 2.8 * k, x + 0.45 * k, y - 2.8 * k, x + 1.15 * k, y - 1.6 * k, x + 0.65 * k, y - 1.6 * k, x + 1.4 * k, y - 0.4 * k, x - 1.4 * k, y - 0.4 * k, x - 0.65 * k, y - 1.6 * k, x - 1.15 * k, y - 1.6 * k, x - 0.45 * k, y - 2.8 * k, x - 0.85 * k, y - 2.8 * k]);
    shape(PALE, [x, y - 4.2 * k, x + 0.5 * k, y - 3.35 * k, x + 0.1 * k, y - 3.5 * k, x - 0.2 * k, y - 3.2 * k, x - 0.5 * k, y - 3.35 * k]);
  }
  function rock(x, y, k) {
    shape('#3C5361', [x - 0.95 * k, y, x - 0.7 * k, y - 0.7 * k, x + 0.05 * k, y - 1 * k, x + 0.75 * k, y - 0.6 * k, x + 0.95 * k, y + 0.05 * k, x + 0.3 * k, y + 0.3 * k, x - 0.5 * k, y + 0.25 * k]);
    shape('#8FA3AB', [x - 0.6 * k, y - 0.55 * k, x + 0.05 * k, y - 0.9 * k, x + 0.55 * k, y - 0.55 * k, x, y - 0.35 * k]);
  }
  function flag(x, color) { line(NIGHT, 0.14, [x, 0, x, -2.2]); shape(color, [x, -2.2, x + 1, -1.85, x, -1.5]); }
  function snowcat(x, y) {
    // The Ochre truck, on tracks for the winter.
    oval('#111B22', x, y, 2.5, 0.55);
    shape('#E0A23A', [x - 2.2, y - 0.4, x + 2.3, y - 0.4, x + 2.3, y - 1.4, x - 2.2, y - 1.4]);
    shape('#22333F', [x - 0.4, y - 1.4, x + 1.7, y - 1.4, x + 1.3, y - 2.5, x - 0.1, y - 2.5]);
    shape('#F3E6CB', [x, y - 1.55, x + 0.55, y - 1.55, x + 0.55, y - 2.3, x + 0.15, y - 2.3]);
    shape('#F3E6CB', [x + 0.75, y - 1.55, x + 1.45, y - 1.55, x + 1.18, y - 2.3, x + 0.75, y - 2.3]);
    [-1.6, -0.5, 0.6, 1.7].forEach(function (w) { disc('#8FA3AB', x + w, y, 0.28); });
  }

  var ART = {
    grove: function () { pine(-1.6, 0, 1); pine(1.7, -0.3, 0.9); pine(0.1, 1.2, 1.1); },
    rocks: function () { rock(-1, 0, 1); rock(1, 0.38, 0.88); },
    kicker: function () {
      // A wedge of packed snow, rising downhill to a rust lip.
      shape('#C3D5DE', [-2, -2, -2, 0.6, -1.7, -2.2]);
      shape('#7390A0', [-2, 0, 2, -0, 1.9, 0.75, -1.9, 0.75]);
      shape('#DCE9EE', [-1.6, -2.3, 1.6, -2.3, 2, -0.55, -2, -0.55]);
      shape('#A9672F', [-2, -0.55, 2, -0.55, 2, 0, -2, 0]);
      line('#7390A0', 0.14, [-0.6, -1.95, 0, -1.55, 0.6, -1.95]); line('#7390A0', 0.14, [-0.6, -1.45, 0, -1.05, 0.6, -1.45]);
      [-2.15, 2.15].forEach(function (x) { line(NIGHT, 0.12, [x, 0, x, -1.3]); shape('#E0772F', [x, -1.3, x + (x < 0 ? -0.6 : 0.6), -1.05, x, -0.8]); });
    },
    rail: function () {
      var half = SIM.PIECES.rail.h / 2 * SQUASH;
      [-half + 0.4, 0, half - 0.4].forEach(function (y) { line('#3C5361', 0.22, [0, y, 0, y - 0.7]); });
      shape(NIGHT, [-0.22, -half - 0.75, 0.22, -half - 0.75, 0.22, half - 0.7, -0.22, half - 0.7]);
      line('#E0A23A', 0.16, [0, -half - 0.7, 0, half - 0.75]);
      // The ramp at the top is the way on.
      shape('#A9672F', [-0.55, -half - 0.1, 0.55, -half - 0.1, 0.22, -half - 0.75, -0.22, -half - 0.75]);
    },
    gate: function () { flag(-2.3, '#A3352A'); flag(2.3, '#3C5361'); },
    den: function () {
      shape('#3C5361', [-2.4, 0.3, -2.1, -1.5, -0.8, -2.5, 0.9, -2.3, 2.1, -1.3, 2.4, 0.3]);
      shape('#111B22', [-1.1, 0.3, -0.9, -0.9, 0, -1.4, 0.9, -0.9, 1.1, 0.3]);
      shape(PALE, [-1.6, -2, -0.8, -2.5, 0.9, -2.3, 1.5, -1.85, 0.3, -1.8, -0.6, -1.95]);
    },
    tree: function () { pine(0, 0, 1); },
    cat: function () { snowcat(0, 0); }
  };
  // Lies flat in the snow, so no outline.
  var FLAT = {
    ice: function (w, h) {
      var a = w / 2, b = h / 2 * SQUASH;
      shape('#BFDCE6', [-a * 0.7, -b, a * 0.6, -b * 0.95, a, -b * 0.5, a * 0.9, b * 0.6, a * 0.5, b, -a * 0.65, b * 0.92, -a, b * 0.4, -a * 0.95, -b * 0.6]);
      line('#FFFFFF', 0.18, [-a * 0.5, -b * 0.4, -a * 0.05, -b * 0.7]); line('#FFFFFF', 0.18, [-a * 0.2, b * 0.35, a * 0.5, -b * 0.15]); line('#FFFFFF', 0.18, [a * 0.15, b * 0.6, a * 0.6, b * 0.3]);
    },
    moguls: function (w, h) {
      var b = h / 2 * SQUASH;
      for (var row = 0, y = -b + 0.6; y < b; y += 1.5, row++) for (var x = -w / 2 + 1 + (row % 2) * 1.1; x < w / 2 - 0.5; x += 2.4) {
        oval('#C3D5DE', x, y + 0.25, 1, 0.5); oval('#FFFFFF', x, y, 0.85, 0.42);
      }
    }
  };
  // How far above and below its middle each picture reaches, for the sprites.
  var BOX = { grove: [3.5, 5.5, 2.5], rocks: [2.5, 1.8, 1.2], kicker: [3, 2.7, 1.2], rail: [1, 7, 5.8], gate: [3.8, 2.7, 0.5], den: [3, 3, 0.8], tree: [1.7, 4.7, 0.5], cat: [2.8, 3, 1] };

  // Many small outlined things are slow to draw, so each is drawn once to a spare canvas and reused.
  var sprites = {}, spriteK = 0;
  function sprite(kind, k) {
    var d = dpr(), K = k * d;
    if (K !== spriteK) { sprites = {}; spriteK = K; }
    if (sprites[kind]) return sprites[kind];
    var b = BOX[kind], c = document.createElement('canvas'), keep = ctx;
    c.width = Math.ceil((b[0] * 2) * K) + 12; c.height = Math.ceil((b[1] + b[2]) * K) + 12;
    ctx = c.getContext('2d'); ctx.setTransform(K, 0, 0, K, c.width / 2, b[1] * K + 6);
    outlined(function () { ART[kind](); });
    ctx = keep;
    return sprites[kind] = { c: c, x: c.width / 2 / d, y: (b[1] * K + 6) / d, w: c.width / d, h: c.height / d };
  }

  // v: { w, h, k (pixels to a metre), camX, camY (metres), top (pixels down to camY) }
  function sx(v, x) { return v.w / 2 + (x - v.camX) * v.k; }
  function sy(v, y) { return v.top + (y - v.camY) * v.k * SQUASH; }
  function put(v, kind, x, y, alpha) {
    var s = sprite(kind, v.k);
    if (alpha !== undefined) ctx.globalAlpha = alpha;
    ctx.drawImage(s.c, sx(v, x) - s.x, sy(v, y) - s.y, s.w, s.h);
    ctx.globalAlpha = 1;
  }

  // Sky and three ranges along the top, as on the logo.
  function skyline(w, h) {
    ctx.fillStyle = '#F3E6CB'; ctx.fillRect(0, 0, w, h);
    disc(PALE, w * 0.82, h * 0.4, h * 0.14);
    [['#8FA3AB', 0.85, 0], ['#3C5361', 0.6, 130], ['#22333F', 0.32, 40]].forEach(function (r) {
      var shapeY = [0.2, 1, 0.55, 0.8, 0.15, 0.65, 0.35], unit = Math.max(120, h * 2.2);
      ctx.fillStyle = r[0]; ctx.beginPath(); ctx.moveTo(-10, h + 2);
      for (var i = 0, x = -r[2]; x < w + unit; i++, x += unit / 2.2) ctx.lineTo(x, h - shapeY[i % 7] * h * r[1]);
      ctx.lineTo(w + unit, h + 2); ctx.closePath(); ctx.fill();
    });
    shape(SNOW, [0, h, w * 0.3, h - 5, w * 0.6, h + 1, w, h - 6, w, h + 8, 0, h + 8]);
  }

  // The snow, the edges, everything off to the sides, and the course itself.
  function ground(v, course) {
    var k = v.k, from = v.camY - v.top / (k * SQUASH) - 8, to = from + v.h / (k * SQUASH) + 24, i, y;
    ctx.fillStyle = SNOW; ctx.fillRect(0, 0, v.w, v.h);
    // Gentle bands of shade, so speed shows.
    ctx.fillStyle = SHADE;
    for (i = Math.floor(from / 24); i * 24 < to; i++) {
      var y0 = i * 24;
      ctx.beginPath(); ctx.moveTo(0, sy(v, y0)); ctx.quadraticCurveTo(v.w * hash(i), sy(v, y0 + 5), v.w, sy(v, y0 + 2)); ctx.lineTo(v.w, sy(v, y0 + 6)); ctx.quadraticCurveTo(v.w * hash(i), sy(v, y0 + 10), 0, sy(v, y0 + 4)); ctx.fill();
    }
    course.pieces.forEach(function (p) {
      if (!FLAT[p.kind] || p.y + 10 < from || p.y - 10 > to) return;
      ctx.save(); ctx.translate(sx(v, p.x), sy(v, p.y)); ctx.scale(k, k); FLAT[p.kind](SIM.PIECES[p.kind].w, SIM.PIECES[p.kind].h); ctx.restore();
    });
    // Start and finish lines.
    [[0, '#22333F'], [SIM.LENGTH, '#A9672F']].forEach(function (l) {
      if (l[0] < from || l[0] > to) return;
      for (var n = 0; n < 30; n++) { ctx.fillStyle = n % 2 ? l[1] : '#E0A23A'; ctx.fillRect(sx(v, -15 + n), sy(v, l[0]), k + 1, Math.max(3, k * 0.5)); }
    });
  }
  // Everything standing up, from the top of the screen down, so near things cover far ones. extra: [{ y, draw }]
  function standing(v, course, extra) {
    var k = v.k, from = v.camY - v.top / (k * SQUASH) - 8, to = from + v.h / (k * SQUASH) + 24, list = [], i, y;
    course.pieces.forEach(function (p) {
      if (FLAT[p.kind] || p.y < from - 8 || p.y > to + 8) return;
      list.push({ y: p.kind === 'kicker' ? p.y - 2 : p.kind === 'rail' ? p.y - 6 : p.y, draw: function () { put(v, p.kind, p.x, p.y, p.alpha); } });
    });
    // The woods either side, and the poles that mark the edge.
    var reach = v.w / 2 / k + Math.abs(v.camX) + 3;
    for (i = Math.floor(from / 3); i * 3 < to; i++) [-1, 1].forEach(function (side, j) {
      for (var n = 0; n < 4; n++) {
        var h = hash(i * 7 + n * 131 + j * 977), x = side * (17 + n * 4.5 + h * 3.5);
        if (Math.abs(x) < reach + 2 && h > 0.25) list.push({ y: i * 3 + h * 3, x: x, tree: true });
      }
      if (i % 4 === 0) list.push({ y: i * 3, pole: side * 15.6 });
    });
    [[-9, SIM.LENGTH + 9], [10, -6]].forEach(function (c) { if (c[1] > from && c[1] < to) list.push({ y: c[1], draw: function () { put(v, 'cat', c[0], c[1]); } }); });
    list = list.concat(extra || []).sort(function (a, b) { return a.y - b.y; });
    list.forEach(function (o) {
      if (o.draw) o.draw();
      else if (o.tree) put(v, 'tree', o.x, o.y);
      else { var x = sx(v, o.pole), yy = sy(v, o.y); ctx.fillStyle = '#E0772F'; ctx.fillRect(x - k * 0.08, yy - k * 1.3, k * 0.16, k * 1.3); }
    });
  }

  // A shaggy brown bear, galloping downhill towards us.
  function bear(v, b, time) {
    var u = v.k * 1.25, gallop = Math.sin(time * 14), eating = b.state === 'eat';
    ctx.save(); ctx.translate(sx(v, b.x), sy(v, b.y)); ctx.scale(u, u);
    oval('rgba(17,27,34,.18)', 0, 0.1, 1.2, 0.5);
    ctx.translate(0, eating ? 0 : -Math.abs(gallop) * 0.25);
    outlined(function () {
      var coat = '#7A4A2B', dark = '#5A3320';
      [[-0.85, -0.35, 1], [0.85, -0.35, -1], [-0.6, -1.1, -1], [0.6, -1.1, 1]].forEach(function (l) { line(dark, 0.45, [l[0] * 0.7, l[1] - 0.4, l[0], l[1] + (eating ? 0.35 : gallop * l[2] * 0.3 + 0.2)]); });
      oval(coat, 0, -1.25, 1.1, 0.95);
      disc(coat, 0, -0.95, 0.68);
      disc(coat, -0.52, -1.48, 0.26); disc(coat, 0.52, -1.48, 0.26);
      disc(dark, -0.52, -1.48, 0.12); disc(dark, 0.52, -1.48, 0.12);
      oval('#C98529', 0, -0.66, 0.36, 0.3);
      oval('#111B22', 0, -0.8, 0.15, 0.1);
      disc('#111B22', -0.27, -1.12, 0.09); disc('#111B22', 0.27, -1.12, 0.09);
      line('#111B22', 0.06, [-0.42, -1.33, -0.16, -1.24]); line('#111B22', 0.06, [0.42, -1.33, 0.16, -1.24]);
      line('#111B22', 0.05, [-0.14, -0.55, 0, -0.5 + (b.lunge > 0 ? 0.12 : 0), 0.14, -0.55]);
    });
    ctx.restore();
  }

  return { BOX: BOX, use: use, dpr: dpr, LOOKS: LOOKS, skier: skier, portrait: portrait, ground: ground, standing: standing, bear: bear, skyline: skyline, put: put, sx: sx, sy: sy, SQUASH: SQUASH, outlined: outlined, disc: disc, oval: oval, line: line, shape: shape };
})();
