// The village a circuit ends in: which of the buildings in village.js stand where along the road past the finish. Without village.js, they are
// plain boxes.
//   HOT_TOWN.level(road)          which ground has to be flat for it, for land.js
//   HOT_TOWN.lay(stage, road, o)  [{ mesh, at, x, z, r }]. o: { pose, solid, timber, night }, from draw.js
window.HOT_TOWN = (function () {
  'use strict';
  var FROM = 18, WALK = 3.2, GAP = 3.5; // the first house, in meters past the finish, the room between road and porch, and between houses
  function box(w, h, d, wall, roof) {
    var m = { v: [], c: [] }, x = w / 2, z = d / 2, top = h * 1.45;
    function quad(a, b, c, e, col) { m.v.push.apply(m.v, a.concat(b, c, a, c, e)); m.c.push(col, col); }
    function tri(a, b, c, col) { m.v.push.apply(m.v, a.concat(b, c)); m.c.push(col); }
    quad([-x, 0, z], [x, 0, z], [x, h, z], [-x, h, z], wall); quad([x, 0, -z], [-x, 0, -z], [-x, h, -z], [x, h, -z], wall); quad([x, 0, z], [x, 0, -z], [x, h, -z], [x, h, z], wall); quad([-x, 0, -z], [-x, 0, z], [-x, h, z], [-x, h, -z], wall);
    tri([-x, h, z], [x, h, z], [0, top, z], wall); tri([x, h, -z], [-x, h, -z], [0, top, -z], wall); quad([x, h, z], [x, h, -z], [0, top, -z], [0, top, z], roof); quad([-x, h, -z], [-x, h, z], [0, top, z], [0, top, -z], roof); return m;
  }
  var PLAIN = null;
  function plain() { return PLAIN || (PLAIN = [box(9, 5, 9, '#D9BE8C', '#A9672F'), box(8, 4, 7, '#F3E6CB', '#3C5361'), box(7, 6, 8, '#6F8F72', '#22333F'), box(11, 4, 8, '#A3352A', '#8FA3AB')]); }
  function around(m) { var b = { x0: 0, x1: 0, z0: 0, z1: 0 }; for (var i = 0; i < m.v.length; i += 3) { b.x0 = Math.min(b.x0, m.v[i]); b.x1 = Math.max(b.x1, m.v[i]); b.z0 = Math.min(b.z0, m.v[i + 2]); b.z1 = Math.max(b.z1, m.v[i + 2]); } return b; }
  function level(road) { return { from: road.finish + 2, wide: 24 }; }
  function lay(stage, road, o) {
    var V = window.HOT_VILLAGE, out = [], at = {}, name = V && (V.places[stage.look] || 'farm'), suit = name in { snow: 1, desert: 1, forest: 1, coast: 1 } ? name : '', lit = o.night ? { lit: '#FFF4C4' } : {}, homes;
    // x: across from the middle of the road. turn 0 faces whoever is coming
    function put(mesh, s, x, turn, size, wood) {
      road.at(Math.min(s, road.len - 1), at); var more = Math.max(0, s - road.len + 1), px = at.x + Math.cos(at.th) * x + Math.sin(at.th) * more, pz = at.z + Math.sin(at.th) * x - Math.cos(at.th) * more;
      mesh.c.forEach(function (h, i) { if (h === '#A3352A') mesh.c[i] = '#A2352A'; }); // The very red of tail lights would shine at night
      out.push({ mesh: (wood ? o.timber : o.solid)(mesh), at: o.pose(px, at.y - (Math.abs(x) > at.w + 1 ? 0.35 : 0), pz, at.th + turn, 0, 0, size || 1), x: px, z: pz, r: 15 });
    }
    function street(n, s, x, turn, size) { if (V) put(V.get(n, Object.assign(suit ? V.dress(suit, n) : {}, lit)), s, x, turn, size); }
    if (V) homes = V.villages[name].map(function (n) { return V.get(n, lit); }); else homes = plain();
    road.at(road.finish + 40, at); var w = at.w, end = road.len + 9, close = V ? V.villages[name].findIndex(function (n) { return /^chapel/.test(n); }) : 2, rest = homes.filter(function (h, i) { return i !== close; });
    // The chapel looks down the street from the far end of it
    put(homes[close], end, 0, 0); street('watertower', end - 4, w + 11, 0);
    // Then a row along each side. One starts where the other left off, so the same house isn't across from itself
    [-1, 1].forEach(function (side, row) {
      var s = road.finish + FROM + row * 5, i = row * Math.ceil(rest.length / 2), lots = 0;
      for (;; i++, lots++) {
        var m = rest[i % rest.length], b = around(m), wide = b.x1 - b.x0; if (s + wide > road.len - 6) break;
        put(m, s + (side < 0 ? -b.x0 : b.x1), side * (w + WALK + b.z1), -side * Math.PI / 2); s += wide;
        // Between two houses: something somebody left there
        var bit = ['picket', 'woodpile', 'railfence', 'trailer', 'picket', 'pump'][(lots * 2 + row) % 6], fence = /picket|fence/.test(bit); street(bit, s + GAP / 2, side * (w + (fence ? 4 : 6)), -side * Math.PI / 2, 1); s += GAP;
      }
      for (s = road.finish + 14 + row * 12; s < road.len - 4; s += 24) street('streetlamp', s, side * (w + 1.9), -side * Math.PI / 2);
      street('bench', road.finish + 44 + row * 20, side * (w + 2.2), -side * Math.PI / 2); street('mailbox', road.finish + 30 + row * 38, side * (w + 1.7), -side * Math.PI / 2);
    });
    var span = Math.max(1, (w + 1.8) / 7); street('villagearch', road.finish + 11, 0, 0, span); [34, 82, 130].forEach(function (s, i) { street(o.night || i === 1 ? 'stringlights' : 'bunting', road.finish + s, 0, 0, span); });
    return out;
  }
  // The camp's cabin with a door and windows on every wall, so no side of it is blank. It comes with them on the front only, unframed.
  // Its walls are 4.4 wide, 3.4 deep and 2.4 high. After dark the windows are lit
  function cabin(plain, night) {
    var m = { v: plain.v.slice(), c: plain.c.slice() }, glass = night ? '#FFF4C4' : '#8FA3AB', trim = '#F3E6CB', door = '#22333F';
    // side: 0 front, 1 back, 2 right, 3 left. u: along the wall. out: how far proud of it
    function face(side, u0, u1, y0, y1, out, col) {
      var o = (side < 2 ? 1.7 : 2.2) + out, P = [function (u, y) { return [u, y, o]; }, function (u, y) { return [-u, y, -o]; }, function (u, y) { return [o, y, -u]; }, function (u, y) { return [-o, y, u]; }][side];
      var a = P(u0, y0), b = P(u1, y0), c = P(u1, y1), d = P(u0, y1); m.v.push.apply(m.v, a.concat(b, c, a, c, d)); m.c.push(col, col);
    }
    function pane(side, u) { face(side, u - 0.5, u + 0.5, 0.85, 1.85, 0.05, trim); face(side, u - 0.38, u + 0.38, 0.97, 1.73, 0.08, glass); face(side, u - 0.04, u + 0.04, 0.97, 1.73, 0.1, trim); }
    function way(side, u) { face(side, u - 0.6, u + 0.6, 0, 1.9, 0.05, trim); face(side, u - 0.48, u + 0.48, 0, 1.78, 0.08, door); }
    way(0, 0); pane(0, -1.32); pane(0, 1.32); way(1, 0.9); pane(1, -0.9); [2, 3].forEach(function (side) { pane(side, -0.75); pane(side, 0.75); });
    return m;
  }
  return { level: level, lay: lay, cabin: cabin };
})();
