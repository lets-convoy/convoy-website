// A copy of ../rockfall/game.js for the WebGPU test. The only changes: it saves under its own names, so nothing here
// touches your real Rockfall bests or tries, and there's no online play.
(function () {
  'use strict';
  var SIM = window.ROCKFALL, PACKS = window.ROCKFALL_PACKS, DAILY = window.ROCKFALL_DAILY, SCORES = window.CONVOY_SCORES, SOUND = window.ROCKFALL_SOUND, PAD = window.CONVOY_PAD, $ = function (id) { return document.getElementById(id); };
  var root = $('game'), canvas = $('view'), mini = $('mini'), touch = window.matchMedia('(hover: none) and (pointer: coarse)'), still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var D = window.ROCKFALL_DRAW.create(canvas, { keep: true }), END = null, room = null;
  window.ROCKFALL_PIECES_OUT = function () { return D ? D.pieces.count() : 0; }; // for the numbers in the corner
  var COLORS = ['#A9672F', '#3C5361', '#E0A23A', '#A3352A'], NAMES = ['Rust', 'Slate', 'Ochre', 'Red'];
  // state: 'menu', 'lobby', 'preview' for the flyover, 'playing', 'paused', 'handover' between turns, or 'over'
  // many: how many are taking turns here. turn: whose it is. results: what each scored. net: playing online, or null
  var s = null, state = 'menu', map = SIM.ORDER[0], many = 1, turn = 0, results = [], net = null;
  var keys = {}, held = { left: false, right: false }, pressed = { go: false }, drag = null, aimed = null;
  var slot = 0, last = 0, owed = 0, floats = [], view = null, moment = null, overAt = 0, tipFor = 0, told = {}, fps = 60, sharp = 2, endIn = 0;
  // fly: the flyover, rt seconds into the run it's showing. marks: the numbered places to be
  var fly = null, marks = [];
  // cut: jump the view, don't swing it
  var cut = false;
  // A hit you can't see is left to happen, then the game stops and plays it back: the camera flies over as time winds
  // back, it plays, and the camera flies home. In seconds: before and after the hit, how fast it plays, and how gently you're
  // given the game back. The flight takes longer the further it is, at speed meters a second, between quickest and slowest.
  // missed: hits still to show. replay: the one showing
  var REPLAY = { before: 0.5, after: 0.9, pace: 0.5, back: 0.7, speed: 220, quickest: 0.9, slowest: 1.8, skip: 0.6 };
  var tape = null, missed = [], replay = null, back = 0;

  // Anonymous counts, to learn where people stop. See the README.
  function stats(what, a, b) { var c = window.CONVOY_STATS; if (c && c[what]) c[what](a, b); }
  function text(el, v) { if (el.textContent !== String(v)) el.textContent = v; }
  function money(n) { return '$' + n.toLocaleString('en-US'); }
  // Saved things live in memory too, because storage can be blocked
  var memory = {};
  function load(k, or) { if (k in memory) return memory[k]; try { var v = JSON.parse(localStorage.getItem('rockfallgpu-' + k)); if (v !== null) return (memory[k] = v); } catch (e) {} return or; }
  function save(k, v) { memory[k] = v; try { localStorage.setItem('rockfallgpu-' + k, JSON.stringify(v)); } catch (e) {} }
  function best(id) { var d = DAILY.dateOf(id); return d ? kept(d).best : +load('best2-' + id, 0) || 0; }
  // The passes are 1 to 5, today's is 6, and the packs' mountains follow on
  var EVERY = PACKS.reduce(function (all, p) { return all.concat(p.maps); }, []);
  function mapNo(id) { var n = EVERY.indexOf(id); return DAILY.dateOf(id) ? SIM.ORDER.length + 1 : n < SIM.ORDER.length ? n + 1 : n + 2; }
  function packOf(id) { for (var i = 0; i < PACKS.length; i++) if (PACKS[i].maps.indexOf(id) >= 0) return i; return -1; }
  // The pack whose mountains are on offer. Today's Mountain isn't in one, so it stays where it was
  var pack = 0;
  function guest() { return !!net && !room.hosting; }
  // The mountain after this one: down the pack, then on to the next pack
  function after(id) { var p = packOf(id), n = PACKS[p].maps.indexOf(id) + 1; return n < PACKS[p].maps.length ? PACKS[p].maps[n] : PACKS[(p + 1) % PACKS.length].maps[0]; }

  // ---------- A whole area ----------

  // Roll a pack's mountains in order, from its first, and the damage adds up. { pack, scores: one per mountain done, total,
  // live: the roll that's going, run: the high score server watching the total }
  var area = null;
  function dropArea() { if (area && SCORES) SCORES.release(area.run); area = null; }
  function follows(id) { var p = packOf(id); return !!area && area.pack === p && PACKS[p].maps[area.scores.length] === id; }
  function areaBest(p) { return +load('area-' + PACKS[p].id, 0) || 0; }
  function enter(id) {
    var p = packOf(id), solo = !net && many === 1 && p >= 0;
    if (solo && follows(id) && area.scores.length) { area.live = s; return; }
    dropArea(); if (!solo || PACKS[p].maps[0] !== id) return;
    var a = area = { pack: p, scores: [], total: 0, live: s, run: null };
    if (SCORES && END) a.run = SCORES.hold({ board: 'rockfall-area-' + PACKS[p].id, read: function () { return a.total + (a.live ? a.live.score : 0); } });
  }
  function areaDone() { return !!area && area.scores.length === PACKS[area.pack].maps.length; }
  // Every mountain done: the total, and its own high score table
  function total() {
    var a = area, p = PACKS[a.pack], was = areaBest(a.pack), record = a.total > was, last = p.maps[p.maps.length - 1];
    if (record) save('area-' + p.id, a.total);
    map = after(last); save('map', map); overAt = performance.now(); area = null; pack = a.pack;
    var wrecked = a.wrecked, all = a.cars;
    panel(money(a.total) + (record ? '!' : ''), p.name + ', all ' + p.maps.length + ' mountains: ' + a.scores.map(money).join(', ') + '.' + (record ? ' A new best for the area.' : ''), { again: 'Next: ' + SIM.MAPS[map].name, leave: 'Menu', share: !!END });
    if (END) { if (SCORES) SCORES.take(a.run); END.show({ score: a.total, wrecked: wrecked, total: all, map: last, record: record, area: p.name }); }
  }

  // With more than one playing, the round goes on down the pack from the mountain it started on, and each player's
  // damage adds up. series: taking turns here. { sums: per player, before this mountain, next: the mountain that carries on }
  var series = null;
  function goesOn(id) { var p = packOf(id); return p >= 0 && PACKS[p].maps.indexOf(id) < PACKS[p].maps.length - 1; }
  function where(id) { var p = packOf(id); return PACKS[p].name + ', mountain ' + (PACKS[p].maps.indexOf(id) + 1) + ' of ' + PACKS[p].maps.length + '.'; }
  // The totals so far, best first, and what to call whoever's ahead
  function standings(totals, names, on, began, id) {
    var order = totals.map(function (v, n) { return n; }).sort(function (a, b) { return totals[b] - totals[a] || a - b; }), tie = order.length > 1 && totals[order[0]] === totals[order[1]], first = order[0];
    var title = tie ? on ? 'All square' : 'A tie' : names(first) + (on ? (names(first) === 'You' ? ' lead' : ' leads') : (names(first) === 'You' ? ' win' : ' wins') + (began ? ' ' + PACKS[packOf(id)].name : ''));
    return { order: order, title: title };
  }

  // ---------- Today's Mountain ----------

  // real: the next roll on today's mountain is one of the counted ones. Practice until it's asked for, so a try is never used by accident
  var real = false;
  // day: the date on the menu. picked: what today was when it was chosen, to notice midnight. counted: which of today's tries is rolling, or 0
  var day = DAILY.today(), picked = day, counted = 0;
  // What this browser remembers of a day. n: tries used. best: the most damage
  function kept(date) { var all = load('days', {}), d = all && all[date] || {}; return { n: Math.max(0, Math.min(DAILY.TRIES, d.n | 0)), best: d.best > 0 ? +d.best : 0 }; }
  function keep(date, what) { var all = Object.assign({}, load('days', {})); all[date] = Object.assign(kept(date), what); save('days', all); }
  function left(date) { return date === DAILY.today() ? DAILY.TRIES - kept(date).n : 0; }
  function runs(n) { return n === 1 ? '1 real run left' : (n || 'No') + ' real runs left'; }
  function when(date) { return new Date(date + 'T00:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }); }
  function toDay(date) { day = date; picked = DAILY.today(); real = false; return DAILY.add(date); }
  // Only a solo roll on today's mountain can count, and only as a real run
  function mayCount() { return !net && many === 1 && left(DAILY.dateOf(map)) > 0; }
  function counts() { return real && mayCount(); }
  // Practice or a real run, offered beside the mountains when there's a choice to make
  function kinds() {
    var on = !$('maps').hidden && state !== 'lobby' && mayCount();
    $('kinds').hidden = !on; if (!on) return;
    $('practice').setAttribute('aria-checked', !real); $('real').setAttribute('aria-checked', real);
    text($('real'), 'Real run · ' + left(DAILY.dateOf(map)) + ' left');
  }

  // ---------- Screens ----------

  function panel(title, note, o) {
    o = o || {};
    $('panel').hidden = false; text($('title'), title); text($('note'), note || ''); $('note').hidden = !note;
    $('maps').hidden = !o.maps; $('packs').hidden = !o.maps; $('players').hidden = !o.players; $('again').hidden = !o.again; if (o.again) text($('again'), o.again);
    $('together').hidden = !o.together || !room; $('restart').hidden = !o.restart; $('leave').hidden = !o.leave; if (o.leave) text($('leave'), o.leave); $('games').hidden = !o.games; $('volume').hidden = !o.volume;
    kinds(); $('results').hidden = !o.results; $('share').hidden = !o.share; $('keys').hidden = !!o.share; document.querySelector('#panel .pad').hidden = !!o.share;
    root.classList.toggle('menu', !!o.menu); $('hud').hidden = !!o.menu; $('pause').hidden = state !== 'playing'; $('touch').hidden = !(touch.matches && state === 'playing'); $('tip').hidden = true; if (state !== 'paused') unmark(); root.classList.remove('flying', 'recap');
  }
  function chosen() {
    var date = DAILY.dateOf(map), today = DAILY.today();
    if (packOf(map) >= 0) pack = packOf(map);
    $('packs').hidden = $('maps').hidden; text($('pack-name'), PACKS[pack].name); text($('pack-no'), 'Pack ' + (pack + 1) + ' of ' + PACKS.length + (areaBest(pack) ? ' · Best ' + money(areaBest(pack)) : ''));
    [].forEach.call($('maps').children, function (b) {
      var daily = b.dataset.map === 'daily', id = daily ? DAILY.add(date || today) : b.dataset.map, words = best(id) ? 'Best ' + money(best(id)) : 'Not yet rolled';
      b.setAttribute('aria-checked', daily ? !!date : b.dataset.map === map);
      b.hidden = !daily && packOf(b.dataset.map) !== pack;
      if (daily) { var d = date || today; b.firstChild.textContent = d === today ? 'Today’s Mountain' : when(d) + '’s mountain'; words = SIM.MAPS[id].name + ' · ' + (d === today && left(d) ? runs(left(d)) : best(id) ? words : 'for fun'); }
      b.querySelector('small').textContent = words;
    });
    // Other days, and the day's high scores
    var table = !!(SCORES && window.CONVOY_SERVER && window.CONVOY_SERVER.on), past = today > DAILY.FIRST;
    $('days').hidden = $('maps').hidden || !date || !(table || past);
    $('day-back').hidden = $('day-on').hidden = $('day-name').hidden = !past; $('day-scores').hidden = !table;
    if (date) { $('day-back').disabled = date <= DAILY.FIRST; $('day-on').disabled = date >= today; text($('day-name'), when(date)); }
    [].forEach.call($('players').querySelectorAll('button'), function (b) { b.setAttribute('aria-checked', +b.textContent === many); });
    if (state === 'menu') text($('note'), intro());
    kinds(); }
  function pick(id) {
    map = id === 'daily' ? toDay(DAILY.today()) : id; save('map', id); chosen();
    if (state === 'menu' || state === 'lobby') { show(map); if (state === 'menu') text($('note'), intro()); }
    else if (state === 'over' && !net) text($('again'), 'Roll ' + SIM.MAPS[map].name);
  }
  // On to the next pack, round and round, and its first mountain
  function turnPack(by) { pack = (pack + by + PACKS.length) % PACKS.length; pick(PACKS[pack].maps[0]); }
  function intro() {
    var date = DAILY.dateOf(map);
    if (date) return SIM.MAPS[map].name + ', ' + when(date) + '. ' + (date === DAILY.today() ? 'A new mountain every day. Practice all you like, then take up to three real runs for the high scores. ' : 'A past day, just for fun. ') + 'Aim, let go, then steer your one boulder into every group.';
    var p = packOf(map), first = many === 1 && PACKS[p].maps[0] === map;
    return SIM.MAPS[map].about + (first ? ' Roll all ' + PACKS[p].maps.length + ' of ' + PACKS[p].name + ' in order for an area high score.' : '') + ' Side by sides keep tearing up the mountain. You get one boulder. Aim it, let go, then steer it down and start an avalanche that catches every group.'; }
  // The mountain behind the menu, with the traffic going about
  function show(id) { if (!D) return; forget(); D.map(id); s = SIM.create(id); D.reset(); view = null; }
  function menu() {
    if (s && !s.over && state !== 'menu' && state !== 'lobby') stats('end', 'left');
    state = 'menu'; net = null; series = null; dropArea(); turn = 0; results = []; if (END) END.drop(); show(map); chosen();
    panel('Rockfall', intro(), { menu: true, maps: true, players: true, again: 'Roll', together: true, games: true });
    if (!D) { text($('note'), 'This test needs WebGL, which this browser doesn’t have or has turned off.'); $('again').hidden = $('together').hidden = true; }
  }
  function turnDay(by) { map = toDay(DAILY.date(DAILY.count(DAILY.dateOf(map)) + by)); chosen(); if (state === 'menu' || state === 'lobby') { show(map); if (state === 'menu') text($('note'), intro()); } }
  // Who's online, what the lobby says
  function lobby(v) {
    state = 'lobby'; if (!s || s.map !== map || s.phase !== 'aim') show(map); chosen();
    panel(v.title, v.note, { menu: true, maps: v.part === 'lobby' && room.hosting, again: v.start ? 'Start' : '', leave: v.back });
    $('room').hidden = false;
  }

  // Online, whether the boulder on screen is this device's to aim and steer
  function mine() { return !net || net.show === net.me; }
  function rolling() { return mine() ? 'Your turn' : 'Watching ' + NAMES[net.show]; }
  // The high score table takes the run that's about to be rolled here. A day's mountain waits for the let go, so looking costs no try
  function record() { var sim = s; if (DAILY.dateOf(map)) END.start(); else END.start({ board: 'rockfall-2-' + map, read: function () { return sim.score; } }); }
  // Today's boulder is away: that's one of the tries
  function spend() {
    var date = DAILY.dateOf(map), sim = s; if (!date || !counts()) return;
    counted = DAILY.TRIES + 1 - left(date); keep(date, { n: counted }); real = false; // Another one has to be asked for
    if (END) END.start({ board: 'rockfall-daily-' + date, attempt: counted, read: function () { return sim.score; } });
  }

  function begin(id) {
    state = 'playing'; map = id; show(id); counted = 0; owed = 0; last = 0; moment = null; drag = null; aimed = null; told = {}; floats = []; $('floats').textContent = ''; pressed.go = false;
    $('room').hidden = true; panel('', '', {}); $('panel').hidden = true; $('pause').hidden = false; $('touch').hidden = !touch.matches;
    var players = net ? net.people : many;
    enter(id);
    stats('start', { level: mapNo(id), map: DAILY.dateOf(id) ? 'daily' : id, players: players });
    if (net) stats('event', 'played-online', { players: players });
    if (END) { if (many > 1 && !net) END.start(); else if (mine()) record(); else END.drop(); }
    var scores = $('scores-open'); if (scores) scores.hidden = true; // The last roll's, which this one may not replace
    text($('who'), net ? rolling() : many > 1 ? NAMES[turn] + '’s turn' : !mayCount() ? '' : real ? 'Real run ' + (DAILY.TRIES + 1 - left(DAILY.dateOf(id))) + ' of ' + DAILY.TRIES : 'Practice');
    canvas.focus({ preventScroll: true }); hud(); drawMini(); preview();
  }

  // ---------- The flyover: where they are, before you aim ----------

  function floor(x, z) { return SIM.height(SIM.ground(s.map), x, z); }
  // The groups on the flyover's map, from the top down. The hidden camp is left out
  function targets() { return s.groups.map(function (g, i) { return { g: g, i: i }; }).filter(function (q) { return !q.g.secret; }).sort(function (a, b) { return b.g.z - a.g.z; }); }
  function preview() {
    state = 'preview'; root.classList.add('flying'); $('touch').hidden = true; $('pause').hidden = true;
    var stops = [{ t: 0, x: 0, z: SIM.TOP - 40 }];
    targets().forEach(function (q, n) {
      var t = (SIM.TOP - q.g.z) / 100;
      mark(q.i, t, q.g.x, floor(q.g.x, q.g.z) + 9, q.g.z, n + 1 + (q.g.ring ? ' · Camp' : ''));
      stops.push({ t: t, x: q.g.x, z: q.g.z });
    });
    // It opens on the whole mountain, then goes down it
    fly = { rt: 0, wait: 2.4, age: 0, stops: stops, end: stops[stops.length - 1].t };
    say(touch.matches ? 'Find your line. Tap to skip' : 'Find your line. Space skips', 99);
  }
  function mark(i, t, x, y, z, words) { var e = document.createElement('span'); e.className = 'mark'; e.textContent = words; e.hidden = true; $('floats').appendChild(e); marks.push({ e: e, i: i, t: t, x: x, y: y, z: z }); }
  // Afterwards, the same trip again: what was hit and what got away. then: what comes next
  function recap(then, words) {
    state = 'recap'; unmark(); $('panel').hidden = true; $('pause').hidden = true; $('touch').hidden = true; $('yours').hidden = true; root.classList.add('flying', 'recap');
    var stops = [{ t: 0, x: 0, z: SIM.TOP - 40 }];
    s.groups.map(function (g, i) { return { g: g, i: i }; }).filter(function (q) { return !q.g.secret || s.found; }).sort(function (a, b) { return b.g.z - a.g.z; }).forEach(function (q) {
      var t = (SIM.TOP - q.g.z) / 100, mine = s.cars.filter(function (c) { return c.pack === q.i; }), down = mine.filter(function (c) { return c.state !== 'drive'; }).length;
      mark(q.i, t, q.g.x, floor(q.g.x, q.g.z) + 9, q.g.z, !down ? 'Missed' : down === mine.length ? 'All ' + down : down + ' of ' + mine.length);
      marks[marks.length - 1].e.classList.add(!down ? 'missed' : down === mine.length ? 'all' : 'some');
      stops.push({ t: t, x: q.g.x, z: q.g.z });
    });
    fly = { rt: 0, wait: 1.8, age: 0, stops: stops, end: stops[stops.length - 1].t, then: then };
    say((words || money(s.score)) + (touch.matches ? '. Tap to skip' : '. Space skips'), 99);
  }
  function recapped() { var then = fly.then; unmark(); root.classList.remove('flying', 'recap'); overAt = performance.now(); state = 'over'; then(); }
  function unmark() { marks.forEach(function (m) { m.e.remove(); }); marks = []; fly = null; }
  // Looking down on the whole of it, then sliding from each place to the next
  function over() {
    if (fly.wait > 0) return { x: 0, y: floor(0, 120), z: 120, far: 4.2 };
    var list = fly.stops, i = 0; while (i < list.length - 2 && list[i + 1].t < fly.rt) i++;
    var a = list[i], b = list[i + 1], k = Math.max(0, Math.min(1, (fly.rt - a.t) / (b.t - a.t || 1))), x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k;
    return { x: x * 0.6, y: floor(x, z), z: z, far: 1.3 };
  }
  function flying(dt) {
    fly.age += dt;
    if (fly.wait > 0) fly.wait -= dt;
    else fly.rt += dt * (state === 'recap' ? 1.3 : 1.8);
    if (fly.rt > fly.end + (state === 'recap' ? 1.6 : 0.6)) return state === 'recap' ? recapped() : ready();
    if (state === 'preview') SIM.place(s, fly.age);
  }
  function ready() {
    if (state !== 'preview') return;
    state = 'playing'; fly = null; root.classList.remove('flying'); SIM.place(s, 0); owed = 0; $('pause').hidden = false; $('touch').hidden = !touch.matches;
    say(!mine() ? NAMES[net.show] + '’s turn. Watch' : touch.matches ? 'Swipe or use the arrows to aim, then Let go' : 'Aim with A and D or drag, then press Space', 8);
  }
  function start() {
    SOUND.wake(); fullScreen();
    if (state === 'lobby') { if (room.on === 'lobby' && room.hosting && room.ready()) room.count(startCrew); return; }
    if (state === 'over' && net && net.more) { if (room.hosting) onward(); return; }
    if (state === 'over' && net) { if (packOf(net.map) >= 0) map = after(net.map); net = null; if (room.hosting) room.lobby(); else room.again(); return; }
    if (state === 'recap') return;
    if (state === 'over' && areaDone()) { total(); return; }
    if (state === 'handover') { begin(map); return; }
    if (state === 'paused') { resume(); return; }
    if (state === 'preview') { ready(); return; }
    // Midnight went by with the menu up: show the new mountain before rolling it
    if (DAILY.dateOf(map) && day === picked && picked !== DAILY.today()) { map = toDay(DAILY.today()); menu(); return; }
    turn = 0; results = []; begin(map);
  }
  function fullScreen() { var el = document.documentElement; if (touch.matches && el.requestFullscreen && !document.fullscreenElement) el.requestFullscreen().catch(function () {}); }
  function pause() {
    if (state !== 'playing') return; state = 'paused'; SOUND.quiet(); release();
    panel('Paused', net ? (mine() ? 'Your turn is skipped if you’re away for 20 seconds.' : 'The others carry on without you.') : counted ? 'This real run is used, even if you leave or start over.' : area && area.scores.length ? 'Leaving ends your run through ' + PACKS[area.pack].name + '.' : '', { again: 'Keep rolling', restart: !net && !(area && area.scores.length), leave: net ? 'Leave game' : 'Menu', volume: true });
  }
  function resume() { if (state !== 'paused') return; state = 'playing'; last = 0; $('panel').hidden = true; $('pause').hidden = false; $('touch').hidden = !touch.matches; canvas.focus({ preventScroll: true }); }

  // A run is over: the score is in, and whoever's next gets the mountain
  function finish() {
    var got = { score: s.score, wrecked: s.wrecked, total: s.total, combo: s.best }, hits = s.hits, was = best(map), record = got.score > was && (many === 1 || !!net), date = DAILY.dateOf(map);
    if (record) { if (date) keep(date, { best: got.score }); else save('best2-' + map, got.score); }
    stats('end', 'won', { wrecked: Math.min(10, Math.floor(got.wrecked / s.total * 10)) * 10 }); SOUND.done(); SOUND.quiet(); release(); overAt = performance.now();
    var note = 'You caught ' + hits + ' of ' + s.crossings + ' groups and wrecked ' + got.wrecked + ' of ' + got.total + ' side by sides.' + (s.found ? ' You found their hidden camp.' : '');
    if (net) { net.got = got; net.record = record; net.scores[net.me] = { score: got.score, wrecked: got.wrecked, done: true }; return; }
    if (area && area.live === s) { area.live = null; area.scores.push(got.score); area.total += got.score; area.wrecked = (area.wrecked || 0) + got.wrecked; area.cars = (area.cars || 0) + got.total; }
    var on = packOf(map) >= 0 ? after(map) : null;
    // The next mountain is picked, ready to roll. Another can still be chosen from the list
    function next() { if (!on) return; map = on; save('map', map); pack = packOf(map); }
    if (many > 1) {
      results[turn] = got; turn++;
      if (turn < many) return recap(function () { state = 'handover'; panel(money(got.score), note + ' Pass it to ' + NAMES[turn] + '.', { again: NAMES[turn] + '’s turn', leave: 'Menu' }); });
      var here = map, carried = series && series.next === here && series.sums.length === many ? series : null;
      var totals = results.map(function (r, i) { return r.score + (carried ? carried.sums[i] : 0); }), more = goesOn(here), st = standings(totals, function (n) { return NAMES[n]; }, more, !!carried, here);
      series = more ? { sums: totals, next: on } : null;
      var these = results.map(function (r, i) { return NAMES[i] + ' ' + money(r.score); }).join(', ');
      recap(function () {
        next();
        panel(st.title, more || carried ? where(here) + ' On this one: ' + these + '.' : '', { results: true, again: on ? 'Next: ' + SIM.MAPS[on].name : 'Play again', leave: 'Menu', games: !more, share: !!END });
        list(st.order.map(function (i) { return { n: i, name: NAMES[i], score: totals[i], done: true }; }));
        var top = results.map(function (r, i) { return i; }).sort(function (a, b) { return results[b].score - results[a].score; })[0];
        if (END) END.show({ score: results[top].score, wrecked: results[top].wrecked, total: got.total, map: here, record: false });
      });
    } else {
      var more = date ? left(date) : 0, tail = !date || date !== DAILY.today() ? '' : counted ? ' ' + runs(more) + ' today.' : more ? ' Practice, so it isn’t on the table.' : ' Just for fun, so it isn’t on the table.', here = map, going = area;
      // The score goes in straight away. The panel waits for the flyover
      if (END) END.show({ score: got.score, wrecked: got.wrecked, total: got.total, map: here, record: record });
      recap(function () {
        var title = money(got.score) + (record ? '!' : ''), said = note + (record ? ' A new best.' : '') + tail;
        if (areaDone()) return panel(title, said, { again: PACKS[going.pack].name + ' total', share: !!END });
        next();
        if (going) return panel(title, said + ' ' + PACKS[going.pack].name + ' so far: ' + money(going.total) + ', ' + going.scores.length + ' of ' + PACKS[going.pack].maps.length + ' mountains.', { again: 'Next: ' + SIM.MAPS[map].name, leave: 'Menu', share: !!END });
        panel(title, said, { again: on ? 'Next: ' + SIM.MAPS[map].name : 'Roll again', leave: 'Menu', maps: true, games: true, share: !!END }); chosen();
      });
    }
  }
  function list(rows) {
    $('results').textContent = '';
    rows.forEach(function (r) { var li = document.createElement('li'), dot = document.createElement('i'); dot.style.background = COLORS[r.n]; li.appendChild(dot); li.appendChild(document.createTextNode(r.name + ' ' + money(r.score) + (r.done ? '' : ' and rolling'))); $('results').appendChild(li); });
  }

  // ---------- Online: one boulder at a time, and everyone watches ----------

  // Whoever's turn it is aims and steers, and sends what they pressed. Every other device plays the same moves through the
  // same rules, so they see the same avalanche. The host says whose turn it is.
  // net.turn: the turn the host is on. net.show: the one on this screen. net.logs: the moves of each turn, as far as they've
  // come in. n: how many steps of the rules have been taken
  var played = null; // The last round that reached its end here
  function who(n) { return n === net.me ? 'You' : NAMES[n]; }
  function everyone() { return net.scores.map(function (p, n) { return { n: n, name: who(n), score: p.score, done: p.done }; }).sort(function (a, b) { return b.score - a.score || a.n - b.n; }); }
  function fresh(run, me, people, id) {
    var o = { run: run, me: me, people: people, map: id, turn: 0, show: 0, log: [], logs: [], scores: [], send: 0, heard: {}, n: 0, at: 0, last: 0, lean: 0, aim: null, ended: false, told: false, wait: 0, stall: 0, after: 0, seen: 0, got: null, record: false, sums: [], totals: null, more: false };
    for (var n = 0; n < people; n++) { o.logs.push({ log: [], n: 0 }); o.scores.push({ score: 0, wrecked: 0, done: false }); o.heard[n] = 0; o.sums.push(0); }
    return o;
  }
  function table() {
    var here = net.map, more = goesOn(here), began = net.sums.some(function (v) { return v > 0; });
    var totals = net.scores.map(function (p, n) { return net.sums[n] + p.score; }), st = standings(totals, who, more, began, here);
    net.told = true; net.totals = totals; net.more = more; played = net.run; state = 'over'; release(); SOUND.quiet(); overAt = performance.now();
    // Between mountains everyone stays in the round, and the host's next one starts it again
    if (!more && (net.me === 0 || room.on === 'playing')) room.over();
    var got = net.got || { score: net.scores[net.me].score, wrecked: net.scores[net.me].wrecked, total: s.total };
    if (END) END.show({ score: got.score, wrecked: got.wrecked, total: got.total, map: here, record: net.record });
    var note = more || began ? where(here) + ' On this one: ' + net.scores.map(function (p, n) { return who(n) + ' ' + money(p.score); }).join(', ') + '.' : '';
    if (!room.hosting) note += more ? ' The host starts the next one.' : ' The host picks the next mountain.';
    panel(st.title, note.trim(), { results: true, again: more ? room.hosting ? 'Next: ' + SIM.MAPS[after(here)].name : '' : 'Back to the crew', leave: 'Leave game', share: !!END });
    list(st.order.map(function (n) { return { n: n, name: who(n), score: totals[n], done: true }; }));
  }
  // The next mountain of the pack, with the same people in the same places
  function onward() {
    var o = fresh(++room.run, 0, net.people, after(net.map)); o.sums = net.totals;
    for (var n = 1; n < o.people; n++) if (room.players[n] && room.players[n].gone) o.scores[n].done = true;
    net = o; begin(o.map);
  }
  function startCrew() {
    var players = room.start(); net = fresh(room.run, 0, players.length, map);
    begin(map);
  }
  // The mountain again, fresh, for the next one up
  function follow(k) {
    net.show = k; net.n = 0; net.at = 0; net.last = 0; net.lean = 0; net.aim = null; net.ended = false; net.wait = 0; net.log = [];
    show(net.map); owed = 0; moment = null; drag = null; aimed = null; floats = []; $('floats').textContent = ''; pressed.go = false; release(); told = {};
    state = 'playing'; $('panel').hidden = true; $('pause').hidden = false; $('touch').hidden = !touch.matches;
    text($('who'), rolling()); if (mine() && END) record();
    say(!mine() ? NAMES[k] + '’s turn. Watch' : touch.matches ? 'Your turn! Aim, then Let go' : 'Your turn! Aim, then press Space', 5);
    hud(); drawMini();
  }
  // Run every frame: has this turn been seen out, and is it time for the next?
  function turns(dt) {
    if (!net || state !== 'playing' || net.turn <= net.show) return;
    var theirs = net.logs[net.show];
    if (!net.ended) {
      // The host has moved on. Watchers first see the rest of the moves they have
      if (!mine() && (net.n < theirs.n || replay || missed.length)) return;
      if (mine() && !s.over) { s.over = true; forget(); finish(); }
      net.ended = true;
    }
    if ((net.wait += dt) < 1.5) return;
    if (net.turn >= net.people) table(); else follow(net.turn);
  }
  function num(v, a, b) { return typeof v === 'number' && v >= a && v <= b ? v : null; }
  // What another device says it pressed, checked before it's believed: [step, lean, let go, aim or null]
  function moves(log) {
    return Array.isArray(log) && log.length <= 8000 && log.every(function (e) { return Array.isArray(e) && num(e[0], 0, 20000) !== null && num(e[1], -1, 1) !== null && (e[2] === 0 || e[2] === 1) && (e[3] === null || num(e[3], -1, 1) !== null); });
  }
  function tally(p) { return p && num(p.score, 0, 2e7) !== null && num(p.wrecked, 0, 500) !== null ? { score: p.score, wrecked: p.wrecked, done: !!p.done } : null; }
  function take(k, m) {
    var n = num(m.n, 0, 20000);
    if (n !== null && n >= net.logs[k].n && moves(m.log)) net.logs[k] = { log: m.log, n: n };
  }
  function wire(dt) {
    if (!net || (net.send -= dt) > 0) return; net.send = 0.1;
    if (room.hosting) {
      if (s && mine() && net.turn === 0) { net.logs[0] = { log: net.log, n: net.n }; net.scores[0] = { score: s.score, wrecked: s.wrecked, done: net.ended || net.scores[0].done }; }
      // Someone who has gone quiet stops where they were, so nobody waits for them
      for (var i = 1; i < net.people; i++) if ((net.heard[i] += 0.1) > 45) net.scores[i].done = true;
      if (net.turn < net.people) {
        var up = net.turn, p = net.scores[up], n = net.logs[up].n;
        // No moves for a while, with their turn not finished, means they've paused or wandered off
        if (n !== net.seen) { net.seen = n; net.stall = 0; } else net.stall += 0.1;
        if (!p.done && net.stall > (n ? 20 : 45)) p.done = true;
        if (p.done && (net.after += 0.1) > 4) { net.turn++; net.after = 0; net.stall = 0; net.seen = 0; }
      }
      var of = Math.min(net.turn, net.people - 1);
      for (var k = 1; k < net.people; k++) room.tell(k, { t: 'all', run: room.run, you: k, map: net.map, people: net.people, turn: net.turn, of: of, sums: net.sums, n: net.logs[of].n, log: net.logs[of].log, scores: net.scores });
    } else if (s) {
      var up2 = mine() ? net.show : -1;
      room.send({ t: 'me', run: net.run, turn: up2, n: net.n, log: up2 < 0 ? [] : net.log, score: s.score, wrecked: s.wrecked, done: net.ended });
    }
  }
  function hear(n, m) {
    if (room.hosting) {
      if (!net || m.t !== 'me' || m.run !== room.run || !net.scores[n]) return;
      net.heard[n] = 0;
      if (m.turn !== n || net.turn !== n || net.scores[n].done) return;
      take(n, m);
      var p = tally({ score: m.score, wrecked: m.wrecked, done: m.done }); if (p) net.scores[n] = p;
      return;
    }
    if (m.t === 'all' && typeof m.map === 'string' && DAILY.dateOf(m.map)) DAILY.add(DAILY.dateOf(m.map));
    if (m.t !== 'all' || !SIM.MAPS.hasOwnProperty(m.map) || !(m.you > 0 && m.you < 4) || !Array.isArray(m.scores)) return;
    var people = Math.max(2, Math.min(4, Math.floor(m.people) || 2)), of = num(m.of, 0, people - 1), up = num(m.turn, 0, people);
    if (of === null || up === null || of % 1 || up % 1) return;
    if (!net && m.run === played) return; // Back with the crew, and the last of that round is still arriving
    if (!net || net.run !== m.run) { // The first news of a round starts it, so there's no one message to miss
      var you = Math.floor(m.you); if (you >= people) return;
      room.run = m.run; room.playing(you); net = fresh(m.run, you, people, m.map);
      if (Array.isArray(m.sums)) net.sums = net.sums.map(function (v, k) { return num(m.sums[k], 0, 2e8) || 0; });
      SOUND.wake(); begin(m.map);
    }
    net.turn = Math.max(net.turn, up);
    take(of, m);
    m.scores.forEach(function (q, k) { var p = tally(q); if (p && k < net.people && !(k === net.me && net.got)) net.scores[k] = p; });
  }
  function gone(n) { if (net && net.scores[n] && n >= net.turn) net.scores[n].done = true; }

  // ---------- Each step ----------

  // The boulder on screen has stopped
  function stopped() {
    forget();
    if (!net) return finish();
    net.ended = true;
    if (mine()) finish();
    // Everyone flies over what that turn did, then it's on to the next
    recap(function () { state = 'playing'; $('panel').hidden = true; $('pause').hidden = false; $('touch').hidden = !touch.matches; owed = 0; }, (mine() ? 'You' : NAMES[net.show]) + ' got ' + money(s.score));
  }

  function steer() {
    var v = (keys.ArrowRight || keys.KeyD || held.right ? 1 : 0) - (keys.ArrowLeft || keys.KeyA || held.left ? 1 : 0);
    if (!v && PAD && PAD.stick && Math.abs(PAD.stick.x) > 0.2) v = PAD.stick.x;
    return v;
  }
  function release() { keys = {}; drag = null; ['left', 'right'].forEach(function (k) { held[k] = false; $('t-' + k).classList.remove('on'); }); }
  function act() {
    if (state === 'preview') { if (fly.age > 0.4) ready(); return; }
    if (state === 'recap') { if (fly.age > 0.9) recapped(); return; }
    if (state === 'playing' && replay) { if (replay.age > 0.4 && replay.phase !== 'home') home(REPLAY.skip); return; }
    if (state !== 'playing' || !s || s.phase !== 'aim' || !mine()) return;
    pressed.go = true;
  }
  // A group you can see being hit needs no telling: it's in the picture, and near enough to make out. Only the rest are
  // played back
  var SEEN = 130; // meters from your boulder
  function seen(e) {
    var p = view && view.spot(e.x, e.y + 1, e.z);
    return !!p && p[0] > 0 && p[0] < root.clientWidth && p[1] > 0 && p[1] < root.clientHeight && Math.hypot(s.ball.x - e.x, s.ball.z - e.z) < SEEN;
  }
  function watch(e, words) {
    // With your boulder done, the camera is already going to see it
    if (s.ball.state !== 'roll' || s.ball.z <= SIM.BOTTOM + 15 || seen(e)) return;
    missed.push({ x: e.x, y: e.y, z: e.z, age: 0, words: words, step: tape.n });
  }
  // Once the crash has had time to happen, the game stops where it is and shows it
  function rewind() {
    var m = missed[0];
    if (replay || !m || tape.n - m.step < REPLAY.after / SIM.DT && !s.over) return;
    missed.shift();
    var from = Math.max(0, m.step - Math.round(REPLAY.before / SIM.DT)), to = Math.min(tape.n - 1, m.step + Math.round(REPLAY.after / SIM.DT));
    var far = Math.hypot(m.x - s.ball.x, m.z - s.ball.z), flight = still.matches ? 0 : Math.max(REPLAY.quickest, Math.min(REPLAY.slowest, far / REPLAY.speed));
    replay = { x: m.x, y: m.y, z: m.z, age: 0, phase: 'out', t: 0, k: 0, flight: flight, at: tape.n - 1, now: tape.n - 1, from: from, to: to, home: D.eye(), sim: tape.stage(s), put: D.aside((tape.n - from) * SIM.DT) };
    tape.show(replay.sim, replay.at); $('tip').hidden = true;
    text($('replay-what'), m.words); text($('replay-skip'), touch.matches ? 'Tap to skip' : 'Space to skip');
  }
  function smooth(u) { return u * u * (3 - 2 * u); }
  function home(flight) { var r = replay; r.phase = 'home'; r.t = 0; r.flight = Math.min(r.flight, flight); r.left = r.at; r.out = r.k; }
  function replaying(dt) {
    var r = replay, was = Math.floor(r.at), u;
    r.age += dt; r.t += dt; u = r.flight ? Math.min(1, r.t / r.flight) : 1;
    if (r.phase === 'out') { // Winding back on the way there
      r.k = smooth(u); r.at = r.now + (r.from - r.now) * r.k;
      if (u === 1) { r.phase = 'play'; r.at = r.from; }
    } else if (r.phase === 'play') {
      r.at = Math.min(r.to, r.at + dt * REPLAY.pace / SIM.DT);
      for (var i = was + 1; i <= r.at; i++) tape.events(i).forEach(function (e) { D.event(r.sim, e); noise(e); });
      // It rests on the last of it for a moment
      if (r.at >= r.to && (r.rest = (r.rest || 0) + dt) > 0.4) home(r.flight);
    } else { // And catching up on the way home
      r.k = r.out * (1 - smooth(u)); r.at = r.left + (r.now - r.left) * smooth(u);
    }
    tape.show(r.sim, r.at);
    if (r.phase === 'home' && u === 1) r.done = true; // once it's been drawn from home
  }
  function replayed() { replay.put(); replay = null; back = REPLAY.back; }
  function forget() { if (replay) replayed(); missed = []; back = 0; tape = window.ROCKFALL_REPLAY.create(); }
  function noise(e) {
    if (e.type === 'wreck') SOUND.wreck();
    else if (e.type === 'blast') { SOUND.thud(20); if (e.big) SOUND.boom(); }
    else if (e.type === 'clack') SOUND.clack(e.hard);
    else if (e.type === 'thud') SOUND.thud(e.hard);
    else if (e.type === 'crack') SOUND.thud(9);
    else if (e.type === 'crunch') SOUND.thud(16);
  }
  // How fast the game runs: it eases back to normal just after a replay
  function pace(dt) {
    if (back <= 0) return 1;
    back = Math.max(0, back - dt);
    return 1 - 0.7 * back / REPLAY.back;
  }
  function say(words, time) { var t = $('tip'); t.textContent = words; t.hidden = false; tipFor = time; }
  function once(key, words) { if (!told[key] && mine()) { told[key] = 1; say(words, 4.5); } }
  function float(x, y, z, words, big) { if (floats.length > 2) { floats.shift().e.remove(); } var e = document.createElement('span'); e.textContent = words; if (big) e.className = 'big'; // each on its own line, so two at once can both be read
    slot = (slot + 1) % 3; e.style.marginTop = -slot * 28 + 'px'; $('floats').appendChild(e); floats.push({ e: e, x: x, y: y + 4, z: z, age: 0 }); }

  // What's pressed for the next step of the rules: from here, or from whoever's being watched
  function input() {
    if (!mine()) {
      var log = net.logs[net.show].log, out = { turn: net.lean, go: false };
      while (net.at < log.length && log[net.at][0] <= net.n) { var e = log[net.at++]; net.lean = out.turn = e[1]; if (e[0] === net.n) { out.go = !!e[2]; if (e[3] !== null) out.aim = e[3]; } }
      return out;
    }
    var lean = steer(), go = pressed.go, aim = aimed; pressed.go = false; aimed = null;
    if (net) {
      // In quarters and hundredths, so there's little to send
      lean = Math.round(lean * 4) / 4; if (aim !== null) { aim = Math.round(aim * 100) / 100; if (aim === net.aim) aim = null; else net.aim = aim; }
      if (lean !== net.last || go || aim !== null) { net.log.push([net.n, lean, go ? 1 : 0, aim]); net.last = lean; }
    }
    var p = { turn: lean, go: go }; if (aim !== null) p.aim = aim;
    return p;
  }
  function step() {
    SIM.step(s, input());
    tape.record(s);
    if (net) net.n++;
    s.events.forEach(function (e) {
      D.event(s, e);
      if (e.type === 'wreck') { SOUND.wreck(); float(e.x, e.y, e.z, '+' + money(e.worth) + (e.combo > 2 ? ' ×' + SIM.multiplier(e.combo).toFixed(1).replace('.0', '') : ''), e.combo > 4 || e.by === 'boulder'); if (e.by === 'boulder') once('direct', 'Hit by your own boulder counts triple'); if (e.by === 'tree') once('felled', 'The tree came down on them'); if (e.by === 'pileup') once('pileup', 'Pile-up! They’re driving into the wrecks'); if (!moment || e.combo >= moment.combo) moment = { combo: e.combo, shot: true }; }
      else if (e.type === 'blast') { SOUND.thud(20); if (e.big) { SOUND.boom(); float(e.x, e.y, e.z, '+' + money(SIM.TANK.worth), true); once('tank', 'Fuel drums! They go up if anything touches them'); } }
      else if (e.type === 'loose') once('loose', 'Avalanche! Every rock you hit sets off more');
      else if (e.type === 'clack') SOUND.clack(e.hard);
      else if (e.type === 'thud') SOUND.thud(e.hard);
      else if (e.type === 'go') { SOUND.go(); $('tip').hidden = true; spend(); }
      else if (e.type === 'hit') { float(e.x, e.y + 5, e.z, e.n + ' of ' + s.crossings + ' groups', true); watch(e, e.n + ' of ' + s.crossings + ' groups'); }
      else if (e.type === 'sweep') { SOUND.full(); say('Every group! Clean sweep, +' + money(SIM.LINE.sweep), 4); }
      else if (e.type === 'secret') { say((mine() ? 'You' : NAMES[net.show]) + ' found their hidden camp!', 3); if (e.x !== undefined) watch(e, 'The hidden camp'); }
      else if (e.type === 'crack') SOUND.thud(9);
      else if (e.type === 'crunch') SOUND.thud(16);
    });
  }

  // ---------- The dials and the little map ----------

  function hud() {
    if (!s) return;
    text($('score'), money(s.score)); text($('count'), s.wrecked + ' of ' + s.total + ' wrecked');
    root.classList.toggle('rolling', s.phase !== 'aim'); root.classList.toggle('watching', !!net && !mine());
    if (mine() && s.phase === 'roll' && s.ball.state === 'roll') once('steer', touch.matches ? 'Now steer it with the arrows' : 'Now steer it with A and D');
    var others = $('others'); others.hidden = !net || state !== 'playing';
    if (net && !others.hidden) { var rows = everyone(); while (others.children.length > rows.length) others.lastChild.remove(); rows.forEach(function (r, i) { var li = others.children[i]; if (!li) { li = others.appendChild(document.createElement('li')); li.appendChild(document.createElement('i')); li.appendChild(document.createTextNode('')); } li.firstChild.style.background = COLORS[r.n]; text(li.lastChild, r.name + ' ' + money(r.score)); }); }
  }
  // The mountain from above, downhill at the top, following the boulder down
  var SPAN = { x: 130, z: 450 }, backing = {};
  function chart(id) {
    if (backing[id]) return backing[id];
    var c = document.createElement('canvas'), x = c.getContext('2d'), g = SIM.ground(id), W = 140, H = Math.round(W * SPAN.z / SPAN.x), look = window.ROCKFALL_DRAW.LOOKS[SIM.MAPS[id].look], i, j; c.width = W; c.height = H;
    function to(px, pz) { return [(px + SPAN.x) / (2 * SPAN.x) * W, (pz + SPAN.z) / (2 * SPAN.z) * H]; }
    for (i = 0; i < W; i += 2) for (j = 0; j < H; j += 2) { var wx = (i / W) * 2 * SPAN.x - SPAN.x, wz = (j / H) * 2 * SPAN.z - SPAN.z, shade = (SIM.height(g, wx + 6, wz) - SIM.height(g, wx - 6, wz)) / 14; x.fillStyle = look.a; x.fillRect(i, j, 2, 2); x.fillStyle = shade > 0 ? 'rgba(34,51,63,' + Math.min(0.5, shade) + ')' : 'rgba(251,246,234,' + Math.min(0.5, -shade) + ')'; x.fillRect(i, j, 2, 2); }
    function line(pts, color, wide) { x.strokeStyle = color; x.lineWidth = wide; x.beginPath(); pts.forEach(function (p, n) { var q = to(p[0], p[1]); x[n ? 'lineTo' : 'moveTo'](q[0], q[1]); }); x.stroke(); }
    var water = [], road = []; for (var z = SPAN.z; z >= -SPAN.z; z -= 10) { water.push([SIM.river(id, z), z]); road.push([SIM.trail(id, z), z]); }
    line(water, look.water, 4); line(road, look.road, 3);
    SIM.routes(id).slice(0, -1).forEach(function (r) { line(r.pts, look.scar, 1); });
    return (backing[id] = c);
  }
  function drawMini() {
    if (!s || $('hud').hidden) return;
    var x = mini.getContext('2d'), base = chart(s.map), W = base.width * 2; if (mini.width !== W) { mini.width = W; mini.height = W; }
    var lead = s.ball.z; s.props.forEach(function (p) { if (p.state === 'roll' && p.z < lead) lead = p.z; });
    var mid = Math.max(-290, Math.min(280, lead - 60));
    function px(v) { return Math.max(4, Math.min(W - 4, (v + SPAN.x) / (2 * SPAN.x) * W)); } function pz(v) { return (v - mid + SPAN.x) / (2 * SPAN.x) * W; }
    x.fillStyle = '#C6CFC0'; x.fillRect(0, 0, W, W); x.drawImage(base, 0, pz(-SPAN.z), W, pz(SPAN.z) - pz(-SPAN.z));
    function dot(v, r, color, edge) { x.beginPath(); x.arc(px(v.x), pz(v.z), r, 0, 7); x.fillStyle = color; x.fill(); if (edge) { x.lineWidth = 2; x.strokeStyle = edge; x.stroke(); } }
    s.cars.forEach(function (c) { if (c.state === 'drive') dot(c, 4, '#E0A23A', '#22333F'); else if (c.state === 'rest' || c.state === 'fly') dot(c, 3.5, '#22333F'); });
    s.trees.forEach(function (t) { if (!t.down) dot(t, t.hard ? 5 : 3, t.hard ? '#4B4C4E' : '#3F5A36'); });
    s.props.forEach(function (p) { if (p.state !== 'gone') dot(p, p.type === 'rock' ? 5 : 4, p.type === 'rock' ? '#7D868A' : '#A3352A', '#22333F'); });
    s.crew.forEach(function (c) { dot(c, 3.5, window.ROCKFALL_DRAW.CREW[c.name]); });
    targets().forEach(function (q, n) { if (q.g.hit) return; dot(q.g, 11, '#A3352A', '#FBF6EA'); x.fillStyle = '#FBF6EA'; x.font = '800 16px Rokkitt, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(n + 1, px(q.g.x), pz(q.g.z) + 1); });
    if (s.phase === 'aim') { x.beginPath(); x.moveTo(px(s.ball.x), pz(s.ball.z)); x.lineTo(px(s.ball.x + Math.sin(s.aim) * 60), pz(s.ball.z - Math.cos(s.aim) * 60)); x.strokeStyle = '#A3352A'; x.lineWidth = 4; x.stroke(); }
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
    var scale = state === 'playing' && !replay ? pace(dt) : 1;
    if (state === 'playing') rewind();
    if (state === 'preview' || state === 'recap') flying(dt);
    else if (state === 'playing' && replay) { replaying(dt); scale = REPLAY.pace; }
    else if (state === 'playing') {
      if (mine()) {
        // A go that ends with a crash still to show waits for it
        if (!net || !net.ended) { for (owed += dt * scale; owed >= SIM.DT && !s.over; owed -= SIM.DT) step(); if (s.over && !missed.length) stopped(); }
      } else {
        // Play what's come in. Far behind, say after the page was hidden, skip to nearly now; a little behind, hurry
        var theirs = net.logs[net.show], behind = theirs.n - net.n;
        if (behind > 600) { while (net.n < theirs.n - 60 && !s.over) step(); missed = []; floats.forEach(function (f) { f.e.remove(); }); floats = []; cut = true; behind = theirs.n - net.n; }
        for (owed += dt * scale * (behind > 90 ? 2 : 1); owed >= SIM.DT && net.n < theirs.n && !s.over; owed -= SIM.DT) step();
        if (net.n >= theirs.n) owed = 0;
        if (s.over && !net.ended && !missed.length) stopped();
      }
    } else if (state === 'menu' || state === 'lobby') {
      // The traffic goes about behind the menu
      for (owed += dt; owed >= SIM.DT; owed -= SIM.DT) SIM.step(s, { watch: true });
      if (s.phase !== 'aim' || s.t > 18) { show(map); }
    }
    turns(dt);
    var moving = state !== 'paused';
    var seen = replay ? replay.sim : s; // What's on screen: now, or then
    if (moving) D.tick(seen, replay && replay.phase !== 'play' ? 0 : dt * scale, still.matches);
    var w = root.clientWidth, h = root.clientHeight; if (!w || !h) return;
    // Draw fewer pixels if a device can't keep up
    fps += (1 / Math.max(0.001, dt) - fps) * 0.05; if (++frames > 60 && fps < 45 && sharp > 0.75) { sharp = Math.max(0.75, Math.min(sharp, window.devicePixelRatio || 1) - 0.35); frames = 0; }
    var ghosts = [];
    view = D.draw(seen, { watch: state === 'menu' || state === 'lobby', w: w, h: h, ratio: Math.min(sharp, window.devicePixelRatio || 1), dt: moving ? dt : 0.0001, ghosts: ghosts, fly: fly ? over() : null, shot: state === 'playing' || state === 'paused' ? replay : null, cut: cut });
    cut = false; if (replay && replay.done) replayed();
    root.classList.toggle('replaying', !!replay);
    $('replay').hidden = !replay || state !== 'playing';
    // The numbers in the flyover, and again while you aim
    marks.forEach(function (m) { var p = view.spot(m.x, m.y, m.z), on = (state === 'preview' || state === 'recap' ? fly.wait > 0 || m.t > fly.rt - 0.6 && m.t < fly.rt + 2.5 : state === 'playing' && s.phase === 'aim' && !s.groups[m.i].hit) && p && p[0] > 0 && p[0] < w && p[1] > 0 && p[1] < h; m.e.hidden = !on; if (on) m.e.style.transform = 'translate(' + p[0] + 'px,' + p[1] + 'px) translate(-50%,-100%)'; });
    // Yours is marked, so you don't lose it among the others it sets off
    var yours = state === 'playing' && !replay && s.phase === 'roll' && s.ball.state === 'roll' && view.spot(s.ball.x, s.ball.y + 5, s.ball.z);
    $('yours').hidden = !yours; if (yours) $('yours').style.transform = 'translate(' + yours[0] + 'px,' + yours[1] + 'px) translate(-50%,-100%)';
    // The picture to share is the busiest moment, taken just after it happens, while the canvas still has it
    if (moment && moment.shot && state === 'playing' && !replay && mine()) { moment.wait = (moment.wait || 0) + dt; if (moment.wait > 0.25) { moment.shot = false; moment.picture = snap(); } }
    floats = floats.filter(function (f) {
      if (moving && !replay) f.age += dt; var p = view.spot(f.x, f.y + f.age * 5, f.z);
      if (f.age > 1.6 || state !== 'playing' && state !== 'paused') { f.e.remove(); return false; }
      f.e.hidden = !p; if (p) f.e.style.transform = 'translate(' + p[0] + 'px,' + p[1] + 'px) translate(-50%,-50%)'; return true;
    });
    if (state === 'playing' && tipFor > 0 && (tipFor -= dt) <= 0) $('tip').hidden = true;
    // The rumble grows with how much rock is on the move
    var moved = 0; if (state === 'playing' && s.phase === 'roll') s.props.concat(s.ball).forEach(function (p) { if (p.state === 'roll') moved++; });
    if (state === 'playing') SOUND.frame(moved ? Math.min(40, 14 + moved * 4) : 0, false);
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
      if (state === 'playing' || state === 'preview' || state === 'recap') { e.preventDefault(); SOUND.wake(); if (!e.repeat) act(); }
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
  canvas.addEventListener('pointerdown', function (e) {
    if (state === 'preview' || state === 'recap') { e.preventDefault(); act(); return; }
    if (state !== 'playing' || !s || s.phase !== 'aim' || !mine()) return;
    e.preventDefault(); SOUND.wake(); try { canvas.setPointerCapture(e.pointerId); } catch (x) {} drag = { id: e.pointerId, x: e.clientX, aim: s.aim };
  });
  // Drag across the mountain to turn it
  canvas.addEventListener('pointermove', function (e) { if (drag && e.pointerId === drag.id && state === 'playing' && s.phase === 'aim') aimed = drag.aim + (e.clientX - drag.x) / Math.max(320, root.clientWidth) * 1.4; });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (n) { canvas.addEventListener(n, function () { drag = null; }); });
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

  ['practice', 'real'].forEach(function (id) { $(id).addEventListener('click', function () { SOUND.wake(); real = id === 'real'; kinds(); }); });
  $('pack-back').addEventListener('click', function () { SOUND.wake(); turnPack(-1); });
  $('pack-on').addEventListener('click', function () { SOUND.wake(); turnPack(1); });
  $('day-back').addEventListener('click', function () { SOUND.wake(); turnDay(-1); });
  $('day-on').addEventListener('click', function () { SOUND.wake(); turnDay(1); });
  $('day-scores').addEventListener('click', function () { SOUND.wake(); SCORES.look('rockfall-daily-' + DAILY.dateOf(map)); });
  ['daily'].concat(EVERY).forEach(function (id) { var b = document.createElement('button'); b.type = 'button'; b.dataset.map = id; b.setAttribute('role', 'radio'); b.appendChild(document.createTextNode(id === 'daily' ? 'Today’s Mountain' : SIM.MAPS[id].name)); b.appendChild(document.createElement('small')); b.addEventListener('click', function () { SOUND.wake(); pick(id); }); b.addEventListener('mousedown', function (e) { e.preventDefault(); }); $('maps').appendChild(b); });
  [1, 2, 3, 4].forEach(function (n) { var b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.setAttribute('role', 'radio'); b.addEventListener('click', function () { SOUND.wake(); many = n; chosen(); }); b.addEventListener('mousedown', function (e) { e.preventDefault(); }); $('players').appendChild(b); });
  root.classList.toggle('touching', touch.matches);

  if (window.CONVOY_END) END = window.CONVOY_END.create({
    name: 'Rockfall', folder: 'rockfall', icon: '🪨', box: $('share'),
    link: function (run) { var d = DAILY.dateOf(run.map); return d ? '?day=' + d : ''; },
    lines: function (run) { if (run.area) return [run.wrecked + ' side by sides off the mountains of ' + run.area, Array(Math.min(8, Math.ceil(run.wrecked / run.total * 8)) + 1).join('💥') + Array(9 - Math.min(8, Math.ceil(run.wrecked / run.total * 8))).join('⬜')]; var k = Math.min(8, Math.ceil(run.wrecked / 10)), d = DAILY.dateOf(run.map); return [run.wrecked + ' of ' + run.total + ' side by sides off ' + SIM.MAPS[run.map].name + (d ? ', ' + when(d) : ''), Array(k + 1).join('💥') + Array(9 - k).join('⬜')]; },
    scene: function () { return moment && moment.picture || snap(); }
  });
  map = load('map') === 'daily' ? toDay(DAILY.today()) : SIM.MAPS.hasOwnProperty(load('map')) ? load('map') : SIM.ORDER[0];
  // A shared link opens its day
  var asked = /[?&]day=(\d{4}-\d\d-\d\d)/.exec(location.search);
  if (asked && DAILY.real(asked[1])) map = toDay(asked[1]);
  if (window.CONVOY_ROOM) room = window.CONVOY_ROOM({
    game: 'rockfall', name: 'Rockfall', version: 17, most: 4, box: $('room'), go: $('again'), colors: COLORS, place: 'boulder',
    show: function (v) { if (v.part === 'lobby' || v.part === 'choose' || v.title) { if (state === 'preview' || state === 'playing' || state === 'paused') stats('end', 'left'); if (!room.hosting || v.part === 'lobby') net = null; lobby(v); } },
    message: hear, took: function (n) { if (net && net.scores[n]) { if (n > net.turn) net.scores[n].done = false; net.heard[n] = 0; } }, left: gone, away: function () {},
    hostAway: function () { say('The host’s page is in the background', 4); },
    lost: function () { net = null; },
    background: function (dt) { wire(dt); }
  });
  if (window.CONVOY_MUSIC) CONVOY_MUSIC.start({ game: 'rockfall', muted: SOUND.muted, mute: mute, pause: pause, level: function () { return state === 'playing' ? 1 : state === 'preview' || state === 'recap' || state === 'over' || state === 'handover' ? 0.5 : 0; } });
  if (PAD) PAD.start({
    choices: function () { return state === 'playing' || state === 'preview' || state === 'recap' ? null : [].filter.call($('panel').querySelectorAll('button, a, input'), function (e) { return e.offsetParent; }); },
    first: function () { return $('again'); },
    press: function (button) { SOUND.wake(); if (state === 'playing' || state === 'preview' || state === 'recap') { if (button === 0 || button === 7) act(); if (button === 9) pause(); return true; } if (button === 9 && state === 'paused') { resume(); return true; } return false; }
  });
  window.addEventListener('pointerdown', function () { SOUND.wake(); }, { once: true });
  // step skips the replays
  window.ROCKFALL_GAME = { get state() { return state; }, get sim() { return s; }, get net() { return net; }, get results() { return results; }, get replay() { return replay; }, act: act, skip: function () { if (state === 'recap') recapped(); }, step: function (n) { ready(); if (net && (!mine() || net.ended)) return; while (n-- && s && !s.over) { step(); missed = []; } if (state === 'playing' && s.over) stopped(); } };

  menu(); requestAnimationFrame(frame); if (room) room.enter();
})();
