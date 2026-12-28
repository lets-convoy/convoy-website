// Checks every model: node games/no-way-back/tests/models.js
global.window = global;
require('../../../assets/3d/models.js');
require('../look/models.js');
require('../look/props.js');
var M = window.HOT_MODELS, failed = 0, counts = [];
function ok(pass, what) { if (!pass) { failed++; console.log('FAIL ' + what); } }

function bounds(m) {
  var lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  m.v.forEach(function (n, i) { lo[i % 3] = Math.min(lo[i % 3], n); hi[i % 3] = Math.max(hi[i % 3], n); });
  return { lo: lo, hi: hi };
}

// Pieces are triangles joined by shared corners. A closed one has every edge matched
// by the same edge the other way, and must be right side out. Open ones are flat patches.
function pieces(m) {
  var parent = {}, keys = [];
  function find(k) { while (parent[k] !== k) k = parent[k] = parent[parent[k]]; return k; }
  for (var i = 0; i < m.v.length; i += 9) {
    var t = [0, 3, 6].map(function (o) {
      var k = m.v.slice(i + o, i + o + 3).map(function (n) { return Math.round(n * 1e5); }).join(',');
      if (!(k in parent)) parent[k] = k;
      return k;
    });
    parent[find(t[1])] = find(t[0]);
    parent[find(t[2])] = find(t[0]);
    keys.push(t);
  }
  var groups = {};
  keys.forEach(function (t, n) { (groups[find(t[0])] = groups[find(t[0])] || []).push({ k: t, v: m.v.slice(n * 9, n * 9 + 9) }); });
  return Object.keys(groups).map(function (g) {
    var edges = {}, volume = 0;
    groups[g].forEach(function (f) {
      for (var e = 0; e < 3; e++) {
        var a = f.k[e], b = f.k[(e + 1) % 3];
        edges[a + '|' + b] = (edges[a + '|' + b] || 0) + 1;
        edges[b + '|' + a] = (edges[b + '|' + a] || 0) - 1;
      }
      var v = f.v;
      volume += (v[0] * (v[4] * v[8] - v[5] * v[7]) - v[1] * (v[3] * v[8] - v[5] * v[6]) + v[2] * (v[3] * v[7] - v[4] * v[6])) / 6;
    });
    var closed = Object.keys(edges).every(function (e) { return !edges[e]; });
    var flat = false;
    if (!closed) {
      var v = groups[g][0].v, u = [v[3] - v[0], v[4] - v[1], v[5] - v[2]], w = [v[6] - v[0], v[7] - v[1], v[8] - v[2]];
      var n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      flat = groups[g].every(function (f) {
        return [0, 3, 6].every(function (o) {
          return Math.abs(n[0] * (f.v[o] - v[0]) + n[1] * (f.v[o + 1] - v[1]) + n[2] * (f.v[o + 2] - v[2])) < 1e-6;
        });
      });
    }
    return { closed: closed, volume: volume, flat: flat };
  });
}

