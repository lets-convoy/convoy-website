// Turns a stage's list of road pieces into a road you can ask about, and the ground around it. No drawing here.
//   CONVOY_ROAD.build(stage)   a road. Its `at(s, out)` says where the middle is, s metres from the start
// Distances along the road are `s`, and across it `x`, right of the middle. All the rules use those two.
// On the map, +x is right, +y up and -z ahead. A heading of 0 points along -z, and grows as the road bends right.
window.CONVOY_ROAD = (function () {
  'use strict';
  var DS = 2, LEAD = 40, AFTER = 150, TRACK = 1.8; // the start line is LEAD metres in, and the road goes on after the finish to park on

  // A piece is [metres, degrees it bends (right is +), metres it climbs, { on, half, bridge, flow, gap, lip, wide, drop, wall }].
  // `wide`, `drop` and `wall` stay set until another piece changes them. The rest are for one piece only:
  //   on: what the ground is. half: 1 or -1, only on the right or left half. bridge: a wooden one, over a gorge
  //   flow: metres a second a river pushes sideways, right is +. 'river' ground is deep on its `half`, and shallow on the other
  //   gap: no road at all here. lip: a ramp that keeps its slope to the very end, to jump from. `JUMP` makes both
  // A stage with `track: true` has one line pressed hard by whoever drove there first, which cuts the bends a little. `track(s)` is its middle, and it's 'packed' where the ground is loose
  // A stage's `faces` say how worn the surface is, as [from, to, one of FACES in drive.js], in shares of the way from start to finish. `face` is for all the rest.
  //     'ledges' has steps in it, `step` metres high (the stage's), going the way the hill does. Trucks drop off them, or climb over
  // A stage's own `after` replaces the plain road past the finish. Its pieces have to add up to AFTER metres.
  function build(stage) {
    var pieces = [[LEAD, 0, 0]].concat(stage.road, stage.after || [[AFTER, 0, 0, { drop: 0, wall: 0 }]]), len = 0, wide = 5, drop = 0, wall = 0;
    pieces.forEach(function (p) { len += p[0]; });
    var n = Math.ceil(len / DS) + 1, a = function () { return new Float32Array(n); };
    var r = { n: n, ds: DS, len: len, start: LEAD, finish: len - AFTER, x: a(), y: a(), z: a(), th: a(), k: a(), g: a(), w: a(), drop: a(), wall: a(), bridge: a(), half: a(), flow: a(), gap: a(), haul: stage.haul || 0, on: new Array(n), face: new Array(n), step: new Int8Array(n), steps: [], base: stage.on || 'gravel' };
    var i = 0, from = 0, grade = a(), raw = [];
    pieces.forEach(function (p) {
      var o = p[3] || {}; if (o.wide) wide = o.wide; if (o.drop != null) drop = o.drop; if (o.wall != null) wall = o.wall;
      for (; i < n && i * DS < from + p[0] + (p === pieces[pieces.length - 1] ? 9 : 0); i++) {
        var t = (i * DS - from) / p[0], ramp = Math.min(1, t * 4, (1 - t) * 4); // bends ease in and out, over a quarter of the piece each
        r.k[i] = (p[1] || 0) * Math.PI / 180 / (p[0] * 0.75) * Math.max(0, ramp); grade[i] = (p[2] || 0) / p[0];
        r.w[i] = wide; r.drop[i] = o.bridge ? 2 : drop; r.wall[i] = o.bridge ? 0 : wall; r.bridge[i] = o.bridge ? 1 : 0; r.half[i] = o.half || 0; r.flow[i] = o.flow || 0; r.gap[i] = o.gap ? 1 : 0; if (o.lip || o.gap) raw.push([i, o.gap && !r.gap[i - 1] ? grade[i - 1] : grade[i], o.lip && t < 0.5]); r.on[i] = o.on || (o.bridge ? 'wood' : r.base); r.face[i] = !stage.face || !plain(r, i) || p === pieces[0] ? '' : stage.face || '';
      }
      from += p[0];
    });
    // Widths and slopes change gradually, or the road would have steps in it.
    r.g = smooth(grade, stage.sharp || 5); r.w = smooth(r.w, 6); raw.forEach(function (e) { if (!e[2]) r.g[e[0]] = e[1]; });
    if (stage.faces) for (i = 0; i < n; i++) { var share = (i * DS - r.start) / (r.finish - r.start), worn = stage.faces.filter(function (f) { return share >= f[0] && share < f[1]; })[0]; if (worn && plain(r, i)) r.face[i] = worn[2]; }
    ledges(r, stage.step || 0.35);
    for (i = 1; i < n; i++) {
      r.th[i] = r.th[i - 1] + (r.k[i - 1] + r.k[i]) / 2 * DS; var th = (r.th[i] + r.th[i - 1]) / 2;
      r.x[i] = r.x[i - 1] + Math.sin(th) * DS; r.z[i] = r.z[i - 1] - Math.cos(th) * DS; r.y[i] = r.y[i - 1] + (r.g[i - 1] + r.g[i]) / 2 * DS;
    }
    r.at = function (s, o) {
      o = o || {}; var f = Math.max(0, Math.min(n - 1.001, s / DS)), i = Math.floor(f), t = f - i;
      ['x', 'y', 'z', 'th', 'k', 'g', 'w'].forEach(function (c) { o[c] = r[c][i] + (r[c][i + 1] - r[c][i]) * t; });
      o.on = r.on[i]; o.drop = r.drop[i]; return o;
    };
    // The same for one thing at a time, for the rules, which ask thousands of times a second
    r.get = function (c, s) { var f = Math.max(0, Math.min(n - 1.001, s / DS)), i = Math.floor(f); return r[c][i] + (r[c][i + 1] - r[c][i]) * (f - i); };
    function near(s) { return Math.max(0, Math.min(n - 1, Math.floor(s / DS))); }
    // Where only half the road is mud or sand, x says which half you're on
    if (stage.track) { var line = a(); for (i = 0; i < n; i++) line[i] = Math.max(-1, Math.min(1, r.k[i] * 110)) * (r.w[i] - 2.4); line = smooth(smooth(line, 12), 12); r.track = function (s) { var f = Math.max(0, Math.min(n - 1.001, s / DS)), i = Math.floor(f); return line[i] + (line[i + 1] - line[i]) * (f - i); }; r.pressed = function (s) { var i = near(s); return !r.gap[i] && !r.bridge[i] && !r.half[i] && /^(snow|powder|sand)$/.test(r.on[i]); }; }
    r.ground = function (s, x) { var i = near(s); if (r.track && r.pressed(s) && Math.abs((x || 0) - r.track(s)) < TRACK) return 'packed'; if (r.on[i] === 'river') return r.half[i] && (x || 0) * r.half[i] < 0.2 ? 'water' : 'deep'; return r.half[i] && (x || 0) * r.half[i] < r.w[i] * 0.2 ? r.base : r.on[i]; };
    r.worn = function (s) { return r.face[near(s)] || ''; };
    r.walled = function (s) { return r.wall[near(s)]; }; r.over = function (s) { return r.bridge[near(s)]; };
    r.edge = function (s) { return r.drop[near(s)]; };
    // The hole in the road at s, if there is one
    r.gaps = []; for (i = 1; i < n; i++) if (r.gap[i] && !r.gap[i - 1]) { for (var j = i; r.gap[j]; j++); r.gaps.push({ s: i * DS, to: j * DS }); }
    r.missing = function (s) { for (var i = 0; i < r.gaps.length; i++) if (s >= r.gaps[i].s && s < r.gaps[i].to) return r.gaps[i]; return null; };
    r.bends = bends(r);
    return r;
  }
  // Only bare, hard ground wears. Not bridges, water or deep mud, and never near a jump
  function plain(r, i) {
    for (var j = Math.max(0, i - 26); j < Math.min(r.n, i + 14); j++) if (r.gap[j]) return false;
    return !r.bridge[i] && !/^(water|river|ice|mud|powder)$/.test(r.on[i]);
  }
  // Steps in the rock: the road eases one way for a dozen or so points, then makes it up all at once. They're kept out of tight bends, where a truck in the air can't steer
  function ledges(r, high) {
    var last = 0, n = 0, i;
    for (i = 1; i < r.n - 1; i++) {
      if (r.face[i] !== 'ledges') { last = i; continue; }
      var gap = [13, 17, 11, 15][n % 4]; if (i - last < gap || r.face[i + 1] !== 'ledges' || Math.abs(r.k[i]) > 0.012 || Math.abs(r.k[Math.min(r.n - 1, i + 5)]) > 0.02) continue;
      var way = r.g[i] > 0.02 ? 1 : -1, h = high * [1, 0.7, 0.9][n % 3], rise = h / ((i - last - 1) * DS);
      for (var j = last + 1; j < i; j++) r.g[j] -= way * rise; r.g[i] += way * h / DS; r.steps.push({ s: i * DS, way: way, h: h }); r.step[i] = way; last = i; n++;
    }
  }
  function smooth(a, reach) {
    var n = a.length, out = new Float32Array(n);
    for (var i = 0; i < n; i++) { var sum = 0, m = 0; for (var j = Math.max(0, i - reach); j <= Math.min(n - 1, i + reach); j++) { sum += a[j]; m++; } out[i] = sum / m; }
    return out;
  }
  // The bends, for the notes at the top of the screen: where each starts and ends, which way, and how tight, from 1 (hairpin) to 6 (barely)
  function bends(r) {
    var list = [], b = null;
    for (var i = 0; i < r.n; i++) {
      var k = r.k[i], way = Math.abs(k) < 0.004 ? 0 : k > 0 ? 1 : -1;
      if (b && way !== b.way) { b.to = i * DS; list.push(b); b = null; }
      if (way) { if (!b) b = { from: i * DS, to: 0, way: way, k: 0, turn: 0 }; b.k = Math.max(b.k, Math.abs(k)); b.turn += Math.abs(k) * DS; }
    }
    return list.filter(function (b) { return b.turn > 0.2; }).map(function (b) { var R = 1 / b.k; b.tight = R < 24 ? 1 : R < 38 ? 2 : R < 56 ? 3 : R < 80 ? 4 : R < 120 ? 5 : 6; return b; });
  }
  // For writing stages. S(metres, climb): a straight. B(radius at its tightest, degrees, climb): a bend, whose length makes the radius come out right.
  function S(len, climb, o) { return [len, 0, climb || 0, o]; }
  function B(radius, deg, climb, o) { return [Math.round(radius * Math.abs(deg) * Math.PI / 135), deg, climb || 0, o]; }
  // JUMP(gap, kick, down): a ramp, a gap in the road that many metres long, and somewhere safe to land, `down` metres lower. Spread it into a stage's road: ...JUMP(14)
  function JUMP(gap, kick, down) { return [[24, 0, 24 * (kick || 0.2), { lip: true }], [gap, 0, -(down || 2), { gap: true }], [50, 0, -5, { drop: 0 }]]; }
  return { build: build, S: S, B: B, JUMP: JUMP, DS: DS, LEAD: LEAD };
})();
