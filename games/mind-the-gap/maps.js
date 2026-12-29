// Today's maps: each stage is laid out afresh for every date and size of party, from those and nothing else,
// so everyone gets the same roads. Cells are 40 units. Only whole numbers go in, so no two browsers can differ.
//   BAD_ROAD_MAPS.today(now)                   the date in New York, as '2027-01-15'
//   BAD_ROAD_MAPS.make(stage, drivers, date)   a trail, like the ones sim.js and draw.js expect
// `node tests/maps.js` drives months of them ahead of time. Run it after changing a shape or the driving.
// A trail: `ground` blocks are x, top, width, and run down to the bottom. `blocks` hang in the air: x, y, width, height, as do
// `slabs` (planks): x, y, width. `slopes` are x, y, width, height, climbing right, or left if the width is negative.
// A truck is through once its middle is inside `goal`. Nothing can be built in the `keep` boxes (x, y, width, height).
window.BAD_ROAD_MAPS = (function () {
  'use strict';
  var C = 40;

  var clock;
  function today(now) {
    clock = clock || new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
    var o = {}; clock.formatToParts(now == null ? new Date() : new Date(now)).forEach(function (p) { o[p.type] = p.value; }); return o.year + '-' + o.month + '-' + o.day;
  }
  function dice(text) {
    var seed = 2166136261, i; for (i = 0; i < text.length; i++) seed = Math.imul(seed ^ text.charCodeAt(i), 16777619);
    function next() { seed = (seed + 0x6D2B79F5) | 0; var t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
    return { int: function (a, b) { return a + Math.floor(next() * (b - a + 1)); }, chance: function (p) { return next() < p; } };
  }
  // How far there is to drive, in cells, grows with the party. Parties share a size two by two.
  var SIZES = [[3, 40], [5, 54], [7, 68], [8, 80]];
  function length(drivers) { for (var i = 0; drivers > SIZES[i][0] && i < SIZES.length - 1; i++); return SIZES[i][1]; }

  // ---------- The shapes ----------
  // Each lays down land and says where the start and flag are. A jump can manage a gap of about five cells and a step up of two.

  // Stone columns over the water, from x to about `to`. Returns the last one.
  function hop(m, r, x, to, y, low, high, o) {
    o = o || {};
    var last;
    while (x < to) {
      var w = r.int(o.min || 4, o.max || 7), gap = r.int(2, o.gap || 4);
      var next = Math.max(low, Math.min(high, y + r.int(-2, 2)));
      if (next < y - 2) next = y - 2;
      x += gap; y = next;
      w = Math.max(4, Math.min(w, to - x + 3));
      m.ground.push(last = [x, y, w]);
      if (o.each) o.each(x, y, w);
      x += w;
    }
    return last;
  }
  // A climb back the other way: three ledges zigzag up from a floor at `y` to a road eight cells above it.
  // With `way` -1 the road above leaves to the left, ending at x - 2. With 1 it leaves to the right, starting at x + 9.
  function chimney(m, x, y, way) {
    var near = way < 0 ? x : x + 4, far = way < 0 ? x + 4 : x;
    m.slabs.push([near, y - 2, 3], [far, y - 4, 3], [near, y - 6, 3]);
  }

  var SHAPES = {
    // Out along the canyon floor, up the far wall, then back over the top of the overhang.
    overhang: function (m, r, len) {
      var end = Math.round(len * 0.62) + 8, low = 25, high = 17;
      m.ground.push([-30, low, 39]);
      var last = hop(m, r, 9, end - 4, low, low - 1, low + 1, { gap: 4 });
      var y = last[1], x = last[0] + last[2];
      m.ground.push([x, y, 14]); chimney(m, x + 3, y, -1);
      m.ground.push([x + 14, y - 12, 31]); // The canyon wall.
      // The overhang, coming back.
      var at = x + 1, deck = y - 8, flag = Math.max(14, Math.round(end - len * 0.4));
      while (at > flag + 9) {
        var w = r.int(6, 9), gap = r.int(2, 4);
        at -= w; m.blocks.push([at, deck, Math.min(w, x + 1 - at), 2]); at -= gap;
      }
      m.blocks.push([-30, deck, at + 30, 2]); // It reaches back to the canyon's rim, so there's no way round that end.
      m.flag = [flag, deck, -1];
    },
    // Over the top of the old bridge, down off the end, and back underneath it.
    under: function (m, r, len) {
      var end = Math.round(len * 0.6) + 8, top = 13, floor = 24;
      m.ground.push([-30, top, 39]);
      // The deck: solid, so there's no dropping through early, but with things to hop.
      m.blocks.push([9, top, end - 9, 1]);
      for (var x = 14; x < end - 5; x += r.int(8, 11)) m.blocks.push([x, top - r.int(1, 2), r.int(1, 2), r.chance(0.5) ? 1 : 2]);
      m.ground.push([end + 2, floor, 40]);
      var flag = Math.max(13, Math.round(end - len * 0.42)), at = end + 2, y = floor;
      while (at > flag + 10) {
        var w = r.int(5, 8), gap = r.int(2, 4), ny = Math.max(floor - 1, Math.min(floor + 1, y + r.int(-1, 1)));
        at -= gap + w; y = ny; m.ground.push([at, y, w]);
      }
      m.ground.push([flag - 5, y, at - 3 - (flag - 5)]);
      m.flag = [flag, y, -1];
    },
    // Three roads, one above another: right, back left, and right again.
    zigzag: function (m, r, len) {
      var wide = Math.round(len * 0.36) + 20, low = 29;
      m.ground.push([-30, low, 39]);
      var last = hop(m, r, 9, wide - 18, low, low - 1, low + 1, { gap: 3 });
      var x = last[0] + last[2], y = last[1];
      m.ground.push([x, y, 14]); chimney(m, x + 3, y, -1); m.ground.push([x + 14, y - 4, 31]);
      // The middle road, leftward, with gaps. It ends at a ledge with the next climb.
      var deck = y - 8, at = x + 1;
      while (at > 20) { var w = r.int(6, 9); m.blocks.push([Math.max(15, at - w), deck, at - Math.max(15, at - w), 1]); at -= w + r.int(2, 3); }
      m.blocks.push([1, deck, at - 1, 1]); chimney(m, 4, deck, 1);
      // The top road.
      var top = deck - 8, to = x + 14;
      at = 15; m.blocks.push([13, top, 2, 1]);
      while (at < to - 8) { w = r.int(6, 9); m.blocks.push([at, top, Math.min(w, to - at), 1]); at += w + r.int(2, 3); }
      m.blocks.push([Math.min(at, to - 6), top, to - Math.min(at, to - 6), 1]);
      m.flag = [to - 2, top, 1];
    },
    // Up and over one mountain after another.
    tower: function (m, r, len) {
      var y = 21, x = 9, end = len - 4;
      m.ground.push([-30, y, 39]);
      while (x < end - 12) {
        x += r.int(2, 4);
        var up = r.int(3, 4), w = r.int(3, 4);
        for (var i = 1; i <= up; i++) { m.ground.push([x, y - 2 * i, w]); x += w; }
        var peak = y - 2 * up;
        x += r.int(3, 4); m.ground.push([x, peak, 5]); x += 5;
        m.slabs.push([x + 2, peak + 3, 3]); x += 7;
        x += r.int(2, 3); y = r.int(20, 22); m.ground.push([x, y, 6]); x += 6;
      }
      x += 3; m.ground.push([x, y, 45]);
      m.flag = [x + 4, y, 1];
    },
    // Ice floes under low roofs, where a big jump bangs its head.
    floes: function (m, r, len) {
      m.ground.push([-30, 19, 39]);
      var n = 0, last = hop(m, r, 9, len - 2, 19, 17, 21, { min: 4, max: 6, gap: 4, each: function (x, y, w) {
        if (n++ % 2) m.blocks.push([x + 1, y - r.int(6, 7), w - 2, 2]);
        else if (w > 4 && r.chance(0.5)) m.blocks.push([x + 2, y - 1, 1, 1]);
      } });
      var at = last[0] + last[2] + 3;
      m.ground.push([at, last[1], 45]); m.flag = [at + 3, last[1], 1];
    },
    // Humps to launch off, wide gaps, and mesas to get on top of.
    dunes: function (m, r, len) {
      var x = 11, y = 20, end = len - 2;
      m.ground.push([-30, y, 41]);
      while (x < end) {
        var kind = r.int(0, 2);
        x += r.int(3, 4);
        if (kind === 0) { // A hump, then a long jump.
          m.ground.push([x, y, 9]); m.slopes.push([x + 4, y - 2, 5, 2]); x += 9; x += 2;
          y = Math.min(22, y + r.int(0, 1)); m.ground.push([x, y, 6]); x += 6;
        } else if (kind === 1) { // A mesa: up a ramp of rock, along the top and off.
          m.ground.push([x, y, 4]); m.ground.push([x + 4, y - 2, 4]); m.ground.push([x + 8, y - 4, 6]); x += 14; y = Math.max(17, y - r.int(0, 2));
          x += r.int(3, 4); m.ground.push([x, y, 5]); x += 5;
        } else { // Two crests.
          m.ground.push([x, y, 13]); m.slopes.push([x + 1, y - 2, 4, 2], [x + 9, y - 2, -4, 2]); x += 13;
        }
        y = Math.max(18, Math.min(22, y + r.int(-1, 1)));
      }
      x += 3; m.ground.push([x, y, 45]); m.flag = [x + 3, y, 1];
    }
  };

  function make(stage, drivers, date) {
    var len = length(drivers), r = dice([date, stage.shape, len].join('|'));
    var m = { ground: [], blocks: [], slabs: [], slopes: [] };
    SHAPES[stage.shape](m, r, len);
    var f = m.flag, fx = f[0], fy = f[1], way = f[2];
    var right = 0, bottom = 0, top = 99;
    m.ground.forEach(function (g) { if (g[0] < 200) { right = Math.max(right, g[0] + Math.min(g[2], 14)); bottom = Math.max(bottom, g[1]); top = Math.min(top, g[1]); } });
    m.blocks.forEach(function (b) { right = Math.max(right, b[0] + b[2]); top = Math.min(top, b[1]); });
    var wide = Math.max(48, Math.min(right, way > 0 ? fx + 6 : right)), tall = Math.max(27, bottom + 6);
    var start = [2.6, m.ground[0][1]];
    return Object.assign({ name: stage.name, theme: stage.theme, shape: stage.shape, grip: stage.grip, landmark: stage.landmark && [stage.landmark, wide * C / 2],
      date: date, drivers: drivers, len: len, wide: wide, tall: tall, water: bottom + 4.4, start: start, flag: [fx, fy],
      // Past the flag counts, but only up on its own road.
      goal: { x0: way > 0 ? fx * C : -1e9, x1: way > 0 ? 1e9 : fx * C, y0: (fy - 6) * C, y1: fy * C },
      keep: [[0, start[1] - 8, 6, 8], [way > 0 ? fx - 3 : fx - 5, fy - 6, way > 0 ? 9 : 8, 6]],
      // Time to get there, in seconds.
      limit: 24 + Math.round(len * 0.45) }, m);
  }

  return { today: today, make: make, length: length, SHAPES: Object.keys(SHAPES) };
})();
