// Hold the Pass: input, screens and the frame loop. The rules are in sim.js and the pictures in draw.js.
(function () {
  'use strict';
  // The game works without the high scores.
  var MUSIC = window.CONVOY_MUSIC || ['pad', 'choices', 'move'].reduce(function (o, name) { o[name] = function () {}; return o; }, {});
  var SCORES = window.CONVOY_SCORES || ['start', 'finish', 'drop', 'pad', 'choices'].reduce(function (o, name) { o[name] = function () {}; return o; }, {});
  var SIM = window.PASS_SIM, D = window.PASS_DRAW, SOUND = window.PASS_SOUND, SHARE = window.PASS_SHARE, N = SIM.N;
  var $ = function (id) { return document.getElementById(id); };
  var root = $('game'), view = $('view'), ctx = view.getContext('2d'), panel = $('panel');
  var touch = window.matchMedia('(hover: none) and (pointer: coarse)'), still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var s = null, map = SIM.MAPS[0], state = 'menu', frame = 0, last = 0, owed = 0, clock = 0, endedAt = 0, fast = false;
  var tool = '', picked = -1, hover = -1, keys = false, finger = null;
  var puffs = [], pops = [], shake = 0, bannerFor = 0, tipFor = 0, preview = { key: '' };
  var scale = 1, ox = 0, oy = 0, dpr = 1, box = null, room = null, scene = document.createElement('canvas');

  function read(key) { try { return +localStorage.getItem('hold-the-pass-' + key) || 0; } catch (e) { return 0; } }
  function save(key, value) { try { localStorage.setItem('hold-the-pass-' + key, value); } catch (e) {} }
  function cellXY(c) { return [c % N, (c / N) | 0]; }
  function middle(c, h) { return D.onGround(c % N + 0.5, ((c / N) | 0) + 0.5, h); }

  // ---------- Fitting the mountain to the screen ----------

  function fit(area) {
    // A tall space tips the view so the mountain fills it.
    var wide = N * 64 + 40, k = Math.min(area.w / wide, 1.7), room = area.h / k;
    var ratio = Math.max(0.5, Math.min(0.72, (room - 175) / (N * 64 + 90 * D.TOP)));
    D.tilt(ratio);
    var rise = 38 + (ratio - 0.5) * 90, above = D.TOP * rise + 34, below = N * 64 * ratio + 34, tall = above + below;
    k = Math.min(k, area.h / tall);
    return { k: k, x: area.x + area.w / 2, y: area.y + (area.h - tall * k) / 2 + above * k, tall: tall * k };
  }
  function scenery(canvas, w, h, f, starts, ratio) {
    canvas.width = w * ratio; canvas.height = h * ratio;
    var c = canvas.getContext('2d');
    D.use(c, map.id);
    c.setTransform(ratio, 0, 0, ratio, 0, 0); D.backdrop(w, h);
    c.setTransform(f.k * ratio, 0, 0, f.k * ratio, f.x * ratio, f.y * ratio); D.mountain(starts);
  }
  function resize() {
    var w = root.clientWidth, h = root.clientHeight, r = $('stage').getBoundingClientRect();
    if (!w || !h) return;
    room = r;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    view.width = w * dpr; view.height = h * dpr;
    var f = fit({ x: r.left, y: r.top, w: r.width, h: r.height });
    scale = f.k; ox = f.x; oy = f.y;
    box = { x: (ox - 300 * scale) * dpr, w: 600 * scale * dpr, y: r.top * dpr, h: r.height * dpr };
    scenery(scene, w, h, f, map.starts, dpr);
    D.use(ctx, map.id);
  }

  // ---------- Screens ----------

  // Anonymous counts, to learn where people stop. See the README.
  function stats(what, a, b) { var c = window.CONVOY_STATS; if (c && c[what]) c[what](a, b); }
  function begin(chosen) {
    map = chosen; s = new SIM.Sim(map); state = 'playing'; root.classList.remove('menu');
    stats('start', { level: 1, map: map.id });
    SCORES.start({ board: 'hold-the-pass-' + map.id, read: function () { return s.score; } });
    puffs = []; pops = []; picked = -1; hover = -1; tool = 'peak'; shake = 0; owed = 0; keys = false; finger = null;
    panel.hidden = true;
    resize(); hud(); tip();
    say(map.name, 'Pick a piece, then choose a spot.', 5);
    view.focus({ preventScroll: true });
  }
  function show(title, note, main) {
    $('title').textContent = title; $('note').textContent = note; $('again').textContent = main;
    $('maps').hidden = $('share').hidden = $('more').hidden = $('restart').hidden = true;
    $('volume').hidden = state !== 'paused';
    $('keys').hidden = state === 'over';
    $('banner').hidden = true; bannerFor = 0;
    panel.hidden = false; panel.scrollTop = 0;
    $('again').focus({ preventScroll: true });
  }
  function menu() {
    stats('end', 'left');
    SCORES.drop();
    state = 'menu'; root.classList.add('menu'); tool = ''; picked = hover = -1; s = new SIM.Sim(map);
    resize(); hud(); tip();
    show('Hold the Pass', 'You are the mountain. Trucks want your summit. Stop them before they plant ten flags on it.', 'Start');
    $('maps').hidden = false; tiles();
  }
  function pause() {
    if (state !== 'playing') return;
    state = 'paused'; SOUND.quiet(); finger = null;
    show('Paused', map.name + ', score ' + s.score.toLocaleString(), 'Keep playing');
    $('restart').hidden = false;
  }
  function resume() { state = 'playing'; panel.hidden = true; last = 0; view.focus({ preventScroll: true }); }

  var run = null, photo = null;
  function finish(how) {
    stats('end', how);
    SCORES.finish(s.score, { more: how === 'won' });
    state = 'over'; endedAt = performance.now(); SOUND.quiet();
    var best = read('best-' + map.id), record = s.score > best, won = how === 'won';
    if (record) save('best-' + map.id, s.score);
    picked = hover = -1; tool = ''; hud(); tip();
    if (won) SOUND.won();
    show(won ? 'Snowed in!' : 'They took the summit',
      won ? map.name + ' is closed for winter. You stopped ' + s.stopped + ' trucks and scored ' + s.score.toLocaleString() + '.'
        : map.name + ' held out until convoy ' + s.wave + '. You stopped ' + s.stopped + ' trucks and scored ' + s.score.toLocaleString() + '.' + (record ? '' : ' The high score is ' + best.toLocaleString() + '.'), 'Play again');
    if (record) $('note').textContent += ' That’s a new high score!';
    $('more').hidden = !won; $('restart').hidden = false; $('share').hidden = false;
    var mine = run = { score: s.score, wave: s.wave, map: map.name, won: won, record: record, stopped: s.stopped, marks: s.marks.slice() };
    $('recap').textContent = SHARE.text(run).split('\n').slice(2, -1).join('\n');
    photo = null;
    // Ready before it is asked for: phones only share straight from a tap.
    setTimeout(function () { if (state === 'over' && run === mine) photo = SHARE.picture(view, box, run); }, 400);
  }
  function go() {
    SOUND.wake();
    if (state === 'paused') { resume(); return; }
    if (state === 'over' && performance.now() - endedAt < 500) return;
    // Phones get the whole screen. A mouse needs no such thing.
    if (touch.matches && root.requestFullscreen && !document.fullscreenElement) try { root.requestFullscreen().catch(function () {}); } catch (e) {}
    begin(map);
  }
  function say(title, text, time) {
    $('banner').firstChild.textContent = title; $('banner').lastChild.textContent = text;
    $('banner').hidden = false; bannerFor = time || 3.5;
  }

  function tiles() {
    [].forEach.call($('maps').children, function (b, i) {
      var m = SIM.MAPS[i], best = read('best-' + m.id);
      b.setAttribute('aria-pressed', m === map);
      b.querySelector('small').textContent = best ? 'Best ' + best.toLocaleString() : m.note;
    });
  }

  // ---------- Heads-up display ----------

  function text(id, value) { if ($(id).textContent !== String(value)) $(id).textContent = value; }
  function hud() {
    text('power', s.power); text('flags', s.flags + '/' + SIM.FLAGS); text('score', s.score.toLocaleString());
    text('wave', s.wave > SIM.WAVES ? s.wave : s.wave + '/' + SIM.WAVES);
    $('flags').className = s.flags >= SIM.FLAGS - 3 ? 'near' : '';
    [].forEach.call($('tools').children, function (b) {
      b.setAttribute('aria-pressed', b.dataset.kind === tool);
      b.classList.toggle('poor', SIM.PIECES[b.dataset.kind].cost > s.power);
    });
    root.classList.toggle('picked', picked >= 0);
    $('charge').style.width = s.rumble * 100 + '%';
    var ready = s.rumble >= 1;
    $('rumble').classList.toggle('ready', ready); $('rumble').disabled = !ready || !s.running;
    $('send').disabled = s.running || state !== 'playing';
    text('send', s.running ? 'On the trail' : 'Next convoy');
    if (picked >= 0) {
      var o = s.board[picked];
      if (!o) { picked = -1; tip(); return; }
      var cost = s.upgradeCost(o);
      $('upgrade').disabled = cost > s.power;
      text('upgrade', 'Upgrade ' + cost); text('remove', 'Remove +' + s.refund(o));
    }
  }
  function tip(message) {
    var o = picked >= 0 && s.board[picked], words = message || '';
    $('upgrade').hidden = !o || o.fixed || !s.upgradeCost(o);
    $('remove').hidden = !o || o.fixed;
    if (!words && o) {
      if (o.kind === 'stone') words = 'Old stone. It was here before you.';
      else words = SIM.PIECES[o.kind].name + (SIM.PIECES[o.kind].top > 1 ? ', level ' + o.level + (o.level === SIM.PIECES[o.kind].top ? ', the top level' : '') : '') + (o.fixed ? '. It was here before you.' : '');
    }
    if (!words) words = tool ? SIM.PIECES[tool].tip : pad ? 'Pick something to place with ' + PADS[pad][4] + ' and ' + PADS[pad][5] + '.' : 'Pick something to place, or tap a piece to upgrade it.';
    text('tip', words);
    tipFor = message ? 1.8 : 0;
  }
  function choose(kind) { if (state !== 'playing') return; tool = tool === kind ? '' : kind; picked = -1; hud(); tip(); }

  // ---------- Playing ----------

  // Place the chosen piece, or look at the one that's there.
  function act(c) {
    if (c < 0 || state !== 'playing') return;
    if (!s.wave) { $('banner').hidden = true; bannerFor = 0; } // They've got the idea.
    if (s.board[c]) { picked = picked === c ? -1 : c; tip(); hud(); return; }
    if (picked >= 0 && !tool) { picked = -1; tip(); hud(); return; }
    picked = -1;
    if (!tool) { tip(); return; }
    var no = s.place(tool, c);
    if (no) { SOUND.no(); tip(no); hud(); return; }
    SOUND.place(tool); preview.key = '';
    var p = cellXY(c); for (var i = 0; i < 8; i++) puff(p[0] + Math.random(), p[1] + Math.random(), 1);
    if (touch.matches && navigator.vibrate) navigator.vibrate(12);
    tip(); hud();
  }
  function upgrade() {
    if (picked < 0 || state !== 'playing') return;
    if (!s.upgrade(picked)) { SOUND.no(); return; }
    var p = middle(picked, 1); pops.push({ x: p[0], y: p[1], age: 0, text: 'Stronger!' });
    SOUND.upgrade(); tip(); hud();
  }
  function remove() { if (picked >= 0 && state === 'playing' && s.remove(picked)) { SOUND.remove(); picked = -1; preview.key = ''; tip(); hud(); } }
  function send() {
    if (state !== 'playing' || !s.send()) return;
    SOUND.wake(); SOUND.send(); stats('reach', { level: s.wave, map: map.id });
    var names = {}, list = SIM.convoy(s.wave).split('');
    list.forEach(function (k) { names[k] = (names[k] || 0) + 1; });
    say('Convoy ' + s.wave, SIM.NEWS[s.wave] || Object.keys(names).map(function (k) { var n = names[k], t = SIM.TRUCKS[k].name.toLowerCase(); return n + ' ' + (n > 1 ? (t === 'buggy' ? 'buggies' : t + 's') : t); }).join(', '), 3);
    hud();
  }
  function rumble() {
    if (state !== 'playing' || !s.useRumble()) return;
    SOUND.rumble(); shake = 1;
    if (touch.matches && navigator.vibrate) navigator.vibrate([60, 40, 120]);
    s.trucks.forEach(function (t) { for (var i = 0; i < 4; i++) puff(t.x + 0.3 + Math.random() * 0.4, t.y + 0.3 + Math.random() * 0.4, 1.2); });
    hud();
  }
  function speed() { fast = !fast; $('fast').setAttribute('aria-pressed', fast); $('fast').textContent = fast ? '2×' : '1×'; }

  function puff(u, v, size, color) {
    var p = D.onGround(u, v);
    if (puffs.length < 160) puffs.push({ x: p[0] + (Math.random() - 0.5) * 8, y: p[1], r: (2.5 + Math.random() * 3) * size, up: 8 + Math.random() * 14, age: 0, color: color });
  }
  function pop(x, y, words) { var p = D.onGround(x + 0.5, y + 0.5, 0.9); pops.push({ x: p[0], y: p[1], age: 0, text: words }); }

  function news() {
    s.events.splice(0).forEach(function (e) {
      if (e.type === 'stop') { SOUND.stop(); if (!e.truck.towed) pop(e.x, e.y, '+' + e.truck.type.pay); for (var i = 0; i < 6; i++) puff(e.x + 0.5, e.y + 0.5, 1.3, '#66737C'); }
      else if (e.type === 'hit') { SOUND.hit(e.kind); for (i = 0; i < (e.kind === 'ledge' ? 10 : 3); i++) puff(e.x + 0.2 + Math.random() * 0.6, e.y + 0.2 + Math.random() * 0.6, e.kind === 'ledge' ? 1.4 : 0.8); }
      else if (e.type === 'elk') SOUND.honk();
      else if (e.type === 'slide') SOUND.slide();
      else if (e.type === 'towed') { SOUND.towed(); pop(e.x, e.y, 'Towed out!'); }
      else if (e.type === 'flag') { SOUND.flag(); pop(0, 0, e.count > 1 ? e.count + ' flags planted!' : 'Flag planted!'); }
      else if (e.type === 'clear') { if (s.wave !== SIM.WAVES) { SOUND.clear(); say(e.clean ? 'Nobody got through' : 'Convoy over', '+' + e.bonus + ' power', 2.6); } }
      else if (e.type === 'won' || e.type === 'lost') finish(e.type);
    });
  }

  function update(dt) {
    owed += dt * (fast ? 2 : 1);
    while (owed > 1 / 60 && state === 'playing') { s.step(1 / 60); owed -= 1 / 60; news(); }
    if (state !== 'playing') return;
    s.trucks.forEach(function (t) { if (t.down ? Math.random() < dt * 7 : t.moving && !t.held && Math.random() < dt * 5) puff(t.x + 0.5, t.y + 0.5, t.down ? 1.2 : 0.8, t.down ? '#66737C' : t.wet ? '#CFE0DF' : ''); });
    var storm = Object.keys(s.board).some(function (k) { return s.board[k].kind === 'storm'; });
    SOUND.frame(s.trucks.filter(function (t) { return !t.down; }).length, s.trucks.some(function (t) { return t.wet && !t.down; }), storm);
    if (bannerFor > 0 && (bannerFor -= dt) <= 0) $('banner').hidden = true;
    if (tipFor > 0 && (tipFor -= dt) <= 0) tip();
    hud();
  }

  // ---------- Drawing the board ----------

  function ring(c, reach, look) {
    var p = cellXY(c), pts = [];
    for (var a = 0; a < 48; a++) pts.push(D.onGround(p[0] + 0.5 + Math.cos(a / 24 * Math.PI) * reach, p[1] + 0.5 + Math.sin(a / 24 * Math.PI) * reach));
    D.poly('rgba(251,246,234,.22)', pts);
    ctx.strokeStyle = look.snow ? '#3C5361' : '#FBF6EA'; ctx.lineWidth = 2; ctx.setLineDash([7, 5]); ctx.stroke(); ctx.setLineDash([]);
  }
  function mark(c, color, width) { D.poly('rgba(251,246,234,.25)', D.tile(c % N, (c / N) | 0)); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.stroke(); }

  // Tiles are smaller than a fingertip on a phone, so aiming shows a close-up above the finger.
  var LENS = 50;
  function lens() {
    if (finger === null || hover < 0 || state !== 'playing' || 64 * scale > 60) return;
    var m = middle(hover), x = ox + m[0] * scale, y = oy + m[1] * scale, r = LENS, zoom = 2, up = y - r - 58, low = room.left + r, high = room.right - r;
    var cx = x, cy = up;
    if (up < r + 6) { cy = Math.max(r + 6, y); cx = x > (low + high) / 2 ? x - r - 58 : x + r + 58; }
    cx = Math.max(low, Math.min(high, cx));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.clip();
    ctx.drawImage(view, (x - r / zoom) * dpr, (y - r / zoom) * dpr, r * 2 / zoom * dpr, r * 2 / zoom * dpr, cx - r, cy - r, r * 2, r * 2);
    ctx.restore();
    ctx.strokeStyle = '#22333F'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
  }

  // The storms wearing a truck down right now.
  function stormsOn(t) {
    if (t.down || t.gone || state === 'over') return [];
    return Object.keys(s.board).map(function (k) { return s.board[k]; }).filter(function (o) {
      return o.kind === 'storm' && Math.hypot(t.x - o.cell % N, t.y - ((o.cell / N) | 0)) <= SIM.PIECES.storm.reach;
    });
  }
  // Gusts blow from each storm's cloud to the truck, then whip around it.
  function wind(t, storms, look) {
    if (!storms.length) return;
    var color = look.snow ? '#3C5361' : '#FBF6EA', p = D.onGround(t.x + 0.5, t.y + 0.5, 0.3), big = t.kind === 'r' ? 1.5 : 1, i, n, pts;
    storms.forEach(function (o) {
      var a = middle(o.cell, 1.2), dx = p[0] - a[0], dy = p[1] - a[1], d = Math.max(1, Math.hypot(dx, dy)), count = 2 + o.level;
      for (n = 0; n < count; n++) {
        var f = (clock * 1.3 + n / count + D.hash(o.cell + n) * 0.2) % 1;
        pts = [];
        for (i = 0; i < 9; i++) {
          var q = Math.max(0, Math.min(1, f * 1.3 - i * 0.04)), off = (n - (count - 1) / 2) * 7 * (1 - q * 0.4) + Math.sin(q * 7 + n * 2) * 4;
          pts.push(a[0] + dx * q - dy / d * off, a[1] + dy * q + dx / d * off);
        }
        ctx.globalAlpha = 0.9 * Math.sin(f * Math.PI);
        D.lines(color, 2.2, [pts]);
      }
    });
    ctx.globalAlpha = 0.85;
    for (n = 0; n < 3; n++) {
      var turn = clock * 6 + n * 2.1, r = (19 + n * 4) * big;
      pts = [];
      for (i = 0; i < 9; i++) pts.push(p[0] + Math.cos(turn + i * 0.16) * r, p[1] + (6 - n * 8) * big + Math.sin(turn + i * 0.16) * r * D.tilt());
      D.lines(color, 2, [pts]);
    }
    ctx.globalAlpha = 1;
  }

  function draw() {
    var look = D.use(ctx, map.id), items = [], n;
    D.clock(clock, s.time);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    var sx = 0, sy = 0;
    if (shake > 0 && !still.matches) { sx = Math.sin(clock * 71) * 6 * shake * dpr; sy = Math.cos(clock * 57) * 4 * shake * dpr; }
    ctx.drawImage(scene, 0, 0);
    if (sx || sy) ctx.drawImage(scene, sx, sy);
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, ox * dpr + sx, oy * dpr + sy);

    s.routes.forEach(function (r) { D.trail(r, look.trail, 27); });
    s.routes.forEach(function (r) { D.trail(r, look.rut, 1.6, [7, 6]); });
    var board = s.board, c;
    for (c = 0; c < N * N; c++) if (board[c] && board[c].kind === 'river') D.river(board[c], board);

    // What would happen if the piece went here.
    var ghost = state === 'playing' && tool && hover >= 0 && !board[hover], no = '';
    if (ghost) {
      var key = tool + hover + ' ' + s.power + ' ' + s.trucks.length + Object.keys(board).length;
      if (preview.key !== key || s.running) {
        preview = { key: key, no: s.refuse(tool, hover), routes: null };
        if (!preview.no && tool !== 'river') { var d = s.field(hover); preview.routes = map.starts.map(function (c) { return s.route(c, d); }); }
      }
      no = preview.no;
      if (preview.routes) preview.routes.forEach(function (r, i) { if (r.join() !== s.routes[i].join()) D.trail(r, '#A3352A', 4, [9, 6]); });
      if (SIM.PIECES[tool].reach) ring(hover, SIM.PIECES[tool].reach, look);
      mark(hover, no ? '#A3352A' : '#22333F', 3);
    } else if (hover >= 0 && state === 'playing') mark(hover, '#22333F', 3);
    if (picked >= 0 && board[picked]) { var K = SIM.PIECES[board[picked].kind]; if (K && K.reach) ring(picked, K.reach, look); mark(picked, '#22333F', 3.5); }

    items.push({ d: 0, draw: function () { D.summit(s.flags); } });
    Object.keys(board).forEach(function (k) { var o = board[k]; if (o.kind !== 'river') items.push({ d: k % N + ((k / N) | 0), draw: function () { D.piece(o); } }); });
    if (ghost && !no) {
      var g = { kind: tool, cell: hover, level: 1 };
      if (tool === 'river') { ctx.globalAlpha = 0.6; D.river(g, board, true); ctx.globalAlpha = 1; }
      else items.push({ d: hover % N + ((hover / N) | 0), draw: function () { ctx.globalAlpha = 0.65; D.piece(g, true); ctx.globalAlpha = 1; } });
    }
    s.trucks.forEach(function (t) {
      items.push({ d: t.x + t.y + 0.05, draw: function () {
        ctx.globalAlpha = t.down ? Math.min(1, t.down) : 1;
        ctx.save();
        if (!still.matches && stormsOn(t).length) ctx.translate(Math.sin(clock * 47 + t.id * 9) * 1.8, Math.cos(clock * 61 + t.id * 5) * 1);
        D.truck(t.kind, t.x + 0.5, t.y + 0.5, t.angle, { moving: t.moving && !t.held && !t.down, down: t.down, flash: t.flash > 0.07 });
        ctx.restore();
        ctx.globalAlpha = 1;
        if (t.elk > 0 && !t.down) { var e = D.onGround(t.x + 0.5 + Math.cos(t.angle) * 0.62, t.y + 0.5 + Math.sin(t.angle) * 0.62); D.elk(e[0], e[1] + 4, 0.34, t.id % 1 > 0.5 ? 1 : -1); }
      } });
    });
    s.shots.forEach(function (o) {
      items.push({ d: o.x + o.y + 0.3, draw: function () {
        var p = D.onGround(o.x + 0.5, o.y + 0.5), hop = Math.abs(Math.sin(o.spin * 0.8)) * 7;
        if (o.kind === 'weed') D.weed(p[0], p[1] - hop, 7 + o.level * 1.5, o.spin); else D.boulder(p[0], p[1] - hop, 9 + o.level * 1.5, o.spin, ['#C9774B', '#7E3B27']);
      } });
    });
    items.sort(function (a, b) { return a.d - b.d; }).forEach(function (i) { i.draw(); });

    s.trucks.forEach(function (t) { wind(t, stormsOn(t), look); });
    puffs.forEach(function (p) { ctx.globalAlpha = 0.6 * (1 - p.age); D.disc(p.color || look.dust, p.x, p.y - p.up * p.age, p.r * (1 + 1.6 * p.age)); });
    ctx.globalAlpha = 1;
    // How much grit each truck has left.
    s.trucks.forEach(function (t) {
      if (t.down || t.grit >= t.max) return;
      var p = D.onGround(t.x + 0.5, t.y + 0.5, t.kind === 'r' ? 1.05 : 0.78), w = t.kind === 'r' ? 40 : 26;
      ctx.fillStyle = '#22333F'; ctx.fillRect(p[0] - w / 2 - 1.5, p[1] - 4, w + 3, 7);
      ctx.fillStyle = t.grit / t.max > 0.5 ? '#E0A23A' : '#C9602B'; ctx.fillRect(p[0] - w / 2, p[1] - 2.5, w * t.grit / t.max, 4);
    });
    ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    var size = Math.max(17, 17 / scale);
    pops.forEach(function (p) {
      ctx.globalAlpha = 1 - p.age * p.age; ctx.font = '700 ' + size + 'px Rokkitt, Rockwell, serif'; ctx.lineWidth = size / 4.5;
      ctx.strokeStyle = '#FBF6EA'; ctx.fillStyle = '#22333F';
      ctx.strokeText(p.text, p.x, p.y - 26 * p.age); ctx.fillText(p.text, p.x, p.y - 26 * p.age);
    });
    ctx.globalAlpha = 1;
    lens();
  }

  function tick(now) {
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    readPads(dt);
    if (state === 'playing') update(dt);
    if (state !== 'paused') {
      clock += dt; shake = Math.max(0, shake - dt * 1.4);
      puffs = puffs.filter(function (p) { return (p.age += dt * 1.4) < 1; });
      pops = pops.filter(function (p) { return (p.age += dt * 0.9) < 1; });
    }
    draw();
    frame = requestAnimationFrame(tick);
  }

  // ---------- Input ----------

  function cellAt(x, y) {
    var px = (x - ox) / scale, py = (y - oy) / scale, best = -1, close = touch.matches ? 26 : 0;
    D.use(ctx, map.id);
    for (var c = N * N - 1; c >= 0; c--) {
      var q = D.tile(c % N, (c / N) | 0), inside = false;
      for (var i = 0, j = 3; i < 4; j = i++) if ((q[i][1] > py) !== (q[j][1] > py) && px < (q[j][0] - q[i][0]) * (py - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) inside = !inside;
      if (inside) return c;
      var m = middle(c), d = Math.hypot(m[0] - px, m[1] - py);
      if (d < close) { close = d; best = c; }
    }
    return best;
  }
  view.addEventListener('pointermove', function (e) {
    if (state !== 'playing') return;
    if (e.pointerType === 'mouse') { using(''); hover = cellAt(e.clientX, e.clientY); keys = false; }
    else if (finger === e.pointerId) hover = cellAt(e.clientX, e.clientY);
  });
  view.addEventListener('pointerleave', function (e) { if (!keys && e.pointerType === 'mouse') hover = -1; });
  // With a finger, press and slide to aim, and lift to place. Sliding off the mountain cancels.
  view.addEventListener('pointerdown', function (e) {
    if (state !== 'playing') return;
    if (e.pointerType === 'mouse') { if (e.button === 0) act(cellAt(e.clientX, e.clientY)); return; }
    if (finger !== null) return;
    finger = e.pointerId; hover = cellAt(e.clientX, e.clientY); keys = false;
    try { view.setPointerCapture(finger); } catch (err) {}
  });
  view.addEventListener('pointerup', function (e) { if (finger !== e.pointerId) return; finger = null; var c = hover; hover = -1; act(c); });
  view.addEventListener('pointercancel', function (e) { if (finger === e.pointerId) { finger = null; hover = -1; } });
  root.addEventListener('pointerdown', function () { using(''); }, true);
  root.addEventListener('contextmenu', function (e) { e.preventDefault(); if (state === 'playing' && !touch.matches) { tool = ''; picked = -1; tip(); hud(); } });

  // Up, down, left and right run along the board's two diagonals.
  var MOVES = { KeyW: [-1, 0], ArrowUp: [-1, 0], KeyS: [1, 0], ArrowDown: [1, 0], KeyA: [0, 1], ArrowLeft: [0, 1], KeyD: [0, -1], ArrowRight: [0, -1] };
  function step(by) {
    var p = cellXY(hover), x = Math.max(0, Math.min(N - 1, p[0] + by[0])), y = Math.max(0, Math.min(N - 1, p[1] + by[1]));
    hover = y * N + x; keys = true;
  }
  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    using('');
    if (e.code === 'Escape') { pause(); return; } // Never leaves the game.
    if (e.code === 'KeyM' && !e.repeat) { toggleSound(); return; }
    if (e.code === 'KeyP' && !e.repeat) { if (state === 'playing') pause(); else if (state === 'paused') resume(); return; }
    var onButton = /^(BUTTON|A)$/.test(e.target.tagName);
    if (state !== 'playing') { if (e.code === 'Space' && !onButton) { e.preventDefault(); if (!e.repeat) go(); } return; }
    if (MOVES[e.code]) {
      e.preventDefault();
      if (onButton) view.focus({ preventScroll: true });
      if (hover < 0) { hover = 40; keys = true; return; }
      step(MOVES[e.code]);
      return;
    }
    if (e.repeat) { if (e.code === 'Space') e.preventDefault(); return; }
    if (e.code === 'Space' && !onButton) { e.preventDefault(); SOUND.wake(); if (hover < 0) { hover = 40; keys = true; } else act(hover); }
    else if (e.code === 'Enter' && !onButton) { e.preventDefault(); send(); }
    else if (/^(Digit|Numpad)[1-6]$/.test(e.code)) choose(SIM.ORDER[e.code.slice(-1) - 1]);
    else if (e.code === 'KeyU') upgrade();
    else if (e.code === 'KeyX' || e.code === 'Delete') remove();
    else if (e.code === 'KeyR') rumble();
    else if (e.code === 'KeyF') speed();
  });

  // Controllers. The stick or the pad of arrows moves the spot on the mountain, and each button has one job.
  // On a panel, they move between buttons instead. Round buttons are named by where they sit, as on the player's own controller.
  var PADS = {
    xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu'],
    sony: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options'],
    nintendo: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '+']
  };
  // The stick goes where it points on the screen, starting from the right and turning clockwise. The arrows match the keyboard's.
  var STICK = [[1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1]];
  var pad = '', held = {}, way = '', again = 0, words = $('keys').innerHTML;
  function brand(id) { return /054c|sony|playstation|dualsh|dualsen|^wireless controller/i.test(id) ? 'sony' : /057e|nintendo|joy-?con|switch/i.test(id) ? 'nintendo' : 'xbox'; }
  // The words on screen follow whatever was touched last.
  function using(kind) {
    if (pad === kind) return;
    pad = kind; root.classList.toggle('pad', !!kind);
    var k = PADS[kind], b = function (i) { return '<kbd>' + k[i] + '</kbd>'; };
    $('keys').innerHTML = !k ? words : '<kbd>Left stick</kbd> aim, ' + b(0) + ' place, ' + b(4) + ' ' + b(5) + ' change piece, ' + b(7) + ' next convoy, ' + b(2) + ' upgrade, ' + b(3) + ' remove, ' + b(6) + ' rumble, ' + b(8) + ' speed, ' + b(9) + ' pause';
    if (k) { $('upgrade').dataset.pad = k[2]; $('remove').dataset.pad = k[3]; $('rumble').dataset.pad = k[6]; $('send').dataset.pad = k[7]; $('tools').style.setProperty('--lb', '"' + k[4] + '"'); $('tools').style.setProperty('--rb', '"' + k[5] + '"'); }
    if (state === 'playing') tip();
  }
  function readPads(dt) {
    var list = [], pressed = [], x = 0, y = 0, far = 0, arrows = false;
    if (window.top !== window || document.hasFocus()) try { list = [].filter.call(navigator.getGamepads(), function (p) { return p && p.connected; }); } catch (e) {}
    list.forEach(function (p) {
      var was = held[p.index], now = {}, fresh = was || performance.now() > 900; // The press that opened this page has done its job.
      was = was || {};
      p.buttons.forEach(function (b, i) { now[i] = b.pressed || b.value > 0.5; if (now[i] && !was[i] && fresh) { using(brand(p.id)); pressed.push(i); } });
      held[p.index] = now;
      var ax = (now[15] ? 1 : 0) - (now[14] ? 1 : 0), ay = (now[13] ? 1 : 0) - (now[12] ? 1 : 0), by = !!(ax || ay);
      var sx = by ? ax : p.axes[0] || 0, sy = by ? ay : p.axes[1] || 0, l = Math.hypot(sx, sy);
      if (l > far) { far = l; x = sx; y = sy; arrows = by; }
      if (l > 0.6) using(brand(p.id));
    });
    if (pressed.length) SOUND.wake();
    pressed.forEach(padPress);
    // A worn stick doesn't rest at zero, and one step should never come from a nudge.
    var side = Math.abs(x) > Math.abs(y), to = far < 0.6 ? '' : side ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up', by = null;
    if (to && state === 'playing') {
      var turn = (Math.round(Math.atan2(y, x) / Math.PI * 4) + 8) % 8;
      by = arrows ? MOVES['Arrow' + to[0].toUpperCase() + to.slice(1)] : STICK[turn];
    }
    // A stick held while a panel opens or closes does nothing until it is let go or turned.
    var now = to && state + (by || to), fresh = now !== way, same = way && now && way.indexOf(state) !== 0; way = now;
    if (!now || same) { again = Infinity; return; }
    if (fresh) again = 0.32; else if ((again -= dt) > 0) return; else again = 0.12;
    if (by) aim(by); else choices(to);
  }
  // Resting on a piece shows its buttons, so there is nothing to press first.
  function aim(by) {
    if (hover < 0) { hover = 40; keys = true; } else step(by);
    look();
  }
  function look() { picked = s.board[hover] ? hover : -1; tip(); hud(); }
  function padPress(i) {
    if (MUSIC.pad(i) || SCORES.pad(i)) return;
    if (state !== 'playing') {
      if (state === 'over' && performance.now() - endedAt < 1000) return; // Still hammering away at the last convoy.
      if (i === 9 && state === 'paused' || i === 1 && state === 'paused') resume();
      else if (i === 9 && state === 'menu') go();
      else if (i === 0) (offered().indexOf(document.activeElement) < 0 ? $('again') : document.activeElement).click();
      return;
    }
    if (i === 9) pause();
    else if (i === 8) speed();
    else if (i === 7) send();
    else if (i === 6) rumble();
    else if (i === 5 || i === 4) {
      var n = SIM.ORDER.length, at = SIM.ORDER.indexOf(tool);
      choose(SIM.ORDER[at < 0 ? (i === 5 ? 0 : n - 1) : (at + (i === 5 ? 1 : n - 1)) % n]);
    }
    else if (i === 1) { tool = ''; picked = -1; tip(); hud(); }
    else if (i > 3) return;
    else if (hover < 0) { hover = 40; keys = true; look(); }
    else if (i === 0) { if (!s.board[hover]) { act(hover); if (s.board[hover]) look(); } else if (picked !== hover) look(); }
    else if (s.board[hover]) { if (picked !== hover) look(); else if (i === 2) { if (!$('upgrade').hidden) upgrade(); } else remove(); }
  }
  function offered() {
    if (SCORES.choices()) return SCORES.choices();
    return [].filter.call(root.querySelectorAll('#panel button, #panel a, #mute'), function (e) {
      var q = e.getBoundingClientRect(); if (!q.width || e.disabled || getComputedStyle(e).visibility === 'hidden') return false;
      return e.id !== 'mute' || e.contains(document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2));
    });
  }
  function choices(to) {
    if (MUSIC.move(to)) return;
    var all = offered(), from = document.activeElement, best = null, least = Infinity, side = to === 'left' || to === 'right', sign = to === 'right' || to === 'down' ? 1 : -1;
    if (all.indexOf(from) < 0) { (SCORES.choices() ? all[0] : $('again')).focus(); return; }
    var a = from.getBoundingClientRect();
    all.forEach(function (e) {
      if (e === from) return;
      var b = e.getBoundingClientRect(), dx = (b.left + b.right - a.left - a.right) / 2, dy = (b.top + b.bottom - a.top - a.bottom) / 2, on = (side ? dx : dy) * sign, off = Math.abs(side ? dy : dx);
      var far = on + off * (side ? 3 : 0.3) - (!side && e.id === 'again' ? 80 : 0); // Up and down favor the main button.
      if (on > 8 && (!side || off < on * 2) && far < least) { least = far; best = e; }
    });
    if (best) best.focus();
  }
  window.addEventListener('gamepaddisconnected', function (e) { delete held[e.gamepad.index]; if (pad) pause(); });

  SIM.ORDER.forEach(function (kind, i) {
    var b = document.createElement('button'), c = document.createElement('canvas'), K = SIM.PIECES[kind];
    b.type = 'button'; b.dataset.kind = kind; c.width = 186; c.height = 156;
    b.innerHTML = '<kbd>' + (i + 1) + '</kbd><span class="long"></span><span class="short"></span><b></b>';
    b.insertBefore(c, b.children[1]);
    b.children[2].textContent = K.name; b.children[3].textContent = K.short || K.name; b.children[4].textContent = K.cost;
    b.setAttribute('aria-label', K.name + ', ' + K.cost + ' power');
    D.icon(c, kind);
    b.addEventListener('click', function () { choose(kind); });
    $('tools').appendChild(b);
  });
  SIM.MAPS.forEach(function (m, i) {
    var b = document.createElement('button'), c = document.createElement('canvas'), note = document.createElement('small');
    b.type = 'button';
    b.appendChild(c); b.appendChild(document.createTextNode(m.name)); b.appendChild(note);
    map = m;
    scenery(c, 300, 200, fit({ x: 12, y: 8, w: 276, h: 184 }), m.starts, 1);
    b.addEventListener('click', function () { map = m; s = new SIM.Sim(map); resize(); tiles(); });
    $('maps').appendChild(b);
  });
  map = SIM.MAPS[0];

  function toggleSound() { SOUND.mute(!SOUND.muted()); $('mute').setAttribute('aria-pressed', SOUND.muted()); }
  if (window.CONVOY_MUSIC) CONVOY_MUSIC.start({
    game: 'hold-the-pass', muted: SOUND.muted, mute: toggleSound, pause: pause,
    level: function () { return state === 'playing' ? 1 : state === 'over' ? 0.5 : 0; }
  });
  $('mute').setAttribute('aria-pressed', SOUND.muted());
  $('mute').addEventListener('click', toggleSound);
  $('fast').addEventListener('click', speed);
  $('pause').addEventListener('click', pause);
  $('send').addEventListener('click', send);
  $('rumble').addEventListener('click', rumble);
  $('upgrade').addEventListener('click', upgrade);
  $('remove').addEventListener('click', remove);
  $('again').addEventListener('click', go);
  $('restart').addEventListener('click', menu);
  $('more').addEventListener('click', function () { s.carryOn(); stats('start', { level: s.wave + 1, map: map.id, resumed: true }); state = 'playing'; tool = 'peak'; panel.hidden = true; hud(); tip(); say('Winter came early', 'Convoys keep coming, tougher every time.', 4); });
  // A clicked button gives the keyboard back to the mountain.
  root.addEventListener('pointerup', function (e) { setTimeout(function () { if (state === 'playing' && document.activeElement !== view) view.focus({ preventScroll: true }); }, 0); });

  function shareWith(id, task) {
    var b = $(id), label = b.textContent;
    b.addEventListener('click', function () {
      function say(words) { if (!words) return; b.textContent = words; clearTimeout(b.timer); b.timer = setTimeout(function () { b.textContent = label; }, 2000); }
      task().then(say, function () { say('Didn’t work'); });
    });
  }
  if (touch.matches) $('share-picture').textContent = 'Share picture';
  shareWith('share-text', function () { return SHARE.shareText(run, touch.matches); });
  shareWith('share-picture', function () { return (photo || (photo = SHARE.picture(view, box, run))).then(function (blob) { return SHARE.sharePicture(blob, run, touch.matches); }); });

  // Nothing happens between convoys, so only a moving one needs pausing.
  function away() { if (s.running) pause(); }
  window.addEventListener('blur', away);
  document.addEventListener('visibilitychange', function () { if (document.hidden) { away(); SOUND.quiet(); } });
  document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement) pause(); });
  window.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe($('stage'));
  if (document.fonts) document.fonts.load('700 20px Rokkitt').then(resize, function () {});
  menu();
  frame = requestAnimationFrame(tick);
  window.PASS_GAME = { sim: function () { return s; }, state: function () { return state; }, spot: function () { return hover; }, at: function (c) { var p = middle(c); return [ox + p[0] * scale, oy + p[1] * scale]; } }; // For testing.
})();
