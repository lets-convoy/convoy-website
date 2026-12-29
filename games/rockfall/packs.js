// Map packs: one for each of No Way Back's circuits, with a mountain for each stage. Each mountain is a shape made from a
// number, or laid out by hand. The five passes, made in sim.js, are the first pack. Scores and saved bests go by a mountain's
// id, so don't change what goes into one that's live, or give it a new id when you do.
//   ROCKFALL_PACKS    [{ id, name, maps: [ids] }], the passes first. It adds every mountain to ROCKFALL.MAPS
window.ROCKFALL_PACKS = (function () {
  'use strict';
  var SIM = window.ROCKFALL;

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

  // The rest are made from a shape in sim.js: [name, look, shape, number, about, anything it changes]
  var SHAPED = {
    nosebleednotch: ['Nosebleed Notch', 'summit', 'narrows', 8, 'Rock walls squeeze everyone into one jam.'],
    surveyorsregret: ['Surveyor’s Regret', 'summitcloud', 'fork', 1, 'A rock spine up in the cloud. Which side first?'],
    hotbrake: ['Hot Brake Grade', 'talusnight', 'traverse', 2, 'Nose to tail across the hill, after dark.'],
    soggycrossing: ['Soggy Boot Crossing', 'aspenfog', 'fork', 4, 'Split by rock, and foggy on both sides.'],
    quickbottomwash: ['Quickbottom Wash', 'creek', 'field', 8, 'Fuel drums all over the wash. One good hit goes a long way.'],
    blackcanyonrim: ['Black Canyon', 'storm', 'narrows', 11, 'The canyon pinches to a slot, and they’re all in it.'],
    pancakeridges: ['Pancake Ridges', 'slickrock', 'ledges', 11, 'Flat shelves and sharp drops.'],
    potatosaladhill: ['Potato Salad Hill', 'redrock', 'field', 2, 'Somebody parked next to the fuel. Lots of somebodies.'],
    scorpionsporch: ['Scorpion’s Porch', 'dusk', 'ledges', 2, 'Fly off the porch at sundown.'],
    mustache2: ['Frozen Mustache Hill', 'powder', 'traverse', 101, 'Strung out across the powder.'],
    mirrorlake2: ['Mirror Lake', 'frozen', 'field', 121, 'Ice. Everything you start keeps going.', { drag: 0.9, life: [18, 26] }],
    coldcoffee2: ['Cold Coffee Pass', 'blizzard', 'narrows', 141, 'One slot through the rock, in a blizzard.'],
    cinder2: ['Cinder Hills', 'cinder', 'traverse', 161, 'Black sand, and lines of them across it.'],
    devils2: ['Devils Garden', 'lavanight', 'field', 182, 'Lava for a river, and fuel drums all over. What could happen?'],
    crater2: ['Crater Rim', 'eruption', 'fork', 201, 'The rim splits the hill, and the volcano’s going off.'],
    glamis2: ['Glamis Dunes', 'dunes', 'traverse', 221, 'Convoys crossing the dunes.', { drag: 1.7 }],
    gullet2: ['Echo Gullet', 'badlands', 'narrows', 242, 'Down the gullet, where everyone’s stuck.'],
    grumbler2: ['Old Grumbler Pass', 'snowfall', 'ledges', 262, 'Steps down through falling snow.'],
    lantern2: ['Lantern Oil Trail', 'night', 'fork', 283, 'Lanterns on both sides of the rocks.'],
    elephant2: ['Elephant Hill', 'mesa', 'ledges', 304, 'Big steps, and a long way down each.'],
    longcanyon2: ['Long Canyon', 'badlands', 'narrows', 323, 'A long drop to a tight spot.'],
    fins2: ['Fins and Things', 'slickrock', 'fork', 341, 'One long sandstone fin, with traffic either side.'],
    spider2: ['Poison Spider Mesa', 'dusk', 'field', 362, 'Out on the mesa with far too much fuel.'],
    slate2: ['Slate River', 'aspens', 'traverse', 382, 'Lines of them across the river, over and over.'],
    redcone2: ['Red Cone', 'powder', 'ledges', 401, 'Benches of deep snow above the trees.'],
    hagerman2: ['Hagerman Pass', 'blizzard', 'narrows', 421, 'A blizzard, and one way through.'],
    medano2: ['Medano Creek', 'creek', 'field', 442, 'Half beach, half river, all parked up.', { drag: 1.7 }],
    rubicon2: ['Rubicon Springs', 'granite', 'fork', 463, 'A granite spine that doesn’t move for anyone.'],
    dusy2: ['Dusy Ershim', 'night', 'traverse', 482, 'Night convoys, a long way from anywhere.'],
    sundaydrive: ['Sunday Drive', 'meadow', 'traverse', 501, 'Green hills, and everybody out for a drive at once.'],
    leftfork: ['Left at the Fork', 'aspens', 'fork', 521, 'Left or right? They’re on both.'],
    shortcut: ['The Short Cut', 'forestfog', 'ledges', 542, 'All downhill from here.'],
    canary: ['Quiet Canary Gulch', 'redrock', 'narrows', 564, 'The old mine gate only fits one. There’s a queue.'],
    argument: ['Argument Junction', 'aspens', 'fork', 587, 'They couldn’t agree which way to go, so they went both.'],
    mydust: ['Eat My Dust', 'badlands', 'traverse', 601, 'Everyone’s tailgating across the sand.', { drag: 1.7 }],
    secondgear: ['Second Gear Snowfield', 'powder', 'traverse', 621, 'Stuck in line on the one packed track.'],
    dontstop: ['Don’t Stop Lake', 'frozen', 'field', 642, 'They all stopped. On the ice.', { drag: 0.9, life: [18, 26] }],
    breakup: ['Breakup Season', 'snow', 'fork', 661, 'Slick snow, split by rock. Don’t dawdle.', { drag: 1.1 }],
    headsup: ['Heads Up Hollow', 'alpine', 'ledges', 681, 'Loose rock on every step. Heads up.', {}, true],
    loosechange: ['Loose Change Canyon', 'redrock', 'narrows', 707, 'Loose rock on top, a slot at the bottom.', {}, true],
    gravity: ['Gravity Always Wins', 'storm', 'field', 727, 'Rocks, drums and a storm. Place your bets.', {}, true],
    heavylid: ['Heavy Lid', 'snow', 'traverse', 741, 'The whole slope is waiting on one shove.', {}, true],
    shovel: ['Bring a Shovel', 'powder', 'ledges', 761, 'Deep snow, big drops and plenty to bury them with.', {}, true],
    seeyou: ['See You in Spring', 'blizzard', 'narrows', 785, 'Lined up under the snow and can’t see a thing.', {}, true]
  };
  // Loose Ground and Deep Trouble are about hills that won't stay up, so they get more stacks of rock out on the sides
  var LOOSE = [[-48, 300, 3], [48, 200, 3], [-48, 60, 3], [48, -60, 3]];
  Object.keys(SHAPED).forEach(function (id) { var q = SHAPED[id]; HAND[id] = SIM.shape(q[2], q[3], q[5]); if (q[6]) HAND[id].nests = HAND[id].nests.concat(LOOSE); Object.assign(HAND[id], { name: q[0], look: q[1], about: q[4], base: 'ophir' }); });

  var PACKS = [
    ['homeroads', 'Home Roads', ['cottonwoodcreek', 'grandpas', 'wetsockfork']],
    ['highcountry', 'High Country', ['nosebleednotch', 'surveyorsregret', 'hotbrake']],
    ['highwater', 'High Water', ['soggycrossing', 'quickbottomwash', 'blackcanyonrim']],
    ['bigair', 'Big Air', ['pancakeridges', 'potatosaladhill', 'scorpionsporch']],
    ['deepwinter', 'Deep Winter', ['mustache2', 'mirrorlake2', 'coldcoffee2']],
    ['firemountain', 'Fire Mountain', ['cinder2', 'devils2', 'crater2']],
    ['longhaul', 'The Long Haul', ['glamis2', 'gullet2', 'grumbler2', 'lantern2']],
    ['canyoncountry', 'Canyon Country', ['elephant2', 'longcanyon2', 'fins2', 'spider2']],
    ['snowline2', 'Snow Line', ['slate2', 'redcone2', 'hagerman2']],
    ['granitesand', 'Granite and Sand', ['medano2', 'rubicon2', 'dusy2']],
    ['scenicroute', 'The Scenic Route', ['sundaydrive', 'leftfork', 'shortcut']],
    // New packs go on the end: the visit counts number mountains by their place in this list
    ['olddiggings', 'The Old Diggings', ['canary', 'argument', 'mydust']],
    ['thinice', 'Thin Ice', ['secondgear', 'dontstop', 'breakup']],
    ['looseground', 'Loose Ground', ['headsup', 'loosechange', 'gravity']],
    ['deeptrouble', 'Deep Trouble', ['heavylid', 'shovel', 'seeyou']]
  ];
  var out = [{ id: 'passes', name: 'The San Juans', maps: SIM.ORDER.slice() }];
  PACKS.forEach(function (p) {
    p[2].forEach(function (m) { window.ROCKFALL_LAND[m] = window.ROCKFALL_LAND[HAND[m].base]; SIM.MAPS[m] = HAND[m]; });
    out.push({ id: p[0], name: p[1], maps: p[2] });
  });
  return out;
})();
