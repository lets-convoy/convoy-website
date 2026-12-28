// What stands on the road in the newer stages: thin ice, mine towers, rock slides and avalanches, islands where the road forks, packed tracks and thick dust.
// The rules for all of it are in sim.js. This only draws what they say, so a restart or news from the host shows at once.
//   var H = HOT_HAZARDS.build(stage, road, land, { solid, puff })   null if the stage has none of it
//   H.still          things that stand there: [{ mesh, at, x, z, r, s }]. The towers' `at` changes as they fall
//   H.pose(sim)      puts the towers where they are now. True once after one lands, or a slide has settled, when its shadow has changed
//   H.list(sim, time, calm, list, eye)   adds everything else to a list to draw
//   H.tick(sim, dt)  dust, splinters and splashes
window.HOT_HAZARDS = (function () {
  'use strict';
  var GL = window.HOT_GL, M = GL.M, SIM = window.HOT_SIM, SLAB = 8, at = {};
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hash(a, b) { var n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return n - Math.floor(n); }
  function blend(a, b, k) { return '#' + [1, 3, 5].map(function (i) { var x = parseInt(a.substr(i, 2), 16), y = parseInt(b.substr(i, 2), 16); return ('0' + Math.round(x + (y - x) * k).toString(16)).slice(-2); }).join(''); }
  function size(k, h) { var m = M.pose(0, 0, 0, 0, 0, 0).slice(); m[0] = m[10] = k; m[5] = h == null ? k : h; return m; }

  function build(stage, road, land, tool) {
    var P = window.HOT_PROPS; if (!P || !stage.traps && !stage.forks && !stage.track && !stage.dusty) return null;
    var L = land.look, rules = new SIM.Sim(stage, { road: road, kinds: [0, 1, 2, 3, 4] }), still = [], towers = [], slides = [], ices = [], packed = [], clouds = [], cold = /snow|frozen|powder|blizzard/.test(stage.look);
    var slider = cold ? window.HOT_AVALANCHE : window.HOT_SLIDE, kind = cold ? 'ava' : 'slide';
    function spot(s, x, up) { road.at(s, at); return [at.x + Math.cos(at.th) * x, at.y + (up || 0), at.z + Math.sin(at.th) * x]; }
    function floor(p, y) { var f = land.floor(p[0], p[2]); return f ? f.h : y; }
    function sheet() {
      var v = [], c = []; function tri(a, b, d, col) { v.push(a[0], a[1], a[2], b[0], b[1], b[2], d[0], d[1], d[2]); c.push(col); }
      return { c: c, quad: function (a, b, d, e, col) { tri(a, b, d, col); tri(a, d, e, col); }, mesh: function () { return { v: v, c: c, plain: true }; } };
    }
    // A strip laid on the road from s to to, between two edges that can move as it goes
    function strip(s, to, left, right, up, color, every) {
      var m = sheet(), n = Math.max(1, Math.round((to - s) / (every || 2))); for (var i = 0; i < n; i++) { var a = s + (to - s) * i / n, b = s + (to - s) * (i + 1) / n; m.quad(spot(a, left(a), up), spot(a, right(a), up), spot(b, right(b), up), spot(b, left(b), up), color); }
      road.at((s + to) / 2, at); return { mesh: tool.solid(m.mesh()), line: false, x: at.x, z: at.z, r: (to - s) / 2 + 6, s: s, end: to };
    }
    function prop(name, look, s, x, turn, k, lift) { var p = spot(s, x, lift || 0), th = at.th; still.push({ mesh: tool.solid(P.get(name, look)), at: M.mul(M.pose(p[0], p[1], p[2], th + turn, 0, 0), size(k || 1)), x: p[0], z: p[2], r: 5, s: s }); }

    // ---------- Where the road forks: a low hump of ground with stones and trees on it, and a sign at the near end ----------
    var TREE = /redrock|mesa|slickrock|badlands|dusk|dunes/.test(stage.look) ? null : cold ? 'snag' : /aspen/.test(stage.look) ? 'aspentall' : 'pineslim';
    rules.forks.forEach(function (f, i) {
      for (var from = f.s; from < f.to; from += SLAB) (function (from, to) {
        var m = sheet(), n = Math.max(1, Math.round((to - from) / 2)); function ring(s) { var r = rules.island(f, s), h = Math.min(1.15, r * 0.62) * (0.85 + hash(Math.round(s), i) * 0.3), lean = (hash(Math.round(s), i + 9) - 0.5) * 0.5 * r; return [spot(s, f.x - r - 0.25, -0.05), spot(s, f.x - r * 0.5 + lean, h), spot(s, f.x + r * 0.45 + lean, h * 0.92), spot(s, f.x + r + 0.25, -0.05)]; }
        for (var j = 0; j < n; j++) { var a = ring(from + (to - from) * j / n), b = ring(from + (to - from) * (j + 1) / n); m.quad(a[0], a[1], b[1], b[0], L.steep); m.quad(a[1], a[2], b[2], b[1], j % 2 ? L.a : L.b); m.quad(a[2], a[3], b[3], b[2], L.steep); }
        road.at((from + to) / 2, at); still.push({ mesh: tool.solid(m.mesh()), line: false, at: null, x: at.x, z: at.z, r: 8, s: from });
      })(from, Math.min(f.to, from + SLAB));
      prop('forksign', { mirror: f.short < 0 }, f.s + 5, f.x, 0, 1, 0.35);
      for (var s = f.s + 11, k = 0; s < f.to - 9; s += 6, k++) {
        var r = rules.island(f, s), tree = TREE && k % 2 && r > 1; if (r < 0.8) continue;
        prop(tree ? TREE : ['tooth', 'slab', 'split', 'stones'][Math.floor(hash(s, 3) * 4)], tree ? {} : { rock: L.steep, top: blend(L.steep, '#FFFFFF', 0.18) }, s, f.x + (hash(s, 5) - 0.5) * r * 0.5, hash(s, 7) * 6.28, tree ? 0.75 : Math.min(0.8, r * 0.5), Math.min(1, r * 0.55));
      }
    });

    rules.traps.forEach(function (f) {
      var A = SIM.TRAPS[f.what], mid = f.s + A.long / 2;
      // ---------- Mine towers ----------
      if (A.tall) {
        var p = spot(mid, f.side * f.foot), th = at.th + (f.side > 0 ? Math.PI : 0), base = floor(p, at.y) - 0.1, flat = 9; road.at(mid, at);
        // How far over it can go before some of it rests on the ground, the road most likely
        for (var d = 5; d <= A.tall; d += 1) { var q = spot(mid, f.side * (f.foot - d)), y = Math.abs(f.foot - d) < road.get('w', mid) + 0.4 ? at.y : floor(q, at.y); flat = Math.min(flat, Math.atan2(base - y, d)); }
        var t = { f: f, base: [p[0], base, p[2]], th: th, flat: Math.PI / 2 + flat, down: false, item: { mesh: tool.solid(P.get('minetower')), at: M.pose(p[0], base, p[2], th, 0, 0), x: p[0], z: p[2], r: 16, s: f.s } }; towers.push(t); still.push(t.item);
        still.push({ mesh: tool.solid(P.get('mineshed')), at: M.pose(p[0], base, p[2], th, 0, 0), x: p[0], z: p[2], r: 14, s: f.s });
        return;
      }
      // ---------- Rock slides: a bare cliff, then rocks bouncing down it, then a heap over half the road. The pieces are in slide.js ----------
      // On snow it's an avalanche: the same rules and timing, with the pieces in avalanche.js
      if (A.deep) {
        var R = slider, look = R.looks[R.places[stage.look]], w0 = road.get('w', mid), b = spot(mid, f.side * w0), turn = at.th + f.side * Math.PI / 2, tilt = size(1); tilt[1] = -f.side * at.g; // Leans with the hill the road is on
        var from0 = M.mul(M.pose(b[0], b[1], b[2], turn, 0, 0), tilt), one0 = { f: f, at: from0, x: b[0], z: b[2], look: look, done: false, fan: { mesh: tool.solid(R.get(kind + 'fan', look)), at: from0 }, mound: tool.solid(R.get(kind + 'mound', look)), chunk: {}, powder: cold ? tool.solid(R.get('avadust', look)) : null };
        [1, 2, 3, 4].forEach(function (n) { one0.chunk['chunk' + n] = tool.solid(R.get('chunk' + n, look)); }); slides.push(one0);
        still.push({ mesh: tool.solid(R.get(cold ? 'avaslope' : 'slidecliff', look)), at: from0, x: b[0], z: b[2], r: 24, s: f.s });
        // Two signs on the way: one early, one just before it
        [75, 28].forEach(function (d) { var s = f.s - d, p = spot(s, f.side * (road.get('w', s) + 1.3)); still.push({ mesh: tool.solid(R.get(kind + 'sign')), at: M.pose(p[0], p[1] - 0.2, p[2], at.th, 0, 0), x: p[0], z: p[2], r: 5, s: s }); });
        return;
      }
      // ---------- Thin ice: a dark patch, then cracks, then open water with pieces of ice in it ----------
      var lo = Math.min(f.at, 0.4), wide = road.get('w', mid), one = { f: f, floes: [], cracks: [] };
      function inner(s) { return f.side * (lo + 0.35 * Math.sin(s * 1.3) + 0.25 * Math.sin(s * 2.9 + 1)); } function outer(s) { return f.side * (road.get('w', s) - 0.35 + 0.2 * Math.sin(s * 1.7)); }
      function ends(e, k) { return function (s) { var u = Math.min(s - f.s, f.to - s), c = f.side * (lo + wide) / 2; return c + (e(s) - c) * Math.min(1, 0.55 + u * 0.22) * k; }; } // Rounded off at both ends
      one.rim = strip(f.s, f.to, ends(inner, 1.05), ends(outer, 1.03), 0.045, '#EAF3F5', 1); one.thin = strip(f.s + 0.5, f.to - 0.5, ends(inner, 0.93), ends(outer, 0.95), 0.06, '#3D6F85', 1); one.water = strip(f.s + 0.5, f.to - 0.5, ends(inner, 0.95), ends(outer, 0.96), 0.07, '#1F4050', 1);
      [0.27, 0.73].forEach(function (k, n) { var s = f.s + A.long * k, p = spot(s, f.side * (lo + wide) / 2, 0.075), w = (wide - lo) / 4; one.cracks.push({ mesh: tool.solid(P.get('icecracks')), line: false, at: M.mul(M.pose(p[0], p[1], p[2], at.th + (n ? Math.PI : 0), 0, 0), (function () { var m = size(1); m[0] = w; return m; })()) }); });
      for (var j = 0; j < 13; j++) { var s = f.s + 1.6 + (A.long - 3.2) * (j + 0.5) / 13, x = f.side * (lo + 0.9 + (wide - lo - 1.8) * hash(j, f.i + 2)), w = spot(s, x, 0); one.floes.push({ mesh: tool.solid(P.get('floe' + (1 + Math.floor(hash(j, f.i + 5) * 4)), { leaf: j % 3 ? '#A9CBD6' : '#7FA6B5' })), p: w, turn: hash(j, 8) * 6.28, h: hash(j, 11), c: Math.cos(at.th), n: Math.sin(at.th) }); }
      one.x = one.rim.x; one.z = one.rim.z; ices.push(one);
    });

    // ---------- Tracks pressed hard by everyone before you ----------
    if (stage.track) (function () {
      var tone = blend(L.rut, L.steep, cold ? 0.3 : 0.32), rim = blend(L.rut, L.steep, 0.08); function side(k) { return function (s) { var w = road.get('w', s) - 0.4; return clamp(road.track(s) + k, -w, w); }; }
      for (var s = 0; s + SLAB < road.len; s += SLAB) { for (var ok = true, q = 0; q <= SLAB && ok; q += 1) ok = road.pressed(s + q) && !road.missing(s + q); if (!ok) continue; [[-1.95, -1.55, rim], [-1.55, 1.55, tone], [1.55, 1.95, rim]].forEach(function (b) { var t = strip(s, s + SLAB, side(b[0]), side(b[1]), 0.05, b[2]); t.x0 = road.track(s + 4); packed.push(t); }); }
    })();

    // Dust is flat shapes with no light or outline of their own, or it looks like boulders
    var dust = null; if (stage.dusty) dust = [['puffbig', 0], ['puff', -0.35], ['puffbig', 0.3], ['puff', 0.6], ['puffbig', -0.2]].map(function (d) { var color = d[1] < 0 ? blend(L.dust, '#FFFFFF', -d[1]) : blend(L.dust, L.rut, d[1]), own = {}, m; own[color] = 1; m = P.get(d[0], { leaf: color }); GL.prepare(m, own); return m; });

    var H = { still: still, towers: towers, clouds: clouds };
    H.pose = function (s) {
      var moved = false;
      towers.forEach(function (t) {
        var f = s.traps[t.f.i], A = SIM.TRAPS.tower, a = f && f.open ? s.time - (f.open - A.drop) : -1, k = 0; if (a >= A.drop) { var b = a - A.drop; k = 1 - (b < 0.35 ? Math.sin(b / 0.35 * Math.PI) * 0.035 : 0); } else if (a > 0) { var u = a / A.drop; k = 0.05 * Math.min(1, u * 5) + Math.sin(a * 14) * 0.004 * (1 - u) + 0.95 * u * u * u; }
        t.item.at = M.pose(t.base[0], t.base[1], t.base[2], t.th, 0, t.flat * k); var down = a >= A.drop; if (down !== t.down) { t.down = down; moved = true; }
      });
      slides.forEach(function (o) { var f = s.traps[o.f.i], done = !!f.open && s.time - (f.open - SIM.TRAPS.slide.drop) >= slider.lasts; if (done !== o.done) { o.done = done; moved = true; } });
      return moved;
    };
    H.list = function (s, time, calm, list, shows, eye) {
      function lost(p) { return s.front > p.s - 2 || s.falls.some(function (f) { return f.open && p.end > f.s && p.s < f.to && p.x0 * f.side > -1.9; }); }
      packed.forEach(function (p) { if (Math.hypot(p.x - eye[0], p.z - eye[2]) < 260 && !lost(p) && shows(p.x, p.z, p.r)) list.push(p); });
      slides.forEach(function (o) {
        if (s.front > o.f.s - 2 || !shows(o.x, o.z, 14)) return; var f = s.traps[o.f.i], a = f.open ? s.time - (f.open - SIM.TRAPS.slide.drop) : -1; if (a < 0) return;
        if (o.done) { list.push(o.fan); return; } var now = slider.fall(a);
        if (now.heap) { var up = size(1); up[5] = now.heap; list.push({ mesh: o.mound, at: M.mul(o.at, up) }); }
        now.rocks.forEach(function (r) { list.push({ mesh: o.chunk[r.name], at: M.mul(o.at, M.pose(r.x, r.y, r.z, r.yaw, r.pitch, 0, r.size)) }); });
        if (o.powder) now.dust.forEach(function (d) { list.push({ mesh: o.powder, line: false, at: M.mul(o.at, M.pose(d.x, d.y, d.z, 0, 0, 0, d.size)) }); });
      });
      ices.forEach(function (o) {
        if (s.front > o.f.s - 2 || !shows(o.x, o.z, 16)) return; var f = s.traps[o.f.i], a = f.open ? s.time - f.open : -9; list.push(o.rim, a < 0 ? o.thin : o.water);
        if (f.open && a < 0.12) o.cracks.forEach(function (c) { list.push(c); });
        if (a >= 0) o.floes.forEach(function (p) {
          var q = Math.min(1, a / 1.1), rock = calm ? 0 : Math.sin(time * 1.3 + p.h * 9), tip = Math.sin(q * Math.PI) * (p.h - 0.3) * 1.1, out = q * (p.h - 0.5) * 0.9;
          list.push({ mesh: p.mesh, at: M.pose(p.p[0] + p.c * out, p.p[1] - 0.08 + rock * 0.03, p.p[2] + p.n * out, p.turn + q * (p.h - 0.5) * 1.6, tip + rock * 0.035, (0.5 - p.h) * tip) });
        });
      });
      if (dust) clouds.forEach(function (d) {
        var k = d.age / d.life, r = d.r * (0.35 + 0.75 * Math.sqrt(k)) * (k > 0.72 ? Math.max(0.05, (1 - k) / 0.28) : 1), gap = Math.hypot(d.x - eye[0], d.z - eye[2]); if (gap < 2 + r * 1.9 || !shows(d.x, d.z, 4)) return; // One right on the windscreen would hide everything
        list.push({ mesh: dust[d.n % 5], line: false, at: M.mul(M.pose(d.x, d.y, d.z, d.turn, 0, 0), size(r)) });
      });
    };
    H.tick = function (s, dt) {
      if (dust) {
        s.trucks.forEach(function (t) { if (t.out || t.down > 0 || t.air > 0 || t.v < 9) return; t.i in owed || (owed[t.i] = 0); owed[t.i] += dt * t.v / 2.2; while (owed[t.i] > 1) { owed[t.i]--; if (clouds.length > 170) clouds.shift(); var n = made++, p = spot(Math.max(0, t.s - 3), t.x + (hash(n, 1) - 0.5) * 1.6); clouds.push({ x: p[0], y: p[1] - 0.15, z: p[2], turn: hash(n, 2) * 6.28, r: 0.55 + hash(n, 3) * 0.65, n: n, age: 0, life: 1.7 + hash(n, 4) * 0.9, vx: Math.sin(at.th) * t.v * 0.12, vz: -Math.cos(at.th) * t.v * 0.12 }); } });
        for (var i = clouds.length - 1; i >= 0; i--) { var d = clouds[i]; d.age += dt; d.y += dt * 0.65; d.x += d.vx * dt; d.z += d.vz * dt; if (d.age >= d.life) clouds.splice(i, 1); }
      }
      s.traps.forEach(function (f) {
        if (!f.open) { last[f.i] = -9; return; } var a = s.time - f.open, was = last[f.i]; last[f.i] = a; if (a > (SIM.TRAPS[f.what].deep ? 2 : 0.5) || was == null) return;
        var A = SIM.TRAPS[f.what], mid = f.s + A.long / 2, w = road.get('w', mid), hit = was < 0 && a >= 0, n, p;
        if (A.deep) { // Pebbles skip over the road first, then dust all along the front as the rocks arrive
          var since = a + A.drop, near = f.side * w, m = since < 4.2 ? Math.random() < dt * (since < 1.8 ? 26 : 40) ? 1 : 0 : 0; if (was < -A.spill * 0.6 && a >= -A.spill * 0.6) m = 26;
          for (; m > 0; m--) { var small = since < 1.8, d = small ? -Math.random() * 3 : Math.random() * A.deep; p = spot(f.s + Math.random() * A.long, near - f.side * d); var over = -f.side * (small ? 3 + Math.random() * 4 : Math.random() * 3), c = Math.cos(at.th), n1 = Math.sin(at.th), look1 = slider.looks[slider.places[stage.look]]; tool.puff(p[0], p[1] + (small ? 2.5 : 0.5), p[2], small ? 0.1 + Math.random() * 0.12 : 0.6 + Math.random() * 1.1, small ? look1.top : look1.dust, small ? 1.2 : 0.8, c * over, small ? 1.5 : 1 + Math.random() * 3, n1 * over, small ? 1.1 : 1 + Math.random() * 0.7); }
          return;
        }
        if (A.tall) { for (n = hit ? 34 : a < 0 && Math.random() < dt * 14 ? 1 : 0; n > 0; n--) { p = spot(mid + (Math.random() - 0.5) * 7, f.side * (hit ? f.foot - Math.random() * A.tall : f.foot)); tool.puff(p[0], (hit ? p[1] : Math.max(p[1], floor(p, p[1]))) + 0.4, p[2], 0.5 + Math.random() * 0.9, L.dust, 0.75, (Math.random() - 0.5) * 6, 1.5 + Math.random() * 4, (Math.random() - 0.5) * 6, 1 + Math.random() * 0.6); } }
        else for (n = hit ? 26 : a < 0 && Math.random() < dt * 30 ? 1 : 0; n > 0; n--) { p = spot(f.s + Math.random() * A.long, f.side * Math.random() * w); tool.puff(p[0], p[1] + 0.2, p[2], hit ? 0.35 + Math.random() * 0.4 : 0.2, hit ? '#CFE3EA' : '#F4F8F8', 0.8, (Math.random() - 0.5) * 4, 2 + Math.random() * (hit ? 5 : 2), (Math.random() - 0.5) * 4, 0.7); }
      });
    };
    var owed = {}, made = 0, last = {};
    H.meshes = function () { return packed.concat(ices.reduce(function (a, o) { return a.concat(o.rim, o.thin, o.water); }, []), still.filter(function (e) { return !e.at; })).map(function (p) { return p.mesh; }); };
    return H;
  }
  return { build: build };
})();
