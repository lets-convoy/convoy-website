// Every picture in Trail Badges, drawn in code in the logo's flat style: the card art and the camp behind the table.
window.BADGES_DRAW = (function () {
  'use strict';
  var CREAM = '#F3E6CB', PALE = '#FBF6EA', NIGHT = '#22333F', DARK = '#111B22', SLATE = '#3C5361', MIST = '#8FA3AB', OCHRE = '#E0A23A', LOW = '#C98529', RUST = '#A9672F', RED = '#A3352A', SNOW = '#E7EEF0', PINE = '#4E6B52', WOOD = '#8A5A30', WOOD2 = '#6E4524', STONE = '#8B8F93';
  var TAU = Math.PI * 2, RIM = 1.7, ctx = null;

  function trace(d) { var p = new Path2D(d); return p; }
  function path(color, d) { ctx.fillStyle = color; ctx.fill(trace(d)); }
  function line(color, width, d) { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(trace(d)); }
  function disc(color, x, y, r, ry) { path(color, 'M' + (x - r) + ' ' + y + 'a' + r + ' ' + (ry || r) + ' 0 1 0 ' + 2 * r + ' 0a' + r + ' ' + (ry || r) + ' 0 1 0 ' + -2 * r + ' 0Z'); }
  function box(color, x, y, w, h, r) { ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(x, y, w, h, r || 0); ctx.fill(); }
  function at(x, y, scale, turn, paint) { ctx.save(); ctx.translate(x, y); if (turn) ctx.rotate(turn); if (scale) ctx.scale(scale, scale); paint(); ctx.restore(); }
  // The same thin pale outline around every solid object: it's painted twice, first as a wide pale line.
  function outlined(paint) {
    var fill = ctx.fill, stroke = ctx.stroke;
    function wide(path2, extra) {
      var t = ctx.getTransform(), unit = Math.hypot(t.a, t.b), color = ctx.strokeStyle, width = ctx.lineWidth, join = ctx.lineJoin;
      ctx.strokeStyle = land.rim || PALE; ctx.lineJoin = 'round'; ctx.lineWidth = (extra ? width : 0) + RIM * 2 * ctx.rim / unit;
      if (path2) stroke.call(ctx, path2); else stroke.call(ctx);
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = join;
    }
    ctx.fill = function (p) { wide(p); }; ctx.stroke = function (p) { wide(p, true); };
    try { paint(); } finally { ctx.fill = fill; ctx.stroke = stroke; }
    paint();
  }

  // The logo's landscape in other colors, so each card has its own place and time of day.
  var LANDS = {
    day:    { sky: CREAM, sun: PALE, far: MIST, mid: SLATE, ground: OCHRE, low: LOW, trees: true },
    red:    { sky: '#F2D9B0', sun: PALE, far: '#C9835A', mid: '#9C4F33', ground: '#E0A857', low: RUST, mesa: true },
    dunes:  { sky: '#F6E7C4', sun: OCHRE, far: '#E6BE7A', mid: '#CF9444', ground: '#E8AE4C', low: LOW, dunes: true },
    dusk:   { sky: '#E9B06A', sun: '#F6D58E', far: '#A8654A', mid: '#5A4A55', ground: '#B8742E', low: '#8A5A30' },
    forest: { sky: '#DCE4CD', sun: PALE, far: MIST, mid: PINE, ground: '#D2A24C', low: '#8F7A3A', trees: true },
    snow:   { sky: '#CFE0E6', sun: PALE, far: MIST, mid: SLATE, ground: SNOW, low: '#C3D3DA', rim: '#7390A0', trees: true },
    night:  { sky: '#1B2A35', sun: CREAM, far: '#3C5361', mid: '#2C414F', ground: '#46606E', low: '#3A5260', stars: true }
  };
  var PLACE = { jerry: 'day', drum: 'dusk', tanker: 'red', creek: 'forest', imogene: 'day', rubicon: 'red', bear: 'dusk', mud: 'forest', hatchet: 'forest', prybar: 'red', spotter: 'dunes', helper: 'day',
    firewood: 'forest', crusher: 'red', kitchen: 'night', supply: 'dunes', winch: 'forest', towrope: 'red', lights: 'night', shortcut: 'day', tuneup: 'dusk', skirun: 'snow', flare: 'night', radio: 'dusk', weeds: 'dunes', elk: 'forest', mudpit: 'dusk' };
  var land = LANDS.day;

  function sky(color) {
    box(color || land.sky, 0, 0, 100, 72);
    if (color) return;
    if (land.stars) [[8, 8], [22, 17], [37, 6], [58, 14], [70, 5], [93, 24], [13, 30], [46, 24]].forEach(function (p, i) { disc(PALE, p[0], p[1], i % 3 ? 0.6 : 1.1); });
    disc(land.sun, 83, 15, 8);
    if (land.stars) disc(land.sky, 87, 12, 7);
  }
  function hills(a, b) {
    if (land.mesa) {
      path(a || land.far, 'M0 46V30H5L8 20H24L27 30L33 46H52L60 24H64L66 16H80L83 26H90L94 40L100 42V72H0Z');
      path(b || land.mid, 'M0 54L6 40H20L26 52H40L46 56H66L74 42H92L96 50L100 52V72H0Z');
    } else if (land.dunes) {
      path(a || land.far, 'M0 40Q18 16 40 38Q60 20 72 30Q86 40 100 24V72H0Z');
      path(b || land.mid, 'M0 54Q22 36 46 52Q66 58 82 42Q92 36 100 44V72H0Z');
    } else {
      path(a || land.far, 'M0 46L18 24L32 40L52 14L74 42L86 28L100 44V72H0Z');
      path(PALE, 'M52 14L60 24L55 23L51 27L47 21ZM18 24L24 31L19 30L16 33L13 30Z');
      path(b || land.mid, 'M0 52L22 38L40 54L64 34L100 56V72H0Z');
    }
    if (land.trees) [[5, 56, 1], [13, 58, 0.7], [95, 57, 0.9], [87, 58, 0.6]].forEach(function (t) { path(land.stars ? DARK : PINE, 'M' + t[0] + ' ' + (t[1] - 20 * t[2]) + 'L' + (t[0] + 6 * t[2]) + ' ' + t[1] + 'H' + (t[0] - 6 * t[2]) + 'Z'); });
  }
  function ground(color) {
    path(color || land.ground, 'M0 55Q50 49 100 55V72H0Z');
    path(color ? 'rgba(17,27,34,0.14)' : land.low, 'M0 65Q34 60 62 66Q82 70 100 63V72H0Z');
  }
  // Behind a badge: a poster sunburst.
  function burst(back, ray) {
    box(back, 0, 0, 100, 72);
    for (var i = 0; i < 12; i++) {
      var a = i * TAU / 12, w = TAU / 26;
      path(ray, 'M50 36L' + (50 + 90 * Math.cos(a - w / 2)) + ' ' + (36 + 90 * Math.sin(a - w / 2)) + 'L' + (50 + 90 * Math.cos(a + w / 2)) + ' ' + (36 + 90 * Math.sin(a + w / 2)) + 'Z');
    }
  }
  function wheel(x, y, r) { disc(NIGHT, x, y, r); disc(DARK, x, y, r * 0.8); disc(PALE, x, y, r * 0.35); }
  function log(x, y, r) { disc(WOOD2, x, y, r); disc('#D9A86A', x, y, r * 0.62); disc(WOOD, x, y, r * 0.2); }
  function rock(x, y, s, c) { path(c || STONE, 'M' + (x - s) + ' ' + y + 'L' + (x - s * 0.6) + ' ' + (y - s * 0.8) + 'L' + (x + s * 0.2) + ' ' + (y - s) + 'L' + (x + s) + ' ' + (y - s * 0.2) + 'L' + (x + s * 0.7) + ' ' + y + 'Z'); }
  function flame(x, y, s) { path(RED, 'M' + (x - s * 0.6) + ' ' + y + 'Q' + (x - s * 0.7) + ' ' + (y - s) + ' ' + x + ' ' + (y - s * 1.7) + 'Q' + (x + s * 0.8) + ' ' + (y - s) + ' ' + (x + s * 0.6) + ' ' + y + 'Z'); path(OCHRE, 'M' + (x - s * 0.35) + ' ' + y + 'Q' + x + ' ' + (y - s * 1.1) + ' ' + (x + s * 0.35) + ' ' + y + 'Z'); }
  function jerry(x, y, s) { at(x, y, s, 0, function () { outlined(function () { path(RED, 'M-14 -16H6L10 -22H16V-14L14 -12V20Q14 23 11 23H-11Q-14 23 -14 20Z'); line(RED, 4, 'M-10 -20H4'); }); line('#7D241B', 3, 'M-9 -6L9 14M9 -6L-9 14'); }); }
  function pennant(x, y) { line(NIGHT, 2.5, 'M' + x + ' ' + y + 'v-18'); path(RED, 'M' + x + ' ' + (y - 18) + 'l14 4l-14 5Z'); }
  // A badge is a round-shouldered shield with a place painted in it.
  function shield(ring, paint) {
    // Kept well inside the picture, since small cards trim its top and bottom.
    ctx.save(); ctx.translate(50, 36); ctx.scale(0.86, 0.86); ctx.translate(-50, -36);
    outlined(function () { path(ring, 'M50 4L78 12V38Q78 58 50 68Q22 58 22 38V12Z'); });
    ctx.save(); ctx.clip(trace('M50 10L72 17V37Q72 53 50 62Q28 53 28 37V17Z')); paint(); ctx.restore(); ctx.restore();
  }

  var ART = {
    jerry: function () { sky(); hills(); ground(); jerry(50, 36, 1.15); },
    drum: function () { sky(); hills(); ground(); outlined(function () { box(RUST, 33, 14, 34, 48, 6); }); line(NIGHT, 3, 'M33 27H67M33 48H67'); disc(PALE, 50, 37, 6); path(RED, 'M50 32Q55 38 50 41Q45 38 50 32Z'); },
    tanker: function () { sky(); hills(); ground(); outlined(function () { box(SLATE, 8, 28, 52, 24, 11); path(RUST, 'M63 52V30H76L90 44V52Z'); box(NIGHT, 8, 50, 82, 6, 2); }); path(PALE, 'M67 34H75L83 43H67Z'); line(OCHRE, 3, 'M18 40H52'); outlined(function () { wheel(20, 58, 8); wheel(40, 58, 8); wheel(76, 58, 8); }); },
    creek: function () { burst(NIGHT, '#2E4553'); shield(SLATE, function () { sky(); hills(); path(MIST, 'M40 72Q62 58 44 50Q30 44 56 38Q70 50 58 56Q74 64 66 72Z'); at(30, 46, 0.6, 0, function () { outlined(function () { path(PINE, 'M0 -26L12 0H-12Z'); }); }); }); },
    imogene: function () { burst(SLATE, '#4A6473'); shield(OCHRE, function () { sky(); path(MIST, 'M10 54L40 16L62 54Z'); path(SLATE, 'M34 62L68 24L100 62Z'); path(PALE, 'M40 16L49 28L43 27L39 32L33 25Z'); path(PALE, 'M68 24L76 33L69 32L64 36L60 33Z'); ground(RUST); line(OCHRE, 4, 'M40 66Q64 56 46 50Q34 46 52 38'); }); },
    rubicon: function () { burst('#6E3F22', '#834E28'); shield(RUST, function () { sky(); hills(); ground(); outlined(function () { rock(41, 54, 10); rock(59, 55, 11); rock(50, 43, 8, MIST); }); pennant(49, 35); }); },
    bear: function () { burst('#3A4C3E', '#4A604E'); shield(MIST, function () { sky(); hills(); ground(LOW); outlined(function () { disc(DARK, 39, 24, 7); disc(DARK, 61, 24, 7); disc(DARK, 50, 40, 17); disc('#5E4A3A', 50, 48, 9, 7); }); disc(PALE, 44, 36, 2.6); disc(PALE, 56, 36, 2.6); disc(DARK, 50, 45, 3.2); }); },
    mud: function () { sky('#D8C39A'); hills(); ground('#7A5530'); outlined(function () { path('#5E3D24', 'M10 55Q14 40 32 44Q36 30 56 38Q74 30 82 44Q96 48 90 60Q70 70 40 66Q12 68 10 55Z'); }); disc('#8A6A45', 40, 52, 9, 4); disc('#8A6A45', 67, 56, 7, 3); disc(PALE, 62, 48, 2.6); },
    hatchet: function () { sky(); hills(); ground(); outlined(function () { line(WOOD, 8, 'M28 62L66 20'); path(STONE, 'M58 14Q78 10 84 30Q70 30 64 36L52 22Z'); }); line(PALE, 2.5, 'M80 28Q70 27 64 33'); outlined(function () { log(76, 58, 9); }); },
    prybar: function () { sky(); hills(); ground(); outlined(function () { line(NIGHT, 7, 'M20 62L66 24Q76 16 82 24'); rock(60, 62, 17); rock(36, 66, 9, MIST); }); line(MIST, 2, 'M22 60L60 29'); },
    spotter: function () { sky(); hills(); ground(); outlined(function () { box(NIGHT, 22, 24, 24, 30, 9); box(NIGHT, 54, 24, 24, 30, 9); box(SLATE, 42, 30, 16, 12, 3); }); disc(MIST, 34, 48, 9); disc(MIST, 66, 48, 9); disc(PALE, 31, 45, 3); disc(PALE, 63, 45, 3); },
    helper: function () { sky(); hills(); ground(); outlined(function () { path(SLATE, 'M26 72Q28 48 50 48Q72 48 74 72Z'); disc('#C88B62', 50, 36, 13); path(OCHRE, 'M33 30Q35 12 50 12Q65 12 67 30H72V34H28V30Z'); }); line(OCHRE, 4, 'M40 56L44 72M60 56L56 72'); disc(DARK, 45, 37, 2); disc(DARK, 55, 37, 2); line(DARK, 1.8, 'M45 43Q50 46 55 43'); },
    firewood: function () { sky(); hills(); ground(); outlined(function () { log(30, 56, 12); log(54, 56, 12); log(78, 56, 12); log(42, 37, 12); log(66, 37, 12); log(54, 19, 12); }); },
    crusher: function () { sky(); hills(); ground(); outlined(function () { path(OCHRE, 'M26 16H72L62 38H36Z'); box(SLATE, 30, 38, 38, 20, 4); rock(20, 16, 9); rock(82, 64, 8); rock(70, 66, 6, MIST); rock(90, 66, 5, MIST); rock(50, 16, 10, MIST); }); disc(NIGHT, 49, 48, 7); disc(PALE, 49, 48, 2.5); line(SLATE, 6, 'M68 52L80 58'); },
    kitchen: function () { sky(); hills(); ground(); outlined(function () { line(WOOD, 7, 'M26 66L70 56M30 56L74 66'); }); flame(40, 60, 12); flame(58, 60, 14); flame(50, 62, 18); outlined(function () { path(MIST, 'M30 22H70L66 42Q65 46 60 46H40Q35 46 34 42Z'); line(MIST, 3, 'M30 22Q50 6 70 22'); }); box(SLATE, 30, 21, 40, 5, 2); },
    supply: function () { sky(); hills(); ground(); outlined(function () { box(WOOD, 12, 34, 30, 28, 3); box(WOOD, 27, 10, 28, 24, 3); path(SLATE, 'M52 56V34H74L90 46V56Z'); }); line(WOOD2, 3, 'M12 44H42M27 19H55'); path(PALE, 'M62 38H73L83 47H62Z'); outlined(function () { wheel(62, 60, 8); wheel(82, 60, 8); }); },
    winch: function () { sky(); hills(); ground(); outlined(function () { box(NIGHT, 14, 24, 10, 38, 3); box(NIGHT, 52, 24, 10, 38, 3); box(MIST, 22, 30, 32, 26, 3); line(DARK, 3, 'M54 34Q72 34 76 48'); line(RED, 5, 'M76 48v6q0 8 8 8q7 0 7-8'); }); line(SLATE, 3, 'M29 31L25 55M37 31L33 55M45 31L41 55M53 31L49 55'); },
    towrope: function () { sky(); hills(); ground(); at(50, 48, 0.88, 0, function () { at(-48, -48, 0, 0, function () { outlined(function () { line(OCHRE, 7, 'M10 54Q26 66 38 50Q50 34 62 46Q74 58 86 36'); line(NIGHT, 6, 'M10 54a9 9 0 1 1 6-12'); line(NIGHT, 6, 'M86 36a9 9 0 1 1 -12-8'); }); line(PALE, 1.6, 'M16 58L22 62M28 57L33 60M44 40L49 45M56 40L60 44M72 49L76 46'); }); }); },
    lights: function () { sky(); hills(); ground(); path('rgba(246,214,122,0.45)', 'M34 34L0 8V70Z'); path('rgba(246,214,122,0.45)', 'M66 34L100 8V70Z'); outlined(function () { box(RUST, 26, 20, 48, 40, 8); disc(PALE, 37, 36, 9); disc(PALE, 63, 36, 9); box(NIGHT, 30, 50, 40, 8, 3); }); disc('#FFE3A0', 37, 36, 5); disc('#FFE3A0', 63, 36, 5); },
    shortcut: function () { sky(); hills(); ground(); line(PALE, 6, 'M8 72Q36 62 28 52M92 72Q58 62 76 48'); outlined(function () { box(WOOD2, 47, 24, 7, 40, 2); path(OCHRE, 'M22 14H66L78 23L66 32H22Z'); path(RUST, 'M78 36H38L28 44L38 52H78Z'); }); line(NIGHT, 3, 'M34 23H60M44 44H68'); },
    tuneup: function () { sky(); hills(); ground(); outlined(function () { line(MIST, 10, 'M30 60L64 28'); path(MIST, 'M60 14a15 15 0 0 0 -2 26l14 -1a15 15 0 0 0 6 -23l-6 10l-9 -3Z'); disc(MIST, 30, 60, 10); }); disc(CREAM, 30, 60, 4); },
    skirun: function () { sky(); hills(); path(SNOW, 'M0 26Q30 30 56 46T100 64V72H0Z'); at(52, 46, 1, 0.34, function () { outlined(function () { line(RED, 5, 'M-30 0H26q8 0 10-8'); line(NIGHT, 5, 'M-24 9H32q8 0 10-8'); }); }); },
    flare: function () { sky(); hills(); ground(); disc('rgba(224,162,58,0.35)', 62, 20, 20); outlined(function () { line(RED, 9, 'M34 64L58 30'); }); flame(62, 30, 12); disc(OCHRE, 74, 14, 2.5); disc(OCHRE, 50, 10, 2); disc(PALE, 66, 8, 1.8); },
    radio: function () { sky(); hills(); ground(); outlined(function () { line(NIGHT, 4, 'M36 66L50 14L64 66M41 48L59 48M45 32L55 32M41 48L55 32M59 48L45 32'); disc(RED, 50, 12, 5); }); line(RUST, 3, 'M38 6q-6 7 0 14M62 6q6 7 0 14M30 2q-10 11 0 22M70 2q10 11 0 22'); },
    weeds: function () { sky(); hills(); ground(); [[34, 44, 18], [70, 52, 12]].forEach(function (w) { at(w[0], w[1], w[2] / 18, 0, function () { outlined(function () { disc(LOW, 0, 0, 17); }); line(WOOD2, 2, 'M-13-7Q0 6 13-9M-15 3Q0-12 15 6M-9 13Q6-4 3-16M-6-15Q-14 4 9 14'); }); }); line(MIST, 3, 'M4 30H14M2 44H10M6 58H16'); },
    elk: function () { sky(); hills(); ground(); outlined(function () { line(WOOD2, 4, 'M42 30Q24 28 20 8M28 20L14 18M34 26L32 10M58 30Q76 28 80 8M72 20L86 18M66 26L68 10'); path(WOOD, 'M39 30Q50 24 61 30L57 56Q55 66 50 66Q45 66 43 56Z'); path(WOOD, 'M40 32L28 36L40 42Z'); path(WOOD, 'M60 32L72 36L60 42Z'); }); disc(DARK, 45, 40, 2.4); disc(DARK, 55, 40, 2.4); disc(DARK, 50, 60, 5, 3.6); },
    mudpit: function () { sky(); hills(); ground('#7A5530'); outlined(function () { path(SLATE, 'M26 46L30 26H60L70 38L82 40V52H26Z'); }); path(PALE, 'M34 30H46V38H34ZM50 30H59L66 38H50Z'); outlined(function () { wheel(38, 52, 9); wheel(70, 52, 9); path('#5E3D24', 'M6 58Q18 48 34 56Q50 48 62 56Q80 48 96 58Q82 70 50 68Q18 70 6 58Z'); }); disc('#5E3D24', 20, 42, 3); disc('#5E3D24', 14, 34, 2); disc('#5E3D24', 90, 42, 3); }
  };

  var cache = {};
  // A card's picture as an image address, drawn once and kept.
  var canvases = {};
  function picture(id) {
    if (canvases[id]) return canvases[id];
    var c = document.createElement('canvas'); c.width = 400; c.height = 288;
    ctx = c.getContext('2d'); ctx.rim = 4; ctx.scale(4, 4);
    land = LANDS[PLACE[id]];
    ART[id]();
    land = LANDS.day;
    return (canvases[id] = c);
  }
  function art(id) { return cache[id] || (cache[id] = picture(id).toDataURL()); }

  // ---------- The camp behind the table, also the picture for sharing ----------

  function hash(n) { var v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); }
  function ridge(color, base, tall, seed, step, w, h) {
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, h); ctx.lineTo(0, base);
    for (var x = 0, n = seed; x < w + step; x += step, n++) { ctx.lineTo(x + step * 0.5, base - tall * (0.45 + 0.55 * hash(n))); ctx.lineTo(x + step, base - tall * 0.2 * hash(n + 9)); }
    ctx.lineTo(w, h); ctx.fill();
  }
  function truck(i, x, y, s) {
    at(x, y, s, 0, function () {
      outlined(function () {
        if (i === 0) { box(DARK, -13, -74, 14, 40, 5); path(RUST, 'M2-62 5-94Q5-97 9-97H94L103-66 148-62Q153-61 153-55V-42H162V-30H-4V-40H2Z'); }
        else if (i === 1) path(SLATE, 'M0-62 5-92H86V-95H146L156-66 204-62Q209-61 209-55V-42H216V-30H-5V-40H0Z');
        else { path(NIGHT, 'M0-62H84L87-88Q88-92 92-92H124Q128-92 130-89L148-63 188-58Q196-56 197-48V-30H201V-22H-4V-31H0Z'); path(OCHRE, 'M4-100Q4-104 8-104H76Q80-104 80-100V-86H4Z'); line(SLATE, 5, 'M2-84H82M12-84V-60M72-84V-60'); }
      });
      if (i === 0) { path(PALE, 'M13-90H58V-68H11ZM66-90H89L96-68H66Z'); line(NIGHT, 2.5, 'M62-94V-34M99-64V-34M4-63H60'); }
      else if (i === 1) { path(PALE, 'M14-86H44V-69H11ZM49-86H79V-69H49ZM93-88H114V-67H93ZM119-88H141L148-67H119Z'); line(NIGHT, 2.5, 'M86-92V-34M2-63H84M116.5-66V-34M150-64V-34'); }
      else { path(PALE, 'M93-86H105V-64H91ZM109-86H123L138-64H109Z'); line(MIST, 2.5, 'M85-61V-27M0-44H84'); path(SLATE, 'M24-79H62V-69H24Z'); }
      (i === 0 ? [34, 130] : i === 1 ? [42, 180] : [42, 160]).forEach(function (x) { outlined(function () { disc(NIGHT, x, -25, 25); }); disc(DARK, x, -25, 21.5); line(MIST, 3.5, 'M' + x + ' -43V-7M' + (x - 15.6) + ' -34L' + (x + 15.6) + ' -16M' + (x - 15.6) + ' -16L' + (x + 15.6) + ' -34'); disc(PALE, x, -25, 10.5); line(DARK, 3, 'M' + (x - 7) + ' -25H' + (x + 7) + 'M' + x + ' -32V-18'); });
    });
  }
  // A truck as an image address, for the three trucks on the table.
  function truckArt(i) {
    var key = 'truck' + i;
    if (cache[key]) return cache[key];
    var c = document.createElement('canvas'); c.width = 240; c.height = 120;
    ctx = c.getContext('2d'); ctx.rim = 1.4;
    var w = [176, 236, 216][i];
    truck(i, (240 - w * 0.95) / 2 + 8, 114, 0.95);
    return (cache[key] = c.toDataURL());
  }
  // The camp: sky, three layers of mountains, ground, pines and a fire, with the convoy parked if asked.
  function camp(canvas, w, h, dpr, o) {
    o = o || {};
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx = canvas.getContext('2d'); ctx.rim = dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var base = o.base || h * 0.72, unit = Math.min(w, 900) / 100;
    box(CREAM, 0, 0, w, h);
    disc(PALE, w * 0.82, base * 0.3, Math.max(14, unit * 4));
    ridge(MIST, base * 0.82, base * 0.34, 3, Math.max(90, w / 6), w, h);
    ridge(SLATE, base * 0.92, base * 0.28, 11, Math.max(70, w / 8), w, h);
    ridge(NIGHT, base, base * 0.16, 23, Math.max(60, w / 9), w, h);
    path(RUST, 'M0 ' + base + 'Q' + w / 2 + ' ' + (base - 14) + ' ' + w + ' ' + base + 'V' + h + 'H0Z');
    path(OCHRE, 'M0 ' + (base + 7) + 'Q' + w / 2 + ' ' + (base - 6) + ' ' + w + ' ' + (base + 7) + 'V' + h + 'H0Z');
    var low = Math.min(h - 10, base + (h - base) * 0.6);
    path(LOW, 'M0 ' + low + 'Q' + w / 2 + ' ' + (low - 12) + ' ' + w + ' ' + (low + 6) + 'V' + h + 'H0Z');
    if (o.trees !== false) [0.04, 0.11, 0.9, 0.97].forEach(function (x, i) {
      var s = Math.max(22, unit * (i % 2 ? 5 : 7));
      outlined(function () { path(PINE, 'M' + (w * x) + ' ' + (base - s * 1.5) + 'l' + s * 0.45 + ' ' + s * 1.5 + 'h' + -s * 0.9 + 'Z'); });
    });
    if (o.trucks) {
      var sc = Math.min(o.scale || 0.5, (w - 20) / 640);
      var x = w / 2 - 300 * sc;
      truck(0, x, base + 14, sc); truck(1, x + 180 * sc, base + 14, sc); truck(2, x + 410 * sc, base + 14, sc);
    }
  }

  return { art: art, picture: picture, truckArt: truckArt, camp: camp, has: function (id) { return !!ART[id]; } };
})();
