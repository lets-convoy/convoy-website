// Plays the region with set layouts, as fast as it can. Used by the other tests: node tests/bots.js [name]
require('../regions.js');
var SIM = require('../sim.js'), DATA = globalThis.SUPPLY_DATA;
function xy(s, x, y) { var t = s.region.tiles[0].at; return (y + t[1] * s.region.tileH) * s.W + x + t[0] * s.region.tileW; } // From the corner of the first tile.
// Roads as lines of corners: 'x,y x,y x,y'.
function road(s, text, over) {
  var p = text.split(' ').map(function (t) { var a = t.split(',').map(Number); return xy(s, a[0], a[1]); }), line = [p[0]];
  for (var i = 1; i < p.length; i++) {
    var d = [0, 1, 2, 3].filter(function (d) { var c = p[i - 1]; for (var n = 0; n < 20 && c >= 0; n++) { if (c === p[i]) return true; c = s.next(c, d); } return false; })[0];
    for (var c = p[i - 1]; c !== p[i];) line.push(c = s.next(c, d));
  }
  for (i = 0; i < line.length; i++) if (!s.passable(line[i])) throw new Error('blocked at ' + line[i] % s.W + ',' + (line[i] / s.W | 0) + ' in ' + text);
  s.draw(line, over);
  return line;
}
function trucks(s, plan) { // [[from, to, n]], topped up in turn while there are trucks to spare.
  for (var i = 0, more = true; more && i < 60; i++) { more = false; plan.forEach(function (p) { if (i < p[2] && s.options(p[0]).some(function (o) { return o.to === p[1] && o.trucks <= i; }) && s.addTruck(p[0], p[1], DATA.BUILDINGS[s.buildings[p[0]].kind].makes)) more = true; }); }
}
module.exports = { SIM: SIM, DATA: DATA, xy: xy, road: road, trucks: trucks };

// A layout is what to add as each stage begins, then the trucks for each haul, by how many the stage has in all.
var L = module.exports.LAYOUTS = {
  // One road to the bridge, and everything joins it.
  careless: [
    function (s, r) { s.build('logging', xy(s, 1, 10)); s.build('sawmill', xy(s, 3, 7)); r('1,10 2,10 2,7 3,7'); r('3,7 4,7 4,4 5,4 5,3'); return [['1,10', '3,7', 2], ['3,7', '5,3', 9]]; },
    function (s, r) { s.build('quarry', xy(s, 9, 10)); r('9,10 9,9 4,9 4,7'); return [['1,10', '3,7', 3], ['3,7', '5,3', 3], ['9,10', '5,3', 9]]; },
    function (s, r) { return [['1,10', '3,7', 4], ['3,7', '5,3', 5], ['9,10', '5,3', 9]]; },
    function (s, r) { s.build('mine', xy(s, 0, 6)); s.build('smelter', xy(s, 7, 7)); r('0,6 4,6'); r('4,6 6,6 6,7 7,7'); r('2,7 2,6'); return [['1,10', '3,7', 3], ['3,7', '5,3', 2], ['9,10', '5,3', 5], ['0,6', '7,7', 4], ['1,10', '7,7', 4], ['7,7', '5,3', 9]]; },
    function (s, r) { return [['1,10', '3,7', 4], ['3,7', '5,3', 5], ['9,10', '5,3', 6], ['0,6', '7,7', 5], ['1,10', '7,7', 5], ['7,7', '5,3', 9]]; }
  ],
  // Each good gets its own way in, the second forest feeds the smelter, and overpasses take the crossings.
  careful: [
    function (s, r) { s.build('logging', xy(s, 1, 10)); s.build('sawmill', xy(s, 3, 7)); r('1,10 2,10 2,7 3,7'); r('3,7 3,6 1,6 1,3 5,3'); return [['1,10', '3,7', 2], ['3,7', '5,3', 9]]; },
    function (s, r) { s.build('quarry', xy(s, 9, 10)); r('9,10 9,9 8,9 8,6 9,6 9,3 5,3'); return [['1,10', '3,7', 3], ['3,7', '5,3', 3], ['9,10', '5,3', 9]]; },
    function (s, r) { return [['1,10', '3,7', 3], ['3,7', '5,3', 5], ['9,10', '5,3', 9]]; },
    function (s, r) { s.build('mine', xy(s, 0, 6)); s.build('logging', xy(s, 10, 6)); s.build('smelter', xy(s, 7, 7)); r('10,6 10,7 7,7', true); r('0,6 0,7 1,7 1,9 0,9 0,11 1,11 2,11 2,10'); return []; }
  ]
};
L.careful[3] = function (s, r) {
  s.build('mine', xy(s, 0, 6)); s.build('logging', xy(s, 10, 6)); s.build('smelter', xy(s, 7, 7));
  r('10,6 10,7 7,7', true); r('0,6 1,6'); r('3,6 4,6 4,7 7,7'); r('7,7 7,6 6,6 6,4 5,4 5,3');
  return [['1,10', '3,7', 2], ['3,7', '5,3', 3], ['9,10', '5,3', 5], ['0,6', '7,7', 4], ['10,6', '7,7', 2], ['7,7', '5,3', 5]];
};
L.careful[4] = function (s, r) { return [['1,10', '3,7', 4], ['3,7', '5,3', 6], ['9,10', '5,3', 7], ['0,6', '7,7', 5], ['10,6', '7,7', 3], ['7,7', '5,3', 5]]; };

function cell(s, t) { var a = t.split(',').map(Number); return xy(s, a[0], a[1]); }
module.exports.play = function (layout, limit, report) {
  var s = new SIM.Sim(DATA.REGIONS[0]), done = -1, plan;
  while (!s.tile() && s.time < limit) {
    if (s.stage > done) {
      done = s.stage;
      plan = layout[done](s, function (t, over) { road(s, t, over); }).map(function (p) { return [cell(s, p[0]), cell(s, p[1]), p[2]]; });
      // Move trucks between hauls when the plan has fewer.
      plan.forEach(function (p) { s.options(p[0]).forEach(function (o) { for (var n = o.trucks; o.to === p[1] && n > p[2]; n--) s.takeTruck(p[0], p[1], o.good); }); });
      trucks(s, plan);
    }
    s.step();
    if (s.free() > 0 && s.tick % 60 === 0) trucks(s, plan);
    if (report && s.tick % 900 === 0) report(s);
  }
  return s;
};
if (require.main === module) {
  (process.argv[2] ? [process.argv[2]] : Object.keys(L)).forEach(function (name) {
    var flow = [], grid = 0, tows = 0, worst = 0;
    var s = module.exports.play(L[name], 3600, function (s) {
      flow.push(Math.round(s.flow * 100)); s.trucks.forEach(function (t) { if (t.since >= 0 && t.cur) worst = Math.max(worst, s.time - t.since); });
      s.events.splice(0).forEach(function (e) { if (e.type === 'gridlock') grid++; if (e.type === 'tow') tows++; });
    });
    console.log(name, s.tile() ? 'done in ' + s.marks[4] + 's' : 'NOT done, stage ' + s.stage, 'stages', s.marks.map(function (m, i) { return m - (s.marks[i - 1] || 0); }).join(' '), 'gridlocks', grid, 'tows', tows, 'longest wait', worst.toFixed(1), 'moving%', flow.join(' '));
  });
}
