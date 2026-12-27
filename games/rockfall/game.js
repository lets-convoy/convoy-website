// Rockfall: input, screens and the frame loop. The rules are in sim.js, the pictures in draw.js.
(function () {
  'use strict';
  var SIM = window.ROCKFALL, SOUND = window.ROCKFALL_SOUND, PAD = window.CONVOY_PAD, $ = function (id) { return document.getElementById(id); };
  var root = $('game'), canvas = $('view'), mini = $('mini'), touch = window.matchMedia('(hover: none) and (pointer: coarse)'), still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var D = window.ROCKFALL_DRAW.create(canvas, { keep: true }), END = null, room = null;
  var COLORS = ['#A9672F', '#3C5361', '#E0A23A', '#A3352A'], NAMES = ['Rust', 'Slate', 'Ochre', 'Red'];
  // state: 'menu', 'lobby', 'playing', 'paused', 'handover' between turns, or 'over'
  // many: how many are taking turns here. turn: whose it is. results: what each scored. net: playing online, or null
  var s = null, state = 'menu', map = 'imogene', many = 1, turn = 0, results = [], net = null;
  var keys = {}, held = { left: false, right: false }, pressed = { go: false, boom: false };
  var last = 0, owed = 0, floats = [], view = null, moment = null, overAt = 0, tipFor = 0, told = {}, fps = 60, sharp = 2, endIn = 0, impact = 0, slot = 0;

  // Anonymous counts, to learn where people stop. See the README.
  function stats(what, a, b) { var c = window.CONVOY_STATS; if (c && c[what]) c[what](a, b); }
  function text(el, v) { if (el.textContent !== String(v)) el.textContent = v; }
  function money(n) { return '$' + n.toLocaleString('en-US'); }
  // Saved things live in memory too, because storage can be blocked
  var memory = {};
  function load(k, or) { if (k in memory) return memory[k]; try { var v = JSON.parse(localStorage.getItem('rockfall-' + k)); if (v !== null) return (memory[k] = v); } catch (e) {} return or; }
  function save(k, v) { memory[k] = v; try { localStorage.setItem('rockfall-' + k, JSON.stringify(v)); } catch (e) {} }
  function best(id) { return +load('best-' + id, 0) || 0; }
  function mapNo(id) { return SIM.ORDER.indexOf(id) + 1; }
  function guest() { return !!net && !room.hosting; }

  // ---------- Screens ----------

  function panel(title, note, o) {
    o = o || {};
    $('panel').hidden = false; text($('title'), title); text($('note'), note || ''); $('note').hidden = !note;
    $('maps').hidden = !o.maps; $('players').hidden = !o.players; $('again').hidden = !o.again; if (o.again) text($('again'), o.again);
    $('together').hidden = !o.together; $('restart').hidden = !o.restart; $('leave').hidden = !o.leave; if (o.leave) text($('leave'), o.leave); $('games').hidden = !o.games; $('volume').hidden = !o.volume;
    $('results').hidden = !o.results; $('share').hidden = !o.share; $('keys').hidden = !!o.share; document.querySelector('#panel .pad').hidden = !!o.share;
    root.classList.toggle('menu', !!o.menu); $('hud').hidden = !!o.menu; $('pause').hidden = state !== 'playing'; $('touch').hidden = !(touch.matches && state === 'playing'); $('tip').hidden = true;
  }
  function chosen() { [].forEach.call($('maps').children, function (b) { b.setAttribute('aria-checked', b.dataset.map === map); b.querySelector('small').textContent = best(b.dataset.map) ? 'Best ' + money(best(b.dataset.map)) : 'Not yet driven'; }); [].forEach.call($('players').querySelectorAll('button'), function (b) { b.setAttribute('aria-checked', +b.textContent === many); }); }
  function pick(id) {
    map = id; save('map', id); chosen();
    if (state === 'menu' || state === 'lobby') { show(id); if (state === 'menu') text($('note'), intro()); }
  }
  function intro() { return SIM.MAPS[map].about + ' Drive down the cliff trail and into the traffic. Ram them from behind to push through to a better junction. Once you crash, ignite the oil and gas to set off more.'; }
  // The mountain behind the menu, with the traffic going about
  function show(id) { if (!D) return; D.map(id); s = SIM.create(id); D.reset(); view = null; }
  function menu() {
    if (s && !s.over && state !== 'menu' && state !== 'lobby') stats('end', 'left');
    state = 'menu'; net = null; turn = 0; results = []; if (END) END.drop(); show(map); chosen();
    panel('Rockfall', intro(), { menu: true, maps: true, players: true, again: 'Drive', together: true, games: true });
    if (!D) { text($('note'), 'This game needs WebGL, which this browser doesn’t have or has turned off.'); $('again').hidden = $('together').hidden = true; }
  }
  // Who's online, what the lobby says
  function lobby(v) {
    state = 'lobby'; if (!s || s.map !== map || s.phase !== 'aim') show(map); chosen();
    panel(v.title, v.note, { menu: true, maps: v.part === 'lobby' && room.hosting, again: v.start ? 'Start' : '', leave: v.back });
    $('room').hidden = false;
  }

  function begin(id) {
    state = 'playing'; map = id; show(id); owed = 0; last = 0; moment = null; endIn = 0; impact = 0; told = {}; floats = []; $('floats').textContent = ''; pressed.go = pressed.boom = false;
    $('room').hidden = true; panel('', '', {}); $('panel').hidden = true; $('pause').hidden = false; $('touch').hidden = !touch.matches;
    var players = net ? net.people : many;
    stats('start', { level: mapNo(id), map: id, players: players });
    if (net) stats('event', 'played-online', { players: players });
    if (END) { if (many > 1 && !net) END.start(); else { var sim = s; END.start({ board: 'rockfall-' + id, read: function () { return sim.score; } }); } }
    text($('who'), !net && many > 1 ? NAMES[turn] + '’s turn' : '');
    say(touch.matches ? 'Pick your lane, then tap Go' : 'Pick your lane, then press Space', 8); canvas.focus({ preventScroll: true }); hud(); drawMini();
  }
  function start() {
    SOUND.wake(); fullScreen();
    if (state === 'lobby') { if (room.on === 'lobby' && room.hosting && room.ready()) startCrew(); return; }
    if (state === 'over' && net) { net = null; if (room.hosting) room.lobby(); else room.again(); return; }
    if (state === 'handover') { begin(map); return; }
    if (state === 'paused') { resume(); return; }
    turn = 0; results = []; begin(map);
  }
  function fullScreen() { var el = document.documentElement; if (touch.matches && el.requestFullscreen && !document.fullscreenElement) el.requestFullscreen().catch(function () {}); }
  function pause() {
    if (state !== 'playing') return; state = 'paused'; SOUND.quiet(); release();
    panel('Paused', net ? 'The others carry on without you.' : '', { again: 'Keep driving', restart: !net, leave: net ? 'Leave game' : 'Menu', volume: true });
  }
  function resume() { if (state !== 'paused') return; state = 'playing'; last = 0; $('panel').hidden = true; $('pause').hidden = false; $('touch').hidden = !touch.matches; canvas.focus({ preventScroll: true }); }

  // A run is over: the score is in, and whoever's next gets the mountain
  function finish() {
    var mine = { score: s.score, wrecked: s.wrecked, total: s.total, combo: s.best }, was = best(map), record = mine.score > was && (many === 1 || !!net);
    if (record) save('best-' + map, mine.score);
    stats('end', 'won', { wrecked: Math.min(10, Math.floor(mine.wrecked / s.total * 10)) * 10 }); SOUND.done(); SOUND.quiet(); release(); overAt = performance.now();
    var note = 'You wrecked ' + mine.wrecked + ' of ' + mine.total + ' vehicles' + (mine.combo > 2 ? ', ' + mine.combo + ' in one go' : '') + '.';
    if (net) { net.mine = mine; net.record = record; state = 'over'; table(); }
    else if (many > 1) {
      results[turn] = mine; turn++;
      if (turn < many) { state = 'handover'; panel(money(mine.score), note + ' Pass it to ' + NAMES[turn] + '.', { again: NAMES[turn] + '’s turn', leave: 'Menu' }); return; }
      state = 'over'; var order = results.map(function (r, i) { return i; }).sort(function (a, b) { return results[b].score - results[a].score; });
      var tie = results[order[0]].score === results[order[1]].score;
      panel(tie ? 'A tie' : NAMES[order[0]] + ' wins', '', { results: true, again: 'Play again', leave: 'Menu', games: true, share: !!END }); list(order.map(function (i) { return { n: i, name: NAMES[i], score: results[i].score, done: true }; }));
      if (END) END.show({ score: results[order[0]].score, wrecked: results[order[0]].wrecked, total: mine.total, map: map, record: false });
    } else {
      state = 'over';
      panel(money(mine.score) + (record ? '!' : ''), note + (record ? ' A new best.' : ''), { again: 'Drive again', leave: 'Menu', maps: true, games: true, share: !!END }); chosen();
      if (END) END.show({ score: mine.score, wrecked: mine.wrecked, total: mine.total, map: map, record: record });
    }
  }
  function list(rows) {
    $('results').textContent = '';
    rows.forEach(function (r) { var li = document.createElement('li'), dot = document.createElement('i'); dot.style.background = COLORS[r.n]; li.appendChild(dot); li.appendChild(document.createTextNode(r.name + ' ' + money(r.score) + (r.done ? '' : ' and driving'))); $('results').appendChild(li); });
  }

  // ---------- Online: everyone drives their own truck down the same mountain at once ----------

  function who(n) { return n === net.me ? 'You' : NAMES[n]; }
  function everyone() { return Object.keys(net.all).map(Number).sort(function (a, b) { return net.all[b].score - net.all[a].score || a - b; }).map(function (n) { var p = net.all[n]; return { n: n, name: who(n), score: p.score, done: p.done }; }); }
  function table() {
    var rows = everyone(), waiting = rows.some(function (r) { return !r.done; });
    if (!waiting && !net.told) {
      net.told = true; if (net.me === 0 || room.on === 'playing') room.over();
      if (END) END.show({ score: net.mine.score, wrecked: net.mine.wrecked, total: net.mine.total, map: map, record: net.record });
    }
    var title = waiting ? money(net.mine.score) : rows.length > 1 && rows[0].score === rows[1].score ? 'A tie' : rows[0].n === net.me ? 'You win' : rows[0].name + ' wins';
    panel(title, waiting ? 'Waiting for the others.' : room.hosting ? '' : 'The host picks the next mountain.', { results: true, again: waiting ? '' : 'Back to the crew', leave: 'Leave game', share: !waiting && !!END });
    list(rows);
  }
  function startCrew() {
    var players = room.start(); net = { me: 0, people: players.length, all: {}, send: 0, map: map, heard: {} };
    players.forEach(function (p, n) { net.all[n] = { score: 0, done: false, x: 0, y: -999, z: 0 }; net.heard[n] = 0; });
    begin(map);
  }
  function num(v, a, b) { return typeof v === 'number' && v >= a && v <= b ? v : null; }
  // What another device says about its truck, checked before it's believed
  function read(m) { var p = { x: num(m.x, -500, 500), y: num(m.y, -100, 2000), z: num(m.z, -500, 500), score: num(m.score, 0, 2e7), done: !!m.done }; return p.x === null || p.y === null || p.z === null || p.score === null ? null : p; }
  function mineNow() { return { x: Math.round(s.ball.x * 10) / 10, y: Math.round(s.ball.y * 10) / 10, z: Math.round(s.ball.z * 10) / 10, score: s.score, done: s.over }; }
  function wire(dt) {
    if (!net || (net.send -= dt) > 0) return; net.send = 0.1;
    if (room.hosting) {
      if (s && (state === 'playing' || state === 'paused' || state === 'over')) net.all[0] = mineNow();
      // Someone who has gone quiet has stopped where they were, so nobody waits for them
      Object.keys(net.all).forEach(function (n) { if (+n && (net.heard[n] += 0.1) > 45) net.all[n].done = true; });
      Object.keys(net.all).forEach(function (n) { if (+n) room.tell(+n, { t: 'all', run: room.run, you: +n, map: net.map, people: net.people, all: net.all }); });
    } else if (s) { net.all[net.me] = mineNow(); var m = mineNow(); m.t = 'me'; m.run = net.run; room.send(m); }
    if (state === 'over') table();
  }
  function hear(n, m) {
    if (room.hosting) {
      if (!net || m.t !== 'me' || m.run !== room.run) return; var p = read(m); if (p && net.all[n]) { if (net.all[n].done) p.done = true; net.all[n] = p; net.heard[n] = 0; }
      return;
    }
    if (m.t !== 'all' || !SIM.MAPS.hasOwnProperty(m.map) || !(m.you > 0 && m.you < 4) || !m.all || typeof m.all !== 'object') return;
    if (!net || net.run !== m.run) { // The first news of a round starts it, so there's no one message to miss
      var you = Math.floor(m.you); room.run = m.run; room.playing(you); net = { run: m.run, me: you, people: Math.max(2, Math.min(4, Math.floor(m.people) || 2)), all: {}, send: 0, heard: {} };
      SOUND.wake(); begin(m.map);
    }
    Object.keys(m.all).forEach(function (k) { var i = +k, p = m.all[k]; if (i >= 0 && i < 4 && i !== net.me && p && typeof p === 'object') { var q = read(p); if (q) net.all[i] = q; } });
  }
  function gone(n) { if (net && net.all[n]) { net.all[n].done = true; } }

  // ---------- Each step ----------

  function steer() {
    var v = (keys.ArrowRight || keys.KeyD || held.right ? 1 : 0) - (keys.ArrowLeft || keys.KeyA || held.left ? 1 : 0);
    if (!v && PAD && PAD.stick) v = PAD.stick.x;
    return v;
  }
  function release() { keys = {}; held.left = held.right = false; $('t-left').classList.remove('on'); $('t-right').classList.remove('on'); }
  function act() {
    if (state !== 'playing' || !s) return;
    if (s.phase === 'aim') pressed.go = true; else if (SIM.can(s)) pressed.boom = true; else if (s.phase === 'roll') SOUND.no();
  }
  function igniteTip() { return touch.matches ? 'Covered in oil and gas! Tap Ignite' : 'Covered in oil and gas! Press Space to ignite'; }
  function say(words, time) { var t = $('tip'); t.textContent = words; t.hidden = false; tipFor = time; }
  function once(key, words) { if (!told[key] && SIM.can(s) !== 'ignite') { told[key] = 1; say(words, 4); } }
  function float(x, y, z, words, big) {
    if (floats.length > 2) { floats.shift().e.remove(); } 
    var e = document.createElement('span'); e.textContent = words; if (big) e.className = 'big'; // each on its own line, so two at once can both be read
    slot = (slot + 1) % 3; e.style.marginTop = -slot * 28 + 'px'; $('floats').appendChild(e); floats.push({ e: e, x: x, y: y + 4, z: z, age: 0 });
  }

  function step() {
    var input = { steer: steer(), go: pressed.go, boom: pressed.boom }; pressed.go = pressed.boom = false;
    SIM.step(s, input);
    s.events.forEach(function (e) {
      D.event(s, e);
      if (e.type === 'wreck') { SOUND.wreck(); float(e.x, e.y, e.z, '+' + money(e.worth) + (e.combo > 2 ? ' ×' + SIM.multiplier(e.combo).toFixed(1).replace('.0', '') : ''), e.combo > 4); if (!moment || e.combo >= moment.combo) moment = { combo: e.combo, shot: true }; }
      else if (e.type === 'full') { SOUND.full(); if (!s.ball.crashed) once('full', 'Your tank of oil and gas is ready. Ignite it once you’ve crashed'); }
      else if (e.type === 'crash') { SOUND.boom(); impact = 0.9; moment = { combo: 99, shot: true }; say('Crashed! Watch them pile in', 2.5); }
      else if (e.type === 'clip') { SOUND.thud(Math.min(26, e.hard)); once('clip', 'Shunted! Keep going for the junctions below'); }
      else if (e.type === 'loose') { SOUND.thud(18); once('loose', 'You knocked a boulder loose. Down it goes'); }
      else if (e.type === 'boom' || e.type === 'slam') { SOUND.boom(); moment = { combo: 99, shot: true }; }
      else if (e.type === 'blast') { SOUND.thud(20); if (e.big) { SOUND.boom(); float(e.x, e.y, e.z, '+' + money(30000), true); } }
      else if (e.type === 'clack') SOUND.clack(e.hard);
      else if (e.type === 'go') { SOUND.go(); say('Stay on the trail! The red edge is a long way down', 3.5); }
      else if (e.type === 'out') { SOUND.fine(); SOUND.thud(24); say(s.trucks > 0 ? 'Over the edge! ' + trucks(s.trucks) + ' left' : 'Over the edge! That was your last truck', 3); }
      else if (e.type === 'again') say(NAMES[SIM.NAMES.indexOf(e.name)] + ' is up. ' + (touch.matches ? 'Tap Go' : 'Press Space'), 5);
    });
  }
  function trucks(n) { return n + (n === 1 ? ' truck' : ' trucks'); }

  // ---------- The dials and the little map ----------

  function hud() {
    if (!s) return;
    var p = s.ball, may = SIM.can(s), full = may === 'ignite', part = Math.min(1, s.meter / s.need), fuel = Math.floor(part * 100) + '%';
    text($('score'), money(s.score)); text($('count'), !s.wrecked && !p.crashed ? trucks(s.trucks) : s.wrecked + ' of ' + s.total + ' wrecked');
    $('meter').classList.toggle('full', full); $('meter').firstElementChild.style.width = part * 100 + '%'; text($('meter').lastElementChild, full ? touch.matches ? 'Tap Ignite!' : 'Space to ignite!' : 'Oil and gas: ' + fuel);
    var go = $('t-go'), aim = s.phase === 'aim'; text(go.lastElementChild, aim ? 'Go' : full ? 'Ignite!' : 'Oil ' + fuel); go.classList.toggle('full', full); go.classList.toggle('off', !aim && !full); go.firstElementChild.style.height = (aim ? 0 : part * 100) + '%';
    var others = $('others'); others.hidden = !net || state !== 'playing';
    if (net && !others.hidden) { var rows = everyone().filter(function (r) { return r.n !== net.me; }); while (others.children.length > rows.length) others.lastChild.remove(); rows.forEach(function (r, i) { var li = others.children[i]; if (!li) { li = others.appendChild(document.createElement('li')); li.appendChild(document.createElement('i')); li.appendChild(document.createTextNode('')); } li.firstChild.style.background = COLORS[r.n]; text(li.lastChild, r.name + ' ' + money(r.score)); }); }
  }
  // The stretch of mountain around you from above, uphill at the bottom: the trail, the junctions and what's on them
  function drawMini() {
    if (!s || $('hud').hidden) return;
    var x = mini.getContext('2d'), W = 280, H = 320; if (mini.width !== W) { mini.width = W; mini.height = H; }
    var g = s.g, p = s.ball, look = window.ROCKFALL_DRAW.LOOKS[SIM.MAPS[s.map].look], k = 1.35, low = p.z - 165;
    function px(v) { return W / 2 + v * k; } function pz(v) { return (v - low) * k; }
    x.fillStyle = look.a; x.fillRect(0, 0, W, H);
    SIM.JUNCTIONS.forEach(function (z) { x.fillStyle = look.road; x.fillRect(0, pz(z - 9), W, 18 * k); });
    x.strokeStyle = look.road; x.lineWidth = g.half * 2 * k; x.lineJoin = 'round'; x.beginPath();
    for (var z = low - 10, n = 0; z <= low + H / k + 10; z += 8) { var at = Math.max(SIM.ROAD.end, Math.min(SIM.ROAD.start, z)); x[n++ ? 'lineTo' : 'moveTo'](px(SIM.middle(g, at)), pz(at)); }
    x.stroke();
    function box(o, color) { x.save(); x.translate(px(o.x), pz(o.z)); x.rotate(o.h); x.fillStyle = color; x.fillRect(-o.wide / 2 * k, -o.len / 2 * k, o.wide * k, o.len * k); x.restore(); }
    s.cars.forEach(function (c) { if (c.state !== 'gone' && c.state !== 'fallen') box(c, c.state === 'wreck' ? '#22333F' : c.kind === 'bus' ? '#2F7F86' : '#A3352A'); });
    s.props.forEach(function (o) { if (o.state !== 'gone' && o.state !== 'fallen') { x.beginPath(); x.arc(px(o.x), pz(o.z), o.r * k, 0, 7); x.fillStyle = o.type === 'rock' ? '#7D868A' : '#E8622C'; x.fill(); } });
    if (net) Object.keys(net.all).forEach(function (n) { if (+n !== net.me && net.all[n].y > -900) { x.beginPath(); x.arc(px(net.all[n].x), pz(net.all[n].z), 6, 0, 7); x.fillStyle = COLORS[n]; x.fill(); } });
    x.beginPath(); x.arc(px(p.x), pz(p.z), 9, 0, 7); x.fillStyle = '#FBF6EA'; x.fill(); x.lineWidth = 4; x.strokeStyle = '#22333F'; x.stroke();
  }

  // ---------- The loop ----------

  var frames = 0, miniIn = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60; last = now;
    if (room) room.beat(dt);
    wire(dt);
    if (!D || !s) return;
    var scale = 1;
    if (state === 'playing') {
      // A moment of slow motion as you hit and as it goes up, and quicker once nothing new is happening
      impact = Math.max(0, impact - dt); scale = impact > 0 || s.after > 0 ? 0.55 : s.ball.crashed && s.dry > 3 && SIM.can(s) !== 'ignite' ? 2 : 1;
      for (owed += dt * scale; owed >= SIM.DT && !s.over; owed -= SIM.DT) step();
      if (s.over) finish();
    } else if (state === 'menu' || state === 'lobby') {
      // The traffic goes about behind the menu
      for (owed += dt; owed >= SIM.DT; owed -= SIM.DT) SIM.step(s, { watch: true });
      if (s.phase !== 'aim' || s.t > 18) { show(map); }
    }
    var moving = state !== 'paused';
    if (moving) D.tick(s, dt * scale, still.matches);
    var w = root.clientWidth, h = root.clientHeight; if (!w || !h) return;
    // Draw fewer pixels if a device can't keep up
    fps += (1 / Math.max(0.001, dt) - fps) * 0.05; if (++frames > 60 && fps < 45 && sharp > 0.75) { sharp = Math.max(0.75, Math.min(sharp, window.devicePixelRatio || 1) - 0.35); frames = 0; }
    var ghosts = net ? Object.keys(net.all).filter(function (n) { return +n !== net.me && net.all[n].y > -900; }).map(function (n) { return { x: net.all[n].x, y: net.all[n].y, z: net.all[n].z, color: COLORS[n] }; }) : [];
    view = D.draw(s, { watch: state === 'menu' || state === 'lobby', w: w, h: h, ratio: Math.min(sharp, window.devicePixelRatio || 1), dt: moving ? dt : 0.0001, ghosts: ghosts });
    // The picture to share is the busiest moment, taken just after it happens, while the canvas still has it
    if (moment && moment.shot && state === 'playing') { moment.wait = (moment.wait || 0) + dt; if (moment.wait > 0.25) { moment.shot = false; moment.picture = snap(); } }
    floats = floats.filter(function (f) {
      if (moving) f.age += dt; var p = view.spot(f.x, f.y + f.age * 5, f.z);
      if (f.age > 1.6 || state !== 'playing' && state !== 'paused') { f.e.remove(); return false; }
      f.e.hidden = !p; if (p) f.e.style.transform = 'translate(' + p[0] + 'px,' + p[1] + 'px) translate(-50%,-50%)'; return true;
    });
    if (state === 'playing' && tipFor > 0 && (tipFor -= dt) <= 0) $('tip').hidden = true;
    // Nothing else talks over this one: it stays up for as long as the boulder can be lit
    if (state === 'playing' && SIM.can(s) === 'ignite') say(igniteTip(), 0.2);
    var rolling = state === 'playing' && s.phase === 'roll' && !s.ball.crashed;
    if (state === 'playing') SOUND.frame(rolling ? s.ball.speed : 0, false);
    if (!$('hud').hidden) { hud(); if ((miniIn -= dt) <= 0) { miniIn = 0.1; drawMini(); } }
  }
  var shotBox = null;
  function snap() { var c = shotBox || (shotBox = document.createElement('canvas')), k = Math.min(1, 1200 / canvas.width); c.width = Math.round(canvas.width * k); c.height = Math.round(canvas.height * k); c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height); return c; }

  // ---------- Input ----------

  function quick() { return performance.now() - overAt < 900; } // So a frantic last press doesn't skip the score
  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.tagName === 'INPUT') return;
    var k = e.code;
    if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'KeyA' || k === 'KeyD') { keys[k] = true; if (state === 'playing') e.preventDefault(); return; }
    if (k === 'KeyM') { if (!e.repeat) mute(); return; }
    if (k === 'KeyP' || k === 'Escape') { if (!e.repeat) { if (state === 'playing') pause(); else if (state === 'paused') resume(); } return; }
    if (k === 'Space' || k === 'Enter') {
      if (state === 'playing') { e.preventDefault(); SOUND.wake(); if (!e.repeat) act(); }
      else if (e.target.tagName !== 'BUTTON' && e.target.tagName !== 'A') { e.preventDefault(); if (!e.repeat && !quick() && !$('again').hidden) start(); }
    }
  });
  window.addEventListener('keyup', function (e) { keys[e.code] = false; });
  window.addEventListener('blur', release);
  function hold(id, side) {
    var b = $(id);
    function set(on) { held[side] = on; b.classList.toggle('on', on); }
    b.addEventListener('pointerdown', function (e) { e.preventDefault(); SOUND.wake(); try { b.setPointerCapture(e.pointerId); } catch (x) {} set(true); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (n) { b.addEventListener(n, function () { set(false); }); });
  }
  hold('t-left', 'left'); hold('t-right', 'right');
  $('t-go').addEventListener('pointerdown', function (e) { e.preventDefault(); SOUND.wake(); act(); });
  $('t-go').addEventListener('click', function (e) { if (!e.detail) act(); });
  function mute() { SOUND.wake(); SOUND.mute(!SOUND.muted()); $('mute').setAttribute('aria-pressed', SOUND.muted()); }
  $('mute').addEventListener('click', mute); $('mute').setAttribute('aria-pressed', SOUND.muted());
  $('pause').addEventListener('click', pause);
  $('again').addEventListener('click', function () { if (!quick()) start(); });
  $('restart').addEventListener('click', function () { stats('end', 'restarted'); SOUND.wake(); turn = 0; results = []; begin(map); });
  $('together').addEventListener('click', function () { SOUND.wake(); if (!quick()) room.choose(); });
  $('leave').addEventListener('click', function () { SOUND.wake(); if (quick()) return; if (room) room.leave(); $('room').hidden = true; menu(); });
  [].forEach.call(document.querySelectorAll('button'), function (b) { b.addEventListener('mousedown', function (e) { e.preventDefault(); }); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) { if (!net) pause(); SOUND.quiet(); release(); } else last = 0; });

  SIM.ORDER.forEach(function (id) { var b = document.createElement('button'); b.type = 'button'; b.dataset.map = id; b.setAttribute('role', 'radio'); b.appendChild(document.createTextNode(SIM.MAPS[id].name)); b.appendChild(document.createElement('small')); b.addEventListener('click', function () { SOUND.wake(); pick(id); }); b.addEventListener('mousedown', function (e) { e.preventDefault(); }); $('maps').appendChild(b); });
  [1, 2, 3, 4].forEach(function (n) { var b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.setAttribute('role', 'radio'); b.addEventListener('click', function () { SOUND.wake(); many = n; chosen(); }); b.addEventListener('mousedown', function (e) { e.preventDefault(); }); $('players').appendChild(b); });
  root.classList.toggle('touching', touch.matches);

  if (window.CONVOY_END) END = window.CONVOY_END.create({
    name: 'Rockfall', folder: 'rockfall', icon: '🪨', box: $('share'),
    lines: function (run) { var k = Math.min(8, Math.ceil(run.wrecked / 5)); return [run.wrecked + ' of ' + run.total + ' vehicles wrecked on ' + SIM.MAPS[run.map].name, Array(k + 1).join('💥') + Array(9 - k).join('⬜')]; },
    scene: function () { return moment && moment.picture || snap(); }
  });
  map = SIM.MAPS.hasOwnProperty(load('map')) ? load('map') : 'imogene';
  if (window.CONVOY_ROOM) room = window.CONVOY_ROOM({
    game: 'rockfall', name: 'Rockfall', version: 1, most: 4, box: $('room'), go: $('again'), colors: COLORS, place: 'truck',
    show: function (v) { if (v.part === 'lobby' || v.part === 'choose' || v.title) { if (state === 'playing' || state === 'paused') stats('end', 'left'); if (!room.hosting || v.part === 'lobby') net = null; lobby(v); } },
    message: hear, took: function (n) { if (net && net.all[n]) { net.all[n].done = false; net.heard[n] = 0; } }, left: gone, away: function () {},
    hostAway: function () { say('The host’s page is in the background', 4); },
    lost: function () { net = null; },
    background: function (dt) { wire(dt); }
  });
  if (window.CONVOY_MUSIC) CONVOY_MUSIC.start({ game: 'rockfall', muted: SOUND.muted, mute: mute, pause: pause, level: function () { return state === 'playing' ? 1 : state === 'over' || state === 'handover' ? 0.5 : 0; } });
  if (PAD) PAD.start({
    choices: function () { return state === 'playing' ? null : [].filter.call($('panel').querySelectorAll('button, a, input'), function (e) { return e.offsetParent; }); },
    first: function () { return $('again'); },
    press: function (button) { SOUND.wake(); if (state === 'playing') { if (button === 0 || button === 7) act(); if (button === 9) pause(); return true; } if (button === 9 && state === 'paused') { resume(); return true; } return false; }
  });
  window.addEventListener('pointerdown', function () { SOUND.wake(); }, { once: true });
  window.ROCKFALL_GAME = { get state() { return state; }, get sim() { return s; }, get net() { return net; }, get results() { return results; }, act: act, step: function (n) { while (n-- && s && !s.over) step(); if (state === 'playing' && s.over) finish(); } };

  menu(); requestAnimationFrame(frame); if (room) room.enter();
})();
