// Map packs: one for each of No Way Back's circuits, with a mountain for each stage. Most are made by daily.js's generator from
// their own mix of pieces and a number the scripts have played (tests/packs.js), and a few are laid out by hand. The five
// passes in sim.js are the first pack.
// Scores and saved bests go by a mountain's id and number, so don't change either once it's live, or what goes into one.
//   ROCKFALL_PACKS    [{ id, name, maps: [ids] }], the passes first. It adds every mountain to ROCKFALL.MAPS
window.ROCKFALL_PACKS = (function () {
  'use strict';
  var SIM = window.ROCKFALL, DAILY = window.ROCKFALL_DAILY;

  // Mountains laid out by hand, each with its own shape: a long traverse, a staircase of ledges and a fork
  function spine(from, to) { var out = []; for (var z = from; z >= to; z -= 9) out.push([0, z]); return out; }
  var HAND = {
    cottonwoodcreek: {
      name: 'Cottonwood Creek', about: 'Traffic strung clean across the hill. Cut every line.', look: 'meadow', base: 'ophir', seed: 41, side: -1, drag: 1.4, life: [13, 19], river: [10, 150],
      hills: [[-66, 300, 26, 8], [66, 130, 28, 9], [-66, -60, 28, 8], [66, -230, 26, 8]],
      nests: [[0, 355, 2], [-44, 210, 3], [44, 0, 3], [-30, -140, 2]],
      woods: [[-60, 200, 17, 14], [60, 190, 17, 14], [-60, -40, 17, 14], [60, -60, 17, 14], [0, 100, 12, 7], [-10, -80, 12, 7], [60, -250, 16, 12]],
      crags: [],
      tanks: [[-50, 130], [50, -90]],
      groups: [[40, 265, 9, 5, 22, 6], [44, 165, 9, 6, 22, 6], [-40, 55, 10, 6, 22, 6], [-44, -70, 9, 6, 22, 6], [40, -185, 10, 6, 22, 6]],
      camp: [-30, -325, 10], secret: [40, -265, 5]
    },
    grandpas: {
      name: 'Grandpa’s Staircase', about: 'Three big steps. Pick where you land.', look: 'mesa', base: 'ophir', seed: 42, side: 1, drag: 1.4, life: [10, 15], river: [8, 140],
      ledges: [[190, 55], [20, 55], [-150, 55]],
      hills: [[-64, 330, 22, 9], [64, 90, 24, 10], [-64, -80, 24, 10]],
      nests: [[0, 370, 2], [-28, 140, 2], [24, -30, 2]],
      woods: [[-60, 280, 15, 9], [60, 200, 15, 9], [-60, 40, 15, 9], [60, -70, 15, 9]],
      crags: [[-56, 190], [-46, 190], [46, 20], [56, 20], [-6, -150], [4, -150]],
      tanks: [[30, 230], [-26, 62], [22, -108]],
      groups: [[34, 222, 5, 4, 11, 13], [-36, 140, 6, 5, 13], [-30, 50, 5, 4, 11, 13], [36, -30, 6, 5, 13], [30, -120, 5, 4, 11, 13], [-32, -200, 6, 5, 13]],
      camp: [0, -325, 10], secret: [36, -270, 5]
    },
    wetsockfork: {
      name: 'Wet Sock Fork', about: 'A rock spine splits the hill. Both sides are busy.', look: 'forestfog', base: 'ophir', seed: 43, side: 1, drag: 1.4, life: [13, 19], river: [6, 160],
      hills: [[-66, 260, 26, 9], [66, 60, 26, 9], [-66, -140, 26, 9]],
      nests: [[0, 370, 3], [-46, 265, 2], [44, 240, 2], [14, 90, 2], [-14, -122, 2]],
      woods: [[-60, 110, 17, 16], [60, 110, 17, 16], [-60, -60, 17, 16], [60, -60, 17, 16], [-58, 290, 15, 10], [58, 290, 15, 10]],
      crags: spine(240, 105).concat(spine(70, -92)),
      tanks: [[-8, 96], [8, 79]],
      groups: [[-44, 190, 6, 5, 8], [44, 150, 6, 5, 8], [-44, -20, 6, 5, 8], [44, -60, 6, 5, 8], [0, -175, 10, 5, 24, 10]],
      camp: [30, -305, 10], secret: [-42, -262, 5]
    }
  };

  // The other shapes come from a number too, which mirrors and shifts them so no two are alike
  function spineOf(x0, z0, x1, z1) { var out = [], n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0)) / 9); for (var i = 0; i <= n; i++) out.push([Math.round(x0 + (x1 - x0) * i / n), Math.round(z0 + (z1 - z0) * i / n)]); return out; }
  function shape(kind, n) {
    var seed = n * 7919 % 2147483647 || 1; function R() { seed = seed * 16807 % 2147483647; return seed / 2147483647; }
    R(); R();
    function int(a, b) { return Math.floor(a + (b - a + 1) * R()); }
    var f = R() < 0.5 ? -1 : 1, m = { seed: 100 + n % 997, side: R() < 0.5 ? -1 : 1, drag: 1.4, life: [12, 18], river: [int(6, 12), int(130, 170)], hills: [], nests: [], woods: [], crags: [], tanks: [], groups: [] }, i, z;
    function woods(at) { at.forEach(function (q) { m.woods.push([f * q[0] + int(-4, 4), q[1] + int(-15, 15), int(14, 17), int(10, 15)]); }); }
    function hills(at) { at.forEach(function (q) { m.hills.push([f * q[0], q[1] + int(-20, 20), int(22, 28), int(8, 10)]); }); }
    function nests(at) { m.nests.push([0, 370, 2]); at.forEach(function (q) { m.nests.push([f * q[0] + int(-5, 5), q[1] + int(-12, 12), q[2] || 2]); }); }
    // A group: which side, how far out, how far down, how many, how far its oval goes across and down
    function group(x, gz, many, amp, deep) { m.groups.push([f * x + int(-3, 3), gz + int(-8, 8), many, int(5, 6), amp, deep]); }
    if (kind === 'traverse') {
      var sides = [[1, 1, -1, -1, 1], [1, -1, -1, 1, -1], [1, 1, -1, 1, 1], [-1, 1, 1, -1, -1]][int(0, 3)];
      sides.forEach(function (s, k) { group(s * int(40, 45), [265, 165, 55, -70, -185][k], int(9, 10), int(20, 23), 6); });
      nests([[-44, 210, 3], [44, 0, 3], [-30, -140]]); woods([[-60, 200], [60, 190], [-60, -40], [60, -60], [0, 100], [60, -250]]); hills([[-66, 300], [66, 130], [-66, -60], [66, -230]]);
      m.tanks = [[-50 * f, 130], [50 * f, -90]];
    } else if (kind === 'ledges') {
      var lips = [[190, 20, -150], [220, 60, -100], [170, -20, -190]][int(0, 2)];
      m.ledges = lips.map(function (l) { return [l + int(-10, 10), int(48, 60)]; }); m.life = [10, 15]; m.river = [int(5, 10), int(120, 160)];
      var at = [[1, 222, 1], [-1, 140, 0], [-1, 50, 1], [1, -30, 0], [1, -120, 1], [-1, -200, 0]];
      at.forEach(function (q) { group(q[0] * int(30, 38), q[1], q[2] ? 5 : 6, q[2] ? 11 : 5, 13); });
      nests([[-28, 140], [24, -30]]); woods([[-60, 280], [60, 200], [-60, 40], [60, -70]]); hills([[-64, 330], [64, 90], [-64, -80]]);
      m.ledges.forEach(function (l, k) { var x = f * (k === 1 ? 1 : -1) * int(30, 56); m.crags.push([x, l[0]], [x + 10, l[0]]); });
      m.tanks = [[30 * f, 230], [-26 * f, 62], [22 * f, -108]];
    } else if (kind === 'fork') {
      var gap = int(40, 100);
      m.river = [int(4, 8), int(150, 180)]; m.life = [13, 19];
      m.crags = spineOf(0, 240, 0, gap + 35).concat(spineOf(0, gap, 0, -92));
      group(-44, 190, 6, 8, 17); group(44, 150, 6, 8, 17); group(-44, int(-30, 0), 6, 8, 17); group(44, -60, 6, 8, 17);
      group(int(-10, 10), -175, 10, 24, 10);
      nests([[-46, 265], [44, 240], [14, gap + 5], [-14, -122]]); woods([[-60, 110], [60, 110], [-60, -60], [60, -60], [-58, 290], [58, 290]]); hills([[-66, 260], [66, 60], [-66, -140]]);
      m.tanks = [[-8, gap + 16], [8, gap - 1]];
    } else if (kind === 'narrows') {
      var neck = int(20, 90), wide = int(52, 58), thin = int(13, 17);
      m.river = [int(3, 7), int(150, 180)];
      m.crags = spineOf(-wide, neck + 100, -thin, neck + 20).concat(spineOf(wide, neck + 100, thin, neck + 20), spineOf(-thin, neck + 11, -thin, neck - 16), spineOf(thin, neck + 11, thin, neck - 16));
      group(38, neck + 175, 6, 9, 15); group(-38, neck + 130, 5, 8, 14); group(0, neck - 55, 14, 16, 17);
      group(-40, neck - 150, 6, 9, 15); group(40, neck - 215, 6, 9, 15);
      nests([[-30, neck + 200], [0, neck + 80, 3], [30, neck - 110]]); woods([[-60, neck + 190], [60, neck + 150], [-58, neck - 60], [58, neck - 90], [60, -260]]); hills([[-68, neck + 60], [68, neck + 40], [-68, neck - 100]]);
      m.tanks = [[-6, neck - 30], [30 * f, neck + 150]];
    } else if (kind === 'field') {
      m.life = [10, 15]; m.drag = 1.6;
      group(40, 230, 9, 12, 17); group(-40, 70, 11, 13, 20); group(38, -90, 11, 13, 20); group(-34, -210, 8, 12, 15);
      [[230, 1], [70, -1], [-90, 1]].forEach(function (q) { var s = q[1] * f; m.tanks.push([s * 12, q[0] + 34], [s * 34, q[0] + 4], [s * 14, q[0] - 22], [s * 58, q[0] - 6]); });
      nests([[-40, 250], [40, 90], [-40, -70]]); woods([[-60, 160], [60, 0], [-60, -130]]); hills([[-66, 280], [66, 160], [-66, 0], [66, -200]]);
    }
    m.camp = [f * int(-40, 40), -325, 10];
    m.secret = [f * (R() < 0.5 ? -1 : 1) * int(34, 44), -268, 5];
    return m;
  }
  // id: [name, look, shape, number, about]. The number is from tests/packs.js, like the generated ones
  var SHAPED = {
    nosebleednotch: ['Nosebleed Notch', 'summit', 'narrows', 8, 'Rock walls squeeze everyone into one jam.'],
    surveyorsregret: ['Surveyor’s Regret', 'summitcloud', 'fork', 1, 'A rock spine up in the cloud. Which side first?'],
    hotbrake: ['Hot Brake Grade', 'talusnight', 'traverse', 2, 'Nose to tail across the hill, after dark.'],
    soggycrossing: ['Soggy Boot Crossing', 'aspenfog', 'fork', 4, 'Split by rock, and foggy on both sides.'],
    quickbottomwash: ['Quickbottom Wash', 'creek', 'field', 8, 'Fuel drums all over the wash. One good hit goes a long way.'],
    blackcanyonrim: ['Black Canyon', 'storm', 'narrows', 11, 'The canyon pinches to a slot, and they’re all in it.'],
    pancakeridges: ['Pancake Ridges', 'slickrock', 'ledges', 11, 'Flat shelves and sharp drops.'],
    potatosaladhill: ['Potato Salad Hill', 'redrock', 'field', 2, 'Somebody parked next to the fuel. Lots of somebodies.'],
    scorpionsporch: ['Scorpion’s Porch', 'dusk', 'ledges', 2, 'Fly off the porch at sundown.']
  };
  Object.keys(SHAPED).forEach(function (id) { var q = SHAPED[id]; HAND[id] = shape(q[2], q[3]); Object.assign(HAND[id], { name: q[0], look: q[1], about: q[4], base: 'ophir' }); });

  // Each of the others: [id, name, look, the pass its pieces start from, what's changed, about]. What can change is in daily.js's KIN
  var PACKS = [
    ['homeroads', 'Home Roads', ['cottonwoodcreek', 'grandpas', 'wetsockfork']],
    ['highcountry', 'High Country', ['nosebleednotch', 'surveyorsregret', 'hotbrake']],
    ['highwater', 'High Water', ['soggycrossing', 'quickbottomwash', 'blackcanyonrim']],
    ['bigair', 'Big Air', ['pancakeridges', 'potatosaladhill', 'scorpionsporch']],
    ['winter', 'Deep Winter', [
      ['mustache', 'Frozen Mustache Hill', 'powder', 'blackbear', { drag: 1.4, woods: 6, trees: 17, crags: 2 }, 'Deep powder and snowed-in pines.'],
      ['mirrorlake', 'Mirror Lake', 'frozen', 'blackbear', { drag: 0.8, life: [20, 30], river: [10, 16], bend: [130, 160], hills: 4, hill: [28, 8], crags: 2, woods: 3 }, 'Ice. Everything you start keeps going.'],
      ['coldcoffee', 'Cold Coffee Pass', 'blizzard', 'blackbear', { drag: 1, crags: 6, woods: 4, v: [6, 7] }, 'After dark, in a blizzard. Whose idea was this?']
    ]],
    ['fire', 'Fire Mountain', [
      ['cinderhills', 'Cinder Hills', 'cinder', 'ophir', { drag: 1.9, life: [11, 17], hills: 8, hill: [26, 11], tanks: 3, woods: 2, trees: 9 }, 'Black sand, and cones to roll between.'],
      ['devilsgarden', 'Devils Garden', 'lavanight', 'engineer', { tanks: 8, crags: 5, woods: 1, trees: 8 }, 'Lava for a river, and fuel drums all over. What could happen?'],
      ['craterrim', 'Crater Rim', 'eruption', 'poughkeepsie', { tanks: 6, crags: 6, woods: 2, trees: 8 }, 'The volcano’s going off. So are you.']
    ]],
    ['long', 'The Long Haul', [
      ['glamis', 'Glamis Dunes', 'dunes', 'ophir', { drag: 1.9, life: [11, 17], hills: 10, hill: [28, 10], woods: 0, crags: 0, nests: 10, tanks: 3 }, 'Nothing but dunes, and what’s parked between them.'],
      ['echogullet', 'Echo Gullet', 'badlands', 'poughkeepsie', { crags: 9, river: [30, 38], bend: [65, 80], woods: 3 }, 'Down the narrows, where nothing runs straight.'],
      ['grumbler', 'Old Grumbler Pass', 'snowfall', 'blackbear', { hills: 9, crags: 5, tanks: 3 }, 'Over the top in falling snow.'],
      ['lanternoil', 'Lantern Oil Trail', 'night', 'imogene', { tanks: 4, crags: 3, woods: 5 }, 'Through the woods by lantern light.']
    ]],
    ['canyon', 'Canyon Country', [
      ['elephanthill', 'Elephant Hill', 'mesa', 'poughkeepsie', { hills: 8, hill: [23, 14], crags: 5, woods: 2, trees: 9, river: [20, 28] }, 'Steps, fins and a squeeze or two.'],
      ['longcanyon', 'Long Canyon', 'badlands', 'ophir', { crags: 4, river: [30, 40], bend: [120, 150], tanks: 3 }, 'A long sweeping drop to the river.'],
      ['fins', 'Fins and Things', 'slickrock', 'blackbear', { drag: 1.2, hills: 11, hill: [18, 12], crags: 3, woods: 2, trees: 10 }, 'Sandstone fins, one after another.'],
      ['poisonspider', 'Poison Spider Mesa', 'dusk', 'engineer', { crags: 4, tanks: 5, woods: 2, trees: 8, river: [26, 34] }, 'Out on the mesa at sundown.']
    ]],
    ['snowline', 'Snow Line', [
      ['slateriver', 'Slate River', 'aspens', 'imogene', { woods: 9, trees: 17, river: [28, 36], crags: 1 }, 'Aspens all the way, and a bright cold river.'],
      ['redcone', 'Red Cone', 'powder', 'engineer', { drag: 1.2, life: [16, 24], hills: 5, hill: [30, 12], tanks: 4, woods: 2 }, 'Above the trees, deep in it.'],
      ['hagerman', 'Hagerman Pass', 'blizzard', 'imogene', { drag: 1.1, life: [15, 22], crags: 4, woods: 6 }, 'A blizzard over the top. Watch for the trees.']
    ]],
    ['granite', 'Granite and Sand', [
      ['medano', 'Medano Creek', 'creek', 'engineer', { drag: 1.8, life: [11, 17], crags: 0, woods: 4, trees: 12, river: [32, 40] }, 'Half beach, half river, under the dunes.'],
      ['rubicon', 'Rubicon Springs', 'granite', 'blackbear', { crags: 9, drag: 1.3, woods: 6, trees: 14 }, 'Granite boulders that don’t move for anyone.'],
      ['dusy', 'Dusy Ershim', 'night', 'poughkeepsie', { crags: 7, woods: 5, trees: 14, river: [30, 38] }, 'The Sierra at night. A long way from anywhere.']
    ]]
  ];

  // The number each one is made from. Made by tests/packs.js
  var NUMBERS = {
    mustache: 13003, mirrorlake: 14002, coldcoffee: 15005,
    cinderhills: 16010, devilsgarden: 17001, craterrim: 18005, glamis: 19002, echogullet: 20001,
    grumbler: 21001, lanternoil: 22001, elephanthill: 23002, longcanyon: 24001, fins: 25002,
    poisonspider: 26002, slateriver: 27001, redcone: 28006, hagerman: 29006, medano: 30001,
    rubicon: 31001, dusy: 32001
  };

  // id: tests try numbers under other ids, because sim.js keeps the ground it has built for each
  function add(m, n, id) {
    id = id || m[0];
    var k = Object.assign({}, DAILY.KIN[m[3]], m[4], { look: m[2] }), map = DAILY.make(n, m[3], k);
    map.name = m[1]; map.about = m[5];
    window.ROCKFALL_LAND[id] = window.ROCKFALL_LAND[m[3]];
    return (SIM.MAPS[id] = map);
  }
  var out = [{ id: 'sanjuans', name: 'The San Juans', maps: SIM.ORDER.slice() }], recipes = [];
  PACKS.forEach(function (p) {
    out.push({ id: p[0], name: p[1], maps: p[2].map(function (m) {
      if (typeof m === 'string') { window.ROCKFALL_LAND[m] = window.ROCKFALL_LAND[HAND[m].base]; SIM.MAPS[m] = HAND[m]; return m; }
      recipes.push(m); add(m, NUMBERS[m[0]] || 1); return m[0];
    }) });
  });
  out.recipes = recipes; out.hand = Object.keys(HAND); out.numbers = NUMBERS; out.add = add;
  return out;
})();
