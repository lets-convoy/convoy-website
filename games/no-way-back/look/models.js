// No Way Back's own shapes, on top of the shared ones in assets/3d/models.js: everything there, plus what's here.
// Change a shape for this game here, never in the shared file, so the other games keep theirs.
window.HOT_MODELS = (function () {
  'use strict';
  var BASE = window.CONVOY_MODELS, T = BASE.tools, merge = T.merge, box = T.box, beam = T.beam, spike = T.spike, lathe = T.lathe, prism3 = T.prism3, map = T.map, move = T.move, turnZ = T.turnZ, drop = T.drop, cache = {};
  var NIGHT = '#22333F', DARK = '#111B22', MIST = '#8FA3AB', CREAM = '#F3E6CB', SAGE = '#6F8F72', WOOD = '#6B4A25';

  var THINGS = {
    // Standing still. The ones that move are put together from the same parts by elk.js
    elk: function () {
      var k = elk(), out = merge(k.body, move(merge(k.throat, move(k.head, k.poll[0], k.poll[1], 0)), k.neck[0], k.neck[1], k.neck[2]));
      k.legs.forEach(function (l) { out = merge(out, move(l.front ? k.arm : k.thigh, l.at[0], l.at[1], l.at[2]), move(k.shin, l.at[0], l.at[1] - l.upper, l.at[2])); });
      return drop(out);
    },
    // A little pine air freshener on a cord, to hang from a mirror. It hangs down from 0
    charm: function () {
      return merge(box(-0.0022, 0.0022, -0.064, 0.002, -0.0022, 0.0022, NIGHT), box(-0.006, 0.006, -0.15, -0.13, -0.005, 0.005, WOOD),
        prism3([[-0.03, -0.132], [0.03, -0.132], [0, -0.096]], -0.005, 0.005, SAGE), prism3([[-0.024, -0.112], [0.024, -0.112], [0, -0.078]], -0.0045, 0.0045, SAGE), prism3([[-0.017, -0.092], [0.017, -0.092], [0, -0.06]], -0.004, 0.004, SAGE));
    }
  };
  function thing(name) { return THINGS[name] ? cache['thing:' + name] || (cache['thing:' + name] = THINGS[name]()) : BASE.thing(name); }

  // The shared trucks, with the parts a finish goes on marked: see PAINTED in gl.js
  function truck(name, paint) {
    var t = BASE.truck(name, paint); if (!t.body.stuff) { t.body.stuff = t.cab.stuff = {}; t.body.stuff[paint || T.paint(name)] = 15; }
    return t;
  }

  // An elk in parts, facing along x. Legs, neck and head are each drawn around the joint they turn on.
  function elk() {
    if (cache.elk) return cache.elk;
    var COAT = '#9C6B44', MANE = '#5E412E', LEG = '#4E3828', HORN = '#E9D3A6';
    function along(rings, sides, col, thin) { return map(turnZ(lathe(rings, sides, col), -Math.PI / 2), function (x, y, z) { return [x, y, z * thin]; }); }
    // Deep in the chest, tucked up at the belly, with the pale rump you see most of
    var trunk = map(along([[-0.95, 0.14, CREAM], [-0.86, 0.29, CREAM], [-0.7, 0.36], [-0.25, 0.35], [0.2, 0.4], [0.52, 0.38, MANE], [0.72, 0.2, MANE]], 8, COAT, 0.72), function (x, y, z) { return [x, y + 1.27 + (y < 0 ? 0.05 * (x < 0 ? 1 : 0) : 0), z]; });
    var body = merge(trunk, beam([-0.9, 1.42, 0], [-1.02, 1.22, 0], 0.11, CREAM, 0.09));
    var throat = map(turnZ(lathe([[-0.12, 0.27], [0.3, 0.2], [0.72, 0.13], [0.8, 0.1]], 7, MANE), -0.72), function (x, y, z) { return [x, y, z * 0.75]; });
    var skull = prism3([[-0.12, -0.02], [0.05, -0.12], [0.2, -0.1], [0.5, -0.09], [0.54, 0], [0.5, 0.07], [0.18, 0.14], [0, 0.17], [-0.12, 0.12]], -0.085, 0.085, COAT), head = merge(skull, box(0.47, 0.56, -0.08, 0.04, -0.07, 0.07, LEG));
    [-1, 1].forEach(function (z) {
      head = merge(head, spike([-0.06, 0.1, z * 0.09], [-0.2, 0.2, z * 0.3], 0.11, COAT));
      // Antlers sweep up, back and out, with the points in front
      var a = [[0.02, 0.13, 0.06], [-0.1, 0.42, 0.24], [-0.34, 0.68, 0.36], [-0.68, 0.86, 0.34]]; function q(p) { return [p[0], p[1], p[2] * z]; }
      head = merge(head, beam(q(a[0]), q(a[1]), 0.06, HORN), beam(q(a[1]), q(a[2]), 0.052, HORN), spike(q(a[2]), q(a[3]), 0.06, HORN),
        spike(q([0, 0.18, 0.08]), q([0.3, 0.42, 0.13]), 0.05, HORN), spike(q(a[1]), q([0.14, 0.72, 0.28]), 0.05, HORN), spike(q(a[2]), q([-0.2, 0.98, 0.42]), 0.05, HORN));
    });
    function limb(rings, col, thin) { return map(lathe(rings, 5, col), function (x, y, z) { return [x, y, z * (thin || 1)]; }); }
    var arm = limb([[-0.62, 0.062, LEG], [-0.3, 0.09, COAT], [0.08, 0.15, COAT], [0.2, 0.1]], COAT, 0.7), thigh = limb([[-0.62, 0.066, LEG], [-0.36, 0.11, COAT], [0.02, 0.22, COAT], [0.2, 0.15]], COAT, 0.6);
    var shin = limb([[-0.63, 0.07, DARK], [-0.54, 0.05, LEG], [-0.1, 0.05, LEG], [0.04, 0.062]], LEG);
    var legs = [[-0.6, -0.15], [-0.6, 0.15], [0.42, -0.15], [0.42, 0.15]].map(function (p, i) { return { at: [p[0], 1.19, p[1]], front: i > 1, stand: i > 1 ? 0.02 : -0.06, upper: 0.62, lower: 0.63 }; });
    return (cache.elk = { body: body, throat: throat, head: head, arm: arm, thigh: thigh, shin: shin, neck: [0.5, 1.36, 0], poll: [0.55, 0.64], legs: legs });
  }

  // A rear-view mirror, facing the driver, around the middle of its glass. w, h: the glass. rim: how far the housing goes past it. up: how high its stalk reaches.
  // Leaves `pane`, the corners of the glass. What shows in it is the game's job (see R.through in gl.js)
  function rearview(w, h, rim, up) {
    function rounded(x, y, r) { var out = []; [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(function (c, n) { for (var i = 0; i < 4; i++) { var a = (n + i / 3) * Math.PI / 2; out.push([c[0] * (x - r) + Math.cos(a) * r, c[1] * (y - r) + Math.sin(a) * r]); } }); return out; }
    var x = w / 2, y = h / 2, r = h * 0.12, top = y + rim, out = merge(prism3(rounded(x + rim, top, r + rim), -0.022, 0, NIGHT), box(-0.026, 0.026, top - 0.012, top + 0.006, -0.026, -0.004, DARK), box(-0.007, 0.007, -top - 0.005, -top + 0.004, -0.016, -0.004, MIST));
    if (up > top + 0.012) out = merge(out, beam([0, top, -0.015], [0, up, -0.015], 0.02, DARK));
    out.pane = rounded(x, y, r).map(function (p) { return [p[0], p[1], 0.001]; }); return out;
  }

  return Object.assign({}, BASE, { truck: truck, thing: thing, elk: elk, rearview: rearview });
})();
