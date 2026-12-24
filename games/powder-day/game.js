// Powder Day: the screens, the controls and the order of play. The rules are in sim.js and the pictures in draw.js.
(function () {
  'use strict';
  var SIM = window.POWDER_SIM, BOTS = window.POWDER_BOTS, D = window.POWDER_DRAW, SOUND = window.POWDER_SOUND, SHARE = window.POWDER_SHARE, PAD = window.CONVOY_PAD;
  var $ = function (id) { return document.getElementById(id); };
  var root = $('game'), view = $('view'), ctx = view.getContext('2d'), panel = $('panel');
  var touch = window.matchMedia('(hover: none) and (pointer: coarse)'), still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var BUILD_TIME = 90, MAX = 5, STYLES = ['mix', 'race', 'trick', 'mix', 'race'];

  var state = 'menu', paused = '', match = null, W = 0, H = 0, v = { w: 0, h: 0, k: 10, camX: 0, camY: 40, top: 0 };
  var last = 0, owed = 0, clock = 0, shownAt = 0, puffs = [], pops = [], tracks = [], bannerFor = 0, shake = 0;
  var keys = {}, stick = { x: 0, y: 0, id: null }, pressed = { jump: false, grab: false };
  var build = null, heat = null, onNext = null;

  function read(key, or) { try { var t = localStorage.getItem('powder-day-' + key); return t === null ? or : JSON.parse(t); } catch (e) { return or; } }
  function save(key, value) { try { localStorage.setItem('powder-day-' + key, JSON.stringify(value)); } catch (e) {} }

  // Seats: who's playing. role is 'you' (a person), 'computer' or 'off'.
  var seats = read('setup', null);
  if (!Array.isArray(seats) || seats.length !== MAX || seats.some(function (s) { return !s || !D.LOOKS[s.look]; })) seats = [0, 1, 2, 3, 4].map(function (i) { return { look: i, role: i === 0 ? 'you' : i < 3 ? 'computer' : 'off' }; });

  // ---------- Fitting ----------

  function resize() {
    W = root.clientWidth; H = root.clientHeight;
    var r = D.dpr();
    view.width = W * r; view.height = H * r;
    v.w = W; v.h = H;
  }
  function skyHeight() { return Math.max(46, Math.min(120, H * 0.13)); }
  function skiView() { v.k = Math.min(34, W / 20, H / 29); v.top = H * 0.4; }
  function buildView() {
    var foot = $('builder').hidden ? 0 : $('builder').offsetHeight, room = H - foot;
    v.k = Math.max(6, Math.min(24, (W - 30) / 33, room / 26)); v.top = room / 2; v.h = H;
    build.half = room / 2 / (v.k * D.SQUASH);
  }

  // ---------- Panels ----------

  function show(title, note, main, then, extras) {
    $('title').textContent = title; $('note').textContent = note || ''; $('next').textContent = main;
    $('body').innerHTML = ''; $('keys').textContent = '';
    $('share').hidden = !(extras && extras.share); $('quit').hidden = !(extras && extras.quit);
    onNext = then; shownAt = performance.now();
    panel.hidden = false; panel.scrollTop = 0; $('banner').hidden = true; $('combo').hidden = true;
    $('next').focus({ preventScroll: true });
  }
  function hidePanel() { panel.hidden = true; view.focus({ preventScroll: true }); }
  function next() {
    SOUND.wake();
    // A frantic last press shouldn't skip the screen it lands on.
    if (performance.now() - shownAt < 450 && state !== 'menu' && !paused) return;
    if (onNext) onNext();
  }
  function row(look, title, small, right) {
    var el = document.createElement('div'); el.className = 'row';
    var c = document.createElement('canvas'); c.width = c.height = 96; D.portrait(c, look);
    var words = document.createElement('div'), b = document.createElement('b'), s = document.createElement('small');
    b.textContent = title; s.textContent = small || ''; words.appendChild(b); words.appendChild(s);
    el.appendChild(c); el.appendChild(words);
    if (right) el.appendChild(right);
    $('body').appendChild(el);
    return el;
  }
  function points(n) { var e = document.createElement('span'); e.className = 'points'; e.textContent = n.toLocaleString(); return e; }
  function name(i) { return D.LOOKS[match.players[i].look].name; }
  function humans() { return match.players.filter(function (p) { return !p.cpu; }).length; }
  // What to call a player: "You" when there's only one person.
  function who(i) { return !match.players[i].cpu && humans() === 1 ? 'You' : name(i); }

  function menu() {
    state = 'menu'; paused = ''; match = null; build = null; heat = null; SOUND.skis(0);
    $('hud').hidden = $('builder').hidden = $('touch').hidden = true;
    demo();
    show('Powder Day', 'Build a ski run for the others, then race down theirs. Mind the bear.', 'Start', start);
    var rows = function (focus) {
      $('body').innerHTML = '';
      seats.forEach(function (seat, i) {
        var role = document.createElement('button'); role.type = 'button'; role.className = 'role quiet';
        role.textContent = seat.role === 'you' ? 'Person' : seat.role === 'computer' ? 'Computer' : 'Add';
        role.disabled = i === 0;
        role.setAttribute('aria-label', 'Seat ' + (i + 1) + ': ' + role.textContent);
        role.onclick = function () { seat.role = seat.role === 'off' ? 'computer' : seat.role === 'computer' ? 'you' : 'off'; save('setup', seats); rows(['role', i]); };
        var el = row(seat.look, seat.role === 'off' ? 'Empty seat' : D.LOOKS[seat.look].name, i === 0 ? 'Tap the face to change' : '', role);
        var face = document.createElement('button'); face.type = 'button'; face.className = 'face';
        face.setAttribute('aria-label', 'Change skier for seat ' + (i + 1));
        face.appendChild(el.firstChild); el.insertBefore(face, el.firstChild);
        // Choosing a skier swaps with whoever had it, so no two ever match.
        face.onclick = function () {
          var to = (seat.look + 1) % D.LOOKS.length;
          seats.forEach(function (o) { if (o !== seat && o.look === to) o.look = seat.look; });
          seat.look = to; save('setup', seats); rows(['face', i]);
        };
        el.style.opacity = seat.role === 'off' ? 0.6 : 1;
      });
      if (focus) { var b = $('body').querySelectorAll('.' + focus[0])[focus[1]]; if (b) b.focus({ preventScroll: true }); }
    };
    rows();
    var best = read('best', 0);
    $('keys').textContent = (best ? 'Best ' + best.toLocaleString() + '. ' : '') + (touch.matches ? 'Left thumb steers. Right thumb jumps and grabs.' : 'A D steer, S tuck, W brake, Space jump, Shift grab, P pause, M mute.');
  }

  // Something to look at behind the menu.
  var backdrop = null;
  function demo() {
    var pieces = BOTS.fill([], BOTS.hand(), BOTS.seeded(12));
    backdrop = { pieces: pieces };
    skiView(); v.camX = 0; v.camY = 60;
  }

  function start() {
    var players = seats.filter(function (s) { return s.role !== 'off'; }).map(function (s, i) { return { look: s.look, cpu: s.role === 'computer', points: 0, tricks: 0, crashes: 0, caught: 0 }; });
    if (players.length < 2) { $('note').textContent = 'Add at least one more skier.'; return; }
    match = { players: players, round: 1, rounds: players.length > 3 ? 2 : 3, seed: Math.floor(Math.random() * 1e9) };
    if (touch.matches && root.requestFullscreen && !document.fullscreenElement) try { root.requestFullscreen().catch(function () {}); } catch (e) {}
    round();
  }
  function round() { match.courses = []; match.course = 0; builder(0); }

  // ---------- Building ----------

  function builder(i) {
    if (i >= match.players.length) { ski(0); return; }
    var p = match.players[i], random = BOTS.seeded(match.seed + match.round * 101 + i);
    if (p.cpu) { finishCourse(i, BOTS.fill([], BOTS.hand(), random)); return; }
    state = 'handover'; heat = null; $('hud').hidden = $('touch').hidden = $('builder').hidden = true;
    show('Round ' + match.round + ' of ' + match.rounds, (humans() > 1 ? name(i) + ', build' : 'Build') + ' your ski run. The others have to get down it, and you’ll drive the bear.', 'Build', function () {
      state = 'build'; hidePanel();
      build = { i: i, pieces: [], left: {}, tool: 'kicker', time: BUILD_TIME, random: random, camY: SIM.CLEAR_TOP + 14, ghost: null, drag: null, half: 20 };
      SIM.ORDER.forEach(function (k) { build.left[k] = SIM.PIECES[k].hand; });
      $('builder').hidden = false; $('hud').hidden = false;
      $('label-a').textContent = 'Time left'; $('label-b').textContent = 'To place'; $('label-c').textContent = 'Builder'; $('stat-c').textContent = name(i);
      tray(); buildView(); tip();
    });
  }
  function tray() {
    var box = $('tray'); box.innerHTML = '';
    SIM.ORDER.forEach(function (k, n) {
      var b = document.createElement('button'); b.type = 'button';
      var c = document.createElement('canvas'); c.width = 80; c.height = 64;
      icon(c, k);
      var t = document.createElement('span'), count = document.createElement('b');
      t.textContent = SIM.PIECES[k].name; count.textContent = build.left[k];
      b.appendChild(c); b.appendChild(t); b.appendChild(count);
      b.setAttribute('aria-label', SIM.PIECES[k].name + ', ' + build.left[k] + ' left');
      b.setAttribute('aria-pressed', build.tool === k);
      b.className = build.left[k] ? '' : 'none';
      b.onmousedown = function (e) { e.preventDefault(); };
      b.onclick = function () { build.tool = k; build.ghost = null; tray(); tip(); };
      box.appendChild(b);
    });
    var left = SIM.ORDER.reduce(function (s, k) { return s + build.left[k]; }, 0);
    $('stat-b').textContent = left;
    $('auto').disabled = !left;
  }
  function icon(canvas, kind) {
    // Fitted to everything the picture reaches, so nothing is cut off.
    var c = canvas.getContext('2d'), P = SIM.PIECES[kind], r = D.dpr();
    var box = D.BOX[kind] || [P.w / 2, P.h * D.SQUASH / 2, P.h * D.SQUASH / 2];
    var mini = { w: canvas.width / r, h: canvas.height / r, camX: 0, camY: 0 };
    mini.k = Math.min(mini.w / (box[0] * 2), mini.h / (box[1] + box[2]));
    mini.top = (mini.h - (box[1] + box[2]) * mini.k) / 2 + box[1] * mini.k;
    D.use(c); c.setTransform(D.dpr(), 0, 0, D.dpr(), 0, 0);
    var course = { pieces: [{ kind: kind, x: 0, y: 0 }] };
    if (kind === 'ice' || kind === 'moguls') { D.ground(mini, course); }
    else D.put(mini, kind, 0, 0);
    D.use(ctx);
  }
  function tip(words, bad) {
    $('tip').textContent = words || SIM.PIECES[build.tool].tip + ' ' + (touch.matches ? 'Tap to place, drag to scroll.' : 'Click to place, scroll to move.');
    $('tip').style.color = bad ? '#A3352A' : '';
    build.tipFor = words ? 2.5 : 0;
  }
  function pieceAt(x, y) {
    for (var i = build.pieces.length - 1; i >= 0; i--) {
      var p = build.pieces[i], P = SIM.PIECES[p.kind];
      if (Math.abs(p.x - x) <= Math.max(1, P.w / 2) && Math.abs(p.y - y) <= Math.max(2, P.h / 2)) return i;
    }
    return -1;
  }
  function placeAt(x, y) {
    var i = pieceAt(x, y);
    if (i >= 0) { // Picks it back up.
      var p = build.pieces.splice(i, 1)[0]; build.left[p.kind]++; build.tool = p.kind; SOUND.place(); tray(); tip('Picked up the ' + SIM.PIECES[p.kind].name.toLowerCase() + '.'); return;
    }
    var k = build.tool;
    if (!build.left[k]) { tip('None of those left.', true); SOUND.no(); return; }
    var piece = { kind: k, x: Math.round(x), y: Math.round(y) }, no = SIM.refuse(build.pieces, piece);
    if (no) { tip(no, true); SOUND.no(); return; }
    build.pieces.push(piece); build.left[k]--; SOUND.place();
    if (!build.left[k]) build.tool = SIM.ORDER.filter(function (o) { return build.left[o]; })[0] || k;
    tray(); tip();
  }
  function scrollTo(y) { build.camY = Math.max(build.half - 8, Math.min(SIM.LENGTH + 10 - build.half, y)); }
  function autoPlace() {
    if (state !== 'build') return;
    var kinds = BOTS.hand().filter(function (k, n, all) { return all.slice(0, n + 1).filter(function (o) { return o === k; }).length <= build.left[k]; });
    var before = build.pieces.length;
    build.pieces = BOTS.fill(build.pieces, kinds, build.random);
    build.pieces.slice(before).forEach(function (p) { build.left[p.kind]--; });
    SOUND.place(); tray(); tip('Placed. Tap anything to move it.');
  }
  function doneBuilding() {
    if (state !== 'build') return;
    autoPlace();
    var b = build; build = null; $('builder').hidden = true;
    finishCourse(b.i, b.pieces);
  }
  function finishCourse(i, pieces) {
    var course = { pieces: pieces };
    match.courses[i] = { course: course, owner: i, par: BOTS.par(course), results: [], tracks: {} };
    builder(i + 1);
  }

  // ---------- Skiing ----------

  // One person at a time, with all the computer's skiers in the first turn. Earlier turns come back as ghosts.
  function ski(c) {
    match.course = c;
    var course = match.courses[c], others = match.players.map(function (p, i) { return i; }).filter(function (i) { return i !== c; });
    var people = others.filter(function (i) { return !match.players[i].cpu; }), cpus = others.filter(function (i) { return match.players[i].cpu; });
    course.queue = people.length ? people.map(function (i, n) { return n ? [i] : [i].concat(cpus); }) : [cpus];
    turn();
  }
  function turn() {
    var course = match.courses[match.course], ids = course.queue.shift(), owner = course.owner;
    var me = match.players[ids[0]].cpu ? -1 : ids[0], driver = match.players[owner].cpu ? -1 : owner;
    var run = new SIM.Run(course.course, ids);
    heat = { run: run, me: me, driver: driver, bots: {}, count: 2.4, ended: 0, steering: 0, trace: {}, tick: 0, said: {} };
    ids.forEach(function (i) { heat.trace[i] = []; if (match.players[i].cpu) heat.bots[i] = new BOTS.Skier(STYLES[i], 'normal', match.seed + match.round * 17 + i * 5 + match.course); });
    state = 'ready'; $('hud').hidden = $('touch').hidden = true; puffs = []; pops = []; tracks = [];
    skiView(); v.camX = 0; v.camY = 4; follow(1);
    var title = owner === me ? '' : who(owner) === 'You' ? 'Your mountain' : name(owner) + '’s mountain';
    var line = me >= 0 ? (humans() > 1 ? name(me) + ', you’re up.' : 'You’re up.') + (driver >= 0 && driver !== me ? ' ' + name(driver) + ' has the bear.' : '') :
      driver >= 0 ? (humans() > 1 ? name(driver) + ', you’re' : 'You’re') + ' the bear. Catch them.' : 'The computer’s skiers head down.';
    show(title, line, 'Drop in', function () {
      state = 'ski'; hidePanel(); owed = 0; keys = {}; releaseTouch();
      $('hud').hidden = false; $('label-a').textContent = 'Time'; $('label-b').textContent = 'Tricks'; $('label-c').textContent = 'Speed +';
      $('touch').hidden = !(touch.matches && (heat.me >= 0 || heat.driver >= 0));
      var bearOnly = heat.me < 0;
      $('jump').textContent = bearOnly ? 'Lunge' : 'Jump'; $('grab').hidden = bearOnly;
    });
    if (me >= 0) $('keys').textContent = touch.matches ? 'Pull the stick down to tuck. In the air it spins and flips.' :
      driver >= 0 && driver !== me ? 'Skier: WASD, Space, Shift. Bear: arrows and Enter.' : 'A D steer, S tuck, Space jump. In the air: A D spin, W S flip, Shift grab.';
    else if (driver >= 0) $('keys').textContent = touch.matches ? 'Steer with the stick. Lunge when you’re close.' : 'A D or arrows steer the bear. Space lunges.';
  }

  // ---------- Input ----------

  var LEFT = ['KeyA'], RIGHT = ['KeyD'], UP = ['KeyW'], DOWN = ['KeyS'];
  function any(list) { return list.some(function (k) { return keys[k]; }); }
  function pads() { try { return [].filter.call(navigator.getGamepads(), function (p) { return p && p.connected; }); } catch (e) { return []; } }
  function padInput(p) {
    function down(i) { return !!p.buttons[i] && p.buttons[i].pressed; }
    var x = (down(15) ? 1 : 0) - (down(14) ? 1 : 0), y = (down(13) ? 1 : 0) - (down(12) ? 1 : 0);
    if (!x && Math.abs(p.axes[0]) > 0.25) x = p.axes[0];
    if (!y && Math.abs(p.axes[1]) > 0.45) y = p.axes[1];
    return { x: x, y: y, jump: down(0), grab: down(2) };
  }
  function mix(a, b) { return { x: Math.abs(b.x) > Math.abs(a.x) ? b.x : a.x, y: Math.abs(b.y) > Math.abs(a.y) ? b.y : a.y, jump: a.jump || b.jump, grab: a.grab || b.grab }; }
  // set: 'all' keys, the left hand's ('skier') or the arrows ('bear').
  function keyInput(set) {
    var arrows = set !== 'skier', wasd = set !== 'bear';
    var l = (wasd && any(LEFT)) || (arrows && keys.ArrowLeft), r = (wasd && any(RIGHT)) || (arrows && keys.ArrowRight);
    var u = (wasd && any(UP)) || (arrows && keys.ArrowUp), d = (wasd && any(DOWN)) || (arrows && keys.ArrowDown);
    return {
      x: (r ? 1 : 0) - (l ? 1 : 0), y: (d ? 1 : 0) - (u ? 1 : 0),
      jump: !!((wasd && keys.Space) || (arrows && (keys.Enter || (set === 'all' && keys.Space)))),
      grab: !!((wasd && (keys.ShiftLeft || keys.KeyE || keys.KeyJ)) || (set === 'all' && keys.ShiftRight))
    };
  }
  function touchInput() { return { x: stick.x, y: stick.y, jump: pressed.jump, grab: pressed.grab }; }
  function inputs() {
    var me = heat.me, driver = heat.driver, two = me >= 0 && driver >= 0 && me !== driver, list = pads(), mine = null, bear = null;
    if (me >= 0) {
      mine = mix(keyInput(two ? 'skier' : 'all'), touchInput());
      if (list[0]) mine = mix(mine, padInput(list[0]));
    }
    if (driver >= 0 && driver !== me) {
      var b = two ? keyInput('bear') : mix(keyInput('all'), touchInput());
      var p = list[two ? 1 : 0];
      if (p) b = mix(b, padInput(p));
      // Whenever the builder isn't touching anything, the bear hunts by itself.
      if (b.x || b.jump) heat.steering = 1.5;
      if (heat.steering > 0) { heat.steering -= SIM.STEP; bear = b; }
    }
    return { mine: mine, bear: bear };
  }

  function releaseTouch() { stick.x = stick.y = 0; stick.id = null; pressed.jump = pressed.grab = false; $('jump').classList.remove('held'); $('grab').classList.remove('held'); knob(0, 0); }
  function knob(x, y) { $('stick').firstChild.style.transform = 'translate(' + x * 40 + 'px,' + y * 40 + 'px)'; }
  function stickAt(e) {
    var r = $('stick').getBoundingClientRect();
    var x = (e.clientX - stick.ox) / 46, y = (e.clientY - stick.oy) / 46, l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    stick.x = Math.abs(x) < 0.15 ? 0 : x; stick.y = Math.abs(y) < 0.45 ? 0 : y > 0 ? 1 : -1;
    knob(x, y); return r;
  }
  $('pad-zone').addEventListener('pointerdown', function (e) {
    if (stick.id !== null) return;
    e.preventDefault(); stick.id = e.pointerId;
    try { this.setPointerCapture(e.pointerId); } catch (err) {}
    // The stick starts wherever the thumb lands.
    stick.ox = e.clientX; stick.oy = e.clientY; stickAt(e);
  });
  $('pad-zone').addEventListener('pointermove', function (e) { if (e.pointerId === stick.id) stickAt(e); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (t) { $('pad-zone').addEventListener(t, function (e) { if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; knob(0, 0); } }); });
  ['jump', 'grab'].forEach(function (id) {
    var b = $(id);
    b.addEventListener('pointerdown', function (e) { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (err) {} pressed[id] = true; b.classList.add('held'); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (t) { b.addEventListener(t, function () { pressed[id] = false; b.classList.remove('held'); }); });
    b.addEventListener('touchend', function (e) { e.preventDefault(); });
  });

  view.addEventListener('pointerdown', function (e) {
    if (state !== 'build' || paused) return;
    e.preventDefault(); view.focus({ preventScroll: true });
    try { view.setPointerCapture(e.pointerId); } catch (err) {}
    build.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, camY: build.camY, moved: false, map: e.clientX > W - 34 };
    if (build.drag.map) scrollTo(e.clientY / (H - $('builder').offsetHeight) * SIM.LENGTH);
  });
  function ground(e) { return { x: v.camX + (e.clientX - W / 2) / v.k, y: v.camY + (e.clientY - v.top) / (v.k * D.SQUASH) }; }
  view.addEventListener('pointermove', function (e) {
    if (state !== 'build' || paused) return;
    var d = build.drag;
    if (d && d.id === e.pointerId) {
      if (d.map) { scrollTo(e.clientY / (H - $('builder').offsetHeight) * SIM.LENGTH); return; }
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 9) d.moved = true;
      if (d.moved) { scrollTo(d.camY - (e.clientY - d.y) / (v.k * D.SQUASH)); build.ghost = null; }
    } else if (e.pointerType === 'mouse') { var g = ground(e); build.ghost = { x: Math.round(g.x), y: Math.round(g.y) }; }
  });
  view.addEventListener('pointerup', function (e) {
    if (state !== 'build' || paused) return;
    var d = build.drag; build.drag = null;
    if (!d || d.moved || d.map) return;
    var g = ground(e); placeAt(g.x, g.y);
  });
  view.addEventListener('pointercancel', function () { if (build) build.drag = null; });
  view.addEventListener('pointerleave', function () { if (build) build.ghost = null; });
  view.addEventListener('wheel', function (e) { if (state === 'build' && !paused) { e.preventDefault(); scrollTo(build.camY + e.deltaY / v.k); } }, { passive: false });

  // In the builder, a keyboard or controller moves a marker over the snow.
  function cursor(dx, dy) {
    var g = build.ghost || { x: 0, y: Math.round(build.camY) };
    g = { x: Math.max(-14, Math.min(14, g.x + dx)), y: Math.max(SIM.CLEAR_TOP, Math.min(SIM.LENGTH - SIM.CLEAR_END, g.y + dy)) };
    build.ghost = g; scrollTo(g.y);
  }
  function cycle(step) { var i = SIM.ORDER.indexOf(build.tool); build.tool = SIM.ORDER[(i + step + SIM.ORDER.length) % SIM.ORDER.length]; tray(); tip(); }

  document.addEventListener('keydown', function (e) {
    var c = e.code;
    if (c === 'KeyM' && !e.repeat) { mute(); return; }
    if ((c === 'KeyP' || c === 'Escape') && !e.repeat) { if (paused) resume(); else pause(); return; }
    if (paused) return;
    if (state === 'ski') { keys[c] = true; if (/^(Arrow|Space|Enter)/.test(c)) e.preventDefault(); return; }
    if (state === 'build') {
      var step = e.shiftKey ? 8 : 2;
      if (c === 'ArrowLeft' || c === 'KeyA') cursor(-1, 0);
      else if (c === 'ArrowRight' || c === 'KeyD') cursor(1, 0);
      else if (c === 'ArrowUp' || c === 'KeyW') cursor(0, -step);
      else if (c === 'ArrowDown' || c === 'KeyS') cursor(0, step);
      else if (/^Digit[1-8]$/.test(c)) { build.tool = SIM.ORDER[+c.slice(5) - 1]; tray(); tip(); }
      else if (c === 'KeyQ' || c === 'KeyE') cycle(c === 'KeyQ' ? -1 : 1);
      // Space places, unless a button has the focus.
      else if (c === 'Space' && !/BUTTON|A/.test(document.activeElement.tagName) && build.ghost) placeAt(build.ghost.x, build.ghost.y);
      else return;
      e.preventDefault(); return;
    }
    if ((c === 'Space' || c === 'Enter') && !panel.hidden && !/BUTTON|^A$/.test(document.activeElement.tagName)) { e.preventDefault(); if (!e.repeat) next(); }
  });
  document.addEventListener('keyup', function (e) {
    delete keys[e.code];
    // A button with the focus would press itself when Space is let go after skiing.
    if (state === 'ski' && e.code === 'Space') e.preventDefault();
  });
  window.addEventListener('blur', function () { keys = {}; releaseTouch(); });

  function mute() { SOUND.wake(); SOUND.mute(!SOUND.muted()); $('mute').setAttribute('aria-pressed', SOUND.muted()); }
  function pause() {
    if (state !== 'ski' && state !== 'build') return;
    paused = state; keys = {}; releaseTouch(); SOUND.skis(0);
    show('Paused', 'Round ' + match.round + ' of ' + match.rounds, 'Keep going', resume, { quit: true });
  }
  function resume() { if (!paused) return; paused = ''; last = 0; hidePanel(); }
  document.addEventListener('visibilitychange', function () { if (document.hidden) { pause(); SOUND.skis(0); } });
  $('mute').onclick = mute; $('mute').setAttribute('aria-pressed', SOUND.muted());
  $('pause').onclick = pause;
  ['mute', 'pause', 'auto', 'done'].forEach(function (id) { $(id).onmousedown = function (e) { e.preventDefault(); }; });
  $('auto').onclick = autoPlace; $('done').onclick = doneBuilding;
  $('next').onclick = next; $('quit').onclick = menu;

  PAD.start({
    choices: function () {
      if (state === 'ski' && !paused) return null;
      if (state === 'build' && !paused) return null;
      return [].filter.call(panel.querySelectorAll('button, a'), function (el) { return el.offsetParent && !el.disabled; });
    },
    first: function () { return $('next'); },
    press: function (i) {
      if (i === 9) { if (paused) resume(); else pause(); return true; }
      if (paused) { if (i === 1) { resume(); return true; } return false; }
      if (state === 'ski') return true;
      if (state === 'build') {
        if (i === 12) cursor(0, -2); else if (i === 13) cursor(0, 2); else if (i === 14) cursor(-1, 0); else if (i === 15) cursor(1, 0);
        else if (i === 0) { if (build.ghost) placeAt(build.ghost.x, build.ghost.y); else cursor(0, 0); }
        else if (i === 4) cycle(-1); else if (i === 5) cycle(1);
        else if (i === 3) doneBuilding(); else if (i === 2) autoPlace();
        return true;
      }
      return false;
    }
  });

  // ---------- Playing ----------

  function banner(words, time, danger) { $('banner').textContent = words; $('banner').className = danger ? 'danger' : ''; $('banner').hidden = false; bannerFor = time; }
  function pop(x, y, words, color) { pops.push({ x: x, y: y, age: 0, text: words, color: color || '#22333F' }); }
  function puff(x, y, size) { if (!still.matches && puffs.length < 140) puffs.push({ x: x + (Math.random() - 0.5) * 0.6, y: y, age: 0, size: size }); }

  function skierOf(id) { return heat.run.skiers.filter(function (s) { return s.id === id; })[0]; }
  function handle(e) {
    var s = e.who >= 0 ? skierOf(e.who) : null, mine = e.who === heat.me;
    if (e.type === 'jump') { if (mine) SOUND.jump(); }
    else if (e.type === 'land') { if (mine) SOUND.land(); for (var i = 0; i < 6; i++) puff(s.x, s.y, 0.5); }
    else if (e.type === 'trick') { if (mine) { SOUND.trick(e.mult); pop(s.x, s.y, e.name + ' +' + e.points, '#A9672F'); } }
    else if (e.type === 'bank') { if (mine) { SOUND.bank(); pop(s.x, s.y - 2, 'Banked ' + e.points, '#22333F'); } }
    else if (e.type === 'crash') { for (i = 0; i < 12; i++) puff(s.x, s.y, 1); if (mine) { SOUND.crash(); shake = 1; if (e.why !== 'The bear got you') banner(e.why, 1.4); if (navigator.vibrate && touch.matches) navigator.vibrate(60); } }
    else if (e.type === 'wake') { SOUND.wake_bear(); banner(mine ? 'Something’s waking up behind you' : e.who >= 0 && heat.me < 0 ? 'The bear is up' : 'The bear is up', 1.6, true); }
    else if (e.type === 'chase') { if (mine) banner('Bear! Tuck or dodge', 1.8, true); }
    else if (e.type === 'caught') { SOUND.caught(); shake = 1; banner(mine ? 'The bear got you' : 'The bear got ' + name(e.who), 2, true); for (i = 0; i < 20; i++) puff(s.x, s.y, 1.4); }
    else if (e.type === 'tired') { if (mine) banner('You lost the bear', 1.4); else if (heat.me < 0) banner('The bear gave up', 1.4); }
    else if (e.type === 'finish' && mine) { banner('Down in ' + s.time.toFixed(1) + ' seconds', 2); SOUND.bank(); }
  }

  function follow(snap) {
    var run = heat.run, f = heat.me >= 0 ? skierOf(heat.me) : null;
    if (!f) f = run.bear.state === 'chase' ? skierOf(run.bear.target) : run.skiers.filter(function (s) { return !s.done; }).sort(function (a, b) { return b.y - a.y; })[0] || run.skiers[0];
    var room = Math.max(0, 18 - W / 2 / v.k), x = Math.max(-room, Math.min(room, f.x));
    v.camX += (x - v.camX) * (snap || 0.12);
    v.camY = snap ? f.y : v.camY + (f.y - v.camY) * (heat.me >= 0 ? 1 : 0.15);
  }

  function step(dt) {
    var run = heat.run;
    owed += dt;
    while (owed >= SIM.STEP && !run.over) {
      owed -= SIM.STEP;
      var mine = inputs(), all = {};
      if (heat.me >= 0) all[heat.me] = mine.mine;
      run.skiers.forEach(function (s) { if (heat.bots[s.id]) all[s.id] = s.done ? { x: 0, y: 0 } : heat.bots[s.id].step(run, s, SIM.STEP); });
      run.step(all, mine.bear);
      if (++heat.tick % 4 === 0) run.skiers.forEach(function (s) { heat.trace[s.id].push([s.x, s.y, s.z, s.a + s.spin, s.flip, s.down, s.done]); });
      run.events.splice(0).forEach(handle);
    }
    run.skiers.forEach(function (s) {
      if (s.done || s.air || s.down > 0) return;
      if (heat.tick % 3 === 0) tracks.push({ id: s.id, x: s.x, y: s.y });
      if ((s.tuck || Math.abs(s.a) > 0.6) && Math.random() < 0.3) puff(s.x, s.y - 0.3, 0.6);
    });
    if (tracks.length > 900) tracks.splice(0, tracks.length - 900);
    follow();
    var me = heat.me >= 0 ? skierOf(heat.me) : null;
    SOUND.skis(me && !me.done && !me.air && me.down <= 0 ? me.v : 0, me && !me.rail);
    hud(me);
    if (run.over) { heat.ended += dt; if (heat.ended > 1.6) endTurn(); }
  }
  function text(id, value) { if ($(id).textContent !== String(value)) $(id).textContent = value; }
  function hud(me) {
    var s = me || heat.run.skiers[0];
    text('stat-a', (s.done ? s.time : heat.run.time).toFixed(1));
    text('stat-b', s.style.toLocaleString()); text('stat-c', Math.round(s.fast));
    var show = me && me.chain > 0;
    $('combo').hidden = !show;
    if (show) { $('combo').firstChild.textContent = 'Combo ' + me.pending + ' × ' + SIM.mult(me.chain); $('combo').lastChild.style.width = Math.max(0, me.hold / SIM.SCORE.hold) * 100 + '%'; }
  }

  function endTurn() {
    var course = match.courses[match.course];
    heat.run.skiers.forEach(function (s) {
      course.results.push(SIM.result(s, course.par));
      course.tracks[s.id] = heat.trace[s.id];
      var p = match.players[s.id]; p.crashes += s.crashes; p.caught += s.caught; p.tricks += Object.keys(s.used).filter(function (k) { return !/^gate|Gate|Close/.test(k); }).length;
    });
    SOUND.skis(0);
    if (course.queue.length) turn(); else courseResults();
  }
  function courseResults() {
    var course = match.courses[match.course], owner = course.owner, results = SIM.standings(course.results).sort(function (a, b) { return b.total - a.total; });
    state = 'results'; $('hud').hidden = $('touch').hidden = true;
    var caught = 0, crashes = 0;
    results.forEach(function (r) { match.players[r.id].points += r.total; caught += r.caught; crashes += r.crashes; });
    var pay = caught * SIM.SCORE.catchPay + crashes * SIM.SCORE.trap;
    match.players[owner].points += pay;
    var more = match.course + 1 < match.players.length;
    show(who(owner) === 'You' ? 'Your mountain' : name(owner) + '’s mountain', '', 'Next', function () { if (more) ski(match.course + 1); else roundResults(); });
    results.forEach(function (r) {
      var bits = [r.time.toFixed(1) + ' s +' + r.pace];
      if (r.style) bits.push('tricks +' + r.style);
      if (r.speed) bits.push('speed +' + r.speed);
      if (r.place) bits.push('order +' + r.place);
      if (r.crashes) bits.push(r.crashes + (r.crashes > 1 ? ' crashes' : ' crash') + ' −' + r.crashes * SIM.SCORE.crash);
      if (r.caught) bits.push('caught −' + SIM.SCORE.caught);
      row(match.players[r.id].look, who(r.id), bits.join(', '), points(r.total));
    });
    row(match.players[owner].look, who(owner) + ' built it', caught || crashes ? (caught ? 'Bear caught ' + caught + '. ' : '') + (crashes ? crashes + (crashes > 1 ? ' crashes' : ' crash') + '.' : '') : 'Everyone got down clean.', points(pay));
  }
  function ranked() { return match.players.map(function (p, i) { return i; }).sort(function (a, b) { return match.players[b].points - match.players[a].points; }); }
  function roundResults() {
    var order = ranked(), over = match.round >= match.rounds;
    state = over ? 'over' : 'results';
    var top = order[0], title = over ? (who(top) === 'You' ? 'You win!' : name(top) + ' wins') : 'After round ' + match.round;
    show(title, over ? '' : match.rounds - match.round > 1 ? match.rounds - match.round + ' rounds to go.' : 'Last round next.', over ? 'Play again' : 'Next round', function () {
      if (over) { start(); return; }
      match.round++; round();
    }, { share: over, quit: over });
    order.forEach(function (i, n) { row(match.players[i].look, (n + 1) + '. ' + who(i), '', points(match.players[i].points)); });
    if (!over) return;
    var mine = order.filter(function (i) { return !match.players[i].cpu; })[0], best = read('best', 0);
    if (match.players[mine].points > best) {
      // On their own row, so it can't read as being about whoever won.
      save('best', match.players[mine].points);
      $('body').children[order.indexOf(mine)].querySelector('small').textContent = who(mine) === 'You' ? 'Your best score yet' : name(mine) + '’s best score yet';
    }
    var p = match.players[mine], words = SHARE.text(order.map(function (i) { return { name: name(i), points: match.players[i].points, mine: i === mine }; }), p);
    $('share').onclick = function () { SHARE.send(words, $('share')); };
  }

  // ---------- Drawing ----------

  function drawSkier(look, x, y, z, p, alpha) {
    var k = v.k, X = D.sx(v, x), Y = D.sy(v, y);
    ctx.globalAlpha = alpha || 1;
    if (z > 0.05) D.oval('rgba(34,51,63,.22)', X, Y, k * 0.6 * Math.max(0.5, 1 - z / 8), k * 0.25);
    D.skier(look, X, Y - z * k, k * 1.25, p);
    ctx.globalAlpha = 1;
  }
  function render() {
    var r = D.dpr();
    D.use(ctx);
    ctx.setTransform(r, 0, 0, r, 0, 0);
    if (shake > 0 && !still.matches) ctx.translate((Math.random() - 0.5) * 10 * shake, (Math.random() - 0.5) * 10 * shake);
    var course = state === 'build' || paused === 'build' ? { pieces: build.pieces } : heat ? heat.run.course : match && match.courses[match.course] ? match.courses[match.course].course : backdrop;
    if (!course) return;
    if (build) { buildView(); v.camX = 0; v.camY = build.camY; }
    D.ground(v, course);
    var extra = [];
    if (heat && !build) {
      tracks.forEach(function (t) { ctx.fillStyle = '#C6D5DC'; [-0.22, 0.22].forEach(function (d) { ctx.fillRect(D.sx(v, t.x + d) - v.k * 0.06, D.sy(v, t.y), v.k * 0.12, v.k * 0.3); }); });
      var run = heat.run, past = match.courses[match.course].tracks, at = heat.tick >> 2;
      Object.keys(past).forEach(function (id) {
        var g = past[id][Math.min(at, past[id].length - 1)];
        if (!g || g[6]) return;
        extra.push({ y: g[1], draw: function () { drawSkier(match.players[id].look, g[0], g[1], g[2], { heading: g[3], flip: g[4], down: g[5], air: g[2] > 0.05 }, 0.45); } });
      });
      run.skiers.forEach(function (s) {
        extra.push({ y: s.y + (s.rail ? 8 : 0), draw: function () {
          drawSkier(match.players[s.id].look, s.x, s.y, s.z, { heading: s.a + s.spin, flip: s.flip, air: s.air, tuck: s.tuck, grab: s.air && s.grabbing, down: s.down });
          // A marker over your own skier.
          if (s.id === heat.me && run.skiers.length > 1) { var X = D.sx(v, s.x), Y = D.sy(v, s.y) - s.z * v.k - v.k * 2.9; D.shape('#A9672F', [X - 6, Y - 7, X + 6, Y - 7, X, Y + 1]); }
        } });
      });
      var b = run.bear;
      if (b.state === 'chase' || b.state === 'eat') extra.push({ y: b.y, draw: function () { D.bear(v, b, clock); } });
    }
    D.standing(v, course, extra);
    puffs.forEach(function (p) { ctx.globalAlpha = Math.max(0, 0.9 - p.age * 1.6); D.disc('#FFFFFF', D.sx(v, p.x), D.sy(v, p.y) - p.age * v.k, v.k * 0.18 * p.size * (1 + p.age * 2)); });
    ctx.globalAlpha = 1;
    if (heat && !build) {
      // A bear just off the top of the screen still shows where it is.
      var bear = heat.run.bear;
      if (bear.state === 'chase' && D.sy(v, bear.y) < skyHeight()) { var bx = D.sx(v, bear.x), by = skyHeight() + 14; D.disc('#A3352A', bx, by, 13); D.shape('#FBF6EA', [bx - 5, by + 3, bx, by - 6, bx + 5, by + 3]); }
    }
    ctx.textAlign = 'center'; ctx.font = '800 ' + Math.max(16, v.k) + 'px Rokkitt, Rockwell, Georgia, serif';
    pops.forEach(function (p) {
      var X = Math.max(80, Math.min(W - 80, D.sx(v, p.x))), Y = D.sy(v, p.y) - v.k * 3 - p.age * 30;
      ctx.globalAlpha = Math.max(0, Math.min(1, 2.4 - p.age * 2));
      ctx.lineWidth = 4; ctx.strokeStyle = '#FBF6EA'; ctx.lineJoin = 'round'; ctx.strokeText(p.text, X, Y); ctx.fillStyle = p.color; ctx.fillText(p.text, X, Y);
    });
    ctx.globalAlpha = 1;
    if (build) builderMarks(course); else D.skyline(W, skyHeight());
    if (state === 'ski' && heat) {
      // How far down, with everyone on it.
      var top = skyHeight() + 34, tall = H * 0.3, lx = W - 12;
      D.line('#3C5361', 3, [lx, top, lx, top + tall]);
      heat.run.skiers.forEach(function (s) { var c = D.LOOKS[match.players[s.id].look]; D.disc(c.jacket, lx, top + tall * s.y / SIM.LENGTH, s.id === heat.me ? 6 : 4); });
      if (heat.run.bear.state !== 'gone') D.disc('#7A4A2B', lx - 9, top + tall * (heat.run.bear.state === 'asleep' ? heat.run.den.y : heat.run.bear.y) / SIM.LENGTH, 4);
    }
    if (state === 'ski' && heat.count > 0) {
      ctx.font = '800 ' + Math.min(W, H) * 0.22 + 'px Rokkitt, Rockwell, Georgia, serif';
      var n = String(Math.ceil(heat.count / 0.8));
      ctx.lineWidth = 8; ctx.strokeStyle = '#FBF6EA'; ctx.strokeText(n, W / 2, H * 0.62); ctx.fillStyle = '#22333F'; ctx.fillText(n, W / 2, H * 0.62);
    }
  }
  function builderMarks(course) {
    var g = build.ghost;
    if (g && build.left[build.tool] && pieceAt(g.x, g.y) < 0) {
      var P = SIM.PIECES[build.tool], no = SIM.refuse(build.pieces, { kind: build.tool, x: g.x, y: g.y });
      ctx.globalAlpha = 0.35; ctx.fillStyle = no ? '#A3352A' : '#E0A23A';
      ctx.fillRect(D.sx(v, g.x - P.w / 2), D.sy(v, g.y - P.h / 2), P.w * v.k, P.h * v.k * D.SQUASH);
      ctx.globalAlpha = 1;
    } else if (g) { D.line('#A9672F', 3, [D.sx(v, g.x) - 8, D.sy(v, g.y), D.sx(v, g.x) + 8, D.sy(v, g.y)]); D.line('#A9672F', 3, [D.sx(v, g.x), D.sy(v, g.y) - 8, D.sx(v, g.x), D.sy(v, g.y) + 8]); }
    // The whole run down the right-hand side.
    var tall = H - $('builder').offsetHeight - 70, top = 62, x = W - 26;
    ctx.fillStyle = '#FBF6EA'; ctx.fillRect(x, top, 20, tall); ctx.strokeStyle = '#22333F'; ctx.lineWidth = 2; ctx.strokeRect(x, top, 20, tall);
    var colors = { kicker: '#A9672F', rail: '#22333F', gate: '#A3352A', grove: '#2F5446', rocks: '#3C5361', moguls: '#8FA3AB', ice: '#6FA0B0', den: '#7A4A2B' };
    course.pieces.forEach(function (p) { ctx.fillStyle = colors[p.kind]; ctx.fillRect(x + 10 + p.x / SIM.HALF * 8 - 2, top + p.y / SIM.LENGTH * tall - 2, 4, 4); });
    ctx.strokeStyle = '#E0A23A'; ctx.lineWidth = 3;
    ctx.strokeRect(x - 1, top + Math.max(0, build.camY - build.half) / SIM.LENGTH * tall, 22, Math.min(1, 2 * build.half / SIM.LENGTH) * tall);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    if (paused) { render(); return; }
    clock += dt;
    if (state === 'menu') { v.camY += dt * 4; if (v.camY > SIM.LENGTH - 40) v.camY = 30; }
    else if (state === 'build') {
      build.time -= dt;
      text('stat-a', Math.max(0, Math.ceil(build.time)));
      if (build.tipFor > 0 && (build.tipFor -= dt) <= 0) tip();
      var p = pads()[0];
      if (p && Math.abs(p.axes[3] || 0) > 0.25) scrollTo(build.camY + p.axes[3] * 40 * dt);
      if (build.time <= 0) doneBuilding();
    } else if (state === 'ski') {
      if (heat.count > 0) {
        var was = Math.ceil(heat.count / 0.8);
        heat.count -= dt;
        if (Math.ceil(heat.count / 0.8) !== was) SOUND.count(heat.count <= 0);
        hud(heat.me >= 0 ? skierOf(heat.me) : null);
      } else step(dt);
    }
    if (bannerFor > 0 && (bannerFor -= dt) <= 0) $('banner').hidden = true;
    if (shake > 0) shake = Math.max(0, shake - dt * 3);
    puffs = puffs.filter(function (p) { return (p.age += dt) < 0.6; });
    pops = pops.filter(function (p) { return (p.age += dt) < 1.2; });
    render();
  }

  window.addEventListener('resize', function () { resize(); if (state === 'build' || paused === 'build') { buildView(); scrollTo(build.camY); } else skiView(); });
  window.POWDER_GAME = {
    get state() { return paused ? 'paused' : state; }, get match() { return match; }, get heat() { return heat; }, get build() { return build; }, view: v,
    // For tests: skip the clock forward.
    advance: function (seconds) { while (seconds > 0 && state === 'ski') { if (heat.count > 0) heat.count = 0; step(Math.min(0.05, seconds)); seconds -= 0.05; } }
  };

  resize(); D.use(ctx); menu();
  requestAnimationFrame(frame);
})();