function check(name, m, limit) {
  var n = m.c.length;
  counts.push(name + ' ' + n);
  ok(n > 0 && m.v.length === n * 9, name + ': colors match triangles');
  ok(m.v.every(Number.isFinite), name + ': no NaN');
  ok(m.c.every(function (c) { return /^#[0-9A-F]{6}$/.test(c); }), name + ': colors are #RRGGBB');
  for (var i = 0; i < m.v.length; i += 9) {
    var v = m.v.slice(i, i + 9), u = [v[3] - v[0], v[4] - v[1], v[5] - v[2]], w = [v[6] - v[0], v[7] - v[1], v[8] - v[2]];
    var area = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2;
    if (!(area > 1e-7)) { ok(false, name + ': zero-area triangle ' + i / 9); break; }
  }
  if (limit) ok(n <= limit, name + ': ' + n + ' triangles, limit ' + limit);
  pieces(m).forEach(function (p) {
    if (p.closed) ok(p.volume > 0, name + ': a solid is inside out');
    else ok(p.flat, name + ': a piece has holes');
  });
}

var length = { rust: 3.6, slate: 4.7, ochre: 5.0 };
['rust', 'slate', 'ochre', 'mist', 'sage'].forEach(function (name) {
  var t = M.truck(name);
  ok(M.truck(name) === t, name + ': cached');
  check(name + ' body', t.body, 700);
  check(name + ' cab', t.cab, 500);
  check(name + ' wheel', t.wheel, 120);
  check(name + ' steering', t.steer.mesh);
  ok(t.size.w > 1.7 && t.size.w < 2.0, name + ': width ' + t.size.w);
  ok(t.size.l > 3.4 && t.size.l < 5.3, name + ': length ' + t.size.l);
  ok(t.size.h > 1.9 && t.size.h < 2.8, name + ': height ' + t.size.h);
  if (length[name]) ok(Math.abs(t.size.l - length[name]) < 0.15, name + ': length ' + t.size.l);
  var w = bounds(t.wheel);
  ok(Math.abs(w.lo[1] + w.hi[1]) < 0.01 && Math.abs(w.lo[0] + w.hi[0]) < 0.01, name + ': wheel centered');
  ok(t.wheels.length === 4 && t.wheels.every(function (p, i) {
    return Math.sign(p[0]) === (i % 2 ? 1 : -1) && Math.sign(p[2]) === (i < 2 ? -1 : 1) && Math.abs(p[1] - w.hi[1]) < 0.03;
  }), name + ': wheels in order and on the ground');
  ok(t.eye[0] < 0 && t.eye[0] > -0.4, name + ': left-hand drive');
  ok(t.gauge.r > 0.04 && t.gauge.at[2] < t.eye[2] && t.gauge.at[1] < t.eye[1], name + ': gauge ahead and below');
  ok(t.steer.at[2] < t.eye[2] && t.steer.at[1] < t.eye[1], name + ': steering wheel ahead and below');

  // Looking straight ahead from the seat: nothing within reach of the road, out to the hood's tip.
  var clear = true, e = t.eye;
  for (var i = 0; i < t.cab.v.length; i += 3) {
    var x = t.cab.v[i] - e[0], y = t.cab.v[i + 1] - e[1], z = e[2] - t.cab.v[i + 2];
    if (z <= 0.05) continue;
    // The middle of the picture, down to the horizon and a bit below.
    if (Math.abs(x / z) < 0.35 && y / z > -0.24 && y / z < 0.4) clear = false;
  }
  ok(clear, name + ': the road ahead is clear');
});

var trees = ['pine', 'pinesnow', 'aspen', 'oak', 'cactus'];
var things = ['rock', 'boulder', 'log', 'elk', 'hay', 'cone', 'chevron', 'flag', 'tent', 'campfire', 'bush', 'grass', 'butte', 'post', 'cabin', 'crate', 'puff'].concat(trees);
var tall = { rock: [1, 1.8], boulder: [3, 4.5], elk: [2, 3.2], butte: [23, 27], post: [1.4, 2] };
things.forEach(function (name) {
  var m = M.thing(name), b = bounds(m);
  check(name, m, trees.indexOf(name) >= 0 ? 60 : name === 'elk' ? 700 : 120);
  ok(Math.abs(b.lo[1]) < 0.01, name + ': stands on the ground (' + b.lo[1].toFixed(3) + ')');
  if (tall[name]) ok(b.hi[1] >= tall[name][0] && b.hi[1] <= tall[name][1], name + ': height ' + b.hi[1]);
});
// These go over or under the road. Nothing may stand in it: 4.3 m either side of the middle, and 4 m up.
['bridge', 'shed', 'rockarch'].forEach(function (name) {
  var m = M.thing(name); check(name, m, 200);
  for (var i = 0; i < m.v.length; i += 3) if (Math.abs(m.v[i]) < 4.3 && m.v[i + 1] > 0 && m.v[i + 1] < 4) { ok(false, name + ': in the road'); break; }
});
// The road goes through these, 2.65 m either side of the middle
['bigtree', 'drivethru'].forEach(function (name) {
  var m = M.thing(name); check(name, m, 900);
  for (var i = 0; i < m.v.length; i += 3) if (Math.abs(m.v[i]) < 2.6 && m.v[i + 1] > 0.05 && m.v[i + 1] < 3) { ok(false, name + ': in the way'); break; }
});
['door', 'washing', 'washingleft', 'pants'].forEach(function (name) { check(name, M.thing(name), 600); });
var log = bounds(M.thing('log'));
ok(Math.abs(log.hi[0] - log.lo[0] - 4) < 0.15, 'log: 4 m along x');

check('mirror', M.rearview(0.24, 0.09, 0.012, 0.09), 200);
window.HOT_PROPS.names.forEach(function (name) {
  var m = window.HOT_PROPS.get(name); check(name, m, { camper: 700, headframe: 700, lookout: 700, minetower: 700, gate: 600, ruin: 500, lavaspire: 400, fan: 360, fanup: 360, tires: 360, flagstand: 360, mineshed: 400, canopy: 280, icecracks: 280, forksign: 280 }[name] || 240);
  ok(Math.abs(bounds(m).lo[1]) < 0.01, name + ': stands on the ground');
});

check('flame', M.flame(), 200);
var arch = M.arch('Finish'), a = bounds(arch);
check('arch', arch);
ok(Math.abs(a.hi[1] - 6) < 0.05 && Math.abs(a.lo[1]) < 0.01, 'arch: 6 m tall');
for (var i = 0; i < arch.v.length; i += 3) {
  if (Math.abs(arch.v[i]) < 6 && arch.v[i + 1] < 4) { ok(false, 'arch: in the road'); break; }
}

console.log(counts.join(', '));
console.log(failed ? failed + ' failed' : 'All models pass');
process.exit(failed ? 1 : 0);
