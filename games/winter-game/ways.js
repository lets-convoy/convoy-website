// What people at camp and their trucks need to know of the mountain: where the trees are, how deep the snow is, and how to get from one place to another without walking through anything.
//   WINTER_WAYS.make(land, sim, P, page)   the real mountain. page: { fell(tree), picked, taken(id) }, what the page keeps or draws
//   WINTER_WAYS.plain(number, Y)           no mountain at all, only likely distances. The scripted years use this one
window.WINTER_WAYS = (function () {
  'use strict';
  var DAY = window.WINTER_YEAR.DAY, FIRM = 0.35;

  // The shortest way over a grid of squares, then pulled straight wherever nothing is in between
  function find(ax, az, bx, bz, gap, open, slow) {
    var W = 4096, i0 = Math.round(ax / gap), j0 = Math.round(az / gap), i1 = Math.round(bx / gap), j1 = Math.round(bz / gap), start = (i0 + 2048) * W + j0 + 2048, goal = (i1 + 2048) * W + j1 + 2048, cost = new Map([[start, 0]]), from = new Map(), heap = [[0, start]], done = new Set(), seen = new Map(), n = 0, near = start, low = 1e9;
    function push(e) { heap.push(e); var i = heap.length - 1; while (i) { var p = i - 1 >> 1; if (heap[p][0] <= heap[i][0]) break; var t = heap[p]; heap[p] = heap[i]; heap[i] = t; i = p; } }
    function pop() { var top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; for (var i = 0; ;) { var l = i * 2 + 1, r = l + 1, m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; var t = heap[m]; heap[m] = heap[i]; heap[i] = t; i = m; } } return top; }
    function free(i, j, k) { var v = seen.get(k); if (v === undefined) seen.set(k, v = open(i * gap, j * gap) || Math.hypot(i - i0, j - j0) < 1.6 || Math.hypot(i - i1, j - j1) < 1.6 ? 1 + slow(i * gap, j * gap) : 0); return v; }
    while (heap.length && n++ < 3500) {
      var k = pop()[1]; if (done.has(k)) continue; done.add(k); if (k === goal) { near = k; break; } var i = Math.floor(k / W) - 2048, j = k % W - 2048, h = Math.hypot(i - i1, j - j1); if (h < low) { low = h; near = k; }
      for (var a = -1; a < 2; a++) for (var b = -1; b < 2; b++) { if (!a && !b) continue; var q = (i + a + 2048) * W + j + b + 2048, f = free(i + a, j + b, q); if (!f || done.has(q)) continue; if (a && b && (!free(i + a, j, (i + a + 2048) * W + j + 2048) || !free(i, j + b, (i + 2048) * W + j + b + 2048))) continue; var c = cost.get(k) + (a && b ? 1.414 : 1) * f; if (c < (cost.has(q) ? cost.get(q) : 1e9)) { cost.set(q, c); from.set(q, k); push([c + Math.hypot(i + a - i1, j + b - j1) * 1.35, q]); } }
    }
    var out = [], at = near; while (at !== undefined) { out.push([(Math.floor(at / W) - 2048) * gap, (at % W - 2048) * gap]); at = from.get(at); } out.reverse(); out[0] = [ax, az]; if (near === goal || low < 3) out[out.length - 1] = [bx, bz]; if (out.length === 1) out.push([bx, bz]);
    function clear(p, q) { var d = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.ceil(d / (gap * 0.6)), first = slow(p[0], p[1]); for (var i = 1; i < n; i++) { var x = p[0] + (q[0] - p[0]) * i / n, z = p[1] + (q[1] - p[1]) * i / n; if (Math.min(i, n - i) * d / n > gap * 1.5 && !open(x, z)) return false; if (d > 6 && slow(x, z) > first + 0.6) return false; } return true; }
    var pulled = [out[0]], at2 = 0; while (at2 < out.length - 1) { var far = at2 + 1; for (var t = Math.min(out.length - 1, at2 + 40); t > far; t--) if (clear(out[at2], out[t])) { far = t; break; } pulled.push(out[far]); at2 = far; } return pulled;
  }
  function long(p) { var d = 0; for (var i = 1; i < p.length; i++) d += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return d; }

  function make(land, sim, P, page) {
    var F = { real: true, P: P };
    function open(fat) { return function (x, z) { var ok = true; sim.solid(x, z, function (a, b, r) { if (ok && Math.hypot(a - x, b - z) < r + fat) ok = false; }); var J = fat > 1 && F.around; if (ok && J) for (var k = -1; k < 2; k += 2) if (Math.hypot(J.x + Math.sin(J.head) * k * 1.05 - x, J.z - Math.cos(J.head) * k * 1.05 - z) < 0.95 + fat) ok = false; return ok && land.river(x, z) > 20; }; }
    function slow(x, z) { var g = Math.hypot(land.ground(x + 1, z) - land.ground(x - 1, z), land.ground(x, z + 1) - land.ground(x, z - 1)) / 2, s = sim.depth(x, z) * Math.max(0, sim.left(x, z) - FIRM); return Math.max(0, g - 0.25) * 3 + Math.max(0, g - 0.7) * 30 + s * 2.2; }
    F.path = function (ax, az, bx, bz, fat) { var d = Math.hypot(ax - bx, az - bz); return find(ax, az, bx, bz, fat > 1 ? 1.5 : d > 55 ? 2 : 1, open(fat || 0.34), slow); };
    F.long = long;
    // How far legs sink at a spot, and the same once somebody has gone through it
    F.sink = function (x, z, push) { return sim.depth(x, z) * Math.max(0, sim.left(x, z) - FIRM) * (push || 0.78); };
    F.grade = function (x, z, ux, uz) { return (land.ground(x + ux * 0.6, z + uz * 0.6) - land.ground(x - ux * 0.6, z - uz * 0.6)) / 1.2; };
    F.press = function (x, z, ux, uz, side, light) { sim.trample(x, z, ux, uz, side, light); };
    F.wheels = function (x, z, head, went, t) { if (!t) return sim.roll(x, z, head, went); t.wet = (t.wet || 0) + went; if (t.wet > 0.45) { sim.roll(x, z, head, t.wet); t.wet = 0; } };
    // Trees worth walking to, the nearest first
    F.trees = function (x, z, skip) {
      for (var R = 50; R < 420; R *= 1.7) {
        var got = [], a0 = Math.floor((x - R + land.half) / 48), a1 = Math.floor((x + R + land.half) / 48), b0 = Math.floor((z - R + land.half) / 48), b1 = Math.floor((z + R + land.half) / 48), see = function (tx, tz, r, rock, id) { if (rock || skip(id)) return; var d = Math.hypot(tx - x, tz - z); if (d > R || Math.hypot(tx, tz) < 15 || (page.taken && page.taken(id))) return; got.push({ id: id, x: tx, z: tz, r: r, d: d, cost: d + Math.hypot(tx, tz) * 0.8 }); };
        for (var a = a0; a <= a1; a++) for (var b = b0; b <= b1; b++) land.solid(a * 48 - land.half + 24, b * 48 - land.half + 24, see);
        got = got.filter(function (t) { return slow(t.x, t.z) < 2.2 + sim.snow * 2.5; }); if (got.length > 2 || (got.length && R > 240)) return got.sort(function (p, q) { return p.cost - q.cost; }).slice(0, 5);
      } return [];
    };
    F.standing = function (t) { var ok = false; land.solid(t.x, t.z, function (x, z, r, rock, id) { if (id === t.id) ok = true; }); return ok; };
    F.fell = function (t, c) { page.fell([t.id, t.x, t.z, t.r], c); };
    F.bushes = P.bushes; F.ripe = function (i, now) { return !(page.picked()[i] > now - DAY * 1.6); }; F.pick = function (i, now) { page.picked()[i] = now; };
    // Along a road, from camp to the spot on it nearest to (x, z). Every road comes in to camp on its own line
    F.road = function (kind, x, z) { var all = []; ['yard', 'to camp'].forEach(function (n) { land.all.forEach(function (o) { if (o.kind === kind && (o.id === n || o.name === n)) for (var i = 0; i < o.x.length; i += 2) all.push([o.x[i], o.z[i]]); }); }); var r = P.road(kind), best = 0, low = 1e9, i; for (i = 0; i < r.x.length; i++) { var d = Math.hypot(r.x[i] - x, r.z[i] - z); if (d < low) { low = d; best = i; } } for (i = 0; i <= best; i += 2) all.push([r.x[i], r.z[i]]); return all; };
    // The road home from wherever this is
    F.homeward = function (x, z) { var best = null, low = 1e9; land.roads.forEach(function (o) { for (var i = 0; i < o.x.length; i += 3) { var d = Math.hypot(o.x[i] - x, o.z[i] - z); if (d < low) { low = d; best = o.kind; } } }); var w = F.road(best, x, z).reverse(); return [[x, z]].concat(w.slice(1, w.length - 5)); };
    F.y = function (x, z) { return sim.top(x, z); }; return F;
  }

  function plain(number, Y) {
    var rnd = window.WINTER_LAND.dice(number * 53 + 5), F = { real: false }, trees = [], i; for (i = 0; i < 540; i++) { var r = 22 + Math.sqrt(rnd()) * 230, a = rnd() * 6.2832; trees.push({ id: i, x: Math.cos(a) * r, z: Math.sin(a) * r, r: 0.3 }); } var pack = {}, picked = {}, fall = [0, 0, 0, 0.02, 0.12, 0.42, 0.85, 1.3, 1.65, 1.75, 1.2, 0.35, 0], far = 480 + rnd() * 520, pa = rnd() * 6.28;
    function snow() { var i = Math.floor(Y.month), f = Y.month - i; return fall[i] + (fall[i + 1] - fall[i]) * f; }
    F.path = function (ax, az, bx, bz) { return [[ax, az], [bx, bz]]; }; F.long = long; F.grade = function () { return 0.04; };
    F.sink = function (x, z, push) { var k = Math.round(x / 4) + ',' + Math.round(z / 4), was = pack[k], left = was ? 1 - (1 - was.l) * Math.exp(-(Y.t - was.t) / (DAY * (Y.storm > 0.3 ? 0.4 : 4))) : 1; return Math.hypot(x, z) < 14 ? 0 : snow() * (Math.abs(x * Math.sin(pa) - z * Math.cos(pa)) < 5 ? 0.3 : 0.85) * Math.max(0, left - FIRM) * (push || 0.78); };
    F.press = F.wheels = function (x, z) { pack[Math.round(x / 4) + ',' + Math.round(z / 4)] = { l: 0.45, t: Y.t }; };
    F.trees = function (x, z, skip) { return trees.filter(function (t) { return !skip(t.id); }).map(function (t) { return Object.assign({ d: Math.hypot(t.x - x, t.z - z), cost: Math.hypot(t.x - x, t.z - z) + Math.hypot(t.x, t.z) * 0.8 }, t); }).sort(function (p, q) { return p.cost - q.cost; }).slice(0, 5); };
    F.standing = function (t) { return trees.some(function (q) { return q.id === t.id; }); }; F.fell = function (t) { trees = trees.filter(function (q) { return q.id !== t.id; }); }; F.cut = function () { var t = F.trees(0, 0, function () { return false; })[0]; if (t) F.fell(t); return t ? t.d : 200; };
    F.bushes = []; for (i = 0; i < 9; i++) { var b = 45 + rnd() * 140, c = rnd() * 6.28; F.bushes.push({ x: Math.cos(c) * b, z: Math.sin(c) * b }); } F.ripe = function (i, now) { return !(picked[i] > now - DAY * 1.6); }; F.pick = function (i, now) { picked[i] = now; };
    F.road = function () { var o = []; for (var d = 13; d < far; d += 4) o.push([Math.cos(pa) * d, Math.sin(pa) * d]); return o; };
    F.P = { plots: { pile: { x: 4, z: 2, r: 1.1 }, shed: { x: 8, z: 3, r: 1.9 }, store: { x: -4, z: 2, r: 1.2 }, cabin: { x: 0, z: 10, r: 3.5, turn: 0 }, cabin2: { x: 9, z: 12, r: 3.5, turn: 0 }, cabin3: { x: -9, z: 12, r: 3.5, turn: 0 }, shed2: { x: 12, z: 3, r: 1.9 }, shed3: { x: 12, z: -3, r: 1.9 }, rack2: { x: -8, z: -1, r: 1.2 }, rack: { x: -5, z: -3, r: 1.2 }, cellar: { x: -9, z: -6, r: 2.1 }, windbreak: { x: 0, z: 0, r: 0.1, at: [-2.5, 0] }, bench: { x: 5, z: -3, r: 1.3 } }, tents: [0, 1, 2, 3, 4, 5, 6, 7, 8].map(function (i) { return { x: Math.cos(i * 0.7) * 13, z: Math.sin(i * 0.7) * 13, turn: 0 }; }), pool: { x: Math.cos(pa) * far, z: Math.sin(pa) * far, sx: Math.cos(pa) * (far - 3), sz: Math.sin(pa) * (far - 3) }, seats: [], parks: [0, 1, 2, 3, 4, 5, 6, 7, 8].map(function (i) { return { x: Math.cos(i * 0.7) * 19, z: Math.sin(i * 0.7) * 19, mx: Math.cos(i * 0.7) * 26, mz: Math.sin(i * 0.7) * 26, turn: 0 }; }) }; return F;
  }
  return { make: make, plain: plain, long: long };
})();
