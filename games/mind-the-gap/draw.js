// All the pictures. Everything is drawn in trail units (40 to a cell) and scaled by the camera.
// The trucks, elk, cactus, tumbleweeds and outlines match the main Convoy game.
window.BAD_ROAD_DRAW = (function () {
  'use strict';
  var SIM = window.BAD_ROAD_SIM, PIECES = window.BAD_ROAD_PIECES, C = SIM.CELL;
  var ctx = null, env = window.BAD_ROAD_THEMES.alpine, TALL = 1080, WIDE = 1920; // The size of the map on screen.
  // What a driver can choose. A driver goes by the name of their color, so no two can share one.
  // [name, color, color of words on top of it, emoji for sharing]
  var PAINTS = [['Rust', '#A9672F', '#FBF6EA', '🟧'], ['Slate', '#3C5361', '#FBF6EA', '🟦'], ['Ochre', '#E0A23A', '#22333F', '🟨'], ['Sage', '#5F7A3C', '#FBF6EA', '🟩'],
    ['Plum', '#6B5196', '#FBF6EA', '🟪'], ['Cherry', '#94273F', '#FBF6EA', '🟥'], ['Teal', '#2B7F7C', '#FBF6EA', '🔷'], ['Rose', '#DE9596', '#22333F', '🌸']];
  var CARS = ['Compact', 'Wagon', 'Pickup', 'Cruiser'];
  // By seat. `dress` fills these in from a list of [car, paint].
  var NAMES = [], COLORS = [], INKS = [], EMOJI = [], LOOKS = [], SEATS = 8;
  function dress(looks) {
    looks.forEach(function (l, i) { var p = PAINTS[l[1]]; LOOKS[i] = l.slice(); NAMES[i] = p[0]; COLORS[i] = p[1]; INKS[i] = p[2]; EMOJI[i] = p[3]; });
  }
  // A real choice for every seat, with no color twice.
  function proper(looks) {
    return Array.isArray(looks) && looks.length === SEATS && looks.every(function (l, i) {
      return Array.isArray(l) && CARS[l[0]] && PAINTS[l[1]] && looks.every(function (o, j) { return i === j || Array.isArray(o) && o[1] !== l[1]; });
    });
  }
  // Whatever was saved, made up to a full set: a seat without a proper choice gets a color nobody has.
  function fill(saved) {
    var out = [], used = [], list = Array.isArray(saved) ? saved.slice(0, SEATS) : [];
    for (var i = 0; i < SEATS; i++) {
      var l = list[i];
      if (Array.isArray(l) && CARS[l[0]] && PAINTS[l[1]] && used.indexOf(l[1]) < 0) { out[i] = [l[0], l[1]]; used.push(l[1]); }
    }
    for (i = 0; i < SEATS; i++) if (!out[i]) for (var p = 0; p < PAINTS.length; p++) if (used.indexOf(p) < 0) { out[i] = [i % CARS.length, p]; used.push(p); break; }
    return out;
  }
  dress(fill());

  // [fill, stroke, stroke width, path]. Wheel centers are at `rear` and `front`, 25 above the ground.
  var MODELS = [
    { rear: 34, front: 130, tall: 0.5, parts: [['#111B22', 0, 0, 'M-8-74H-4Q1-74 1-69V-39Q1-34-4-34H-8Q-13-34-13-39V-69Q-13-74-8-74Z'], ['paint', 0, 0, 'M2-62 5-94Q5-97 9-97H94L103-66 148-62Q153-61 153-55V-42H162V-30H-4V-40H2Z'],
      ['#FBF6EA', 0, 0, 'M13-90H58V-68H11ZM66-90H89L96-68H66Z'], [0, '#22333F', 2.5, 'M62-94V-34M99-64V-34M4-63H60']] },
    { rear: 42, front: 180, tall: 0.47, parts: [['paint', 0, 0, 'M0-62 5-92H86V-95H146L156-66 204-62Q209-61 209-55V-42H216V-30H-5V-40H0Z'],
      ['#FBF6EA', 0, 0, 'M14-86H44V-69H11ZM49-86H79V-69H49ZM93-88H114V-67H93ZM119-88H141L148-67H119Z'], [0, '#22333F', 2.5, 'M86-92V-34M2-63H84M116.500-66V-34M150-64V-34']] },
    { rear: 42, front: 160, tall: 0.46, parts: [['paint', 0, 0, 'M0-62H84L87-88Q88-92 92-92H124Q128-92 130-89L148-63 188-58Q196-56 197-48V-30H201V-22H-4V-31H0Z'],
      ['#FBF6EA', 0, 0, 'M93-86H105V-64H91ZM109-86H123L138-64H109Z'], [0, '#22333F', 2.5, 'M85-61V-27M0-44H84'], ['#22333F', 0, 0, 'M4-100Q4-104 8-104H76Q80-104 80-100V-86H4Z'],
      [0, '#3C5361', 5, 'M2-84H82M12-84V-60M72-84V-60'], ['#3C5361', 0, 0, 'M24-79H62V-69H24Z']] },
    { rear: 38, front: 152, tall: 0.48, parts: [['paint', 0, 0, 'M0-40V-84Q0-96 12-96H136Q146-96 151-86L165-62 186-57Q193-55 193-47V-42H199V-30H-5V-40Z'],
      ['#FBF6EA', 0, 0, 'M12-88H48V-66H12ZM56-88H92V-66H56ZM112-88H136L149-64H112Z'], [0, '#22333F', 2.5, 'M102-93V-34M0-58H100M154-60V-34'], ['#22333F', 0, 0, 'M18-104H86V-97H18Z']] }
  ];
  MODELS.forEach(function (m) { m.parts.forEach(function (p) { p[3] = new Path2D(p[3]); }); });

  // Safari before 16 can't draw rounded boxes.
  if (!CanvasRenderingContext2D.prototype.roundRect) CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
    this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath();
  };
  function hash(n) { return Math.abs(Math.sin(n) * 43758.5453) % 1; }
  function shape(color, points) {
    ctx.fillStyle = color; ctx.beginPath();
    for (var i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath(); ctx.fill();
  }
  function disc(color, x, y, r) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
  function line(color, width, points) {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath();
    for (var i = 0; i < points.length; i += 4) { ctx.moveTo(points[i], points[i + 1]); ctx.lineTo(points[i + 2], points[i + 3]); }
    ctx.stroke();
  }

  // One rule, as in the main game: anything solid gets the same thin pale outline, and ground, water and far scenery stay flat.
  // `paint` runs twice: first everything is widened into one pale silhouette, then it draws as normal on top.
  var RIM = 3, rim = '#FBF6EA'; // Blue-grey on snow.
  function outlined(paint) {
    var full = ctx.getTransform(), unit = Math.hypot(full.a, full.b), own = ctx;
    function wide(draw, extra) {
      var t = own.getTransform(), color = own.strokeStyle, width = own.lineWidth, j = own.lineJoin;
      own.strokeStyle = rim; own.lineJoin = 'round';
      own.lineWidth = (extra ? width : 0) + RIM * 2 * unit / Math.hypot(t.a, t.b);
      draw();
      own.strokeStyle = color; own.lineWidth = width; own.lineJoin = j;
    }
    var stroke = ctx.stroke, rect = ctx.strokeRect;
    own.fill = function (path) { wide(function () { if (path) stroke.call(own, path); else stroke.call(own); }); };
    own.stroke = function (path) { wide(function () { if (path) stroke.call(own, path); else stroke.call(own); }, true); };
    own.fillRect = function (x, y, w, h) { wide(function () { rect.call(own, x, y, w, h); }); };
    try { paint(); } finally { delete own.fill; delete own.stroke; delete own.fillRect; }
    paint();
  }

  // ---------- Trucks ----------

  function wheel(x, y, spin) {
    ctx.save(); ctx.translate(x, y); ctx.scale(0.5, 0.5); ctx.rotate(spin);
    disc('#22333F', 0, 0, 25); disc('#111B22', 0, 0, 21.5);
    ctx.strokeStyle = '#8FA3AB'; ctx.lineWidth = 3.5; ctx.beginPath();
    for (var a = 0; a < 3; a++) { var c = Math.cos(a * Math.PI / 3) * 18, s = Math.sin(a * Math.PI / 3) * 18; ctx.moveTo(-c, -s); ctx.lineTo(c, s); }
    ctx.stroke(); disc('#FBF6EA', 0, 0, 10.5);
    ctx.restore();
  }
  // Headlights, on night stages.
  function lights(x, y, tilt, face) {
    if (!env.night) return;
    ctx.save(); ctx.translate(x, y); ctx.rotate(tilt); ctx.scale(face < 0 ? -1 : 1, 1);
    ctx.fillStyle = 'rgba(243,230,203,.13)';
    [[330, 70], [230, 44]].forEach(function (b) { ctx.beginPath(); ctx.moveTo(34, -4); ctx.lineTo(b[0], -b[1]); ctx.quadraticCurveTo(b[0] + 26, 0, b[0], b[1] * 0.75); ctx.lineTo(34, 5); ctx.fill(); });
    ctx.restore();
  }
  // `face` runs from -1 to 1 while a truck turns around.
  function truck(who, x, y, tilt, face, sink, spin) { vehicle(LOOKS[who][0], COLORS[who], x, y, tilt, face, sink, spin); }
  function vehicle(car, color, x, y, tilt, face, sink, spin) {
    var m = MODELS[car], mid = (m.rear + m.front) / 2, wide = SIM.BASE / (m.front - m.rear), f = Math.abs(face) < 0.15 ? 0.15 : face;
    ctx.save(); ctx.translate(x, y); ctx.rotate(tilt); ctx.scale(f, 1);
    ctx.save(); ctx.translate(0, SIM.REACH - 3 + SIM.WHEEL); ctx.scale(wide, m.tall); ctx.translate(-mid, 0);
    m.parts.forEach(function (p) {
      if (p[0]) { ctx.fillStyle = p[0] === 'paint' ? color : p[0]; ctx.fill(p[3]); }
      if (p[1]) { ctx.strokeStyle = p[1]; ctx.lineWidth = p[2]; ctx.stroke(p[3]); }
    });
    ctx.restore();
    var flip = face < 0;
    wheel(-SIM.BASE / 2, SIM.REACH - sink[flip ? 1 : 0], spin * (flip ? -1 : 1)); wheel(SIM.BASE / 2, SIM.REACH - sink[flip ? 0 : 1], spin * (flip ? -1 : 1));
    ctx.restore();
  }

  // ---------- Pieces ----------

  function rocky(points, cx, cy) { shape(env.rock[0], points); shape(env.rock[1], [cx - 24, cy + 4, cx - 10, cy - 14, cx + 14, cy - 12, cx + 4, cy + 4, cx - 10, cy + 10]); }
  function rolling(x, y, r, turn) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(turn);
    shape(env.rock[0], [-r, -4, -r * 0.6, -r * 0.8, 3, -r, r * 0.8, -r * 0.6, r, 4, r * 0.55, r * 0.85, -4, r, -r * 0.8, r * 0.6]);
    shape(env.rock[1], [-r * 0.6, -r * 0.7, 2, -r * 0.85, r * 0.4, -r * 0.2, -r * 0.4, 0]);
    ctx.restore();
  }
  function weed(x, y, r, turn) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(turn);
    disc('#C98529', 0, 0, r); ctx.strokeStyle = '#5A2A1D'; ctx.lineWidth = 2.2;
    for (var a = 0; a < 4; a++) { ctx.rotate(0.785); ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.42, 0, 0, 7); ctx.stroke(); }
    ctx.restore();
  }
  function cactus(x, y, k) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#2F5446'; ctx.lineWidth = 13 * k;
    ctx.beginPath(); ctx.moveTo(x, y - 6 * k); ctx.lineTo(x, y - 52 * k); ctx.stroke();
    ctx.lineWidth = 9 * k; ctx.beginPath();
    ctx.moveTo(x, y - 20 * k); ctx.lineTo(x + 15 * k, y - 20 * k); ctx.lineTo(x + 15 * k, y - 38 * k);
    ctx.moveTo(x, y - 27 * k); ctx.lineTo(x - 14 * k, y - 27 * k); ctx.lineTo(x - 14 * k, y - 43 * k); ctx.stroke();
  }
  function elk(x, y, face, step) {
    ctx.save(); ctx.translate(x, y); ctx.scale(face * 0.82, 0.82); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = '#3A2418'; ctx.lineWidth = 5; ctx.beginPath();
    [[-20, step], [-13, -step], [13, step], [20, -step]].forEach(function (l) { ctx.moveTo(l[0], -26); ctx.lineTo(l[0] + l[1], -1); });
    ctx.stroke();
    shape('#7A4A2B', [-28, -46, 14, -48, 26, -68, 34, -72, 46, -64, 45, -58, 34, -58, 27, -30, 18, -22, -22, -22, -29, -32]);
    shape('#3A2418', [14, -48, 26, -68, 34, -60, 27, -30, 18, -30]); shape('#F3E6CB', [-28, -46, -20, -45, -22, -30, -29, -32]);
    ctx.strokeStyle = '#3A2418'; ctx.lineWidth = 3.5; ctx.beginPath();
    ctx.moveTo(30, -71); ctx.lineTo(24, -86); ctx.lineTo(28, -102); ctx.moveTo(25, -84); ctx.lineTo(12, -94); ctx.moveTo(35, -71); ctx.lineTo(42, -86); ctx.lineTo(40, -102); ctx.moveTo(41, -84); ctx.lineTo(53, -94);
    ctx.stroke(); ctx.restore();
  }
  function planks(x, y, w, h) {
    ctx.fillStyle = '#7E5636'; ctx.fillRect(x, y, w, h);
    ctx.lineCap = 'butt'; for (var i = 1; i * 20 < w; i++) line('#5A3A26', 2.5, [x + i * 20, y, x + i * 20, y + h]);
  }

  // An eagle with its back at y, facing right. `flap` runs from -1 to 1. Its wings stay low, so whoever rides it can be seen.
  // Its back is as long as the one trucks land on: the body and wing stretch, and the head and tail keep their shape.
  function eagle(x, y, face, flap) {
    var more = PIECES.KINDS.eagle.back * C / 2 - 40; // Past the 80 the shapes below are drawn for, at each end.
    ctx.save(); ctx.translate(x, y); ctx.scale(face, 1);
    function part(color, pts, by) { shape(color, pts.map(function (v, i) { return i % 2 ? v : v + by; })); }
    part('#FBF6EA', [-26, 6, -47, 2, -42, 10, -47, 17, -26, 18], -more);
    shape('#5A3A26', [-32 - more, 5, -16 - more, 0, 20 + more, 0, 34 + more, 6, 32 + more, 18, 14 + more, 26, -12 - more, 26, -32 - more, 16]);
    part('#FBF6EA', [20, 0, 28, -7, 38, -6, 42, 1, 38, 11, 28, 14], more); part('#E0A23A', [40, -3, 51, 2, 47, 9, 39, 6], more); disc('#111B22', 35 + more, -1, 2);
    var w = 1 + more / 40;
    shape('#7E5636', [16 * w, 5, 12 * w, 14, -4 * w, 17 + flap * 15, -34 * w, 20 + flap * 22, -26 * w, 13 + flap * 13, -36 * w, 11 + flap * 13, -18 * w, 4]);
    ctx.restore();
  }
  function birds(world, t) {
    world.birds.forEach(function (b) {
      var f = SIM.liftAt(b.fly, t), up = f.gone * f.gone * 900; // Off into the sky.
      if (up > 1200) return;
      outlined(function () { eagle(b.x + f.x, b.y + f.y - up, f.dx, f.vx ? Math.sin(t * 9) : -0.2); });
    });
  }

  // How this stage draws a kind of piece. See BAD_ROAD_KITS in trails.js.
  var kit = {}, drop = null;
  function enter(trail) {
    env = window.BAD_ROAD_THEMES[trail.theme]; TALL = trail.tall * C; WIDE = trail.wide * C; rim = env.rim || '#FBF6EA'; kit = {};
    Object.keys(PIECES.KINDS).forEach(function (k) { kit[k] = PIECES.on(trail, k).look; });
    drop = PIECES.on(trail, 'slide');
  }
  function oval(color, x, y, rx, ry) { ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.fill(); }

  // Things to steer clear of, one cell wide and two tall, standing at x, y.
  var SPIKES = {
    cactus: function (x, y) { cactus(x, y, 1.18); },
    post: function (x, y) {
      shape('#7E5636', [x - 11, y, x - 11, y - 52, x - 7, y - 66, x - 3, y - 50, x + 2, y - 70, x + 6, y - 54, x + 11, y - 62, x + 11, y]);
      ctx.lineCap = 'round'; line('#5A3A26', 2.5, [x - 5, y - 8, x - 5, y - 42, x + 5, y - 14, x + 5, y - 48]); shape('#C98529', [x - 11, y - 26, x - 20, y - 40, x - 11, y - 37]); shape('#C98529', [x + 11, y - 20, x + 20, y - 35, x + 11, y - 32]);
    },
    ice: function (x, y) {
      [[-11, 34, 8], [11, 42, 8], [0, 68, 11]].forEach(function (s) { shape('#7FB4C6', [x + s[0] - s[2], y, x + s[0], y - s[1], x + s[0] + s[2], y]); shape('#DCEEF2', [x + s[0] - s[2], y, x + s[0], y - s[1], x + s[0] - 1, y]); });
    },
    wire: function (x, y) {
      ctx.fillStyle = '#7E5636'; ctx.fillRect(x - 5, y - 70, 10, 70); ctx.lineCap = 'round';
      [-14, -34, -54].forEach(function (d, i) { var k = i % 2 ? 5 : -5; line('#8FA3AB', 3, [x - 20, y + d - k, x + 20, y + d + k]); [-14, 13].forEach(function (o) { var q = y + d + k * o / 20; line('#8FA3AB', 2.5, [x + o - 4, q - 7, x + o + 4, q + 7, x + o + 4, q - 7, x + o - 4, q + 7]); }); });
    },
    pear: function (x, y) {
      [[0, -16, 11, 17], [-9, -40, 9, 13], [10, -38, 9, 13], [2, -58, 8, 11]].forEach(function (p, i) { oval(i % 2 ? '#5F7A3C' : '#4C6A38', x + p[0], y + p[1], p[2], p[3]); });
      [[-13, -53], [13, -51], [3, -69], [-4, -20], [6, -36], [-9, -38]].forEach(function (p, i) { disc(i < 3 ? '#C94F6D' : '#F3E6CB', x + p[0], y + p[1], i < 3 ? 4 : 1.8); });
    },
    bramble: function (x, y) {
      ctx.lineCap = 'round'; ctx.strokeStyle = '#4A3324'; ctx.lineWidth = 6; ctx.beginPath();
      ctx.moveTo(x - 10, y); ctx.bezierCurveTo(x - 24, y - 30, x + 20, y - 36, x - 4, y - 66); ctx.moveTo(x + 10, y); ctx.bezierCurveTo(x + 22, y - 34, x - 20, y - 34, x + 8, y - 60); ctx.stroke();
      shape('#4A3324', [x - 14, y - 16, x - 20, y - 24, x - 10, y - 24]); shape('#4A3324', [x + 13, y - 20, x + 20, y - 28, x + 10, y - 28]); shape('#4A3324', [x - 6, y - 58, x - 15, y - 62, x - 3, y - 65]);
      [[-12, -34], [12, -42], [0, -20], [-2, -52]].forEach(function (p) { oval('#5F7A3C', x + p[0], y + p[1], 7, 4.5); }); [[6, -30], [-7, -44], [8, -56]].forEach(function (p) { disc('#7B2F52', x + p[0], y + p[1], 4); });
    }
  };
  // Things that come flying or rolling across, and things that drop. They fill a circle of radius r.
  var SHOTS = {
    weed: weed,
    tire: function (x, y, r, turn) { disc('#111B22', x, y, r); disc('#3C5361', x, y, r * 0.72); disc('#8FA3AB', x, y, r * 0.5); ctx.lineCap = 'round'; for (var a = 0; a < 3; a++) { var c = Math.cos(turn + a * 1.047) * r * 0.42, s = Math.sin(turn + a * 1.047) * r * 0.42; line('#22333F', 2.5, [x - c, y - s, x + c, y + s]); } },
    snowball: function (x, y, r, turn) { disc('#FBF6EA', x, y, r); ctx.fillStyle = '#C6D5DC'; ctx.beginPath(); ctx.arc(x, y, r, 0.2, 2.2); ctx.quadraticCurveTo(x + r * 0.2, y + r * 0.6, x + r * 0.98, y + r * 0.2); ctx.fill(); disc('#A9BFCA', x + Math.cos(turn) * r * 0.45, y + Math.sin(turn) * r * 0.45, 2.5); },
    bat: function (x, y, r, turn) {
      var f = Math.sin(turn * 5) * 9;
      shape('#5B4A78', [x, y - 3, x - 9, y - 9 - f, x - r - 7, y - 5 - f, x - r, y + 5 - f * 0.4, x - 13, y + 2, x - 7, y + 9, x, y + 6, x + 7, y + 9, x + 13, y + 2, x + r, y + 5 - f * 0.4, x + r + 7, y - 5 - f, x + 9, y - 9 - f]);
      oval('#3D3056', x, y + 1, 7, 9.5); shape('#3D3056', [x - 6, y - 5, x - 6, y - 14, x, y - 8, x + 6, y - 14, x + 6, y - 5]); disc('#EDBE68', x - 2.7, y - 3, 1.8); disc('#EDBE68', x + 2.7, y - 3, 1.8);
    },
    devil: function (x, y, r, turn) {
      ctx.lineCap = 'round';
      for (var i = 0; i < 5; i++) { var w = r * (1.05 - i * 0.19), o = Math.sin(turn * 2 + i * 1.1) * 3; oval(i % 2 ? '#C99C52' : '#A87C3C', x + o, y - r + 4 + i * r * 0.46, w, 4.6); }
    },
    roller: function (x, y, r, turn) { disc('#5A3A26', x, y, r); disc('#D9B877', x, y, r * 0.8); ctx.strokeStyle = '#A9672F'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r * 0.52, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(x, y, r * 0.24, 0, 7); ctx.stroke(); ctx.lineCap = 'round'; line('#A9672F', 2.5, [x, y, x + Math.cos(turn) * r * 0.75, y + Math.sin(turn) * r * 0.75]); },
    slide: function (x, y, r, turn) { rolling(x, y, r, turn); },
    icicle: function (x, y, r) { shape('#7FB4C6', [x - r * 0.62, y - r, x + r * 0.62, y - r, x + r * 0.3, y + r * 0.2, x, y + r * 1.15, x - r * 0.3, y + r * 0.2]); shape('#DCEEF2', [x - r * 0.62, y - r, x - r * 0.05, y - r, x, y + r * 1.15, x - r * 0.3, y + r * 0.2]); },
    sand: function (x, y, r) { disc('#C99C52', x, y + r * 0.2, r * 0.8); shape('#C99C52', [x - r * 0.72, y, x, y - r * 1.1, x + r * 0.72, y]); disc('#EBD09A', x - r * 0.25, y + r * 0.1, r * 0.34); disc('#A87C3C', x + r * 0.32, y + r * 0.4, r * 0.16); },
    acorn: function (x, y, r) { ctx.fillStyle = '#B9783A'; ctx.beginPath(); ctx.moveTo(x - r * 0.72, y - r * 0.2); ctx.quadraticCurveTo(x - r * 0.65, y + r * 0.8, x, y + r); ctx.quadraticCurveTo(x + r * 0.65, y + r * 0.8, x + r * 0.72, y - r * 0.2); ctx.fill(); ctx.fillStyle = '#5A3A26'; ctx.beginPath(); ctx.ellipse(x, y - r * 0.2, r * 0.88, r * 0.62, 0, Math.PI, 0); ctx.fill(); ctx.lineCap = 'round'; line('#5A3A26', 4, [x, y - r * 0.7, x + 2, y - r]); }
  };
  // Wildlife, standing at x, y.
  function legs(color, width, list, step, top) { ctx.lineCap = 'round'; ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); list.forEach(function (l, i) { ctx.moveTo(l, top); ctx.lineTo(l + (i % 3 ? -step : step), -2); }); ctx.stroke(); }
  function bear(body, dark) {
    return function (step) {
      legs(body, 12, [-22, -11, 12, 22], step * 0.7, -22); oval(body, -2, -36, 32, 18); disc(body, 29, -46, 13); disc(body, 22, -58, 5); disc(body, 34, -58, 5);
      oval(dark, 40, -42, 7, 5.5); disc('#111B22', 45, -44, 2.6); disc('#111B22', 32, -49, 2);
    };
  }
  var BEASTS = {
    polar: bear('#FBF6EA', '#C6D5DC'), bear: bear('#2B211C', '#A9774B'),
    sheep: function (step) {
      legs('#5F4130', 5, [-20, -13, 13, 20], step, -26); shape('#A98A63', [-28, -46, 14, -50, 24, -62, 36, -66, 46, -58, 45, -52, 34, -50, 27, -30, 18, -22, -22, -22, -29, -32]); shape('#F3E6CB', [-28, -46, -20, -45, -22, -30, -29, -32]);
      ctx.strokeStyle = '#6B4632'; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(26, -58, 10, -1.2, 3.4, true); ctx.stroke(); disc('#111B22', 38, -60, 1.8);
    },
    camel: function (step) {
      legs('#9A6E3F', 5.5, [-22, -14, 12, 19], step, -30); shape('#C08A4F', [-30, -44, -22, -52, -14, -70, -6, -52, 2, -52, 8, -68, 16, -50, 24, -44, 32, -62, 34, -78, 48, -76, 50, -68, 40, -66, 38, -48, 26, -30, -24, -28]);
      shape('#7E5636', [-17, -62, -14, -70, -10, -62]); shape('#7E5636', [5, -61, 8, -68, 12, -60]); disc('#111B22', 41, -73, 1.8);
    }
  };
  function beast(x, y, face, step) {
    var b = BEASTS[kit.elk];
    if (!b) { elk(x, y, face, step); if (kit.elk === 'eyes') { disc('#F6D77A', x + 31 * face, y - 53, 3.6); disc('#F6D77A', x + 24 * face, y - 53, 3.2); } return; }
    ctx.save(); ctx.translate(x, y); ctx.scale(face * 0.82, 0.82); b(step); ctx.restore();
  }

  // x, y, w, h is the piece's space. t is the time on the trail, bump the time since it last did something.
  var PAINT = {
    log: function (x, y, w, h, p) {
      ctx.save();
      if (p.turn) { ctx.translate(x + 8, y + h); ctx.rotate(-Math.PI / 2); w = h; } else ctx.translate(x, y);
      ctx.fillStyle = kit.log === 'drift' ? '#A58A68' : '#7E5636'; ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(w - 6, 0); ctx.lineTo(w - 6, 24); ctx.lineTo(4, 24); ctx.quadraticCurveTo(-3, 12, 4, 0); ctx.fill();
      ctx.lineCap = 'round'; line('#5A3A26', 2.5, [22, 7, 74, 7, 92, 15, 150, 15, 34, 18, 60, 18, 118, 6, 160, 6]);
      ctx.fillStyle = '#F3E6CB'; ctx.beginPath(); ctx.ellipse(w - 7, 12, 7, 12, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = '#A9672F'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(w - 7, 12, 3, 6, 0, 0, 7); ctx.stroke();
      if (kit.log[0] === '#') { ctx.fillStyle = kit.log; ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(w - 12, 0); for (var n = 7; n >= 0; n--) ctx.lineTo(8 + n * (w - 24) / 7, n % 2 ? 9 : 4); ctx.fill(); } // Snow or moss.
      ctx.restore();
    },
    ramp: function (x, y, w, h, p) {
      ctx.save(); if (p.turn) { ctx.translate(x + w, 0); ctx.scale(-1, 1); x = 0; }
      shape(env.rock[0], [x, y + h, x + w, y, x + w, y + h]); shape(env.rock[1], [x, y + h, x + w, y, x + w, y + 9, x + 34, y + h]);
      ctx.restore();
    },
    boulder: function (x, y, w, h) {
      shape(env.rock[0], [x + 12, y, x + 68, y, x + 80, y + 22, x + 78, y + h, x + 2, y + h, x, y + 22]);
      if (kit.boulder === 'ice') {
        shape('#7FB4C6', [x + 12, y, x + 68, y, x + 80, y + 22, x + 78, y + h, x + 2, y + h, x, y + 22]); shape('#DCEEF2', [x + 12, y, x + 68, y, x + 80, y + 22, x, y + 22]);
        ctx.lineCap = 'round'; line('#DCEEF2', 5, [x + 14, y + 62, x + 30, y + 38, x + 26, y + 66, x + 36, y + 51]); return;
      }
      shape(env.rock[1], [x + 12, y, x + 68, y, x + 52, y + 26, x + 24, y + 36, x, y + 22]);
      if (kit.boulder === 'moss') shape('#6F8043', [x + 12, y, x + 68, y, x + 80, y + 22, x + 66, y + 14, x + 54, y + 22, x + 40, y + 12, x + 24, y + 24, x + 12, y + 14, x, y + 22]);
    },
    lift: function (x, y, w, h, p, t) {
      var l = SIM.liftAt({ rise: h - C, period: 5, phase: (p.id || 0) % 4 * 1.25 }, t), d = y + h - 20 + l.y, m = x + w / 2;
      ctx.lineCap = 'round'; line('#22333F', 3, [m, y - 14, x + 14, d, m, y - 14, x + w - 14, d]);
      planks(x, d, w, 20);
      shape('#A9672F', [m - 26, y - 34, m + 26, y - 34, m + 20, y - 12, m - 20, y - 12]);
      ctx.save(); ctx.translate(m, y - 20); ctx.rotate(l.y / 14); disc('#22333F', 0, 0, 12); disc('#E0A23A', 0, 0, 7); line('#22333F', 2.5, [-7, 0, 7, 0]); ctx.restore();
    },
    eagle: function (x, y, w, h, p, t, bump, e) {
      var m = x + w / 2, b = y + h;
      if (!e) eagle(m, b - 52, p.turn ? -1 : 1, -0.2); // While driving, birds() draws them.
      shape('#7E5636', [x, b - 24, x + w, b - 24, x + w - 12, b, x + 12, b]);
      ctx.lineCap = 'round'; line('#5A3A26', 3, [x + 6, b - 17, x + 44, b - 9, x + 28, b - 19, x + 72, b - 13, x + 20, b - 4, x + 58, b - 7]); line('#C98529', 3, [x - 4, b - 25, x + 34, b - 21, x + 40, b - 23, x + w + 4, b - 27]);
    },
    spring: function (x, y, w, h, p, t, bump) {
      var up = bump < 0.4 ? 16 * Math.exp(-bump * 9) * Math.cos(bump * 34) : 0, b = y + h, top = b - 20 - up;
      ctx.lineCap = 'round'; ctx.strokeStyle = '#22333F'; ctx.lineWidth = 4;
      for (var i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(x + 6 + i * 9, top + 6 + i * 2); ctx.quadraticCurveTo(x + w / 2, b + 6 - i * 5, x + w - 6 - i * 9, top + 6 + i * 2); ctx.stroke(); }
      ctx.fillStyle = '#C9602B'; ctx.fillRect(x + 2, top, w - 4, 8);
      ctx.fillStyle = '#E0A23A'; ctx.fillRect(x + w / 2 - 7, b - 12, 14, 12);
    },
    cactus: function (x, y, w, h) { SPIKES[kit.cactus](x + w / 2, y + h); ctx.fillStyle = env.snow ? '#A9BFCA' : '#7E5636'; ctx.beginPath(); ctx.ellipse(x + w / 2, y + h, 17, 9, 0, Math.PI, 0); ctx.fill(); },
    weed: function (x, y, w, h, p) {
      ctx.save(); if (p.turn) { ctx.translate(x * 2 + w, 0); ctx.scale(-1, 1); }
      ctx.fillStyle = '#8FA3AB'; ctx.fillRect(x, y, w - 8, h); ctx.lineCap = 'butt';
      for (var i = 0; i < 5; i++) line('#3C5361', 3, [x + 9 + i * 13, y, x + 9 + i * 13, y + h]);
      ctx.fillStyle = '#22333F'; ctx.beginPath(); ctx.ellipse(x + w - 9, y + h / 2, 9, h / 2, 0, 0, 7); ctx.fill();
      ctx.restore();
    },
    slide: function (x, y, w, h, p, t) {
      var c = ((t + SIM.turnOf(p.id || 0, drop.period)) % drop.period), shake = c < drop.wait && c > drop.wait / 3 ? Math.sin(t * 60) * 1.8 : 0;
      [[14, 11], [38, 15], [62, 12], [27, 9], [52, 9]].forEach(function (r, i) { SHOTS[kit.slide](x + r[0] + shake, y - r[1] + 2 - (i > 2 ? 16 : 0), r[1], i * 2); });
      planks(x, y, w, 14);
      if (c < drop.wait) SHOTS[kit.slide](x + w / 2 + shake, y + 32, drop.r * Math.min(1, c / 0.35), 0);
    },
    mud: function (x, y, w, h) {
      var c = kit.mud === 'mud' ? ['#5A4028', '#7A5A3C'] : kit.mud;
      ctx.fillStyle = c[0]; ctx.beginPath(); ctx.ellipse(x + w / 2, y + h + 3, w / 2, 11, 0, 0, 7); ctx.fill();
      ctx.fillStyle = c[1]; ctx.beginPath(); ctx.ellipse(x + w / 2 - 16, y + h, w * 0.24, 4, 0, 0, 7); ctx.fill();
    },
    elk: function (x, y, w, h, p, t, bump, e) {
      if (!e) { beast(x + w / 2, y + h, 1, 0); return; }
      var q = SIM.elkAt(e, t), kick = bump < 0.35 ? Math.sin(bump / 0.35 * Math.PI) * 14 : 0;
      beast(q.x, e.y - kick, q.face, e.x1 > e.x0 ? Math.sin(t * 9) * 6 : 0);
    },
    blast: function (x, y, w, h, p, t) {
      var m = x + w / 2, n = y + h / 2 + 8;
      ctx.lineCap = 'round'; ctx.strokeStyle = '#22333F'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(m, n - 26); ctx.quadraticCurveTo(m + 4, n - 48, m + 22, n - 42); ctx.stroke();
      [-15, 0, 15].forEach(function (o) { ctx.fillStyle = '#A3352A'; ctx.fillRect(m + o - 7, n - 26, 14, 52); });
      ctx.fillStyle = '#22333F'; ctx.fillRect(m - 23, n - 6, 46, 9);
      disc('#E0A23A', m + 23, n - 42, 5 + Math.sin(t * 22) * 2);
    },
    bomb: function (x, y, w, h, p, t) {
      var m = x + w / 2, n = y + h / 2 + 10;
      ctx.lineCap = 'round'; ctx.strokeStyle = '#A9672F'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(m + 20, n - 34); ctx.quadraticCurveTo(m + 28, n - 58, m + 46, n - 48); ctx.stroke();
      disc('#22333F', m, n, 38); shape('#3C5361', [m + 8, n - 38, m + 24, n - 46, m + 34, n - 30, m + 20, n - 22]);
      disc('#8FA3AB', m - 14, n - 14, 8);
      disc('#E0A23A', m + 47, n - 48, 8 + Math.sin(t * 22) * 3);
    }
  };
  // Pieces that never move are painted once at each size and then copied, which is much quicker on phones.
  var STILL = { log: 1, ramp: 1, boulder: 1, cactus: 1, weed: 1 }, prints = {}, EDGE = 12;
  function print(p, r) {
    var m = ctx.getTransform(), scale = Math.pow(1.12, Math.ceil(Math.log(Math.hypot(m.a, m.b)) / Math.log(1.12))), key = p.kind + (p.turn || 0) + scale.toFixed(3) + env.sky, c = prints[key];
    if (!c) {
      c = prints[key] = document.createElement('canvas'); c.width = Math.ceil((r.w * C + EDGE * 2) * scale); c.height = Math.ceil((r.h * C + EDGE * 2) * scale);
      var back = ctx; ctx = c.getContext('2d'); ctx.scale(scale, scale); ctx.translate(EDGE, EDGE);
      outlined(function () { PAINT[p.kind](0, 0, r.w * C, r.h * C, p, 0, 9); }); ctx = back;
    }
    ctx.drawImage(c, r.x * C - EDGE, r.y * C - EDGE, c.width / scale, c.height / scale);
  }
  function piece(p, t, bump, e, view) {
    var r = PIECES.rect(p);
    if (view && (r.x * C - 150 > view.x + view.w || (r.x + r.w) * C + 150 < view.x || r.y * C - 60 > view.y + view.h || (r.y + r.h) * C + 20 < view.y)) return;
    if (STILL[p.kind]) { print(p, r); return; }
    function paint() { PAINT[p.kind](r.x * C, r.y * C, r.w * C, r.h * C, p, t, bump === undefined ? 9 : bump, e); }
    if (p.kind === 'mud') paint(); else outlined(paint);
  }
  function shots(world, t) {
    world.shots.forEach(function (h) {
      var s = SIM.shotAt(h, t);
      if (!s) return;
      outlined(function () { if (h.kind === 'weed') SHOTS[kit.weed](s.x, s.y - (h.hop || h.wave ? 0 : Math.abs(Math.sin(s.gone / 42)) * 5), s.r + 2, s.gone / h.r * h.dx); else SHOTS[kit.slide](s.x, s.y, s.r, s.age * 3); });
    });
  }

  // ---------- The trail ----------

  var SKYLINES = {
    peak: [0, 0.35, 150, 1, 215, 0.72, 262, 0.86, 430, 0.1, 520, 0.5, 580, 0.36, 700, 0.8, 760, 0.6],
    mesa: [0, 0.18, 80, 0.18, 104, 0.74, 250, 0.74, 262, 0.5, 300, 0.42, 420, 0.3, 440, 1, 556, 1, 580, 0.24, 740, 0.18, 756, 0.52, 820, 0.52, 836, 0.18],
    hill: []
  };
  for (var hx = 0; hx < 860; hx += 20) SKYLINES.hill.push(hx, 0.5 + 0.32 * Math.sin(hx / 860 * 6.2832) + 0.18 * Math.sin(hx / 860 * 12.5664 + 1));
  function ridge(color, view, slow, base, height, stretch, shift) {
    var SKY = SKYLINES[env.ridge], period = 860 * stretch, from = view.x - 20, to = view.x + view.w + 20, start = view.x * slow - shift, pts;
    start += Math.floor((from - start) / period) * period;
    pts = [start, view.y + view.h + 20];
    for (; start < to + period; start += period) for (var i = 0; i < SKY.length; i += 2) pts.push(start + SKY[i] * stretch, base - SKY[i + 1] * height);
    pts.push(start + period, view.y + view.h + 20);
    shape(color, pts);
  }
  function pine(x, y, k, color) { shape(color, [x, y - 40 * k, x + 9 * k, y - 21 * k, x + 5 * k, y - 21 * k, x + 13 * k, y + 2, x - 13 * k, y + 2, x - 5 * k, y - 21 * k, x - 9 * k, y - 21 * k]); }

  // What grows on the nearest hills. The trees, cactus and landmarks match the main game's.
  var GROWS = {
    pine: function (x, y, r) {
      var k = 1.3 + r; pine(x, y, k, env.snow ? '#22333F' : env.near);
      if (env.snow) shape('#FBF6EA', [x, y - 40 * k, x + 6 * k, y - 27 * k, x + 2 * k, y - 30 * k, x - k, y - 26 * k, x - 6 * k, y - 27 * k]);
    },
    oak: function (x, y, r) {
      var k = 1.3 + r * 0.9; ctx.fillStyle = env.near; ctx.fillRect(x - 4 * k, y - 26 * k, 8 * k, 27 * k);
      disc(env.near, x - 13 * k, y - 32 * k, 14 * k); disc(env.near, x + 13 * k, y - 34 * k, 15 * k); disc(env.near, x, y - 47 * k, 17 * k); disc(env.near, x, y - 34 * k, 13 * k);
    },
    cactus: function (x, y, r) {
      if (r < 0.4) return;
      var k = 0.9 + r * 0.8; ctx.lineCap = ctx.lineJoin = 'round'; ctx.strokeStyle = env.near; ctx.lineWidth = 13 * k; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 58 * k); ctx.stroke();
      ctx.lineWidth = 9 * k; ctx.beginPath(); ctx.moveTo(x, y - 22 * k); ctx.lineTo(x + 18 * k, y - 22 * k); ctx.lineTo(x + 18 * k, y - 42 * k); ctx.moveTo(x, y - 30 * k); ctx.lineTo(x - 17 * k, y - 30 * k); ctx.lineTo(x - 17 * k, y - 48 * k); ctx.stroke();
    },
    grass: function (x, y, r) { for (var i = 0; i < 5; i++) shape(env.near, [x + i * 9, y, x + i * 9 + 4 + (i - 2) * 5, y - 24 - r * 26, x + i * 9 + 8, y]); }
  };
  // One big thing on the skyline, standing at x, y.
  var LANDMARKS = {
    arch: function () {
      ctx.fillStyle = env.near; ctx.beginPath(); ctx.moveTo(-130, 60); ctx.lineTo(-104, -118); ctx.quadraticCurveTo(-40, -176, 50, -158); ctx.quadraticCurveTo(116, -140, 130, 60);
      ctx.lineTo(74, 60); ctx.quadraticCurveTo(66, -104, 4, -112); ctx.quadraticCurveTo(-58, -104, -66, 60); ctx.fill();
    },
    falls: function (t) {
      shape('#5B5F55', [-124, 60, -96, -176, -30, -206, 44, -196, 108, -150, 128, 60]); ctx.fillStyle = '#CFE0DF'; ctx.fillRect(-12, -200, 24, 260);
      ctx.fillStyle = '#FBF6EA'; for (var i = 0; i < 6; i++) ctx.fillRect(-9 + i % 3 * 7, -198 + (i * 43 + t * 210) % 220, 4, 24);
    }
  };
  function backdrop(trail, view, t) {
    ctx.fillStyle = env.sky; ctx.fillRect(view.x, view.y, view.w, view.h);
    var down = TALL - 1080, sunX = view.x + view.w * 0.7, sunY = Math.max(view.y + 150, 190);
    if (env.night) for (var s = 0; s < 70; s++) disc(s % 5 ? '#8FA3AB' : '#FBF6EA', view.x + hash(s + 1) * view.w, view.y + hash(s + 200) * Math.min(view.h * 0.6, 760), s % 5 ? 2.4 : 4);
    if (env.sun) { disc(env.sun, sunX, sunY, env.night ? 52 : 76); if (env.night) disc(env.sky, sunX + 23, sunY - 12, 45); }
    ridge(env.far, view, 0.5, 900 + down, 560, 1.5, 420);
    ridge(env.mid, view, 0.35, 960 + down, 370, 1.25, 900);
    var mark = trail.landmark;
    if (mark) { ctx.save(); ctx.translate(mark[1] + view.x * 0.25, 900 + down); ctx.scale(2.1, 2.1); LANDMARKS[mark[0]](t); ctx.restore(); }
    ridge(env.near, view, 0.2, 1010 + down, 170, 0.9, 200);
    for (var n = Math.floor(view.x * 0.8 / 74) - 1; n * 74 + view.x * 0.2 < view.x + view.w + 60; n++) if (hash(n * 12.9898) > 0.3) GROWS[env.scenery](n * 74 + view.x * 0.2 + hash(n) * 40, 1012 + down - (env.scenery === 'pine' ? 0 : 90), hash(n + 5));
    var y = trail.water * C, left = view.x, w = view.w;
    ctx.fillStyle = env.pit[0]; ctx.fillRect(left, y, w, view.y + view.h - y + 20);
    if (view.y + view.h > y + 150) { ctx.fillStyle = env.deep; ctx.fillRect(left, y + 150, w, view.y + view.h - y); }
    ctx.fillStyle = env.pit[1]; ctx.fillRect(left, y, w, 7);
    if (!env.pit[2]) return;
    ctx.fillStyle = env.pit[2];
    for (n = Math.floor((left - t * 34) / 90); n * 90 + t * 34 < left + w; n++) ctx.fillRect(n * 90 + t * 34 + hash(n) * 50, y + 18 + hash(n + 40) * 40, 34, 3);
  }

  function ground(trail) {
    trail.ground.forEach(function (g, k) {
      var x = g[0] * C, y = g[1] * C, w = g[2] * C, bottom = TALL + 2000, n;
      ctx.fillStyle = env.low; ctx.fillRect(x, y, w, bottom - y);
      // Darker rock lower down, in a rough line.
      var pts = [x, bottom, x, y + 130], from = Math.max(x, -1200), to = Math.min(x + w, WIDE + 1280);
      for (n = 1; from + n * 60 < to; n++) pts.push(from + n * 60, y + 118 + hash(n * 3.7 + k) * 40);
      pts.push(x + w, y + 138, x + w, bottom); shape(env.deep, pts);
      ctx.fillStyle = env.road; ctx.fillRect(x, y, w, 26);
      ctx.fillStyle = env.edge; ctx.fillRect(x, y, w, 5);
      for (n = 0; n * 46 < to - from; n++) {
        var a = hash(n * 78.233 + k), b = hash(n * 39.425 + k), px = from + n * 46;
        ctx.fillStyle = b > 0.5 ? env.low : env.rut; ctx.fillRect(px, y + 9 + a * 11, Math.min(12 + b * 30, to - px), 3);
        ctx.fillStyle = b > 0.5 ? env.edge : env.road; if (a > 0.4) ctx.fillRect(px + 4, y + 44 + b * 56, Math.min(18 + a * 16, to - px - 4), 4);
      }
    });
    trail.slopes.forEach(function (s) { var x = s[0] * C, y = s[1] * C, w = s[2] * C, h = s[3] * C; shape(env.road, [x, y + h + 8, x, y + h, x + w, y, x + w, y + h + 8]); ctx.lineCap = 'round'; line(env.edge, 5, [x, y + h + 2, x + w, y + 2]); });
    trail.slabs.forEach(function (s) {
      var x = s[0] * C, y = s[1] * C, w = s[2] * C;
      outlined(function () {
        ctx.lineCap = 'butt'; line('#5A3A26', 9, [x + 26, y + 20, x + 26, y + 62, x + w - 26, y + 20, x + w - 26, y + 50]);
        line('#5A3A26', 6, [x + 26, y + 26, x + 60, y + 58]); planks(x, y, w, 26);
      });
    });
    // Rock that hangs in the air: overhangs, roofs and old decks. A road along the top, and a ragged underside.
    trail.blocks.forEach(function (b, k) {
      var x = b[0] * C, y = b[1] * C, w = b[2] * C, h = b[3] * C, from = Math.max(x, -1200), n;
      var pts = [x, y, x + w, y, x + w, y + h];
      for (n = Math.floor((x + w - from) / 50) - 1; n > 0; n--) pts.push(from + n * 50, y + h - hash(n * 5.1 + k) * Math.max(0, Math.min(14, h - 26)));
      pts.push(x, y + h);
      outlined(function () { shape(env.deep, pts); });
      ctx.fillStyle = env.road; ctx.fillRect(x, y, w, 20);
      ctx.fillStyle = env.edge; ctx.fillRect(x, y, w, 5);
    });
  }

  function text(string, x, y, size, color, halo, align) {
    ctx.font = '700 ' + size + 'px Rokkitt, Rockwell, serif'; ctx.textAlign = align || 'center'; ctx.lineJoin = 'round';
    if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = size / 4; ctx.strokeText(string, x, y); }
    ctx.fillStyle = color; ctx.fillText(string, x, y);
  }
  function posts(trail, t) {
    var x = trail.start[0] * C + 46, y = trail.start[1] * C;
    ctx.font = '700 24px Rokkitt, Rockwell, serif';
    var w = ctx.measureText(trail.name).width + 36;
    outlined(function () {
      ctx.fillStyle = '#5A3A26'; ctx.fillRect(x - w / 2 + 14, y - 130, 9, 130); ctx.fillRect(x + w / 2 - 23, y - 130, 9, 130);
      ctx.fillStyle = '#7E5636'; ctx.fillRect(x - w / 2, y - 142, w, 44);
    });
    text(trail.name, x, y - 112, 24, '#FBF6EA');
    x = trail.flag[0] * C; y = trail.flag[1] * C;
    ctx.save(); if (trail.goal.x1 < 1e8) { ctx.translate(x * 2, 0); ctx.scale(-1, 1); } // Camp is on the far side of the flag.
    outlined(function () {
      [[74, '#A9672F', '#7E3B27'], [160, '#3C5361', '#22333F']].forEach(function (c) {
        shape(c[1], [x + c[0], y, x + c[0] + 46, y - 62, x + c[0] + 100, y]); shape(c[2], [x + c[0] + 32, y, x + c[0] + 46, y - 62, x + c[0] + 57, y]);
      });
    });
    outlined(function () {
      ctx.fillStyle = '#22333F'; ctx.fillRect(x - 4, y - 168, 8, 168); disc('#A9672F', x, y - 172, 8);
      for (var c = 0; c < 6; c++) for (var r = 0; r < 4; r++) { var wave = Math.sin(t * 5 - c * 0.7) * c * 0.9; ctx.fillStyle = (c + r) % 2 ? '#22333F' : '#FBF6EA'; ctx.fillRect(x + 4 + c * 13, y - 160 + r * 13 + wave, 13.3, 13.3); }
    });
    for (var n = 0; n < 12; n++) { ctx.fillStyle = (n % 4 + (n >> 2)) % 2 ? '#22333F' : '#FBF6EA'; ctx.fillRect(x - 18 + n % 4 * 9, y + (n >> 2) * 8.7, 9, 8.7); }
    ctx.restore();
  }

  function danger() { return env.night ? '#E26858' : '#A3352A'; }
  // While building: the start and finish, where nothing can go, and a light grid.
  function plot(trail, view) {
    ctx.fillStyle = env.night ? 'rgba(251,246,234,.16)' : 'rgba(17,27,34,.12)'; ctx.beginPath();
    for (var x = 1; x < trail.wide; x++) for (var y = 2; y < trail.tall - 2; y++) if (x * C > view.x && x * C < view.x + view.w && y * C > view.y && y * C < view.y + view.h) ctx.rect(x * C - 1.5, y * C - 1.5, 3, 3);
    ctx.fill();
    ctx.setLineDash([14, 10]); ctx.lineCap = 'butt'; ctx.strokeStyle = danger(); ctx.lineWidth = 3;
    trail.keep.forEach(function (k) {
      ctx.fillStyle = env.night ? 'rgba(226,104,88,.2)' : 'rgba(163,53,42,.14)';
      ctx.fillRect(k[0] * C, k[1] * C, k[2] * C, k[3] * C); ctx.strokeRect(k[0] * C, k[1] * C, k[2] * C, k[3] * C);
    });
    ctx.setLineDash([]);
  }
  // Where a trap reaches: the line a tumbleweed or rock takes, or an elk's walk.
  function reach(world, only) {
    ctx.setLineDash([4, 12]); ctx.lineCap = 'round';
    world.shots.forEach(function (h) { if (!only || h.piece === only) line(danger(), 4, [h.x, h.y, h.x + h.dx * h.range, h.y + h.dy * h.range]); });
    world.birds.forEach(function (b) { if (!only || b.piece === only) line(danger(), 4, [b.x, b.y + 15, b.x + b.fly.dx * (b.fly.range + C), b.y + 15]); });
    world.elk.forEach(function (e) { if (!only || e.piece === only) line(danger(), 4, [e.x0 - 28, e.y - 12, e.x1 + 28, e.y - 12]); });
    ctx.setLineDash([]);
  }
  function ghost(f, who, t, world) {
    var s = PIECES.size(f.kind, f.turn), x = f.x * C, y = f.y * C, w = s.w * C, h = s.h * C;
    if (world) reach(world, world.pieces[world.pieces.length - 1]);
    ctx.fillStyle = f.ok ? 'rgba(251,246,234,.45)' : 'rgba(201,64,43,.4)'; ctx.fillRect(x - 5, y - 5, w + 10, h + 10);
    ctx.strokeStyle = f.ok ? COLORS[who] : '#C9402B'; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.strokeRect(x - 5, y - 5, w + 10, h + 10);
    piece(f, t);
    if (f.hits) f.hits.forEach(function (p) { var r = PIECES.rect(p); ctx.strokeStyle = '#C9402B'; ctx.lineWidth = 5; ctx.strokeRect(r.x * C - 3, r.y * C - 3, r.w * C + 6, r.h * C + 6); });
    text(f.ok ? NAMES[who] : f.why, x + w / 2, y - 18, 26, f.ok ? '#22333F' : '#A3352A', '#FBF6EA');
  }
  // The sound coming off a honking truck. age runs from 0 to 1.
  function honk(x, y, face, age) {
    ctx.save(); ctx.translate(x + 40 * face, y); ctx.scale(face, 1); ctx.lineCap = 'round'; ctx.globalAlpha = 1 - age * age;
    [['#22333F', 11], ['#E0A23A', 6]].forEach(function (c) {
      ctx.strokeStyle = c[0]; ctx.lineWidth = c[1];
      for (var i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(0, 0, 14 + i * 15 + age * 12, -0.6, 0.6); ctx.stroke(); }
    });
    ctx.restore();
  }
  function tag(who, x, y, words) {
    ctx.font = '700 22px Rokkitt, Rockwell, serif';
    var w = ctx.measureText(words).width + 18;
    ctx.fillStyle = '#FBF6EA'; ctx.beginPath(); ctx.roundRect(x - w / 2 - 3, y - 29, w + 6, 32, 9); ctx.fill();
    ctx.fillStyle = COLORS[who]; ctx.beginPath(); ctx.roundRect(x - w / 2, y - 26, w, 26, 7); ctx.fill();
    shape(COLORS[who], [x - 7, y - 1, x + 7, y - 1, x, y + 8]);
    text(words, x, y - 6, 22, INKS[who]);
  }

  // Draw onto a small canvas of its own, for the cards.
  function onto(canvas, wide, tall, paint, edge) {
    var back = ctx, ratio = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = wide * ratio; canvas.height = tall * ratio; ctx = canvas.getContext('2d'); ctx.scale(ratio, ratio);
    var was = rim; rim = edge || '#FBF6EA'; paint(); rim = was; ctx = back;
  }
  function pieceIcon(canvas, kind) {
    var s = PIECES.size(kind, 0), w = s.w * C, h = s.h * C, extra = kind === 'lift' ? 34 : kind === 'slide' ? 40 : kind === 'elk' ? 14 : 0, low = kind === 'slide' ? 34 : 0;
    onto(canvas, 120, 84, function () {
      var wide = kind === 'eagle' ? PIECES.KINDS.eagle.back * C + 24 : w; // The eagle is longer than its nest.
      var k = kind === 'bomb' ? 0.62 : Math.min(100 / wide, 70 / (h + extra + low), 1); // The bomb's space is its blast, far bigger than its picture.
      ctx.translate(60 - w * k / 2, 42 - (h - extra + low) * k / 2); ctx.scale(k, k);
      piece({ kind: kind, x: 0, y: 0, turn: 0, id: 0 }, kind === 'lift' ? 1 : 0.35);
      if (kind === 'weed') outlined(function () { SHOTS[kit.weed](w + 4, h / 2, 16, 0); });
    }, env.rim);
  }
  function truckIcon(canvas, who, wide) { carIcon(canvas, LOOKS[who][0], COLORS[who], wide); }
  function carIcon(canvas, car, color, wide) { onto(canvas, wide, wide * 0.62, function () { ctx.scale(wide / 112, wide / 112); ctx.translate(56, 34); outlined(function () { vehicle(car, color, 0, 0, 0, 1, [3, 3], 0.3); }); }); }

  return {
    car: function (who) { return LOOKS[who][0]; },
    enter: enter, theme: function () { return env; }, lights: lights, NAMES: NAMES, COLORS: COLORS, INKS: INKS, EMOJI: EMOJI, PAINTS: PAINTS, CARS: CARS, dress: dress, proper: proper, fill: fill, carIcon: carIcon, use: function (c) { ctx = c; }, outlined: outlined, truck: truck, piece: piece, shots: shots, birds: birds, backdrop: backdrop, ground: ground, posts: posts,
    plot: plot, reach: reach, ghost: ghost, honk: honk, tag: tag, text: text, disc: disc, pieceIcon: pieceIcon, truckIcon: truckIcon, hash: hash
  };
})();
