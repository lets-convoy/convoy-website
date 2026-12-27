// The stages, and at the end the circuits that put them in order. `node games/no-way-back/tests/drive.js` drives them all, and says if one can't be driven or is too easy.
//   road: pieces of [metres, degrees it bends (right is +), metres it climbs, { on, half, bridge, flow, gap, lip, wide, drop, wall }]. See road.js.
//     on: mud, sand, snow, powder, ice, scree, water, river or gravel, for that piece only. wide: half the road's width. drop: 1 a drop on the right, -1 on the left, 2 both, 0 none
  //     half: 1 or -1 puts the `on` ground on the right or left half only. bridge: a wooden one, over a gorge. wall: 1 canyon walls, 2 a snow shed, 0 none
  //   arches: [metres]: where a rock arch stands over the road
//   things: [metres from the start line, what, where: -1 is the left edge and 1 the right]. See THINGS in sim.js.
//   falls: [metres from the start line, side]: where half the road drops away in front of the leader. The other half always holds
//   calm: how much of their usual nerve the other racers have in the bends here
//   haul: how hard hills pull. 0 is gentle, and 1.9 makes a steep climb a fight and the way down a handful. JUMP(gap) is a ramp, a gap and a landing
//   `more` makes a stage whose rocks, logs, elk and falls are laid out for it, clear of bends, crests, rivers and jumps:
//     fallen: how many falls. litter: what lies on the road. elk: how many. sharp: see road.js. bare: places in metres to keep clear
//   crumble: metres a second the road breaks up at, behind everyone. A stage without falls isn't ready to race yet, so it's left out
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
    things: [[125, 'hay', -0.9], [250, 'hay', 0.9], [258, 'hay', 0.9], [420, 'hay', -0.9], [610, 'elk', 0], [905, 'rock', 0.7], [1150, 'hay', 0.8], [1275, 'hay', -0.9], [1420, 'rock', -0.6], [1700, 'elk', 0.2], [1900, 'hay', -0.8], [1908, 'hay', -0.8], [2040, 'hay', 0.9], [2290, 'hay', 0.9]]
  },
  {
    id: 'elephant', name: 'Elephant Hill', about: 'Red rock, hairpins, and a long look down.', look: 'mesa', crumble: 15.5, calm: 0.94,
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
    id: 'rubicon', name: 'Rubicon Springs', about: 'Cold fords, deep mud, and elk somewhere in the fog.', look: 'forestfog', crumble: 15.5,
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
    id: 'longcanyon', name: 'Long Canyon', about: 'Down into the narrows, through the river, and out along the rim.', look: 'badlands', crumble: 16.5, calm: 0.95,
    falls: [[270, 1], [640, -1], [1080, 1], [1660, -1], [2176, 1], [2440, 1], [2848, -1]], arches: [85, 712, 1172, 2712],
    road: [
      S(150,4.1,{wide:5.5}), B(80,50,-4.1), S(90,-12.2), B(45,-70,-8.1,{wide:4.8}), S(60,-6.8,{wall:1}), B(34,60,-2.7), B(34,-65,-1.4), S(131,-2.7), B(38,80,0), S(70,0), S(26,0,{on:'water'}), S(40,1.4), B(36,-85,0), B(60,50,0), S(100,1.4),
      S(60,1.4,{wall:0,wide:6}), S(110,0,{on:'sand',half:1}), B(70,-60,1.4), S(110,0,{on:'sand',half:-1}), S(40,4.1,{wide:5}), B(26,115,13.5), S(80,10.8,{drop:-1}), B(24,-130,13.5,{drop:1}), S(80,9.5,{drop:0}), B(30,95,8.1),
      S(130,4.1,{drop:2}), B(90,-40,0), S(90,0,{drop:0,bridge:true}), S(70,0), B(32,-75,0), S(140,5.4,{drop:1}), B(60,60,-4.1,{drop:0}), S(60,-8.1), S(110,-6.8,{wall:1,wide:4.8}), B(48,-60,-4.1), S(80,-2.7), S(40,0,{wall:0,wide:5.5}), S(120,0)
    ],
    things: [[120, 'rock', 0.6], [205, 'rock', -0.6], [375, 'hay', 0.9], [500, 'rock', 0.6], [570, 'rock', -0.6], [735, 'rock', 0.6], [800, 'rock', -0.6], [945, 'rock', 0.6], [1010, 'rock', -0.6], [1180, 'rock', 0.6], [1360, 'rock', 0.6], [1540, 'rock', -0.6], [1822, 'rock', -0.6], [1985, 'rock', 0.6], [2110, 'rock', -0.6], [2285, 'rock', 0.6], [2352, 'rock', -0.6], [2545, 'rock', 0.6], [2690, 'rock', 0.6], [2790, 'rock', -0.6], [3000, 'rock', 0.6]]
  },
  {
    id: 'blackbear', name: 'Black Bear Pass', about: 'Over the top in the snow. The posts show where the road was last seen.', look: 'snow', on: 'snow', crumble: 15.5,
    falls: [[240, 1], [592, -1], [1100, 1], [1520, 1], [1960, -1], [2264, -1], [2888, 1]],
    road: [
      S(140,11.2,{wide:5}), B(60,50,7.5), S(110,15), B(35,-90,8.8), S(90,12.5,{drop:1}), B(26,120,11.2,{drop:-1}), S(110,15,{drop:0}), B(26,-130,11.2,{drop:1}), S(50,3.8,{drop:0}), S(96,2.5,{on:'gravel',wall:2,drop:1}), S(40,0,{wall:0}), B(55,55,5,{drop:0}), S(70,0,{on:'ice'}),
      S(80,11.2), B(26,120,8.8,{drop:-1}), S(100,8.8,{drop:0}), B(100,-60,2.5), S(120,1.2,{drop:2}), S(60,0,{on:'ice',drop:0}), B(48,-50,-2.5), S(100,-11.2), S(72,-1.2,{bridge:true}), S(50,-2.5), B(70,55,-5), S(104,-8.8,{on:'gravel',wall:2,drop:-1}), S(40,-3.8,{wall:0}),
      B(30,95,-8.8,{drop:-1}), S(120,-17.5,{drop:0}), B(28,-115,-10,{drop:1}), S(90,-12.5,{drop:0}), B(55,65,-7.5), S(60,-7.5), S(80,-7.5,{on:'ice'}), S(50,-5), B(28,110,-8.8,{drop:-1}), S(110,-13.8,{drop:0}), B(80,-60,-6.2), S(140,-7.5)
    ],
    things: [[110, 'rock', 0.6], [180, 'rock', -0.6], [362, 'rock', -0.6], [440, 'rock', -0.6], [645, 'rock', 0.6], [768, 'rock', -0.6], [968, 'rock', 0.6], [1290, 'rock', -0.6], [1420, 'elk', 0], [1675, 'rock', 0.6], [1770, 'rock', -0.6], [2136, 'rock', 0.6], [2325, 'rock', 0.6], [2460, 'rock', -0.6], [2555, 'rock', 0.6], [2622, 'elk', 0], [2760, 'rock', -0.6], [2945, 'rock', 0.6], [3030, 'rock', -0.6], [3140, 'rock', 0.6]]
  },
  {
    id: 'dusy', name: 'Dusy Ershim', about: 'All of it again, as far as your headlights go.', look: 'night', sharp: 2, crumble: 14.5,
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
  function more(id, name, about, look, o, road) { var st = { id: id, name: name, about: about, look: look, things: [], falls: [], haul: 1.9, sharp: 4, road: road }; Object.keys(o).forEach(function (k) { st[k] = o[k]; }); stages.push(strew(st)); }

  // ---------- High Country: up over the tundra, along the shelf, and straight down the other side ----------
  more('imogene', 'Imogene Pass', 'Straight up. Get a run at it.', 'alpine', { calm: 0.91, bare: [1938], crumble: 14, litter: ['rock', 'rock', 'log'], fallen: 5, elk: 1 }, [
    S(140,10,{wide:5.5}), B(70,55,8), S(90,24), B(30,-95,10,{drop:1}), S(120,38,{drop:0}), S(40,2), B(26,125,12,{drop:-1}), S(110,34,{drop:0,on:'scree'}), B(28,-120,12,{drop:1}), S(100,31,{on:'scree'}), B(60,40,6,{drop:0}),
    S(90,30), S(60,2,{drop:2}), B(90,-50,-4), S(110,-34,{drop:0}), B(30,100,-10,{drop:-1}), S(120,-36,{on:'scree',drop:0}), B(26,-125,-12,{drop:1}), S(110,-30,{drop:0}), S(24,0,{on:'water'}), S(70,20), B(40,80,4), S(130,-32), B(55,-70,-8,{drop:1}), S(110,-22,{drop:0}), B(90,50,-4), S(130,0)
  ]);
  more('engineer', 'Engineer Pass', 'The road along the top. Some of it is missing, and some is in cloud.', 'summitcloud', { calm: 0.89, bare: [867], crumble: 15.5, litter: ['rock'], fallen: 5 }, [
    S(130,20,{wide:5.5}), B(50,-70,10,{drop:1}), S(100,24,{drop:0,on:'scree'}), B(45,75,8), S(90,4,{drop:2,wide:6}), ...JUMP(14, 0.2, 3), S(110,-6,{drop:0}), B(100,-45,-3), S(70,-18), S(80,24), B(80,60,4), S(100,6), B(46,-90,-6,{drop:1}),
    S(90,-28,{on:'scree',drop:0}), S(100,30), B(60,60,4,{drop:2}), S(70,2), ...JUMP(16, 0.22, 3), S(120,-10,{drop:0}), S(60,-2), B(90,-70,-6), S(110,-34), B(30,105,-9,{drop:-1}), S(120,-34,{on:'scree',drop:0}), B(50,-60,-6), S(140,-6)
  ]);
  more('ophir', 'Ophir Pass', 'All the way down on loose rock, after dark. The brakes will have opinions.', 'talusnight', { on: 'scree', calm: 0.88, bare: [1110, 1860], crumble: 14.5, litter: ['rock'], fallen: 5 }, [
    S(120,14,{wide:5.5}), B(60,50,4), S(80,-22), B(32,-110,-10,{drop:1}), S(120,-40,{drop:0}), B(34,130,-12,{drop:-1}), S(100,-32,{drop:0}), B(26,-135,-12,{drop:1}), S(120,-40,{drop:0}), B(50,70,-6), S(90,18,{on:'gravel'}), S(60,-16), S(50,-6),
    B(36,-90,-10,{drop:1}), S(130,-44,{drop:0}), B(28,120,-12,{drop:-1}), S(110,-36,{drop:0}), B(28,-125,-12,{drop:1}), S(70,-10,{drop:0}), ...JUMP(12, 0.18, 4), S(60,-16), B(60,80,-8), S(130,-38), B(70,-60,-8), S(80,-10,{on:'gravel'}), B(90,40,-2,{on:'gravel'}), S(120,0,{on:'gravel'})
  ]);

  // ---------- High Water: rivers that take you with them ----------
  more('slate', 'Slate River', 'Five crossings in the morning fog. Keep to the pale water.', 'aspenfog', { calm: 0.9, bare: [1987], crumble: 14, litter: ['log', 'rock'], fallen: 4, elk: 1 }, [
    S(140,4,{wide:6}), B(80,50,-4), S(60,-10), R(46,1,2), S(60,12), B(40,-80,6), S(100,8), B(60,60,-6), S(80,-16), R(44,-1,-2.4), S(70,14), B(35,90,8,{drop:-1}), S(90,16,{drop:0}), B(35,-95,-4,{drop:1}), S(90,-24,{drop:0}), R(44,1,2.6), S(50,4),
    B(70,-50,2), S(110,6), B(45,85,-6), S(80,-14), R(50,-1,-2.6), S(70,16), B(50,-75,6), S(90,12), S(80,-22), B(90,40,-2), S(40,-4), R(50,1,3), S(60,10), B(60,-60,2), S(130,0)
  ]);
  more('medano', 'Medano Creek', 'Half beach, half river, and nobody knows which half.', 'creek', { on: 'sand', calm: 0.92, bare: [2280, 1160, 2168, 577], crumble: 13.5, litter: ['log', 'rock'], fallen: 4, sharp: 3 }, [
    S(130,2,{wide:7}), B(110,45,0), S(70,12), S(70,-13), R(60,-1,-2), S(60,2), B(32,-85,2), S(60,11), S(60,-12), R(50,1,2.4), S(30,0), R(50,-1,-2.4), S(60,6), B(80,70,2,{on:'gravel'}), S(90,20,{on:'gravel'}), S(80,-20), B(50,-90,0,{on:'gravel'}),
    S(70,3), R(70,1,2), S(70,10), B(100,60,4), S(70,14), S(70,-18), R(50,-1,-3), S(20,0), R(50,1,3), S(70,8), B(30,-90,4), S(80,16), S(90,-20), B(90,60,0), S(130,0)
  ]);
  more('blackcanyon', 'Black Canyon', 'The river has the canyon floor. You can have it when it’s finished.', 'storm', { calm: 0.92, crumble: 13.5, litter: ['rock', 'log'], fallen: 4 }, [
    S(120,4,{wide:5.5}), B(50,-60,-6), S(110,-36), B(30,110,-10,{drop:-1}), S(100,-32,{drop:0}), B(30,-105,-8,{drop:1}), S(70,-6,{drop:0,wall:1}), R(48,1,2.8), S(60,2), B(45,70,0), S(60,0,{on:'mud',half:-1}), B(45,-75,0), R(50,-1,-3), S(70,2), B(60,60,2,{on:'mud'}), S(60,3),
    R(56,1,2.6), S(50,4,{wall:0}), B(32,-100,10,{drop:1}), S(100,34,{drop:0}), B(28,115,12,{drop:-1}), S(100,32,{drop:0,on:'mud',half:1}), S(72,0,{bridge:true}), S(50,2), B(60,-70,-4), S(120,-36), B(50,65,-6), S(40,-4), R(44,-1,-3), S(60,8), S(130,0)
  ]);

  // ---------- Big Air: slickrock fins with gaps between them ----------
  more('fins', 'Fins and Things', 'Up a fin, off the end, onto the next one.', 'slickrock', { on: 'rock', calm: 0.88, bare: [1300, 330, 1390], crumble: 16.5, litter: ['rock'], fallen: 4, sharp: 3 }, [
    S(130,4,{wide:6}), B(80,50,4), S(60,16), S(80,-10), ...JUMP(12, 0.2, 2), S(100,0), B(60,-90,0), S(60,18,{drop:2}), S(60,4), ...JUMP(16, 0.2, 3), S(70,-12,{drop:0}), B(70,80,2), S(100,6), S(50,14), S(50,-14), S(50,14), S(60,-16), S(80,0), B(46,-100,2),
    S(80,20), S(70,2), ...JUMP(20, 0.24, 4), S(80,-14), B(60,70,0), S(120,10,{on:'sand'}), B(90,-60,4), S(60,16), S(40,0), ...JUMP(16, 0.2, 3), S(80,-10), B(60,60,-4), S(130,0)
  ]);
  more('potato', 'Potato Salad Hill', 'Short, steep and famous for the noises trucks make on it.', 'redrock', { on: 'rock', calm: 0.9, bare: [1047, 1998], crumble: 14, litter: ['rock'], fallen: 5, sharp: 3 }, [
    S(140,2,{wide:6}), S(60,24), S(40,0), S(60,-22), B(40,80,0), S(70,4), S(70,30), S(70,0), B(30,-110,-8,{drop:1}), S(70,-26,{drop:0}), S(60,2,{on:'sand'}), B(60,60,2), S(80,34), S(30,0), S(80,-32), B(28,115,0), S(90,6),
    S(60,24), ...JUMP(12, 0.16, 5), S(60,-18), B(35,-100,0), S(80,4,{on:'sand',half:1}), S(70,30), S(60,2), B(45,-60,2,{drop:2}), S(70,2), B(45,70,-4), S(90,-36,{drop:0}), B(70,50,-2), S(60,22), S(60,-22), S(40,0), B(50,-60,0), S(140,0)
  ]);
  more('poison', 'Poison Spider Mesa', 'It ends with a jump. Everything else is a run-up.', 'dusk', { on: 'rock', calm: 0.95, bare: [1297], crumble: 15.5, litter: ['rock'], fallen: 5, arches: [], sharp: 4 }, [
    S(120,10,{wide:5.5}), B(40,85,8), S(100,30), B(26,-130,10,{drop:1}), S(100,30,{drop:0}), B(26,130,10,{drop:-1}), S(90,26,{drop:0}), B(50,-70,4), S(110,6,{on:'sand'}), S(60,4,{drop:2}), ...JUMP(16, 0.2, 2), S(80,-4), B(60,-65,0,{drop:0}), S(80,16), S(80,-20,{on:'sand'}),
    B(40,95,2), S(100,8,{wall:1}), B(45,-75,4), S(70,4,{wall:0}), B(60,60,4,{drop:1}), S(110,20,{drop:0}), B(40,-80,0), S(140,-10,{wide:6.5}), ...JUMP(26, 0.28, 8), S(100,-26), B(90,45,-4), S(140,0)
  ]);

  // ---------- Deep Winter: powder, ice, and hills that want neither ----------
  more('redcone', 'Red Cone', 'Deep powder on one side, a deep drop on the other.', 'powder', { on: 'snow', calm: 0.88, crumble: 12.5, litter: ['rock', 'log'], fallen: 5, elk: 1 }, [
    S(140,8,{wide:6}), B(70,55,6), S(90,16,{on:'powder',half:1}), B(40,-85,8), S(110,26), S(60,2), B(34,105,8,{drop:-1}), S(100,24,{drop:0}), S(80,2,{on:'powder',half:-1}), B(36,-100,8,{drop:1}), S(90,22,{drop:0}), B(80,50,2), S(110,2,{drop:2}), S(50,-2,{on:'ice'}),
    S(110,-26,{drop:0}), B(45,80,-6), S(90,-14,{on:'powder',half:1}), B(40,-95,-8,{drop:1}), S(110,-28,{drop:0}), B(40,90,-8,{drop:-1}), S(80,-10,{drop:0,on:'powder',half:-1}), S(60,14), B(60,-65,0), S(100,-22), B(80,50,-4), S(130,0)
  ]);
  more('mirror', 'Mirror Lake', 'Straight across, before it thaws. It’s thawing.', 'frozen', { on: 'snow', calm: 0.95, bare: [698], crumble: 13.5, litter: ['log', 'rock'], fallen: 4 }, [
    S(130,-4,{wide:6}), B(60,-60,-6), S(90,-20), B(50,70,-4), S(60,-4), S(110,0,{on:'ice',wide:9}), B(120,50,0,{on:'ice'}), S(60,2,{on:'ice'}), ...JUMP(10, 0.14, 1.5), S(60,0,{on:'ice'}), B(120,-65,0,{on:'ice'}), S(90,0,{on:'ice'}), R(48,1,1.6), S(50,3,{wide:6}), B(45,85,8), S(110,24),
    B(36,-95,6,{drop:1}), S(90,20,{drop:0}), S(60,2,{on:'powder',half:1}), B(45,-60,-4), S(110,-28), B(50,85,-6), S(70,-6), S(80,0,{on:'ice',wide:9}), R(46,-1,-1.8), B(110,-60,0,{on:'ice'}), S(60,2,{on:'ice'}), ...JUMP(12, 0.15, 1.5), S(70,0,{on:'ice'}), S(60,8,{wide:6}), B(80,45,2), S(130,0)
  ]);
  more('hagerman', 'Hagerman Pass', 'After dark, in a blizzard, over the top. Whose idea was this?', 'blizzard', { on: 'snow', calm: 0.92, bare: [1408, 1868, 2060, 2130], crumble: 12.5, litter: ['rock', 'log'], fallen: 5, elk: 1 }, [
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

  // `litter`: what lies about. `fallen`, `elk`: how many. `bare`: metres where something in the way was more than unlucky
  // Lays out rocks and falls: the same every time, evenly along the road, and never where there'd be no way past them
  function strew(st) {
    var from = 0, spans = [], len = st.road.reduce(function (a, p) { return a + p[0]; }, 0), side = 1, i;
    st.road.forEach(function (p, i) {
      var o = p[3] || {}, R = p[1] ? p[0] * 135 / Math.abs(p[1]) / Math.PI : 999, near = [-2, -1, 1].some(function (d) { var q = st.road[i + d]; return q && q[3] && (q[3].gap || q[3].on === 'river' && d !== -2); });
      spans.push({ grade: (p[2] || 0) / p[0], from: from, to: from + p[0], fall: R > 80 && p[2] / p[0] > -0.24 && !o.bridge && !o.lip && !o.gap && !near && o.on !== 'river' && o.on !== 'ice' && !o.half, clear: !(R < 50 || o.bridge || o.lip || o.gap || near || o.on === 'river' || o.half) }); from += p[0];
    });
    // Just past a crest nobody can see what's coming, and a truck may well be in the air
    function blind(m) { return spans.some(function (p, i) { return i && spans[i - 1].grade - p.grade > 0.15 && m > p.from - 12 && m < p.from + 60; }); }
    function fits(a, b, what) { return spans.every(function (p) { return p[what] || p.to <= a || p.from >= b; }); }
    for (i = 0; i < st.fallen; i++) for (var d = 0, want = 230 + (len - 480) * i / (st.fallen - 1 || 1); d < 260; d += 10) {
      var a = [want + d, want - d].filter(function (m) { return m > 170 && m < len - 190 && !blind(m) && (st.bare || []).every(function (b) { return m > b + 40 || m < b - 60; }) && fits(m - 6, m + 32, 'fall') && st.falls.every(function (f) { return Math.abs(f[0] - m) > 200; }); })[0];
      if (a) { a = Math.round(a); st.falls.push([a, side]); side = -side; break; }
    }
    st.falls.sort(function (a, b) { return a[0] - b[0]; });
    function free(m) { return !blind(m) && (st.bare || []).every(function (b) { return Math.abs(b - m) > 40; }) && fits(m - 8, m + 8, 'clear') && st.falls.every(function (f) { return m < f[0] - 26 || m > f[0] + 50; }) && st.things.every(function (t) { return Math.abs(t[0] - m) > 60; }); }
    for (i = 0; i < (st.elk || 0); i++) for (d = 0; d < 300; d += 10) if (free(Math.round(len * (0.45 + i * 0.3)) + d)) { st.things.push([Math.round(len * (0.45 + i * 0.3)) + d, 'elk', 0]); break; }
    for (var m = 250, n = 0; m < len - 90; m += 10) if (free(m)) { st.things.push([m, st.litter[n % st.litter.length], n % 2 ? -0.62 : 0.62]); n++; m += 70; }
    st.things.sort(function (a, b) { return a[0] - b[0]; }); return st;
  }
  // Each circuit is a race of its own: these stages in this order, with one overall place
  window.HOT_CIRCUITS = [
    { id: 'home-roads', name: 'Home Roads', about: 'Hills, hairpins and fords. The friendly one.', stages: ['cottonwood', 'elephant', 'rubicon'] },
    { id: 'high-country', name: 'High Country', about: 'Three passes. Up is hard, down is worse.', stages: ['imogene', 'engineer', 'ophir'] },
    { id: 'high-water', name: 'High Water', about: 'Rivers that take you with them.', stages: ['slate', 'medano', 'blackcanyon'] },
    { id: 'big-air', name: 'Big Air', about: 'Slickrock, with gaps to jump.', stages: ['fins', 'potato', 'poison'] },
    { id: 'deep-winter', name: 'Deep Winter', about: 'Powder, ice and a frozen lake.', stages: ['redcone', 'mirror', 'hagerman'] },
    { id: 'fire-mountain', name: 'Fire Mountain', about: 'Up a volcano, round the crater and out.', stages: ['cinder', 'devils', 'crater'] },
    { id: 'long-haul', name: 'The Long Haul', about: 'Dunes, canyon, snow, then night. Four stages.', stages: ['glamis', 'longcanyon', 'blackbear', 'dusy'] }
  ];
  return stages.filter(function (st) { return st.falls; }).map(posts);
})();
