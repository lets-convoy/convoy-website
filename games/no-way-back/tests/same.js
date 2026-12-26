// Prints one line for each stage, that changes if anything about driving it does. The high score tables of stages people have
// raced depend on the rules staying put, so compare this before and after a change to them: node games/no-way-back/tests/same.js
'use strict';
var path = require('path'), crypto = require('crypto'); global.window = global;
['../../../assets/3d/road.js', '../../../assets/3d/drive.js', '../sim.js', '../stages.js'].forEach(function (f) { require(path.join(__dirname, f)); });
var SIM = window.HOT_SIM; window.HOT_STAGES.forEach(function (st) {
  var road = (window.CONVOY_ROAD || window.CONVOY_ROAD).build(st), sum = crypto.createHash('sha1');
  [0, 1].forEach(function (people) { var s = new SIM.Sim(st, { road: road, players: people }), n = 0; while (!s.over && s.time < 300) { if (people) s.trucks[0].input = s.mate(s.trucks[0], { pace: 1, bend: 0.62, alone: true }); s.step(); if (n++ % 30 === 0) s.trucks.forEach(function (t) { sum.update([t.s, t.x, t.y, t.v, t.heat].map(function (v) { return v.toFixed(6); }).join()); }); } });
  console.log(st.id + ' ' + sum.digest('hex').slice(0, 12));
});
