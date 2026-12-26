// The rally's six stages. `node games/hot-seat/tests/drive.js` drives them all, and says if one can't be driven or is too easy.
//   road: pieces of [metres, degrees it bends (right is +), metres it climbs, { on, wide, drop }]. See road.js.
//     on: mud, sand, snow, ice, water or gravel, for that piece only. wide: half the road's width. drop: 1 a drop on the right, -1 on the left, 0 none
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
    id: 'rubicon', name: 'Rubicon Springs', about: 'Cold fords, deep mud, and elk with nowhere to be.', look: 'forest', limit: 172, silver: 165, gold: 158,
    road: [
      S(140,3,{wide:5}), B(55,60,3), S(80,-4), S(14,0,{on:'water'}), S(60,4), B(30,-95,4), S(100,2), B(40,70,0), B(40,-55,-2), S(90,-5),
      S(70,0,{on:'mud'}), B(26,110,4), S(80,5), B(90,-50,4), S(120,-6), S(24,-1,{on:'water'}), S(55,6), B(24,-120,7), S(90,3), B(60,55,0), B(35,-45,0,{on:'mud'}), B(28,75,2), S(90,-6),
      B(22,100,-5), S(80,-3), B(70,-90,-2), S(60,-2), S(28,0,{on:'water'}), S(80,5), B(45,-50,3), B(45,70,2), S(100,0), B(20,-130,-3), S(60,0), S(50,0,{on:'mud'}), B(50,80,4), S(110,0), B(110,-35,0), S(60,0)
    ],
    things: [
      [200, 'log', 0.6], [340, 'log', -0.6], [490, 'rock', 0.6], [660, 'log', 0.6], [780, 'log', -0.6], [920, 'elk', 0.1],
      [1070, 'log', 0.6], [1140, 'rock', -0.65], [1230, 'log', -0.6], [1400, 'rock', -0.65], [1470, 'log', 0.6], [1620, 'log', -0.6],
      [1760, 'rock', 0.65], [1880, 'elk', -0.2], [1960, 'log', 0.6], [2080, 'log', -0.6], [2200, 'rock', 0.65], [2300, 'log', 0.6],
      [2440, 'rock', -0.6], [2560, 'elk', 0], [2660, 'log', -0.6], [2750, 'log', 0.6],
      [1250, 'hay', -.9], [2335, 'hay', -.9]
    ]
  },
  {
    id: 'glamis', name: 'Glamis Dunes', about: 'What goes up will land eventually.', look: 'dunes', on: 'sand', sharp: 2, limit: 154, silver: 146, gold: 140,
    road: [
      S(100,0,{wide:6.5}), B(120,40,0), S(60,5.6), S(70,-6.3), B(80,-75,0), S(70,6.5), S(60,-5.4), S(60,0), B(60,85,3), B(60,-70,-3), S(90,4), S(55,5.1), S(65,-5.8), S(80,0),
      B(140,-45,0), S(55,5.1), S(60,-5.4), B(45,95,2), S(70,-2), B(100,-80,4), S(55,5.1), S(70,-6.3), S(50,0), B(75,70,0), B(38,-100,0), S(80,4), B(70,60,2), B(55,-90,0), S(70,3), B(90,50,-3), S(100,0)
    ],
    things: [
      [160, 'rock', -0.6], [430, 'rock', 0.6], [660, 'rock', -0.6], [900, 'rock', 0.6], [1160, 'rock', -0.6], [1270, 'rock', 0.6],
      [1530, 'rock', -0.6], [1700, 'rock', 0.6], [1980, 'rock', -0.6], [2200, 'rock', 0.6], [2450, 'rock', -0.6], [2590, 'rock', 0.6],
      [90, 'cone', .9], [95, 'cone', -.9], [2085, 'cone', -.9]
    ]
  },
  {
    id: 'blackbear', name: 'Black Bear Pass', about: 'The posts show where the road was last seen.', look: 'snow', on: 'snow', limit: 175, silver: 167, gold: 161,
    road: [
      S(130,6,{wide:5}), B(60,50,6), S(120,8), B(35,-90,6), S(80,8,{drop:1}), B(24,120,8,{drop:-1}), S(120,8,{drop:0}), B(24,-135,8,{drop:1}), S(60,4,{drop:0,on:'ice'}), B(50,60,5), B(70,-40,4), S(100,9), B(22,125,7,{drop:-1}), S(120,6,{drop:0}),
      B(100,-70,2), S(50,0,{on:'ice'}), B(45,-45,0), S(100,-4,{drop:-1,wide:4.5}), B(70,55,0), B(70,-45,0), S(80,-2,{on:'ice'}), B(30,95,-5,{drop:-1}), S(120,-10,{drop:0,wide:5}), B(26,-120,-7,{drop:1}), S(90,-8,{drop:0}), B(55,70,-6), B(55,-30,-4), S(80,-7,{on:'ice'}), S(50,-4), B(24,115,-6,{drop:-1}), S(110,-9,{drop:0}), B(80,-60,-5), S(140,-6)
    ],
    things: [
      [180, 'rock', 0.6], [380, 'rock', -0.6], [540, 'rock', 0.6], [745, 'rock', -0.6], [870, 'rock', 0.6], [1085, 'rock', -0.6],
      [1180, 'elk', 0], [1400, 'rock', -0.6], [1520, 'rock', 0.65], [1660, 'rock', -0.6], [1795, 'rock', 0.6], [2000, 'rock', -0.6],
      [2110, 'rock', 0.6], [2240, 'rock', -0.6], [2405, 'rock', 0.6], [2550, 'rock', -0.6]
    ]
  },
  {
    id: 'dusy', name: 'Dusy Ershim', about: 'All of it again, as far as your headlights go.', look: 'night', sharp: 2, limit: 179, silver: 171, gold: 164,
    road: [
      S(100,3,{wide:5}), B(60,60,4), B(30,-100,4), S(70,6,{on:'rock'}), B(22,120,7,{drop:-1}), S(80,4,{drop:0}), S(24,-2,{on:'water'}), S(50,4), B(45,-60,3), B(40,55,0), S(60,0,{on:'mud'}), B(28,-110,6), S(70,6), B(20,140,8,{drop:-1}), S(70,3,{drop:0}),
      B(70,-55,2,{on:'snow'}), B(35,-80,2,{on:'snow'}), S(50,0,{on:'ice'}), B(50,70,-4,{on:'snow'}), B(24,110,-6,{drop:-1}), S(80,-9,{drop:0}), B(100,-60,-3), S(55,5.2,{on:'sand'}), S(70,-6.4,{on:'sand'}), B(80,-60,0,{on:'sand'}),
      B(26,100,0), S(50,0), B(26,-95,0), S(80,-3,{drop:1,wide:4.5}), B(40,-70,-4,{drop:1}), S(70,-3,{drop:0,wide:5}), S(26,0,{on:'water'}), S(60,3), B(22,110,4), S(55,0), B(55,-50,0,{on:'mud'}), B(32,-70,0), S(70,-4), B(20,-100,-3,{drop:1}), S(90,-2,{drop:0}), B(75,75,0), S(68,0)
    ],
    things: [
      [150, 'rock', 0.6], [270, 'log', -0.6], [440, 'elk', 0], [520, 'rock', 0.65], [585, 'log', 0.6], [690, 'rock', -0.6],
      [775, 'log', 0.6], [940, 'elk', 0.1], [1040, 'rock', -0.6], [1180, 'rock', 0.6], [1240, 'log', -0.6], [1390, 'rock', 0.6],
      [1500, 'elk', 0], [1750, 'rock', -0.65], [1860, 'log', 0.6], [2000, 'elk', -0.1], [2110, 'rock', 0.6], [2210, 'log', -0.6],
      [2370, 'rock', 0.6], [2420, 'log', -0.6], [2540, 'rock', 0.6], [2670, 'elk', 0], [2735, 'log', -0.6], [2790, 'rock', 0.6]
    ]
  }
  ];
  return stages.filter(function (st) { return st.falls; }).map(posts);
})();
