// Bad Road. Each round everyone picks a piece, places it on the trail, then drives the trail.
// The rules are in rules.js, the pieces in pieces.js, the driving in sim.js and the computer's drivers in bots.js.
(function () {
  'use strict';
  var SIM = window.BAD_ROAD_SIM, PIECES = window.BAD_ROAD_PIECES, RULES = window.BAD_ROAD_RULES, BOTS = window.BAD_ROAD_BOTS;
  var DRAW = window.BAD_ROAD_DRAW, SOUND = window.BAD_ROAD_SOUND, SHARE = window.BAD_ROAD_SHARE, C = SIM.CELL, NAMES = DRAW.NAMES, COLORS = DRAW.COLORS;
  var $ = function (id) { return document.getElementById(id); };
  var canvas = $('view'), ctx = canvas.getContext('2d');
  var touch = window.matchMedia('(hover: none) and (pointer: coarse)');
  var SETUP_KEY = 'bad-road-drivers', SKILL_KEY = 'bad-road-skill';

  var trail = window.BAD_ROAD_TRAILS[0];
  var state = 'menu', paused = false, vw = 0, vh = 0, ratio = 1, last = 0, clock = 0; // clock runs all the time, for scenery
  var cam = null, shotAll = false;
  var setup = load(SETUP_KEY, ['person', 'computer', 'computer', 'off']), skill = load(SKILL_KEY, 'normal');
  var g = null; // the game
  var puffs = [], pops = [], falls = [];

  function load(key, or) { try { var v = JSON.parse(localStorage.getItem(key)); return v || or; } catch (e) { return or; } }
  function save(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) {} }
  if (!Array.isArray(setup) || setup.length !== 4) setup = ['person', 'computer', 'computer', 'off'];
  if (['easy', 'normal', 'hard'].indexOf(skill) < 0) skill = 'normal';
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function show(id, on) { $(id).hidden = !on; }
  function buzz(ms) { if (touch.matches && navigator.vibrate) navigator.vibrate(ms); }

  // ---------- Controls ----------

  // Each keyboard set drives one truck. A person on their own can use the first two.
  var SETS = [
    { left: ['KeyA'], right: ['KeyD'], up: ['KeyW'], down: ['KeyS'], jump: ['Space', 'KeyW'], ok: ['Space', 'KeyE'], turn: ['KeyQ', 'KeyR'], says: ['A D', 'Space', 'W A S D', 'Q'] },
    { left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'], jump: ['Enter', 'ArrowUp', 'NumpadEnter'], ok: ['Enter', 'NumpadEnter'], turn: ['ShiftRight', 'Slash'], says: ['← →', 'Enter', 'Arrows', '/'] },
    { left: ['KeyJ'], right: ['KeyL'], up: ['KeyI'], down: ['KeyK'], jump: ['KeyO', 'KeyI'], ok: ['KeyO'], turn: ['KeyU'], says: ['J L', 'O', 'I J K L', 'U'] }
  ];
  var down = {}, hands = [], pads = []; // hands[driver] = { sets, pad, held }

  function gamepads() { try { return [].filter.call(navigator.getGamepads(), function (p) { return p && p.connected; }); } catch (e) { return []; } }
  // Who holds what. Gamepads go to the last people first, so the first person keeps the keyboard.
  function deal(list) {
    var people = [], p = gamepads(), out = [];
    list.forEach(function (s, i) { if (s === 'person') people.push(i); });
    var boards = Math.max(1, people.length - p.length);
    people.forEach(function (who, n) {
      var h = { who: who, sets: n < boards ? (people.length === 1 || boards === 1 ? [0, 1] : [n]) : [], pad: -1, held: {}, was: {} };
      if (people.length <= p.length) h.pad = p[n].index; else if (n >= boards) h.pad = p[n - boards].index;
      h.none = !touch.matches && h.pad < 0 && (!h.sets.length || h.sets[0] > 2);
      out[who] = h;
    });
    return out;
  }
  function says(h) {
    if (touch.matches) return 'Touch';
    if (h.none) return 'Needs a gamepad';
    if (!h.sets.length) return 'Gamepad';
    return ['W A S D', 'Arrows', 'I J K L'][h.sets[0]];
  }
  function person(who) { return !!hands[who]; }

  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) { if (e.code === 'KeyP' && paused) resume(); else pause(); } return; }
    if (e.code === 'KeyM' && !e.repeat) { toggleSound(); return; }
    if (paused || ['pick', 'place', 'ready', 'drive'].indexOf(state) < 0) return;
    var used = false;
    hands.forEach(function (h) {
      h.sets.forEach(function (n) {
        Object.keys(SETS[n]).forEach(function (a) {
          if (a === 'says' || SETS[n][a].indexOf(e.code) < 0) return;
          used = true;
          if (e.repeat) return;
          down[e.code] = true;
          if (a !== 'jump') press(h.who, a);
        });
      });
    });
    if (used) { e.preventDefault(); SOUND.wake(); }
  });
  window.addEventListener('keyup', function (e) {
    down[e.code] = false;
    if (e.code === 'Space' && ['pick', 'place', 'ready', 'drive'].indexOf(state) >= 0 && !paused) e.preventDefault();
  });
  function held(h, action) {
    return !!h.held[action] || h.sets.some(function (n) { return SETS[n][action].some(function (k) { return down[k]; }); });
  }
  function readPads() {
    var list = gamepads();
    hands.forEach(function (h) {
      var p = list.filter(function (q) { return q.index === h.pad; })[0];
      if (!p) return;
      function b(n) { return p.buttons[n] && p.buttons[n].pressed; }
      var x = p.axes[0] || 0, y = p.axes[1] || 0;
      var now = { left: x < -0.4 || b(14), right: x > 0.4 || b(15), up: y < -0.5 || b(12), down: y > 0.5 || b(13), jump: b(0), ok: b(0), turn: b(1) || b(2) || b(3), start: b(9) };
      Object.keys(now).forEach(function (a) {
        if (now[a] && !h.was[a]) {
          if (a === 'start') { if (paused) resume(); else pause(); }
          else if (paused || ['pick', 'place', 'ready', 'drive'].indexOf(state) < 0) { if (a === 'ok') { var m = document.querySelector('.panel:not([hidden]) .actions:not([hidden]):last-of-type .main') || document.querySelector('.panel:not([hidden]) .main'); if (m) m.click(); } }
          else if (a !== 'jump') press(h.who, a);
        }
        if (a !== 'start') h.held[a] = now[a];
      });
      h.was = now;
    });
  }
  function letGo() { down = {}; hands.forEach(function (h) { h.held = {}; }); $('steer').className = ''; $('jump').classList.remove('down'); }

  // A press, as opposed to a hold.
  function press(who, action) {
    if (state === 'pick' && who === g.queue[0]) {
      if (action === 'ok') take(who, g.at);
      else if (action === 'left' || action === 'up') look(-1);
      else if (action === 'right' || action === 'down') look(1);
    } else if (state === 'place') {
      var h = holding(who);
      if (!h) return;
      if (action === 'ok') put(h);
      else if (action === 'turn') turn(h);
      else { nudge(h, action); h.wait = 0.22; }
    }
  }

  // ---------- The menu ----------

  function menu() {
    state = 'menu'; g = null; hands = []; paused = false; shotAll = true;
    ['pick', 'pass', 'scores', 'paused', 'placing', 'driving', 'banner', 'hud'].forEach(function (id) { show(id, id === 'hud'); });
    show('menu', true); show('round', false); show('pause', false); $('chips').innerHTML = '';
    drivers(); SOUND.quiet();
    if (!touch.matches) $('start').focus();
  }
  function drivers() {
    var box = $('drivers'), dealt = deal(setup), at = [].indexOf.call(box.children, document.activeElement);
    box.innerHTML = '';
    setup.forEach(function (s, i) {
      var b = document.createElement('button'), c = document.createElement('canvas'), n = document.createElement('b'), d = document.createElement('small');
      b.type = 'button'; b.style.setProperty('--of', COLORS[i]); b.className = s === 'off' ? 'off' : '';
      n.textContent = NAMES[i]; d.textContent = s === 'person' ? (touch.matches ? 'You' : says(dealt[i])) : s === 'computer' ? 'Computer' : 'Not playing';
      if (s === 'person' && touch.matches && dealt.filter(Boolean).length > 1) d.textContent = 'Player ' + (dealt.filter(Boolean).indexOf(dealt[i]) + 1);
      b.append(c, n, d); b.setAttribute('aria-label', NAMES[i] + ': ' + d.textContent + '. Press to change.');
      b.addEventListener('click', function () {
        var order = ['person', 'computer', 'off'], next = setup.slice();
        for (var k = order.indexOf(next[i]) + 1; ; k++) {
          next[i] = order[k % 3];
          if (next[i] !== 'person' || !deal(next).some(function (h) { return h && h.none; })) break;
        }
        setup = next; save(SETUP_KEY, setup); drivers();
      });
      box.appendChild(b); DRAW.truckIcon(c, i, 84);
    });
    if (at >= 0) box.children[at].focus();
    var count = setup.filter(function (s) { return s !== 'off'; }).length;
    $('start').disabled = count < 2; $('start').textContent = count < 2 ? 'Add another driver' : 'Start';
    show('skill', setup.indexOf('computer') >= 0);
  }
  ['easy', 'normal', 'hard'].forEach(function (s) {
    var b = document.createElement('button');
    b.type = 'button'; b.textContent = s === 'easy' ? 'Easy' : s === 'normal' ? 'Normal' : 'Hard'; b.setAttribute('aria-pressed', s === skill);
    b.addEventListener('click', function () { skill = s; save(SKILL_KEY, s); [].forEach.call($('skill').querySelectorAll('button'), function (o) { o.setAttribute('aria-pressed', o === b); }); });
    $('skill').appendChild(b);
  });
  window.addEventListener('gamepadconnected', function () { if (state === 'menu') drivers(); });
  window.addEventListener('gamepaddisconnected', function () { if (state === 'menu') drivers(); });

  // ---------- A game ----------

  function begin() {
    SOUND.wake(); setTimeout(SOUND.start, 400);
    hands = deal(setup); letGo();
    if (touch.matches && document.documentElement.requestFullscreen) { var r = document.documentElement.requestFullscreen(); if (r && r.catch) r.catch(function () {}); }
    g = { seats: [], points: [], round: 0, pieces: [], ids: 1, hopeless: false, path: null, history: [], trucks: [], time: 0 };
    setup.forEach(function (s, i) { if (s !== 'off') { g.seats.push(i); } });
    g.points = g.seats.map(function () { return 0; });
    g.world = PIECES.world(trail, []); g.start = RULES.waiting(g.world);
    var plan = new BOTS.Plan(g.world, g.start, {}); plan.run(400); g.path = plan.path || [];
    ['menu', 'scores', 'paused'].forEach(function (id) { show(id, false); }); show('round', true); show('pause', true);
    nextRound();
  }
  function seat(who) { return g.seats.indexOf(who); }

  function nextRound() {
    g.round++; g.trucks = []; g.bumps = {}; puffs = []; pops = []; falls = [];
    show('scores', false);
    g.offers = RULES.offers(g.seats.length, g.round, g.hopeless, Math.random);
    g.queue = RULES.order(g.points).map(function (n) { return g.seats[n]; });
    g.hands = []; g.at = 0; g.wait = 0.9; state = 'pick'; shotAll = true;
    $('round').textContent = 'Round ' + g.round;
    show('banner', false); cards(); chips();
  }

  function chips() {
    var box = $('chips'); box.innerHTML = '';
    g.seats.forEach(function (who, n) {
      var c = document.createElement('div'), s = document.createElement('span'), b = document.createElement('b');
      c.className = 'chip c' + who + ((state === 'pick' && g.queue[0] === who) ? ' now' : ''); c.style.background = COLORS[who];
      s.textContent = NAMES[who]; b.textContent = g.points[n]; c.append(s, b); c.setAttribute('aria-label', NAMES[who] + ', ' + g.points[n] + ' points'); box.appendChild(c);
    });
  }

  // Picking: one at a time, whoever is behind first.
  function cards() {
    var box = $('offers'), who = g.queue[0]; box.innerHTML = '';
    if (who === undefined) return;
    var mine = person(who);
    $('pick-title').textContent = mine ? (g.seats.filter(person).length > 1 ? NAMES[who] + ', pick a piece' : 'Pick a piece') : NAMES[who] + ' is picking';
    if (g.offers[g.at].taken) look(1, true);
    g.offers.forEach(function (o, i) {
      var b = document.createElement('button'), c = document.createElement('canvas');
      b.type = 'button'; b.append(c, PIECES.KINDS[o.kind].name); b.disabled = !!o.taken || !mine; b.tabIndex = -1;
      b.style.setProperty('--of', COLORS[who]);
      if (o.taken) { b.className = 'taken'; b.style.setProperty('--by', COLORS[o.by]); }
      else if (mine && i === g.at && !touch.matches) b.className = 'at';
      b.addEventListener('click', function () { if (state === 'pick' && !paused && g.queue[0] === who && mine) take(who, i); });
      b.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse' && mine && !o.taken && g.at !== i) { g.at = i; mark(); } });
      box.appendChild(b); DRAW.pieceIcon(c, o.kind);
    });
    mark(); show('pick', true);
  }
  function mark() {
    var mine = person(g.queue[0]);
    [].forEach.call($('offers').children, function (b, i) { b.classList.toggle('at', mine && !touch.matches && i === g.at && !g.offers[i].taken); });
    var about = PIECES.KINDS[g.offers[g.at].kind];
    $('pick-about').textContent = mine && !touch.matches ? about.about : '';
  }
  function look(way, quiet) {
    for (var n = 0; n < g.offers.length; n++) { g.at = (g.at + way + g.offers.length) % g.offers.length; if (!g.offers[g.at].taken) break; }
    if (!quiet) mark();
  }
  function take(who, i) {
    var o = g.offers[i];
    if (!o || o.taken) return;
    o.taken = true; o.by = who; g.queue.shift(); SOUND.pick(); g.wait = 0.75;
    g.hands.push({ who: who, kind: o.kind, x: 0, y: 0, turn: 0, done: false, wait: 0 });
    chips();
    if (g.queue.length) cards(); else { cards(); show('pick', false); build(); }
  }

  // Placing: everyone at once on a computer, one after another on a phone.
  function build() {
    state = 'place'; shotAll = !touch.matches;
    g.hands.forEach(function (h, i) {
      var s = PIECES.size(h.kind, 0);
      h.x = clamp(18 + i * 4 - s.w / 2, PIECES.START, PIECES.FINISH - s.w); h.y = 11; refit(h);
      if (!person(h.who)) h.placer = 1;
    });
    chips(); guide();
  }
  function holding(who) { return active().filter(function (h) { return h.who === who; })[0]; }
  function active() {
    var list = g.hands.filter(function (h) { return !h.done && person(h.who); });
    return touch.matches ? list.slice(0, 1) : list;
  }
  function guide() {
    var list = active(), h = list[0];
    show('placing', touch.matches && !!h && state === 'place');
    if (!h) { var b = g.hands.filter(function (p) { return !p.done; })[0]; if (b) say(NAMES[b.who] + ' is building'); return; }
    var name = PIECES.KINDS[h.kind].name, many = g.seats.filter(person).length > 1;
    show('turn', PIECES.KINDS[h.kind].turns > 1);
    if (touch.matches) say((many ? NAMES[h.who] + ': place' : 'Place') + ' your piece', name + '. Drag to move it');
    else if (list.length > 1) say('Place your pieces', keysFor(list));
    else say('Place your piece', PIECES.KINDS[h.kind].about + '<br>' + keysFor(list));
  }
  function keysFor(list) {
    return list.map(function (h) {
      var d = hands[h.who], k = d.sets.length ? SETS[d.sets[0]].says : ['Stick', 'A', 'Stick', 'B'], turns = PIECES.KINDS[h.kind].turns > 1;
      var mouse = d.who === g.seats.filter(person)[0] ? ' or mouse' : '';
      return (list.length > 1 ? NAMES[h.who] + ': ' : '') + '<kbd>' + k[2] + '</kbd>' + mouse + ' move, <kbd>' + k[1] + '</kbd> place' + (turns ? ', <kbd>' + k[3] + '</kbd> turn' : '');
    }).join('<br>');
  }
  function say(head, more) { $('banner').innerHTML = '<strong>' + head + '</strong>' + (more ? '<span>' + more + '</span>' : ''); show('banner', true); }

  function refit(h) {
    var f = PIECES.fit(trail, g.pieces, h.kind, h.x, h.y, h.turn), key = [f.x, f.y, f.turn, g.pieces.length].join();
    if (key !== h.key) { h.key = key; h.preview = f.ok && h.kind !== 'blast' ? PIECES.world(trail, g.pieces.concat(Object.assign({ id: g.ids }, f))) : null; }
    h.fit = f;
  }
  function nudge(h, way) {
    var s = PIECES.size(h.kind, h.turn);
    // Ground pieces sit wherever they landed, so moving up or down starts from there.
    if (h.fit.ok && PIECES.KINDS[h.kind].ground && (way === 'up' || way === 'down')) h.y = way === 'up' ? h.fit.y - 1 : h.fit.y;
    h.x = clamp(Math.round(h.x) + (way === 'left' ? -1 : way === 'right' ? 1 : 0), 1, 47 - s.w);
    h.y = clamp(Math.round(h.y) + (way === 'up' ? -1 : way === 'down' ? 1 : 0), 2, 25 - s.h);
    refit(h);
  }
  function turn(h) {
    if (PIECES.KINDS[h.kind].turns < 2) return;
    var a = PIECES.size(h.kind, h.turn); h.turn = h.turn ? 0 : 1;
    var b = PIECES.size(h.kind, h.turn); h.x += (a.w - b.w) / 2; h.y += (a.h - b.h) / 2; refit(h); SOUND.pick();
  }
  function put(h) {
    refit(h);
    if (!h.fit.ok) { SOUND.no(); buzz(40); h.shake = 0.3; return false; }
    var f = h.fit, r = PIECES.rect(f), x = (r.x + r.w / 2) * C, y = (r.y + r.h) * C;
    h.done = true;
    if (h.kind === 'blast') {
      g.pieces = g.pieces.filter(function (p) { return f.hits.indexOf(p) < 0; });
      SOUND.blast(); for (var i = 0; i < 40; i++) puff(x + rand(-60, 60), y - rand(0, 120), i % 3 ? '#8FA3AB' : '#E0A23A', 2.6);
    } else {
      g.pieces.push({ kind: f.kind, x: f.x, y: f.y, turn: f.turn, id: g.ids++, owner: h.who });
      SOUND.place(h.kind); for (i = 0; i < 10; i++) puff(x + rand(-r.w * 18, r.w * 18), y, '#F3E6CB', 1.2);
    }
    buzz(20);
    g.world = PIECES.world(trail, g.pieces);
    g.hands.forEach(function (o) { if (!o.done) { refit(o); if (o.placer) { o.placer = 1; } } });
    guide();
    if (g.hands.every(function (o) { return o.done; })) setTimeout(function () { if (state === 'place') ready(0); }, 450);
    return true;
  }
  function building(dt) {
    active().forEach(function (h) {
      var d = hands[h.who];
      h.wait -= dt;
      if (h.wait > 0) return;
      ['left', 'right', 'up', 'down'].forEach(function (a) { if (held(d, a)) { nudge(h, a); h.wait = 0.055; } });
    });
    // Computer drivers build one at a time: think, glide over, drop.
    var b = g.hands.filter(function (h) { return !h.done && h.placer; })[0];
    if (!b) return;
    if (b.placer === 1) { b.placer = new BOTS.Placer(trail, g.pieces, b.kind, g.path, g.start); b.glide = 0; }
    if (!b.placer.over) { b.placer.run(7); return; }
    if (!b.placer.best) { b.done = true; guide(); if (g.hands.every(function (o) { return o.done; })) ready(0); return; }
    if (!b.glide) { b.from = [b.x, b.y]; guide(); }
    b.glide += dt / 0.7;
    var k = clamp(b.glide, 0, 1), e = k * k * (3 - 2 * k), to = b.placer.best;
    b.turn = to.turn; b.x = b.from[0] + (to.x - b.from[0]) * e; b.y = b.from[1] + (to.y - b.from[1]) * e;
    if (PIECES.KINDS[b.kind].ground && k === 1) b.y = to.y;
    refit(b);
    if (b.glide > 1.25 && !put(b)) b.placer = 1;
  }

  // Driving. On a phone each person has their own run at the trail, and the computers go with the first.
  function groups() {
    var people = g.seats.filter(person), bots = g.seats.filter(function (w) { return !person(w); });
    if (!touch.matches || people.length < 2) return [people.concat(bots)];
    return people.map(function (w, i) { return i ? [w] : [w].concat(bots); });
  }
  function ready(turnNumber) {
    g.runs = groups(); g.turn = turnNumber; g.now = g.runs[turnNumber]; g.time = 0; g.after = 0; g.limit = RULES.LIMIT; g.bumps = {};
    show('placing', false); show('driving', false); letGo();
    if (!turnNumber) { g.trucks = []; g.check = new BOTS.Plan(g.world, g.start, {}); }
    if (g.runs.length > 1) {
      state = 'pass'; shotAll = true; show('banner', false);
      $('pass-title').textContent = NAMES[g.now[0]] + ', your turn'; $('pass-note').textContent = 'Everyone gets the same trail.';
      DRAW.truckIcon($('pass-truck'), g.now[0], 140); show('pass', true);
    } else line();
  }
  function line() {
    show('pass', false);
    g.now.forEach(function (who) {
      var t = SIM.copy(g.start); t.who = who; t.person = person(who); t.face = 1; t.way = 1; t.shown = true;
      if (!t.person) t.driver = new BOTS.Driver(g.world, t, skill);
      g.trucks[seat(who)] = t;
    });
    state = 'ready'; g.count = 2.6; g.told = 9; shotAll = true; hint();
    show('driving', touch.matches && g.now.some(person));
  }
  function hint() {
    var people = g.now.filter(person);
    if (!people.length) { say('Watch this'); return; }
    if (touch.matches) { say('Get ready', 'Hold Jump to go higher'); return; }
    say('Get ready', people.map(function (who) {
      var d = hands[who], k = d.sets.length ? SETS[d.sets[0]].says : ['Stick', 'A'];
      return (people.length > 1 ? NAMES[who] + ': ' : '') + '<kbd>' + k[0] + '</kbd> drive, <kbd>' + k[1] + '</kbd> jump';
    }).join('<br>') + (people.length === 1 ? ', hold it to go higher' : ''));
  }
  function counting(dt) {
    var set = true;
    if (!g.check.over) { g.check.run(5); set = g.check.over; }
    g.trucks.forEach(function (t) { if (set && t.driver && t.driver.plan) set = t.driver.think(9); });
    g.count -= dt;
    if (g.count < 1.6) shotAll = false;
    if (g.count <= 0 && !set) { g.count = 0.05; if (!g.scouting) { g.scouting = true; say('The computers are looking for a way through'); } return; }
    if (g.count <= 0) {
      g.scouting = false; state = 'drive'; shotAll = false; g.carry = 0; show('banner', false); SOUND.count(true);
      g.hopeless = !g.check.solved; if (g.check.solved) g.path = g.check.path;
      pop(g.start.x + 40, g.start.y - 90, 'Go!');
    }
  }

  function running() { return g.now.map(function (w) { return g.trucks[seat(w)]; }).filter(function (t) { return !t.done && !t.dead; }); }
  function driving(dt) {
    var out = running(), people = out.some(function (t) { return t.person; });
    // No need to watch the computers at length once everyone else is through or out.
    g.carry += dt * (people || !g.now.some(person) ? 1 : 2.4);
    var steps = Math.min(16, Math.floor(g.carry / SIM.STEP)), n;
    g.carry -= steps * SIM.STEP; if (g.carry > 0.1) g.carry = 0;
    for (n = 0; n < steps; n++) advance();
    if (!g.after && !running().length) g.after = 1.3;
    if (g.after > 0 && (g.after -= dt) <= 0) { if (g.turn + 1 < g.runs.length) ready(g.turn + 1); else score(); }
  }
  function advance() {
    g.time += SIM.STEP;
    var left = running();
    if (left.length === 1 && g.now.length > 1) g.limit = Math.min(g.limit, g.time + 12);
    if (g.time > g.limit) left.forEach(function (t) { t.dead = 'time'; pop(t.x, t.y - 60, 'Out of time'); });
    g.now.forEach(function (who) {
      var t = g.trucks[seat(who)], dir = 0, jump = false;
      if (t.dead) return;
      if (t.done) { // Roll in past the flag and stop.
        t.parkAt = t.parkAt || trail.finish * C + 60 + g.trucks.filter(function (o) { return o && o.done && o !== t && o.parkAt; }).length * 26;
        dir = t.x < t.parkAt - 45 ? 1 : 0; if (t.x > 1880) { t.x = 1880; t.vx = 0; }
      } else if (t.person) {
        var h = hands[who]; dir = (held(h, 'right') ? 1 : 0) - (held(h, 'left') ? 1 : 0); jump = held(h, 'jump');
      } else {
        var m = t.driver.drive(t); dir = m[0]; jump = !!m[1]; if (m[1] === 'again') t.held = false;
      }
      var was = t.done, fall = t.vy, near = t.person ? 1 : 0.35;
      SIM.step(t, dir, jump, g.world, 0);
      if (t.driver && !t.done && !t.dead) t.driver.tick(t, 2);
      t.dir = dir;
      if (dir && t.stun <= 0) t.way = dir;
      if (t.jumped) { SOUND.jump(near); dust(t, 4); }
      if (t.event) { g.bumps[t.by.id] = g.time; if (t.event === 'spring') SOUND.bounce(near); else { SOUND.kick(near); buzz(50); } dust(t, 8); }
      else if (t.hard > 330 && fall > 200) { SOUND.land(near, t.hard); dust(t, 6); }
      if (t.wheels && Math.abs(t.vx) > 160 && Math.random() < 0.07) puff(t.x - t.way * 34, t.y + 28, t.mud ? '#5A4028' : '#F3E6CB', 0.8);
      if (t.done && !was) { SOUND.finish(); pop(t.x, t.y - 60, NAMES[who] + ' made it!'); buzz(30); }
      if (t.dead) wreck(t);
    });
  }
  function wreck(t) {
    var near = t.person ? 1 : 0.4, by = t.killer && t.killer.owner;
    SOUND.wreck(t.dead, near); if (t.person) buzz(120);
    t.shown = false;
    if (t.dead === 'fell') {
      for (var i = 0; i < 22; i++) puff(t.x + rand(-44, 44), trail.water * C + rand(-6, 10), i % 2 ? '#CFE0DF' : '#6FA0B0', 2.2);
    } else {
      falls.push({ who: t.who, x: t.x, y: t.y, a: t.a, vx: -t.vx * 0.3 + rand(-60, 60), vy: -520, turn: rand(4, 7) * (Math.random() < 0.5 ? -1 : 1), face: t.face });
      for (i = 0; i < 16; i++) puff(t.x + rand(-30, 30), t.y + rand(-20, 20), i % 2 ? '#F3E6CB' : '#8FA3AB', 1.7);
    }
    var y = Math.min(t.y - 60, 900);
    if (by !== undefined && by !== null) pop(t.x, y, by === t.who ? 'Caught by their own ' + PIECES.KINDS[t.killer.kind].name.toLowerCase() + '!' : 'Trapped by ' + NAMES[by] + '!');
    else pop(t.x, y, NAMES[t.who] + ' is out');
  }

  // ---------- Scores ----------

  function score() {
    var r = RULES.score(g.trucks), end, best = -1;
    r.points.forEach(function (p, i) { if (p && (best < 0 || p > r.points[best])) best = i; });
    g.history.push(r.all ? 'easy' : best < 0 ? 'hard' : g.seats[best]);
    var before = g.points.slice();
    g.points = g.points.map(function (p, i) { return p + r.points[i]; });
    end = RULES.over(g.points, g.round); state = 'scores'; letGo(); show('driving', false); show('banner', false); SOUND.quiet(); chips();
    var most = Math.max.apply(null, g.points), won = g.seats.filter(function (w, i) { return g.points[i] === most; }).map(function (w) { return NAMES[w]; });
    $('scores-title').textContent = end ? (won.length > 1 ? won.join(' and ') + ' tie!' : won[0] + ' wins!') : r.all ? 'Too easy!' : r.none ? 'Too hard!' : 'Round ' + g.round;
    $('scores-note').textContent = r.all ? 'Everybody got through, so nobody scores.' : r.none ? 'Nobody got through.' + (g.hopeless ? ' There’s dynamite next round.' : '') : end ? 'After ' + g.round + ' rounds.' : '';
    show('scores-note', !!$('scores-note').textContent);
    var box = $('bars'), scale = Math.max(RULES.TARGET, most); box.innerHTML = '';
    g.seats.map(function (w, i) { return i; }).sort(function (a, b) { return end ? g.points[b] - g.points[a] : a - b; }).forEach(function (i) {
      var row = document.createElement('div'), c = document.createElement('canvas'), why = document.createElement('span'), bar = document.createElement('i'), n = document.createElement('b'), t = g.trucks[i];
      row.className = 'bar'; row.style.setProperty('--of', COLORS[g.seats[i]]);
      why.textContent = NAMES[g.seats[i]] + ': ' + (r.parts[i].length ? r.parts[i].map(function (p) { return p[0] + ' +' + p[1]; }).join(', ') : t.done ? 'finished' : { fell: 'fell', cactus: 'hit a cactus', weed: 'hit by a tumbleweed', rock: 'hit by a rock', time: 'ran out of time' }[t.dead]);
      var old = document.createElement('i'), fresh = document.createElement('i');
      old.style.width = before[i] / scale * 100 + '%'; fresh.style.width = r.points[i] / scale * 100 + '%'; if (r.points[i]) fresh.className = 'new';
      bar.append(old, fresh); n.textContent = g.points[i]; row.append(c, why, n, bar); box.appendChild(row); DRAW.truckIcon(c, g.seats[i], 56);
    });
    g.over = end;
    $('next').textContent = end ? 'Play again' : 'Next round'; show('change', end); show('leave', end); show('end-share', end);
    if (end) {
      g.result = { winners: won, rounds: g.history, points: g.seats.map(function (w, i) { return { name: NAMES[w], color: COLORS[w], points: g.points[i] }; }) };
      g.photo = null; $('recap').textContent = SHARE.recap(g.result); SOUND.fanfare();
    }
    show('scores', true); $('scores').scrollTop = 0;
    // A moment's grace, so a last press of Jump doesn't skip the scores.
    $('next').disabled = true; setTimeout(function () { $('next').disabled = false; if (state === 'scores' && !paused && !touch.matches) $('next').focus({ preventScroll: true }); }, 600);
  }
  $('next').addEventListener('click', function () { if (state !== 'scores') return; SOUND.wake(); if (g.over) begin(); else nextRound(); });
  $('change').addEventListener('click', menu);
  function shareWith(id, task) {
    var b = $(id), label = b.innerHTML;
    b.addEventListener('click', function () {
      function tell(words) { if (!words) return; b.textContent = words; clearTimeout(b.timer); b.timer = setTimeout(function () { b.innerHTML = label; }, 2000); }
      task().then(tell, function () { tell('Didn’t work'); });
    });
  }
  shareWith('share-text', function () { return SHARE.shareText(g.result, touch.matches); });
  shareWith('share-picture', function () {
    var taken = g.photo || (g.photo = SHARE.picture(photograph(), g.result)), result = g.result;
    return taken.then(function (blob) { return SHARE.sharePicture(blob, result, touch.matches); });
  });
  // The whole trail with everything on it, whatever the screen shows.
  function photograph() {
    var c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 1200; c.height = 675;
    var view = { x: 0, y: 0, s: 1200 / 1920, w: 1920, h: 1080 };
    x.scale(view.s, view.s); DRAW.use(x); scene(view); DRAW.use(ctx);
    return c;
  }

  // ---------- Pausing and sound ----------

  function pause() {
    if (paused || state === 'menu' || state === 'scores' || state === 'pass' || !g) return;
    paused = true; letGo(); SOUND.quiet(); show('paused', true);
    $('keys').innerHTML = touch.matches ? 'First to ' + RULES.TARGET + ' points wins.' : 'First to ' + RULES.TARGET + ' points wins. <kbd>M</kbd> sound, <kbd>P</kbd> pause';
    if (!touch.matches) $('resume').focus();
  }
  function resume() { if (!paused) return; paused = false; last = 0; show('paused', false); SOUND.wake(); if (document.activeElement) document.activeElement.blur(); }
  function soundLabel() { $('mute').setAttribute('aria-pressed', SOUND.muted()); $('sound').textContent = SOUND.muted() ? 'Sound: off' : 'Sound: on'; }
  function toggleSound() { SOUND.mute(!SOUND.muted()); soundLabel(); }
  soundLabel();
  $('mute').addEventListener('click', function () { toggleSound(); $('mute').blur(); }); $('sound').addEventListener('click', toggleSound);
  $('pause').addEventListener('click', pause); $('resume').addEventListener('click', resume); $('quit').addEventListener('click', menu);
  $('start').addEventListener('click', begin);
  $('pass-go').addEventListener('click', function () { SOUND.wake(); line(); });
  window.addEventListener('blur', pause);
  document.addEventListener('visibilitychange', function () { if (document.hidden) { pause(); SOUND.sleep(); } });
  document.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  // ---------- Mouse and touch ----------

  function toTrail(e) { return [cam.x + e.clientX / cam.s, cam.y + e.clientY / cam.s]; }
  function mouseHand() { var first = g && g.seats.filter(person)[0]; return state === 'place' && !paused && !touch.matches ? holding(first) : null; }
  canvas.addEventListener('pointermove', function (e) {
    if (drag && e.pointerId === drag.id) {
      var h = active()[0];
      if (state !== 'place' || !h || paused) return;
      h.x += (e.clientX - drag.x) / cam.s / C * 1.15; h.y += (e.clientY - drag.y) / cam.s / C * 1.15; drag.x = e.clientX; drag.y = e.clientY;
      var z = PIECES.size(h.kind, h.turn); h.x = clamp(h.x, 1, 47 - z.w); h.y = clamp(h.y, 2, 25 - z.h);
      refit(h); return;
    }
    var m = e.pointerType === 'mouse' && mouseHand();
    if (!m) return;
    var p = toTrail(e), s = PIECES.size(m.kind, m.turn);
    m.x = p[0] / C - s.w / 2; m.y = p[1] / C - s.h / 2; if (PIECES.KINDS[m.kind].ground) m.y -= 0.5;
    refit(m);
  });
  var drag = null;
  canvas.addEventListener('pointerdown', function (e) {
    SOUND.wake();
    if (e.pointerType === 'mouse') { var m = mouseHand(); if (!m) return; if (e.button === 2) turn(m); else if (e.button === 0) put(m); return; }
    if (state === 'place' && !drag) { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { canvas.setPointerCapture(e.pointerId); } catch (err) {} }
  });
  ['pointerup', 'pointercancel'].forEach(function (n) { canvas.addEventListener(n, function (e) { if (drag && e.pointerId === drag.id) drag = null; }); });
  canvas.addEventListener('wheel', function (e) { var m = mouseHand(); if (m && Date.now() - (m.spun || 0) > 250) { m.spun = Date.now(); turn(m); } }, { passive: true });
  $('turn').addEventListener('click', function () { var h = active()[0]; if (h && state === 'place') turn(h); });
  $('put').addEventListener('click', function () { var h = active()[0]; if (h && state === 'place') put(h); });

  function me() { var w = g && g.now && g.now.filter(person)[0]; return w === undefined || w === null ? null : hands[w]; }
  // One pad for both ways, so a thumb can slide across without lifting.
  var steer = $('steer'), steering = null;
  function aim(e) { var h = me(), r = steer.getBoundingClientRect(), right = e.clientX > r.left + r.width / 2; if (!h) return; h.held.left = !right; h.held.right = right; steer.className = right ? 'right' : 'left'; }
  steer.addEventListener('pointerdown', function (e) { e.preventDefault(); steering = e.pointerId; try { steer.setPointerCapture(steering); } catch (err) {} aim(e); });
  steer.addEventListener('pointermove', function (e) { if (e.pointerId === steering) aim(e); });
  ['pointerup', 'pointercancel'].forEach(function (n) { steer.addEventListener(n, function (e) { if (e.pointerId !== steering) return; steering = null; steer.className = ''; var h = me(); if (h) h.held.left = h.held.right = false; }); });
  $('jump').addEventListener('pointerdown', function (e) { e.preventDefault(); try { $('jump').setPointerCapture(e.pointerId); } catch (err) {} $('jump').classList.add('down'); var h = me(); if (h) h.held.jump = true; });
  ['pointerup', 'pointercancel'].forEach(function (n) { $('jump').addEventListener(n, function () { $('jump').classList.remove('down'); var h = me(); if (h) h.held.jump = false; }); });

  // ---------- Drawing ----------

  function puff(x, y, color, size) { if (puffs.length < 160) puffs.push({ x: x, y: y, color: color, r: rand(4, 8) * size, up: rand(16, 46) * size, age: 0 }); }
  function dust(t, n) { for (var i = 0; i < n; i++) puff(t.x + rand(-30, 30), t.y + 28, '#F3E6CB', 1); }
  function pop(x, y, text) { pops.push({ x: clamp(x, 130, 1790), y: Math.max(130, y), text: text, age: 0 }); }

  function resize() { vw = window.innerWidth; vh = window.innerHeight; ratio = Math.min(2, window.devicePixelRatio || 1); canvas.width = vw * ratio; canvas.height = vh * ratio; cam = null; }

  // The whole trail if it fits at a readable size. Otherwise follow whoever is building or driving.
  function aimCamera(dt) {
    var fit = Math.min(vw / 1920, vh / 1080), least = vh > vw ? 0.52 : 0.5, want = { s: fit }, foot = 0, spot = null;
    if (touch.matches && (state === 'place' || state === 'ready' || state === 'drive')) foot = vh < 480 ? 62 : 116;
    if (fit < least && !shotAll) {
      if (state === 'place') { var h = active()[0] || g.hands.filter(function (p) { return !p.done; })[0]; if (h) { var z = PIECES.size(h.kind, h.turn); spot = [(h.x + z.w / 2) * C, (h.y + z.h / 2) * C, 0.5]; } }
      else if (g && g.now && (state === 'ready' || state === 'drive')) {
        var list = g.now.map(function (w) { return g.trucks[seat(w)]; }), lead = list.filter(function (t) { return t.person; })[0] || running()[0] || list[0];
        if (lead.dead && running()[0]) lead = running()[0];
        spot = [clamp(lead.x, 0, 1920), Math.min(lead.y, 900), 0.36];
      }
    }
    if (spot) {
      want.s = least;
      var w = vw / least, h2 = (vh - foot) / least;
      want.x = clamp(spot[0] - w * spot[2], -60, Math.max(-60, 1980 - w));
      want.y = h2 > 1080 ? 1080 - h2 : clamp(spot[1] - h2 * 0.55, -200, 1080 - h2);
      if (vh > vw && h2 > 1080) want.y += (h2 - 1080) * 0.35;
    } else {
      want.x = 960 - vw / fit / 2;
      want.y = vh / fit > 1300 ? 540 - vh / fit / 2 : 1080 - vh / fit;
    }
    if (!cam) cam = want;
    else {
      var k = 1 - Math.exp(-dt * (state === 'drive' ? 7 : 5)), s = cam.s + (want.s - cam.s) * k;
      // Ease the middle of the view, not its corner, so zooming doesn't swing it about.
      var cx = cam.x + vw / cam.s / 2, cy = cam.y + vh / cam.s / 2, tx = want.x + vw / want.s / 2, ty = want.y + vh / want.s / 2;
      cx += (tx - cx) * k; cy += (ty - cy) * k;
      cam = { s: s, x: cx - vw / s / 2, y: cy - vh / s / 2 };
    }
    cam.w = vw / cam.s; cam.h = vh / cam.s;
  }

  function scene(view) {
    var t = g ? g.time : 0, live = state === 'drive' || state === 'ready';
    if (!live && state !== 'scores') t = clock;
    DRAW.backdrop(trail, view, clock); DRAW.ground(trail); DRAW.posts(trail, clock);
    if (!g) return;
    if (state === 'place') DRAW.plot(view);
    g.pieces.forEach(function (p) {
      var bump = g.bumps && g.bumps[p.id] !== undefined && live ? t - g.bumps[p.id] : 9;
      DRAW.piece(p, t, bump, g.world.elk.filter(function (e) { return e.piece === p; })[0], view);
    });
    if (live) DRAW.shots(g.world, t);
    if (state === 'place') { DRAW.reach(g.world); }
  }

  function draw(dt) {
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.scale(cam.s, cam.s); ctx.translate(-cam.x, -cam.y);
    scene(cam);
    puffs.forEach(function (p) { ctx.globalAlpha = 0.6 * (1 - p.age); DRAW.disc(p.color, p.x, p.y - p.up * p.age, p.r * (1 + 1.6 * p.age)); });
    ctx.globalAlpha = 1;
    if (!g) return;
    if (state === 'place') g.hands.forEach(function (h) {
      if (h.done || (h.placer && (h.placer === 1 || !h.glide)) || (!h.placer && active().indexOf(h) < 0)) return;
      ctx.save(); if (h.shake > 0) { h.shake -= dt; ctx.translate(Math.sin(h.shake * 50) * 6, 0); }
      DRAW.ghost(h.fit, h.who, clock, h.preview); ctx.restore();
    });
    if (state === 'ready' || state === 'drive' || state === 'scores') {
      var list = g.now.map(function (w) { return g.trucks[seat(w)]; }).filter(Boolean).sort(function (a, b) { return (a.person ? 1 : 0) - (b.person ? 1 : 0); });
      list.forEach(function (t) {
        if (!t.shown) return;
        t.face += clamp(t.way - t.face, -dt * 12, dt * 12);
        DRAW.outlined(function () { DRAW.truck(t.who, t.x, t.y, t.a, t.face, t.sink, t.spin); });
      });
      falls.forEach(function (f) { DRAW.outlined(function () { DRAW.truck(f.who, f.x, f.y, f.a, f.face, [0, 0], 0); }); });
      // Names, stacked where trucks are bunched up.
      var tags = [];
      if (state !== 'scores') list.slice().reverse().forEach(function (t) {
        if (!t.shown) return;
        var y = t.y - 42;
        for (var n = 0; n < 4; n++) if (tags.some(function (o) { return Math.abs(o[0] - t.x) < 74 && Math.abs(o[1] - y) < 34; })) y -= 35;
        tags.push([t.x, y]); DRAW.tag(t.who, t.x, y, t.person && g.seats.filter(person).length === 1 ? 'You' : NAMES[t.who]);
      });
      if (state === 'drive' && g.limit - g.time < 10 && running().length) DRAW.text(String(Math.ceil(g.limit - g.time)), cam.x + cam.w / 2, cam.y + 150 / cam.s, 64 / cam.s, '#A3352A', '#FBF6EA');
    }
    pops.forEach(function (p) { ctx.globalAlpha = 1 - Math.pow(p.age / 1.6, 3); DRAW.text(p.text, p.x, p.y - 34 * p.age, 32, '#22333F', '#FBF6EA'); });
    ctx.globalAlpha = 1;
  }

  function tick(now) {
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0; last = now;
    readPads();
    if (!paused) {
      clock += dt;
      if (state === 'pick') {
        if (g.queue.length && !person(g.queue[0]) && (g.wait -= dt) <= 0) take(g.queue[0], BOTS.choose(g.offers, g.hopeless));
      } else if (state === 'place') building(dt);
      else if (state === 'ready') counting(dt);
      else if (state === 'drive') driving(dt);
      puffs.forEach(function (p) { p.age += dt * 1.1; }); puffs = puffs.filter(function (p) { return p.age < 1; });
      pops.forEach(function (p) { p.age += dt; }); pops = pops.filter(function (p) { return p.age < 1.6; });
      falls.forEach(function (f) { f.vy += 1500 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.a += f.turn * dt; }); falls = falls.filter(function (f) { return f.y < 1500; });
      if (state === 'drive' || state === 'ready') {
        var mine = g.now.map(function (w) { return g.trucks[seat(w)]; }).filter(function (t) { return t && t.person && !t.dead && !t.done; })[0];
        SOUND.frame(mine ? { speed: Math.min(1, Math.abs(mine.vx) / 400), air: !mine.wheels, gas: !!mine.dir, mud: mine.mud } : null);
      }
    }
    aimCamera(dt); draw(dt);
    requestAnimationFrame(tick);
  }

  window.addEventListener('resize', resize);
  DRAW.use(ctx); resize(); menu();
  requestAnimationFrame(tick);
  window.BAD_ROAD = { peek: function () { return { state: state, paused: paused, game: g, cam: cam }; } }; // For the browser checks in tests/.
})();
