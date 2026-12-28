// Camp Kitchen: the pictures. draw(sim, ui) paints one frame, and hit(sim, x, y) says what's under a finger.
window.KITCHEN_DRAW = (function () {
  'use strict';
  var PALE = '#FBF6EA', CREAM = '#F3E6CB', NIGHT = '#22333F', DARK = '#111B22', SLATE = '#3C5361', MIST = '#8FA3AB', OCHRE = '#E0A23A', RUST = '#A9672F', RED = '#D9482F', TAU = Math.PI * 2;
  var SIM = window.KITCHEN_SIM, ctx = null, W = 0, H = 0, ratio = 1, back = null, backKey = '', L = {}, u = 40, RIM = 1.6;
  var SHIRTS = [RUST, SLATE, OCHRE, MIST], rim = PALE, night = null;
  // Every level camps somewhere else. The same flat layers each time, with their own sky, horizon, trees and landmark.
  var LANDS = {
    bear:    { sky: '#16232D', far: '#34495A', near: '#263946', tree: '#1B2B36', lip: '#5E3D24', ground: '#9A6E38', low: '#6B4A25', worn: '#775429', stars: true, shape: 'peaks', plant: 'pine' },
    hells:   { sky: '#8C3F35', far: '#6A2C29', near: '#4A1F22', tree: '#2F3A2A', lip: '#5E2E20', ground: '#A5542F', low: '#77381F', worn: '#8A4529', shape: 'walls', plant: 'dead', mark: 'sun' },
    lockhart:{ sky: '#2F6173', far: '#C07A4A', near: '#9A5836', tree: '#5F7247', lip: '#8A5A30', ground: '#C08A4A', low: '#96652F', worn: '#A87440', shape: 'mesa', plant: 'cactus', mark: 'sun' },
    imogene: { sky: '#27456B', far: '#8FA3AB', near: '#4F6478', tree: '#1F3038', lip: '#4E4A3A', ground: '#7C7650', low: '#585436', worn: '#69633F', stars: true, shape: 'alps', plant: 'pine', mark: 'moon' },
    mosquito:{ sky: '#243B3F', far: '#3D5C55', near: '#2A443E', tree: '#1C302A', lip: '#3B3A24', ground: '#6F6A38', low: '#4C4926', worn: '#5C5830', stars: true, shape: 'hills', plant: 'reed', mark: 'lake' },
    moab:    { sky: '#C2703C', far: '#8E3F2C', near: '#6C2C22', tree: '#4A5030', lip: '#8A3F22', ground: '#C8743A', low: '#9C5128', worn: '#AE602F', shape: 'dunes', plant: 'cactus', mark: 'arch' },
    fordyce: { sky: '#3A5A78', far: '#6F8290', near: '#3F5360', tree: '#16302C', lip: '#55534C', ground: '#8F8A78', low: '#69665A', worn: '#7C7868', stars: false, shape: 'hills', plant: 'pine', mark: 'boulders' },
    rubicon: { sky: '#6D4563', far: '#8C5F78', near: '#51405C', tree: '#22293A', lip: '#5A4A48', ground: '#A08578', low: '#73605A', worn: '#8B7368', shape: 'peaks', plant: 'pine', mark: 'lake' },
    aspen:   { sky: '#2A2440', far: '#5A4668', near: '#3F3054', tree: '#C9962E', lip: '#4E3424', ground: '#8C6436', low: '#60432A', worn: '#714F2C', stars: true, shape: 'alps', plant: 'aspen', mark: 'moon' },
    snow:    { sky: '#1C2B3C', far: '#8FA3AB', near: '#5B6F7B', tree: '#22333F', lip: '#8FA3AB', ground: '#C3D0D8', low: '#9FB2BF', worn: '#AEBFCB', rim: '#7390A0', flakes: true, stars: true, shape: 'alps', plant: 'pine' },
    redrock: { sky: '#3A2440', far: '#B4542F', near: '#7A3428', tree: '#8A7A5A', lip: '#5E2E20', ground: '#94462A', low: '#6A301D', worn: '#7C3A24', stars: true, shape: 'spires', plant: 'dead', mark: 'moon' },
    pines:   { sky: '#132B2C', far: '#2F5250', near: '#21403C', tree: '#0F211D', lip: '#3E3420', ground: '#75642F', low: '#4F4420', worn: '#605126', stars: true, shape: 'alps', plant: 'thick', mark: 'cross' },
    dark:    { sky: '#0C131C', far: '#1B2A3A', near: '#132030', tree: '#0C1620', lip: '#3E2C1E', ground: '#7A5630', low: '#4E3820', worn: '#604325', stars: true, shape: 'walls', plant: 'pine', dark: true }
  };
  var LEVELS = ['bear', 'hells', 'lockhart', 'imogene', 'mosquito', 'moab', 'fordyce', 'rubicon', 'aspen', 'snow', 'redrock', 'pines', 'dark'];
  function place(s) { return LEVELS[Math.max(0, s.convoy)] || LEVELS[0]; }
  function land(s) { return LANDS[place(s)]; }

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
    var edge = RIM * ratio / unit;
    function wide(extra) {
      var t = ctx.getTransform(), color = ctx.strokeStyle, width = ctx.lineWidth, join = ctx.lineJoin;
      ctx.strokeStyle = rim; ctx.lineJoin = 'round'; ctx.lineWidth = (extra ? width : 0) + edge * 2 * unit / Math.hypot(t.a, t.b);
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
      } else if (name === 'steak') {
        path(tint('#E9D9C4', '#C98529'), 'M-44 -2Q-42 -28 -8 -26Q18 -36 40 -16Q52 6 32 22Q8 34 -18 22Q-46 24 -44 -2Z');
        path(tint('#B9504A', '#7A3B1E'), 'M-36 -2Q-34 -20 -8 -18Q16 -28 34 -12Q42 4 28 15Q8 26 -16 15Q-38 18 -36 -2Z');
        disc(tint('#FBF6EA', '#D9A25A'), 17, -3, 8, 7);
        if (cooked > 0.45 || burnt) line(burnt ? '#3A2D26' : '#4A2410', 4, 'M-24 -8L-10 10M-10 -14L6 8M-28 6L-20 16');
      } else if (name === 'chili') {
        box(DARK, -46, -18, 92, 9, 4); path(RUST, 'M-36 -18H36L32 26Q31 36 20 36H-20Q-31 36 -32 26Z'); disc(NIGHT, 0, -18, 36, 11);
        disc(tint('#C96A52', '#8E2F1C'), 0, -17, 30, 8);
        for (var c = 0; c < 6; c++) disc(burnt ? '#3A2D26' : mix('#EBD3B4', c % 2 ? '#75895A' : '#E0A23A', cooked), -20 + c * 8, -18 + (c % 2) * 4, 4.5, 3);
        line(PALE, 4, 'M-22 8H22');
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

  function tree(x, y, h, color) {
    outlined(function () { box('#5E3D24', x - h * 0.035, y - h * 0.12, h * 0.07, h * 0.13); for (var i = 0; i < 3; i++) shape(color || '#1B2B36', [x, y - h + i * h * 0.24, x + h * (0.17 + i * 0.055), y - h * 0.62 + i * h * 0.25, x - h * (0.17 + i * 0.055), y - h * 0.62 + i * h * 0.25]); });
  }
  function ridge(color, base, tall, seed, step) {
    var p = [0, H]; for (var x = -step, i = 0; x < W + step * 2; x += step, i++) p.push(x, base - tall * (i % 2 ? 0.55 + hash(seed + i) * 0.45 : 0.08 + hash(seed + i) * 0.25)); p.push(W, H); shape(color, p);
  }
  function X(x) { return L.ox + x * u; }
  function Y(y) { return L.oy + y * u; }
  function flame(x, y, size, t) { [[RED, 1], [OCHRE, 0.68], ['#FFE3A0', 0.38]].forEach(function (f, n) { for (var i = -1; i < 2; i++) { var h = size * f[1] * (i ? 0.7 : 1.15) * (0.85 + 0.15 * Math.sin(t * 9 + i * 2 + n)), w = size * 0.3 * (0.5 + f[1] * 0.5), cx = x + i * size * 0.32; ctx.fillStyle = f[0]; ctx.beginPath(); ctx.moveTo(cx - w, y); ctx.quadraticCurveTo(cx - w, y - h * 0.5, cx, y - h); ctx.quadraticCurveTo(cx + w, y - h * 0.5, cx + w, y); ctx.fill(); } }); }
  function plate(x, y, r, dirty) { disc(dirty ? '#B9A88C' : PALE, x, y, r, r * 0.42); disc(dirty ? '#8A6A45' : '#D5E0E4', x, y - r * 0.05, r * 0.62, r * 0.24); }

  // The things around the camp that never move, 100 across
  var PLACES = {
    board: function () {
      box('#5E3D24', -42, -8, 10, 44, 2); box('#5E3D24', 32, -8, 10, 44, 2); box('#8A5A30', -52, -18, 104, 16, 5); path('#D9A25A', 'M-34 -28H26L34 -18H-42Z');
      path(MIST, 'M2 -36L34 -30L34 -25L2 -28Z'); box(DARK, 32, -33, 18, 8, 4);
    },
    wood: function () {
      [[-36, 22], [-10, 22], [16, 22], [-23, 2], [3, 2], [-10, -18]].forEach(function (p) { disc('#5E3D24', p[0], p[1], 14); disc('#D9A25A', p[0], p[1], 9.5); disc(RUST, p[0], p[1], 4); });
      box('#5E3D24', 32, 8, 26, 28, 4); disc('#D9A25A', 45, 9, 13, 5); line('#8A5A30', 6, 'M46 6L58 -34'); path(MIST, 'M34 -2L38 -14L54 -8L50 6Z');
    },
    wash: function () { path('#8A5A30', 'M-40 -14H40L33 34H-33Z'); line(DARK, 5, 'M-37 6H37'); disc('#5E3D24', 0, -14, 40, 12); disc('#5F8FA6', 0, -13, 33, 8.5); disc(PALE, -10, -15, 8, 4); disc(PALE, 4, -13, 6, 3); disc(PALE, 14, -16, 5, 2.6); },
    trash: function () { path(SLATE, 'M-34 -22H34L28 36H-28Z'); line(MIST, 4, 'M-17 -12L-14 27M0 -12V27M17 -12L14 27'); box(MIST, -40, -30, 80, 11, 5); at(38, 14, 1, 1.25, function () { box(MIST, -26, -5, 52, 11, 5); box(SLATE, -8, -12, 16, 8, 3); }); },

    steak: function () { box('#5B6F7B', -44, -10, 88, 46, 7); box(MIST, -50, -26, 100, 20, 7); box(SLATE, -16, -34, 32, 10, 4); at(0, 12, 0.62, 0, function () { food('steak', 0, 0, true); }); },
    chili: function () { box('#5E3D24', -40, 14, 10, 24, 2); box('#5E3D24', 30, 14, 10, 24, 2); box('#8A5A30', -48, 6, 96, 12, 4); at(0, -18, 0.82, 0, function () { food('chili', 0.3, 0, true); }); line(MIST, 6, 'M14 -38L34 -58'); },
    creek: function () { line('#8A5A30', 5, 'M-46 30L22 -44'); line(PALE, 1.6, 'M22 -44L30 2'); disc(RED, 30, 4, 5); }
  };
  function crate(name) { box('#5E3D24', -46, -20, 92, 16, 3); at(0, -26, 0.74, 0, function () { food(name, 0, 0, true); }); box('#8A5A30', -48, -8, 96, 44, 4); box('#6E4524', -48, 10, 96, 5); box('#5E3D24', -48, -8, 9, 44, 2); box('#5E3D24', 39, -8, 9, 44, 2); }
  var NAMES = { trash: 'Trash', board: 'Shuck', wood: 'Chop wood', wash: 'Wash', creek: 'Catch trout', sausage: 'Sausages', beans: 'Beans', corn: 'Corn', steak: 'Steaks', chili: 'Chili' };

  function backdrop(s) {
    var m = SIM.MAPS[s.map], menu = s.menu(), keep = ctx, C = land(s); back = back || document.createElement('canvas'); back.width = W * ratio; back.height = H * ratio; ctx = back.getContext('2d'); ctx.scale(ratio, ratio);
    ctx.fillStyle = C.sky; ctx.fillRect(0, 0, W, H);
    for (var i = 0; C.stars && i < 70; i++) { ctx.globalAlpha = 0.25 + hash(i + 9) * 0.6; disc(CREAM, hash(i) * W, hash(i + 200) * L.road * 0.8, 0.7 + hash(i + 50) * 0.8); }
    ctx.globalAlpha = 1;
    var tall = Math.min(L.road, u * 5), wide = Math.max(70, W / 9);
    scenery(C, tall, wide);
    shape(C.lip, [0, L.road - 8, W, L.road - 12, W, H, 0, H]); shape(C.ground, [0, L.road - 3, W, L.road - 7, W, H, 0, H]);
    shape(C.low, [0, L.road + 15, W * 0.5, L.road + 18, W, L.road + 13, W, H, 0, H]);
    // Worn ground between everything
    disc(C.worn, X(m.fire.x), Y(m.fire.y + (s.map === 'tall' ? 1.5 : 0.8)), u * (s.map === 'tall' ? 4.9 : 6.6), u * (s.map === 'tall' ? 4.6 : 2.7));
    var c = m.places.creek.at, cx = X(c[0]), cy = Y(c[1]);
    path(C.lip, 'M' + (cx - u * 1.5) + ' ' + H + 'Q' + (cx - u * 1.3) + ' ' + (cy - u * 0.75) + ' ' + (cx + u * 0.5) + ' ' + (cy - u * 0.7) + 'Q' + (cx + u * 2) + ' ' + (cy - u * 0.9) + ' ' + (W + 40) + ' ' + (cy - u * 0.8) + 'V' + H + 'Z');
    path('#3F6E85', 'M' + (cx - u * 1.3) + ' ' + H + 'Q' + (cx - u * 1.1) + ' ' + (cy - u * 0.55) + ' ' + (cx + u * 0.5) + ' ' + (cy - u * 0.5) + 'Q' + (cx + u * 2) + ' ' + (cy - u * 0.7) + ' ' + (W + 40) + ' ' + (cy - u * 0.6) + 'V' + H + 'Z');
    ctx.lineCap = 'round'; [[-0.5, 0.1], [0.35, -0.2], [0.8, 0.25]].forEach(function (p) { line('#7FA9BA', 2, 'M' + (cx + p[0] * u) + ' ' + (cy + p[1] * u) + 'h' + 0 + 'L' + (cx + (p[0] + 0.4) * u) + ' ' + (cy + p[1] * u)); }); ctx.lineCap = 'butt';
    Object.keys(m.places).forEach(function (name) {
      // The high country's stations aren't carried up until their level
      if ((name === 'steak' || name === 'chili') && menu.indexOf(name) < 0) return;
      var p = m.places[name].at, open = name === 'creek' ? menu.indexOf('trout') >= 0 : name === 'board' ? menu.indexOf('corn') >= 0 : !SIM.FOODS[name] || menu.indexOf(name) >= 0;
      ctx.globalAlpha = open ? 1 : 0.32;
      at(X(p[0]), Y(p[1]), u * 0.0165, 0, function () { outlined(PLACES[name] || function () { crate(name); }); });
      if (open) label(NAMES[name], X(p[0]), Y(p[1]) + u * 0.6 + 12); ctx.globalAlpha = 1;
    });
    ctx = keep;
  }
  // The horizon, a landmark and what grows there
  function scenery(C, tall, wide) {
    var road = L.road, i, x, high = tall * (C.shape === 'walls' || C.shape === 'spires' ? 1.25 : 1);
    // High in the sky, above the trucks and their orders
    var sx = W * 0.76, sy = Math.max(L.top + 40, road - tall - u * 1.6), r = Math.max(16, u * 0.55);
    if (C.mark === 'moon') { disc(CREAM, sx, sy, r); disc(C.sky, sx + r * 0.45, sy - r * 0.2, r * 0.85); }
    if (C.mark === 'sun') disc('#F0C46A', sx, sy + r, r * 1.3);
    function flat(color, base, h, seed, step) {
      var p = [0, H], x, i;
      for (x = -step, i = 0; x < W + step * 2; x += step, i++) { var k = h * (0.35 + hash(seed + i) * 0.65); p.push(x + step * 0.12, base - k, x + step * 0.68, base - k, x + step * 0.85, base - h * 0.12, x + step, base - h * 0.12); }
      p.push(W, H); shape(color, p);
    }
    function round(color, base, h, seed, step) {
      ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, base - h * 0.4);
      for (var x = 0, i = 0; x < W; x += step, i++) ctx.quadraticCurveTo(x + step * 0.5, base - h * (0.5 + hash(seed + i) * 0.7), x + step, base - h * 0.3);
      ctx.lineTo(W, H); ctx.fill();
    }
    [[C.far, road - high * 0.08, high * 0.62, 3, wide], [C.near, road - high * 0.02, high * 0.38, 40, wide * 0.8]].forEach(function (g, n) {
      if (C.shape === 'mesa') flat(g[0], g[1], g[2], g[3], g[4] * 1.5);
      else if (C.shape === 'walls') flat(g[0], g[1], g[2] * 1.15, g[3] + 7, g[4] * 0.75);
      else if (C.shape === 'hills') round(g[0], g[1], g[2], g[3], g[4] * 1.4);
      else if (C.shape === 'dunes') round(g[0], g[1], g[2] * 0.6, g[3], g[4] * 2.6);
      else if (C.shape === 'spires') { round(g[0], g[1], g[2] * 0.25, g[3], g[4]); for (var k = 0, x = g[4] * (n ? 0.7 : 0.2); x < W; x += g[4] * 1.3, k++) { var h = g[2] * (0.55 + hash(g[3] + k) * 0.5), w = g[4] * 0.16; shape(g[0], [x - w, g[1], x - w * 0.6, g[1] - h * 0.7, x - w, g[1] - h * 0.75, x - w * 0.5, g[1] - h, x + w * 0.6, g[1] - h * 0.96, x + w * 0.4, g[1] - h * 0.7, x + w, g[1]]); } }
      else {
        ridge(g[0], g[1], g[2] * (C.shape === 'alps' ? 1.3 : 1), g[3], g[4] * (C.shape === 'alps' ? 1.4 : 1));
        if (C.shape === 'alps' && !n) { // Snow on the far tops, along the same points ridge() used
          var step = g[4] * 1.4; for (var px = -step, m = 0; px < W + step * 2; px += step, m++) if (m % 2) { var top = g[1] - g[2] * 1.3 * (0.55 + hash(g[3] + m) * 0.45), L1 = g[1] - g[2] * 1.3 * (0.08 + hash(g[3] + m - 1) * 0.25), R1 = g[1] - g[2] * 1.3 * (0.08 + hash(g[3] + m + 1) * 0.25); shape(PALE, [px, top, px + step * 0.24, top + (R1 - top) * 0.24, px + step * 0.06, top + (R1 - top) * 0.17, px - step * 0.08, top + (L1 - top) * 0.26, px - step * 0.22, top + (L1 - top) * 0.22]); }
        }
      }
    });
    if (C.mark === 'cross') { var gap4 = wide * 1.4, m4 = 1; while (-gap4 + (m4 + 2) * gap4 < W * 0.35) m4 += 2; // In the snow of a far peak, not up in the sky
      var cx = -gap4 + m4 * gap4, a = high * 0.085, cy = road - high * 0.08 - high * 0.62 * 1.3 * (0.55 + hash(3 + m4) * 0.45) + a * 0.9; shape(PALE, [cx - a * 0.22, cy, cx + a * 0.22, cy, cx + a * 0.22, cy + a, cx + a, cy + a, cx + a, cy + a * 1.4, cx + a * 0.22, cy + a * 1.4, cx + a * 0.22, cy + a * 3, cx - a * 0.22, cy + a * 3, cx - a * 0.22, cy + a * 1.4, cx - a, cy + a * 1.4, cx - a, cy + a, cx - a * 0.22, cy + a]); }
    if (C.mark === 'arch') { var ax = W * 0.3, ah = high * 0.95, aw = ah * 0.85; path('#5A231C', 'M' + (ax - aw * 0.75) + ' ' + road + 'Q' + (ax - aw * 0.8) + ' ' + (road - ah * 1.15) + ' ' + ax + ' ' + (road - ah) + 'Q' + (ax + aw * 0.8) + ' ' + (road - ah * 1.05) + ' ' + (ax + aw * 0.7) + ' ' + road + 'L' + (ax + aw * 0.4) + ' ' + road + 'Q' + (ax + aw * 0.45) + ' ' + (road - ah * 0.72) + ' ' + ax + ' ' + (road - ah * 0.68) + 'Q' + (ax - aw * 0.45) + ' ' + (road - ah * 0.7) + ' ' + (ax - aw * 0.42) + ' ' + road + 'Z'); }
    if (C.mark === 'lake') { var ly = road - tall * 0.2; box('#4F7F96', 0, ly, W, road - ly, 0); ctx.globalAlpha = 0.7; for (i = 0; i < W / 70; i++) box(PALE, i * 70 + hash(i + 31) * 40, ly + 4 + hash(i + 33) * (tall * 0.12), 10 + hash(i + 35) * 18, 2, 1); ctx.globalAlpha = 1; }
    if (C.mark === 'boulders') for (i = 0, x = 30; x < W; x += 120 + hash(i + 3) * 90, i++) outlined(function () { var s = tall * (0.12 + hash(i + 8) * 0.12); disc('#9AA4A6', x, road - 8 - s * 0.4, s, s * 0.7); disc('#7B878B', x + s * 0.8, road - 6 - s * 0.2, s * 0.6, s * 0.45); });
    var gap = C.plant === 'thick' ? 28 : C.plant === 'cactus' || C.plant === 'dead' ? 120 : C.plant === 'aspen' ? 40 : C.plant === 'reed' ? 34 : 46;
    for (i = 0; i < W / gap; i++) plant(C, i * gap + hash(i + 5) * gap * 0.55, road - 6 + hash(i) * 4, tall * (0.2 + hash(i + 70) * 0.14), i);
  }
  function plant(C, x, y, h, i) {
    if (C.plant === 'pine' || C.plant === 'thick') return tree(x, y, C.plant === 'thick' ? h * 1.35 : h, C.tree);
    outlined(function () {
      if (C.plant === 'aspen') { box(PALE, x - h * 0.03, y - h * 0.7, h * 0.06, h * 0.72); disc(i % 3 ? C.tree : '#E0A23A', x, y - h * 0.8, h * 0.2, h * 0.34); }
      else if (C.plant === 'cactus') { var w = h * 0.13; box(C.tree, x - w / 2, y - h, w, h, w / 2); box(C.tree, x - w * 2, y - h * 0.72, w, h * 0.34, w / 2); box(C.tree, x - w * 2, y - h * 0.46, w * 2, w, w / 2); box(C.tree, x + w, y - h * 0.86, w, h * 0.36, w / 2); box(C.tree, x, y - h * 0.58, w * 2, w, w / 2); }
      else if (C.plant === 'dead') { ctx.lineCap = 'round'; line(C.tree, Math.max(2.5, h * 0.06), 'M' + x + ' ' + y + 'L' + (x + h * 0.05) + ' ' + (y - h * 0.8) + 'M' + (x + h * 0.03) + ' ' + (y - h * 0.45) + 'L' + (x - h * 0.28) + ' ' + (y - h * 0.75) + 'M' + (x + h * 0.04) + ' ' + (y - h * 0.6) + 'L' + (x + h * 0.3) + ' ' + (y - h * 0.9)); ctx.lineCap = 'butt'; }
      else { ctx.lineCap = 'round'; for (var k = -1; k <= 1; k++) line('#75895A', 3, 'M' + (x + k * 6) + ' ' + y + 'L' + (x + k * 10) + ' ' + (y - h * (0.5 - Math.abs(k) * 0.12))); box('#8A5A30', x - 3, y - h * 0.56, 6, h * 0.14, 3); ctx.lineCap = 'butt'; }
    });
  }
  function label(string, x, y) { var size = Math.max(13, Math.min(17, u * 0.36)); x = Math.max(ctxWide(string, size) / 2 + 4, Math.min(W - ctxWide(string, size) / 2 - 4, x)); y = Math.min(y, H - 5); ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = '#3A2814'; ctx.textAlign = 'center'; ctx.strokeText(string, x, y); ctx.fillStyle = CREAM; ctx.fillText(string, x, y); }
  function ctxWide(string, size) { ctx.font = '700 ' + size + 'px Rokkitt, Rockwell, serif'; return ctx.measureText(string).width; }

  // The camp sits at the bottom of the screen, as big as it fits. Spare room goes to the sky.
  function size(canvas, w, h, dpr, area, s) {
    W = w; H = h; ratio = dpr; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); ctx = canvas.getContext('2d');
    var m = SIM.MAPS[s.map], tall = area.bottom - area.top - (s.map === 'tall' ? 26 : 0); u = Math.min(w / m.w, tall / m.h, 68);
    var spare = tall - u * m.h;
    L = { top: area.top, ox: (w - u * m.w) / 2, oy: area.bottom - u * m.h - Math.min(spare * 0.35, 60), spot: u * m.fire.wide / 1.06, x: 0, wide: s.map === 'wide' };
    L.x = X(m.fire.x); L.road = Y(m.road); L.grate = Y(m.fire.y + 0.3); L.ground = Y(m.fire.y + 1.02); L.sx = function (i) { return L.x + (i - 1.5) * L.spot * 1.06; };
    backKey = '';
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
    var x = X(r.x), y = Y(r.y), k = u * 0.0135;
    if (r.state === 'eyes') { if (t % 1.1 > 0.12) { disc(DARK, x, y - 14, 17, 12); disc('#FFE3A0', x - 7, y - 14, 4.5); disc('#FFE3A0', x + 7, y - 14, 4.5); disc(DARK, x - 7, y - 14, 1.6); disc(DARK, x + 7, y - 14, 1.6); } return; }
    var way = (r.state === 'running' ? 1 : -1) * r.side, step = Math.sin(t * (r.state === 'running' ? 26 : 11)) * 5;
    ctx.save(); ctx.translate(x, y - (r.state === 'running' ? Math.abs(Math.sin(t * 13)) * 9 : 0)); ctx.scale(way * k, k);
    outlined(function () {
      path('#5B6F7B', 'M-38 -26Q-70 -34 -78 -58Q-60 -66 -50 -50Q-42 -40 -30 -36Z'); line(DARK, 7, 'M-72 -45L-58 -58M-58 -34L-48 -48');
      box(DARK, -30 + step, -14, 9, 16, 4); box(DARK, 16 - step, -14, 9, 16, 4); disc('#8FA3AB', -4, -28, 36, 21); box(DARK, -16 - step, -14, 9, 16, 4); box(DARK, 27 + step, -14, 9, 16, 4);
      shape('#5B6F7B', [24, -52, 28, -70, 40, -56]); shape('#5B6F7B', [46, -56, 56, -69, 59, -50]);
      path('#B3C5CE', 'M20 -40Q24 -60 42 -59Q60 -58 72 -34Q58 -22 40 -23Q22 -24 20 -40Z'); path(DARK, 'M30 -48Q44 -54 60 -44L58 -36Q44 -42 32 -38Z'); disc(DARK, 71, -34, 4.5);
    });
    disc(PALE, 46, -44, 3.2); if (r.food) at(76, -26, 0.5, 0.2, function () { food(r.food, 1, 0); }); ctx.restore();
  }

  // What's piled in the trash can, and how close it is to bringing the bear
  function rubbish(s, t, calm) {
    var p = SIM.MAPS[s.map].places.trash.at, x = X(p[0]), y = Y(p[1]), k = u * 0.0165;
    if (s.trash) at(x, y, k, 0, function () {
      outlined(function () { [['#8A5A30', -15, -34, 15], ['#D99A8A', 12, -36, 14], ['#75895A', -2, -47, 13], ['#D9A25A', 6, -59, 12]].slice(0, s.trash).forEach(function (b) { disc(b[0], b[1], b[2], b[3], b[3] * 0.75); }); });
      if (s.trash >= SIM.TRASH - 1 && !calm) for (var i = 0; i < 3; i++) disc(DARK, Math.sin(t * (5 + i) + i * 2) * 34, -62 + Math.cos(t * (4 + i)) * 16, 3.5);
    });
    var z = 17, label = s.trash + '/' + SIM.TRASH; ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = DARK; ctx.font = '800 ' + z + 'px Rokkitt, Rockwell, serif'; ctx.textAlign = 'center';
    if (s.trash) { ctx.strokeText(label, x, y - u * 1.15); words(label, x, y - u * 1.15, z, s.trash >= SIM.TRASH - 1 ? '#FF9A7F' : CREAM, 800); }
  }

  function bear(b, t, calm) {
    var x = X(b.x), y = Y(b.y);
    if (b.state === 'eyes') {
      if (t % 1.3 > 0.12) { disc(DARK, x, y - 30, 27, 21); [-10, 10].forEach(function (d) { disc('#FFE3A0', x + d, y - 33, 6.5); disc(DARK, x + d, y - 33, 2.4); }); }
      words('!', x, y - 62, 30, '#FF9A7F', 800); return;
    }
    var way = b.state === 'leaving' ? 1 : -1, step = calm ? 0 : Math.sin(t * 9) * 7, k = u * 0.0175;
    ctx.save(); ctx.translate(x, y); ctx.scale(way * k, k);
    outlined(function () {
      box('#3F2A1A', -44 + step, -26, 19, 28, 8); box('#3F2A1A', 22 - step, -26, 19, 28, 8);
      disc('#5E3D24', -6, -52, 55, 36); disc('#5E3D24', -30, -66, 30, 26); box('#5E3D24', -30 - step, -26, 20, 28, 8); box('#5E3D24', 34 + step, -28, 20, 30, 8);
      disc('#5E3D24', 40, -92, 11); disc('#5E3D24', 68, -92, 11); disc('#5E3D24', 52, -70, 27, 25); disc('#C9A26B', 72, -62, 16, 12); disc(DARK, 85, -66, 6);
    });
    disc(PALE, 58, -78, 5); disc(DARK, 60, -78, 2.6); line(DARK, 3.5, 'M50 -87L66 -82M68 -55H82');
    ctx.restore();
  }

  // A side-by-side, about 140 long, facing right, wheels on 0: open roll cage, two helmets, fat tires and a whip flag
  function buggy(b, t, calm) {
    var lane = Y(SIM.MAPS[b.map].lane), way = -b.side, k = u * 0.0145;
    if (b.t < SIM.BUGGY.warn) { // Headlights at the edge, and where it's going to drive
      var from = b.side < 0 ? 0 : W, flash = calm || t % 0.36 < 0.22;
      ctx.save(); ctx.globalAlpha = 0.5; ctx.setLineDash([u * 0.35, u * 0.3]); line(PALE, 3, 'M0 ' + (lane - u * 0.3) + 'H' + Math.round(W) + 'M0 ' + (lane + u * 0.18) + 'H' + Math.round(W)); ctx.setLineDash([]);
      ctx.globalAlpha = flash ? 0.6 : 0.3; shape('#FFE3A0', [from, lane - u * 0.55, from + way * u * 2.6, lane - u * 1.0, from + way * u * 2.6, lane + u * 0.35, from, lane - u * 0.25]); ctx.restore();
      var sx = from + way * u * 0.6; outlined(function () { disc(flash ? RED : OCHRE, sx, lane - u * 0.4, u * 0.42); }); words('!', sx, lane - u * 0.19, u * 0.66, PALE, 800);
      return;
    }
    var bob = calm ? 0 : Math.sin(t * 31) * 2.5;
    ctx.save(); ctx.translate(X(b.x), lane); ctx.scale(way * k, k);
    outlined(function () {
      line(DARK, 3, 'M-60 ' + (-44 + bob) + 'Q-70 -90 -86 -108'); shape(RED, [-86, -108, -112, -100, -84, -92]);
      ctx.save(); ctx.translate(0, bob);
      // Heads first, so the cage goes round them
      [[-22, OCHRE], [12, PALE]].forEach(function (h) { box(NIGHT, h[0] - 11, -72, 22, 30, 8); disc(h[1], h[0], -78, 13); box(DARK, h[0], -82, 14, 8, 3); });
      line('#5B6F7B', 7, 'M-44 -44L-34 -100H26L52 -46M-8 -100V-44M-34 -100L-8 -48');
      path('#D9482F', 'M-68 -20L-66 -48L-44 -54L-36 -42H34L44 -52L68 -42L72 -22Z');
      box(DARK, 58, -44, 12, 9, 3);
      ctx.restore();
      [-48, 50].forEach(function (x) { at(x, -20, 1, calm ? 0 : b.x * u / 20, function () { disc(DARK, 0, 0, 24); for (var i = 0; i < 8; i++) at(0, 0, 1, i * TAU / 8, function () { box(DARK, -5, -29, 10, 9, 2); }); disc(MIST, 0, 0, 10); line(DARK, 4, 'M-9 0H9M0 -9V9'); }); });
    });
    disc('#FFE3A0', 66, -40 + bob, 5); ctx.restore();
    for (var i = 0; i < 4 && !calm; i++) { ctx.globalAlpha = 0.4 - i * 0.08; disc('#C9A26B', X(b.x) - way * u * (1.1 + i * 0.45), lane - u * (0.1 + (i % 2) * 0.18), u * (0.22 + i * 0.07)); } ctx.globalAlpha = 1;
  }
  function snowfall(t, calm) {
    ctx.globalAlpha = 0.75;
    for (var i = 0; i < 70; i++) { var down = (hash(i + 3) * H + (calm ? 0 : t * (24 + hash(i + 4) * 30))) % H; disc(PALE, (hash(i + 7) * W + (calm ? 0 : Math.sin(t * 0.8 + i) * 12)), down, 1 + hash(i + 8) * 1.4); }
    ctx.globalAlpha = 1;
  }
  // Lights out: the camp is drawn as usual, then covered in dark with the light cut out of it
  function darkness(s, t) {
    night = night || document.createElement('canvas'); var w = Math.ceil(W / 2), h = Math.ceil(H / 2); if (night.width !== w || night.height !== h) { night.width = w; night.height = h; }
    var n = night.getContext('2d'); n.setTransform(0.5, 0, 0, 0.5, 0, 0); n.globalCompositeOperation = 'source-over'; n.clearRect(0, 0, W, H); n.fillStyle = 'rgba(4,8,14,0.76)'; n.fillRect(0, 0, W, H); n.globalCompositeOperation = 'destination-out';
    function light(x, y, r, much) { var g = n.createRadialGradient(x, y, r * 0.35, x, y, r); g.addColorStop(0, 'rgba(0,0,0,' + much + ')'); g.addColorStop(1, 'rgba(0,0,0,0)'); n.fillStyle = g; n.fillRect(x - r, y - r, r * 2, r * 2); }
    light(L.x + s.wind * u * 0.8, L.grate, u * (2.2 + s.fire / 17), 1);
    s.cooks.forEach(function (c) { light(X(c.x), Y(c.y) - u * 0.6, u * 2, 0.95); });
    s.slots.forEach(function (x, i) { var k = x.truck; if (k) light(X(s.slotX(i)), L.road - u * 0.7, u * 2, k.state === 'waiting' ? 0.85 : 0.6); });
    if (s.buggy) light(s.buggy.t < SIM.BUGGY.warn ? (s.buggy.side < 0 ? 0 : W) : X(s.buggy.x), Y(SIM.MAPS[s.map].lane) - u * 0.5, u * 2.4, 1);
    // The bear's and raccoons' eyes show in any dark
    s.raccoons.forEach(function (r) { light(X(r.x), Y(r.y) - u * 0.3, u * 0.9, 0.9); }); if (s.bear) light(X(s.bear.x), Y(s.bear.y) - u * 0.6, u * 1.3, 0.9);
    ctx.drawImage(night, 0, 0, W, H);
  }

  // A cook, about 100 tall, with feet at 0,0
  function cook(c, n, t, calm) {
    var x = X(c.x), y = Y(c.y), step = c.moving ? Math.sin(t * 19 + n) : 0, busy = c.need > 0.05 && !c.moving, bob = calm ? 0 : c.moving ? -Math.abs(step) * 5 : busy ? Math.sin(t * 24) * 2.5 : Math.sin(t * 2.6 + n) * 1.2, h = c.hand;
    ctx.fillStyle = 'rgba(17,27,34,0.35)'; ctx.beginPath(); ctx.ellipse(x, y, u * 0.42, u * 0.14, 0, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(x, y);
    if (c.down > 0) { ctx.translate(c.face * u * 0.7, -u * 0.34); ctx.rotate(-c.face * TAU / 4); bob = 0; }
    ctx.scale(c.face * u * 0.0168, u * 0.0168);
    outlined(function () {
      box(DARK, -15 + step * 9, -22, 13, 23, 4); box(DARK, 3 - step * 9, -22, 13, 23, 4);
      ctx.save(); ctx.translate(0, bob);
      box(SHIRTS[n], -20, -62, 40, 44, 12); path(CREAM, 'M-8 -52H19V-24Q19 -18 12 -18H-2Q-8 -18 -8 -24Z');
      disc('#D9A273', 3, -72, 15.5); disc('#5E3D24', -5, -77, 14, 9); disc('#D9A273', 7, -69, 11.5);
      box(n % 2 ? RUST : NIGHT, -19, -86, 47, 7, 3.5); path(n % 2 ? RUST : NIGHT, 'M-12 -84Q-10 -104 3 -103Q17 -104 18 -84Z'); box(OCHRE, -12, -89, 31, 5);
      ctx.restore();
    });
    ctx.translate(0, bob); disc(DARK, 11, -71, 2); disc(DARK, 17, -71, 2);
    if (h) at(30, -44, 1, 0, function () {
      if (h.kind === 'log') outlined(function () { box('#5E3D24', -30, -9, 60, 19, 9); disc('#D9A25A', 27, 0.5, 6, 9); });
      else if (h.kind === 'dirty') outlined(function () { for (var i = 0; i < h.n; i++) plate(0, 10 - i * 7, 27, true); });
      else { if (h.plated) outlined(function () { plate(0, 14, 36); }); at(0, h.plated ? -4 : 0, 0.66, 0, function () { food(h.food, h.done, 0); }); if (h.food === 'corn' && !h.prepped) outlined(function () { path('#5F7247', 'M-32 6Q-10 -22 32 -2Q12 20 -32 6Z'); }); }
    });
    ctx.save(); ctx.scale(c.face, 1); outlined(function () { disc('#D9A273', c.face * 15, -34, 6.5); disc('#D9A273', c.face * (h ? 40 : 21), h ? -31 : -36, 6.5); }); ctx.restore();
    ctx.restore();
    if (c.down > 0) for (var i = 0; i < 3; i++) { var a = (calm ? 0 : t * 5) + i * TAU / 3; outlined(function () { disc('#FFE3A0', x + Math.cos(a) * u * 0.55, y - u * 1.15 + Math.sin(a) * u * 0.18, u * 0.09); }); }
    if (busy) { var r = u * 0.36, py = y - u * 2.15; ctx.lineWidth = r * 0.55; ctx.strokeStyle = DARK; ctx.beginPath(); ctx.arc(x, py, r, 0, TAU); ctx.stroke(); ctx.lineWidth = r * 0.36; ctx.strokeStyle = '#FFE3A0'; ctx.beginPath(); ctx.arc(x, py, r, -TAU / 4, -TAU / 4 + TAU * Math.min(1, c.work / c.need)); ctx.stroke(); }
  }

  function order(o, x, y, r) {
    ctx.save(); if (o.done) ctx.globalAlpha = 0.35; at(x, y, r / 58, 0, function () { food(o.food, 1, 0, true); }); ctx.restore();
    if (o.done) { ctx.lineCap = ctx.lineJoin = 'round'; line(NIGHT, r * 0.26, 'M' + (x - r * 0.45) + ' ' + y + 'L' + (x - r * 0.1) + ' ' + (y + r * 0.38) + 'L' + (x + r * 0.52) + ' ' + (y - r * 0.42)); ctx.lineCap = 'butt'; ctx.lineJoin = 'miter'; }
  }
  function words(string, x, y, size, color, weight, align) { ctx.font = (weight || 700) + ' ' + size + 'px Rokkitt, Rockwell, serif'; ctx.textAlign = align || 'center'; ctx.fillStyle = color; ctx.fillText(string, x, y); }


  function parked(s, i, t, calm) {
    var slot = s.slots[i], k = slot.truck, gap = SIM.MAPS[s.map].slots[s.slots.length], space = (gap[1] - gap[0]) * u, tw = Math.min(space * 0.92, u * 3.1), scale = tw / 216, cx = X(s.slotX(i));
    if (k) {
      var going = k.state === 'arriving' || k.state === 'leaving', off = 0, p;
      if (k.state === 'arriving') { p = 1 - Math.min(1, k.t / 1.2); off = -p * p * (cx + tw); }
      if (k.state === 'leaving') { p = Math.min(1, k.t / 1.1); off = p * p * (W - cx + tw); }
      var hurry = k.state === 'waiting' && k.patience < k.wait * 0.3, x = cx - TRUCKS[k.kind].long * scale / 2 + off, bob = calm ? 0 : going ? Math.sin(t * 17 + i) * 1.8 : hurry ? Math.sin(t * 34) * 1.4 : 0;
      truck(k.kind, x, L.road + 5, scale, (x / (25 * scale)) % TAU, bob, going ? 1 : 0);
      if (k.state === 'waiting' || k.state === 'eating' || (k.state === 'arriving' && k.t > 0.9)) {
        var r = Math.min(u * (L.wide ? 0.45 : 0.53), space * 0.95 / 4.9), n = k.orders.length, w = r * 2.25 * n + r * 0.4, h = r * 2.2 + 11, share = Math.max(0, k.patience / k.wait), by = L.road - 104 * scale - h / 2 - 5, shake = hurry && !calm ? Math.sin(t * 38) * 2 : 0;
        ctx.save(); ctx.translate(shake, 0);
        ctx.fillStyle = k.state === 'eating' ? OCHRE : hurry && t % 0.5 < 0.25 ? '#F2A68C' : CREAM; ctx.beginPath(); ctx.roundRect(cx - w / 2, by - h / 2, w, h, r * 0.5); ctx.moveTo(cx + 6, by + h / 2 - 1); ctx.lineTo(cx, by + h / 2 + 7); ctx.lineTo(cx - 6, by + h / 2 - 1); ctx.fill();
        k.orders.forEach(function (o, m) { order(o, cx + (m - (n - 1) / 2) * r * 2.25, by - 5, r); });
        if (k.state !== 'eating') { box(NIGHT, cx - w / 2 + 6, by + h / 2 - 13, w - 12, 8, 4); box(share < 0.3 ? RED : share < 0.6 ? OCHRE : '#7E9A5B', cx - w / 2 + 6, by + h / 2 - 13, Math.max(8, (w - 12) * share), 8, 4); }
        ctx.restore();
      }
    }
    if (slot.dirty) outlined(function () { for (var d = 0; d < slot.dirty; d++) plate(cx + tw * 0.36, L.road + u * 0.42 - d * u * 0.12, u * 0.36, true); });
  }
  function words(string, x, y, size, color, weight, align) { ctx.font = (weight || 700) + ' ' + size + 'px Rokkitt, Rockwell, serif'; ctx.textAlign = align || 'center'; ctx.fillStyle = color; ctx.fillText(string, x, y); }
  // Where a target is on screen
  function point(s, t) {
    if (t.type === 'grill') return { x: L.sx(t.i), y: L.grate - L.spot * 0.42 }; if (t.type === 'fire') return { x: L.x, y: L.ground - L.spot * 0.2 }; if (t.type === 'truck') return { x: X(s.slotX(t.i)), y: L.road + u * 0.1 };
    if (t.type === 'raccoon') { var r = s.raccoons.find(function (r) { return r.id === t.id; }); return r ? { x: X(r.x), y: Y(r.y) - u * 0.3 } : null; }
    if (t.type === 'walk') return { x: X(t.x), y: Y(t.y) }; var p = SIM.MAPS[s.map].places[t.type].at; return { x: X(p[0]), y: Y(p[1]) };
  }

  // Driving on: the camp just left slides away to the left, with the convoy driving off ahead of it
  var old = null, going = 0, from = 0, DRIVE = 1.3;
  function leave() { old = old || document.createElement('canvas'); var c = ctx.canvas; old.width = c.width; old.height = c.height; old.getContext('2d').drawImage(c, 0, 0); }
  function drive(skip) { going = skip || !old ? 0 : DRIVE; from = 0; }
  function driving(t) {
    if (going <= 0) return; if (from) going -= Math.min(0.1, Math.max(0, t - from)); from = t;
    var k = 1 - Math.max(0, going) / DRIVE, ease = k * k * (3 - 2 * k), edge = W * (1 - ease);
    if (edge > 1) ctx.drawImage(old, old.width - edge * ratio, 0, edge * ratio, old.height, 0, 0, edge, H);
    var scale = Math.min(u * 3.1, W * 0.3) / 216, at0 = W * 1.02 - ease * (W * 1.02 + 700 * scale);
    [0, 1, 2].forEach(function (n) { ctx.save(); ctx.translate(at0 + n * 235 * scale, L.road + 5); ctx.scale(-1, 1); truck(n, -TRUCKS[n].long * scale, 0, scale, (k * 40) % TAU, Math.sin(t * 17 + n) * 1.8, 0); ctx.restore(); });
  }
  // ui: { time, calm, mine: which cooks are played here, names: { cook: label }, pops, puffs, shake, hints, playing }
  function draw(s, ui) {
    var t = ui.time, i, C = land(s), key = s.map + s.menu().join() + place(s); rim = C.rim || PALE; if (key !== backKey) { backdrop(s); backKey = key; }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0); ctx.drawImage(back, 0, 0, W, H);
    ctx.save(); if (ui.shake) ctx.translate(Math.sin(t * 60) * ui.shake * 5, 0);
    var glow = Math.max(0.05, s.fire / 100) * (ui.calm ? 1 : 0.95 + Math.sin(t * 9) * 0.05), lx = L.x + s.wind * u * 0.8, reach = u * (3.2 + s.fire / 22), light = ctx.createRadialGradient(lx, L.grate, u * 0.3, lx, L.grate, reach);
    light.addColorStop(0, 'rgba(240,160,58,' + 0.55 * glow + ')'); light.addColorStop(0.5, 'rgba(224,140,48,' + 0.22 * glow + ')'); light.addColorStop(1, 'rgba(224,140,48,0)'); ctx.fillStyle = light; ctx.fillRect(0, 0, W, H);

    // Moving trucks pass behind parked ones
    s.slots.forEach(function (x, n) { if (x.truck && x.truck.state === 'leaving') parked(s, n, t, ui.calm); }); s.slots.forEach(function (x, n) { if (!x.truck || x.truck.state !== 'leaving') parked(s, n, t, ui.calm); });

    // Clean plates by the tub
    var tub = SIM.MAPS[s.map].places.wash.at, px = X(tub[0]) + u * 0.95, py = Y(tub[1]) + u * 0.45; px = Math.min(px, W - u * 0.4);
    outlined(function () { for (var d = 0; d < s.plates; d++) plate(px, py - d * u * 0.1, u * 0.32); }); words(s.plates, px, py - s.plates * u * 0.1 - u * 0.12, 17, s.plates ? CREAM : '#FF9A7F', 800);
    rubbish(s, t, ui.calm);
    s.sparks.forEach(function (f) { var p = point(s, { type: f.at }); flame(p.x, p.y + u * 0.4, u * (0.95 + f.t * 0.03), t); });

    // Where everyone is going
    s.cooks.forEach(function (c, n) { c.plan.forEach(function (g, order) { var p = point(s, g.type === 'fire' && c.hand && c.hand.kind === 'food' ? { type: 'grill', i: g.i || 0 } : g); if (!p) return; ctx.globalAlpha = ui.mine.indexOf(n) >= 0 ? (order ? 0.55 : 1) : 0.35; ctx.strokeStyle = ui.mine.indexOf(n) >= 0 ? PALE : SHIRTS[n]; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p.x, p.y, g.type === 'walk' ? u * 0.22 : u * (order ? 0.6 : 0.8), 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }); });

    var things = s.cooks.map(function (c, n) { return { y: c.y, paint: function () { cook(c, n, t, ui.calm); } }; }).concat(s.raccoons.map(function (r) { return { y: r.y, paint: function () { raccoon(r, t); } }; }));
    if (s.bear) things.push({ y: s.bear.y, paint: function () { bear(s.bear, t, ui.calm); } });
    things.push({ y: SIM.MAPS[s.map].fire.y + 0.9, paint: function () { hearth(s, t, ui); } });
    if (s.buggy) things.push({ y: SIM.MAPS[s.map].lane, paint: function () { s.buggy.map = s.map; buggy(s.buggy, t, ui.calm); } });
    things.sort(function (a, b) { return a.y - b.y; }).forEach(function (o) { o.paint(); });

    if (C.flakes) snowfall(t, ui.calm);
    if (C.dark) darkness(s, t);

    // Where the thing in your hands can go
    ui.hints.forEach(function (g) { var p = point(s, g); if (!p) return; var y = p.y - u * (g.type === 'truck' ? 0.55 : 0.95) - (ui.calm ? 0 : Math.abs(Math.sin(t * 5)) * 7), z = u * 0.24; outlined(function () { shape(OCHRE, [p.x - z, y - z, p.x + z, y - z, p.x, y + z * 0.6]); }); });
    // Which cook is yours, once there are several
    Object.keys(ui.names).forEach(function (n) { var c = s.cooks[n]; if (!c || (c.need > 0.05 && !c.moving)) return; var z = 15, x = X(c.x), y = Y(c.y) - u * 1.92; ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = DARK; ctx.font = '800 ' + z + 'px Rokkitt, Rockwell, serif'; ctx.textAlign = 'center'; ctx.strokeText(ui.names[n], x, y); words(ui.names[n], x, y, z, '#FFE3A0', 800); });
    ui.puffs.forEach(function (p) { ctx.globalAlpha = 0.5 * (1 - p.age / p.life); disc(p.color, p.x, p.y, p.r * (1 + p.age)); }); ctx.globalAlpha = 1;
    // The next trucks and what they'll want
    if (ui.playing && s.queue.length && s.queue[0].convoy <= s.convoy) {
      var q = L.wide ? Math.min(12, u * 0.33) : 12, nx = L.wide ? 14 : 60, ny = L.top + q + 2; if (!L.wide) words('Next', 16, ny + 6, 17, CREAM, 700, 'left');
      s.queue.slice(0, 3).filter(function (k) { return k.convoy <= s.convoy; }).forEach(function (k) {
        var wide = k.orders.length * q * 2.1 + 6; box(k.kind === 0 ? OCHRE : CREAM, nx, ny - q, wide, q * 2, q); k.orders.forEach(function (o, m) { at(nx + 3 + q * 1.05 + m * q * 2.1, ny, q / 62, 0, function () { food(o.food, 1, 0, true); }); });
        if (L.wide) ny += q * 2 + 4; else nx += wide + 6;
      });
    }
    ui.pops.forEach(function (p) { ctx.globalAlpha = Math.min(1, (p.life - p.age) * 3); var py = p.y - p.age * 34, z = 21; ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = DARK; ctx.font = '800 ' + z + 'px Rokkitt, Rockwell, serif'; ctx.textAlign = 'center'; var half = ctx.measureText(p.text).width / 2 + 6, x = Math.max(half, Math.min(W - half, p.x)); ctx.strokeText(p.text, x, py); words(p.text, x, py, z, p.color || '#FFE3A0', 800); }); ctx.globalAlpha = 1;
    ctx.restore();
    driving(t);
  }
  // A steak wants turning: a badge with an arrow going round
  function flipMe(x, y, r, late) {
    outlined(function () { disc(late ? RED : OCHRE, x, y, r); });
    ctx.lineCap = 'round'; ctx.strokeStyle = late ? PALE : NIGHT; ctx.lineWidth = r * 0.24; ctx.beginPath(); ctx.arc(x, y, r * 0.52, -TAU * 0.1, TAU * 0.62); ctx.stroke(); ctx.lineCap = 'butt';
    var a = TAU * 0.62, ex = x + Math.cos(a) * r * 0.52, ey = y + Math.sin(a) * r * 0.52; shape(late ? PALE : NIGHT, [ex - r * 0.34, ey + r * 0.04, ex + r * 0.12, ey - r * 0.38, ex + r * 0.28, ey + r * 0.2]);
  }
  function burner(x, y, z, hand, t, calm) {
    var r = z * 0.42 * (hand && !calm ? 1 + Math.sin(t * 5) * 0.05 : 1);
    outlined(function () {
      box(NIGHT, x - z * 0.07, y + r * 0.8, z * 0.14, z * 0.42 - r * 0.8, z * 0.03);
      disc(hand ? OCHRE : NIGHT, x, y, r); disc(hand ? NIGHT : SLATE, x, y, r * 0.78); disc(hand ? SLATE : NIGHT, x, y, r * 0.5);
    });
    if (!hand) return;
    ctx.save(); ctx.globalAlpha = 0.6; at(x, y, z / 158, 0, function () { food(hand.food, hand.done, 0, true); }); ctx.restore();
  }
  function hearth(s, t, ui) {
    var z = L.spot, i; flames(s, t, ui.calm);
    outlined(function () { [-1, 1].forEach(function (d) { line('#5B6F7B', z * 0.06, 'M' + (L.x + d * z * 2.08) + ' ' + L.ground + 'L' + (L.x + d * z * 2.08) + ' ' + L.grate); }); box('#5B6F7B', L.x - z * 2.16, L.grate - z * 0.03, z * 4.32, z * 0.1, z * 0.05); });
    // The grate glows with the fire
    for (i = 0; i < SIM.SPOTS; i++) box(mix(DARK, OCHRE, Math.min(1, s.heat(i) / 1.3)), L.sx(i) - z * 0.46, L.grate - z * 0.015, z * 0.92, z * 0.07, z * 0.03);
    // A burner for each spot. With food for the grill in your hands, the free ones light up and show it.
    var hand = ui.playing && ui.mine.map(function (n) { return s.cooks[n] && s.cooks[n].hand; }).find(function (h) { return h && h.kind === 'food' && h.prepped && !h.plated; });
    s.grill.forEach(function (item, n) {
      if (!item) return burner(L.sx(n), L.grate - z * 0.42, z, hand, t, ui.calm);
      var x = L.sx(n), stage = s.stage(item), wanted = stage !== 'raw' && stage !== 'burnt' && s.slots.some(function (_, k) { return s.wants(k, item.food); }), y = L.grate - z * 0.42 - (wanted && !ui.calm ? Math.abs(Math.sin(t * 5)) * z * 0.05 : 0);
      disc(stage === 'raw' || stage === 'burnt' ? 'rgba(17,27,34,0.78)' : wanted ? OCHRE : SLATE, x, y, z * 0.42); ring(x, y, z * 0.42, item, s);
      at(x, y, z / 158, 0, function () { food(item.food, item.done, stage === 'burnt' ? 1 : 0); });
      if (s.unflipped(n)) flipMe(x, y - z * 0.56 - (ui.calm ? 0 : Math.abs(Math.sin(t * 8)) * z * 0.08), z * 0.2, item.done > SIM.FLIP.late - 0.15 && (ui.calm || t % 0.3 < 0.15));
      if (item.n) { disc(NIGHT, x + z * 0.34, y + z * 0.26, z * 0.19); words('×' + item.n, x + z * 0.34, y + z * 0.34, Math.max(12, z * 0.25), CREAM, 800); }
      if (stage === 'burnt') { ctx.lineCap = 'round'; line(RED, z * 0.07, 'M' + (x + z * 0.2) + ' ' + (y - z * 0.4) + 'L' + (x + z * 0.38) + ' ' + (y - z * 0.22) + 'M' + (x + z * 0.38) + ' ' + (y - z * 0.4) + 'L' + (x + z * 0.2) + ' ' + (y - z * 0.22)); ctx.lineCap = 'butt'; }
    });
    // A spot the wind is helping gets a gold bar, bigger where it helps more, with sparks rising past it
    for (i = 0; i < SIM.SPOTS; i++) {
      var more = s.fire < 6 ? 0 : s.boost(i), x = L.sx(i); if (more < 0.05) continue;
      outlined(function () { box('#FFE3A0', x - z * (0.2 + more * 0.5), L.grate + z * 0.09, z * (0.4 + more), z * (0.05 + more * 0.1), z * 0.04); });
      for (var j = -1; j <= 1; j++) { var up = ui.calm ? 0.5 : (t * 1.4 + j * 0.37 + i * 0.21 + 2) % 1; disc('#FFE3A0', x + j * z * 0.24 + s.wind * up * z * 0.15, L.grate + z * (0.55 - up * 0.3), z * (0.025 + more * 0.06) * (1 - up * 0.5)); }
    }
  }

  // The whole camp on a canvas of its own, for the picture people share
  function photo(s, ui, w, h) {
    var was = { ctx: ctx, W: W, H: H, ratio: ratio, back: back, backKey: backKey, L: L, u: u }, c = document.createElement('canvas');
    back = null; try { size(c, w, h, 1, { top: 0, bottom: h - 4 }, s); draw(s, ui); } finally { ctx = was.ctx; W = was.W; H = was.H; ratio = was.ratio; back = was.back; backKey = was.backKey; L = was.L; u = was.u; }
    return c;
  }

  function hit(s, x, y) {
    var m = SIM.MAPS[s.map], wx = (x - L.ox) / u, wy = (y - L.oy) / u, best = null, least = Infinity, gap = m.slots[s.slots.length], room = (gap[1] - gap[0]) / 2;
    s.raccoons.forEach(function (r) { var d = Math.hypot(X(r.x) - x, Y(r.y) - u * 0.3 - y); if (r.state !== 'running' && d < Math.max(28, u * 0.85) && d < least) { least = d; best = { type: 'raccoon', id: r.id }; } }); if (best) return best;
    if (wy < m.serve + 0.25) { for (var i = 0; i < gap.length; i++) if (Math.abs(wx - gap[i]) < room) return { type: 'truck', i: i }; }
    var side = m.fire.wide * 2 + 0.1; if (Math.abs(wx - m.fire.x) < side && wy > m.fire.y - 1.15 && wy < m.fire.y + 1.35) return { type: wy < m.fire.y + 0.45 ? 'grill' : 'fire', i: Math.max(0, Math.min(3, Math.round((wx - m.fire.x) / m.fire.wide + 1.5))) };
    Object.keys(m.places).forEach(function (name) { if ((name === 'steak' || name === 'chili') && s.menu().indexOf(name) < 0) return; var p = m.places[name].at, d = Math.hypot(wx - p[0], wy - p[1]); if (d < Math.max(1.2, 24 / u) && d < least) { least = d; best = { type: name }; } });
    return best || { type: 'walk', x: wx, y: wy };
  }
  return { size: size, draw: draw, leave: leave, drive: drive, photo: photo, hit: hit, point: point, where: function () { return L; }, unit: function () { return u; } };
})();
