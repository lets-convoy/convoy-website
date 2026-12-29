// The country around a road: the hills, the road itself, the trees and the mountains behind. Made once for each stage.
// It's only looks. The rules never ask about anything here, so it can differ a little between devices.
window.HOT_LAND = (function () {
  'use strict';
  var GL = window.HOT_GL, M = GL.M, CELL = 5, TILE = 80, REACH = 130, NEAR = 6; // NEAR: how far past the edge the ground stays level

  // The colors come from Convoy's own landscapes (levels/themes.js). far, mid and near are the mountains, a, b and c the ground, steep what's too steep for grass.
  // stuff: what a, b, c and the road are made of (see STUFF in gl.js). hill: how lumpy. trees: [what, how many out of a hundred spots], low: small things near the road
  // air: weather you can't see far through, made by air() below. marks: reflective posts along both edges of the road
  var LOOKS = {
    hills: { stuff: ['grass', 'grass', 'grass', 'dirt'], sky: '#F3E6CB', sun: '#FBF6EA', far: '#8FA3AB', mid: '#3C5361', near: '#22333F', haze: '#C9CDB9', a: '#C9A85A', b: '#BC9F4E', c: '#A98F48', steep: '#A9672F', edge: '#A9672F', road: '#E0A23A', rut: '#EDBE68', line: '#FBF6EA', dust: '#F3E6CB', ridge: 'peak', hill: 7, trees: [['oak', 5], ['aspen', 4], ['hay', 1]], low: [['bush', 7], ['grass', 12]], wall: 0.35 },
    mesa: { stuff: ['sand', 'sand', 'dirt', 'dirt'], sky: '#F4D29C', sun: '#FBF6EA', far: '#DC9C6B', mid: '#B8623A', near: '#7E3B27', haze: '#E9B583', a: '#C9774B', b: '#BD6A40', c: '#C4803F', steep: '#8F452C', edge: '#7E3B27', road: '#E8B874', rut: '#F4D29C', line: '#FBF6EA', dust: '#F4D29C', ridge: 'mesa', hill: 9, trees: [['cactus', 5], ['boulder', 3], ['butte', 0.35]], low: [['bush', 8], ['grass', 5]], wall: 1.1 },
    forest: { stuff: ['grass', 'grass', 'dirt', 'dirt'], sky: '#ECE8CF', sun: '#FBF6EA', far: '#B9BE90', mid: '#7F9058', near: '#46583A', haze: '#C3C7A2', a: '#7F9058', b: '#73844F', c: '#7C6040', steep: '#5A4630', edge: '#5A4630', road: '#B98A5A', rut: '#CDA377', line: '#FBF6EA', dust: '#D9BD93', ridge: 'hill', hill: 8, trees: [['pine', 20], ['oak', 2]], low: [['bush', 5], ['grass', 12]], wall: 0.4 },
    dunes: { stuff: ['sand', 'sand', 'sand', 'sand'], sky: '#CFE0E2', sun: '#FBF6EA', far: '#7FA9B8', mid: '#E3C585', near: '#CFA45C', haze: '#E0D5B8', a: '#E3C585', b: '#D9B877', c: '#CFA45C', steep: '#C99C52', edge: '#CFA45C', road: '#F1DDAE', rut: '#E0C184', line: '#FBF6EA', dust: '#F6E5BD', ridge: 'hill', hill: 11, trees: [['grass', 7], ['boulder', 0.5]], low: [['grass', 9]], wall: 0.4 },
    snow: { stuff: ['snow', 'snow', 'snow', 'snow'], sky: '#CFDDE3', sun: '#FBF6EA', far: '#B3C5CE', mid: '#7390A0', near: '#3C5361', haze: '#C4D3DA', a: '#E6ECEB', b: '#D5E0E4', c: '#DCE5E7', steep: '#8FA3AB', edge: '#A9BFCA', road: '#F4F1E8', rut: '#C6D5DC', line: '#7390A0', dust: '#FBF6EA', ridge: 'peak', hill: 9, trees: [['pinesnow', 12], ['boulder', 0.6]], low: [['pinesnow', 1.5]], wall: 0.9 },
    night: { night: true, stuff: ['grass', 'grass', 'dirt', 'dirt'], sky: '#16232D', sun: '#F3E6CB', far: '#34495A', mid: '#22333F', near: '#111B22', haze: '#16232D', a: '#A98F48', b: '#9A8242', c: '#8A7A5C', steep: '#8A5C3C', edge: '#A9672F', road: '#E0A23A', rut: '#EDBE68', line: '#F3E6CB', dust: '#C9A26B', ridge: 'peak', hill: 8, trees: [['pine', 13], ['aspen', 2], ['boulder', 1]], low: [['bush', 5], ['grass', 9]], wall: 0.8, bands: ['#8A5C3C', '#6E4A33', '#7D5338', '#99693F', '#5E4030'] }
  };
  LOOKS.badlands = { stuff: ['dirt', 'dirt', 'gravel', 'dirt'], sky: '#F6DDB5', sun: '#FBF6EA', far: '#CDA680', mid: '#A06F4D', near: '#5F4130', haze: '#DDBB8F', a: '#C39A68', b: '#B88C5A', c: '#CDA878', steep: '#8A5C3C', edge: '#8A5C3C', road: '#E3C08E', rut: '#EBCB9C', line: '#FBF6EA', dust: '#EFD7AE', ridge: 'mesa', hill: 9, trees: [['boulder', 2.5], ['cactus', 1.5], ['butte', 0.25]], low: [['bush', 4], ['grass', 8]], wall: 1, bands: ['#8A5C3C', '#C08A5C', '#A06F4D', '#D9B07C', '#B27B52'] };
  // The rest start from one of those. water: what's under bridges, in gaps and in rivers. vein: lava showing through the ground.
  // weather: 'snow' or 'ash' in the air. patch: 1 lays color c in bigger patches. on: grounds that look different here. cone: a volcano on the skyline, 2 while it erupts
  function like(name, o) { var l = {}; [LOOKS[name], o].forEach(function (from) { Object.keys(from).forEach(function (k) { l[k] = from[k]; }); }); return l; }
  var LAVA = ['#E8622C', '#F0A03C'];
  LOOKS.alpine = like('hills', { sky: '#E6E6D4', far: '#A9BAC0', haze: '#C6CFC0', a: '#8F9A5C', b: '#9FA768', c: '#7E8B56', steep: '#857A6B', road: '#D9A550', rut: '#E6BC72', hill: 11, trees: [['pine', 4], ['boulder', 2]], low: [['grass', 12], ['bush', 3]], wall: 0.75 });
  LOOKS.summit = like('hills', { stuff: ['gravel', 'gravel', 'snow', 'dirt'], sky: '#D9E3E2', far: '#B4C3C9', mid: '#728A96', near: '#4A606C', haze: '#CBD4CF', a: '#A8A27E', b: '#B5AE8C', c: '#EEF1EC', patch: 1, steep: '#857C70', road: '#DDB06A', rut: '#E9C587', hill: 12, trees: [['boulder', 3]], low: [['grass', 7]], wall: 0.8 });
  LOOKS.talus = like('hills', { stuff: ['gravel', 'gravel', 'gravel', 'gravel'], sky: '#EFE3CB', far: '#B7B4AA', mid: '#7C7A75', near: '#4B4C4E', haze: '#CFC6B2', a: '#A1998B', b: '#ADA596', c: '#938A7D', steep: '#766D64', edge: '#766D64', road: '#DCC79F', rut: '#E8D7B4', hill: 11, trees: [['boulder', 3], ['pine', 2]], low: [['bush', 3], ['grass', 3]], wall: 0.95 });
  LOOKS.aspens = like('hills', { a: '#B7A24F', b: '#C9AC55', c: '#97934E', road: '#D99B45', hill: 8, trees: [['aspen', 15], ['pine', 3]], low: [['bush', 6], ['grass', 12]], wall: 0.55 });
  LOOKS.creek = like('dunes', { stuff: ['sand', 'sand', 'grass', 'dirt'], a: '#E3C48A', b: '#D9B87C', c: '#B9AE6A', patch: 1, trees: [['aspen', 3], ['oak', 1.5]], low: [['grass', 12], ['bush', 5]] });
  LOOKS.storm = like('badlands', { stuff: ['gravel', 'dirt', 'gravel', 'dirt'], sky: '#A9B8BB', sun: '#DDE2DC', far: '#8296A0', mid: '#566C78', near: '#33454F', haze: '#97A6AA', a: '#8D8A78', b: '#7E7C6C', c: '#9A957F', steep: '#55504D', edge: '#55504D', road: '#CDAE80', rut: '#DBC096', dust: '#C9BFA9', trees: [['pine', 4], ['boulder', 2.5]], bands: ['#3F454B', '#625F5D', '#4B5056', '#766D66', '#575554'], wall: 1.1 });
  LOOKS.slickrock = like('mesa', { stuff: ['rock', 'rock', 'sand', 'dirt'], sky: '#D6E2DA', far: '#E0B08C', haze: '#E3C3A0', a: '#D98E5F', b: '#CF8152', c: '#E0A578', steep: '#B2633C', edge: '#B2633C', road: '#F2CFA2', rut: '#F8DDB8', hill: 15, trees: [['boulder', 1.5], ['oak', 1.2], ['butte', 0.3]], low: [['bush', 6], ['grass', 4]], wall: 0.9 });
  LOOKS.redrock = like('mesa', { sky: '#F3E0BE', a: '#B9583A', b: '#AB4E33', c: '#C66E48', steep: '#7E3322', edge: '#7E3322', road: '#E8AC7C', rut: '#F1C297', hill: 15, trees: [['butte', 0.6], ['boulder', 2], ['cactus', 2]] });
  LOOKS.dusk = like('mesa', { sky: '#EDB184', sun: '#FBE9C0', far: '#B06C66', mid: '#75485A', near: '#3A2C40', haze: '#D99474', a: '#9A5440', b: '#8C4B3A', c: '#A8654C', steep: '#5E2F2C', edge: '#5E2F2C', road: '#E0A577', rut: '#ECBD92', dust: '#E9B98F', hill: 12 });
  LOOKS.powder = like('snow', { sky: '#BFD6E1', haze: '#CADAE1', trees: [['pinesnow', 16], ['boulder', 0.5]], low: [['pinesnow', 2]] });
  LOOKS.frozen = like('snow', { sky: '#F1DDC9', far: '#CDC4CB', mid: '#8E94A6', haze: '#E3DAD6', a: '#F0EEEA', b: '#E0E2E6', c: '#E8E6E6' });
  LOOKS.blizzard = like('snow', { night: true, sky: '#1D2C38', sun: '#C9D6DC', far: '#34495A', mid: '#26394A', near: '#16232D', haze: '#1D2C38', weather: 'snow', trees: [['pinesnow', 14], ['boulder', 0.6]] });
  LOOKS.cinder = like('mesa', { stuff: ['cinder', 'cinder', 'cinder', 'dirt'], sky: '#F0DCBC', far: '#B79A86', mid: '#7B5648', near: '#40343A', haze: '#D5BC9F', a: '#514F52', b: '#48464A', c: '#7B4636', steep: '#6E3A2E', edge: '#6E3A2E', road: '#C79F78', rut: '#D7B490', dust: '#8D8078', ridge: 'peak', cone: 1, peak: '#8C6250', hill: 11, trees: [['pine', 2], ['boulder', 2]], low: [['bush', 5], ['grass', 3]], on: { sand: ['#6A6468', '#5B565B'] }, wall: 0.7 });
  LOOKS.lava = like('cinder', { sky: '#E6B593', far: '#9E6F66', haze: '#C08F78', a: '#454347', b: '#3B3A3F', c: '#524C4D', steep: '#2E2C31', edge: '#2E2C31', road: '#BFA08A', rut: '#CFB39E', water: LAVA, vein: LAVA[0], bands: ['#2E2C31', '#4A4649', '#3A383D', '#5A4A48', '#444145'], trees: [['boulder', 3]], low: [['bush', 2]] });
  LOOKS.eruption = like('lava', { night: true, sky: '#2B1B26', sun: '#F0A03C', far: '#4A2A32', mid: '#331F29', near: '#1A141C', haze: '#331E27', a: '#6B5E5C', b: '#5E5352', c: '#785F56', steep: '#7A4636', edge: '#7A4636', road: '#D0AC8C', rut: '#DFC0A2', dust: '#A08878', weather: 'ash', cone: 2, peak: '#6E3F40', smoke: '#533340', trees: [['boulder', 3], ['pine', 2]] });
  // Fog and falling snow. color: what everything fades into. Things are clear up to `from` metres and fade in flat steps over the next `over`.
  // hide: how much of the far mountains it takes away. bank: [from, to] as shares of the stage, for weather that rolls in and lifts again
  function air(color, from, over, o) { var a = { color: color, from: from, over: over, steps: 5, hide: 1 }; Object.keys(o || {}).forEach(function (k) { a[k] = o[k]; }); return a; }
  function foggy(name, color, from, over, o) { return like(name, { sky: color, haze: color, sun: '#FBF6EA', air: air(color, from, over, o), marks: true }); }
  function snowy(name, from, over, o) { return like(name, { weather: 'snow', air: air(LOOKS[name].haze, from, over, { hide: 0.65 }), marks: true }); }
  LOOKS.snow = snowy('snow', 30, 150); LOOKS.powder = snowy('powder', 30, 150); LOOKS.frozen = snowy('frozen', 35, 160); LOOKS.blizzard = snowy('blizzard', 25, 120);
  LOOKS.forestfog = foggy('forest', '#D3D6BF', 28, 105);
  LOOKS.aspenfog = foggy('aspens', '#DDDDCD', 22, 90);
  // Clear to begin with: the cloud is met on the way
  LOOKS.summitcloud = like('summit', { air: air('#CDD5D2', 20, 85, { bank: [0.34, 0.8] }), marks: true });
  function dark(name, o) { var l = like(name, { night: true, sun: '#F3E6CB', far: '#34495A', mid: '#22333F', near: '#111B22', marks: true }); return Object.keys(o).forEach(function (k) { l[k] = o[k]; }), l; }
  LOOKS.talusnight = dark('talus', { sky: '#182530', haze: '#182530' });
  LOOKS.lavanight = dark('lava', { sky: '#241A28', sun: '#F0A03C', far: '#4A2A32', mid: '#331F29', near: '#1A141C', haze: '#241A28' });
  // Pale water is shallow and dark water is deep, everywhere
  var WATER = ['#5F8FA6', '#6F9DB3'], SHALLOW = ['#A3C8D2', '#B8D6DD'], ON = { river: ['#2F6178', '#3A6E86'], powder: ['#BCD0DE', '#CDDDE7'], scree: ['#B9AE9C', '#A2988B'], gravel: ['#D9B87C', '#E4C894'], wood: ['#8A6238', '#9C7347'], mud: ['#6B4632', '#5A3A29'], water: ['#5F8FA6', '#6F9DB3'], ice: ['#BFD9E4', '#D8E8EE'], sand: ['#EBD09A', '#DDB27C'], snow: ['#F4F1E8', '#C6D5DC'], rock: ['#C9B79A', '#B9A587'] };
  var STONE = { rock: 'rock', boulder: 'rock', butte: 'strata' }; // What some things are made of
  var PIT = '#1B2A35', FEELS = { powder: 'snow', scree: 'gravel', river: 'water' }; // Grounds drawn like another
  // How wide a shadow each thing has, in metres from its middle. Grass has none
  var SHADE = { pine: 1.7, pinesnow: 1.7, oak: 2, aspen: 1.4, cactus: 0.9, boulder: 1.9, butte: 0, hay: 1.2, bush: 0.95 };
  // Colors that shine by themselves in the dark: lamps, tail lights and flags
  var GLOW = { '#A3352A': 1, '#FFF4C4': 1, '#E8622C': 1, '#F0A03C': 1 };

  function dice(seed) { return function () { seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function hash(x, y) { var h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); }
  function noise(x, y) { var i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; }
  function mix(a, b, t) { return a + (b - a) * t; }
  function ease(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }

  // The same color, darker or lighter
  var KIN = {}; // Which color each was made from, so it is drawn the same way
  function shade(hex, by) { var to = '#' + [1, 3, 5].map(function (n) { return ('0' + Math.min(255, Math.round(parseInt(hex.substr(n, 2), 16) * by)).toString(16)).slice(-2); }).join(''); KIN[to] = hex; return to; }
  function blend(a, b, k) { a = GL.rgb(a); b = GL.rgb(b); return '#' + [0, 1, 2].map(function (i) { return (256 + Math.round(a[i] + (b[i] - a[i]) * k)).toString(16).slice(1); }).join(''); }
  // how.poster: for the poster look in gl.js, where things throw their own shadows by day, and the sky has clouds
  // Building takes a while, so it can be done a little at a time: work(ms) does some and says whether it's finished, and what it made is in `made`.
  // It comes out the same however it's cut up.
  function start(stage, road, models, how) {
    var go = steps(stage, road, models, how), job = { made: null, work: function (ms) { var end = performance.now() + ms, was; if (!job.made) do { was = go.next(); if (was.done) job.made = was.value; } while (!job.made && performance.now() < end); return !!job.made; } }; return job;
  }
  function build(stage, road, models, how) { var go = steps(stage, road, models, how), was; do was = go.next(); while (!was.done); return was.value; }
  // Points of a road by square: how far is the nearest one? Out of reach, it's very far
  function field(roads) {
    var B = 65, bins = {}; roads.forEach(function (o) { for (var i = o.from; i <= o.to; i += 3) { var k = Math.floor(o.road.x[i] / B) + ',' + Math.floor(o.road.z[i] / B); (bins[k] || (bins[k] = [])).push(o.road.x[i], o.road.z[i]); } });
    return function (x, z) { var bx = Math.floor(x / B), bz = Math.floor(z / B), least = 1e9; for (var a = -2; a <= 2; a++) for (var b = -2; b <= 2; b++) { var l = bins[(bx + a) + ',' + (bz + b)]; if (l) for (var n = 0; n < l.length; n += 2) least = Math.min(least, (x - l[n]) * (x - l[n]) + (z - l[n + 1]) * (z - l[n + 1])); } return Math.sqrt(least); };
  }
  // how: { poster, and where roads are joined end to end (see joined.js): look: use this one, from, to: only this part of the road, in points,
  //   others: [{ road, from, to }] roads whose ground isn't ours, turn: how far round the stage has been turned, portal: a cliff at the end,
  //   bands: the layers of its walls at each point, where they change along the way,
  //   level: { from, wide }: a village stands from here on, so the ground is flat that far past the road, and nothing grows there
  //   cap: keep the ground that isn't ours, but mark it, so it can go when what belongs there turns up,
  //   later: [{ road, from, to }] roads that will carry on from this one. The ground where they go is marked, to go when they're drawn }
  function* steps(stage, road, models, how) {
    how = how || {}; var POSTER = !!how.poster, L = how.look || LOOKS[stage.look] || LOOKS.hills, FROM = how.from || 0, TO = how.to || road.n, taken = how.others && field(how.others), soon = how.later && field(how.later), rand = dice(stage.id.length * 7919 + stage.road.length), items = [], things = {}, dark = {}, i, j;
    function shine(mesh) { if (L.vein) GL.prepare(mesh, GLOW); return mesh; } // Lava lights itself
    function thing(name) {
      if (things[name]) return things[name]; var m = models.thing(name), t = STONE[name]; if (t && !m.ready) { m.stuff = {}; m.c.forEach(function (h) { m.stuff[h] = GL.STUFF[t]; }); }
      return (things[name] = m);
    }
    Object.keys(STONE).forEach(thing);
    // Some boulders are other rocks, in the color of the land. The gray ones on the road are the ones that matter
    function stone(x, z) {
      var P = window.HOT_PROPS, k = hash(x, z); if (!P || k < 0.3) return null; var name = ['slab', 'tooth', 'split', 'stones'][Math.floor((k - 0.3) / 0.7 * 4)], key = 'prop:' + name; if (things[key]) return things[key];
      var m = P.get(name, { rock: L.steep, top: shade(L.steep, 1.12) }); if (!m.ready) { m.stuff = {}; m.c.forEach(function (h) { m.stuff[h] = GL.STUFF.rock; }); } return (things[key] = m);
    }

    // No wood is all one tree: about half are another shape of the same kind. Dead ones stand where the air is bad
    var KIN = { pine: ['pineslim', 'pineslim', 'pineold', /lava|eruption|storm|cinder/.test(stage.look) ? 'snag' : 'pineslim'], aspen: ['aspentall', 'aspenpair'], oak: ['oakwide', 'oakwind'] };
    function kin(name, x, z) {
      var P = window.HOT_PROPS, list = KIN[name], k = hash(z, x); if (!P || !list || k < 0.45) return null; var n = name === 'pine' && k > 0.985 ? 'fallen' : list[Math.floor((k - 0.45) / 0.55 * list.length)], key = 'prop:' + n;
      if (!things[key]) { things[key] = P.get(n); things[key].lies = n === 'fallen'; } return things[key];
    }

    // What each color is made of. The ground, the road and the canyon walls each have a list, because they share some colors
    var MADE = L.stuff.map(function (n) { return GL.STUFF[n]; }), SOIL = {}, PAVED = {}, WALLS = {};
    SOIL[L.c] = MADE[2]; SOIL[L.b] = MADE[1]; SOIL[L.a] = MADE[0]; SOIL[L.steep] = GL.STUFF.rock; ON.ice.forEach(function (h) { SOIL[h] = GL.STUFF.ice; });
    PAVED[L.a] = MADE[0]; PAVED[L.steep] = PAVED[L.edge] = GL.STUFF.gravel; Object.keys(ON).forEach(function (k) { if (GL.STUFF[k] || FEELS[k]) (L.on && L.on[k] || ON[k]).forEach(function (h) { PAVED[h] = GL.STUFF[FEELS[k] || k]; }); }); if (L.stuff[0] === 'cinder' && L.on) (L.on.sand || []).forEach(function (h) { PAVED[h] = GL.STUFF.cinder; }); PAVED[L.road] = PAVED[L.rut] = MADE[3]; SHALLOW.forEach(function (h) { PAVED[h] = GL.STUFF.water; });
    [L.steep, L.a, L.near, L.b].concat(L.bands || []).forEach(function (h) { WALLS[h] = GL.STUFF.strata; });
    // An old road that has cracked, and one that's about to give way, are the same color
    var BROKEN = Object.assign({}, PAVED); Object.keys(BROKEN).forEach(function (h) { if (BROKEN[h] !== GL.STUFF.water && BROKEN[h] !== GL.STUFF.snow) BROKEN[h] = GL.STUFF.cracked; });
    function crazed(hex) { var to = shade(hex, 0.985); PAVED[to] = GL.STUFF.cracked; return to; }
    // A color made from another is drawn like it
    function stuff(map, hex) { for (var k = hex, n = 0; !(k in map) && KIN[k] && n < 4; n++) k = KIN[k]; if (k in map) map[hex] = map[k]; }

    // ---------- The ground ----------

    // Road points by square, to find the near ones quickly
    var BIN = 65, bins = {}, step = 3, pts = [];
    for (i = 0; i < road.n; i += step) { var p = { x: road.x[i], y: road.y[i], z: road.z[i], c: Math.cos(road.th[i]), s: Math.sin(road.th[i]), w: road.w[i], d: road.drop[i], b: road.bridge[i] || road.gap[i], lake: road.on[i] === 'ice' && road.w[i] > 7, i: i }; pts.push(p); var q = Math.floor(p.x / BIN) + ',' + Math.floor(p.z / BIN); (bins[q] || (bins[q] = [])).push(p); }
    var gx = {}, spots = {};
    // How high the canyon walls stand at each point of the road, tapering at both ends
    var tall = new Float32Array(road.n); for (i = 0; i < road.n; i++) { for (var sum0 = 0, m0 = -5; m0 <= 5; m0++) sum0 += road.wall[Math.max(0, Math.min(road.n - 1, i + m0))] === 1 ? 1 : 0; tall[i] = ease(sum0 / 11) * (11 + noise(i / 14, 4) * 9); }
    // What runs across the road: gorges under bridges, the gaps to jump, and rivers. `deep` is down to the bed, `wide` how far they reach to each side
    var gorges = [], DEEP = 15; [road.bridge, road.gap, road.on.map(function (o) { return o === 'river'; })].forEach(function (is, sort) { for (i = 1; i < road.n; i++) if (is[i] && !is[i - 1]) { for (j = i; is[j]; j++); var gm = Math.floor((i + j) / 2); gorges.push({ x: road.x[gm], z: road.z[gm], y: Math.min(road.y[i], road.y[j]), s: Math.sin(road.th[gm]), c: Math.cos(road.th[gm]), half: (j - i) * road.ds / 2, from: i, to: j, sort: sort, deep: sort === 2 ? 1.3 : sort && road.on[Math.max(0, i - 16)] === 'ice' ? 3 : DEEP, wide: sort === 2 ? 28 : 75, w: road.w[gm] }); } });
    function gorge(x, z, out) {
      for (var n = 0; n < gorges.length; n++) { var o = gorges[n], dx = x - o.x, dz = z - o.z, along = Math.abs(dx * o.s - dz * o.c), across = Math.abs(dx * o.c + dz * o.s); if (across > o.wide + 40 || along > o.half + 12) continue; return { y: o.y, deep: o.deep, river: o.sort === 2, k: (1 - ease((along - o.half + 4) / 8)) * (1 - ease((across - o.wide) / (o.sort === 2 ? 22 : 40))) * (out ? ease(out / 6) : 1) }; }
      return null;
    }
    // The ground stops REACH from the road. It goes down into a valley before that, or you could see in under it from another part of the road
    var valley = Infinity; for (i = 0; i < road.n; i++) valley = Math.min(valley, road.y[i] - 12);
    function height(x, z) {
      var o = ground(x, z); if (!o) return o; var gone = ease((o.far - 78 - noise(x / 25, z / 25) * 14) / 40); if (gone) o.h = mix(o.h, Math.min(o.h, valley), gone) - ease((o.far - 114) / 14) * 55; return o; // The very edge drops out of sight, for anyone looking down on it
    }
    function ground(x, z) {
      var bx = Math.floor(x / BIN), bz = Math.floor(z / BIN), sum = 0, all = 0, near = null, least = 1e9, r = REACH + 10;
      for (var a = -2; a <= 2; a++) for (var b = -2; b <= 2; b++) { var list = bins[(bx + a) + ',' + (bz + b)]; if (!list) continue; for (var n = 0; n < list.length; n++) {
        var p = list[n], dx = x - p.x, dz = z - p.z, d2 = dx * dx + dz * dz; if (d2 > r * r) continue; if (d2 < least) { least = d2; near = p; }
        var k = 1 / ((d2 + 30) * (d2 + 30)), side = dx * p.c + dz * p.s, d = Math.sqrt(d2) - p.w, h = p.y;
        // A drop falls away on its own side, and the mountain goes up on the other
        if (p.d === 2) h -= p.b ? 0 : Math.min(34, Math.max(0, d - 3) * 1.7); else if (p.d) { if (side * p.d > 0) h -= Math.min(34, Math.max(0, d - 3) * 1.7); else h += Math.min(45, Math.max(0, d - NEAR - 1) * L.wall); }
        sum += h * k; all += k;
      } }
      if (!near) return null;
      var dist = Math.sqrt(least), town = how.level ? how.level.wide * ease((near.i * road.ds - how.level.from) / 14) : 0, out = dist - near.w - NEAR - town, fx = x - near.x, fz = z - near.z, along = fx * near.s - fz * near.c, g = road.g[near.i], level = near.y + along * g - 0.35;
      if (near.d === 2 || near.d && (fx * near.c + fz * near.s) * near.d > 0) out += NEAR - 2.5;
      if (near.b) out = Math.max(out, 0.01);
      var cut = gorge(x, z, near.b ? 0 : out);
      var rim = near.b ? 99 : dist - near.w * 1.225; // How far past where the road's edge goes into the ground
      if (out <= 0) return { h: level, rim: rim, lake: near.lake, d: town ? Math.min(dist - near.w, 2) : dist - near.w, near: near, far: dist };
      // Behind canyon walls the country is as high as they are. It starts well back: its squares are big, and a slope between two of them would stick out through the rock
      if (tall[near.i] > 0.5) { var past = dist - near.w; return { h: level + tall[near.i] * ease(past - 12) + Math.max(0, noise(x / 30, z / 30) - 0.3) * 9 * ease((past - 20) / 14), rim: rim, d: past < 21 ? 0 : past, near: near, far: dist }; }
      var lump = (noise(x / 38, z / 38) - 0.42) * L.hill * 1.8 + (noise(x / 13 + 9, z / 13) - 0.5) * L.hill * 0.35, far = ease(out / 45);
      if (near.lake) far *= ease((out - 45) / 40); // A frozen lake is flat a long way out
      var h1 = mix(level, sum / all - 0.35 + lump * far + Math.max(0, out - (near.lake ? 80 : 25)) * 0.1 * (near.d ? 0 : 1), ease(out / 14)); if (near.lake) h1 = mix(level, h1, ease((out - 30) / 40));
      var bed = cut && cut.y - cut.deep + (cut.river ? 0 : noise(x / 9, z / 9) * 1.2);
      return { h: cut ? mix(h1, cut.river ? bed : Math.min(h1, bed), cut.k) : h1, rim: rim, lake: near.lake && out < 42, d: cut && cut.k > 0.02 ? 0 : dist - near.w, near: near, far: dist };
    }
    var least = [1e9, 1e9], most = [-1e9, -1e9], low = 1e9; pts.forEach(function (p) { least[0] = Math.min(least[0], p.x); most[0] = Math.max(most[0], p.x); least[1] = Math.min(least[1], p.z); most[1] = Math.max(most[1], p.z); low = Math.min(low, p.y); });
    function at(a, b) { var k = a + ',' + b; if (k in gx) return gx[k]; return (gx[k] = height(a * CELL, b * CELL)); }
    // For something standing on the ground: how high it is as drawn, flat triangles and all, how far past the road's edge, the nearest
    // point of the road, and whether it's over a river, a gorge or ice
    function drawn(x, z) {
      var a = Math.floor(x / CELL), b = Math.floor(z / CELL), P = at(a, b), Q = at(a + 1, b), R = at(a + 1, b + 1), S = at(a, b + 1), u = x / CELL - a, w = z / CELL - b; if (!P || !Q || !R || !S) return null;
      return (a + b) % 2 ? u + w > 1 ? R.h + (S.h - R.h) * (1 - u) + (Q.h - R.h) * (1 - w) : P.h + (Q.h - P.h) * u + (S.h - P.h) * w : u > w ? P.h + (Q.h - P.h) * u + (R.h - Q.h) * w : P.h + (R.h - S.h) * u + (S.h - P.h) * w;
    }
    function floor(x, z) {
      var h = drawn(x, z), o = ground(x, z); if (h == null || !o) return null;
      return { h: h, out: o.far - o.near.w, x: o.near.x, z: o.near.z, wet: o.far - o.near.w > 3 && (o.d === 0 || !!o.lake) };
    }
    if (how.to) { least = [1e9, 1e9]; most = [-1e9, -1e9]; pts.forEach(function (p) { if (p.i < FROM || p.i > TO) return; least[0] = Math.min(least[0], p.x); most[0] = Math.max(most[0], p.x); least[1] = Math.min(least[1], p.z); most[1] = Math.max(most[1], p.z); }); }
    yield;
    // Is this square ours, or does it lie nearer to a road next to this one? A few meters are drawn by both, so there's never a gap
    function ours(P, x, z) { return P.near.i >= FROM - 2 && P.near.i < TO + 2 && (!taken || P.far <= taken(x, z) + 5); }
    var slides = (stage.traps || []).filter(function (f) { return f[1] === 'slide'; }).map(function (f) { var i = Math.round((road.start + f[0] + 7.5) / road.ds), off = f[2] * (road.w[i] + 8); return { x: road.x[i] + Math.cos(road.th[i]) * off, z: road.z[i] + Math.sin(road.th[i]) * off }; });
    var tiles = {}, x0 = Math.floor((least[0] - REACH) / CELL), x1 = Math.ceil((most[0] + REACH) / CELL), z0 = Math.floor((least[1] - REACH) / CELL), z1 = Math.ceil((most[1] + REACH) / CELL), per = TILE / CELL;
    function tile(x, z, cap, later) { var k = Math.floor(x / TILE) + ',' + Math.floor(z / TILE) + (cap ? ' cap' : '') + (later ? ' later' : ''); return tiles[k] || (tiles[k] = { cap: !!cap, later: !!later, x: (Math.floor(x / TILE) + 0.5) * TILE, z: (Math.floor(z / TILE) + 0.5) * TILE, y: 0, v: ground0(), c: [], put: [], small: [] }); }
    function ground0() { var v = []; v.stuff = SOIL; v.e = []; v.two = []; return v; }
    // The kind of ground at one corner. Rock shows where it's steep
    var ORDER = [L.a, L.b, L.c, L.steep];
    function kind(x, z, o) {
      if (o.kind) return o.kind; var a = Math.round(x / CELL), b = Math.round(z / CELL), l = at(a - 1, b) || o, r = at(a + 1, b) || o, u = at(a, b - 1) || o, d = at(a, b + 1) || o, n = noise(x / 24, z / 24);
      return (o.kind = Math.max(Math.abs(r.h - l.h), Math.abs(d.h - u.h)) / 2 / CELL + (noise(x / 17, z / 17) - 0.5) * 0.5 > 1 ? L.steep : n > 0.62 ? L.b : n < (L.patch ? 0.4 : 0.3) ? L.c : L.a);
    }
    for (var a = x0; a < x1; a++) for (var b = z0; b < z1; b++) {
      if (!(b & 15)) yield;
      // Whole tiles with no road near are skipped at once
      var P = at(a, b), Q = at(a + 1, b), R = at(a + 1, b + 1), S = at(a, b + 1); if (!P || !Q || !R || !S) continue; var cap = false; if ((taken || how.to) && !ours(P, a * CELL, b * CELL)) { if (!how.cap) continue; cap = true; }
      var later = !cap && !!soon && P.far > soon(a * CELL, b * CELL) + 5;
      var t = tile((a + 0.5) * CELL, (b + 0.5) * CELL, cap, later), X = a * CELL, Z = b * CELL; t.y = P.h;
      // Rock shows where it's steep. Judged by the whole square, or slopes come out checkered
      var rise = Math.max(Math.abs(P.h + S.h - Q.h - R.h), Math.abs(P.h + Q.h - S.h - R.h)) / 2 / CELL + (noise(X / 17, Z / 17) - 0.5) * 0.5;
      function face(ax, az, A, bx, bz, B, cx, cz, C) {
        t.v.push(ax, A.h, az, bx, B.h, bz, cx, C.h, cz); t.v.e.push(A.rim, B.rim, C.rim); var n = noise((ax + bx + cx) / 3 / 24, (az + bz + cz) / 3 / 24), icy = ON.ice[n > 0.5 ? 1 : 0], k = [[ax, az, A], [bx, bz, B], [cx, cz, C]].map(function (q) { return POSTER && q[2].lake ? icy : kind(q[0], q[1], q[2]); }), most = k[1] === k[2] ? k[1] : k[0], other = k.filter(function (q) { return q !== most; })[0], plain = POSTER || !(A.lake && B.lake && C.lake);
        // Two kinds of ground in one triangle: they mix across it, and the triangles beside it carry on the same way
        if (plain && other) t.v.two[t.c.length] = { c: other, w: k.map(function (q) { return q === other ? 1 : 0; }), flip: ORDER.indexOf(other) < ORDER.indexOf(most) };
        t.c.push(!plain ? icy : L.vein && A.d > 9 && Math.abs(noise((ax + bx + cx) / 3 / 30 + 7, (az + bz + cz) / 3 / 30) - 0.5) < 0.022 ? L.vein : most);
      }
      // Something flat on the ground around a point, in another shade of the ground it's on. at(n) is where its corners are
      function patch(t, px, pz, sides, by, up, at) {
        var u = (px - X) / CELL, w = (pz - Z) / CELL, half = (a + b) % 2 ? u + w > 1 : u > w, tone = tones[half ? 1 : 0], du, dw, base, p = [], key = tone + by;
        if ((a + b) % 2) { if (half) { du = R.h - S.h; dw = R.h - Q.h; base = R.h - du - dw; } else { du = Q.h - P.h; dw = S.h - P.h; base = P.h; } } else if (half) { du = Q.h - P.h; dw = R.h - Q.h; base = P.h; } else { du = R.h - S.h; dw = S.h - P.h; base = P.h; }
        if (!dark[key]) { dark[key] = shade(tone, by); stuff(SOIL, dark[key]); } var under = first + (half ? 1 : 0), two = t.v.two[under], from = under * 9, tv = t.v, x0 = tv[from], z0 = tv[from + 2], x1 = tv[from + 3] - x0, z1 = tv[from + 5] - z0, x2 = tv[from + 6] - x0, z2 = tv[from + 8] - z0, det = x1 * z2 - x2 * z1, e = tv.e.slice(under * 3, under * 3 + 3), mark = null;
        if (two) { mark = two.c + by; if (!dark[mark]) { dark[mark] = shade(two.c, by); stuff(SOIL, dark[mark]); } }
        // The same share of each corner of the triangle it lies on, so the ground mixes straight through it
        function share(q, of) { var x = q[0] - x0, z = q[2] - z0, i = (x * z2 - x2 * z) / det, j = (x1 * z - x * z1) / det; return Math.max(0, of[0] * (1 - i - j) + of[1] * i + of[2] * j); }
        for (var n = 0; n < sides; n++) { var q = at(n), x = px + q[0], z = pz + q[1]; p.push([x, base + du * (x - X) / CELL + dw * (z - Z) / CELL + up, z]); }
        for (n = 1; n < sides - 1; n++) { t.v.push(p[0][0], p[0][1], p[0][2], p[n + 1][0], p[n + 1][1], p[n + 1][2], p[n][0], p[n][1], p[n][2]); var bits = [p[0], p[n + 1], p[n]]; bits.forEach(function (q) { t.v.e.push(share(q, e)); }); if (two) t.v.two[t.c.length] = { c: dark[mark], w: bits.map(function (q) { return Math.min(1, share(q, two.w)); }), flip: two.flip }; t.c.push(dark[key]); }
      }
      // A dark patch where something stands, so it isn't floating. It leans away from the sun by day
      function shadow(t, r) { if (how.poster && !L.night) return; var away = L.night ? 0 : r * 0.35; patch(t, jx, jz, 8, 0.74, 0.09, function (n) { return [away * 0.67 + Math.cos(n * Math.PI / 4) * r, Math.sin(n * Math.PI / 4) * r - away * 0.74]; }); }
      // Worn spots and pebbles beside the road, so the ground going by has something on it. Each stays inside one triangle, or it would hang over the fold
      function litter(t) {
        for (var k = 0; k < 2; k++) {
          var near = (a + b) % 2 ? k ? 2 : 1 : 0, mx = X + CELL * (near ? near : k ? 2 : 1) / 3, mz = Z + CELL * (near ? near : k ? 1 : 2) / 3, h = hash(a * 2 + k, b);
          if (h < 0.42) { var turn = hash(b, a + k) * 6.28, r = 0.65 + h * 1.7, thin = 0.45 + hash(a - k, b + 3) * 0.5, c0 = Math.cos(turn), s0 = Math.sin(turn); patch(t, mx, mz, 6, h < 0.24 ? 0.9 : 1.09, 0.05, function (n) { var q = n * Math.PI / 3, e = r * (0.72 + hash(a + n, b + k) * 0.28), f = Math.cos(q) * e, g = Math.sin(q) * e * thin; return [f * c0 - g * s0, f * s0 + g * c0]; }); }
          if (P.d < 14) for (var m = 0; m < 3; m++) if (hash(a + m * 7, b + k * 5) > 0.55) { var ox = (hash(a + m, b + 11 + k) - 0.5) * 1.7, oz = (hash(a + 13 + k, b + m) - 0.5) * 1.7, e = 0.09 + hash(m, a + b) * 0.13; patch(t, mx + ox, mz + oz, 4, m === 1 ? 1.18 : 0.76, 0.07, function (n) { return [Math.cos(n * 1.57 + ox) * e, Math.sin(n * 1.57 + ox) * e * 0.8]; }); }
        }
      }
      var first = t.c.length; if ((a + b) % 2) { face(X, Z, P, X, Z + CELL, S, X + CELL, Z, Q); face(X + CELL, Z, Q, X, Z + CELL, S, X + CELL, Z + CELL, R); } else { face(X, Z, P, X, Z + CELL, S, X + CELL, Z + CELL, R); face(X, Z, P, X + CELL, Z + CELL, R, X + CELL, Z, Q); }
      var tones = t.c.slice(-2); if (!P.lake && P.d > 1 && P.d < 34 && rise < 1) litter(t);
      // Something growing here?
      var jx = X + rand() * CELL, jz = Z + rand() * CELL, d = P.d < 14 ? height(jx, jz).d : P.d, roll = rand() * 100, list = d > 6.8 ? L.trees : d > 2.4 && d < 6 ? L.low : null, pick = rand(), sum = 0, size = 0.8 + rand() * 0.5, turn = rand() * 6.28;
      if (!list || bare(jx, jz) || P.lake || Math.max(P.h, Q.h, R.h, S.h) - Math.min(P.h, Q.h, R.h, S.h) > CELL * 0.8 || P.near.i * road.ds < road.start - 60) continue;
      // They stand in clumps, with clearings between
      var thick = list === L.trees ? Math.max(0, noise(jx / 45 + 50, jz / 45) * 2.4 - 0.45) : 1;
      for (j = 0; j < list.length; j++) { sum += list[j][1] * thick; if (roll < sum) { var big = list[j][0] === 'butte' || list[j][0] === 'boulder'; if (big && d < (list[j][0] === 'butte' ? 45 : 10)) break; var y = Math.min(P.h, Q.h, R.h, S.h), other = list[j][0] === 'boulder' && stone(jx, jz), grown = kin(list[j][0], jx, jz); t[/grass|bush/.test(list[j][0]) ? 'small' : 'put'].push({ mesh: other || grown || thing(list[j][0]), at: M.pose(jx, y - (other ? 0.2 : big ? 0.5 : 0.1), jz, turn, 0, 0, other ? size * 1.5 : grown && grown.lies ? size * 0.6 : size) }); if (SHADE[list[j][0]]) shadow(t, SHADE[list[j][0]] * size); break; } }
    }
    // Nothing grows where rocks keep coming down
    function bare(x, z) { return slides.some(function (p) { return Math.hypot(p.x - x, p.z - z) < 19; }); }
    // Reflective posts: pale on the left, amber on the right. They show which way the road goes when little else does
    if (L.marks && !how.to) { var reflectors = [marker('#FFF4C4'), marker('#F0A03C')], poles = (stage.things || []).filter(function (t) { return t[1] === 'post'; }); for (i = Math.ceil(road.start / road.ds); i < road.n - 1; i += 8) {
      if (road.gap[i] || road.gap[i + 1] || road.bridge[i] || road.wall[i] || road.on[i] === 'river') continue;
      for (j = 0; j < 2; j++) { var side = j ? 1 : -1; if (poles.some(function (p) { return p[2] * side > 0 && Math.abs(road.start + p[0] - i * road.ds) < 8; })) continue; // A snow pole already stands there
        var off = side * (road.w[i] * 1.1 + 0.2), mx = road.x[i] + Math.cos(road.th[i]) * off, mz = road.z[i] + Math.sin(road.th[i]) * off; tile(mx, mz).put.push({ mesh: reflectors[j], at: M.pose(mx, road.y[i] - 0.15, mz, road.th[i], 0, 0) }); }
    } }
    for (var order = Object.keys(tiles), nth = 0; nth < order.length; nth++) {
      yield; var t = tiles[order[nth]]; if (!t.c.length) continue;
      items.push({ cap: t.cap, later: t.later, x: t.x, z: t.z, r: TILE * 0.75, mesh: shine({ v: t.v, c: t.c, plain: true }), line: false, ground: true });
      if (t.put.length) items.push({ cap: t.cap, later: t.later, x: t.x, z: t.z, r: TILE * 0.8, mesh: GL.bake(t.put, GLOW), line: true });
      if (t.small.length) items.push({ cap: t.cap, later: t.later, x: t.x, z: t.z, r: TILE * 0.8, mesh: GL.bake(t.small, GLOW), line: true, small: true }); // Only drawn up close
    }

    // ---------- The road ----------

    // Strips across: a rust edge, the surface, two worn wheel tracks. Each length of it is its own piece, to skip the ones out of sight.
    // A length is four slabs long, and a slab is two halves. Once the road starts to go, the slabs are drawn one by one.
    var LONG = 16, SLAB = 4, v, c, slabs = {}, CUTS = [-1.35, -1.18, -1.02, -0.42, -0.2, 0.2, 0.42, 1.02, 1.18, 1.35];
    // How a worn road is shaped (see `face` in road.js): where its bands lie across, which color each is, and how high they stand
    var RUTS = { cuts: [-1.35, -1.18, -1.02, -0.56, -0.47, -0.25, -0.16, 0.16, 0.25, 0.47, 0.56, 1.02, 1.18, 1.35], high: [0, 0, 0.02, 0.17, 0, 0, 0.2, 0.2, 0, 0, 0.17, 0.02, 0, 0] };
    var DARK = shade(L.rut, 0.72), DEEP = shade(L.rut, 0.5), LIGHT = shade(L.road, 1.1);
    // Something lying on the road: from along f0 to f1 (0 to 1 of the way from point i to the next) and across, as shares of the half width, inside a to b
    function lay(i, a, b, f0, l0, r0, f1, l1, r1, up, color) {
      function to(f, u) { var x0 = put(i, u * road.w[i], up), x1 = put(i + 1, u * road.w[i + 1], up); return [x0[0] + (x1[0] - x0[0]) * f, x0[1] + (x1[1] - x0[1]) * f, x0[2] + (x1[2] - x0[2]) * f]; }
      function keep(u, f) { return Math.max(a[0] + (a[1] - a[0]) * f, Math.min(b[0] + (b[1] - b[0]) * f, u)); }
      l0 = keep(l0, f0); r0 = keep(r0, f0); l1 = keep(l1, f1); r1 = keep(r1, f1); if (r0 - l0 < 0.002 && r1 - l1 < 0.002) return;
      quad(to(f0, l0), to(f0, r0), to(f1, r1), to(f1, l1), color);
    }
    // A crack from one place to another, thin at a distance but never gone
    function line(i, a, b, f0, u0, f1, u1, thick, color) {
      var w = road.w[i], along = Math.abs(f1 - f0) * 2 > Math.abs(u1 - u0) * w, t = thick / 2, q;
      if (along) { if (f1 < f0) { q = f0; f0 = f1; f1 = q; q = u0; u0 = u1; u1 = q; } lay(i, a, b, f0, u0 - t / w, u0 + t / w, f1, u1 - t / w, u1 + t / w, 0.035, color); return; }
      if (u1 < u0) { q = f0; f0 = f1; f1 = q; q = u0; u0 = u1; u1 = q; } if (u1 < Math.max(a[0], a[1]) || u0 > Math.min(b[0], b[1])) return;
      // Cut where this piece of road ends, so no crack hangs in the air when it breaks up
      var lo = Math.max(u0, a[0], a[1]), hi = Math.min(u1, b[0], b[1]), s0 = f0 + (f1 - f0) * (lo - u0) / (u1 - u0), s1 = f0 + (f1 - f0) * (hi - u0) / (u1 - u0), g = t / 2; if (hi <= lo) return;
      function at(f, u) { f = Math.max(0, Math.min(1, f)); var x0 = put(i, u * road.w[i], 0.035), x1 = put(i + 1, u * road.w[i + 1], 0.035); return [x0[0] + (x1[0] - x0[0]) * f, x0[1] + (x1[1] - x0[1]) * f, x0[2] + (x1[2] - x0[2]) * f]; }
      quad(at(s0 - g, lo), at(s1 - g, hi), at(s1 + g, hi), at(s0 + g, lo), color);
    }
    // A smooth road isn't one flat color either: loose stones off the wheel tracks, and foam where it goes into water. Faint, so it never looks like something to steer around
    function loose(i, a, b, on, col, y0, y1) {
      var n, u, f, wet = on === 'water', slick = /ice|snow|powder/.test(on);
      if (wet || road.on[i + 1] === 'water') {
        if (BED) return;
        if (wet && road.on[i + 1] === 'water') return;
        for (n = 0; n < 9; n++) { u = -1 + n * 0.222; f = wet ? 0.1 + hash(i, 120 + n) * 0.35 : 0.55 + hash(i, 120 + n) * 0.35; lay(i, a, b, f, u, u + 0.2, f + 0.12 + hash(i, 130 + n) * 0.14, u + 0.02, u + 0.18, 0.03 + (wet ? y0 * (1 - f) + y1 * f : y1 * f) * 0.5, '#E3F0F3'); }
        return;
      }
      if (!slick) for (n = 0; n < 3; n++) if (hash(i, 110 + n) > 0.45) { u = (n === 1 ? 0 : n ? 1 : -1) * (n === 1 ? 1 : 0.74) + (hash(i, 113 + n) - 0.5) * 0.3; f = hash(i, 116 + n) * 0.9; lay(i, a, b, f, u, u + 0.018, f + 0.05, u + 0.004, u + 0.022, 0.03, shade(col[0], 0.72)); }
    }
    function worn(i, a, b) {
      var face = road.face[i], n, k, u, f, much = Math.max(deep(i), deep(i + 1)); function skip(n) { return hash(i, 140 + n) > much + 0.12; } // Fewer of them toward the ends
      if (face === 'cracked') {
        // Old patches, then a net of cracks that joins up from one length to the next
        if (hash(i, 21) > 0.8) { u = hash(i, 22) * 1.2 - 0.9; lay(i, a, b, 0.05, u, u + 0.34, 0.95, u + 0.03, u + 0.38, 0.022, hash(i, 23) > 0.5 ? DARK : LIGHT); }
        function lane(j, n) { return -0.78 + n * 0.39 + (hash(j, 30 + n) - 0.5) * 0.3; }
        for (n = 0; n < 5; n++) { if (skip(n)) continue; if (hash(i, 40 + n) > 0.16) line(i, a, b, 0, lane(i, n), 1, lane(i + 1, n), 0.07 + hash(i, 45 + n) * 0.07, DEEP); if (n < 4 && hash(i, 50 + n) > 0.42) line(i, a, b, 0, lane(i, n), hash(i, 55 + n) * 0.5, lane(i, n + 1), 0.09, DEEP); }
      } else if (face === 'washboard') {
        for (n = 0; n < 3; n++) { if (skip(n)) continue; f = n / 3 + 0.04; u = 0.86 + hash(i, 60 + n) * 0.12; k = 0.05 * (hash(i, 64 + n) - 0.5); lay(i, a, b, f, -u, u, f + 0.15 + k, -u + 0.03, u - 0.04, 0.03, DARK); lay(i, a, b, f + 0.17 + k, -u + 0.03, u - 0.04, f + 0.23 + k, -u + 0.05, u - 0.06, 0.03, LIGHT); }
      } else if (face === 'stones') {
        for (n = 0; n < 7; n++) {
          if (skip(n)) continue;
          u = hash(i, 70 + n) * 1.86 - 0.93; f = hash(i, 80 + n) * 0.8; k = 0.03 + hash(i, 90 + n) * 0.055; if (u - k < Math.max(a[0], a[1]) || u + k > Math.min(b[0], b[1])) continue;
          var w = road.w[i], tall = 0.05 + k * 1.3, p = put(i, u * w, 0), q = put(i + 1, u * road.w[i + 1], 0), x = p[0] + (q[0] - p[0]) * f, y = p[1] + (q[1] - p[1]) * f, z = p[2] + (q[2] - p[2]) * f, r = k * w, c0 = Math.cos(road.th[i]), s0 = Math.sin(road.th[i]), tone = [L.steep, DARK, L.a, LIGHT][n % 4];
          function corner(du, df, up) { return [x + c0 * du * r + s0 * df * r, y + up + road.g[i] * df * r, z + s0 * du * r - c0 * df * r]; }
          quad(corner(-1, -1, 0), corner(0.8, -1.1, 0), corner(0.5, -0.4, tall), corner(-0.6, -0.4, tall), shade(tone, 0.82)); quad(corner(-0.6, -0.4, tall), corner(0.5, -0.4, tall), corner(0.6, 0.6, tall), corner(-0.5, 0.6, tall), tone);
          quad(corner(-1.1, 1, 0), corner(-1, -1, 0), corner(-0.6, -0.4, tall), corner(-0.5, 0.6, tall), shade(tone, 0.9)); quad(corner(0.8, -1.1, 0), corner(1, 1, 0), corner(0.6, 0.6, tall), corner(0.5, -0.4, tall), shade(tone, 0.7));
        }
      } else if (face === 'ledges') {
        // Long joints in the rock, moving over at every step
        k = 0; for (n = i; n > i - 20 && n > 0 && !road.step[n]; n--); k = n;
        for (n = 0; n < 3; n++) if (hash(k, 31 + n) > 0.25) { u = -0.7 + n * 0.62 + (hash(k, 34 + n) - 0.5) * 0.4; line(i, a, b, 0, u + (hash(i, 37 + n) - 0.5) * 0.05, 1, u + (hash(i + 1, 37 + n) - 0.5) * 0.05, 0.1, DARK); }
        if (hash(i, 25) > 0.8) line(i, a, b, 0.2, -0.95 + hash(i, 26) * 0.5, 0.7, 0.4 + hash(i, 27) * 0.5, 0.08, DARK);
      } else if (face === 'ruts' && grooves(i) === 1 && grooves(i + 1) === 1 && hash(i, 28) > 0.6) { u = (hash(i, 29) > 0.5 ? 1 : -1) * 0.36; lay(i, a, b, 0.1, u - 0.07, u + 0.06, 0.8, u - 0.05, u + 0.08, 0.02, L.weather || L.night ? DEEP : '#8FA3AB'); } // Puddles, in the bottom of the ruts
    }
    // The color of the road from point i to the next, u across it (-1 to 1)
    var BED = POSTER ? [shade(L.edge, 0.8), shade(L.edge, 0.8)] : null; if (BED) stuff(PAVED, BED[0]);
    function surface(i) { var on = road.on[i]; if (BED && /water|river/.test(on)) return BED; return road.gap[i + 1] || road.gap[i + 2] ? ON.wood : on === road.base ? [L.road, L.rut] : L.on && L.on[on] || ON[on] || [L.road, L.rut]; }
    function tone(i, u) {
      var on = road.on[i], col = surface(i), half = road.half[i], n = u < -1.02 ? 0 : u < -0.42 ? 2 : u < -0.2 ? 3 : u < 0.2 ? 4 : u < 0.42 ? 5 : u < 1.02 ? 6 : 8, good = half && (n - 4) * half <= 0;
      if (BED && /water|river/.test(on)) return BED[0]; if (on === 'river') { if (n === 0 || n === 8) return !half || (n - 4) * half > 0 ? ON.river[0] : SHALLOW[0]; return (good ? SHALLOW : col)[0]; }
      if (n === 0 || n === 8) return L.edge; if (good) return L.road;
      if (road.face[i] === 'ledges') { for (var j = i; j > i - 20 && j > 0 && !road.step[j]; j--); return [col[0], shade(col[0], 0.9), shade(col[0], 1.07), col[1]][Math.floor(hash(j, 6) * 4)]; }
      return road.face[i] === 'cracked' ? crazed(col[0]) : col[0];
    }
    // Where one kind of road turns into another, each mixes into the next over some metres on both sides. It's only looks: the grip changes where it always did
    var SPAN = 5;
    function sort(i) { return road.bridge[i] || road.gap[i] || road.gap[i + 1] || road.gap[i + 2] ? '' : road.on[i] + '|' + (road.face[i] || '') + '|' + (road.half[i] || 0); }
    function join(i) {
      var me = sort(i), s = i, e = i + 1; if (!me) return null; while (s > 0 && i - s < SPAN * 2 && sort(s - 1) === me) s--; while (e < road.n - 1 && e - i < SPAN * 2 && sort(e) === me) e++;
      var back = i - s, on = e - i - 1, first = back < on || back === on && i % 2 === 0, next = first ? s - 1 : e, span; if (next < 0 || next > road.n - 2 || !sort(next)) { first = !first; next = first ? s - 1 : e; if (next < 0 || next > road.n - 2 || !sort(next)) return null; }
      span = Math.min(/water|river/.test(road.on[i] + road.on[next]) ? 2 : SPAN, (e - s) / 2); function at(p) { return Math.max(0, 0.5 * (1 - (first ? p - s : e - p) / span)); }
      return first ? back >= span ? null : { next: next, w: [at(i), at(i + 1)], flip: true } : on >= span ? null : { next: next, w: [at(i), at(i + 1)], flip: false };
    }
    // How strong the wheel tracks are at point i. They fade out before one road mixes into another
    var strong = {}; function tracks(i) { return i in strong ? strong[i] : (strong[i] = fade(i)); }
    function fade(i) { var me = sort(i), n = 0; if (!me) return 0; for (n = 0; n < SPAN + 3; n++) if (i - 1 - n > 0 && sort(i - 1 - n) !== me || i + n < road.n - 1 && sort(i + n) !== me) break; return Math.max(0, n - SPAN) / 3; }
    // The same for deep ruts, which start sooner, so they're seen in time
    function grooves(i) { var n = 0; for (n = 0; n < 5; n++) { var p = i - 1 - n, q = i + n; if (p > 0 && road.face[p] !== 'ruts' || q < road.n - 1 && road.face[q] !== 'ruts') return Math.min(1, n / 3); if (p > 0 && road.on[p] !== road.on[i] || q < road.n - 1 && road.on[q] !== road.on[i]) return Math.min(1, Math.max(0, n - 1) / 3); } return 1; }
    // The road across, with the wheel tracks in two halves so they can fade out to both sides, and what each strip is
    var PLAIN = [-1.35, -1.18, -1.02, -0.5, -0.31, -0.12, 0.12, 0.31, 0.5, 1.02, 1.18, 1.35], WHICH = [0, 1, 2, 3, 3, 4, 5, 5, 6, 7, 8];
    // How much of a worn road's cracks, stones and ruts there are at point i: none where it starts and ends, all of it a few metres in
    function deep(i) { var f = road.face[i] || road.face[i - 1], n = 0; if (!f) return 0; for (n = 0; n < SPAN; n++) if (road.face[i + n] !== f || road.face[i - 1 - n] !== f) break; return n / SPAN; }
    function strip(i, a, b, wall) { // the road from point i to the next, between a and b across. Those are lists, one for each end
      if (road.gap[i]) return; var w0 = road.w[i], w1 = road.w[i + 1], on = road.on[i], river = on === 'river', col = surface(i), y0 = dip(i), y1 = dip(i + 1), skirt = road.bridge[i] ? 0.5 : road.drop[i] ? 7 : 1.1, side = road.drop[i] ? L.steep : L.edge;
      var colors = [side, L.edge, col[0], col[1], col[0], col[1], col[0], L.edge, side], good = BED && /water|river/.test(on) ? [0, 0, BED[0], BED[0], BED[0], BED[0], BED[0]] : river ? [0, 0, SHALLOW[0], SHALLOW[1], SHALLOW[0], SHALLOW[1], SHALLOW[0]] : [0, 0, L.road, L.rut, L.road, L.rut, L.road], half = road.half[i];
      if (half) for (var g = 2; g < 7; g++) if ((g - 4) * half <= 0) colors[g] = good[g];
      if (river && !BED) { colors[0] = colors[1] = !half || half < 0 ? ON.river[0] : SHALLOW[0]; colors[7] = colors[8] = !half || half > 0 ? ON.river[0] : SHALLOW[0]; }
      if (road.bridge[i]) for (g = 0; g < 9; g++) colors[g] = g === 0 || g === 8 ? L.steep : col[i % 2];
      var mixes = join(i), lined = !road.face[i] && half && !road.bridge[i] && !(BED && /water|river/.test(on));
      var deep0 = tracks(i), deep1 = tracks(i + 1), plain = !road.face[i] && !road.bridge[i];
      function two(u, l0, r0, r1, l1, color) {
        if (lined && u > -0.12 && u < 0.12) return { c: colors[half > 0 ? 6 : 2], w: [l0, r0, r1, l1].map(function (u) { return Math.max(0, Math.min(1, (u * half + 0.12) / 0.24)); }), flip: false }; // The good half and the bad half mix down the middle
        if (plain && deep0 + deep1 && Math.abs(u) > 0.12 && Math.abs(u) < 0.5) return { c: colors[u < 0 ? 2 : 6], w: [[l0, deep0], [r0, deep0], [r1, deep1], [l1, deep1]].map(function (q) { return Math.min(1, Math.max(Math.abs(Math.abs(q[0]) - 0.31) / 0.19, 1 - q[1])); }), flip: false };
        var c = mixes && tone(mixes.next, u); return c && c !== color ? { c: c, w: [mixes.w[0], mixes.w[0], mixes.w[1], mixes.w[1]], flip: mixes.flip } : null;
      }
      if (road.face[i]) { furrow(i, a, b, col, y0, y1, skirt, side, two); worn(i, a, b); }
      else for (var n = 0; n < PLAIN.length - 1; n++) {
        var l0 = Math.max(a[0], PLAIN[n]), r0 = Math.min(b[0], PLAIN[n + 1]), l1 = Math.max(a[1], PLAIN[n]), r1 = Math.min(b[1], PLAIN[n + 1]); if (r0 <= l0 && r1 <= l1) continue; if (r0 < l0) r0 = l0 = Math.max(PLAIN[n], Math.min(PLAIN[n + 1], l0)); if (r1 < l1) r1 = l1 = Math.max(PLAIN[n], Math.min(PLAIN[n + 1], l1));
        var which = WHICH[n], color = colors[plain && !(deep0 + deep1) && (which === 3 || which === 5) ? which === 3 ? 2 : 6 : which];
        quad(put(i, l0 * w0, high(l0, y0, skirt)), put(i, r0 * w0, high(r0, y0, skirt)), put(i + 1, r1 * w1, high(r1, y1, skirt)), put(i + 1, l1 * w1, high(l1, y1, skirt)), color, two((PLAIN[n] + PLAIN[n + 1]) / 2, l0, r0, r1, l1, color));
      }
      if (!road.face[i] && !road.bridge[i] && !river) loose(i, a, b, on, col, y0, y1);
      // The end of the road, at a gap
      if (road.gap[i + 1]) quad(put(i + 1, a[1] * w1, 0), put(i + 1, b[1] * w1, 0), put(i + 1, b[1] * w1, -7), put(i + 1, a[1] * w1, -7), L.steep);
      // Where it broke, the side of the slab shows
      if (wall > 0) quad(put(i, a[0] * w0, -1.3), put(i, a[0] * w0, 0), put(i + 1, a[1] * w1, 0), put(i + 1, a[1] * w1, -1.3), L.steep);
      if (wall < 0) quad(put(i, b[0] * w0, 0), put(i, b[0] * w0, -1.3), put(i + 1, b[1] * w1, -1.3), put(i + 1, b[1] * w1, 0), L.steep);
    }
    // The road itself where it's worn: grooves with a crown between them, or slabs of rock in different tones with a drop from one to the next
    function furrow(i, a, b, col, y0, y1, skirt, side, two) {
      var face = road.face[i], ruts = face === 'ruts', cuts = ruts ? RUTS.cuts : CUTS, first = deep(i), last = deep(i + 1), rows = [[0, 1]], j, tone = col[0], step = road.step[i + 1], up = 0;
      if (face === 'ledges') { for (j = i; j > i - 20 && j > 0 && !road.step[j]; j--); tone = [col[0], shade(col[0], 0.9), shade(col[0], 1.07), col[1]][Math.floor(hash(j, 6) * 4)]; if (step) { rows = [[0, step < 0 ? 0.86 : 0.14], [step < 0 ? 0.86 : 0.14, 1]]; up = road.y[i + 1] - road.y[i]; } }
      // The sides of a rut crumble into the road, and all of it fades in over some metres
      var t0 = ruts && grooves(i), t1 = ruts && grooves(i + 1); function rut(n) { if (!ruts || n < 3 || n > 9 || !(t0 + t1)) return null; var l = n === 3 || n === 7 ? 1 : 0, r = n === 5 || n === 9 ? 1 : 0; return { c: col[0], w: [Math.max(l, 1 - t0), Math.max(r, 1 - t0), Math.max(r, 1 - t1), Math.max(l, 1 - t1)], flip: false }; }
      rows.forEach(function (row, m) {
        for (var n = 0; n < cuts.length - 1; n++) {
          var edge = n < 2 || n > cuts.length - 4, color = n === 0 || n === cuts.length - 2 ? side : edge ? L.edge : ruts && !(t0 + t1) ? col[0] : ruts ? n === 4 || n === 8 ? DARK : n === 6 ? L.a : n === 3 || n === 5 || n === 7 || n === 9 ? DEEP : col[0] : face === 'ledges' ? tone : face === 'cracked' ? crazed(col[(n - 2) % 2]) : col[(n - 2) % 2]; if (up && !edge && (step < 0 ? m : !m)) color = DEEP;
          function spot(f, u) { var e = Math.max(a[0] + (a[1] - a[0]) * f, Math.min(b[0] + (b[1] - b[0]) * f, cuts[u])), p = put(i, e * road.w[i], high(e, y0, skirt) + (ruts ? RUTS.high[u] * first : 0)), q = put(i + 1, e * road.w[i + 1], high(e, y1, skirt) + (ruts ? RUTS.high[u] * last : 0)), y = p[1] + (q[1] - p[1]) * f; if (up && f > 0 && f < 1) y = step < 0 ? p[1] : q[1]; return [p[0] + (q[0] - p[0]) * f, y, p[2] + (q[2] - p[2]) * f, e, p[4] + (q[4] - p[4]) * f]; }
          var A = spot(row[0], n), B = spot(row[0], n + 1), C = spot(row[1], n + 1), D = spot(row[1], n); if (B[3] - A[3] < 1e-6 && C[3] - D[3] < 1e-6) continue; quad(A, B, C, D, color, rows.length === 1 && (rut(n) || two((cuts[n] + cuts[n + 1]) / 2, 0, 0, 0, 0, color)));
        }
      });
    }
    function dip(i) { var on = road.on[i]; return on === 'water' ? -0.12 : on === 'river' ? -0.2 : 0; }
    function high(u, y, skirt) { u = Math.abs(u); return u > 1.3 ? -skirt : u > 1.1 ? -0.08 : u > 1.01 ? (y < -0.15 ? y : 0) : y; }
    for (var from = FROM; from < Math.min(TO, road.n - 1); from += LONG) {
      yield;
      v = []; c = []; var to = Math.min(road.n - 1, from + LONG); for (i = from; i < to; i++) strip(i, [-1.35, -1.35], [1.35, 1.35], 0);
      var mid = Math.round((from + to) / 2); items.push({ x: road.x[mid], z: road.z[mid], r: LONG * road.ds * 0.7, mesh: { v: v, c: c, plain: true }, line: false, road: true, from: from / SLAB, to: Math.ceil(to / SLAB), s: from * road.ds, end: to * road.ds });
    }
    // Where slab n breaks in two, at road point i. Beside a marked fall, it's where the rules say
    function split(i) { var s = i * road.ds, f = (stage.falls || []).filter(function (f) { var a = Math.round((road.start + f[0]) / 8) * 8; return s >= a && s <= a + 24; })[0], j = (hash(i, 3) - 0.5) * 0.16; return f ? f[1] * 0.05 + j * 0.5 : j * 2 + (hash(Math.floor(i / SLAB), 9) - 0.5) * 0.5; }
    // Half of slab n (side -1 or 1), and the pit it leaves
    function slab(n, side) {
      var key = n + ':' + side; if (slabs[key]) return slabs[key]; var a = n * SLAB, b = Math.min(road.n - 1, a + SLAB), m = Math.floor((a + b) / 2), i, o = {}, x = side * road.w[m] * 0.6;
      v = []; c = []; for (i = a; i < b; i++) strip(i, side > 0 ? [split(i), split(i + 1)] : [-1.35, -1.35], side > 0 ? [1.35, 1.35] : [split(i), split(i + 1)], side);
      [[a, 1], [b, -1]].forEach(function (e) { var i = e[0], w = road.w[i], l = side > 0 ? split(i) * w : -1.18 * w, r = side > 0 ? 1.18 * w : split(i) * w, q = [put(i, l, -1.3), put(i, r, -1.3), put(i, r, 0), put(i, l, 0)]; if (e[1] > 0) quad(q[0], q[1], q[2], q[3], L.steep); else quad(q[1], q[0], q[3], q[2], L.steep); });
      o.mesh = { v: v, c: c, plain: true }; o.at = [road.x[m] + Math.cos(road.th[m]) * x, road.y[m], road.z[m] + Math.sin(road.th[m]) * x];
      v = []; c = []; for (i = a; i < b; i++) {
        var w0 = road.w[i], w1 = road.w[i + 1], rim = [1.12 + hash(i, side) * 0.2, 1.12 + hash(i + 1, side) * 0.2], s0 = split(i), s1 = split(i + 1);
        var u = side > 0 ? [[s0, s1], [s0 + 0.1, s1 + 0.1], [rim[0] - 0.16, rim[1] - 0.16], rim] : [[-rim[0], -rim[1]], [0.16 - rim[0], 0.16 - rim[1]], [s0 - 0.1, s1 - 0.1], [s0, s1]];
        for (var k = 0; k < 3; k++) quad(put(i, u[k][0] * w0, -0.14), put(i, u[k + 1][0] * w0, -0.14), put(i + 1, u[k + 1][1] * w1, -0.14), put(i + 1, u[k][1] * w1, -0.14), k === 1 ? PIT : k === (side > 0 ? 2 : 0) ? L.steep : PIT);
      }
      if (road.bridge[m] || road.gap[m]) { v = []; c = []; } // Through a broken bridge, you see the river
      o.pit = { v: v, c: c, plain: true }; o.lie = L.night; return (slabs[key] = o);
    }
    // Half of slab n in eight jagged pieces, for when the road gives way in front of someone
    var shards = {}, DOWN = -1.3;
    function shard(n, side) {
      var key = n + ':' + side; if (shards[key]) return shards[key]; var list = shards[key] = [];
      for (var i = n * SLAB; i < Math.min(road.n - 1, n * SLAB + SLAB); i++) [0, 1].forEach(function (outer) {
        function mid(i) { return side * (0.52 + (hash(i, 11) - 0.5) * 0.34); }
        var a = [split(i), split(i + 1)], b = [mid(i), mid(i + 1)], rim = [side * 1.35, side * 1.35];
        var from = side > 0 ? (outer ? b : a) : (outer ? rim : b), to = side > 0 ? (outer ? rim : b) : (outer ? b : a);
        v = []; v.stuff = BROKEN; v.e = []; v.two = []; c = []; strip(i, from, to, 0);
        var w0 = road.w[i], w1 = road.w[i + 1], l0 = Math.max(-1.18, from[0]) * w0, l1 = Math.max(-1.18, from[1]) * w1, r0 = Math.min(1.18, to[0]) * w0, r1 = Math.min(1.18, to[1]) * w1;
        quad(put(i, l0, DOWN), put(i, l0, 0), put(i + 1, l1, 0), put(i + 1, l1, DOWN), L.steep); quad(put(i, r0, 0), put(i, r0, DOWN), put(i + 1, r1, DOWN), put(i + 1, r1, 0), L.steep);
        quad(put(i, l0, DOWN), put(i, r0, DOWN), put(i, r0, 0), put(i, l0, 0), L.edge); quad(put(i + 1, r1, DOWN), put(i + 1, l1, DOWN), put(i + 1, l1, 0), put(i + 1, r1, 0), L.edge);
        var m = put(i, (l0 + r0) / 2, 0), q = put(i + 1, (l1 + r1) / 2, 0);
        list.push({ mesh: { v: v, c: c, plain: true }, at: [(m[0] + q[0]) / 2, (m[1] + q[1]) / 2, (m[2] + q[2]) / 2], i: i, h: hash(i, side * 5 + outer), j: hash(i, side * 9 + outer) - 0.5 });
      });
      return list;
    }
    // What's under a fall: the opening, and the sheer sides and floor of the drop seen through it
    var holes = {}, DEPTH = 14;
    function hole(f) {
      var key = f.s + ':' + f.side; if (holes[key]) return holes[key];
      var from = Math.round(f.s / road.ds), to = Math.min(road.n - 1, Math.round(f.to / road.ds)), side = f.side, lid, i;
      function inner(i) { return split(i) * road.w[i]; }
      function outer(i) { return side * (1.2 + hash(i, side * 3) * 0.14) * road.w[i]; }
      function both(a, b, cc, d, color) { quad(a, b, cc, d, color); quad(d, cc, b, a, color); }
      v = []; c = []; for (i = from; i < to; i++) both(put(i, inner(i), -0.03), put(i, outer(i), -0.03), put(i + 1, outer(i + 1), -0.03), put(i + 1, inner(i + 1), -0.03), PIT);
      lid = { v: v, c: c, plain: true }; v = []; c = [];
      for (i = from; i < to; i++) {
        [inner, outer].forEach(function (x) { [[0, -1.2, L.edge], [-1.2, -4, L.steep], [-4, -8, L.near], [-8, -DEPTH, PIT]].forEach(function (b) { both(put(i, x(i), b[0]), put(i + 1, x(i + 1), b[0]), put(i + 1, x(i + 1), b[1]), put(i, x(i), b[1]), b[2]); }); });
        both(put(i, inner(i), -DEPTH), put(i, outer(i), -DEPTH), put(i + 1, outer(i + 1), -DEPTH), put(i + 1, inner(i + 1), -DEPTH), PIT);
      }
      [from, to].forEach(function (i) { [[0, -1.2, L.edge], [-1.2, -4, L.steep], [-4, -8, L.near], [-8, -DEPTH, PIT]].forEach(function (b) { both(put(i, inner(i), b[0]), put(i, outer(i), b[0]), put(i, outer(i), b[1]), put(i, inner(i), b[1]), b[2]); }); });
      return (holes[key] = { lid: lid, walls: { v: v, c: c, plain: true } });
    }
    // Canyon walls: ledges of rock in bands, close on both sides, with a cap that reaches back to the country behind
    var BANDS = L.bands || [L.steep, L.a, L.near, L.b, L.steep], LEDGE = [[0, 0], [0.26, 0.5], [0.3, 1.1], [0.55, 1.3], [0.6, 2.1], [0.82, 2.2], [1, 2.9]];
    for (from = FROM; from < Math.min(TO, road.n - 2); from += LONG) {
      yield;
      v = []; v.stuff = WALLS; v.e = { push: function () {} }; v.two = []; c = []; to = Math.min(road.n - 3, from + LONG);
      for (i = from; i < to; i += 2) { if (how.bands) { BANDS = how.bands(i); BANDS.forEach(function (h) { WALLS[h] = GL.STUFF.strata; }); } if (tall[i] > 0.6 || tall[i + 2] > 0.6) [-1, 1].forEach(function (side) {
        function rim(i, n) { var e = LEDGE[n], w = road.w[i] + 0.7, bulge = (noise(i / 3.1 + side * 40, e[0] * 5) - 0.3) * 1.5; return put(i, side * (w + e[1] + Math.max(0, bulge)), e[0] * tall[i] - (n ? 0 : 1)); }
        function wallquad(a, b, cc, d, color) { if (side < 0) quad(a, b, cc, d, color); else quad(b, a, d, cc, color); } // Facing the road. The other way round, you look straight into the rock
        for (var n = 0; n < LEDGE.length - 1; n++) wallquad(rim(i, n), rim(i + 2, n), rim(i + 2, n + 1), rim(i, n + 1), shelf(BANDS[(n + (!how.bands && hash(Math.floor(i / 10), 2) > 0.8 ? 1 : 0)) % BANDS.length], n));
        function shelf(hex, n) { if (n % 2 === 0) return hex; var to = shade(hex, 1.015); WALLS[to] = GL.STUFF.strata; return to; } // Layers show on the upright faces. The ledges between them lie flat
        function cap(i, x, y) { return put(i, side * (road.w[i] + x), tall[i] + y); }
        wallquad(rim(i, 6), rim(i + 2, 6), cap(i + 2, 7, 0.5), cap(i, 7, 0.5), L.a); wallquad(cap(i, 7, 0.5), cap(i + 2, 7, 0.5), cap(i + 2, 19, 0.4), cap(i, 19, 0.4), L.b); wallquad(cap(i, 19, 0.4), cap(i + 2, 19, 0.4), cap(i + 2, 23, -4), cap(i, 23, -4), L.b);
      }); }
      v.e = null; if (c.length) { mid = Math.round((from + to) / 2); items.push({ x: road.x[mid], z: road.z[mid], r: LONG * road.ds * 0.8 + 23, mesh: { v: v, c: c, plain: true }, line: false, casts: true }); }
    }
    // Where a cutting comes out onto other ground, the hill above it ends in a cliff
    if (how.portal) { v = []; c = []; var brink = how.to; [-1, 1].forEach(function (side) { for (var x = road.w[brink] + 0.6; x < 100; x += 6) { var near = put(brink, side * x, 0), far = put(brink, side * (x + 6), 0), h0 = height(near[0], near[2]), h1 = height(far[0], far[2]); if (!h0 || !h1) return; [[-6, 0.45, L.near], [0.45, 0.8, L.steep], [0.8, 1, L.b]].forEach(function (b) { function up(p, h, k) { return [p[0], k < 0 ? road.y[brink] + k : road.y[brink] + (h.h + 0.6 - road.y[brink]) * k, p[2]]; } var A = up(near, h0, b[0]), B = up(far, h1, b[0]), C = up(far, h1, b[1]), D = up(near, h0, b[1]); if (side > 0) quad(A, B, C, D, b[2]); else quad(B, A, D, C, b[2]); quad(B, A, D, C, b[2]); }); } }); if (c.length) items.push({ x: road.x[brink], z: road.z[brink], r: 100, mesh: { v: v, c: c, plain: true }, line: false, casts: true }); }
    yield;
    // The water under each bridge, and lava on a volcano. Most gaps are dry
    var foam = [], wet = L.vein || !POSTER ? [] : waters();
    gorges.forEach(function (o) {
      v = []; c = []; var a, k, tint = L.water || WATER; function spot(a, b, y) { return [o.x + o.c * a - o.s * b, y, o.z + o.s * a + o.c * b]; } // b runs this way so the water faces up. The other way, nobody ever saw it
      function bend(a) { return Math.sin(a / 24) * 3; }
      if (o.sort === 2) { // A river the road goes through: the water carries on to both sides, and streaks run along with the current
        var half = road.half[o.from], y = o.y - 0.24;
        if (BED && !L.vein) return; [-1, 1].forEach(function (side) { for (k = 0; k < 6; k++) { var p = side * (o.w * 0.97 + k * 8), q = side * (o.w * 0.97 + (k + 1) * 8), l = Math.min(p, q), r = Math.max(p, q), h = o.half + 1; quad(spot(l, bend(l) * k / 8 - h, y), spot(l, bend(l) * k / 8 + h, y), spot(r, bend(r) * k / 8 + h, y), spot(r, bend(r) * k / 8 - h, y), !half || half === side ? ON.river[k % 2] : SHALLOW[k % 2]); } });
        items.push({ x: o.x, z: o.z, r: 60, mesh: { v: v, c: c, plain: true }, line: false }); v = []; c = [];
        // The pattern comes round again every 12 m, so it can run along for ever without a jump. Lace along both banks, and streaks between
        function float(s, b, long, wide, up) { quad(spot(s, b - wide * 0.3, y + up), spot(s + long * 0.3, b + wide / 2, y + up), spot(s + long, b + wide * 0.2, y + up), spot(s + long * 0.6, b - wide / 2, y + up), '#E3F0F3'); }
        for (a = -36; a < 24; a += 6) { var same = (a + 36) / 6 % 2;
          for (k = 0; k < 4; k++) float(a + hash(k, same) * 4, (hash(same, k) - 0.5) * o.half * 1.8, 1 + hash(same, k + 9) * 1.6, 0.18 + hash(k, same + 4) * 0.16, 0.09);
          for (k = 0; k < 8; k++) { var bank = k % 2 ? 1 : -1; float(a + k * 0.75 + hash(k, same + 20) * 0.5, bank * (o.half - 0.1 - hash(k, same + 30) * 0.7), 0.7 + hash(k, same + 40) * 1.1, 0.22 + hash(k, same + 50) * 0.3, 0.085); }
        }
        foam.push({ x: o.x, y: y, z: o.z, r: 34, mesh: { v: v, c: c, plain: true }, line: false, c: o.c, s: o.s, flow: road.flow[o.from] || 0.6, from: o.from * road.ds }); return;
      }
      if (o.sort && !L.water && o.deep === DEEP) return;
      if (POSTER && !L.vein) return; for (a = -110; a < 110; a += 10) { var w = o.deep < DEEP ? o.half + 5 : 3.4, e = o.deep < DEEP ? 0 : 1, up = o.y - o.deep + 1.3; quad(spot(a, bend(a) * e - w, up), spot(a, bend(a) * e + w, up), spot(a + 10, bend(a + 10) * e + w, up), spot(a + 10, bend(a + 10) * e - w, up), a % 20 ? tint[0] : tint[1]); }
      items.push({ x: o.x, z: o.z, r: 110, mesh: shine({ v: v, c: c, plain: true }), line: false });
    });
    // Cracks, over the places that will go
    (stage.falls || []).forEach(function (f) {
      var a = Math.round((road.start + f[0]) / 8) * 8, w = road.get('w', a), side = f[1]; v = []; c = [];
      function spot(s, x) { var o = road.at(s); return [o.x + Math.cos(o.th) * x, o.y + (BED && /water|river/.test(road.on[Math.round(s / road.ds)]) ? 0.24 : 0.05), o.z + Math.sin(o.th) * x]; }
      function crack(s0, x0, s1, x1, thick) { var t = thick / 2; if (Math.abs(x1 - x0) > Math.abs(s1 - s0)) { if (x1 < x0) { var q = x0; x0 = x1; x1 = q; q = s0; s0 = s1; s1 = q; } quad(spot(s0 - t, x0), spot(s1 - t, x1), spot(s1 + t, x1), spot(s0 + t, x0), PIT); } else { if (s1 < s0) { var p = x0; x0 = x1; x1 = p; p = s0; s0 = s1; s1 = p; } quad(spot(s0, x0 - t), spot(s0, x0 + t), spot(s1, x1 + t), spot(s1, x1 - t), PIT); } }
      var x = side * 0.3, s; for (s = a; s < a + 24; s += 3) { var nx = side * (0.3 + (hash(s, 5) - 0.5) * 0.7); crack(s, x, s + 3, nx, 0.55); if (hash(s, 7) > 0.2) crack(s + 3, nx, s + 3 + (hash(s, 8) - 0.5) * 5, side * w * (0.45 + hash(s, 6) * 0.55), 0.4); x = nx; }
      [a, a + 24].forEach(function (e) { for (var n = 0; n < 4; n++) crack(e + (hash(e, n) - 0.5) * 1.6, side * (0.3 + n * (w - 0.3) / 4), e + (hash(e, n + 1) - 0.5) * 1.6, side * (0.3 + (n + 1) * (w - 0.3) / 4), 0.6); });
      var o = road.at(a + 12); items.push({ x: o.x, z: o.z, r: 22, mesh: { v: v, c: c, plain: true }, line: false, crack: a });
    });
    // Water you can see into: a sheet over each river and ford, and along the bottom of each gorge. R.wet in gl.js draws it. Where it's shallow enough to
    // touch the ground is worked out from the ground itself, so the shore follows the land. The part over the road is in short pieces, one for each half, so it goes when the road does
    function waters() {
      var list = [], i, j; function low(p, q) { var k = Math.max(0, 1 - Math.abs(p - q) / 5); return Math.min(p, q) - k * k * 1.25; } // The nearer of two shores, round at the corners
      function sheet(rows, more) {
        var d = [], n = 0, x = 0, z = 0, r = 0, a, b; for (a = 0; a < rows.length - 1; a++) for (b = 0; b < rows[a].length - 1; b++) { var q = [rows[a][b], rows[a][b + 1], rows[a + 1][b + 1], rows[a + 1][b]]; if (!q[0] || !q[1] || !q[2] || !q[3] || Math.max(q[0][3], q[1][3], q[2][3], q[3][3]) < -0.8) continue; [0, 1, 2, 0, 2, 3].forEach(function (k) { d.push.apply(d, q[k]); n++; }); }
        if (!n) return; for (a = 0; a < n; a++) { x += d[a * 7] / n; z += d[a * 7 + 2] / n; } for (a = 0; a < n; a++) r = Math.max(r, Math.hypot(d[a * 7] - x, d[a * 7 + 2] - z)); more.mesh = { data: new Float32Array(d), count: n }; more.x = x; more.z = z; more.r = r; list.push(more);
      }
      function crossing(from, to, river) {
        var mid = road.y[Math.floor((from + to) / 2)], speed = river ? road.flow[from] || 0.6 : 0.5, reach = river ? 50 : 7, half = river && road.half[from], TWO = 2;
        function spot(i, x) {
          var w = road.w[i], out = Math.abs(x) - w, c = Math.cos(road.th[i]), s = Math.sin(road.th[i]), X = road.x[i] + c * x, Z = road.z[i] + s * x, bank = Math.min(i - from, to - i) * road.ds + 0.8, e = river ? bank : low(bank, reach - out), y = road.y[i] + Math.min(0.16, Math.max(0.03, bank * 0.06)), deep = !river ? 0.42 : half ? 0.08 + 0.86 * ease((x * half + 1.6) / 3.2) : 0.85;
          if (out > 0) { var g = drawn(X, Z); if (g == null) return null; y = river ? mix(y, mid - 0.1, ease((out - w * 0.36) / 6)) : mix(y, Math.min(y, g + 0.16), ease((out - w * 0.36) / 1.5)); e = low(e, river ? (y - g) * 3.4 + 7 * (1 - ease((out - 9) / 9)) : (y - g) * 9 + 1 + 3 * (1 - ease((out - w * 0.36) / 2))); }
          return [X, y, Z, e, deep, c * speed, s * speed];
        }
        function row(i, xs) { return xs.map(function (x) { return spot(i, x); }); }
        // Off a cliff, or against a canyon wall, it stops at the edge of the road
        [-1, 1].forEach(function (side) {
          var shut = false, rows = [], xs = [], x; for (i = from; i < to; i++) if (road.wall[i] || road.drop[i] === side || road.drop[i] === 2) shut = true;
          for (i = from; i <= to; i++) { var w = road.w[i], at = [w * 1.12, w * 1.37, w + 4, w + 7]; if (river) for (x = 11; x <= reach; x += 4) at.push(w + x); rows.push(row(i, at.map(function (x) { return x * side; }))); } if (!shut) sheet(rows, {});
          for (i = from; i < to; i += TWO) { rows = []; for (j = i; j <= Math.min(to, i + TWO); j++) rows.push(row(j, [0, 0.12, 0.3, 0.6, 1.12].map(function (u) { return u * side * road.w[j]; }))); sheet(rows, { s: i * road.ds, end: Math.min(to, i + TWO) * road.ds, side: side }); }
        });
      }
      for (i = 1; i < road.n; i++) if (/^(water|river)$/.test(road.on[i]) && road.on[i] !== road.on[i - 1]) { for (j = i; road.on[j] === road.on[i]; j++); var next = j, was = i; if (i >= FROM && i < TO) crossing(i, j, road.on[i] === 'river'); i = next - 1; if (i < was) i = was; }
      gorges.forEach(function (o) {
        if (o.from < FROM || o.from >= TO || o.sort === 2 || o.sort && o.deep === DEEP) return; var ice = o.deep < DEEP, wide = ice ? o.half + 5 : 6.5, up = o.y - o.deep + 1.3, rows = [];
        for (var a = -110; a <= 110; a += 5) { var r = []; for (var b = -4; b <= 4; b++) { var bx = b / 4 * wide + (ice ? 0 : Math.sin(a / 24) * 3), X = o.x + o.c * a - o.s * bx, Z = o.z + o.s * a + o.c * bx; r.push([X, up, Z, wide - Math.abs(b) / 4 * wide, ice ? 1 : 0.7, o.c * 1.8, o.s * 1.8]); } rows.push(r); } sheet(rows, {});
      });
      return list;
    }
    function put(i, x, y) { return [road.x[i] + Math.cos(road.th[i]) * x, road.y[i] + y, road.z[i] + Math.sin(road.th[i]) * x, 0, Math.abs(x) - road.w[i]]; } // The last is how far past the edge it is
    function quad(a, b, cc, d, color, two) {
      if (!v.stuff) { v.stuff = PAVED; v.e = []; v.two = []; } stuff(v.stuff, color); [a, b, cc, a, cc, d].forEach(function (p) { v.e.push(p[4] == null ? -9 : p[4]); });
      if (two) { stuff(v.stuff, two.c); v.two[c.length] = { c: two.c, w: [two.w[0], two.w[1], two.w[2]], flip: two.flip }; v.two[c.length + 1] = { c: two.c, w: [two.w[0], two.w[2], two.w[3]], flip: two.flip }; }
      v.push(a[0], a[1], a[2], b[0], b[1], b[2], cc[0], cc[1], cc[2], a[0], a[1], a[2], cc[0], cc[1], cc[2], d[0], d[1], d[2]); c.push(color, color);
    }

    var above = how.sky || heaven(L, stage, road, how); yield;
    return { look: L, items: items, foam: foam, wet: wet, tone: { pale: /snow|frozen|powder|blizzard/.test(stage.look) ? '#A9D3DC' : '#9CCBCF', deep: '#2A5D72', bed: /snow|frozen|powder|blizzard/.test(stage.look) ? '#9AA9A8' : L.night ? '#A89878' : blend(L.road, '#A9B5A6', 0.55), wetted: L.ridge === 'peak' && L.line === '#7390A0' ? '#7F9FB2' : '#3A2C1E', sky: L.night ? '#A9C0CC' : L.sky }, gorges: gorges, deep: DEEP, slab: slab, slabs: slabs, shard: shard, shards: shards, hole: hole, holes: holes, sky: above, low: low, glow: GLOW, thing: thing, height: function (x, z) { return height(x, z).h; }, floor: floor };
  }

  // A thin post with a reflector toward drivers
  function marker(tint) {
    var v = [], c = [];
    function box(x, y0, y1, z, color) {
      var p = [[-x, y0, -z], [x, y0, -z], [x, y1, -z], [-x, y1, -z], [-x, y0, z], [x, y0, z], [x, y1, z], [-x, y1, z]];
      [[1, 0, 3, 2], [4, 5, 6, 7], [0, 4, 7, 3], [5, 1, 2, 6], [3, 7, 6, 2]].forEach(function (f) { [0, 1, 2, 0, 2, 3].forEach(function (k) { v.push(p[f[k]][0], p[f[k]][1], p[f[k]][2]); }); c.push(color, color); });
    }
    box(0.055, 0, 0.82, 0.055, '#22333F'); box(0.09, 0.82, 1.08, 0.075, tint);
    return { v: v, c: c };
  }

  // How thick the air is where the eye is. `amount` is for the ground, and `sky` for the mountains behind, which a bank of cloud takes first
  function weather(a, road) {
    if (!a.bank) { var still = { amount: 1, sky: 0, color: a.color, from: a.from, over: a.over, steps: a.steps }; return function () { return still; }; }
    var long = road.finish - road.start, from = road.start + long * a.bank[0], to = road.start + long * a.bank[1];
    return function (eye) {
      var best = 1e12, s = 0; for (var i = 0; i < road.n; i += 8) { var dx = road.x[i] - eye[0], dz = road.z[i] - eye[2], d = dx * dx + dz * dz; if (d < best) { best = d; s = i * road.ds; } }
      return { amount: ease((s - from) / 220) * (1 - ease((s - to) / 220)), sky: ease((s - from + 320) / 320) * (1 - ease((s - to - 100) / 220)), color: a.color, from: a.from, over: a.over, steps: a.steps };
    };
  }

  function heaven(L, stage, road, how) { var above = sky(L, stage, how.poster, how.turn); if (L.air) above.air = weather(L.air, road); return above; }
  // A look part of the way from one to another. The colors are mixed. Whatever can't be is one or the other
  function layers(A, B, t) { var p = A.bands || [A.steep, A.a, A.near, A.b, A.steep], q = B.bands || [B.steep, B.a, B.near, B.b, B.steep]; return [0, 1, 2, 3, 4].map(function (n) { return blend(p[n % p.length], q[n % q.length], t); }); }
  function between(A, B, t) {
    var to = t < 0.5 ? A : B, l = {}; Object.keys(to).forEach(function (k) { l[k] = to[k]; }); if (t <= 0 || t >= 1) return to;
    'sky sun far mid near haze a b c steep road rut edge dust line'.split(' ').forEach(function (k) { if (!/^#/.test(A[k]) || !/^#/.test(B[k])) return; l[k] = blend(A[k], B[k], t); });
    ['hill', 'wall'].forEach(function (k) { if (A[k] != null && B[k] != null) l[k] = mix(A[k], B[k], t); }); return l;
  }

  // Everything too far away to ever reach: a sun, and three rows of mountains, the farthest palest. They turn with you but never come closer.
  function sky(L, stage, poster, turn) {
    var t = [], N = 90, seed = stage.id.length * 3.7 + stage.id.charCodeAt(0);
    // Weather that's there all along greys the mountains out, or takes them altogether
    var hide = L.air && !L.air.bank ? L.air.hide : 0, sun = hide ? blend(L.sun, L.haze, hide * 0.55) : L.sun;
    function ridge(color, base, tall, rough, up) {
      if (hide >= 1) return; if (hide) color = blend(color, L.haze, hide);
      var pts = []; for (var i = 0; i <= N; i++) { var a = i / N * Math.PI * 2, w = i % N, n = noise(w / N * rough + seed + up, up * 7.3), s = noise(w / N * rough * 3 + seed, up * 3.1);
        // The two ends have to meet
        var h = L.ridge === 'mesa' ? (n > 0.5 ? 1 : n > 0.42 ? 0.55 : 0.18) + s * 0.06 : L.ridge === 'hill' ? n * 0.7 + 0.1 : n * 0.75 + (i % 2 ? 0.16 : 0) + s * 0.25; if (w === N - 1 || w === 0) h = 0.4; pts.push([Math.sin(a), base + h * tall, -Math.cos(a)]); }
      for (i = 0; i < N; i++) { var p = pts[i], q = pts[i + 1]; if (L.ridge === 'mesa' && Math.abs(p[1] - q[1]) > tall * 0.2) { var m = 0.75; q = [p[0] + (q[0] - p[0]) * m, p[1], p[2] + (q[2] - p[2]) * m]; wall(q, pts[i + 1], color); } wall(p, q, color); }
    }
    function wall(p, q, color) { var a = [p[0], -0.5, p[2], color], b = [q[0], -0.5, q[2], color], c = [q[0], q[1], q[2], color], d = [p[0], p[1], p[2], color]; t.push(a, b, c, a, c, d); }
    // A cloud that rolls in has to cover the sky too, so the sky is painted
    var i; if (L.air && L.air.bank) for (i = 0; i < 24; i++) { var c0 = i / 24 * 6.2832, c1 = (i + 1) / 24 * 6.2832; t.push([Math.sin(c0), -0.02, -Math.cos(c0), L.sky], [Math.sin(c1), -0.02, -Math.cos(c1), L.sky], [0, 1, 0, L.sky]); }
    // The sun sits low, a little left of where the stage starts out
    var yaw = poster ? -1.07 : -0.5, up = L.night ? 0.34 : 0.26, r = L.night ? 0.035 : 0.06, cx = Math.sin(yaw), cz = -Math.cos(yaw);
    for (i = 0; i < 28; i++) { var a0 = i / 28 * 6.2832, a1 = (i + 1) / 28 * 6.2832; t.push([cx, up, cz, sun], [cx + Math.cos(yaw) * Math.cos(a0) * r, up + Math.sin(a0) * r, cz + Math.sin(yaw) * Math.cos(a0) * r, sun], [cx + Math.cos(yaw) * Math.cos(a1) * r, up + Math.sin(a1) * r, cz + Math.sin(yaw) * Math.cos(a1) * r, sun]); }
    // The poster sky: paler in wide bands toward the horizon, and big flat clouds in two tones, lit on the side toward the sun
    if (poster && hide < 1) {
      var glow = L.night ? 0.1 : 0.5, disc = t.splice(L.air && L.air.bank ? 72 : 0), bands = [[1, 0.62], [0.62, 0.42], [0.42, 0.27], [0.27, 0.15], [0.15, -0.03]];
      bands.forEach(function (b, n) { var tone = blend(L.sky, L.haze === L.sky ? L.far : n < 2 ? L.far : L.sun, n < 2 ? (2 - n) * (L.night ? 0.05 : 0.13) : (n - 2) * glow * 0.42); if (hide) tone = blend(tone, L.haze, hide);
        for (i = 0; i < 36; i++) { var g0 = i / 36 * 6.2832, g1 = (i + 1) / 36 * 6.2832, lo = b[1], hi = b[0]; function at(g, y) { var r = Math.sqrt(Math.max(0, 1 - y * y)); return [Math.sin(g) * r, y, -Math.cos(g) * r, tone]; } t.push(at(g0, lo), at(g1, lo), at(g1, hi), at(g0, lo), at(g1, hi), at(g0, hi)); } });
      Array.prototype.push.apply(t, disc);
      if (!L.weather) for (var k = 0; k < 7; k++) {
        var mid = k * 0.9 + hash(seed, k) * 0.5, base = 0.1 + hash(k, seed + 2) * 0.15, wide = 0.26 + hash(k, seed + 5) * 0.3, lit = blend(L.sky, L.night ? L.far : L.sun, L.night ? 0.3 : 0.72), dim = blend(L.sky, L.night ? L.near : L.far, L.night ? 0.3 : 0.22);
        if (hide) { lit = blend(lit, L.haze, hide); dim = blend(dim, L.haze, hide); }
        [[lit, 0, 0], [dim, 0.05, -0.02]].forEach(function (c) { // The dim side is the same cloud, slipped down and away from the sun
          var last = null; for (var q = 0; q <= 40; q++) {
            var u = q / 40 * 2 - 1, body = Math.sqrt(Math.max(0, 1 - u * u)), puffs = 0; for (var m = 0; m < 5; m++) { var px = (m / 4 * 2 - 1) * 0.76 + (hash(k, m) - 0.5) * 0.16, pr = 0.24 + hash(m, k + 7) * 0.2, e = 1 - Math.pow((u - px) / pr, 2); if (e > 0) puffs = Math.max(puffs, Math.sqrt(e) * pr * (1.35 - Math.abs(px) * 0.75)); }
            var tall = Math.max(0, (puffs * 0.95 + body * 0.1) * wide * 0.62 + c[2] * (c[1] ? 1 : 0)) * Math.min(1, (1 - Math.abs(u)) * 3.5), a = mid + u * wide + c[1], now = [Math.sin(a), base, -Math.cos(a), base + tall];
            if (last) { t.push([last[0], base, last[2], c[0]], [now[0], base, now[2], c[0]], [now[0], now[3], now[2], c[0]], [last[0], base, last[2], c[0]], [now[0], now[3], now[2], c[0]], [last[0], last[3], last[2], c[0]]); } last = now;
          }
        });
      }
    }
    function ridges() { ridge(L.far, 0.03, 0.17, 13, 1); ridge(L.mid, 0.0, 0.12, 17, 2); ridge(L.near, -0.02, 0.07, 23, 3); }
    // A volcano, always in the same corner of the sky: slopes that steepen toward a broken rim, one side in shade.
    // Erupting, the crater glows, lava winds down it, and smoke billows up and leans with the wind
    if (L.cone) {
      var cy = 0.7 + (turn || 0), TOP = 0.3, U = function (x, y) { return [Math.sin(cy + x), y, -Math.cos(cy + x)]; }, tri = function (color, a, b, c) { [a, b, c].forEach(function (p) { t.push([p[0], p[1], p[2], color]); }); }, four = function (color, a, b, c, d) { tri(color, a, b, c); tri(color, a, c, d); };
      var hot = L.cone > 1, body = hide ? blend(L.peak, L.haze, hide) : L.peak, shady = blend(body, L.near, hot ? 0.3 : 0.35), lit = blend(body, hot ? LAVA[0] : L.sun, 0.16), RIM = [0.012, -0.004, 0.006, -0.012, -0.006, 0.008, 0.002];
      // How far out the slope is, `k` of the way up. Each side has shoulders of its own
      var out = function (k, side) { return 0.075 + 0.5 * Math.pow(1 - k, 1.9) + (k > 0.02 && k < 0.98 ? (hash(Math.round(k * 12), side + 5) - 0.5) * 0.022 : 0); }, puff = function (color, x, y, r) { for (var n = 0; n < 18; n++) { var a = n / 18 * 6.2832, d = (n + 1) / 18 * 6.2832; tri(color, U(x, y), U(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.86), U(x + Math.cos(d) * r, y + Math.sin(d) * r * 0.86)); } };
      if (hot) {
        // The plume, back to front: the whole of it dark, then the side toward the fire lighter, then the glow at its foot
        var plume = []; for (var m = 0; m < 15; m++) { var up = m / 14, sway = (hash(m, 41) - 0.5) * 0.09 * (0.3 + up); plume.push([up * up * 0.34 + sway, TOP + 0.01 + up * 0.36, 0.036 + up * 0.075 + hash(m, 43) * 0.02]); }
        plume.forEach(function (q) { puff(L.smoke, q[0], q[1], q[2]); }); plume.forEach(function (q, n) { puff(blend(L.smoke, L.peak, 0.42 - n * 0.02), q[0] - q[2] * 0.2, q[1] - q[2] * 0.22, q[2] * 0.7); });
        plume.slice(0, 4).forEach(function (q, n) { puff(blend(L.peak, LAVA[0], 0.5 - n * 0.13), q[0] - q[2] * 0.1, q[1] - q[2] * 0.35, q[2] * (0.72 - n * 0.09)); });
        four(LAVA[0], U(-0.078, TOP - 0.02), U(0.078, TOP - 0.02), U(0.062, TOP + 0.014), U(-0.062, TOP + 0.014)); four(LAVA[1], U(-0.05, TOP - 0.02), U(0.05, TOP - 0.02), U(0.034, TOP + 0.008), U(-0.034, TOP + 0.008)); // Inside the crater, seen over the near rim
      }
      for (var n = 0; n < 12; n++) {
        var k0 = n / 12, k1 = (n + 1) / 12, y0 = k0 * (TOP - 0.012), y1 = k1 * (TOP - 0.012), e0 = 0.02 + (hash(n, 61) - 0.4) * 0.09 * (1 - k0), e1 = 0.02 + (hash(n + 1, 61) - 0.4) * 0.09 * (1 - k1);
        four(body, U(-out(k0, 0), y0), U(e0, y0), U(e1, y1), U(-out(k1, 0), y1)); four(shady, U(e0, y0), U(out(k0, 1), y0), U(out(k1, 1), y1), U(e1, y1));
      }
      // Ribs of rock running down from the rim: light ones on the bright side, and gullies between them
      [[-0.055, -0.3, 0.2, lit], [-0.03, -0.13, 0.42, lit], [-0.045, -0.2, 0.3, shady], [0.04, 0.12, 0.4, body], [0.058, 0.22, 0.22, body]].forEach(function (r) { four(r[3], U(r[1] - 0.022, r[2] * TOP), U(r[1] + 0.014, r[2] * TOP * 0.8), U(r[0] + 0.004, TOP * 0.9), U(r[0] - 0.004, TOP * 0.9)); });
      RIM.slice(1).forEach(function (h, n) { var x0 = -0.075 + n * 0.025, x1 = x0 + 0.025; four(n < 4 ? body : shady, U(x0, TOP - 0.013), U(x1, TOP - 0.013), U(x1, TOP + h * 0.7), U(x0, TOP + RIM[n] * 0.7)); });
      // Lava: from a notch in the rim, winding, thinner as it goes, with a brighter thread down the middle
      if (hot) [[-0.02, -1, 0.72, 0.011], [0.03, 1, 0.5, 0.008], [-0.012, 0.35, 0.36, 0.006]].forEach(function (f, w) { [[LAVA[0], 1], [LAVA[1], 0.4]].forEach(function (c) {
        var way = function (k) { return f[0] + f[1] * 0.17 * Math.pow(k, 1.7) + Math.sin(k * 11 + w * 2) * 0.009 * (0.3 + k); }, wide = function (k) { return f[3] * c[1] * (1 - k * 0.75) * (k > f[2] * (c[1] < 1 ? 0.7 : 0.94) ? 0 : 1); };
        for (var n = 0; n < 16; n++) { var k0 = n / 16 * f[2], k1 = (n + 1) / 16 * f[2]; four(c[0], U(way(k1) - wide(k1), TOP * (1 - k1) - 0.002), U(way(k1) + wide(k1), TOP * (1 - k1) - 0.002), U(way(k0) + wide(k0), TOP * (1 - k0) - 0.002), U(way(k0) - wide(k0), TOP * (1 - k0) - 0.002)); }
      }); });
    }
    ridges();
    // On a long way down you look into the valley, so there the hills carry on below the horizon, paler and paler
    var under = -0.03; if (stage.haul) { under = -0.3; [0.35, 0.6, 0.8].forEach(function (k, n) { ridge(blend(L.near, L.haze, k), -0.09 - n * 0.075, 0.075, 19 + n * 4, 4 + n); }); }
    // Below the horizon, the country fades into the same haze as the ground near it
    for (i = 0; i < 24; i++) { var b0 = i / 24 * 6.2832, b1 = (i + 1) / 24 * 6.2832; t.push([0, -1, 0, L.haze], [Math.sin(b0), under, -Math.cos(b0), L.haze], [Math.sin(b1), under, -Math.cos(b1), L.haze]); }
    return GL.paint(t);
  }
  return { build: build, start: start, between: between, layers: layers, sky: function (stage, road, how) { return heaven(LOOKS[stage.look] || LOOKS.hills, stage, road, how); }, LOOKS: LOOKS, GLOW: GLOW };
})();
