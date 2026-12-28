// Everything on the canvas. The world is in meters with y up. Drawing is in the units of the truck art, 50 to a meter, with y down.
window.WINCH_DRAW = (function () {
  'use strict';
  var SIM = window.WINCH_SIM, U = 50, ctx, look, time = 0, zoom = 1, pass = 0;
  // Colors come from Convoy's levels. top, road and low are the bands of the ground, and slab is for ledges and boulders.
  var LOOKS = {
    alpine: { ridge: 'peak', sun: '#FBF6EA', sky: '#F3E6CB', far: '#8FA3AB', mid: '#3C5361', near: '#22333F', top: '#F0CF92', road: '#E0A23A', low: '#C98529', deep: '#A9672F', slab: ['#8FA3AB', '#3C5361'], mud: '#6B3F23', leaf: '#2F5446', dust: '#F3E6CB', pale: '#FBF6EA' },
    forest: { ridge: 'hill', sky: '#ECE8CF', far: '#B9BE90', mid: '#7F9058', near: '#46583A', top: '#CDA377', road: '#B98A5A', low: '#8F6A44', deep: '#5A4630', slab: ['#A9AD9B', '#5B5F55'], mud: '#4A3322', leaf: '#33472F', dust: '#D9BD93', pale: '#FBF6EA' },
    granite: { ridge: 'peak', sky: '#DCE6EA', far: '#B7C3C8', mid: '#8FA3AB', near: '#4F6672', top: '#E4DECF', road: '#CFC8B6', low: '#A9A595', deep: '#7F8781', slab: ['#E4E0D4', '#6F7B80'], mud: '#5B5348', leaf: '#2F5446', dust: '#EFEADD', pale: '#FFFFFF' },
    redrock: { ridge: 'mesa', sun: '#FBF6EA', sky: '#F4D29C', far: '#DC9C6B', mid: '#B8623A', near: '#7E3B27', top: '#F4D29C', road: '#E8B874', low: '#C4803F', deep: '#8F452C', slab: ['#C9774B', '#7E3B27'], mud: '#5A2A1D', leaf: '#2F5446', dust: '#F4D29C', pale: '#FBF6EA' },
    dusk: { ridge: 'mesa', sun: '#F3E6CB', sky: '#E9B27C', far: '#B8735A', mid: '#6B4650', near: '#2C3644', top: '#E0A872', road: '#B8703F', low: '#8F4F30', deep: '#5E3426', slab: ['#8C7F86', '#46505E'], mud: '#3A2119', leaf: '#2F5446', dust: '#E9C39A', pale: '#FBF6EA' },
    snow: { ridge: 'peak', snow: true, sky: '#C9D8DF', far: '#A9BCC6', mid: '#7390A0', near: '#4F6672', top: '#FFFFFF', road: '#EDF2F4', low: '#C6D5DC', deep: '#A9BCC6', slab: ['#A9BCC6', '#4F6672'], mud: '#6B7F8A', leaf: '#2F5446', dust: '#FFFFFF', pale: '#7390A0' }
  };
  var SKYLINES = {
    peak: [0, 0.35, 150, 1, 215, 0.72, 262, 0.86, 430, 0.1, 520, 0.5, 580, 0.36, 700, 0.8, 760, 0.6],
    mesa: [0, 0.18, 80, 0.18, 104, 0.74, 250, 0.74, 262, 0.5, 300, 0.42, 420, 0.3, 440, 1, 556, 1, 580, 0.24, 740, 0.18, 756, 0.52, 820, 0.52, 836, 0.18],
    hill: [0, 0.4, 70, 0.55, 150, 0.7, 240, 0.74, 330, 0.62, 420, 0.42, 500, 0.36, 580, 0.5, 660, 0.62, 740, 0.58, 810, 0.46]
  };
  // The logo's trucks, as in ../../assets/scene.js: [fill, stroke, width, path].
  function P(d) { return typeof Path2D === 'undefined' ? null : new Path2D(d); }
  var ART = [
    [['#111B22', 0, 0, 'M-8-74H-4Q1-74 1-69V-39Q1-34-4-34H-8Q-13-34-13-39V-69Q-13-74-8-74Z'],
      ['#A9672F', 0, 0, 'M2-62 5-94Q5-97 9-97H94L103-66 148-62Q153-61 153-55V-42H162V-30H-4V-40H2Z'],
      ['#FBF6EA', 0, 0, 'M13-90H58V-68H11ZM66-90H89L96-68H66Z'], [0, '#22333F', 2.5, 'M62-94V-34M99-64V-34M4-63H60']],
    [['#3C5361', 0, 0, 'M0-62 5-92H86V-95H146L156-66 204-62Q209-61 209-55V-42H216V-30H-5V-40H0Z'],
      ['#FBF6EA', 0, 0, 'M14-86H44V-69H11ZM49-86H79V-69H49ZM93-88H114V-67H93ZM119-88H141L148-67H119Z'],
      [0, '#22333F', 2.5, 'M86-92V-34M2-63H84M116.5-66V-34M150-64V-34']],
    [['#22333F', 0, 0, 'M0-62H84L87-88Q88-92 92-92H124Q128-92 130-89L148-63 188-58Q196-56 197-48V-30H201V-22H-4V-31H0Z'],
      ['#FBF6EA', 0, 0, 'M93-86H105V-64H91ZM109-86H123L138-64H109Z'], [0, '#8FA3AB', 2.5, 'M85-61V-27M0-44H84'],
      ['#E0A23A', 0, 0, 'M4-100Q4-104 8-104H76Q80-104 80-100V-86H4Z'], [0, '#3C5361', 5, 'M2-84H82M12-84V-60M72-84V-60'], ['#3C5361', 0, 0, 'M24-79H62V-69H24Z']]
  ].map(function (parts) { return parts.map(function (p) { return { fill: p[0], stroke: p[1], width: p[2], path: P(p[3]) }; }); });
  var PAINT = ['#A9672F', '#3C5361', '#E0A23A'];

  function hash(n) { return Math.abs(Math.sin(n * 12.9898 + 4.1) * 43758.5453) % 1; }
  function shape(color, list) { ctx.fillStyle = color; ctx.beginPath(); for (var i = 0; i < list.length; i += 2) ctx.lineTo(list[i], list[i + 1]); ctx.closePath(); ctx.fill(); }
  function poly(color, points) { ctx.fillStyle = color; ctx.beginPath(); points.forEach(function (p) { ctx.lineTo(p[0] * U, -p[1] * U); }); ctx.closePath(); ctx.fill(); }
  function disc(color, x, y, r) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
  function lines(color, width, list) {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath();
    list.forEach(function (l) { for (var i = 0; i < l.length; i += 2) if (i) ctx.lineTo(l[i], l[i + 1]); else ctx.moveTo(l[0], l[1]); });
    ctx.stroke();
  }

  // The rule from Convoy: every solid thing gets one thin pale outline, and the ground stays flat.
  // It paints twice, first widened into one silhouette, then as normal on top.
  function outlined(paint) {
    var pale = look.pale, full = ctx.getTransform(), unit = Math.hypot(full.a, full.b), rim = Math.max(1.5, 1.9 * Math.min(1.2, zoom * 1.4)) * (ctx.ratio || 1) / unit;
    function wide(draw, extra) {
      var t = ctx.getTransform(), color = ctx.strokeStyle, width = ctx.lineWidth, join = ctx.lineJoin;
      ctx.strokeStyle = pale; ctx.lineJoin = 'round';
      ctx.lineWidth = (extra ? width : 0) + rim * 2 * unit / Math.hypot(t.a, t.b);
      draw();
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = join;
    }
    var stroke = CanvasRenderingContext2D.prototype.stroke;
    pass = 1;
    ctx.fill = ctx.stroke = null;
    ctx.fill = function (p) { wide(function () { if (p) stroke.call(ctx, p); else stroke.call(ctx); }); };
    ctx.stroke = function (p) { wide(function () { if (p) stroke.call(ctx, p); else stroke.call(ctx); }, true); };
    try { paint(); } finally { delete ctx.fill; delete ctx.stroke; }
    pass = 2; paint(); pass = 0;
  }

  // ---------- Far away ----------

  // w and h are the canvas in CSS pixels, x is how far along the trail the view is, and line is where the skyline stands.
  function backdrop(w, h, x, line) {
    ctx.fillStyle = look.sky; ctx.fillRect(0, 0, w, h);
    var big = Math.max(0.7, Math.min(1.5, h / 700));
    if (look.sun) disc(look.sun, w * 0.78, line - 250 * big, 34 * big);
    [[look.far, 215, 1.3, 300, 2.2], [look.mid, 150, 1, 0, 4.5], [look.near, 85, 0.8, 520, 9]].forEach(function (r) {
      var s = SKYLINES[look.ridge], k = r[2] * big, wide = 860 * k, off = -((x * r[4] + r[3] * k) % wide + wide) % wide, pts = [];
      ctx.fillStyle = r[0]; ctx.beginPath(); ctx.moveTo(-10, h + 10); 
      for (var base = off - wide; base < w + 10; base += wide) for (var i = 0; i < s.length; i += 2) ctx.lineTo(base + s[i] * k, line - s[i + 1] * r[1] * big);
      ctx.lineTo(w + wide, h + 10); ctx.closePath(); ctx.fill();
    });
  }

  // ---------- The trail ----------

  function pine(x, y, k, color) {
    shape(color, [x, y - 200 * k, x + 34 * k, y - 138 * k, x + 20 * k, y - 138 * k, x + 50 * k, y - 78 * k, x + 28 * k, y - 78 * k, x + 64 * k, y - 18 * k, x - 64 * k, y - 18 * k, x - 28 * k, y - 78 * k, x - 50 * k, y - 78 * k, x - 20 * k, y - 138 * k, x - 34 * k, y - 138 * k]);
  }
  // Tall enough that the trunk shows, with a strap where the cable goes.
  function anchor(t) {
    var x = t.x * U, y = -t.y * U, k = t.size, eye = y - t.eye * U;
    outlined(function () {
      shape('#5A3A26', [x - 13 * k, y + 8, x - 9 * k, eye - 60, x + 9 * k, eye - 60, x + 13 * k, y + 8]);
      if (look.ridge === 'mesa') { // A juniper
        lines('#5A3A26', 9 * k, [[x, eye - 30, x - 34 * k, eye - 74 * k], [x, eye - 36, x + 38 * k, eye - 82 * k]]);
        [[-40, -92, 32], [40, -100, 34], [0, -126, 42], [-8, -84, 26]].forEach(function (b) { disc(look.leaf, x + b[0] * k, eye + b[1] * k, b[2] * k); });
      } else {
        pine(x, eye - 8, k * 1.05, look.leaf);
        if (look.snow) shape('#FFFFFF', [x, eye - 8 - 210 * k, x + 24 * k, eye - 8 - 164 * k, x + 8 * k, eye - 8 - 172 * k, x - 4 * k, eye - 8 - 160 * k, x - 24 * k, eye - 8 - 164 * k]);
      }
      shape('#E0A23A', [x - 13 * k, eye - 6, x + 13 * k, eye - 6, x + 13 * k, eye + 6, x - 13 * k, eye + 6]);
    });
  }

  function band(color, trail, a, b, drop, soft) {
    var p = trail.points, y;
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(p[a][0] * U, 1e5);
    for (var i = a; i <= b; i++) {
      y = p[i][1];
      if (soft) { var n = 1; for (var j = 1; j <= soft; j++) { y += p[Math.max(0, i - j)][1] + p[Math.min(p.length - 1, i + j)][1]; n += 2; } y = Math.min(p[i][1], y / n); }
      ctx.lineTo(p[i][0] * U, -(y - drop) * U);
    }
    ctx.lineTo(p[b][0] * U, 1e5); ctx.closePath(); ctx.fill();
  }
  function ends(trail, x0, x1) {
    var p = trail.points, a = 0, b = p.length - 1;
    while (a < b - 1 && p[a + 1][0] < x0) a++;
    while (b > a + 1 && p[b - 1][0] > x1) b--;
    return [a, b];
  }
  function behind(trail, x0, x1) {
    trail.pines.forEach(function (t) {
      if (t.x < x0 - 4 || t.x > x1 + 4) return;
      var y = -trail.ground.height(t.x) * U + 14 + t.back * 10;
      if (look.ridge === 'mesa') { for (var i = -1; i < 2; i++) disc(look.near, t.x * U + i * 22 * t.size, y - 12 * t.size, (i ? 18 : 26) * t.size); } else pine(t.x * U, y, t.size, look.near);
    });
    trail.trees.forEach(function (t) { if (t.x > x0 - 4 && t.x < x1 + 4) anchor(t); });
  }
  function ground(trail, x0, x1) {
    var e = ends(trail, x0 - 2, x1 + 2);
    band(look.top, trail, e[0], e[1], 0, 0);
    band(look.road, trail, e[0], e[1], 0.2, 0);
    band(look.low, trail, e[0], e[1], 1.15, 2);
    band(look.deep, trail, e[0], e[1], 2.7, 4);
    // Stones in the ground, so that it is easy to see how fast you are going.
    for (var i = Math.floor(x0 / 1.7); i < x1 / 1.7; i++) {
      var x = i * 1.7 + hash(i) * 1.2, y = trail.ground.height(x) - 0.45 - hash(i + 50) * 0.4, r = 3 + hash(i + 9) * 5;
      if (Math.abs(trail.ground.height(x + 0.3) - trail.ground.height(x - 0.3)) < 0.35) { ctx.fillStyle = look.low; ctx.beginPath(); ctx.ellipse(x * U, -y * U, r * 1.5, r, 0, 0, 7); ctx.fill(); }
    }
    trail.ledges.forEach(function (l) { if (l.x1 > x0 - 4 && l.x0 < x1 + 4) ledge(l); });
    trail.rocks.forEach(function (r) { if (r[5][0] > x0 && r[0][0] < x1) rock(r); });
  }
  function ledge(l) {
    var r = l.y1 - l.y0, f = l.x0 + r * 0.38, x0 = l.x0, y0 = l.y0, y1 = l.y1, w = 1.5 + r * 0.7;
    outlined(function () {
      poly(look.slab[1], [[x0 - 0.12, y0 - 0.3], [x0, y0], [f, y1 - 0.08], [f + 0.12, y1], [f + w, y1 + 0.01], [f + w - 0.3, y1 - r * 0.55], [f + w * 0.5, y1 - r * 0.85], [x0 + 0.7, y0 - 0.45]]);
      poly(look.slab[0], [[f - 0.02, y1 - 0.13], [f, y1 - 0.08], [f + 0.12, y1], [f + w, y1 + 0.01], [f + w - 0.12, y1 - 0.2], [f + w * 0.55, y1 - 0.26], [f + 0.4, y1 - 0.24]]);
    });
    lines(look.slab[0], 3, [[(x0 + r * 0.3) * U, -(y0 + r * 0.42) * U, (x0 + r * 0.3 + 0.5) * U, -(y0 + r * 0.36) * U], [(x0 + r * 0.55 + 0.3) * U, -(y0 + r * 0.6) * U, (x0 + r * 0.5 + 0.9) * U, -(y0 + r * 0.57) * U]]);
  }
  function rock(r) {
    var a = r[0], z = r[5], w = z[0] - a[0], mid = [a[0] + w * 0.46, (a[1] + r[2][1]) / 2];
    outlined(function () {
      poly(look.slab[1], r.concat([[z[0] - w * 0.08, z[1] - 0.22], [a[0] + w * 0.1, a[1] - 0.22]]));
      poly(look.slab[0], [[r[1][0] + 0.05, r[1][1]], [r[2][0], r[2][1] - 0.04], [r[3][0], r[3][1] - 0.04], [mid[0] + w * 0.08, mid[1] + (r[2][1] - a[1]) * 0.1], [mid[0] - w * 0.2, mid[1] - 0.02]]);
    });
  }
  // In front of the wheels, so that trucks sink into it.
  function mud(trail, x0, x1) {
    trail.mud.forEach(function (m) {
      if (m.x1 < x0 || m.x0 > x1) return;
      ctx.fillStyle = look.mud; ctx.globalAlpha = 0.86; ctx.beginPath();
      for (var x = m.x0; x <= m.x1 + 0.01; x += 0.25) ctx.lineTo(x * U, -(m.y + Math.sin(x * 2.1 + time * 0.7) * 0.02) * U);
      trail.points.filter(function (p) { return p[0] >= m.x0 && p[0] <= m.x1; }).reverse().forEach(function (p) { ctx.lineTo(p[0] * U, -Math.min(m.y, p[1]) * U); });
      ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
      var shine = [];
      for (var i = 0; i < (m.x1 - m.x0) / 1.4 - 1; i++) { var s = m.x0 + 1 + i * 1.4 + hash(i) * 0.5; shine.push([s * U, -(m.y - 0.1) * U, (s + 0.25 + hash(i + 4) * 0.4) * U, -(m.y - 0.1) * U]); }
      ctx.globalAlpha = 0.35; lines(look.top, 3, shine); ctx.globalAlpha = 1;
    });
  }
  function flag(trail) {
    var x = trail.finish * U, y = -trail.ground.height(trail.finish) * U;
    outlined(function () {
      shape(look.slab[1], [x - 34, y + 6, x - 26, y - 14, x - 6, y - 24, x + 16, y - 20, x + 32, y - 6, x + 34, y + 6]);
      shape(look.slab[0], [x - 22, y - 12, x - 5, y - 21, x + 13, y - 17, x + 2, y - 8]);
      lines('#22333F', 6, [[x, y - 20, x, y - 205]]);
      var w = Math.sin(time * 4) * 5;
      shape('#C9602B', [x, y - 205, x + 48, y - 194 + w, x + 92, y - 184 - w, x + 48, y - 166 + w, x, y - 156]);
    });
  }
  function sign(trail) {
    var x = 19.2 * U, y = -trail.ground.height(19.2) * U;
    ctx.font = '700 30px Rokkitt, Rockwell, serif'; ctx.textAlign = 'center';
    var w = ctx.measureText(trail.name).width / 2 + 26;
    outlined(function () {
      shape('#5A3A26', [x - w + 16, y + 6, x - w + 16, y - 120, x - w + 28, y - 120, x - w + 28, y + 6]); shape('#5A3A26', [x + w - 28, y + 6, x + w - 28, y - 120, x + w - 16, y - 120, x + w - 16, y + 6]);
      shape('#7E5636', [x - w, y - 150, x + w, y - 150, x + w, y - 92, x - w, y - 92]);
    });
    ctx.fillStyle = '#FBF6EA'; ctx.fillText(trail.name, x, y - 111);
  }

  // ---------- Trucks and cables ----------

  function wheel(x, y, turn) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(turn);
    disc('#22333F', 0, 0, 25); disc('#111B22', 0, 0, 21.5);
    ctx.strokeStyle = '#8FA3AB'; ctx.lineWidth = 3.5; ctx.beginPath();
    for (var a = 0; a < 3; a++) { var c = Math.cos(a * Math.PI / 3) * 18, s = Math.sin(a * Math.PI / 3) * 18; ctx.moveTo(-c, -s); ctx.lineTo(c, s); }
    ctx.stroke(); disc('#FBF6EA', 0, 0, 10.5);
    if (pass !== 1) lines('#111B22', 3, [[-7, 0, 7, 0], [0, -7, 0, 7]]);
    ctx.restore();
  }
  function bodywork(i, T) {
    ctx.translate(-T.mid, T.high * U);
    ctx.fillStyle = '#111B22'; ctx.fill(DRUM[i]); // The winch, under the front bumper.
    ART[i].forEach(function (p) {
      if (p.fill) { ctx.fillStyle = p.fill; ctx.fill(p.path); }
      if (p.stroke) { ctx.strokeStyle = p.stroke; ctx.lineWidth = p.width; ctx.lineCap = 'butt'; ctx.stroke(p.path); }
    });
  }
  var DRUM = SIM.TRUCKS.map(function (T) { var h = T.hooks[1]; return P('M' + (h[0] - 14) + ' ' + (h[1] - 8) + 'h17v14h-17Z'); });
  function truck(t, chocks) {
    var T = SIM.TRUCKS[t.id], b = t.body;
    outlined(function () {
      // Wedges under the wheels of a truck that is holding the others.
      if (chocks) t.wheels.forEach(function (w) {
        var s = Math.sin(-b.a), c = Math.cos(b.a), side = chocks;
        ctx.save(); ctx.translate(w.x * U + s * -25, -w.y * U + c * 25); ctx.rotate(-b.a); shape('#E0A23A', [side * 8, 3, side * 36, 3, side * 34, -17]); ctx.restore();
      });
      ctx.save(); ctx.translate(b.x * U, -b.y * U); ctx.rotate(-b.a); bodywork(t.id, T); ctx.restore();
      t.wheels.forEach(function (w) { wheel(w.x * U, -w.y * U, -w.a); });
    });
  }

  function cable(sim, c) {
    var path = sim.pathOf(c), len = SIM.pathLength(path), slack = Math.max(0, c.length - len), strain = SIM.clamp((c.pull - 6000) / (SIM.PULL - 6000), 0, 1), pts = [], a = path[0], b = path[path.length - 1], i, k;
    if (slack < 0.04) pts = path.map(function (p) { return [p[0], p[1]]; });
    else {
      // Slack hangs in a curve, and lies on the ground where it reaches it.
      var sag = Math.sqrt(0.375 * len * Math.min(slack, 3)), far = 0, seg = 1;
      for (i = 0; i <= 24; i++) {
        k = i / 24; var want = len * k;
        while (seg < path.length - 1 && far + dist(path[seg - 1], path[seg]) < want) { far += dist(path[seg - 1], path[seg]); seg++; }
        var p = path[seg - 1], q = path[seg], f = SIM.clamp((want - far) / (dist(p, q) || 1), 0, 1), x = p[0] + (q[0] - p[0]) * f, y = p[1] + (q[1] - p[1]) * f - sag * 4 * k * (1 - k);
        pts.push([x, i && i < 24 ? Math.max(y, sim.ground.height(x) + 0.04) : y]);
      }
    }
    var list = [], shake = strain > 0.85 ? Math.sin(time * 90) * 1.5 : 0;
    pts.forEach(function (p, i) { list.push(p[0] * U, -p[1] * U + (i && i < pts.length - 1 ? shake : 0)); });
    var hot = [0x22 + (0xC9 - 0x22) * strain, 0x33 + (0x3A - 0x33) * strain, 0x3F + (0x22 - 0x3F) * strain].map(Math.round);
    outlined(function () {
      lines('rgb(' + hot + ')', 4.5, [list]);
      disc('#111B22', a[0] * U, -a[1] * U, 6); disc('#111B22', b[0] * U, -b[1] * U, 6);
    });
  }
  function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }

  // A place the cable could go. Sizes stay the same on screen, so they are always big enough to tap.
  function ring(at, chosen, from) {
    var x = at[0] * U, y = -at[1] * U, r = (chosen ? 17 : 12) / zoom, beat = chosen ? Math.sin(time * 5) * 2 / zoom : 0;
    if (from) { ctx.setLineDash([9 / zoom, 8 / zoom]); ctx.lineCap = 'butt'; ctx.strokeStyle = '#22333F'; ctx.lineWidth = 3 / zoom; ctx.beginPath(); from.forEach(function (p) { ctx.lineTo(p[0] * U, -p[1] * U); }); ctx.stroke(); ctx.setLineDash([]); }
    ctx.lineWidth = 9 / zoom; ctx.strokeStyle = '#22333F'; ctx.beginPath(); ctx.arc(x, y, r + beat, 0, 7); ctx.stroke();
    ctx.lineWidth = 4 / zoom; ctx.strokeStyle = chosen ? '#E0A23A' : '#FBF6EA'; ctx.stroke();
  }
  function pointer(t) {
    var top = -1e9, b = t.body; (t.pts || []).forEach(function (p) { top = Math.max(top, p[1]); });
    if (top < -1e8) top = b.y + 1.2;
    var x = b.x * U, y = -top * U - (16 + Math.sin(time * 4) * 3) / zoom, k = 1 / zoom;
    shape('#22333F', [x - 15 * k, y - 20 * k, x + 15 * k, y - 20 * k, x, y + 2 * k]); shape('#E0A23A', [x - 9.5 * k, y - 17 * k, x + 9.5 * k, y - 17 * k, x, y - 4 * k]);
  }
  // Whose truck is whose, when several people play: their arrow with a name on it.
  function tag(t, words, own) {
    var top = -1e9, b = t.body; (t.pts || []).forEach(function (p) { top = Math.max(top, p[1]); });
    if (top < -1e8) top = b.y + 1.2;
    var k = 1 / zoom, x = b.x * U, y = -top * U - (own ? 16 + Math.sin(time * 4) * 3 : 14) * k;
    shape('#22333F', [x - 10 * k, y - 8 * k, x + 10 * k, y - 8 * k, x, y + 4 * k]);
    ctx.font = '700 ' + 15 * k + 'px Rokkitt, Rockwell, serif';
    var w = ctx.measureText(words).width / 2 + 8 * k;
    ctx.fillStyle = '#22333F'; ctx.fillRect(x - w, y - 28 * k, w * 2, 21 * k);
    ctx.fillStyle = own ? '#E0A23A' : '#FBF6EA'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText(words, x, y - 12 * k);
  }
  // Someone who has driven out of view, pointed at from the edge of the screen.
  function off(list, sim, cam, w, h, dpr) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.font = '700 16px Rokkitt, Rockwell, serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
    list.forEach(function (o) {
      var b = sim.trucks[o.truck].body, x = w / 2 + (b.x - cam.x) * cam.k, y = cam.cy - (b.y - cam.y) * cam.k;
      if (x > -20 && x < w + 20 && y > -20 && y < h + 20) return;
      var side = x < w / 2 ? -1 : 1, wide = ctx.measureText(o.text).width + 22, at = side < 0 ? 8 + wide / 2 : w - 8 - wide / 2, up = SIM.clamp(y, h * 0.3, h * 0.6) + o.truck * 34 - 34;
      ctx.fillStyle = '#22333F'; ctx.fillRect(at - wide / 2, up - 14, wide, 28);
      var tip = side < 0 ? at - wide / 2 - 7 : at + wide / 2 + 7;
      ctx.beginPath(); ctx.moveTo(tip, up); ctx.lineTo(tip - side * 8, up - 8); ctx.lineTo(tip - side * 8, up + 8); ctx.fill();
      ctx.fillStyle = PAINT[o.truck] === '#3C5361' ? '#FBF6EA' : '#E0A23A'; ctx.fillText(o.text, at, up + 1);
    });
  }
  function puff(p) {
    var k = p.age;
    ctx.globalAlpha = (p.solid ? 1 : 0.6) * (1 - k * k); disc(p.color || look.dust, p.x * U, -p.y * U, p.r * U * (p.solid ? 1 - k * 0.5 : 1 + k * 1.7)); ctx.globalAlpha = 1;
  }

  // The whole picture. cam is { x, y, k }: the world point in the middle of the view, and pixels per meter.
  function scene(canvas, dpr, cam, sim, more) {
    var w = canvas.width / dpr, h = canvas.height / dpr, trail = sim.trail, wide = w / cam.k / 2, x0 = cam.x - wide, x1 = cam.x + wide;
    more = more || {};
    ctx = canvas.getContext('2d'); ctx.ratio = dpr; look = LOOKS[trail.look]; zoom = cam.k / U; trail.ground = sim.ground;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // The skyline drifts down a little as the trail climbs.
    backdrop(w, h, cam.x, Math.min(h * 0.9, cam.cy + (cam.y - sim.ground.height(cam.x)) * cam.k * 0.4 + 40));
    ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, (w / 2 - cam.x * cam.k) * dpr, (cam.cy + cam.y * cam.k) * dpr);
    behind(trail, x0, x1);
    if (x0 < 26 && !more.plain) sign(trail); // On a small picture the name is underneath already.
    ground(trail, x0, x1);
    if (Math.abs(trail.finish - cam.x) < wide + 4) flag(trail);
    sim.cables.forEach(function (c) { if (c) cable(sim, c); });
    sim.trucks.slice().reverse().forEach(function (t) { if (Math.abs(t.body.x - cam.x) < wide + 4) truck(t, more.holding && more.holding[t.id]); });
    (more.puffs || []).forEach(function (p) { if (!p.solid) puff(p); });
    mud(trail, x0, x1);
    (more.puffs || []).forEach(function (p) { if (p.solid) puff(p); });
    if (look.snow && !more.still) for (var i = 0; i < 46; i++) { var fx = x0 + ((hash(i) * 40 + time * (0.3 + hash(i + 7) * 0.5) - cam.x * 0.0) % (wide * 2) + wide * 2) % (wide * 2), fy = (hash(i + 20) + time * (0.05 + hash(i + 3) * 0.05)) % 1; disc('#FFFFFF', fx * U, -(cam.y + cam.cy / cam.k) * U + fy * h / zoom, (1.6 + hash(i + 11) * 1.6) / zoom); }
    if (more.targets) more.targets.forEach(function (t, i) { ring(t.at, i === more.chosen, i === more.chosen && more.line ? t.path : null); });
    if (more.active) pointer(more.active);
    if (more.rings) more.rings.forEach(function (r) { r.targets.forEach(function (t, i) { ring(t.at, i === r.chosen, i === r.chosen && r.line ? t.path : null); }); });
    if (more.tags) { more.tags.forEach(function (o) { tag(sim.trucks[o.truck], o.text, o.own); }); off(more.tags, sim, cam, w, h, dpr); }
  }

  return {
    LOOKS: LOOKS, PAINT: PAINT, scene: scene, clock: function (t) { time = t; },
    // A truck on its own, for buttons.
    icon: function (canvas, i) {
      var T = SIM.TRUCKS[i], k = canvas.width / 238; ctx = canvas.getContext('2d'); ctx.ratio = 3; look = LOOKS.alpine; zoom = 1;
      ctx.setTransform(k, 0, 0, k, canvas.width / 2, canvas.height - 6 * k); ctx.translate(-(T.mid + 0) + T.mid, -T.high * U);
      outlined(function () { ctx.save(); bodywork(i, T); wheel(T.rear, -25, 0.3); wheel(T.front, -25, 0); ctx.restore(); });
    },
    // The whole trail from the side, with a dot for each truck.
    map: function (canvas, dpr, sim, active) {
      var c = canvas.getContext('2d'), w = canvas.width / dpr, h = canvas.height / dpr, p = sim.trail.points, lo = 1e9, hi = -1e9;
      p.forEach(function (q) { lo = Math.min(lo, q[1]); hi = Math.max(hi, q[1]); });
      var end = sim.trail.end, kx = (w - 18) / end, ky = Math.min(kx * 2.2, (h - 24) / Math.max(1, hi - lo));
      function at(x, y) { return [9 + x * kx, h - 6 - (y - lo) * ky]; }
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
      function line() { c.beginPath(); p.forEach(function (q) { if (q[0] >= 0 && q[0] <= end) { var a = at(q[0], q[1]); c.lineTo(a[0], a[1]); } }); }
      c.lineJoin = c.lineCap = 'round'; line(); c.strokeStyle = '#FBF6EA'; c.lineWidth = 7; c.stroke(); c.strokeStyle = '#22333F'; c.lineWidth = 3; c.stroke();
      var f = at(sim.trail.finish, sim.ground.height(sim.trail.finish));
      c.lineWidth = 2; c.beginPath(); c.moveTo(f[0], f[1]); c.lineTo(f[0], f[1] - 15); c.stroke(); c.fillStyle = '#C9602B'; c.beginPath(); c.moveTo(f[0], f[1] - 16); c.lineTo(f[0] + 9, f[1] - 12); c.lineTo(f[0], f[1] - 8); c.fill();
      [0, 1, 2].sort(function (a, b) { return (a === active) - (b === active); }).forEach(function (i) {
        var b = sim.trucks[i].body, a = at(SIM.clamp(b.x, 0, end), sim.ground.height(b.x));
        c.beginPath(); c.arc(a[0], a[1] - 3, i === active ? 7 : 5, 0, 7); c.fillStyle = PAINT[i]; c.fill(); c.strokeStyle = i === active ? '#22333F' : '#FBF6EA'; c.lineWidth = 2; c.stroke();
      });
    }
  };
})();
