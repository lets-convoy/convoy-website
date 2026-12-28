// Checks that canyon walls face the road, so you never look into the rock, on every stage and a year of daily ones:
// node games/no-way-back/tests/canyon.js [days] [first day, as 2027-01-01]
global.window = global;
var A = '../../../assets/3d/';
[A + 'road', A + 'drive', '../sim', '../stages', A + 'models', '../look/models', '../look/gl', '../look/land'].forEach(function (f) { require(f + '.js'); });
if (require('fs').existsSync(__dirname + '/../daily.js')) require('../daily.js'); // The daily roads, once there are any
var ROAD = window.CONVOY_ROAD, LAND = window.HOT_LAND, DAILY = window.HOT_DAILY, failed = 0, seen = 0;
function ok(pass, what) { if (!pass) { failed++; console.log('FAIL ' + what); } }

function check(stage, name) {
  var road = ROAD.build(stage), walls = [], i; for (i = 0; i < road.n; i++) if (road.wall[i] === 1) walls.push(i);
  if (!walls.length) return; seen++;
  var land = LAND.build(stage, road, window.HOT_MODELS), wrong = 0, faces = 0, poking = 0;
  // The walls are the only plain pieces. Each upright triangle has to face the nearest bit of road
  land.items.forEach(function (o) {
    if (!o.mesh || !o.mesh.plain) return; var v = o.mesh.v;
    for (var n = 0; n < v.length; n += 9) {
      var ux = v[n + 3] - v[n], uy = v[n + 4] - v[n + 1], uz = v[n + 5] - v[n + 2], wx = v[n + 6] - v[n], wy = v[n + 7] - v[n + 1], wz = v[n + 8] - v[n + 2];
      var nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, size = Math.hypot(nx, ny, nz); if (size < 0.01 || Math.abs(ny) > size * 0.5) continue;
      var x = (v[n] + v[n + 3] + v[n + 6]) / 3, z = (v[n + 2] + v[n + 5] + v[n + 8]) / 3, best = 1e9, at = 0;
      walls.forEach(function (i) { var d = (road.x[i] - x) * (road.x[i] - x) + (road.z[i] - z) * (road.z[i] - z); if (d < best) { best = d; at = i; } });
      if (Math.sqrt(best) > road.w[at] + 6) continue; // The far side, which slopes away into the ground
      faces++; if (nx * (road.x[at] - x) + nz * (road.z[at] - z) < 0) wrong++;
    }
  });
  // The land behind mustn't rise until it's past the rock
  walls.forEach(function (i) { if (i % 10) return; [-1, 1].forEach(function (side) { var out = road.w[i] + 6, h = land.height(road.x[i] + Math.cos(road.th[i]) * out * side, road.z[i] + Math.sin(road.th[i]) * out * side); if (h > road.y[i] + 2) poking++; }); });
  ok(faces > 20, name + ' has a canyon but no walls'); ok(wrong <= faces * 0.02, name + ': ' + wrong + ' of ' + faces + ' wall faces are turned away'); ok(!poking, name + ': the land shows through the walls in ' + poking + ' places');
}

if (!process.argv[3]) window.HOT_STAGES.forEach(function (s) { check(s, s.id); }); // With a first day, only the days
var usual = seen;
var first = process.argv[3] || DAILY && DAILY.FIRST, days = !DAILY ? 0 : process.argv[2] === undefined ? 365 : +process.argv[2];
for (var d = 0; d < days; d++) { var date = new Date(Date.parse(first + 'T12:00:00Z') + d * 864e5).toISOString().slice(0, 10); DAILY.circuit(date).stages.forEach(function (s, n) { check(s, date + ' stage ' + (n + 1)); }); }
ok((process.argv[3] || usual >= 5) && (!days || seen > usual), 'too few canyons were checked');
console.log(failed ? failed + ' problems' : 'All good', '(' + usual + ' stages and ' + (seen - usual) + ' daily ones with a canyon)'); process.exit(failed ? 1 : 0);
