// Everything on the canvas. The desert is drawn as the headlights would show it, then the night goes over the top
// with holes cut in it where light falls. Lamps, flares and glows go on last.
window.LIGHT_DRAW = (function () {
  'use strict';
  var SIM = window.LIGHT_SIM, TAU = Math.PI * 2, CELL = SIM.CELL;
  // ground, mark and sand are in the light. night, dim and drift are the same three in the dark.
  var LOOKS = {
    lake: { ground: '#C6A273', mark: '#B18A59', sand: '#DCC08F', rut: '#8A6538', night: '#16222B', dim: '#1C2A34', drift: '#1B2831', stone: ['#8FA3AB', '#3C5361'], dust: '#EBDDBB' },
    boulders: { ground: '#B06A3F', mark: '#9C5931', sand: '#CB8B55', rut: '#6F3820', night: '#171F28', dim: '#1F2932', drift: '#1D272F', stone: ['#D58E62', '#7E3B27'], dust: '#E0A070' },
    dunes: { ground: '#C98529', mark: '#B57420', sand: '#E3AE52', rut: '#87551A', night: '#17212A', dim: '#1E2B35', drift: '#1E2932', stone: ['#8FA3AB', '#3C5361'], dust: '#F0CF92' },
    flats: { ground: '#AB7B48', mark: '#966737', sand: '#C89A5E', rut: '#6B4522', night: '#152129', dim: '#1C2A32', drift: '#1B2830', stone: ['#A98A63', '#4A3828'], dust: '#EBDDBB' }
  };
  var PALE = '#FBF6EA', AMBER = '#F0A22E', RED = '#E5533A';
  var ctx, look = LOOKS.lake, time = 0, w = 0, h = 0, dpr = 1, k = 1, cx = 0, cy = 0, safe = { top: 0, bottom: 0, left: 0, right: 0 };
  var night = document.createElement('canvas'), nx = night.getContext('2d'), beam = document.createElement('canvas'), bx = beam.getContext('2d');
  var fine = 1, rocks = {}, glows = {};

  function hash(n) { return Math.abs(Math.sin(n * 12.9898 + 4.1) * 43758.5453) % 1; }
  function shade(hex, m) {
    var n = parseInt(hex.slice(1), 16), f = function (v) { return Math.max(0, Math.min(255, Math.round(m < 1 ? v * m : v + (255 - v) * (m - 1)))); };
    return 'rgb(' + f(n >> 16) + ',' + f(n >> 8 & 255) + ',' + f(n & 255) + ')';
  }
  function shape(color, l) { ctx.fillStyle = color; ctx.beginPath(); for (var i = 0; i < l.length; i += 2) ctx.lineTo(l[i], l[i + 1]); ctx.closePath(); ctx.fill(); }
  function disc(color, x, y, r) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
  function lines(color, width, list) {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath();
    list.forEach(function (l) { for (var i = 0; i < l.length; i += 2) if (i) ctx.lineTo(l[i], l[i + 1]); else ctx.moveTo(l[0], l[1]); });
    ctx.stroke();
  }
  function box(color, x0, x1, half) { shape(color, [x0, -half, x1, -half, x1, half, x0, half]); }

  // The rule from Convoy: every solid thing gets one thin pale outline, and the ground stays flat. The outline is part of
  // the lit desert, under the night, so nothing shows one until light reaches it, and only on the side that is lit.
  var RIM = 1.7;
  function outlined(paint) {
    var full = ctx.getTransform(), unit = Math.hypot(full.a, full.b), stroke = ctx.stroke;
    function wide(extra) {
      var t = ctx.getTransform(), color = ctx.strokeStyle, width = ctx.lineWidth, join = ctx.lineJoin;
      ctx.strokeStyle = PALE; ctx.lineJoin = 'round'; ctx.lineWidth = (extra ? width : 0) + RIM * 2 * unit / Math.hypot(t.a, t.b);
      stroke.call(ctx);
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = join;
    }
    ctx.fill = function () { wide(); }; ctx.stroke = function () { wide(true); };
    try { paint(); } finally { delete ctx.fill; delete ctx.stroke; }
    paint();
  }

  // ---------- Things ----------

  function boulder(r, n) {
    var pts = [], in1 = [], sides = 7 + n % 3;
    for (var i = 0; i < sides; i++) {
      var a = i / sides * TAU + n, d = r * (0.86 + hash(n * 9 + i) * 0.2);
      pts.push(Math.cos(a) * d, Math.sin(a) * d); in1.push(Math.cos(a) * d * 0.62 - r * 0.1, Math.sin(a) * d * 0.58 - r * 0.2);
    }
    shape(look.stone[1], pts); shape(look.stone[0], in1);
    shape(shade(look.stone[0], 0.8), [in1[0], in1[1], in1[2], in1[3], pts[2], pts[3], pts[0], pts[1]]);
  }
  // There can be dozens of rocks on screen, so each shape is drawn once and reused.
  function rock(o) {
    var size = Math.round(o.r / 4) * 4, key = look.night + size + ',' + o.look, c = rocks[key], real = size + 5;
    if (!c) {
      c = rocks[key] = document.createElement('canvas'); c.width = c.height = Math.ceil(real * 2 * k * dpr);
      var was = ctx; ctx = c.getContext('2d'); ctx.setTransform(k * dpr, 0, 0, k * dpr, c.width / 2, c.height / 2);
      outlined(function () { boulder(size, o.look); }); ctx = was;
    }
    ctx.drawImage(c, o.x - real, o.y - real, real * 2, real * 2);
  }
  function cactus(o, flat) {
    ctx.save(); ctx.translate(o.x, o.y);
    outlined(function () {
      var r = o.r;
      if (flat) { lines('#2F5446', 6, [[-r, 3, r * 1.2, -2], [-2, 1, 5, 9]]); return; }
      lines('#2F5446', 8, [[0, 4, 0, -r * 2.4]]);
      lines('#2F5446', 5.5, [[0, -r * 0.7, -r, -r * 0.9, -r, -r * 1.7]].concat(o.look ? [[0, -r * 0.9, r, -r * 1.1, r, -r * 2]] : []));
      lines('#4C6B45', 1.6, [[1, 2, 1, -r * 2.3]]);
    });
    ctx.restore();
  }

  // Trucks from above. Each roof is drawn a little up the screen from its body, which gives it some height.
  // x runs from the back bumper to the front, and half is half its width.
  var BODY = {
    mine: { paint: '#A9672F', x: [-22, 23], half: 11, cab: [-19, 7, 9.5], roof: [-17, 2, 8.2], rise: 8, spare: true, rack: true },
    jeep: { paint: '#8FA3AB', x: [-21, 22], half: 11, cab: [-18, 7, 9.5], roof: [-16, 2, 8.2], rise: 8, spare: true },
    wagon: { paint: '#3C5361', x: [-25, 24], half: 11, cab: [-23, 9, 9.8], roof: [-21, 4, 8.6], rise: 8 },
    pickup: { paint: '#22333F', x: [-25, 24], half: 11, cab: [-3, 11, 9.8], roof: [-1, 6, 8.6], rise: 8, bed: '#E0A23A' },
    van: { paint: '#A3352A', x: [-25, 24], half: 11.5, cab: [-24, 19, 10.5], roof: [-23, 13, 9.6], rise: 13, top: '#F3E6CB' },
    rig: { paint: '#7E3B27', x: [-29, 26], half: 12, cab: [8, 21, 11], roof: [9, 17, 10], rise: 13, cargo: true }
  };
  function vehicle(kind, o, opt) {
    var B = BODY[kind], sin = Math.sin(o.angle), cos = Math.cos(o.angle);
    if (opt && opt.paint) B = Object.assign({}, B, { paint: opt.paint });
    function lift(n, draw) { ctx.save(); ctx.translate(-n * sin, -n * cos); draw(); ctx.restore(); }
    ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.angle);
    if (opt && opt.shake) ctx.translate(0, Math.sin(time * 31) * opt.shake);
    outlined(function () {
      var x0 = B.x[0], x1 = B.x[1], q = B.half;
      [x0 + 8, x1 - 9].forEach(function (x, front) { [-1, 1].forEach(function (s) {
        ctx.save(); ctx.translate(x, s * (q - 0.5)); if (front && opt && opt.steer) ctx.rotate(opt.steer * 0.5);
        shape('#111B22', [-5.5, -2.8, 5.5, -2.8, 5.5, 2.8, -5.5, 2.8]); ctx.restore();
      }); });
      box('#22333F', x0 - 1.5, x1 + 1.5, q * 0.8);
      lift(3, function () {
        shape(B.paint, [x0, -q + 1, x1 - 3, -q + 1, x1, -q + 3, x1, q - 3, x1 - 3, q - 1, x0, q - 1]);
        shape(shade(B.paint, 1.16), [B.cab[1], -q + 3.5, x1 - 3, -q + 4.5, x1 - 3, q - 4.5, B.cab[1], q - 3.5]);
        if (B.spare) box('#111B22', x0 - 4, x0, 6);
        if (B.bed) box(shade(B.paint, 0.7), x0 + 2, B.cab[0] - 1, q - 3);
      });
      if (B.bed) { for (var i = 3; i <= 9; i += 3) lift(i, function () { box(shade(B.bed, i < 9 ? 0.75 : 1), x0 + 3, B.cab[0] - 2, q - 3.4); }); }
      if (B.cargo) { for (i = 3; i <= 17; i += 3.5) lift(i, function () { box(i < 16 ? '#66737C' : '#8FA3AB', x0, 5, q); }); lift(17, function () { box('#B9C3C8', x0 + 3, 2, q - 3); }); }
      // Glass shows between the body and the roof.
      for (i = 3; i < B.rise; i += 2.5) { var g = (i - 3) / (B.rise - 3); lift(i, function () { box(B.top ? B.paint : '#F3E6CB', B.cab[0] + (B.roof[0] - B.cab[0]) * g, B.cab[1] + (B.roof[1] - B.cab[1]) * g, B.cab[2] + (B.roof[2] - B.cab[2]) * g); }); }
      if (B.top) lift(B.rise - 2, function () { box('#22333F', B.roof[1], B.cab[1] - 3, B.roof[2] - 1); });
      lift(B.rise, function () {
        box(B.top || shade(B.paint, 1.05), B.roof[0], B.roof[1], B.roof[2]);
        if (B.rack) { lines('#22333F', 1.6, [[-14, -6, -1, -6], [-14, 6, -1, 6], [-14, -6, -14, 6], [-7.5, -6, -7.5, 6], [-1, -6, -1, 6]]); }
        else if (B.top) box('#A3352A', -18, -6, 4);
      });
      [-1, 1].forEach(function (s) { shape(opt && opt.dead ? '#66737C' : PALE, [x1 - 1, s * 7 - 2.2, x1 + 2, s * 7 - 2.2, x1 + 2, s * 7 + 2.2, x1 - 1, s * 7 + 2.2]); });
    });
    ctx.restore();
  }
  // The driver, waving beside their truck.
  function driver(t) {
    var side = t.id % 2 ? 1 : -1, x = t.x - Math.sin(t.angle) * 27 * side, y = t.y + Math.cos(t.angle) * 27 * side, wave = Math.sin(time * 7 + t.id) * 4;
    ctx.save(); ctx.translate(x, y);
    outlined(function () { lines(['#A3352A', '#3C5361', '#E0A23A'][t.id % 3], 6, [[0, 0, 0, -6]]); lines('#F3E6CB', 2.4, [[1, -6, 6, -12 + wave * 0.5]]); disc('#EDBE68', 0, -11, 3.4); lines('#22333F', 2.4, [[-4.5, -12.5, 4.5, -12.5]]); });
    ctx.restore();
  }
  function can(o) {
    ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(Math.sin(o.turn) * 0.3);
    outlined(function () { shape('#A3352A', [-8, 8, -8, -7, -3, -11, 8, -11, 8, 8]); lines('#7E2A22', 2, [[-4, -3, 4, 4], [4, -3, -4, 4]]); lines('#22333F', 2.6, [[0, -13, 6, -13]]); box(PALE, -8, 8, 0.01); });
    shape(PALE, [-8, -6.5, 8, -6.5, 8, -4.5, -8, -4.5]);
    ctx.restore();
  }
  function station(o) {
    ctx.save(); ctx.translate(o.x, o.y);
    outlined(function () {
      shape('#3C5361', [-74, 28, -74, -40, 74, -40, 74, 28]); shape('#A9672F', [-78, -4, -78, -46, 78, -46, 78, -4]); shape('#C98529', [-78, -4, -78, -12, 78, -12, 78, -4]);
      shape('#F3E6CB', [-60, 20, -60, 4, -18, 4, -18, 20]); shape('#22333F', [-6, 28, -6, 2, 14, 2, 14, 28]); shape('#F3E6CB', [26, 20, 26, 4, 62, 4, 62, 20]);
    });
    [-34, 34].forEach(function (x) { outlined(function () { shape('#A3352A', [x - 8, 56, x - 8, 36, x + 8, 36, x + 8, 56]); shape(PALE, [x - 5, 45, x - 5, 39, x + 5, 39, x + 5, 45]); }); });
    ctx.fillStyle = '#22333F'; ctx.font = '800 22px Rokkitt, Rockwell, serif'; ctx.textAlign = 'center'; ctx.fillText('GAS', 0, -19);
    ctx.restore();
  }
  function mast(o) {
    ctx.save(); ctx.translate(o.x, o.y);
    outlined(function () {
      shape('#3C5361', [-17, 10, 17, 10, 13, -4, -13, -4]);
      lines('#8FA3AB', 2.6, [[-12, 0, 0, -150, 12, 0], [-10, -26, 8, -50, -6, -76, 4, -100], [10, -26, -8, -50, 6, -76, -4, -100]]);
      shape('#A9672F', [22, 10, 22, -8, 42, -8, 42, 10]);
    });
    ctx.restore();
  }
  function tent(o, color) {
    ctx.save(); ctx.translate(o.x, o.y);
    outlined(function () { shape(color, [-24, 14, 0, -22, 24, 14]); shape(shade(color, 0.72), [0, -22, 24, 14, 11, 14]); shape('#22333F', [-7, 14, 0, -5, 6, 14]); });
    ctx.restore();
  }
  function fire() {
    outlined(function () { for (var i = 0; i < 8; i++) disc('#66737C', Math.cos(i / 8 * TAU) * 15, Math.sin(i / 8 * TAU) * 13, 4.6); lines('#7E4A26', 5, [[-9, 4, 9, -3], [-9, -3, 9, 4]]); });
  }

  // ---------- The ground ----------

  // Ripples and pebbles, the same in the light and in the dark, so you can feel your speed either way.
  function marks(c, color, x0, y0, x1, y1) {
    var S = 90; c.strokeStyle = color; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath();
    for (var i = Math.floor(x0 / S); i <= x1 / S; i++) for (var j = Math.floor(y0 / S); j <= y1 / S; j++) {
      var n = i * 57 + j * 131, x = (i + hash(n)) * S, y = (j + hash(n + 0.5)) * S, l = 9 + hash(n + 0.3) * 24;
      c.moveTo(x, y); c.quadraticCurveTo(x + l / 2, y - 5, x + l, y);
    }
    c.stroke();
  }
  function sand(c, color, s, x0, y0, x1, y1) {
    c.fillStyle = color;
    s.around(x0 - 280, y0 - 280, x1 + 280, y1 + 280, function (cell) { cell.sand.forEach(function (o) { c.beginPath(); c.ellipse(o.x, o.y, o.a, o.b, o.turn, 0, 7); c.fill(); }); });
  }
  function treads(line, x0, y0, x1, y1) {
    if (line.right < x0 || line.left > x1 || line.bottom < y0 || line.top > y1) return;
    var p = line.points;
    [-9.5, 9.5].forEach(function (off) {
      ctx.beginPath(); var down = false;
      for (var i = 0; i < p.length; i++) {
        var q = p[i];
        if (!q.on || q.x < x0 - 60 || q.x > x1 + 60 || q.y < y0 - 60 || q.y > y1 + 60) { down = false; continue; }
        var a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], d = Math.hypot(b.x - a.x, b.y - a.y) || 1, x = q.x - (b.y - a.y) / d * off, y = q.y + (b.x - a.x) / d * off;
        if (down) ctx.lineTo(x, y); else ctx.moveTo(x, y); down = true;
      }
      ctx.stroke();
    });
  }

  // ---------- Light ----------

  // A soft glow, drawn once for each color.
  function glow(color, x, y, r, alpha) {
    if (alpha <= 0.01) return;
    var g = glows[color];
    if (!g) {
      g = glows[color] = document.createElement('canvas'); g.width = g.height = 256;
      var c = g.getContext('2d'), fall = c.createRadialGradient(128, 128, 0, 128, 128, 128), n = parseInt(color.slice(1), 16), rgb = (n >> 16) + ',' + (n >> 8 & 255) + ',' + (n & 255);
      [[0, 0.85], [0.2, 0.5], [0.5, 0.2], [0.8, 0.05], [1, 0]].forEach(function (s) { fall.addColorStop(s[0], 'rgba(' + rgb + ',' + s[1] + ')'); });
      c.fillStyle = fall; c.fillRect(0, 0, 256, 256);
    }
    ctx.globalAlpha = Math.min(1, alpha); ctx.drawImage(g, x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1;
  }
  function pool(c, x, y, steps) { steps.forEach(function (s) { c.globalAlpha = s[1]; c.beginPath(); c.arc(x, y, s[0], 0, 7); c.fill(); }); c.globalAlpha = 1; }

  function soft(c, x, y, r, a) { var f = c.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, 'rgba(0,0,0,' + a + ')'); f.addColorStop(0.35, 'rgba(0,0,0,' + a * 0.8 + ')'); f.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = f; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.fillStyle = '#000'; }

  // One lamp's beam: a rounded lobe with a shadow cut out behind everything solid.
  function lamp(x, y, angle, reach, spread, power, solids) {
    var c = bx;
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, beam.width, beam.height);
    c.setTransform(k * fine, 0, 0, k * fine, (w / 2 - cx * k) * fine, (h / 2 - cy * k) * fine);
    c.fillStyle = '#000';
    // A hard edge all the way out, a brighter step inside it, and fading with distance.
    [[1, 1, [[0, 0.62], [0.45, 0.5], [0.8, 0.36], [1, 0.27]]], [0.7, 0.8, [[0, 0.6], [0.6, 0.42], [1, 0.26]]]].forEach(function (s) {
      var far = reach * s[0], fall = c.createRadialGradient(x, y, 0, x, y, far);
      s[2].forEach(function (t) { fall.addColorStop(t[0], 'rgba(0,0,0,' + t[1] * power + ')'); });
      c.fillStyle = fall; c.beginPath(); c.moveTo(x, y);
      for (var i = -16; i <= 16; i++) { var t = i / 16, a = angle + t * spread * s[1], r = far * Math.pow(Math.cos(t * Math.PI / 2), 0.36); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
      c.closePath(); c.fill();
    });
    c.fillStyle = '#000';
    c.globalAlpha = 1; c.globalCompositeOperation = 'destination-out'; c.beginPath();
    for (var n = 0; n < solids.length; n++) {
      var o = solids[n], dx = o.x - x, dy = o.y - y, d = Math.hypot(dx, dy);
      if (d > reach + o.r || d < o.r + 2 || dx * Math.cos(angle) + dy * Math.sin(angle) < -o.r) continue;
      var way = Math.atan2(dy, dx), half = Math.asin(o.r * 0.94 / d), from = d + o.r * o.back, to = reach * 1.15;
      if (from >= to) continue;
      c.moveTo(x + Math.cos(way - half) * from, y + Math.sin(way - half) * from); c.lineTo(x + Math.cos(way - half) * to, y + Math.sin(way - half) * to);
      c.lineTo(x + Math.cos(way + half) * to, y + Math.sin(way + half) * to); c.lineTo(x + Math.cos(way + half) * from, y + Math.sin(way + half) * from); c.closePath();
    }
    c.fill('nonzero');
    nx.setTransform(1, 0, 0, 1, 0, 0); nx.drawImage(beam, 0, 0);
    nx.setTransform(k * fine, 0, 0, k * fine, (w / 2 - cx * k) * fine, (h / 2 - cy * k) * fine);
  }

  // Where to show something that may be off the screen: itself, or the nearest point on the edge.
  function edge(x, y) {
    var sx = w / 2 + (x - cx) * k, sy = h / 2 + (y - cy) * k, m = 10, l = safe.left + m, r = w - safe.right - m, t = safe.top + m, b = h - safe.bottom - m;
    var on = sx > l && sx < r && sy > t && sy < b;
    if (!on) { var ox = w / 2, oy = h / 2, dx = sx - ox, dy = sy - oy, f = Math.min(dx ? ((dx > 0 ? r : l) - ox) / dx : 1e9, dy ? ((dy > 0 ? b : t) - oy) / dy : 1e9, 1); sx = ox + dx * f; sy = oy + dy * f; }
    return { x: sx, y: sy, on: on };
  }
  function blinking(t) { return (time * 1.25 + t.blink) % 1 < 0.5; }

  // view: { camera, dawn: 0 to 1, bright: 0 to 1, puffs, trail, pops, stick }
  function frame(s, view) {
    var m = s.me, reach = s.reach(), day = view.dawn, x0, y0, x1, y1;
    look = LOOKS[s.place.id]; cx = view.camera.x; cy = view.camera.y; time = view.time;
    x0 = cx - w / 2 / k; x1 = cx + w / 2 / k; y0 = cy - h / 2 / k; y1 = cy + h / 2 / k;
    function seen(o, room) { return o.x > x0 - room && o.x < x1 + room && o.y > y0 - room && o.y < y1 + room; }

    // The desert in full light.
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = 1; ctx.fillStyle = look.ground; ctx.fillRect(0, 0, w, h);
    ctx.setTransform(k * dpr, 0, 0, k * dpr, (w / 2 - cx * k) * dpr, (h / 2 - cy * k) * dpr);
    sand(ctx, look.sand, s, x0, y0, x1, y1);
    marks(ctx, look.mark, x0, y0, x1, y1);
    ctx.lineCap = 'butt'; ctx.lineJoin = 'round'; ctx.lineWidth = 6; ctx.strokeStyle = look.rut; ctx.setLineDash([6, 3.5]);
    s.tracks.forEach(function (l) { ctx.globalAlpha = l.old ? 0.42 : 0.85; treads(l, x0, y0, x1, y1); });
    ctx.globalAlpha = 0.32; ctx.lineWidth = 4.5; treads({ points: view.trail, left: -1e9, right: 1e9, top: -1e9, bottom: 1e9 }, x0, y0, x1, y1);
    ctx.setLineDash([]); ctx.globalAlpha = 1;
    view.puffs.forEach(function (p) { ctx.globalAlpha = 0.5 * (1 - p.age); disc(p.color || look.dust, p.x, p.y, p.r * (1 + 1.7 * p.age)); });
    ctx.globalAlpha = 1;

    var items = [], solids = [];
    s.around(x0 - 80, y0 - 80, x1 + 80, y1 + 120, function (c) { c.things.forEach(function (o) {
      if (!seen(o, 80)) return;
      if (o.kind === 'rock') { items.push({ y: o.y, draw: function () { rock(o); } }); solids.push({ x: o.x, y: o.y, r: o.r, back: 0.35 }); }
      else { var flat = s.broken[o.id]; items.push({ y: flat ? -1e9 : o.y, draw: function () { cactus(o, flat); } }); if (!flat) solids.push({ x: o.x, y: o.y, r: o.r * 0.6, back: 1 }); }
    }); });
    s.cans.forEach(function (o) { if (!o.taken && seen(o, 30)) items.push({ y: o.y, draw: function () { can(o); } }); });
    s.spots.forEach(function (o) {
      if (!seen(o, 170)) return;
      items.push({ y: o.y, draw: function () { (o.kind === 'mast' ? mast : station)(o); } });
      if (o.kind === 'mast') solids.push({ x: o.x, y: o.y, r: 13, back: 1 }); else [-46, 0, 46].forEach(function (d) { solids.push({ x: o.x + d, y: o.y - 6, r: 30, back: 1.6 }); });
    });
    if (Math.hypot(cx, cy) < 500 + (x1 - x0)) { items.push({ y: 0, draw: fire }); s.tents.forEach(function (o, i) { items.push({ y: o.y, draw: function () { tent(o, i ? '#3C5361' : '#A9672F'); } }); }); }
    s.trucks.forEach(function (t) {
      if (!seen(t, 60)) return;
      if (t.state === 'stuck') { items.push({ y: t.y, draw: function () { vehicle(t.kind, t, { dead: true }); } }); items.push({ y: t.y + Math.cos(t.angle) * 27 * (t.id % 2 ? 1 : -1), draw: function () { driver(t); } }); }
      else items.push({ y: t.y, draw: function () { vehicle(t.kind, t, { dead: t.state !== 'home' }); } });
      if (t.state !== 'home') [13, -13].forEach(function (d) { solids.push({ x: t.x + Math.cos(t.angle) * d, y: t.y + Math.sin(t.angle) * d, r: 11, back: 2.4 }); });
    });
    items.push({ y: m.y, draw: function () { vehicle('mine', m, { paint: view.paint, steer: m.steer, shake: s.state === 'driving' ? 0.25 : 0 }); } });
    function rope(first, towed) {
      var ahead = first;
      towed.forEach(function (t) {
        var a = ahead, N = SIM.NOSE; ahead = t;
        items.push({ y: Math.max(a.y, t.y) - 0.1, draw: function () { outlined(function () { lines('#22333F', 2.4, [[a.x - Math.cos(a.angle) * N, a.y - Math.sin(a.angle) * N - 2, t.x + Math.cos(t.angle) * N, t.y + Math.sin(t.angle) * N - 2]]); }); } });
      });
    }
    rope(m, s.towed);
    // The rest of the crew.
    var friends = view.friends || [], ahead;
    friends.forEach(function (f) {
      var o = f.me;
      if (!seen(o, 60)) return;
      items.push({ y: o.y, draw: function () { vehicle('mine', o, { paint: f.color, steer: o.steer, dead: f.dry }); } });
      [12, -12].forEach(function (d) { solids.push({ x: o.x + Math.cos(o.angle) * d, y: o.y + Math.sin(o.angle) * d, r: 11, back: 2.4 }); });
    });
    friends.forEach(function (f) { rope(f.me, f.towed); });
    items.sort(function (a, b) { return a.y - b.y; }).forEach(function (i) { i.draw(); });

    // The night, with holes cut in it.
    if (day < 1) {
      nx.setTransform(1, 0, 0, 1, 0, 0); nx.globalCompositeOperation = 'source-over'; nx.globalAlpha = 1; nx.fillStyle = look.night; nx.fillRect(0, 0, night.width, night.height);
      nx.setTransform(k * fine, 0, 0, k * fine, (w / 2 - cx * k) * fine, (h / 2 - cy * k) * fine);
      sand(nx, look.drift, s, x0, y0, x1, y1);
      marks(nx, look.dim, x0, y0, x1, y1);
      nx.globalCompositeOperation = 'destination-out'; nx.fillStyle = '#000';
      // A little light to see your own truck by, and what you are about to touch.
      soft(nx, m.x, m.y, 105, 0.78);
      ahead = m; s.towed.forEach(function (t) { soft(nx, t.x, t.y, 70, 0.6); });
      friends.forEach(function (f) { if (seen(f.me, 120)) soft(nx, f.me.x, f.me.y, 85, 0.7); });
      var flick = 1 + Math.sin(time * 9) * 0.012 + Math.sin(time * 23) * 0.01, camp = (250 + s.delivered * 14) * flick;
      if (cx * cx + cy * cy < 4e6) pool(nx, 0, 0, [[camp * 1.15, 0.3], [camp * 0.86, 0.45], [camp * 0.55, 0.7]]);
      s.trucks.forEach(function (t) { if (t.state === 'stuck' && seen(t, 120) && blinking(t)) soft(nx, t.x, t.y, 105, 0.7); });
      s.spots.forEach(function (o) { if (o.kind === 'station' && seen(o, 220)) pool(nx, o.x, o.y + 40, o.used ? [[200, 0.25], [140, 0.4], [90, 0.4]] : hash(Math.floor(time * 7)) > 0.25 ? [[110, 0.2], [70, 0.3]] : []); });
      s.flares.forEach(function (f) { if (seen(f, 600)) { var b = Math.min(1, f.age * 2, (6.5 - f.age) / 2); pool(nx, f.x, f.y, [[430, 0.2 * b], [260, 0.25 * b]]); } });
      if (view.bright > 0.01) [-1, 1].forEach(function (side) {
        lamp(m.x + Math.cos(m.angle) * 24 - Math.sin(m.angle) * 7 * side, m.y + Math.sin(m.angle) * 24 + Math.cos(m.angle) * 7 * side, m.angle + side * 0.05, reach * (0.55 + 0.45 * view.bright), s.spread(), view.bright, solids);
      });
      // Friends' headlights light the desert for you too. One wide lamp each, which is quicker than two.
      friends.forEach(function (f) {
        var o = f.me;
        if (f.lights && !f.dry && seen(o, f.reach)) lamp(o.x + Math.cos(o.angle) * 24, o.y + Math.sin(o.angle) * 24, o.angle, f.reach, f.spread * 1.08, 1, solids.filter(function (q) { return Math.hypot(q.x - o.x, q.y - o.y) > 30; }));
      });
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1 - day; ctx.drawImage(night, 0, 0, ctx.canvas.width, ctx.canvas.height);
      if (day > 0) { ctx.globalAlpha = 0.3 * Math.sin(day * Math.PI); ctx.fillStyle = '#E8875A'; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height); }
      ctx.globalAlpha = 1;
    }

    // Everything that shines, over the night.
    ctx.setTransform(k * dpr, 0, 0, k * dpr, (w / 2 - cx * k) * dpr, (h / 2 - cy * k) * dpr);
    var dark = 1 - day;
    if (Math.hypot(cx, cy) < 400 + (x1 - x0)) {
      glow('#F2B24A', 0, 0, 120 * (flick || 1), 0.55 * dark);
      for (var i = 0; i < 4; i++) { var fl = Math.sin(time * (8 + i * 3) + i * 2), fh = 20 + fl * 5 - i * 3; shape(['#C9602B', '#E0A23A', '#F2C45A', PALE][i], [-9 + i * 2.2, 3, -5 + i + fl * 2, -fh * 0.6, fl * 2, -fh, 5 - i, -fh * 0.55, 9 - i * 2.2, 3]); }
      // Each truck home adds a string of lights.
      s.trucks.forEach(function (t) {
        if (t.state !== 'home' || t.parked < 1) return;
        lines('rgba(243,230,203,.35)', 1, [[t.x * 0.8, t.y * 0.8 - 10, t.x * 0.2, t.y * 0.2 - 10]]);
        for (var b = 0; b < 6; b++) { var q = 0.24 + b * 0.105; glow('#F2B24A', t.x * q, t.y * q - 9, 11, 0.6 * dark); disc(b % 2 ? '#F2C45A' : PALE, t.x * q, t.y * q - 9, 2.1); }
      });
    }
    // Fuel cans have reflector tape, which catches your headlights from twice as far as they light the ground.
    s.cans.forEach(function (o) {
      if (o.taken || !seen(o, 0) || view.bright < 0.3) return;
      var dx = o.x - m.x, dy = o.y - m.y, d = Math.hypot(dx, dy);
      if (d > 130 && d < reach * 2.1 && Math.abs(SIM.wrap(Math.atan2(dy, dx) - m.angle)) < s.spread() * 1.1) { var tw = 0.6 + 0.4 * Math.sin(time * 11 + o.turn); glow(PALE, o.x, o.y - 5, 15, 0.7 * tw * dark); shape(PALE, [o.x - 6, o.y - 5, o.x, o.y - 7, o.x + 6, o.y - 5, o.x, o.y - 3]); }
    });
    s.trucks.forEach(function (t) {
      if (t.state !== 'stuck' || !blinking(t) || !seen(t, 60)) return;
      var c = Math.cos(t.angle), d = Math.sin(t.angle);
      [[21, 8], [21, -8], [-22, 8], [-22, -8]].forEach(function (p) { var x = t.x + c * p[0] - d * p[1], y = t.y + d * p[0] + c * p[1] - 3; glow(AMBER, x, y, 24, 0.9 * dark); disc(AMBER, x, y, 3); });
    });
    var back = [m].concat(s.towed), last = back[back.length - 1], braking = m.gas < 0 || s.state === 'dry';
    [-7, 7].forEach(function (p) { var L = last === m ? -22 : -25, x = last.x + Math.cos(last.angle) * L - Math.sin(last.angle) * p, y = last.y + Math.sin(last.angle) * L + Math.cos(last.angle) * p - 3; if (s.state !== 'over') { glow(RED, x, y, braking ? 26 : 13, 0.8 * dark); disc(RED, x, y, 2); } });
    if (view.bright > 0.05) [-7, 7].forEach(function (p) { var x = m.x + Math.cos(m.angle) * 24 - Math.sin(m.angle) * p, y = m.y + Math.sin(m.angle) * 24 + Math.cos(m.angle) * p - 3; glow(PALE, x, y, 17, view.bright * dark); });
    friends.forEach(function (f) {
      var o = f.me, c = Math.cos(o.angle), d = Math.sin(o.angle), on = f.lights && !f.dry;
      if (!seen(o, 40)) return;
      [-7, 7].forEach(function (p) {
        glow(RED, o.x - c * 22 - d * p, o.y - d * 22 + c * p - 3, 13, 0.8 * dark); disc(RED, o.x - c * 22 - d * p, o.y - d * 22 + c * p - 3, 2);
        if (on) glow(PALE, o.x + c * 24 - d * p, o.y + d * 24 + c * p - 3, 17, dark);
      });
    });
    if (s.hooking) { ctx.strokeStyle = PALE; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(s.hooking.x, s.hooking.y, 40, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, s.hookFor / 0.8)); ctx.stroke(); }

    // Clues from beyond the edge of the screen.
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var size = Math.min(w, h), e, far = Math.hypot(m.x, m.y);
    e = edge(0, 0);
    if (!e.on) glow('#F2B24A', e.x, e.y, size * (0.2 + 0.24 * Math.max(0, 1 - far / 6500)), (0.35 + 0.65 * Math.max(0, 1 - far / 5000)) * dark);
    s.trucks.forEach(function (t) {
      if (t.state !== 'stuck' || !blinking(t)) return;
      var d = Math.hypot(t.x - m.x, t.y - m.y), sight = s.sight();
      if (d > sight) return;
      e = edge(t.x, t.y);
      if (!e.on) { var near = 1 - d / sight; glow(AMBER, e.x, e.y, 26 + size * 0.13 * near, (0.45 + 0.55 * near) * dark); disc(AMBER, e.x, e.y, 3 + near * 3); }
    });
    s.spots.forEach(function (o) {
      if (o.kind !== 'mast' || day > 0.4) return;
      var d = Math.hypot(o.x - m.x, o.y - m.y), on = time * 0.45 % 1 < 0.22;
      if (d > 2600 * (1 + s.eyes * 0.6)) return;
      e = edge(o.x, o.y - 150);
      if (on) { glow('#8FC1D8', e.x, e.y, e.on ? 46 * k : 34, 0.9 * dark); disc('#CFE6EF', e.x, e.y, 3.5); }
    });
    s.flares.forEach(function (f) {
      var a = f.age, up = 210 * (1 - Math.exp(-a * 1.6)) - Math.max(0, a - 1.5) * 16, b = Math.min(1, (6.5 - a) / 1.5) * (0.85 + 0.15 * Math.sin(time * 30));
      e = edge(f.x + f.drift * a * 0.4, f.y - up);
      glow('#F0563A', e.x, e.y, size * (e.on ? 0.3 : 0.36), b * dark); disc('#FFD9C4', e.x, e.y, 6 * b + 1);
      if (!e.on) {
        // A few rays pointing the way, so it can't be mistaken for anything else.
        var way = Math.atan2(h / 2 - e.y, w / 2 - e.x);
        ctx.globalAlpha = b * dark; lines('#F0563A', 4, [-0.7, -0.25, 0.25, 0.7].map(function (g) { return [e.x + Math.cos(way + g) * 20, e.y + Math.sin(way + g) * 20, e.x + Math.cos(way + g) * 34, e.y + Math.sin(way + g) * 34]; })); ctx.globalAlpha = 1;
      }
      else if (a < 0.9) { ctx.globalAlpha = 1 - a / 0.9; var g0 = [w / 2 + (f.x - cx) * k, h / 2 + (f.y - cy) * k]; lines('#F0563A', 3, [[g0[0], g0[1], e.x, e.y]]); ctx.globalAlpha = 1; }
    });

    ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.font = '700 19px Rokkitt, Rockwell, serif'; ctx.lineWidth = 5;
    function words(text, x, y, color) {
      var half = ctx.measureText(text).width / 2 + 8;
      x = Math.max(safe.left + half, Math.min(w - safe.right - half, x)); y = Math.max(safe.top + 22, Math.min(h - safe.bottom - 8, y));
      ctx.strokeStyle = '#111B22'; ctx.fillStyle = color; ctx.strokeText(text, x, y); ctx.fillText(text, x, y);
    }
    // Where the rest of the crew are: their names, their lights from far off, and rings when they honk.
    friends.forEach(function (f) {
      var o = f.me, far = Math.hypot(o.x - m.x, o.y - m.y), honk = f.honked >= 0 && f.honked < 3, lit = f.lights && !f.dry, p = edge(o.x, o.y);
      if (!p.on) {
        if (lit && far < 4500) glow(PALE, p.x, p.y, 30 + size * 0.1 * (1 - far / 4500), 0.8 * dark);
        if (lit && far < 4500 || honk) { disc('#111B22', p.x, p.y, 9); disc(PALE, p.x, p.y, 7.5); disc(f.tag, p.x, p.y, 5.5); }
      }
      if (honk) {
        ctx.lineWidth = 3; ctx.strokeStyle = PALE;
        for (var r = 0; r < 2; r++) { var q = (f.honked * 1.4 + r * 0.5) % 1; ctx.globalAlpha = (1 - q) * dark; ctx.beginPath(); ctx.arc(p.x, p.y, 12 + q * 40, 0, 7); ctx.stroke(); }
        ctx.globalAlpha = 1; ctx.lineWidth = 5;
      }
      if (p.on) words(f.name, p.x, p.y - 30 * k - 6, PALE);
      else if (honk || f.dry) words(f.name + (f.dry ? ' is out of fuel' : ''), p.x, p.y + (p.y > h / 2 ? -18 : 32), PALE);
    });
    view.pops.forEach(function (p) {
      ctx.globalAlpha = 1 - p.age * p.age; ctx.strokeStyle = '#111B22'; ctx.fillStyle = PALE;
      var half = ctx.measureText(p.text).width / 2 + 8, x = Math.max(half, Math.min(w - half, w / 2 + (p.x - cx) * k)), y = Math.max(safe.top + 24, h / 2 + (p.y - cy) * k - 34 - 30 * p.age);
      ctx.strokeText(p.text, x, y); ctx.fillText(p.text, x, y);
    });
    ctx.globalAlpha = 1;
    if (view.stick) {
      var t = view.stick; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(243,230,203,.45)'; ctx.beginPath(); ctx.arc(t.x, t.y, 52, 0, 7); ctx.stroke();
      ctx.globalAlpha = 0.75; disc('#F3E6CB', t.x + t.dx, t.y + t.dy, 20); ctx.globalAlpha = 1;
    }
  }

  return {
    frame: frame,
    // quality: 1 is sharpest. Lower draws fewer pixels on slow machines.
    size: function (canvas, width, height, ratio, quality, room) {
      ctx = canvas.getContext('2d'); w = width; h = height; dpr = ratio; safe = room || safe;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      k = Math.max(0.5, Math.min(2.3, Math.sqrt(w * h / (1050 * 640))));
      fine = Math.min(1, 1500 / w) * quality;
      night.width = beam.width = Math.max(1, Math.round(w * fine)); night.height = beam.height = Math.max(1, Math.round(h * fine));
      rocks = {};
    },
    scale: function () { return k; },
    // Split screen: several canvases of the same size, sharing everything else.
    target: function (canvas) { ctx = canvas.getContext('2d'); },
    toScreen: function (x, y) { return [w / 2 + (x - cx) * k, h / 2 + (y - cy) * k]; }
  };
})();
