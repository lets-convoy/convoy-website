// Last Light: input, screens and the frame loop. The rules are in sim.js and the pictures in draw.js.
(function () {
  'use strict';
  // The game works without the high scores.
  var SCORES = window.CONVOY_SCORES || ['start', 'finish', 'drop', 'pad', 'choices'].reduce(function (o, name) { o[name] = function () {}; return o; }, {});
  var SIM = window.LIGHT_SIM, D = window.LIGHT_DRAW, SOUND = window.LIGHT_SOUND, SHARE = window.LIGHT_SHARE, PAD = window.CONVOY_PAD;
  var $ = function (id) { return document.getElementById(id); };
  var root = $('game'), view = $('view'), panel = $('panel');
  var touch = window.matchMedia('(hover: none) and (pointer: coarse)'), still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var s = null, state = 'menu', last = 0, owed = 0, clock = 0, endedAt = 0, offeredAt = 0, dawnFor = 0;
  var held = {}, stick = null, mouse = null, letGo = false;
  var camera = { x: 0, y: 0 }, bright = 1, shake = 0, puffs = [], pops = [], trail = [], bannerFor = 0;
  var ratio = 1, quality = 1, slow = 0, frames = 0, moment = null, momentIn = 0, offerIn = 0;
  var calm = 0, settled = false; // For controllers: when presses count again, and whether the stick has been let go since a panel opened.

  function read(key) { try { return +localStorage.getItem('last-light-' + key) || 0; } catch (e) { return 0; } }
  function save(key, value) { try { localStorage.setItem('last-light-' + key, value); } catch (e) {} }

  function resize() {
    if (state === 'party') return;
    var w = root.clientWidth, h = root.clientHeight;
    if (!w || !h) return;
    ratio = Math.min(quality < 1 ? 1 : 2, window.devicePixelRatio || 1);
    // Glows at the edge of the screen stay clear of the numbers along the top.
    var head = document.querySelector('.hud').getBoundingClientRect();
    D.size(view, w, h, ratio, quality, { top: state === 'menu' ? 0 : head.bottom, bottom: 0, left: 0, right: 0 });
    if (s && state !== 'playing') draw();
  }

  // ---------- Screens ----------

  // Anonymous counts, to learn where people stop. See the README.
  function stats(what, a, b) { var c = window.CONVOY_STATS; if (c && c[what]) c[what](a, b); }
  function started() { stats('start', { level: s.night, resumed: s.night > 1 || undefined }, function () { return { home: s.delivered }; }); }
  function begin() {
    s = new SIM.Sim(Math.floor(Math.random() * 4294967296));
    moment = null; start();
    started();
    SCORES.start({ board: 'last-light', read: function () { return s.score; } });
  }
  // The start of the first night or any after it.
  function start() {
    state = 'playing'; root.classList.remove('menu', 'busy'); panel.hidden = true;
    puffs = []; pops = []; trail = []; owed = 0; dawnFor = 0; shake = 0; bright = 1; held = {}; stick = mouse = null; letGo = false; tipIs = ''; momentIn = offerIn = 0; $('tip').hidden = true;
    camera.x = s.me.x; camera.y = s.me.y; s.events = [];
    resize(); hud();
    say(s.night > 1 ? 'Night ' + s.night + ': ' + s.place.name : s.place.name, s.place.note, 5);
    SOUND.start(); view.focus({ preventScroll: true });
  }
  function show(title, note, main) {
    $('title').textContent = title; $('note').textContent = note; $('again').textContent = main || '';
    $('again').className = '';
    $('share').hidden = $('more').hidden = $('restart').hidden = $('picks').hidden = $('ways').hidden = true;
    $('volume').hidden = state !== 'paused';
    document.querySelector('.actions').hidden = !main;
    $('keys').hidden = state === 'over' || state === 'choosing';
    root.classList.add('busy'); panel.hidden = false; panel.scrollTop = 0;
    if (main) $('again').focus({ preventScroll: true });
  }
  function menu() {
    stats('end', 'left');
    SCORES.drop();
    state = 'menu'; root.classList.remove('party'); root.classList.add('menu'); s = new SIM.Sim(Math.floor(Math.random() * 4294967296));
    var best = read('best'); trail = []; puffs = []; pops = []; bright = 1; dawnFor = 0;
    show('Last Light', 'Eight trucks are stranded in the dark. Find them and tow them home before your fuel runs out.' + (best ? ' Your best is ' + best.toLocaleString() + '.' : ''), 'Start');
    $('ways').hidden = !window.LIGHT_PARTY || !LIGHT_PARTY.offered();
    resize();
  }
  function pause() {
    if (state !== 'playing') return;
    state = 'paused'; SOUND.quiet(); held = {}; stick = mouse = null;
    show('Paused', s.place.name + ', ' + s.delivered + ' of ' + SIM.TRUCKS + ' trucks home, score ' + s.score.toLocaleString(), 'Keep driving');
    $('restart').hidden = false;
  }
  function resume() { state = 'playing'; panel.hidden = true; root.classList.remove('busy'); last = 0; view.focus({ preventScroll: true }); }

  // Someone just got home, and helps with one thing.
  function offer() {
    state = 'choosing'; offeredAt = performance.now(); calm = offeredAt + 600; settled = false; SOUND.quiet(); held = {}; stick = mouse = null;
    show(s.owed > 1 ? 'Choose ' + s.owed + ' upgrades' : 'Choose an upgrade', 'Everyone you bring home lends a hand.');
    var box = $('picks'); box.textContent = ''; box.hidden = false;
    s.choices.forEach(function (name, i) {
      var b = document.createElement('button'), U = SIM.UPGRADES[name], have = s.level(name);
      function add(tag, words) { var e = document.createElement(tag); e.textContent = words; b.appendChild(e); }
      b.type = 'button'; add('strong', U.name); add('span', U.note);
      add('small', U.top > 1 ? (have ? 'Level ' + (have + 1) + ' of ' + U.top : 'New') : 'New');
      b.addEventListener('click', function () { choose(i); });
      box.appendChild(b);
    });
    box.children[0].focus({ preventScroll: true });
  }
  function choose(i) {
    // A key or finger still down from driving mustn't pick one.
    if (state !== 'choosing' || performance.now() - offeredAt < 450) return;
    var what = s.choices[i];
    if (!s.choose(i)) return;
    stats('event', 'upgraded', { what: what });
    SOUND.upgrade();
    if (s.state === 'choosing') { offer(); s.events = s.events.filter(function (e) { return e.type !== 'offer'; }); return; }
    resume(); resize(); hud();
  }

  var run = null, photo = null;
  function finish(won) {
    stats('end', won ? 'won' : 'lost');
    SCORES.finish(s.score, { more: won });
    state = 'over'; endedAt = performance.now(); calm = endedAt + 600; SOUND.quiet(); held = {}; stick = mouse = null;
    var best = read('best'), record = s.score > best;
    if (record) save('best', s.score);
    hud();
    var left = SIM.TRUCKS - s.delivered, note = won ? 'All ' + SIM.TRUCKS + ' trucks made it back to camp, and the sun is up. You scored ' + s.score.toLocaleString() + '.'
      : 'You ran dry ' + miles(Math.max(0, Math.hypot(s.me.x, s.me.y) - SIM.CAMP)) + ' from camp, with ' + left + (left > 1 ? ' trucks' : ' truck') + ' still out there. You scored ' + s.score.toLocaleString() + '.' + (record || !best ? '' : ' The high score is ' + best.toLocaleString() + '.');
    show(won ? 'Everyone’s home' : 'Lights out', note + (record ? ' That’s a new high score!' : ''), won ? 'New game' : 'Play again');
    $('more').hidden = !won; $('again').className = won ? 'quiet' : ''; $('share').hidden = false;
    if (won) $('more').focus({ preventScroll: true });
    var mine = run = { score: s.score, home: s.home, night: s.night, place: s.place.name, won: won, record: record };
    $('recap').textContent = SHARE.text(run).split('\n')[2];
    photo = null;
    // Ready before it is asked for: phones only share straight from a tap.
    setTimeout(function () { if (state === 'over' && run === mine) photo = SHARE.picture(won ? view : moment || view, run); }, 400);
  }
  function go() {
    SOUND.wake();
    if (state === 'paused') { resume(); return; }
    if (state === 'over' && performance.now() - endedAt < 600) return;
    if (state !== 'menu' && state !== 'over') return;
    // Phones get the whole screen. A mouse needs no such thing.
    if (touch.matches && root.requestFullscreen && !document.fullscreenElement) try { root.requestFullscreen().catch(function () {}); } catch (e) {}
    begin();
  }
  function nextNight() { if (state !== 'over' || !run.won || performance.now() - endedAt < 600) return; SOUND.wake(); s.carryOn(); start(); started(); }
  function say(title, words, time) {
    $('banner').firstChild.textContent = title; $('banner').lastChild.textContent = words || '';
    $('banner').hidden = false; bannerFor = time || 3;
  }

  // ---------- Heads-up display ----------

  function miles(d) { return (d / 1000).toFixed(1) + ' mi'; }
  function text(id, value) { if ($(id).textContent !== String(value)) $(id).textContent = value; }
  function hud() {
    var need = s.needed(), tank = s.tank(), low = s.fuel < Math.max(need * 1.2, 14) && s.state !== 'dawn';
    text('camp', miles(Math.max(0, Math.hypot(s.me.x, s.me.y) - SIM.CAMP))); text('home', s.delivered + '/' + SIM.TRUCKS); text('score', s.score.toLocaleString());
    $('fuel').style.width = s.fuel / tank * 100 + '%'; $('need').style.width = Math.min(100, need / tank * 100) + '%'; $('need').style.visibility = need ? '' : 'hidden';
    root.classList.toggle('low', low);
    $('lights').setAttribute('aria-pressed', s.lights); $('honk').disabled = s.hornRest > 0;
  }

  // Tips lead through the first rescue, then only speak up when something matters.
  var tipIs = '', tipSince = 0;
  function tip() {
    var words = '', m = s.me, out = Math.hypot(m.x, m.y), close = s.closest(), d = close ? Math.hypot(close.x - m.x, close.y - m.y) : 1e9, new_ = !read('learned');
    if (s.state === 'dry') words = out < 900 ? 'Out of fuel. Keep rolling!' : 'Out of fuel.';
    else if (s.towed.length && s.fuel < s.needed() * 1.2) words = 'Fuel is low. Follow the warm glow back to camp.';
    else if (s.fuel < s.needed() * 1.2 && out > 400) words = 'That’s just enough fuel to get home. Follow the warm glow.';
    else if (m.sand && Math.abs(m.speed) < 150 && s.level('tires') < 2) words = 'Soft sand. It slows you down and burns fuel.';
    else if (out > s.edge + 1500) words = 'Nobody is out this far. Turn back.';
    else if (!s.lights) words = 'Lights off. You can see hazard lights from twice as far, but not the rocks.';
    else if (new_) {
      if (s.towed.length) words = 'Now tow it home. The white mark on the fuel gauge is what it takes to get back.';
      else if (d < 260) words = 'Stop beside the truck to hook it up.';
      else if (s.out && d < s.sight()) words = 'Those are hazard lights. Drive that way.';
      else if (!s.out) words = PAD.using() ? 'Drive with the left stick. Follow the tire tracks out of camp.' : touch.matches ? 'Drag anywhere to drive. Follow the tire tracks out of camp.' : 'Drive with W A S D or the arrow keys. Follow the tire tracks out of camp.';
      else words = 'Lost the tracks? Honk, and any driver who hears you fires a flare.';
    }
    if (words !== tipIs && clock - tipSince > (words ? 0.6 : 1.6)) { tipIs = words; tipSince = clock; $('tip').textContent = words; $('tip').hidden = !words; }
  }

  // ---------- Playing ----------

  function puff(x, y, size, color) { if (puffs.length < 140) puffs.push({ x: x + (Math.random() - 0.5) * 10, y: y + (Math.random() - 0.5) * 10, r: (3 + Math.random() * 4) * size, age: 0, color: color }); }
  function pop(x, y, words) { pops.push({ x: x, y: y, age: 0, text: words }); }
  function buzz(ms) { if (touch.matches && navigator.vibrate) navigator.vibrate(ms); }
  var THANKS = ['“You found me!”', '“Am I glad to see you.”', '“Radiator’s shot.”', '“Both spares are flat.”', '“I saw your lights.”', '“Is there coffee?”', '“I walked in circles for an hour.”', '“Never again. Maybe Saturday.”'];

  function news() {
    s.events.splice(0).forEach(function (e) {
      var i, m = s.me, dx = e.x - m.x;
      if (e.type === 'crash') { SOUND.crash(e.hard); shake = Math.max(shake, e.hard ? 1 : 0.5); buzz(e.hard ? 60 : 25); if (e.cost > 1.5) pop(e.x, e.y, '−' + Math.round(e.cost) + ' fuel'); for (i = 0; i < 7; i++) puff(e.x, e.y, 1.2); }
      else if (e.type === 'cactus') { SOUND.cactus(); for (i = 0; i < 6; i++) puff(e.x, e.y, 0.9, '#4C6B45'); }
      else if (e.type === 'snap') { SOUND.snap(); say('The rope broke', 'Go back and hook up again.', 3); buzz(80); }
      else if (e.type === 'hook') { SOUND.hook(); pop(e.truck.x, e.truck.y, THANKS[(e.truck.id + s.seed) % THANKS.length]); buzz(30); momentIn = 1.2; say(e.count > 1 ? e.count + ' in tow' : SIM.KINDS[e.truck.kind].name + ' hooked up', e.count > 1 ? 'Bring them in together for a bonus.' : '', 2.4); }
      else if (e.type === 'can') { SOUND.can(); pop(e.x, e.y, '+22 fuel'); }
      else if (e.type === 'station') { SOUND.fill(); say('Gas station', 'There was one last tank in the pump.', 3.5); }
      else if (e.type === 'mast') { SOUND.fill(); say('Radio mast', 'Everyone heard you. Watch for flares.', 4); }
      else if (e.type === 'flare') { SOUND.answer(Math.max(-0.9, Math.min(0.9, dx / 900)), Math.min(1, Math.hypot(dx, e.y - m.y) / 4000)); }
      else if (e.type === 'honk') { SOUND.honk(); if (!e.heard && !s.flares.length && s.out) pop(m.x, m.y, 'No answer'); }
      else if (e.type === 'lights') SOUND.lights();
      else if (e.type === 'spare') { SOUND.can(); say('Spare can', 'That was your last 20 fuel.', 3); }
      else if (e.type === 'dry') { SOUND.dry(); buzz([60, 60, 200]); $('banner').hidden = true; }
      else if (e.type === 'rolledIn') say('Rolled in on fumes', '', 2.5);
      else if (e.type === 'home') { SOUND.home(); pop(m.x, m.y - 20, '+' + e.pay.toLocaleString()); save('learned', 1); }
      else if (e.type === 'offer') offerIn = 0.9; // Once the arrival has played out.
      else if (e.type === 'won') { SOUND.won(); dawnFor = 0.001; $('tip').hidden = true; tipIs = ''; }
      else if (e.type === 'lost') finish(false);
    });
  }

  function input() {
    var m = s.me, at;
    if (stick) { var d = Math.hypot(stick.dx, stick.dy); return d > 9 ? { aim: Math.atan2(stick.dy, stick.dx), power: Math.min(1, d / 44) } : { hold: true }; }
    if (mouse) { at = D.toScreen(m.x, m.y); var x = mouse.x - at[0], y = mouse.y - at[1], far = Math.hypot(x, y); return far > 34 ? { aim: Math.atan2(y, x), power: Math.min(1, far / 170) } : { hold: true }; }
    if (PAD.using()) {
      var px = PAD.stick.x, py = PAD.stick.y, push = Math.hypot(px, py), floored = PAD.down(7);
      if (PAD.down(1) || PAD.down(6)) { letGo = true; return { gas: -1, turn: px }; }
      if (push || floored) { letGo = true; return { aim: push ? Math.atan2(py, px) : m.angle, power: floored ? 1 : push }; }
    }
    var gas = (held.up ? 1 : 0) - (held.down ? 1 : 0), turn = (held.right ? 1 : 0) - (held.left ? 1 : 0);
    if (gas || turn) letGo = false;
    return { gas: gas, turn: turn, hold: letGo };
  }
  function update(dt) {
    owed += dt;
    var now = input(), m = s.me, i;
    while (owed > 1 / 60 && state === 'playing') { s.step(1 / 60, now); owed -= 1 / 60; if (s.events.length) news(); }
    if (state !== 'playing') return;
    if (s.state === 'choosing' || s.state === 'dawn') {
      // Let the arrival play out: the truck rolls to a stop and the others park.
      m.vx *= Math.exp(-4 * dt); m.vy *= Math.exp(-4 * dt); m.x += m.vx * dt; m.y += m.vy * dt; m.speed = Math.hypot(m.vx, m.vy); m.gas = 0; s.drivers(dt); s.fuel = Math.min(s.tank(), s.fuel + 70 * dt);
    }
    if (offerIn > 0 && (offerIn -= dt) <= 0 && s.state === 'choosing') { offer(); return; }
    if (dawnFor) { dawnFor += dt; if (dawnFor > 5.2) { finish(true); return; } }
    var pace = Math.min(1, Math.abs(m.speed) / 250);
    if (Math.random() < pace * dt * (m.sand ? 45 : 26)) { puff(m.x - Math.cos(m.angle) * 20, m.y - Math.sin(m.angle) * 20, m.sand ? 1.4 : 1); if (s.towed.length) { i = s.towed[s.towed.length - 1]; puff(i.x - Math.cos(i.angle) * 20, i.y - Math.sin(i.angle) * 20, 1); } }
    var end = trail[trail.length - 1];
    if (!end || Math.hypot(end.x - m.x, end.y - m.y) > 16) { trail.push({ x: m.x, y: m.y, on: true }); if (trail.length > 420) trail.shift(); }
    SOUND.frame({ running: s.state !== 'dry', speed: pace, gas: m.gas, weight: s.weight(), sand: m.sand, slip: m.slip, far: Math.min(1, Math.hypot(m.x, m.y) / 5000), low: s.fuel < 9 && s.state === 'driving' });
    // The headlights fade when the tank is empty, and flicker just before.
    var want = s.state === 'dry' ? Math.max(0, 0.8 - s.dry * 0.3) * (Math.sin(clock * 40) > -0.5 ? 1 : 0.55) : !s.lights ? 0 : s.fuel < 8 && s.state === 'driving' && Math.sin(clock * 27) * Math.sin(clock * 5.3) > 0.72 ? 0.45 : 1;
    bright += (want - bright) * Math.min(1, dt * 16);
    if (momentIn > 0 && (momentIn -= dt) <= 0) remember();
    if (bannerFor > 0 && (bannerFor -= dt) <= 0) $('banner').hidden = true;
    if (!dawnFor) tip();
    hud();
  }
  // Keeps a copy of the screen from the last rescue for the shared picture, since a lost run ends in the dark.
  function remember() {
    moment = moment || document.createElement('canvas'); var f = Math.min(1, 1300 / Math.max(view.width, view.height));
    moment.width = view.width * f; moment.height = view.height * f; moment.getContext('2d').drawImage(view, 0, 0, moment.width, moment.height);
  }

  function follow(dt) {
    var m = s.me, x, y;
    if (state === 'menu') { x = m.x * 0.5 - (root.clientWidth >= 1000 ? root.clientWidth * 0.2 / D.scale() : 0); y = m.y * 0.5; camera.x = x; camera.y = y; return; }
    // Look ahead, along the beam.
    var lead = (s.lights ? 95 : 40) + Math.abs(m.speed) * 0.42; if (m.speed < -5) lead = 0;
    var room = Math.min(root.clientWidth, root.clientHeight) / D.scale() * 0.3; lead = Math.min(lead, room);
    if (s.state === 'choosing' || dawnFor) { x = m.x * 0.35; y = m.y * 0.35; } else { x = m.x + Math.cos(m.angle) * lead; y = m.y + Math.sin(m.angle) * lead; }
    var e = 1 - Math.exp(-dt * (dawnFor ? 1.2 : 3)); camera.x += (x - camera.x) * e; camera.y += (y - camera.y) * e;
  }
  function draw() {
    var c = camera;
    if (shake > 0 && !still.matches) c = { x: camera.x + Math.sin(clock * 71) * 5 * shake, y: camera.y + Math.cos(clock * 57) * 5 * shake };
    var day = dawnFor ? Math.max(0, Math.min(1, (dawnFor - 0.9) / 3.6)) : 0;
    D.frame(s, { camera: c, dawn: day, bright: bright * (1 - day), puffs: puffs, trail: trail, pops: pops, time: clock, stick: state === 'playing' && stick });
  }
  function tick(now) {
    requestAnimationFrame(tick);
    if (state === 'party') { last = 0; return; } // party.js has the screen.
    var gap = last ? (now - last) / 1000 : 0, dt = Math.min(0.05, gap);
    last = now;
    if (state === 'playing') settled = false; else if (!PAD.stick.x && !PAD.stick.y) settled = true;
    if (state === 'playing') {
      update(dt);
      // Fewer pixels if this machine can't keep up.
      if (gap && gap < 0.25) { frames++; slow += gap; if (frames === 90) { if (slow / frames > 0.024 && quality > 0.5) { quality = quality > 0.75 ? 0.75 : 0.5; resize(); } frames = slow = 0; } }
    }
    if (state !== 'paused' && state !== 'choosing' && state !== 'over') {
      clock += dt; shake = Math.max(0, shake - dt * 2.4);
      puffs = puffs.filter(function (p) { return (p.age += dt * 0.9) < 1; });
      pops = pops.filter(function (p) { return (p.age += dt * 0.55) < 1; });
    }
    if (state === 'choosing' || state === 'over' && !dawnFor) clock += dt; // The fire keeps burning behind the panel.
    if (state !== 'paused') { follow(dt); draw(); }
  }

  // ---------- Input ----------

  var KEYS = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
  function honk() { if (state === 'playing') s.honk(); }
  function flick() { if (state === 'playing') s.flick(); }
  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || state === 'party') return;
    if (e.code === 'Escape') { pause(); return; } // Never leaves the game.
    if (e.code === 'KeyM' && !e.repeat) { toggleSound(); return; }
    if (e.code === 'KeyP' && !e.repeat) { if (state === 'playing') pause(); else if (state === 'paused') resume(); return; }
    var button = /^(BUTTON|A)$/.test(e.target.tagName);
    if (state === 'choosing') {
      var picks = [].slice.call($('picks').children), way = { ArrowRight: 1, ArrowDown: 1, KeyD: 1, KeyS: 1, ArrowLeft: -1, ArrowUp: -1, KeyA: -1, KeyW: -1 }[e.code];
      if (/^(Digit|Numpad)[1-3]$/.test(e.code)) choose(e.code.slice(-1) - 1);
      else if (way) { e.preventDefault(); if (!e.repeat) picks[(picks.indexOf(document.activeElement) + way + picks.length) % picks.length].focus(); }
      return;
    }
    if (state !== 'playing') { if (e.code === 'Space' && !button) { e.preventDefault(); if (!e.repeat) { if (state === 'over' && run.won) nextNight(); else go(); } } return; }
    if (KEYS[e.code]) { e.preventDefault(); held[KEYS[e.code]] = true; if (button) view.focus({ preventScroll: true }); }
    else if (e.repeat) { if (e.code === 'Space') e.preventDefault(); }
    else if (e.code === 'Space' && !button) { e.preventDefault(); honk(); }
    else if (e.code === 'KeyL') flick();
  });
  window.addEventListener('keyup', function (e) { if (KEYS[e.code]) held[KEYS[e.code]] = false; });

  // A finger anywhere is a stick: the truck heads the way you drag. The mouse button drives toward the pointer.
  view.addEventListener('pointerdown', function (e) {
    if (state !== 'playing') return;
    SOUND.wake();
    if (e.pointerType === 'mouse') { if (e.button === 0) mouse = { id: e.pointerId, x: e.clientX, y: e.clientY }; }
    else if (!stick) stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
    try { view.setPointerCapture(e.pointerId); } catch (err) {}
  });
  view.addEventListener('pointermove', function (e) {
    if (mouse && mouse.id === e.pointerId) { mouse.x = e.clientX; mouse.y = e.clientY; }
    if (!stick || stick.id !== e.pointerId) return;
    var dx = e.clientX - stick.x, dy = e.clientY - stick.y, d = Math.hypot(dx, dy);
    // Past its rim, the stick comes along with the finger.
    if (d > 52) { stick.x += dx * (1 - 52 / d); stick.y += dy * (1 - 52 / d); dx *= 52 / d; dy *= 52 / d; }
    stick.dx = dx; stick.dy = dy;
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (n) { view.addEventListener(n, function (e) {
    if (stick && stick.id === e.pointerId) { stick = null; letGo = true; }
    if (mouse && mouse.id === e.pointerId) { mouse = null; letGo = true; }
  }); });
  root.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  function toggleSound() { SOUND.mute(!SOUND.muted()); $('mute').setAttribute('aria-pressed', SOUND.muted()); }
  if (window.CONVOY_MUSIC) CONVOY_MUSIC.start({
    game: 'last-light', muted: SOUND.muted, mute: toggleSound, pause: function () { if (state === 'party') LIGHT_PARTY.pause(); else pause(); },
    level: function () { return state === 'party' ? LIGHT_PARTY.music() : state === 'playing' ? 1 : state === 'choosing' || state === 'over' ? 0.5 : 0; }
  });
  $('mute').setAttribute('aria-pressed', SOUND.muted());
  $('mute').addEventListener('click', toggleSound);
  $('pause').addEventListener('click', pause);
  // These act on the press: phones send no click for a second finger while the first is steering.
  function press(id, act) {
    $(id).addEventListener('pointerdown', function (e) { if (e.button === 0) { SOUND.wake(); act(); } });
    $(id).addEventListener('mousedown', function (e) { e.preventDefault(); }); // Keeps the keyboard on the truck.
    $(id).addEventListener('click', function (e) { if (!e.detail) act(); }); // From the keyboard.
  }
  press('honk', honk); press('lights', flick);
  $('again').addEventListener('click', go);
  $('more').addEventListener('click', nextNight);
  $('restart').addEventListener('click', menu);
  // A clicked button gives the keyboard back to the truck.
  root.addEventListener('pointerup', function () { setTimeout(function () { if (state === 'playing' && document.activeElement !== view) view.focus({ preventScroll: true }); }, 0); });

  // Controllers. The stick steers the way it's pushed, like a finger, and moves between the buttons on a panel.
  function main() { return state === 'choosing' ? $('picks').children[0] : $('more').hidden ? $('again') : $('more'); }
  function choices() { return [].filter.call(panel.querySelectorAll('button, a'), function (b) { return b.getClientRects().length; }); }
  PAD.start({
    // A stick still held from driving mustn't move the choice.
    choices: function () { return state === 'party' ? LIGHT_PARTY.choices() : state !== 'playing' && settled ? choices() : null; },
    first: function () { return state === 'party' ? LIGHT_PARTY.first() : main(); },
    press: function (i) {
      SOUND.wake();
      if (state === 'party') return LIGHT_PARTY.press(i);
      if (i === 8) toggleSound();
      else if (i === 9) { if (state === 'playing') pause(); else if (state === 'paused') resume(); else if (state === 'menu') go(); }
      else if (state === 'playing') { if (i === 0) honk(); else if (i === 2) flick(); }
      else if (i === 1) { if (state === 'paused') resume(); }
      else if (i === 0) {
        // Someone still honking when a panel opens isn't choosing. Wait for a pause in the presses.
        var now = performance.now();
        if (now < calm) calm = Math.max(calm, now + 450);
        else (choices().indexOf(document.activeElement) < 0 ? main() : document.activeElement).click();
      }
      return true;
    },
    lost: function () { if (state === 'party') LIGHT_PARTY.lost(); else pause(); }
  });

  function shareWith(id, task) {
    var b = $(id), label = b.textContent;
    b.addEventListener('click', function () {
      function say(words) { if (!words) return; b.textContent = words; clearTimeout(b.timer); b.timer = setTimeout(function () { b.textContent = label; }, 2000); }
      task().then(say, function () { say('Didn’t work'); });
    });
  }
  if (touch.matches) $('share-picture').textContent = 'Share picture';
  shareWith('share-text', function () { return SHARE.shareText(run, touch.matches); });
  shareWith('share-picture', function () { return (photo || (photo = SHARE.picture(run.won ? view : moment || view, run))).then(function (blob) { return SHARE.sharePicture(blob, run, touch.matches); }); });

  window.addEventListener('blur', function () { held = {}; pause(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) { pause(); SOUND.quiet(); } });
  document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement) pause(); });
  window.addEventListener('resize', resize);
  if (document.fonts) document.fonts.load('700 20px Rokkitt').then(resize, function () {});
  menu();
  requestAnimationFrame(tick);
  // For party.js, which runs the game when there is more than one player.
  window.LIGHT_SHELL = {
    enter: function () { stats('end', 'left'); SCORES.drop(); state = 'party'; root.classList.remove('menu', 'busy', 'low'); root.classList.add('party'); panel.hidden = true; $('tip').hidden = $('banner').hidden = true; SOUND.quiet(); },
    leave: menu
  };
  window.LIGHT_GAME = { sim: function () { return s; }, state: function () { return state; }, quality: function () { return quality; } }; // For testing.
})();
