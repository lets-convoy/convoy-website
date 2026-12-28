// The stages, and at the end the circuits that put them in order. `node games/no-way-back/tests/drive.js` drives them all, and says if one can't be driven or is too easy.
//   road: pieces of [metres, degrees it bends (right is +), metres it climbs, { on, half, bridge, flow, gap, lip, wide, drop, wall }]. See road.js.
//     on: mud, sand, snow, powder, ice, scree, water, river or gravel, for that piece only. wide: half the road's width. drop: 1 a drop on the right, -1 on the left, 2 both, 0 none
  //     half: 1 or -1 puts the `on` ground on the right or left half only. bridge: a wooden one, over a gorge. wall: 1 canyon walls, 2 a snow shed, 0 none
  //   arches: [metres]: where a rock arch stands over the road
//   things: [metres from the start line, what, where: -1 is the left edge and 1 the right]. See THINGS in sim.js.
//     Side-by-sides ('utv') drive back and forth across the road, so where they start doesn't matter
//   falls: [metres from the start line, side]: where half the road drops away in front of whoever is nearest, each time. The other half always holds
//   calm: how much of their usual nerve the other racers have in the bends here
//   haul: how hard hills pull. 0 is gentle, and 1.9 makes a steep climb a fight and the way down a handful. JUMP(gap) is a ramp, a gap and a landing
//   `more` makes a stage whose rocks, logs, elk and falls are laid out for it, clear of bends, crests, rivers and jumps:
//     fallen: how many falls. litter: what lies on the road. elk: how many. sharp: see road.js. bare: places in metres to keep clear
//   traps: [metres, 'ice', 'tower' or 'slide', side]: ice that cracks under the first truck over that half, a mine tower that falls across it, or rocks (snow, on a snowy look) that come down
//     the hill onto it. A slide needs a road at least 6 wide, and a hill: no drop on its own side. See TRAPS in sim.js
//   forks: [metres, length, where the island's middle is, half its width, short side]: an island parts the road. The road there must be extra wide
//   track: true for a line of packed snow or sand down the road, quicker than the loose stuff beside it. dusty: true if you can't see behind another truck
//   flags: true to mark which side holds where a fall is hidden by a crest
//   crumble: metres a second the road breaks up at, behind everyone. A stage without falls isn't ready to race yet, so it's left out
//   after: road pieces past the finish, instead of plain road
//   keen: 1 where drivers boost out of bends and up hills too, for trails with few straights
window.HOT_STAGES = (function () {
  'use strict';
  var S = window.CONVOY_ROAD.S, B = window.CONVOY_ROAD.B, JUMP = window.CONVOY_ROAD.JUMP;
  // Snow poles just off the outside of every bend that is on snow or ice, to show which way it goes
  function posts(stage) {
    var from = 0;
    stage.road.forEach(function (p) {
      var on = p[3] && p[3].on || stage.on;
      if (p[1] && (on === 'snow' || on === 'ice')) [0.25, 0.5, 0.75].forEach(function (f) { stage.things.push([Math.round(from + p[0] * f), 'post', p[1] > 0 ? -1.12 : 1.12]); });
      from += p[0];
    });
    return stage;
  }

  var stages = [
  {
    id: 'cottonwood', name: 'Cottonwood Creek', about: 'Wide, green and forgiving. Mostly.', look: 'hills', crumble: 21,
    falls: [[525, 1], [1030, -1], [1560, 1], [2060, -1]],
    road: [
      [170, 0, 2, { wide: 6 }], [110, 40, 4], [90, 0, 3], [120, -55, -3], [110, 0, -4], [90, 45, 0], [70, 0, 1], [30, 0, 0, { on: 'water' }], [100, 0, 6], [120, -70, 6], [80, 0, 3],
      [110, 80, 0], [140, 0, -5], [90, -40, -6], [90, 50, -4], [120, 0, 2], [130, -100, 4], [100, 0, 4], [100, 60, -2], [150, 0, -3], [90, -35, 0], [200, 0, 0]
    ],
    things: [[125, 'hay', -0.9], [250, 'hay', 0.9], [258, 'hay', 0.9], [420, 'hay', -0.9], [610, 'elk', 0], [905, 'rock', 0.7], [1150, 'hay', 0.8], [1275, 'hay', -0.9], [1420, 'rock', -0.6], [1700, 'elk', 0.2], [1900, 'hay', -0.8], [1908, 'hay', -0.8], [2040, 'hay', 0.9], [2290, 'hay', 0.9], [1215, 'utv', 0], [1240, 'utv', 0], [1265, 'utv', 0], [1290, 'utv', 0]]
  },
  {
    id: 'elephant', name: 'Grandpa’s Staircase', about: 'Red rock, hairpins, and a long look down.', look: 'mesa', crumble: 15.5, calm: 0.92,
    falls: [[215, 1], [650, 1], [1440, -1], [1975, 1], [2360, -1]],
    road: [
      S(130,5,{wide:5}), B(70,45,4), S(60,2), B(32,-85,2), S(70,5), B(22,110,6,{drop:-1}), S(110,3,{drop:0}),
      B(20,-138,7,{drop:1}), S(75,4,{drop:0}), B(20,138,7,{drop:-1}), S(120,4,{drop:0,on:'rock'}), B(45,-60,0), B(45,50,-2), S(80,-4),
      B(28,-125,-6,{drop:1}), S(130,-6,{drop:0}), B(100,55,-5), S(90,-3), B(24,95,-4,{drop:-1}), S(60,0,{drop:0}), B(24,-100,-3,{drop:1}), S(110,2,{drop:0,wide:4.5}),
      B(65,45,3), B(40,-50,3), B(30,60,2), S(100,6,{wide:5}), B(55,-115,-2,{drop:1}), S(70,0,{drop:0}), B(20,130,-6,{drop:-1}), S(130,-5,{drop:0}), B(80,-40,0), S(120,0)
    ],
    things: [
      [170, 'rock', 0.6], [360, 'rock', -0.6], [480, 'rock', 0.65], [815, 'rock', 0.6], [865, 'rock', -0.65],
      [1030, 'rock', 0.6], [1190, 'rock', -0.6], [1265, 'rock', 0.6], [1355, 'rock', -0.65], [1720, 'rock', -0.6],
      [1800, 'rock', 0.65], [2150, 'rock', 0.65], [2220, 'rock', -0.6], [2445, 'rock', -0.6],
      [540, 'cone', -.9], [690, 'cone', -.9], [1500, 'hay', .9], [2250, 'hay', -.9]
    ]
  },
  {
    id: 'rubicon', name: 'Wet Sock Fork', about: 'Cold fords, deep mud, and elk somewhere in the fog.', look: 'forestfog', crumble: 15.5,
    falls: [[480, 1], [1048, -1], [1560, 1], [2130, -1], [2780, 1]],
    road: [
      S(150,6.4,{wide:5}), B(60,60,6.4), S(70,-8), S(16,0,{on:'water'}), S(70,11.2), B(32,-95,8), S(100,4.8), B(44,70,0), B(44,-55,-4.8), S(80,-9.6),
      S(100,0,{on:'mud',half:1}), B(30,105,8), S(90,9.6), S(72,0,{bridge:true}), S(50,3.2), B(90,-55,8), S(110,-14.4), S(26,-1.6,{on:'water'}), S(60,11.2), B(26,-120,12.8), S(90,6.4),
      B(60,55,0), S(90,-1.6,{on:'mud',half:-1}), S(30,0), B(32,80,-4.8), S(80,-12.8), B(28,95,-9.6), S(70,-6.4), B(70,-85,-3.2), S(50,-3.2), S(80,0,{bridge:true}), S(60,4.8),
      B(50,-50,4.8), S(90,-11.2), S(30,0,{on:'water'}), S(60,9.6), B(26,-115,3.2), S(110,-4.8), B(90,60,0), S(130,0)
    ],
    things: [[120, 'log', 0.6], [262, 'rock', -0.6], [540, 'log', 0.6], [592, 'log', -0.6], [730, 'log', 0.6], [1000, 'log', -0.6], [1200, 'elk', 0], [1335, 'log', 0.6], [1442, 'rock', -0.6], [1650, 'log', 0.6], [1915, 'rock', -0.6], [2060, 'log', 0.6], [2205, 'elk', 0.1], [2400, 'log', -0.6], [2530, 'log', 0.6], [2640, 'rock', -0.6], [2890, 'log', -0.6], [2990, 'log', 0.6], [1900, 'hay', -0.9], [2700, 'hay', 0.9]]
  },
  {
    id: 'glamis', name: 'Glamis Dunes', about: 'What goes up will land eventually.', look: 'dunes', on: 'sand', sharp: 2, crumble: 16.5,
    falls: [[652, 1], [930, -1], [1768, 1], [2336, -1], [2570, 1]],
    road: [
      S(110,0,{wide:6.5}), B(120,40,0), S(60,10.4), S(70,-12), B(85,-75,0), S(70,12.8), S(60,-10.4), S(50,0), B(65,80,8), S(60,9.6), S(130,3.2,{drop:2,wide:6}), B(120,35,-3.2), S(70,-14.4,{drop:0,wide:6.5}),
      B(36,-85,0), S(103,9), S(50,-8), S(55,9), S(50,-8), S(55,9), S(60,-11.2), S(60,0), B(30,100,4.8), S(114,-3.2), B(100,-80,6.4), S(60,11.2), S(80,-14.4), S(50,0), B(30,-100,0), S(125,14.4), B(80,50,3.2),
      S(140,0,{drop:2,wide:6}), B(110,-45,-4.8), S(80,-17.6,{drop:0,wide:6.5}), B(60,-80,0), S(55,9), S(65,-10.6), S(120,0)
    ],
    things: [[160, 'rock', -0.6], [420, 'rock', 0.6], [725, 'rock', -0.6], [1040, 'rock', 0.6], [1210, 'rock', -0.6], [1358, 'rock', 0.6], [1463, 'rock', -0.6], [1700, 'rock', 0.6], [2005, 'rock', -0.6], [2195, 'rock', 0.6], [2275, 'rock', -0.6], [2460, 'rock', 0.6], [2700, 'rock', -0.6], [2885, 'rock', 0.6], [3120, 'rock', -0.6], [90, 'cone', 0.9], [95, 'cone', -0.9]]
  },
  {
    id: 'longcanyon', name: 'Echo Gullet', about: 'Down into the narrows, through the river, and out along the rim.', look: 'badlands', crumble: 15.5, calm: 0.95,
    falls: [[270, 1], [640, -1], [1080, 1], [1660, -1], [2176, 1], [2440, 1], [2848, -1]], arches: [85, 712, 1172, 2712],
    road: [
      S(150,4.1,{wide:5.5}), B(80,50,-4.1), S(90,-12.2), B(45,-70,-8.1,{wide:4.8}), S(60,-6.8,{wall:1}), B(34,60,-2.7), B(34,-65,-1.4), S(131,-2.7), B(38,80,0), S(70,0), S(26,0,{on:'water'}), S(40,1.4), B(36,-85,0), B(60,50,0), S(100,1.4),
      S(60,1.4,{wall:0,wide:6}), S(110,0,{on:'sand',half:1}), B(70,-60,1.4), S(110,0,{on:'sand',half:-1}), S(40,4.1,{wide:5}), B(26,115,13.5), S(80,10.8,{drop:-1}), B(24,-130,13.5,{drop:1}), S(80,9.5,{drop:0}), B(30,95,8.1),
      S(130,4.1,{drop:2}), B(90,-40,0), S(90,0,{drop:0,bridge:true}), S(70,0), B(32,-75,0), S(140,5.4,{drop:1}), B(60,60,-4.1,{drop:0}), S(60,-8.1), S(110,-6.8,{wall:1,wide:4.8}), B(48,-60,-4.1), S(80,-2.7), S(40,0,{wall:0,wide:5.5}), S(120,0)
    ],
    things: [[120, 'rock', 0.6], [205, 'rock', -0.6], [375, 'hay', 0.9], [500, 'rock', 0.6], [570, 'rock', -0.6], [735, 'rock', 0.6], [800, 'rock', -0.6], [945, 'rock', 0.6], [1010, 'rock', -0.6], [1180, 'rock', 0.6], [1360, 'rock', 0.6], [1540, 'rock', -0.6], [1822, 'rock', -0.6], [1985, 'rock', 0.6], [2110, 'rock', -0.6], [2285, 'rock', 0.6], [2352, 'rock', -0.6], [2545, 'rock', 0.6], [2690, 'rock', 0.6], [2790, 'rock', -0.6], [3000, 'rock', 0.6]]
  },
  {
    id: 'blackbear', name: 'Old Grumbler Pass', about: 'Over the top in the snow. The posts show where the road was last seen.', look: 'snow', on: 'snow', crumble: 15.5,
    falls: [[240, 1], [592, -1], [1100, 1], [1520, 1], [1960, -1], [2264, -1], [2888, 1]],
    road: [
      S(140,11.2,{wide:5}), B(60,50,7.5), S(110,15), B(35,-90,8.8), S(90,12.5,{drop:1}), B(26,120,11.2,{drop:-1}), S(110,15,{drop:0}), B(26,-130,11.2,{drop:1}), S(50,3.8,{drop:0}), S(96,2.5,{on:'gravel',wall:2,drop:1}), S(40,0,{wall:0}), B(55,55,5,{drop:0}), S(70,0,{on:'ice'}),
      S(80,11.2), B(26,120,8.8,{drop:-1}), S(100,8.8,{drop:0}), B(100,-60,2.5), S(120,1.2,{drop:2}), S(60,0,{on:'ice',drop:0}), B(48,-50,-2.5), S(100,-11.2), S(72,-1.2,{bridge:true}), S(50,-2.5), B(70,55,-5), S(104,-8.8,{on:'gravel',wall:2,drop:-1}), S(40,-3.8,{wall:0}),
      B(30,95,-8.8,{drop:-1}), S(120,-17.5,{drop:0}), B(28,-115,-10,{drop:1}), S(90,-12.5,{drop:0}), B(55,65,-7.5), S(60,-7.5), S(80,-7.5,{on:'ice'}), S(50,-5), B(28,110,-8.8,{drop:-1}), S(110,-13.8,{drop:0}), B(80,-60,-6.2), S(140,-7.5)
    ],
    things: [[110, 'rock', 0.6], [180, 'rock', -0.6], [362, 'rock', -0.6], [440, 'rock', -0.6], [645, 'rock', 0.6], [768, 'rock', -0.6], [968, 'rock', 0.6], [1290, 'rock', -0.6], [1420, 'elk', 0], [1675, 'rock', 0.6], [1770, 'rock', -0.6], [2150, 'rock', 0.6], [2325, 'rock', 0.6], [2460, 'rock', -0.6], [2555, 'rock', 0.6], [2622, 'elk', 0], [2760, 'rock', -0.6], [2945, 'rock', 0.6], [3030, 'rock', -0.6], [3140, 'rock', 0.6]]
  },
  {
    id: 'dusy', name: 'Lantern Oil Trail', about: 'All of it again, as far as your headlights go.', look: 'night', sharp: 2, crumble: 14.5,
    falls: [[568, 1], [904, -1], [1184, 1], [1632, -1], [1856, 1], [2480, 1], [2920, -1], [3112, 1]], arches: [2352, 2636],
    road: [
      S(140,4.1,{wide:5}), B(60,60,5.4), B(34,-95,6.8), S(80,9.5,{on:'rock'}), B(26,115,10.8,{drop:-1}), S(80,5.4,{drop:0}), S(24,-2.7,{on:'water'}), S(60,6.8), B(48,-60,4.1), S(90,0,{on:'mud',half:1}), S(30,1.4), B(34,-105,8.1), S(80,9.5), S(64,0,{bridge:true}), S(50,2.7),
      B(28,120,10.8,{drop:-1}), S(70,4.1,{drop:0}), B(70,-55,2.7,{on:'snow'}), S(70,4.1,{on:'snow'}), B(45,-70,2.7,{on:'snow'}), S(50,0,{on:'ice'}), B(50,70,-5.4,{on:'snow'}), S(80,-4.1), B(28,105,-9.5,{drop:-1}), S(80,-13.5,{drop:0}), B(100,-60,-4.1),
      S(55,7.6,{on:'sand'}), S(60,-8.9,{on:'sand'}), S(55,7.6,{on:'sand'}), S(70,-9.7,{on:'sand'}), B(80,-60,0), S(70,-4.1,{wall:1,wide:4.8}), B(48,70,0), S(80,0), B(46,-70,-1.4), S(60,0), S(60,0,{wall:0,wide:5}), S(28,0,{on:'water'}), S(60,8.1),
      B(28,105,8.1), S(120,2.7,{drop:2}), B(60,-60,-2.7,{drop:0}), S(80,-9.5), B(28,-100,-5.4,{drop:1}), S(90,-4.1,{drop:0}), B(75,70,0), S(120,0)
    ],
    things: [[100, 'rock', 0.6], [156, 'log', -0.6], [345, 'rock', 0.6], [480, 'log', 0.6], [640, 'elk', 0], [955, 'log', 0.6], [1052, 'rock', -0.6], [1260, 'rock', 0.6], [1350, 'log', -0.6], [1540, 'rock', 0.6], [1785, 'rock', -0.6], [1918, 'rock', -0.6], [2260, 'log', 0.6], [2340, 'rock', -0.6], [2420, 'rock', 0.6], [2570, 'rock', -0.6], [2645, 'log', 0.6], [2800, 'log', -0.6], [2985, 'rock', 0.6], [3050, 'elk', 0], [3300, 'log', -0.6], [3400, 'rock', 0.6], [3500, 'rock', -0.6]]
  }
  ];

  // The newer circuits are proper mountains: `haul` makes hills pull. Their rocks and falls are laid out by `strew`.
  function R(len, half, flow, climb) { return S(len, climb || 0, { on: 'river', half: half, flow: flow }); } // a river, deep on one half, that pushes you sideways
  function make(id, name, about, look, o, road) { var st = { id: id, name: name, about: about, look: look, things: [], falls: [], haul: 1.9, sharp: 4, road: road }; Object.keys(o).forEach(function (k) { st[k] = o[k]; }); return strew(st); }
  function more(id, name, about, look, o, road) { stages.push(make(id, name, about, look, o, road)); }

  // ---------- High Country: up over the tundra, along the shelf, and straight down the other side ----------
  more('imogene', 'Nosebleed Notch', 'Straight up. Get a run at it.', 'alpine', { calm: 0.91, bare: [1938], crumble: 14, litter: ['rock', 'rock', 'log'], fallen: 5, elk: 1 }, [
    S(140,10,{wide:5.5}), B(70,55,8), S(90,24), B(30,-95,10,{drop:1}), S(120,38,{drop:0}), S(40,2), B(26,125,12,{drop:-1}), S(110,34,{drop:0,on:'scree'}), B(28,-120,12,{drop:1}), S(100,31,{on:'scree'}), B(60,40,6,{drop:0}),
    S(90,30), S(60,2,{drop:2}), B(90,-50,-4), S(110,-34,{drop:0}), B(30,100,-10,{drop:-1}), S(120,-36,{on:'scree',drop:0}), B(26,-125,-12,{drop:1}), S(110,-30,{drop:0}), S(24,0,{on:'water'}), S(70,20), B(40,80,4), S(130,-32), B(55,-70,-8,{drop:1}), S(110,-22,{drop:0}), B(90,50,-4), S(130,0)
  ]);
  more('engineer', 'Surveyor’s Regret', 'The road along the top. Some of it is missing, and some is in cloud.', 'summitcloud', { calm: 0.89, bare: [867], crumble: 15.5, litter: ['rock'], fallen: 5 }, [
    S(130,20,{wide:5.5}), B(50,-70,10,{drop:1}), S(100,24,{drop:0,on:'scree'}), B(45,75,8), S(90,4,{drop:2,wide:6}), ...JUMP(14, 0.2, 3), S(110,-6,{drop:0}), B(100,-45,-3), S(70,-18), S(80,24), B(80,60,4), S(100,6), B(46,-90,-6,{drop:1}),
    S(90,-28,{on:'scree',drop:0}), S(100,30), B(60,60,4,{drop:2}), S(70,2), ...JUMP(16, 0.22, 3), S(120,-10,{drop:0}), S(60,-2), B(90,-70,-6), S(110,-34), B(30,105,-9,{drop:-1}), S(120,-34,{on:'scree',drop:0}), B(50,-60,-6), S(140,-6)
  ]);
  more('ophir', 'Hot Brake Grade', 'All the way down on loose rock, after dark. The brakes will have opinions.', 'talusnight', { on: 'scree', calm: 0.88, bare: [1110, 1860], crumble: 14.5, litter: ['rock'], fallen: 5 }, [
    S(120,14,{wide:5.5}), B(60,50,4), S(80,-22), B(32,-110,-10,{drop:1}), S(120,-40,{drop:0}), B(34,130,-12,{drop:-1}), S(100,-32,{drop:0}), B(26,-135,-12,{drop:1}), S(120,-40,{drop:0}), B(50,70,-6), S(90,18,{on:'gravel'}), S(60,-16), S(50,-6),
    B(36,-90,-10,{drop:1}), S(130,-44,{drop:0}), B(28,120,-12,{drop:-1}), S(110,-36,{drop:0}), B(28,-125,-12,{drop:1}), S(70,-10,{drop:0}), ...JUMP(12, 0.18, 4), S(60,-16), B(60,80,-8), S(130,-38), B(70,-60,-8), S(80,-10,{on:'gravel'}), B(90,40,-2,{on:'gravel'}), S(120,0,{on:'gravel'})
  ]);

  // ---------- High Water: rivers that take you with them ----------
  more('slate', 'Soggy Boot Crossing', 'Five crossings in the morning fog. Keep to the pale water.', 'aspenfog', { calm: 0.9, bare: [1987], crumble: 14, litter: ['log', 'rock'], fallen: 4, elk: 1 }, [
    S(140,4,{wide:6}), B(80,50,-4), S(60,-10), R(46,1,2), S(60,12), B(40,-80,6), S(100,8), B(60,60,-6), S(80,-16), R(44,-1,-2.4), S(70,14), B(35,90,8,{drop:-1}), S(90,16,{drop:0}), B(35,-95,-4,{drop:1}), S(90,-24,{drop:0}), R(44,1,2.6), S(50,4),
    B(70,-50,2), S(110,6), B(45,85,-6), S(80,-14), R(50,-1,-2.6), S(70,16), B(50,-75,6), S(90,12), S(80,-22), B(90,40,-2), S(40,-4), R(50,1,3), S(60,10), B(60,-60,2), S(130,0)
  ]);
  more('medano', 'Quickbottom Wash', 'Half beach, half river, and nobody knows which half.', 'creek', { on: 'sand', calm: 0.9, bare: [2280, 1160, 2168, 577], crumble: 13.5, litter: ['log', 'rock'], fallen: 4, sharp: 3 }, [
    S(130,2,{wide:7}), B(110,45,0), S(70,12), S(70,-13), R(60,-1,-2), S(60,2), B(32,-85,2), S(60,11), S(60,-12), R(50,1,2.4), S(30,0), R(50,-1,-2.4), S(60,6), B(80,70,2,{on:'gravel'}), S(90,20,{on:'gravel'}), S(80,-20), B(50,-90,0,{on:'gravel'}),
    S(70,3), R(70,1,2), S(70,10), B(100,60,4), S(70,14), S(70,-18), R(50,-1,-3), S(20,0), R(50,1,3), S(70,8), B(30,-90,4), S(80,16), S(90,-20), B(90,60,0), S(130,0)
  ]);
  more('blackcanyon', 'Black Canyon', 'The river has the canyon floor. You can have it when it’s finished.', 'storm', { calm: 0.92, crumble: 13.5, litter: ['rock', 'log'], fallen: 4 }, [
    S(120,4,{wide:5.5}), B(50,-60,-6), S(110,-36), B(30,110,-10,{drop:-1}), S(100,-32,{drop:0}), B(30,-105,-8,{drop:1}), S(70,-6,{drop:0,wall:1}), R(48,1,2.8), S(60,2), B(45,70,0), S(60,0,{on:'mud',half:-1}), B(45,-75,0), R(50,-1,-3), S(70,2), B(60,60,2,{on:'mud'}), S(60,3),
    R(56,1,2.6), S(50,4,{wall:0}), B(32,-100,10,{drop:1}), S(100,34,{drop:0}), B(28,115,12,{drop:-1}), S(100,32,{drop:0,on:'mud',half:1}), S(72,0,{bridge:true}), S(50,2), B(60,-70,-4), S(120,-36), B(50,65,-6), S(40,-4), R(44,-1,-3), S(60,8), S(130,0)
  ]);

  // ---------- Big Air: slickrock fins with gaps between them ----------
  more('fins', 'Pancake Ridges', 'Up a fin, off the end, onto the next one.', 'slickrock', { on: 'rock', calm: 0.88, bare: [1300, 330, 1390], crumble: 16.5, litter: ['rock'], fallen: 4, sharp: 3 }, [
    S(130,4,{wide:6}), B(80,50,4), S(60,16), S(80,-10), ...JUMP(12, 0.2, 2), S(100,0), B(60,-90,0), S(60,18,{drop:2}), S(60,4), ...JUMP(16, 0.2, 3), S(70,-12,{drop:0}), B(70,80,2), S(100,6), S(50,14), S(50,-14), S(50,14), S(60,-16), S(80,0), B(46,-100,2),
    S(80,20), S(70,2), ...JUMP(20, 0.24, 4), S(80,-14), B(60,70,0), S(120,10,{on:'sand'}), B(90,-60,4), S(60,16), S(40,0), ...JUMP(16, 0.2, 3), S(80,-10), B(60,60,-4), S(130,0)
  ]);
  more('potato', 'Potato Salad Hill', 'Short, steep and famous for the noises trucks make on it.', 'redrock', { on: 'rock', calm: 0.9, bare: [1047, 1998], crumble: 14, litter: ['rock'], fallen: 5, sharp: 3 }, [
    S(140,2,{wide:6}), S(60,24), S(40,0), S(60,-22), B(40,80,0), S(70,4), S(70,30), S(70,0), B(30,-110,-8,{drop:1}), S(70,-26,{drop:0}), S(60,2,{on:'sand'}), B(60,60,2), S(80,34), S(30,0), S(80,-32), B(28,115,0), S(90,6),
    S(60,24), ...JUMP(12, 0.16, 5), S(60,-18), B(35,-100,0), S(80,4,{on:'sand',half:1}), S(70,30), S(60,2), B(45,-60,2,{drop:2}), S(70,2), B(45,70,-4), S(90,-36,{drop:0}), B(70,50,-2), S(60,22), S(60,-22), S(40,0), B(50,-60,0), S(140,0)
  ]);
  more('poison', 'Scorpion’s Porch', 'It ends with a jump. Everything else is a run-up.', 'dusk', { on: 'rock', calm: 0.95, bare: [1297], crumble: 15.5, litter: ['rock'], fallen: 5, arches: [], sharp: 4 }, [
    S(120,10,{wide:5.5}), B(40,85,8), S(100,30), B(26,-130,10,{drop:1}), S(100,30,{drop:0}), B(26,130,10,{drop:-1}), S(90,26,{drop:0}), B(50,-70,4), S(110,6,{on:'sand'}), S(60,4,{drop:2}), ...JUMP(16, 0.2, 2), S(80,-4), B(60,-65,0,{drop:0}), S(80,16), S(80,-20,{on:'sand'}),
    B(40,95,2), S(100,8,{wall:1}), B(45,-75,4), S(70,4,{wall:0}), B(60,60,4,{drop:1}), S(110,20,{drop:0}), B(40,-80,0), S(140,-10,{wide:6.5}), ...JUMP(26, 0.28, 8), S(100,-26), B(90,45,-4), S(140,0)
  ]);

  // ---------- Deep Winter: powder, ice, and hills that want neither ----------
  more('redcone', 'Frozen Mustache Hill', 'Deep powder on one side, a deep drop on the other.', 'powder', { on: 'snow', calm: 0.88, crumble: 12.5, litter: ['rock', 'log'], fallen: 5, elk: 1 }, [
    S(140,8,{wide:6}), B(70,55,6), S(90,16,{on:'powder',half:1}), B(40,-85,8), S(110,26), S(60,2), B(34,105,8,{drop:-1}), S(100,24,{drop:0}), S(80,2,{on:'powder',half:-1}), B(36,-100,8,{drop:1}), S(90,22,{drop:0}), B(80,50,2), S(110,2,{drop:2}), S(50,-2,{on:'ice'}),
    S(110,-26,{drop:0}), B(45,80,-6), S(90,-14,{on:'powder',half:1}), B(40,-95,-8,{drop:1}), S(110,-28,{drop:0}), B(40,90,-8,{drop:-1}), S(80,-10,{drop:0,on:'powder',half:-1}), S(60,14), B(60,-65,0), S(100,-22), B(80,50,-4), S(130,0)
  ]);
  more('mirror', 'Mirror Lake', 'Straight across, before it thaws. It’s thawing.', 'frozen', { on: 'snow', calm: 0.95, bare: [698], crumble: 13.5, litter: ['log', 'rock'], fallen: 4 }, [
    S(130,-4,{wide:6}), B(60,-60,-6), S(90,-20), B(50,70,-4), S(60,-4), S(110,0,{on:'ice',wide:9}), B(120,50,0,{on:'ice'}), S(60,2,{on:'ice'}), ...JUMP(10, 0.14, 1.5), S(60,0,{on:'ice'}), B(120,-65,0,{on:'ice'}), S(90,0,{on:'ice'}), R(48,1,1.6), S(50,3,{wide:6}), B(45,85,8), S(110,24),
    B(36,-95,6,{drop:1}), S(90,20,{drop:0}), S(60,2,{on:'powder',half:1}), B(45,-60,-4), S(110,-28), B(50,85,-6), S(70,-6), S(80,0,{on:'ice',wide:9}), R(46,-1,-1.8), B(110,-60,0,{on:'ice'}), S(60,2,{on:'ice'}), ...JUMP(12, 0.15, 1.5), S(70,0,{on:'ice'}), S(60,8,{wide:6}), B(80,45,2), S(130,0)
  ]);
  more('hagerman', 'Cold Coffee Pass', 'After dark, in a blizzard, over the top. Whose idea was this?', 'blizzard', { on: 'snow', calm: 0.89, bare: [1408, 1868, 2060, 2130], crumble: 12.5, litter: ['rock', 'log'], fallen: 5, elk: 1 }, [
    S(130,10,{wide:5.5}), B(55,65,8), S(100,24), B(34,-100,8,{drop:1}), S(80,18,{drop:0}), S(96,4,{on:'gravel',wall:2,drop:-1}), S(50,2,{wall:0,drop:0}), B(36,105,8,{drop:-1}), S(100,26,{drop:0}), B(60,-60,4), S(60,2,{on:'ice'}), S(72,0,{bridge:true}), S(60,2), B(50,-70,-2),
    S(100,-20,{on:'powder',half:1}), B(36,100,-8,{drop:-1}), S(110,-28,{drop:0}), S(104,-6,{on:'gravel',wall:2,drop:1}), S(50,-2,{wall:0,drop:0}), B(38,-100,-8,{drop:1}), S(100,-24,{drop:0}), B(60,60,-4), S(60,-6,{on:'ice'}), S(60,14), S(80,-20), B(70,-55,-4), S(130,0)
  ]);

  // ---------- Fire Mountain: black sand, fresh lava, and a very bad idea at the top ----------
  more('cinder', 'Cinder Hills', 'Black sand up to the axles, all the way to the crater.', 'cinder', { on: 'scree', calm: 0.86, bare: [367, 487], crumble: 14.5, litter: ['rock'], fallen: 5, sharp: 3 }, [
    S(130,4,{wide:6.5}), B(90,55,4), S(60,16), S(60,-16), S(60,18), S(70,-20), B(50,-85,0), S(90,28), B(45,75,6,{drop:-1}), S(80,24,{drop:0}), S(60,0,{on:'sand'}), B(70,-70,2,{drop:2}), S(90,2), ...JUMP(14, 0.2, 4), S(80,-24,{drop:0}),
    B(36,100,-8), S(100,-30), B(70,-60,-2), S(60,18), S(60,-18), S(90,2,{on:'sand',half:1}), B(36,-100,4), S(100,30), B(60,75,2), S(60,-12), S(100,-30), B(80,45,-2), S(130,0)
  ]);
  more('devils', 'Devils Garden', 'The road ran through here until Tuesday. Nobody’s looked since dark.', 'lavanight', { on: 'rock', calm: 0.82, crumble: 15, litter: ['rock'], fallen: 4 }, [
    S(130,4,{wide:5.5}), B(50,-65,4), S(70,6), ...JUMP(12, 0.18, 2), S(60,4), B(40,90,4), S(80,8,{wall:1}), B(40,-80,2), S(70,2), B(45,70,2), S(60,2,{wall:0}), S(72,0,{bridge:true}), S(70,14), B(30,-110,8,{drop:1}), S(90,28,{drop:0,on:'scree'}), S(50,2),
    ...JUMP(18, 0.22, 4), S(70,-14), B(45,85,-6), S(110,-32,{on:'scree'}), B(36,-95,-6,{drop:1}), S(60,-4,{drop:0}), S(72,0,{bridge:true}), S(60,4), B(70,65,2), S(90,16), ...JUMP(16, 0.2, 3), S(80,-14), B(70,-45,-2), S(130,0)
  ]);
  more('crater', 'Crater Rim', 'Once round the edge, then home. Mind the glow.', 'eruption', { on: 'scree', calm: 0.96, bare: [1517], crumble: 13.5, litter: ['rock'], fallen: 5 }, [
    S(120,12,{wide:5.5}), B(45,80,8), S(110,38), B(28,-120,12,{drop:1}), S(110,38,{drop:0}), B(28,115,12,{drop:-1}), S(90,28,{drop:0}), S(50,2,{drop:2}), B(110,-70,0,{wide:6}), S(70,2), ...JUMP(16, 0.2, 2), S(70,0,{drop:2}), B(110,-65,0), S(80,-6),
    B(45,80,-6,{drop:-1}), S(120,-42,{drop:0}), B(30,-105,-10,{drop:1}), S(70,-10,{drop:0}), S(72,0,{bridge:true}), S(60,-4), B(36,105,-8,{drop:-1}), S(120,-42,{drop:0}), B(55,-65,-6), S(80,-14), ...JUMP(14, 0.18, 5), S(70,-14), B(80,50,-2), S(130,0)
  ]);

  // ---------- The real trails ----------
  // Two-mile stretches of real ones, bend for bend at their real size, from public survey maps. See track-credits.md. The tightest
  // hairpins are opened up to 27 metres so a truck gets round, and the gentler trails have their hills made up to twice as tall.
  // `drop` is where the real hillside falls away. Rivers, jumps and what lies on the road are ours.
  // GPS BEGIN
  more('elephant-trail', 'Elephant Hill', 'The real one, turn for turn. Mind the steps.', 'mesa', { on: 'rock', calm: 0.9, crumble: 15, litter: ['rock'], fallen: 4, keen: 1 }, [
    S(110,6.4,{wide:5.5}), S(86,5.9), B(130,-19,3), S(19,3.4), B(27,83,17.7), B(27,61,12.9), B(27,-52,11.2), B(27,37,7.8), B(27,-65,13.9), S(29,8.4), B(79,-49,7.3), B(52,44,3.8), S(70,9.1), B(130,-15,4.4),
    S(159,7.6), B(30,50,-2.7), B(27,-116,-10.9), B(27,76,-14.4), B(27,-98,-21.1), B(27,114,-24.5,{on:'sand'}), B(27,-100,-14.9,{on:'sand'}), B(98,16,-5,{on:'sand'}), S(67,-4.6,{on:'sand'}), B(130,-10,-0.9,{on:'sand'}), S(148,-3.3,{on:'sand'}), B(130,11,-2.4), S(16,-1), B(99,-24,-2.2),
    S(111,-4.1), B(130,27,-3.1), S(52,-2.5), B(130,18,-1.4), S(63,-3.3), B(130,20,-5.8), S(31,-1), B(27,-107,0.4), B(27,99,2.1), S(96,-2.3), S(96,3.7), B(54,66,-1.5), B(27,-161,-7.3), B(72,22,-0.8),
    S(60,0.7), S(70,0)
  ]);
  more('longcanyon-trail', 'Long Canyon', 'Off the mesa and down 1,200 feet to the river.', 'badlands', { calm: 0.9, crumble: 15.5, litter: ['rock'], fallen: 5, keen: 1 }, [
    S(110,-4,{wide:5.5}), B(57,-38,-4.6), S(44,-7.5,{drop:1}), B(27,160,-13.6,{drop:0}), S(75,-14.3), B(130,-23,-14.3,{drop:-1}), S(101,-20.6), B(130,29,-20.1), S(89,-18), S(89,-23.5), B(130,-12,-5.5), S(106,-15.2), B(130,-11,-4.7,{drop:0,on:'scree'}), S(50,-8.6,{on:'scree'}),
    B(130,22,-9.2,{drop:-1,on:'scree'}), S(50,-6.3,{on:'scree'}), B(122,26,-7.2,{on:'scree'}), S(20,-1.8,{on:'scree'}), B(130,-15,-4,{on:'scree'}), S(33,-2.8,{drop:0,on:'scree'}), B(130,-16,-4.2), S(149,-12.2), B(70,33,-4.4), B(76,31,-4.3), S(16,-2.6), B(29,-177,-22.8,{drop:1}), S(116,-20.6), B(85,-27,-7.8),
    B(27,160,-11.2,{drop:0}), B(27,39,-2.8), S(32,-3.4), S(26,0,{on:'water'}), S(32,-3.4), B(130,-15,-5.3), S(51,-5.3), B(94,-40,-9.3), S(18,-2.2), B(130,23,-12.3,{on:'sand'}), S(122,-21.4,{on:'sand'}), B(130,-14,-7.8,{drop:-1,on:'sand'}), S(37,-6.4,{on:'sand'}), B(130,-14,-7.2,{on:'sand'}),
    S(66,-13), B(130,22,-13.2), B(130,36,-22.5), S(41,-7.7), B(130,15,-7.6), B(27,-130,-9,{drop:0}), S(30,-2.8), S(26,0,{on:'water'}), S(30,-2.8), S(100,0)
  ]);
  more('fins-trail', 'Fins and Things', 'Sand Flats, as surveyed. We added the gaps.', 'slickrock', { on: 'rock', calm: 0.88, bare: [2017], crumble: 15, litter: ['rock'], fallen: 4, keen: 1 }, [
    S(110,-10.3,{wide:5.5}), B(27,-67,-4.3), B(32,47,-3.4), S(48,-1.6), B(27,87,6.7), B(32,-47,6.6), S(14,2.4), B(72,-32,4.2), S(14,0.5), B(45,-34,0.7), B(35,43,0.7), S(54,4), B(82,28,3.1), B(87,27,3.9),
    S(16,2.1), B(31,84,10.9), S(94,10.1), S(66,1.3,{drop:1}), ...JUMP(12, 0.2, 2), S(28,0.5), B(130,-23,2.8,{drop:0}), S(42,-2), B(130,14,-4.3,{on:'sand'}), S(125,-8.4,{on:'sand'}), B(27,-99,-1.2,{on:'sand'}), B(27,104,-0.1), S(48,-1.4), B(130,-10,-6.1),
    S(85,-18.8), S(85,-12.9,{drop:1}), B(130,9,-0.7,{drop:0}), S(52,1.3,{drop:-1}), ...JUMP(12, 0.2, 2), S(22,0.6), ...JUMP(14, 0.2, 2), S(31,0.8), S(105,-29,{drop:1}), B(58,51,-11.4,{drop:0}), S(32,1.2), B(27,33,2.2), B(27,-95,3.3), B(27,98,4.4),
    B(35,-92,12.1), B(27,-153,-7.6), B(27,123,-14.4), B(27,-160,3.4), B(130,21,-1.3), B(27,123,-9.8), B(27,-108,-3.7), S(81,11.5), S(70,0)
  ]);
  more('poison-trail', 'Poison Spider Mesa', 'Out along the mesa at sundown. We added the jumps.', 'dusk', { on: 'rock', calm: 0.88, crumble: 14.5, litter: ['rock'], fallen: 4, keen: 1 }, [
    S(110,3.7,{wide:5.5}), B(54,-54,12.8), S(16,3), B(50,45,4.4), B(34,62,-2.5), S(25,-4.9), B(81,-29,-9.1), S(14,-3.3), B(34,45,-9.3), B(43,-35,-8.4), S(14,-2.5,{on:'sand'}), B(28,74,-3.3,{on:'sand'}), B(27,-86,-1.8,{on:'sand'}), B(27,70,-1,{on:'sand'}),
    B(41,-54,-0.2,{on:'sand'}), S(52,0.7,{on:'sand'}), ...JUMP(12, 0.2, 2), S(22,0.3,{on:'sand'}), B(60,-51,2.2,{on:'sand'}), B(66,47,2.1), S(74,-10.6), B(46,49,-5.1), B(65,-35,-1.3), S(17,0.4), B(27,-89,4.2), B(36,63,4.8), B(27,-54,6.1), B(39,39,5.9),
    S(23,2.7), B(27,93,8.6), B(27,-108,11.4), S(30,3.3,{drop:-1}), B(27,118,-1.5,{drop:0}), B(36,-90,-14.6), S(138,-9.6,{on:'sand'}), B(130,10,-5.8,{on:'sand'}), S(18,-3.5,{on:'sand'}), B(51,-58,1.5,{on:'sand'}), B(57,40,2.5), S(23,-3.1), B(27,125,-16.5), B(110,-21,-2.6),
    S(67,-1.7), ...JUMP(18, 0.24, 4), S(29,-0.8), B(85,36,-4.1), S(16,-2.6), B(130,18,-4.1), S(16,-0.1), B(36,-75,-9.4), B(89,51,-21.9), B(75,-40,-4.2), S(25,-1), B(37,76,-3.9), B(27,-143,0.9), S(60,2.7),
    S(70,0)
  ]);
  more('imogene-trail', 'Imogene Pass', 'From the top, at 13,100 feet. It’s all down from here.', 'alpine', { on: 'scree', calm: 0.88, crumble: 14.5, litter: ['rock'], fallen: 5, keen: 1 }, [
    S(110,-11.3,{wide:5.5,on:'snow'}), B(130,15,-6.4,{drop:1,on:'snow'}), S(52,-9.7,{on:'snow'}), B(130,29,-15.1,{on:'snow'}), S(29,-5.7,{on:'snow'}), B(130,-17,-6.2,{on:'snow'}), B(27,147,-14,{drop:0}), B(130,14,-6.6), S(35,-6.9), B(130,-16,-6.7,{drop:-1}), S(58,-10.1,{drop:0}), B(32,-67,-9.2), B(68,23,-7.2), S(25,-5.1),
    B(130,24,-17.1), S(65,-14.4), B(50,-31,-10.2), B(101,16,-10.4), S(25,-6.1), B(34,-92,-16.3), B(27,127,-14.2), B(85,19,-8.7,{drop:-1}), B(36,-77,-14.6,{drop:0}), S(23,-4.7), B(130,-12,-8.5), S(24,-5.8), B(107,29,-19), S(16,-3.5),
    B(108,22,-7), B(40,-55,-6.8), S(36,-8.2,{drop:1}), B(94,33,-13.8,{drop:0,on:'gravel'}), B(98,-32,-10.1,{on:'gravel'}), S(17,-2.2,{on:'gravel'}), B(64,57,-8.4,{on:'gravel'}), S(35,-4.5,{on:'gravel'}), B(130,-25,-12.3,{on:'gravel'}), S(47,-9.6,{on:'gravel'}), S(22,0,{on:'water'}), S(46,-9.3,{on:'gravel'}), B(36,-77,-9.9,{on:'gravel'}), B(27,128,-16.3,{on:'gravel'}),
    B(27,-106,-12,{on:'gravel'}), B(27,97,-13), S(20,-4.1), B(130,12,-7.6), S(163,-18.4), B(100,-16,-3.1), S(60,-6.2), S(70,0)
  ]);
  more('engineer-trail', 'Engineer Pass', 'Out of the cloud and down to the highway.', 'summitcloud', { calm: 0.88, crumble: 14, litter: ['rock'], fallen: 5, keen: 1 }, [
    S(110,-7.7,{wide:5.5}), B(130,-23,-7.5), S(83,-8.7,{drop:-1}), B(130,14,-7.1), S(33,-7.7), B(113,47,-21.1), S(68,-13.1), B(130,-17,-6.4), S(18,-3.1), B(121,-26,-15,{drop:0}), S(145,-18.9,{drop:-1}), B(72,-22,-4.6,{drop:0}), B(60,26,-4.8), S(43,-4.9,{drop:-1}),
    B(58,-27,-4.7,{drop:0}), B(83,19,-4.6), S(63,-6.9), B(102,-15,-4.4,{drop:-1}), B(109,14,-4), S(101,-8), S(51,-3.6), S(24,0,{on:'water'}), S(50,-3.6), B(130,-13,-2.1), S(96,-10.9), B(130,-16,-5.2), S(48,-6.2), B(59,63,-8),
    B(82,28,-1.6), S(25,-0.4,{on:'scree'}), B(130,-18,-0.2,{on:'scree'}), B(88,26,-1.3,{on:'scree'}), S(14,-1.2,{on:'scree'}), B(33,-45,-4.7,{drop:0,on:'scree'}), B(91,17,-7.5,{on:'scree'}), S(119,-24.9,{on:'scree'}), B(130,-15,-7.7,{drop:-1,on:'scree'}), B(115,20,-8.1,{on:'scree'}), B(27,-150,-21.6,{drop:0,on:'scree'}), B(27,142,-22,{on:'scree'}), S(33,-4.7,{drop:-1,on:'scree'}), B(94,-33,-17.4,{on:'scree'}),
    S(25,-5.5), B(47,33,-9.3), B(96,-16,-9.6), S(63,-13.1), B(46,-34,-8.1,{drop:0}), B(88,18,-8), B(27,-149,-20.7), B(27,150,-22.2), S(62,-12.5), B(92,-25,-6.1), S(60,-6.8), S(70,0)
  ]);
  more('ophir-trail', 'Ophir Pass', 'Over the top after dark, and down the rockslide.', 'talusnight', { on: 'scree', calm: 0.88, crumble: 13.5, litter: ['rock'], fallen: 5, keen: 1 }, [
    S(110,3.2,{wide:5.5,on:'gravel'}), B(130,15,2.5,{drop:-1,on:'gravel'}), S(95,11.5,{on:'gravel'}), B(130,14,6,{on:'gravel'}), S(30,7.1,{drop:0,on:'gravel'}), B(90,26,8.3,{on:'gravel'}), B(27,137,16.1,{on:'gravel'}), B(130,-11,5,{drop:1,on:'gravel'}), S(113,14.7,{on:'gravel'}), B(27,-175,21.1,{drop:0}), B(96,41,12.3,{drop:-1}), S(114,16.8), S(114,16.2), S(114,17.6),
    S(114,18.5,{drop:0}), B(87,-18,5.9), B(109,14,6.2), S(36,5.4), B(48,-82,4.9), S(46,1.5,{drop:-1}), B(79,29,2.5), B(100,23,4.8,{drop:0}), S(16,2.2), B(78,39,9.5), S(56,8), B(90,-26,6.2), B(61,-38,4.6), S(116,16.8),
    B(130,-11,6.7), S(36,6.2), B(130,18,3.8), S(46,-2.3), B(130,17,-5.5), S(16,-2.6), B(130,-11,-6.2), S(52,-5.4), B(130,-20,-12.4), S(71,-11.2,{drop:1}), B(130,12,-8.4), S(26,-5.7), B(130,23,-16.5), S(85,-15.7),
    B(130,12,-7.8), S(81,-17.7), B(27,138,-18.3,{drop:0}), S(21,-3.8), B(33,-82,-14.2), S(60,-19.4), S(70,0)
  ]);
  more('blackbear-trail', 'Black Bear Pass', 'Down the Steps in the first snow of the year. There are a lot of steps.', 'snow', { on: 'scree', calm: 0.86, crumble: 12.5, litter: ['rock'], fallen: 4, keen: 1 }, [
    S(110,0.9,{wide:5.5,on:'snow'}), B(81,19,0.7,{on:'snow'}), B(27,-126,-4.1,{on:'snow'}), S(28,-4.4,{on:'snow'}), B(130,-14,-7.5,{on:'snow'}), S(43,-8.5,{on:'snow'}), B(130,11,-9.7,{on:'snow'}), S(32,-5.2,{on:'snow'}), B(130,21,-19.7,{on:'snow'}), S(22,-4.8,{on:'snow'}), B(67,55,-13.5,{on:'snow'}), S(39,-6.5,{on:'snow'}), B(130,-23,-13,{on:'snow'}), S(17,-2.9,{on:'snow'}),
    B(126,19,-6.5,{on:'snow'}), B(130,-15,-6.5,{on:'snow'}), S(61,-10.8,{drop:-1,on:'snow'}), B(27,-91,-12.6,{drop:0,on:'snow'}), B(27,103,-13.9,{on:'snow'}), B(27,-127,-14.4,{on:'snow'}), B(27,132,-15.3,{on:'snow'}), S(44,-4.4,{drop:-1,on:'snow'}), B(130,-16,-4.2,{drop:0,on:'snow'}), B(130,-17,-4.8,{on:'snow'}), B(75,31,-6.2,{on:'snow'}), S(72,-13.5), B(130,-13,-7.3,{drop:-1}), S(72,-17.2),
    B(114,-20,-9.4,{drop:0}), S(14,-3.5), B(53,29,-9.8), B(90,-17,-10.4), S(14,-3.9), B(46,48,-11.1), B(27,-127,-18.7), B(62,25,-6.5), B(49,-32,-4.7,{drop:1}), S(14,-1.6), B(54,42,-4.3), B(130,-15,-4.9), S(42,-5.8), B(130,-10,-6.8,{on:'snow'}),
    S(34,-3.8,{on:'snow'}), B(27,160,-23.1,{drop:0,on:'snow'}), B(27,-156,-22,{on:'snow'}), B(130,11,-8.8,{drop:1,on:'snow'}), S(33,-3.9,{on:'snow'}), B(27,153,-21.2,{drop:0,on:'snow'}), B(27,-150,-20.2), S(98,-17.5,{drop:1}), B(130,14,-6.9), B(27,157,-18.6,{drop:-1}), B(78,-20,-4.7), S(60,-8.4,{drop:0}), S(70,0)
  ]);
  more('slate-trail', 'Slate River', 'Down from Paradise Divide to the water.', 'aspens', { calm: 0.9, crumble: 14.5, litter: ['log', 'rock'], fallen: 4, elk: 1, keen: 1 }, [
    S(120,-17.8,{wide:5.5}), B(130,-13,-7.7,{drop:1}), S(87,-16.4), S(87,-16.9), B(72,-32,-6.1), B(70,33,-5.2,{drop:0}), S(54,-7.6,{drop:1}), B(130,-12,-5.1), S(43,-5.7,{drop:0}), B(63,-25,-6.6), B(47,33,-7.7), S(43,-8.2), B(37,61,-10.9), B(27,-55,-7.3),
    S(25,-5.2), B(27,123,-12.6), B(31,-123,-11.8), B(103,30,-12.4), B(123,-25,-12.5,{drop:1}), B(120,-26,-14.4), S(22,-3.3), R(46,1,2.5), S(22,-3.3), B(130,-13,-5.8), S(144,-20.7), B(115,27,-12.4), S(16,-2.4), B(64,-36,-4.9),
    B(90,-26,-5.1,{on:'mud'}), B(27,148,-16.4,{drop:0,on:'mud'}), B(93,33,-12.3,{drop:-1,on:'mud'}), S(26,-4.2,{on:'mud'}), B(55,-53,-12.9,{drop:0,on:'mud'}), B(27,-140,-16.7), B(27,148,-18), B(63,36,-6.5), S(23,-3.9), R(44,-1,-2.4), S(22,-3.8), B(82,28,-3.4), B(130,18,-2.8), S(145,-11.1,{drop:-1}),
    B(65,-35,-2.9), B(47,47,-2.9), S(49,-4.8), R(44,1,2.4), S(48,-4.7), S(97,-17.7), S(97,-17.6,{drop:0}), S(70,0)
  ]);
  more('medano-trail', 'Medano Creek', 'Round the back of the dunes, in and out of the creek.', 'creek', { on: 'sand', calm: 0.95, crumble: 13.5, litter: ['log', 'rock'], fallen: 4, keen: 1 }, [
    S(110,3.5,{wide:6.5}), B(126,-26,0.8), S(31,-0.4), R(44,-1,-2), S(30,-0.4), B(130,-13,0.3), S(30,1.1), B(27,78,0.8), B(27,-167,6.8), B(125,25,9.9), S(26,3.6), B(68,64,13.7), B(39,-84,10.1), B(41,68,9.6),
    S(16,2.2), B(59,63,5.7), B(102,-23,0.7), S(37,2.1), B(130,10,3.3), S(33,3.1), R(46,1,2.2), S(32,3.1), B(130,-13,4.8), S(24,2.2), B(79,39,1.3,{on:'gravel'}), S(58,-4.6,{on:'gravel'}), B(130,17,-4.3,{on:'gravel'}), B(71,-53,-1.9,{on:'gravel'}),
    B(92,25,1.2,{on:'gravel'}), S(56,0.3), B(130,11,-2.1), S(22,-1.5), R(46,-1,-2.4), S(22,-1.5), B(130,12,-3.2), S(14,-1.2), B(126,-19,-3.3), B(130,16,-2.7), S(57,-4.4), B(45,-34,-3.1), B(65,24,-3.8), S(17,-1.9),
    B(130,-16,-5.3), S(109,-14.5), B(130,-30,-4.3), S(23,0), R(46,1,2.4), S(23,0), B(47,47,-2), B(71,32,-4.2), S(45,-7.3), B(96,-24,-4.2), B(88,-44,-3.3), S(74,-1.4), B(39,39,-0.4), S(60,-1.9),
    S(70,0)
  ]);
  more('redcone-trail', 'Red Cone', 'Down off the red summit, through the trees, in deep snow.', 'powder', { on: 'snow', calm: 0.93, bare: [378], crumble: 12, litter: ['rock', 'log'], fallen: 4, elk: 1, keen: 1 }, [
    S(110,-5.8,{wide:6}), B(43,-35,-3.2), B(42,36,-3.7), B(27,-164,-16.4), B(73,69,-15.9), B(27,149,-10), B(33,-81,-2.3), B(30,50,-0.8), B(27,-179,-9), B(125,25,-9.7), B(54,54,-11.5), S(56,-13.7), B(130,-18,-8.5), S(76,-17,{on:'powder',half:1}),
    B(122,-25,-13.3), S(27,-3.1,{on:'powder',half:1}), B(130,-10,-4.4), S(44,-4.4,{on:'powder',half:1}), B(130,13,-5), S(27,-3.7,{on:'powder',half:1}), B(130,-22,-8.4), S(86,-3.9), B(130,13,-4.4), S(16,-2.4), B(130,-15,-8.4), S(100,-24), B(130,11,-8.5), S(36,-8.3),
    B(79,29,-8), B(130,15,-7.1), S(158,-23.7,{on:'powder',half:-1}), B(130,-13,-5.6), S(122,-17.7,{on:'powder',half:-1}), B(79,-20,-5.3), B(80,20,-5.5), S(27,-4.1), B(130,-23,-12), S(82,-13.3), B(130,-15,-6.4), S(73,-11), B(130,16,-5.5), S(18,-2.6),
    B(82,19,-5.8), B(48,-32,-5.4), S(43,-5.6), B(103,-15,-5.9), B(54,29,-6.1), S(14,-2.2), B(66,-35,-6), S(113,-18.3), B(27,95,-14.8), S(60,-20.4), S(70,0)
  ]);
  more('hagerman-trail', 'Hagerman Pass', 'Off the pass on the old railroad grade, in a blizzard.', 'blizzard', { on: 'snow', calm: 0.9, bare: [558], crumble: 12.5, litter: ['rock', 'log'], fallen: 4, elk: 1, keen: 1 }, [
    S(110,-9.9,{wide:6}), B(94,33,-10.6), S(16,-1.8), B(130,-18,-5.8), B(27,-96,-11.1), B(130,-20,-13), S(76,-8.2), B(130,34,7.1), S(41,4.8), B(50,90,5.8), B(89,-42,-6), B(125,-31,-6,{on:'ice'}), S(160,-14.1,{drop:1,on:'ice'}), B(130,9,-4.4,{drop:0}),
    S(61,-9.4), B(130,16,-6.2), S(18,-2.7,{drop:1}), B(92,-34,-11.3), S(29,-3.9,{drop:0}), B(130,22,-8.8), S(67,-7.3), B(81,19,-6.2), B(31,-86,-10.3,{drop:1}), S(54,-10.5,{drop:0,on:'powder',half:1}), B(76,30,-6.6), B(114,-21,-6.4), B(130,16,-7.2,{drop:1}), S(41,-7.3,{on:'powder',half:1}),
    B(130,-23,-12.6), S(20,-3.3,{drop:0,on:'powder',half:1}), B(32,188,-21.1), S(32,-8.3), B(130,-14,-6.4), S(132,-17.2,{drop:-1}), B(130,17,-6.3), S(94,-19.2), S(94,-14.1,{drop:0}), B(103,-37,-8), B(54,66,-13.5,{drop:-1}), S(26,-4.7), B(98,24,-6.5,{drop:0}), B(39,-71,-9.2),
    S(52,-9.9), B(27,-139,-14), S(60,0), S(70,0)
  ]);
  more('rubicon-trail', 'Rubicon Springs', 'From the springs, up Cadillac Hill, in the fog.', 'forestfog', { on: 'rock', calm: 0.86, crumble: 13, litter: ['rock', 'log'], fallen: 4, elk: 1, keen: 1 }, [
    S(110,19.1,{wide:5.5}), B(47,48,9.1), B(31,-67,6.7), B(86,-27,8.5), B(27,134,20.9), B(130,14,10.7,{drop:1}), S(51,17.3,{on:'mud',half:1}), B(31,-67,16.7,{drop:0}), B(72,-52,29.9), S(34,11.6,{on:'mud',half:1}), B(41,-37,8.6), B(33,46,6.1), S(32,3.9), S(24,0,{on:'water'}),
    S(31,3.8), B(66,-24,5.8), B(40,38,6.2), S(23,3.9), B(37,-75,10.7), B(36,42,5.1), S(14,2), B(85,-28,6), S(36,5.5), B(61,49,2.8), S(15,-0.1), B(130,-18,1.1), S(42,3.6), B(130,19,1.6),
    S(33,0.6), B(130,-11,-1.3), S(26,-1.7), B(95,48,2.9), B(71,-43,17), B(50,58,10.2), B(27,105,4.2,{on:'gravel'}), S(15,0.6,{on:'gravel'}), B(54,-42,1.4,{on:'gravel'}), B(27,-114,1.6,{on:'gravel'}), B(27,152,-3.1,{on:'gravel'}), S(31,-0.4), B(28,-53,0.1), B(53,29,1.5),
    S(14,0.8), B(75,31,3.9), B(69,-33,3), B(65,35,-0.6), S(57,-0.7), S(22,0,{on:'water'}), S(57,-0.7), B(89,18,-0.4), B(44,-35,0), B(61,25,0.9), B(32,-47,1.5), S(82,3), S(70,0)
  ]);
  more('dusy-trail', 'Dusy Ershim', 'Granite, trees, and as far as your headlights go.', 'night', { calm: 0.88, crumble: 14, litter: ['rock', 'log'], fallen: 5, elk: 1, keen: 1 }, [
    S(110,-4.7,{wide:5.5}), B(43,-49,-3.6), S(36,-3), B(30,49,-2.6), B(58,-27,-3.5), S(45,-4), B(35,102,-5), B(49,-71,0.6), S(46,1.1), S(24,0,{on:'water'}), S(46,1.1), B(130,-21,5), S(21,1.4), B(66,35,1.3),
    B(50,-45,0.5), S(15,0.1), B(27,116,1.9), B(130,-17,0.6,{on:'rock'}), S(37,-0.9,{on:'rock'}), B(85,-36,-5.3,{on:'rock'}), B(93,49,-5.7,{on:'rock'}), S(51,1.9,{on:'rock'}), B(130,-33,4.8,{on:'rock'}), S(111,-5.4,{on:'rock'}), B(65,46,-5.6), S(24,-2.5), B(130,-13,-6.8), S(65,-12.3),
    B(130,-23,-15.3), S(23,-2.8), S(24,0,{on:'water'}), S(23,-2.8), B(28,-75,-4.4), B(27,86,-7.4), B(27,-36,-7.4), B(27,58,-12.2), S(61,-20.7), B(130,-13,-13.3), S(39,-13.3), B(130,-14,-13), S(56,-14.4), B(130,-15,-6.8),
    S(31,-7,{on:'mud',half:-1}), B(65,56,-22.9), S(36,-12.2,{on:'mud',half:-1}), B(28,-91,-18.3,{drop:1}), B(27,54,-7.6,{drop:0}), S(25,-6.2), B(57,52,-21.6), S(65,-21.3), B(130,-12,-12.2), S(60,-15.9), S(70,0)
  ]);
  // GPS END

  // ---------- The Scenic Route: a quiet drive that isn't ----------
  // Its names say nothing about what's out there, and the drive behind the menu leaves it out (see `demo` in game.js). Keep it that way.
  // They always come in the same order, because that's the joke: tree, cabin, washing, and at the very end the river.
  // gag: [what, where across: -1 to 1, which side of the washing is safe], put near the middle of that piece, with nothing else in the way near it
  function outing(id, name, about, look, o, road) {
    var from = 0; o.things = []; o.bare = o.bare || [];
    road.forEach(function (p) {
      var g = p[3] && p[3].gag, m = Math.round(from + p[0] * 0.6); from += p[0]; if (!g) return;
      o.things.push([m, g[0], g[1], g[2]]); o.bare.push.apply(o.bare, (g[0] === 'washing' ? [-30, 0, 40, 80, 110] : [-40, 0, 35]).map(function (d) { return m + d; }));
    });
    more(id, name, about, look, o, road);
  }
  outing('sunday', 'Sunday Drive', 'Green hills, gentle bends, and somebody brought a guitar.', 'hills', { haul: 1.2, calm: 0.9, bare: [815], crumble: 17.5, litter: ['hay', 'rock'], fallen: 4 }, [
    S(140,4,{wide:6}), B(90,50,2), S(100,-6), B(70,-70,2), S(90,6), S(150,-4,{gag:['bigtree',0.15]}), B(80,60,0), S(80,-8), S(24,0,{on:'water'}), S(60,8), B(60,-80,4), S(150,-6,{gag:['drivethru',-0.1]}), S(100,0),
    B(70,65,-4), S(90,8), B(50,-90,-2), S(150,-6,{gag:['washing',0,1]}), S(80,0), B(90,50,0), S(110,-4), B(60,-60,0), S(130,0)
  ]);
  outing('leftfork', 'Left at the Fork', 'It looked shorter on the map. The map was upside down.', 'aspens', { calm: 0.9, crumble: 15.5, litter: ['log', 'rock'], fallen: 4 }, [
    S(130,6,{wide:6}), B(60,-75,6), S(110,14), B(45,85,6), S(150,4,{gag:['bigtree',0.2]}), B(70,-60,-4), S(100,-18), B(50,90,-6), S(80,0,{on:'mud',half:1}), S(60,2), S(150,-4,{gag:['drivethru',0.1]}), S(110,-4),
    B(60,-80,2), S(90,16), B(45,70,4), S(150,-4,{gag:['washing',0,-1]}), S(90,-16), B(60,-85,-4), S(140,-4), B(80,60,0), S(140,0)
  ]);
  outing('shortcut', 'The Short Cut', 'All downhill from here.', 'forest', { calm: 0.9, crumble: 17, litter: ['log', 'rock'], fallen: 4, after: [[14, 0, -1, { drop: 0, wall: 0 }], [100, 0, 0, { on: 'river', flow: 0.8 }], [36, 0, 1]] }, [
    S(120,8,{wide:6}), B(60,60,4), S(100,-10), B(50,-80,-6), S(150,-22,{gag:['bigtree',0.15]}), B(80,50,-6), S(160,-24,{gag:['drivethru',0]}), S(60,-6), S(150,-14,{gag:['washing',0,1]}), S(120,-14), B(70,-70,-8), S(110,-26),
    B(60,75,-6), S(150,-20,{gag:['bigtree',-0.15]}), B(90,-45,-8), S(140,-20,{gag:['drivethru',-0.1]}), S(60,-8), S(150,-18,{gag:['washing',0,-1]}), S(120,-18), B(110,35,-8), S(150,-40), S(80,-4)
  ]);

  // ---------- The Old Diggings: mining country, where nobody has looked after anything for a hundred years ----------
  // `wild` is `more`, for roads with a `trap` in some pieces and islands in others. trap: [what, side], halfway along. See TRAPS in sim.js.
  //   fork: true on a wide bend puts an island in it. The inside is shorter, and runs along a cliff
  function wild(id, name, about, look, o, road) {
    var from = 0; o.traps = []; o.forks = []; o.bare = o.bare || [];
    road.forEach(function (p) {
      var e = p[3] || {}, m = Math.round(from + p[0] * 0.5), side = Math.sign(p[1]);
      if (e.trap) { o.traps.push([m, e.trap[0], e.trap[1]]); o.bare.push(m - 30, m + 10, m + 50); }
      if (e.fork) { o.forks.push([Math.round(from) + 14, p[0] - 28, side * 2, 2, side]); for (var b = -30; b < p[0] + 40; b += 35) o.bare.push(Math.round(from + b)); }
      from += p[0];
    });
    more(id, name, about, look, o, road);
  }
  function FORK(radius, deg, climb, o) { var p = B(radius, deg, climb, { wide: 9, fork: true, drop: Math.sign(deg) }); Object.keys(o || {}).forEach(function (k) { p[3][k] = o[k]; }); return p; }
  wild('canary', 'Quiet Canary Gulch', 'The mine shut in 1911. The towers are only just finding out.', 'redrock', { calm: 0.9, crumble: 15, litter: ['rock', 'log'], fallen: 4 }, [
    S(130,6,{wide:6}), B(60,65,6), S(150,8,{trap:['tower',1]}), B(45,-85,6,{drop:1}), S(110,24,{drop:0}), B(70,50,2), S(100,-6,{wall:1}), B(50,-70,2), S(80,2,{wall:0}), S(150,-6,{trap:['tower',-1]}), B(36,100,-6,{drop:-1}), S(110,-24,{drop:0}),
    B(80,-50,0), S(110,4), S(60,2,{on:'mud',half:1}), B(50,80,6), S(150,8,{trap:['tower',1]}), B(60,-70,2), S(110,-20), B(45,80,-6,{drop:-1}), S(100,-8,{drop:0}), B(70,-60,0), S(140,-4,{trap:['tower',-1]}), S(140,0)
  ]);
  wild('argument', 'Argument Junction', 'Both ways are right. One of them is righter.', 'aspens', { calm: 0.87, bare: [225, 265, 725, 2205], crumble: 15.5, litter: ['log', 'rock'], fallen: 4, elk: 1 }, [
    S(140,4,{wide:6}), B(70,-60,4), S(120,14), FORK(80,85,6), S(110,-4,{wide:6,drop:0}), B(50,-85,-4), S(110,-18), B(60,60,-2), S(24,0,{on:'water'}), S(80,6), FORK(85,-85,8), S(120,16,{wide:6,drop:0}),
    B(45,80,4), S(100,2), B(70,-55,-4), S(110,-20), FORK(75,90,-6), S(130,-4,{wide:6,drop:0}), B(55,-75,-4), S(110,-10), B(80,50,0), S(140,0)
  ]);
  wild('mydust', 'Eat My Dust', 'You will. Unless you’re in front.', 'badlands', { on: 'sand', dusty: true, track: true, flags: true, falls: [[880, 1]], bare: [365, 1785, 2405], calm: 0.9, crumble: 14.5, litter: ['rock'], fallen: 4, sharp: 3 }, [
    S(140,2,{wide:7}), B(90,55,2), S(60,12), S(70,-12), S(100,0), B(36,-95,2), S(140,4,{trap:['tower',1]}), B(60,60,4), S(60,14), S(80,-14), FORK(80,-85,4), S(120,2,{wide:7,drop:0}), B(34,95,4), S(110,20),
    B(38,-85,-2), S(110,-20), S(60,13), S(70,-13), B(36,95,0), S(150,2,{trap:['tower',-1]}), B(60,-70,0), S(110,4), S(60,12), S(80,-12), S(150,0)
  ]);

  // ---------- Thin Ice: late winter, early spring, and nobody quite sure which ----------
  wild('secondgear', 'Second Gear Snowfield', 'Somebody packed a track down. Stay on it.', 'powder', { on: 'powder', track: true, flags: true, falls: [[1056, 1]], bare: [285, 565, 1725, 1765], calm: 0.84, crumble: 13, litter: ['log', 'rock'], fallen: 3, elk: 1 }, [
    S(140,6,{wide:6.5}), B(80,60,6), S(110,20,{on:'snow'}), B(50,-80,6), S(60,12), S(80,-10), B(70,65,0), S(120,14,{on:'snow'}), B(40,-95,8,{drop:1}), S(110,24,{drop:0}), S(80,0), B(90,50,-4), S(110,-22,{on:'snow'}),
    B(45,-85,-6,{drop:1}), S(110,-24,{drop:0,on:'snow'}), B(60,70,-4), S(60,12), S(80,-16), B(70,-60,-2), S(120,-14,{on:'snow'}), B(50,85,-4), S(100,-8), B(90,-50,0), S(140,0)
  ]);
  wild('dontstop', 'Don’t Stop Lake', 'It holds one truck. Quickly.', 'frozen', { on: 'snow', calm: 0.95, crumble: 13.5, litter: ['log', 'rock'], fallen: 4 }, [
    S(130,-4,{wide:6}), B(60,65,-6), S(100,-18), B(60,-60,-4), S(60,-2), S(110,0,{on:'ice',wide:9,trap:['ice',1]}), B(130,-50,0,{on:'ice'}), S(120,0,{on:'ice',trap:['ice',-1]}), B(130,55,0,{on:'ice'}), S(120,0,{on:'ice',trap:['ice',1]}), S(60,5,{wide:6}), B(45,-85,8), S(110,24),
    B(50,85,4), S(110,4), B(60,-65,-6), S(110,-26), B(60,60,-4), S(60,-2), S(120,0,{on:'ice',wide:9,trap:['ice',-1]}), B(130,-50,0,{on:'ice'}), S(130,0,{on:'ice',trap:['ice',1]}), S(70,6,{wide:6}), B(80,50,2), S(140,0)
  ]);
  wild('breakup', 'Breakup Season', 'The ice is going out. So is everything else.', 'snow', { on: 'snow', track: true, flags: true, falls: [[1904, -1]], bare: [1130, 1180, 1220], calm: 0.9, crumble: 13.5, litter: ['rock', 'log'], fallen: 3 }, [
    S(140,6,{wide:6}), B(60,-70,6), S(110,22), FORK(85,85,6), S(110,-6,{wide:6,drop:0}), B(50,-85,-6), S(120,-26), B(70,55,-2), S(50,-2), S(120,0,{on:'ice',wide:9,trap:['ice',-1]}), B(130,50,0,{on:'ice'}), S(120,0,{on:'ice',trap:['ice',1]}), S(60,4,{wide:6}),
    S(140,8,{trap:['tower',1]}), B(45,-90,8,{drop:1}), S(110,24,{drop:0}), B(60,70,2), S(110,-20), FORK(85,-85,-6), S(110,-8,{wide:6,drop:0}), B(60,60,-2), R(50,1,1.8), S(60,4), B(80,-50,0), S(140,0)
  ]);

  // ---------- Loose Ground: shelf roads under hills that won't stay up ----------
  wild('headsup', 'Heads Up Hollow', 'The sign has been hit twice. The sign is new.', 'alpine', { calm: 0.9, crumble: 15, litter: ['rock', 'log'], fallen: 4 }, [
    S(140,6,{wide:6}), B(70,60,6), S(170,14,{trap:['slide',1],wide:6.5,drop:-1}), B(55,-75,6,{wide:6,drop:0}), S(110,22), B(60,70,2), S(24,0,{on:'water'}), S(90,8), B(45,-90,6), S(170,-10,{trap:['slide',-1],wide:6.5,drop:1}), B(70,55,-6,{wide:6,drop:0}), S(110,-22),
    B(50,-85,-4), S(100,-6), S(60,0,{on:'mud',half:1}), B(80,60,2), S(170,10,{trap:['slide',1],wide:6.5,drop:-1}), B(45,-85,-2,{wide:6,drop:0}), S(110,-18), B(70,65,-4), S(150,0)
  ]);
  wild('loosechange', 'Loose Change Canyon', 'It drops a little every time somebody passes.', 'redrock', { calm: 0.88, crumble: 14.5, litter: ['rock'], fallen: 4, sharp: 3 }, [
    S(140,4,{wide:6}), B(60,-65,6), S(110,20), B(38,95,6), S(170,12,{trap:['slide',-1],wide:6.5,drop:1}), B(60,60,2,{wide:6,drop:0}), FORK(80,-85,6), S(120,2,{wide:6,drop:0}), S(60,12), S(80,-14), B(40,90,-2), S(170,-12,{trap:['slide',1],wide:6.5,drop:-1}),
    B(50,-85,-6,{wide:6,drop:0}), S(110,-24), B(60,70,0), S(90,4), B(70,-60,4), S(170,14,{trap:['slide',-1],wide:6.5,drop:1}), B(36,95,-4,{wide:6,drop:0}), S(120,-18), B(80,-50,0), S(150,0)
  ]);
  wild('gravity', 'Gravity Always Wins', 'So far it’s undefeated.', 'storm', { calm: 0.87, crumble: 14, litter: ['rock', 'rock', 'log'], fallen: 4 }, [
    S(140,8,{wide:6}), B(50,75,8), S(170,22,{trap:['slide',1],wide:6.5,drop:-1}), B(40,-95,8,{wide:6,drop:0}), S(110,28), B(60,60,2), S(150,2,{trap:['tower',-1]}), B(45,-85,-4), S(170,-20,{trap:['slide',-1],wide:6.5,drop:1}), B(60,75,-6,{wide:6,drop:0}), S(110,-28,{on:'scree'}),
    B(36,-100,-4), S(100,4), FORK(75,85,6), S(120,4,{wide:6,drop:0}), B(50,-80,4), S(170,16,{trap:['slide',1],wide:6.5,drop:-1}), B(60,60,-4,{wide:6,drop:0}), S(110,-24), B(80,-55,0), S(150,0)
  ]);

  // ---------- Deep Trouble: Loose Ground in winter, where it's the snow that won't stay up ----------
  wild('heavylid', 'Heavy Lid', 'Two metres of fresh snow. Nobody has asked it to stay.', 'snow', { calm: 0.9, crumble: 15, litter: ['rock', 'log'], fallen: 4 }, [
    S(140,6,{wide:6}), B(65,-60,6), S(170,12,{trap:['slide',-1],wide:6.5,drop:1}), B(55,75,6,{wide:6,drop:0}), S(110,20), B(60,-70,2), S(90,8), B(45,90,6), S(170,-10,{trap:['slide',1],wide:6.5,drop:-1}), B(70,-55,-6,{wide:6,drop:0}), S(110,-22),
    B(50,85,-4), S(100,-6), B(80,-60,2), S(170,10,{trap:['slide',-1],wide:6.5,drop:1}), B(45,85,-2,{wide:6,drop:0}), S(110,-18), B(70,-65,-4), S(150,0)
  ]);
  wild('shovel', 'Bring a Shovel', 'Bring two. Somebody always forgets.', 'powder', { calm: 0.88, crumble: 14.5, litter: ['log'], fallen: 4, sharp: 3 }, [
    S(140,4,{wide:6}), B(60,70,6), S(110,20), B(38,-95,6), S(170,12,{trap:['slide',1],wide:6.5,drop:-1}), B(60,-60,2,{wide:6,drop:0}), FORK(80,85,6), S(120,2,{wide:6,drop:0}), S(60,12), S(80,-14), B(40,-90,-2), S(170,-12,{trap:['slide',-1],wide:6.5,drop:1}),
    B(50,85,-6,{wide:6,drop:0}), S(110,-24), B(60,-70,0), S(90,4), B(70,60,4), S(170,14,{trap:['slide',1],wide:6.5,drop:-1}), B(36,-95,-4,{wide:6,drop:0}), S(120,-18), B(80,50,0), S(150,0)
  ]);
  wild('seeyou', 'See You in Spring', 'You can’t see the hill. It can see you.', 'blizzard', { calm: 0.87, crumble: 14, litter: ['rock', 'log'], fallen: 4 }, [
    S(140,8,{wide:6}), B(50,-75,8), S(170,22,{trap:['slide',-1],wide:6.5,drop:1}), B(40,95,8,{wide:6,drop:0}), S(110,28), B(60,-60,2), S(150,2,{trap:['tower',1]}), B(45,85,-4), S(170,-20,{trap:['slide',1],wide:6.5,drop:-1}), B(60,-75,-6,{wide:6,drop:0}), S(110,-28),
    B(36,100,-4), S(100,4), FORK(75,-85,6), S(120,4,{wide:6,drop:0}), B(50,80,4), S(170,16,{trap:['slide',-1],wide:6.5,drop:1}), B(60,-60,-4,{wide:6,drop:0}), S(110,-24), B(80,55,0), S(150,0)
  ]);

  // `litter`: what lies about. `fallen`, `elk`: how many. `bare`: metres where something in the way was more than unlucky
  // Lays out rocks and falls: the same every time, evenly along the road, and never where there'd be no way past them
  function strew(st) {
    var from = 0, spans = [], len = st.road.reduce(function (a, p) { return a + p[0]; }, 0), side = 1, i;
    st.road.forEach(function (p, i) {
      var o = p[3] || {}, R = p[1] ? p[0] * 135 / Math.abs(p[1]) / Math.PI : 999, near = [-2, -1, 1].some(function (d) { var q = st.road[i + d]; return q && q[3] && (q[3].gap || q[3].on === 'river' && d !== -2); });
      spans.push({ grade: (p[2] || 0) / p[0], from: from, to: from + p[0], fall: R > 80 && p[2] / p[0] > -0.24 && !o.bridge && !o.lip && !o.gap && !near && o.on !== 'river' && o.on !== 'ice' && !o.half, clear: !(R < 50 || o.bridge || o.lip || o.gap || near || o.on === 'river' || o.half) }); from += p[0];
    });
    // A truck coming off a ledge has its wheels in the air, so nothing else to dodge there
    function steps(a, b, room) { return (st.faces || []).some(function (f) { return f[2] === 'ledges' && b > f[0] * len && a < f[1] * len + room; }); }
    // Just past a crest nobody can see what's coming, and a truck may well be in the air
    function blind(m) { return spans.some(function (p, i) { return i && spans[i - 1].grade - p.grade > 0.15 && m > p.from - 12 && m < p.from + 60; }); }
    function fits(a, b, what) { return !steps(a, b, what === 'fall' ? 42 : 55) && spans.every(function (p) { return p[what] || p.to <= a || p.from >= b; }); }
    for (i = 0; i < st.fallen; i++) for (var d = 0, want = 230 + (len - 480) * i / (st.fallen - 1 || 1); d < 260; d += 10) {
      var a = [want + d, want - d].filter(function (m) { return m > 170 && m < len - 190 && !blind(m) && (st.bare || []).every(function (b) { return m > b + 40 || m < b - 60; }) && fits(m - 6, m + 32, 'fall') && st.falls.every(function (f) { return Math.abs(f[0] - m) > 200; }); })[0];
      if (a) { a = Math.round(a); st.falls.push([a, side]); side = -side; break; }
    }
    st.falls.sort(function (a, b) { return a[0] - b[0]; });
    function free(m) { return !blind(m) && (st.bare || []).every(function (b) { return Math.abs(b - m) > 40; }) && fits(m - 8, m + 8, 'clear') && st.falls.every(function (f) { return m < f[0] - 26 || m > f[0] + 50; }) && st.things.every(function (t) { return Math.abs(t[0] - m) > 60; }); }
    for (i = 0; i < (st.elk || 0); i++) for (d = 0; d < 300; d += 10) if (free(Math.round(len * (0.45 + i * 0.3)) + d)) { st.things.push([Math.round(len * (0.45 + i * 0.3)) + d, 'elk', 0]); break; }
    for (var m = 250, n = 0; st.litter.length && m < len - 90; m += 10) if (free(m)) { st.things.push([m, st.litter[n % st.litter.length], n % 2 ? -0.62 : 0.62]); n++; m += 70; }
    // `pits`: potholes, about this many metres apart, where the road is plain and nothing else is happening
    if (st.pits) for (m = 130, n = 0; m < len - 60; m += st.pits + n * 7 % 19, n++) if (fits(m - 6, m + 6, 'clear') && st.things.every(function (t) { return Math.abs(t[0] - m) > 14; }) && st.falls.every(function (f) { return m < f[0] - 12 || m > f[0] + 36; })) st.things.push([m, 'pothole', [-0.3, 0.42, 0.05, -0.55, 0.25][n % 5]]);
    st.things.sort(function (a, b) { return a[0] - b[0]; }); return st;
  }
  window.HOT_LAY = { strew: strew, posts: posts, make: make, river: R }; // for daily.js and campaign.js, which make stages of their own
  // Each circuit is a race of its own: these stages in this order, with one overall place
  window.HOT_CIRCUITS = [
    { id: 'home-roads', name: 'Home Roads', about: 'Hills, hairpins and fords. The friendly one.', stages: ['cottonwood', 'elephant', 'rubicon'] },
    { id: 'high-country', name: 'High Country', about: 'Three passes. Up is hard, down is worse.', stages: ['imogene', 'engineer', 'ophir'] },
    { id: 'high-water', name: 'High Water', about: 'Rivers that take you with them.', stages: ['slate', 'medano', 'blackcanyon'] },
    { id: 'big-air', name: 'Big Air', about: 'Slickrock, with gaps to jump.', stages: ['fins', 'potato', 'poison'] },
    { id: 'deep-winter', name: 'Deep Winter', about: 'Powder, ice and a frozen lake.', stages: ['redcone', 'mirror', 'hagerman'] },
    { id: 'fire-mountain', name: 'Fire Mountain', about: 'Up a volcano, round the crater and out.', stages: ['cinder', 'devils', 'crater'] },
    { id: 'long-haul', name: 'The Long Haul', about: 'Dunes, canyon, snow, then night. Four stages.', stages: ['glamis', 'longcanyon', 'blackbear', 'dusy'] },
    { id: 'canyon-country', real: true, name: 'Canyon Country', about: 'Real trails around Moab, Utah. Four stages.', stages: ['elephant-trail', 'longcanyon-trail', 'fins-trail', 'poison-trail'] },
    { id: 'san-juans', real: true, name: 'The San Juans', about: 'Four real passes in Colorado, one after another.', stages: ['imogene-trail', 'engineer-trail', 'ophir-trail', 'blackbear-trail'] },
    { id: 'snow-line', real: true, name: 'Snow Line', about: 'Real Colorado roads, from the aspens up into the snow.', stages: ['slate-trail', 'redcone-trail', 'hagerman-trail'] },
    { id: 'granite-and-sand', real: true, name: 'Granite and Sand', about: 'Real trails: the Sierra, and the back of the dunes.', stages: ['medano-trail', 'rubicon-trail', 'dusy-trail'] },
    { id: 'old-diggings', name: 'The Old Diggings', about: 'Leaning mine towers, two ways round, and dust you can’t see through.', stages: ['canary', 'argument', 'mydust'] },
    { id: 'thin-ice', name: 'Thin Ice', about: 'One packed track, and a lake that’s had enough.', stages: ['secondgear', 'dontstop', 'breakup'] },
    { id: 'loose-ground', name: 'Loose Ground', about: 'Shelf roads under hills that won’t stay up. First one past gets the whole road.', stages: ['headsup', 'loosechange', 'gravity'] },
    { id: 'deep-trouble', name: 'Deep Trouble', about: 'Avalanche country. First one past gets the whole road.', stages: ['heavylid', 'shovel', 'seeyou'] },
    { id: 'scenic-route', name: 'The Scenic Route', about: 'A quiet Sunday drive in the country.', stages: ['sunday', 'leftfork', 'shortcut'] }
  ];
  return stages.filter(function (st) { return st.falls; }).map(posts);
})();
