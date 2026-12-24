// Winch Out: input, screens, camera and the frame loop. The physics and rules are in sim.js and the pictures in draw.js.
(function () {
  'use strict';
  // The game works without the high scores.
  var SCORES = window.CONVOY_SCORES || ['start', 'finish', 'drop', 'pad', 'choices'].reduce(function (o, name) { o[name] = function () {}; return o; }, {});
  var SIM = window.WINCH_SIM, TRAILS = window.WINCH_TRAILS, D = window.WINCH_DRAW, SOUND = window.WINCH_SOUND, SHARE = window.WINCH_SHARE, PAD = window.CONVOY_PAD;
  var $ = function (id) { return document.getElementById(id); };
  var root = $('game'), view = $('view'), panel = $('panel'), map = $('map');
  var touch = window.matchMedia('(hover: none) and (pointer: coarse)'), still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var s = null, trail = TRAILS[0], state = 'menu', last = 0, owed = 0, clock = 0, endedAt = 0, ending = 0, dpr = 1;
  var cam = { x: 0, y: 0, k: 40, cy: 300 }, tipTall = 0, room = { x: 0, y: 0, w: 1, h: 1 }, pan = { x: 0, y: 0 }, drag = null, faced = 1;
  var held = {}, targets = [], choice = '', looked = 0, puffs = [], told = {}, tipFor = 0, warned = {}, quiet = 0;
  var soft = {}, rest = {}, looking = false, mashed = 0, saying = '';

  var kept = {}; // Where scores live when the browser blocks storage.
  function read(key) { try { return +localStorage.getItem('winch-out-' + key) || kept[key] || 0; } catch (e) { return kept[key] || 0; } }
  function save(key, value) { kept[key] = value; try { localStorage.setItem('winch-out-' + key, value); } catch (e) {} }
  function text(id, value) { if ($(id).textContent !== String(value)) $(id).textContent = value; }

  // ---------- Fitting the view ----------

  function resize() {
    var w = root.clientWidth, h = root.clientHeight, r = $('stage').getBoundingClientRect(), f = document.querySelector('footer').getBoundingClientRect();
    if (!w || !h) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    view.width = Math.round(w * dpr); view.height = Math.round(h * dpr);
    // On a phone on its side the controls sit in the corners, so the middle is free further down.
    var low = h <= 520 && w > h ? f.height - 62 : f.width > 850 ? f.height * 0.35 : 0;
    room = { w: w, h: Math.max(80, r.height + low), y: r.top };
    map.width = Math.max(1, Math.round(map.clientWidth * dpr)); map.height = Math.max(1, Math.round(map.clientHeight * dpr));
    aim(1);
  }
  // Keeps the truck being driven, and whatever it is or could be hooked to, in view.
  function aim(ease) {
    var t = s.trucks[s.active].body, c = s.cable(), end = null, tip = state !== 'menu' && !$('tip').hidden && room.h < 420 ? Math.min(tipTall + 14, room.h * 0.36) : 0, tall = room.h - tip, cy = room.y + tip + tall * 0.52, k = SIM.clamp(Math.min(room.w / 15, tall / (tip ? 5 : 6)), 20, 84);
    if (Math.abs(t.vx) > 0.5) faced = t.vx > 0 ? 1 : -1;
    if (state === 'menu') { var m = s.trucks[1].body; t = m; faced = 0; }
    if (state !== 'menu') { if (c) { var e = s.ends(c); end = c.from === s.active ? e[1] : e[0]; } else if (targets[chosen()] && (choice || targets[chosen()].ahead || Math.abs(t.vx) < 0.4)) end = targets[chosen()].at; }
    var x0 = t.x - 3.6 + Math.min(0, faced * 2.4), x1 = t.x + 3.6 + Math.max(0, faced * 2.4), y0 = t.y - 1.5, y1 = t.y + 1.7;
    if (end) { x0 = Math.min(x0, end[0] - 1.3); x1 = Math.max(x1, end[0] + 1.3); y0 = Math.min(y0, end[1] - 0.8); y1 = Math.max(y1, end[1] + 1); }
    k = Math.max(16, Math.min(k, room.w * 0.98 / (x1 - x0), tall * 0.92 / (y1 - y0)));
    var half = room.w / 2 / k, x = SIM.clamp((x0 + x1) / 2 + pan.x, half - 5, s.trail.end + 5 - half), y = (y0 + y1) / 2 + pan.y;
    cam.k += (k - cam.k) * ease; cam.x += (x - cam.x) * ease; cam.y += (y - cam.y) * ease; cam.cy += (cy - cam.cy) * ease;
  }

  // ---------- Screens ----------

  // Anonymous counts, to learn where people stop. See the README.
  function stats(what, a, b) { var c = window.CONVOY_STATS; if (c && c[what]) c[what](a, b); }
  // How far the last truck has got, in tens. A run left after a roll says so.
  function soFar() {
    var last = Math.min.apply(null, s.trucks.map(function (t) { return t.body.x; })), from = Math.min.apply(null, trail.starts);
    return { through: Math.floor(SIM.clamp((last - from) / (trail.finish - from), 0, 1) * 10) * 10, rewinds: s.rewinds, by: s.over === 'rolled' ? 'rolled' : undefined };
  }
  function fresh() {
    s = new SIM.Sim(trail); held = {}; targets = []; choice = ''; puffs = []; told = {}; warned = {}; owed = 0; pan = { x: 0, y: 0 }; drag = null; quiet = 0; ending = 0; faced = 1; rest = { drive: true, reel: true };
    $('tip').hidden = true;
  }
  function begin() {
    stats('end', 'restarted');
    fresh(); stats('start', { level: TRAILS.indexOf(trail) + 1 }, soFar); state = 'playing'; root.classList.remove('menu', 'done'); panel.hidden = true;
    SCORES.start({ board: 'winch-out-' + trail.id, time: true, read: function () { return s.time * 100; } });
    look(); resize(); hud(); view.focus({ preventScroll: true });
  }
  function show(title, note, main) {
    $('title').textContent = title; $('note').textContent = note; $('main').textContent = main;
    $('trails').hidden = $('share').hidden = $('again').hidden = $('pick').hidden = $('sums').hidden = true;
    $('keys').hidden = state === 'over' || state === 'rolled';
    panel.hidden = false; panel.scrollTop = 0;
    $('main').focus({ preventScroll: true });
  }
  function menu() {
    stats('end', 'left');
    SCORES.drop();
    fresh(); state = 'menu'; root.classList.add('menu'); root.classList.remove('done');
    resize();
    show('Winch Out', 'Get all three trucks over the pass. Drive what you can, winch what you can’t, and don’t roll one.', 'Start');
    $('trails').hidden = false; tiles();
  }
  function pause() {
    if (state !== 'playing') return;
    if (s.over) return; // The end screen is about to show.
    state = 'paused'; SOUND.quiet(); release();
    show('Paused', trail.name + ', ' + SHARE.clock(s.time) + ' so far', 'Keep driving');
    $('again').hidden = $('pick').hidden = false;
  }
  function resume() { state = 'playing'; panel.hidden = true; root.classList.remove('done'); last = 0; view.focus({ preventScroll: true }); }

  var run = null, photo = null;
  function medals() { return TRAILS.map(function (t) { return SIM.clamp(read('marks-' + t.id), 0, 3); }); }
  function finish() {
    stats('end', 'won');
    SCORES.finish(s.time * 100);
    var r = s.result(), best = read('best-' + trail.id), record = r.score > best, n = TRAILS.indexOf(trail);
    state = 'over'; endedAt = performance.now(); SOUND.quiet(); root.classList.add('done');
    if (record) save('best-' + trail.id, r.score);
    save('marks-' + trail.id, Math.max(read('marks-' + trail.id), r.marks));
    save('best', TRAILS.reduce(function (sum, t) { return sum + read('best-' + t.id); }, 0));
    $('tip').hidden = true;
    show('Over the pass!', trail.name + ' in ' + SHARE.clock(r.time) + '. ' + (record ? 'That’s a new high score!' : 'The high score is ' + best.toLocaleString() + '.'), n < TRAILS.length - 1 ? 'Next trail' : 'Play again');
    var rows = [['Three trucks over', 3000], ['Time (aim for ' + SHARE.clock(trail.par) + ')', r.quick], [s.rewinds ? s.rewinds + (s.rewinds > 1 ? ' rewinds' : ' rewind') : 'No rewinds', r.clean], ['Score', r.score]];
    $('sums').textContent = '';
    rows.forEach(function (row, i) {
      ['dt', 'dd'].forEach(function (tag, j) { var el = document.createElement(tag); el.textContent = j ? row[1].toLocaleString() : row[0]; if (i === 3) el.className = 'all'; $('sums').appendChild(el); });
    });
    $('sums').hidden = false; $('again').hidden = n === TRAILS.length - 1; $('pick').hidden = false; $('share').hidden = false;
    var mine = run = { score: r.score, time: r.time, rewinds: s.rewinds, trail: trail.name, record: record, marks: medals() };
    $('recap').textContent = SHARE.text(run).split('\n')[2];
    photo = null;
    // Ready before it is asked for: phones only share straight from a tap.
    setTimeout(function () { if (state === 'over' && run === mine) photo = snap(); }, 300);
  }
  // All three trucks past the flag, for sharing.
  function snap() {
    var c = document.createElement('canvas'), xs = s.trucks.map(function (t) { return t.body.x; }), lo = Math.min.apply(null, xs.concat(trail.finish)) - 3, hi = Math.max.apply(null, xs) + 3, k = Math.min(1200 / (hi - lo), 75), x = (lo + hi) / 2;
    c.width = 1200; c.height = 490;
    x = SIM.clamp(x, 600 / k - 5, trail.end + 5 - 600 / k);
    D.scene(c, 1, { x: x, y: s.ground.height(x) + 1.2, k: k, cy: 270 }, s, { still: true });
    return SHARE.picture(c, run);
  }
  function rolled() {
    state = 'rolled'; endedAt = performance.now(); SOUND.quiet(); release(); $('tip').hidden = true; root.classList.add('done');
    show(SIM.TRUCKS[s.rolled].name + ' rolled over', 'Rewind a few seconds and try it slower, or with the cable. Each rewind costs up to 250 points.', 'Rewind');
    $('again').hidden = $('pick').hidden = false;
  }
  function wideScreen() {
    // Phones get the whole screen. A mouse needs no such thing.
    if (touch.matches && root.requestFullscreen && !document.fullscreenElement) try { root.requestFullscreen().catch(function () {}); } catch (e) {}
  }
  function go() {
    SOUND.wake();
    if (state === 'paused') { resume(); return; }
    if ((state === 'over' || state === 'rolled') && performance.now() - endedAt < 500) return;
    wideScreen();
    if (state === 'rolled') { resume(); rewind(); return; }
    if (state === 'over') { var n = TRAILS.indexOf(trail); if (n < TRAILS.length - 1) trail = TRAILS[n + 1]; }
    begin();
  }
  function tiles() {
    [].forEach.call($('trails').children, function (b, i) {
      var best = read('best-' + TRAILS[i].id);
      b.setAttribute('aria-pressed', TRAILS[i] === trail);
      b.querySelector('small').textContent = best ? 'Best ' + best.toLocaleString() : TRAILS[i].note;
    });
  }

  // ---------- Playing ----------

  // A tip that names a button has words for each way of playing.
  function worded(tip) { return typeof tip === 'string' ? tip : PAD.using() ? tip.pad.replace(/\{(\d)\}/g, function (all, i) { return button(i); }) : touch.matches ? tip.touch : tip.text; }
  function say(words, time) { saying = words; text('tip', worded(words)); $('tip').hidden = false; tipFor = time || 9; tipTall = $('tip').offsetHeight; }
  // Said once in a while, when it would help.
  function warn(key, words) { if (s.time < (warned[key] || 0) || !$('tip').hidden) return; warned[key] = s.time + 45; say(words, 6); }

  function key(t) { return t.tree >= 0 ? 'tree' + t.tree : 'truck' + t.truck; }
  function look() { targets = s.over ? [] : s.targets(); targets.forEach(function (t) { t.path = s.pathOf(t); }); }
  function chosen() { for (var i = 0; i < targets.length; i++) if (key(targets[i]) === choice) return i; return 0; }
  function hook(index) {
    if (state !== 'playing' || s.over) return;
    SOUND.wake();
    if (s.cable()) s.detach();
    else {
      look();
      if (!targets.length) { SOUND.no(); warn('reach', 'Nothing in reach. Drive closer to a tree or a truck.'); return; }
      s.attach(targets[index === undefined ? chosen() : index]);
      if (touch.matches && navigator.vibrate) navigator.vibrate(12);
    }
    choice = ''; look(); hud();
  }
  function other() { if (state === 'playing' && targets.length > 1) { choice = key(targets[(chosen() + 1) % targets.length]); SOUND.pick(); hud(); } }
  function pick(i) {
    if (state !== 'playing' || s.over || !s.pick(i)) return;
    release(); pan = { x: 0, y: 0 }; choice = ''; faced = 1; SOUND.wake(); SOUND.pick(); look(); hud();
  }
  function rewind() {
    if (state !== 'playing') return;
    s.rewind(5); release(); puffs = []; pan = { x: 0, y: 0 }; ending = 0; SOUND.rewind(); choice = ''; look(); hud();
  }
  function release() { held = {}; soft = {}; rest = { drive: true, reel: true }; ['gas', 'brake', 'in', 'out'].forEach(function (id) { $(id).classList.remove('down'); }); if (s) s.input = { gas: 0, reel: 0 }; }
  // How hard a control is held, from 0 to 1. Only a controller can hold one halfway.
  function on(what) { var most = 0; for (var k in held) if (held[k] === what) most = Math.max(most, k in soft ? soft[k] : 1); return most; }
  function press(by, what) {
    if (state !== 'playing') return;
    SOUND.wake(); held[by] = what; $(what).classList.add('down');
    if (what === 'gas' || what === 'brake') pan = { x: 0, y: 0 };
    if ((what === 'in' || what === 'out') && !s.cable()) warn('hook', 'Hook the cable to something first.');
  }
  function lift(by) { var what = held[by]; delete held[by]; if (what && !on(what)) $(what).classList.remove('down'); }

  function puff(x, y, r, color, solid, vx, vy) { if (puffs.length < 120) puffs.push({ x: x, y: y, r: r, color: color, solid: solid, vx: vx || 0, vy: vy || 0.5, age: 0 }); }

  function news() {
    s.events.splice(0).forEach(function (e) {
      if (e.type === 'hook') SOUND.hook();
      else if (e.type === 'unhook') SOUND.unhook(SIM.clamp((e.pull || 0) / SIM.PULL, 0, 1));
      else if (e.type === 'knock') { SOUND.knock(e.force); if (touch.matches && navigator.vibrate) navigator.vibrate(15); }
      else if (e.type === 'home') { SOUND.home(); var left = s.trucks.filter(function (t) { return !t.home; }).length; if (left) say(left > 1 ? 'One over. Two to go.' : 'Two over. One to go.', 4); }
      else if (e.type === 'rolled') { SOUND.rolled(); ending = 1.3; if (touch.matches && navigator.vibrate) navigator.vibrate([60, 40, 120]); }
      else if (e.type === 'won') { SOUND.won(); ending = 1.5; $('tip').hidden = true; }
    });
  }

  function advise() {
    var t = s.trucks[s.active], c = s.cable(), i;
    trail.tips.forEach(function (tip, n) { if (!told[n] && t.body.x + 2.5 > tip.x) { told[n] = true; say(tip, 11); } });
    if (Math.abs(t.body.a) > 1.05 && !s.over) warn('lean', 'Careful, that’s steep! Let off, or hold it on the cable.');
    if (c && c.stall > 1.5) warn('stall', 'The winch can’t pull any harder. Help with the gas, or hook somewhere higher.');
    if (c && c.truck >= 0 && s.input.reel > 0 && c.pull > 5000) { i = s.gives(c) === c.from ? c.truck : c.from; if (Math.abs(s.trucks[i].body.vx) > 0.35 && s.trucks[i].slip.some(function (v) { return Math.abs(v) > 0.3; })) warn('slide', SIM.TRUCKS[i].name + ' is sliding. Hook it to a tree first, then pull.'); }
    var spun = s.input.gas && !c && Math.abs(t.body.vx) < 0.3 && t.slip.some(function (v) { return Math.abs(v) > 1; });
    quiet = spun ? quiet + 1 / 60 : 0;
    if (quiet > 2) warn('spin', targets.length ? 'Just spinning. Hook the cable to something and reel in.' : 'Just spinning. Back up and take a run at it, or bring another truck to pull.');
  }

  function dust(dt) {
    var L = D.LOOKS[trail.look];
    s.trucks.forEach(function (t) {
      t.wheels.forEach(function (w, k) {
        var slip = Math.abs(t.slip[k]), v = Math.hypot(w.vx, w.vy), mud = t.mud[k] > 0.15;
        if (t.ground[k] <= 0) return;
        if (Math.random() < dt * (slip > 0.8 ? 14 : v > 1 ? 4 : 0)) {
          if (mud) puff(w.x - 0.3 * Math.sign(t.slip[k] || 1), w.y, 0.06 + Math.random() * 0.07, L.mud, true, -Math.sign(t.slip[k]) * (1 + Math.random() * 2), 2 + Math.random() * 2);
          else puff(w.x + (Math.random() - 0.5) * 0.4, w.y - 0.45, 0.08 + Math.random() * 0.1 + Math.min(0.08, slip * 0.03), '', false, -Math.sign(t.slip[k]) * 0.4, 0.5);
        }
      });
    });
    puffs.forEach(function (p) { p.x += p.vx * dt; p.y += p.vy * dt; if (p.solid) p.vy -= 9 * dt; });
  }

  function update(dt) {
    var fast = window.WINCH_GAME.speed;
    owed = Math.min(owed + dt * fast, 0.1 * fast);
    while (owed >= 1 / 60) {
      if (window.WINCH_GAME.each) window.WINCH_GAME.each();
      s.input.gas = s.over ? 0 : on('gas') - on('brake');
      s.input.reel = s.over || !s.cable() ? 0 : on('in') - on('out');
      s.step(); owed -= 1 / 60; if (!s.over) advise(); news();
    }
    if (ending > 0 && (ending -= dt) <= 0) { if (s.over === 'won') { finish(); return; } if (s.over === 'rolled') { rolled(); return; } }
    if ((looked -= dt) <= 0) { looked = 0.12; look(); }
    if (tipFor > 0 && (tipFor -= dt) <= 0) $('tip').hidden = true;
    var t = s.trucks[s.active], c = s.cable();
    SOUND.frame({ gas: Math.abs(t.gas) * (t.free ? 0.3 : 1), work: Math.min(1, Math.abs(Math.sin(t.body.a)) + (c ? c.pull / SIM.PULL : 0)), spin: Math.min(1.2, Math.abs(t.wheels[0].w) * SIM.R / SIM.TOP), speed: Math.hypot(t.body.vx, t.body.vy),
      slip: Math.max(Math.abs(t.slip[0]), Math.abs(t.slip[1])), mud: t.mud[0] + t.mud[1] > 0.2, snow: trail.look === 'snow', reel: s.input.reel, strain: c ? SIM.clamp(c.pull / SIM.PULL, 0, 1) : 0 });
    dust(dt); hud();
  }

  function hud() {
    var c = s.cable(), far = s.trucks.filter(function (t) { return t.home; }).length;
    text('time', SHARE.clock(s.time)); text('over', far + '/3'); text('count', s.rewinds);
    text('hookword', c ? 'Unhook' : targets.length ? (targets[chosen()].tree >= 0 ? 'Hook tree' : 'Hook ' + SIM.TRUCKS[targets[chosen()].truck].name) : 'Out of reach');
    $('hook').setAttribute('aria-disabled', !c && !targets.length); // Still works, as a truck may have just come into reach.
    $('hook').dataset.at = targets.length ? targets[chosen()].tree + ' ' + targets[chosen()].truck : '';
    $('in').disabled = $('out').disabled = !c;
    [].forEach.call($('trucks').children, function (b, i) { b.setAttribute('aria-pressed', i === s.active); b.classList.toggle('home', s.trucks[i].home); text('side' + i, i === s.active ? '' : button(i === (s.active + 1) % 3 ? 5 : 4)); });
  }

  function draw() {
    var more = { puffs: puffs, still: still.matches };
    D.clock(still.matches ? 0 : clock);
    if (state === 'playing' || state === 'paused') {
      var c = s.cable();
      if (!s.over) { more.active = s.trucks[s.active]; if (!c) { more.targets = targets; more.chosen = chosen(); more.line = Math.abs(more.active.body.vx) < 0.6; } }
      if (c && c.truck >= 0 && c.pull > 1500) {
        var g = s.gives(c), a = g === c.from ? c.truck : c.from;
        if (!s.trucks[a].free && a !== s.active || a === s.active && !s.input.gas) { more.holding = {}; more.holding[a] = s.trucks[g].body.x > s.trucks[a].body.x ? 1 : -1; }
      }
    }
    D.scene(view, dpr, cam, s, more);
    if (state !== 'menu') D.map(map, dpr, s, s.active);
  }

  function tick(now) {
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    if (PAD.using()) lean(dt);
    if (state === 'playing') update(dt);
    if (state !== 'paused') {
      clock += dt;
      puffs = puffs.filter(function (p) { return (p.age += dt * (p.solid ? 1.1 : 1.4)) < 1; });
      aim(1 - Math.exp(-dt * 3.2));
    }
    draw();
    requestAnimationFrame(tick);
  }

  // ---------- Input ----------

  var KEYS = { ArrowRight: 'gas', KeyD: 'gas', ArrowLeft: 'brake', KeyA: 'brake', ArrowUp: 'in', KeyW: 'in', ArrowDown: 'out', KeyS: 'out' };
  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape') { pause(); return; } // Never leaves the game.
    if (e.code === 'KeyM' && !e.repeat) { toggleSound(); return; }
    if (e.code === 'KeyP' && !e.repeat) { if (state === 'playing') pause(); else if (state === 'paused') resume(); return; }
    var onButton = /^(BUTTON|A)$/.test(e.target.tagName);
    if (state !== 'playing') { if (e.code === 'Space' && !onButton) { e.preventDefault(); if (!e.repeat) go(); } return; }
    if (KEYS[e.code]) { e.preventDefault(); if (!e.repeat) press(e.code, KEYS[e.code]); return; }
    if (e.code === 'Space' && !onButton) { e.preventDefault(); if (!e.repeat) hook(); return; }
    if (e.repeat) return;
    if (/^(Digit|Numpad)[1-3]$/.test(e.code)) pick(e.code.slice(-1) - 1);
    else if (e.code === 'KeyX') other();
    else if (e.code === 'KeyR') rewind();
  });
  window.addEventListener('keyup', function (e) { lift(e.code); });

  // Pedals and the winch work for as long as they are held, each with its own finger.
  ['gas', 'brake', 'in', 'out'].forEach(function (id) {
    var b = $(id);
    b.addEventListener('pointerdown', function (e) { if (e.button || b.disabled) return; e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (err) {} press('p' + e.pointerId, id); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (type) { b.addEventListener(type, function (e) { lift('p' + e.pointerId); }); });
    // Space or Enter on a focused button works too.
    b.addEventListener('keydown', function (e) { if ((e.code === 'Space' || e.code === 'Enter') && !b.disabled) { e.preventDefault(); if (!e.repeat) press(e.code, id); } });
  });

  // Controllers. The shared helper in assets/pad.js reads the buttons and moves between them on panels.
  var SIDES = { RT: { 4: 'LB', 5: 'RB', 6: 'LT' }, R2: { 4: 'L1', 5: 'R1', 6: 'L2' }, ZR: { 4: 'L', 5: 'R', 6: 'ZL' } }; // The helper has no names for these.
  function button(i) { return $('keys').querySelector('[data-pad="' + i + '"], [data-side="' + i + '"]').textContent; }
  function choices() { return state === 'playing' ? null : [].filter.call(panel.querySelectorAll('button, a'), function (b) { return !b.disabled && b.offsetWidth; }); }
  // One control for one hand: 'drive' or 'reel'. Whatever was held when a truck, a game or a panel changed has to be let go first.
  function hold(by, amount, more, less) {
    if (!amount) rest[by] = false;
    var what = !amount || rest[by] ? '' : amount > 0 ? more : less;
    soft[by] = Math.abs(amount);
    if (held[by] === what || !what && !held[by]) return;
    lift(by); if (what) press(by, what);
  }
  function lean(dt) {
    var x = PAD.stick.x, y = PAD.stick.y, right = 0, left = 0, rx = 0, ry = 0;
    try {
      [].forEach.call(navigator.getGamepads(), function (p) {
        if (!p || !p.connected) return;
        var b = p.buttons;
        if (b[7]) right = Math.max(right, b[7].value, b[7].pressed ? 0.5 : 0);
        if (b[6]) left = Math.max(left, b[6].value, b[6].pressed ? 0.5 : 0);
        if (Math.hypot(p.axes[2] || 0, p.axes[3] || 0) > 0.25) { rx = p.axes[2] || 0; ry = p.axes[3] || 0; }
      });
    } catch (e) {}
    if (state !== 'playing') { panel.scrollTop += ry * dt * 700; return; }
    // Triggers don't always return to zero either.
    var pull = (right > 0.08 ? right : 0) - (left > 0.08 ? left : 0);
    // A stick pushed into a corner drives and reels at once. One that is only a little off straight doesn't.
    hold('drive', pull || (Math.abs(x) > Math.abs(y) * 0.5 ? SIM.clamp(x * 1.4, -1, 1) : 0), 'gas', 'brake');
    hold('reel', Math.abs(y) > 0.3 && Math.abs(y) > Math.abs(x) * 0.5 ? -Math.sign(y) : 0, 'in', 'out');
    if (rx || ry) { looking = true; pan = { x: rx * 9, y: -ry * 4 }; }
    else if (looking) { looking = false; pan = { x: 0, y: 0 }; }
  }
  function padPress(i) {
    var now = performance.now();
    SOUND.wake();
    if (i === 8) { toggleSound(); return true; }
    if (state === 'playing') {
      if (i === 0) hook(); else if (i === 2) other(); else if (i === 3) rewind(); else if (i === 4) pick((s.active + 2) % 3); else if (i === 5) pick((s.active + 1) % 3); else if (i === 9) pause();
      return true;
    }
    // Buttons mashed in the final moment don't skip the result, however long it goes on.
    if ((state === 'over' || state === 'rolled') && (now - endedAt < 900 || now - mashed < 400)) { mashed = now; return true; }
    if (i === 9) go();
    else if (i === 1) { if (state === 'paused' || state === 'rolled') go(); else if (state === 'over') menu(); else panel.querySelector('a').click(); }
    else if (i === 0 && $('trails').contains(document.activeElement)) { document.activeElement.click(); $('main').focus(); return true; }
    return i !== 0;
  }
  PAD.start({
    choices: choices,
    first: function () { return $('main'); },
    press: padPress,
    change: function () {
      var side = SIDES[button(7)];
      if (side) [].forEach.call(document.querySelectorAll('[data-side]'), function (el) { el.textContent = side[el.dataset.side]; });
      if (!PAD.using()) { lift('drive'); lift('reel'); if (looking) { looking = false; pan = { x: 0, y: 0 }; } }
      resize(); hud(); // The buttons grow and shrink with their labels.
      if (!$('tip').hidden) say(saying, tipFor);
    },
    lost: pause
  });

  function at(x, y) { return [cam.x + (x - root.clientWidth / 2) / cam.k, cam.y - (y - cam.cy) / cam.k]; }
  // Tap a ring to hook to it, or a truck to drive it. Drag to look around.
  function tap(x, y, size) {
    var p = at(x, y), best = -1, near = size / cam.k;
    targets.forEach(function (t, i) { var d = Math.hypot(t.at[0] - p[0], t.at[1] - p[1]); if (d < near) { near = d; best = i; } });
    if (best >= 0 && !s.cable()) { hook(best); return; }
    s.trucks.forEach(function (t, i) { if (Math.abs(p[0] - t.body.x) < 2.2 && Math.abs(p[1] - t.body.y) < 1.3) pick(i); });
  }
  view.addEventListener('pointerdown', function (e) {
    if (state !== 'playing' || e.button || drag) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, far: false, pan: { x: pan.x, y: pan.y } };
    try { view.setPointerCapture(e.pointerId); } catch (err) {}
  });
  view.addEventListener('pointermove', function (e) {
    if (state === 'playing' && e.pointerType === 'mouse' && !drag) { var p = at(e.clientX, e.clientY); view.style.cursor = !s.cable() && targets.some(function (t) { return Math.hypot(t.at[0] - p[0], t.at[1] - p[1]) < 26 / cam.k; }) ? 'pointer' : ''; }
    if (!drag || drag.id !== e.pointerId) return;
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 10) drag.far = true;
    if (drag.far) pan = { x: SIM.clamp(drag.pan.x - dx / cam.k, -40, 40), y: SIM.clamp(drag.pan.y + dy / cam.k, -8, 8) };
  });
  view.addEventListener('pointerup', function (e) { if (!drag || drag.id !== e.pointerId) return; var d = drag; drag = null; if (!d.far && state === 'playing') tap(e.clientX, e.clientY, e.pointerType === 'mouse' ? 26 : 34); });
  view.addEventListener('pointercancel', function () { drag = null; });
  root.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  SIM.TRUCKS.forEach(function (T, i) {
    var b = document.createElement('button'), c = document.createElement('canvas'), k = document.createElement('kbd'), side = document.createElement('kbd');
    b.type = 'button'; b.title = T.about; c.width = 312; c.height = 156; k.textContent = i + 1; k.className = 'keys'; side.className = 'pad'; side.id = 'side' + i;
    b.appendChild(c); b.appendChild(document.createTextNode(T.name)); b.appendChild(k); b.appendChild(side);
    b.setAttribute('aria-label', T.name + '. ' + T.about);
    D.icon(c, i);
    b.addEventListener('click', function () { pick(i); });
    $('trucks').appendChild(b);
  });
  TRAILS.forEach(function (t) {
    var b = document.createElement('button'), c = document.createElement('canvas'), note = document.createElement('small'), posed = Object.create(t);
    b.type = 'button'; c.width = 480; c.height = 240;
    b.appendChild(c); b.appendChild(document.createTextNode(t.name)); b.appendChild(note);
    posed.starts = t.pose;
    var p = new SIM.Sim(posed), x = t.view;
    D.scene(c, 1, { x: x, y: p.ground.height(x) + 0.8, k: t.zoom, cy: 135 }, p, { still: true });
    b.addEventListener('click', function () { trail = t; fresh(); resize(); tiles(); });
    $('trails').appendChild(b);
  });

  function toggleSound() { SOUND.mute(!SOUND.muted()); $('mute').setAttribute('aria-pressed', SOUND.muted()); }
  $('mute').setAttribute('aria-pressed', SOUND.muted());
  $('mute').addEventListener('click', toggleSound);
  $('pause').addEventListener('click', pause);
  $('rewind').addEventListener('click', rewind);
  $('hook').addEventListener('click', function () { hook(); });
  $('main').addEventListener('click', go);
  $('again').addEventListener('click', function () { SOUND.wake(); wideScreen(); begin(); });
  $('pick').addEventListener('click', menu);
  // A clicked button gives the keyboard back to the trucks.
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
  shareWith('share-picture', function () { return (photo || (photo = snap())).then(function (blob) { return SHARE.sharePicture(blob, run, touch.matches); }); });

  window.addEventListener('blur', pause);
  document.addEventListener('visibilitychange', function () { if (document.hidden) { pause(); SOUND.quiet(); } });
  document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement) pause(); });
  window.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe($('stage'));
  if (document.fonts) document.fonts.load('700 20px Rokkitt').then(resize, function () {});
  menu();
  requestAnimationFrame(tick);
  // For testing.
  window.WINCH_GAME = { speed: 1, each: null, sim: function () { return s; }, state: function () { return state; }, targets: function () { return targets; }, cam: cam,
    on: function (x, y) { return [root.clientWidth / 2 + (x - cam.x) * cam.k, cam.cy - (y - cam.y) * cam.k]; } };
})();
