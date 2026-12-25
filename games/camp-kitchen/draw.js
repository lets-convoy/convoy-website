// Camp Kitchen: the pictures. draw(sim, ui) paints one frame. layout says where things are, so taps can find them.
window.KITCHEN_DRAW = (function () {
  'use strict';
  var PALE = '#FBF6EA', CREAM = '#F3E6CB', NIGHT = '#22333F', DARK = '#111B22', SLATE = '#3C5361', MIST = '#8FA3AB', OCHRE = '#E0A23A', RUST = '#A9672F', RED = '#D9482F', TAU = Math.PI * 2;
  var SIM = window.KITCHEN_SIM, ctx = null, W = 0, H = 0, ratio = 1, back = null, L = {}, RIM = 1.6;

  function hash(n) { var v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); }
  function shape(color, p) { ctx.fillStyle = color; ctx.beginPath(); for (var i = 0; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.closePath(); ctx.fill(); }
  function path(color, d) { ctx.fillStyle = color; trace(d); ctx.fill(); }
  function line(color, width, d) { ctx.strokeStyle = color; ctx.lineWidth = width; trace(d); ctx.stroke(); }
  function disc(color, x, y, r, ry) { ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, r, ry || r, 0, 0, TAU); ctx.fill(); }
  function box(color, x, y, w, h, r) { ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(x, y, w, h, r || 0); ctx.fill(); }
  // Reads the few SVG path commands the trucks use, so their art stays the same as in assets/scene.js.
  var read = {};
  function trace(d) {
    var list = read[d] || (read[d] = d.match(/[MLHVQCZmh]|-?[\d.]+/g)), i = 0, c = '', x = 0, y = 0;
    function n() { return +list[i++]; }
    ctx.beginPath();
    while (i < list.length) {
      if (/[A-Za-z]/.test(list[i])) { c = list[i++]; if (c === 'Z') { ctx.closePath(); continue; } }
      if (c === 'M') { x = n(); y = n(); ctx.moveTo(x, y); c = 'L'; }
      else if (c === 'L') { x = n(); y = n(); ctx.lineTo(x, y); }
      else if (c === 'H') { x = n(); ctx.lineTo(x, y); }
      else if (c === 'V') { y = n(); ctx.lineTo(x, y); }
      else if (c === 'Q') { var a = n(), b = n(); x = n(); y = n(); ctx.quadraticCurveTo(a, b, x, y); }
      else if (c === 'C') { var e = n(), f = n(), g = n(), h = n(); x = n(); y = n(); ctx.bezierCurveTo(e, f, g, h, x, y); }
      else break;
    }
  }
  function at(x, y, scale, turn, paint) { ctx.save(); ctx.translate(x, y); if (turn) ctx.rotate(turn); if (scale) ctx.scale(scale, scale); paint(); ctx.restore(); }
  // The same thin pale outline around every solid object: it's painted twice, first as a wide pale line.
  function outlined(paint) {
    var full = ctx.getTransform(), unit = Math.hypot(full.a, full.b), stroke = ctx.stroke;
    var rim = RIM * ratio / unit;
    function wide(extra) {
      var t = ctx.getTransform(), color = ctx.strokeStyle, width = ctx.lineWidth, join = ctx.lineJoin;
      ctx.strokeStyle = PALE; ctx.lineJoin = 'round'; ctx.lineWidth = (extra ? width : 0) + rim * 2 * unit / Math.hypot(t.a, t.b);
      stroke.call(ctx);
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = join;
    }
    ctx.fill = function () { wide(); }; ctx.stroke = function () { wide(true); };
    try { paint(); } finally { delete ctx.fill; delete ctx.stroke; }
    paint();
  }
  function mix(a, b, k) {
    function v(c, i) { return parseInt(c.substr(1 + i * 2, 2), 16); }
    return 'rgb(' + [0, 1, 2].map(function (i) { return Math.round(v(a, i) + (v(b, i) - v(a, i)) * k); }).join() + ')';
  }

  // ---------- Food, about 100 across. cooked goes from 0 (raw) to 1 (done), and burnt is 0 to 1. ----------

  function food(name, cooked, burnt, flat) {
    cooked = Math.min(1, cooked);
    function tint(raw, done) { return burnt > 0 ? '#1B1512' : mix(raw, done, cooked); }
    function paint() {
      if (name === 'sausage') [-15, 15].forEach(function (y) {
        ctx.lineCap = 'round'; line(tint('#D99A8A', '#93451F'), 23, 'M-28 ' + y + 'Q0 ' + (y + 9) + ' 28 ' + y);
        if (cooked > 0.45 || burnt) line(burnt ? '#3A2D26' : '#5E2A12', 3.5, 'M-18 ' + (y - 5) + 'L-12 ' + (y + 11) + 'M-2 ' + (y - 4) + 'L4 ' + (y + 13) + 'M14 ' + (y - 5) + 'L20 ' + (y + 10));
        ctx.lineCap = 'butt';
      });
      else if (name === 'beans') {
        box(DARK, -46, -10, 92, 10, 5); path(SLATE, 'M-36 -20H36L31 32Q30 38 23 38H-23Q-30 38 -31 32Z'); disc(NIGHT, 0, -20, 36, 11);
        disc(tint('#D9B08A', '#A3502A'), 0, -19, 30, 8);
        for (var i = 0; i < 7; i++) disc(burnt ? '#3A2D26' : mix('#EBD3B4', '#C9713A', cooked), -21 + i * 7, -20 + (i % 2) * 4, 5, 3.2);
        path(MIST, 'M-22 -4L-16 -4L-14 26L-19 26Z');
      } else if (name === 'corn') {
        path(burnt ? '#2A241C' : '#5F7247', 'M-46 4Q-30 -26 6 -16L6 18Q-26 28 -46 4Z'); path(tint('#F2DC8C', '#E0A23A'), 'M-22 -15Q10 -24 38 -9Q48 1 38 11Q10 25 -22 16Q-30 0 -22 -15Z');
        for (var r = 0; r < 3; r++) for (var k = 0; k < 6; k++) disc(burnt ? '#3A2D26' : cooked > 0.6 && (r + k) % 3 === 0 ? '#8A4E1D' : mix('#FBEFC0', '#F0C46A', cooked), -14 + k * 9.5, -8 + r * 8.5, 3.6, 3);
        path(burnt ? '#2A241C' : '#75895A', 'M-46 4Q-22 2 -4 17Q-28 28 -46 4Z');
      } else {
        path(tint('#8FA3AB', '#A9672F'), 'M-46 -18Q-38 0 -46 18L-24 6Q4 26 34 8Q46 2 46 -2Q30 -26 0 -22Q-14 -18 -24 -5Z');
        path(tint('#D5E0E4', '#E0A23A'), 'M-22 5Q6 22 34 8Q40 5 42 2Q14 8 -22 2Z');
        disc(burnt ? '#5A4A40' : DARK, 31, -6, 3.6);
        for (var s = 0; s < 4; s++) disc(burnt ? '#3A2D26' : mix('#A3352A', '#5E2A12', cooked), -10 + s * 9, -10 + (s % 2) * 5, 2.4);
      }
    }
    if (flat) paint(); else outlined(paint);
  }

  // ---------- Trucks, from assets/scene.js. The rear bumper is near 0. ----------

  var TRUCKS = [
    { rear: 34, front: 130, long: 162, body: function () {
      box(DARK, -13, -74, 14, 40, 5); path(RUST, 'M2 -62L5 -94Q5 -97 9 -97H94L103 -66L148 -62Q153 -61 153 -55V-42H162V-30H-4V-40H2Z');
      path(PALE, 'M13 -90H58V-68H11Z'); path(PALE, 'M66 -90H89L96 -68H66Z'); line(NIGHT, 2.5, 'M62 -94V-34M99 -64V-34M4 -63H60'); } },
    { rear: 42, front: 180, long: 216, body: function () {
      path(SLATE, 'M0 -62L5 -92H86V-95H146L156 -66L204 -62Q209 -61 209 -55V-42H216V-30H-5V-40H0Z');
      path(PALE, 'M14 -86H44V-69H11Z'); path(PALE, 'M49 -86H79V-69H49Z'); path(PALE, 'M93 -88H114V-67H93Z'); path(PALE, 'M119 -88H141L148 -67H119Z');
      line(NIGHT, 2.5, 'M86 -92V-34M2 -63H84M116.5 -66V-34M150 -64V-34'); } },
    { rear: 42, front: 160, long: 201, body: function () {
      path(NIGHT, 'M0 -62H84L87 -88Q88 -92 92 -92H124Q128 -92 130 -89L148 -63L188 -58Q196 -56 197 -48V-30H201V-22H-4V-31H0Z');
      path(PALE, 'M93 -86H105V-64H91Z'); path(PALE, 'M109 -86H123L138 -64H109Z'); line(MIST, 2.5, 'M85 -61V-27M0 -44H84');
      path(OCHRE, 'M4 -100Q4 -104 8 -104H76Q80 -104 80 -100V-86H4Z'); line(SLATE, 5, 'M2 -84H82M12 -84V-60M72 -84V-60'); path(SLATE, 'M24 -79H62V-69H24Z'); } }
  ];
  function truck(i, x, y, scale, roll, bob, lit) {
    var t = TRUCKS[i];
    if (lit > 0) { ctx.save(); ctx.globalAlpha = lit * 0.3; shape('#F0C46A', [x + t.long * scale * 0.97, y - 50 * scale, x + (t.long + 190) * scale, y - 92 * scale, x + (t.long + 190) * scale, y + 4 * scale]); ctx.restore(); }
    at(x, y, scale, 0, function () {
      outlined(function () {
        ctx.save(); ctx.translate(0, bob); t.body(); ctx.restore();
        [t.rear, t.front].forEach(function (w) { at(w, -25, 1, roll, function () {
          disc(NIGHT, 0, 0, 25); disc(DARK, 0, 0, 21.5); line(MIST, 3.5, 'M0 -18V18M-15.6 -9L15.6 9M-15.6 9L15.6 -9'); disc(PALE, 0, 0, 10.5); line(DARK, 3, 'M-7 0H7M0 -7V7');
        }); });
      });
      if (lit > 0) disc('#FFE3A0', t.long - 10, -52 + bob, 6);
    });
  }

  // ---------- The camp ----------

  function tree(x, y, h) {
    outlined(function () { box('#5E3D24', x - h * 0.035, y - h * 0.12, h * 0.07, h * 0.13); for (var i = 0; i < 3; i++) shape('#1B2B36', [x, y - h + i * h * 0.24, x + h * (0.17 + i * 0.055), y - h * 0.62 + i * h * 0.25, x - h * (0.17 + i * 0.055), y - h * 0.62 + i * h * 0.25]); });
  }
  function ridge(color, base, tall, seed, step) {
    var p = [0, H]; for (var x = -step, i = 0; x < W + step * 2; x += step, i++) p.push(x, base - tall * (i % 2 ? 0.55 + hash(seed + i) * 0.45 : 0.08 + hash(seed + i) * 0.25)); p.push(W, H); shape(color, p);
  }
  function backdrop() {
    var keep = ctx; back = back || document.createElement('canvas'); back.width = W * ratio; back.height = H * ratio; ctx = back.getContext('2d'); ctx.scale(ratio, ratio);
    ctx.fillStyle = '#16232D'; ctx.fillRect(0, 0, W, H);
    for (var i = 0; i < 70; i++) { ctx.globalAlpha = 0.25 + hash(i + 9) * 0.6; disc(CREAM, hash(i) * W, hash(i + 200) * L.road * 0.8, 0.7 + hash(i + 50) * 0.8); }
    ctx.globalAlpha = 1;
    disc(CREAM, W * 0.82, L.top + (L.road - L.top) * 0.26, L.tw * 0.15); disc('#16232D', W * 0.82 + L.tw * 0.065, L.top + (L.road - L.top) * 0.24, L.tw * 0.125);
    var tall = (L.road - L.top), wide = Math.max(70, W / 9);
    ridge('#34495A', L.road - tall * 0.12, tall * 0.62, 3, wide); ridge('#263946', L.road - tall * 0.04, tall * 0.42, 40, wide * 0.8);
    for (i = 0; i < W / 46; i++) tree(i * 46 + hash(i + 5) * 26, L.road - 6 + hash(i) * 4, tall * (0.2 + hash(i + 70) * 0.16));
    // The trail, then the ground the camp sits on
    shape('#5E3D24', [0, L.road - 8, W, L.road - 12, W, H, 0, H]); shape('#9A6E38', [0, L.road - 3, W, L.road - 7, W, H, 0, H]);
    shape('#6B4A25', [0, L.road + 15, W * 0.5, L.road + 19, W, L.road + 13, W, H, 0, H]);
    shape('#553A1D', [0, L.ground + 6, W * 0.4, L.ground - 4, W, L.ground + 10, W, H, 0, H]);
    ctx = keep;
  }

  // Where things go. top and bottom are clear of the numbers and buttons, and left and right of side buttons.
  function layout(area) {
    var tall = area.bottom - area.top, room = area.right - area.left;
    L = { top: area.top, left: area.left, right: area.right, bottom: area.bottom };
    L.spot = Math.min(100, room / 4.35, tall * 0.2);
    L.x = (area.left + area.right) / 2;
    L.ground = area.bottom - Math.max(10, L.spot * 0.16);
    L.grate = L.ground - L.spot * 0.98;
    L.tw = Math.min(W / 3.35, 200, (tall - L.spot * 2) * 0.72);
    L.road = Math.min(L.grate - L.spot * 0.92, area.top + tall * 0.56);
    L.gap = Math.min(W / 3.08, L.tw * 1.3);
    L.sx = function (i) { return L.x + (i - 1.5) * L.spot * 1.06; };
    L.truckX = function (i) { return W / 2 + (1 - i) * L.gap; }; // The leader is on the right
  }
  function size(canvas, w, h, dpr, area) {
    W = w; H = h; ratio = dpr; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); ctx = canvas.getContext('2d'); layout(area); backdrop();
  }

  function flames(s, t, calm) {
    var power = Math.max(0, s.fire) / 100, u = L.spot, base = L.ground - u * 0.16, lean = s.wind * u * 1.55;
    outlined(function () { for (var i = 0; i < 9; i++) disc(i % 2 ? '#5B6F7B' : SLATE, L.x + (i - 4) * u * 0.42, L.ground, u * 0.2, u * 0.13); });
    outlined(function () { [[-1, -0.12], [1, 0.12], [0, 0]].forEach(function (g) { at(L.x + g[0] * u * 0.45, base + u * 0.02, 1, g[1], function () { box('#5E3D24', -u * 0.62, -u * 0.07, u * 1.24, u * 0.15, u * 0.07); disc(RUST, u * 0.6, 0, u * 0.045, u * 0.07); }); }); });
    if (s.fire < 2) return;
    [[RED, 1, 0], [OCHRE, 0.74, 3], ['#FFE3A0', 0.42, 7]].forEach(function (layer) {
      for (var i = 0; i < 7; i++) {
        var f = calm ? 0.9 : 0.82 + 0.18 * Math.sin(t * (7 + i % 3 * 2.3) + i * 2.1 + layer[2]), mid = 1 - Math.abs(i - 3) * 0.17;
        var h = u * (0.25 + power * 1.0) * f * mid * layer[1], w = u * 0.27 * (0.6 + layer[1] * 0.5), x = L.x + (i - 3) * u * (0.24 + power * 0.1), tip = x + lean * (0.35 + 0.65 * layer[1]) * mid;
        ctx.fillStyle = layer[0]; ctx.beginPath(); ctx.moveTo(x - w, base);
        ctx.quadraticCurveTo(x - w * 0.9, base - h * 0.5, tip, base - h); ctx.quadraticCurveTo(x + w * 0.9, base - h * 0.5, x + w, base); ctx.fill();
      }
    });
  }

  function ring(x, y, r, item, s) {
    var stage = s.stage(item), keep = SIM.FOODS[item.food].keep;
    ctx.lineCap = 'butt'; ctx.lineWidth = r * 0.17;
    function arc(color, from, to) { ctx.strokeStyle = color; ctx.beginPath(); ctx.arc(x, y, r, from * TAU - TAU / 4, to * TAU - TAU / 4); ctx.stroke(); }
    ctx.lineWidth = r * 0.29; arc('rgba(17,27,34,0.85)', 0, 1); ctx.lineWidth = r * 0.17;
    if (stage === 'raw') arc(MIST, 0, item.done);
    else if (stage !== 'burnt') { var left = 1 - (item.done - 1) / keep; arc(left > 0.4 ? '#FFE3A0' : RED, 0, Math.max(0.02, left)); }
  }

  function raccoon(r, t) {
    var from = r.side < 0 ? L.left - 40 : L.right + 40, to = L.x + r.side * L.spot * 2.0, u = L.spot * 0.0105, y = L.ground + L.spot * 0.06;
    var x = r.state === 'eyes' ? from - r.side * 66 : r.state === 'creeping' ? from - r.side * 66 + (to - from + r.side * 66) * r.x : to + (from + r.side * 60 - to) * Math.min(1, r.t / 1.1);
    L.raccoon = { x: x, y: y - 32 * u, r: Math.max(34, 52 * u) };
    if (r.state === 'eyes') { if (t % 1.1 > 0.12) { disc('#FFE3A0', x - 8, y - 26, 4.5); disc('#FFE3A0', x + 8, y - 26, 4.5); disc(DARK, x - 8, y - 26, 1.6); disc(DARK, x + 8, y - 26, 1.6); } return; }
    var way = (r.state === 'running' ? 1 : -1) * r.side, pace = r.state === 'running' ? 26 : 11, step = Math.sin(t * pace) * 5;
    ctx.save(); ctx.translate(x, y + (r.state === 'running' ? -Math.abs(Math.sin(t * 13)) * 9 : 0)); ctx.scale(way * u, u);
    outlined(function () {
      path('#5B6F7B', 'M-38 -26Q-70 -34 -78 -58Q-60 -66 -50 -50Q-42 -40 -30 -36Z'); line(DARK, 7, 'M-72 -45L-58 -58M-58 -34L-48 -48');
      box(DARK, -30 + step, -14, 9, 16, 4); box(DARK, 16 - step, -14, 9, 16, 4); disc('#8FA3AB', -4, -28, 36, 21);
      box(DARK, -16 - step, -14, 9, 16, 4); box(DARK, 27 + step, -14, 9, 16, 4);
      shape('#5B6F7B', [24, -52, 28, -70, 40, -56]); shape('#5B6F7B', [46, -56, 56, -69, 59, -50]);
      path('#B3C5CE', 'M20 -40Q24 -60 42 -59Q60 -58 72 -34Q58 -22 40 -23Q22 -24 20 -40Z'); path(DARK, 'M30 -48Q44 -54 60 -44L58 -36Q44 -42 32 -38Z'); disc(DARK, 71, -34, 4.5);
    });
    disc(PALE, 46, -44, 3.2);
    if (r.food) at(76, -26, 0.5, 0.2, function () { food(r.food, 1, 0); });
    ctx.restore();
  }

  function tarp(s, up, t) {
    if (up <= 0.02) return;
    var u = L.spot, y = L.grate - u * 1.0 - up * u * 0.12, w = u * 2.5, sway = Math.sin(t * 2.4) * u * 0.03 + s.wind * u * 0.12;
    ctx.save(); ctx.globalAlpha = Math.min(1, up * 1.6);
    outlined(function () {
      [-1, 1].forEach(function (d) { line('#5E3D24', u * 0.06, 'M' + (L.x + d * w * 0.95) + ' ' + L.ground + 'L' + (L.x + d * w * 0.92) + ' ' + y); });
      shape(mix(SLATE, RED, s.scorch), [L.x - w, y + u * 0.1, L.x + sway, y - u * 0.3, L.x + w, y + u * 0.1, L.x + w * 0.96, y + u * 0.24, L.x + sway, y - u * 0.1, L.x - w * 0.96, y + u * 0.24]);
      shape(mix('#8FA3AB', RED, s.scorch), [L.x + sway - u * 0.25, y - u * 0.265, L.x + sway + u * 0.25, y - u * 0.265, L.x + sway + u * 0.3, y - u * 0.07, L.x + sway - u * 0.3, y - u * 0.07]);
    });
    ctx.restore();
  }

  function order(o, x, y, r) {
    ctx.save(); if (o.done) ctx.globalAlpha = 0.35; at(x, y, r / 58, 0, function () { food(o.food, 1, 0, true); }); ctx.restore();
    if (o.done) { ctx.lineCap = ctx.lineJoin = 'round'; line(NIGHT, r * 0.26, 'M' + (x - r * 0.45) + ' ' + y + 'L' + (x - r * 0.1) + ' ' + (y + r * 0.38) + 'L' + (x + r * 0.52) + ' ' + (y - r * 0.42)); ctx.lineCap = 'butt'; ctx.lineJoin = 'miter'; }
  }
  function words(string, x, y, size, color, weight, align) { ctx.font = (weight || 700) + ' ' + size + 'px Rokkitt, Rockwell, serif'; ctx.textAlign = align || 'center'; ctx.fillStyle = color; ctx.fillText(string, x, y); }

  // ui: { time, calm, cursor, lift, drag: { from, x, y }, pops, puffs, tarp, shake }
  function draw(s, ui) {
    var t = ui.time, u = L.spot, c = s.convoy, scale = L.tw / 216, i;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0); ctx.drawImage(back, 0, 0, W, H);
    ctx.save(); if (ui.shake) ctx.translate(Math.sin(t * 60) * ui.shake * 5, 0);

    // Firelight on the ground and the trucks
    var glow = Math.max(0.05, s.fire / 100) * (ui.calm ? 1 : 0.95 + Math.sin(t * 9) * 0.05), lx = L.x + s.wind * u * 0.6, reach = u * (2.2 + s.fire / 26), light = ctx.createRadialGradient(lx, L.grate, u * 0.3, lx, L.grate, reach);
    light.addColorStop(0, 'rgba(240,160,58,' + 0.62 * glow + ')'); light.addColorStop(0.5, 'rgba(224,140,48,' + 0.26 * glow + ')'); light.addColorStop(1, 'rgba(224,140,48,0)');
    ctx.fillStyle = light; ctx.fillRect(0, 0, W, H);
    if (s.wet > 0) { ctx.fillStyle = 'rgba(17,27,34,' + 0.3 * s.wet + ')'; ctx.fillRect(0, 0, W, H); }

    if (c) {
      var off = 0, going = c.state !== 'parked';
      if (c.state === 'arriving') { var k = 1 - Math.min(1, c.t / 2); off = -k * k * (W + L.tw); }
      if (c.state === 'leaving') { var g = Math.min(1, c.t / 2.2); off = g * g * (W + L.tw * 1.6); }
      for (i = 2; i >= 0; i--) {
        var x = L.truckX(i) - TRUCKS[i].long * scale / 2 + off;
        truck(i, x, L.road + 6, scale, (x / (25 * scale)) % TAU, going && !ui.calm ? Math.sin(t * 17 + i) * 1.6 : 0, going ? 1 : 0);
      }
      // What each truck ordered
      if (c.state !== 'leaving') {
        var pop = c.state === 'parked' ? 1 : Math.max(0, (c.t - 1.3) / 0.7), r = Math.min(L.tw * 0.2, 27);
        if (pop > 0) c.trucks.forEach(function (orders, n) {
          var bx = L.truckX(n), w = r * 2.25 * orders.length + r * 0.35, h = r * 2.35, by = L.road - 106 * scale - h / 2 - 8, all = orders.every(function (o) { return o.done; });
          ctx.save(); ctx.translate(bx, by + h / 2); ctx.scale(pop, pop); ctx.translate(-bx, -by - h / 2);
          ctx.fillStyle = all ? OCHRE : CREAM; ctx.beginPath(); ctx.roundRect(bx - w / 2, by - h / 2, w, h, r * 0.6); ctx.moveTo(bx + 7, by + h / 2 - 1); ctx.lineTo(bx, by + h / 2 + 8); ctx.lineTo(bx - 7, by + h / 2 - 1); ctx.fill();
          orders.forEach(function (o, m) { order(o, bx + (m - (orders.length - 1) / 2) * r * 2.25, by, r); });
          ctx.restore();
        });
      }
    }

    flames(s, t, ui.calm);
    // The grill. Each stretch of it glows as hot as it cooks.
    outlined(function () { [-1, 1].forEach(function (d) { line('#5B6F7B', u * 0.06, 'M' + (L.x + d * u * 2.08) + ' ' + L.ground + 'L' + (L.x + d * u * 2.08) + ' ' + L.grate); }); box('#5B6F7B', L.x - u * 2.16, L.grate - u * 0.03, u * 4.32, u * 0.1, u * 0.05); });
    for (i = 0; i < SIM.SPOTS; i++) { var hot = s.heat(i); box(hot > 1.35 ? RED : mix(DARK, OCHRE, Math.min(1, hot / 1.3)), L.sx(i) - u * 0.46, L.grate - u * 0.015, u * 0.92, u * 0.07, u * 0.03); }

    s.grill.forEach(function (item, n) {
      var x = L.sx(n), y = L.grate - u * 0.42, held = ui.drag && ui.drag.from === n && ui.drag.moved, stage = item && s.stage(item);
      if (ui.keys && ui.cursor === n) { ctx.strokeStyle = OCHRE; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(x - u * 0.5, y - u * 0.5, u, u, u * 0.16); ctx.stroke(); }
      if (ui.drag && ui.drag.moved && ui.drag.over === n && !held) { ctx.fillStyle = 'rgba(243,230,203,0.28)'; ctx.beginPath(); ctx.roundRect(x - u * 0.5, y - u * 0.5, u, u, u * 0.16); ctx.fill(); }
      if (!item) return;
      if (held) { x = ui.drag.x; y = ui.drag.y - u * 0.35; }
      if (ui.keys && ui.lift && ui.cursor === n) y -= u * 0.16;
      var wanted = stage !== 'raw' && stage !== 'burnt' && s.wants(item.food) >= 0, bounce = wanted && !ui.calm ? Math.abs(Math.sin(t * 5)) * u * 0.05 : 0;
      disc(stage === 'raw' || stage === 'burnt' ? 'rgba(17,27,34,0.72)' : wanted ? OCHRE : 'rgba(60,83,97,0.95)', x, y - bounce, u * 0.42);
      ring(x, y - bounce, u * 0.42, item, s);
      at(x, y - bounce, u / 158, 0, function () { food(item.food, item.done, stage === 'burnt' ? 1 : 0); });
      if (stage === 'burnt') { ctx.lineCap = 'round'; line(RED, u * 0.07, 'M' + (x + u * 0.2) + ' ' + (y - u * 0.4) + 'L' + (x + u * 0.38) + ' ' + (y - u * 0.22) + 'M' + (x + u * 0.38) + ' ' + (y - u * 0.4) + 'L' + (x + u * 0.2) + ' ' + (y - u * 0.22)); ctx.lineCap = 'butt'; }
    });

    L.raccoon = null; if (s.raccoon) raccoon(s.raccoon, t);
    tarp(s, ui.tarp, t);

    ui.puffs.forEach(function (p) { ctx.globalAlpha = 0.5 * (1 - p.age / p.life); disc(p.color, p.x, p.y, p.r * (1 + p.age)); }); ctx.globalAlpha = 1;
    if (s.wet > 0) {
      ctx.strokeStyle = 'rgba(179,197,206,' + 0.55 * s.wet + ')'; ctx.lineWidth = 1.6; ctx.beginPath();
      var n = Math.round(W / 9), under = ui.tarp > 0.5 ? L.grate - u * 1.1 : Infinity, slant = 5 + s.wind * 9;
      for (i = 0; i < n; i++) { var rx = hash(i) * (W + 40) - 20, ry = ((hash(i + 300) + t * (ui.calm ? 0.35 : 1.25)) % 1) * L.bottom; if (ry > under && Math.abs(rx - L.x) < u * 2.45) continue; ctx.moveTo(rx, ry); ctx.lineTo(rx + slant, ry + 15); }
      ctx.stroke();
    }
    // Who's next, so you can start early
    var next = s.next();
    if (next && ui.playing) {
      var list = next.orders.reduce(function (a, b) { return a.concat(b); }, []), q = Math.min(13, W / 34), nx = 16 + (L.side || 0), ny = L.top + q + 5;
      words('Next', nx, ny + 5, 17, CREAM, 700, 'left'); var after = nx + 42;
      list.forEach(function (f, m) { disc(CREAM, after + q + m * q * 2.2, ny, q); at(after + q + m * q * 2.2, ny, q / 62, 0, function () { food(f, 1, 0, true); }); });
    }
    ui.pops.forEach(function (p) { ctx.globalAlpha = Math.min(1, (p.life - p.age) * 3); var py = p.y - p.age * 34; ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = DARK; ctx.font = '800 23px Rokkitt, Rockwell, serif'; ctx.textAlign = 'center'; ctx.strokeText(p.text, p.x, py); words(p.text, p.x, py, 23, p.color || '#FFE3A0', 800); }); ctx.globalAlpha = 1;
    ctx.restore();
  }
  // A small picture for a crate button
  function icon(canvas, name) {
    var keep = ctx, was = ratio; ctx = canvas.getContext('2d'); ratio = 2; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.translate(canvas.width / 2, canvas.height / 2); ctx.scale(canvas.width / 112, canvas.width / 112); food(name, 0.1, 0); ctx = keep; ratio = was;
  }
  return { size: size, draw: draw, icon: icon, where: function () { return L; } };
})();
