// Where everything is on this mountain: the camp's plots, the people who are lost, the pool, the berries, and what's left of the way home.
//   WINTER_PLACES.make(land, number)   call it before the chip gets the land, because it clears a few trees
window.WINTER_PLACES = (function () {
  'use strict';
  // r: how much room it takes. best: how far from the fire it would like to be
  var PLOTS = [['cabin', 3.5, 10.5], ['shed', 1.9, 8.6], ['cellar', 2.1, 11], ['tent', 1.8, 6.4], ['bench', 1.3, 5.6], ['rack', 1.2, 5], ['store', 1.2, 4.6], ['pile', 1.1, 4.4]];
  var ROADS = { valley: 'the valley road', woods: 'the forest road', water: 'the river road', lake: 'the lake road', mine: 'the mine road', fire: 'the burnt road', canyon: 'the canyon road', high: 'the high road', snowy: 'the snow road', slide: 'the slide road' };
  function face(x, z, tx, tz) { return Math.atan2(tx - x, -(tz - z)); }

  function make(land, number) {
    var rnd = window.WINTER_LAND.dice(number * 613 + 29), P = { plots: {}, lost: {}, bushes: [], roads: ROADS }, j = land.yard[0], jx = j.x[4], jz = j.z[4], l = Math.hypot(jx, jz), ux = jx / l, uz = jz / l;
    function clear(x, z, r) { var gone = []; land.solid(x, z, function (a, b, w, rock, id) { if (Math.hypot(a - x, b - z) < r + w) gone.push([id, a, b]); }); gone.forEach(function (g) { land.fell(g[0], g[1], g[2]); land.things[Math.floor(g[0] / 1e6)][(g[0] % 1e6) * 4 + 2] = 0; }); }
    // Camp. Each plot looks for the nearest free, level spot that isn't on a road, with the way from the fire to the Jeep left open
    var taken = [[0, 0, 3.1], [-ux * 3.9 - uz * 1.1, -uz * 3.9 + ux * 1.1, 0.8]]; for (var k = 3; k < 22; k += 1.5) taken.push([ux * k, uz * k, 1.7]);
    PLOTS.forEach(function (p) {
      var best = null, low = 1e9; for (var r = p[2] - 1.5; r < p[2] + 16; r += 0.5) for (var a = 0; a < 72; a++) {
        var x = Math.cos(a / 72 * 6.2832) * r, z = Math.sin(a / 72 * 6.2832) * r, cost = Math.abs(r - p[2]) + rnd() * 0.3; if (cost >= low) continue; if (taken.some(function (t) { return Math.hypot(t[0] - x, t[1] - z) < t[2] + p[1] + 0.25; })) continue;
        cost += Math.max(0, p[1] - land.edge(x, z)) * 4; var g = land.ground(x, z); cost += (Math.abs(land.ground(x + p[1], z) - g) + Math.abs(land.ground(x, z + p[1]) - g)) * 4; if (cost < low) { low = cost; best = { x: x, z: z }; }
      } best.r = p[1]; best.turn = face(best.x, best.z, 0, 0); taken.push([best.x, best.z, p[1]]); clear(best.x, best.z, p[1] + 1.2); P.plots[p[0]] = best;
    });
    // Room for nine more trucks round the edge, between the roads. m: where each one turns in
    P.parks = []; for (var pn = 0; pn < 9; pn++) {
      var bp = null, lp = 1e9; for (var pr = 15.5; pr < 34; pr += 1) for (var pa = 0; pa < 90; pa++) {
        var px = Math.cos(pa / 90 * 6.2832) * pr, pz = Math.sin(pa / 90 * 6.2832) * pr, mx = px * (pr + 6.5) / pr, mz = pz * (pr + 6.5) / pr, pc = Math.abs(pr - 19) * 0.6; if (pc >= lp || taken.some(function (t) { return Math.hypot(t[0] - px, t[1] - pz) < t[2] + 2.6; }) || P.parks.some(function (t) { return Math.hypot(t.x - px, t.z - pz) < 3.6; })) continue;
        pc += Math.max(0, 2.3 - land.edge(px, pz)) * 5 + Math.abs(land.ground(px, pz) - land.ground(mx, mz)) * 1.5 + Math.abs(land.ground(px + 1.5, pz) - land.ground(px - 1.5, pz)) * 2 + Math.abs(land.ground(px, pz + 1.5) - land.ground(px, pz - 1.5)) * 2; if (pc < lp) { lp = pc; bp = { x: px, z: pz, mx: mx, mz: mz, turn: face(px, pz, 0, 0) }; }
      } P.parks.push(bp); clear(bp.x, bp.z, 2.4); clear((bp.x + bp.mx) / 2, (bp.z + bp.mz) / 2, 2); clear(bp.mx, bp.mz, 2);
    }
    // Room for a second and third of some buildings, and for a small tent for everyone who comes home. These are found last, and with dice of their own, so that nothing else on an older mountain has moved
    var rnd2 = window.WINTER_LAND.dice(number * 401 + 7); function found(r, far, room, turned) {
      var best = null, low = 1e9; for (var d = far - 2; d < far + 24; d += 0.75) for (var a = 0; a < 90; a++) {
        var x = Math.cos(a / 90 * 6.2832) * d, z = Math.sin(a / 90 * 6.2832) * d, cost = Math.abs(d - far) * 0.7 + rnd2() * 0.3; if (cost >= low || taken.some(function (t) { return Math.hypot(t[0] - x, t[1] - z) < t[2] + r + (turned ? 0.6 : 0.2); }) || P.parks.some(function (t) { return Math.hypot(t.x - x, t.z - z) < r + 2.4 || Math.hypot((t.x + t.mx) / 2 - x, (t.z + t.mz) / 2 - z) < r + 1.7 || Math.hypot(t.mx - x, t.mz - z) < r + 1.7; })) continue;
        cost += Math.max(0, r + 0.3 - land.edge(x, z)) * 6; var g = land.ground(x, z); cost += (Math.abs(land.ground(x + r, z) - g) + Math.abs(land.ground(x - r, z) - g) + Math.abs(land.ground(x, z + r) - g) + Math.abs(land.ground(x, z - r) - g)) * 5; if (cost < low) { low = cost; best = { x: x, z: z }; }
      } best.r = r; best.turn = face(best.x, best.z, 0, 0); taken.push([best.x, best.z, r]); clear(best.x, best.z, r + 1); return best;
    }
    P.tents = []; for (var tn = 0; tn < 9; tn++) P.tents.push(found(1.35, 9.5)); [['cabin2', 3.5, 14], ['shed2', 1.9, 11], ['rack2', 1.2, 8], ['cabin3', 3.5, 15], ['shed3', 1.9, 13]].forEach(function (p) { P.plots[p[0]] = found(p[1], p[2], 0, true); });
    ['cabin', 'cabin2', 'cabin3'].forEach(function (k) { var q = P.plots[k], c = Math.cos(q.turn), s = Math.sin(q.turn); q.y = -1e9; for (var a = -1; a < 2; a++) for (var b = -1; b < 2; b++) q.y = Math.max(q.y, land.ground(q.x + a * 2.5 * c - b * 1.9 * s, q.z + a * 2.5 * s + b * 1.9 * c)); }); // a cabin's floor is level, at its highest corner
    P.plots.windbreak = { x: 0, z: 0, r: 0.1, turn: Math.atan2(ux, -uz), at: [-ux * 2.5, -uz * 2.5] }; P.plots.fire = { x: 0, z: 0, r: 0.7, turn: 0 };
    P.seats = [1.35, -1.35, 2.75].map(function (a) { var q = Math.atan2(uz, ux) + a; return { x: Math.cos(q) * 1.95, z: Math.sin(q) * 1.95, turn: q + Math.PI / 2 }; });

    P.road = road; function road(kind) { return land.roads.filter(function (o) { return o.kind === kind; })[0]; }
    // A spot beside a road: whichever side is flatter
    function beside(o, i, off) { var dx = o.x[i + 2] - o.x[i - 2], dz = o.z[i + 2] - o.z[i - 2], d = Math.hypot(dx, dz), best = null, low = 1e9; [-1, 1].forEach(function (s) { var x = o.x[i] - dz / d * (o.w[i] + off) * s, z = o.z[i] + dx / d * (o.w[i] + off) * s, g = land.ground(x, z), c = Math.abs(g - o.y[i]) + Math.abs(land.ground(x + 2, z) - land.ground(x - 2, z)) + Math.abs(land.ground(x, z + 2) - land.ground(x, z - 2)); if (c < low) { low = c; best = { x: x, z: z, way: Math.atan2(dx, -dz), side: s, cost: c, rx: o.x[i], rz: o.z[i] }; } }); return best; }
    function search(o, share, off, wide) { var n = o.x.length, i0 = Math.round(share * n), best = null; for (var i = Math.max(6, i0 - wide); i < Math.min(n - 6, i0 + wide); i += 3) { var b = beside(o, i, off); if (!best || b.cost + Math.abs(i - i0) * 0.01 < best.cost) { best = b; b.cost += Math.abs(i - i0) * 0.01; } } return best; }
    window.WINTER_YEAR.PEOPLE.forEach(function (p) { var o = road(p.on), b = search(o, p.far, 0.4, 24); clear(b.x, b.z, 4); var t = { x: b.x, z: b.z, turn: b.way + (rnd() - 0.5) * 0.7 + (rnd() < 0.5 ? Math.PI : 0), kind: p.on }, q = (b.rx - b.x), r = (b.rz - b.z), m = Math.hypot(q, r); t.px = b.x + q / m * 2.3; t.pz = b.z + r / m * 2.3; t.pturn = face(b.x, b.z, b.rx, b.rz); P.lost[p.id] = t; });
    var f = search(road('water'), 0.16, 5.5, 40); clear(f.x, f.z, 5); P.pool = { x: f.x, z: f.z, y: land.ground(f.x, f.z) + 0.12, sx: f.x + (f.rx - f.x) / Math.hypot(f.rx - f.x, f.rz - f.z) * 3.4, sz: f.z + (f.rz - f.z) / Math.hypot(f.rx - f.x, f.rz - f.z) * 3.4, turn: face(f.rx, f.rz, f.x, f.z) };
    for (k = 0; k < 400 && P.bushes.length < 9; k++) { var a = rnd() * 6.2832, r = 45 + rnd() * 140, x = Math.cos(a) * r, z = Math.sin(a) * r; if (land.edge(x, z) < 2.5 || Math.abs(land.ground(x + 2, z) - land.ground(x - 2, z)) + Math.abs(land.ground(x, z + 2) - land.ground(x, z - 2)) > 2.2 || P.bushes.some(function (b) { return Math.hypot(b.x - x, b.z - z) < 28; })) continue; clear(x, z, 1.2); P.bushes.push({ x: x, z: z, turn: rnd() * 6 }); }
    // The way home: a rockslide first, and then the bridge that isn't there any more
    var H = land.home, i = 12, w; P.slide = { x: H.x[i], z: H.z[i], turn: Math.atan2(H.x[i + 2] - H.x[i - 2], -(H.z[i + 2] - H.z[i - 2])) }; for (w = i; w < H.x.length - 2 && land.river(H.x[w], H.z[w]) > 25.5; w++); P.bridge = { x: H.x[w], z: H.z[w], turn: Math.atan2(H.x[w + 1] - H.x[w - 1], -(H.z[w + 1] - H.z[w - 1])) };
    // Where nothing grows: under everything that stands at camp. The last number is 1 where a roof keeps the snow off too
    P.floors = function (Y) { var q = P.plots, on = function (k) { return Y.built[k] || !!Y.site(k); }, out = [[q.tent.x, q.tent.z, 1.75, 1], [q.store.x, q.store.z, 1.35, 0], [q.pile.x, q.pile.z, 1.0, 0]]; [['cabin', 3.1, 1], ['cabin2', 3.1, 1], ['cabin3', 3.1, 1], ['shed', 1.8, 1], ['shed2', 1.8, 1], ['shed3', 1.8, 1], ['cellar', 2.0, 0], ['bench', 1.0, 0], ['rack', 1.0, 0], ['rack2', 1.0, 0]].forEach(function (b) { if (on(b[0])) out.push([q[b[0]].x, q[b[0]].z, b[1], Y.built[b[0]] ? b[2] : 0]); }); Y.crew.forEach(function (c) { if (!c.bed) { var t = P.tents[c.slot]; out.push([t.x, t.z, 1.05, 1]); } }); return out; };
    P.away = function (Y) { var out = []; P.finds.forEach(function (f) { var st = Y.finds[f.id]; if (Y.built[f.id]) out.push([f.x, f.z, 3.1, 1]); else if (f.kind === 'cache' && st && st.open) out.push([f.x, f.z, 1.3, 1]); }); if (Y.pitch && Y.pitch.at === 'up') out.push([Y.pitch.x, Y.pitch.z, 1.6, 1]); return out; };
    // What can be bumped into, given what's been built and who's still out there
    P.solids = function (Y) {
      var out = [{ x: 0, z: 0, r: 0.72 }], q = P.plots; function at(p, a, b, r, room) { var c = Math.cos(p.turn), s = Math.sin(p.turn); out.push({ x: p.x + a * c - b * s, z: p.z + a * s + b * c, r: r, room: room }); }
      at(q.store, -0.5, 0, 0.45); at(q.store, 0.5, 0, 0.45); at(q.tent, 0, 0.2, 1.0); at(q.tent, 0, -0.7, 0.9); if (!Y.built.shed) at(q.pile, 0, 0, 0.6);
      ['shed', 'shed2', 'shed3'].forEach(function (k) { if (Y.built[k]) { at(q[k], -0.7, 0, 0.7); at(q[k], 0.7, 0, 0.7); } }); Y.crew.forEach(function (c) { if (!c.bed) at(P.tents[c.slot], 0, 0.1, 0.85); }); if (Y.built.bench) { at(q.bench, -0.45, 0, 0.42); at(q.bench, 0.45, 0, 0.42); } ['rack', 'rack2'].forEach(function (k) { if (Y.built[k]) { at(q[k], -0.75, 0, 0.25); at(q[k], 0.75, 0, 0.25); } }); if (Y.built.cellar) at(q.cellar, 0, 0.1, 1.45);
      /* On foot you can go in, so the walls stop you and not these: rooms.js */ ['cabin', 'cabin2', 'cabin3'].forEach(function (k) { if (Y.built[k]) [-1.7, 0, 1.7].forEach(function (x) { at(q[k], x, -1, 1.05, 1); at(q[k], x, 1, 1.05, 1); }); if (Y.built[k]) [-2.35, 2.35].forEach(function (x) { at(q[k], x, -1.75, 0.5, 1); at(q[k], x, 1.75, 0.5, 1); }); }); if (Y.built.windbreak) for (var a = -2; a <= 2; a++) at(q.windbreak, Math.sin(a * 0.42) * 2.5, Math.cos(a * 0.42) * 2.5, 0.4);
      P.seats.forEach(function (s) { [-0.6, 0, 0.6].forEach(function (a) { at(s, a, 0, 0.17); }); }); out.push({ x: P.pool.x, z: P.pool.z, r: 2.35 }); P.bushes.forEach(function (b) { out.push({ x: b.x, z: b.z, r: 0.5 }); });
      P.finds.forEach(function (f) { if (f.kind === 'cache') { out.push({ x: f.x, z: f.z, r: 0.75 }); return; } var q = P.plots[f.id]; if (Y.built[f.id]) { [-1.7, 0, 1.7].forEach(function (x) { at(q, x, -1, 1.05, 1); at(q, x, 1, 1.05, 1); }); [-2.35, 2.35].forEach(function (x) { at(q, x, -1.75, 0.5, 1); at(q, x, 1.75, 0.5, 1); }); } else { for (var a = -2.4; a <= 2.5; a += 0.8) { at(q, a, 2, 0.3); if (Math.abs(a) > 0.9) at(q, a, -2, 0.3); } for (a = -1.2; a <= 1.3; a += 0.8) { at(q, -2.6, a, 0.3); at(q, 2.6, a, 0.3); } at(q, 1.85, 0.65, 0.6); } });
      Y.lost.forEach(function (p) { var t = P.lost[p.id]; if (!p.home && !p.aboard) out.push({ x: t.px, z: t.pz, r: 0.3 }); }); if (Y.slide > 0.3) [-3.6, -1.8, 0, 1.8, 3.6].forEach(function (x) { at(P.slide, x, 0, 1.3); }); [-1.8, -0.6, 0.6, 1.8].forEach(function (x) { at(P.bridge, x, 0, 0.6); }); return out;
    };
    window.WINTER_FINDS.make(land, P, number); return P;
  }
  return { make: make, face: face };
})();
