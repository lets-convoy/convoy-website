// Checks that the country never looks hollow. The ground stops some way from the road, and where the road doubles back, its open edge can come into view:
// node games/no-way-back/tests/edges.js [days] [first day, as 2027-01-01] (about 30 seconds)
global.window = global;
var A = '../../../assets/3d/';
[A + 'road', A + 'drive', '../sim', '../stages', '../daily', A + 'models', '../look/models', '../look/gl', '../look/land'].forEach(function (f) { require(f + '.js'); });
var ROAD = window.CONVOY_ROAD, LAND = window.HOT_LAND, DAILY = window.HOT_DAILY, CELL = 5, FAR = 520, failed = 0, seen = 0;

// Look round from the driver's seat all along the road, and follow each look over the ground. It's hollow if it comes in from beyond the edge and is under the ground at once
function check(stage, name) {
  var road = ROAD.build(stage), land = LAND.build(stage, road, window.HOT_MODELS), high = new Map(), i, bad = 0, where = '', looks = 0; seen++;
  function key(a, b) { return (a + 5000) * 10000 + b + 5000; }
  land.items.forEach(function (o) { if (!o.ground) return; var v = o.mesh.v; for (var n = 0; n < v.length; n += 3) high.set(key(Math.round(v[n] / CELL), Math.round(v[n + 2] / CELL)), v[n + 1]); });
  function at(x, z) {
    var a = Math.floor(x / CELL), b = Math.floor(z / CELL), p = high.get(key(a, b)), q = high.get(key(a + 1, b)), r = high.get(key(a + 1, b + 1)), s = high.get(key(a, b + 1)), u = x / CELL - a, w = z / CELL - b;
    return p === undefined || q === undefined || r === undefined || s === undefined ? null : (p * (1 - u) + q * u) * (1 - w) + (s * (1 - u) + r * u) * w;
  }
  for (i = Math.round(road.start / road.ds); i < road.n; i += 20) for (var k = 0; k < 60; k++) {
    var turn = k / 60 * 6.283, dx = Math.sin(turn), dz = Math.cos(turn);
    [-0.12, -0.05, 0, 0.06, 0.12, 0.2, 0.3].forEach(function (up) {
      looks++; var off = false;
      for (var d = 6; d < FAR; d += 2.5) {
        var h = at(road.x[i] + dx * d, road.z[i] + dz * d), y = road.y[i] + 2 + up * d; if (h === null) { off = true; continue; }
        if (y < h - 0.5) { if (off) { bad++; where = where || Math.round(i * road.ds - road.start) + ' m'; } return; } off = false;
      }
    });
  }
  if (bad) { failed++; console.log('FAIL ' + name + ' is hollow in ' + bad + ' of ' + looks + ' looks, first at ' + where); }
}

if (!process.argv[3]) window.HOT_STAGES.forEach(function (s) { check(s, s.id); }); // With a first day, only the days
var usual = seen;
var first = process.argv[3] || DAILY.FIRST, days = process.argv[2] === undefined ? 20 : +process.argv[2];
for (var d = 0; d < days; d++) { var date = DAILY.date(DAILY.count(first) + d); DAILY.circuit(date).stages.forEach(function (s, n) { check(s, date + ' stage ' + (n + 1)); }); }
console.log(failed ? failed + ' stages are hollow' : 'All good', '(' + usual + ' stages and ' + (seen - usual) + ' daily ones)'); process.exit(failed ? 1 : 0);
