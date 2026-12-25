// Camp Kitchen: input, screens and the frame loop. The rules are in sim.js and the pictures in draw.js.
(function () {
  'use strict';
  var SIM = window.KITCHEN_SIM, D = window.KITCHEN_DRAW, SOUND = window.KITCHEN_SOUND, $ = function (id) { return document.getElementById(id); };
  var root = $('game'), view = $('view'), touch = window.matchMedia('(hover: none) and (pointer: coarse)'), still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var TOTAL = SIM.EVENING.length, s = null, state = 'menu', last = 0, owed = 0, endedAt = 0, endIn = 0, memory = 0, tipFor = 0, told = {}, menuKey = '';
  var ui = { time: 0, cursor: 1, keys: false, lift: false, drag: null, pops: [], puffs: [], tarp: 0, shake: 0, calm: false, playing: false };

  function best() { try { return Math.max(memory, +localStorage.getItem('camp-kitchen-best') || 0); } catch (e) { return memory; } }
  function keep(v) { memory = v; try { localStorage.setItem('camp-kitchen-best', v); } catch (e) {} }
  function text(id, v) { if ($(id).textContent !== String(v)) $(id).textContent = v; }

  SIM.CRATE.forEach(function (name, i) {
    var b = document.createElement('button'), c = document.createElement('canvas'), k = document.createElement('kbd'), w = document.createElement('span');
    b.type = 'button'; b.dataset.food = name; c.width = c.height = 120; k.textContent = i + 1; w.textContent = SIM.FOODS[name].name; b.append(c, k, w); $('foods').appendChild(b); D.icon(c, name);
    press(b, function () { cook(name); });
  });

  function resize() {
    var w = root.clientWidth, h = root.clientHeight;
    if (!w || !h) return;
    var hud = document.querySelector('.hud').getBoundingClientRect(), foods = $('foods').getBoundingClientRect(), tools = $('tools').getBoundingClientRect(), side = foods.right < w * 0.45 && tools.left > w * 0.55 && h < 521;
    D.size(view, w, h, Math.min(2, window.devicePixelRatio || 1), { top: hud.bottom + 6, bottom: side ? h - 8 : Math.min(foods.top, tools.top) - 6, left: side ? foods.right + 6 : 6, right: side ? tools.left - 6 : w - 6 });
    // Tips sit in the sky. Where there isn't room above the orders, they go over the flames instead.
    var L = D.where(), sky = hud.bottom + (side ? 3 : 38), orders = L.road - L.tw * 0.49 - Math.min(L.tw * 0.2, 27) * 2.35 - 8;
    root.classList.toggle('side', side); root.style.setProperty('--tip', (side || sky + 54 < orders ? sky : L.grate + L.spot * 0.2) + 'px');
  }

  // ---------- Screens ----------

  function show(title, note, main) {
    text('title', title); text('note', note); text('again', main); $('restart').hidden = state !== 'paused'; $('keys').hidden = state === 'over'; $('panel').hidden = false; $('panel').scrollTop = 0; root.classList.add('busy'); $('again').focus({ preventScroll: true });
  }
  function menu() {
    state = 'menu'; s = new SIM.Sim(5); root.classList.add('menu'); var b = best();
    show('Camp Kitchen', 'Hungry trucks are rolling into camp, and you have one fire. A convoy only leaves when all three have eaten.' + (b ? ' Your best is ' + b.toLocaleString() + '.' : ''), 'Start');
  }
  function begin() {
    s = new SIM.Sim(Math.floor(Math.random() * 4294967296)); told = {}; endIn = 0; ui.pops = []; ui.puffs = []; ui.drag = null; ui.lift = false; ui.tarp = ui.shake = 0; $('tip').hidden = true; tipFor = 0; root.classList.remove('menu'); resume(); resize();
  }
  function resume() { state = 'playing'; $('panel').hidden = true; root.classList.remove('busy'); last = owed = 0; view.focus({ preventScroll: true }); }
  function pause() { if (state !== 'playing' || s.state !== 'playing') return; state = 'paused'; ui.drag = null; SOUND.quiet(); show('Paused', s.fed + ' of ' + TOTAL + ' convoys fed, score ' + s.score.toLocaleString(), 'Keep cooking'); }
  function finish() {
    state = 'over'; endedAt = performance.now(); SOUND.quiet();
    var won = s.state === 'won', b = best(), record = s.score > b; if (record) keep(s.score);
    var fed = s.fed + ' of ' + TOTAL + ' convoys fed, ' + s.perfect + (s.perfect === 1 ? ' dish' : ' dishes') + ' just right.\nYou scored ' + s.score.toLocaleString() + '.';
    show(won ? (s.hungry ? 'Kitchen’s closed' : 'Everyone’s fed') : 'Word got around', (won ? '' : 'Three convoys left hungry, and the rest drove on by.\n') + fed + (record ? ' That’s your best yet!' : ' Your best is ' + b.toLocaleString() + '.'), 'Cook again');
  }
  function go() {
    SOUND.wake();
    if (state === 'paused') return resume();
    if (state === 'over' && performance.now() - endedAt < 700) return;
    if (state !== 'playing') begin();
  }

  // One line at a time, the first time it matters
  var TIPS = {
    food: 'Tap the sausages to cook them. When a plate glows, tap it to serve.',
    wood: 'The fire burns down. Add a log before it gets low.',
    wind: 'Wind pushes the heat along the grill. Drag food to where it’s hot, or cool.',
    raccoon: 'Something’s watching the food. Tap the raccoon to scare it off.',
    rain: 'Rain! Put the tarp up to save the fire.',
    dry: 'The rain stopped. Take the tarp down before it catches fire.',
    burnt: 'Burnt. Tap it to clear the spot.',
    soon: 'Cooked too early? Drag it somewhere cooler to keep it warm.',
    raw: 'Not cooked yet. Wait for the ring to fill.',
    fierce: 'The fire’s roaring. Food cooks fast, and burns fast.'
  };
  var KEYED = { food: 'Press 1 to cook sausages. When a plate glows, press Space on it or click it.', wood: 'The fire burns down. Press E to add a log before it gets low.', wind: 'Wind pushes the heat along the grill. Drag food, or press W then A or D to move it.', raccoon: 'Something’s watching the food. Press H or click the raccoon to scare it off.', rain: 'Rain! Press T to put the tarp up and save the fire.', dry: 'The rain stopped. Press T before the tarp catches fire.', burnt: 'Burnt. Press Space on it or click it to clear the spot.' };
  function tip(name, time) { if (told[name]) return; told[name] = true; text('tip', (!touch.matches && KEYED[name]) || TIPS[name]); $('tip').hidden = false; tipFor = time || 6; }

  // ---------- Actions ----------

  function can() { return state === 'playing' && s.state === 'playing'; }
  function cook(name) { if (can()) { s.put(name); react(); } }
  function serve(i) { if (can() && s.grill[i]) { s.take(i); ui.lift = false; react(); } }
  function spotAt(x, y, loose) {
    var L = D.where(), i = Math.round((x - L.x) / (L.spot * 1.06) + 1.5);
    return i >= 0 && i < SIM.SPOTS && Math.abs(x - L.sx(i)) < L.spot * 0.56 && y > L.grate - L.spot * (loose ? 1.6 : 1.05) && y < L.grate + L.spot * (loose ? 1.2 : 0.35) ? i : -1;
  }
  function pop(words, x, y, color) { ui.pops.push({ text: words, x: x, y: y, age: 0, life: 1.1, color: color }); }
  function puff(x, y, n, color) { if (!still.matches) for (var i = 0; i < n && ui.puffs.length < 70; i++) ui.puffs.push({ x: x + (Math.random() - 0.5) * 30, y: y, r: 4 + Math.random() * 6, vx: (Math.random() - 0.5) * 20, vy: -20 - Math.random() * 40, age: 0, life: 0.8 + Math.random() * 0.8, color: color || '#8FA3AB' }); }

  // What just happened in the rules, shown and heard
  function react() {
    var L = D.where(); 
    s.events.splice(0).forEach(function (e) {
      var x = e.spot != null ? L.sx(e.spot) : L.x, y = L.grate - L.spot * 0.8;
      if (e.type === 'arrive') { SOUND.arrive(); if (e.tip && TIPS[e.tip] && e.tip !== 'rain' && e.tip !== 'raccoon') tip(e.tip, 8); }
      else if (e.type === 'put') { SOUND.put(); puff(x, L.grate - 10, 3, '#F3E6CB'); }
      else if (e.type === 'move') SOUND.move();
      else if (e.type === 'full') { SOUND.no(); pop('Grill’s full', L.x, y, '#F3E6CB'); }
      else if (e.type === 'raw') { SOUND.no(); pop('Still raw', x, y, '#F3E6CB'); tip('raw'); }
      else if (e.type === 'unwanted') { SOUND.no(); pop(e.soon ? 'Not yet' : 'Nobody wants it', x, y, '#F3E6CB'); }
      else if (e.type === 'ready') { SOUND.ready(); if (s.wants(e.food) < 0) tip('soon'); }
      else if (e.type === 'burnt') { SOUND.toss(); puff(x, L.grate - 20, 8, '#3C5361'); tip('burnt'); }
      else if (e.type === 'toss') { SOUND.toss(); puff(x, L.grate - 20, 5, '#3C5361'); }
      else if (e.type === 'serve') { SOUND.serve(e.stage === 'ready'); pop((e.stage === 'ready' ? 'Just right +' : 'Crispy +') + e.points, L.truckX(e.truck), L.road - L.tw * 0.35); }
      else if (e.type === 'stoke') { SOUND.log(); puff(L.x, L.grate + L.spot * 0.4, 6, '#E0A23A'); }
      else if (e.type === 'nologs') { SOUND.no(); pop('Out of logs', L.x, y, '#F3E6CB'); }
      else if (e.type === 'fierce') tip('fierce');
      else if (e.type === 'tarp') SOUND.tarp();
      else if (e.type === 'scorched') { SOUND.scorch(); ui.shake = 1; puff(L.x, L.grate - L.spot, 22, '#3C5361'); pop('The tarp caught fire!', L.x, y - 20, '#FF9A7F'); }
      else if (e.type === 'rain') tip('rain');
      else if (e.type === 'dry') { if (s.tarp) tip('dry'); }
      else if (e.type === 'eyes') tip('raccoon');
      else if (e.type === 'shoo') { SOUND.bang(); if (L.raccoon) { pop('Shoo! +25', L.raccoon.x, L.raccoon.y - 30); puff(L.raccoon.x, L.ground, 5, '#C9A26B'); } }
      else if (e.type === 'stolen') { SOUND.stolen(); pop('Stolen!', x, y, '#FF9A7F'); }
      else if (e.type === 'left') { if (e.happy) { SOUND.fed(); pop('Fed! +' + e.bonus, L.truckX(1), L.road - L.tw * 0.55); } else { SOUND.hungry(); ui.shake = 0.7; pop('Left hungry', L.truckX(1), L.road - L.tw * 0.55, '#FF9A7F'); } }
      else if (e.type === 'end') { endIn = 1.2; if (e.won) SOUND.won(); }
    });
    hud();
  }

  function hud() {
    var c = s.convoy, share = c ? c.patience / c.wait : 0;
    text('convoy', c ? c.name + ' convoy' : 'Next convoy'); $('left').style.width = share * 100 + '%'; root.classList.toggle('late', share < 0.3);
    text('fed', s.fed + '/' + TOTAL); text('score', s.score.toLocaleString());
    [].forEach.call($('hungry').children, function (el, i) { el.classList.toggle('gone', i >= SIM.STRIKES - s.hungry); });
    $('hungry').setAttribute('aria-label', s.hungry + ' of ' + SIM.STRIKES + ' convoys left hungry');
    var list = s.menu(), key = list.join(); if (key !== menuKey) { menuKey = key; [].forEach.call($('foods').children, function (b) { b.disabled = list.indexOf(b.dataset.food) < 0; }); }
    while ($('logs').children.length < SIM.LOGS) $('logs').appendChild(document.createElement('i'));
    [].forEach.call($('logs').children, function (el, i) { el.classList.toggle('gone', i >= s.logs); });
    $('heat').firstChild.style.width = Math.min(100, s.fire) + '%'; root.classList.toggle('cold', s.fire < 28); root.classList.toggle('fierce', s.fire >= 88);
    $('tarp').setAttribute('aria-pressed', s.tarp); $('tarp').disabled = s.mending > 0; text('tarp-word', s.mending > 0 ? 'Burned' : s.tarp ? 'Tarp down' : 'Tarp up');
  }

  // ---------- Input ----------

  // Buttons act as soon as they're touched. click is only for the keyboard.
  function press(b, act) {
    b.addEventListener('pointerdown', function (e) { if (e.button) return; e.preventDefault(); SOUND.wake(); ui.keys = false; act(); });
    b.addEventListener('mousedown', function (e) { e.preventDefault(); });
    b.addEventListener('click', function (e) { if (e.detail === 0) act(); });
  }
  press($('wood'), wood); press($('tarp'), cover);
  function wood() { if (can()) { s.stoke(); react(); } }
  function cover() { if (can()) { s.cover(); react(); } }
  function shoo() { if (can() && s.shoo()) react(); }
  function mute() { SOUND.mute(!SOUND.muted()); $('mute').setAttribute('aria-pressed', SOUND.muted()); }
  $('mute').setAttribute('aria-pressed', SOUND.muted()); $('mute').addEventListener('mousedown', function (e) { e.preventDefault(); }); $('mute').addEventListener('click', mute);
  $('pause').addEventListener('click', pause); $('again').addEventListener('click', go); $('restart').addEventListener('click', function () { SOUND.wake(); begin(); });

  view.addEventListener('pointerdown', function (e) {
    if (e.button || !can() || ui.drag) return;
    ui.keys = ui.lift = false;
    var L = D.where(), r = s.raccoon && L.raccoon;
    if (r && s.raccoon.state !== 'running' && Math.hypot(e.clientX - r.x, e.clientY - r.y) < r.r) { shoo(); return; }
    var i = spotAt(e.clientX, e.clientY);
    if (i < 0 || !s.grill[i]) return;
    ui.drag = { id: e.pointerId, from: i, item: s.grill[i], x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, over: i, moved: false };
    try { view.setPointerCapture(e.pointerId); } catch (x) {}
  });
  view.addEventListener('pointermove', function (e) {
    var d = ui.drag; if (!d || d.id !== e.pointerId) return;
    d.x = e.clientX; d.y = e.clientY; if (Math.hypot(d.x - d.sx, d.y - d.sy) > 14) d.moved = true; d.over = spotAt(d.x, d.y, true);
  });
  view.addEventListener('pointerup', function (e) {
    var d = ui.drag; if (!d || d.id !== e.pointerId) return; ui.drag = null;
    if (!can() || s.grill[d.from] !== d.item) return; // The raccoon got it first
    if (!d.moved || d.over === d.from) serve(d.from); else if (d.over >= 0) { s.move(d.from, d.over); react(); }
  });
  view.addEventListener('pointercancel', function () { ui.drag = null; });
  root.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var k = e.key.toLowerCase();
    if (k === 'm') { if (!e.repeat) mute(); return; }
    if (k === 'p' || k === 'escape') { if (e.repeat) return; if (state === 'playing') pause(); else if (state === 'paused' && k === 'p') resume(); return; }
    if (state !== 'playing') { if (k === ' ' && !(document.activeElement && /^(A|BUTTON)$/.test(document.activeElement.tagName))) { e.preventDefault(); if (!e.repeat) go(); } return; }
    if (document.activeElement && document.activeElement.closest && document.activeElement.closest('button') && (k === ' ' || k === 'enter')) return;
    var way = k === 'a' || k === 'arrowleft' ? -1 : k === 'd' || k === 'arrowright' ? 1 : 0, used = true;
    SOUND.wake();
    if (way) { ui.keys = true; var to = Math.max(0, Math.min(3, ui.cursor + way)); if (ui.lift && to !== ui.cursor) { s.move(ui.cursor, to); react(); } ui.cursor = to; }
    else if (e.repeat) used = /^(arrow| )/.test(k);
    else if (k >= '1' && k <= '4') cook(SIM.CRATE[k - 1]);
    else if (k === ' ' || k === 'enter') { ui.keys = true; serve(ui.cursor); }
    else if (k === 'w' || k === 'arrowup' || k === 's' || k === 'arrowdown') { ui.keys = true; ui.lift = !ui.lift && !!s.grill[ui.cursor]; }
    else if (k === 'e') wood(); else if (k === 't') cover(); else if (k === 'h') shoo(); else used = false;
    if (used) e.preventDefault();
  });
  document.addEventListener('visibilitychange', function () { if (document.hidden) { pause(); SOUND.quiet(); } });
  window.addEventListener('resize', resize);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(resize);

  // ---------- Frames ----------

  function frame(now) {
    requestAnimationFrame(frame);
    var dt = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now;
    if (state === 'playing') advance(dt); else if (state === 'menu') ui.time += dt;
    ui.calm = still.matches; ui.playing = state === 'playing'; D.draw(s, ui);
  }
  function advance(dt) {
    ui.time += dt; owed += dt;
    while (owed >= SIM.STEP) { owed -= SIM.STEP; s.step(); }
    react();
    if (ui.drag && s.grill[ui.drag.from] !== ui.drag.item) ui.drag = null;
    if (ui.lift && !s.grill[ui.cursor]) ui.lift = false;
    ui.tarp += Math.max(-dt * 5, Math.min(dt * 5, (s.tarp ? 1 : 0) - ui.tarp)); ui.shake = still.matches ? 0 : Math.max(0, ui.shake - dt * 2);
    var L = D.where();
    if (Math.random() < dt * (1 + s.fire / 30)) puff(L.x + s.wind * L.spot, L.grate - L.spot * 0.2, 1);
    if (s.scorch > 0 && Math.random() < dt * 20) puff(L.x + (Math.random() - 0.5) * L.spot * 3, L.grate - L.spot * 1.1, 1, '#D9482F');
    s.grill.forEach(function (g, i) { if (g && s.stage(g) !== 'raw' && Math.random() < dt * (s.stage(g) === 'ready' ? 1.5 : 6)) puff(L.sx(i), L.grate - L.spot * 0.8, 1, s.stage(g) === 'ready' ? '#F3E6CB' : '#3C5361'); });
    ui.puffs = ui.puffs.filter(function (p) { p.x += (p.vx + s.wind * 60) * dt; p.y += p.vy * dt; return (p.age += dt) < p.life; });
    ui.pops = ui.pops.filter(function (p) { return (p.age += dt) < p.life; });
    if (tipFor > 0 && (tipFor -= dt) <= 0) $('tip').hidden = true;
    SOUND.frame(s, dt);
    if (endIn > 0 && (endIn -= dt) <= 0) finish();
  }
  window.KITCHEN_GAME = { sim: function () { return s; }, state: function () { return state; }, advance: function (sec) { for (var i = 0; i < sec * 60 && state === 'playing'; i++) advance(1 / 60); }, react: react };
  menu(); resize(); hud(); requestAnimationFrame(frame);
})();
