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

  // Each of the others: [id, name, look, the pass its pieces start from, what's changed, about]. What can change is in daily.js's KIN
  var PACKS = [
    ['homeroads', 'Home Roads', ['cottonwoodcreek', 'grandpas', 'wetsockfork']],
    ['high', 'High Country', [
      ['nosebleed', 'Nosebleed Notch', 'summit', 'engineer', { hills: 8, hill: [23, 13], crags: 5, tanks: 2, woods: 1, trees: 6 }, 'Bare summits, sharp ones.'],
      ['regret', 'Surveyor’s Regret', 'summitcloud', 'engineer', { crags: 4, tanks: 4, woods: 2, trees: 8, river: [24, 32] }, 'The cloud comes and goes. The crags stay put.'],
      ['brakegrade', 'Hot Brake Grade', 'talusnight', 'ophir', { drag: 1.2, life: [16, 24], nests: 12, v: [6, 7], woods: 2, trees: 8 }, 'Loose rock everywhere, after dark.']
    ]],
    ['water', 'High Water', [
      ['soggyboot', 'Soggy Boot Crossing', 'aspenfog', 'imogene', { river: [36, 44], bend: [75, 90], woods: 6, trees: 18, crags: 1 }, 'The river swings wide, and your line goes with it.'],
      ['quickbottom', 'Quickbottom Wash', 'creek', 'ophir', { drag: 1.8, life: [11, 17], river: [34, 42], bend: [95, 115], tanks: 3 }, 'Deep sand and a big wandering wash.'],
      ['blackcanyon', 'Black Canyon', 'storm', 'poughkeepsie', { river: [26, 34], crags: 9, hills: 9, hill: [24, 14], woods: 2 }, 'Dark walls under a darker sky.']
    ]],
    ['air', 'Big Air', [
      ['pancake', 'Pancake Ridges', 'slickrock', 'poughkeepsie', { hills: 10, hill: [20, 12], crags: 2, river: [18, 26], bend: [110, 130], woods: 2 }, 'Ridge after ridge. Some of it you’ll fly.'],
      ['potatosalad', 'Potato Salad Hill', 'redrock', 'blackbear', { hills: 9, hill: [19, 14], crags: 3, tanks: 4, woods: 2 }, 'Short, steep and famous.'],
      ['scorpion', 'Scorpion’s Porch', 'dusk', 'poughkeepsie', { hills: 8, hill: [22, 14], tanks: 3, v: [7, 8] }, 'Sundown on the rim, and they’re in a hurry.']
    ]],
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
    nosebleed: 4001, regret: 5004,
    brakegrade: 6005, soggyboot: 7002, quickbottom: 8001, blackcanyon: 9001, pancake: 10001,
    potatosalad: 11001, scorpion: 12001, mustache: 13003, mirrorlake: 14002, coldcoffee: 15005,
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
