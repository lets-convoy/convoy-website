// The rally's stages. `node games/no-way-back/tests/drive.js` drives them all, and says if one can't be driven or is too easy.
//   road: pieces of [metres, degrees it bends (right is +), metres it climbs, { on, half, bridge, wide, drop, wall }]. See road.js.
//     on: mud, sand, snow, ice, water or gravel, for that piece only. wide: half the road's width. drop: 1 a drop on the right, -1 on the left, 2 both, 0 none
  //     half: 1 or -1 puts the `on` ground on the right or left half only. bridge: a wooden one, over a gorge. wall: 1 canyon walls, 2 a snow shed, 0 none
  //   arches: [metres]: where a rock arch stands over the road
//   things: [metres from the start line, what, where: -1 is the left edge and 1 the right]. See THINGS in sim.js.
//   falls: [metres from the start line, side]: where half the road drops away in front of the leader. The other half always holds
//   calm: how much of their usual nerve the other racers have in the bends here
//   crumble: metres a second the road breaks up at, behind everyone. A stage without falls isn't ready to race yet, so it's left out
window.HOT_STAGES = (function () {
  'use strict';
  // S(metres, climb): a straight. B(radius at its tightest, degrees, climb): a bend. The length makes the radius come out right.
  function S(len, climb, o) { return [len, 0, climb || 0, o]; }
  function B(radius, deg, climb, o) { return [Math.round(radius * Math.abs(deg) * Math.PI / 135), deg, climb || 0, o]; }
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
    id: 'rubicon', name: 'Rubicon Springs', about: 'Cold fords, deep mud, and elk with nowhere to be.', look: 'forest', crumble: 15.5,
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
  return stages.filter(function (st) { return st.falls; }).map(posts);
})();
