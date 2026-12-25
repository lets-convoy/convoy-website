// Camp Kitchen: input, screens and the frame loop. The rules are in sim.js and the pictures in draw.js.
(function () {
  'use strict';
  // The game works without the high scores or the server.
  var SCORES = window.CONVOY_SCORES || ['start', 'finish', 'drop', 'pad', 'choices'].reduce(function (o, name) { o[name] = function () {}; return o; }, {}), NET = window.KITCHEN_NET, CREW = window.KITCHEN_CREW, SHARE = window.KITCHEN_SHARE;
  var SIM = window.KITCHEN_SIM, BOT = window.KITCHEN_BOT, D = window.KITCHEN_DRAW, SOUND = window.KITCHEN_SOUND, $ = function (id) { return document.getElementById(id); };
  var root = $('game'), view = $('view'), touch = window.matchMedia('(hover: none) and (pointer: coarse)'), still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var HELPER = { think: 0.9, ahead: false }; // The helper is an average cook, so you still have to work
  var s = null, state = 'menu', crew = 1, last = 0, owed = 0, endedAt = 0, endIn = 0, memory = {}, tipFor = 0, tips = [], told = {}, held = {}, helperIn = [], stepIn = 0, nagIn = 0;
  var ui = { time: 0, mine: [0], names: {}, pops: [], puffs: [], tarp: 0, shake: 0, calm: false, playing: false, hints: [] };

  // Who runs each cook: auto is the computer, by itself or standing in for someone. net is only there online:
  // { host, code, me, seats: the crew in the lobby, run, ... }
  var auto = [], net = null, two = false, peek = false, told2 = 0, marks = [], recap = null, NAMES = ['Rust', 'Slate', 'Ochre', 'Mist'], COLORS = ['#A9672F', '#3C5361', '#E0A23A', '#8FA3AB'];
  function me() { return ui.mine[0]; }
  function guest() { return !!net && !net.host; }
  // A guest's own guesses can run ahead, so the score only counts once the host has said it. It never goes down.
  function score() { return guest() ? told2 : s.score; }
  // Anonymous counts, to learn where people stop. See the README.
  function stats(what, a, b) { var c = window.CONVOY_STATS; if (c && c[what]) c[what](a, b); }

  // Alone and with a helper are different games, so each has its own best
  function key() { return 'camp-kitchen-best-' + crew; }
  function best() { try { return Math.max(memory[key()] || 0, +localStorage.getItem(key()) || 0); } catch (e) { return memory[key()] || 0; } }
  function keep(v) { memory[key()] = v; try { localStorage.setItem(key(), v); } catch (e) {} }
  function text(id, v) { if ($(id).textContent !== String(v)) $(id).textContent = v; }
  for (var i = 0; i < SIM.STRIKES; i++) $('hungry').appendChild(document.createElement('i'));

  function shapeOf() { return root.clientWidth / Math.max(1, root.clientHeight - 80) > 1.1 ? 'wide' : 'tall'; }
  function resize() {
    var w = root.clientWidth, h = root.clientHeight; if (!w || !h) return;
    if (!net) s.turn(shapeOf()); root.classList.toggle('wide', s.map === 'wide');
    var hud = document.querySelector('.hud').getBoundingClientRect(); root.style.setProperty('--tip', hud.bottom + 1 + 'px');
    if (net && state === 'playing' && touch.matches && s.map !== shapeOf()) tip(s.map === 'tall' ? 'upright' : 'sideways');
    D.size(view, w, h, Math.min(2, window.devicePixelRatio || 1), { top: hud.bottom + 4, bottom: h - 4 }, s);
  }

  // ---------- Screens ----------

  // buttons: { again: 'words', ... }. The rest are hidden.
  var ROW = ['again', 'helper', 'together', 'restart', 'leave', 'games'];
  function show(title, note, buttons, part) {
    text('title', title); text('note', note);
    ROW.forEach(function (id) { $(id).hidden = !buttons[id]; if (buttons[id] && id !== 'games') text(id, buttons[id]); });
    $('choose').hidden = part !== 'choose'; $('lobby').hidden = part !== 'lobby'; $('share').hidden = part !== 'over'; $('keys').hidden = !!part;
    $('panel').hidden = false; $('panel').scrollTop = 0; root.classList.add('busy');
    var first = ROW.filter(function (id) { return !$(id).hidden; })[0]; if (first && part !== 'choose') $(first).focus({ preventScroll: true });
  }
  function idle() { s = new SIM.Sim(5, { map: shapeOf() }); auto = []; ui.mine = [0]; ui.names = {}; ui.hints = []; ui.pops = []; ui.puffs = []; ui.tarp = ui.shake = 0; $('tip').hidden = true; tipFor = 0; tips = []; peek = false; SOUND.quiet(); root.classList.add('menu'); resize(); }
  function menu() {
    if (state !== 'menu') stats('end', 'left');
    SCORES.drop(); state = 'menu'; two = false; idle();
    show('Camp Kitchen', 'Hungry trucks are rolling into camp, and jeeps won’t wait long. Run, cook, carry and wash up. Never serve it raw.', { again: 'Cook alone', helper: 'With a helper', together: 'Play together', games: true });
  }
  // cooks: how many. o: { map, mine, auto, names, late } for playing together
  function begin(cooks, o) {
    o = o || {}; crew = cooks; two = !!o.two;
    s = new SIM.Sim(Math.floor(Math.random() * 4294967296), { cooks: crew, map: o.map || shapeOf() }); s.follow = guest();
    auto = o.auto || s.cooks.map(function (_, i) { return i > 0; }); ui.mine = o.mine || [0]; ui.names = o.names || (crew > 1 ? { 0: 'You' } : {});
    told = {}; tips = []; endIn = 0; held = {}; told2 = 0; marks = []; helperIn = [1, 0.5, 1, 1.5]; ui.pops = []; ui.puffs = []; ui.tarp = ui.shake = 0; $('tip').hidden = true; tipFor = 0; root.classList.remove('menu');
    var box = document.querySelector('dialog.scores'); if (box && box.open) box.close();
    resume(); last = owed = 0; resize(); hud(); tip('start');
    // The score server listens from the start, so someone who comes in halfway has no table to be on.
    if (o.late) SCORES.drop(); else SCORES.start({ board: crew > 1 ? 'camp-kitchen-crew' : 'camp-kitchen', read: score });
    stats('start', { level: Math.max(1, s.convoy + 1), players: crew });
    if (net) stats('event', 'played-online', { players: net.people });
  }
  function resume() { state = 'playing'; peek = false; $('panel').hidden = true; root.classList.remove('busy'); if (!net) last = owed = 0; view.focus({ preventScroll: true }); }
  // Online, the panel opens but the game goes on: pausing mustn't stop it for everyone else.
  function pause() {
    if (state !== 'playing' || s.state !== 'playing' || peek) return;
    letGo();
    if (net) { peek = true; show('Still cooking', 'The game goes on while this is open.', { again: 'Back to it', leave: 'Leave game' }); return; }
    state = 'paused'; SOUND.quiet(); show('Paused', s.fed + ' of ' + s.total + ' trucks fed, score ' + s.score.toLocaleString(), { again: 'Keep cooking', restart: 'Start over', leave: 'Menu' });
  }
  function finish() {
    if (state === 'over') return;
    state = 'over'; peek = false; endedAt = performance.now(); SOUND.quiet(); if (worker) background();
    var won = s.state === 'won', points = s.score, b = best(), record = points > b; if (record) keep(points);
    told2 = Math.max(told2, points); stats('end', won ? 'won' : 'lost'); SCORES.finish(points);
    recap = { score: points, record: record, fed: s.fed, total: s.total, crew: crew, marks: marks.slice() }; $('recap').textContent = SHARE.rows(recap);
    var words = (won ? '' : 'Five trucks left hungry, and the rest drove on by.\n') + s.fed + ' of ' + s.total + ' trucks fed, ' + s.perfect + (s.perfect === 1 ? ' dish' : ' dishes') + ' just right.\nYou scored ' + points.toLocaleString() + '.' + (record ? ' That’s your best yet!' : ' Your best is ' + b.toLocaleString() + '.') + (guest() ? '\nWaiting for the host to start another.' : '');
    show(won ? (s.hungry ? 'Kitchen’s closed' : 'Everyone’s fed') : 'Word got around', words,
      net ? (net.host ? { again: 'Back to the crew', leave: 'Leave game' } : { leave: 'Leave game' }) : two ? { again: 'Cook again', leave: 'Menu' } : { again: 'Cook alone', helper: 'With a helper', together: 'Play together', games: true }, 'over');
  }
  function go(cooks) {
    SOUND.wake();
    if (state === 'paused' || peek) return resume();
    if (state === 'over' && performance.now() - endedAt < 700) return;
    if (state === 'lobby') { if (net && net.host && net.code) startCrew(); return; }
    if (state === 'over' && net) { toLobby(); return; }
    if (state === 'over' && two) { here(); return; }
    if (state !== 'playing') begin(cooks);
  }

  // One line at a time, the first time it matters. Short, so each fits on one row.
  var TIPS = {
    start: 'Tap the sausages, then the grill', ready: 'It’s cooked! Tap it, then the truck', jeep: 'Jeeps are in a hurry. Feed them first', wagon: 'Wagons wait longer, but order two dishes',
    wood: 'The fire’s low. Chop wood, then feed it', corn: 'Corn needs shucking before the grill', trout: 'For trout, tap the creek and catch one', plates: 'Dirty plates! Pick them up and wash them',
    raccoon: 'A raccoon! Tap it to chase it off', wind: 'Wind moves the heat along the grill', rain: 'Rain! The fire needs more wood',
    burnt: 'Burnt. Tap it to scrape it off', early: 'That’s still raw! It cools when you lift it', spat: 'Never serve it raw. They lose patience', noplates: 'No clean plates. Wash some at the tub', upright: 'Turn your phone upright for this one', sideways: 'Turn your phone sideways for this one'
  };
  var PAIR = 'Rust: WASD and Space. Slate: arrows and Enter';
  var KEYED = { start: 'Click the sausages, then the grill. Or run with WASD and press Space', raccoon: 'A raccoon! Click it, or run at it and press Space' };
  function tip(name) { if (told[name]) return; told[name] = true; tips.push(name); if (tips.length > 3) tips.splice(1, 1); }
  function tell(dt) {
    if (tipFor > 0 && (tipFor -= dt) <= 0) $('tip').hidden = true;
    if (tipFor <= 0 && tips.length) { var n = tips.shift(); text('tip', n === 'start' && two ? PAIR : (!touch.matches && KEYED[n]) || (TIPS[n] || n).replace(/Tap|tap/g, function (w) { return touch.matches ? w : w === 'Tap' ? 'Click' : 'click'; })); $('tip').hidden = false; tipFor = 4.5; }
  }

  // ---------- What just happened, shown and heard ----------

  function pop(words, p, color) { if (p) ui.pops.push({ text: words, x: p.x, y: p.y - D.unit() * 0.9, age: 0, life: 1.2, color: color }); }
  function puff(p, n, color) { if (!still.matches && p) for (var i = 0; i < n && ui.puffs.length < 80; i++) ui.puffs.push({ x: p.x + (Math.random() - 0.5) * 30, y: p.y, r: 4 + Math.random() * 6, vx: (Math.random() - 0.5) * 20, vy: -20 - Math.random() * 40, age: 0, life: 0.8 + Math.random() * 0.8, color: color || '#8FA3AB' }); }
  var BAD = '#FF9A7F', PLAIN = '#F3E6CB';
  function react() {
    var L = D.where(), fire = D.point(s, { type: 'fire' });
    s.events.splice(0).forEach(function (e) {
      var spot = e.spot != null ? D.point(s, { type: 'grill', i: e.spot }) : null, truck = e.slot != null ? D.point(s, { type: 'truck', i: e.slot }) : null, t = e.type;
      if (t === 'call') { stats('reach', { level: e.convoy + 1 }); if (e.convoy) { pop(e.name + ' convoy', { x: L.x, y: L.road - 10 }, PLAIN); SOUND.arrive(); } if (e.convoy === 1) tip('wagon'); if (e.convoy === 2) tip('corn'); if (e.convoy === 4) tip('trout'); }
      else if (t === 'parked') { if (e.kind === 0) { pop(SIM.TRUCKS[0].mood, truck); tip('jeep'); } }
      else if (t === 'honk') { SOUND.honk(e.kind); nagIn = 2; }
      else if (t === 'put') { SOUND.put(); puff(spot, 3, PLAIN); }
      else if (t === 'grab' || t === 'drop' || t === 'cleared') SOUND.move();
      else if (t === 'took') SOUND.move();
      else if (t === 'early') { SOUND.no(); pop('Still raw!', spot, BAD); tip('early'); }
      else if (t === 'spat') { SOUND.spit(); ui.shake = 0.6; pop('Raw! Yuck!', truck, BAD); tip('spat'); }
      else if (t === 'caught' || t === 'washed') { SOUND.splash(); pop(t === 'caught' ? 'Got one!' : '+' + e.n + (e.n > 1 ? ' plates' : ' plate'), D.point(s, { type: t === 'caught' ? 'creek' : 'wash' }), PLAIN); }
      else if (t === 'chopped' || t === 'prepped') SOUND.chop();
      else if (t === 'no') { if (ui.mine.indexOf(e.cook) >= 0) { SOUND.no(); var c = s.cooks[e.cook]; pop(e.why, D.point(s, { type: 'walk', x: c.x, y: c.y - 1.2 }), PLAIN); if (e.why === 'No clean plates') tip('noplates'); } }
      else if (t === 'ready') { SOUND.ready(); tip('ready'); }
      else if (t === 'burnt') { SOUND.toss(); puff(spot, 8, '#3C5361'); tip('burnt'); }
      else if (t === 'scraped') { SOUND.toss(); puff(spot, 4, '#3C5361'); }
      else if (t === 'toss') { SOUND.toss(); puff(fire, 5, '#3C5361'); }
      else if (t === 'serve') { SOUND.serve(e.stage === 'ready'); pop((e.stage === 'ready' ? 'Just right +' : 'Crispy +') + e.points, truck); }
      else if (t === 'fed') { var k = s.slots[e.slot].truck; marks.push(k && k.orders.every(function (o) { return o.done !== 'crisp'; }) ? 2 : 1); SOUND.fed(); if (s.fed === 2) tip('plates'); }
      else if (t === 'convoy') pop('Whole convoy fed! +150', { x: L.x, y: L.grate - L.spot });
      else if (t === 'hungry') { marks.push(0); SOUND.hungry(); ui.shake = 1; pop('Left hungry', truck, BAD); }
      else if (t === 'stoke') { SOUND.log(); puff(fire, 8, '#E0A23A'); }
      else if (t === 'low') tip('wood');
      else if (t === 'tarp') SOUND.tarp();
      else if (t === 'scorched') { SOUND.scorch(); ui.shake = 1; puff(fire, 22, '#3C5361'); pop('The tarp caught fire!', { x: L.x, y: L.grate - L.spot }, BAD); }
      else if (t === 'rain' || t === 'wind') tip(t); else if (t === 'eyes') tip('raccoon');
      else if (t === 'spark') SOUND.scorch();
      else if (t === 'stamped') { SOUND.toss(); var at = D.point(s, { type: e.at }); puff(at, 7, '#8FA3AB'); pop('+15', at); }
      else if (t === 'shoo') { SOUND.bang(); var p = D.point(s, { type: 'walk', x: e.x, y: e.y }); pop('Shoo! +25', p); puff(p, 5, '#C9A26B'); }
      else if (t === 'stolen') { SOUND.stolen(); pop('Stolen!', spot, BAD); }
      else if (t === 'end') { if (!endIn) endIn = 1.4; if (e.won) SOUND.won(); }
    });
    hud();
  }
  function hud() {
    $('heat').style.width = Math.min(100, s.fire) + '%'; root.classList.toggle('low', s.fire < 32); root.classList.toggle('fierce', s.fire >= 90); text('fed', s.fed + '/' + s.total); text('score', score().toLocaleString());
    [].forEach.call($('hungry').children, function (el, i) { el.classList.toggle('gone', i >= SIM.STRIKES - s.hungry); }); $('hungry').setAttribute('aria-label', s.hungry + ' of ' + SIM.STRIKES + ' trucks left hungry');
    // Point at where the thing in your hands goes
    var to = [];
    ui.mine.forEach(function (n) {
      var h = s.cooks[n] && s.cooks[n].hand; if (!h || state !== 'playing') return;
      if (h.kind === 'log') to.push({ type: 'fire' }); else if (h.kind === 'dirty') to.push({ type: 'wash' }); else if (!h.prepped) to.push({ type: 'board' });
      else if (h.plated) s.slots.forEach(function (_, i) { if (s.wants(i, h.food)) to.push({ type: 'truck', i: i }); }); else s.grill.forEach(function (g, i) { if (!g) to.push({ type: 'grill', i: i }); });
    });
    ui.hints = to;
  }

  // ---------- Input ----------

  function can() { return state === 'playing' && s.state === 'playing' && !peek; }
  // Every order a player gives goes through here. A guest's also goes to the host.
  function order(n, o) { if (guest()) { net.ahead.order(s, n, o); net.resend = 0.25; NET.send({ t: 'do', run: net.run, o: net.ahead.open }); } else CREW.apply(s, n, o); }
  function send(n, t, now) { order(n, { to: CREW.aim(t), now: now ? 1 : 0 }); }
  function mute() { SOUND.mute(!SOUND.muted()); $('mute').setAttribute('aria-pressed', SOUND.muted()); }
  $('mute').setAttribute('aria-pressed', SOUND.muted()); ['mute', 'pause'].forEach(function (id) { $(id).addEventListener('mousedown', function (e) { e.preventDefault(); }); });
  $('mute').addEventListener('click', mute); $('pause').addEventListener('click', pause); $('again').addEventListener('click', function () { go(1); }); $('helper').addEventListener('click', function () { go(2); });
  $('restart').addEventListener('click', function () { SOUND.wake(); if (two) here(); else begin(crew); }); $('together').addEventListener('click', function () { SOUND.wake(); if (state === 'over' && performance.now() - endedAt < 700) return; choose(); });
  $('leave').addEventListener('click', function () { SOUND.wake(); if (state === 'over' && performance.now() - endedAt < 700) return; part(); menu(); });
  $('share-text').addEventListener('click', function () {
    var b = $('share-text'), string = SHARE.text(recap); function say(w) { b.textContent = w; clearTimeout(b.timer); b.timer = setTimeout(function () { b.textContent = 'Share'; }, 2000); }
    function copy() { SHARE.copy(string).then(function () { say('Copied!'); }, function () { say('Didn’t work'); }); }
    if (touch.matches && navigator.share) navigator.share({ text: string }).catch(function (e) { if (e.name !== 'AbortError') copy(); }); else copy();
  });
  view.addEventListener('pointerdown', function (e) { if (e.button || !can()) return; e.preventDefault(); SOUND.wake(); send(me(), D.hit(s, e.clientX, e.clientY)); });
  root.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  document.addEventListener('touchmove', function (e) { if (state === 'playing') e.preventDefault(); }, { passive: false });

  var WAYS = { w: [0, -1], arrowup: [0, -1], s: [0, 1], arrowdown: [0, 1], a: [-1, 0], arrowleft: [-1, 0], d: [1, 0], arrowright: [1, 0] };
  // With two on one keyboard, the letters are the first cook's and the arrows are the second's.
  function whose(k) { return two && /^(arrow|enter)/.test(k) ? 1 : me(); }
  function steer(n) {
    var x = 0, y = 0, any = false; Object.keys(held).forEach(function (k) { if (whose(k) !== n) return; x += WAYS[k][0]; y += WAYS[k][1]; any = true; });
    if (any || s.cooks[n].drive) order(n, { go: [x, y] });
  }
  function letGo() { held = {}; if (state === 'playing') ui.mine.forEach(function (n) { if (s.cooks[n] && s.cooks[n].drive) steer(n); }); }
  // Space does the job at the nearest thing within reach
  function use(n) {
    var c = s.cooks[n], m = SIM.MAPS[s.map], best = null, least = 1.5, all = Object.keys(m.places).map(function (n) { return { type: n }; });
    s.slots.forEach(function (_, i) { all.push({ type: 'truck', i: i }); }); for (var i = 0; i < SIM.SPOTS; i++) all.push({ type: 'grill', i: i }); s.raccoons.forEach(function (r) { if (r.state !== 'running') all.push({ type: 'raccoon', id: r.id }); });
    all.forEach(function (t) {
      var p = s.stand(t, c), d = Math.hypot(p.x - c.x, p.y - c.y); if (t.type === 'raccoon') d -= 0.8;
      var j = s.job(c, t); if (j.no != null) d += 0.9; // Prefer something that would work
      if (d < least) { least = d; best = t; }
    });
    if (best) send(n, best, true);
  }
  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var k = e.key.toLowerCase();
    if (e.target && e.target.tagName === 'INPUT') return;
    if (k === 'm') { if (!e.repeat) mute(); return; }
    if (k === 'p' || k === 'escape') { if (e.repeat) return; if (peek && k === 'p') resume(); else if (state === 'playing') pause(); else if (state === 'paused' && k === 'p') resume(); return; }
    if (state !== 'playing' || peek) return;
    SOUND.wake();
    if (WAYS[k]) { e.preventDefault(); if (!held[k]) { held[k] = true; if (can()) steer(whose(k)); } }
    else if ((k === ' ' || k === 'enter') && !(document.activeElement && document.activeElement.closest('button'))) { e.preventDefault(); if (!e.repeat && can()) use(whose(k)); }
  });
  window.addEventListener('keyup', function (e) { var k = e.key.toLowerCase(); if (held[k]) { delete held[k]; if (can()) steer(whose(k)); } });
  window.addEventListener('blur', letGo);
  document.addEventListener('visibilitychange', function () { if (net) background(); else if (document.hidden) pause(); if (document.hidden) { letGo(); SOUND.quiet(); } });
  window.addEventListener('resize', resize); if (document.fonts && document.fonts.ready) document.fonts.ready.then(resize);

  // ---------- Playing together ----------

  var WHY = {
    service: 'Couldn’t reach the service that connects players. Check your connection and try again.', nobody: 'No game has that code. Check it with whoever is hosting.',
    unreachable: 'Couldn’t connect to that game. Some mobile, work and school networks block direct connections, so try another network.', full: 'That game is full.', busy: 'That game is full.',
    version: 'You have different versions of the game. Both of you: reload the page.', gone: 'The connection to the host was lost. If they’re still playing, press Join to get your cook back.'
  };
  var HOST_KEY = 'camp-kitchen-hosting', MOST = 4, worker = null, blocked = /claude/.test(location.hostname) || window.top !== window && !/^(localhost|127\.|letsconvoy)/.test(location.hostname);
  function ticket(v) { try { if (v) sessionStorage.setItem(HOST_KEY, JSON.stringify(v)); else sessionStorage.removeItem(HOST_KEY); } catch (e) {} }
  function address(hash) { try { history.replaceState(null, '', location.pathname + location.search + hash); } catch (e) {} }
  function say(words) { tips.unshift(words); if (tipFor > 0.2) tipFor = 0.2; }

  // Leaves an online game, if there is one.
  function part() { if (net) { net = null; NET.close(); ticket(null); if (/^#join-/.test(location.hash)) address(''); } background(); root.classList.remove('online'); }
  function choose(note, code) {
    if (state !== 'menu') stats('end', 'left');
    part(); SCORES.drop(); state = 'choose'; two = false; idle();
    show(note ? 'Couldn’t play' : 'Play together', note || (blocked ? 'Playing online only works on letsconvoy.dev, not in this preview.' : 'Up to four cooks, each on their own device. One person hosts and invites the others.'), { leave: 'Back' }, 'choose');
    $('here').hidden = touch.matches; $('host').hidden = $('join').hidden = blocked; document.querySelector('#choose .small').hidden = blocked; if (code) $('code').value = code;
  }
  function here() { begin(2, { two: true, mine: [0, 1], auto: [false, false], names: { 0: 'Rust', 1: 'Slate' } }); }
  function waiting(title, note) { state = 'lobby'; show(title, note, { leave: 'Back' }); $('keys').hidden = true; }

  // seats: { id: how to reach them (null for the host), key: who they are, wide: the shape of their screen, away }. The first is the host.
  function hostGame(was) {
    choose(); net = { host: true, me: 0, seats: [{ id: null, key: '', wide: shapeOf() === 'wide' }], computers: 0, run: 0, people: 1, cooks: [], send: 0, ev: [], tick: 0, code: '' }; root.classList.add('online');
    waiting('One moment', 'Setting up your game.');
    NET.host({
      ready: function (code) { net.code = code; ticket(NET.ticket()); if (state === 'lobby') toLobby(); }, lost: function (why) { choose(WHY[why] || WHY.service); }, stale: function () {}, broke: function () {},
      // Mid-game, a friend can take over from the computer, and whoever dropped out gets their own cook back.
      allow: function (key) { return state === 'lobby' || state === 'over' ? net.seats.length < MOST : spare(key) >= 0; },
      joined: function (id, key) {
        var seat = { id: id, key: key, wide: false, away: false, heard: 0, since: 0 }; net.seats.push(seat); SOUND.ready();
        if (state === 'playing') { var n = spare(key); if (n >= 0) { var old = net.cooks[n]; net.cooks[n] = seat; auto[n] = false; s.steer(n, 0, 0); say(NAMES[n] + (old && old.key === key ? ' is back' : ' has joined')); net.send = 0; } }
        else if (state === 'lobby') toLobby();
      },
      left: function (id) {
        var seat = seatOf(id); if (!seat) return; net.seats.splice(net.seats.indexOf(seat), 1);
        var n = net.cooks.indexOf(seat); if (n >= 0 && state === 'playing') { seat.gone = true; auto[n] = true; s.steer(n, 0, 0); say(NAMES[n] + ' left. A computer takes over'); }
        if (state === 'lobby') toLobby();
      },
      // While someone's in another app, the computer cooks for them.
      aside: function (id, away) { var seat = seatOf(id), n = seat ? net.cooks.indexOf(seat) : -1; if (!seat) return; seat.away = away; if (n >= 0 && state === 'playing') { auto[n] = away; if (away) s.steer(n, 0, 0); else s.cooks[n].plan = []; } },
      message: function (id, m) { var seat = seatOf(id); if (seat) fromGuest(seat, m); }
    }, was);
  }
  function seatOf(id) { return net && net.seats.filter(function (o) { return o.id === id; })[0]; }
  // A cook this person could take: their own if they had one, or else any the computer is running for nobody.
  function spare(key) { var own = -1, any = -1; net.cooks.forEach(function (o, n) { if (o && o.gone && o.key === key) own = n; if (n && (!o || o.gone)) any = any < 0 ? n : any; }); return own >= 0 ? own : any; }
  function crewList(names) { var box = $('crew'); box.textContent = ''; names.forEach(function (w, i) { var li = document.createElement('li'), dot = document.createElement('i'); dot.style.background = COLORS[i]; li.appendChild(dot); li.appendChild(document.createTextNode(w)); box.appendChild(li); }); }
  function roll(seat) { var list = net.seats.map(function (o, i) { return o === seat ? 'You' : i ? 'Friend' : 'Host'; }); for (var i = 0; i < net.computers; i++) list.push('Computer'); return list; }
  function toLobby() {
    var was = state === 'lobby'; state = 'lobby'; if (!was) idle(); net.computers = Math.min(net.computers, MOST - net.seats.length);
    show('Invite friends', 'Send them the link, or tell them the code. Friends can’t join while you’re in another app, so come back here after.', { again: 'Start', leave: 'Leave game' }, 'lobby');
    $('invite').hidden = $('computer').hidden = false; text('the-code', net.code); $('copy').hidden = !NET.link(); crewList(roll(net.seats[0]));
    var full = net.seats.length + net.computers >= MOST; text('computer', full && net.computers ? 'No computer cooks' : 'Add a computer cook'); $('computer').hidden = full && !net.computers; net.send = 0;
  }
  $('computer').addEventListener('click', function () { if (!net || !net.host) return; net.computers = net.seats.length + net.computers >= MOST ? 0 : net.computers + 1; toLobby(); $('computer').focus({ preventScroll: true }); });
  function startCrew() {
    net.run++; net.ev = []; net.tick = 0; net.send = 0; net.people = net.seats.length; net.cooks = net.seats.slice(); for (var i = 0; i < net.computers; i++) net.cooks.push(null);
    net.seats.forEach(function (o) { o.heard = 0; o.since = 0; });
    begin(net.cooks.length, { map: net.seats.every(function (o) { return o.wide; }) ? 'wide' : 'tall', mine: [0], auto: net.cooks.map(function (o) { return !o || !!o.away; }) });
  }
  function fromGuest(seat, m) {
    if (m.t === 'look') { seat.wide = m.wide === true; return; }
    var n = net.cooks.indexOf(seat); if (m.t !== 'do' || n < 0 || m.run !== net.run || state !== 'playing' || !Array.isArray(m.o)) return;
    m.o.slice(0, 12).forEach(function (o) { if (!o || !(o.n > seat.heard) || o.n > seat.heard + 1000) return; seat.heard = Math.floor(o.n); seat.since = net.tick; CREW.apply(s, n, o); });
  }

  function joinGame(code) {
    code = NET.clean(code); if (code.length < 6) { text('note', 'The code is six letters.'); $('code').focus(); return; }
    if (blocked) { choose(); return; }
    choose(); net = { host: false, me: -1, code: code, run: -1, people: 2, ahead: new CREW.Ahead(), resend: 0 }; root.classList.add('online'); address('#join-' + code); waiting('Joining ' + code, 'Looking for the game.');
    NET.join(code, {
      // Losing the host before a game usually means their page is reloading, so wait for them.
      lost: function (why) { if (why === 'gone' && state !== 'playing') joinGame(code); else choose(WHY[why] || WHY.unreachable, code); },
      stale: function () { waiting('Different versions', 'You and the host have different versions of the game. Both of you: reload the page.'); },
      missing: function () { waiting('Waiting for the host', 'They may have switched apps to send the link. You’ll join as soon as they’re back, so keep this open. The code is ' + code + '.'); },
      idle: function () { return state !== 'playing'; }, broke: function () {}, aside: function (id, away) { if (away && state === 'playing') say('The host has stepped away'); },
      message: function (id, m) { fromHost(m); }
    });
  }
  function fromHost(m) {
    if (m.t === 'lobby') {
      if (state === 'playing') { stats('end', 'left'); SCORES.drop(); }
      // Whoever is still looking at the last result can stay there until the next one starts.
      if (state === 'over') return;
      var first = net.me < 0; net.me = CREW.int(m.you, 0, 3); if (state !== 'lobby') idle(); state = 'lobby'; if (first) NET.send({ t: 'look', wide: shapeOf() === 'wide' });
      if ($('lobby').hidden) show('You’re in', 'Waiting for the host to start.', { leave: 'Leave game' }, 'lobby'); $('invite').hidden = $('computer').hidden = true;
      var list = Array.isArray(m.crew) ? m.crew.slice(0, 4) : []; crewList(list.map(function (k, i) { return i === net.me ? 'You' : ['Host', 'Friend', 'Computer'][CREW.int(k, 0, 2)]; })); return;
    }
    if (m.t !== 's') return;
    if (m.run !== net.run) { // The first news of a game starts it, so there's no one message to miss.
      var cooks = Array.isArray(m.c) ? m.c.length : 0, i = CREW.int(m.you, 0, 3); if (cooks < 2 || cooks > 4 || i >= cooks || m.n && m.n[0]) return;
      net.run = m.run; net.me = i; net.people = CREW.int(m.people, 1, 4); net.ahead = new CREW.Ahead(); var names = {}; names[i] = 'You'; SOUND.quiet();
      begin(cooks, { map: m.map === 'wide' ? 'wide' : 'tall', mine: [i], auto: [], names: names, late: m.w && m.w[0] > 15 }); order(i, {}); // An empty order measures how far away the host is.
    }
    if (state !== 'playing') return;
    net.ahead.take(s, net.me, m, CREW.int(m.heard, 0, 1e9), CREW.int(m.since, 0, 1e6)); told2 = Math.max(told2, s.score);
    s.events = CREW.events(m.e); react();
    if (s.state !== 'playing' && !endIn) endIn = 1.4;
  }
  // Every frame: what goes over the wire.
  function wire(dt) {
    net.send -= dt;
    if (!net.host) { net.ahead.settle(dt); if ((net.resend -= dt) <= 0) { net.resend = 0.25; if (net.ahead.open.length && state === 'playing') NET.send({ t: 'do', run: net.run, o: net.ahead.open }); } return; }
    if (net.send > 0 || !net.code) return;
    if (state === 'lobby') { net.send = 1; net.seats.forEach(function (o, i) { if (o.id !== null) NET.tell(o.id, { t: 'lobby', you: i, crew: net.seats.map(function (_, n) { return n ? 1 : 0; }).concat(Array(net.computers).fill(2)) }); }); return; }
    if (state !== 'playing' && state !== 'over' || !net.run) return;
    // After the end, the result goes out a little longer, in case it was missed.
    net.send = state === 'over' ? 1 : 0.08; var all = CREW.pack(s); all.t = 's'; all.run = net.run; all.map = s.map; all.people = net.people; all.e = net.ev.splice(0);
    net.cooks.forEach(function (o, n) { if (o && o.id !== null && !o.gone) { all.you = n; all.heard = o.heard; all.since = net.tick - o.since; NET.tell(o.id, all); } });
  }
  // A hidden page stops drawing, which mustn't stop the game for everyone else. A worker's clock keeps ticking.
  function background() {
    var need = net && net.host && document.hidden && state !== 'over'; if (net && net.host && state === 'playing') { auto[0] = document.hidden; if (!document.hidden) s.cooks[0].plan = []; }
    if (!need) { if (worker) { worker.terminate(); worker = null; last = 0; } return; }
    if (worker) return;
    try {
      worker = new Worker(URL.createObjectURL(new Blob(['setInterval(function () { postMessage(0); }, 40);']))); var was = performance.now();
      worker.onmessage = function () { var now = performance.now(), dt = Math.min(0.25, (now - was) / 1000); was = now; if (net && document.hidden) { if (state === 'playing') advance(dt); if (net) wire(dt); } };
    } catch (e) {}
  }
  // An invite link ends in #join- and the code. A host whose page reloaded, often just from switching apps, opens the same game again.
  function invited() { var m = /^#join-([A-Za-z]{6})$/.exec(location.hash); if (m) joinGame(m[1]); return !!m; }
  function rehost() { var was = null; try { was = JSON.parse(sessionStorage.getItem(HOST_KEY)); } catch (e) {} if (was && was.code && Date.now() - was.at < 600000) hostGame(was); }
  $('host').addEventListener('click', function () { SOUND.wake(); hostGame(); }); $('here').addEventListener('click', function () { SOUND.wake(); here(); });
  $('join').addEventListener('submit', function (e) { e.preventDefault(); SOUND.wake(); $('code').blur(); joinGame($('code').value); });
  $('copy').addEventListener('click', function () {
    var b = $('copy'), link = NET.link(); function tell(w) { b.textContent = w; clearTimeout(b.timer); b.timer = setTimeout(function () { b.textContent = touch.matches ? 'Send link' : 'Copy link'; }, 2000); }
    function copy() { SHARE.copy(link).then(function () { tell('Copied!'); }, function () { tell('Didn’t work'); }); }
    if (touch.matches && navigator.share) navigator.share({ title: 'Camp Kitchen', text: 'Join my game of Camp Kitchen', url: link }).catch(function (e) { if (e.name !== 'AbortError') copy(); }); else copy();
  });
  if (touch.matches) $('copy').textContent = 'Send link';
  window.addEventListener('hashchange', invited);

  // ---------- Frames ----------

  function frame(now) {
    requestAnimationFrame(frame);
    var dt = last ? Math.min(net ? 0.5 : 0.1, (now - last) / 1000) : 0; last = now;
    if (state === 'playing') advance(dt); else ui.time += dt;
    if (net) wire(dt);
    ui.calm = still.matches; ui.playing = state === 'playing';
    if (guest() && state === 'playing') net.ahead.smooth(s, function () { D.draw(s, ui); }); else D.draw(s, ui);
  }
  function advance(dt) {
    ui.time += dt; owed += dt;
    while (owed >= SIM.STEP) {
      owed -= SIM.STEP;
      if (guest()) { net.ahead.step(s); continue; }
      s.step(); if (net) net.tick++;
      for (var n = 0; n < crew; n++) if (auto[n] && !s.cooks[n].plan.length && (helperIn[n] -= SIM.STEP) <= 0) { var t = BOT.next(s, n, HELPER); if (t) { s.send(n, t); helperIn[n] = HELPER.think * (0.6 + Math.random() * 0.8); } }
    }
    if (net && net.host) net.ev = net.ev.concat(s.events).slice(-40);
    react(); tell(dt);
    ui.tarp += Math.max(-dt * 5, Math.min(dt * 5, (s.tarp ? 1 : 0) - ui.tarp)); ui.shake = still.matches ? 0 : Math.max(0, ui.shake - dt * 2);
    var c = s.cooks[me()], L = D.where(); if (c.moving && (stepIn -= dt) <= 0) { stepIn = 0.17; SOUND.step(); puff(D.point(s, { type: 'walk', x: c.x, y: c.y }), 1, '#9A6E38'); }
    if (c.need > 0.3 && !c.moving && (stepIn -= dt) <= 0) { stepIn = 0.32; SOUND.chop(); }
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
  window.KITCHEN_GAME = { net: function () { return net; }, auto: function () { return auto; }, sim: function () { return s; }, state: function () { return state; }, advance: function (sec) { for (var i = 0; i < sec * 60 && state === 'playing'; i++) advance(1 / 60); } };
  menu(); resize(); hud(); requestAnimationFrame(frame); if (!invited()) rehost();
})();
