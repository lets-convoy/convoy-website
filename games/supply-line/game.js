// Supply Line: input, screens and the frame loop. The rules are in sim.js, the pictures in draw.js and the region in regions.js.
(function () {
  'use strict';
  var DATA = window.SUPPLY_DATA, SIM = window.SUPPLY_SIM, D = window.SUPPLY_DRAW, SOUND = window.SUPPLY_SOUND, SHARE = window.SUPPLY_SHARE;
  var GOODS = DATA.GOODS, KINDS = DATA.BUILDINGS, SPOTS = DATA.SPOTS, STEP = SIM.STEP, INK = '#22333F', RED = '#A3352A', CREAM = '#FBF6EA';
  var $ = function (id) { return document.getElementById(id); };
  var root = $('game'), canvas = $('view'), ctx = canvas.getContext('2d'), panel = $('panel');
  var touch = window.matchMedia('(hover: none) and (pointer: coarse)'), still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var region = DATA.REGIONS[0], s = null, state = 'menu', saved = null;
  var TOOLS = [
    { id: 'look', name: 'Look', tip: 'Drag to move the map. Tap anything to see what it’s doing.' },
    { id: 'road', name: 'Road', tip: 'Drag to draw a road. Slide back along it to shorten it.' },
    { id: 'oneway', name: 'One-way', short: '1-way', tip: 'Tap a road to turn it one-way, tap again for the other way. Or drag along it.' },
    { id: 'overpass', name: 'Overpass', short: 'Over', tip: 'Draw across a road to go over it, or tap a crossroads.' },
    { id: 'remove', name: 'Remove', tip: 'Tap or drag over what you want to clear. Undo brings it back.' }
  ];
  var tool = 'road', picked = null, hover = -1, keys = false, stroke = null, undo = [], lesson = 0, seen = {}, speed = 1;
  var view = { x: 0, y: 0, k: 1, dpr: 1 }, room = null, low = 1, high = 2, glide = null, sky = document.createElement('canvas'), settle = 0;
  var clock = 0, last = 0, owed = 0, endedAt = 0, bannerFor = 0, note = '', noteFor = 0, savedAt = 0, crossing = -1, wonAt = 0;
  var bodies = {}, puffs = [], pops = [], stopped = {}, jams = [], queues = {}, drops = [], infoKey = '', goalKey = '';

  function read(key) { try { return localStorage.getItem('supply-line-' + key); } catch (e) { return null; } }
  function write(key, value) { try { if (value === null) localStorage.removeItem('supply-line-' + key); else localStorage.setItem('supply-line-' + key, value); } catch (e) {} }
  function cell(x, y) { return y * s.W + x; }
  function middle(c) { return [c % s.W + 0.5, ((c / s.W) | 0) + 0.5]; }
  function toScreen(u, v, h) { var p = D.project(u, v, h); return [view.x + p[0] * view.k, view.y + p[1] * view.k]; }
  function nameOf(c) { return s.buildings[c] ? KINDS[s.buildings[c].kind].name : 'building'; }
  function the(c) { return 'the ' + nameOf(c).toLowerCase(); }
  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }

  // ---------- Fitting the map to the screen ----------

  function resize() {
    var w = root.clientWidth, h = root.clientHeight, r = $('stage').getBoundingClientRect();
    if (!w || !h) return;
    var first = !room, was = room, mid = room && [(room.left + room.width / 2 - view.x) / view.k, (room.top + room.height / 2 - view.y) / view.k], whole = view.k <= low * 1.01;
    room = { left: r.left, top: r.top, width: r.width, height: r.height, right: r.right, bottom: r.bottom };
    view.dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = w * view.dpr; canvas.height = h * view.dpr;
    var b = D.bounds(s), fit = Math.min(r.width / (b.x1 - b.x0), r.height / (b.y1 - b.y0 + 34));
    low = Math.min(fit, 2.2); high = Math.max(low * 1.4, 2);
    var start = touch.matches ? Math.max(low, Math.min(0.92, w / 420)) : low; // On a phone the map runs past the edges, so tiles are big enough to aim at.
    if (first || state === 'menu') { view.k = state === 'menu' ? Math.max(low, Math.min(start, low * 1.35)) : start; center(5.5, 6.6); }
    else { if (whole && !touch.matches) view.k = low; view.k = clamp(view.k, low, high); view.x = room.left + room.width / 2 - mid[0] * view.k; view.y = room.top + room.height / 2 - mid[1] * view.k; }
    keep();
    sky.width = canvas.width; sky.height = canvas.height;
    var c = sky.getContext('2d'); c.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    D.backdrop(c, w, h, Math.max(room.top + 40, room.top + room.height * 0.3));
    D.sharpen(view.k * view.dpr);
  }
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function center(u, v) { var p = D.project(u, v); view.x = room.left + room.width / 2 - p[0] * view.k; view.y = room.top + room.height / 2 - p[1] * view.k; }
  // The map can't be dragged out of sight.
  function keep() {
    var b = D.bounds(s), w = (b.x1 - b.x0) * view.k, h = (b.y1 - b.y0) * view.k, pad = 24;
    if (w <= room.width) view.x = room.left + (room.width - w) / 2 - b.x0 * view.k; else view.x = clamp(view.x, room.right - pad - b.x1 * view.k, room.left + pad - b.x0 * view.k);
    var top = room.top + 40 - b.y0 * view.k, bottom = room.bottom - pad - b.y1 * view.k, slack = touch.matches ? room.height * 0.35 : 0;
    if (h <= room.height && !slack) view.y = room.top + (room.height - h) / 2 - b.y0 * view.k; else view.y = clamp(view.y, Math.min(top, bottom) - slack, Math.max(top, bottom));
  }
  function zoom(k, x, y) {
    k = clamp(k, low, high);
    view.x = x - (x - view.x) * k / view.k; view.y = y - (y - view.y) * k / view.k; view.k = k;
    keep(); settle = 0.2; glide = null;
  }
  function goTo(u, v) {
    // The box can cover the bottom of the map.
    var p = toScreen(u, v), m = 50, box = $('info').getBoundingClientRect(), floor = box.width > room.width * 0.8 ? Math.min(room.bottom, box.top) : room.bottom;
    if (p[0] > room.left + m && p[0] < room.right - m && p[1] > room.top + m && p[1] < floor - m * 0.7) return;
    var was = [view.x, view.y]; center(u, v); view.y -= (room.bottom - floor) / 2; keep(); glide = { x: view.x, y: view.y }; view.x = was[0]; view.y = was[1];
  }

  // ---------- Screens ----------

  function demo() {
    var d = region.demo, g = new SIM.Sim(region), W = g.W;
    g.stage = region.stages.length - 1;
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
  function clean() { bodies = {}; puffs = []; pops = []; stopped = {}; jams = []; queues = {}; drops = []; undo = []; picked = null; stroke = null; hover = -1; keys = false; glide = null; owed = 0; note = ''; noteFor = 0; crossing = -1; wonAt = 0; infoKey = goalKey = ''; }
  function begin(old) {
    clean();
    s = old && SIM.load(old.sim) || new SIM.Sim(region);
    lesson = old ? old.lesson : 0; seen = old ? old.seen || {} : {}; speed = 1; $('fast').textContent = '1×';
    state = 'playing'; root.classList.remove('menu'); panel.hidden = true; room = null; last = 0;
    if (s.won) { crossing = 0; }
    tools(); choose('road', true); resize(); hud();
    if (!old) say(region.name, 'Bridge the river. The crew needs supplies.', 4);
    canvas.focus({ preventScroll: true });
  }
  function show(title, words, main) {
    $('title').textContent = title; $('note').textContent = words; $('again').textContent = main;
    $('share').hidden = $('more').hidden = $('restart').hidden = true;
    $('restart').textContent = 'Start over'; $('restart').sure = false;
    $('keys').hidden = state === 'over'; $('banner').hidden = true; bannerFor = 0;
    panel.hidden = false; panel.scrollTop = 0; $('again').focus({ preventScroll: true });
  }
  function menu() {
    state = 'menu'; root.classList.add('menu'); clean(); s = demo(); room = null; resize();
    saved = null;
    try { saved = JSON.parse(read('save')); if (saved && !SIM.load(saved.sim)) saved = null; } catch (e) { saved = null; }
    var best = +read('best-' + region.id);
    show('Supply Line', 'Draw the roads, send the trucks, build the bridge. Then find out why it’s all stuck.' + (best ? ' Your best time is ' + SHARE.clock(best) + '.' : ''), saved ? 'Continue' : 'Start');
    $('restart').hidden = !saved;
  }
  function pause() {
    if (state !== 'playing') return;
    state = 'paused'; SOUND.quiet(); stroke = null; store();
    show('Paused', region.name + ', ' + SHARE.clock(s.time) + '. Your roads are saved.', 'Keep playing');
    $('restart').hidden = false;
  }
  function resume() { state = 'playing'; panel.hidden = true; last = 0; canvas.focus({ preventScroll: true }); }
  function store() { if (s && (state === 'playing' || state === 'paused' || state === 'over')) write('save', JSON.stringify({ sim: s.save(), lesson: lesson, seen: seen })); savedAt = clock; }

  var run = null, photo = null;
  function finish() {
    state = 'over'; endedAt = performance.now(); SOUND.quiet(); picked = stroke = null; hover = -1; noteFor = 0; info();
    var key = 'best-' + region.id, best = +read(key), time = Math.round(s.won), record = !best || time < best;
    if (record) write(key, time);
    var flags = time <= region.par[0] ? 3 : time <= region.par[1] ? 2 : 1;
    show('The bridge is open', region.name + ' took you ' + SHARE.clock(time) + '. ' + (record ? 'That’s ' + (best ? 'a new best time.' : 'the time to beat.') : 'Your best is ' + SHARE.clock(best) + '.') +
      (flags < 3 ? ' Finish in ' + SHARE.clock(region.par[flags === 2 ? 0 : 1]) + ' for ' + (flags === 2 ? 'three' : 'two') + ' flags.' : ' All three flags!'), 'Keep building');
    $('restart').hidden = false; $('share').hidden = false;
    var mine = run = { time: time, flags: flags, map: region.name, record: record, marks: s.marks.map(function (m, i) { return { name: region.stages[i].name, time: m - (s.marks[i - 1] || 0), par: region.stages[i].par }; }) };
    $('recap').textContent = SHARE.text(run).split('\n').slice(1, -1).join('\n').replace(region.name + ': bridge open ', '');
    store(); photo = null;
    // Ready before it is asked for: phones only share straight from a tap.
    setTimeout(function () { if (state === 'over' && run === mine) photo = picture(); }, 300);
  }
  // The whole map, whatever the player was looking at.
  function picture() {
    var keepView = view, c = document.createElement('canvas'), x = c.getContext('2d'), b = D.bounds(s);
    c.width = 1200; c.height = 490;
    var k = Math.min(1160 / (b.x1 - b.x0), 480 / (b.y1 - b.y0 + 50));
    D.backdrop(x, 1200, 490, 150);
    view = { k: k, dpr: 1, x: 600 - (b.x0 + b.x1) / 2 * k, y: 486 - b.y1 * k }; D.sharpen(k);
    paint(x, true);
    view = keepView; D.sharpen(view.k * view.dpr);
    return SHARE.picture(c, { x: 0, y: 0, w: 1200, h: 490 }, run);
  }
  function go() {
    SOUND.wake();
    if (state === 'paused') { resume(); return; }
    if (state === 'over') { if (performance.now() - endedAt < 500) return; resume(); return; }
    // Phones get the whole screen. A mouse needs no such thing.
    if (touch.matches && root.requestFullscreen && !document.fullscreenElement) try { root.requestFullscreen().catch(function () {}); } catch (e) {}
    begin(saved);
  }
  function startOver() {
    var b = $('restart');
    if (state !== 'over' && !b.sure) { b.sure = true; b.textContent = 'Clear all roads?'; return; }
    SOUND.wake(); write('save', null); begin(null);
  }
  function say(title, words, time) { $('banner').firstChild.textContent = title; $('banner').lastChild.textContent = words; $('banner').hidden = false; bannerFor = time || 3.5; }
  function tell(words, time) { note = words; noteFor = time || 3.5; info(); }

  // ---------- Heads-up display ----------

  function text(el, value) { if (el.textContent !== String(value)) el.textContent = value; }
  function make(tag, words, parent) { var e = document.createElement(tag); if (words) e.textContent = words; if (parent) parent.appendChild(e); return e; }
  function picto(name, parent) { var c = make('canvas', '', parent); c.width = c.height = 92; D.icon(c, name); c.setAttribute('aria-hidden', 'true'); return c; }

  function hud() {
    var g = s.stageNow(), site = s.buildings[s.site], key = s.won ? 'won' : s.stage;
    if (key !== goalKey) {
      goalKey = key; $('needs').textContent = '';
      $('stage-name').textContent = s.won ? 'Bridge open' : g.name + ' ' + (s.stage + 1) + '/' + region.stages.length;
      if (!s.won) Object.keys(g.needs).forEach(function (n) { var e = make('span', '', $('needs')); picto(n, e); make('b', '', e); e.title = GOODS[n].name; e.dataset.good = n; });
    }
    if (!s.won) [].forEach.call($('needs').children, function (e) {
      var n = e.dataset.good, have = Math.min(site.stock[n], g.needs[n]);
      text(e.lastChild, have + '/' + g.needs[n]); e.className = have >= g.needs[n] ? 'done' : '';
    });
    text($('free'), s.free()); $('free').className = s.free() ? 'some' : '';
    var flow = Math.round(s.flow * 100); text($('flow'), flow + '%'); $('flow').className = flow < 70 ? 'slow' : '';
    text($('time'), SHARE.clock(s.won || s.time));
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
  function tools() {
    var box = $('tools'); box.textContent = '';
    TOOLS.concat([{ id: 'undo', name: 'Undo' }]).forEach(function (t, i) {
      var b = make('button', '', box); b.type = 'button'; b.id = t.id === 'undo' ? 'undo' : 'tool-' + t.id;
      b.innerHTML = (t.id === 'undo' ? '' : '<kbd>' + (i + 1) + '</kbd>') + '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + GLYPHS[t.id] + '</svg><span class="long">' + t.name + '</span><span class="short" aria-hidden="true">' + (t.short || t.name) + '</span>' + (t.id === 'overpass' ? '<small></small>' : '');
      b.hidden = t.id !== 'look' && t.id !== 'undo' && !s.unlocked(t.id);
      b.addEventListener('click', function () { if (t.id === 'undo') takeBack(); else choose(t.id); });
    });
  }
  function choose(id, quiet) {
    if (state !== 'playing' || $('tool-' + id).hidden) return;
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
  function lessons() { return !s.won && s.stageNow().lessons || []; }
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

  function rate(good) { var from = s.time - 60, n = drops.filter(function (d) { return d.good === good && d.time > from; }).length; return n * 60 / Math.min(60, Math.max(20, s.time)); }
  function progress() {
    if (s.won) return 'The bridge is open. Keep building if you like.';
    var g = s.stageNow().needs, site = s.buildings[s.site], left = 0, none = '';
    Object.keys(g).forEach(function (n) { var need = g[n] - site.stock[n], r = rate(n); if (need <= 0) return; if (!r) none = none || GOODS[n].name; else left = Math.max(left, need / r); });
    if (none) return 'No ' + none.toLowerCase() + ' reaching the bridge yet.';
    var m = Math.max(1, Math.round(left));
    return Object.keys(g).map(function (n) { return GOODS[n].name + ' ' + Math.round(rate(n)) + ' a minute'; }).join(', ') + '. About ' + plural(m, 'minute') + ' to go.';
  }
  function advice() { return s.unlocked('overpass') ? 'Try another way round, a one-way loop or an overpass.' : s.unlocked('oneway') ? 'Try another way round, or a one-way loop.' : 'Try giving some of them another way round.'; }
  function reason(j) {
    if (j.why === 'gridlock') return 'Gridlock: trucks in a ring, each waiting for the next. They’re squeezing past slowly. ' + advice();
    if (j.why === 'gate') return plural(j.count, 'truck') + ' waiting to get into ' + the(j.cell) + '. Each road in takes one truck at a time, so bring in another from a different side.';
    if (j.why === 'road') return 'A truck here has no road to where it’s going.';
    return plural(j.count, 'truck') + ' held up at this junction. Only trucks whose paths don’t cross can go at once. ' + advice();
  }
  // Full because it isn't needed, not because of the roads.
  function enough(c) { return s.trucks.some(function (t) { return t.from === c && t.why === 'room'; }); }
  function status(c) {
    var b = s.buildings[c], K = KINDS[b.kind], st = s.status(b), stock = K.makes ? b.stock[K.makes] : 0;
    if (K.site) return progress();
    var has = Object.keys(K.from || {}).map(function (g) { return b.stock[g] + ' ' + GOODS[g].name.toLowerCase(); }), out = stock + ' ' + GOODS[K.makes].name.toLowerCase() + ' ready.';
    if (st.state === 'empty') return 'Idle: no ' + GOODS[st.good].name.toLowerCase() + '. ' + out;
    if (st.state === 'full' && enough(c)) return 'Resting: there is enough ' + GOODS[K.makes].name.toLowerCase() + ' for now.';
    if (st.state === 'full') return 'Stopped: full of ' + GOODS[K.makes].name.toLowerCase() + '. Send more trucks, or clear their way.';
    return 'Working. ' + (has.length ? 'Has ' + has.join(' and ') + ', ' : '') + out;
  }
  function truckNews(t) {
    var words = t.cargo ? 'Taking ' + GOODS[t.cargo].name.toLowerCase() + ' to ' + the(t.dest) + '. ' : 'Empty, heading back to ' + the(t.dest) + '. ';
    if (!t.why) return words + 'On its way.';
    if (t.at >= 0 && !t.cur) return { load: 'Waiting at ' + the(t.at) + ' for ' + GOODS[t.good].name.toLowerCase() + '.', room: 'Waiting: ' + the(t.at) + ' is full.', road: 'Waiting: no road to ' + the(t.at === t.from ? t.to : t.from) + '.' }[t.why] || 'Waiting to pull out.';
    var f = s.front(t), ahead = f === t ? '' : 'In line. At the front: ';
    return words + ahead + ({ gate: 'waiting to get into ' + the(f.spot) + '.', road: 'no road to follow.', junction: 'waiting for a gap at the junction.', exit: 'the road past the junction is full.', ahead: 'waiting for the truck in front.' }[f.why] || 'moving up.');
  }

  function row(parent, o) {
    var e = make('div', '', parent); e.className = 'row';
    picto(o.good, e); make('span', nameOf(o.to), e);
    if (!o.road) { var w = make('em', o.trucks ? 'Road cut' : 'No road', e); if (!o.trucks) return; w.className = 'cut'; }
    var less = make('button', '−', e), n = make('b', o.trucks, e), more = make('button', '+', e);
    less.type = more.type = 'button'; less.setAttribute('aria-label', 'Fewer trucks to ' + the(o.to)); more.setAttribute('aria-label', 'More trucks to ' + the(o.to));
    less.disabled = !o.trucks; more.disabled = !s.free() || !o.road;
    less.addEventListener('click', function () { if (s.takeTruck(o.from, o.to, o.good)) { SOUND.tool(); changed(); } });
    more.addEventListener('click', function () { addTruck(o); });
    n.title = 'Trucks';
  }
  function addTruck(o) { if (s.addTruck(o.from, o.to, o.good)) { SOUND.truck(); changed(); } else { SOUND.no(); tell(s.free() ? 'It needs a road first.' : 'No free trucks. Take one off another haul.'); } }
  function info() {
    if (state === 'menu') return;
    var l = current(), title = '', words = '', c = picked && picked.cell, rows = [], builds = [], key;
    if (picked && picked.truck) {
      var t = s.trucks.filter(function (t) { return t.id === picked.truck; })[0];
      if (!t) { picked = null; } else { title = 'Truck'; words = truckNews(t); }
    }
    if (picked && !picked.truck) {
      var j = jams.filter(function (j) { return j.cell === c; })[0] || s.jams().filter(function (j) { return j.cell === c; })[0];
      if (s.buildings[c]) { title = nameOf(c); words = j && j.why === 'gate' && j.count > 2 ? reason(j) : status(c); rows = s.options(c); if (!rows.length && KINDS[s.buildings[c].kind].makes) words += ' Nothing takes ' + GOODS[KINDS[s.buildings[c].kind].makes].name.toLowerCase() + ' yet.'; }
      else if (s.spot(c)) { title = SPOTS[s.spot(c)].name; builds = s.choices(c); words = builds.length ? 'Build here:' : { rock: 'Stone, once the bridge needs it.', seam: 'Ore, once the bridge needs steel.' }[s.spot(c)] || ''; }
      else if (s.isRoad(c)) { title = s.over[c] ? 'Overpass' : s.junction(c) ? 'Junction' : 'Road'; words = j ? reason(j) : s.over[c] ? 'Two roads, no turning, no waiting.' : s.junction(c) ? 'Trucks slow down and take turns here.' : 'Clear road.'; }
      else picked = null;
    }
    if (!picked) { words = noteFor > 0 ? note : l ? l.say : progress(); }
    else if (noteFor > 0) words = note;
    var ok = !picked && l && l.ok && noteFor <= 0;
    key = [title, words, ok, builds.join(), c, rows.map(function (o) { return o.to + ' ' + o.trucks + o.road; }).join(), s.free() > 0].join('|');
    if (key === infoKey) return;
    infoKey = key;
    // Rebuilding the buttons would lose the keyboard's place.
    var at = [].indexOf.call($('rows').querySelectorAll('button'), document.activeElement);
    $('name').textContent = title; $('head').hidden = !title; $('tip').textContent = words; $('info').classList.toggle('lesson', !picked && !!l && noteFor <= 0);
    var box = $('rows'); box.textContent = '';
    rows.forEach(function (o) { row(box, o); });
    builds.forEach(function (k) {
      var b = make('button', '', box); b.type = 'button'; b.className = 'build'; picto(KINDS[k].makes, b); make('span', KINDS[k].name, b);
      b.addEventListener('click', function () { build(k, c); });
    });
    if (ok) { var b = make('button', 'Got it', box); b.type = 'button'; b.className = 'build'; b.addEventListener('click', function () { l.read = true; teach(); infoKey = ''; info(); }); }
    $('scrap').hidden = !picked || !s.buildings[c] || c === s.site;
    if (at >= 0) { var list = box.querySelectorAll('button'), next = list[Math.min(at, list.length - 1)]; if (next && !next.disabled) next.focus(); else canvas.focus({ preventScroll: true }); }
  }

  // ---------- Playing ----------

  function changed() { teach(); infoKey = ''; info(); hud(); store(); }
  function did(before) { if (!before) return false; undo.push(before); if (undo.length > 60) undo.shift(); return true; }
  function takeBack() {
    if (!undo.length || state !== 'playing') return;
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
    if (cells.length === 1 && cells[0] === s.site) { tell('The bridge stays.'); SOUND.no(); return; }
    if (!did(s.remove(cells))) { SOUND.no(); return; }
    SOUND.remove(); if (picked && cells.indexOf(picked.cell) >= 0) picked = null;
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
    if (c < 0) { picked = null; noteFor = 0; info(); return; }
    if (tool === 'oneway' && s.isRoad(c)) {
      if (s.junction(c)) { tell('That’s a junction. Tap the road between two of them.'); SOUND.no(); return; }
      if (did(s.turn(c))) { SOUND.tool(); buzz(); picked = null; noteFor = 0; changed(); cutOff(); }
      return;
    }
    if (tool === 'overpass' && s.isRoad(c)) {
      if (did(s.overpass(c))) { SOUND.build(); buzz(); noteFor = 0; changed(); cutOff(); } else { tell(s.canOver(c) ? 'All ' + region.overpasses + ' overpasses are in use.' : 'An overpass needs two roads crossing straight over each other.'); SOUND.no(); }
      return;
    }
    if (tool === 'remove' && (s.isRoad(c) || s.buildings[c])) { clear([c]); return; }
    noteFor = 0;
    if (x !== undefined && !s.spot(c)) {
      var best = touch.matches ? 24 : 16, hit = 0;
      s.trucks.forEach(function (t) { var b = bodies[t.id]; if (!b || !t.cur || t.gate) return; var p = toScreen(b.u, b.v, 0.15), d = Math.hypot(p[0] - x, p[1] - y); if (d < best) { best = d; hit = t.id; } });
      if (hit && !(s.junction(c) && jams.some(function (j) { return j.cell === c; }))) { picked = { truck: hit }; info(); return; }
    }
    picked = s.spot(c) || s.isRoad(c) ? picked && picked.cell === c ? null : { cell: c } : null;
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
  function extend(c) {
    var line = stroke.cells, n = line.length;
    if (c < 0 || !n && !s.passable(c)) return;
    if (!n) { line.push(c); return; }
    if (c === line[n - 1]) return;
    if (!stroke.moved) { $('banner').hidden = true; bannerFor = 0; }
    stroke.moved = true;
    var back = line.indexOf(c);
    if (back >= 0) { line.length = back + 1; return; }
    if (stroke.tool === 'remove') { line.push(c); return; }
    var way = stroke.tool === 'oneway' ? along(line[n - 1], c) : s.trace(line[n - 1], c, n > 1 ? s.heading(line[n - 2], line[n - 1]) : undefined);
    way.forEach(function (p) { var i = line.indexOf(p); if (i >= 0) line.length = i + 1; else line.push(p); });
  }
  function commit() {
    var k = stroke; stroke = null;
    if (!k || k.cells.length < 2 && k.tool !== 'remove') return;
    if (k.tool === 'remove') { clear(k.cells.filter(function (c) { return s.isRoad(c); })); return; }
    if (k.tool === 'oneway') { if (did(s.direct(k.cells))) { SOUND.tool(); buzz(); noteFor = 0; changed(); cutOff(); } return; }
    var spare = s.spare();
    if (!did(s.draw(k.cells, k.tool === 'overpass'))) { SOUND.no(); return; }
    SOUND.road(k.cells.length); buzz(); noteFor = 0;
    k.cells.forEach(function (c) { var p = middle(c); puff(p[0], p[1], 1); });
    changed();
    if (k.tool === 'overpass' && s.spare() === spare) tell('Roads joined. To go over one, cross it straight.');
  }

  function puff(u, v, size) { if (puffs.length < 90) puffs.push({ u: u, v: v, r: (2 + Math.random() * 2.5) * size, age: 0 }); }

  function news() {
    s.events.splice(0).forEach(function (e) {
      if (e.type === 'drop' && e.cell === s.site) { drops.push({ good: e.good, time: s.time }); if (drops.length > 400) drops.shift(); SOUND.drop(e.good); }
      else if (e.type === 'tow') { SOUND.tow(); for (var i = 0; i < 4; i++) puff(e.x, e.y, 1.4); if (state === 'playing' && !picked) tell('A truck lost its road and was towed home.'); }
      else if (e.type === 'gridlock' && !seen.gridlock && !picked && state === 'playing') { seen.gridlock = 1; tell('Gridlock! Trucks in a ring, each waiting for the next. They will squeeze past, slowly. ' + advice(), 9); }
      else if (e.type === 'stage') {
        lesson = 0; lessons().forEach(function (l) { l.read = false; }); tools(); choose(tool, true); picked = null; stroke = null; noteFor = 0; SOUND.stage();
        say(region.stages[s.stage - 1].name + ' done', '+' + s.stageNow().trucks + ' trucks. Next: ' + s.stageNow().name.toLowerCase() + '.', 4); changed();
      }
      else if (e.type === 'won') { SOUND.won(); crossing = 0; wonAt = 4.5; picked = stroke = null; say('The bridge is open!', 'Here they come.', 4); changed(); }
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
    if (worst && worst.count > 4) SOUND.honk();
    if (worst && worst.count > 2 && !seen[worst.why] && noteFor <= 0 && !current() && !picked) { seen[worst.why] = 1; tell(reason(worst), 10); }
    info();
  }

  var watched = 0;
  function update(dt) {
    owed += dt * speed;
    for (var n = 0; owed > STEP && n < 12; n++) { s.step(); owed -= STEP; news(); }
    if (n === 12) owed = 0;
    if ((watched += dt) > 0.25) { watched = 0; if (state !== 'menu') { watch(); teach(); } else s.events.length = 0; }
    if (state === 'menu') return;
    SOUND.frame(s.trucks.filter(function (t) { return t.q.length; }).length);
    if (bannerFor > 0 && (bannerFor -= dt) <= 0) $('banner').hidden = true;
    if (noteFor > 0 && (noteFor -= dt) <= 0) info();
    if (clock - savedAt > 5) store();
    if (wonAt > 0 && (wonAt -= dt) <= 0) finish();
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
    var list = [], site = s.buildings[s.site], g = s.stageNow().needs, part = 0, n;
    s.trucks.forEach(function (t) { var b = bodies[t.id]; if (b && t.cur && !t.gate) list.push({ t: t, u: b.u, v: b.v, angle: b.a, moving: t.q.length && !still.matches, fade: b.f }); });
    if (crossing >= 0) for (n = 0; n < 3; n++) { // Three trucks over the finished bridge.
      var v = ((s.site / s.W) | 0) + 0.3 - (crossing - n * 0.8); if (v < ((s.site / s.W) | 0) + 0.3 && v > 0.1) list.push({ t: { id: n, cargo: '', good: '' }, u: s.site % s.W + 0.62, v: v, angle: -Math.PI / 2, moving: true, fade: Math.min(1, (v - 0.1) * 3), h: v > 0.6 ? 0.18 : 0.02, d: s.site % s.W + ((s.site / s.W) | 0) - 0.4 + n * 0.01 });
    }
    Object.keys(g).forEach(function (k) { part += Math.min(1, site.stock[k] / g[k]) / Object.keys(g).length; });
    var l = state === 'playing' && !plain && !stroke && !picked ? current() : null, at = l && points(l);
    D.frame(target, s, {
      view: view, clock: clock, trucks: list, puffs: plain ? [] : puffs, pops: pops, picked: picked, built: s.won || state === 'menu' ? region.stages.length : s.stage + part,
      jams: plain || state === 'menu' ? [] : jams,
      signs: plain || state === 'menu' ? [] : Object.keys(stopped).filter(function (c) { return s.buildings[c] && /empty|full/.test(stopped[c].state) && s.time - stopped[c].since > 2.5; }).map(function (c) { return { cell: +c, state: stopped[c].state, good: stopped[c].good, high: 1.05 }; }),
      under: plain ? null : function (c) {
        c.lineCap = c.lineJoin = 'round';
        if (picked && picked.cell >= 0) { var p = middle(picked.cell); c.strokeStyle = INK; c.lineWidth = 0.08; c.strokeRect(p[0] - 0.47, p[1] - 0.47, 0.94, 0.94); }
        if (stroke && stroke.cells.length && stroke.tool !== 'remove') {
          rounded(c, stroke.cells); c.strokeStyle = INK; c.lineWidth = 0.7; c.stroke();
          rounded(c, stroke.cells); c.strokeStyle = stroke.tool === 'road' ? CREAM : '#E0A23A'; c.lineWidth = 0.54; c.stroke();
        }
      },
      above: plain ? null : function (c) {
        if (stroke && stroke.tool === 'remove') stroke.cells.forEach(function (n) { if (s.isRoad(n)) fill(c, n, 'rgba(163,53,42,.55)'); });
        if (hover >= 0 && state === 'playing' && (keys || !stroke)) { fill(c, hover, 'rgba(251,246,234,.22)'); c.strokeStyle = tool === 'remove' ? RED : INK; c.lineWidth = 2; c.stroke(); }
        if (stroke && stroke.cells.length > 1 && stroke.tool !== 'remove') { fill(c, stroke.cells[stroke.cells.length - 1], 'rgba(251,246,234,.35)'); c.strokeStyle = INK; c.lineWidth = 2.5; c.stroke(); }
        if (at) pointer(c, at, l);
      }
    });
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
    if (state === 'playing' || state === 'menu') { update(dt); follow(dt); }
    if (state !== 'paused') {
      clock += dt;
      puffs = puffs.filter(function (p) { return (p.age += dt * 1.4) < 1; });
      pops = pops.filter(function (p) { return (p.age += dt * 0.9) < 1; });
      if (crossing >= 0 && (crossing += dt * 1.1) > 9) crossing = 0;
    }
    if (glide) { var e = Math.min(1, dt * 6); view.x += (glide.x - view.x) * e; view.y += (glide.y - view.y) * e; if (Math.hypot(glide.x - view.x, glide.y - view.y) < 1) glide = null; }
    if (settle > 0 && (settle -= dt) <= 0) D.sharpen(view.k * view.dpr);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(sky, 0, 0);
    paint(ctx); lens();
    requestAnimationFrame(tick);
  }

  // ---------- Input ----------

  function mapAt(x, y) { var px = (x - view.x) / view.k / 32, py = (y - view.y) / view.k / 32 / D.RATIO; return [(px + py) / 2, (py - px) / 2]; }
  function cellAt(x, y) {
    var p = mapAt(x, y), u = Math.floor(p[0]), v = Math.floor(p[1]);
    // A finger near a building means the building. Taps land on what is drawn, which stands above its tile.
    if (touch.matches) for (var c = 0; c < s.size; c++) if (s.spot(c)) { var m = middle(c); if (Math.hypot(m[0] - p[0], m[1] - p[1]) < 0.8) return c; }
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
  });

  function faster() { speed = speed % 3 + 1; $('fast').textContent = speed + '×'; $('fast').classList.toggle('on', speed > 1); }
  function toggleSound() { SOUND.mute(!SOUND.muted()); $('mute').setAttribute('aria-pressed', SOUND.muted()); }
  $('mute').setAttribute('aria-pressed', SOUND.muted());
  $('mute').addEventListener('click', toggleSound);
  $('fast').addEventListener('click', faster);
  $('pause').addEventListener('click', pause);
  $('scrap').addEventListener('click', function () { if (picked) clear([picked.cell]); });
  $('close').addEventListener('click', function () { picked = null; info(); });
  $('again').addEventListener('click', go);
  $('restart').addEventListener('click', startOver);
  // A clicked button gives the keyboard back to the map.
  root.addEventListener('pointerup', function () { setTimeout(function () { if (state === 'playing' && document.activeElement !== canvas) canvas.focus({ preventScroll: true }); }, 0); });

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

  document.addEventListener('visibilitychange', function () { if (document.hidden) { pause(); SOUND.quiet(); } });
  window.addEventListener('pagehide', store);
  document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement) pause(); });
  window.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe($('stage'));
  if (document.fonts) document.fonts.load('700 20px Rokkitt').then(function () {}, function () {});
  menu();
  requestAnimationFrame(tick);
  window.SUPPLY_GAME = { sim: function () { return s; }, state: function () { return state; }, at: function (c) { var p = middle(c); return toScreen(p[0], p[1]); }, view: function () { return view; }, still: function () { return !glide; }, lesson: function () { var l = current(); return l && l.say; } }; // For testing.
})();
