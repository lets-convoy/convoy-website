// Everything on the canvas. The world is seen from the south and above: x and y are along the ground, h is up, and
// at() turns them into canvas units. Things that never change are painted once and kept as small pictures.
window.CREW_DRAW = (function () {
  'use strict';
  var M = window.CREW_MAP, S = window.CREW_SIM, U = 44, R = 0.62, H = 42;
  var CREAM = '#FBF6EA', NIGHT = '#22333F', INK = '#111B22', SLATE = '#3C5361', OCHRE = '#E0A23A', RUST = '#A9672F', RED = '#A3352A';
  // Meadow, red rock and snow.
  var ZONES = [
    { ground: '#DA9A31', dab: ['#E0A23A', '#D29130'], trail: '#F0CF92', rut: '#DDB06A', wild: '#CE8D2E', pale: CREAM, stone: ['#8FA3AB', '#3C5361'], leaf: '#22333F', dust: '#F3E6CB' },
    { ground: '#CB794B', dab: ['#D28456', '#C27043'], trail: '#EDC08A', rut: '#D59A66', wild: '#BC693E', pale: CREAM, stone: ['#E0A070', '#7E3B27'], leaf: '#2F5446', dust: '#F4D29C' },
    { ground: '#E8EFF1', dab: ['#F6F9FA', '#DCE6EA'], trail: '#BCCCD3', rut: '#A5B8C1', wild: '#D3DFE4', pale: '#7390A0', stone: ['#C3D0D6', '#5E7684'], leaf: '#2F4654', dust: '#FFFFFF' }
  ];
  // How each kind of cargo looks: its side, its top and its cut end.
  var LOOK = [['#7A4A2B', '#93603A', '#F0CF92'], ['#3C5361', '#8FA3AB'], ['#7E3B27', '#A9522F', '#EDC08A'], ['#A9522F', '#E08A5C'], ['#4F6672', '#6F8896', '#F3E6CB'], ['#7E8F99', '#DCE6EA'], ['#5B2F22', '#8A4632', '#E0A070'], ['#4A3440', '#7C5B66']];
  var PAINTS = [['#A9672F', 'Rust'], ['#E0A23A', 'Ochre'], ['#A3352A', 'Red'], ['#5B7A5E', 'Sage']];
  var ctx, time = 0, pale = CREAM, pass = 0, ratio = 1, still = false;

  function hash(n) { return Math.abs(Math.sin(n * 12.9898 + 4.1) * 43758.5453) % 1; }
  function shade(hex, k) {
    var n = parseInt(hex.slice(1), 16), f = function (v) { return Math.max(0, Math.min(255, Math.round(k < 1 ? v * k : v + (255 - v) * (k - 1)))); };
    return 'rgb(' + f(n >> 16) + ',' + f(n >> 8 & 255) + ',' + f(n & 255) + ')';
  }
  function at(x, y, h) { return [x * U, y * U * R - (h || 0) * H]; }
  // The red rock and the snow start along uneven lines.
  function edge(z, x) { return z === 1 ? -(M.red + 4 * Math.sin(x * 0.09) + 2 * Math.sin(x * 0.31)) : -(M.snow + 4 * Math.sin(x * 0.07 + 2) + 2 * Math.sin(x * 0.27)); }
  function zone(x, y) { return y < edge(2, x) ? 2 : y < edge(1, x) ? 1 : 0; }

  function path(p) { ctx.beginPath(); for (var i = 0; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]); ctx.closePath(); }
  function poly(color, p) { ctx.fillStyle = color; path(p); ctx.fill(); }
  function shape(color, l) { var p = []; for (var i = 0; i < l.length; i += 2) p.push([l[i], l[i + 1]]); poly(color, p); }
  function disc(color, x, y, r) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
  function oval(color, x, y, a, b) { ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, a, b, 0, 0, 7); ctx.fill(); }
  function lines(color, width, list) {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath();
    list.forEach(function (l) { for (var i = 0; i < l.length; i += 2) if (i) ctx.lineTo(l[i], l[i + 1]); else ctx.moveTo(l[0], l[1]); });
    ctx.stroke();
  }
  // Convoy's rule: every solid thing gets one thin pale outline, blue-grey on snow, and the ground stays flat.
  // It paints twice, first widened into one silhouette, then as normal on top.
  var RIM = 1.6;
  function outlined(paint, color) {
    var was = pale, stroke = ctx.stroke, full = ctx.getTransform(), unit = Math.hypot(full.a, full.b);
    if (color) pale = color;
    function wide(extra) {
      var t = ctx.getTransform(), c = ctx.strokeStyle, w = ctx.lineWidth, j = ctx.lineJoin;
      ctx.strokeStyle = pale; ctx.lineJoin = 'round'; ctx.lineWidth = (extra ? w : 0) + RIM * 2 * unit / Math.hypot(t.a, t.b);
      stroke.call(ctx);
      ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineJoin = j;
    }
    pass = 1; ctx.fill = function () { wide(false); }; ctx.stroke = function () { wide(true); };
    try { paint(); } finally { delete ctx.fill; delete ctx.stroke; }
    pass = 2; paint(); pass = 0; pale = was;
  }
  function shadow(x, y, a, b) {
    if (pass === 2) return;
    ctx.fillStyle = 'rgba(17,27,34,.18)'; ctx.beginPath(); ctx.ellipse(x, y, a, b || a * R * 0.8, 0, 0, 7); CanvasRenderingContext2D.prototype.fill.call(ctx);
  }

  // ---------- Solid shapes, turned any way ----------

  // Something standing at x, y and facing angle a. l runs forward, w to the side and h up.
  function Thing(x, y, a) { this.x = x; this.y = y; this.c = Math.cos(a); this.s = Math.sin(a); this.lift = 0; }
  Thing.prototype.p = function (l, w, h) { return at(this.x + l * this.c - w * this.s, this.y + l * this.s + w * this.c, h + this.lift); };
  function facing(q) { var a = 0; for (var i = 0; i < q.length; i++) { var p = q[i], n = q[(i + 1) % q.length]; a += p[0] * n[1] - n[0] * p[1]; } return a > 0; }
  function mix(q, s, t) { var a = [q[0][0] + (q[1][0] - q[0][0]) * s, q[0][1] + (q[1][1] - q[0][1]) * s], b = [q[3][0] + (q[2][0] - q[3][0]) * s, q[3][1] + (q[2][1] - q[3][1]) * s]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
  function pane(q, a, b, c, d, color) { poly(color, [mix(q, a, c), mix(q, b, c), mix(q, b, d), mix(q, a, d)]); }
  // A box from l0 to l1, w each side of the middle. `top` can make it narrower at the top, `on` draws on its faces.
  Thing.prototype.box = function (l0, l1, w, h0, h1, color, top, on, off) {
    var o = this, t = top || [l0, l1, w], m = off || 0;
    function f(q, tone, side) { if (facing(q)) { poly(shade(color, tone), q); if (on) on(q, side); } }
    var a = [o.p(l0, m - w, h0), o.p(l1, m - w, h0), o.p(l1, m + w, h0), o.p(l0, m + w, h0)], b = [o.p(t[0], m - t[2], h1), o.p(t[1], m - t[2], h1), o.p(t[1], m + t[2], h1), o.p(t[0], m + t[2], h1)];
    f([b[3], b[2], a[2], a[3]], o.c > 0 ? 0.92 : 0.8, 'side'); f([b[1], b[0], a[0], a[1]], o.c > 0 ? 0.8 : 0.92, 'side');
    f([b[2], b[1], a[1], a[2]], o.s > 0 ? 0.86 : 0.8, 'front'); f([b[0], b[3], a[3], a[0]], o.s > 0 ? 0.8 : 0.86, 'back');
    f([b[0], b[1], b[2], b[3]], 1.12, 'top');
  };
  // A pitched roof along l.
  Thing.prototype.roof = function (l0, l1, w, h0, h1, color, end) {
    var o = this, a = [o.p(l0, -w, h0), o.p(l1, -w, h0), o.p(l1, w, h0), o.p(l0, w, h0)], r0 = o.p(l0, 0, h1), r1 = o.p(l1, 0, h1);
    function f(q, c) { if (facing(q)) poly(c, q); }
    f([r1, a[1], a[2]].reverse(), end || shade(color, 0.8)); f([r0, a[3], a[0]].reverse(), end || shade(color, 0.8));
    // The far slope shows a little too.
    poly(shade(color, 1.1), o.c > 0 ? [r0, r1, a[1], a[0]] : [r0, r1, a[2], a[3]]); poly(color, o.c > 0 ? [r0, r1, a[2], a[3]] : [r0, r1, a[1], a[0]]);
  };
  Thing.prototype.wheel = function (l, w, r) {
    var o = this, side = o.c >= 0 ? 1 : -1;
    function ring(k, out) { var q = []; for (var a = 0; a < 12; a++) q.push(o.p(l + Math.cos(a * 0.5236) * r * k, side * (w + out), r + Math.sin(a * 0.5236) * r * k)); return q; }
    poly(INK, ring(1.12, 0)); if (pass !== 1) poly('#8FA3AB', ring(0.5, 0.01));
  };

  // ---------- Growing and lying things ----------

  function pine(x, y, k, color, snow) {
    shape(color, [x, y - 46 * k, x + 10 * k, y - 25 * k, x + 6 * k, y - 25 * k, x + 15 * k, y + 2, x - 15 * k, y + 2, x - 6 * k, y - 25 * k, x - 10 * k, y - 25 * k]);
    if (snow) shape('#FFFFFF', [x, y - 46 * k, x + 7 * k, y - 32 * k, x + 2 * k, y - 34 * k, x - 1 * k, y - 29 * k, x - 7 * k, y - 32 * k]);
  }
  function boulder(x, y, r, spin, c) {
    ctx.save(); ctx.translate(x, y - r * 0.85); ctx.rotate(spin || 0);
    shape(c[1], [-r, -r * 0.16, -r * 0.6, -r * 0.8, r * 0.12, -r, r * 0.8, -r * 0.6, r, r * 0.16, r * 0.55, r * 0.85, -r * 0.16, r, -r * 0.8, r * 0.6]);
    shape(c[0], [-r * 0.78, -r * 0.2, -r * 0.5, -r * 0.68, r * 0.1, -r * 0.85, r * 0.55, -r * 0.35, -r * 0.1, r * 0.15]);
    ctx.restore();
  }
  function mountain(w, h, lean, z) {
    var c = z === 1 ? ['#DC9C6B', '#9A4C30'] : z === 2 ? ['#A9BCC6', '#5E7684'] : ['#8FA3AB', '#3C5361'];
    if (z === 1) { // A mesa, with bands.
      shape(c[0], [-w, 0, -w * 0.72, -h * 0.62, -w * 0.6, -h, w * 0.12, -h, w * 0.02, -h * 0.55, w * 0.12, w * 0.16]);
      shape(c[1], [w * 0.12, -h, w * 0.62, -h * 0.96, w * 0.74, -h * 0.6, w, 0, w * 0.12, w * 0.16, w * 0.02, -h * 0.55]);
      if (pass !== 1) { shape('#C9774B', [-w * 0.74, -h * 0.6, w * 0.03, -h * 0.55, w * 0.02, -h * 0.42, -w * 0.8, -h * 0.46]); shape('#7E3B27', [w * 0.03, -h * 0.55, w * 0.73, -h * 0.62, w * 0.79, -h * 0.47, w * 0.02, -h * 0.42]); }
      return;
    }
    shape(c[0], [-w, 0, -w * 0.5 + lean * 0.4, -h * 0.52, lean, -h, w * 0.1 + lean * 0.3, -h * 0.42, w * 0.06, w * 0.2]);
    shape(c[1], [lean, -h, w * 0.5 + lean * 0.4, -h * 0.55, w, 0, w * 0.06, w * 0.2, w * 0.1 + lean * 0.3, -h * 0.42]);
    shape(z === 2 ? '#FFFFFF' : CREAM, [lean, -h, lean + w * 0.24, -h * 0.76, lean + w * 0.1, -h * 0.79, lean - w * 0.02, -h * 0.68, lean - w * 0.12, -h * 0.8, lean - w * 0.27, -h * 0.75]);
  }
  function cactus(k) { lines('#2F5446', 7 * k, [[0, 0, 0, -30 * k], [0, -10 * k, -10 * k, -10 * k, -10 * k, -20 * k], [0, -15 * k, 10 * k, -15 * k, 10 * k, -25 * k]]); }
  function bush(k, c) { disc(c, -6 * k, -5 * k, 6 * k); disc(c, 5 * k, -5 * k, 7 * k); disc(c, 0, -10 * k, 7 * k); }

  var ART = {
    pine: function (k, z) { shadow(0, 1, 15 * k); lines('#5A3A26', 3.5 * k, [[0, 0, 0, 4]]); pine(0, 0, k, ZONES[z].leaf, z === 2); },
    rock: function (k, z) { shadow(0, 1, 14 * k); boulder(-3 * k, 3, 10 * k, 0, ZONES[z].stone); boulder(8 * k, 4, 6 * k, 1, ZONES[z].stone); },
    cactus: function (k) { shadow(0, 1, 9 * k); cactus(k); },
    bush: function (k, z) { shadow(0, 1, 13 * k); bush(k, z === 1 ? '#2F5446' : '#5B6B3A'); },
    peak: function (k, z) { shadow(0, 4, 74 * k, 22 * k); mountain(72 * k, 118 * k, (k * 100 % 7 - 3) * 3, z); }
  };

  // ---------- Pictures painted once ----------

  var kept = {};
  function picture(key, box, color, paint) {
    var p = kept[key];
    if (!p) {
      var c = document.createElement('canvas'), was = ctx, w = pale;
      c.width = Math.ceil(box[2] * ratio); c.height = Math.ceil(box[3] * ratio);
      ctx = c.getContext('2d'); ctx.setTransform(ratio, 0, 0, ratio, -box[0] * ratio, -box[1] * ratio);
      pale = color; if (paint.length) paint(ctx); else outlined(paint);
      ctx = was; pale = w; p = kept[key] = { c: c, b: box };
    }
    return p;
  }
  function stamp(p, x, y) { ctx.drawImage(p.c, x + p.b[0], y + p.b[1], p.c.width / ratio, p.c.height / ratio); }
  function rescale(r) { r = Math.round(r * 50) / 50; if (r !== ratio) { ratio = r; kept = {}; } }

  // ---------- Scenery ----------

  // Trees, rocks and mountains fill the gaps between trails, but never hide one.
  var CHUNK = 12, chunks = {}, planted = [];
  function plant() {
    if (planted[M.id]) { chunks = planted[M.id]; return; }
    chunks = planted[M.id] = {};
    var roll = M.dice(5);
    function put(o) { var k = Math.floor(o.x / CHUNK) + ',' + Math.floor(o.y / CHUNK); (chunks[k] = chunks[k] || []).push(o); }
    function gap(x, y) { var n = M.nearest(x, y), d = n ? n.d : 9; M.landings.concat(M.photos).forEach(function (l) { d = Math.min(d, Math.hypot(l.x - x, l.y - y) - 2.6); }); var c = M.camp; return Math.min(d, Math.hypot(x, y - Math.max(c.y0, Math.min(c.y1, y))) - c.r + 1); }
    function clear(x, y, w, tall) { for (var i = -1; i <= 1; i++) for (var j = 0; j <= tall; j += 1.4) if (gap(x + i * w, y - j) < 1.9) return false; return gap(x, y + 0.6) > 1.9; }
    var peaks = [];
    for (var y = -212; y < 34; y += 2.7) for (var x = -112; x < 122; x += 2.7) {
      var px = x + roll() * 2.4, py = y + roll() * 2.4, z = zone(px, py), r = roll(), k = 0.75 + roll() * 0.55;
      if (Math.abs(px) < 17 && py > -7 && py < 24) continue; // Camp and its tents.
      if (r < 0.2 && !peaks.some(function (p) { return Math.hypot(p.x - px, p.y - py) < 5.4; })) { var big = 0.7 + k * 0.45; if (clear(px, py, 2.1, 5.6)) { var m = { x: px, y: py, z: z, art: 'peak', k: big }; peaks.push(m); put(m); continue; } }
      if (r > 0.8 || peaks.some(function (p) { return Math.abs(p.x - px) < 2.2 && p.y - py > -1 && p.y - py < 4; })) continue;
      var art = z === 1 ? (r < 0.24 ? 'cactus' : r < 0.54 ? 'bush' : 'rock') : r < 0.62 ? 'pine' : z ? 'rock' : r < 0.68 ? 'rock' : 'bush';
      if (clear(px, py, 0.4, art === 'pine' ? 2 : 1.1)) put({ x: px, y: py, z: z, art: art, k: Math.round(k * 5) / 5 });
    }
    // Soft patches on the ground.
    for (var i = 0; i < 1500; i++) { px = -112 + roll() * 234; py = -212 + roll() * 246; put({ x: px, y: py, z: zone(px, py), dab: 1 + (i % 2), k: 1.2 + roll() * 2.6 }); }
  }
  var BOX = { pine: [-26, -66, 52, 76], rock: [-26, -28, 52, 40], cactus: [-26, -48, 52, 58], bush: [-26, -30, 52, 40], peak: [-110, -160, 220, 200] };

  // ---------- Trails ----------

  // Open trails are pale and worn. Ones nobody can reach yet are overgrown.
  var runs = [], runsFor = '';
  function survey(w) {
    var key = M.id + ':' + w.left.map(function (n) { return n ? 1 : 0; }).join('');
    if (key === runsFor) return;
    runsFor = key; runs = [];
    M.edges.forEach(function (e) {
      var cuts = w.on[e.id].map(function (i) { return M.blocks[i].s; }).sort(function (a, b) { return a - b; }), now = null;
      e.pts.forEach(function (p, i) {
        var s = e.at[i], part = cuts.filter(function (c) { return c < s; }).length, mid = ((part ? cuts[part - 1] : 0) + (part < cuts.length ? cuts[part] : e.len)) / 2;
        var open = w.open(e.id, mid), z = zone(p[0], p[1]);
        if (!now || now.open !== open || now.z !== z) {
          var from = i ? e.pts[i - 1] : p; now = { open: open, z: z, path: new Path2D(), box: [1e9, 1e9, -1e9, -1e9] }; runs.push(now); now.path.moveTo(from[0], from[1]); grow(now.box, from);
        }
        now.path.lineTo(p[0], p[1]); grow(now.box, p);
      });
    });
    function grow(b, p) { b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]); }
  }
  function ground(w, v) {
    survey(w); if (chunks !== planted[M.id]) plant();
    ctx.fillStyle = ZONES[0].ground; ctx.fillRect(v.l * U, v.t * U * R, (v.r - v.l) * U, (v.b - v.t) * U * R);
    [1, 2].forEach(function (z) {
      if (v.t > -(z === 1 ? M.red : M.snow) + 7) return;
      var p = [[v.l * U, v.t * U * R - 9], [v.l * U, edge(z, v.l) * U * R]];
      for (var x = v.l; x < v.r + 1; x += 1) p.push(at(x, edge(z, x)));
      p.push([v.r * U, v.t * U * R - 9]); poly(ZONES[z].ground, p);
    });
    near(v, 4, function (o) { if (o.dab) oval(ZONES[o.z].dab[o.dab - 1], o.x * U, o.y * U * R, o.k * U, o.k * U * 0.4); });
    ctx.save(); ctx.scale(U, U * R); ctx.lineJoin = ctx.lineCap = 'round';
    var seen = runs.filter(function (r) { return r.box[2] > v.l - 2 && r.box[0] < v.r + 2 && r.box[3] > v.t - 2 && r.box[1] < v.b + 2; });
    seen.forEach(function (r) { if (!r.open) { ctx.strokeStyle = ZONES[r.z].wild; ctx.lineWidth = 2.9; ctx.stroke(r.path); } });
    M.landings.concat(M.photos).forEach(function (l) { var z = ZONES[zone(l.x, l.y)], n = M.nearest(l.x, l.y), ok = w.open(n.e, n.s); ctx.fillStyle = ok ? z.trail : z.wild; ctx.beginPath(); ctx.arc(l.x, l.y, l.node ? 3.3 : 2.5, 0, 7); ctx.fill(); });
    seen.forEach(function (r) { if (r.open) { ctx.strokeStyle = ZONES[r.z].trail; ctx.lineWidth = 3; ctx.stroke(r.path); } });
    seen.forEach(function (r) { if (r.open) { ctx.strokeStyle = ZONES[r.z].rut; ctx.lineWidth = 0.86; ctx.lineCap = 'butt'; ctx.stroke(r.path); ctx.strokeStyle = ZONES[r.z].trail; ctx.lineWidth = 0.6; ctx.stroke(r.path); } });
    // Worn bare where trails meet.
    M.nodes.forEach(function (n) { if (n.ends.length > 2 && n.x > v.l - 2 && n.x < v.r + 2 && n.y > v.t - 2 && n.y < v.b + 2 && w.home.dist[M.nodes.indexOf(n)] < Infinity) { ctx.fillStyle = ZONES[zone(n.x, n.y)].trail; ctx.beginPath(); ctx.arc(n.x, n.y, 1.75, 0, 7); ctx.fill(); } });
    if (v.b > -12) { ctx.lineCap = 'round'; var c = M.camp; ctx.strokeStyle = ZONES[zone(0, 0)].trail; ctx.lineWidth = c.r * 2 + 0.6; ctx.beginPath(); ctx.moveTo(0, c.y0); ctx.lineTo(0, c.y1); ctx.stroke(); }
    ctx.restore();
  }
  function near(v, more, each) {
    for (var cx = Math.floor((v.l - more) / CHUNK); cx <= Math.floor((v.r + more) / CHUNK); cx++) for (var cy = Math.floor((v.t - more) / CHUNK); cy <= Math.floor((v.b + more) / CHUNK); cy++) {
      var list = chunks[cx + ',' + cy];
      if (list) for (var i = 0; i < list.length; i++) { var o = list[i]; if (o.x > v.l - more && o.x < v.r + more && o.y > v.t - more && o.y < v.b + more) each(o); }
    }
  }

  // ---------- Cargo ----------

  // One piece in a stack, drawn as a short log or a lump of rock.
  function piece(o, kind, l, w, h, long) {
    var c = LOOK[kind];
    if (kind % 2) { var p = o.p(l, w, h); boulder(p[0], p[1] + 1, 6.4, kind + l * 9 + h * 7, [c[1], c[0]]); return; }
    o.box(l - long, l + long, 0.085, h, h + 0.15, c[0], null, function (q, side) { if (side === 'front' || side === 'back') pane(q, 0.12, 0.88, 0.12, 0.88, c[2]); else if (side === 'top') pane(q, 0, 1, 0.35, 0.5, c[1]); }, w);
  }
  // A stack three wide and `rows` long, building upward. Further pieces go first.
  function stack(o, list, l0, l1, rows, h) {
    var step = (l1 - l0) / rows, order = [];
    list.forEach(function (k, i) { var slot = i % (3 * rows), row = Math.floor(slot / 3), col = slot % 3 - 1, l = l0 + step * (row + 0.5), w = col * 0.185; order.push({ k: k, l: l, w: w, h: h + Math.floor(i / (3 * rows)) * 0.155, d: l * o.s + w * o.c }); });
    order.sort(function (a, b) { return a.h - b.h || a.d - b.d; });
    order.forEach(function (i) { piece(o, i.k, i.l, i.w, i.h, step / 2 - 0.015); });
  }
  function flat(n, most) { var list = []; for (var k = 0; k < n.length; k++) for (var i = 0; i < n[k]; i++) list.push(k); if (list.length > most) { var cut = list.length / most, out = []; for (i = 0; i < most; i++) out.push(list[Math.floor(i * cut)]); return out; } return list; }
  // Piles change a piece at a time, so each size is painted once and reused. Old ones are cleared out now and then.
  var heaps = 0;
  function note(key) { if (!kept[key] && ++heaps > 420) { heaps = 0; Object.keys(kept).forEach(function (k) { if (/^heap/.test(k)) delete kept[k]; }); } }
  function heap(x, y, n, most, a) {
    var all = S.sum(n); if (all > most) { var step = Math.pow(2, Math.floor(Math.log2(all / 8))); n = n.map(function (c) { return Math.ceil(c / step) * step; }); }
    var list = flat(n, most), p = at(x, y); if (!list.length) return;
    a = a === undefined ? 0.5 : a; var key = 'heap' + a + pale + list.join(''); note(key);
    ctx.save(); ctx.translate(p[0], p[1]); stamp(picture(key, [-34, -36 - list.length * 1.3, 68, 60 + list.length * 1.3], pale, function () { shadow(0, 0, 26); stack(new Thing(0, 0, a), list, -0.45, 0.45, 2, 0); }), 0, 0); ctx.restore();
  }

  // ---------- Trucks ----------

  // A parked truck is painted once and reused.
  function truck(t, look) {
    if (t.cargo.length > 45) t = Object.assign({}, t, { cargo: t.cargo.slice(-45) });
    if (look.moving) { body(t, look); return; }
    var a = Math.round(t.a * (look.crew ? 5 : 16)) / (look.crew ? 5 : 16), p = at(t.x, t.y), z = zone(t.x, t.y), key = 'heap truck' + look.paint + JSON.stringify(look.up || 0) + a + z + t.cargo.join(''), tall = 70 + t.cargo.length * 1.6; note(key);
    ctx.save(); ctx.translate(p[0], p[1]); stamp(picture(key, [-75, -tall, 150, tall + 40], ZONES[z].pale, function (c) { body({ x: 0, y: 0, a: a, cargo: t.cargo, z: z }, look); }), 0, 0); ctx.restore();
  }
  function body(t, look) {
    var o = new Thing(t.x, t.y, t.a), u = look.up || {}, bed = 0.62 + (u.bed || 0) * 0.075, paint = look.paint, glass = function (q, side) { if (side !== 'top') pane(q, 0.1, 0.9, 0.16, 0.86, paint === CREAM ? NIGHT : '#F3E6CB'); };
    var bob = look.moving && !still ? Math.sin(time * 21 + t.x * 5) * 0.012 : 0, z = t.z === undefined ? zone(t.x, t.y) : t.z;
    outlined(function () {
      var p = at(t.x, t.y); shadow(p[0], p[1] + 2, 20 + Math.abs(o.c) * (13 + bed * 10), 14 + Math.abs(o.s) * 9);
      [[-bed * 0.66, 1], [0.42, 1]].forEach(function (w) { var q = []; for (var a = 0; a < 10; a++) q.push(o.p(w[0] + Math.cos(a * 0.628) * 0.17, (o.c >= 0 ? -1 : 1) * 0.26, 0.17 + Math.sin(a * 0.628) * 0.17)); poly(INK, q); });
      o.lift = bob;
      var parts = [
        [0, function () { o.box(-bed - 0.05, 0.7, 0.3, 0.13, 0.42, paint); }],
        [0.24, function () { o.box(0.02, 0.44, 0.28, 0.42, 0.8, paint, [0.05, 0.34, 0.25], glass); }]
      ];
      if (look.crane) parts.push([-0.3, function () { var a = o.p(0, 0, 0.45), b = o.p(-0.75, 0, 1), c = o.p(-0.75, 0, 0.5); lines(NIGHT, 4, [[a[0], a[1], b[0], b[1], c[0], c[1]]]); }]);
      else parts.push([-bed / 2, function () {
        if (t.cargo.length) stack(o, t.cargo, -bed, -0.04, bed > 0.85 ? 3 : 2, 0.42);
        else o.box(-bed + 0.02, -0.06, 0.25, 0.42, 0.43, NIGHT);
      }]);
      if (u.tools) parts.push([0.76, function () { o.box(0.71, 0.77 + u.tools * 0.015, 0.31 + u.tools * 0.012, 0.05, 0.26 + u.tools * 0.035, u.tools > 2 ? OCHRE : '#8FA3AB'); }]);
      if (u.tank > 1) parts.push([0.01, function () { o.box(-0.04, 0.03, 0.2, 0.42, 0.62 + u.tank * 0.03, RED); }]);
      if (u.engine > 1) parts.push([0.55, function () { o.box(0.48, 0.63, 0.1, 0.42, 0.47 + u.engine * 0.015, NIGHT); }]);
      parts.sort(function (a, b) { return (a[0] - b[0]) * (o.s >= 0 ? 1 : -1); }); parts.unshift(parts.splice(parts.findIndex(function (q) { return q[0] === 0; }), 1)[0]);
      parts.forEach(function (q) { q[1](); });
      o.lift = 0; o.wheel(-bed * 0.66, 0.29, 0.17); o.wheel(0.42, 0.29, 0.17);
    }, ZONES[z].pale);
  }

  // ---------- What blocks the way ----------

  function blockage(b, left, shake) {
    var z = zone(b.x, b.y), n = left / b.n, look = LOOK[b.kind], many = Math.min(4, Math.ceil(b.n / 6)), show = Math.max(1, Math.ceil(n * many)), side = Math.atan2(b.dx, -b.dy), jig = shake ? Math.sin(time * 55) * 0.05 : 0;
    outlined(function () {
      var p = at(b.x, b.y); shadow(p[0], p[1], 78, 32);
      for (var i = 0; i < show; i++) {
        var part = i === show - 1 ? 0.45 + 0.55 * (n * many - (show - 1)) : 1, off = (i - (many - 1) / 2) * 0.62;
        if (b.kind % 2) {
          var spots = [[0, 0.1, 31], [-0.95, 0.25, 22], [0.95, 0.2, 23], [0.1, 0.6, 16]], s = spots[i], w = s[0], q = at(b.x - b.dy * w + jig, b.y + b.dx * w * 0.9 + s[1]);
          boulder(q[0], q[1] + 9, s[2] * (0.6 + 0.4 * part) * (many < 3 ? 1.12 : 1.18), i * 1.3, [look[1], look[0]]);
          if (z === 2 && part > 0.7) oval('#FFFFFF', q[0], q[1] - s[2] * 1.45, s[2] * 0.5, s[2] * 0.2);
        } else {
          var o = new Thing(b.x + b.dx * off + jig, b.y + b.dy * off, side + (hash(b.n + i) - 0.5) * 0.5), long = 1.75 * part, r = 0.16 + (b.n > 12 ? 0.04 : 0);
          var leaf = z === 2 ? '#2F4654' : z === 1 ? '#2F5446' : '#22333F', tip = o.p(long + 0.1, 0, 0.3);
          o.box(-long, long, r, 0, r * 1.9, look[0], null, function (q, f) { if (f === 'front' || f === 'back') pane(q, 0.15, 0.85, 0.15, 0.85, look[2]); else if (f === 'top') { pane(q, 0.05, 0.6, 0.25, 0.4, look[1]); pane(q, 0.3, 0.95, 0.6, 0.72, look[1]); } });
          if (part > 0.5) { ctx.save(); ctx.translate(tip[0], tip[1] + 12); bush(1.5, leaf); ctx.restore(); }
          var c1 = o.p(-0.4, 0, r * 1.9), c2 = o.p(-0.5, 0.1, 0.75), d1 = o.p(0.5, 0, r * 1.9), d2 = o.p(0.62, -0.1, 0.8);
          if (part > 0.75) lines(look[0], 5, [[c1[0], c1[1], c2[0], c2[1]], [d1[0], d1[1], d2[0], d2[1]]]);
        }
      }
    }, ZONES[z].pale);
  }

  // ---------- Landmarks for pictures ----------

  function elk(x, y, k, face) {
    ctx.save(); ctx.translate(x, y); ctx.scale(k * face, k);
    lines('#3A2418', 5, [[-20, -26, -20, 0], [-13, -26, -13, 0], [13, -26, 13, 0], [20, -26, 20, 0]]);
    shape('#7A4A2B', [-28, -46, 14, -48, 26, -68, 34, -72, 46, -64, 45, -58, 34, -58, 27, -30, 18, -22, -22, -22, -29, -32]);
    shape('#3A2418', [14, -48, 26, -68, 34, -60, 27, -30, 18, -30]); shape('#F3E6CB', [-28, -46, -20, -45, -22, -30, -29, -32]);
    lines('#3A2418', 3.5, [[30, -71, 24, -86, 28, -102], [25, -84, 12, -94], [35, -71, 42, -86, 40, -102], [41, -84, 53, -94]]);
    ctx.restore();
  }
  var MARK = {
    elk: function () { shadow(0, 2, 44); elk(-16, 0, 0.72, 1); elk(30, 6, 0.5, -1); },
    cabin: function () { shadow(0, 4, 56); var o = new Thing(0, 0, 0.5); o.box(-0.9, 0.9, 0.6, 0, 0.8, '#7A4A2B', null, function (q, s) { if (s === 'side') pane(q, 0.15, 0.4, 0.25, 1, NIGHT); if (s === 'side') pane(q, 0.6, 0.85, 0.3, 0.65, '#F0CF92'); }); o.roof(-1, 1, 0.75, 0.75, 1.5, '#A9522F', '#7A4A2B'); },
    arch: function () { shadow(0, 2, 70); shape('#C9774B', [-66, 4, -58, -56, -34, -88, 14, -94, 50, -72, 66, -30, 70, 6, 38, 8, 34, -28, 18, -52, -10, -56, -28, -38, -34, 6]); shape('#7E3B27', [14, -94, 50, -72, 66, -30, 70, 6, 38, 8, 34, -28, 18, -52, 6, -70]); },
    falls: function () { shape('#9A4C30', [-60, 0, -52, -92, -18, -104, 24, -100, 54, -86, 62, 2]); shape('#CFE0DF', [-16, -98, 16, -98, 20, 0, -20, 0]); if (pass !== 1) lines('#6FA0B0', 3, [[-6, -84, -7, -34], [5, -70, 7, -12], [-1, -28, -1, -6]]); oval('#6FA0B0', 0, 4, 48, 13); },
    balance: function () { shadow(0, 2, 34); shape('#9A4C30', [-20, 4, -10, -44, 8, -46, 22, 4]); boulder(0, -38, 32, 0.3, ['#E08A5C', '#A9522F']); },
    spring: function () { boulder(-44, 6, 15, 0, ZONES[1].stone); boulder(42, 4, 17, 1, ZONES[1].stone); boulder(-4, -10, 14, 2, ZONES[1].stone); oval('#4F8597', 0, 6, 44, 17); if (pass !== 1) { oval('#8FC0C4', 0, 5, 32, 11); lines('#FBF6EA', 4, [[-14, -8, -8, -20, -14, -32, -8, -44], [10, -6, 16, -18, 10, -30, 16, -42]]); } },
    lake: function () { oval('#8FA3AB', 0, 2, 78, 25); if (pass !== 1) { oval('#C9D8DF', 0, 0, 72, 21); lines('#FFFFFF', 3, [[-40, 2, -10, -6, 6, 4], [14, -8, 38, 0]]); } pine(-70, 2, 0.8, '#2F4654', true); pine(74, 0, 0.95, '#2F4654', true); },
    summit: function () { shadow(0, 2, 40); boulder(-14, 6, 17, 0, ZONES[2].stone); boulder(15, 7, 15, 1, ZONES[2].stone); boulder(1, -10, 14, 2, ZONES[2].stone); lines(NIGHT, 3, [[2, -26, 2, -84]]); shape(RED, [2, -84, 34, -74, 2, -62]); }
  };
  function landmark(i) { var p = M.photos[i], z = zone(p.x, p.y), q = at(p.x, p.y - 2.7); ctx.save(); ctx.translate(q[0], q[1]); stamp(picture('mark' + p.id, [-120, -130, 240, 170], ZONES[z].pale, function () { MARK[p.id](); }), 0, 0); ctx.restore(); }
  // The picture itself, for the card.
  function photo(canvas, i) {
    var p = M.photos[i], z = zone(p.x, p.y), w = canvas.width, h = canvas.height, was = ctx, wp = pale;
    ctx = canvas.getContext('2d'); ctx.setTransform(w / 300, 0, 0, w / 300, 0, 0); var hh = h / w * 300;
    ctx.fillStyle = ['#F3E6CB', '#F4D29C', '#C9D8DF'][z]; ctx.fillRect(0, 0, 300, hh);
    disc(CREAM, 232, hh * 0.27, 19);
    [['#8FA3AB', '#DC9C6B', '#A9BCC6'], [SLATE, '#B8623A', '#7390A0']].forEach(function (c, n) { var b = hh * 0.66, k = n ? 0.6 : 1; shape(c[z], [-5, b, -5, b - 40 * k, 40 + n * 60, b - 92 * k, 90 + n * 50, b - 38 * k, 130 + n * 70, b - 64 * k, 200 + n * 30, b - 24 * k, 262, b - 84 * k, 305, b - 44 * k, 305, b]); });
    ctx.fillStyle = ZONES[z].ground; ctx.fillRect(0, hh * 0.66, 300, hh); oval(ZONES[z].dab[0], 80, hh * 0.9, 110, 16);
    ctx.translate(150, hh * 0.86); pale = ZONES[z].pale; ctx.scale(1.12, 1.12); outlined(function () { MARK[p.id](); });
    ctx = was; pale = wp;
  }

  // ---------- Camp ----------

  var NAMES = { yard: 'Unload', shop: 'Tools', pump: 'Gas', splitter: 'Splitter', stand: 'Stand', crusher: 'Crusher', garage: 'Garage', bunk: 'Helpers' };
  function pads(on) {
    Object.keys(M.spots).forEach(function (k) {
      var p = at(M.spots[k][0], M.spots[k][1]), r = S.SPOT * U;
      ctx.setLineDash(k === on ? [] : [11, 8]); ctx.lineWidth = 3.5; ctx.strokeStyle = k === on ? NIGHT : RUST;
      ctx.beginPath(); ctx.ellipse(p[0], p[1], r, r * R, 0, 0, 7); if (k === on) { ctx.fillStyle = OCHRE; ctx.fill(); } ctx.stroke(); ctx.setLineDash([]);
      ctx.font = '700 21px Rokkitt, Rockwell, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = NIGHT; ctx.fillText(NAMES[k], p[0], p[1] + r * R + 15);
    });
    ctx.textBaseline = 'alphabetic';
  }
  function person(x, y, i) {
    var p = at(x, y), hop = still ? 0 : Math.max(0, Math.sin(time * 3 + i * 1.7)) * 3, c = [RED, SLATE, OCHRE, '#5B7A5E', RUST][i % 5];
    ctx.save(); ctx.translate(p[0], p[1] - hop); stamp(picture('person' + c, [-14, -40, 28, 50], CREAM, function () { shadow(0, 0, 8); lines(NIGHT, 4, [[-3, 0, -3, -8], [3, 0, 3, -8]]); shape(c, [-7, -7, -6, -21, 6, -21, 7, -7]); disc('#D9A06B', 0, -26, 6); shape(NIGHT, [-7, -28, -5, -33, 5, -33, 7, -28]); }), 0, 0); ctx.restore();
  }
  var TENTS = [[8.9, 3], [11.6, 5.8], [8.6, 9], [11.4, 10.6], [7.6, 12.6], [12.2, 1.2]];
  var BUILD = {
    pump: function (u) {
      var o = new Thing(5.9, -4.7, 0.45), p = at(5.9, -4.4); shadow(p[0], p[1], 40);
      for (var i = 0; i < u.pump; i++) { var q = new Thing(7.1 + i * 0.95, -5.1, 0.45); q.box(-0.36, 0.36, 0.36, 0, 1.1, i % 2 ? '#8FA3AB' : RED); }
      o.box(-0.34, 0.34, 0.26, 0, 1.15, RED, null, function (q, s) { if (s === 'side') { pane(q, 0.14, 0.86, 0.12, 0.42, CREAM); pane(q, 0.3, 0.7, 0.55, 0.9, NIGHT); } });
      if (u.drums) { q = new Thing(5.2, -6.8, 0.45); q.box(-0.5, 0.5, 0.3, 0, 0.55, OCHRE); }
    },
    splitter: function (u) {
      var l = u.splitter, p = at(-6.3, 0.4); shadow(p[0], p[1], l ? 64 : 26);
      if (!l) { var o = new Thing(-5.8, 0.4, 0.4); o.box(-0.35, 0.35, 0.35, 0, 0.42, '#7A4A2B', null, function (q, s) { if (s === 'top') pane(q, 0.12, 0.88, 0.12, 0.88, '#F0CF92'); }); var a = o.p(0, 0, 0.42); lines(RUST, 4, [[a[0], a[1], a[0] + 18, a[1] - 34]]); shape('#8FA3AB', [a[0] - 5, a[1] + 3, a[0] + 9, a[1] - 7, a[0] + 6, a[1] - 14, a[0] - 7, a[1] - 5]); return; }
      o = new Thing(-6.6, 0.2, 0.45); var w = 0.8 + l * 0.13; o.box(-w, w, 0.62, 0, 0.95, '#93603A', null, function (q, s) { if (s === 'side') pane(q, 0.2, 0.8, 0.25, 1, NIGHT); }); o.roof(-w - 0.12, w + 0.12, 0.8, 0.9, 1.5, l > 2 ? RED : SLATE, '#93603A');
    },
    crusher: function (u) {
      var l = u.crusher, p = at(-6.3, 5.4); shadow(p[0], p[1], l ? 60 : 28);
      if (!l) { boulder(p[0] + 14, p[1] + 2, 20, 0, ZONES[0].stone); lines(RUST, 4.5, [[p[0] + 26, p[1] - 30, p[0] + 52, p[1] + 2]]); shape(NIGHT, [p[0] + 14, p[1] - 32, p[0] + 29, p[1] - 45, p[0] + 37, p[1] - 34, p[0] + 23, p[1] - 22]); return; }
      var o = new Thing(-6.5, 5.1, 0.45), k = 0.45 + l * 0.08; o.box(-0.7, 0.7, 0.5, 0, 0.5 + k * 0.5, SLATE, null, function (q, s) { if (s === 'side') pane(q, 0.1, 0.9, 0.55, 0.85, OCHRE); });
      o.box(-0.45, 0.45, 0.34, 0.5 + k * 0.5, 1.05 + k * 0.6, l > 2 ? RED : '#8FA3AB', [-0.75, 0.75, 0.58]);
      var a = o.p(0.7, 0, 0.6), b = o.p(1.7, 0, 0.15); lines(NIGHT, 7, [[a[0], a[1], b[0], b[1]]]);
    },
    stand: function (u) {
      var l = u.stand, o = new Thing(6, 0.3, -0.35), w = 0.75 + l * 0.14, p = at(6, 0.3); shadow(p[0], p[1] + 2, 48 + l * 8);
      o.box(-w, w, 0.3, 0, 0.5, '#93603A'); [-w + 0.06, w - 0.06].forEach(function (x) { var a = o.p(x, 0.28, 0.5), b = o.p(x, 0.28, 1.2); lines(NIGHT, 3, [[a[0], a[1], b[0], b[1]]]); });
      var n = 5 + l; for (var i = 0; i < n; i++) { var a0 = -w - 0.1 + (2 * w + 0.2) * i / n, a1 = -w - 0.1 + (2 * w + 0.2) * (i + 1) / n; poly(i % 2 ? CREAM : RED, [o.p(a0, -0.4, 1.5), o.p(a1, -0.4, 1.5), o.p(a1, 0.5, 1.12), o.p(a0, 0.5, 1.12)]); }
    },
    garage: function (u) {
      var o = new Thing(6.6, 5, 0.42), p = at(6.6, 5.2), w = 1.25; shadow(p[0], p[1], 76);
      o.box(-w, w, 0.8, 0, 1.1, SLATE, null, function (q, s) { if (s === 'side') { pane(q, 0.12, 0.62, 0.2, 1, '#8FA3AB'); if (pass !== 1) [0.4, 0.6, 0.8].forEach(function (h) { pane(q, 0.12, 0.62, h - 0.02, h, SLATE); }); pane(q, 0.72, 0.9, 0.25, 0.55, '#F0CF92'); } });
      o.roof(-w - 0.12, w + 0.12, 0.98, 1.05, 1.6, '#8F452C', SLATE);
    },
    shop: function (u) {
      var o = new Thing(-6.5, 10.2, 0.45), p = at(-6.5, 10.4), a; shadow(p[0], p[1], 68);
      o.box(-1.05, 1.05, 0.7, 0, 1, '#93603A', null, function (q, s) { if (s === 'side') { pane(q, 0.1, 0.55, 0.15, 1, NIGHT); pane(q, 0.68, 0.9, 0.3, 0.65, '#F0CF92'); } });
      o.roof(-1.17, 1.17, 0.88, 0.95, 1.5, OCHRE, '#93603A');
      a = o.p(-0.3, 1.3, 0); shape(NIGHT, [a[0] - 14, a[1] - 20, a[0] + 16, a[1] - 20, a[0] + 6, a[1] - 11, a[0] + 9, a[1], a[0] - 9, a[1], a[0] - 5, a[1] - 11]);
    },
    bunk: function (u) {
      var o = new Thing(0, 15.8, 0.4), p = at(0, 16); shadow(p[0], p[1], 70);
      o.box(-1.2, 1.2, 0.7, 0, 0.95, '#7A4A2B', null, function (q, s) { if (s === 'side') { pane(q, 0.42, 0.6, 0.25, 1, NIGHT); pane(q, 0.12, 0.3, 0.3, 0.65, u.helpers ? '#F0CF92' : NIGHT); pane(q, 0.72, 0.9, 0.3, 0.65, u.helpers ? '#F0CF92' : NIGHT); } });
      o.roof(-1.32, 1.32, 0.88, 0.9, 1.6, u.helpers ? RED : '#8FA3AB', '#7A4A2B');
    },
    fire: function () { var p = at(11, 4); shadow(p[0], p[1], 18); lines('#5A3A26', 6, [[p[0] - 13, p[1] + 2, p[0] + 13, p[1] - 4], [p[0] - 13, p[1] - 4, p[0] + 13, p[1] + 2]]); }
  };
  function tent(i) { var t = TENTS[i], o = new Thing(t[0], t[1], 0.5 + (i % 3 - 1) * 0.35), p = at(t[0], t[1]), c = [SLATE, RED, '#5B7A5E', CREAM, RUST, SLATE][i]; shadow(p[0], p[1], 40); o.roof(-0.75, 0.75, 0.66, 0, 1.05, c, shade(c, 0.72)); var a = o.p(0.76, 0.2, 0), b = o.p(0.76, -0.2, 0), d = o.p(0.76, 0, 0.7); if (o.s > 0) poly(NIGHT, [a, b, d]); }
  // The pictures were drawn for shorter lists of upgrades.
  function small(u) { return Object.assign({}, u, { bed: u.bed * 0.6, tank: Math.ceil(u.tank * 0.6), engine: Math.ceil(u.engine * 0.7), tools: Math.ceil(u.tools / 2), pump: Math.ceil(u.pump / 2), splitter: Math.ceil(u.splitter / 2), crusher: Math.ceil(u.crusher / 2), stand: Math.ceil(u.stand / 2), tents: Math.min(5, u.tents) }); }
  // Buildings are repainted only when something about them is bought.
  function camp(w, add) {
    var u = small(w.up), Z = zone(0, 0), rim = ZONES[Z].pale, L = { pump: -4.6, splitter: 0.8, crusher: 5.6, stand: 0.5, garage: 5.4, shop: 10.6, bunk: 16, fire: 4 }, lv = { pump: u.pump + '' + u.drums, splitter: u.splitter, crusher: u.crusher, stand: u.stand, bunk: u.helpers ? 1 : 0 }, C = { pump: [7, -4.8], splitter: [-6.4, 0.3], crusher: [-6.2, 5.4], stand: [6, 0.3], garage: [6.6, 5], shop: [-6.5, 10.3], bunk: [0, 15.8], fire: [11, 4] };
    Object.keys(L).forEach(function (k) {
      var q = at(C[k][0], C[k][1]);
      add(L[k], function () { stamp(picture('b' + Z + k + (lv[k] || 0), [q[0] - 130, q[1] - 120, 260, 190], rim, function () { BUILD[k](u); }), 0, 0); });
    });
    for (var i = 0; i <= u.tents; i++) (function (i) { var q = at(TENTS[i][0], TENTS[i][1]); add(TENTS[i][1], function () { stamp(picture('t' + Z + i, [q[0] - 70, q[1] - 70, 140, 110], rim, function () { tent(i); }), 0, 0); }); })(i);
    add(4.05, function () { var p = at(11, 4), f = still ? 0 : Math.sin(time * 11) * 3; shape('#C9602B', [p[0] - 9, p[1] - 3, p[0] - 5, p[1] - 17, p[0] + f, p[1] - 30, p[0] + 6, p[1] - 15, p[0] + 9, p[1] - 3]); shape('#F0CF92', [p[0] - 4, p[1] - 3, p[0] + f / 2, p[1] - 15, p[0] + 4, p[1] - 3]); });
    if (u.splitter) add(L.splitter + 0.01, function () { var a = new Thing(-6.6, 0.2, 0.45).p(0.1, 0.8, 0.3); ctx.save(); ctx.translate(a[0], a[1]); ctx.rotate(still ? 0 : time * (S.sum(w.raw) ? 7 : 0.6)); for (var i = 0; i < 9; i++) { ctx.rotate(0.698); shape('#8FA3AB', [0, 0, 17, -4, 14, 7]); } disc(NIGHT, 0, 0, 4); ctx.restore(); });
    // Campers: some by the fire, and more of them at the stand when there's something to buy.
    var shoppers = S.sum(w.ready) ? 1 + Math.min(3, u.tents) : 0;
    for (i = 0; i < shoppers; i++) (function (i) { add(1.5 + i * 0.1, function () { person(5.4 + i * 0.6, 1.5 + i * 0.1, i); }); })(i);
    for (i = 0; i < 2 + u.tents; i++) (function (i) { var a = i * 1.1 + 0.4, x = 11 + Math.cos(a) * 1.25, y = 4 + Math.sin(a) * 1.25; add(y, function () { person(x, y, i + 2); }); })(i);
    // The yard: wood waiting on one side, rock on the other. What's ready goes beside the stand.
    function rows(n, x, y, a) { var wood = n.map(function (c, k) { return k % 2 ? 0 : c; }), rock = n.map(function (c, k) { return k % 2 ? c : 0; }); if (S.sum(wood)) { add(y, function () { heap(x, y, wood, 36, a); label(x, y, S.sum(wood)); }); } if (S.sum(rock)) add(y + 1.9, function () { heap(x, y + 1.9, rock, 36, a); label(x, y + 1.9, S.sum(rock)); }); }
    rows(w.raw, -5.8, -4.9, 0.4); rows(w.ready, 8.6, -2.2, -0.35);
  }
  function label(x, y, n) { if (n < 4) return; var p = at(x, y); words(n, p[0], p[1] + 21, 17); }
  function words(text, x, y, size, color) { ctx.font = '800 ' + size + 'px Rokkitt, Rockwell, serif'; ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.lineWidth = size / 3.6; ctx.strokeStyle = color ? NIGHT : CREAM; ctx.fillStyle = color || NIGHT; ctx.strokeText(text, x, y); ctx.fillText(text, x, y); }

  // A post with a camera on it, or a landing's pallet and sign.
  // What's been paid for stands around the campsite: a tent for every few, then a cabin at level 2 and a flag at level 3.
  function grown(p, z, stars, built) {
    if (!stars) return;
    var tents = Math.min(4, Math.ceil(built / 3)), q = at(p.x - 2.2, p.y + 0.2);
    ctx.save(); ctx.translate(q[0], q[1]);
    stamp(picture('grown' + z + stars + tents, [-70, -90, 140, 110], ZONES[z].pale, function () {
      if (stars > 1) { shape('#7A4A2B', [-24, -8, -24, -36, 14, -36, 14, -8]); shape(RED, [-30, -36, -5, -56, 20, -36]); shape(NIGHT, [-10, -8, -10, -24, 0, -24, 0, -8]); }
      if (stars > 2) { lines('#5A3A26', 4, [[-38, 0, -38, -70]]); shape(OCHRE, [-36, -70, -8, -62, -36, -52]); }
      for (var i = 0; i < tents; i++) { var x = -34 + i * 18, y = 8 + i % 2 * 7; shape(i % 2 ? '#C98529' : OCHRE, [x - 11, y, x, y - 18, x + 11, y]); shape(NIGHT, [x - 4, y, x, y - 9, x + 4, y]); }
    }));
    ctx.restore();
  }
  function camera(i, done, stars, built) { var p = M.photos[i], q = at(p.x + 1.5, p.y + 0.4), z = zone(p.x, p.y); grown(p, z, stars, built); ctx.save(); ctx.translate(q[0], q[1]); stamp(picture('camp' + z + (done ? 1 : 0), [-48, -60, 96, 74], ZONES[z].pale, function () { shadow(0, 0, 30); shape(done ? OCHRE : '#8FA3AB', [-30, 0, -4, -40, 22, 0]); shape(done ? '#C98529' : SLATE, [-4, -40, 30, -8, 22, 0]); shape(NIGHT, [-12, 0, -4, -20, 4, 0]); if (done) { lines('#5A3A26', 4, [[22, 8, 40, 2], [22, 2, 40, 8]]); shape('#A3352A', [24, 4, 31, -18, 38, 4]); shape(OCHRE, [28, 4, 31, -7, 34, 4]); } }), 0, 0); ctx.restore(); }
  function landing(l, n) {
    var z = zone(l.x, l.y), q = at(l.x + 1.9, l.y - 0.6);
    outlined(function () { shadow(q[0], q[1], 9); lines('#5A3A26', 4, [[q[0], q[1], q[0], q[1] - 30]]); shape(OCHRE, [q[0] - 17, q[1] - 48, q[0] + 13, q[1] - 48, q[0] + 22, q[1] - 38, q[0] + 13, q[1] - 28, q[0] - 17, q[1] - 28]); }, ZONES[z].pale);
    if (S.sum(n)) { pale = ZONES[z].pale; heap(l.x, l.y - 0.2, n, 60); pale = CREAM; label(l.x, l.y, S.sum(n)); }
  }

  // ---------- The whole picture ----------

  // view: { x, y (what's in the middle), k (canvas pixels to a unit), w, h }. fx are the floating extras.
  function scene(canvas, w, view, o) {
    ctx = canvas; time = o.time; still = o.still; rescale(view.k);
    var k = view.k, l = view.x - view.w / 2 / k / U, r = view.x + view.w / 2 / k / U, t = view.y - view.h / 2 / k / (U * R), b = view.y + view.h / 2 / k / (U * R), v = { l: l, r: r, t: t, b: b }, items = [];
    function add(y, draw) { items.push({ y: y, draw: draw }); }
    function seen(x, y, m) { return x > l - m && x < r + m && y > t - m && y < b + m * 2; }
    ctx.setTransform(k, 0, 0, k, view.w / 2 - view.x * U * k + (o.shake || 0), view.h / 2 - view.y * U * R * k);
    pale = CREAM; ground(w, v);
    if (b > -16) { pads(o.spot); camp(w, add); }
    near(v, 4, function (d) {
      if (d.dab) return;
      add(d.y, function () { stamp(picture(d.art + d.z + d.k.toFixed(2), BOX[d.art].map(function (n) { return n * (d.art === 'peak' ? 1 : d.k / 0.95 + 0.1); }), ZONES[d.z].pale, function () { ART[d.art](d.k, d.z); }), d.x * U, d.y * U * R); });
    });
    M.photos.forEach(function (p, i) { if (seen(p.x, p.y, 6)) { add(p.y - 2.7, function () { landmark(i); }); var built = 0; for (var k in window.CREW_SIM.CAMPS[p.id]) built += Math.max(0, w.up[k] - window.CREW_SIM.CAMPS[p.id][k]); add(p.y + 0.4, function () { camera(i, w.photos[i], w.found[p.id], built); }); } });
    M.landings.forEach(function (p, i) { if (seen(p.x, p.y, 4)) add(p.y - 0.3, function () { landing(p, w.pile(i + 1).n); }); });
    M.blocks.forEach(function (d, i) { if (w.left[i] > 0 && seen(d.x, d.y, 4)) add(d.y, function () { blockage(d, w.left[i], o.hits && o.hits[i]); }); });
    w.piles.forEach(function (p) { if (!p.land && seen(p.x, p.y, 3)) add(p.y - 0.1, function () { pale = ZONES[zone(p.x, p.y)].pale; heap(p.x, p.y, p.n, 30); pale = CREAM; label(p.x, p.y, S.sum(p.n)); }); });
    var parked = 0; // A big crew waiting in camp is a lot to draw, so only the front row shows.
    w.helpers.forEach(function (h) { if (seen(h.x, h.y, 3) && (h.is !== 'camp' && h.is !== 'yard' || ++parked <= 8)) add(h.y, function () { var n = Math.min(12, Math.ceil(h.cargo.length / 4) * 4), few = []; while (few.length < n) few.push(h.cargo[0]); truck(Object.assign({}, h, { cargo: few }), { paint: SLATE, up: { bed: Math.min(5, w.up.rigs * 0.6) }, crew: 1, moving: h.moving && w.helpers.length < 9 }); }); });
    w.trucks.forEach(function (t, i) {
      if (!seen(t.x, t.y, 4)) return;
      add(t.y, function () { truck(t, { paint: PAINTS[(t.id - 1) % 4][0], up: small(w.up), moving: t.moved || Math.hypot(t.vx, t.vy) > 0.4 }); });
      if (t.tow) add(t.y + 0.01, function () { truck({ x: t.x + Math.cos(t.a) * 2.1, y: t.y + Math.sin(t.a) * 2.1, a: t.a, cargo: [] }, { paint: CREAM, crane: true, moving: 1 }); });
    });
    items.sort(function (a, b) { return a.y - b.y; }).forEach(function (i) { i.draw(); });
    // The beat: a ring closes on the one that stays still, and pressing as they meet is a clean hit.
    if (o.ring) {
      var g = o.ring, c = at(g.x, g.y), B = S.BEAT, mid = (B.from + B.to) / 2, on = g.gap >= B.from && g.gap <= B.to, base = g.r * U, e = function (rad, wide, color) { ctx.lineWidth = wide; ctx.strokeStyle = color; ctx.beginPath(); ctx.ellipse(c[0], c[1], rad, rad * R, 0, 0, 7); ctx.stroke(); };
      e(base, on ? 13 : 9, NIGHT); e(base, on ? 8 : 4.5, on ? OCHRE : CREAM);
      if (g.gap < B.to + 0.12) { var m = base * (1 + Math.max(-0.12, (mid - g.gap) * 1.5)); e(m, 7, NIGHT); e(m, 3.5, on ? OCHRE : CREAM); }
      if (g.n) words(g.n, c[0], c[1] + 8, 30);
    }
    o.fx.forEach(function (f) {
      var n = f.age / f.life, p;
      if (f.type === 'puff') { p = at(f.x, f.y, f.up * n); ctx.globalAlpha = 0.6 * (1 - n); disc(f.color || ZONES[zone(f.x, f.y)].dust, p[0], p[1], f.r * (1 + 1.5 * n)); ctx.globalAlpha = 1; }
      else if (f.type === 'chip') { p = at(f.x + f.dx * n, f.y + f.dy * n, 0.4 + 4 * n * (1 - n)); ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(n * 9); ctx.fillStyle = f.color; ctx.fillRect(-4, -2.5, 8, 5); ctx.restore(); }
      else if (f.type === 'fly') { p = [f.x + (f.u - f.x) * n, f.y + (f.v - f.y) * n]; var h = 0.4 + 5 * n * (1 - n) * 0.7; outlined(function () { piece(new Thing(p[0], p[1], n * 5), f.kind, 0, 0, h, 0.2); }); }
      else if (f.type === 'word') { p = at(f.x, f.y, 1.1 + n * 0.9); ctx.globalAlpha = 1 - n * n; words(f.text, p[0], p[1], f.size || Math.max(22, 19 / k * o.dpr), f.color); ctx.globalAlpha = 1; }
    });
    // Names over the other players' trucks.
    if (o.names) w.trucks.forEach(function (t) { if (t.id !== o.me && t.name) { var p = at(t.x, t.y, 1.5 + Math.ceil(t.cargo.length / 9) * 0.15); words(t.name, p[0], p[1], Math.max(17, 16 / k * o.dpr)); } });
    // An arrow around the truck, toward whatever comes next.
    var me = w.truck(o.me);
    if (o.arrow && me && !me.tow) {
      var dx = o.arrow.x - me.x, dy = o.arrow.y - me.y, d = Math.hypot(dx, dy);
      if (d > 2) { var a = Math.atan2(dy, dx), c = new Thing(me.x + Math.cos(a) * 2.1, me.y + Math.sin(a) * 2.1, a), push = still ? 0 : Math.sin(time * 6) * 0.08; outlined(function () { poly(o.arrow.color || NIGHT, [c.p(0.42 + push, 0, 0.1), c.p(-0.2 + push, 0.36, 0.1), c.p(-0.06 + push, 0, 0.1), c.p(-0.2 + push, -0.36, 0.1)]); }); }
      else { var p = at(o.arrow.x, o.arrow.y, 1.8 + (still ? 0 : Math.sin(time * 6) * 0.12)); outlined(function () { shape(o.arrow.color || NIGHT, [p[0] - 14, p[1] - 18, p[0] + 14, p[1] - 18, p[0], p[1] + 2]); }); }
    }
  }

  // The map: every trail, what's still in the way, and who is where.
  function chart(canvas, w, me) {
    var c = canvas.getContext('2d'), W = canvas.width, HH = canvas.height, xs = M.nodes.map(function (n) { return n.x; }), ys = M.nodes.map(function (n) { return n.y; }), x0 = Math.min.apply(null, xs) - 14, x1 = Math.max.apply(null, xs) + 14, y0 = Math.min.apply(null, ys) - 14, y1 = 24, k = Math.min(W / (x1 - x0), HH / (y1 - y0)), ox = W / 2 - (x0 + x1) / 2 * k, oy = HH / 2 - (y0 + y1) / 2 * k, was = ctx;
    ctx = c; survey(w);
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = ZONES[0].ground; c.fillRect(0, 0, W, HH); c.setTransform(k, 0, 0, k, ox, oy);
    [1, 2].forEach(function (z) { var p = [[-300, -400]]; for (var x = -300; x < 310; x += 4) p.push([x, edge(z, x)]); p.push([310, -400]); poly(ZONES[z].ground, p); });
    c.lineCap = c.lineJoin = 'round';
    runs.forEach(function (r) { if (!r.open) { c.strokeStyle = shade(ZONES[r.z].wild, 0.86); c.lineWidth = 1.5; c.stroke(r.path); } });
    runs.forEach(function (r) { if (r.open) { c.strokeStyle = r.z === 2 ? SLATE : CREAM; c.lineWidth = 3; c.stroke(r.path); } });
    disc(CREAM, 0, 2, 7.5); disc(NIGHT, 0, 2, 6); shape(OCHRE, [0, -2.5, 4.2, 5, -4.2, 5]);
    M.blocks.forEach(function (b, i) { if (!w.left[i]) return; var near = w.reach && w.reach[i]; disc(near ? CREAM : 'rgba(251,246,234,.5)', b.x, b.y, near ? 3.1 : 2.2); disc(near ? RED : '#7E5A48', b.x, b.y, near ? 2.3 : 1.5); });
    w.piles.forEach(function (p) { if (S.sum(p.n)) { disc(CREAM, p.x, p.y, p.land ? 4 : 2.6); disc('#7A4A2B', p.x, p.y, p.land ? 3 : 1.8); } });
    M.photos.forEach(function (p) {
      var n = w.found[p.id] || 0, buy = n && w.toBuy(p.id), done = n === S.LEVELS && !buy;
      disc(NIGHT, p.x, p.y, 6.2); disc(done ? '#8FA3AB' : OCHRE, p.x, p.y, 5.2); shape(NIGHT, [p.x, p.y - 3, p.x + 3.4, p.y + 2.4, p.x - 3.4, p.y + 2.4]);
      // A light for each level played, and an arrow while there's something to buy.
      for (var k = 0; k < S.LEVELS; k++) { disc(NIGHT, p.x + (k - 1) * 4.6, p.y + 9, 2.3); disc(k < n ? OCHRE : CREAM, p.x + (k - 1) * 4.6, p.y + 9, 1.5); }
      if (buy) { disc(NIGHT, p.x + 6, p.y - 5, 3.8); disc(CREAM, p.x + 6, p.y - 5, 3); shape(RED, [p.x + 6, p.y - 7.2, p.x + 8, p.y - 4.6, p.x + 6.8, p.y - 4.6, p.x + 6.8, p.y - 3, p.x + 5.2, p.y - 3, p.x + 5.2, p.y - 4.6, p.x + 4, p.y - 4.6]); }
    });
    M.landings.forEach(function (l, i) { if (!S.sum(w.pile(i + 1).n)) { c.strokeStyle = NIGHT; c.lineWidth = 1; c.beginPath(); c.arc(l.x, l.y, 3.4, 0, 7); c.stroke(); } });
    // Helpers are little trucks pointing where they're headed, with a load showing when they have one.
    w.helpers.forEach(function (h) {
      if (h.is === 'camp' || h.is === 'yard') return; // Parked ones would only pile up on the camp.
      c.save(); c.translate(h.x, h.y); c.rotate(h.a || 0);
      c.fillStyle = CREAM; c.fillRect(-4.3, -2.8, 8.6, 5.6); c.fillStyle = SLATE; c.fillRect(-3.4, -2, 6.8, 4);
      if (h.cargo.length) { c.fillStyle = OCHRE; c.fillRect(-2.8, -1.4, 3.4, 2.8); }
      c.restore();
    });
    w.trucks.forEach(function (t) { disc(NIGHT, t.x, t.y, t.id === me ? 5.4 : 4); disc(CREAM, t.x, t.y, t.id === me ? 4.5 : 3.2); disc(PAINTS[(t.id - 1) % 4][0], t.x, t.y, t.id === me ? 3.3 : 2.3); });
    ctx = was;
  }

  // A truck on its own, for the pictures from other games.
  function portrait(canvas, id) {
    var was = ctx, wp = pale; ctx = canvas.getContext('2d'); ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.translate(canvas.width / 2, canvas.height * 0.68); ctx.scale(2.6, 2.6); pale = CREAM;
    body({ x: 0, y: 0, a: 0.45, cargo: [], z: 0 }, { paint: PAINTS[(id - 1) % 4][0] });
    ctx = was; pale = wp;
  }

  return { scene: scene, chart: chart, photo: photo, portrait: portrait, zone: zone, U: U, R: R, PAINTS: PAINTS, LOOK: LOOK, words: words, use: function (c) { ctx = c; }, kept: function () { return Object.keys(kept).length; } };
})();
