// Camp Kitchen: input, screens and the frame loop. The rules are in sim.js and the pictures in draw.js.
(function () {
  'use strict';
  var SIM = window.KITCHEN_SIM, BOT = window.KITCHEN_BOT, D = window.KITCHEN_DRAW, SOUND = window.KITCHEN_SOUND, $ = function (id) { return document.getElementById(id); };
  var root = $('game'), view = $('view'), touch = window.matchMedia('(hover: none) and (pointer: coarse)'), still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var ME = 0, HELPER = { think: 0.9, ahead: false }; // The helper is an average cook, so you still have to work
  var s = null, state = 'menu', crew = 1, last = 0, owed = 0, endedAt = 0, endIn = 0, memory = {}, tipFor = 0, tips = [], told = {}, held = {}, helperIn = [], stepIn = 0, nagIn = 0;
  var ui = { time: 0, me: ME, pops: [], puffs: [], tarp: 0, shake: 0, calm: false, playing: false, hints: [] };

  // Alone and with a helper are different games, so each has its own best
  function key() { return 'camp-kitchen-best-' + crew; }
  function best() { try { return Math.max(memory[key()] || 0, +localStorage.getItem(key()) || 0); } catch (e) { return memory[key()] || 0; } }
  function keep(v) { memory[key()] = v; try { localStorage.setItem(key(), v); } catch (e) {} }
  function text(id, v) { if ($(id).textContent !== String(v)) $(id).textContent = v; }
  for (var i = 0; i < SIM.STRIKES; i++) $('hungry').appendChild(document.createElement('i'));

  function shapeOf() { return root.clientWidth / Math.max(1, root.clientHeight - 80) > 1.1 ? 'wide' : 'tall'; }
  function resize() {
    var w = root.clientWidth, h = root.clientHeight; if (!w || !h) return;
    s.turn(shapeOf()); root.classList.toggle('wide', s.map === 'wide');
    var hud = document.querySelector('.hud').getBoundingClientRect(); root.style.setProperty('--tip', hud.bottom + 1 + 'px');
    D.size(view, w, h, Math.min(2, window.devicePixelRatio || 1), { top: hud.bottom + 4, bottom: h - 4 }, s);
  }

  // ---------- Screens ----------

  function show(title, note, main, second) {
    text('title', title); text('note', note); text('again', main); text('helper', second || ''); $('helper').hidden = !second; $('restart').hidden = state !== 'paused'; $('keys').hidden = state === 'over'; $('panel').hidden = false; $('panel').scrollTop = 0; root.classList.add('busy'); $('again').focus({ preventScroll: true });
  }
  function menu() {
    state = 'menu'; s = new SIM.Sim(5, { map: shapeOf() }); root.classList.add('menu');
    show('Camp Kitchen', 'Hungry trucks are rolling into camp, and jeeps won’t wait long. Run, cook, carry and wash up. Never serve it raw.', 'Cook alone', 'With a helper');
  }
  function begin(cooks) {
    crew = cooks; s = new SIM.Sim(Math.floor(Math.random() * 4294967296), { cooks: crew, map: shapeOf() }); told = {}; tips = []; endIn = 0; held = {}; helperIn = [0, 1, 1, 1]; ui.pops = []; ui.puffs = []; ui.tarp = ui.shake = 0; $('tip').hidden = true; tipFor = 0; root.classList.remove('menu'); resume(); resize(); hud();
    tip('start');
  }
  function resume() { state = 'playing'; $('panel').hidden = true; root.classList.remove('busy'); last = owed = 0; view.focus({ preventScroll: true }); }
  function pause() { if (state !== 'playing' || s.state !== 'playing') return; state = 'paused'; held = {}; steer(); SOUND.quiet(); show('Paused', s.fed + ' of ' + s.total + ' trucks fed, score ' + s.score.toLocaleString(), 'Keep cooking'); }
  function finish() {
    state = 'over'; endedAt = performance.now(); SOUND.quiet();
    var won = s.state === 'won', b = best(), record = s.score > b; if (record) keep(s.score);
    show(won ? (s.hungry ? 'Kitchen’s closed' : 'Everyone’s fed') : 'Word got around', (won ? '' : 'Five trucks left hungry, and the rest drove on by.\n') + s.fed + ' of ' + s.total + ' trucks fed, ' + s.perfect + (s.perfect === 1 ? ' dish' : ' dishes') + ' just right.\nYou scored ' + s.score.toLocaleString() + '.' + (record ? ' That’s your best yet!' : ' Your best is ' + b.toLocaleString() + '.'), crew > 1 ? 'Cook alone' : 'Cook again', crew > 1 ? 'Again, with a helper' : 'With a helper');
  }
  function go(cooks) {
    SOUND.wake();
    if (state === 'paused') return resume();
    if (state === 'over' && performance.now() - endedAt < 700) return;
    if (state !== 'playing') begin(cooks);
  }

  // One line at a time, the first time it matters. Short, so each fits on one row.
  var TIPS = {
    start: 'Tap the sausages, then the grill', ready: 'It’s cooked! Tap it, then the truck', jeep: 'Jeeps are in a hurry. Feed them first', wagon: 'Wagons wait longer, but order two dishes',
    wood: 'The fire’s low. Chop wood, then feed it', corn: 'Corn needs shucking before the grill', trout: 'For trout, tap the creek and catch one', plates: 'Dirty plates! Pick them up and wash them',
    raccoon: 'A raccoon! Tap it to chase it off', wind: 'Wind moves the heat, and throws sparks', spark: 'Something’s on fire! Tap it to stamp it out', rain: 'Rain! Run to the tarp before the fire dies', dry: 'Rain’s over. Tarp down before it burns',
    burnt: 'Burnt. Tap it to scrape it off', early: 'That’s still raw! It cools when you lift it', spat: 'Never serve it raw. They lose patience', noplates: 'No clean plates. Wash some at the tub'
  };
  var KEYED = { start: 'Click the sausages, then the grill. Or run with WASD and press Space', raccoon: 'A raccoon! Click it, or run at it and press Space' };
  function tip(name) { if (told[name]) return; told[name] = true; tips.push(name); if (tips.length > 3) tips.splice(1, 1); }
  function tell(dt) {
    if (tipFor > 0 && (tipFor -= dt) <= 0) $('tip').hidden = true;
    if (tipFor <= 0 && tips.length) { var n = tips.shift(); text('tip', (!touch.matches && KEYED[n]) || TIPS[n].replace(/Tap|tap/g, function (w) { return touch.matches ? w : w === 'Tap' ? 'Click' : 'click'; })); $('tip').hidden = false; tipFor = 4.5; }
  }

  // ---------- What just happened, shown and heard ----------

  function pop(words, p, color) { if (p) ui.pops.push({ text: words, x: p.x, y: p.y - D.unit() * 0.9, age: 0, life: 1.2, color: color }); }
  function puff(p, n, color) { if (!still.matches && p) for (var i = 0; i < n && ui.puffs.length < 80; i++) ui.puffs.push({ x: p.x + (Math.random() - 0.5) * 30, y: p.y, r: 4 + Math.random() * 6, vx: (Math.random() - 0.5) * 20, vy: -20 - Math.random() * 40, age: 0, life: 0.8 + Math.random() * 0.8, color: color || '#8FA3AB' }); }
  var BAD = '#FF9A7F', PLAIN = '#F3E6CB';
  function react() {
    var L = D.where(), fire = D.point(s, { type: 'fire' });
    s.events.splice(0).forEach(function (e) {
      var spot = e.spot != null ? D.point(s, { type: 'grill', i: e.spot }) : null, truck = e.slot != null ? D.point(s, { type: 'truck', i: e.slot }) : null, t = e.type;
      if (t === 'call') { if (e.convoy) { pop(e.name + ' convoy', { x: L.x, y: L.road - 10 }, PLAIN); SOUND.arrive(); } if (e.convoy === 1) tip('wagon'); if (e.convoy === 2) tip('corn'); if (e.convoy === 4) tip('trout'); }
      else if (t === 'parked') { if (e.kind === 0) { pop(SIM.TRUCKS[0].mood, truck); tip('jeep'); } }
      else if (t === 'honk') { SOUND.honk(s.slots[e.slot].truck.kind); nagIn = 2; }
      else if (t === 'put') { SOUND.put(); puff(spot, 3, PLAIN); }
      else if (t === 'grab' || t === 'drop' || t === 'cleared') SOUND.move();
      else if (t === 'took') SOUND.move();
      else if (t === 'early') { SOUND.no(); pop('Still raw!', spot, BAD); tip('early'); }
      else if (t === 'spat') { SOUND.spit(); ui.shake = 0.6; pop('Raw! Yuck!', truck, BAD); tip('spat'); }
      else if (t === 'caught' || t === 'washed') { SOUND.splash(); pop(t === 'caught' ? 'Got one!' : '+' + e.n + (e.n > 1 ? ' plates' : ' plate'), D.point(s, { type: t === 'caught' ? 'creek' : 'wash' }), PLAIN); }
      else if (t === 'chopped' || t === 'prepped') SOUND.chop();
      else if (t === 'no') { SOUND.no(); if (e.cook === ME) { var c = s.cooks[ME]; pop(e.why, D.point(s, { type: 'walk', x: c.x, y: c.y - 1.2 }), PLAIN); if (e.why === 'No clean plates') tip('noplates'); } }
      else if (t === 'ready') { SOUND.ready(); tip('ready'); }
      else if (t === 'burnt') { SOUND.toss(); puff(spot, 8, '#3C5361'); tip('burnt'); }
      else if (t === 'scraped') { SOUND.toss(); puff(spot, 4, '#3C5361'); }
      else if (t === 'toss') { SOUND.toss(); puff(fire, 5, '#3C5361'); }
      else if (t === 'serve') { SOUND.serve(e.stage === 'ready'); pop((e.stage === 'ready' ? 'Just right +' : 'Crispy +') + e.points, truck); }
      else if (t === 'fed') { SOUND.fed(); if (s.fed === 2) tip('plates'); }
      else if (t === 'convoy') pop('Whole convoy fed! +150', { x: L.x, y: L.grate - L.spot });
      else if (t === 'hungry') { SOUND.hungry(); ui.shake = 1; pop('Left hungry', truck, BAD); }
      else if (t === 'stoke') { SOUND.log(); puff(fire, 8, '#E0A23A'); }
      else if (t === 'low') tip('wood');
      else if (t === 'tarp') SOUND.tarp();
      else if (t === 'scorched') { SOUND.scorch(); ui.shake = 1; puff(fire, 22, '#3C5361'); pop('The tarp caught fire!', { x: L.x, y: L.grate - L.spot }, BAD); }
      else if (t === 'rain' || t === 'wind') tip(t); else if (t === 'dry') { if (s.tarp) tip('dry'); } else if (t === 'eyes') tip('raccoon');
      else if (t === 'spark') { SOUND.scorch(); tip('spark'); }
      else if (t === 'stamped') { SOUND.toss(); var at = D.point(s, { type: e.at }); puff(at, 7, '#8FA3AB'); pop('+15', at); }
      else if (t === 'shoo') { SOUND.bang(); var p = D.point(s, { type: 'walk', x: e.x, y: e.y }); pop('Shoo! +25', p); puff(p, 5, '#C9A26B'); }
      else if (t === 'stolen') { SOUND.stolen(); pop('Stolen!', spot, BAD); }
      else if (t === 'end') { endIn = 1.4; if (e.won) SOUND.won(); }
    });
    hud();
  }
  function hud() {
    $('heat').style.width = Math.min(100, s.fire) + '%'; root.classList.toggle('low', s.fire < 32); root.classList.toggle('fierce', s.fire >= 90); text('fed', s.fed + '/' + s.total); text('score', s.score.toLocaleString());
    [].forEach.call($('hungry').children, function (el, i) { el.classList.toggle('gone', i >= SIM.STRIKES - s.hungry); }); $('hungry').setAttribute('aria-label', s.hungry + ' of ' + SIM.STRIKES + ' trucks left hungry');
    // Point at where the thing in your hands goes
    var h = s.cooks[ME].hand, to = [];
    if (h && state === 'playing') {
      if (h.kind === 'log') to = [{ type: 'fire' }]; else if (h.kind === 'dirty') to = [{ type: 'wash' }]; else if (!h.prepped) to = [{ type: 'board' }];
      else if (h.plated) s.slots.forEach(function (_, i) { if (s.wants(i, h.food)) to.push({ type: 'truck', i: i }); }); else s.grill.forEach(function (g, i) { if (!g) to.push({ type: 'grill', i: i }); });
    }
    ui.hints = to;
  }

  // ---------- Input ----------

  function can() { return state === 'playing' && s.state === 'playing'; }
  function mute() { SOUND.mute(!SOUND.muted()); $('mute').setAttribute('aria-pressed', SOUND.muted()); }
  $('mute').setAttribute('aria-pressed', SOUND.muted()); ['mute', 'pause'].forEach(function (id) { $(id).addEventListener('mousedown', function (e) { e.preventDefault(); }); });
  $('mute').addEventListener('click', mute); $('pause').addEventListener('click', pause); $('again').addEventListener('click', function () { go(1); }); $('helper').addEventListener('click', function () { go(2); }); $('restart').addEventListener('click', function () { SOUND.wake(); begin(crew); });
  view.addEventListener('pointerdown', function (e) { if (e.button || !can()) return; e.preventDefault(); SOUND.wake(); s.send(ME, D.hit(s, e.clientX, e.clientY)); });
  root.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  document.addEventListener('touchmove', function (e) { if (state === 'playing') e.preventDefault(); }, { passive: false });

  var WAYS = { w: [0, -1], arrowup: [0, -1], s: [0, 1], arrowdown: [0, 1], a: [-1, 0], arrowleft: [-1, 0], d: [1, 0], arrowright: [1, 0] };
  function steer() { var x = 0, y = 0, any = false; Object.keys(held).forEach(function (k) { x += WAYS[k][0]; y += WAYS[k][1]; any = true; }); if (any || s.cooks[ME].drive) s.steer(ME, x, y); }
  // Space does the job at the nearest thing within reach
  function use() {
    var c = s.cooks[ME], m = SIM.MAPS[s.map], best = null, least = 1.5, all = Object.keys(m.places).map(function (n) { return { type: n }; });
    s.slots.forEach(function (_, i) { all.push({ type: 'truck', i: i }); }); for (var i = 0; i < SIM.SPOTS; i++) all.push({ type: 'grill', i: i }); s.raccoons.forEach(function (r) { if (r.state !== 'running') all.push({ type: 'raccoon', id: r.id }); });
    all.forEach(function (t) {
      var p = s.stand(t, c), d = Math.hypot(p.x - c.x, p.y - c.y); if (t.type === 'raccoon') d -= 0.8;
      var j = s.job(c, t); if (j.no != null) d += 0.9; // Prefer something that would work
      if (d < least) { least = d; best = t; }
    });
    if (best) s.send(ME, best, true);
  }
  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var k = e.key.toLowerCase();
    if (k === 'm') { if (!e.repeat) mute(); return; }
    if (k === 'p' || k === 'escape') { if (e.repeat) return; if (state === 'playing') pause(); else if (state === 'paused' && k === 'p') resume(); return; }
    if (state !== 'playing') return;
    SOUND.wake();
    if (WAYS[k]) { e.preventDefault(); if (!held[k]) { held[k] = true; if (can()) steer(); } }
    else if ((k === ' ' || k === 'enter') && !(document.activeElement && document.activeElement.closest('button'))) { e.preventDefault(); if (!e.repeat && can()) use(); }
  });
  window.addEventListener('keyup', function (e) { var k = e.key.toLowerCase(); if (held[k]) { delete held[k]; if (can()) steer(); } });
  window.addEventListener('blur', function () { held = {}; steer(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) { pause(); SOUND.quiet(); } });
  window.addEventListener('resize', resize); if (document.fonts && document.fonts.ready) document.fonts.ready.then(resize);

  // ---------- Frames ----------

  function frame(now) {
    requestAnimationFrame(frame);
    var dt = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now;
    if (state === 'playing') advance(dt); else if (state === 'menu') ui.time += dt;
    ui.calm = still.matches; ui.playing = state === 'playing'; D.draw(s, ui);
  }
  function advance(dt) {
    ui.time += dt; owed += dt;
    while (owed >= SIM.STEP) { owed -= SIM.STEP; s.step(); for (var n = 1; n < crew; n++) if (!s.cooks[n].plan.length && (helperIn[n] -= SIM.STEP) <= 0) { var t = BOT.next(s, n, HELPER); if (t) { s.send(n, t); helperIn[n] = HELPER.think * (0.6 + Math.random() * 0.8); } } }
    react(); tell(dt);
    ui.tarp += Math.max(-dt * 5, Math.min(dt * 5, (s.tarp ? 1 : 0) - ui.tarp)); ui.shake = still.matches ? 0 : Math.max(0, ui.shake - dt * 2);
    var me = s.cooks[ME], L = D.where(); if (me.moving && (stepIn -= dt) <= 0) { stepIn = 0.17; SOUND.step(); puff(D.point(s, { type: 'walk', x: me.x, y: me.y }), 1, '#9A6E38'); }
    if (me.need > 0.3 && !me.moving && (stepIn -= dt) <= 0) { stepIn = 0.32; SOUND.chop(); }
    // Anyone about to leave keeps honking
    if ((nagIn -= dt) <= 0) { nagIn = 2.4; s.slots.some(function (x) { var k = x.truck; if (k && k.state === 'waiting' && k.patience < k.wait * 0.3) { SOUND.honk(k.kind); return true; } return false; }); }
    if (Math.random() < dt * (1 + s.fire / 30)) puff({ x: L.x + s.wind * L.spot, y: L.grate - L.spot * 0.2 }, 1);
    if (s.scorch > 0 && Math.random() < dt * 20) puff({ x: L.x + (Math.random() - 0.5) * L.spot * 3, y: L.grate - L.spot * 1.1 }, 1, '#D9482F');
    s.sparks.forEach(function (f) { if (Math.random() < dt * 5) puff(D.point(s, { type: f.at }), 1, '#5B6F7B'); });
    s.grill.forEach(function (g, i) { var k = g && s.stage(g); if (k && k !== 'raw' && Math.random() < dt * (k === 'ready' ? 1.5 : 6)) puff(D.point(s, { type: 'grill', i: i }), 1, k === 'ready' ? PLAIN : '#3C5361'); });
    ui.puffs = ui.puffs.filter(function (p) { p.x += (p.vx + s.wind * 60) * dt; p.y += p.vy * dt; return (p.age += dt) < p.life; }); ui.pops = ui.pops.filter(function (p) { return (p.age += dt) < p.life; });
    SOUND.frame(s, dt);
    if (endIn > 0 && (endIn -= dt) <= 0) finish();
  }
  window.KITCHEN_GAME = { sim: function () { return s; }, state: function () { return state; }, advance: function (sec) { for (var i = 0; i < sec * 60 && state === 'playing'; i++) advance(1 / 60); } };
  menu(); resize(); hud(); requestAnimationFrame(frame);
})();
