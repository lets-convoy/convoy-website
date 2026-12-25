// Trail Boss: input, screens and the frame loop. The rules are in sim.js, the puzzles in puzzles.js and the pictures in draw.js.
(function () {
  'use strict';
  var SIM = window.TRAIL_SIM, LIST = window.TRAIL_PUZZLES, D = window.TRAIL_DRAW, SOUND = window.TRAIL_SOUND, SHARE = window.TRAIL_SHARE, PAD = window.CONVOY_PAD;
  var $ = function (id) { return document.getElementById(id); };
  var root = $('game'), view = $('view'), ctx = view.getContext('2d'), panel = $('panel');
  var touch = window.matchMedia('(hover: none) and (pointer: coarse)'), still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var TRUCKS = [{ name: 'Jeep', skill: 'Jumps gaps', flag: '#C9602B' }, { name: 'Wagon', skill: 'Pushes boulders', flag: '#8FA3AB' }, { name: 'Pickup', skill: 'Tows', flag: '#E0A23A' }];
  var REGIONS = { pass: 'Ophir Pass', mesa: 'Red Mesa', winter: 'Winter Ridge' }, ANGLES = [-Math.PI / 2, 0, Math.PI / 2, Math.PI];

  var at = 0, puzzle = LIST[0], L = SIM.read(puzzle.rows), s = L.start, state = 'menu';
  var past = [], moves = 0, hints = 0, picked = 0, faces = [0, 0, 0], parked = [0, 0, 0], drive = null, wonFor = 0;
  var aim = -1, shown = -1, finger = null, tipFor = 0, bump = null, endedAt = 0, calm = 0, leaning = -1, undoing = Infinity;
  var puffs = [], last = 0, clock = 0, scale = 1, ox = 0, oy = 0, dpr = 1, box = null, scene = document.createElement('canvas');

  // ---------- What gets saved ----------

  // done is the fewest moves taken for each puzzle, and stars the puzzles solved in the fewest there are, without hints.
  function read(key) { try { var v = JSON.parse(localStorage.getItem('trail-boss-' + key)); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
  function save(key, value) { try { localStorage.setItem('trail-boss-' + key, JSON.stringify(value)); } catch (e) {} }
  var done = read('done'), stars = read('stars');
  function marks() { return LIST.map(function (p) { return stars[p.id] ? 2 : done[p.id] ? 1 : 0; }); }
  function solved() { return LIST.filter(function (p) { return done[p.id]; }).length; }
  // The next puzzle still to do after this one, going round to the start. -1 if there are none.
  function next(from) { for (var i = 1; i <= LIST.length; i++) { var n = (from + i) % LIST.length; if (!done[LIST[n].id]) return n; } return -1; }

  // ---------- Fitting the board to the screen ----------

  function resize() {
    var w = root.clientWidth, h = root.clientHeight, r = $('stage').getBoundingClientRect();
    if (!w || !h) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    view.width = w * dpr; view.height = h * dpr;
    var above = D.HEAD * D.UP, tall = above + L.H * 64 * D.TILT + D.DEEP * D.UP + 8, wide = L.W * 64 + 8;
    scale = Math.max(0.1, Math.min(r.width / wide, r.height / tall, w > 1700 ? 2 : 1.6));
    ox = r.left + r.width / 2 - L.W * 32 * scale; oy = r.top + (r.height - tall * scale) / 2 + above * scale;
    box = { x: (ox - 20 * scale) * dpr, w: (wide + 40) * scale * dpr, y: (oy - above * scale) * dpr, h: tall * scale * dpr };
    scene.width = view.width; scene.height = view.height;
    var c = scene.getContext('2d');
    D.use(c, puzzle.look);
    c.setTransform(dpr, 0, 0, dpr, 0, 0); D.backdrop(w, h, oy + L.H * 64 * D.TILT * scale * 0.3);
    c.setTransform(scale * dpr, 0, 0, scale * dpr, ox * dpr, oy * dpr); D.board(L);
  }

  // ---------- Screens ----------

  // Anonymous counts, to learn where people stop. See the README.
  function stats(what, a, b) { var c = window.CONVOY_STATS; if (c && c[what]) c[what](a, b); }
  function load(n) {
    at = n; puzzle = LIST[n]; L = SIM.read(puzzle.rows); s = L.start;
    past = []; moves = hints = 0; picked = 0; faces = [0, 0, 0]; parked = [0, 0, 0]; drive = bump = null; wonFor = 0; aim = shown = -1; finger = null; puffs = [];
    try { localStorage.setItem('trail-boss-last', puzzle.id); } catch (e) {}
    resize(); tip(); hud();
  }
  function begin(n) {
    stats('end', 'restarted');
    stats('start', { level: n + 1 }, function () { return { hints: hints }; });
    load(n); state = 'playing'; root.classList.remove('menu'); panel.hidden = true; resize(); hud(); view.focus({ preventScroll: true });
  }
  function show(title, note, main) {
    $('title').textContent = title; $('note').textContent = note; $('again').textContent = main;
    $('tiles').hidden = $('share').hidden = $('retry').hidden = $('list').hidden = true;
    $('volume').hidden = state !== 'paused';
    $('keys').hidden = state === 'over';
    panel.hidden = false; panel.scrollTop = 0;
    $('again').focus({ preventScroll: true });
  }
  function menu() {
    stats('end', 'left');
    state = 'menu'; root.classList.add('menu'); SOUND.quiet();
    var n = solved(), best = Object.keys(stars).length, up = done[puzzle.id] && next(at) >= 0 ? next(at) : at;
    load(up);
    show('Trail Boss', n ? n + ' of ' + LIST.length + ' solved, ' + best + ' in the fewest moves.' : 'Three trucks, one camp. Drive them one at a time until all three are parked.', n ? 'Play ' + (up + 1) : 'Start');
    $('tiles').hidden = false; tiles();
  }
  function pause() {
    if (state !== 'playing' || wonFor) return;
    state = 'paused'; SOUND.quiet(); finger = null; aim = -1;
    show('Paused', 'Puzzle ' + (at + 1) + ', ' + puzzle.name + '.', 'Keep playing');
    $('list').hidden = false;
  }
  function resume() { state = 'playing'; panel.hidden = true; last = 0; view.focus({ preventScroll: true }); }

  var run = null, photo = null;
  function finish() {
    stats('end', 'won', { extra: moves - puzzle.fewest });
    var before = solved(), was = done[puzzle.id], best = moves <= puzzle.fewest && !hints;
    state = 'over'; endedAt = performance.now(); calm = 0.6; wonFor = 0; SOUND.quiet();
    if (!was || moves < was) { done[puzzle.id] = moves; save('done', done); }
    if (best) { stars[puzzle.id] = 1; save('stars', stars); }
    var all = before < LIST.length && solved() === LIST.length, left = next(at), count = moves + (moves === 1 ? ' move' : ' moves');
    run = { number: at + 1, name: puzzle.name, moves: moves, fewest: puzzle.fewest, hints: hints, all: all, marks: marks() };
    if (all) show('Everyone made camp', 'All ' + LIST.length + ' puzzles solved, ' + run.marks.filter(function (m) { return m === 2; }).length + ' in the fewest moves. That makes you trail boss.', 'All puzzles');
    else {
      show(best ? 'Perfect run' : 'All in camp', puzzle.name + ' in ' + count + (moves <= puzzle.fewest ? ', the fewest there are' : '. The fewest is ' + puzzle.fewest) + (hints ? ', with ' + hints + (hints > 1 ? ' hints' : ' hint') : '') + '.' + (hints && moves <= puzzle.fewest ? ' Do it without hints for the star.' : ''),
        at + 1 < LIST.length || left >= 0 ? 'Next puzzle' : 'All puzzles');
      $('list').hidden = at + 1 >= LIST.length && left < 0;
    }
    $('retry').hidden = false; $('share').hidden = false;
    $('recap').textContent = SHARE.grid(run);
    // Ready before it is asked for: phones only share straight from a tap.
    var mine = run; photo = null; draw();
    setTimeout(function () { if (state === 'over' && run === mine) photo = SHARE.picture(view, box, run); }, 200);
  }
  function go() {
    SOUND.wake();
    if (state === 'paused') { resume(); return; }
    // Phones get the whole screen. A mouse needs no such thing.
    if (touch.matches && root.requestFullscreen && !document.fullscreenElement) try { root.requestFullscreen().catch(function () {}); } catch (e) {}
    if (state === 'over') {
      if (performance.now() - endedAt < 350) return;
      var left = next(at);
      if (run.all || (at + 1 >= LIST.length && left < 0)) menu(); else begin(at + 1 < LIST.length && (left < 0 || !done[LIST[at + 1].id]) ? at + 1 : left);
      return;
    }
    begin(at);
  }

  var MARK = ['', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" aria-hidden="true"><path d="m4 13 5 5L20 6"/></svg>', '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m12 1 3.300 7.300 7.900.8-5.900 5.300 1.700 7.800-7-4-7 4 1.700-7.800L.8 9.100l7.900-.8Z"/></svg>'];
  function tiles() {
    var box = $('tiles'), m = marks(), group = null, look = '';
    box.textContent = '';
    LIST.forEach(function (p, i) {
      if (p.look !== look) { look = p.look; var h = document.createElement('h2'); h.textContent = REGIONS[look]; box.appendChild(h); group = document.createElement('div'); box.appendChild(group); }
      var b = document.createElement('button');
      b.type = 'button'; b.innerHTML = '<span></span>' + MARK[m[i]]; b.firstChild.textContent = i + 1;
      b.className = ['', 'done', 'star'][m[i]]; b.title = p.name;
      b.setAttribute('aria-label', (i + 1) + ', ' + p.name + ['', ', solved', ', solved in the fewest moves'][m[i]]);
      if (i === at) b.setAttribute('aria-current', 'true');
      b.addEventListener('click', function () { SOUND.wake(); begin(i); });
      group.appendChild(b);
    });
  }

  // ---------- Heads-up display ----------

  function text(id, value) { if ($(id).textContent !== String(value)) $(id).textContent = value; }
  function hud() {
    text('puzzle', (at + 1) + '/' + LIST.length); text('moves', moves); text('fewest', puzzle.fewest);
    $('moves').className = moves > puzzle.fewest ? 'over' : '';
    $('undo').disabled = !past.length || !!wonFor; $('reset').disabled = !moves || !!wonFor; $('hint').disabled = !!wonFor;
    [].forEach.call($('trucks').children, function (b, i) {
      var home = L.camp[s[i]] === 1, stuck = SIM.open(L, s, s[i]);
      b.setAttribute('aria-pressed', i === picked && !home);
      b.children[0].hidden = i !== following(1);
      b.className = home ? 'parked' : stuck ? 'stuck' : '';
      b.lastChild.textContent = home ? 'In camp' : stuck ? 'Stuck in mud' : TRUCKS[i].skill;
    });
  }
  function tip(message) {
    text('name', message ? '' : puzzle.name);
    text('tip', message || puzzle.tip || 'Get all three trucks to camp.');
    tipFor = message ? 3.2 : 0;
  }
  function choose(i) {
    if (state !== 'playing' || wonFor) return;
    if (L.camp[s[i]]) { SOUND.no(); tip('The ' + TRUCKS[i].name.toLowerCase() + ' is parked for the night.'); return; }
    if (i !== picked) SOUND.pick();
    picked = i; aim = shown = -1; hud();
  }
  // The next truck that isn't parked.
  function following(step) { for (var i = 1; i < 3; i++) { var n = (picked + i * step) % 3; if (!L.camp[s[n]]) return n; } return -1; }
  function cycle(step) { var n = following(step || 1); if (n >= 0) choose(n); }

  // ---------- Playing ----------

  function why(t) {
    var it = 'The ' + TRUCKS[t.truck].name.toLowerCase();
    if (t.stop === 'stuck') return t.truck === SIM.PICKUP ? 'The pickup is stuck in the mud, and nobody can tow it. Undo.' : it + ' is stuck in the mud. The pickup can tow it out from right in front.';
    if (t.stop === 'gap') return t.truck === SIM.JEEP ? 'The jeep has nowhere to land.' : it + ' can’t cross a gap. Fill it with a boulder.';
    if (t.stop === 'boulder') return t.truck === SIM.WAGON ? 'That boulder won’t move any further.' : it + ' can’t push boulders. The wagon can.';
    if (t.stop === 'truck') return 'The ' + TRUCKS[t.against].name.toLowerCase() + ' is in the way.';
    return it + ' can’t go that way.';
  }
  function go4(d) { // Drive the picked truck one way.
    if (state !== 'playing' || wonFor) return;
    settle();
    if (L.camp[s[picked]]) { cycle(); return; }
    var t = SIM.trace(), o = SIM.move(L, s, picked, d, t);
    aim = -1; shown = -1;
    if (!o) { SOUND.no(); bump = { i: picked, d: d, t: 0 }; tip(why(t)); return; }
    past.push({ s: s, moves: moves, faces: faces.slice(), picked: picked, parked: parked.slice() });
    drive = { trace: t, before: s, time: 0, length: (0.16 + t.steps * 0.085) * (still.matches ? 0.6 : 1), from: faces.slice(), heard: {} };
    faces[picked] = ANGLES[d]; if (t.towed >= 0) { faces[t.towed] = ANGLES[d]; SOUND.tow(); }
    s = o; moves++; $('undo').className = '';
    if (tipFor) tip();
    hud();
  }
  // The end of a drive, whether it played out or the player was quicker.
  function settle() {
    if (!drive) return;
    var t = drive.trace; drive = null;
    if (t.stop === 'camp') {
      parked[t.truck] = clock; SOUND.park(t.truck);
      if (SIM.won(L, s)) { wonFor = 1.5; SOUND.won(); hud(); return; }
      if (picked === t.truck) for (var i = 1; i < 3; i++) if (!L.camp[s[(t.truck + i) % 3]]) { picked = (t.truck + i) % 3; break; }
      hud();
    } else if (t.stop === 'mud') { SOUND.mud(); if (t.truck === SIM.PICKUP) tip('Nobody can tow the pickup out. Undo.'); else if (at < 21) tip('Stuck in the mud. The pickup can tow it out.'); }
    else SOUND.stop(t.stop);
  }
  function undo() {
    if (state !== 'playing' || wonFor || !past.length) return;
    var p = past.pop();
    drive = null; s = p.s; moves = p.moves; faces = p.faces; picked = p.picked; parked = p.parked; aim = shown = -1; $('undo').className = '';
    SOUND.undo(); tip(); hud();
  }
  // Restarting can be undone too.
  function reset() {
    if (state !== 'playing' || wonFor || !moves) return;
    past.push({ s: s, moves: moves, faces: faces.slice(), picked: picked, parked: parked.slice() });
    drive = null; s = L.start; moves = 0; faces = [0, 0, 0]; parked = [0, 0, 0]; picked = 0; aim = shown = -1; $('undo').className = '';
    SOUND.undo(); tip(); hud();
  }
  function hint() {
    if (state !== 'playing' || wonFor) return;
    settle(); if (wonFor) return;
    if (shown >= 0) return; // Already pointing at it.
    var r = SIM.solve(L, s, 60000);
    if (!r.moves) { SOUND.no(); tip('There’s no way to camp from here. Undo a move or two.'); tipFor = 6; $('undo').className = 'flash'; return; }
    hints++; picked = r.moves[0][0]; shown = r.moves[0][1]; SOUND.pick();
    tip(TRUCKS[picked].name + ' ' + ['up', 'right', 'down', 'left'][shown] + '. ' + r.moves.length + (r.moves.length > 1 ? ' moves' : ' move') + ' to go from here.'); tipFor = 6;
    hud();
  }

  function puff(u, v, size, color) {
    var p = D.project(u, v);
    if (puffs.length < 120) puffs.push({ x: p[0] + (Math.random() - 0.5) * 10, y: p[1], r: (2.5 + Math.random() * 3) * size, up: 8 + Math.random() * 14, age: 0, color: color });
  }
  function center(c) { return [c % L.W + 0.5, (c / L.W | 0) + 0.5]; }

  // Where everything is partway through a drive, p cells along.
  function scenePart() {
    var out = { trucks: [], boulders: [], state: s, chain: false }, t = drive && drive.trace, i, p = 0, D2 = t && SIM.DIRS[t.dir];
    if (t) {
      var k = Math.min(1, drive.time / drive.length); p = t.steps * (k < 0.5 ? 2 * k * k * 0.9 + k * 0.1 : 1 - Math.pow(1 - k, 1.6) * 1.516); p = Math.max(0, Math.min(t.steps, p));
      if (k >= 1) p = t.steps;
      drive.p = p;
    }
    var old = t ? drive.before : s, open = old[3];
    for (i = 4; i < old.length; i++) {
      if (old[i] === SIM.GONE) continue;
      var c = old[i], pos = center(c), spin = 0, sink = 0, gone = false;
      if (t) t.push.forEach(function (h) {
        if (h.from !== c || p <= h.step) return;
        var f = Math.min(1, p - h.step), a = center(h.from), b = center(h.to);
        pos = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; spin += f * 1.4 * (D2[0] || D2[1]);
        if (h.fell) { sink = Math.max(0, (f - 0.55) / 0.45); if (f >= 1) { gone = true; open &= ~(1 << L.hole[h.to]); } }
        c = h.to;
      });
      if (!gone) out.boulders.push({ u: pos[0], v: pos[1], spin: spin, sink: sink });
    }
    out.state = [old[0], old[1], old[2], open];
    for (i = 0; i < 3; i++) {
      var q = center(s[i]), o = { i: i, u: q[0], v: q[1], a: faces[i], h: 0, pitch: 0, moving: false, sunk: SIM.open(L, s, s[i]) ? 1 : 0, home: L.camp[s[i]] === 1 };
      if (t && (i === t.truck || i === t.towed)) {
        var from = center(drive.before[i]);
        o.u = from[0] + D2[0] * p; o.v = from[1] + D2[1] * p; o.moving = true; o.home = false;
        var turn = Math.min(1, drive.time / 0.11), d = faces[i] - drive.from[i]; d = Math.atan2(Math.sin(d), Math.cos(d));
        o.a = drive.from[i] + d * turn;
        if (i === t.truck) t.jumps.forEach(function (n) { if (p > n && p < n + 2) { var f = (p - n) / 2; o.h = Math.sin(f * Math.PI) * 0.75; o.pitch = Math.cos(f * Math.PI) * 0.35; } });
        o.sunk = i === t.truck ? (t.stop === 'mud' ? Math.max(0, p - t.steps + 0.35) / 0.35 : 0) : (t.pulled ? Math.max(0, 1 - p * 2) : 0);
      }
      if (bump && bump.i === i) { var b = Math.sin(Math.min(1, bump.t / 0.2) * Math.PI) * 0.09; o.u += SIM.DIRS[bump.d][0] * b; o.v += SIM.DIRS[bump.d][1] * b; }
      if (wonFor && !still.matches) o.h = Math.max(0, Math.sin((1.5 - wonFor) * 9 - i * 0.9)) * 0.16;
      out.trucks.push(o);
    }
    if (t && t.towed >= 0) out.chain = true;
    return out;
  }

  function update(dt) {
    if (drive) {
      var t = drive.trace, was = drive.p || 0; drive.time += dt; scenePart(); var p = drive.p, h = drive.heard;
      t.push.forEach(function (o, i) { if (p > o.step && !h['p' + i]) { h['p' + i] = 1; SOUND.push(); } if (o.fell && p >= o.step + 0.95 && !h['f' + i]) { h['f' + i] = 1; SOUND.fill(); var c = center(o.to); for (var n = 0; n < 9; n++) puff(c[0] + Math.random() - 0.5, c[1] + 0.2, 1.4); } });
      t.jumps.forEach(function (n) { if (p > n && !h['j' + n]) { h['j' + n] = 1; SOUND.jump(); } if (p >= n + 1.95 && !h['l' + n]) { h['l' + n] = 1; SOUND.land(); } });
      if (Math.random() < dt * 40 && p > was) { var c = center(drive.before[t.truck]), v = SIM.DIRS[t.dir]; puff(c[0] + v[0] * (p - 0.4), c[1] + v[1] * (p - 0.4) + 0.2, 0.9); }
      if (drive.time >= drive.length) settle();
    }
    SOUND.frame(!!drive, puzzle.look === 'winter', drive && drive.trace.towed >= 0);
    if (bump && (bump.t += dt) > 0.2) bump = null;
    if (tipFor > 0 && (tipFor -= dt) <= 0) tip();
    if (wonFor > 0 && (wonFor -= dt) <= 0) finish();
  }

  // ---------- Drawing ----------

  function draw() {
    var look = D.use(ctx, puzzle.look), part = scenePart(), items = [], c, i, n = L.W * L.H;
    D.clock(still.matches ? 0 : clock);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(scene, 0, 0);
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, ox * dpr, oy * dpr);
    L.holes.forEach(function (c) { D.hole(L, part.state, c, !SIM.open(L, part.state, c)); });
    L.spots.forEach(function (c) { if (!part.trucks.some(function (t) { return t.home && s[t.i] === c; })) D.spot(c % L.W, c / L.W | 0); });

    var playing = state === 'playing' && !drive && !wonFor && !L.camp[s[picked]], me = center(s[picked]), t, o, d;
    if (playing) {
      D.ring(me[0], me[1]);
      if (aim >= 0) { t = SIM.trace(); o = SIM.move(L, s, picked, aim, t); if (o) { var to = center(o[picked]); D.way(me[0], me[1], to[0], to[1]); items.push({ d: to[1] - 0.02, draw: function () { ctx.globalAlpha = 0.5; D.truck(picked, to[0], to[1], ANGLES[aim], {}); ctx.globalAlpha = 1; } }); } }
    }
    for (c = 0; c < n; c++) if (L.rock[c]) (function (c) { items.push({ d: (c / L.W | 0) + 0.5, draw: function () { D.rock(c % L.W, c / L.W | 0, c); } }); })(c);
    part.boulders.forEach(function (b) { items.push({ d: b.v - b.sink, draw: function () { D.boulder(b.u, b.v, b.spin, b.sink); } }); });
    part.trucks.forEach(function (t) {
      items.push({ d: t.v + 0.01, draw: function () { D.truck(t.i, t.u, t.v, t.a, { h: t.h, moving: t.moving, sunk: t.sunk, pitch: t.pitch }); } });
      if (t.home) items.push({ d: t.v - 0.4, draw: function () { D.flag(t.u - 0.5, t.v - 0.5, TRUCKS[t.i].flag, clock - parked[t.i]); } });
    });
    if (part.chain) {
      var a = part.trucks[2], b = part.trucks[drive.trace.towed], q = SIM.DIRS[drive.trace.dir];
      items.push({ d: Math.max(a.v, b.v) - (q[1] ? 0.02 : -0.02), draw: function () { D.chain([a.u - q[0] * 0.42, a.v - q[1] * 0.42], [b.u + q[0] * 0.38, b.v + q[1] * 0.38]); } });
    }
    items.sort(function (a, b) { return a.d - b.d; }).forEach(function (i) { i.draw(); });

    puffs.forEach(function (p) { ctx.globalAlpha = 0.6 * (1 - p.age); D.disc(p.color || look.dust, p.x, p.y - p.up * p.age, p.r * (1 + 1.6 * p.age)); });
    ctx.globalAlpha = 1;
    if (playing) for (d = 0; d < 4; d++) if ((shown < 0 || shown === d) && SIM.move(L, s, picked, d)) D.arrow(me[0] + SIM.DIRS[d][0] * 0.72, me[1] + SIM.DIRS[d][1] * (d ? 0.72 : 0.95), d, shown === d);
  }

  function tick(now) {
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now; clock += dt;
    if (PAD) readPad(dt);
    if (state === 'playing') update(dt);
    puffs = puffs.filter(function (p) { return (p.age += dt * 1.6) < 1; });
    draw();
    requestAnimationFrame(tick);
  }

  // ---------- Input ----------

  function spot(x, y) { return [(x - ox) / scale / 64, (y - oy) / scale / 64 / D.TILT]; }
  // Trucks stand a little taller than their cell.
  function truckUnder(p) { for (var i = 0; i < 3; i++) { var c = center(s[i]); if (Math.abs(p[0] - c[0]) < 0.5 && p[1] > c[1] - 0.72 && p[1] < c[1] + 0.5) return i; } return -1; }
  // Which way a spot lies from the picked truck, if it's in line with it.
  function toward(p) {
    var c = center(s[picked]), dx = p[0] - c[0], dy = p[1] - c[1];
    if (p[0] < -0.6 || p[1] < -0.6 || p[0] > L.W + 0.6 || p[1] > L.H + 0.6) return -1;
    if (Math.abs(dy) <= 0.5 && Math.abs(dx) > 0.5) return dx > 0 ? 1 : 3;
    if (Math.abs(dx) <= 0.5 && Math.abs(dy) > 0.5) return dy > 0 ? 2 : 0;
    return -1;
  }
  function swipe(e) { var dx = e.clientX - finger.x, dy = e.clientY - finger.y; return Math.max(Math.abs(dx), Math.abs(dy)) < 22 ? -1 : Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0); }

  view.addEventListener('pointerdown', function (e) {
    if (state !== 'playing' || wonFor || finger || (e.pointerType === 'mouse' && e.button)) return;
    SOUND.wake(); settle(); if (wonFor) return;
    var p = spot(e.clientX, e.clientY), i = truckUnder(p);
    finger = { id: e.pointerId, x: e.clientX, y: e.clientY, truck: i, moved: false };
    if (i >= 0 && i !== picked && !L.camp[s[i]]) choose(i);
    try { view.setPointerCapture(e.pointerId); } catch (err) {}
  });
  view.addEventListener('pointermove', function (e) {
    if (state !== 'playing' || wonFor) return;
    if (finger) { if (finger.id !== e.pointerId) return; aim = swipe(e); if (aim >= 0) finger.moved = true; }
    else if (e.pointerType === 'mouse') { var p = spot(e.clientX, e.clientY), i = truckUnder(p); aim = i >= 0 && !L.camp[s[i]] ? -1 : toward(p); view.style.cursor = i >= 0 && !L.camp[s[i]] || aim >= 0 ? 'pointer' : ''; }
  });
  view.addEventListener('pointerup', function (e) {
    if (!finger || finger.id !== e.pointerId) return;
    var d = swipe(e), f = finger; finger = null; aim = -1;
    if (state !== 'playing' || wonFor) return;
    if (d >= 0) { if (f.truck >= 0 && L.camp[s[f.truck]] && f.truck !== picked) { choose(f.truck); return; } go4(d); return; }
    if (f.moved) return; // Dragged out and back again: changed their mind.
    if (f.truck >= 0) { if (L.camp[s[f.truck]]) choose(f.truck); return; }
    d = toward(spot(e.clientX, e.clientY));
    if (d >= 0) go4(d);
  });
  view.addEventListener('pointercancel', function () { finger = null; aim = -1; });
  view.addEventListener('pointerleave', function (e) { if (!finger && e.pointerType === 'mouse') aim = -1; });
  root.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  var WAYS = { KeyW: 0, ArrowUp: 0, KeyD: 1, ArrowRight: 1, KeyS: 2, ArrowDown: 2, KeyA: 3, ArrowLeft: 3 };
  window.addEventListener('keydown', function (e) {
    var onButton = /^(BUTTON|A)$/.test(e.target.tagName);
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ' && state === 'playing') { e.preventDefault(); undo(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape') { pause(); return; } // Never leaves the game.
    if (e.code === 'KeyM' && !e.repeat) { toggleSound(); return; }
    if (e.code === 'KeyP' && !e.repeat) { if (state === 'playing') pause(); else if (state === 'paused') resume(); return; }
    if (state !== 'playing') {
      if (e.code === 'Space' && !onButton) { e.preventDefault(); if (!e.repeat) go(); }
      else if (e.code === 'KeyR' && state === 'over' && !e.repeat) begin(at);
      return;
    }
    if (WAYS[e.code] !== undefined) { e.preventDefault(); if (onButton) view.focus({ preventScroll: true }); if (!e.repeat) { SOUND.wake(); go4(WAYS[e.code]); } return; }
    if ((e.code === 'KeyZ' || e.code === 'Backspace')) { e.preventDefault(); undo(); return; } // Hold it to go back several.
    if (e.code === 'Space' && !onButton) { e.preventDefault(); if (!e.repeat) { SOUND.wake(); settle(); cycle(); } return; }
    if (e.repeat) return;
    if (/^(Digit|Numpad)[1-3]$/.test(e.code)) { SOUND.wake(); settle(); choose(e.code.slice(-1) - 1); }
    else if (e.code === 'KeyR') reset();
    else if (e.code === 'KeyH') hint();
  });

  // Controllers, read by the shared pad.js. It moves the choice on panels, and this drives.
  var ARROWS = { 12: 0, 13: 2, 14: 3, 15: 1 };
  function padPress(i) {
    SOUND.wake();
    // Presses left over from the puzzle don't skip the end screen. They have to stop for a moment first.
    if (state === 'over' && calm > 0) { calm = 0.5; return true; }
    if (i === 8) toggleSound();
    else if (i === 9) { if (state === 'playing') pause(); else if (state !== 'over') go(); }
    else if (state === 'playing') {
      if (ARROWS[i] !== undefined) go4(ARROWS[i]);
      else if (i === 0 || i === 5) { settle(); cycle(1); }
      else if (i === 4) { settle(); cycle(2); }
      else if (i === 1) { undo(); undoing = 0.45; }
      else if (i === 2) reset();
      else if (i === 3) hint();
    }
    else if (i === 1) { if (state === 'paused') resume(); else if (state === 'over') menu(); else panel.querySelector('a').click(); }
    else if (i === 2 && state === 'over') begin(at);
    else return false;
    return true;
  }
  // Every drive counts as a move, so one push is one drive. The stick has to come back to the middle, or point clearly another
  // way, before it drives again. It's followed on panels too, so a stick still held when one closes does nothing.
  function readPad(dt) {
    if (calm > 0) calm -= dt;
    if (state !== 'playing' || !PAD.down(1)) undoing = Infinity;
    else if ((undoing -= dt) <= 0) { undoing = 0.15; undo(); }
    var x = PAD.stick.x, y = PAD.stick.y, h = Math.abs(x), v = Math.abs(y), n = Math.hypot(x, y), d = h > v ? (x > 0 ? 1 : 3) : (y > 0 ? 2 : 0);
    if (n < 0.25 || Object.keys(ARROWS).some(PAD.down)) { leaning = -1; return; }
    if (d === leaning || n < 0.6 || Math.max(h, v) < Math.min(h, v) * (leaning < 0 ? 1.25 : 2.2)) return;
    leaning = d;
    if (state === 'playing') { SOUND.wake(); go4(d); }
  }
  if (PAD) PAD.start({
    choices: function () { return state === 'playing' ? null : [].filter.call(panel.querySelectorAll('button, a'), function (b) { return b.offsetWidth; }); },
    first: function () { return $('again'); },
    press: padPress,
    change: function () { aim = -1; resize(); },
    lost: pause
  });
  // Show the title again at the top of a long panel, and the controls at the bottom.
  panel.addEventListener('focusin', function (e) {
    if (!PAD || !PAD.using()) return;
    if (e.target.closest('.actions')) panel.scrollTop = 0;
    else if (e.target.closest('#tiles div:last-child') && e.target.offsetTop === e.target.parentNode.lastChild.offsetTop) panel.scrollTop = panel.scrollHeight;
  });

  TRUCKS.forEach(function (t, i) {
    var b = document.createElement('button'), c = document.createElement('canvas');
    b.type = 'button'; c.width = 294; c.height = 170;
    b.innerHTML = '<kbd class="pad" data-pad="0"></kbd><kbd class="keys">' + (i + 1) + '</kbd><b></b><span></span>'; b.insertBefore(c, b.children[2]);
    b.children[3].textContent = t.name;
    D.icon(c, i);
    b.addEventListener('click', function () { settle(); choose(i); });
    $('trucks').appendChild(b);
  });

  function toggleSound() { SOUND.mute(!SOUND.muted()); $('mute').setAttribute('aria-pressed', SOUND.muted()); }
  if (window.CONVOY_MUSIC) CONVOY_MUSIC.start({
    game: 'trail-boss', muted: SOUND.muted, mute: toggleSound, pause: pause,
    level: function () { return state === 'playing' ? 1 : state === 'over' ? 0.5 : 0; }
  });
  $('mute').setAttribute('aria-pressed', SOUND.muted());
  $('mute').addEventListener('click', toggleSound);
  $('pause').addEventListener('click', pause);
  $('undo').addEventListener('click', undo);
  $('reset').addEventListener('click', reset);
  $('hint').addEventListener('click', hint);
  $('again').addEventListener('click', go);
  $('retry').addEventListener('click', function () { begin(at); });
  $('list').addEventListener('click', menu);
  // A clicked button gives the keyboard back to the board.
  root.addEventListener('pointerup', function () { setTimeout(function () { if (state === 'playing' && document.activeElement !== view) view.focus({ preventScroll: true }); }, 0); });

  function shareWith(id, task) {
    var b = $(id), label = b.textContent;
    b.addEventListener('click', function () {
      function say(words) { if (!words) return; b.textContent = words; clearTimeout(b.timer); b.timer = setTimeout(function () { b.textContent = label; }, 2000); }
      task().then(say, function () { say(PAD && PAD.using() ? (touch.matches ? 'Needs a tap' : 'Needs a click') : 'Didn’t work'); });
    });
  }
  if (touch.matches) $('share-picture').textContent = 'Share picture';
  shareWith('share-text', function () { return SHARE.shareText(run, touch.matches); });
  shareWith('share-picture', function () { return (photo || (photo = SHARE.picture(view, box, run))).then(function (blob) { return SHARE.sharePicture(blob, run, touch.matches); }); });

  // There's no timer, so nothing needs pausing when the player looks away. Only the sound stops.
  document.addEventListener('visibilitychange', function () { if (document.hidden) SOUND.quiet(); });
  window.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe($('stage'));
  if (document.fonts) document.fonts.load('700 20px Rokkitt').then(resize, function () {});

  var saved = '';
  try { saved = localStorage.getItem('trail-boss-last') || ''; } catch (e) {}
  LIST.forEach(function (p, i) { if (p.id === saved) { at = i; puzzle = p; } });
  menu();
  requestAnimationFrame(tick);
  // For testing.
  window.TRAIL_GAME = { get: function () { return { at: at, state: state, s: s, L: L, moves: moves, hints: hints, picked: picked, driving: !!drive, won: wonFor > 0 }; }, load: begin, point: function (c) { var p = D.project(c % L.W + 0.5, (c / L.W | 0) + 0.5); return [ox + p[0] * scale, oy + p[1] * scale]; } };
})();
