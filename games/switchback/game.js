// Switchback: input, screens and the frame loop. The rules are in sim.js and the pictures in draw.js.
(function () {
  'use strict';
  // The game works without the high scores.
  var SCORES = window.CONVOY_SCORES || ['start', 'finish', 'drop', 'pad', 'choices'].reduce(function (o, name) { o[name] = function () {}; return o; }, {});
  var SIM = window.SWITCHBACK_SIM, D = window.SWITCHBACK_DRAW, SOUND = window.SWITCHBACK_SOUND, SHARE = window.SWITCHBACK_SHARE, PAD = window.CONVOY_PAD;
  var $ = function (id) { return document.getElementById(id); };
  var root = $('game'), view = $('view'), ctx = view.getContext('2d'), panel = $('panel');
  var touch = window.matchMedia('(hover: none) and (pointer: coarse)'), still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var road = SIM.ROADS[0], s = null, state = 'menu', last = 0, owed = 0, clock = 0, endedAt = 0, showIn = 0;
  var best = null, trail = [], puffs = [], pops = [], cam = null, bannerFor = 0, driver = null, hinted = false, landed = 0;
  var dpr = 1, W = 0, H = 0, room = { x: 0, y: 0, w: 1, h: 1 };
  var NUMBERS = ['No', 'One', 'Two', 'Three', 'Four'];

  // Times are kept to a hundredth, always rounded down, so the one you see is the one that counts.
  function hundredths(t) { return Math.floor(t * 100 + 1e-6); }
  function clockText(t, short) {
    var n = hundredths(t), m = Math.floor(n / 6000), sec = Math.floor(n / 100) % 60, part = n % 100;
    return m + ':' + (sec < 10 ? '0' : '') + sec + '.' + (short ? Math.floor(part / 10) : (part < 10 ? '0' : '') + part);
  }
  function gapText(d) { return (d < 0 ? '−' : '+') + Math.abs(d).toFixed(2); }

  // The best run on a road: its time, its splits, and where the lead truck was every tenth of a second.
  function readBest(r) {
    try {
      var b = JSON.parse(localStorage.getItem('switchback-best-' + r.id));
      return b && b.time > 0 && Array.isArray(b.splits) && Array.isArray(b.path) ? b : null;
    } catch (e) { return null; }
  }
  function saveBest(r, b) { try { localStorage.setItem('switchback-best-' + r.id, JSON.stringify(b)); } catch (e) {} }

  // ---------- Screens ----------

  // Anonymous counts, to learn where people stop. See the README.
  function stats(what, a, b) { var c = window.CONVOY_STATS; if (c && c[what]) c[what](a, b); }
  function resize() {
    W = root.clientWidth; H = root.clientHeight;
    if (!W || !H) return;
    var r = $('stage').getBoundingClientRect();
    room = { x: r.left, y: r.top, w: r.width, h: r.height };
    dpr = Math.min(2, window.devicePixelRatio || 1);
    if (view.width !== Math.round(W * dpr) || view.height !== Math.round(H * dpr)) { view.width = Math.round(W * dpr); view.height = Math.round(H * dpr); }
    draw();
  }
  function fresh(options) { s = new SIM.Sim(road, options); trail = []; puffs = []; pops = []; owed = 0; cam = null; landed = 0; showIn = 0; letGo(); }

  function begin() {
    SOUND.wake(); stats('end', 'restarted'); lostTo = undefined;
    stats('start', { level: SIM.ROADS.indexOf(road) + 1 }, function () { return { home: s.trucks.length, by: lostTo, through: Math.floor(s.splits.length / s.road.splits.length * 10) * 10 }; });
    // Phones get the whole screen. A mouse needs no such thing.
    if (touch.matches && root.requestFullscreen && !document.fullscreenElement) try { root.requestFullscreen().catch(function () {}); } catch (e) {}
    best = readBest(road); driver = null; hinted = false;
    fresh(); SCORES.start({ board: 'switchback-' + road.id, time: true, read: function () { return hundredths(s.clock); } }); state = 'playing'; root.classList.remove('menu'); panel.hidden = true; last = 0;
    resize(); hud();
    say(road.name, road.id === 'grade' ? 'Take hairpins wide. The long truck at the back cuts in.' : road.id === 'mesa' ? 'Loose edges break off a bit more under every truck.' : road.id === 'winter' ? 'Snow. Brake early and turn gently.' : road.id === 'long' ? 'Four trucks now, and the longest is last.' : 'Six hairpins, one after another.', 3.2);
    if (PAD.using() && !told) { told = true; $('banner').lastChild.insertAdjacentHTML('beforeend', ' The stick steers, and <kbd data-pad="0"></kbd> brakes.'); PAD.label(); bannerFor = 5; }
    view.focus({ preventScroll: true });
  }
  function show(title, note, main) {
    $('title').textContent = title; $('note').textContent = note; $('again').textContent = main;
    $('roads').hidden = $('share').hidden = $('next').hidden = $('restart').hidden = $('pick').hidden = true;
    $('volume').hidden = state !== 'paused';
    $('keys').hidden = state === 'over';
    $('banner').hidden = true; bannerFor = 0;
    panel.hidden = false; panel.scrollTop = 0; rested = false;
    $('again').focus({ preventScroll: true });
  }
  function menu() {
    stats('end', 'left');
    SCORES.drop();
    state = 'menu'; root.classList.add('menu'); preview();
    show('Switchback', 'Get the whole convoy down the mountain, fast. Every truck behind you drives your exact line, but longer trucks cut corners with their back wheels.', 'Start');
    $('roads').hidden = false; tiles();
  }
  // On the start screen the trucks drive themselves.
  function preview() { best = null; driver = new SIM.Driver({ tight: -8, pace: 0.88 }); fresh({ wait: 0.3 }); for (var i = 0; i < 150; i++) { driver.drive(s); s.step(1 / 60); } s.events = []; resize(); }
  function pause(note) {
    if (state !== 'playing' || showIn) return;
    state = 'paused'; SOUND.quiet(); letGo();
    show('Paused', (typeof note === 'string' ? note + ' ' : '') + road.name + ', ' + clockText(s.clock), 'Keep driving');
    $('restart').hidden = $('pick').hidden = false;
  }
  function resume() { SOUND.wake(); state = 'playing'; panel.hidden = true; last = 0; s.wait = 0.8; view.focus({ preventScroll: true }); }

  var WHY = {
    cut: function (n) { return 'The ' + n + '’s back wheels cut the corner. Go wider, or brake as soon as you see red.'; },
    edge: function (n) { return 'The edge broke off under the ' + n + '. Keep further from it.'; },
    line: function (n) { return 'You ran too close to the edge, and the ' + n + ' followed you over it.'; },
    lead: function (n) { return 'You drove the ' + n + ' over the edge. Brake before the bend, not in it.'; }
  };
  var run = null, photo = null, why = '', lostTo; // lostTo: what the last lost truck was lost to, for the counts.
  function finish() {
    stats('end', s.over === 'clean' ? 'won' : 'lost');
    if (s.over === 'clean') SCORES.finish(hundredths(s.clock)); else SCORES.drop();
    state = 'over'; endedAt = performance.now(); calm = endedAt + 700; SOUND.quiet();
    var clean = s.over === 'clean', made = s.trucks.length, time = hundredths(s.clock) / 100, before = readBest(road), record = clean && (!before || time < before.time);
    var words, title;
    if (clean) {
      title = NUMBERS[s.count] === 'Three' ? 'All three made it' : 'All four made it';
      words = road.name + ' in ' + clockText(time) + '.';
      words += record ? (before ? ' That’s your new best time, by ' + (before.time - time).toFixed(2) + ' seconds!' : ' That’s your first best time.') : ' Your best is ' + clockText(before.time) + '.';
      if (time > road.star) words += ' Beat ' + clockText(road.star) + ' for a star.';
      else if (!before || before.time > road.star) words += ' It earns a star too.';
      if (record) saveBest(road, { time: time, splits: s.splits.map(function (t) { return +t.toFixed(3); }), path: trail.slice() });
    } else {
      title = made ? NUMBERS[made] + ' of ' + NUMBERS[s.count].toLowerCase() + ' made it' : 'Nobody made it';
      words = why + (made ? ' Only a whole convoy sets a best time.' : '');
    }
    show(title, words, 'Drive again');
    $('next').hidden = !clean || SIM.ROADS.indexOf(road) === SIM.ROADS.length - 1; $('pick').hidden = false; $('share').hidden = false;
    var marks = s.marks.slice(); while (marks.length < road.splits.length && !made) marks.push(2);
    var mine = run = { time: clockText(time), clean: clean, record: record, name: road.name, left: made, count: s.count, marks: marks };
    $('recap').textContent = SHARE.text(run).split('\n')[2];
    photo = null;
    // Ready before it is asked for: phones only share straight from a tap.
    setTimeout(function () { if (state === 'over' && run === mine) photo = takePhoto(); }, 400);
  }
  function takePhoto() {
    var c = focus(), sim = s, r = road;
    return SHARE.picture(function (x, w, h) { D.scene(x, { w: w, h: h, dpr: 1, k: 1.9, x: c.x, y: c.y }, r, sim, { plain: true, clock: 1 }); }, run);
  }
  function go() { if (state === 'paused') resume(); else if (state !== 'over' || performance.now() - endedAt > 500) begin(); }
  function say(title, text, time, good) {
    $('banner').firstChild.textContent = title; $('banner').lastChild.textContent = text; $('banner').className = good ? 'good' : '';
    $('banner').hidden = false; bannerFor = time || 3;
  }
  function tiles() {
    [].forEach.call($('roads').children, function (b, i) {
      var r = SIM.ROADS[i], mine = readBest(r);
      b.setAttribute('aria-pressed', r === road);
      b.querySelector('small').textContent = mine ? (mine.time <= r.star ? '★ ' : 'Best ') + clockText(mine.time) : r.note;
    });
  }
  function text(id, value) { if ($(id).textContent !== String(value)) $(id).textContent = value; }
  function hud() {
    text('time', clockText(s.clock, !s.over)); text('trucks', s.trucks.length + '/' + s.count);
    $('trucks').className = s.trucks.length < s.count ? 'less' : '';
    text('best', best ? clockText(best.time) : 'None');
  }

  // ---------- Playing ----------

  function puff(x, y, size, color) {
    if (puffs.length < 150) puffs.push({ x: x + (Math.random() - 0.5) * 8, y: y + (Math.random() - 0.5) * 8, r: (2 + Math.random() * 3) * size, age: 0, color: color });
  }
  function news() {
    var shown = state === 'playing';
    s.events.splice(0).forEach(function (e) {
      if (e.type === 'lost') {
        for (var i = 0; i < 9; i++) puff(e.x, e.y, 1.5);
        var name = SIM.TRUCKS[e.kind].name;
        why = WHY[e.why](name); lostTo = e.why;
        if (!shown) return;
        SOUND.over(); if (touch.matches && navigator.vibrate) navigator.vibrate([50, 40, 110]);
        say('Lost the ' + name, e.lead ? (e.left ? 'The next truck takes the lead.' : '') : e.why === 'cut' ? 'Its back wheels cut the corner.' : e.why === 'edge' ? 'The edge broke off under it.' : 'You ran too close to the edge.', 3);
      } else if (!shown) return;
      else if (e.type === 'go') { if (!s.splits.length && s.clock < 0.1) SOUND.go(); }
      else if (e.type === 'crumble') {
        SOUND.crumble();
        var p = road.points[e.road], k = (e.right ? 1 : -1) * (road.wide + 3);
        for (i = 0; i < 3; i++) puff(p.x - Math.sin(p.a) * k, p.y + Math.cos(p.a) * k, 1.1, D.LOOKS[road.look].lip);
      } else if (e.type === 'split' && best && best.splits[e.n] && s.trucks.length === s.count) {
        var gap = e.time - best.splits[e.n];
        SOUND.split(gap < 0); say(gapText(gap), gap < 0 ? 'Ahead of your best' : 'Behind your best', 1.6, gap < 0);
      } else if (e.type === 'end') { if (s.over === 'clean') SOUND.won(); else if (s.trucks.length) SOUND.done(); showIn = s.over === 'lost' ? 1.3 : 1; }
    });
  }

  var held = {}, pointer = null, usingMouse = false, steerId = null, brakeId = null, anchor = 0, slide = 0;
  var aimed = false; // The mouse steers once it has moved, not from wherever Start was clicked.
  function letGo() { held = {}; steerId = brakeId = null; slide = 0; pointer = null; aimed = false; controls(); }
  function controls() { $('knob').style.transform = 'translateX(' + slide * Math.max(0, $('pad').clientWidth / 2 - 30) + 'px)'; $('brake').classList.toggle('on', brakeId !== null); }
  function steer() {
    var left = held.KeyA || held.ArrowLeft, right = held.KeyD || held.ArrowRight;
    s.brake = !!(held.Space || held.ArrowDown || held.KeyS || brakeId !== null || (usingMouse && pointer && pointer.down));
    s.input = (right ? 1 : 0) - (left ? 1 : 0);
    if (PAD.down(6) || (PAD.down(0) && braking)) s.brake = true;
    var lean = PAD.stick.x;
    if (steerId !== null) s.input = slide;
    else if (lean) s.input = (lean < 0 ? -1 : 1) * Math.pow(Math.abs(lean), 1.3); // Gentler near the middle, for long bends.
    else if (usingMouse && aimed && pointer && cam && !left && !right) {
      // Towards the pointer.
      var x = cam.x + (pointer.x - cam.cx) / cam.k - s.x, y = cam.y + (pointer.y - cam.cy) / cam.k - s.y;
      if (Math.hypot(x, y) > 26) { var turn = SIM.wrap(Math.atan2(y, x) - s.dir); s.input = Math.abs(turn) > 2.8 ? 0 : Math.max(-1, Math.min(1, turn * 1.7)); }
    }
  }

  function update(dt) {
    owed += dt;
    while (owed > 1 / 60) {
      owed -= 1 / 60;
      if (driver) driver.drive(s); else steer();
      s.step(1 / 60);
      if (state === 'playing' && !s.over && s.wait <= 0 && s.clock * 10 >= trail.length / 3) trail.push(Math.round(s.x), Math.round(s.y), Math.round(s.pose(s.trucks[0]).a * 100));
      news();
    }
    var speed = s.speed / SIM.TOP, wide = s.scrape > 0;
    s.trucks.forEach(function (t) { if (Math.random() < dt * (3 + speed * 14)) { var p = s.pose(t); puff(p.rx, p.ry, 0.8 + speed * 0.5); } });
    if ((s.skid > 0.3 || wide) && s.trucks.length && Math.random() < dt * 40) { var h = s.pose(s.trucks[0]); puff(h.rx, h.ry, 1.3); }
    s.wrecks.forEach(function (w, i) { if (w.age > D.FALL && i >= landed) { landed = i + 1; if (state === 'playing') SOUND.land(); for (var n = 0; n < 10; n++) puff(w.x + w.ox * 60, w.y + w.oy * 60 + 26, 2); } });
    if (state !== 'playing') return;
    if (s.risks().some(function (r) { return r.hang > s.slack(); }) && !s.over) {
      SOUND.warn();
      if (!hinted && road.id === 'grade') { hinted = true; say('Too tight', 'Hold the brake until the long truck is round.', 2.6); }
    }
    SOUND.frame(speed, s.brake, s.skid, Math.min(1, s.scrape / 8), road.look === 'winter');
    if (bannerFor > 0 && (bannerFor -= dt) <= 0) $('banner').hidden = true;
    hud();
    if (showIn && (showIn -= dt) <= 0) { showIn = 0; finish(); }
  }

  // Keep the whole convoy in view, and look ahead of it.
  function focus() {
    if (!s.trucks.length) { var w = s.wrecks[s.wrecks.length - 1]; return { x: w.x, y: w.y }; }
    var a = s.pose(s.trucks[0]), b = s.pose(s.trucks[s.trucks.length - 1]), ahead = s.speed * 0.55;
    return { x: a.x * 0.66 + b.x * 0.34 + Math.cos(s.dir) * ahead, y: a.y * 0.66 + b.y * 0.34 + Math.sin(s.dir) * ahead };
  }
  function ghost() {
    if (!best || state !== 'playing') return null;
    var at = s.clock * 10, i = Math.floor(at), f = at - i, p = best.path, j = i * 3;
    if (j + 5 >= p.length) return null;
    var turn = SIM.wrap((p[j + 5] - p[j + 2]) / 100);
    return { x: p[j] + (p[j + 3] - p[j]) * f, y: p[j + 1] + (p[j + 4] - p[j + 1]) * f, a: p[j + 2] / 100 + turn * f };
  }
  function draw(dt) {
    if (!s || !W) return;
    var to = focus(), k = Math.max(0.74, Math.min(2.2, room.w / 440, room.h / 430)), ease = cam ? 1 - Math.exp(-(dt || 0) * 3.2) : 1;
    if (!cam) cam = { x: to.x, y: to.y };
    cam.x += (to.x - cam.x) * ease; cam.y += (to.y - cam.y) * ease;
    cam.k = k; cam.cx = room.x + room.w / 2; cam.cy = room.y + room.h / 2;
    D.scene(ctx, { w: W, h: H, dpr: dpr, k: k, x: cam.x, y: cam.y, cx: cam.cx, cy: cam.cy }, road, s, { clock: clock, ghost: ghost(), puffs: puffs, pops: pops });
  }

  function tick(now) {
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    if (!PAD.stick.x && !PAD.stick.y) rested = true;
    var moving = state !== 'paused' && !(state === 'menu' && still.matches);
    if (moving) {
      clock += dt;
      update(dt);
      puffs = puffs.filter(function (p) { return (p.age += dt * 1.5) < 1; });
      if (state === 'menu' && (s.over && !s.speed)) preview();
      draw(dt);
    }
    requestAnimationFrame(tick);
  }

  // ---------- Input ----------

  // The left two thirds of the screen steer and the right third brakes. Steering starts wherever the thumb lands.
  var REACH = 58;
  view.addEventListener('pointerdown', function (e) {
    if (state !== 'playing') return;
    SOUND.wake();
    if (e.pointerType === 'mouse') { if (e.button === 0) { usingMouse = aimed = true; pointer = { x: e.clientX, y: e.clientY, down: true }; try { view.setPointerCapture(e.pointerId); } catch (err) {} } return; }
    usingMouse = false;
    if (e.clientX > W * 0.66) { if (brakeId === null) brakeId = e.pointerId; } else if (steerId === null) { steerId = e.pointerId; anchor = e.clientX; slide = 0; }
    try { view.setPointerCapture(e.pointerId); } catch (err) {}
    controls();
  });
  view.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'mouse') { 
      if (!pointer) pointer = { x0: e.clientX, y0: e.clientY, down: false };
      pointer.x = e.clientX; pointer.y = e.clientY;
      if (Math.hypot(pointer.x - pointer.x0, pointer.y - pointer.y0) > 12) aimed = true;
      return;
    }
    if (e.pointerId !== steerId) return;
    // The middle follows a thumb that slides too far, so turning back is always quick.
    anchor = Math.max(e.clientX - REACH, Math.min(e.clientX + REACH, anchor));
    slide = (e.clientX - anchor) / REACH; controls();
  });
  function lift(e) {
    if (e.pointerType === 'mouse') { if (pointer) pointer.down = false; return; }
    if (e.pointerId === steerId) { steerId = null; slide = 0; }
    if (e.pointerId === brakeId) brakeId = null;
    controls();
  }
  view.addEventListener('pointerup', lift);
  view.addEventListener('pointercancel', lift);
  root.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  var DRIVE = { KeyA: 1, ArrowLeft: 1, KeyD: 1, ArrowRight: 1, KeyS: 1, ArrowDown: 1, Space: 1, KeyW: 1, ArrowUp: 1 };
  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape') { pause(); return; } // Never leaves the game.
    if (e.code === 'KeyM') { if (!e.repeat) toggleSound(); return; }
    if (e.code === 'KeyP') { if (!e.repeat) { if (state === 'playing') pause(); else if (state === 'paused') resume(); } return; }
    if (e.code === 'KeyR') { if (!e.repeat && state !== 'menu') begin(); return; }
    var onButton = /^(BUTTON|A)$/.test(e.target.tagName);
    if (state !== 'playing') {
      if (e.code === 'Space' && !onButton) { e.preventDefault(); if (!e.repeat) go(); }
      if (e.code === 'Enter' || e.code === 'Space') usingMouse = false;
      if (state === 'menu' && /^Arrow(Left|Right)$/.test(e.code)) {
        e.preventDefault();
        choose(SIM.ROADS[(SIM.ROADS.indexOf(road) + (e.code === 'ArrowRight' ? 1 : SIM.ROADS.length - 1)) % SIM.ROADS.length]);
      }
      return;
    }
    if (!DRIVE[e.code]) return;
    if (e.code === 'Space' && onButton) return;
    e.preventDefault(); held[e.code] = true; usingMouse = false;
  });
  window.addEventListener('keyup', function (e) { held[e.code] = false; });

  // Controllers. The stick steers, A or the left trigger brakes, and on a panel the stick moves between buttons.
  var told = false, rested = true, calm = 0;
  var braking = false; // A brakes only if it was pressed on the road, not if it's still down from pressing Start.
  function padPress(i) {
    var now = performance.now();
    SOUND.wake();
    if (i === 0) braking = state === 'playing';
    // Someone still hammering the brake shouldn't skip the end screen, so wait until they stop.
    if (state === 'over' && now < calm) { calm = Math.max(calm, now + 400); return true; }
    if (i === 8) toggleSound();
    else if (i === 3) { if (state !== 'menu') begin(); }
    else if (i === 9) { if (state === 'playing') pause(); else go(); }
    else if (state === 'playing') return true;
    else if (i === 1) { if (state === 'paused') resume(); else if (state === 'over') menu(); else panel.querySelector('a').click(); }
    else if (i === 0) (choices().indexOf(document.activeElement) < 0 ? $('again') : document.activeElement).click();
    return true;
  }
  function choices() { return [].filter.call(panel.querySelectorAll('button, a'), function (e) { return e.getBoundingClientRect().width; }); }
  PAD.start({
    // A stick still held over from the last bend does nothing until it has been let go.
    choices: function () { return state === 'playing' || !rested ? null : choices(); },
    first: function () { return $('again'); },
    press: padPress,
    change: function () { if (PAD.using()) { usingMouse = false; SOUND.wake(); } },
    lost: function () { pause('Controller unplugged.'); }
  });
  // Moving onto a road picks it, and A then starts it. Coming from below lands on the picked one, and leaving lands on Start.
  panel.addEventListener('focusin', function (e) {
    if (!PAD.using() || state !== 'menu' || !e.relatedTarget) return;
    var from = $('roads').contains(e.relatedTarget), to = [].indexOf.call($('roads').children, e.target);
    if (to >= 0 && !from) $('roads').children[SIM.ROADS.indexOf(road)].focus();
    else if (to >= 0) choose(SIM.ROADS[to]);
    else if (from && e.target !== $('again')) $('again').focus();
  });

  function choose(r) { road = r; preview(); tiles(); }
  SIM.ROADS.forEach(function (r) {
    var b = document.createElement('button'), c = document.createElement('canvas'), note = document.createElement('small');
    b.type = 'button'; c.width = 280; c.height = 350;
    b.appendChild(c); b.appendChild(document.createTextNode(r.name)); b.appendChild(note);
    D.map(c, r);
    b.addEventListener('click', function () { if (PAD.using() && r === road) begin(); else choose(r); });
    $('roads').appendChild(b);
  });

  function toggleSound() { SOUND.mute(!SOUND.muted()); $('mute').setAttribute('aria-pressed', SOUND.muted()); }
  if (window.CONVOY_MUSIC) CONVOY_MUSIC.start({
    game: 'switchback', muted: SOUND.muted, mute: toggleSound, pause: pause,
    level: function () { return state === 'playing' ? 1 : state === 'over' ? 0.5 : 0; }
  });
  $('mute').setAttribute('aria-pressed', SOUND.muted());
  $('mute').addEventListener('click', toggleSound);
  $('pause').addEventListener('click', function () { pause(); });
  $('retry').addEventListener('click', begin);
  $('again').addEventListener('click', function (e) { usingMouse = e.detail > 0 && !touch.matches; go(); });
  $('restart').addEventListener('click', begin);
  $('pick').addEventListener('click', menu);
  $('next').addEventListener('click', function () { road = SIM.ROADS[SIM.ROADS.indexOf(road) + 1]; begin(); });
  // A clicked button gives the keyboard back to the road.
  root.addEventListener('pointerup', function () { setTimeout(function () { if (state === 'playing' && document.activeElement !== view) view.focus({ preventScroll: true }); }, 0); });

  function shareWith(id, task) {
    var b = $(id), label = b.textContent;
    b.addEventListener('click', function () {
      function say(words) { if (!words) return; b.textContent = words; clearTimeout(b.timer); b.timer = setTimeout(function () { b.textContent = label; }, 2000); }
      task().then(say, function () { say('Didn’t work'); });
    });
  }
  if (touch.matches) $('share-picture').textContent = 'Share picture';
  shareWith('share-text', function () { return SHARE.shareText(run, touch.matches); });
  shareWith('share-picture', function () { return (photo || (photo = takePhoto())).then(function (blob) { return SHARE.sharePicture(blob, run, touch.matches); }); });

  window.addEventListener('blur', function () { pause(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) { pause(); SOUND.quiet(); } });
  document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement) pause(); });
  window.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe($('stage'));
  if (document.fonts) document.fonts.load('700 20px Rokkitt').catch(function () {});
  menu();
  requestAnimationFrame(tick);
  // For testing.
  window.SWITCHBACK_GAME = { sim: function () { return s; }, state: function () { return state; }, cam: function () { return cam; }, ghost: ghost, drive: function (options) { driver = options ? new SIM.Driver(options) : null; } };
})();
