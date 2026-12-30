// What earlier winters left on the mountain: supply caches off the roads, and ruined cabins with something still in them. Where they are, what's in them, and what the notes in them say.
//   WINTER_FINDS.make(land, P, number)   sets P.finds: { id, kind: 'cache' or 'ruin', x, z, turn, on, post: [x, z], cairns: [[x, z]], goods, note }
window.WINTER_FINDS = (function () {
  'use strict';
  var R = window.WINTER_ROOMS, KINDS = ['valley', 'woods', 'water', 'lake', 'mine', 'canyon', 'high', 'snowy', 'slide', 'fire'], RUINS = ['ruin1', 'ruin2', 'ruin3', 'ruin4'];
  var STOCK = [
    { fuel: 2, scrap: 2, kept: 2 }, { kept: 9, cloth: 1 }, { scrap: 6, kept: 2 }, { cloth: 4, kept: 4 }, { fuel: 1, kept: 5, scrap: 2 }, { scrap: 4, cloth: 2 }, { kept: 7, fuel: 1 }, { cloth: 3, scrap: 3 }, { fuel: 3, scrap: 1 }, { kept: 6, cloth: 2, scrap: 2 }
  ], HOMES = [{ scrap: 5, cloth: 2, kept: 6, fuel: 1 }, { scrap: 4, kept: 8, cloth: 1, fuel: 2 }, { scrap: 9, fuel: 2, kept: 2 }, { cloth: 4, kept: 6, scrap: 4, fuel: 1 }];
  var NOTES = ['“Left what we couldn’t carry. Take it, and leave the next one something.”', '“Third winter up here. The flour’s gone but the rest is good.”', '“If the bridge is out again, don’t wait for the county.”', '“Follow the cairns. They’re further apart than they look.”', '“Buried this in October. Forgot the shovel. Dug with a pan.”', '“The snow slides off the north side by March. Usually.”', '“Good fishing at the pool, if you can stand the walk.”', '“Whoever finds this: the stove at the old place still draws.”', '“Red can is gas. The other red can is chili.”', '“We counted eleven storms and stopped counting.”'];
  var OLD = ['“Built the summer the road came through. Lived here nine years.”', '“The roof went in the big one. We were out, thank goodness.”', '“Miners’ bunkhouse. Mind the floor.”', '“She said it needed curtains. It needed walls.”'];

  function make(land, P, number) {
    var rnd = window.WINTER_LAND.dice(number * 733 + 71), F = P.finds = [], ours = land.across(0, 0) < 0 ? -1 : 1;
    function level(x, z, r) { var g = land.ground(x, z), w = 0; [[r, 0], [-r, 0], [0, r], [0, -r]].forEach(function (d) { w = Math.max(w, Math.abs(land.ground(x + d[0], z + d[1]) - g)); }); return w; }
    function safe(x, z) { return Math.abs(x) < 2450 && Math.abs(z) < 2450 && land.across(x, z) * ours > 60 && land.river(x, z) > 45; }
    function clear(x, z, r) { var gone = []; land.solid(x, z, function (a, b, w, rock, id) { if (Math.hypot(a - x, b - z) < r + w) gone.push([id, a, b]); }); gone.forEach(function (g) { land.fell(g[0], g[1], g[2]); land.things[Math.floor(g[0] / 1e6)][(g[0] % 1e6) * 4 + 2] = 0; }); }
    // The best of many tries: off the road by `off` metres, level enough to stand on, with a walkable line back to the road
    function spot(o, from, to, near, far, room) {
      var best = null, low = 1e9, n = o.x.length; for (var k = 0; k < 90; k++) {
        var i = Math.max(4, Math.min(n - 5, Math.round((from + rnd() * (to - from)) * n))), dx = o.x[i + 2] - o.x[i - 2], dz = o.z[i + 2] - o.z[i - 2], d = Math.hypot(dx, dz) || 1, s = rnd() < 0.5 ? -1 : 1, off = near + rnd() * (far - near), nx = -dz / d * s, nz = dx / d * s, x = o.x[i] + nx * (o.w[i] + off), z = o.z[i] + nz * (o.w[i] + off);
        if (!safe(x, z) || Math.hypot(x, z) < 170 || land.edge(x, z) < room + 1.5 || F.some(function (f) { return Math.hypot(f.x - x, f.z - z) < 170; }) || Object.keys(P.lost).some(function (q) { return Math.hypot(P.lost[q].x - x, P.lost[q].z - z) < 30; })) continue;
        var cost = level(x, z, room) * 3, steep = 0; if (cost >= low) continue; for (var q = 0; q < off; q += 5) { var a = o.x[i] + nx * (o.w[i] + q), b = o.z[i] + nz * (o.w[i] + q); if (!safe(a, b)) { steep = 9; break; } steep = Math.max(steep, Math.abs(land.ground(a + nx * 2.5, b + nz * 2.5) - land.ground(a - nx * 2.5, b - nz * 2.5)) / 5); } if (steep > 0.75) continue; cost += steep * 3; if (cost < low) { low = cost; best = { x: x, z: z, nx: nx, nz: nz, rx: o.x[i], rz: o.z[i], w: o.w[i], off: off, far: i / n }; }
      } return best;
    }
    function add(id, kind, o, b, goods, note) {
      var post = [b.rx + b.nx * (b.w + 1.3), b.rz + b.nz * (b.w + 1.3)], cairns = []; for (var q = 26; q < b.off - 10; q += 24) cairns.push([b.rx + b.nx * (b.w + q) + (rnd() - 0.5) * 5, b.rz + b.nz * (b.w + q) + (rnd() - 0.5) * 5]);
      var f = { id: id, kind: kind, x: b.x, z: b.z, on: o.kind, far: b.far, post: post, turn: Math.atan2(-b.nx, b.nz), way: Math.atan2(b.nx, -b.nz), cairns: cairns, goods: goods, note: note }; clear(b.x, b.z, kind === 'ruin' ? 7.6 : 2.6); clear(post[0], post[1], 0.8); F.push(f); return f;
    }
    var deal = STOCK.slice(), notes = NOTES.slice(); function draw(a) { return a.splice(Math.floor(rnd() * a.length), 1)[0]; }
    // One cabin on each of four roads, a long way out, and a cache on every road. The nearer caches are a short walk, and some of the far ones a long one
    var homes = ['mine', 'lake', 'woods', 'high'], n = 0; homes.forEach(function (k, i) { var o = P.road(k), b = o && spot(o, 0.62, 0.95, 9, 26, 3.2); if (!b) b = o && spot(o, 0.3, 0.97, 9, 60, 3.2); if (b) { var id = RUINS[n++], f = add(id, 'ruin', o, b, HOMES[i], OLD[i]), q = { x: f.x, z: f.z, r: 3.5, turn: f.turn, y: -1e9 }, c = Math.cos(q.turn), s = Math.sin(q.turn); for (var u = -1; u < 2; u++) for (var v = -1; v < 2; v++) q.y = Math.max(q.y, land.ground(q.x + u * 2.5 * c - v * 1.9 * s, q.z + u * 2.5 * s + v * 1.9 * c)); P.plots[id] = q; } });
    KINDS.forEach(function (k, i) { var o = P.road(k); if (!o) return; var long = i % 3 === 2, b = spot(o, 0.18 + (i % 4) * 0.14, 0.42 + (i % 4) * 0.16, long ? 90 : 22, long ? 190 : 70, 1.4) || spot(o, 0.12, 0.96, 18, 120, 1.4); if (b) add('cache' + (i + 1), 'cache', o, b, draw(deal), draw(notes)); });
    return F;
  }
  return { make: make, RUINS: RUINS };
})();
