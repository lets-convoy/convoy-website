// Rockfall: input, screens and the frame loop. The rules are in sim.js, the pictures in draw.js.
(function () {
  'use strict';
  var SIM = window.ROCKFALL, SOUND = window.ROCKFALL_SOUND, PAD = window.CONVOY_PAD, $ = function (id) { return document.getElementById(id); };
  var root = $('game'), canvas = $('view'), mini = $('mini'), touch = window.matchMedia('(hover: none) and (pointer: coarse)'), still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var D = window.ROCKFALL_DRAW.create(canvas, { keep: true }), END = null, room = null;
  var COLORS = ['#A9672F', '#3C5361', '#E0A23A', '#A3352A'], NAMES = ['Rust', 'Slate', 'Ochre', 'Red'];
  // state: 'menu', 'lobby', 'preview' for the flyover, 'playing', 'paused', 'handover' between turns, or 'over'
  // many: how many are taking turns here. turn: whose it is. results: what each scored. net: playing online, or null
  var s = null, state = 'menu', map = 'imogene', many = 1, turn = 0, results = [], net = null;
  var keys = {}, held = { left: false, right: false, fast: false, slow: false }, pressed = { go: false, boom: false };
  var slot = 0, last = 0, owed = 0, floats = [], view = null, moment = null, overAt = 0, tipFor = 0, told = {}, fps = 60, sharp = 2, endIn = 0;
  // fly: the flyover, rt seconds into the run it's showing. marks: the numbered places to be
  var fly = null, marks = [], seen = null;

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
    root.classList.toggle('menu', !!o.menu); $('hud').hidden = !!o.menu; $('pause').hidden = state !== 'playing'; $('touch').hidden = !(touch.matches && state === 'playing'); $('tip').hidden = true; $('pace').hidden = true; if (state !== 'paused') unmark(); root.classList.remove('flying');
  }
  function chosen() { [].forEach.call($('maps').children, function (b) { b.setAttribute('aria-checked', b.dataset.map === map); b.querySelector('small').textContent = best(b.dataset.map) ? 'Best ' + money(best(b.dataset.map)) : 'Not yet rolled'; }); [].forEach.call($('players').querySelectorAll('button'), function (b) { b.setAttribute('aria-checked', +b.textContent === many); }); }
  function pick(id) {
    map = id; save('map', id); chosen();
    if (state === 'menu' || state === 'lobby') { show(id); if (state === 'menu') text($('note'), intro()); }
  }
  function intro() { return SIM.MAPS[map].about + ' Side by sides keep tearing up the mountain. Watch the flyover, then time your run to catch every group.'; }
  // The mountain behind the menu, with the traffic going about
  function show(id) { if (!D) return; D.map(id); s = SIM.create(id); D.reset(); view = null; }
  function menu() {
    if (s && !s.over && state !== 'menu' && state !== 'lobby') stats('end', 'left');
    state = 'menu'; net = null; turn = 0; results = []; if (END) END.drop(); show(map); chosen();
    panel('Rockfall', intro(), { menu: true, maps: true, players: true, again: 'Roll', together: true, games: true });
    if (!D) { text($('note'), 'This game needs WebGL, which this browser doesn’t have or has turned off.'); $('again').hidden = $('together').hidden = true; }
  }
  // Who's online, what the lobby says
  function lobby(v) {
    state = 'lobby'; if (!s || s.map !== map || s.phase !== 'aim') show(map); chosen();
    panel(v.title, v.note, { menu: true, maps: v.part === 'lobby' && room.hosting, again: v.start ? 'Start' : '', leave: v.back });
    $('room').hidden = false;
  }

  function begin(id) {
    state = 'playing'; map = id; show(id); owed = 0; last = 0; moment = null; seen = null; endIn = 0; told = {}; floats = []; $('floats').textContent = ''; pressed.go = pressed.boom = false;
    $('room').hidden = true; panel('', '', {}); $('panel').hidden = true; $('pause').hidden = false; $('touch').hidden = !touch.matches;
    var players = net ? net.people : many;
    stats('start', { level: mapNo(id), map: id, players: players });
    if (net) stats('event', 'played-online', { players: players });
    if (END) { if (many > 1 && !net) END.start(); else { var sim = s; END.start({ board: 'rockfall-' + id, read: function () { return sim.score; } }); } }
    text($('who'), !net && many > 1 ? NAMES[turn] + '’s turn' : '');
    canvas.focus({ preventScroll: true }); hud(); drawMini(); preview();
  }

  // ---------- The flyover: where to be and when, before anything counts ----------

  function beats() { return SIM.timetable(s.map).beats; }
  function floor(x, z) { return SIM.height(SIM.ground(s.map), x, z); }
  function preview() {
    state = 'preview'; root.classList.add('flying'); $('touch').hidden = true; $('pause').hidden = true;
    var camp = SIM.MAPS[s.map].camp, stops = [], sec = function (t) { return Math.round(t) + ' s'; };
    beats().forEach(function (b, i) {
      var n = i + 1;
      if (b.pile) { mark(i, b.pile.t, b.pile.x, b.pile.y + 10, b.pile.z, n + ' · Rocks at ' + sec(b.pile.t), true); stops.push({ t: b.pile.t, x: b.pile.x, z: b.pile.z }); }
      mark(i, b.t, b.x, floor(b.x, b.z) + 9, b.z, n + (b.by === 'slam' ? ' · Jump them at ' : ' · Buried at ') + sec(b.t));
      stops.push({ t: b.t, x: b.x, z: b.z });
    });
    var last = SIM.due(s.map, camp.z + 10);
    mark(beats().length, last, camp.x, floor(camp.x, camp.z) + 9, camp.z, (beats().length + 1) + ' · Their camp');
    stops.push({ t: last, x: camp.x, z: camp.z });
    stops.sort(function (a, b) { return a.t - b.t; });
    fly = { rt: 0, wait: 1.2, age: 0, stops: stops, end: stops[stops.length - 1].t };
    say(touch.matches ? 'Watch where they’ll be. Tap to skip' : 'Watch where they’ll be. Space skips', 99);
  }
  function mark(i, t, x, y, z, words, pile) { var e = document.createElement('span'); e.className = pile ? 'mark pile' : 'mark'; e.textContent = words; e.hidden = true; $('floats').appendChild(e); marks.push({ e: e, i: i, t: t, x: x, y: y, z: z }); }
  function unmark() { marks.forEach(function (m) { m.e.remove(); }); marks = []; fly = null; }
  // Over whatever happens next
  function over() { var stop = fly.stops.filter(function (q) { return q.t > fly.rt - 0.5; })[0] || fly.stops[fly.stops.length - 1]; return { x: stop.x, y: floor(stop.x, stop.z), z: stop.z }; }
  function flying(dt) {
    fly.age += dt;
    if (fly.wait > 0) fly.wait -= dt;
    else {
      // Quick between the crossings, and real speed as each one gets where it's going
      var near = fly.stops.some(function (q) { return Math.abs(fly.rt - q.t) < 0.25; });
      fly.rt += dt * (near ? 0.8 : 5);
    }
    if (fly.rt > fly.end + 2) return ready();
    SIM.place(s, fly.rt);
  }
  function ready() {
    if (state !== 'preview') return;
    state = 'playing'; fly = null; root.classList.remove('flying'); SIM.place(s, 0); owed = 0; $('pause').hidden = false; $('touch').hidden = !touch.matches;
    say(touch.matches ? 'Lean to pick your line, then Let go' : 'Lean to pick your line, then press Space', 8);
  }
  // Out of momentum, with rock still on the move: go and watch it land, soonest first
  function watching() {
    if (!s || state !== 'playing' && state !== 'paused' || !s.ball.resting) return null;
    var live = s.slides.filter(function (q) { return q.state === 'go'; }).sort(function (a, b) { return a.t0 + a.travel - b.t0 - b.travel; });
    var slide = live.filter(function (q) { return s.rt < q.t0 + q.travel + 1.6; })[0] || live[0];
    if (slide) seen = { slide: slide, until: s.rt + 0.8 }; else if (!seen || s.rt > seen.until) return seen = null;
    var q = seen.slide, x = 0, z = 0; q.rocks.forEach(function (r) { x += r.x / q.rocks.length; z += r.z / q.rocks.length; });
    x = (x + q.to[0]) / 2; z = (z + q.to[1]) / 2;
    return { x: x, y: floor(x, z), z: z, near: true };
  }
  // The next group still to catch, and whether you're early or late for it
  function next() {
    var list = beats();
    for (var i = 0; i < list.length; i++) {
      var pile = list[i].pile, z = pile ? pile.z : list[i].z;
      if (!s.groups[i].hit && z < s.ball.z - 4 && (!pile || s.slides.some(function (q) { return q.group === i && q.state === 'set'; }))) return i;
    }
    return -1;
  }
  function pace() {
    var el = $('pace'), i = state === 'playing' && s.phase === 'roll' && s.rt > 1 && !s.ball.resting ? next() : -1;
    el.hidden = i < 0; if (i < 0) return;
    var late = s.rt - SIM.due(s.map, s.ball.z), by = Math.abs(late).toFixed(1) + ' s';
    el.className = 'plate' + (late > 0.6 ? ' late' : late < -0.6 ? ' early' : '');
    text(el, (i + 1) + ' · ' + (late > 0.6 ? by + ' behind. Push!' : late < -0.6 ? by + ' early. Brake!' : 'On time'));
  }
  function start() {
    SOUND.wake(); fullScreen();
    if (state === 'lobby') { if (room.on === 'lobby' && room.hosting && room.ready()) room.count(startCrew); return; }
    if (state === 'over' && net) { net = null; if (room.hosting) room.lobby(); else room.again(); return; }
    if (state === 'handover') { begin(map); return; }
    if (state === 'paused') { resume(); return; }
    if (state === 'preview') { ready(); return; }
    turn = 0; results = []; begin(map);
  }
  function fullScreen() { var el = document.documentElement; if (touch.matches && el.requestFullscreen && !document.fullscreenElement) el.requestFullscreen().catch(function () {}); }
  function pause() {
    if (state !== 'playing') return; state = 'paused'; SOUND.quiet(); release();
    panel('Paused', net ? 'The others carry on without you.' : '', { again: 'Keep rolling', restart: !net, leave: net ? 'Leave game' : 'Menu', volume: true });
  }
  function resume() { if (state !== 'paused') return; state = 'playing'; last = 0; $('panel').hidden = true; $('pause').hidden = false; $('touch').hidden = !touch.matches; canvas.focus({ preventScroll: true }); }

  // A run is over: the score is in, and whoever's next gets the mountain
  function finish() {
    var mine = { score: s.score, wrecked: s.wrecked, total: s.total, combo: s.best }, hits = s.hits, was = best(map), record = mine.score > was && (many === 1 || !!net);
    if (record) save('best-' + map, mine.score);
    stats('end', 'won', { wrecked: Math.min(10, Math.floor(mine.wrecked / s.total * 10)) * 10 }); SOUND.done(); SOUND.quiet(); release(); overAt = performance.now();
    var note = 'You caught ' + hits + ' of ' + s.crossings + ' groups and wrecked ' + mine.wrecked + ' of ' + mine.total + ' side by sides.' + (s.found ? ' You found their hidden camp.' : '');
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
      panel(money(mine.score) + (record ? '!' : ''), note + (record ? ' A new best.' : ''), { again: 'Roll again', leave: 'Menu', maps: true, games: true, share: !!END }); chosen();
      if (END) END.show({ score: mine.score, wrecked: mine.wrecked, total: mine.total, map: map, record: record });
    }
  }
  function list(rows) {
    $('results').textContent = '';
    rows.forEach(function (r) { var li = document.createElement('li'), dot = document.createElement('i'); dot.style.background = COLORS[r.n]; li.appendChild(dot); li.appendChild(document.createTextNode(r.name + ' ' + money(r.score) + (r.done ? '' : ' and rolling'))); $('results').appendChild(li); });
  }

  // ---------- Online: everyone rolls their own boulder down the same mountain at once ----------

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
  // What another device says about its boulder, checked before it's believed
  function read(m) { var p = { x: num(m.x, -500, 500), y: num(m.y, -100, 2000), z: num(m.z, -500, 500), score: num(m.score, 0, 2e7), done: !!m.done }; return p.x === null || p.y === null || p.z === null || p.score === null ? null : p; }
  function mineNow() { return { x: Math.round(s.ball.x * 10) / 10, y: Math.round(s.ball.y * 10) / 10, z: Math.round(s.ball.z * 10) / 10, score: s.score, done: s.over }; }
  function wire(dt) {
    if (!net || (net.send -= dt) > 0) return; net.send = 0.1;
    if (room.hosting) {
      if (s && (state === 'preview' || state === 'playing' || state === 'paused' || state === 'over')) net.all[0] = mineNow();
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
  function hurry() {
    var v = (keys.ArrowUp || keys.KeyW || held.fast ? 1 : 0) - (keys.ArrowDown || keys.KeyS || held.slow ? 1 : 0);
    if (!v && PAD && PAD.stick && Math.abs(PAD.stick.y) > 0.3) v = -PAD.stick.y;
    return v;
  }
  function release() { keys = {}; ['left', 'right', 'fast', 'slow'].forEach(function (k) { held[k] = false; $('t-' + k).classList.remove('on'); }); }
  function act() {
    if (state === 'preview') { if (fly.age > 0.4) ready(); return; }
    if (state !== 'playing' || !s) return;
    if (s.phase === 'aim') pressed.go = true; else if (SIM.can(s)) pressed.boom = true; else if (!s.ball.resting) SOUND.no();
  }
  function slamTip() { return touch.matches ? 'Tap Slam when the red ring is on them' : 'Press Space when the red ring is on them'; }
  function say(words, time) { var t = $('tip'); t.textContent = words; t.hidden = false; tipFor = time; }
  function once(key, words) { if (!told[key]) { told[key] = 1; say(words, 4.5); } }
  function float(x, y, z, words, big) { if (floats.length > 2) { floats.shift().e.remove(); } var e = document.createElement('span'); e.textContent = words; if (big) e.className = 'big'; // each on its own line, so two at once can both be read
    slot = (slot + 1) % 3; e.style.marginTop = -slot * 28 + 'px'; $('floats').appendChild(e); floats.push({ e: e, x: x, y: y + 4, z: z, age: 0 }); }

  function step() {
    var input = { steer: steer(), speed: hurry(), go: pressed.go, boom: pressed.boom }; pressed.go = pressed.boom = false;
    SIM.step(s, input);
    s.events.forEach(function (e) {
      D.event(s, e);
      if (e.type === 'wreck') { SOUND.wreck(); float(e.x, e.y, e.z, '+' + money(e.worth) + (e.combo > 2 ? ' ×' + SIM.multiplier(e.combo).toFixed(1).replace('.0', '') : ''), e.combo > 4 || e.by === 'slam'); if (e.by === 'slam') once('direct', 'Landing on them counts triple'); if (e.by === 'pileup') once('pileup', 'Pile-up! They’re driving into the wrecks'); if (!moment || e.combo >= moment.combo) moment = { combo: e.combo, shot: true }; }
      else if (e.type === 'jump') { SOUND.go(); say(slamTip(), 1.6); }
      else if (e.type === 'dive') SOUND.go();
      else if (e.type === 'slide') { SOUND.thud(30); float(e.x, e.y + 4, e.z, 'Rock slide!', true); }
      else if (e.type === 'slam') { if (e.small) SOUND.thud(22); else { SOUND.boom(); moment = { combo: 99, shot: true }; } }
      else if (e.type === 'blast') { SOUND.thud(20); if (e.big) { SOUND.boom(); float(e.x, e.y, e.z, '+' + money(SIM.TANK.worth), true); once('tank', 'Fuel drums! They go up if anything touches them'); } }
      else if (e.type === 'loose') once('loose', 'You knocked a boulder loose');
      else if (e.type === 'clack') SOUND.clack(e.hard);
      else if (e.type === 'thud') SOUND.thud(e.hard);
      else if (e.type === 'go') { SOUND.go(); say(touch.matches ? 'Roll into the flagged rocks. Push and Brake to set them off on time' : 'Roll into the flagged rocks. W pushes, S brakes', 5); }
      else if (e.type === 'hit') float(e.x, e.y + 4, e.z, e.n + ' of ' + s.crossings + ' groups', true);
      else if (e.type === 'sweep') { SOUND.full(); say('Every group! Clean sweep, +' + money(SIM.LINE.sweep), 4); }
      else if (e.type === 'secret') say('You found their hidden camp!', 3);
      else if (e.type === 'grab') { SOUND.thud(18); float(e.x, e.y, e.z, '+1 boulder', true); }
      else if (e.type === 'drop') { SOUND.go(); say(e.why === 'lip' ? slamTip() : 'Over the edge!', 2); }
      else if (e.type === 'fine') { SOUND.fine(); float(e.x, e.y, e.z, 'They were on the trail!', true); say('That truck was staying on the trail. No clean sweep now.', 4); }
    });
  }

  // ---------- The dials and the little map ----------

  function hud() {
    if (!s) return;
    text($('score'), money(s.score)); text($('count'), s.ball.ledge && s.phase !== 'over' ? s.train.length + ' boulder' + (s.train.length === 1 ? '' : 's') + ' with you' : s.wrecked + ' of ' + s.total + ' wrecked');
    var may = SIM.can(s), aim = s.phase === 'aim', go = $('t-go');
    text(go.lastElementChild, aim ? 'Let go' : 'Slam!'); go.classList.toggle('full', may); go.classList.toggle('off', !aim && !may);
    var others = $('others'); others.hidden = !net || state !== 'playing';
    if (net && !others.hidden) { var rows = everyone().filter(function (r) { return r.n !== net.me; }); while (others.children.length > rows.length) others.lastChild.remove(); rows.forEach(function (r, i) { var li = others.children[i]; if (!li) { li = others.appendChild(document.createElement('li')); li.appendChild(document.createElement('i')); li.appendChild(document.createTextNode('')); } li.firstChild.style.background = COLORS[r.n]; text(li.lastChild, r.name + ' ' + money(r.score)); }); }
  }
  // The mountain from above, downhill at the top, following the boulder down
  var SPAN = { x: 130, z: 450 }, backing = {};
  function chart(id) {
    if (backing[id]) return backing[id];
    var c = document.createElement('canvas'), x = c.getContext('2d'), g = SIM.ground(id), W = 140, H = Math.round(W * SPAN.z / SPAN.x), look = window.ROCKFALL_DRAW.LOOKS[SIM.MAPS[id].look], i, j; c.width = W; c.height = H;
    function to(px, pz) { return [(px + SPAN.x) / (2 * SPAN.x) * W, (pz + SPAN.z) / (2 * SPAN.z) * H]; }
    for (i = 0; i < W; i += 2) for (j = 0; j < H; j += 2) { var wx = (i / W) * 2 * SPAN.x - SPAN.x, wz = (j / H) * 2 * SPAN.z - SPAN.z, shade = (SIM.height(g, wx + 6, wz) - SIM.height(g, wx - 6, wz)) / 14; x.fillStyle = look.a; x.fillRect(i, j, 2, 2); x.fillStyle = shade > 0 ? 'rgba(34,51,63,' + Math.min(0.5, shade) + ')' : 'rgba(251,246,234,' + Math.min(0.5, -shade) + ')'; x.fillRect(i, j, 2, 2); }
    function line(pts, color, wide) { x.strokeStyle = color; x.lineWidth = wide; x.beginPath(); pts.forEach(function (p, n) { var q = to(p[0], p[1]); x[n ? 'lineTo' : 'moveTo'](q[0], q[1]); }); x.stroke(); }
    SIM.routes(id).forEach(function (r) { line(r.pts, look.scar, 1); }); line(g.trail.pts, look.road, 3);
    var chute = []; for (var z = SIM.LEDGE.top; z >= SIM.LEDGE.end; z -= 5) chute.push([SIM.chute(id, z), z]); line(chute, look.road, 5);
    SIM.MAPS[id].jumps.forEach(function (p) { line([[p.x - (p.w || 16) / 2, p.z], [p.x + (p.w || 16) / 2, p.z]], '#A3352A', 3); });
    return (backing[id] = c);
  }
  function drawMini() {
    if (!s || $('hud').hidden) return;
    var x = mini.getContext('2d'), base = chart(s.map), W = base.width * 2; if (mini.width !== W) { mini.width = W; mini.height = W; }
    var at = watching(), mid = Math.max(-290, Math.min(280, at ? at.z : s.ball.z - 60));
    function px(v) { return Math.max(4, Math.min(W - 4, (v + SPAN.x) / (2 * SPAN.x) * W)); } function pz(v) { return (v - mid + SPAN.x) / (2 * SPAN.x) * W; }
    x.fillStyle = '#C6CFC0'; x.fillRect(0, 0, W, W); x.drawImage(base, 0, pz(-SPAN.z), W, pz(SPAN.z) - pz(-SPAN.z));
    function dot(v, r, color, edge) { x.beginPath(); x.arc(px(v.x), pz(v.z), r, 0, 7); x.fillStyle = color; x.fill(); if (edge) { x.lineWidth = 2; x.strokeStyle = edge; x.stroke(); } }
    s.cars.forEach(function (c) { if (c.state === 'drive') dot(c, 4, '#E0A23A', '#22333F'); else if (c.state === 'rest' || c.state === 'fly') dot(c, 3.5, '#22333F'); });
    s.props.forEach(function (p) { if (p.state !== 'gone') dot(p, p.type === 'rock' ? 5 : 4, p.type === 'rock' ? '#7D868A' : '#A3352A', '#22333F'); });
    s.crew.forEach(function (c) { dot(c, 3.5, window.ROCKFALL_DRAW.CREW[c.name]); });
    if (net) Object.keys(net.all).forEach(function (n) { if (+n !== net.me && net.all[n].y > -900) dot(net.all[n], 7, COLORS[n], '#FBF6EA'); });
    function ring(v, r) { x.beginPath(); x.arc(px(v.x), pz(v.z), r / (2 * SPAN.x) * W, 0, 7); x.strokeStyle = '#A3352A'; x.lineWidth = 3; x.stroke(); }
    beats().forEach(function (b, i) { if (s.groups[i].hit) return; dot(b, 11, '#A3352A', '#FBF6EA'); x.fillStyle = '#FBF6EA'; x.font = '800 16px Rokkitt, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(i + 1, px(b.x), pz(b.z) + 1); });
    s.slides.forEach(function (q) { if (q.state !== 'set') { q.rocks.forEach(function (r) { dot(r, 2.5, '#7D868A'); }); return; } var cx = px(q.x), cz = pz(q.z); x.beginPath(); x.moveTo(cx, cz - 9); x.lineTo(cx + 8, cz + 6); x.lineTo(cx - 8, cz + 6); x.closePath(); x.fillStyle = '#7D868A'; x.fill(); x.lineWidth = 2; x.strokeStyle = '#22333F'; x.stroke(); });
    if (s.leap && !s.leap.slam) ring(SIM.slamSpot(s), SIM.DROP.reach);
    dot(s.ball, 9, '#22333F', '#FBF6EA');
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
    if (state === 'preview') flying(dt);
    else if (state === 'playing') {
      // Slow while it's flying free after a bang, quick while nothing's happening but the stragglers leaving
      scale = s.leap ? 0.7 : 1;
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
    var eye = watching(); root.classList.toggle('watching', !!eye);
    if (eye && state === 'playing') { if (!told.watch) { told.watch = 1; say('Out of puff. Watch your slides land', 4); } }
    view = D.draw(s, { watch: state === 'menu' || state === 'lobby', w: w, h: h, ratio: Math.min(sharp, window.devicePixelRatio || 1), dt: moving ? dt : 0.0001, ghosts: ghosts, fly: fly ? over() : eye });
    // All the numbers in the flyover, then just the one you're after
    var camp = beats().length, after = state === 'playing' && !s.over && !eye ? next() : -1; if (after < 0 && state === 'playing' && !eye && !s.groups[camp].hit) after = camp;
    marks.forEach(function (m) { var p = view.spot(m.x, m.y, m.z), on = (state === 'preview' ? m.t > fly.rt - 1.5 && m.t < fly.rt + 6 : m.i === after) && p && p[0] > 0 && p[0] < w && p[1] > 0 && p[1] < h; m.e.hidden = !on; if (on) m.e.style.transform = 'translate(' + p[0] + 'px,' + p[1] + 'px) translate(-50%,-100%)'; });
    pace();
    // The picture to share is the busiest moment, taken just after it happens, while the canvas still has it
    if (moment && moment.shot && state === 'playing') { moment.wait = (moment.wait || 0) + dt; if (moment.wait > 0.25) { moment.shot = false; moment.picture = snap(); } }
    floats = floats.filter(function (f) {
      if (moving) f.age += dt; var p = view.spot(f.x, f.y + f.age * 5, f.z);
      if (f.age > 1.6 || state !== 'playing' && state !== 'paused') { f.e.remove(); return false; }
      f.e.hidden = !p; if (p) f.e.style.transform = 'translate(' + p[0] + 'px,' + p[1] + 'px) translate(-50%,-50%)'; return true;
    });
    if (state === 'playing' && tipFor > 0 && (tipFor -= dt) <= 0) $('tip').hidden = true;
    var rolling = state === 'playing' && s.phase === 'roll' && !s.ball.resting;
    if (state === 'playing') SOUND.frame(rolling && !s.ball.air ? Math.hypot(s.ball.vx, s.ball.vz) : 0, rolling && s.ball.air);
    if (!$('hud').hidden) { hud(); if ((miniIn -= dt) <= 0) { miniIn = 0.1; drawMini(); } }
  }
  var shotBox = null;
  function snap() { var c = shotBox || (shotBox = document.createElement('canvas')), k = Math.min(1, 1200 / canvas.width); c.width = Math.round(canvas.width * k); c.height = Math.round(canvas.height * k); c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height); return c; }

  // ---------- Input ----------

  function quick() { return performance.now() - overAt < 900; } // So a frantic last press doesn't skip the score
  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.tagName === 'INPUT') return;
    var k = e.code;
    if (/^(Arrow(Left|Right|Up|Down)|Key[WASD])$/.test(k)) { keys[k] = true; if (state === 'playing') e.preventDefault(); return; }
    if (k === 'KeyM') { if (!e.repeat) mute(); return; }
    if (k === 'KeyP' || k === 'Escape') { if (!e.repeat) { if (state === 'playing') pause(); else if (state === 'paused') resume(); } return; }
    if (k === 'Space' || k === 'Enter') {
      if (state === 'playing' || state === 'preview') { e.preventDefault(); SOUND.wake(); if (!e.repeat) act(); }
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
  hold('t-left', 'left'); hold('t-right', 'right'); hold('t-fast', 'fast'); hold('t-slow', 'slow');
  canvas.addEventListener('pointerdown', function (e) { if (state === 'preview') { e.preventDefault(); act(); } });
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
    lines: function (run) { var k = Math.min(8, Math.ceil(run.wrecked / 10)); return [run.wrecked + ' of ' + run.total + ' side by sides off ' + SIM.MAPS[run.map].name, Array(k + 1).join('💥') + Array(9 - k).join('⬜')]; },
    scene: function () { return moment && moment.picture || snap(); }
  });
  map = SIM.MAPS.hasOwnProperty(load('map')) ? load('map') : 'imogene';
  if (window.CONVOY_ROOM) room = window.CONVOY_ROOM({
    game: 'rockfall', name: 'Rockfall', version: 1, most: 4, box: $('room'), go: $('again'), colors: COLORS, place: 'boulder',
    show: function (v) { if (v.part === 'lobby' || v.part === 'choose' || v.title) { if (state === 'preview' || state === 'playing' || state === 'paused') stats('end', 'left'); if (!room.hosting || v.part === 'lobby') net = null; lobby(v); } },
    message: hear, took: function (n) { if (net && net.all[n]) { net.all[n].done = false; net.heard[n] = 0; } }, left: gone, away: function () {},
    hostAway: function () { say('The host’s page is in the background', 4); },
    lost: function () { net = null; },
    background: function (dt) { wire(dt); }
  });
  if (window.CONVOY_MUSIC) CONVOY_MUSIC.start({ game: 'rockfall', muted: SOUND.muted, mute: mute, pause: pause, level: function () { return state === 'playing' ? 1 : state === 'preview' || state === 'over' || state === 'handover' ? 0.5 : 0; } });
  if (PAD) PAD.start({
    choices: function () { return state === 'playing' || state === 'preview' ? null : [].filter.call($('panel').querySelectorAll('button, a, input'), function (e) { return e.offsetParent; }); },
    first: function () { return $('again'); },
    press: function (button) { SOUND.wake(); if (state === 'playing' || state === 'preview') { if (button === 0 || button === 7) act(); if (button === 9) pause(); return true; } if (button === 9 && state === 'paused') { resume(); return true; } return false; }
  });
  window.addEventListener('pointerdown', function () { SOUND.wake(); }, { once: true });
  window.ROCKFALL_GAME = { get state() { return state; }, get sim() { return s; }, get net() { return net; }, get results() { return results; }, act: act, step: function (n) { ready(); while (n-- && s && !s.over) step(); if (state === 'playing' && s.over) finish(); } };

  menu(); requestAnimationFrame(frame); if (room) room.enter();
})();
