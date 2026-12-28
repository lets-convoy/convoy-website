// The campaign: twenty stages in five legs, from a country lane to the worst road there is. No page access, so scripts can drive it.
//   HOT_CAMPAIGN.legs     [{ id, name, about, grade, stages: [ids] }], in order
//   HOT_CAMPAIGN.stages   the stages, made the same way as those in stages.js, whose `make` explains the options
// These have ids of their own, even where they borrow a road from stages.js, because worn surfaces drive differently and that would spoil old times.
// Roads marked as trails follow real ones, from public surveys: see track-credits.md. Their order is ours: roughly how hard drivers say each is, then how hard the scripts find it.
//   faces: [from, to, how it's worn], in shares of the stage. step: how high the ledges are, in metres. pits: about how far apart potholes are
// `node games/no-way-back/tests/campaign.js` drives it all, and checks that it gets harder.
window.HOT_CAMPAIGN = (function () {
  'use strict';
  var S = window.CONVOY_ROAD.S, B = window.CONVOY_ROAD.B, JUMP = window.CONVOY_ROAD.JUMP, LAY = window.HOT_LAY, R = LAY.river, stages = [];
  function add(id, name, about, look, o, road) { var st = LAY.posts(LAY.make(id, name, about, look, o, road)); st.trail = true; stages.push(st); }
  // A road from stages.js, with a different surface and maybe different weather
  function again(id, from, o) {
    var st = window.HOT_STAGES.filter(function (s) { return s.id === from; })[0], all = { fallen: 0, litter: [], things: st.things.filter(function (t) { return t[1] !== 'post'; }), falls: st.falls.slice(), arches: st.arches, haul: st.haul, sharp: st.sharp, on: st.on, calm: st.calm, crumble: st.crumble, after: st.after, elk: 0 };
    Object.keys(o).forEach(function (k) { all[k] = o[k]; }); add(id, st.name, o.about || st.about, o.look || st.look, all, st.road); stages[stages.length - 1].trail = false;
  }

  again('camp-cottonwood', 'cottonwood', { faces: [[0.1, 0.35, 'cracked'], [0.55, 0.8, 'cracked']], pits: 110, calm: 0.84, about: 'A country lane that has seen better days. So have you.' });
  again('camp-staircase', 'elephant', { faces: [[0.08, 0.4, 'cracked'], [0.5, 0.75, 'washboard'], [0.75, 0.95, 'cracked']], pits: 90, calm: 0.79 });
  again('camp-crater', 'crater', { faces: [[0.05, 0.6, 'cracked'], [0.7, 0.95, 'stones']], pits: 60, calm: 0.9 });
  // TRAILS BEGIN
  add('camp-slate', 'Slate River, the easy end', 'Aspens, a level road and a bit of a rattle.', 'aspens', { faces: [[0.12, 0.4, 'washboard'], [0.62, 0.9, 'cracked']], pits: 90, litter: ['hay', 'log'], fallen: 3, calm: 0.86, crumble: 13.5, keen: 1 }, [
    S(110,-22.8,{wide:6}), S(105,-21.5,{drop:-1}), S(105,-19.2), S(105,-6.1), B(27,-179,-5.5,{drop:0}), B(130,9,-1.6,{drop:1}), S(89,-4.2), B(130,11,-2.1), S(123,-3.9), S(123,-5.4), S(123,-9.2), B(130,-10,-2.5), S(101,-13.3), S(101,-9),
    S(101,-6.9), S(101,-0.9), B(130,-15,-0.7,{drop:0}), S(56,-0.1), S(24,0,{on:'water'}), S(56,-0.1), B(130,29,-1), S(51,-4.1), B(130,-16,-2.6), S(60,-2.3), B(130,-10,-2.5), S(26,-2), B(78,-20,-3), B(52,30,-0.9),
    S(85,1.9), B(125,25,-6.6), S(20,-2.5), B(130,-15,-4.3), B(79,29,-3.1), B(31,-67,-4.5), B(27,100,-9.7), B(130,-15,-7.1), S(69,-16.6), B(84,-28,-9.2), S(60,-14.2), S(70,0)
  ]);
  add('camp-medano', 'Medano Creek, upstream', 'Soft sand, and wet feet before breakfast.', 'creek', { faces: [[0.36, 0.5, 'washboard'], [0.74, 0.9, 'ruts']], litter: ['log', 'rock'], fallen: 4, calm: 0.86, crumble: 13, on: 'sand', keen: 1 }, [
    S(110,3.7,{wide:6}), B(52,-30,2.1), B(86,18,2.2), S(14,0.8), B(76,30,2.7), S(16,1.4), B(124,-25,7.2), S(65,6.1), B(27,54,4.1), B(47,-32,4.5), S(46,3.9), B(130,23,5.2), S(70,1.5), B(130,-22,-3.3),
    S(48,-1.5), B(130,12,0.8), S(145,7.2), B(107,-29,4.7), B(59,50,5.2), S(15,1.1), B(130,-19,2.9), S(32,0.8), S(24,0,{on:'water'}), S(32,0.8), B(106,22,-0.8,{on:'gravel'}), B(57,-40,1.4,{on:'gravel'}), S(150,12,{on:'gravel'}), B(130,-15,3.1,{on:'gravel'}),
    S(103,8.9,{on:'gravel'}), B(130,-35,11.1,{on:'gravel'}), B(50,58,5.4), S(64,2.8), B(130,-13,-0.8), S(29,0), R(44,1,2), S(29,0), B(130,15,5.1), S(59,9.6), B(130,-25,5.6), S(79,3.5), B(130,28,2.9), S(129,6.3),
    B(73,-32,4.4), S(21,1.8,{on:'gravel'}), B(27,35,1.1,{on:'gravel'}), B(30,-26,0.4,{on:'gravel'}), S(85,0.3,{on:'gravel'}), S(85,-0.5,{on:'gravel'}), B(130,-14,1.8,{on:'gravel'}), S(43,3.4,{on:'gravel'}), B(130,24,6.4,{on:'gravel'}), S(76,2.8,{on:'gravel'}), B(62,-37,4.3,{on:'gravel'}), B(130,14,4.4), S(19,0.1), B(27,78,-1.5),
    B(27,-102,3.7), B(32,46,3.7), S(32,3.6), B(28,28,1.5), S(60,3.6), S(70,0)
  ]);
  add('camp-ophir', 'Ophir Pass, the west side', 'Down an old wagon road that nobody has swept.', 'talus', { faces: [[0.08, 0.36, 'washboard'], [0.36, 0.74, 'stones'], [0.8, 0.95, 'cracked']], pits: 100, litter: ['rock'], fallen: 4, calm: 0.9, crumble: 14, keen: 1 }, [
    S(110,-11.7,{wide:5.5}), B(123,-18,-10.9,{drop:1}), S(51,-15.7), B(130,15,-8.3), S(48,-13.2), B(130,-19,-8.9), S(74,-14.9,{drop:0}), B(130,-24,-20.8), S(45,-9.9), B(39,72,-9.8), B(42,-37,-5.7), S(23,-3.8), B(90,-17,-6.4), B(71,22,-5.8),
    S(87,-13.7), S(87,-17.6), B(130,18,-7), S(96,-12.8), S(96,-12.2), S(96,-13.5), B(130,16,-8), S(39,-10), B(78,-39,-15), S(21,-0.6), B(130,14,2.7), S(81,-3.3), B(125,-25,-8.1), S(16,-2.3),
    B(48,-47,-5.2), B(27,100,3.7,{on:'scree'}), B(29,-50,2,{on:'scree'}), S(90,-8.1,{on:'scree'}), B(130,21,-12.1,{on:'scree'}), S(61,-12.9,{on:'scree'}), B(48,-47,-6.8,{on:'scree'}), B(35,78,0.2,{on:'scree'}), S(17,-0.1,{on:'scree'}), B(130,-23,-9.8,{on:'scree'}), S(106,-22.5,{on:'scree'}), S(106,-10.1), S(106,-12.3), S(106,-8.9),
    B(130,-27,-6.4), S(31,-2.8), B(39,56,-3.6), S(14,-2.1), B(130,-12,-6.6), S(44,-6.4), B(130,-11,-5.2), S(128,-14.7), S(128,-16), B(88,-26,-2.8), B(76,-31,-3.9), S(60,-9.7), S(70,0)
  ]);
  add('camp-hagerman', 'Hagerman Pass, the old grade', 'A railroad once. The last train left long ago.', 'aspenfog', { faces: [[0.1, 0.44, 'ruts'], [0.47, 0.55, 'stones'], [0.7, 0.95, 'ruts']], litter: ['log', 'rock'], fallen: 4, elk: 1, calm: 0.9, crumble: 13.5, keen: 1 }, [
    S(110,-10.2,{wide:5.5}), B(51,-71,-12.2), S(37,-5.1), B(28,-140,-11.1), S(79,-9.1), B(82,37,-8.8), S(19,-2.2), B(130,-16,-4.5), B(27,162,-8.8), S(133,0), B(121,-26,0.2), S(29,-1.4), B(130,9,-1.7), S(105,-8.2),
    B(130,-27,-8.2), S(73,-6.6), B(130,17,-2.3), S(86,-5.1), S(86,-3.4), B(130,-15,-1.7), S(53,-0.6), S(24,0,{on:'water'}), S(53,-0.6), B(130,21,-1.2), S(127,-4.1), S(127,-13.2,{on:'mud',half:1}), B(130,10,-1.6), S(87,-3.7,{on:'mud',half:1}),
    B(130,12,-1.4), S(103,-4.8,{on:'mud',half:1}), S(103,-4.4,{on:'mud',half:1}), S(103,-4.6), S(103,-5.5), S(103,-3.1), S(103,-2.3), B(130,-14,-0.9), B(44,-78,-2.3), S(18,-0.8), B(130,-23,-3.7), S(70,-2.8), B(130,-23,-3.6), S(51,-1.8),
    B(130,-22,-3.5), S(107,-4.8), S(70,0)
  ]);
  add('camp-longcanyon', 'Long Canyon, going up', 'Straight up through baked, broken clay.', 'badlands', { faces: [[0.05, 0.5, 'cracked'], [0.5, 0.6, 'ruts'], [0.75, 0.97, 'cracked']], pits: 75, litter: ['rock'], fallen: 4, calm: 0.85, crumble: 14 }, [
    S(110,3.5,{wide:5.5}), B(130,21,7.5), S(67,8.6), B(130,-13,5.5), S(49,3.3), B(130,-21,-0.2), S(147,7.3), B(130,27,5.4), S(51,2.8), S(24,0,{on:'water'}), S(51,2.8), S(102,5), B(130,-9,1.6), S(84,4.2),
    S(84,3), B(130,-12,2.1), S(48,2.1), B(130,-9,1.4), S(96,8.4), B(130,44,22.3), S(124,12.3), B(130,-17,1), S(50,0.7), B(108,48,11.8,{on:'sand'}), S(146,31.9,{on:'sand'}), B(130,-20,7.3,{drop:1,on:'sand'}), S(49,8.6,{on:'sand'}), B(130,14,4.8),
    S(104,10), B(130,-10,6.1), S(14,2.6), B(27,-161,18.8,{drop:0}), S(82,14.1,{drop:-1}), B(94,25,9.3), B(27,153,24,{drop:1}), B(130,-18,8.5), S(46,13.7), B(130,-17,9.2), S(60,15.6,{drop:0}), S(70,0)
  ]);
  add('camp-fins', 'Fins and Things, the far loop', 'Bare sandstone, in steps. The truck does the rest.', 'slickrock', { faces: [[0.06, 0.094, 'ledges'], [0.13, 0.164, 'ledges'], [0.2, 0.234, 'ledges'], [0.42, 0.454, 'ledges'], [0.49, 0.524, 'ledges'], [0.56, 0.594, 'ledges'], [0.63, 0.664, 'ledges'], [0.7, 0.734, 'ledges'], [0.77, 0.804, 'ledges'], [0.84, 0.874, 'ledges'], [0.91, 0.944, 'ledges']], step: 0.24, litter: ['rock'], fallen: 6, calm: 0.89, crumble: 14, on: 'rock', keen: 1 }, [
    S(110,0.3,{wide:5.5}), B(77,-28,1.4), B(27,114,7.1), S(17,1.8), B(108,-29,5.5), B(95,-24,3.2), S(14,1), B(40,38,2.3), B(36,-42,1.6), B(27,63,1.6), B(71,-33,3.4), S(65,9.4), B(54,42,5.8), B(38,-57,6.9),
    S(54,10.7), B(106,15,3.9), B(27,-40,-0.6), B(27,115,-3.3), S(36,-2.3), B(70,-43,-3.7,{on:'sand'}), B(39,71,-2.7,{on:'sand'}), S(24,-1,{on:'sand'}), B(27,-77,0.7,{on:'sand'}), B(83,19,5.1,{on:'sand'}), S(14,2.1,{on:'sand'}), B(72,32,3.5,{on:'sand'}), B(130,-18,-1.3,{on:'sand'}), S(66,0.1),
    B(46,63,0.5), S(14,-0.6), B(27,54,-2.9), B(27,-127,-7.3), S(110,-0.2), B(36,-60,-0.6), B(48,61,5.2), S(52,3.7), ...JUMP(12, 0.2, 2), S(22,1.6), B(111,14,1.3), B(27,-98,-2.2), B(27,127,-3.2), B(112,-42,2.4),
    S(109,4.1), S(109,8.8), B(130,-17,2.9), S(58,1.7), B(130,10,-0.1), S(38,-0.2), B(130,30,2.1), S(21,1.6), B(130,-21,5.4), S(149,9.7), B(55,-28,7), B(64,24,5.8), S(74,7.8), B(130,-18,4.4),
    S(60,8.3), S(70,0)
  ]);
  add('camp-engineer', 'Engineer Pass, bottom to top', 'Up, and up, with weather on the way.', 'storm', { faces: [[0.05, 0.28, 'washboard'], [0.34, 0.62, 'ruts'], [0.65, 0.95, 'stones']], pits: 90, litter: ['rock'], fallen: 5, calm: 0.9, crumble: 12.5, keen: 1 }, [
    S(110,8.8,{wide:5.2}), B(32,-33,4.6,{drop:-1}), B(27,145,20.5), B(65,35,9,{drop:1}), B(36,-89,7.5,{drop:0}), S(119,13.6), B(130,9,3.5), S(100,12.9), B(130,17,4.8), S(107,14.1), B(130,17,4.2), B(111,-21,3.8), S(25,2.8), S(24,0,{on:'water'}),
    S(25,2.8), B(130,28,9.6), S(119,22.5), B(130,12,7.4), S(134,23.3), B(71,-32,4.3), B(95,41,9), B(130,-15,3.3), B(130,17,0.3), S(46,1.9), B(30,-69,3.7), B(46,48,5,{drop:1}), S(83,16.9), S(83,13.5,{drop:0}),
    B(126,19,6.8), B(27,-146,20.6), B(27,140,19.3), S(103,16.1,{on:'scree'}), B(93,-33,13.3,{on:'scree'}), S(29,4.7,{on:'scree'}), B(130,9,4.3,{on:'scree'}), S(86,12.5,{on:'scree'}), S(86,13.6,{on:'scree'}), B(130,10,6.4,{on:'scree'}), S(37,6.2,{drop:1,on:'scree'}), B(130,-18,6.2,{on:'scree'}), B(72,32,4.5,{on:'scree'}), S(25,1.5,{on:'scree'}),
    B(70,-33,1.7,{on:'scree'}), B(130,14,5.8,{on:'scree'}), S(91,20.6,{on:'scree'}), B(99,-24,7.5,{on:'scree'}), B(27,-113,11.7,{drop:0}), B(27,117,15.4), B(27,-138,15.5), S(60,2.8), S(70,0)
  ]);
  add('camp-elephant', 'Elephant Hill, the back way', 'Steps, sand, and more steps.', 'mesa', { faces: [[0.05, 0.084, 'ledges'], [0.12, 0.154, 'ledges'], [0.19, 0.224, 'ledges'], [0.26, 0.294, 'ledges'], [0.52, 0.554, 'ledges'], [0.59, 0.624, 'ledges'], [0.66, 0.694, 'ledges'], [0.73, 0.764, 'ledges'], [0.8, 0.834, 'ledges'], [0.87, 0.904, 'ledges']], step: 0.3, litter: ['rock'], fallen: 5, calm: 0.91, crumble: 13.5, on: 'rock', keen: 1 }, [
    S(110,-2.6,{wide:5}), B(27,-163,-6), B(130,14,-0.7), B(55,-66,0.8), S(16,0), B(76,40,1), S(116,0.6), B(95,24,0.3), B(79,29,0.4), S(16,-0.2), B(89,-51,0.3), S(16,0.3), B(71,-33,0), B(41,102,-1.7),
    B(27,163,9), B(27,-119,10.1), B(69,-63,9.1,{on:'sand'}), S(22,1.5,{on:'sand'}), B(130,14,2.7,{on:'sand'}), S(93,2.6,{on:'sand'}), S(93,3.3,{on:'sand'}), B(130,-9,2.7,{on:'sand'}), S(42,4.7,{on:'sand'}), B(130,-16,3.9,{on:'sand'}), B(80,29,0.5), B(69,-34,-1.3), S(33,-2), B(130,25,-6.8),
    S(53,-8.3), B(74,31,-5), S(14,-1.4), B(56,-28,-3.9), B(27,113,-6), B(62,37,-1.3), S(16,-0.1), B(53,-77,-3.1), S(140,-5.4), B(130,15,0.5), S(49,0.6), B(66,57,3.4), B(27,-127,1.1), B(61,26,0.5),
    S(14,0.2), B(98,-24,1), B(51,44,1.5), S(118,0.4), B(130,-9,-0.6), S(123,-3), S(123,-2.7), S(70,0)
  ]);
  add('camp-rubicon', 'Rubicon, the granite slabs', 'Granite and loose rock, laid by nobody in particular.', 'forest', { faces: [[0.05, 0.28, 'stones'], [0.44, 0.474, 'ledges'], [0.51, 0.544, 'ledges'], [0.58, 0.614, 'ledges'], [0.65, 0.684, 'ledges'], [0.75, 0.96, 'stones']], step: 0.28, litter: ['rock', 'log'], fallen: 5, elk: 1, calm: 0.91, crumble: 13.5, on: 'rock', keen: 1 }, [
    S(110,0.7,{wide:5}), B(130,-38,5), S(53,2.4), B(74,52,3.9), S(14,0.2), B(46,34,-0.3), B(32,-47,-1.2), B(66,24,-1), S(17,-0.3), B(130,16,-0.7), S(19,-0.7), B(52,-68,-0.4), S(68,2.3), B(130,-10,1.3),
    S(78,6.1), B(130,-30,12.5), S(154,27), B(130,12,1.4), S(14,-0.1,{on:'mud',half:-1}), B(75,-31,-1.6), S(56,1.6,{on:'mud',half:-1}), B(100,31,11.4), S(16,2.5,{on:'mud',half:-1}), B(110,-21,4), B(54,42,1.3), S(80,2.9), B(130,-21,6.5), S(43,5),
    S(24,0,{on:'water'}), S(43,5), S(86,9.1), B(64,-57,-3.1), B(83,37,-1.9), S(28,0.2), B(102,44,0.3), S(46,1.2), B(35,-63,4), B(27,60,3.4), S(35,3.4), B(27,-87,5.4), B(27,108,9.5), B(48,-47,2.9),
    S(36,1.2), B(67,-55,0.8), S(25,0), B(68,-23,-0.6), B(73,22,0.2), S(14,0.3), B(108,22,1.4), S(76,2.3), B(98,31,6.8), S(25,3.3), B(96,-16,4.6), B(29,51,1.2), S(34,-2.1), B(130,-18,-3),
    S(55,-2.6), B(130,11,-0.4), S(163,-2.1), S(70,0)
  ]);
  add('camp-poison', 'Poison Spider Mesa, the rim', 'Ledges along the edge, and the sun in your eyes.', 'dusk', { faces: [[0.05, 0.084, 'ledges'], [0.12, 0.154, 'ledges'], [0.44, 0.474, 'ledges'], [0.51, 0.544, 'ledges'], [0.58, 0.614, 'ledges'], [0.65, 0.684, 'ledges'], [0.84, 0.97, 'stones']], step: 0.4, litter: ['rock'], fallen: 5, calm: 0.88, crumble: 13.5, on: 'rock', keen: 1 }, [
    S(110,0,{wide:5}), B(27,153,28.2), B(27,-166,29.9), B(58,61,7.3), S(17,-0.9), B(43,-65,-7.4), B(72,42,-7.6), B(27,-136,4.1), B(39,57,7.9), S(56,6.4), B(65,56,6.8,{on:'sand'}), B(130,-27,7,{on:'sand'}), S(80,3.8,{on:'sand'}), B(28,53,1.6,{on:'sand'}),
    B(60,-26,2.4,{on:'sand'}), S(36,3.5), B(71,-52,7), S(45,4.7), B(130,31,4.3), S(54,3.5), B(114,-27,3.8), B(130,20,1.5), S(45,1.3), B(130,15,2), S(64,3.2), ...JUMP(14, 0.2, 2), S(28,1.4), B(130,16,0.8),
    S(103,0.2), B(130,33,-4.9), S(37,-1.9), B(130,21,-6.3), S(41,-1.7), B(111,21,-0.9), S(14,0), B(46,34,0.6), B(63,-25,2.2), S(102,4.9), B(130,-13,0.4), S(23,-0.3), B(71,42,-0.7), S(61,0.3),
    ...JUMP(12, 0.2, 2), S(26,0.1), B(130,-24,0.9), S(16,0.4), B(87,27,2.3), B(27,-71,5.2), B(27,134,16.5), B(29,-50,7.4), S(23,5.3), B(64,24,9.5), B(27,-89,14), B(27,88,10.2), S(42,3.5), B(130,-28,0.8),
    S(29,-1.8), B(98,-24,-1), B(27,-124,5.1), S(60,7.1), S(70,0)
  ]);
  add('camp-imogene', 'Imogene Pass, the climb', 'Straight up, more or less. Don’t lift.', 'alpine', { faces: [[0.05, 0.33, 'ruts'], [0.38, 0.8, 'stones']], litter: ['rock'], fallen: 5, calm: 0.895, crumble: 11.5, on: 'scree', keen: 1 }, [
    S(110,9.8,{wide:5}), B(46,93,15.8), S(30,5.6), B(32,-114,13.3), B(27,131,15), B(53,-29,8.5), S(50,9.1), B(130,21,16.6), B(105,29,12.5), S(48,7.5), S(22,0,{on:'water'}), S(48,7.5), B(96,24,6.8), B(117,20,8.3),
    B(27,-143,18), B(27,136,14.8), S(42,6.2), B(119,20,6.6), B(105,-22,5.8), S(34,6.1), B(64,-24,6.3), B(51,31,6), S(34,5.4), B(53,-43,3.4), S(17,0.7), B(130,10,1.5), S(126,17.5), B(61,-26,8.7),
    B(58,27,9), B(27,-61,7.9), B(27,130,17.1), B(27,-82,8.9), S(60,9), B(45,34,1.5), B(56,-66,1.3), S(14,1.1), B(127,18,4.6), S(85,20.6), B(61,-37,8.9,{on:'snow'}), B(62,37,5.9,{on:'snow'}), B(54,-42,2.9,{on:'snow'}), S(25,1.9,{on:'snow'}),
    B(117,-20,4.8,{on:'snow'}), B(76,31,7.8,{on:'snow'}), B(77,-30,10.2,{on:'snow'}), S(54,15.8,{on:'snow'}), B(78,20,9.5,{on:'snow'}), S(60,17.3,{on:'snow'}), S(70,0)
  ]);
  add('camp-redcone', 'Red Cone, off the edge', 'Loose rock, tipped up on end. There’s a reason it’s one way.', 'talus', { faces: [[0.05, 0.084, 'ledges'], [0.25, 0.5, 'stones'], [0.6, 0.72, 'stones'], [0.75, 0.784, 'ledges'], [0.82, 0.854, 'ledges'], [0.89, 0.924, 'ledges']], step: 0.42, litter: ['rock', 'log'], fallen: 6, calm: 0.94, crumble: 14, on: 'scree', keen: 1 }, [
    S(110,26.2,{wide:4.8}), B(130,-40,4.8,{drop:-1}), S(83,-14.3,{drop:0}), B(130,9,-3.9), S(111,-7), B(130,10,-2.6), S(27,-2.6), B(62,25,-4.2), B(68,-23,-5.1), S(124,-27.2), B(130,-12,-10.6), S(112,-24.5), S(112,-29.8), B(52,30,-9.2),
    B(74,-21,-7.2), S(105,-7), B(130,-11,-0.2), S(101,1.9), S(101,5.8), B(130,14,6), S(81,11.5), B(130,-12,1.6), S(83,-5.7), B(130,26,-6.4), S(80,-3), B(130,-14,1.3), S(131,9.2), B(87,27,4.5),
    B(90,-26,4.6), B(68,-34,-1.3), S(30,-4.4,{drop:-1}), B(130,27,-5.8), S(50,-2.5), B(99,-24,-4.1,{drop:0}), B(116,-20,-8), S(96,-23.1), S(96,-23.6), S(96,-22.6), S(96,-16.8,{drop:1}), B(118,-20,-5.7,{drop:0}), B(57,40,-7.1), S(134,-38),
    B(59,27,-11.4), B(77,-20,-11), S(101,-26.9), S(101,-23.5), S(70,0)
  ]);
  add('camp-dusy', 'Dusy Ershim, the way in', 'Boulders in fog. People bring tents for this one.', 'forestfog', { faces: [[0.05, 0.38, 'stones'], [0.42, 0.454, 'ledges'], [0.49, 0.524, 'ledges'], [0.68, 0.97, 'stones']], step: 0.38, litter: ['rock', 'log'], fallen: 6, elk: 1, calm: 0.93, crumble: 12.5, on: 'rock', keen: 1 }, [
    S(110,7.5,{wide:4.8}), B(29,121,4.8), B(27,-107,7.1), B(27,45,6.2), B(27,-56,5.9), B(27,127,8.3), B(98,-24,3.1), B(27,-100,7.4), B(94,25,6.1), B(62,-37,5.1), B(53,42,6.5), S(16,3.4), B(121,-26,18.3), S(16,3.8),
    B(58,39,9.2), S(14,3.1), B(88,-18,7.7), B(27,85,9.2), S(91,10.5), B(130,23,6), S(19,0.7), B(118,-45,9.5), S(26,2.3), B(69,33,3.1), B(107,-22,5), S(22,2.9), S(24,0,{on:'water'}), S(22,2.9),
    B(130,19,0.5), S(15,0), B(98,-32,6.2), S(145,33.6), B(61,-26,9.8), B(101,16,8.5), S(68,7.1,{on:'mud',half:1}), B(108,54,16.5), S(67,10.5,{on:'mud',half:1}), B(130,-25,18.6), S(34,10.4), B(130,17,8.8), S(66,10.5), B(78,-49,6.2),
    B(130,17,1.4), S(55,-3.9), B(130,12,-5.7), S(41,-6.5), B(130,26,-11.6), S(144,-14), B(111,-41,0.8), S(26,1.6), B(130,-25,6.1), S(15,1.6), B(119,32,5.1), S(36,2.8,{drop:1}), B(35,-62,16.5,{drop:0}), S(60,20.4),
    S(70,0)
  ]);
  add('camp-blackbear', 'Black Bear Pass, in the dark', 'Up over the top at night. The drop is on your side.', 'talusnight', { faces: [[0.05, 0.28, 'ruts'], [0.34, 0.97, 'stones']], litter: ['rock'], fallen: 6, calm: 0.92, crumble: 12, on: 'scree', keen: 1 }, [
    S(110,1.5,{wide:4.8}), B(47,-45,2.5,{drop:-1}), S(39,3.8), B(122,37,22.6), B(27,145,18.8,{drop:1}), B(29,-165,24,{drop:0}), B(29,159,20.7), S(62,8.3,{drop:1}), B(130,-21,11.5), B(57,52,13.9), S(40,9.4), B(130,-15,8.2), S(45,7.2), S(24,0,{on:'water'}),
    S(44,7.1), B(105,-22,4), B(27,-174,17.5,{drop:0}), B(27,129,16.6,{drop:-1}), B(27,-81,13.9,{drop:0}), S(82,18.7,{drop:-1}), B(100,39,16.5), B(52,-44,10.2), S(101,26.5), S(101,22.4,{drop:0}), B(130,-20,13.1), B(129,-24,13.2), S(51,7.4), B(130,-21,13.3),
    S(50,6.4), B(82,-19,5.3), B(30,49,2.8), S(46,0.5), B(130,-23,-6.6), S(48,-4.3), B(61,49,-0.3), B(130,21,4.4), S(62,5.8), B(130,-17,3.4), S(27,1.5), B(27,-75,2.1), B(73,-32,2.8), S(16,2.2),
    B(39,70,13.6), B(27,-119,11.2), B(31,48,4.7), S(14,2), B(29,71,6.4), B(53,43,6.1), S(54,6.4), B(93,17,0.8), S(60,0.2), S(70,0)
  ]);
  add('camp-whiteout', 'Imogene Pass, in a blizzard', 'Hairpins all the way down. You’ll see each one eventually.', 'blizzard', { faces: [[0.62, 0.76, 'stones']], litter: ['rock'], fallen: 6, calm: 0.99, crumble: 12.5, on: 'snow', keen: 1 }, [
    S(110,-10.9,{wide:4.8}), B(27,85,-8.6), B(27,-130,-17.1), B(27,61,-7.9), B(58,-27,-9), B(61,26,-8.7), S(126,-17.5), B(130,-10,-1.5), S(17,-0.7), B(53,43,-3.4), S(34,-5.4), B(51,-31,-6), B(64,24,-6.3), S(34,-6.1),
    B(105,22,-5.8), B(119,-20,-6.6), S(42,-6.2), B(27,-136,-14.8), B(27,143,-18,{on:'ice'}), B(117,-20,-8.3,{on:'ice'}), B(96,-24,-6.8,{on:'ice'}), S(96,-15,{on:'ice'}), B(105,-29,-12.5,{on:'ice'}), B(130,-21,-16.6), S(50,-9.1), B(53,29,-8.5), B(27,-131,-15), B(32,114,-13.3),
    S(30,-5.6), B(45,-94,-15.5), S(29,-4.4), B(27,105,-8.3), B(27,-146,-14.6,{on:'scree'}), B(27,114,-10.2,{on:'scree'}), S(15,-2.7,{on:'scree'}), B(130,-13,-7.3,{on:'scree'}), S(97,-17.1,{on:'scree'}), B(130,15,-5.1,{on:'scree'}), S(29,-3.1,{on:'scree'}), B(47,-48,-3.5,{on:'scree'}), B(41,92,-7.8), S(113,-19.8),
    S(113,-18.6), B(79,47,-12.8), B(27,115,-11.3), B(27,-149,-13.6), S(32,-2.2), B(130,11,-4.5), S(103,-8.8), S(70,0)
  ]);
  add('camp-granite', 'Dusy Ershim, the long night', 'Granite steps, all the way down, by headlight.', 'night', { faces: [[0.12, 0.154, 'ledges'], [0.19, 0.224, 'ledges'], [0.26, 0.294, 'ledges'], [0.33, 0.364, 'ledges'], [0.4, 0.434, 'ledges'], [0.53, 0.75, 'stones'], [0.75, 0.784, 'ledges'], [0.82, 0.854, 'ledges'], [0.89, 0.924, 'ledges']], step: 0.34, litter: ['rock', 'log'], fallen: 7, elk: 1, calm: 0.94, crumble: 13, on: 'rock', keen: 1 }, [
    S(110,-20.4,{wide:4.6}), B(77,65,-34.2), B(119,-32,-5.1), S(15,-1.6), B(130,25,-6.1), S(26,-1.6), B(111,41,-0.8), S(144,14), B(130,-26,11.6), S(41,6.5), B(130,-12,5.7), S(55,3.9), B(130,-17,-1.4), B(78,49,-6.2),
    S(66,-10.5), B(130,-17,-8.8), S(34,-10.4), B(130,25,-18.6), S(67,-10.5), B(108,-54,-16.5), S(34,-3.5), S(24,0,{on:'water'}), S(34,-3.5), B(101,-16,-8.5), B(61,26,-9.8), S(145,-33.6), B(98,32,-6.2), S(15,0),
    B(130,-19,-0.5), S(44,-5.8), B(107,22,-5), B(69,-33,-3.1), S(26,-2.3), B(118,45,-9.5), S(19,-0.7), B(130,-23,-6), S(91,-10.5), B(27,-85,-9.2), B(88,18,-7.7), S(14,-3.1), B(58,-39,-9.2), S(16,-3.8),
    B(121,26,-18.3), S(16,-3.4), B(53,-42,-6.5), B(62,37,-5.1), B(94,-25,-6.1), B(27,100,-7.4), B(98,24,-3.1), B(27,-127,-8.3), B(27,56,-5.9), B(27,-45,-6.2), B(27,107,-7.1), B(30,-50,-1.7), S(60,-3.1), S(70,0)
  ]);
  add('camp-steps', 'Black Bear Pass, the last way down', 'Snow, ledges, and all of Telluride waiting below. Good luck.', 'blizzard', { faces: [[0.03, 0.1, 'stones'], [0.25, 0.284, 'ledges'], [0.32, 0.354, 'ledges'], [0.39, 0.424, 'ledges'], [0.46, 0.494, 'ledges'], [0.53, 0.564, 'ledges'], [0.7, 0.734, 'ledges'], [0.77, 0.804, 'ledges'], [0.84, 0.874, 'ledges'], [0.91, 0.944, 'ledges']], step: 0.5, litter: ['rock'], fallen: 7, calm: 0.955, crumble: 12, on: 'scree', keen: 1 }, [
    S(110,-9.4,{wide:4.6}), B(115,27,-11.9), B(130,20,-11.9), S(101,-20.3), S(101,-24.1,{drop:1,on:'snow'}), B(52,44,-9.3,{on:'snow'}), B(100,-39,-15,{on:'snow'}), S(82,-17,{on:'snow'}), B(27,81,-12.6,{drop:0,on:'snow'}), B(27,-129,-15.1,{drop:1,on:'snow'}), B(27,174,-15.9,{drop:0}), B(105,22,-3.7,{drop:-1}), S(89,-13), B(130,15,-7.5),
    S(40,-8.5), B(57,-52,-12.6), B(130,21,-10.5), S(62,-7.5), B(29,-159,-18.8,{drop:0}), B(29,165,-21.9), B(27,-145,-17.1), B(122,-37,-20.6,{drop:1}), S(37,-3.4), B(59,38,-2.3), B(65,-35,0,{on:'snow'}), S(54,0,{on:'snow'}), B(130,12,-1.6,{on:'snow'}), S(25,-1.4,{on:'snow'}),
    B(130,24,-5.6,{on:'snow'}), S(85,-9.7,{drop:0,on:'snow'}), B(55,-28,-5.3), B(84,19,-5.7), S(65,-9.6), B(130,-24,-13.5), S(143,-22.7), B(27,158,-12.5), S(21,-1.5), B(53,29,-3), B(27,-127,-8.9), B(47,-47,-4.7), B(55,41,-4.8), S(25,-3.6),
    B(77,-30,-6.3), B(27,-56,-5.6), S(60,-11.4), S(70,0)
  ]);
  // TRAILS END

  var legs = [
    { id: 'shakedown', name: 'Shakedown', grade: 'Easy', about: 'Find out what falls off.', stages: ['camp-cottonwood', 'camp-slate', 'camp-staircase', 'camp-medano'] },
    { id: 'back-roads', name: 'Back Roads', grade: 'Moderate', about: 'The map says road. The map is old.', stages: ['camp-ophir', 'camp-hagerman', 'camp-longcanyon', 'camp-fins'] },
    { id: 'low-range', name: 'Low Range', grade: 'Hard', about: 'Steps, slabs and loose rock.', stages: ['camp-engineer', 'camp-elephant', 'camp-rubicon', 'camp-poison'] },
    { id: 'thin-air', name: 'Thin Air', grade: 'Severe', about: 'Narrow, steep, and a long way up.', stages: ['camp-imogene', 'camp-redcone', 'camp-dusy', 'camp-blackbear'] },
    { id: 'no-way-back', name: 'No Way Back', grade: 'Extreme', about: 'Nobody would blame you for going home.', stages: ['camp-crater', 'camp-whiteout', 'camp-granite', 'camp-steps'] }
  ];
  return { legs: legs, stages: stages };
})();
