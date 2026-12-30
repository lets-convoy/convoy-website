// What you see: the mountain, the boulder, everything it hits and the dust. The rules are in sim.js, the renderer in
// ../../assets/3d/gl.js. The same flat colors and pale outline as No Way Back. On WebGL 2, pieces.js adds the splinters.
//   var D = ROCKFALL_DRAW.create(canvas, { keep })     or null without WebGL
//   D.map(id)                  builds a mountain, which takes a moment
//   D.event(s, e), D.tick(s, dt, calm)
//   D.eye()                    where the camera is, for a replay to set off from and come back to
//   D.aside(seconds)           clears the dust and bits for a replay of the last few seconds, and returns how to put them back
//   D.draw(s, o)               o: { w, h, dt, ghosts: [{ x, y, z, color, size }], fly: a point to look down on, still }. It returns where things are on screen
window.ROCKFALL_DRAW = (function () {
  'use strict';
  var GL = window.CONVOY_GL, PIECES = window.ROCKFALL_PIECES, M = GL.M, SIM = window.ROCKFALL, MODELS = window.CONVOY_MODELS;
  var PALE = '#FBF6EA', NIGHT = '#22333F', DARK = '#111B22', MIST = '#8FA3AB', SLATE = '#3C5361', TAU = Math.PI * 2;

  var LOOKS = {
    alpine: { deep: '#736859', sky: '#E6E6D4', sun: '#FBF6EA', far: '#A9BAC0', mid: '#5E7482', near: '#3C5361', haze: '#C6CFC0', a: '#8F9A5C', b: '#9FA768', c: '#7E8B56', steep: '#857A6B', road: '#D9A550', scar: '#7C5A38', line: PALE, dust: '#D9C49A', boulder: '#7D868A', trees: ['pine', 'pine', 'pine', 'aspen', 'boulder'], tree: 'pine', scrub: '#5F6E3F', water: '#5C8FA8', bank: '#B9AE86', woods: 1 },
    snow: { deep: '#7E939C', sky: '#CFDDE3', sun: '#FBF6EA', far: '#B3C5CE', mid: '#7390A0', near: '#3C5361', haze: '#C4D3DA', a: '#E6ECEB', b: '#D5E0E4', c: '#DCE5E7', steep: '#8FA3AB', road: '#C9B694', scar: '#8A6C4E', line: '#7390A0', dust: '#FBF6EA', boulder: '#66727A', trees: ['pinesnow', 'pinesnow', 'pinesnow', 'boulder'], tree: 'pinesnow', scrub: '#8A7E62', water: '#6D97AE', bank: '#FBF6EA', woods: 0.8 },
    tundra: { deep: '#76704F', sky: '#E9E7D0', sun: '#FBF6EA', far: '#AAB8B4', mid: '#6E8074', near: '#45574A', haze: '#CDD0BC', a: '#A9A45E', b: '#B6AE68', c: '#98934F', steep: '#8C8266', road: '#D9C08A', scar: '#6E4E30', line: PALE, dust: '#D9C79A', boulder: '#6E7274', trees: ['pine', 'aspen', 'boulder'], tree: 'aspen', scrub: '#7C7A3C', water: '#5C8FA8', bank: '#C7BC8C', woods: 0.4 },
    redrock: { deep: '#7E4630', sky: '#F0DFC2', sun: '#FBF6EA', far: '#C9A08A', mid: '#A9674A', near: '#6E3B2C', haze: '#DDC0A2', a: '#BC7446', b: '#C78352', c: '#A8643C', steep: '#8B4A32', road: '#E4BE86', scar: '#5A2F1E', line: PALE, dust: '#E0B48C', boulder: '#6B3F33', trees: ['boulder', 'pine', 'boulder'], tree: 'pine', scrub: '#7A6438', water: '#54808E', bank: '#D3A477', woods: 0.4 },
    talus: { deep: '#655D55', sky: '#EFE3CB', sun: '#FBF6EA', far: '#B7B4AA', mid: '#7C7A75', near: '#4B4C4E', haze: '#CFC6B2', a: '#B0A894', b: '#BBB3A0', c: '#8F8A72', steep: '#766D64', road: '#DCC79F', scar: '#6B4A34', line: PALE, dust: '#D8CBB0', boulder: '#585250', trees: ['boulder', 'boulder', 'pine'], tree: 'pine', scrub: '#6E6A45', water: '#5E8C9C', bank: '#C9BFA5', woods: 0.5 }
  };
  // The map packs' own, each a change to one of those. from and over: where the haze starts and how far it takes. falls: what's coming down
  function like(name, o) { return Object.assign({}, LOOKS[name], o); }
  LOOKS.meadow = like('alpine', { sky: '#F3E6CB', far: '#8FA3AB', mid: '#5E7482', haze: '#C9CDB9', a: '#C9A85A', b: '#BC9F4E', c: '#8F9A5C', steep: '#A9672F', road: '#E0A23A', trees: ['aspen', 'oak', 'pine'], tree: 'aspen', woods: 0.7 });
  LOOKS.mesa = like('redrock', { deep: '#7E3B27', sky: '#F4D29C', far: '#DC9C6B', mid: '#B8623A', haze: '#E9B583', a: '#C9774B', b: '#BD6A40', c: '#C4803F', road: '#E8B874', dust: '#F4D29C', trees: ['cactus', 'boulder', 'cactus'], tree: 'cactus' });
  LOOKS.slickrock = like('mesa', { sky: '#D6E2DA', far: '#E0B08C', haze: '#E3C3A0', a: '#D98E5F', b: '#CF8152', c: '#E0A578', steep: '#B2633C', road: '#F2CFA2', trees: ['boulder', 'oak'], tree: 'oak', woods: 0.3 });
  LOOKS.dusk = like('mesa', { sky: '#EDB184', sun: '#FBE9C0', far: '#B06C66', mid: '#75485A', near: '#3A2C40', haze: '#D99474', a: '#9A5440', b: '#8C4B3A', c: '#A8654C', steep: '#5E2F2C', road: '#E0A577', dust: '#E9B98F' });
  LOOKS.badlands = like('redrock', { deep: '#5F4130', sky: '#F6DDB5', far: '#CDA680', mid: '#A06F4D', near: '#5F4130', haze: '#DDBB8F', a: '#C39A68', b: '#B88C5A', c: '#CDA878', steep: '#8A5C3C', road: '#E3C08E', dust: '#EFD7AE', trees: ['boulder', 'cactus'], tree: 'cactus', woods: 0.3 });
  LOOKS.dunes = like('badlands', { deep: '#B78A45', sky: '#CFE0E2', far: '#7FA9B8', mid: '#E3C585', near: '#CFA45C', haze: '#E0D5B8', a: '#E3C585', b: '#D9B877', c: '#CFA45C', steep: '#C99C52', road: '#F1DDAE', scar: '#9A7434', dust: '#F6E5BD', trees: ['grass', 'grass', 'boulder'], tree: 'grass', scrub: '#A69A55', bank: '#E8D3A0', woods: 0.25 });
  LOOKS.creek = like('dunes', { a: '#E3C48A', b: '#D9B87C', c: '#B9AE6A', trees: ['aspen', 'oak', 'bush'], tree: 'aspen', scrub: '#7C8A46', water: '#5C8FA8', woods: 0.4 });
  LOOKS.summit = like('tundra', { deep: '#736859', sky: '#D9E3E2', far: '#B4C3C9', mid: '#728A96', near: '#4A606C', haze: '#CBD4CF', a: '#A8A27E', b: '#EEF1EC', c: '#B5AE8C', steep: '#857C70', trees: ['boulder'], tree: 'pine' });
  LOOKS.summitcloud = like('summit', { sky: '#D6DBD8', haze: '#D6DBD8', from: 170, over: 520 });
  LOOKS.granite = like('talus', { deep: '#6F7276', sky: '#D9E6E8', haze: '#D2D8D3', a: '#C6C3BA', b: '#D3D0C6', c: '#9FA47C', steep: '#8A8D90', boulder: '#8F9296', trees: ['pine', 'boulder', 'pine'], woods: 0.7 });
  LOOKS.aspens = like('meadow', { a: '#B7A24F', b: '#C9AC55', c: '#97934E', road: '#D99B45', trees: ['aspen', 'aspen', 'pine'], woods: 1 });
  LOOKS.forestfog = like('alpine', { sky: '#D3D6BF', haze: '#D3D6BF', far: '#B9BE90', mid: '#7F9058', near: '#46583A', a: '#7F9058', b: '#73844F', c: '#7C6040', steep: '#5A4630', road: '#B98A5A', trees: ['pine', 'pine', 'oak'], from: 160, over: 420 });
  LOOKS.aspenfog = like('aspens', { sky: '#DDDDCD', haze: '#DDDDCD', tree: 'aspen', from: 160, over: 430 });
  LOOKS.storm = like('badlands', { deep: '#3F454B', sky: '#A9B8BB', sun: '#DDE2DC', far: '#8296A0', mid: '#566C78', near: '#33454F', haze: '#97A6AA', a: '#8D8A78', b: '#7E7C6C', c: '#9A957F', steep: '#55504D', road: '#CDAE80', dust: '#C9BFA9', boulder: '#4B5056', trees: ['pine', 'boulder'], tree: 'pine' });
  LOOKS.powder = like('snow', { sky: '#BFD6E1', haze: '#CADAE1', woods: 1 });
  LOOKS.snowfall = like('snow', { falls: 'snow', from: 190, over: 600 });
  LOOKS.frozen = like('snow', { sky: '#F1DDC9', far: '#CDC4CB', mid: '#8E94A6', haze: '#E3DAD6', a: '#F0EEEA', b: '#E0E2E6', c: '#E8E6E6', water: '#BFDCE6' });
  LOOKS.night = like('alpine', { deep: '#2A2620', sky: '#16232D', sun: '#F3E6CB', far: '#34495A', mid: '#22333F', near: '#111B22', haze: '#16232D', a: '#6E6338', b: '#786C3D', c: '#5C5440', steep: '#5E4030', road: '#C9933A', scar: '#3A2A1E', line: '#F3E6CB', dust: '#8A7450', water: '#2F5266', bank: '#6E6650', trees: ['pine', 'pine', 'aspen', 'boulder'], from: 200, over: 640 });
  LOOKS.talusnight = like('night', { a: '#5E5A54', b: '#69645C', c: '#514E48', steep: '#46423E', boulder: '#585250', trees: ['boulder', 'boulder', 'pine'] });
  LOOKS.blizzard = like('snow', { sky: '#1D2C38', sun: '#C9D6DC', far: '#34495A', mid: '#26394A', near: '#16232D', haze: '#1D2C38', a: '#A9BAC4', b: '#98ABB6', c: '#A1B3BD', steep: '#5E7482', deep: '#4A606C', water: '#3F6478', bank: '#B9C8D0', falls: 'snow', from: 170, over: 520 });
  LOOKS.cinder = like('badlands', { deep: '#40343A', sky: '#F0DCBC', far: '#B79A86', mid: '#7B5648', near: '#40343A', haze: '#D5BC9F', a: '#514F52', b: '#48464A', c: '#7B4636', steep: '#6E3A2E', road: '#C79F78', dust: '#8D8078', boulder: '#35333A', trees: ['boulder', 'pine'], tree: 'pine', scrub: '#6E5A3A', bank: '#6E3A2E' });
  LOOKS.lavanight = like('cinder', { sky: '#2B1B26', sun: '#F0A03C', far: '#4A2A32', mid: '#331F29', near: '#1A141C', haze: '#331E27', a: '#5E5558', b: '#534B4F', c: '#6E4A40', steep: '#2E2C31', road: '#BFA08A', water: '#E8622C', bank: '#2E2C31', from: 210, over: 700 });
  LOOKS.eruption = like('lavanight', { a: '#6B5E5C', b: '#5E5352', c: '#785F56', steep: '#7A4636', road: '#D0AC8C', falls: 'ash' });
  var EACH = 1000, CALM = 200; // Little pieces off each vehicle, and fewer for anyone who's asked for less motion
  var SXS = ['#A3352A', '#E8622C', '#2F7F86', '#E0A23A', '#6F4E8C', '#FBF6EA', '#4C7A3D'];
  var CREW = { rust: '#A9672F', slate: '#3C5361', ochre: '#E0A23A' };

  // ---------- Shapes ----------

  function mesh() { return { v: [], c: [] }; }
  function tri(m, a, b, c, col) { m.v.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); m.c.push(col); }
  function quad(m, a, b, c, d, col) { tri(m, a, b, c, col); tri(m, a, c, d, col); }
  function add() { var out = mesh(); [].forEach.call(arguments, function (p) { Array.prototype.push.apply(out.v, p.v); Array.prototype.push.apply(out.c, p.c); }); return out; }
  // Eight corners: around one end, then the other. Wound so every face looks out
  function hexa(p, col) {
    var m = mesh(), v = 0, i;
    [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]].forEach(function (f) { quad(m, p[f[0]], p[f[1]], p[f[2]], p[f[3]], col); });
    for (i = 0; i < m.v.length; i += 9) { var a = m.v; v += a[i] * (a[i + 4] * a[i + 8] - a[i + 5] * a[i + 7]) - a[i + 1] * (a[i + 3] * a[i + 8] - a[i + 5] * a[i + 6]) + a[i + 2] * (a[i + 3] * a[i + 7] - a[i + 4] * a[i + 6]); }
    if (v < 0) for (i = 0; i < m.v.length; i += 9) for (var k = 0; k < 3; k++) { var t = m.v[i + 3 + k]; m.v[i + 3 + k] = m.v[i + 6 + k]; m.v[i + 6 + k] = t; }
    return m;
  }
  function box(x0, x1, y0, y1, z0, z1, col) { return hexa([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], col); }
  function bar(a, b, w, col) {
    var u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], r = Math.abs(u[0]) > Math.abs(u[2]) ? [0, 0, 1] : [1, 0, 0];
    function cross(p, q) { return [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]; }
    function size(p) { var l = Math.hypot(p[0], p[1], p[2]) || 1; return [p[0] / l * w / 2, p[1] / l * w / 2, p[2] / l * w / 2]; }
    var s = size(cross(u, r)), t = size(cross(u, s));
    function at(p, i, j) { return [p[0] + s[0] * i + t[0] * j, p[1] + s[1] * i + t[1] * j, p[2] + s[2] * i + t[2] * j]; }
    return hexa([at(a, -1, -1), at(a, 1, -1), at(a, 1, 1), at(a, -1, 1), at(b, -1, -1), at(b, 1, -1), at(b, 1, 1), at(b, -1, 1)], col);
  }
  // A wheel on its side, axle along x
  function wheel(x, y, z, r, w) {
    var m = mesh(), n = 8, i;
    function p(a, rad, dx) { return [x + dx, y + Math.sin(a) * rad, z + Math.cos(a) * rad]; }
    for (i = 0; i < n; i++) {
      var a = i / n * TAU, b = (i + 1) / n * TAU;
      quad(m, p(a, r, -w / 2), p(a, r, w / 2), p(b, r, w / 2), p(b, r, -w / 2), DARK);
      [-1, 1].forEach(function (s) {
        var A = p(a, r, s * w / 2), B = p(b, r, s * w / 2), C = p(b, r * 0.45, s * w / 2), D = p(a, r * 0.45, s * w / 2), O = [x + s * w / 2, y, z];
        if (s < 0) { quad(m, A, B, C, D, DARK); tri(m, D, C, O, MIST); } else { quad(m, B, A, D, C, DARK); tri(m, C, D, O, MIST); }
      });
    }
    return m;
  }
  // What they ride. -z is ahead. The things that say off-road toy and not jeep: fat tires out past the body, bare
  // suspension, air under the floor, no doors, helmets in plain sight and a flag on a whip
  var WRECK = '#4A4C4E', SPRING = '#E0A23A', WHIP = '#E8622C';
  // A rider: hips at (x, y, z), leaning lean meters forward, in a jacket and a full-face helmet with a dark visor
  function rider(x, y, z, lean, jacket, helmet) {
    var hy = y + 0.78, hz = z - lean;
    return add(bar([x, y, z], [x, y + 0.6, hz], 0.36, jacket), box(x - 0.23, x + 0.23, hy - 0.2, hy + 0.24, hz - 0.22, hz + 0.22, helmet), box(x - 0.19, x + 0.19, hy - 0.04, hy + 0.12, hz - 0.25, hz - 0.21, DARK));
  }
  function whip(x, y, z) {
    var out = bar([x, y, z], [x, y + 2.7, z + 0.35], 0.08, NIGHT), a = [x, y + 2.75, z + 0.36], b = [x, y + 2.15, z + 0.28], c = [x, y + 2.45, z + 1.25];
    tri(out, a, b, c, WHIP); tri(out, a, c, b, WHIP);
    return out;
  }
  // A side by side, with two seats or four. A wreck is what's left once everything has come off it: see pieces()
  function sxs(kind, paint, broke) {
    var long = kind === 'four' ? 1.0 : kind === 'hauler' ? 0.5 : 0, body = broke ? WRECK : paint, cage = broke ? WRECK : NIGHT, top = broke ? 2.0 : 2.45, lean = broke ? 0.3 : 0, back = 1.05 + long;
    var out = add(
      box(-0.62, 0.62, 0.72, 0.95, -1.2, back + 0.25, cage),                                    // the floor, well off the ground
      box(-0.7, 0.7, 0.95, 1.34, back - 0.3, back + 0.3, body)
    );
    if (!broke) {
      out = add(out,
        hexa([[-0.3, 0.86, -1.95], [0.3, 0.86, -1.95], [0.72, 0.92, -0.6], [-0.72, 0.92, -0.6], [-0.26, 1.02, -1.9], [0.26, 1.02, -1.9], [0.72, 1.42, -0.6], [-0.72, 1.42, -0.6]], body), // a beak of a hood
        box(-0.26, -0.08, 0.9, 1.04, -1.99, -1.9, PALE), box(0.08, 0.26, 0.9, 1.04, -1.99, -1.9, PALE),
        box(-0.72, -0.62, 0.95, 1.18, -0.6, back, body), box(0.62, 0.72, 0.95, 1.18, -0.6, back, body), // low sills, and nothing else at the sides
        rider(-0.34, 1.05, 0.05, 0.05, NIGHT, PALE), rider(0.34, 1.05, 0.05, 0.05, '#2F7F86', SPRING),
        whip(0.6, 1.34, back + 0.2)
      );
      if (long) out = add(out, rider(-0.34, 1.05, 0.95, 0.05, '#A3352A', '#2F7F86'), rider(0.34, 1.05, 0.95, 0.05, SLATE, PALE));
    }
    [-1, 1].forEach(function (side) {
      var x = side * 0.7, t = side * 0.62 + lean;
      // The roll cage: up the windscreen, along the top and all the way down to the tail
      out = add(out, bar([x, 1.3, -0.65], [t, top, -0.15], 0.14, cage), bar([t, top, -0.15], [t, top, 0.45 + long], 0.14, cage), bar([t, top, 0.45 + long], [x, 1.2, back + 0.3], 0.14, cage), bar([x, 1.15, 0.45 + long * 0.45], [t, top, 0.45 + long * 0.45], 0.12, cage), bar([x, 1.55, -0.45], [x, 1.2, 0.45 + long * 0.45], 0.09, cage));
      [-1.25, back].forEach(function (z) {
        out = add(out, bar([side * 0.5, 0.82, z], [side * 1.15, 0.64, z], 0.16, NIGHT));
        if (!broke) out = add(out, bar([side * 0.55, 1.35, z], [side * 0.98, 0.72, z], 0.17, SPRING), wheel(side * 1.28, 0.64, z, 0.64, 0.46),
          box(side * 1.28 - 0.27, side * 1.28 + 0.27, 1.34, 1.43, z - 0.5, z + 0.5, body)); // a flare over each tire
      });
    });
    out = add(out, bar([-0.62 + lean, top, -0.15], [0.62 + lean, top, -0.15], 0.14, cage), bar([-0.62 + lean, top, 0.45 + long], [0.62 + lean, top, 0.45 + long], 0.14, cage));
    if (!broke) out = add(out, box(-0.7, 0.7, top + 0.05, top + 0.14, -0.2, 0.5 + long, body));
    if (kind === 'hauler' && !broke) out = add(out, box(-0.66, -0.04, 1.34, 1.92, 1.25, 1.72, '#A3352A'), box(0.04, 0.66, 1.34, 1.92, 1.25, 1.72, '#A3352A'), box(-0.5, -0.2, 1.92, 2.02, 1.4, 1.55, PALE), box(0.2, 0.5, 1.92, 2.02, 1.4, 1.55, PALE)); // cans of gas
    return out;
  }
  // A four-wheeler: one rider astride, hands on the bars
  function atv(paint, broke) {
    var out = add(
      box(-0.34, 0.34, 0.62, 0.98, -0.75, 0.75, broke ? WRECK : NIGHT),
      bar([0, 1.25, -0.45], [0, 1.6, -0.5], 0.12, NIGHT)
    );
    if (!broke) out = add(out,
      hexa([[-0.42, 0.95, -1.05], [0.42, 0.95, -1.05], [0.34, 0.98, -0.2], [-0.34, 0.98, -0.2], [-0.3, 1.1, -1.0], [0.3, 1.1, -1.0], [0.34, 1.32, -0.2], [-0.34, 1.32, -0.2]], paint),
      box(-0.27, 0.27, 0.98, 1.14, -0.2, 0.9, DARK),
      bar([-0.62, 1.66, -0.48], [0.62, 1.66, -0.48], 0.11, NIGHT),
      rider(0, 1.15, 0.25, 0.4, '#2F7F86', PALE),
      bar([-0.2, 1.15, 0.3], [-0.45, 0.62, -0.1], 0.2, DARK), bar([0.2, 1.15, 0.3], [0.45, 0.62, -0.1], 0.2, DARK)
    );
    [-1, 1].forEach(function (side) { [-0.85, 0.85].forEach(function (z) { out = add(out, bar([side * 0.25, 0.7, z], [side * 0.75, 0.58, z], 0.14, NIGHT)); if (!broke) out = add(out, wheel(side * 0.82, 0.55, z, 0.55, 0.42), box(side * 0.82 - 0.3, side * 0.82 + 0.3, 1.14, 1.25, z - 0.48, z + 0.48, paint)); }); });
    return out;
  }
  // A dirt bike: two skinny wheels, high fenders and a rider up on the pegs
  function bike(paint, broke) {
    var frame = add(
      bar([0, 0.68, -1.15], [0, 1.72, -0.55], 0.16, MIST), bar([-0.55, 1.82, -0.5], [0.55, 1.82, -0.5], 0.1, NIGHT),
      bar([0, 0.62, 1.05], [0, 0.85, 0.05], 0.18, NIGHT), box(-0.2, 0.2, 0.62, 1.05, -0.45, 0.25, DARK)
    );
    if (broke) return frame;
    return add(frame,
      wheel(0, 0.68, -1.15, 0.68, 0.24), wheel(0, 0.62, 1.05, 0.62, 0.3),
      hexa([[-0.22, 1.02, -0.65], [0.22, 1.02, -0.65], [0.2, 0.98, 0.15], [-0.2, 0.98, 0.15], [-0.18, 1.5, -0.55], [0.18, 1.5, -0.55], [0.17, 1.25, 0.15], [-0.17, 1.25, 0.15]], paint),
      box(-0.17, 0.17, 1.12, 1.28, 0.1, 0.85, DARK),
      hexa([[-0.2, 1.22, 0.8], [0.2, 1.22, 0.8], [0.14, 1.52, 1.75], [-0.14, 1.52, 1.75], [-0.2, 1.34, 0.8], [0.2, 1.34, 0.8], [0.14, 1.62, 1.75], [-0.14, 1.62, 1.75]], paint),
      hexa([[-0.18, 1.42, -1.75], [0.18, 1.42, -1.75], [0.18, 1.5, -0.8], [-0.18, 1.5, -0.8], [-0.18, 1.5, -1.75], [0.18, 1.5, -1.75], [0.18, 1.62, -0.8], [-0.18, 1.62, -0.8]], paint),
      box(-0.24, 0.24, 1.6, 1.92, -0.82, -0.7, PALE),
      rider(0, 1.45, 0.3, 0.4, paint, PALE),
      bar([-0.18, 1.45, 0.3], [-0.28, 0.75, -0.05], 0.2, DARK), bar([0.18, 1.45, 0.3], [0.28, 0.75, -0.05], 0.2, DARK)
    );
  }
  // What comes off one when it's hit, and what was packed on it. Riders jump clear and aren't part of it
  // Each: [key, how to make it around its own middle, where it sat]
  function pieces(kind, paint) {
    function slab(w, h, d, col) { return function () { return box(-w / 2, w / 2, -h / 2, h / 2, -d / 2, d / 2, col); }; }
    function tire(r, w) { return function () { return wheel(0, 0, 0, r, w); }; }
    function rod(len, col) { return function () { return bar([0, 0, -len / 2], [0, 0, len / 2], 0.14, col); }; }
    function cooler() { return add(box(-0.45, 0.45, -0.28, 0.18, -0.28, 0.28, '#2F7F86'), box(-0.48, 0.48, 0.18, 0.32, -0.3, 0.3, PALE)); }
    function can() { return add(box(-0.2, 0.2, -0.32, 0.28, -0.3, 0.3, '#A3352A'), box(-0.06, 0.06, 0.28, 0.4, -0.2, 0.05, NIGHT)); }
    function chair() { return add(box(-0.34, 0.34, -0.03, 0.03, -0.3, 0.3, SPRING), box(-0.34, 0.34, 0.03, 0.6, 0.24, 0.3, SPRING), bar([-0.32, 0, -0.28], [0.32, -0.55, 0.28], 0.07, NIGHT), bar([0.32, 0, -0.28], [-0.32, -0.55, 0.28], 0.07, NIGHT)); }
    function flag() { var m = bar([0, -1.2, 0], [0, 1.2, 0], 0.08, NIGHT); tri(m, [0, 1.2, 0], [0, 0.6, 0], [0, 0.9, 0.95], WHIP); tri(m, [0, 1.2, 0], [0, 0.9, 0.95], [0, 0.6, 0], WHIP); return m; }
    var out = [];
    function put(key, make, x, y, z, wheel) { out.push({ key: key, make: make, at: [x, y, z], wheel: !!wheel }); }
    if (kind === 'bike') {
      put('bike-front', tire(0.68, 0.24), 0, 0.68, -1.15, true); put('bike-back', tire(0.62, 0.3), 0, 0.62, 1.05, true);
      put('tank' + paint, slab(0.4, 0.4, 0.8, paint), 0, 1.3, -0.25); put('tail' + paint, slab(0.34, 0.14, 0.95, paint), 0, 1.45, 1.25); put('nose' + paint, slab(0.36, 0.12, 0.95, paint), 0, 1.55, -1.25);
      put('can', can, 0, 1.3, 0.6);
    } else if (kind === 'atv') {
      [-1, 1].forEach(function (side) { [-0.85, 0.85].forEach(function (z) { put('atv-wheel', tire(0.55, 0.42), side * 0.82, 0.55, z, true); put('fender' + paint, slab(0.6, 0.11, 0.96, paint), side * 0.82, 1.2, z); }); });
      put('cowl' + paint, slab(0.8, 0.35, 0.85, paint), 0, 1.15, -0.65); put('seat', slab(0.54, 0.16, 1.1, DARK), 0, 1.06, 0.35); put('bars', rod(1.24, NIGHT), 0, 1.66, -0.48);
      put('cooler', cooler, 0, 1.4, 0.8);
    } else {
      var back = kind === 'four' ? 2.05 : kind === 'hauler' ? 1.55 : 1.05;
      [-1, 1].forEach(function (side) {
        [-1.25, back].forEach(function (z) { put('sxs-wheel', tire(0.64, 0.46), side * 1.28, 0.64, z, true); });
        put('sill' + paint, slab(0.14, 0.25, back + 0.6, paint), side * 0.67, 1.06, (back - 0.6) / 2);
        put('flare' + paint, slab(0.54, 0.1, 1, paint), side * 1.28, 1.38, side < 0 ? -1.25 : back);
      });
      put('hood' + paint, slab(1.2, 0.22, 1.35, paint), 0, 1.2, -1.3); put('roof' + paint, slab(1.4, 0.1, back - 0.35, paint), 0, 2.55, (back - 0.45) / 2);
      put('bar', rod(1.5, NIGHT), 0, 2.3, -0.2); put('flag', flag, 0.6, 2.5, back + 0.2);
      put('cooler', cooler, -0.3, 1.5, back); put('chair', chair, 0.3, 1.6, back); put('can', can, 0.35, 1.5, back - 0.3);
      if (kind === 'hauler') { put('can', can, -0.35, 1.7, 1.45); put('can', can, 0.35, 1.7, 1.45); }
    }
    return out;
  }
  function ride(kind, paint, broke) { return kind === 'bike' ? bike(paint, broke) : kind === 'atv' ? atv(paint, broke) : sxs(kind, paint, broke); }
  // A lump of rock: a twice-cut icosahedron with its corners pushed about, the same every time
  function rock(r, col, col2) {
    var t = (1 + Math.sqrt(5)) / 2, P = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
    var F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    var seen = {}, m = mesh();
    function out(p) { var l = Math.hypot(p[0], p[1], p[2]), x = p[0] / l, y = p[1] / l, z = p[2] / l, k = seen[[x.toFixed(3), y.toFixed(3), z.toFixed(3)]] || (1 + 0.14 * Math.sin(x * 7.1 + y * 3.3) * Math.sin(z * 5.7 - y * 4.1) + 0.06 * Math.sin((x - z) * 13)); seen[[x.toFixed(3), y.toFixed(3), z.toFixed(3)]] = k; return [x * r * k, y * r * k, z * r * k]; }
    function mid(a, b) { return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; }
    F.forEach(function (f, n) {
      var a = out(P[f[0]]), b = out(P[f[1]]), c = out(P[f[2]]), ab = out(mid(a, b)), bc = out(mid(b, c)), ca = out(mid(c, a));
      [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]].forEach(function (q, i) { tri(m, q[0], q[1], q[2], (n * 4 + i) % 7 === 0 ? col2 : col); });
    });
    return m;
  }
  // Three fuel drums, red as fuel cans are
  function drums() {
    var out = mesh();
    function drum(x, z, y) {
      for (var i = 0; i < 8; i++) {
        var a = i / 8 * TAU, b = (i + 1) / 8 * TAU, r = 0.85;
        [[0, 0.5, '#A3352A'], [0.5, 0.75, PALE], [0.75, 1.9, '#A3352A']].forEach(function (band) { quad(out, [x + Math.cos(a) * r, y + band[1], z - Math.sin(a) * r], [x + Math.cos(a) * r, y + band[0], z - Math.sin(a) * r], [x + Math.cos(b) * r, y + band[0], z - Math.sin(b) * r], [x + Math.cos(b) * r, y + band[1], z - Math.sin(b) * r], band[2]); });
        tri(out, [x, y + 1.9, z], [x + Math.cos(a) * r, y + 1.9, z - Math.sin(a) * r], [x + Math.cos(b) * r, y + 1.9, z - Math.sin(b) * r], NIGHT);
      }
    }
    drum(-0.95, 0.4, 0); drum(0.95, 0.4, 0); drum(0, -1.1, 0); drum(0, -0.1, 1.9);
    return out;
  }
  // A red flag on a stick, by each pile that's ready to go
  function flagpole() { var m = add(bar([0, 0, 0], [0, 7, 0], 0.3, NIGHT)); tri(m, [0, 7, 0], [0, 5.2, 0], [3, 6.1, 0], '#A3352A'); tri(m, [0, 7, 0], [3, 6.1, 0], [0, 5.2, 0], '#A3352A'); return m; }
  function ring(color) { var m = mesh(); for (var i = 0; i < 32; i++) { var a = i / 32 * TAU, b = (i + 1) / 32 * TAU; quad(m, [Math.cos(a), 0, Math.sin(a)], [Math.cos(a) * 0.92, 0, Math.sin(a) * 0.92], [Math.cos(b) * 0.92, 0, Math.sin(b) * 0.92], [Math.cos(b), 0, Math.sin(b)], color); } m.plain = true; return m; }
  function arrow(color) { var m = mesh(); quad(m, [-0.7, 0, 0], [0.7, 0, 0], [0.7, 0, -5], [-0.7, 0, -5], color); tri(m, [-2, 0, -5], [2, 0, -5], [0, 0, -8], color); m.plain = true; return m; }

  function noise(x, z) {
    function h(a, b) { var s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }
    var i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
  }

  function create(canvas, how) {
    // gl.js asks for WebGL 1. It's handed WebGL 2 where there is one, and draws the same way on it
    canvas.getContext = function (type, o) { var get = HTMLCanvasElement.prototype.getContext; return get.call(this, 'webgl2', o) || get.call(this, type, o); };
    var R = GL.create(canvas, how && how.keep); delete canvas.getContext; if (!R) return null;
    var little = PIECES.create(R), calmer = window.matchMedia('(prefers-reduced-motion: reduce)'); // null without WebGL 2
    var id = '', g = null, L = null, ground = [], tiles = {}, sky = null, boulder = null, pole = null, ghostRocks = {}, cache = {}, puffs = [], fallen = [], debris = [], waves = [], pile = [], clock = 0, parts = {};
    var spin = [1, 0, 0, 0, 1, 0, 0, 0, 1], last = null, cam = null, ratio = 1, W = 1, H = 1, shake = 0, dustFor = 0;
    var drumMesh = drums(), LOOSE = 2.4, crag = null, loose = null, ringMesh = ring('#A3352A'), waveMesh = ring(PALE), arrowMesh = arrow('#A3352A');

    function model(kind, paint, broke) { var k = kind + paint + (broke ? 'x' : ''); return cache[k] || (cache[k] = ride(kind, paint, broke)); }
    function h(x, z) { return SIM.height(g, x, z); }
    var ROAD = 0.6; // meters the trail is laid above the ground
    var RUNOUT = 340; // meters of ground drawn below the land's bottom edge: the furthest a wreck slides is about 180

    // ---------- The mountain ----------

    function build(map) {
      if (map === id) return;
      ground.forEach(function (i) { R.free(i.mesh); }); Object.keys(tiles).forEach(function (k) { if (tiles[k].mesh) R.free(tiles[k].mesh); });
      id = map; g = SIM.ground(map); if (little) little.ground(g); L = LOOKS[SIM.MAPS[map].look]; ground = []; tiles = {};
      var TILE = 14, cells = g.n - 1, more = Math.ceil(RUNOUT / g.cell);
      // Past the land's last row the rules see it carry straight on, so that's what's drawn: a run-out for things to slide onto
      function up(i, j) { return g.h[Math.max(0, j) * g.n + i]; }
      for (var tx = 0; tx < cells; tx += TILE) for (var tz = -more; tz < cells; tz += TILE) {
        var m = mesh(); m.plain = true;
        for (var i = tx; i < Math.min(cells, tx + TILE); i++) for (var j = tz; j < Math.min(cells, tz + TILE); j++) {
          var x = i * g.cell - g.half, z = j * g.cell - g.half, a = [x, up(i, j), z], b = [x + g.cell, up(i + 1, j), z], c = [x, up(i, j + 1), z + g.cell], d = [x + g.cell, up(i + 1, j + 1), z + g.cell];
          var rise = Math.max(Math.abs(a[1] + c[1] - b[1] - d[1]), Math.abs(a[1] + b[1] - c[1] - d[1])) / 2 / g.cell + (noise(x / 30, z / 30) - 0.5) * 0.4;
          // Down the run, stripes go across the hill: they rush up at you, which is what makes it feel fast and steep
          // The edge of a ledge is dark: its drop faces downhill, where you can't see it coming
          var shade = function (px, pz) { var n = noise(px / 55, pz / 55); return rise > 0.95 || (SIM.MAPS[map].ledges || []).some(function (q) { return pz > q[0] - SIM.LIP && pz < q[0] + 10; }) ? L.steep : Math.abs(px - SIM.river(map, pz)) < 105 ? (Math.floor((pz + noise(px / 26, pz / 90) * 16) / 16) % 2 ? L.a : n > 0.5 ? L.b : L.c) : n > 0.62 ? L.b : n < 0.34 ? L.c : L.a; };
          tri(m, a, c, b, shade(x + 3, z + 3)); tri(m, b, c, d, shade(x + 6, z + 6));
        }
        ground.push({ mesh: m, line: false, x: (tx + TILE / 2) * g.cell - g.half, z: (tz + TILE / 2) * g.cell - g.half });
      }
      // Strips on the ground: the trail, and the scars where they've been tearing about
      function strip(line, wide, color, lift) {
        var m = mesh(); m.plain = true; var prev = null;
        for (var d = 0; d < line.len; d += 4) {
          var p = point(line, d), q = point(line, d + 1), dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l * wide, nz = dx / l * wide;
          var cur = [[p[0] - nx, 0, p[1] - nz], [p[0] + nx, 0, p[1] + nz]]; cur.forEach(function (c) { c[1] = h(c[0], c[2]) + lift; });
          if (prev) quad(m, prev[0], prev[1], cur[1], cur[0], color);
          prev = cur;
        }
        ground.push({ mesh: m, line: false, always: true });
      }
      // The river, the trail beside it, and the scars where they've been tearing about. The last route is the hidden camp's
      function course(at) { var pts = [], d = [0]; for (var z = SIM.TOP + 30; z >= -g.half - RUNOUT; z -= 8) { pts.push([at(map, z), z]); if (pts.length > 1) d.push(d[d.length - 1] + Math.hypot(pts[pts.length - 1][0] - pts[pts.length - 2][0], 8)); } return { pts: pts, at: d, len: d[d.length - 1] }; }
      var lines = SIM.routes(map).slice(0, -1), hide = { x: SIM.river(map, SIM.MAPS[map].secret[1]) + SIM.MAPS[map].secret[0], z: SIM.MAPS[map].secret[1] }, water = course(SIM.river), road = course(SIM.trail);
      lines.forEach(function (line) { [-0.9, 0.9].forEach(function (side) { strip(offset(line, side), 0.45, L.scar, 0.45); }); });
      strip(water, 6.5, L.bank, 1); strip(water, 4.6, L.water, 1.6);
      strip(road, 3.6, L.road, ROAD);
      litter();
      // Trees stand in clumps, clear of the trail and the tracks
      var clear = []; lines.concat(road, water).forEach(function (line) { for (var d = 0; d < line.len; d += 9) clear.push(point(line, d)); });
      var seed = 7; function rand() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
      function plant(px, pz, kind, size, turn) {
        var t = { x: px, z: pz, y: h(px, pz) - (kind === 'boulder' ? 0.8 : 0.2), kind: kind, size: kind === 'boulder' ? size * 0.8 : size, turn: turn }, key = Math.floor(px / 112) + ',' + Math.floor(pz / 112);
        (tiles[key] || (tiles[key] = { trees: [], x: (Math.floor(px / 112) + 0.5) * 112, z: (Math.floor(pz / 112) + 0.5) * 112, dirty: true })).trees.push(t);
      }
      for (var k = 0; k < 34; k++) { var a = k / 34 * TAU, far = 15 + rand() * 7; plant(hide.x + Math.cos(a) * far, hide.z + Math.sin(a) * far, L.trees[0], 1 + rand() * 0.6, rand() * TAU); }
      for (var n = 0; n < 4200; n++) {
        var px = (rand() - 0.5) * 2 * (g.half - 10), pz = (rand() - 0.5) * 2 * (g.half - 10), edge = Math.abs(px) > 300 || pz < -400 || pz > 370, kind = L.trees[Math.floor(rand() * L.trees.length)], size = 0.9 + rand() * 0.8, turn = rand() * TAU;
        if (noise(px / 70 + 9, pz / 70) < (edge ? 0.45 : 0.62) / L.woods) continue;
        if (Math.abs(h(px + 4, pz) - h(px - 4, pz)) > 9) continue;
        if (Math.abs(px - SIM.river(map, pz)) < 96 && pz > SIM.BOTTOM - 40 && pz < SIM.TOP + 40) continue;
        if (Math.hypot(px - hide.x, pz - hide.z) < 14 || clear.some(function (c) { return Math.abs(c[0] - px) < 13 && Math.abs(c[1] - pz) < 13; })) continue;
        plant(px, pz, kind, size, turn);
      }
      // A few along the sides of the run-out, well clear of where things end up
      for (var r = 0; r < 500; r++) {
        var rx = (rand() - 0.5) * 2 * (g.half - 10), rz = -g.half - rand() * (RUNOUT - 10), rk = L.trees[Math.floor(rand() * L.trees.length)], rs = 0.9 + rand() * 0.8, rt = rand() * TAU;
        if (Math.abs(rx - SIM.river(map, rz)) > 170 && noise(rx / 70 + 9, rz / 70) >= 0.45 / L.woods) plant(rx, rz, rk, rs, rt);
      }
      loose = rock(LOOSE, L.boulder, MIST); boulder = rock(SIM.BALL.r, L.boulder, MIST); crag = rock(SIM.CRAG.r, L.deep, L.steep); ghostRocks = {}; sky = backdrop(); reset();
    }
    // Loose stones and tufts all over the run, to go flashing past
    function litter() {
      var m = mesh(), seed = 5; m.plain = true; function rand() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
      for (var i = 0; i < 1500; i++) {
        var z = SIM.BOTTOM + rand() * (SIM.TOP - SIM.BOTTOM + 30), x = SIM.river(id, z) + (rand() - 0.5) * 2 * SIM.WIDE, r = 0.35 + rand() * rand() * 0.9, y = h(x, z), stone = i % 3 === 0;
        var a = [x - r, y + 0.1, z + r * 0.4], b = [x + r, y + 0.1, z + r * 0.4], c = [x, y + 0.1, z - r * 0.6], top = [x + (rand() - 0.5) * r, y + r * (stone ? 0.8 : 1.5), z], col = stone ? L.boulder : L.scrub;
        tri(m, a, b, top, col); tri(m, b, c, top, stone ? L.steep : col); tri(m, c, a, top, col);
      }
      ground.push({ mesh: m, line: false, always: true });
    }
    function point(line, d) { var i = 0; d = Math.min(d, line.len - 0.01); while (line.at[i + 1] < d) i++; var a = line.pts[i], b = line.pts[i + 1], k = (d - line.at[i]) / (line.at[i + 1] - line.at[i] || 1); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; }
    function offset(line, side) {
      var pts = line.pts.map(function (p, i) { var a = line.pts[Math.max(0, i - 1)], b = line.pts[Math.min(line.pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [p[0] - dz / l * side, p[1] + dx / l * side]; });
      var at = [0]; for (var i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      return { pts: pts, at: at, len: at[at.length - 1] };
    }
    function backdrop() {
      var t = [], N = 80, i;
      // Looking down a mountain, most of what's past its edge is below eye level, and that's all haze
      for (i = 0; i < 24; i++) { var b0 = i / 24 * TAU, b1 = (i + 1) / 24 * TAU; t.push([0, -1, 0, L.haze], [Math.sin(b0), 0, -Math.cos(b0), L.haze], [Math.sin(b1), 0, -Math.cos(b1), L.haze]); }
      for (i = 0; i < 28; i++) { var a0 = i / 28 * TAU, a1 = (i + 1) / 28 * TAU, cx = -0.45, cz = -0.89; t.push([cx, 0.18, cz, L.sun], [cx + Math.cos(a0) * 0.05, 0.18 + Math.sin(a0) * 0.05, cz, L.sun], [cx + Math.cos(a1) * 0.05, 0.18 + Math.sin(a1) * 0.05, cz, L.sun]); }
      function ridge(color, base, tall, rough, up) {
        base -= 0.16; // You look out from high on a steep hill, so they sit well below eye level
        var pts = []; for (i = 0; i <= N; i++) { var a = i / N * TAU, w = i % N, v = noise(w / N * rough + up * 3, up) * 0.8 + (i % 2 ? 0.14 : 0) + noise(w / N * rough * 3, up * 5) * 0.25; if (w === 0) v = 0.45; pts.push([Math.sin(a), base + v * tall, -Math.cos(a)]); }
        for (i = 0; i < N; i++) { var p = pts[i], q = pts[i + 1], c = [q[0], q[1], q[2], color]; t.push([p[0], base, p[2], color], [q[0], base, q[2], color], c, [p[0], base, p[2], color], c, [p[0], p[1], p[2], color]); }
      }
      // Looking down the hill, often only their feet show at the top of the screen, so the palest reaches lowest
      ridge(L.far, -0.08, 0.17, 13, 1); ridge(L.mid, -0.048, 0.098, 17, 2); ridge(L.near, -0.022, 0.058, 23, 3);
      return GL.paint(t);
    }

    function reset() {
      puffs = []; if (little) little.clear(); fallen = []; debris = []; waves = []; unpile(pile); pile = []; cam = null; watching = null; last = null; spin = [1, 0, 0, 0, 1, 0, 0, 0, 1]; shake = 0;
      Object.keys(tiles).forEach(function (k) { var t = tiles[k]; t.trees.forEach(function (tr) { if (tr.down) { tr.down = false; t.dirty = true; } }); });
    }
    function rebake(t) {
      if (t.mesh) R.free(t.mesh);
      var list = t.trees.filter(function (tr) { return !tr.down; }).map(function (tr) { return { mesh: MODELS.thing(tr.kind), at: M.pose(tr.x, tr.y, tr.z, tr.turn, 0, 0, tr.size) }; });
      t.mesh = list.length ? GL.bake(list) : null; t.dirty = false;
    }

    // ---------- Dust, rocks and flattened trees ----------

    function puff(x, y, z, r, color, a, vx, vy, vz, life) { if (puffs.length < 320) puffs.push({ x: x, y: y, z: z, r: r, r0: r, color: color, a0: a, a: a, vx: vx, vy: vy, vz: vz, age: 0, life: life }); }
    function burst(x, y, z, n, color, r, speed, life) { for (var i = 0; i < n; i++) puff(x + (Math.random() - 0.5) * 3, y + Math.random(), z + (Math.random() - 0.5) * 3, r * (0.6 + Math.random() * 0.8), color, 0.8, (Math.random() - 0.5) * speed, Math.random() * speed * 0.7, (Math.random() - 0.5) * speed, life * (0.7 + Math.random() * 0.6)); }
    function chunks(x, y, z, n, color, speed) { for (var i = 0; i < n && debris.length < 70; i++) debris.push({ x: x, y: y + 1, z: z, vx: (Math.random() - 0.5) * speed, vy: 5 + Math.random() * speed * 0.6, vz: (Math.random() - 0.5) * speed, spin: Math.random() * 9, turn: Math.random() * 6, age: 0, mesh: color }); }
    // The yard sale: everything that was on it goes flying, and stays where it lands
    function part(q) { return parts[q.key] || (parts[q.key] = q.make()); }
    function scatter(e) {
      var big = e.kind === 'bike' || e.kind === 'atv' ? 1.8 : 1.65, paint = SXS[e.paint % SXS.length], fx = Math.sin(e.head), fz = -Math.cos(e.head);
      if (little) little.add(PIECES.burst(calmer.matches ? CALM : EACH, e.x, e.y, e.z, e.vx || 0, e.vz || 0, paint));
      pieces(e.kind, paint).forEach(function (q) {
        if (debris.length >= 260) return;
        // Where it sat, turned the way the thing was facing. It flies out from there, carried along with the hit
        var ox = (-fz * q.at[0] - fx * q.at[2]) * big, oz = (fx * q.at[0] - fz * q.at[2]) * big, out = Math.atan2(oz, ox) + (Math.random() - 0.5) * 1.4, speed = 5 + Math.random() * 11;
        debris.push({ x: e.x + ox, y: e.y + q.at[1] * big, z: e.z + oz, vx: (e.vx || 0) * 0.5 + Math.cos(out) * speed, vy: 8 + Math.random() * 13, vz: (e.vz || 0) * 0.5 + Math.sin(out) * speed,
          spin: 4 + Math.random() * 9, turn: Math.random() * 6, age: 0, born: clock, part: part(q), size: big, wheel: q.wheel });
      });
    }
    // Where a piece is: a wheel lands flat, and so does everything else
    function lying(d) { return M.pose(d.x, d.y, d.z, d.turn, d.still ? 0 : d.turn * 1.3, d.still ? (d.wheel ? Math.PI / 2 : 0) : d.turn * 0.7, d.size); }
    // Pieces that have stopped are stuck together, so hundreds of them cost little to draw
    function settle(d) {
      var last = pile[pile.length - 1]; if (!last || last.list.length >= 60) pile.push(last = { list: [], mesh: null });
      d.still = true; d.y += d.wheel ? 0.2 : 0; last.list.push({ mesh: d.part, at: lying(d), born: d.born }); last.dirty = true;
      if (pile.length > 14) unpile([pile.shift()]);
    }
    function unpile(list) { list.forEach(function (c) { if (c.mesh) R.free(c.mesh); c.mesh = null; }); }
    function fly(d, dt) {
      d.age += dt; d.vy -= 18 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      var floor = h(d.x, d.z) + (d.part ? 0.3 : 0.2);
      if (d.y < floor) {
        d.y = floor; var hard = d.vy < -3; d.vy = hard ? -d.vy * (d.wheel ? 0.55 : 0.3) : 0;
        var keep = d.wheel ? (hard ? 0.9 : Math.exp(-dt * 0.7)) : (hard ? 0.7 : Math.exp(-dt * 4)); d.vx *= keep; d.vz *= keep; d.spin *= d.wheel ? 1 : keep;
        // A loose wheel goes bounding off down the hill
        if (d.wheel && d.age < 5) { d.vx -= (h(d.x + 2, d.z) - h(d.x - 2, d.z)) / 4 * 14 * dt; d.vz -= (h(d.x, d.z + 2) - h(d.x, d.z - 2)) / 4 * 14 * dt; }
        if (d.part && !hard && (Math.hypot(d.vx, d.vz) < 1.5 || d.age > 7)) { settle(d); return false; }
      }
      d.turn += d.spin * dt;
      return d.age < (d.part ? 12 : 6);
    }
    var bits = {};
    function bit(color) { return bits[color] || (bits[color] = box(-0.3, 0.3, -0.1, 0.1, -0.45, 0.45, color)); }
    function event(s, e) {
      if (e.type === 'wreck') { burst(e.x, e.y, e.z, 10, L.dust, 1.4, 8, 1.1); burst(e.x, e.y + 1.5, e.z, 7, '#F0A03C', 1.7, 16, 0.45); burst(e.x, e.y + 1, e.z, 6, '#E8622C', 1.2, 20, 0.4); burst(e.x, e.y + 2, e.z, 2, '#3C3A36', 2, 5, 1.8); scatter(e); shake = Math.min(1, shake + 0.35); }
      else if (e.type === 'thud') { burst(e.x, e.y - SIM.BALL.r, e.z, Math.min(16, Math.round(e.hard)), L.dust, 1.5, 9, 1); shake = Math.min(1, shake + e.hard / 40); }
      else if (e.type === 'crack') { fallen.push({ tr: { x: e.x, y: e.y, z: e.z, kind: L.tree, size: 1.5 }, way: e.way, age: 0 }); burst(e.x, e.y + 3, e.z, 12, L.dust, 1.8, 12, 0.8); chunks(e.x, e.y + 2, e.z, 5, '#6B4A34', 16); shake = Math.max(shake, 0.6); }
      else if (e.type === 'crunch') { burst(e.x, e.y + 3, e.z, 12, L.dust, 2, 12, 0.8); chunks(e.x, e.y + 2, e.z, 6, L.deep, 16); shake = Math.max(shake, 0.8); }
      else if (e.type === 'loose') burst(e.x, e.y, e.z, 8, L.dust, 1.4, 8, 0.9);
      else if (e.type === 'blast') { if (e.big) { burst(e.x, e.y + 2, e.z, 24, '#F0A03C', 3, 24, 0.7); chunks(e.x, e.y, e.z, 8, '#A3352A', 24); } burst(e.x, e.y + 1, e.z, 16, '#F0A03C', 2, 18, 0.55); burst(e.x, e.y + 1, e.z, 12, '#E8622C', 1.6, 24, 0.45); burst(e.x, e.y + 2, e.z, 6, '#3C3A36', 2.4, 6, 2.2); waves.push({ x: e.x, z: e.z, age: 0.2 }); shake = Math.min(1.2, shake + 0.5); }
      else if (e.type === 'clack') { if (e.hard > 6) burst(e.x, e.y + 0.5, e.z, 3, L.dust, 1, 7, 0.7); }
    }
    function tick(s, dt, calm) {
      if (!g) return; var b = s.ball, sp = Math.hypot(b.vx, b.vz), i;
      if (!b.air && sp > 6) for (dustFor += dt * sp * 0.4; dustFor > 1; dustFor--) puff(b.x + (Math.random() - 0.5) * 3, b.y - SIM.BALL.r + 0.6, b.z + (Math.random() - 0.5) * 3, 0.8 + Math.random() * 0.6, L.dust, 0.4, (Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3, 1.3);
      // Rocks on the move raise dust
      s.props.forEach(function (p) { if (p.type === 'rock' && p.state === 'roll' && !p.air && Math.random() < dt * 7) puff(p.x, p.y - p.r + 0.5, p.z, 1 + Math.random() * 1.2, L.dust, 0.45, (Math.random() - 0.5) * 3, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 3, 1.5); });
      // Smoke off what's left
      s.cars.forEach(function (c) { if ((c.state === 'rest' || c.state === 'fly') && Math.random() < dt * (c.state === 'fly' ? 6 : c.i % 4 ? 0 : 0.7)) puff(c.x, c.y + 1.5, c.z, 0.7, c.state === 'fly' ? L.dust : '#4A4C4E', 0.55, (Math.random() - 0.5), 2.4, (Math.random() - 0.5), 1.6); });
      // Anything in the boulder's way is flattened
      if (s.phase !== 'aim') Object.keys(tiles).forEach(function (k) {
        var t = tiles[k]; if (Math.abs(t.x - b.x) > 70 || Math.abs(t.z - b.z) > 70) return;
        t.trees.forEach(function (tr) { if (tr.down || Math.abs(tr.x - b.x) > 5 || Math.abs(tr.z - b.z) > 5 || b.y - tr.y > 10) return; tr.down = true; t.dirty = true; if (tr.kind === 'boulder') chunks(tr.x, tr.y, tr.z, 6, L.boulder, 14); else fallen.push({ tr: tr, way: Math.atan2(b.vx, -b.vz), age: 0 }); burst(tr.x, tr.y, tr.z, 4, L.dust, 1, 6, 0.8); });
      });
      fallen.forEach(function (f) { f.age += dt; });
      clock += dt;
      if (little) little.move(dt);
      debris = debris.filter(function (d) { return fly(d, dt); });
      puffs = puffs.filter(function (p) { p.age += dt; var k = p.age / p.life; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r = p.r0 * (1 + k * 1.8); p.a = p.a0 * (1 - k); return k < 1; });
      waves = waves.filter(function (w) { w.age += dt; return w.age < 0.5; });
      shake = calm ? 0 : Math.max(0, shake - dt * 2.2);
    }

    // The boulder turns as far as it has rolled, about the line across its path
    function roll(b) {
      if (last) {
        var dx = b.x - last[0], dz = b.z - last[1], d = Math.hypot(dx, dz);
        if (d > 0.001 && d < 20) {
          var ax = dz / d, az = -dx / d, a = d / SIM.BALL.r, c = Math.cos(a), s = Math.sin(a), k = 1 - c;
          var r = [c + ax * ax * k, az * s, ax * az * k, -az * s, c, ax * s, ax * az * k, -ax * s, c + az * az * k], o = [], i, j; // by columns
          for (i = 0; i < 3; i++) for (j = 0; j < 3; j++) o[i * 3 + j] = r[j] * spin[i * 3] + r[3 + j] * spin[i * 3 + 1] + r[6 + j] * spin[i * 3 + 2];
          // Keep it square, however long it rolls
          var len = Math.hypot(o[0], o[1], o[2]); for (j = 0; j < 3; j++) o[j] /= len;
          var dot = o[0] * o[3] + o[1] * o[4] + o[2] * o[5]; for (j = 0; j < 3; j++) o[3 + j] -= o[j] * dot; len = Math.hypot(o[3], o[4], o[5]); for (j = 0; j < 3; j++) o[3 + j] /= len;
          o[6] = o[1] * o[5] - o[2] * o[4]; o[7] = o[2] * o[3] - o[0] * o[5]; o[8] = o[0] * o[4] - o[1] * o[3]; spin = o;
        }
      }
      last = [b.x, b.z];
    }
    // A pose that turns about a point `up` above the wheels, so a tumbling thing spins about its middle
    function tumble(x, y, z, yaw, pitch, roll, size, up) { var m = M.pose(x, y + up * size, z, yaw, pitch, roll, size); m[12] -= m[4] * up; m[13] -= m[5] * up; m[14] -= m[6] * up; return m; }
    function sit(c, size) {
      var f = [Math.sin(c.head), -Math.cos(c.head)], r = [Math.cos(c.head), Math.sin(c.head)], e = 1.6;
      return M.pose(c.x, c.y + 0.1, c.z, c.head, Math.atan((h(c.x + f[0] * e, c.z + f[1] * e) - h(c.x - f[0] * e, c.z - f[1] * e)) / e / 2), -Math.atan((h(c.x + r[0] * e, c.z + r[1] * e) - h(c.x - r[0] * e, c.z - r[1] * e)) / e / 2), size);
    }

    // ---------- The eye ----------

    // Behind the boulder all the way down. In the air it looks ahead to where you're coming down
    // Where the action is: the rocks and wrecks nearest the bottom, and how spread out they are
    var was = null;
    function front(s, dt) {
      var movers = s.props.filter(function (p) { return p.type === 'rock' && p.state === 'roll' && Math.hypot(p.vx, p.vz) > 8; });
      if (s.ball.state === 'roll') movers.push(s.ball, s.ball);
      movers = movers.concat(s.cars.filter(function (c) { return c.state === 'fly'; }));
      if (!movers.length) return was || (was = { x: s.ball.x, z: s.ball.z, spread: 20 });
      var lead = Math.min.apply(null, movers.map(function (p) { return p.z; })), near = movers.filter(function (p) { return p.z < lead + 75; }), x = 0, z = 0, spread = 0;
      near.forEach(function (p) { x += p.x / near.length; z += p.z / near.length; });
      near.forEach(function (p) { spread = Math.max(spread, Math.hypot(p.x - x, p.z - z)); });
      return (was = { x: x, z: z * 0.5 + lead * 0.5, spread: Math.min(70, spread) });
    }
    // Once your boulder is done, the camera goes to whoever's being hit: the group with the newest hit, held long enough to see it
    var watching = null;
    function action(s, dt) {
      var hit = {}, newest = null, young = 1e9;
      s.cars.forEach(function (c) { if (c.state !== 'fly') return; (hit[c.pack] = hit[c.pack] || []).push(c); if (c.age < young) { young = c.age; newest = c.pack; } });
      // None in the air: the group a rolling rock is about to reach
      if (newest === null) {
        var rocks = s.props.concat(s.ball).filter(function (p) { return p.state === 'roll' && Math.hypot(p.vx, p.vz) > 8; }), close = 45;
        s.cars.forEach(function (c) { if (c.state !== 'drive') return; rocks.forEach(function (p) { var d = Math.hypot(p.x - c.x, p.z - c.z); if (d < close && (c.z - p.z) * p.vz > 0) { close = d; newest = c.pack; } }); });
        if (newest !== null) hit[newest] = s.cars.filter(function (c) { return c.pack === newest; });
      }
      if (!watching) watching = { pack: null, age: 0, at: null };
      watching.age += dt;
      if (newest !== null && newest !== watching.pack && (watching.pack === null || watching.age > (hit[watching.pack] ? 1.4 : 0.6))) { watching.pack = newest; watching.age = 0; }
      var list = hit[watching.pack];
      if (list) {
        var x = 0, z = 0, spread = 0;
        list.forEach(function (c) { x += c.x / list.length; z += c.z / list.length; });
        list.forEach(function (c) { spread = Math.max(spread, Math.hypot(c.x - x, c.z - z)); });
        watching.at = { x: x, z: z, spread: Math.min(40, spread) };
      }
      return watching.at;
    }
    function look(s, o) {
      var b = s.ball, tall = o.h > o.w, fov = tall ? 1.12 : 0.88, fit = tall ? 1.15 : 1, want, to, quick = 5;
      if (!cam) cam = {};
      var dt = o.dt || 0.016;
      // Close in on a group as it's hit, from a little to one side
      if (o.shot) { var g = o.shot, round = (g.x > SIM.river(s.map, g.z) ? -1 : 1) * (15 + g.age * 3); want = [g.x + round, g.y + 17 * fit, g.z + 26 * fit]; to = [g.x, g.y + 1, g.z - 3]; quick = 8; }
      else if (o.fly) { var p = o.fly, far = p.far || (p.near ? 0.62 : 1); want = [p.x * 0.85, p.y + 74 * far * fit, p.z + 70 * far * fit]; to = [p.x * 0.95, p.y, p.z - 10]; quick = 3.5; }
      else if (o.watch) { var y = h(0, 120); want = [0, y + 80 * fit, 120 + 90 * fit]; to = [0, y - 14, 60]; }
      else if (s.phase === 'aim') {
        // High behind the boulder, looking down the way it's pointed
        var ax = b.x + Math.sin(s.aim) * 110, az = b.z - 110; want = [b.x - Math.sin(s.aim) * 30, b.y + 95 * fit, b.z + 66 * fit]; to = [b.x * 0.4 + ax * 0.6, h(ax, az - 30), az - 30]; quick = 4;
      } else if (b.state === 'roll' && b.z > SIM.BOTTOM + 15) {
        // Right behind your boulder while you're steering it
        front(s, dt); want = [b.x, b.y + 34 * fit, b.z + 46 * fit]; to = [b.x, h(b.x, b.z - 45), b.z - 45]; quick = 7;
      } else {
        var seen = action(s, dt);
        if (seen) {
          var near = fit * (30 + seen.spread), gv = h(seen.x, seen.z);
          want = [seen.x, gv + near * 0.9, seen.z + near * 0.85]; to = [seen.x, gv, seen.z - 4]; quick = 2.8;
        } else {
          var f = front(s, dt), back = fit * (50 + f.spread * 0.7), side = SIM.trail(s.map, f.z - 24), x = f.x * 0.62 + side * 0.38, gy = h(x, f.z);
          want = [x, gy + back * 0.95, f.z + back * 0.8]; to = [x, gy - 6, f.z - 24]; quick = b.resting || s.phase === 'over' ? 1.5 : 3.2;
        }
      }
      want[1] = Math.max(want[1], h(want[0], want[2]) + 10);
      if (o.shot && o.shot.home) {
        // A replay flies there from where you were and back again, rising on the way so you can see how far it is
        var home = o.shot.home, k = o.shot.k, lift = Math.sin(Math.PI * k) * Math.min(60, Math.hypot(want[0] - home.eye[0], want[2] - home.eye[2]) * 0.2);
        cam.eye = home.eye.map(function (v, n) { return v + (want[n] - v) * k; }); cam.at = home.at.map(function (v, n) { return v + (to[n] - v) * k; });
        cam.eye[1] = Math.max(cam.eye[1] + lift, k ? h(cam.eye[0], cam.eye[2]) + 10 : -Infinity);
      } else {
        if (!cam.eye || o.cut) { cam.eye = want.slice(); cam.at = to.slice(); }
        var ke = 1 - Math.exp(-dt * quick);
        for (var i = 0; i < 3; i++) { cam.eye[i] += (want[i] - cam.eye[i]) * ke; cam.at[i] += (to[i] - cam.at[i]) * ke; }
      }
      var eye = cam.eye.slice(), j = shake * shake * 1.2; eye[0] += (Math.random() - 0.5) * j; eye[1] += (Math.random() - 0.5) * j; eye[2] += (Math.random() - 0.5) * j;
      var dx = cam.at[0] - eye[0], dz = cam.at[2] - eye[2], face = Math.atan2(dx, -dz), pitch = Math.atan2(cam.at[1] - eye[1], Math.hypot(dx, dz));
      var a = M.pose(eye[0], eye[1], eye[2], face, pitch, 0), view = M.undo(a), lens = M.lens(fov, o.w / o.h, 2, 2600), turn = view.slice(); turn[12] = turn[13] = turn[14] = 0;
      return { see: M.mul(lens, view), turn: M.mul(M.lens(fov, o.w / o.h, 0.01, 10), turn), view: view, eye: eye, right: [a[0], a[1], a[2]], up: [a[4], a[5], a[6]], haze: GL.rgb(L.haze), thick: L.from ? 0.9 : 0.8, from: L.from || 260, over: L.over || 900, steps: 7, sun: [-0.42, 0.78, 0.46], line: L.line, wide: 1.6, tan: Math.tan(fov / 2) * o.w / o.h };
    }
    function shows(c, x, y, z, r) { var p = M.point(c.view, x, y, z), d = -p[2]; return d > -r && Math.abs(p[0]) < d * c.tan + r * 1.6; }

    // Snow or ash coming down in a box around wherever you're looking from. It's only looks
    var flakes = [], fell = 0;
    function weather(v, dt) {
      var ash = L.falls === 'ash', BOX = 110, i; fell += dt * (ash ? 5 : 9);
      function wrap(n) { return ((n % BOX) + BOX) % BOX - BOX / 2; }
      // Ahead of the eye, where it can be seen
      var cx = v.eye[0], cy = v.eye[1] - 30, cz = v.eye[2] - 65;
      for (i = 0; i < 90; i++) {
        var f = flakes[i] || (flakes[i] = { r: 0, color: '', a: 0.85 });
        f.x = cx + wrap(i * 37.7 + Math.sin(fell / 6 + i) * 3 - cx); f.y = cy + wrap(i * 61.3 - fell * (1 + i % 3 * 0.25) - cy); f.z = cz + wrap(i * 83.9 - cz);
        f.r = ash ? 0.3 : 0.38; f.color = ash ? (i % 6 ? '#8D8078' : '#F0A03C') : PALE;
      }
      return flakes;
    }

    function draw(s, o) {
      if (o.w !== W || o.h !== H || o.ratio !== ratio) { W = o.w; H = o.h; ratio = o.ratio; R.size(W, H, ratio); }
      var cw = canvas.width, ch = canvas.height; R.window(0, 0, cw, ch, L.sky);
      var b = s.ball; roll(b);
      var v = look(s, o); R.flat(sky, v.turn);
      var floor = [], things = [];
      ground.forEach(function (t) { if (t.always || shows(v, t.x, h(t.x, t.z), t.z, 110)) floor.push(t); });
      R.solid(floor, v);
      Object.keys(tiles).forEach(function (k) { var t = tiles[k]; if (t.dirty) rebake(t); if (t.mesh && shows(v, t.x, h(t.x, t.z), t.z, 90)) things.push({ mesh: t.mesh }); });
      // Small things are drawn bigger than life, so they can be seen from up here
      s.cars.forEach(function (c) {
        if (c.state === 'wait' || c.state === 'gone' || !shows(v, c.x, c.y, c.z, 6)) return;
        var broke = c.state !== 'drive', size = c.kind === 'bike' || c.kind === 'atv' ? 1.8 : 1.65, m = model(c.kind, SXS[(c.pack * 3 + (c.i % 2)) % SXS.length], broke);
        things.push({ mesh: m, at: broke ? tumble(c.x, c.y + 0.1, c.z, c.head, c.pitch, c.roll, size, 1.1) : sit(c, size) });
      });
      s.props.forEach(function (p) {
        if (p.state === 'gone') return;
        if (p.type === 'tank') things.push({ mesh: drumMesh, at: M.pose(p.x, p.y, p.z, 0.4, 0, 0, 1.25) });
        else if (shows(v, p.x, p.y, p.z, 6)) things.push({ mesh: loose, at: M.pose(p.x, p.y - p.r * 0.2, p.z, p.x * 0.3, (p.x + p.z) * 0.35, p.z * 0.3, p.r / LOOSE) });
      });
      // What's in your way: trees that'll go over, and rock that won't
      s.trees.forEach(function (t, i) {
        if (t.down || !shows(v, t.x, t.y, t.z, 14)) return;
        if (t.hard) things.push({ mesh: crag, at: M.pose(t.x, t.y + SIM.CRAG.r * t.size * 0.55, t.z, i, 0, 0, t.size) });
        else things.push({ mesh: MODELS.thing(L.tree), at: M.pose(t.x, t.y - 0.2, t.z, i, 0, 0, t.size * 1.5) });
      });
      s.crew.forEach(function (c) {
        var t = MODELS.truck(c.name), at = c.state === 'drive' ? stance(c, t.wheels, 1.5) : tumble(c.x, c.y, c.z, c.head, c.pitch, c.roll, 1.5, 1.2);
        things.push({ mesh: t.body, at: at }); t.wheels.forEach(function (p) { things.push({ mesh: t.wheel, at: M.mul(at, M.pose(p[0], p[1], p[2], 0, 0, 0)) }); });
      });
      var ball = new Float32Array([spin[0], spin[1], spin[2], 0, spin[3], spin[4], spin[5], 0, spin[6], spin[7], spin[8], 0, b.x, b.y - 0.3, b.z, 1]);
      things.push({ mesh: boulder, at: ball });
      (o.ghosts || []).forEach(function (q) { var size = q.size || 0.8, key = q.color + size, m = ghostRocks[key] || (ghostRocks[key] = rock(SIM.BALL.r * size, q.color, PALE)); things.push({ mesh: m, at: M.pose(q.x, q.y, q.z, (q.x + q.z) / 3, (q.x - q.z) / 3, 0) }); });
      fallen.forEach(function (f) { var down = Math.min(1.5, f.age * f.age * 14 + f.age * 2), m = M.pose(f.tr.x, f.tr.y + 0.2, f.tr.z, f.way, -down, 0, f.tr.size); things.push({ mesh: MODELS.thing(f.tr.kind), at: m }); });
      debris.forEach(function (d) { things.push(d.part ? { mesh: d.part, at: lying(d) } : { mesh: bit(d.mesh), at: M.pose(d.x, d.y, d.z, d.turn, d.turn * 1.3, d.turn * 0.7, 1.4) }); });
      pile.forEach(function (c) { if (c.dirty) { if (c.mesh) R.free(c.mesh); c.mesh = c.list.length ? GL.bake(c.list) : null; c.dirty = false; } if (c.mesh) things.push({ mesh: c.mesh }); });
      // The mark under the boulder, the way it'll go, and how far a bang reaches
      var flat = [];
      function lie(m, x, z, r, yaw, lift) { var f = [Math.sin(yaw), -Math.cos(yaw)], right = [Math.cos(yaw), Math.sin(yaw)], e = r || 6; var at = M.pose(x, h(x, z) + lift, z, yaw, Math.atan((h(x + f[0] * e, z + f[1] * e) - h(x - f[0] * e, z - f[1] * e)) / e / 2), -Math.atan((h(x + right[0] * e, z + right[1] * e) - h(x - right[0] * e, z - right[1] * e)) / e / 2), r || 1); flat.push({ mesh: m, at: at, line: false }); }
      // Which way it's pointed: a short run of chevrons, not the whole path
      if (s.phase === 'aim' && !o.watch && !o.fly) for (var n = 0; n < 4; n++) lie(arrowMesh, b.x + Math.sin(s.aim) * (8 + n * 22), b.z - Math.cos(s.aim) * (8 + n * 22), 2.2, s.aim, 3.5);
      waves.forEach(function (w) { lie(waveMesh, w.x, w.z, 4 + w.age * 70, 0, 2); });
      R.solid(flat.concat(things), v);
      if (little) little.draw(v);
      R.puffs(puffs.filter(function (p) { var dx = p.x - v.eye[0], dy = p.y - v.eye[1], dz = p.z - v.eye[2]; return dx * dx + dy * dy + dz * dz > 500; }), v);
      if (L.falls && !o.still) R.puffs(weather(v, o.dt || 0), v);
      return {
        // Where a place on the mountain is on the screen, in CSS pixels, or null if it's behind the eye
        spot: function (x, y, z) { var p = M.point(v.see, x, y, z); return p[3] > 1 ? [(p[0] / p[3] + 1) / 2 * o.w, (1 - p[1] / p[3]) / 2 * o.h] : null; }
      };
    }

    // The three trucks stand on their own four tires, on the trail, which is laid on top of the ground
    function stance(c, wheels, size) {
      var f = [Math.sin(c.head), -Math.cos(c.head)], r = [Math.cos(c.head), Math.sin(c.head)], half = Math.abs(wheels[0][0]) * size, base = Math.abs(wheels[0][2]) * size;
      var under = wheels.map(function (w) { var side = w[0] * size, along = -w[2] * size; return { y: h(c.x + r[0] * side + f[0] * along, c.z + r[1] * side + f[1] * along) + ROAD, side: side, along: along }; });
      var y = 0, climb = 0, lean = 0, lift = 0;
      under.forEach(function (u) { y += u.y / 4; climb += u.y * Math.sign(u.along) / 4 / base; lean += u.y * Math.sign(u.side) / 4 / half; });
      // Over a crease one tire would dig in, so it rides up on that one
      under.forEach(function (u) { lift = Math.max(lift, u.y - (y + climb * u.along + lean * u.side)); });
      return M.pose(c.x, y + lift, c.z, c.head, Math.atan(climb), -Math.atan(lean), size);
    }
    function aside(seconds) {
      var kept = { puffs: puffs, fallen: fallen, debris: debris, waves: waves, pile: pile, shake: shake, spin: spin, last: last };
      var back = little && little.aside();
      puffs = []; debris = []; waves = []; shake = 0; last = null; fallen = fallen.filter(function (f) { return f.age > seconds; }); // trees already down stay down
      // And so do the pieces that were already lying about
      pile = [{ list: [].concat.apply([], kept.pile.map(function (c) { return c.list; })).filter(function (p) { return p.born < clock - seconds; }), mesh: null, dirty: true }];
      return function () { if (back) back(); unpile(pile); puffs = kept.puffs; fallen = kept.fallen; debris = kept.debris; waves = kept.waves; pile = kept.pile; shake = kept.shake; spin = kept.spin; last = kept.last; };
    }

    function eye() { return cam && cam.eye ? { eye: cam.eye.slice(), at: cam.at.slice() } : null; }

    return { pieces: little, eye: eye, aside: aside, map: build, reset: reset, event: event, tick: tick, draw: draw, colors: SXS, look: function () { return L; } };
  }
  return { create: create, LOOKS: LOOKS, CREW: CREW };
})();
