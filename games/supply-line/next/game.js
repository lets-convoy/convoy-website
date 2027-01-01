// Supply Line: input, screens and the frame loop. The rules are in sim.js, the pictures in draw.js and the maps in regions.js.
(function () {
  'use strict';
  // The game works without the high scores.
  var MUSIC = window.CONVOY_MUSIC || ['pad', 'choices', 'move'].reduce(function (o, name) { o[name] = function () {}; return o; }, {});
  var SCORES = window.CONVOY_SCORES || ['start', 'finish', 'drop', 'pad', 'choices'].reduce(function (o, name) { o[name] = function () {}; return o; }, {});
  var DATA = window.SUPPLY_DATA, SIM = window.SUPPLY_SIM, D = window.SUPPLY_DRAW, SOUND = window.SUPPLY_SOUND, SHARE = window.SUPPLY_SHARE;
  var GOODS = DATA.GOODS, KINDS = DATA.BUILDINGS, SPOTS = DATA.SPOTS, STEP = SIM.STEP, INK = '#22333F', RED = '#A3352A', CREAM = '#FBF6EA';
  var $ = function (id) { return document.getElementById(id); };
  // Playing together online (together.html). team.js decides, and this file asks it. Without it, nothing here changes.
  var TEAM = window.SUPPLY_TEAM || null;
  function online() { return !!TEAM && TEAM.on(); }
  function away() { return online() && TEAM.away(); } // Looking at a neighbor's map.
  var root = $('game'), canvas = $('view'), ctx = canvas.getContext('2d'), panel = $('panel');
  var touch = window.matchMedia('(hover: none) and (pointer: coarse)'), still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var region = DATA.REGIONS.filter(function (r) { return r.id === 'frost'; })[0], choice = '', // This test is Frostpine Pass only.
      s = null, state = 'menu', saved = null;
  var TOOLS = [
    { id: 'look', name: 'Look', tip: 'Drag to move the map. Tap anything to see what it’s doing.' },
    { id: 'road', name: 'Road', tip: 'Drag to draw a road. Slide back along it to shorten it.' },
    { id: 'oneway', name: 'One-way', short: '1-way', tip: 'Tap a road to turn it one-way, tap again for the other way. Or drag along it. Trucks go faster on it.' },
    { id: 'overpass', name: 'Overpass', short: 'Over', tip: 'Draw across a road to go over it, or tap a crossroads.' },
    { id: 'remove', name: 'Remove', tip: 'Tap or drag over what you want to clear. It only takes roads. Dragging along a side road leaves the main one. To remove a building, tap it and choose Remove.' }
  ];
  var tool = 'road', picked = null, hover = -1, keys = false, stroke = null, undo = [], lesson = 0, seen = {}, speed = 1;
  var view = { x: 0, y: 0, k: 1, dpr: 1 }, room = null, low = 1, high = 2, glide = null, back = 0, settle = 0;
  var clock = 0, last = 0, owed = 0, endedAt = 0, bannerFor = 0, note = '', noteFor = 0, savedAt = 0, crossing = -1, crossed = 0, wonAt = 0, unseen = false, newsAt = 0, fresh = null, up = 0, waiting = [];
  var bodies = {}, puffs = [], pops = [], stopped = {}, jams = [], queues = {}, drops = [], infoKey = '', goalKey = '';

  // Controllers: the names of the bottom, right, left and top buttons, the shoulders, the triggers and the two in the middle.
  var PADS = {
    xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu'], sony: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options'], nintendo: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '+']
  };
  // aim: where the pointer is on the map. grip: the controller holding the button down to draw.
  var pad = '', held = {}, aim = null, grip = -1, way = '', again = 0, place = '', stuck = false, pressedAt = -1e9, mouseAt = null, keyWords = $('keys').innerHTML;

  // Its own names, so nothing here can touch a real game.
  function read(key) { try { return localStorage.getItem('supply-line-next-' + key); } catch (e) { return null; } }
  function write(key, value) { try { if (value === null) localStorage.removeItem('supply-line-next-' + key); else localStorage.setItem('supply-line-next-' + key, value); } catch (e) {} }
  function cell(x, y) { return y * s.W + x; }
  function middle(c) { return [c % s.W + 0.5, ((c / s.W) | 0) + 0.5]; }
  function toScreen(u, v, h) { var p = D.project(u, v, h); return [view.x + p[0] * view.k, view.y + p[1] * view.k]; }
  function cap(words) { return words.charAt(0).toUpperCase() + words.slice(1); }
  function job() { return s.region.tiles[s.tile()]; } // What is being built now.
  function nameOf(c) { return s.buildings[c] && s.buildings[c].kind === 'site' ? cap(s.region.tiles[s.siteOf(c)].thing) : s.buildings[c] ? KINDS[s.buildings[c].kind].name : 'building'; }
  function the(c) { return 'the ' + nameOf(c).toLowerCase(); }
  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }

  // ---------- Fitting the map to the screen ----------

  function resize() {
    var w = root.clientWidth, h = root.clientHeight, r = $('stage').getBoundingClientRect();
    if (!w || !h) return;
    var first = !room, was = room, mid = room && [(room.left + room.width / 2 - view.x) / view.k, (room.top + room.height / 2 - view.y) / view.k], whole = view.k <= closeUp() * 1.01;
    room = { left: r.left, top: r.top, width: r.width, height: r.height, right: r.right, bottom: r.bottom };
    view.dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = w * view.dpr; canvas.height = h * view.dpr;
    span();
    var start = closeUp();
    if (first || state === 'menu') { back = D.bounds(s).back; view.k = state === 'menu' ? Math.max(low, Math.min(start, low * 1.35)) : start; home(); }
    else { if (whole && !touch.matches) view.k = closeUp(); view.k = clamp(view.k, low, high); view.x = room.left + room.width / 2 - mid[0] * view.k; view.y = room.top + room.height / 2 - mid[1] * view.k; }
    glide = null; keep();
    D.sharpen(view.k * view.dpr);
  }
  // How tall the mountains are on the screen. They stand on the plain behind the land, whatever the zoom.
  function peaks() { return clamp(room.height * 0.24, 44, 170); }
  // How far the map can be zoomed: out to all of the open land with the mountains above it.
  function span() { var b = D.bounds(s); low = Math.min(room.width / (b.x1 - b.x0), (room.height - peaks()) / (b.y1 - b.back + 10), 2.2); high = Math.max(low * 1.4, 2); }
  // On a phone the map runs past the edges, so tiles are big enough to aim at. On a computer that only happens once it has grown.
  function closeUp() { return Math.max(low, touch.matches ? Math.min(0.92, root.clientWidth / 420) : 0.62); }
  function horizon() { return view.y + (back - 9) * view.k; }
  // The middle of the tile of land being built on.
  function home() {
    var j = job(), m = middle(s.site); if (j.part || j.parts && j.parts.length) { center(m[0], m[1]); view.y += peaks() / 4; return; }
    var p = D.plot(s, s.tile()); center((p[0] + p[2]) / 2, p[1] + (p[3] - p[1]) * 0.55); view.y += peaks() / 2; }
  // More land: the map can now be seen from further out. The view keeps its size and moves over there.
  function visit() {
    var was = [view.x, view.y];
    span(); view.k = Math.max(view.k, low); home(); keep(); glide = { x: view.x, y: view.y }; view.x = was[0]; view.y = was[1];
  }
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function center(u, v) { var p = D.project(u, v); view.x = room.left + room.width / 2 - p[0] * view.k; view.y = room.top + room.height / 2 - p[1] * view.k; }
  // The map can't be dragged out of sight.
  function keep() {
    var b = D.bounds(s), w = (b.x1 - b.x0) * view.k, pad = 24, sign = D.gate(s), x0 = Math.min(b.x0, sign[0] - 40), x1 = Math.max(b.x1, sign[0] + 40);
    if (w <= room.width) view.x = room.left + (room.width - w) / 2 - b.x0 * view.k; else view.x = clamp(view.x, room.right - pad - x1 * view.k, room.left + pad - x0 * view.k);
    // From the mountains at the top to the front of the land at the bottom.
    var top = room.top + peaks() + 4 - (b.back - 9) * view.k, bottom = room.bottom - 8 - b.y1 * view.k, spare = bottom - top, slack = touch.matches ? room.height * 0.3 : 0;
    if (spare >= 0) { slack /= 2; top += spare * 0.5; view.y = slack ? clamp(view.y, top - slack, top + spare * 0.2) : top; if (!slack) return; }
    else view.y = clamp(view.y, bottom - slack - 16, top);
  }
  // Nothing to move when all of the map is in sight, and then the joystick goes.
  function roomy() { var b = D.bounds(s); return !touch.matches && (b.x1 - b.x0) * view.k <= room.width && room.bottom - 8 - b.y1 * view.k >= room.top + peaks() + 4 - (b.back - 9) * view.k; }
  function zoom(k, x, y) {
    k = clamp(k, low, high);
    view.x = x - (x - view.x) * k / view.k; view.y = y - (y - view.y) * k / view.k; view.k = k;
    keep(); settle = 0.2; glide = null;
  }
  function goTo(u, v) {
    // The box can cover the bottom of the map.
    var p = toScreen(u, v), m = 50, box = $('info').getBoundingClientRect(), floor = box.width > room.width * 0.8 ? Math.min(room.bottom, box.top) : room.bottom;
    if (p[0] > room.left + m && p[0] < room.right - m && p[1] > room.top + m && p[1] < floor - m * 0.7) return;
    var was = [view.x, view.y], high = p[1] > room.top + m && p[1] < floor - m * 0.7;
    center(u, v); view.y -= (room.bottom - floor) / 2;
    if (high) view.y = was[1]; // Only sideways when that is enough, so the mountains stay in sight.
    keep(); glide = { x: view.x, y: view.y }; view.x = was[0]; view.y = was[1];
  }

  // ---------- Screens ----------

  // Anonymous counts, to learn where people stop. See the README.
  function stats(what, a, b) { var c = window.CONVOY_STATS; if (c && c[what]) c[what](a, b); }
  function started(again) { stats('start', { level: s.stage + 1, map: region.id, resumed: again || undefined }); }
  function demo() {
    var d = region.demo, g = new SIM.Sim(region, 1), W = g.W;
    g.stage = region.tiles[0].stages.length - 1; // The first tile, at its busiest.
    d.build.forEach(function (b) { g.build(b[0], b[2] * W + b[1]); });
    d.roads.forEach(function (r) {
      var line = [r[1] * W + r[0]];
      for (var i = 2; i < r.length; i += 2) { var x = r[i - 2], y = r[i - 1]; while (x !== r[i] || y !== r[i + 1]) { x += Math.sign(r[i] - x); y += Math.sign(r[i + 1] - y); line.push(y * W + x); } }
      g.draw(line, true);
    });
    d.trucks.forEach(function (t) { for (var i = 0; i < t[4]; i++) g.addTruck(t[1] * W + t[0], t[3] * W + t[2], KINDS[g.buildings[t[1] * W + t[0]].kind].makes); });
    for (var i = 0; i < 1500; i++) g.step();
    g.events.length = 0;
    return g;
  }
  function clean() { bodies = {}; puffs = []; pops = []; stopped = {}; jams = []; queues = {}; drops = []; undo = []; picked = null; stroke = null; hover = -1; aim = null; grip = -1; keys = false; glide = null; owed = 0; note = ''; noteFor = 0; crossing = -1; wonAt = 0; unseen = false; newsAt = 0; waiting = []; fresh = null; infoKey = goalKey = ''; }
  function begin(old) {
    stats('end', 'restarted'); clean();
    s = old && SIM.load(old.sim) || new SIM.Sim(region, 1 + Math.floor(Math.random() * 1e9));
    lesson = old ? old.lesson : 0; seen = old ? old.seen || {} : {}; drops = old && old.drops || []; speed = 1; $('fast').textContent = '1×';
    state = 'playing'; root.classList.remove('menu'); panel.hidden = true; room = null; last = 0; started(!!old);
    SCORES.start({ board: 'supply-line-' + region.id + '-people', saved: true, again: !!old, read: function () { return s.people(); } });
    tools(); choose('road', true); resize(); hud();
    if (!old) say(region.name, job().hello, 4);
    canvas.focus({ preventScroll: true }); if (s.due) reward(); else novelty();
  }
  function show(title, words, main) {
    $('title').textContent = title; $('note').textContent = words; $('again').textContent = main;
    $('share').hidden = $('more').hidden = $('restart').hidden = $('leave').hidden = $('maps').hidden = $('news').hidden = $('gifts').hidden = $('tally').hidden = true;
    $('volume').hidden = state !== 'paused'; $('colors').hidden = true;
    if ($('together')) $('together').hidden = true; // Only the start screen offers it.
    $('restart').textContent = 'Start over'; $('restart').sure = false; panel.classList.remove('brief');
    $('keys').hidden = state === 'over'; unsay();
    panel.hidden = false; panel.scrollTop = 0; $('again').focus({ preventScroll: true });
  }
  // Each map keeps its own roads. The first one's are under the plain name, from when it was the only one.
  function saveKey() { return 'save-' + region.id; }
  // The real Frostpine game on this device, only ever read, so the test can start from a copy of it.
  function real() { try { var old = JSON.parse(localStorage.getItem('supply-line-save-frost')); return old && SIM.load(old.sim) ? old : null; } catch (e) { return null; } }
  function built() { var old = kept(); return old && SIM.load(old.sim); }
  function kept() { try { var old = JSON.parse(read(saveKey())); return old && SIM.load(old.sim) ? old : null; } catch (e) { return null; } }
  function pickMap(r) { region = r; write('map', r.id); }
  function nextMap() { return null; }
  function maps() {
    var box = $('maps'); box.textContent = ''; box.hidden = false;
    var here = region;
    DATA.REGIONS.forEach(function (r) {
      region = r; var n = built(); region = here; // The rules of its saved game, or null.
      var b = make('button', r.name, box);
      b.type = 'button'; b.setAttribute('aria-pressed', r === region); b.style.setProperty('--ground', r.look === 'frost' ? '#B3C4CC' : D.LOOKS[r.look].ground[0]);
      make('span', !n ? +read('people-' + r.id) ? 'Best ' + people(+read('people-' + r.id)) : 'Not started' : n.grand ? people(n.people()) + ', ' + r.grand.project + ' done' : n.rank() + ', ' + people(n.people()), b);
      b.addEventListener('click', function () { if (r === region) return; pickMap(r); menu(); $('maps').children[DATA.REGIONS.indexOf(r)].focus({ preventScroll: true }); });
    });
  }
  function menu() {
    if (TEAM && TEAM.on()) TEAM.leave();
    if (region.near) region = DATA.REGIONS[region.near - 1];
    stats('end', 'left');
    SCORES.drop();
    state = 'menu'; root.classList.add('menu'); clean(); s = demo(); room = null; resize();
    saved = kept();
    show('Frostpine test', '', 'Start');
    if (TEAM) { TEAM.menu(); return; }
    starts();
    if ($('together')) $('together').hidden = false; // A page kept from before may not have it.
  }
  // Where to start from: the test game so far, a copy of the real one, the fifth project, or the very beginning.
  function starts() {
    var mine = real(), list = [], box = $('maps');
    function add(id, name, words, old) { list.push({ id: id, name: name, words: words, old: old }); }
    function grown(old) { return 'On project ' + (SIM.load(old.sim).tile() + 1); }
    if (saved) add('saved', 'My test game', grown(saved), saved);
    if (mine) add('copy', 'Copy my game', grown(mine), { sim: mine.sim, lesson: mine.lesson, seen: mine.seen, drops: mine.drops });
    add('five', 'Project 5', 'Ready-made', { sim: window.SUPPLY_START, lesson: 0 });
    add('new', 'New game', 'From the start', null);
    if (!list.some(function (o) { return o.id === choice; })) choice = list[0].id;
    box.textContent = ''; box.hidden = false;
    list.forEach(function (o, i) {
      var b = make('button', o.name, box); b.type = 'button'; b.setAttribute('aria-pressed', o.id === choice); b.style.setProperty('--ground', '#B3C4CC');
      make('span', o.words, b);
      b.addEventListener('click', function () { choice = o.id; starts(); $('maps').children[i].focus({ preventScroll: true }); });
      if (o.id === choice) starting = o.old;
    });
    $('again').textContent = choice === 'saved' ? 'Continue' : 'Start';
    $('note').textContent = 'New: roads are colored by what uses them, and it’s easier to see and fix where they join. ' + (saved && choice !== 'saved' ? 'This replaces your test game.' : 'Your real games stay as they are.');
  }
  function count() { return s.tile() + ' built'; }
  // What there is still to do for the grand project.
  function ahead() {
    var n = s.grandAt() - s.tile(), what = region.grand.a;
    return n < 0 ? '' : n ? plural(n, 'more project') + ' until ' + what + '.' : 'You’re building ' + what + ': the grand project.';
  }
  function pips(box) { var n = s.grandAt(); if (n < 0) return; var line = make('div', '', box); line.className = 'pips'; line.setAttribute('aria-hidden', 'true'); for (var i = 0; i <= n; i++) make('i', '', line).className = i < s.tile() ? 'on' : ''; }
  function pause() {
    if (state !== 'playing') return;
    if (online()) { TEAM.pause(); return; }
    state = 'paused'; SOUND.quiet(); stroke = null; store();
    show('Paused', region.name + ', ' + s.rank().toLowerCase() + ', ' + count() + '. ' + ahead() + ' Your roads are saved.', 'Keep playing'); tally(); legend();
    $('restart').hidden = $('leave').hidden = false;
    // It can be shared whenever it stops, once there is something to show.
    if (s.tile() >= 4) { run = result(); offer(); }
  }
  // Each finished project stops the game for a moment: what was built, what it does now, and what comes next.
  function milestone() {
    var was = s.region.tiles[s.tile() - 1], now = job(), g = s.stageNow(), box = $('news'), a, b, loads;
    state = 'paused'; SOUND.quiet(); picked = stroke = null; hover = -1; noteFor = 0; info(); store();
    fresh = { at: performance.now() };
    show(was.won, was.cheer, 'Keep building'); $('keys').hidden = true; $('volume').hidden = true; $('leave').hidden = false; panel.classList.add('brief');
    gifts();
    box.textContent = ''; box.hidden = false;
    a = make('div', '', box); make('small', 'Done, ' + count(), a);
    var use = was.project === 'bridge' ? 'Trucks can drive over it now.' : was.project === 'pass' ? 'Trucks can drive through it now.' : purpose(s.sites[s.tile() - 1]);
    if (was.project === 'bridge' && !seen.own) { seen.own = 1; use += ' New: tap any water to build a bridge of your own.'; }
    make('strong', '+' + people(s.worth(s.tile() - 1)) + ' people, ' + people(s.people()) + ' in all', a);
    var asks = asking(s.sites[s.tile() - 1]); if (asks) use = (use ? use + ' ' : '') + 'It goes on ordering ' + asks + '.';
    if (use) make('p', use, a);
    if (s.rank() !== s.rank(s.tile() - 1)) make('p', region.name + ' is ' + (/^[AO]/.test(s.rank()) ? 'an ' : 'a ') + s.rank().toLowerCase() + ' now' + (up ? ', which brings ' + up + ' trucks.' : '.'), a);
    make('p', s.free() === 1 ? '1 truck is free.' : s.free() + ' trucks are free.', a);
    b = make('div', '', box); b.className = 'next'; make('small', now.part ? 'Next, on the same land' : (now.grand ? 'The grand project, at ' : 'Next, on new land: ') + now.name, b); make('strong', cap(now.thing), b);
    make('p', now.hello, b);
    loads = make('div', '', b); loads.className = 'loads'; make('span', g.name + ':', loads);
    Object.keys(g.needs).forEach(function (n) { var e = make('span', '', loads); picto(n, e); make('b', g.needs[n], e); e.title = GOODS[n].name; });
    if (!now.grand && !s.grand) { pips(box); make('p', ahead(), box).className = 'far'; }
  }
  // ---------- Rewards ----------

  // One of three after each project. Tapping one only marks it, so a slip can be put right before going on.
  var gift = null;
  function many(name) { return /works$/.test(name) ? name : /y$/.test(name) ? name.slice(0, -1) + 'ies' : name + 's'; }
  function giftWords(id) {
    var k = id.split(' ')[1];
    return k ? ['Faster ' + many(KINDS[k].name).toLowerCase(), 'They make 25% more'] : {
      trucks: ['4 more trucks', 'Free right away'], over: ['3 more overpasses', 'For busy crossings'], speed: ['Faster trucks', 'They all go 5% faster'],
      load: ['Quicker loading', 'Shorter stops everywhere'], yard: ['Bigger yards', s.region.bays ? '1 more truck for each building' : 'Room for 1 more truck']
    }[id];
  }
  var GIFT = {
    trucks: '<path d="M2 7h11v9H2zM13 10h5l3 3v3h-8z"/><circle cx="6.500" cy="18" r="2"/><circle cx="16.500" cy="18" r="2"/>', over: '',
    speed: '<path d="M4 17a8.500 8.500 0 1 1 16 0M12 15l4-5"/>', load: '<path d="M12 3v10M8 9.500 12 13.500 16 9.500M4 15v5h16v-5"/>', yard: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'
  };
  function gifts() {
    var box = $('gifts'); box.textContent = ''; gift = null;
    if (!s.due) return;
    box.hidden = false; $('again').textContent = 'Pick a reward';
    s.offers().forEach(function (id) {
      var b = make('button', '', box), w = giftWords(id), k = id.split(' ')[1]; b.type = 'button'; b.setAttribute('aria-pressed', false); b.dataset.gift = id;
      if (k) picto(KINDS[k].makes, b); else b.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (GIFT[id] || GLYPHS.overpass) + '</svg>');
      make('strong', w[0], b); make('span', w[1], b);
      b.addEventListener('click', function () {
        if (performance.now() - fresh.at < 600) return;
        gift = id; SOUND.tool(); $('again').textContent = 'Keep building';
        [].forEach.call(box.children, function (o) { o.setAttribute('aria-pressed', o === b); });
      });
    });
  }
  // A reward that is still waiting: the page was closed before one was picked, or the end screen came first.
  function reward() {
    state = 'paused'; SOUND.quiet(); picked = stroke = null; hover = -1; noteFor = 0; info(); fresh = { at: performance.now() };
    show('Pick a reward', 'For finishing the ' + s.region.tiles[s.tile() - 1].thing + '.', ''); $('keys').hidden = true; $('volume').hidden = true; $('leave').hidden = false; panel.classList.add('brief');
    gifts();
  }
  // Nothing goes on until one is picked. False while it isn't.
  function thank() {
    if (!s.due || newsAt > 0 || wonAt > 0) return true;
    if ($('gifts').hidden) { reward(); return false; }
    if (!gift) { $('gifts').firstChild.focus({ preventScroll: true }); panel.scrollTop = 0; return false; }
    s.take(gift); gift = null; SOUND.stage(); changed();
    if (s.due) { reward(); return false; }
    return true;
  }
  function resume() {
    if (online()) { TEAM.resume(); return; }
    if (fresh && performance.now() - fresh.at < 600) return; // So a tap meant for the map doesn't skip it.
    if (!thank()) return;
    if (fresh) { fresh = null; visit(); }
    state = 'playing'; panel.hidden = true; last = 0; canvas.focus({ preventScroll: true });
    if (unseen) { unseen = false; welcome(); }
    novelty();
  }
  // What is different from the fifth project on, once.
  function novelty() {
    if (!s.busyNow() || seen.busy) return;
    seen.busy = 1; state = 'paused'; SOUND.quiet(); fresh = { at: performance.now() };
    show('Two new things', 'You can’t lose. Take your time.', 'Got it'); $('keys').hidden = true; $('volume').hidden = true; panel.classList.add('brief');
    var box = $('news'); box.textContent = ''; box.hidden = false;
    [['Small yards', (s.region.bays ? 'Up to ' + s.bays() + ' trucks can work from each building, but only ' + s.yard() + ' can wait in its yard. Any more' : 'Each building has room for ' + s.yard() + ' waiting trucks. Any more') + ' line up on the road and block it. Tap a building to free the ones it can’t use.'],
      ['Towns keep ordering', 'Your newest places go on asking for goods. An order met in time brings people, and every third one ' + (s.region.bays ? 'a truck and an overpass.' : 'an overpass. Each brings a truck.') + ' A late one costs nothing.']].forEach(function (w) { var e = make('div', '', box); make('strong', w[0], e); make('p', w[1], e); });
  }
  // The land that opened with the last project.
  function welcome(done) { say(done || job().name, job().part ? job().hello : done ? 'New land: ' + job().name + '. ' + job().hello : 'New land. ' + job().hello, 8); visit(); }
  // The score is how many people live here. The busiest minute is for the player alone: the most loads dropped off in 60 seconds.
  function people(n) { return n.toLocaleString('en-US'); }
  function best(what, n) { var key = what + '-' + region.id, old = +read(key) || 0; if (n > old) write(key, n); return Math.max(n, old); }
  function tally() {
    var box = $('tally'), most = best('people', s.people()), peak = best('busiest', s.peak);
    function one(n, words, top) { var e = make('div', '', box); make('b', people(n), e); make('span', words + (top > n ? ' (best ' + people(top) + ')' : ''), e); }
    box.textContent = ''; box.hidden = false;
    one(s.people(), 'people', most); one(s.peak, 'loads in the busiest minute', peak);
  }
  function result(more) { return Object.assign({ grown: s.tile(), rank: s.rank(), people: people(s.people()), peak: people(s.peak), map: region.name, done: s.grand && region.grand.done }, more); }
  function store() { if (TEAM) { TEAM.store(); return; } if (s && state !== 'menu') { best('people', s.people()); best('busiest', s.peak); } putAway(); }
  function putAway() { if (s && (state === 'playing' || state === 'paused' || state === 'over')) write(saveKey(), JSON.stringify({ sim: s.save(), lesson: lesson, seen: seen, drops: drops.slice(-60) })); savedAt = clock; }

  var run = null, photo = null, starting = null;
  // The grand project is done. That is the win, and the map can still grow.
  function finish() {
    if (online()) { say(region.grand.won, 'Every truck goes faster now, and there is more land to build on.' + (region.near ? ' Keep trading until your neighbors finish too.' : ''), 8); visit(); return; }
    stats('end', 'won');
    state = 'over'; endedAt = performance.now(); SOUND.quiet(); picked = stroke = null; hover = -1; noteFor = 0; info();
    unseen = true;
    var next = nextMap();
    show(region.grand.won, region.name + ' did it, with ' + s.tile() + ' projects and ' + s.fleet() + ' trucks. They all go faster now, and there is more land to build on.', 'Keep building'); tally();
    if (next) $('more').textContent = 'Next: ' + next.name;
    $('leave').hidden = false; $('more').hidden = !next;
    run = result({ won: region.grand.won });
    store(); offer();
  }
  // The map goes on, so the score can go in the tables at any stop, and again later when it's higher.
  function offer() {
    SCORES.finish(s.people(), { more: true });
    var mine = run;
    $('share').hidden = false; photo = null;
    // Ready before it is asked for: phones only share straight from a tap.
    setTimeout(function () { if (!panel.hidden && run === mine) photo = picture(); }, 300);
  }
  // The whole map, whatever the player was looking at.
  function picture() {
    var keepView = view, keepBack = back, c = document.createElement('canvas'), x = c.getContext('2d'), b = D.bounds(s);
    c.width = 1200; c.height = 490;
    var k = Math.min(1160 / (b.x1 - b.x0), 365 / (b.y1 - b.back), 1.2);
    view = { k: k, dpr: 1, x: 600 - (b.x0 + b.x1) / 2 * k, y: 486 - b.y1 * k }; back = b.back; D.sharpen(k);
    paint(x, true);
    view = keepView; back = keepBack; D.sharpen(view.k * view.dpr);
    return SHARE.picture(c, { x: 0, y: 0, w: 1200, h: 490 }, run);
  }
  function go() {
    SOUND.wake();
    if (TEAM) { TEAM.go(); return; }
    if (state === 'paused') { resume(); return; }
    if (state === 'over') { if (performance.now() - endedAt < 500) return; started(true); resume(); return; }
    // Phones get the whole screen. A mouse needs no such thing.
    if (touch.matches && root.requestFullscreen && !document.fullscreenElement) try { root.requestFullscreen().catch(function () {}); } catch (e) {}
    begin(starting);
  }
  function onward() {
    if (state !== 'over' || performance.now() - endedAt < 500) return;
    SOUND.wake(); store(); pickMap(nextMap()); begin(kept());
  }
  function startOver() {
    var b = $('restart');
    if (state !== 'over' && !b.sure) { b.sure = true; b.textContent = 'Clear all roads?'; return; }
    SOUND.wake(); write(saveKey(), null); begin(null);
  }
  // Online, others are doing things while you read, so a message stays long enough to finish.
  function lasting(words, time) { time = time || 3.5; return online() ? Math.max(time + 3, 3 + words.length * 0.08) : time; }
  function say(title, words, time) {
    var m = [title, words, lasting(title + words, time)];
    if (online() && bannerFor > 0 && $('banner').firstChild.textContent !== title) { waiting = waiting.filter(function (o) { return o[0] !== title; }).concat([m]).slice(-3); return; }
    banner(m);
  }
  function banner(m) { $('banner').firstChild.textContent = m[0]; $('banner').lastChild.textContent = m[1]; $('banner').hidden = false; bannerFor = m[2]; }
  function unsay() { $('banner').hidden = true; bannerFor = 0; waiting = []; }
  function tell(words, time) { note = words; noteFor = lasting(words, time); info(); }

  // ---------- Heads-up display ----------

  function text(el, value) { if (el.textContent !== String(value)) el.textContent = value; }
  function make(tag, words, parent) { var e = document.createElement(tag); if (words) e.textContent = words; if (parent) parent.appendChild(e); return e; }
  function picto(name, parent) { var c = make('canvas', '', parent); c.width = c.height = 92; D.icon(c, name); c.setAttribute('aria-hidden', 'true'); return c; }

  function hud() {
    var g = s.stageNow(), site = s.buildings[s.site], key = s.stage;
    if (key !== goalKey) {
      goalKey = key; if (!away()) stats('reach', { level: key + 1, map: region.id }); $('needs').textContent = '';
      $('stage-name').textContent = (g.tile + 1) + ' ' + cap(job().thing) + ': ' + g.name.toLowerCase();
      Object.keys(g.needs).forEach(function (n) { var e = make('span', '', $('needs')); picto(n, e); make('b', '', e); e.title = GOODS[n].name; e.dataset.good = n; });
    }
    [].forEach.call($('needs').children, function (e) {
      var n = e.dataset.good, have = s.came(n);
      text(e.lastChild, have + '/' + g.needs[n]); e.className = have >= g.needs[n] ? 'done' : '';
    });
    text($('free'), s.free()); $('free').className = s.free() ? 'some' : '';
    var flow = Math.round(s.flow * 100); text($('flow'), flow + '%'); $('flow').className = flow < 70 ? 'slow' : '';
    text($('rank'), s.rank()); text($('grown'), people(s.people()));
    $('undo').disabled = !undo.length;
    var o = $('tool-overpass'); if (o) text(o.querySelector('small'), s.spare());
  }

  var GLYPHS = {
    look: '<path d="M12 4v16M4 12h16M12 4 9.5 6.500M12 4l2.500 2.500M12 20l-2.500-2.500M12 20l2.500-2.500M4 12l2.500-2.500M4 12l2.500 2.500M20 12l-2.500-2.500M20 12l-2.500 2.500"/>',
    road: '<path d="M8 3 4 21M16 3l4 18M12 4v3M12 10.500v3M12 17v3"/>',
    oneway: '<path d="M4 8h13M13 3.500 17.500 8 13 12.500M4 17h13M13 12.500 17.500 17 13 21.500"/>',
    overpass: '<path d="M2 15c4 0 5-7 10-7s6 7 10 7M12 13v8M9 21h6M12 2v2"/>',
    remove: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
    undo: '<path d="M8 5 3.500 9.500 8 14M4 9.500h10a5.500 5.500 0 0 1 0 11h-4"/>'
  };
  // Acts as the finger goes down: a phone can swallow the click of a tap that comes right after a swipe.
  function pressed(b, f) {
    b.addEventListener('pointerdown', function (e) { if (!e.button) f(); });
    b.addEventListener('click', function (e) { if (!e.detail) f(); }); // The keyboard.
  }
  function tools() {
    var box = $('tools'); box.textContent = '';
    TOOLS.concat([{ id: 'undo', name: 'Undo' }]).forEach(function (t, i) {
      var b = make('button', '', box); b.type = 'button'; b.id = t.id === 'undo' ? 'undo' : 'tool-' + t.id;
      b.innerHTML = (t.id === 'undo' ? '' : '<kbd>' + (i + 1) + '</kbd>') + '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + GLYPHS[t.id] + '</svg><span class="long">' + t.name + '</span><span class="short" aria-hidden="true">' + (t.short || t.name) + '</span>' + (t.id === 'overpass' ? '<small></small>' : '');
      b.hidden = t.id !== 'look' && t.id !== 'undo' && !s.unlocked(t.id);
      pressed(b, function () { if (t.id === 'undo') takeBack(); else choose(t.id); });
    });
  }
  function choose(id, quiet) {
    if (state !== 'playing' || $('tool-' + id).hidden || away() && id !== 'look') return;
    tool = id; stroke = null;
    TOOLS.forEach(function (t) { $('tool-' + t.id).setAttribute('aria-pressed', t.id === id); });
    if (!quiet) { picked = null; var l = current(); if (l && !l.ok) { noteFor = 0; info(); } else tell(TOOLS.filter(function (t) { return t.id === id; })[0].tip, 6); }
  }

  // ---------- Teaching, one step at a time ----------

  function find(kind) { return Object.keys(s.buildings).map(Number).filter(function (c) { return s.buildings[c].kind === kind; }); }
  function pairs(a, b) { var out = []; find(a).forEach(function (f) { s.options(f).forEach(function (o) { if (s.buildings[o.to].kind === b) out.push(o); }); }); return out; }
  function done(l) {
    if (l.built) return find(l.built).length > 0;
    if (l.road) return pairs(l.road[0], l.road[1]).some(function (o) { return o.road; });
    if (l.trucks) return !s.free() || pairs(l.trucks[0], l.trucks[1]).reduce(function (n, o) { return n + o.trucks; }, 0) >= l.trucks[2];
    return !!l.read;
  }
  function lessons() { return !away() && !wonAt && !newsAt && s.stageNow().lessons || []; }
  function current() { return lessons()[lesson] || null; }
  function teach() {
    var l = current(), was = lesson;
    while (l && done(l)) { l.read = false; lesson++; l = current(); }
    if (l && (was !== lesson || l !== teach.shown)) {
      teach.shown = l; infoKey = '';
      var p = points(l); if (p) goTo((p[0][0] + p[p.length - 1][0]) / 2, (p[0][1] + p[p.length - 1][1]) / 2);
      if (l.road && tool !== 'road') choose('road', true);
    }
  }
  function near(a, b) { // The closest pair of these two kinds.
    var best = null, least = 1e9;
    find(a).forEach(function (f) { find(b).forEach(function (t) { var p = middle(f), q = middle(t), d = Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]); if (d < least) { least = d; best = [f, t]; } }); });
    return best;
  }
  function points(l) {
    if (l.at) return [[l.at[0] + 0.5, l.at[1] + 0.5]];
    var n = l.road || l.trucks, p = n && near(n[0], n[1]);
    return p ? l.road ? p.map(middle) : [middle(p[0])] : null;
  }

  // ---------- The box that explains ----------

  // The lessons are written for a finger or a mouse. A controller has a button instead.
  function wording(w) {
    if (!pad) return w;
    var A = PADS[pad][0], B = PADS[pad][1];
    return w.replace('Drag to move the map.', 'Move the map with the right stick.').replace('Drag to draw a road. Slide back', 'Hold ' + A + ' and move to draw a road. Go back').replace('Or drag along it.', 'Or hold ' + A + ' and follow it.')
      .replace('Tap or drag over what you want to clear.', 'Press ' + A + ' on what you want to clear, or hold it and move.').replace('press on the camp and drag to', 'hold ' + A + ' on the camp and move to').replace('Draw a road from', 'Hold ' + A + ' to draw a road from').replace('Draw across', 'Hold ' + A + ' and go across')
      .replace(/\bTap\b/g, 'Press ' + A + ' on').replace(/\btap again\b/g, 'press again').replace(/\btap\b/g, 'press ' + A + ' on');
  }

  function rate(good) { var from = s.time - 60, n = drops.filter(function (d) { return d.good === good && d.time > from; }).length; return n * 60 / Math.min(60, Math.max(20, s.time)); }
  function progress() {
    var now = s.stageNow(), g = now.needs, left = 0, none = '';
    Object.keys(g).forEach(function (n) { var need = g[n] - s.came(n), r = rate(n); if (need <= 0) return; if (!r) none = none || GOODS[n].name; else left = Math.max(left, need / r); });
    if (!s.ways(s.site)) return 'No road to the ' + job().thing + ' yet. Draw one to the arrow.';
    if (none) return 'No ' + none.toLowerCase() + ' reaching the ' + job().thing + ' yet.';
    if (now.steady) {
      var beats = now.steady - (s.buildings[s.site].fed || 0), run = s.out();
      return run ? 'Waiting for ' + GOODS[run].name.toLowerCase() + '. ' + (short(run) || 'It carries on as soon as some comes.') : 'Uses ' + cost(g, now.steady) + ' every ' + SIM.BEAT + ' seconds. About ' + plural(Math.max(1, Math.round(beats * SIM.BEAT / 60)), 'minute') + ' to go.';
    }
    var m = Math.max(1, Math.round(left));
    return Object.keys(g).map(function (n) { return GOODS[n].name + ' ' + (Math.round(rate(n)) || 'under 1') + ' a minute'; }).join(', ') + '. About ' + plural(m, 'minute') + ' to go.';
  }
  var knots = { key: '', knot: null };
  function knot(c) { // Worked out once a second.
    var key = c + '/' + s.rev + '/' + s.trucks.length + '/' + (s.time | 0);
    if (key !== knots.key) knots = { key: key, knot: s.knot(c) };
    return knots.knot;
  }
  // What would help at this junction. Empty when nothing stands out.
  function remedy(c) {
    var k = knot(c);
    if (!k) return '';
    if (k.why === 'tight') return 'This loop is too small, so trucks fill it and block each other. A plain crossroads works better, or a bigger loop.';
    if (k.why === 'offset') return 'Many trucks come out of one side road and go into another across the way. Line the two up, so they cross straight.';
    return s.unlocked('overpass') ? 'Most trucks here go straight across, so an overpass would let them pass without waiting.' + (k.turns ? ' The ones that turn would need another way.' : '') : '';
  }
  function advice(c) { return c !== undefined && remedy(c) || (s.unlocked('overpass') ? 'Try another way round, a one-way loop or an overpass.' : s.unlocked('oneway') ? 'Try another way round, or a one-way loop.' : 'Try giving some of them another way round.'); }
  function reason(j) {
    if (j.why === 'gridlock') return 'Gridlock: trucks in a ring, each waiting for the next. They’re squeezing past slowly. ' + advice(j.cell);
    if (j.why === 'gate' && s.packed(s.buildings[j.cell])) return 'The yard at ' + the(j.cell) + ' is full, so ' + plural(j.count, 'truck') + ' wait on the road. ' + excess(j.cell);
    if (j.why === 'gate') return plural(j.count, 'truck') + ' waiting to get into ' + the(j.cell) + '. Each road in takes one truck at a time, so bring in another from a different side.';
    if (j.why === 'road') return 'A truck here has no road to where it’s going.';
    return plural(j.count, 'truck') + ' held up at this junction. Only trucks whose paths don’t cross can go at once. ' + advice(j.cell);
  }
  // Why a yard is full: trucks that can't unload what they brought, or more empty ones than there is to load.
  function excess(c) {
    var goods = {}, most = '';
    s.trucks.forEach(function (t) { if (t.at === c && t.dest === c && t.cargo && t.why === 'room') goods[t.cargo] = (goods[t.cargo] || 0) + 1; });
    Object.keys(goods).forEach(function (g) { if (!most || goods[g] > goods[most]) most = g; });
    return most ? 'It has all the ' + GOODS[most].name.toLowerCase() + ' it can hold: free some trucks, or help it use more.' : 'It has more trucks than it can load: free some, or help it make more.';
  }
  // What a finished place goes on ordering, if it does.
  function asking(c) { var w = s.buildings[c] && s.wants(s.buildings[c]); return w && w.left !== undefined ? GOODS[w.good].name.toLowerCase() : ''; }
  function order(c) {
    var w = s.wants(s.buildings[c]), m = Math.ceil((w.rest || w.left) / 60);
    if (w.rest) return 'It has its order, thank you! The next, for ' + w.need + ' ' + GOODS[w.good].name.toLowerCase() + ', starts in ' + (w.rest < 60 ? 'a minute' : m + ' minutes') + '.';
    return 'Wants ' + w.need + ' ' + GOODS[w.good].name.toLowerCase() + ' in the next ' + (w.left < 60 ? 'minute' : m + ' minutes') + ': ' + Math.min(w.have, w.need) + ' so far.';
  }
  // What a finished project is good for.
  function purpose(c) {
    if (s.region.tiles[s.siteOf(c)].grand) return 'Every truck on the map goes faster.';
    var p = DATA.PERKS[s.region.tiles[s.siteOf(c)].project] || {}, w = s.wants(s.buildings[c]);
    if (p.speed) return 'Trucks go faster on all of this land.';
    if (p.work) return 'Everything on this land works faster.';
    if (p.cross) return 'It directs the traffic, so trucks get through junctions on this land faster.';
    return w && w.left !== undefined ? '' : w ? 'It has an order: ' + w.need + ' ' + GOODS[w.good].name.toLowerCase() + ' for ' + w.trucks + ' more trucks. ' + w.have + ' so far.' : p.order ? 'It has all it needs. Thank you!' : '';
  }
  // Roads get a color for what uses them. Kept for a while after the last use, so a road doesn't flicker as trucks change their way.
  var colors = read('colors') !== 'off', tint = null, uses = null;
  function tints() {
    if (!colors || state === 'menu') { uses = null; return null; }
    var n = {}, key = s.rev + '/' + s.links.length;
    s.trucks.forEach(function (t) { if (!t.quit) n[t.haul] = 1; });
    key += '/' + Object.keys(n).join();
    if (uses && uses.sim === s && uses.key === key && s.time - uses.time < 3) return tint;
    if (!uses || uses.sim !== s || uses.key !== key) uses = { sim: s, key: key, last: [null, {}, {}, {}] };
    uses.time = s.time;
    var share = {}; // How many hauls use each way.
    s.hauls.forEach(function (h) {
      if (!n[h.id] || !s.buildings[h.to]) return;
      var K = KINDS[s.buildings[h.to].kind], last = uses.last[K.site || K.cross ? 2 : 1];
      var mine = {};
      [s.route(h.from, h.to), s.route(h.to, h.from)].forEach(function (way) {
        for (var i = 1; i < way.length; i++) { var d = s.heading(way[i - 1], way[i]); mine[way[i - 1] * 4 + d] = mine[way[i] * 4 + (d + 2) % 4] = 1; }
      });
      Object.keys(mine).forEach(function (k) { last[k] = s.time; if ((share[k] = (share[k] || 0) + 1) > 2) uses.last[3][k] = s.time; });
    });
    var at = new Uint8Array(s.links.length);
    [1, 2, 3].forEach(function (bit) { Object.keys(uses.last[bit]).forEach(function (k) { if (s.time - uses.last[bit][k] < 40) at[k] |= bit; }); });
    if (!tint || tint.at.join('') !== at.join('')) tint = { at: at, rev: (tint ? tint.rev : 0) + 1 };
    return tint;
  }
  function kind(c) { // What a road is for, in words.
    var t = tints(), k = c * 4;
    return t ? ['Unused road', 'Supply road', 'Project road', 'Main road'][t.at[k] | t.at[k + 1] | t.at[k + 2] | t.at[k + 3]] : '';
  }
  // The pause menu says what the colors mean, and turns them off.
  function legend() {
    var box = $('colors'); box.hidden = false; box.textContent = '';
    var b = make('button', 'Road colors: ' + (colors ? 'on' : 'off'), box); b.type = 'button'; b.className = 'quiet'; b.setAttribute('aria-pressed', colors);
    b.addEventListener('click', function () { recolor(); legend(); box.firstChild.focus({ preventScroll: true }); });
    var list = make('p', '', box); list.hidden = !colors;
    [['supply', 'To buildings'], ['project', 'To projects'], ['main', 'Shared: main road'], ['idle', 'Unused']].forEach(function (r) { var e = make('span', '', list); make('i', '', e).className = r[0]; e.appendChild(document.createTextNode(r[1])); });
  }
  function recolor() { colors = !colors; write('colors', colors ? 'on' : 'off'); infoKey = ''; }

  // Trucks to and from a building, or along a road: the ways they take, worked out once a second.
  var ways = { key: '', list: [] };
  function routes() {
    var c = picked && picked.cell;
    if (!(c >= 0) || state !== 'playing') return [];
    var key = c + '/' + s.rev + '/' + s.trucks.length + '/' + (s.time | 0);
    if (key !== ways.key) {
      ways.key = key; ways.list = [];
      if (s.buildings[c] || s.isRoad(c)) s.hauls.forEach(function (h) {
        if (!s.count(h) || s.buildings[c] && h.from !== c && h.to !== c) return;
        var there = s.route(h.from, h.to), back = s.route(h.to, h.from);
        if (s.buildings[c] || there.indexOf(c) >= 0 || back.indexOf(c) >= 0) ways.list.push({ good: h.good, there: there, back: back });
      });
    }
    return ways.list;
  }
  function carries() { var g = {}; routes().forEach(function (w) { g[w.good] = 1; }); g = Object.keys(g).map(function (k) { return GOODS[k].name.toLowerCase(); }); return g.length ? ' Carries ' + (g.length > 1 ? g.slice(0, -1).join(', ') + ' and ' : '') + g[g.length - 1] + '.' : ''; }
  // Trucks working from each building.
  function crews() {
    var n = {};
    s.trucks.forEach(function (t) { if (!t.quit) n[t.from] = (n[t.from] || 0) + 1; });
    return Object.keys(n).map(function (c) { return { cell: +c, n: n[c], full: !!s.region.bays && !s.takesMore(+c) }; });
  }
  // What the box says about the trucks that belong to a building, and those that bring it things.
  function working(c) {
    var out = 0, into = 0;
    s.trucks.forEach(function (t) { if (t.quit) return; if (t.from === c) out++; if (t.to === c) into++; });
    var K = KINDS[s.buildings[c].kind], full = K.makes && !s.takesMore(c);
    return (full ? ' All ' + out + ' of its trucks are out working. ' + another(K) : out ? ' ' + plural(out, 'truck') + (out > 1 ? ' work' : ' works') + ' from here' + (K.makes && s.region.bays ? ', and there is room for ' + s.takesMore(c) + ' more.' : '.') : '') + (into ? ' ' + plural(into, 'truck') + (into > 1 ? ' bring' : ' brings') + ' things here.' : '');
  }
  function another(K) { return 'To move more ' + GOODS[K.makes].name.toLowerCase() + ', ' + 'build another ' + K.name.toLowerCase() + '.'; }
  // What to do when everything that makes something has all its trucks.
  function short(good) { var k = Object.keys(KINDS).filter(function (k) { return KINDS[k].makes === good; })[0]; return s.region.bays && s.crowded(good) ? (find(k).length > 1 ? 'All your ' + many(KINDS[k].name).toLowerCase() + ' have' : 'Your ' + KINDS[k].name.toLowerCase() + ' has') + ' all the trucks allowed, so build another.' : ''; }
  function cost(needs, by) { var g = Object.keys(needs).map(function (k) { return needs[k] / (by || 1) + ' ' + GOODS[k].name.toLowerCase(); }); return g.slice(0, -1).join(', ') + ' and ' + g[g.length - 1]; }
  // Full because it isn't needed, not because of the roads.
  function enough(c) { return s.trucks.some(function (t) { return t.from === c && t.why === 'room'; }); }
  function status(c) {
    var b = s.buildings[c], K = KINDS[b.kind], st = s.status(b), stock = K.makes ? b.stock[K.makes] : 0;
    if (K.fixed) return TEAM.status(s, c);
    if (K.site) return c === s.site ? progress() : asking(c) ? order(c) + ' ' + purpose(c) : s.region.tiles[s.siteOf(c)].won + '. ' + purpose(c);
    if (K.cross) return 'Your own bridge. It has ' + Object.keys(b.needs).map(function (g) { return b.stock[g] + ' of ' + b.needs[g] + ' ' + GOODS[g].name.toLowerCase(); }).join(', ') + '.';
    var has = Object.keys(K.from || {}).map(function (g) { return b.stock[g] + ' ' + GOODS[g].name.toLowerCase(); }), out = stock + ' ' + GOODS[K.makes].name.toLowerCase() + ' ready.';
    if (st.state === 'empty') return 'Idle: no ' + GOODS[st.good].name.toLowerCase() + '. ' + out;
    if (st.state === 'full' && enough(c)) return 'Resting: there is enough ' + GOODS[K.makes].name.toLowerCase() + ' for now.';
    if (st.state === 'full') return 'Stopped: full of ' + GOODS[K.makes].name.toLowerCase() + '. Send more trucks, or clear their way.';
    return 'Working' + (s.rich(c) === K.makes ? ' fast: this is good land for it' : '') + '. ' + (has.length ? 'Has ' + has.join(' and ') + ', ' : '') + out;
  }
  function truckNews(t) {
    var words = t.cargo ? 'Taking ' + GOODS[t.cargo].name.toLowerCase() + ' to ' + the(t.dest) + '. ' : 'Empty, heading back to ' + the(t.dest) + '. ';
    if (!t.why) return words + 'On its way.';
    if (t.at >= 0 && !t.cur) return { load: 'Waiting at ' + the(t.at) + ' for ' + GOODS[t.good].name.toLowerCase() + '.', room: 'Waiting: ' + the(t.at) + ' is full.', road: 'Waiting: no road to ' + the(t.at === t.from ? t.to : t.from) + '.' }[t.why] || 'Waiting to pull out.';
    var f = s.front(t), ahead = f === t ? '' : 'In line. At the front: ';
    return words + ahead + ({ gate: 'waiting to get into ' + the(f.spot) + '.', road: 'no road to follow.', junction: 'waiting for a gap at the junction.', exit: 'the road past the junction is full.', ahead: 'waiting for the truck in front.' }[f.why] || 'moving up.');
  }

  function later(c) { var i = s.siteOf(c), t = s.region.tiles[i], all = job().parts || []; if (!t) t = all.filter(function (p) { return p.spot[0] + p.at[0] * s.region.tileW === c % s.W && p.spot[1] + p.at[1] * s.region.tileH === (c / s.W | 0); })[0]; return t ? 'The ' + t.thing + ' goes here, once the ' + job().thing + ' is done.' : 'Something goes here later.'; }
  function row(parent, o, here) { // here: the place the box is about.
    var e = make('div', '', parent); e.className = 'row';
    picto(o.good, e); make('span', here === o.to ? 'From ' + the(o.from) : nameOf(o.to) + (s.buildings[o.to].order && o.to !== s.site ? ' order' : ''), e);
    if (!o.road) { var w = make('em', o.there ? 'No way back' : o.back ? 'No way there' : o.trucks ? 'Road cut' : 'No road', e); if (!o.trucks) return; w.className = 'cut'; }
    var less = make('button', '−', e), n = make('b', String(o.trucks), e), more = make('button', '+', e);
    less.type = more.type = 'button'; less.setAttribute('aria-label', 'Fewer trucks to ' + the(o.to)); more.setAttribute('aria-label', 'More trucks to ' + the(o.to));
    less.disabled = !o.trucks; more.disabled = !s.free() || !o.road || !s.takesMore(o.from);
    less.addEventListener('click', function () { if (s.takeTruck(o.from, o.to, o.good)) { SOUND.tool(); changed(); } });
    more.addEventListener('click', function () { addTruck(o); });
    n.title = 'Trucks';
  }
  function addTruck(o) { if (s.addTruck(o.from, o.to, o.good)) {
    SOUND.truck(); changed();
    if (s.region.bays && !s.takesMore(o.from) && !seen.bays) { seen.bays = 1; tell('That’s all ' + s.bays() + ' trucks ' + the(o.from) + ' can take. ' + another(KINDS[s.buildings[o.from].kind]), 8); }
  } else { SOUND.no(); tell(s.free() && o.road && !s.takesMore(o.from) ? cap(the(o.from)) + ' has all ' + s.bays() + ' trucks it can take. ' + another(KINDS[s.buildings[o.from].kind]) : s.free() ? 'It needs a road first.' : 'No free trucks. Take one off another haul.'); } }
  // Where an order can come from: anywhere with trucks on it already, then the nearest, three at most.
  function suppliers(to) {
    var list = [];
    Object.keys(s.buildings).forEach(function (f) { s.options(+f).forEach(function (o) { if (o.to === to && (o.trucks || o.road)) list.push(o); }); });
    return list.sort(function (a, b) { return !!b.trucks - !!a.trucks || s.route(a.from, to).length - s.route(b.from, to).length; }).slice(0, 3);
  }
  function info() {
    if (state === 'menu') return;
    var l = current(), title = '', words = '', c = picked && picked.cell, rows = [], builds = [], key, pave = '', flip = '', send = '', plan = null, wide = null, down = null, more = [], thin = 0;
    if (picked && picked.truck) {
      var t = s.trucks.filter(function (t) { return t.id === picked.truck; })[0];
      if (!t) { picked = null; } else { title = 'Truck'; words = truckNews(t); }
    }
    if (picked && !picked.truck) {
      var j = jams.filter(function (j) { return j.cell === c; })[0] || s.jams().filter(function (j) { return j.cell === c; })[0];
      if (s.buildings[c]) { title = nameOf(c); words = j && j.why === 'gate' && j.count > 2 ? reason(j) : status(c) + working(c); rows = s.options(c).filter(function (o) { return !s.buildings[o.to].order || o.trucks || o.road; }).sort(function (a, b) { return (b.to === s.site) - (a.to === s.site); }); if (asking(c)) rows = suppliers(c); else if (!rows.length && KINDS[s.buildings[c].kind].makes) words += ' Nothing takes ' + GOODS[KINDS[s.buildings[c].kind].makes].name.toLowerCase() + ' yet.'; }
      else if (s.spot(c)) { title = SPOTS[s.spot(c)].name; builds = s.choices(c); words = s.spot(c) === 'site' ? later(c) : builds.length ? (s.rich(c) && KINDS[builds[0]].makes === s.rich(c) ? 'Good land for it, so it works faster here:' : 'Build here:') : { rock: 'Stone, once the ' + job().thing + ' needs it.', seam: 'Ore, once something needs steel.', dune: 'Sand, once something needs glass.', clay: 'Clay, once something needs brick.', field: 'Wheat, once something needs bread.', depot: 'A depot goes up here later.' }[s.spot(c)] || ''; }
      else if (s.water(c)) {
        title = 'Water'; plan = s.canBridge() && s.crossing(c);
        words = !s.canBridge() ? 'Finish a bridge for the map first. After that you can build your own.' : plan ? 'A bridge fits here. It takes ' + cost(s.price()) + ', brought by truck.' : 'Too wide for a bridge here. It can cross 3 tiles of water, straight from bank to bank.';
      }
      else if (s.isRoad(c)) { down = s.ownAt(c); title = down ? 'Your bridge' : s.over[c] ? 'Overpass' : s.junction(c) ? 'Junction' : s.ground[c] === 'm' && !s.over[c] ? s.gravel[c] ? 'Gravel road' : 'Muddy road' : s.fast(c) ? 'One-way road' : 'Road'; words = j ? reason(j) : s.over[c] ? 'Two roads, no turning, no waiting.' : s.junction(c) ? 'Trucks slow down and take turns here.' + (remedy(c) ? ' ' + remedy(c) : '') : s.mud(c) ? 'Trucks crawl through mud at half speed. Go around it, or lay gravel.' : s.gravel[c] && !s.over[c] ? 'No mud here now, so trucks keep their speed.' : s.fast(c) ? 'Both lanes run the same way, and trucks go faster.' : 'Clear road.'; words += carries(); if (/oad$/.test(title) && !s.mud(c) && !s.gravel[c] && kind(c)) title = s.fast(c) ? 'One-way ' + kind(c).toLowerCase() : kind(c); if (s.unlocked('overpass') && !away() && (s.over[c] || s.canOver(c) && s.spare() > 0)) flip = s.over[c] ? 'Make it a crossroads' : 'Make it an overpass (' + s.spare() + ' left)'; if (s.ground[c] === 'm' && !s.over[c] && (s.gravel[c] || s.loads() > 0)) pave = s.gravel[c] ? 'Take up the gravel' : 'Lay gravel (' + s.loads() + ' left)'; else if (s.mud(c)) words += ' All your gravel is in use.'; }
      else picked = null;
    }
    var inside = $('info').contains(document.activeElement);
    if (!picked) { words = noteFor > 0 ? note : l ? l.say : progress(); }
    else if (noteFor > 0) words = note;
    var ok = !picked && l && l.ok && noteFor <= 0;
    if (picked && s.buildings[c] && asking(c)) {
      if (rows.some(function (o) { return o.trucks; })) wide = null;
      else if (wide = s.supply(c)) wide = 'Send ' + plural(wide, 'truck');
      else if (noteFor <= 0) words += s.free() ? ' ' + (short(s.wants(s.buildings[c]).good) || 'Nowhere that makes it has a road here and back yet.') : ' No free trucks. Take some off another haul.';
    }
    thin = picked && s.buildings[c] && s.packed(s.buildings[c]) ? s.thin(c) : 0;
    if (picked && s.buildings[c] && s.buildings[c].kind === 'crossing') {
      var lacks = Object.keys(s.buildings[c].needs).filter(function (g) { return s.buildings[c].stock[g] < s.buildings[c].needs[g] && !s.trucks.some(function (t) { return t.to === c && t.good === g && !t.quit; }); });
      if (wide = s.supply(c)) wide = 'Send ' + plural(wide, 'truck');
      else if (lacks.length && noteFor <= 0) words += s.free() ? ' ' + (short(lacks[0]) || 'Nowhere that makes ' + GOODS[lacks[0]].name.toLowerCase() + ' has a road here and back yet.') : ' No free trucks. Take some off another haul.';
    }
    if (!picked && noteFor <= 0 && (send = s.moveOn()).n) send = 'Send ' + plural(send.n, 'truck') + (send.goods.length < 2 ? ' for ' + GOODS[send.goods[0]].name.toLowerCase() : ' to the ' + job().thing); else send = '';
    if (picked && s.buildings[c] && KINDS[s.buildings[c].kind].fixed && !away()) more = TEAM.actions(s, c);
    words = wording(words);
    key = [pad, title, words, ok, pave, flip, send, thin, plan && plan.join(), wide, !!down, more.map(function (m) { return m[0]; }).join(), builds.join(), c, rows.map(function (o) { return o.from + ' ' + o.to + ' ' + o.trucks + o.there + o.back; }).join(), s.free() > 0].join('|');
    if (key === infoKey) return;
    infoKey = key;
    // Rebuilding the buttons would lose the keyboard's place.
    var at = [].indexOf.call($('rows').querySelectorAll('button'), document.activeElement);
    $('name').textContent = title; $('head').hidden = !title; $('tip').textContent = words; $('info').classList.toggle('lesson', !picked && !!l && noteFor <= 0);
    var box = $('rows'); box.textContent = '';
    rows.forEach(function (o) { row(box, o, c); });
    builds.forEach(function (k) {
      var b = make('button', '', box); b.type = 'button'; b.className = 'build'; picto(KINDS[k].makes, b); make('span', KINDS[k].name, b);
      b.addEventListener('click', function () { build(k, c); });
    });
    function act(label, f) { var b = make('button', label, box); b.type = 'button'; b.className = 'build'; b.addEventListener('click', f); }
    if (pave) act(pave, function () { if (did(s.pave(c))) { SOUND.road(4); buzz(); changed(); } });
    if (flip) act(flip, function () { if (did(s.overpass(c))) { SOUND.build(); buzz(); noteFor = 0; changed(); cutOff(); } });
    if (plan) act('Build a bridge', function () { if (did(s.bridge(plan))) { SOUND.build(); buzz(); picked = { cell: plan[1] }; noteFor = 0; changed(); } });
    if (wide) act(wide, function () { var was = s.design(); if (s.supply(c, true)) { did(was); SOUND.truck(); buzz(); changed(); } });
    if (thin) act('Free ' + plural(thin, 'waiting truck'), function () { var was = s.design(); if (s.thin(c, true)) { did(was); SOUND.tool(); buzz(); changed(); } });
    if (down) act('Take down the bridge', function () { var was = s.design(); s.unbridge(down); s.mend(); did(was); SOUND.remove(); picked = null; changed(); cutOff(); });
    more.forEach(function (m) { act(m[0], function () { if (m[1]()) { SOUND.tool(); buzz(); } else SOUND.no(); changed(); }); });
    if (send) act(send, function () { var was = s.design(); if (s.moveOn(true).n) { did(was); SOUND.truck(); buzz(); changed(); } });
    if (ok) { var b = make('button', 'Got it', box); if (pad) make('kbd', PADS[pad][1], b); b.type = 'button'; b.className = 'build'; b.addEventListener('click', function () { l.read = true; teach(); infoKey = ''; info(); }); }
    $('scrap').hidden = !picked || !s.buildings[c] || s.buildings[c].kind === 'site' || !!KINDS[s.buildings[c].kind].fixed;
    if (at >= 0) { var list = box.querySelectorAll('button'), next = list[Math.min(at, list.length - 1)]; if (next && next.disabled && pad) next = next.parentElement.querySelector('button:not(:disabled)') || $('close'); if (next && !next.disabled) next.focus(); else canvas.focus({ preventScroll: true }); }
    // The box closed, or its last button went: back to the map.
    else if (pad && inside && state === 'playing' && !document.activeElement.getClientRects().length) canvas.focus({ preventScroll: true });
  }

  // ---------- Playing ----------

  function changed() { teach(); infoKey = ''; info(); hud(); store(); }
  function did(before) { if (!before) return false; if (online()) TEAM.did(before); undo.push(before); if (undo.length > 60) undo.shift(); return true; }
  function takeBack() {
    if (!undo.length || state !== 'playing' || away()) return;
    s.restore(undo.pop()); SOUND.remove(); stroke = null; changed();
  }
  function build(kind, c) {
    var was = s.design();
    if (!s.build(kind, c)) { SOUND.no(); return; }
    did(was); SOUND.build(); buzz();
    var p = middle(c); for (var i = 0; i < 10; i++) puff(p[0] + Math.random() - 0.5, p[1] + Math.random() - 0.5, 1.3);
    changed();
  }
  function clear(cells) {
    if (cells.length === 1 && s.buildings[cells[0]] && s.buildings[cells[0]].kind === 'site') { tell(cap(the(cells[0])) + ' stays.'); SOUND.no(); return; }
    if (!did(cells.length > 1 ? s.rub(cells) : s.remove(cells))) { SOUND.no(); return; }
    SOUND.remove(); if (picked && !picked.truck && !s.isRoad(picked.cell) && cells.indexOf(picked.cell) >= 0) picked = null;
    changed(); cutOff();
  }
  // Warn when a change leaves trucks without a road.
  function cutOff() {
    Object.keys(s.buildings).some(function (c) { return s.options(+c).some(function (o) {
      if (!o.trucks || o.road) return false;
      tell(GOODS[o.good].name + ' trucks have no road ' + (s.leave(o.from, o.to) < 0 ? 'to ' + the(o.to) : 'back from ' + the(o.to)) + ' now.', 6); return true;
    }); });
  }
  function buzz() { if (touch.matches && navigator.vibrate) navigator.vibrate(12); }

  // One tap, or Enter on the keyboard.
  function tap(c, x, y) {
    if (online() && TEAM.tap(c)) return;
    if (c >= 0 && s.locked(c)) { picked = null; tell(s.zone[c] === s.tile() + 1 ? 'This land opens when the ' + job().thing + ' is done.' : 'This land opens later.', 4); return; }
    if (c < 0) { picked = null; noteFor = 0; info(); return; }
    if (tool === 'oneway' && s.isRoad(c)) {
      if (s.onSpan(c)) { tell(s.ground[c - 1] === '~' || s.ground[c + 1] === '~' ? 'The bridge stays two-way. It’s the only way over the river.' : 'The pass stays two-way. It’s the only way through the mountains.'); SOUND.no(); return; }
      if (s.junction(c)) { tell('That’s a junction. Tap the road between two of them.'); SOUND.no(); return; }
      if (did(s.turn(c))) { SOUND.tool(); buzz(); picked = null; noteFor = 0; changed(); cutOff(); }
      return;
    }
    if (tool === 'overpass' && s.isRoad(c)) {
      if (did(s.overpass(c))) { SOUND.build(); buzz(); noteFor = 0; changed(); cutOff(); } else { tell(s.canOver(c) ? 'All ' + s.overs() + ' overpasses are in use.' : 'An overpass needs two roads crossing straight over each other.'); SOUND.no(); }
      return;
    }
    // Only roads go at a tap. A building opens its box, which has its own Remove button.
    if (tool === 'remove' && s.isRoad(c)) { clear([c]); return; }
    noteFor = 0;
    if (s.ground[c] === 'm' && !s.isRoad(c)) { picked = null; tell('Mud. A road here is slow until it has gravel.', 4); return; }
    if (x !== undefined && !s.spot(c)) {
      var best = touch.matches ? 24 : 16, hit = 0;
      s.trucks.forEach(function (t) { var b = bodies[t.id]; if (!b || !t.cur || t.gate) return; var p = toScreen(b.u, b.v, 0.15), d = Math.hypot(p[0] - x, p[1] - y); if (d < best) { best = d; hit = t.id; } });
      if (hit && !(s.junction(c) && jams.some(function (j) { return j.cell === c; }))) { picked = { truck: hit }; info(); return; }
    }
    picked = s.spot(c) || s.isRoad(c) || s.water(c) ? picked && picked.cell === c ? null : { cell: c } : null;
    info();
    if (picked && s.spot(c)) { var m = middle(c); goTo(m[0], m[1]); }
  }

  // The line being drawn. It follows the finger, goes around what's in the way, and shortens when it slides back.
  function start(c) {
    stroke = { tool: tool, cells: c >= 0 && (tool === 'remove' || s.passable(c)) ? [c] : [], moved: false };
    if (picked && picked.cell !== c) { picked = null; info(); }
  }
  function along(a, b) { // Following road that is there already.
    var from = {}, list = [a]; from[a] = -1;
    while (list.length) { var c = list.shift(); if (c === b) break; for (var d = 0; d < 4; d++) { var n = s.next(c, d); if (n >= 0 && s.link(c, d) && from[n] === undefined && (s.open(n) || n === b)) { from[n] = c; list.push(n); } } }
    var out = []; if (from[b] === undefined) return out;
    for (c = b; c !== a; c = from[c]) out.unshift(c);
    return out.length < 9 ? out : [];
  }
  // Going straight over water to the far bank plans a bridge. The finger may land a tile to the side.
  function over(a, c) {
    if (!stroke.wet || !s.canBridge() || !s.open(c)) return null;
    var best = null, least = 3, u = middle(c);
    for (var d = 0; d < 4; d++) { var g = s.gap(a, d); if (!g) continue; var m = middle(g[g.length - 1]), far = Math.abs(m[0] - u[0]) + Math.abs(m[1] - u[1]); if (far < least) { least = far; best = { cells: g, d: d }; } }
    if (!best) return null;
    var end = best.cells[best.cells.length - 1], out = best.cells.slice(1);
    if (s.ground[end] === '-') out.push(end = s.next(end, best.d)); // Trees on the bank: straight on through.
    return out.concat(c === end || out.indexOf(c) >= 0 ? [] : s.trace(end, c));
  }
  function extend(c) {
    var line = stroke.cells, n = line.length;
    if (c >= 0 && n && s.water(c) && (stroke.tool === 'road' || stroke.tool === 'overpass')) {
      if (!stroke.wet && s.canBridge() && !seen.span) { seen.span = 1; tell('Go straight to the far bank and let go to plan a bridge there.', 5); }
      stroke.wet = true; return;
    }
    if (c < 0 || !n && !s.passable(c)) return;
    if (!n) { line.push(c); return; }
    if (c === line[n - 1]) return;
    if (!stroke.moved && !online()) unsay();
    stroke.moved = true;
    var back = line.indexOf(c);
    if (back >= 0) { line.length = back + 1; return; }
    if (stroke.tool === 'remove') { // A quick finger skips tiles, so fill in the road between when it is straight.
      var gap = along(line[n - 1], c), p = middle(line[n - 1]), q = middle(c);
      if (gap.length === Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1])) gap.forEach(function (g) { if (line.indexOf(g) < 0) line.push(g); }); else line.push(c);
      return;
    }
    var leap = stroke.tool === 'oneway' ? null : over(line[n - 1], c); stroke.wet = false;
    var way = leap || (stroke.tool === 'oneway' ? along(line[n - 1], c) : s.trace(line[n - 1], c, n > 1 ? s.heading(line[n - 2], line[n - 1]) : undefined));
    way.forEach(function (p) { var i = line.indexOf(p); if (i >= 0) line.length = i + 1; else line.push(p); });
    if (!seen.join && stroke.tool !== 'oneway' && !current() && !online() && s.plan(line, stroke.tool === 'overpass').joins.length) { seen.join = 1; tell('A dot marks where this joins another road. Trucks take turns there.' + (s.unlocked('overpass') ? ' To go over instead, use Overpass.' : ''), 6); }
  }
  function commit() {
    var k = stroke; stroke = null;
    if (!k || k.cells.length < 2 && k.tool !== 'remove') return;
    if (k.tool === 'remove') { clear(k.cells.filter(function (c) { return s.isRoad(c); })); return; }
    if (k.tool === 'oneway') { if (did(s.direct(k.cells))) { SOUND.tool(); buzz(); noteFor = 0; changed(); cutOff(); } return; }
    var spare = s.spare(), sites = s.own.length;
    if (!did(s.draw(k.cells, k.tool === 'overpass'))) { SOUND.no(); return; }
    SOUND.road(k.cells.length); buzz(); noteFor = 0;
    k.cells.forEach(function (c) { var p = middle(c); puff(p[0], p[1], 1); });
    changed();
    if (s.own.length > sites) { var o = s.own[s.own.length - 1]; picked = { cell: o.cells[1] }; info(); return; }
    if (k.tool === 'overpass' && s.spare() === spare) tell('Roads joined. To go over one, cross it straight.');
  }

  function puff(u, v, size) { if (puffs.length < 90) puffs.push({ u: u, v: v, r: (2 + Math.random() * 2.5) * size, age: 0 }); }

  function news() {
    s.events.splice(0).forEach(function (e) {
      if (e.type === 'drop' && e.cell === s.site) { drops.push({ good: e.good, time: s.time }); if (drops.length > 400) drops.shift(); SOUND.drop(e.good); }
      else if (e.type === 'tow') { SOUND.tow(); for (var i = 0; i < 4; i++) puff(e.x, e.y, 1.4); if (state === 'playing' && !picked) tell('A truck lost its road and was towed home.'); }
      else if (e.type === 'gridlock' && !seen.gridlock && !picked && state === 'playing') { seen.gridlock = 1; tell('Gridlock! Trucks in a ring, each waiting for the next. They will squeeze past, slowly. ' + advice(), 9); }
      else if (e.type === 'asks' || e.type === 'late' || e.type === 'order' && e.again) {
        var am = middle(e.cell);
        if (e.type === 'order') SOUND.stage();
        pops.push({ u: am[0], v: am[1], text: e.type === 'asks' ? 'New order' : e.type === 'late' ? 'Too late' : e.over ? (s.region.bays && e.trucks ? '+1 truck, +1 overpass' : '+1 overpass') : e.trucks ? '+' + plural(e.trucks, 'truck') : 'Thank you!', age: 0 });
        if (e.type === 'late' && !seen.late && !picked && state === 'playing') { seen.late = 1; tell(cap(the(e.cell)) + ' didn’t get its order in time. Nothing is lost, and the next one is smaller.', 7); }
        if (e.type === 'order') changed();
      }
      else if (e.type === 'order') { var om = middle(e.cell); SOUND.stage(); pops.push({ u: om[0], v: om[1], text: '+' + e.trucks + ' trucks', age: 0 }); if (state === 'playing') say(nameOf(e.cell) + ' order done', '+' + e.trucks + ' trucks, and more people move in.', 4); changed(); store(); }
      else if (e.type === 'bridged') { var bm = middle(e.cell); SOUND.stage(); for (var bn = 0; bn < 14; bn++) puff(bm[0] + Math.random() - 0.5, bm[1] + Math.random() - 0.5, 1.4); if (picked && picked.cell === e.cell) picked = null; if (state === 'playing') say('Your bridge is open', 'Trucks can cross both ways.', 4); changed(); }
      else if (e.type === 'stage') {
        lesson = 0; lessons().forEach(function (l) { l.read = false; }); tools(); choose(tool, true); picked = null; stroke = null; noteFor = 0; SOUND.stage();
        say(s.region.stages[s.stage - 1].name + ' done', (s.stageNow().trucks ? '+' + s.stageNow().trucks + ' trucks. ' : '') + 'Next: ' + s.stageNow().name.toLowerCase() + '.', 4); changed();
      }
      else if (e.type === 'tile') {
        var was = s.region.tiles[s.tile() - 1], p = D.plot(s, s.tile()), done = was.grand; store(); // At once, so a page closed now doesn't lose anyone.
        // The map may be wider now, so tiles have new numbers.
        hover = -1; aim = null; grip = -1; queues = {}; stopped = {}; jams = []; undo = []; drops = [];
        lesson = 0; picked = stroke = null; noteFor = 0; s.stageNow().lessons.forEach(function (l) { l.read = false; }); tools(); choose(tool, true); SOUND.won();
        if (was.project === 'bridge' || was.project === 'pass') { crossing = 0; crossed = s.tile() - 1; }
        if (!job().part) for (var k = 0; k < 40; k++) puff(p[0] + Math.random() * (p[2] - p[0]), p[1] + Math.random() * (p[3] - p[1]), 2);
        // The grand project is done: the end screen comes first, and the new land after it.
        say(was.won + '!', was.cheer, 4);
        up = e.trucks || 0; if (done) return;
        changed(); newsAt = 2.4;
      }
      else if (e.type === 'traded' || e.type === 'rail' || e.type === 'depots' || e.type === 'finale') TEAM.news(e);
      else if (e.type === 'won') {
        wonAt = 4.5; changed(); store();
      }
    });
  }

  function watch(dt) {
    // Say why a building has stopped once it has been so for a while, not at every blink.
    Object.keys(s.buildings).forEach(function (c) {
      var st = s.status(s.buildings[c]); if (st.state === 'full' && enough(+c)) st = { state: 'enough' }; var key = st.state + (st.good || ''), was = stopped[c];
      if (!was || was.key !== key) stopped[c] = { key: key, state: st.state, good: st.good, since: s.time };
    });
    // A line that creeps forward is still a jam, so count over a few seconds.
    var now = {};
    s.jams().forEach(function (j) { now[j.cell] = j; });
    Object.keys(now).concat(Object.keys(queues)).forEach(function (c) {
      var q = queues[c] = queues[c] || { cell: +c, level: 0, tick: -1 }, j = now[c];
      if (q.tick === s.tick) return;
      q.tick = s.tick; q.level += ((j ? j.count : 0) - q.level) * 0.14 * Math.min(2, speed); if (j) q.why = j.why;
      if (q.level < 0.2) delete queues[c];
    });
    jams = Object.keys(queues).map(function (c) { return queues[c]; }).filter(function (q) { return q.level > (q.shown ? 1.4 : 2) || q.why === 'gridlock' && now[q.cell]; });
    Object.keys(queues).forEach(function (c) { queues[c].shown = jams.indexOf(queues[c]) >= 0; });
    jams.forEach(function (q) { q.count = Math.max(2, Math.round(q.level)); });
    var worst = jams.reduce(function (a, b) { return !a || b.count > a.count ? b : a; }, null);
    var full;
    if (worst && worst.count > 4) SOUND.honk();
    if (tint && tint.at.some(Number) && !seen.colors && noteFor <= 0 && !current() && !picked && !online()) { seen.colors = 1; tell('Roads show what uses them: blue-gray supplies buildings, gold goes to projects, dark is a shared main road. You can turn this off in the pause menu.', 11); }
    if (worst && worst.count > 2 && !seen[full = worst.why === 'gate' && s.packed(s.buildings[worst.cell]) ? 'yard' : worst.why] && noteFor <= 0 && !current() && !picked) { seen[full] = 1; tell(reason(worst), 10); }
    info();
  }

  var watched = 0;
  function update(dt) {
    if (online()) TEAM.run(dt);
    else {
      owed += dt * speed;
      for (var n = 0; owed > STEP && n < 12; n++) { s.step(); owed -= STEP; news(); }
      if (n === 12) owed = 0;
    }
    if (state !== 'playing' && state !== 'menu') return;
    if ((watched += dt) > 0.25) { watched = 0; if (state !== 'menu') { watch(); teach(); } else s.events.length = 0; }
    if (state === 'menu') return;
    SOUND.frame(s.trucks.filter(function (t) { return t.q.length; }).length);
    if (bannerFor > 0 && (bannerFor -= dt) <= 0) { if (waiting.length) banner(waiting.shift()); else $('banner').hidden = true; }
    if (noteFor > 0 && (noteFor -= dt) <= 0) info();
    if (clock - savedAt > 5) store();
    if (wonAt > 0 && (wonAt -= dt) <= 0) { wonAt = 0; finish(); }
    if (newsAt > 0 && (newsAt -= dt) <= 0) { if (stroke || pan) newsAt = 0.2; else { newsAt = 0; if (online()) welcome(s.region.tiles[s.tile() - 1].won); else milestone(); } }
    hud();
    // Drawing near the edge of a zoomed map moves it along.
    if (stroke && stroke.x !== undefined && stroke.moved) {
      var e = 24, mx = stroke.x < e ? 1 : stroke.x > root.clientWidth - e ? -1 : 0, my = stroke.y < room.top + 6 ? 1 : stroke.y > Math.min(room.bottom + 60, root.clientHeight - e) ? -1 : 0, ox = view.x, oy = view.y;
      if (mx || my) { view.x += mx * 260 * dt; view.y += my * 200 * dt; keep(); if (ox !== view.x || oy !== view.y) extend(cellAt(stroke.x, stroke.y)); }
    }
  }

  // ---------- Drawing ----------

  function rounded(c, cells) { c.beginPath(); cells.forEach(function (n) { var p = middle(n); c.lineTo(p[0], p[1]); }); if (cells.length === 1) { var p = middle(cells[0]); c.lineTo(p[0] + 0.01, p[1]); } }
  function paint(target, plain) {
    var list = [], from = s.sites[crossed] || s.sites[0], down = (s.region.tiles[crossed] || {}).down, bx = from % s.W, by = (from / s.W) | 0, g = s.stageNow().needs, part = 0, n;
    s.trucks.forEach(function (t) { var b = bodies[t.id]; if (b && t.cur && !t.gate) list.push({ t: t, u: b.u, v: b.v, angle: b.a, moving: t.q.length && !still.matches, fade: b.f }); });
    if (crossing >= 0) for (n = 0; n < 3; n++) { // Three trucks over the finished bridge.
      var v = by + 0.3 - (crossing - n * 0.8), end = by - 2.9;
      if (down && v < by + 0.3 && v > end) list.push({ t: { id: n, cargo: '', good: '' }, u: bx + 0.28, v: 2 * by + 1 - v, angle: Math.PI / 2, moving: true, fade: Math.min(1, (v - end) * 3), h: 0.02, d: bx + by + 1.2 + n * 0.01 });
      else if (v < by + 0.3 && v > end) list.push({ t: { id: n, cargo: '', good: '' }, u: bx + 0.72, v: v, angle: -Math.PI / 2, moving: true, fade: Math.min(1, (v - end) * 3), h: 0.02, d: bx + by - 0.4 + n * 0.01 });
    }
    Object.keys(g).forEach(function (k) { part += s.came(k) / g[k] / Object.keys(g).length; });
    var past = 0, parts = s.region.tiles.map(function (t, i) { var all = t.stages.length, up = t.stages.filter(function (g) { return !g.steady; }).length, n = state === 'menu' || i < s.tile() ? up : Math.min(up, s.stage - past + part); past += all; return n / up * D.parts(t.project); }); // Kept supplied, it stands finished already.
    var l = state === 'playing' && !plain && !stroke && !picked ? current() : null, at = l && points(l);
    // Nothing can get to what is being built until a road does, so show where it is.
    if (!at && state === 'playing' && !plain && !stroke && !s.ways(s.site)) at = [middle(s.site)];
    D.frame(target, s, {
      tint: plain ? null : tints(),
      view: view, clock: clock, rail: TEAM ? TEAM.rail(s) : 0, still: still.matches, trucks: list, puffs: plain ? [] : puffs, pops: pops, picked: picked, built: parts, lock: !plain, horizon: horizon(), high: plain ? 108 : peaks(),
      jams: plain || state === 'menu' ? [] : jams,
      crews: plain || state === 'menu' ? [] : crews(),
      signs: plain || state === 'menu' ? [] : Object.keys(stopped).filter(function (c) { return s.buildings[c] && /empty|full/.test(stopped[c].state) && s.time - stopped[c].since > 2.5; }).map(function (c) { return { cell: +c, state: stopped[c].state, good: stopped[c].good, high: 1.05 }; }).concat(orders()),
      under: plain ? null : function (c) {
        c.lineCap = c.lineJoin = 'round';
        if (picked && picked.cell >= 0) { var p = middle(picked.cell); c.strokeStyle = INK; c.lineWidth = 0.08; c.strokeRect(p[0] - 0.47, p[1] - 0.47, 0.94, 0.94); }
        routes().forEach(function (w) {
          [[INK, 0.3], [GOODS[w.good].color, 0.2]].forEach(function (l) {
            c.strokeStyle = l[0]; c.lineWidth = l[1]; c.globalAlpha = 0.85;
            [w.there, w.back].forEach(function (way) {
              if (way.length < 2) return;
              c.beginPath(); // On the side of the road the trucks use.
              way.forEach(function (n, i) { var p = middle(n), a = middle(way[Math.max(0, i - 1)]), b = middle(way[Math.min(way.length - 1, i + 1)]), dx = Math.sign(b[0] - a[0]), dy = Math.sign(b[1] - a[1]); c.lineTo(p[0] - dy * 0.22, p[1] + dx * 0.22); });
              c.stroke();
            });
          });
          c.globalAlpha = 1;
        });
        if (online()) TEAM.under(c);
        var plan = picked && s.water(picked.cell) && s.canBridge() && s.crossing(picked.cell);
        if (plan) { rounded(c, plan); c.strokeStyle = INK; c.lineWidth = 0.7; c.stroke(); rounded(c, plan); c.strokeStyle = '#E0A23A'; c.lineWidth = 0.54; c.stroke(); }
        if (stroke && stroke.cells.length && stroke.tool !== 'remove') {
          rounded(c, stroke.cells); c.strokeStyle = INK; c.lineWidth = 0.7; c.stroke();
          rounded(c, stroke.cells); c.strokeStyle = stroke.tool === 'road' ? CREAM : '#E0A23A'; c.lineWidth = 0.54; c.stroke();
          if (stroke.tool !== 'oneway') {
            var does = s.plan(stroke.cells, stroke.tool === 'overpass');
            does.joins.forEach(function (n) { var p = middle(n); [[INK, 0.42], [CREAM, 0.33], ['#A9672F', 0.18]].forEach(function (r) { c.beginPath(); c.arc(p[0], p[1], r[1], 0, 7); c.fillStyle = r[0]; c.fill(); }); });
            does.overs.forEach(function (n) { // Two rails: it goes over here.
              var p = middle(n), i = stroke.cells.indexOf(n), flat = s.heading(stroke.cells[i - 1], n) % 2 === 0;
              c.strokeStyle = INK; c.lineWidth = 0.14; c.beginPath();
              [-0.4, 0.4].forEach(function (w) { c.moveTo(p[0] + (flat ? -0.5 : w), p[1] + (flat ? w : -0.5)); c.lineTo(p[0] + (flat ? 0.5 : w), p[1] + (flat ? w : 0.5)); }); c.stroke();
            });
          }
        }
      },
      above: plain ? null : function (c) {
        if (stroke && stroke.tool === 'remove') s.rubbed(stroke.cells).forEach(function (r) { // Only what will go.
          if (!r.arms) { fill(c, r.c, 'rgba(163,53,42,.55)'); return; }
          var m = middle(r.c);
          r.arms.forEach(function (d) {
            var x = SIM.DX[d], y = SIM.DY[d]; c.beginPath();
            [[0.2, -0.45], [0.5, -0.45], [0.5, 0.45], [0.2, 0.45]].forEach(function (k) { var q = D.project(m[0] + x * k[0] - y * k[1], m[1] + y * k[0] + x * k[1]); c.lineTo(q[0], q[1]); });
            c.closePath(); c.fillStyle = 'rgba(163,53,42,.75)'; c.fill();
          });
        });
        if (hover >= 0 && state === 'playing' && (keys || !stroke)) { fill(c, hover, 'rgba(251,246,234,.22)'); c.strokeStyle = tool === 'remove' ? RED : INK; c.lineWidth = 2; c.stroke(); }
        if (aim && state === 'playing' && !inBox()) { var q = D.project(aim[0], aim[1]), z = Math.max(1, 0.8 / view.k); c.fillStyle = CREAM; c.strokeStyle = tool === 'remove' ? RED : INK; c.lineWidth = 3 * z; c.beginPath(); c.arc(q[0], q[1], (grip >= 0 ? 6 : 8) * z, 0, 7); c.fill(); c.stroke(); }
        if (stroke && stroke.cells.length > 1 && stroke.tool !== 'remove') { fill(c, stroke.cells[stroke.cells.length - 1], 'rgba(251,246,234,.35)'); c.strokeStyle = INK; c.lineWidth = 2.5; c.stroke(); }
        if (online()) TEAM.above(c);
        if (at) pointer(c, at, l);
      }
    });
  }
  // The places that order, with how much of it has come. A mark if no truck is bringing any.
  function orders() {
    var out = state === 'playing' && !newsAt && s.out();
    return (out ? [{ cell: s.site, state: 'empty', good: out, high: 1.05 }] : []).concat(Object.keys(s.buildings).filter(function (c) { return asking(+c) && !s.wants(s.buildings[c]).rest; }).map(function (c) {
      var w = s.wants(s.buildings[c]);
      return { cell: +c, state: 'order', good: w.good, part: Math.min(1, w.have / w.need), alone: !s.trucks.some(function (t) { return t.to === +c && !t.quit; }), high: 1.05 };
    }));
  }
  function fill(c, n, color) { var q = D.tile(n, s.W); c.fillStyle = color; c.beginPath(); q.forEach(function (p) { c.lineTo(p[0], p[1]); }); c.closePath(); c.fill(); }
  // Shows where the lesson is about: a bouncing arrow, or a finger that draws the road.
  function pointer(c, at, l) {
    var f = still.matches ? 0.5 : clock * 0.55 % 1, k = Math.max(1, 0.8 / view.k), a = D.project(at[0][0], at[0][1]);
    if (at.length > 1) {
      var b = D.project(at[1][0], at[1][1]), m = Math.min(1, f * 1.35), x = a[0] + (b[0] - a[0]) * m, y = a[1] + (b[1] - a[1]) * m;
      c.setLineDash([2, 9]); c.lineCap = 'round'; c.strokeStyle = INK; c.lineWidth = 4; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(x, y); c.stroke(); c.setLineDash([]);
      [a, b].forEach(function (p) { c.strokeStyle = CREAM; c.lineWidth = 5; c.beginPath(); c.ellipse(p[0], p[1], 34, 20, 0, 0, 7); c.stroke(); c.strokeStyle = INK; c.lineWidth = 2.5; c.stroke(); });
      c.fillStyle = CREAM; c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.arc(x, y, 9 * k, 0, 7); c.fill(); c.stroke();
      return;
    }
    var y0 = a[1] - 58 - (still.matches ? 0 : Math.abs(Math.sin(clock * 4)) * 9);
    c.save(); c.translate(a[0], y0); c.scale(k, k); c.fillStyle = '#C9602B'; c.strokeStyle = CREAM; c.lineWidth = 5; c.lineJoin = 'round';
    c.beginPath(); [[-6, -26], [6, -26], [6, -8], [15, -8], [0, 9], [-15, -8], [-6, -8]].forEach(function (p) { c.lineTo(p[0], p[1]); }); c.closePath(); c.stroke(); c.fill(); c.restore();
  }

  // Tiles are smaller than a fingertip on a phone, so drawing shows a close-up above the finger. From Hold the Pass.
  function lens() {
    if (!stroke || stroke.x === undefined || !stroke.finger || !stroke.moved && clock - stroke.at < 0.25 || 64 * view.k > 90) return;
    var x = stroke.x, y = stroke.y, r = 50, big = 1.8, cx = clamp(x, room.left + r, room.right - r), cy = y - r - 58;
    if (cy < r + 6) { cy = Math.max(r + 6, y); cx = x > (room.left + room.right) / 2 ? x - r - 58 : x + r + 58; }
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.clip();
    ctx.drawImage(canvas, (x - r / big) * view.dpr, (y - r / big) * view.dpr, r * 2 / big * view.dpr, r * 2 / big * view.dpr, cx - r, cy - r, r * 2, r * 2);
    ctx.restore();
    ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
  }

  // Trucks glide towards where the rules have them, which rounds off the corners.
  function follow(dt) {
    var live = {}, ease = Math.min(1, dt * 15 * speed), turn = Math.min(1, dt * 11 * speed);
    s.trucks.forEach(function (t) {
      if (!t.cur || t.gate) return;
      live[t.id] = 1;
      var p = s.where(t), b = bodies[t.id], to = t.q[0], a = t.cur.d * Math.PI / 2, f = t.cur.out ? t.p : to && to.gate ? 1 - t.p : 1;
      if (to) { var m = s.place(t.cur), n = s.place(to); a = Math.atan2(n[1] - m[1], n[0] - m[0]); }
      if (!b || Math.hypot(b.u - p[0], b.v - p[1]) > 1.2) { bodies[t.id] = { u: p[0], v: p[1], a: a, f: f }; return; }
      b.u += (p[0] - b.u) * ease; b.v += (p[1] - b.v) * ease; b.f = f;
      b.a += Math.atan2(Math.sin(a - b.a), Math.cos(a - b.a)) * turn;
    });
    Object.keys(bodies).forEach(function (id) { if (!live[id]) delete bodies[id]; });
  }

  function tick(now) {
    var dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    if (TEAM) TEAM.frame(dt);
    if (state === 'playing' || state === 'menu') { update(dt); follow(dt); }
    if (state !== 'paused') {
      clock += dt;
      puffs = puffs.filter(function (p) { return (p.age += dt * 1.4) < 1; });
      pops = pops.filter(function (p) { return (p.age += dt * 0.9) < 1; });
      if (crossing >= 0 && (crossing += dt * 1.1) > 9) crossing = -1;
    }
    if (glide) { var e = Math.min(1, dt * 6); view.x += (glide.x - view.x) * e; view.y += (glide.y - view.y) * e; if (Math.hypot(glide.x - view.x, glide.y - view.y) < 1) glide = null; }
    if (settle > 0 && (settle -= dt) <= 0) D.sharpen(view.k * view.dpr);
    // When land opens further back, the mountains move off to make room.
    var to = D.bounds(s).back; back = Math.abs(to - back) < 1 || still.matches ? to : back + (to - back) * Math.min(1, dt * 2.5);
    readPads(dt); drift(dt); paint(ctx); lens();
    requestAnimationFrame(tick);
  }

  // ---------- Input ----------

  function mapAt(x, y) { var px = (x - view.x) / view.k / 32, py = (y - view.y) / view.k / 32 / D.RATIO; return [(px + py) / 2, (py - px) / 2]; }
  function cellAt(x, y) {
    var p = mapAt(x, y), u = Math.floor(p[0]), v = Math.floor(p[1]);
    // A finger near a building means the building. Taps land on what is drawn, which stands above its tile.
    // Not when clearing roads: the one beside a building is the one that is meant.
    if (touch.matches && tool !== 'remove') for (var c = 0; c < s.size; c++) if (s.spot(c)) { var m = middle(c); if (Math.hypot(m[0] - p[0], m[1] - p[1]) < 0.8) return c; }
    if (u < 0 || v < 0 || u >= s.W || v >= s.H) return -1;
    c = cell(u, v);
    // While drawing, the edge of a tile doesn't count, so a diagonal doesn't wobble.
    if (stroke && stroke.cells.length) { var a = middle(stroke.cells[stroke.cells.length - 1]); if (Math.abs(p[0] - a[0]) < 1.4 && Math.abs(p[1] - a[1]) < 1.4 && (Math.abs(p[0] - u - 0.5) > 0.4 || Math.abs(p[1] - v - 0.5) > 0.4)) return stroke.cells[stroke.cells.length - 1]; }
    return c;
  }
  function tapAt(x, y) { // Buildings are tall, so a tap on the roof counts too.
    var c = cellAt(x, y);
    if (c >= 0 && s.spot(c)) return c;
    var under = cellAt(x, y + 16 * view.k);
    return under >= 0 && s.buildings[under] && !(c >= 0 && s.isRoad(c)) ? under : c;
  }

  // The joystick on the screen moves the map, whatever the tool, and never draws. The further it is pushed, the faster.
  var stick = $('stick'), knob = stick.firstChild, nudge = null;
  function steer(e) {
    var r = stick.getBoundingClientRect(), far = r.width / 2 - 14, x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2, l = Math.hypot(x, y), k = l > far ? far / l : 1;
    nudge = { id: e.pointerId, x: x * k / far, y: y * k / far };
    knob.style.transform = 'translate(' + x * k + 'px,' + y * k + 'px)';
  }
  function unsteer() { nudge = null; knob.style.transform = ''; }
  stick.addEventListener('pointerdown', function (e) { if (state !== 'playing' || nudge || e.button) return; e.preventDefault(); try { stick.setPointerCapture(e.pointerId); } catch (err) {} steer(e); });
  stick.addEventListener('pointermove', function (e) { if (nudge && nudge.id === e.pointerId) steer(e); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (n) { stick.addEventListener(n, function (e) { if (nudge && nudge.id === e.pointerId) unsteer(); }); });
  stick.addEventListener('touchend', function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  function drift(dt) {
    if (state !== 'playing') { if (nudge) unsteer(); return; }
    var hide = roomy() && !nudge; if (stick.hidden !== hide) stick.hidden = hide;
    var l = nudge && Math.hypot(nudge.x, nudge.y); if (!l || l < 0.12) return;
    view.x -= nudge.x * l * 620 * dt; view.y -= nudge.y * l * 620 * dt; glide = null; keep();
    if (stroke && stroke.moved && stroke.x !== undefined) extend(cellAt(stroke.x, stroke.y));
  }
  // The box can grow up over it, so it moves out of the way.
  function raise() {
    var a = $('stage').getBoundingClientRect(), b = $('info').getBoundingClientRect();
    stick.style.bottom = b.width && b.right > a.right - 110 && b.top < a.bottom ? Math.min(a.bottom - b.top + 10, Math.max(8, a.height - 100)) + 'px' : '';
  }
  if (window.ResizeObserver) { var rises = new ResizeObserver(raise); rises.observe($('info')); rises.observe($('stage')); }

  var fingers = {}, pan = null, pinch = null;
  function twoFingers() { var p = Object.keys(fingers).map(function (k) { return fingers[k]; }); return { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2, d: Math.max(20, Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y)) }; }
  canvas.addEventListener('pointerdown', function (e) {
    if (state !== 'playing') return;
    SOUND.wake();
    var finger = e.pointerType !== 'mouse';
    fingers[e.pointerId] = { x: e.clientX, y: e.clientY }; glide = null; keys = false;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    if (Object.keys(fingers).length > 1) { stroke = pan = null; hover = -1; pinch = twoFingers(); pinch.k = view.k; return; }
    if (e.button > 0 || tool === 'look') { pan = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false, right: e.button > 0 }; return; }
    start(cellAt(e.clientX, e.clientY));
    stroke.x0 = stroke.x = e.clientX; stroke.y0 = stroke.y = e.clientY; stroke.finger = finger; stroke.at = clock;
    hover = -1;
  });
  canvas.addEventListener('pointermove', function (e) {
    if (state !== 'playing') return;
    if (pad && e.pointerType === 'mouse' && !fingers[e.pointerId]) return; // Nobody has moved it: see using().
    if (e.pointerType === 'mouse' && !fingers[e.pointerId]) { hover = cellAt(e.clientX, e.clientY); keys = false; return; }
    if (!fingers[e.pointerId]) return;
    fingers[e.pointerId] = { x: e.clientX, y: e.clientY };
    if (pinch) { if (Object.keys(fingers).length < 2) return; var t = twoFingers(); view.x += t.x - pinch.x; view.y += t.y - pinch.y; zoom(pinch.k * t.d / pinch.d, t.x, t.y); pinch.x = t.x; pinch.y = t.y; return; }
    if (pan) { if (Math.hypot(e.clientX - pan.x, e.clientY - pan.y) > 7) pan.moved = true; if (pan.moved) { view.x = pan.vx + e.clientX - pan.x; view.y = pan.vy + e.clientY - pan.y; keep(); } return; }
    if (stroke) {
      stroke.x = e.clientX; stroke.y = e.clientY;
      if (Math.hypot(stroke.x - stroke.x0, stroke.y - stroke.y0) > 9) extend(cellAt(e.clientX, e.clientY));
    }
  });
  function lift(e) {
    if (!fingers[e.pointerId]) return;
    delete fingers[e.pointerId];
    if (pinch) { if (!Object.keys(fingers).length) pinch = null; return; }
    if (state !== 'playing' || e.type === 'pointercancel') { stroke = pan = null; return; }
    if (pan) { var p = pan; pan = null; if (!p.moved && !p.right) tap(tapAt(e.clientX, e.clientY), e.clientX, e.clientY); else if (!p.moved) { picked = null; info(); } return; }
    if (!stroke) return;
    if (!stroke.moved && Math.hypot(e.clientX - stroke.x0, e.clientY - stroke.y0) < 14) { stroke = null; tap(tapAt(e.clientX, e.clientY), e.clientX, e.clientY); } else commit();
  }
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  // Without this the click that follows a tap lands on whatever has just opened under the finger.
  canvas.addEventListener('touchend', function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  canvas.addEventListener('pointerleave', function (e) { if (!keys && e.pointerType === 'mouse') hover = -1; });
  canvas.addEventListener('wheel', function (e) { e.preventDefault(); if (state === 'playing') zoom(view.k * Math.exp(-clamp(e.deltaY, -120, 120) * 0.0022), e.clientX, e.clientY); }, { passive: false });
  root.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  // Up, down, left and right run along the map's two diagonals.
  var MOVES = { KeyW: 2, ArrowUp: 2, KeyS: 0, ArrowDown: 0, KeyA: 1, ArrowLeft: 1, KeyD: 3, ArrowRight: 3 };
  function trucks(n) {
    var c = picked && picked.cell, list = c >= 0 && s.buildings[c] ? s.options(c).filter(function (o) { return n < 0 ? o.trucks : o.road; }) : [];
    if (!list.length) return;
    if (n > 0) addTruck(list[0]); else if (s.takeTruck(list[0].from, list[0].to, list[0].good)) { SOUND.tool(); changed(); }
  }
  window.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ' && state === 'playing') { e.preventDefault(); takeBack(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape') { // Never leaves the game.
      if (state !== 'playing') return;
      if (stroke) { stroke = null; fingers = {}; } else if (picked) { picked = null; info(); } else pause();
      return;
    }
    if (e.code === 'KeyM' && !e.repeat) { toggleSound(); return; }
    if (e.code === 'KeyP' && !e.repeat) { if (state === 'playing') pause(); else if (state === 'paused') resume(); return; }
    var onButton = /^(BUTTON|A)$/.test(e.target.tagName);
    if (state !== 'playing') { if (e.code === 'Space' && !onButton) { e.preventDefault(); if (!e.repeat) go(); } return; }
    if (MOVES[e.code] !== undefined) {
      e.preventDefault();
      if (onButton) canvas.focus({ preventScroll: true });
      keys = true;
      if (hover < 0) { var l = current(), at = l && points(l); hover = at ? cell(at[0][0] | 0, at[0][1] | 0) : s.site; return; }
      var n = s.next(hover, MOVES[e.code]); if (n >= 0) hover = n;
      if (stroke) extend(hover);
      var m = middle(hover); goTo(m[0], m[1]);
      return;
    }
    if (e.repeat) { if (e.code === 'Space') e.preventDefault(); return; }
    if (e.code === 'Space' && !onButton) {
      e.preventDefault(); SOUND.wake(); keys = true;
      if (hover < 0) hover = s.site; else if (tool === 'look') tap(hover); else if (!stroke) start(hover); else if (stroke.cells.length < 2 && !stroke.moved) { stroke = null; tap(hover); } else commit();
    }
    else if (e.code === 'Enter' && !onButton) { e.preventDefault(); if (stroke) commit(); else if (hover >= 0) { var was = tool; tool = 'look'; tap(hover); tool = was; } }
    else if (/^(Digit|Numpad)[1-5]$/.test(e.code)) choose(TOOLS[e.code.slice(-1) - 1].id);
    else if (e.key === '+' || e.key === '=') trucks(1);
    else if (e.key === '-') trucks(-1);
    else if (e.code === 'KeyZ' || e.code === 'KeyU') takeBack();
    else if (e.code === 'KeyF') faster();
    else if (e.code === 'KeyC' && !e.ctrlKey && !e.metaKey) recolor();
  });

  function faster() { if (online()) { TEAM.faster(); return; } speed = speed % 3 + 1; $('fast').textContent = speed + '×'; $('fast').classList.toggle('on', speed > 1); }
  function toggleSound() { SOUND.mute(!SOUND.muted()); $('mute').setAttribute('aria-pressed', SOUND.muted()); }
  if (window.CONVOY_MUSIC) CONVOY_MUSIC.start({
    game: 'supply-line', muted: SOUND.muted, mute: toggleSound, pause: pause,
    level: function () { return state === 'playing' ? 1 : state === 'over' ? 0.5 : 0; }
  });
  $('mute').setAttribute('aria-pressed', SOUND.muted());
  pressed($('mute'), toggleSound);
  pressed($('fast'), faster);
  $('pause').addEventListener('click', pause);
  $('scrap').addEventListener('click', function () { if (picked) clear([picked.cell]); });
  $('close').addEventListener('click', function () { picked = null; info(); });
  $('again').addEventListener('click', go);
  $('restart').addEventListener('click', startOver);
  $('more').addEventListener('click', onward);
  $('leave').addEventListener('click', function () { if (state === 'over' && performance.now() - endedAt < 500) return; store(); menu(); });
  // A clicked button gives the keyboard back to the map.
  root.addEventListener('pointerup', function () { setTimeout(function () { if (state === 'playing' && document.activeElement !== canvas) canvas.focus({ preventScroll: true }); }, 0); });

  // ---------- Controllers ----------

  // The left stick moves a pointer over the map, and holding the bottom button draws. In the box and on panels, the stick
  // moves between the buttons instead. Buttons are named by where they sit, as on the player's own controller.
  function brand(id) { return /054c|sony|playstation|dualsh|dualsen|^wireless controller/i.test(id) ? 'sony' : /057e|nintendo|joy-?con|switch/i.test(id) ? 'nintendo' : 'xbox'; }
  // The words on screen follow whatever was used last.
  function using(kind) {
    if (pad === kind) return;
    pad = kind; root.classList.toggle('pad', !!kind); infoKey = '';
    var n = PADS[kind], k = function (i) { return '<kbd>' + n[i] + '</kbd>'; };
    $('keys').innerHTML = !n ? keyWords : '<kbd>Left stick</kbd> move, ' + k(0) + ' choose, or hold it to draw, ' + k(1) + ' cancel, ' + k(2) + ' undo, ' + k(3) + ' look, ' + k(4) + ' ' + k(5) + ' change tool, <kbd>Right stick</kbd> move the map, ' + k(6) + ' ' + k(7) + ' zoom, ' + k(8) + ' speed, ' + k(9) + ' pause';
    if (n) { root.style.setProperty('--left', '"' + n[4] + '"'); root.style.setProperty('--right', '"' + n[5] + '"'); root.style.setProperty('--undo', '"' + n[2] + '"'); }
    else { if (grip >= 0) { grip = -1; stroke = null; } aim = null; hover = -1; }
    if (state === 'playing') info();
  }
  function inBox() { return state === 'playing' && document.activeElement !== canvas && $('info').contains(document.activeElement); }
  // The front page opens games with a button. If it is still down when this page appears, it has already done its job.
  var born = performance.now();
  function readPads(dt) {
    var list = [], x = 0, y = 0, far = 0, rx = 0, ry = 0, dx = 0, dy = 0, closer = 0, pressed = [], down = false;
    if (window.top !== window || document.hasFocus()) try { list = [].filter.call(navigator.getGamepads(), function (p) { return p && p.connected; }); } catch (e) {}
    list.forEach(function (p) {
      var was = held[p.index] || {}, now = {}, fresh = held[p.index] || performance.now() - born > 500, on = function (i) { return p.buttons[i] && p.buttons[i].pressed ? 1 : 0; }, much = function (i) { return p.buttons[i] ? p.buttons[i].value || on(i) : 0; };
      p.buttons.forEach(function (b, i) { now[i] = b.pressed; if (b.pressed) down = true; if (b.pressed && !was[i] && fresh) { using(brand(p.id)); pressed.push([i, p.index]); } });
      held[p.index] = now;
      var sx = p.axes[0] || 0, sy = p.axes[1] || 0, l = Math.hypot(sx, sy); if (l > far) { far = l; x = sx; y = sy; } if (l > 0.5) using(brand(p.id));
      dx = dx || on(15) - on(14); dy = dy || on(13) - on(12);
      if (Math.hypot(p.axes[2] || 0, p.axes[3] || 0) > 0.2) { rx = p.axes[2]; ry = p.axes[3]; if (Math.hypot(rx, ry) > 0.5) using(brand(p.id)); }
      closer += much(7) - much(6);
    });
    if (pressed.length) SOUND.wake();
    pressed.forEach(function (b) { padPress(b[0], b[1]); });
    if (grip >= 0 && !(held[grip] && held[grip][0])) letGo();
    // Worn sticks don't rest at zero, so the middle does nothing.
    var n = Math.min(1, Math.max(0, far - 0.2) / 0.7), mode = state === 'playing' ? inBox() ? 'box' : 'map' : state;
    // A stick still pushed when a panel opens or closes does nothing until it has been let go.
    if (mode !== place) { place = mode; stuck = true; way = ''; }
    if (stuck) { if (n || dx || dy) return; stuck = false; }
    if (!pad) return;
    if (mode === 'map') {
      if (rx || ry) { view.x -= rx * 620 * dt; view.y -= ry * 620 * dt; keep(); glide = null; }
      if (Math.abs(closer) > 0.1) { var at = aim ? toScreen(aim[0], aim[1]) : [room.left + room.width / 2, room.top + room.height / 2]; zoom(view.k * Math.exp(closer * 1.6 * dt), at[0], at[1]); }
      if (n) push(x / far, y / far, n, dt);
      else if (aim && hover >= 0 && !(rx || ry)) { var m = middle(hover), e = Math.min(1, dt * 10); aim[0] += (m[0] - aim[0]) * e; aim[1] += (m[1] - aim[1]) * e; }
      if (aim && (rx || ry)) hold();
    }
    var to = dx || dy ? dx ? dx > 0 ? 'right' : 'left' : dy > 0 ? 'down' : 'up' : mode === 'map' || far < 0.6 ? '' : Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up', turned = to !== way;
    way = to; if (!to) return;
    if (turned) again = 0.35; else if ((again -= dt) <= 0) again = 0.12; else return;
    if (mode === 'map') hop(to); else pickButton(to);
  }
  function aimed() { if (aim) return; var l = current(), at = l && points(l), c = hover >= 0 ? middle(hover) : at ? at[0] : middle(s.site); aim = [c[0], c[1]]; }
  // The pointer goes where the stick points on the screen, and settles onto the roads' two directions when close to them.
  function push(x, y, n, dt) {
    aimed(); glide = null;
    var px = x / 32, py = y / 32 / D.RATIO, u = (px + py) / 2, v = (py - px) / 2, l = Math.pow(n, 1.5) * Math.max(240, 64 * view.k * 6.5) * (grip >= 0 ? 0.7 : 1) / view.k * dt;
    var line = Math.min(Math.abs(u), Math.abs(v)) < Math.max(Math.abs(u), Math.abs(v)) * 0.3;
    if (line) { var i = Math.abs(u) > Math.abs(v) ? 1 : 0, mid = Math.floor(aim[i]) + 0.5; if (i) v = 0; else u = 0; aim[i] += (mid - aim[i]) * Math.min(1, dt * 8); }
    aim[0] += u * l; aim[1] += v * l; hold();
    // Near an edge the map moves along.
    var p = toScreen(aim[0], aim[1]), f = frame(), mx = p[0] < f[0] ? f[0] - p[0] : p[0] > f[2] ? f[2] - p[0] : 0, my = p[1] < f[1] ? f[1] - p[1] : p[1] > f[3] ? f[3] - p[1] : 0;
    if (mx || my) { view.x += mx; view.y += my; keep(); hold(); }
  }
  function frame() { var b = $('info').getBoundingClientRect(), m = Math.min(80, room.width / 5, room.height / 5); return [room.left + m, room.top + m, room.right - m, (b.width > room.width * 0.8 ? Math.min(room.bottom, b.top) : room.bottom) - m]; }
  // Keeps the pointer on the map and on the screen.
  function hold() {
    aim[0] = clamp(aim[0], 0.01, s.W - 0.01); aim[1] = clamp(aim[1], 0.01, s.H - 0.01);
    var p = toScreen(aim[0], aim[1]), x = clamp(p[0], 14, root.clientWidth - 14), y = clamp(p[1], 14, root.clientHeight - 14);
    if (x !== p[0] || y !== p[1]) { aim = mapAt(x, y); aim[0] = clamp(aim[0], 0.01, s.W - 0.01); aim[1] = clamp(aim[1], 0.01, s.H - 0.01); }
    hoverAt(cell(Math.floor(aim[0]), Math.floor(aim[1])));
  }
  function hoverAt(c) { keys = true; if (c === hover) return; hover = c; if (grip >= 0 && stroke) extend(c); }
  function hop(to) {
    aimed(); if (hover < 0) { hold(); return; }
    var c = s.next(hover, { up: 2, down: 0, left: 1, right: 3 }[to]); if (c < 0) return;
    hoverAt(c); aim = middle(c); goTo(aim[0], aim[1]);
  }
  function letGo() {
    grip = -1; if (state !== 'playing' || !stroke) return;
    if (stroke.cells.length < 2 && !stroke.moved) { stroke = null; padTap(); } else commit();
  }
  function padTap() {
    var p = toScreen(aim[0], aim[1]); picked = null; tap(hover, p[0], p[1]);
    // Straight to what can be done there.
    var b = picked && !picked.truck && ($('rows').querySelector('.build') || $('rows').querySelector('button[aria-label^="More"]:not(:disabled)') || $('rows').querySelector('button:not(:disabled)'));
    if (b) b.focus();
  }
  function shut() { picked = null; info(); canvas.focus({ preventScroll: true }); }
  function padPress(i, who) {
    if (MUSIC.pad(i) || SCORES.pad(i)) return;
    var now = performance.now(), since = now - pressedAt; if (i < 4 || i === 9) pressedAt = now;
    if (state === 'playing') {
      if (i === 9) pause();
      else if (i === 8) faster();
      else if (i === 1) {
        if (stroke) { stroke = null; grip = -1; } else if (picked) shut(); else { var ok = $('rows').querySelector('.build'); if (ok) ok.click(); }
      }
      else if (inBox()) { if (i === 0) { var f = document.activeElement, builds = f.className === 'build'; f.click(); if (builds || !picked) shut(); } }
      else if (i === 0) { aimed(); hold(); if (tool === 'look') padTap(); else { start(hover); grip = who; } }
      else if (i === 2) takeBack();
      else if (i === 3) { aimed(); hold(); stroke = null; grip = -1; var was = tool; tool = 'look'; padTap(); tool = was; }
      else if (i === 4 || i === 5) {
        var open = TOOLS.filter(function (t) { return !$('tool-' + t.id).hidden; }).map(function (t) { return t.id; });
        grip = -1; choose(open[(open.indexOf(tool) + (i === 5 ? 1 : open.length - 1)) % open.length]);
      }
      return;
    }
    // Buttons still being mashed when the last project opens don't skip the end screen.
    if (state === 'paused' && fresh && i < 12 && (now - fresh.at < 1200 || since < 500)) return; // Nor what was just built.
    if (state === 'over' && endedAt > 0 && i < 12) { if (now - endedAt < 800 || since < 500) return; endedAt = -1e9; }
    if (i === 0) {
      var b = choices().indexOf(document.activeElement) < 0 ? $('again') : document.activeElement;
      if (b.id === 'restart' && b.sure && since < 500) return;
      b.click();
    }
    else if (i === 1 && state === 'paused') resume();
    else if (i === 9 && state !== 'over') go();
  }
  function choices() {
    if (SCORES.choices()) return SCORES.choices();
    return [].filter.call(root.querySelectorAll(state === 'playing' ? '#info button' : '#panel button, #panel a, #mute'), function (e) {
      var q = e.getBoundingClientRect(); if (!q.width || e.disabled || getComputedStyle(e).visibility === 'hidden') return false;
      return e.id !== 'mute' || e.contains(document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2));
    });
  }
  function pickButton(to) {
    if (MUSIC.move(to)) return;
    var all = choices(), from = document.activeElement, best = null, least = Infinity, side = to === 'left' || to === 'right', sign = to === 'right' || to === 'down' ? 1 : -1;
    if (all.indexOf(from) < 0) { best = state === 'playing' ? all[0] : $('again'); if (best) best.focus(); return; }
    var a = from.getBoundingClientRect();
    all.forEach(function (e) {
      if (e === from) return;
      var b = e.getBoundingClientRect(), dx = (b.left + b.right - a.left - a.right) / 2, dy = (b.top + b.bottom - a.top - a.bottom) / 2, on = (side ? dx : dy) * sign, off = Math.abs(side ? dy : dx), cost = on + off * (side ? 3 : 0.3);
      if (on > 8 && (!side || off < on * 2) && cost < least) { least = cost; best = e; }
    });
    if (best) best.focus();
  }
  window.addEventListener('gamepaddisconnected', function (e) { delete held[e.gamepad.index]; if (pad && state === 'playing') pause(); });
  window.addEventListener('pointerdown', function () { using(''); }, true);
  window.addEventListener('keydown', function () { using(''); }, true);
  // A map sliding under a resting mouse also sends moves.
  window.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse' && mouseAt && Math.hypot(e.screenX - mouseAt[0], e.screenY - mouseAt[1]) > 3) using(''); if (!pad || !mouseAt) mouseAt = [e.screenX, e.screenY]; }, true);

  function shareWith(id, task) {
    var b = $(id), label = b.textContent;
    b.addEventListener('click', function () {
      function answer(words) { if (!words) return; b.textContent = words; clearTimeout(b.timer); b.timer = setTimeout(function () { b.textContent = label; }, 2000); }
      task().then(answer, function () { answer('Didn’t work'); });
    });
  }
  if (touch.matches) $('share-picture').textContent = 'Share picture';
  shareWith('share-text', function () { return SHARE.shareText(run, touch.matches); });
  shareWith('share-picture', function () { return (photo || (photo = picture())).then(function (blob) { return SHARE.sharePicture(blob, run, touch.matches); }); });

  document.addEventListener('visibilitychange', function () { if (document.hidden) { if (!online()) pause(); SOUND.quiet(); } });
  window.addEventListener('pagehide', store);
  document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement && !online()) pause(); });
  window.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe($('stage'));
  if (document.fonts) document.fonts.load('700 20px Rokkitt').then(function () {}, function () {});
  // What team.js needs of this file.
  if (TEAM) TEAM.game({
    $: $, make: make, say: say, tell: tell, show: show, menu: menu, changed: function () { teach(); infoKey = goalKey = ''; info(); hud(); }, fresh: function () { infoKey = ''; info(); hud(); }, news: news, stats: stats, sound: SOUND, project: D.project, tile: D.tile, touch: touch, names: { nameOf: nameOf, plural: plural },
    sim: function () { return s; }, state: function () { return state; }, tile2: fill, stroke: function () { return stroke; }, hover: function () { return hover; }, goTo: goTo, scale: function () { return view.k; }, speed: function (n, words) { speed = n; $('fast').textContent = words; $('fast').classList.toggle('on', n > 1); },
    memory: function () { return { lesson: lesson, seen: seen, undo: undo, view: { x: view.x, y: view.y, k: view.k, tool: tool } }; },
    // Puts a map on the screen: a new game, a fresh copy from the host, or a neighbor's.
    open: function (sim, o) {
      var m = o.memory || {}, was = m.view || o.keep && room && { x: view.x, y: view.y, k: view.k, tool: tool };
      clean(); s = sim; region = DATA.REGIONS.filter(function (r) { return r.id === sim.region.id; })[0]; saved = null;
      if (!o.visiting) { undo = m.undo || []; lesson = m.lesson || 0; seen = m.seen || {}; }
      state = o.paused ? 'paused' : 'playing'; root.classList.remove('menu'); root.classList.toggle('visiting', !!o.visiting); panel.hidden = !o.paused; if (!was) room = null; last = 0;
      tools(); tool = 'look'; TOOLS.forEach(function (t) { $('tool-' + t.id).setAttribute('aria-pressed', false); }); if (state === 'playing') choose(o.visiting ? 'look' : was && was.tool || 'road', true); else tool = 'road';
      if (was) { view.x = was.x; view.y = was.y; view.k = was.k; span(); keep(); } resize(); hud(); infoKey = ''; info();
      if (state === 'playing') canvas.focus({ preventScroll: true });
    },
    halt: function (words) { if (state === 'playing') SOUND.quiet(); state = 'paused'; stroke = null; show(words[0], words[1], 'Keep playing'); $('again').hidden = $('again').disabled = false; $('names').hidden = $('room').hidden = $('lobby-set').hidden = $('alone').hidden = true; $('again').focus({ preventScroll: true }); $('leave').textContent = 'Leave game'; $('leave').hidden = false; },
    carryOn: function () { if (state !== 'paused') return; state = 'playing'; panel.hidden = true; last = 0; choose(tool, true); canvas.focus({ preventScroll: true }); info(); }
  });
  DATA.REGIONS.forEach(function (r) { if (r.id === read('map')) region = r; }); // Back to the map played last.
  menu();
  requestAnimationFrame(tick);
  window.SUPPLY_GAME = { aim: function () { return aim && toScreen(aim[0], aim[1]); }, hover: function () { return hover; }, tool: function () { return tool; }, sim: function () { return s; }, state: function () { return state; }, at: function (c) { var p = middle(c); return toScreen(p[0], p[1]); }, view: function () { return view; }, still: function () { return !glide; }, lesson: function () { var l = current(); return l && l.say; } }; // For testing.
})();
