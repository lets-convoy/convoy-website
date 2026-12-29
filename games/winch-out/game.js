// Winch Out: input, screens, camera and the frame loop. The physics and rules are in sim.js and the pictures in draw.js.
(function () {
  'use strict';
  // The game works without the high scores.
  var SCORES = window.CONVOY_SCORES || ['start', 'finish', 'drop', 'pad', 'choices'].reduce(function (o, name) { o[name] = function () {}; return o; }, {});
  var CREW = window.WINCH_CREW, NET = window.CONVOY_NET({ game: 'winch-out', name: 'Winch Out', version: 2, most: 2 });
  var SIM = window.WINCH_SIM, TRAILS = window.WINCH_TRAILS, D = window.WINCH_DRAW, SOUND = window.WINCH_SOUND, SHARE = window.WINCH_SHARE, PAD = window.CONVOY_PAD;
  var $ = function (id) { return document.getElementById(id); };
  var root = $('game'), view = $('view'), panel = $('panel'), map = $('map');
  var touch = window.matchMedia('(hover: none) and (pointer: coarse)'), still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var s = null, trail = TRAILS[0], state = 'menu', last = 0, owed = 0, clock = 0, endedAt = 0, ending = 0, dpr = 1;
  var cam = { x: 0, y: 0, k: 40, cy: 300 }, tipTall = 0, room = { x: 0, y: 0, w: 1, h: 1 }, pan = { x: 0, y: 0 }, drag = null, faced = 1;
  var held = {}, targets = [], choice = '', looked = 0, puffs = [], told = {}, tipFor = 0, warned = {}, quiet = 0;
  var soft = {}, rest = {}, looking = false, mashed = 0, saying = '';
  // Playing together. team is null for one person. { kind: 'here', 'host' or 'guest', seats, me }, where me is this
  // device's seat, or -1 when everyone shares it. A seat is { n: player number, truck, input, ... }.
  var team = null, menuUp = false;
  function online() { return !!team && team.kind !== 'here'; }
  function here() { return !!team && team.kind === 'here'; }
  function guest() { return !!team && team.kind === 'guest'; }
  function mine() { return team && team.seats[team.me]; }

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
    if (here() && state !== 'menu' && state !== 'join') { aimAll(ease); return; }
    if (online() && mine()) s.active = mine().truck;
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

  // On a shared screen: everyone and what they are hooked to, zooming out only so far.
  function aimAll(ease) {
    var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, tall = room.h - (!$('tip').hidden && room.h < 420 ? Math.min(tipTall + 14, room.h * 0.3) : 0), cy = room.y + (room.h - tall) + tall * 0.52;
    function take(x, y, pad) { x0 = Math.min(x0, x - pad); x1 = Math.max(x1, x + pad); y0 = Math.min(y0, y - 1.5); y1 = Math.max(y1, y + 1.9); }
    team.seats.forEach(function (o) {
      var b = s.trucks[o.truck].body, c = s.cable(o.truck);
      take(b.x, b.y, 3.6);
      if (c) { var e = s.ends(c), end = e[c.from === o.truck ? 1 : 0]; take(end[0], end[1] - 0.5, 1.3); }
    });
    var k = Math.max(12, Math.min(SIM.clamp(Math.min(room.w / 17, tall / 6), 18, 72), room.w * 0.98 / (x1 - x0), tall * 0.92 / (y1 - y0)));
    var half = room.w / 2 / k, x = SIM.clamp((x0 + x1) / 2, half - 5, s.trail.end + 5 - half), y = (y0 + y1) / 2;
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
    if (team) { s.team = team.seats; team.seats.forEach(function (o) { clear(o); CREW.touch(o); }); if (mine()) s.active = mine().truck; }
    if (guest()) s.keep = function () {}; // Only the host can rewind.
  }
  function begin() {
    if (online()) READY.shut(true);
    if (guest()) return;
    stats('end', 'restarted');
    fresh();
    if (online()) { team.run++; team.send = 0; } // Guests only change trail or start over when the run's number changes.
    var level = { level: TRAILS.indexOf(trail) + 1 };
    if (team) level.players = team.seats.length;
    stats('start', level, soFar); state = 'playing'; menuUp = false; root.classList.remove('menu', 'done'); panel.hidden = true;
    // High score tables are for one person.
    if (!team) SCORES.start({ board: 'winch-out-' + trail.id, time: true, read: function () { return s.time * 100; } });
    else SCORES.drop();
    if (online()) started();
    seatCards(); look(); resize(); hud(); view.focus({ preventScroll: true });
  }
  function show(title, note, main) {
    $('title').textContent = title; $('note').textContent = note; $('main').textContent = main;
    $('trails').hidden = $('share').hidden = $('again').hidden = $('pick').hidden = $('sums').hidden = true;
    $('volume').hidden = state !== 'paused' && !menuUp;
    $('friends').hidden = $('lobby').hidden = $('choose').hidden = $('leave').hidden = true; $('main').hidden = $('games').hidden = false; $('main').disabled = false;
    $('keys').hidden = state === 'over' || state === 'rolled' || state === 'join' || state === 'choose' || state === 'lobby' || here();
    panel.hidden = false; panel.scrollTop = 0;
    $('main').focus({ preventScroll: true });
  }
  function menu() {
    stats('end', 'left');
    SCORES.drop();
    disband();
    fresh(); state = 'menu'; root.classList.add('menu'); root.classList.remove('done');
    resize();
    show('Winch Out', 'Get all three trucks over the pass. Drive what you can, winch what you can’t, and don’t roll one.', 'Start');
    $('trails').hidden = false; $('friends').hidden = false; tiles();
  }
  function pause() {
    if (state !== 'playing' || menuUp) return;
    if (s.over) return; // The end screen is about to show.
    if (online()) { openMenu(); return; }
    state = 'paused'; SOUND.quiet(); release();
    show('Paused', trail.name + ', ' + SHARE.clock(s.time) + ' so far', 'Keep driving');
    $('again').hidden = $('pick').hidden = false;
  }
  function resume() { state = 'playing'; menuUp = false; panel.hidden = true; root.classList.remove('done'); last = 0; view.focus({ preventScroll: true }); }
  // Online nobody can stop the others, so this is only this player's own menu.
  function openMenu() {
    menuUp = true; release();
    show('Menu', 'The others are still driving. Your truck is holding its brakes.', 'Keep driving');
    if (team.kind === 'host') $('again').hidden = $('pick').hidden = false;
    $('leave').hidden = false; $('games').hidden = true;
  }

  var run = null, photo = null;
  function medals() { return TRAILS.map(function (t) { return SIM.clamp(read('marks-' + t.id), 0, 3); }); }
  function finish() {
    stats('end', 'won');
    if (!team) SCORES.finish(s.time * 100);
    var r = s.result(), best = read('best-' + trail.id), record = !team && r.score > best, n = TRAILS.indexOf(trail);
    state = 'over'; menuUp = false; endedAt = performance.now(); SOUND.quiet(); release(); root.classList.add('done');
    // A run together doesn't count towards one person's best.
    if (!team) {
      if (record) save('best-' + trail.id, r.score);
      save('marks-' + trail.id, Math.max(read('marks-' + trail.id), r.marks));
      save('best', TRAILS.reduce(function (sum, t) { return sum + read('best-' + t.id); }, 0));
    }
    $('tip').hidden = true;
    show('Over the pass!', trail.name + ' in ' + SHARE.clock(r.time) + '. ' + (team ? 'Nobody got up alone.' : record ? 'That’s a new high score!' : 'The high score is ' + best.toLocaleString() + '.'), n < TRAILS.length - 1 ? 'Next trail' : online() ? 'Back to the crew' : 'Play again');
    var rows = [['Three trucks over', 3000], ['Time (aim for ' + SHARE.clock(trail.par) + ')', r.quick], [s.rewinds ? s.rewinds + (s.rewinds > 1 ? ' rewinds' : ' rewind') : 'No rewinds', r.clean], ['Score', r.score]];
    $('sums').textContent = '';
    rows.forEach(function (row, i) {
      ['dt', 'dd'].forEach(function (tag, j) { var el = document.createElement(tag); el.textContent = j ? row[1].toLocaleString() : row[0]; if (i === 3) el.className = 'all'; $('sums').appendChild(el); });
    });
    $('sums').hidden = false; $('again').hidden = n === TRAILS.length - 1; $('pick').hidden = false; $('share').hidden = false;
    if (team) asGuest('The host picks what’s next.');
    if (online() && n < TRAILS.length - 1) { var said = $('note').textContent; READY.next(function (k) { $('note').textContent = said + ' ' + (k ? 'The next trail starts in ' + k + '.' : 'Here we go.'); }, !guest() && function () { if (state === 'over') go(); }); }
    var made = run = { score: r.score, time: r.time, rewinds: s.rewinds, trail: trail.name, record: record, marks: medals() };
    $('recap').textContent = SHARE.text(run).split('\n')[2];
    photo = null;
    // Ready before it is asked for: phones only share straight from a tap.
    setTimeout(function () { if (state === 'over' && run === made) photo = snap(); }, 300);
  }
  // On the end screens, a guest can only wait for the host, or leave.
  function asGuest(words) {
    if (!online()) return;
    $('leave').hidden = false; $('games').hidden = true;
    if (!guest()) return;
    $('again').hidden = $('pick').hidden = true;
    if (words) { $('note').textContent += ' ' + words; $('main').hidden = true; }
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
    state = 'rolled'; menuUp = false; endedAt = performance.now(); SOUND.quiet(); release(); $('tip').hidden = true; root.classList.add('done');
    show(SIM.TRUCKS[s.rolled].name + ' rolled over', 'Rewind a few seconds and try it slower, or with the cable. Each rewind costs up to 250 points.', 'Rewind');
    $('again').hidden = $('pick').hidden = false;
    asGuest();
  }
  function wideScreen() {
    // Phones get the whole screen. A mouse needs no such thing.
    if (touch.matches && root.requestFullscreen && !document.fullscreenElement) try { root.requestFullscreen().catch(function () {}); } catch (e) {}
  }
  function go() {
    SOUND.wake();
    if (state === 'choose' || state === 'lobby' && !(team && team.kind === 'host')) { if (state === 'choose' || !guest()) menu(); return; }
    if (menuUp) { resume(); return; }
    if (state === 'paused') { resume(); return; }
    if (state === 'join') { if (team.seats.length > 1) { wideScreen(); begin(); } return; }
    if (state === 'lobby') { if (team && team.kind === 'host' && team.seats.length > 1) { wideScreen(); READY.start(begin); } return; }
    if ((state === 'over' || state === 'rolled') && performance.now() - endedAt < 500) return;
    wideScreen();
    if (state === 'rolled') { if (guest()) NET.send({ t: 'do', what: 'rewind' }); else { resume(); rewind(); } return; }
    if (guest()) return;
    if (state === 'over' && online() && trail === TRAILS[TRAILS.length - 1]) { toLobby(); return; }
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
  function worded(tip) { return typeof tip === 'string' ? tip : team && tip.together ? tip.together : PAD.using() ? tip.pad.replace(/\{(\d)\}/g, function (all, i) { return button(i); }) : touch.matches ? tip.touch : tip.text; }
  function say(words, time) { saying = words; text('tip', worded(words)); $('tip').hidden = false; tipFor = time || 9; tipTall = $('tip').offsetHeight; }
  // Said once in a while, when it would help.
  function warn(key, words) { if (s.time < (warned[key] || 0) || !$('tip').hidden) return; warned[key] = s.time + 45; say(words, 6); }

  function key(t) { return t.tree >= 0 ? 'tree' + t.tree : 'truck' + t.truck; }
  function targetsFor(i) { var list = s.over ? [] : s.targets(i); list.forEach(function (t) { t.path = s.pathOf(t); }); return list; }
  function look() {
    if (here()) team.seats.forEach(function (o) { o.targets = targetsFor(o.truck); });
    else targets = targetsFor(s.active);
  }
  function chosen() { for (var i = 0; i < targets.length; i++) if (key(targets[i]) === choice) return i; return 0; }
  // Played together, the hook button works your own winch, and lets go of a friend's only when there is nothing else to do.
  function winch(i, want) {
    if (team) CREW.touch(CREW.owner(team.seats, i) || {});
    if (s.cables[i]) return s.detach(i);
    var list = s.targets(i), t = list.filter(function (o) { return key(o) === want; })[0] || list[0];
    return t ? s.attach(t, i) : s.detach(i);
  }
  function hook(index) {
    if (state !== 'playing' || s.over || menuUp) return;
    SOUND.wake();
    if (online()) {
      look();
      var want = targets.length ? key(targets[index === undefined ? chosen() : index]) : '';
      if (!s.cable() && !want) { SOUND.no(); warn('reach', 'Nothing in reach. Drive closer to a tree or a truck.'); return; }
      if (guest()) NET.send({ t: 'do', what: 'hook', key: want }); else winch(s.active, want);
      if (touch.matches && navigator.vibrate) navigator.vibrate(12);
    }
    else if (s.cable()) s.detach();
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
    if (state !== 'playing' || s.over || menuUp) return;
    if (online()) {
      if (i === mine().truck) return;
      if (!CREW.open(team.seats, i)) { SOUND.no(); warn('taken' + i, 'Someone else is in ' + SIM.TRUCKS[i].name + '.'); return; }
      if (guest()) { release(); NET.send({ t: 'do', what: 'pick', i: i }); return; } // The host settles who gets it.
      take(mine(), i); s.active = i;
    } else if (!s.pick(i)) return;
    release(); pan = { x: 0, y: 0 }; choice = ''; faced = 1; SOUND.wake(); SOUND.pick(); look(); hud();
  }
  function rewind(by) {
    if (state !== 'playing' || menuUp && by === undefined) return;
    if (guest()) { NET.send({ t: 'do', what: 'rewind' }); return; }
    if (online()) {
      if (performance.now() - team.rewound < 1200) return; // Two people asking at once is one rewind.
      team.rewound = performance.now(); note('rewind', team.seats[typeof by === 'number' ? by : team.me].n);
    }
    s.rewind(5); if (by === undefined || typeof by !== 'number') release(); if (mine()) s.active = mine().truck; puffs = []; pan = { x: 0, y: 0 }; ending = 0; SOUND.rewind(); choice = ''; look(); hud();
  }
  function release() { held = {}; soft = {}; rest = { drive: true, reel: true }; ['gas', 'brake', 'in', 'out'].forEach(function (id) { $(id).classList.remove('down'); }); if (s) s.input = { gas: 0, reel: 0 }; if (here()) team.seats.forEach(clear); }
  // How hard a control is held, from 0 to 1. Only a controller can hold one halfway.
  function on(what) { var most = 0; for (var k in held) if (held[k] === what) most = Math.max(most, k in soft ? soft[k] : 1); return most; }
  function press(by, what) {
    if (state !== 'playing' || menuUp) return;
    SOUND.wake(); held[by] = what; $(what).classList.add('down');
    if (what === 'gas' || what === 'brake') pan = { x: 0, y: 0 };
    if ((what === 'in' || what === 'out') && !s.cable()) warn('hook', 'Hook the cable to something first.');
  }
  function lift(by) { var what = held[by]; delete held[by]; if (what && !on(what)) $(what).classList.remove('down'); }

  function puff(x, y, r, color, solid, vx, vy) { if (puffs.length < 120) puffs.push({ x: x, y: y, r: r, color: color, solid: solid, vx: vx || 0, vy: vy || 0.5, age: 0 }); }

  function news() {
    var list = s.events.splice(0);
    if (guest()) return; // Only the host says what happened.
    list.forEach(function (e) { if (online()) tellEvent(e); happen(e); });
  }
  function happen(e) {
      if (e.type === 'hook') SOUND.hook();
      else if (e.type === 'unhook') SOUND.unhook(SIM.clamp((e.pull || 0) / SIM.PULL, 0, 1));
      else if (e.type === 'knock') { SOUND.knock(e.force); if (touch.matches && navigator.vibrate) navigator.vibrate(15); }
      else if (e.type === 'home') { SOUND.home(); var left = s.trucks.filter(function (t) { return !t.home; }).length; if (left) say(left > 1 ? 'One over. Two to go.' : 'Two over. One to go.', 4); }
      else if (e.type === 'rolled') { SOUND.rolled(); ending = 1.3; if (touch.matches && navigator.vibrate) navigator.vibrate([60, 40, 120]); }
      else if (e.type === 'won') { SOUND.won(); ending = 1.5; $('tip').hidden = true; }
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
      if (here()) team.seats.forEach(steer);
      else {
        if (mine()) s.active = mine().truck;
        s.input.gas = s.over || menuUp ? 0 : on('gas') - on('brake');
        s.input.reel = s.over || menuUp || !s.cable() ? 0 : on('in') - on('out');
        if (team) mine().input = { gas: s.input.gas, reel: s.input.reel };
        if (guest()) { if (quietHost()) { owed = 0; break; } team.ahead.note(mine().input); }
      }
      if (team && !guest()) CREW.still(team.seats, 1 / 60);
      s.step(); owed -= 1 / 60; if (!s.over && !guest()) advise(); news();
    }
    if (guest()) advise(); // The host decides when a run ends.
    else if (ending > 0 && (ending -= dt) <= 0) { if (s.over === 'won') { finish(); return; } if (s.over === 'rolled') { rolled(); return; } }
    if ((looked -= dt) <= 0) { looked = 0.12; look(); }
    if (tipFor > 0 && (tipFor -= dt) <= 0) $('tip').hidden = true;
    if (here()) { s.active = team.seats[0].truck; s.input = team.seats[0].input; }
    var t = s.trucks[s.active], c = s.cable();
    SOUND.frame({ gas: Math.abs(t.gas) * (t.free ? 0.3 : 1), work: Math.min(1, Math.abs(Math.sin(t.body.a)) + (c ? c.pull / SIM.PULL : 0)), spin: Math.min(1.2, Math.abs(t.wheels[0].w) * SIM.R / SIM.TOP), speed: Math.hypot(t.body.vx, t.body.vy),
      slip: Math.max(Math.abs(t.slip[0]), Math.abs(t.slip[1])), mud: t.mud[0] + t.mud[1] > 0.2, snow: trail.look === 'snow', reel: s.input.reel, strain: c ? SIM.clamp(c.pull / SIM.PULL, 0, 1) : 0 });
    dust(dt); hud();
  }

  function hud() {
    var c = s.cable(), far = s.trucks.filter(function (t) { return t.home; }).length;
    text('time', SHARE.clock(s.time)); text('over', far + '/3'); text('count', s.rewinds);
    if (here()) { team.seats.forEach(card); return; }
    text('hookword', !team && c || team && s.cables[s.active] ? 'Unhook' : targets.length ? hookName(targets[chosen()]) : c ? 'Unhook ' + SIM.TRUCKS[c.from].name : 'Out of reach');
    $('hook').setAttribute('aria-disabled', !c && !targets.length); // Still works, as a truck may have just come into reach.
    $('hook').dataset.at = targets.length ? targets[chosen()].tree + ' ' + targets[chosen()].truck : '';
    $('in').disabled = $('out').disabled = !c;
    [].forEach.call($('trucks').children, function (b, i) {
      var who = team && team.seats.filter(function (o, n) { return o.truck === i && n !== team.me; })[0];
      b.setAttribute('aria-pressed', i === s.active); b.classList.toggle('home', s.trucks[i].home);
      text('side' + i, i === s.active ? '' : button(i === (s.active + 1) % 3 ? 5 : 4));
      text('who' + i, who ? 'P' + who.n + (who.away ? ' away' : '') : '');
      b.classList.toggle('taken', !!who && !who.away);
    });
  }
  function hookName(t) { return t.tree >= 0 ? 'Hook tree' : 'Hook ' + SIM.TRUCKS[t.truck].name; }

  function draw() {
    var more = { puffs: puffs, still: still.matches };
    D.clock(still.matches ? 0 : clock);
    if (state === 'playing' || state === 'paused') {
      var c = s.cable();
      if (team) {
        more.tags = team.seats.map(function (o, n) { return { truck: o.truck, text: n === team.me ? 'You' : NET.nameAt(n) || 'P' + o.n, own: n === team.me }; });
        if (here() && !s.over) more.rings = team.seats.filter(function (o) { return !s.cables[o.truck]; }).map(function (o) { return { targets: o.targets, chosen: chosenOf(o), line: Math.abs(s.trucks[o.truck].body.vx) < 0.6 }; });
        else if (!s.over && !s.cables[s.active]) { more.targets = targets; more.chosen = chosen(); more.line = Math.abs(s.trucks[s.active].body.vx) < 0.6; }
      }
      else if (!s.over) { more.active = s.trucks[s.active]; if (!c) { more.targets = targets; more.chosen = chosen(); more.line = Math.abs(more.active.body.vx) < 0.6; } }
      (team ? s.cables : [c]).forEach(function (c) {
        if (!c || c.truck < 0 || c.pull <= 1500) return;
        var g = s.gives(c), a = g === c.from ? c.truck : c.from, at = s.drivers().filter(function (o) { return o.truck === a; })[0];
        if (!s.trucks[a].free && !at || at && !at.input.gas) { more.holding = more.holding || {}; more.holding[a] = s.trucks[g].body.x > s.trucks[a].body.x ? 1 : -1; }
      });
    }
    var back = guest() ? shift() : null;
    D.scene(view, dpr, cam, s, more);
    if (back) back();
    if (state !== 'menu') D.map(map, dpr, s, here() ? -1 : s.active);
  }

  function tick(now) {
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    if (here()) pads(dt);
    else if (PAD.using()) lean(dt);
    if (state === 'join') joinPads();
    if (state === 'playing') update(dt);
    if (online()) net(dt);
    if (state !== 'paused') {
      clock += dt;
      puffs = puffs.filter(function (p) { return (p.age += dt * (p.solid ? 1.1 : 1.4)) < 1; });
      aim(1 - Math.exp(-dt * 3.2));
    }
    draw();
    requestAnimationFrame(tick);
  }

  // ---------- Playing together: who's who ----------

  function clear(o) { o.input = { gas: 0, reel: 0 }; o.held = {}; o.wait = true; }
  function chosenOf(o) { var list = o.targets || []; for (var i = 0; i < list.length; i++) if (key(list[i]) === o.choice) return i; return 0; }
  function playerNumber() { for (var n = 1; n <= 3; n++) if (!team.seats.some(function (o) { return o.n === n; })) return n; return 3; }
  // Puts a new person in the first free truck, or the one asked for.
  function sit(more, wanted) {
    var i = CREW.free(team.seats, wanted);
    if (i < 0) return null;
    var o = CREW.seat(i, Object.assign({ n: playerNumber(), held: {}, choice: '', targets: [] }, more));
    team.seats.push(o);
    team.seats.sort(function (a, b) { return a.n - b.n; });
    return o;
  }
  // Seats are kept in one list, which the sim reads as it is.
  function leaveSeat(o) { var at = team.seats.indexOf(o); if (at >= 0) team.seats.splice(at, 1); }
  function disband() {
    if (online()) { NET.close(); address(''); READY.shut(); }
    team = null; menuUp = false; if (worker) { worker.terminate(); worker = null; }
    root.classList.remove('here', 'online');
  }

  // ---------- One screen ----------

  var SPLIT = {
    k1: { drive: { KeyD: 'gas', KeyA: 'brake', KeyW: 'in', KeyS: 'out' }, hook: ['Space', 'KeyF'], other: ['KeyG'], swap: ['KeyE'], keys: 'A D drive, W S reel', say: { hook: 'Space', swap: 'E' } },
    k2: { drive: { ArrowRight: 'gas', ArrowLeft: 'brake', ArrowUp: 'in', ArrowDown: 'out' }, hook: ['Enter', 'NumpadEnter'], other: ['Period'], swap: ['Slash'], keys: 'Arrows drive and reel', say: { hook: 'Enter', swap: '/' } }
  };
  function byPad(o) { return o.by.charAt(0) === 'p'; }
  function gamepads() { try { return [].filter.call(navigator.getGamepads(), function (p) { return p && p.connected; }); } catch (e) { return []; } }
  var padWas = {};
  // The buttons that went down on one controller since it was last read.
  function presses(p) {
    var was = padWas[p.index] || {}, now = padWas[p.index] = {};
    return p.buttons.map(function (b, i) { now[i] = b.pressed || b.value > 0.5; return now[i] && !was[i] ? i : -1; }).filter(function (i) { return i >= 0; });
  }

  function startHere() {
    stats('end', 'left'); disband();
    team = { kind: 'here', seats: [], me: -1 };
    root.classList.add('here');
    gamepads().forEach(presses); // Whatever opened this screen may still be held.
    gather();
  }
  // Where everyone on one screen takes their seat, and picks a trail.
  function gather() {
    SCORES.drop(); stats('end', 'left');
    fresh(); state = 'join'; root.classList.add('menu'); root.classList.remove('done');
    resize(); joinScreen();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }
  function joinScreen() {
    var n = team.seats.length;
    show('On this screen', touch.matches ? 'One controller each. Press A on yours to join.' : 'Press Space for the left keys, Enter for the arrow keys, or A on a controller.', n < 2 ? 'Waiting for two' : 'Start');
    $('main').disabled = n < 2; $('main').blur();
    $('trails').hidden = false; $('lobby').hidden = false; $('invite').hidden = true; $('leave').hidden = false; $('games').hidden = true; tiles();
    roster(function (o) { return SPLIT[o.by] ? SPLIT[o.by].keys : 'Controller'; });
  }
  function roster(how) {
    var box = $('crew'); box.textContent = '';
    team.seats.forEach(function (o) {
      var li = document.createElement('li'), c = document.createElement('canvas'), b = document.createElement('b'), small = document.createElement('small');
      c.width = 312; c.height = 156; D.icon(c, o.truck);
      b.textContent = 'P' + o.n + ' ' + SIM.TRUCKS[o.truck].name; small.textContent = how(o);
      li.appendChild(c); li.appendChild(b); li.appendChild(small); box.appendChild(li);
    });
  }
  function join(by) {
    if (team.seats.some(function (o) { return o.by === by; })) { go(); return; }
    if (!sit({ by: by })) return;
    SOUND.wake(); SOUND.pick(); joinScreen();
  }
  function joinKey(e) {
    var by = SPLIT.k1.hook.indexOf(e.code) >= 0 ? 'k1' : SPLIT.k2.hook.indexOf(e.code) >= 0 ? 'k2' : '';
    if (by) { e.preventDefault(); if (!e.repeat) join(by); return; }
    var way = /^(ArrowRight|KeyD)$/.test(e.code) ? 1 : /^(ArrowLeft|KeyA)$/.test(e.code) ? TRAILS.length - 1 : 0;
    if (way) { e.preventDefault(); trail = TRAILS[(TRAILS.indexOf(trail) + way) % TRAILS.length]; fresh(); resize(); tiles(); }
  }
  function joinPads() {
    gamepads().forEach(function (p) {
      presses(p).forEach(function (i) {
        if (i === 0) join('p' + p.index);
        else if (i === 14 || i === 15) { trail = TRAILS[(TRAILS.indexOf(trail) + (i === 15 ? 1 : TRAILS.length - 1)) % TRAILS.length]; fresh(); resize(); tiles(); }
      });
    });
  }

  // Gets someone into another truck. If its driver was away, the two have swapped.
  function take(o, i) {
    var them = CREW.owner(team.seats, i);
    if (!CREW.claim(team.seats, team.seats.indexOf(o), i)) return false;
    if (them && them !== o) { if (here()) clear(them); note('swapped', them.n); }
    return true;
  }
  function hereHook(o) {
    if (s.over) return;
    look();
    if (!s.cable(o.truck) && !o.targets.length) { SOUND.no(); warn('reach' + o.n, SIM.TRUCKS[o.truck].name + ' has nothing in reach.'); return; }
    winch(o.truck, o.targets.length ? key(o.targets[chosenOf(o)]) : ''); o.choice = ''; look(); hud();
  }
  function hereOther(o) { if (o.targets.length > 1) { o.choice = key(o.targets[(chosenOf(o) + 1) % o.targets.length]); SOUND.pick(); hud(); } }
  function hereSwap(o) {
    var i = spare(1, o.truck);
    if (s.over || i === o.truck || !take(o, i)) return;
    clear(o); o.choice = ''; SOUND.wake(); SOUND.pick(); look(); hud();
  }
  function hereKey(e) {
    if (e.code === 'KeyR' || e.code === 'Backspace') { e.preventDefault(); if (!e.repeat) rewind(); return; }
    team.seats.forEach(function (o) {
      var k = SPLIT[o.by];
      if (!k) return;
      if (k.drive[e.code]) { e.preventDefault(); if (!e.repeat) { SOUND.wake(); o.held[e.code] = k.drive[e.code]; } return; }
      var what = k.hook.indexOf(e.code) >= 0 ? hereHook : k.other.indexOf(e.code) >= 0 ? hereOther : k.swap.indexOf(e.code) >= 0 ? hereSwap : null;
      if (what) { e.preventDefault(); if (!e.repeat) what(o); }
    });
  }
  // Each controller drives only its own truck.
  function pads() {
    var list = gamepads();
    team.seats.forEach(function (o) {
      if (!byPad(o)) return;
      var p = list.filter(function (q) { return 'p' + q.index === o.by; })[0];
      if (!p) { o.pad = null; return; }
      var down = presses(p);
      if (state !== 'playing') { o.pad = null; return; }
      down.forEach(function (i) { if (i === 0) hereHook(o); else if (i === 2) hereOther(o); else if (i === 3) rewind(); else if (i === 4 || i === 5) hereSwap(o); });
      var b = p.buttons, ax = p.axes[0] || 0, ay = p.axes[1] || 0;
      if (b[14] && b[14].pressed) ax = -1; if (b[15] && b[15].pressed) ax = 1; if (b[12] && b[12].pressed) ay = -1; if (b[13] && b[13].pressed) ay = 1;
      var pull = (b[7] ? b[7].value : 0) - (b[6] ? b[6].value : 0);
      var gas = Math.abs(pull) > 0.08 ? pull : Math.abs(ax) > 0.25 && Math.abs(ax) > Math.abs(ay) * 0.5 ? SIM.clamp(ax * 1.4, -1, 1) : 0;
      var reel = Math.abs(ay) > 0.4 && Math.abs(ay) > Math.abs(ax) * 0.5 ? -Math.sign(ay) : 0;
      if (o.wait && !gas && !reel) o.wait = false;
      o.pad = o.wait ? null : { gas: gas, reel: reel };
    });
  }
  // Turns what someone is holding into their truck's pedals.
  function steer(o) {
    var held = o.held, has = function (w) { for (var k in held) if (held[k] === w) return 1; return 0; }, pad = o.pad || { gas: 0, reel: 0 };
    o.input = { gas: s.over ? 0 : has('gas') - has('brake') || pad.gas, reel: s.over || !s.cable(o.truck) ? 0 : has('in') - has('out') || pad.reel };
  }

  // Under a shared screen, one card each in place of the buttons.
  function seatCards() {
    var box = $('seats'); box.textContent = '';
    if (!here()) return;
    team.seats.forEach(function (o, n) {
      var el = document.createElement('div'), c = document.createElement('canvas'), b = document.createElement('b'), a = document.createElement('span'), more = document.createElement('small');
      el.id = 'seat' + n; c.width = 312; c.height = 156; el.appendChild(c); el.appendChild(b); el.appendChild(a); el.appendChild(more); box.appendChild(el);
    });
  }
  function card(o, n) {
    var el = $('seat' + n);
    if (!el) return;
    if (el.dataset.truck !== String(o.truck)) { el.dataset.truck = o.truck; D.icon(el.firstChild, o.truck); }
    var k = SPLIT[o.by] ? SPLIT[o.by].say : { hook: 'A', swap: 'RB' }, c = s.cable(o.truck), t = o.targets[chosenOf(o)];
    var words = s.cables[o.truck] ? 'Unhook' : t ? hookName(t) : c ? 'Unhook ' + SIM.TRUCKS[c.from].name : 'Nothing in reach';
    el.classList.toggle('home', s.trucks[o.truck].home);
    text2(el.children[1], 'P' + o.n + ' ' + SIM.TRUCKS[o.truck].name);
    text2(el.children[2], k.hook + ': ' + words);
    text2(el.children[3], (SPLIT[o.by] ? SPLIT[o.by].keys : 'RT gas, stick reel') + ([0, 1, 2].some(function (i) { return i !== o.truck && CREW.open(team.seats, i); }) ? ', ' + k.swap + ' switch' : ''));
  }
  function text2(el, value) { if (el.textContent !== value) el.textContent = value; }

  // ---------- Online ----------

  var WHY = {
    service: 'Couldn’t reach the service that connects players. Check your connection and try again.',
    nobody: 'No game has that code. Check it with whoever is hosting.',
    unreachable: 'Couldn’t connect to that game. Some mobile, work and school networks block direct connections, so try another network.',
    ended: 'The host ended the game.', full: 'That game is full.', busy: 'That game is full.',
    version: 'You have different versions of the game. Both of you: reload the page.',
    gone: 'The host has left, so the game is over.'
  };
  var worker = null;
  var READY = window.CONVOY_READY({
    net: NET, box: $('lobby-ready'), go: $('main'), seat: function (id) { var o = bySeatId(id); return o ? team.seats.indexOf(o) : -1; }, name: function (i) { return NET.nameAt(i) || 'Player ' + team.seats[i].n; },
    can: function () { return !!team && team.seats.length > 1; }, changed: function () { if (team && state === 'lobby') cast(); }
  });
  function cast() { roster(function (o) { return (o === mine() ? 'You' : o.n === 1 ? 'Host' : 'Friend') + (READY.is(team.seats.indexOf(o)) ? ', ready' : ''); }); }
  function address(hash) { try { history.replaceState(null, '', location.pathname + location.search + hash); } catch (e) {} }

  // Host, join by code, or share this screen. With a note if something went wrong.
  function choose(note, code) {
    menu(); state = 'choose';
    var alone = touch.matches && !gamepads().length;
    show(note ? 'Couldn’t play' : 'Play together', note || (alone ? 'One phone each: a phone has no room for several sets of buttons, so play online.' : 'Two or three people, one truck each.'), 'Back');
    $('choose').hidden = false; $('here').hidden = alone; $('games').hidden = true;
    if (code) $('code').value = code;
  }
  function waiting(title, note) {
    state = 'lobby';
    show(title, note, 'Back'); $('leave').hidden = true; $('games').hidden = true;
  }

  function newTeam(kind) { return { kind: kind, seats: [], me: 0, ev: [], made: 0, notes: null, rewound: 0, run: 1, back: {}, frame: 0, send: 0, sent: 0 }; }
  function hostGame(was) {
    stats('end', 'left'); disband();
    team = newTeam('host'); root.classList.add('online');
    sit({ id: null });
    waiting('One moment', 'Setting up your game.');
    NET.host({
      ready: function (code) { team.code = code; if (state === 'lobby') toLobby(); },
      lost: function (why) { choose(WHY[why] || WHY.service); },
      stale: function () {},
      allow: function () { return true; },
      joined: function (id, who) {
        // Whoever reloads gets their truck and number back.
        var was = team.back[who], o = sit({ id: id, who: who, heard: performance.now() }, was && was.truck);
        if (!o) return;
        if (was && !team.seats.some(function (p) { return p !== o && p.n === was.n; })) o.n = was.n;
        team.seats.sort(function (a, b) { return a.n - b.n; });
        team.me = team.seats.indexOf(team.seats.filter(function (p) { return p.id === null; })[0]);
        SOUND.pick(); note(was ? 'back' : 'joined', o.n); crewChanged();
      },
      left: function (id) {
        var o = bySeatId(id);
        if (!o) return;
        team.back[o.who] = { truck: o.truck, n: o.n };
        leaveSeat(o); team.me = team.seats.indexOf(team.seats.filter(function (p) { return p.id === null; })[0]);
        note('left', o.n); crewChanged();
      },
      aside: function (id, away) { var o = bySeatId(id); if (o && away) o.input = { gas: 0, reel: 0 }; },
      broke: function () {},
      message: function (id, m) { var o = bySeatId(id); if (o) fromGuest(o, m); }
    }, was);
  }
  NET.seating(function () { return team && team.seats.map(function (o) { return o === mine() ? null : o.id; }); });
  function bySeatId(id) { return team && team.seats.filter(function (o) { return o.id === id; })[0]; }
  function crewChanged() {
    if (state === 'lobby') toLobby();
    else if (state !== 'menu') { if (s.team !== team.seats) s.team = team.seats; hud(); }
    team.send = 0;
  }

  function joinGame(code) {
    code = NET.clean(code);
    if (code.length < 6) { $('note').textContent = 'The code is six letters.'; $('code').focus(); return; }
    stats('end', 'left'); disband();
    team = newTeam('guest'); team.me = -1; team.ahead = new CREW.Ahead(); team.code = code; team.run = 0; team.seen = 0; team.n = 0; root.classList.add('online');
    address('#join-' + code); waiting('Joining ' + code, 'Looking for the game.');
    function again(why) {
      if (why === 'gone') { joinGame(code); return; } // Their page is reloading, or on its way to another game.
      choose(WHY[why] || WHY.unreachable, code);
    }
    NET.join(code, {
      lost: again,
      stale: function () { waiting('Different versions', 'You and the host have different versions of the game. Both of you: reload the page.'); },
      missing: function () { waiting('Waiting for the host', 'They may have switched apps to send the link. Keep this open. The code is ' + code + '.'); },
      message: function (id, m) { fromHost(m); },
      idle: function () { return state === 'lobby'; },
      broke: function (type, e) { say('Something went wrong on this device (' + type + ')', 8); },
      aside: function () {}
    });
  }

  // Everyone waits here until the host starts, and comes back here to pick another trail.
  function toLobby() {
    var first = state !== 'lobby';
    if (first && team.kind === 'host') { stats('end', 'left'); fresh(); team.run++; team.send = 0; }
    state = 'lobby'; menuUp = false; release(); SOUND.quiet(); root.classList.add('menu'); root.classList.remove('done');
    var host = team.kind === 'host', n = team.seats.length, at = document.activeElement;
    resize();
    show(host ? 'Play together' : 'You’re in', host ? 'Send friends the link or the code. Friends can’t join while you’re in another app.' : 'The host picks the trail, and starts once everyone’s ready.', host ? n < 2 ? 'Waiting for a friend' : 'Start' : 'Waiting for the host');
    $('main').disabled = !host || n < 2; $('leave').hidden = false; $('games').hidden = true; $('lobby').hidden = false; $('trails').hidden = false; tiles();
    $('invite').hidden = !host; if (host) { $('the-code').textContent = team.code || ''; $('copy').hidden = !NET.link(); }
    cast(); READY.open(host);
    if (at && at.offsetWidth && !at.disabled && panel.contains(at)) at.focus();
  }

  // What everyone is told. The words are made on each device, so nothing typed by someone else is ever shown.
  var NOTES = { rewind: '{0} rewound.', swapped: '{0} hadn’t moved for a while. Trucks swapped.', joined: '{0} joined.', back: '{0} is back.', left: '{0} left. Their truck is free.' };
  function note(code, n) { team.notes = [++team.made, code, n]; showNote(team.notes); team.send = 0; }
  function showNote(list) {
    if (!NOTES[list[1]] || state !== 'playing') return;
    var who = mine() && mine().n === list[2] ? 'You' : 'Player ' + (list[2] | 0);
    say(NOTES[list[1]].replace('{0}', who).replace('You is', 'You are'), 3.5);
  }
  function tellEvent(e) {
    team.ev.push([++team.made, e.type, e.truck | 0, Math.round((e.force || e.pull || 0) * 10) / 10]);
    if (team.ev.length > 8) team.ev.shift();
    team.send = 0;
  }

  function num(v, a, b) { v = +v; return v >= a && v <= b ? v : 0; } // Also catches anything that isn't a number.
  function fromGuest(o, m) {
    if (m.t === 'in') {
      o.input = { gas: num(m.g, -1, 1), reel: num(m.r, -1, 1) };
      o.f = +m.f || 0; o.since = team.frame; o.heard = performance.now();
      return;
    }
    if (m.t !== 'do') return;
    CREW.touch(o);
    if (m.what === 'rewind') {
      if (state === 'rolled' && performance.now() - endedAt > 500) { resume(); rewind(team.seats.indexOf(o)); }
      else if (state === 'playing') { var own = menuUp; menuUp = false; rewind(team.seats.indexOf(o)); menuUp = own; }
      return;
    }
    if (state !== 'playing' || s.over) return;
    if (m.what === 'hook') winch(o.truck, String(m.key));
    else if (m.what === 'pick') { if (!take(o, m.i)) return; }
    team.send = 0;
  }
  // The whole truth, twenty times a second, so a lost message mends itself.
  function broadcast() {
    var phase = state === 'playing' || state === 'rolled' || state === 'over' ? state : 'lobby';
    var seats = team.seats.map(function (o) { return [o.n, o.truck, o.input.gas, o.input.reel, o.away ? 1 : 0]; });
    var m = { t: 's', n: ++team.sent, phase: phase, trail: TRAILS.indexOf(trail), run: team.run, d: CREW.pack(s), seats: seats, ev: team.ev, note: team.notes };
    team.seats.forEach(function (o, i) {
      if (o.id === null) return;
      m.you = i; m.ack = o.f === undefined ? 0 : o.f + Math.round(team.frame - o.since);
      NET.tell(o.id, m);
    });
  }

  function proper(seats) {
    return Array.isArray(seats) && seats.length >= 1 && seats.length <= 3 && seats.every(function (o, i) {
      return Array.isArray(o) && [1, 2, 3].indexOf(o[0]) >= 0 && [0, 1, 2].indexOf(o[1]) >= 0 && !seats.some(function (p, j) { return j < i && p[1] === o[1]; });
    });
  }
  function fromHost(m) {
    if (m.t !== 's' || !proper(m.seats) || !(m.you >= 0 && m.you < m.seats.length) || m.n <= team.n || !TRAILS[m.trail]) return;
    if (['lobby', 'playing', 'rolled', 'over'].indexOf(m.phase) < 0) return;
    team.n = m.n; team.heard = performance.now();
    var newRun = m.run !== team.run, before = mine() && mine().truck, shown = shownBodies();
    if (newRun) { trail = TRAILS[m.trail]; team.run = m.run; }
    var me = m.you | 0, own = mine() && mine().input;
    team.seats.length = 0;
    m.seats.forEach(function (o, i) { team.seats.push(CREW.seat(o[1], { n: o[0], id: null, input: i === me && own || { gas: num(o[2], -1, 1), reel: num(o[3], -1, 1) }, held: {}, targets: [], choice: '', away: o[4] === 1 })); });
    team.me = me;
    if (newRun) { fresh(); resize(); }
    if (!CREW.unpack(s, m.d)) return;
    s.active = mine().truck;
    if (before !== mine().truck) { release(); choice = ''; pan = { x: 0, y: 0 }; }
    if (m.phase === 'lobby') { if (state !== 'lobby' || newRun || before !== mine().truck || team.count !== team.seats.length) { toLobby(); team.count = team.seats.length; } return; }
    if (m.phase === 'playing') {
      if (state !== 'playing') enter(newRun || state === 'lobby');
      team.ahead.replay(s, me, m.ack | 0);
    } else if (state === 'lobby') enter(true);
    smoothFrom(newRun ? null : shown);
    // What has happened since the last one.
    (Array.isArray(m.ev) ? m.ev : []).forEach(function (e) {
      if (!Array.isArray(e) || e[0] <= team.seen) return;
      team.seen = e[0];
      if (['hook', 'unhook', 'knock', 'home', 'rolled', 'won'].indexOf(e[1]) >= 0) happen({ type: e[1], truck: e[2] === 1 || e[2] === 2 ? e[2] : 0, force: num(e[3], 0, 1e6), pull: num(e[3], 0, 1e6) });
    });
    if (Array.isArray(m.note) && m.note[0] > team.made) { team.made = m.note[0]; showNote(m.note); }
    if (m.phase === 'rolled' && state !== 'rolled') { ending = 0; rolled(); }
    if (m.phase === 'over' && state !== 'over') { ending = 0; finish(); }
  }
  // A guest's screen, when the host is driving.
  function enter(fromStart) {
    READY.shut(true);
    state = 'playing'; menuUp = false; root.classList.remove('menu', 'done'); panel.hidden = true; ending = 0;
    if (fromStart) {
      stats('end', 'left'); stats('start', { level: TRAILS.indexOf(trail) + 1, players: team.seats.length }, soFar);
      started(); wideScreen();
    }
    seatCards(); look(); resize(); hud(); view.focus({ preventScroll: true });
  }
  // Every player's device counts an online game once, not every trail of it.
  function started() { if (team.counted) return; team.counted = true; stats('event', 'played-online', { players: team.seats.length }); }
  function quietHost() {
    var quiet = performance.now() - team.heard > 1500;
    if (quiet) say('Waiting for the host…', 0.5);
    return quiet;
  }

  // Corrections from the host are eased in, so trucks don't jump.
  var off = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  function shownBodies() { return s.trucks.map(function (t, i) { return [t.body.x + off[i][0], t.body.y + off[i][1], t.body.a + off[i][2]]; }); }
  function smoothFrom(shown) {
    off = s.trucks.map(function (t, i) {
      if (!shown) return [0, 0, 0];
      var d = [shown[i][0] - t.body.x, shown[i][1] - t.body.y, Math.atan2(Math.sin(shown[i][2] - t.body.a), Math.cos(shown[i][2] - t.body.a))];
      return Math.hypot(d[0], d[1]) > 1.5 || Math.abs(d[2]) > 0.7 ? [0, 0, 0] : d;
    });
  }
  // Moves the trucks to where they are shown, and returns what puts them back.
  function shift() {
    var undo = [];
    s.trucks.forEach(function (t, i) {
      var o = off[i], b = t.body;
      if (Math.abs(o[0]) + Math.abs(o[1]) + Math.abs(o[2]) < 0.002) return;
      var x = b.x, y = b.y, c = Math.cos(o[2]), n = Math.sin(o[2]), pts = t.pts;
      function move(px, py) { return [x + o[0] + (px - x) * c - (py - y) * n, y + o[1] + (px - x) * n + (py - y) * c]; }
      var all = [b].concat(t.wheels), was = all.map(function (p) { return [p.x, p.y, p.a]; });
      all.forEach(function (p, k) { var q = move(p.x, p.y); p.x = q[0]; p.y = q[1]; if (!k) p.a += o[2]; });
      if (pts) t.pts = pts.map(function (p) { return move(p[0], p[1]); });
      undo.push(function () { all.forEach(function (p, k) { p.x = was[k][0]; p.y = was[k][1]; p.a = was[k][2]; }); t.pts = pts; });
    });
    return function () { undo.forEach(function (f) { f(); }); };
  }

  // Called every frame: what goes over the wire.
  function net(dt) {
    team.send -= dt;
    if (team.kind === 'host') {
      var now = performance.now();
      team.frame += dt * 60;
      // Someone who has gone quiet lets go of the pedals, and holds their brakes.
      team.seats.forEach(function (o) { if (o.id !== null && now - o.heard > 600) o.input = { gas: 0, reel: 0 }; });
      if (team.send <= 0) { team.send = 0.05; broadcast(); }
      return;
    }
    var k = Math.exp(-dt * 9);
    off.forEach(function (o) { o[0] *= k; o[1] *= k; o[2] *= k; });
    if (!mine() || state !== 'playing') return;
    var input = mine().input, is = input.gas.toFixed(2) + ' ' + input.reel;
    if (is !== team.told || team.send <= 0) { team.told = is; team.send = 0.1; NET.send({ t: 'in', f: team.ahead.frame, g: Math.round(input.gas * 100) / 100, r: input.reel }); }
  }
  // A hidden page stops drawing, which mustn't stop the game for everyone else. A worker's clock keeps ticking.
  function background() {
    if (team.kind !== 'host' || !document.hidden) { if (worker) { worker.terminate(); worker = null; last = 0; } return; }
    if (worker) return;
    try {
      worker = new Worker(URL.createObjectURL(new Blob(['setInterval(function () { postMessage(0); }, 33);'])));
      var was = performance.now();
      worker.onmessage = function () {
        var now = performance.now(), dt = Math.min(0.1, (now - was) / 1000);
        was = now;
        if (!team) return;
        if (state === 'playing') update(dt);
        net(dt);
      };
    } catch (e) {}
  }

  // An invite link ends in #join- and the code.
  function invited() {
    var m = /^#join-([A-Za-z]{6})$/.exec(location.hash);
    if (!m) return false;
    joinGame(m[1]);
    return true;
  }
  // A host whose page reloaded while waiting, often just from switching apps, opens the same game again.
  function rehost() {
    var was = NET.kept(); if (was) hostGame(was);
  }

  $('together').addEventListener('click', function () { SOUND.wake(); choose(); });
  $('host').addEventListener('click', function () { SOUND.wake(); hostGame(); });
  $('here').addEventListener('click', function () { SOUND.wake(); startHere(); });
  $('join').addEventListener('submit', function (e) { e.preventDefault(); SOUND.wake(); joinGame($('code').value); });
  $('copy').addEventListener('click', function () {
    var b = $('copy'), link = NET.link();
    function tell(words) { b.textContent = words; clearTimeout(b.timer); b.timer = setTimeout(function () { b.textContent = touch.matches ? 'Send link' : 'Copy link'; }, 2000); }
    function copy() { (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(function () { tell('Copied!'); }, function () { tell('Didn’t work'); }); }
    if (touch.matches && navigator.share) navigator.share({ title: 'Winch Out', text: 'Join my game of Winch Out', url: link }).catch(function (e) { if (e.name !== 'AbortError') copy(); }); else copy();
  });
  if (touch.matches) $('copy').textContent = 'Send link';
  window.addEventListener('hashchange', invited);

  // ---------- Input ----------

  var KEYS = { ArrowRight: 'gas', KeyD: 'gas', ArrowLeft: 'brake', KeyA: 'brake', ArrowUp: 'in', KeyW: 'in', ArrowDown: 'out', KeyS: 'out' };
  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape') { pause(); return; } // Never leaves the game.
    if (e.code === 'KeyM' && !e.repeat) { toggleSound(); return; }
    if (e.code === 'KeyP' && !e.repeat) { if (state === 'playing') pause(); else if (state === 'paused') resume(); return; }
    var onButton = /^(BUTTON|A)$/.test(e.target.tagName);
    if (e.target.tagName === 'INPUT') return;
    if (state === 'join') { joinKey(e); return; }
    if (here() && state === 'playing') { hereKey(e); return; }
    if (state !== 'playing' || menuUp) { if (e.code === 'Space' && !onButton) { e.preventDefault(); if (!e.repeat) go(); } return; }
    if (KEYS[e.code]) { e.preventDefault(); if (!e.repeat) press(e.code, KEYS[e.code]); return; }
    if (e.code === 'Space' && !onButton) { e.preventDefault(); if (!e.repeat) hook(); return; }
    if (e.repeat) return;
    if (/^(Digit|Numpad)[1-3]$/.test(e.code)) pick(e.code.slice(-1) - 1);
    else if (e.code === 'KeyX') other();
    else if (e.code === 'KeyR') rewind();
  });
  window.addEventListener('keyup', function (e) { if (here()) team.seats.forEach(function (o) { delete o.held[e.code]; }); lift(e.code); });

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
  // The next truck along that nobody is in. Failing that, one whose driver is away.
  function spare(way, from) {
    if (from === undefined) from = s.active;
    var list = [(from + way) % 3, (from + way * 2) % 3];
    if (!team) return list[0];
    var i = list.filter(function (i) { return !CREW.taken(team.seats, i); })[0];
    if (i === undefined) i = list.filter(function (i) { return CREW.open(team.seats, i); })[0];
    return i === undefined ? from : i;
  }
  function choices() { return state === 'playing' && !menuUp ? null : [].filter.call(panel.querySelectorAll('button, a'), function (b) { return !b.disabled && b.offsetWidth; }); }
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
    if (state !== 'playing' || menuUp) { panel.scrollTop += ry * dt * 700; return; }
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
    if (state === 'playing' && !menuUp) {
      if (i === 9) pause();
      else if (here()) return true; // Each controller is read on its own, in pads().
      else if (i === 0) hook(); else if (i === 2) other(); else if (i === 3) rewind(); else if (i === 4) pick(spare(2)); else if (i === 5) pick(spare(1));
      return true;
    }
    if (state === 'join') { if (i === 9) go(); else if (i === 1) menu(); return true; }
    if (state === 'choose' && i === 1) { menu(); return true; }
    // Buttons mashed in the final moment don't skip the result, however long it goes on.
    if ((state === 'over' || state === 'rolled') && (now - endedAt < 900 || now - mashed < 400)) { mashed = now; return true; }
    if (i === 9) go();
    else if (i === 1) { if (state === 'paused' || state === 'rolled' || menuUp) go(); else if (state === 'over') menu(); else if (state === 'lobby') menu(); else panel.querySelector('a').click(); }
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
    if (here() || menuUp) return;
    var p = at(x, y), best = -1, near = size / cam.k;
    targets.forEach(function (t, i) { var d = Math.hypot(t.at[0] - p[0], t.at[1] - p[1]); if (d < near) { near = d; best = i; } });
    if (best >= 0 && !s.busy(s.active)) { hook(best); return; }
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
    var who = document.createElement('i'); who.id = 'who' + i;
    b.appendChild(c); b.appendChild(document.createTextNode(T.name)); b.appendChild(k); b.appendChild(side); b.appendChild(who);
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
    D.scene(c, 1, { x: x, y: p.ground.height(x) + 0.8, k: t.zoom, cy: t.down || 135 }, p, { still: true, plain: true });
    b.addEventListener('click', function () { if (guest()) return; trail = t; fresh(); resize(); tiles(); if (team && team.kind === 'host') { team.run++; team.send = 0; } });
    $('trails').appendChild(b);
  });

  function toggleSound() { SOUND.mute(!SOUND.muted()); $('mute').setAttribute('aria-pressed', SOUND.muted()); }
  if (window.CONVOY_MUSIC) CONVOY_MUSIC.start({
    game: 'winch-out', muted: SOUND.muted, mute: toggleSound, pause: pause,
    level: function () { return state === 'playing' ? (menuUp ? 0.5 : 1) : state === 'over' || state === 'rolled' ? 0.5 : 0; }
  });
  $('mute').setAttribute('aria-pressed', SOUND.muted());
  $('mute').addEventListener('click', toggleSound);
  $('pause').addEventListener('click', pause);
  $('rewind').addEventListener('click', function () { rewind(); });
  $('hook').addEventListener('click', function () { hook(); });
  $('main').addEventListener('click', go);
  $('again').addEventListener('click', function () { SOUND.wake(); wideScreen(); begin(); });
  $('pick').addEventListener('click', function () { if (here()) gather(); else if (team) toLobby(); else menu(); });
  $('leave').addEventListener('click', menu);
  // A clicked button gives the keyboard back to the trucks.
  root.addEventListener('pointerup', function () { setTimeout(function () { if (state === 'playing' && !menuUp && document.activeElement !== view) view.focus({ preventScroll: true }); }, 0); });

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

  // Looking away online only lets go of the pedals.
  function away() { if (online()) release(); else pause(); }
  window.addEventListener('blur', away);
  document.addEventListener('visibilitychange', function () { if (document.hidden) { away(); SOUND.quiet(); } if (online()) background(); });
  document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement && !online()) pause(); });
  window.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe($('stage'));
  if (document.fonts) document.fonts.load('700 20px Rokkitt').then(resize, function () {});
  menu();
  if (!invited()) rehost();
  requestAnimationFrame(tick);
  // For testing.
  window.WINCH_GAME = { speed: 1, each: null, sim: function () { return s; }, team: function () { return team; }, camera: function () { return room; }, shown: function () { return shownBodies(); }, state: function () { return state; }, targets: function () { return targets; }, cam: cam,
    on: function (x, y) { return [root.clientWidth / 2 + (x - cam.x) * cam.k, cam.cy - (y - cam.y) * cam.k]; } };
})();
