// Camp Kitchen: input, screens and the frame loop. The rules are in sim.js and the pictures in draw.js.
(function () {
  'use strict';
  var CREW = window.KITCHEN_CREW, END = null, room = null; // The end screen and playing online come from assets/end.js and together.js.
  var SIM = window.KITCHEN_SIM, BOT = window.KITCHEN_BOT, D = window.KITCHEN_DRAW, SOUND = window.KITCHEN_SOUND, $ = function (id) { return document.getElementById(id); };
  var root = $('game'), view = $('view'), touch = window.matchMedia('(hover: none) and (pointer: coarse)'), still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var PAD = window.CONVOY_PAD;
  var HELPER = { think: 0.9, ahead: false }; // The helper is an average cook, so you still have to work
  var s = null, state = 'menu', crew = 1, last = 0, owed = 0, endedAt = 0, endIn = 0, tipFor = 0, tips = [], told = {}, held = {}, helperIn = [], stepIn = 0, nagIn = 0;
  var ui = { time: 0, mine: [0], names: {}, pops: [], puffs: [], shake: 0, calm: false, playing: false, hints: [] };

  // Who runs each cook: auto is the computer, by itself or standing in for someone. net is what an online game keeps track of:
  // the host has { ev, tick, send, heard, since }, and a guest has { ahead, resend }.
  var auto = [], net = null, two = false, peek = false, confirmed = 0, marks = [], fedHere = 0, moment = null, lookIn = 0, NAMES = ['Rust', 'Slate', 'Ochre', 'Mist'], COLORS = ['#A9672F', '#3C5361', '#E0A23A', '#8FA3AB'];
  function me() { return ui.mine[0]; }
  // Couch co-op. pads[k] is the index of the controller that runs ui.mine[k], or null while it's unplugged.
  // The keyboard, mouse and touch always run the first cook.
  var pads = [], sticks = [], helping = 0, joinWait = 0;
  function couch() { return Math.max(1, pads.filter(function (p) { return p !== null; }).length); }
  function tidy() { pads = pads.filter(function (p) { return p !== null; }); sticks = []; }
  // Your own cooks say "You", or go by their color when there are several of you here
  function label(crew) { var names = {}; ui.mine.forEach(function (n) { if (ui.mine.length > 1) names[n] = NAMES[n]; else if (crew > 1) names[n] = 'You'; });
    for (var i = 0; net && room && i < crew; i++) if (ui.mine.indexOf(i) < 0 && room.initials(i)) names[i] = room.initials(i); ui.names = names; }
  function called(n) { return net && room && room.initials(n) || NAMES[n]; }
  setInterval(function () { if (net && room && s) label(s.cooks.length); }, 1000); // Initials can turn up after the start
  function and(list) { return list.length > 1 ? list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1] : list[0]; }
  function guest() { return !!net && !room.hosting; }
  // A guest's own guesses can run ahead, so the score only counts once the host has said it. It never goes down.
  function score() { return guest() ? confirmed : s.score; }
  // Anonymous counts, to learn where people stop. See the README.
  function stats(what, a, b) { var c = window.CONVOY_STATS; if (c && c[what]) c[what](a, b); }

  // Alone and with a helper are different games, so each has its own best.
  function best() { return END.best('best-' + crew); }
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
    $('room').hidden = part !== 'choose' && part !== 'lobby'; $('share').hidden = part !== 'over'; $('keys').hidden = !!part;
    $('volume').hidden = state !== 'paused' && !peek; $('panel').hidden = false; $('panel').scrollTop = 0; root.classList.add('busy');
    crewLine();
    var first = ROW.filter(function (id) { return !$(id).hidden; })[0]; if (first && part !== 'choose') $(first).focus({ preventScroll: true });
  }
  // Who's in with a controller, and what the start buttons will do about it
  function crewLine() {
    var n = couch();
    // Online, your colors depend on who else is there
    text('couch', n > 1 ? n + ' controllers are in' + (state === 'menu' || state === 'paused' ? ': ' + and(NAMES.slice(0, n)) : '') + '.' : 'A second player? Press a button on their controller.');
    $('couch').hidden = state === 'over' || n >= 4;
    if (state === 'menu' || state === 'over' && !net && !two) { text('again', n > 1 ? 'Cook together' : 'Cook alone'); $('helper').hidden = n >= 4; }
  }
  function idle() { s = new SIM.Sim(5, { map: shapeOf() }); auto = []; ui.mine = [0]; ui.names = {}; ui.hints = []; ui.pops = []; ui.puffs = []; ui.shake = 0; $('tip').hidden = true; tipFor = 0; tips = []; peek = false; SOUND.quiet(); root.classList.add('menu'); resize(); }
  function menu() {
    if (state !== 'menu') stats('end', 'left');
    END.drop(); state = 'menu'; two = false; net = null; tidy(); idle();
    show('Camp Kitchen', 'Hungry trucks are rolling into camp, and jeeps won’t wait long. Run, cook, carry and wash up. Never serve it raw.', { again: 'Cook alone', helper: 'With a helper', together: 'Play together', games: true });
  }
  // cooks: how many. o: { map, mine, auto, names, late } for playing together
  function begin(cooks, o) {
    o = o || {}; crew = cooks; two = !!o.two;
    s = new SIM.Sim(Math.floor(Math.random() * 4294967296), { cooks: crew, map: o.map || shapeOf() }); s.follow = guest();
    auto = o.auto || s.cooks.map(function (_, i) { return i > 0; }); ui.mine = o.mine || [0]; label(crew); sticks = []; joinWait = 0;
    told = {}; tips = []; endIn = 0; held = {}; confirmed = 0; marks = []; moment = null; lookIn = 0; helperIn = [1, 0.5, 1, 1.5]; ui.pops = []; ui.puffs = []; ui.shake = 0; $('tip').hidden = true; tipFor = 0; root.classList.remove('menu'); resting = false; fedBefore = 0; D.drive(true);
    var box = document.querySelector('dialog.scores'); if (box && box.open) box.close();
    resume(); last = owed = 0; resize(); hud(); tip('start');
    // The score server listens from the start, so someone who comes in halfway has no table to be on.
    END.start({ board: o.late ? '' : crew > 1 ? 'camp-kitchen-crew' : 'camp-kitchen', read: score });
    stats('start', { level: Math.max(1, s.convoy + 1), players: crew });
    if (net) stats('event', 'played-online', { players: o.people });
  }
  function resume() { state = 'playing'; peek = false; resting = false; $('panel').hidden = true; root.classList.remove('busy'); if (!net) last = owed = 0; view.focus({ preventScroll: true }); }

  // ---------- Between levels ----------

  // What's new at each level, for the screen before it
  var NEXT = ['', 'Beans go on the menu, and wagons order two.', 'Corn needs shucking, and raccoons are about.', 'The wind picks up. It speeds cooking on one side.', 'Trout from the creek.', 'Less waiting around, and more raccoons.', 'All four foods, and they come quicker.', 'The busiest camp yet.',
    'Steaks: flip each one halfway, or it burns. The hungry count starts again.', 'Snow. The fire burns down much faster.', 'Side-by-sides tear through camp. Keep off their tracks.', 'One pot of chili fills three bowls.', 'Lights out. Keep the fire up to see.'];
  // Online, nobody waits long: the next level starts by itself.
  var resting = false, restFor = 0, restAt = 0, REST = 15;
  function restWords() {
    var n = s.convoy, mine = s.fed - fedBefore, words = mine + ' of 3 trucks fed here. Score ' + score().toLocaleString() + '.' + (s.hungry ? ' Left hungry so far: ' + s.hungry + ' of ' + SIM.STRIKES + '.' : '') + '\nNext, ' + SIM.EVENING[n + 1].name + '. ' + NEXT[n + 1];
    if (net) words += '\n' + (room.hosting ? 'Driving on in ' : 'The host drives on within ') + Math.ceil(restFor) + ' seconds.';
    return words;
  }
  function restScreen() { show('Level ' + (s.convoy + 1) + ' done: ' + SIM.EVENING[s.convoy].name, restWords(), { again: guest() ? '' : 'Drive on', leave: net ? 'Leave game' : 'Menu' }, 'rest'); }
  // Shows the screen when a level ends, and clears it when the next one starts, here or on the host's device.
  function rest(dt) {
    if (state !== 'playing') return;
    if (s.between && s.state === 'playing') {
      if (!resting) { resting = true; restFor = REST; restAt = performance.now(); letGo(); SOUND.quiet(); SOUND.won(); tips = []; tipFor = 0; $('tip').hidden = true; if (!peek) restScreen(); }
      else if (net) { restFor = Math.max(0, restFor - dt); if (!peek) text('note', restWords()); if (room.hosting && restFor <= 0) driveOn(); }
    } else if (resting) { resting = false; fedBefore = s.fed; if (!peek) { $('panel').hidden = true; root.classList.remove('busy'); view.focus({ preventScroll: true }); } D.drive(still.matches); }
  }
  // The key that was being hammered as the level ended mustn't skip its screen
  function driveOn() {
    if (!resting || guest() || performance.now() - restAt < 700) return;
    D.leave(); if (s.next()) { helperIn = [1, 0.5, 1, 1.5]; if (!net) last = owed = 0; react(); rest(0); }
  }
  // Online, the panel opens but the game goes on: pausing mustn't stop it for everyone else.
  function pause() {
    if (state !== 'playing' || s.state !== 'playing' || peek || resting && !net) return;
    letGo();
    if (net) { peek = true; show('Still cooking', 'The game goes on while this is open.', { again: 'Back to it', leave: 'Leave game' }); return; }
    state = 'paused'; SOUND.quiet(); show('Paused', s.fed + ' of ' + s.total + ' trucks fed, score ' + s.score.toLocaleString(), { again: 'Keep cooking', restart: 'Start over', leave: 'Menu' });
  }
  function finish() {
    if (state === 'over') return;
    state = 'over'; peek = false; endedAt = performance.now(); SOUND.quiet(); if (net) room.over();
    var won = s.state === 'won', points = s.score, b = best(), record = points > b; if (record) END.keep('best-' + crew, points);
    confirmed = Math.max(confirmed, points); stats('end', won ? 'won' : 'lost'); END.show({ score: points, record: record, fed: s.fed, total: s.total, crew: crew, marks: marks.slice() });
    var words = (won ? '' : 'Five trucks left hungry, and the rest drove on by.\n') + s.fed + ' of ' + s.total + ' trucks fed, ' + s.perfect + (s.perfect === 1 ? ' dish' : ' dishes') + ' just right.\nYou scored ' + points.toLocaleString() + '.' + (record ? ' That’s your best yet!' : ' Your best is ' + b.toLocaleString() + '.');
    show(won ? (s.fed < s.total ? 'Kitchen’s closed' : 'Everyone’s fed') : 'Word got around', words,
      net ? { again: 'Back to the crew', leave: 'Leave game' } : two ? { again: 'Cook again', leave: 'Menu' } : { again: 'Cook alone', helper: 'With a helper', together: 'Play together', games: true }, 'over');
  }
  // Phones get the whole screen. A mouse needs no such thing.
  function fullScreen() { if (touch.matches && root.requestFullscreen && !document.fullscreenElement) try { root.requestFullscreen().catch(function () {}); } catch (e) {} }
  function go(cooks) {
    SOUND.wake(); fullScreen();
    if (peek && s.between) { peek = false; restScreen(); return; }
    if (resting && !peek && state === 'playing') { driveOn(); return; }
    if (state === 'paused' || peek) return resume();
    if (state === 'over' && performance.now() - endedAt < 700) return;
    if (state === 'lobby') { if (room.on === 'lobby' && room.hosting && room.ready()) room.count(startCrew); return; }
    if (state === 'over' && net) { net = null; if (room.hosting) room.lobby(); else room.again(); return; }
    if (state === 'over' && two) { here(); return; }
    if (state !== 'playing') solo(cooks - 1);
  }
  // On this device, without going online: everyone with a controller, and maybe a computer helper
  function solo(helper) {
    tidy(); helping = helper;
    var own = couch(), n = Math.min(4, own + helper), mine = []; for (var i = 0; i < own; i++) mine.push(i);
    two = false; begin(n, { mine: mine, auto: Array.from({ length: n }, function (_, i) { return i >= own; }) });
  }

  // One line at a time, the first time it matters. Short, so each fits on one row.
  var TIPS = {
    steak: 'Flip each steak when the arrow shows', cold: 'Cold up here. Keep the logs coming', buggy: 'Side-by-side! Get off its tracks', chili: 'One pot of chili fills three bowls', dark: 'Lights out. A big fire lights the camp', fresh: 'Fresh start! Nobody’s left hungry now',
    start: 'Tap the sausages, then a burner', ready: 'It’s cooked! Tap it, then the truck', jeep: 'Jeeps are in a hurry. Feed them first', wagon: 'Wagons wait longer, but order two dishes',
    wood: 'The fire’s low. Chop wood, then feed it', corn: 'Corn needs shucking before the grill', trout: 'For trout, tap the creek and catch one', plates: 'Dirty plates! Pick them up and wash them',
    raccoon: 'A raccoon! Tap it to chase it off', wind: 'Wind! It cooks faster where it blows',
    burnt: 'Burnt. Tap it to scrape it off', bin: 'A full trash can brings a bear', bear: 'A bear! Tap the trash to empty it', early: 'That’s still raw! It cools when you lift it', spat: 'Never serve it raw. They lose patience', noplates: 'No clean plates. Wash some at the tub', upright: 'Turn your phone upright for this one', sideways: 'Turn your phone sideways for this one'
  };
  var PAIR = 'Rust: WASD and Space. Slate: arrows and Enter';
  var KEYED = { start: 'Click the sausages, then a burner. Or run with WASD and press Space', raccoon: 'A raccoon! Click it, or run at it and press Space' };
  function tip(name) { if (told[name]) return; told[name] = true; tips.push(name); if (tips.length > 3) tips.splice(1, 1); }
  var PADDED = { start: 'Run with the stick. {A} does the job you’re next to', ready: 'It’s cooked! Press {A} by it, then by the truck', trout: 'For trout, press {A} at the creek and catch one', burnt: 'Burnt. Press {A} by it to scrape it off', raccoon: 'A raccoon! Run at it and press {A}', bear: 'A bear! Press {A} at the trash to empty it' };
  function padded(n) { return PAD.using() && PADDED[n] && PADDED[n].replace('{A}', PAD.name(0)); }
  function tell(dt) {
    if (tipFor > 0 && (tipFor -= dt) <= 0) $('tip').hidden = true;
    if (tipFor <= 0 && tips.length) { var n = tips.shift(); text('tip', n === 'start' && two && !PAD.using() ? PAIR : padded(n) || (!touch.matches && KEYED[n]) || (TIPS[n] || n).replace(/Tap|tap/g, function (w) { return touch.matches ? w : w === 'Tap' ? 'Click' : 'click'; })); $('tip').hidden = false; tipFor = 4.5; }
  }

  // ---------- What just happened, shown and heard ----------

  function pop(words, p, color) { if (p) ui.pops.push({ text: words, x: p.x, y: p.y - D.unit() * 0.9, age: 0, life: 1.2, color: color }); }
  function puff(p, n, color) { if (!still.matches && p) for (var i = 0; i < n && ui.puffs.length < 80; i++) ui.puffs.push({ x: p.x + (Math.random() - 0.5) * 30, y: p.y, r: 4 + Math.random() * 6, vx: (Math.random() - 0.5) * 20, vy: -20 - Math.random() * 40, age: 0, life: 0.8 + Math.random() * 0.8, color: color || '#8FA3AB' }); }
  var BAD = '#FF9A7F', PLAIN = '#F3E6CB';
  function react() {
    var L = D.where(), fire = D.point(s, { type: 'fire' });
    s.events.splice(0).forEach(function (e) {
      var spot = e.spot != null ? D.point(s, { type: 'grill', i: e.spot }) : null, truck = e.slot != null ? D.point(s, { type: 'truck', i: e.slot }) : null, t = e.type;
      if (t === 'call') { stats('reach', { level: e.convoy + 1 }); if (e.convoy) { pop('Level ' + (e.convoy + 1) + ': ' + e.name, { x: L.x, y: L.road - 10 }, PLAIN); SOUND.arrive(); } var up = e.convoy - SIM.FRESH; if (up >= 0) tip(['steak', 'cold', '', 'chili', 'dark'][up] || 'steak'); if (e.convoy === 1) tip('wagon'); if (e.convoy === 2) tip('corn'); if (e.convoy === 4) tip('trout'); }
      else if (t === 'fresh') { tips = []; tipFor = 0; tip('fresh'); }
      else if (t === 'flip') { SOUND.put(); puff(spot, 4, PLAIN); }
      else if (t === 'buggy') { SOUND.buggy(); tip('buggy'); }
      else if (t === 'crash') { SOUND.bang(); ui.shake = 1; var down = s.cooks[e.cook]; pop('Oof!', D.point(s, { type: 'walk', x: down.x, y: down.y }), BAD); }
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
      else if (t === 'toss') { SOUND.toss(); var can = D.point(s, { type: 'trash' }); puff(can, 4, '#3C5361'); tip('bin'); }
      else if (t === 'emptied') { SOUND.splash(); pop('Emptied!', D.point(s, { type: 'trash' }), PLAIN); }
      else if (t === 'bear') { SOUND.growl(); tips = tips.filter(function (n) { return n !== 'bin'; }); tipFor = Math.min(tipFor, 0.2); tip('bear'); }
      else if (t === 'tipped') { SOUND.bang(); ui.shake = 1; puff(D.point(s, { type: 'trash' }), 14, '#8FA3AB'); }
      else if (t === 'raid') { SOUND.growl(); ui.shake = 1; puff(D.point(s, { type: 'fire' }), 12, '#3C5361'); if (e.n) pop('The bear ate it all!', { x: L.x, y: L.grate - L.spot }, BAD); }
      else if (t === 'swat') { SOUND.bang(); ui.shake = 1; var hit = s.cooks[e.cook]; pop('Oof!', D.point(s, { type: 'walk', x: hit.x, y: hit.y }), BAD); }
      else if (t === 'serve') { SOUND.serve(e.stage === 'ready'); pop((e.stage === 'ready' ? 'Just right +' : 'Crispy +') + e.points, truck); }
      else if (t === 'fed') { fedHere++; var k = s.slots[e.slot].truck; marks.push(k && k.orders.every(function (o) { return o.done !== 'crisp'; }) ? 2 : 1); SOUND.fed(); if (s.fed === 2) tip('plates'); }
      else if (t === 'convoy') pop('Whole convoy fed! +150', { x: L.x, y: L.grate - L.spot });
      else if (t === 'hungry') { marks.push(0); SOUND.hungry(); ui.shake = 1; pop('Left hungry', truck, BAD); }
      else if (t === 'stoke') { SOUND.log(); puff(fire, 8, '#E0A23A'); }
      else if (t === 'low') tip('wood');
      else if (t === 'wind') tip(t); else if (t === 'eyes') tip('raccoon');
      else if (t === 'spark') SOUND.scorch();
      else if (t === 'stamped') { SOUND.toss(); var at = D.point(s, { type: e.at }); puff(at, 7, '#8FA3AB'); pop('+15', at); }
      else if (t === 'shoo') { SOUND.bang(); var p = D.point(s, { type: 'walk', x: e.x, y: e.y }); pop('Shoo! +25', p); puff(p, 5, '#C9A26B'); }
      else if (t === 'stolen') { SOUND.stolen(); pop('Stolen!', spot, BAD); }
      else if (t === 'end') { if (!endIn) endIn = 1.4; if (e.won) SOUND.won(); }
    });
    hud();
  }
  var fedBefore = 0; // Trucks fed at earlier levels
  function hud() {
    $('heat').style.width = Math.min(100, s.fire) + '%'; root.classList.toggle('low', s.fire < 32); root.classList.toggle('fierce', s.fire >= 90); text('level', 'Level ' + (Math.max(0, s.convoy) + 1)); text('fed', Math.max(0, s.fed - fedBefore) + '/3'); text('score', score().toLocaleString());
    [].forEach.call($('hungry').children, function (el, i) { el.classList.toggle('gone', i >= SIM.STRIKES - s.hungry); }); $('hungry').setAttribute('aria-label', s.hungry + ' of ' + SIM.STRIKES + ' trucks left hungry');
    // Point at where the thing in your hands goes
    var to = [];
    ui.mine.forEach(function (n) {
      var h = s.cooks[n] && s.cooks[n].hand; if (!h || state !== 'playing') return;
      if (h.kind === 'log') to.push({ type: 'fire' }); else if (h.kind === 'dirty') to.push({ type: 'wash' }); else if (!h.prepped) to.push({ type: 'board' });
      if (h.kind !== 'food') return; // Already pointed at
      if (h.plated) s.slots.forEach(function (_, i) { if (s.wants(i, h.food)) to.push({ type: 'truck', i: i }); }); else s.grill.forEach(function (g, i) { if (!g) to.push({ type: 'grill', i: i }); });
      // Cooked food that nobody wants, and nowhere to put it down
      if (h.kind === 'food' && h.prepped && !to.length) to.push({ type: 'trash' });
    });
    if (s.bear && s.bear.state !== 'leaving' && s.trash && state === 'playing') to.push({ type: 'trash' });
    ui.hints = to;
  }

  // ---------- Input ----------

  function can() { return state === 'playing' && s.state === 'playing' && !peek && !s.between; }
  // Every order a player gives goes through here. A guest's also goes to the host.
  function order(n, o) { if (guest()) { net.ahead.order(s, n, o); net.resend = 0.25; room.send({ t: 'do', run: room.run, o: net.ahead.open }); } else CREW.apply(s, n, o); }
  function send(n, t, now) { order(n, { to: CREW.aim(t), now: now ? 1 : 0 }); }
  function mute() { SOUND.mute(!SOUND.muted()); $('mute').setAttribute('aria-pressed', SOUND.muted()); }
  function leaving(k) { return !!k && k.state === 'waiting' && k.patience < k.wait * 0.3; } // Almost out of patience.
  if (window.CONVOY_MUSIC) CONVOY_MUSIC.start({
    game: 'camp-kitchen', muted: SOUND.muted, mute: mute, pause: pause,
    level: function () { return state === 'playing' ? (peek ? 0.5 : 1) : state === 'over' ? 0.5 : 0; },
    hurry: function () { return state === 'playing' && s.slots.some(function (x) { return leaving(x.truck); }); }
  });
  $('mute').setAttribute('aria-pressed', SOUND.muted()); ['mute', 'pause'].forEach(function (id) { $(id).addEventListener('mousedown', function (e) { e.preventDefault(); }); });
  $('mute').addEventListener('click', mute); $('pause').addEventListener('click', pause); $('again').addEventListener('click', function () { go(1); }); $('helper').addEventListener('click', function () { go(2); });
  $('restart').addEventListener('click', function () { SOUND.wake(); fullScreen(); if (two) here(); else solo(helping); }); $('together').addEventListener('click', function () { SOUND.wake(); if (state === 'over' && performance.now() - endedAt < 700) return; room.choose(); });
  $('leave').addEventListener('click', function () { SOUND.wake(); if (state === 'over' && performance.now() - endedAt < 700) return; room.leave(); menu(); });
  view.addEventListener('pointerdown', function (e) { if (e.button || !can()) return; e.preventDefault(); SOUND.wake(); send(me(), D.hit(s, e.clientX, e.clientY)); });
  // Someone who came by an invite link hasn't tapped anything when the game starts, so their first tap in it asks.
  // On pointerup, because a finger going down doesn't count as asking.
  view.addEventListener('pointerup', function () { if (state === 'playing') fullScreen(); });
  $('room').addEventListener('click', function (e) { if (e.target.closest('#host, #join button')) fullScreen(); });
  document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement) pause(); });
  root.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  document.addEventListener('touchmove', function (e) { if (state === 'playing') e.preventDefault(); }, { passive: false });

  var WAYS = { w: [0, -1], arrowup: [0, -1], s: [0, 1], arrowdown: [0, 1], a: [-1, 0], arrowleft: [-1, 0], d: [1, 0], arrowright: [1, 0] };
  // With two on one keyboard, the letters are the first cook's and the arrows are the second's.
  function whose(k) { return two && /^(arrow|enter)/.test(k) ? 1 : me(); }
  function steer(n) {
    var x = 0, y = 0, any = false; Object.keys(held).forEach(function (k) { if (whose(k) !== n) return; x += WAYS[k][0]; y += WAYS[k][1]; any = true; });
    if (any || s.cooks[n].drive) order(n, { go: [x, y] });
  }
  function letGo() { held = {}; sticks = []; if (state === 'playing') ui.mine.forEach(function (n) { if (s.cooks[n] && s.cooks[n].drive) steer(n); }); }
  // Space does the job at the nearest thing within reach
  function use(n) {
    var c = s.cooks[n], m = SIM.MAPS[s.map], best = null, least = 1.5, all = Object.keys(m.places).filter(function (n) { return (n !== 'steak' && n !== 'chili') || s.menu().indexOf(n) >= 0; }).map(function (n) { return { type: n }; });
    s.slots.forEach(function (_, i) { all.push({ type: 'truck', i: i }); }); for (var i = 0; i < SIM.SPOTS; i++) all.push({ type: 'grill', i: i }); s.raccoons.forEach(function (r) { if (r.state !== 'running') all.push({ type: 'raccoon', id: r.id }); });
    all.forEach(function (t) {
      var p = s.stand(t, c), d = Math.hypot(p.x - c.x, p.y - c.y); if (t.type === 'raccoon') d -= 0.8;
      var j = s.job(c, t); if (j.no != null) d += 0.9; // Prefer something that would work
      if (d < least) { least = d; best = t; }
    });
    if (best) send(n, best, true);
  }
  // A stick only gives an order when it moves, so it doesn't undo what the keyboard or a tap asked for.
  function push() {
    pads.forEach(function (p, k) {
      var n = ui.mine[k], at = PAD.sticks[p]; if (n == null || !at || !s.cooks[n]) return;
      var x = Math.round(at.x * 4) / 4, y = Math.round(at.y * 4) / 4, now = x + ',' + y;
      if (now === (sticks[k] || '0,0')) return; sticks[k] = now; order(n, { go: [x, y] });
    });
  }
  // The first press from a controller puts it in the game. Answers its place in pads, or -1 if there's no room.
  function enter(p) {
    var k = pads.indexOf(p); if (k >= 0) return k;
    k = pads.indexOf(null); if (k < 0) k = pads.length; if (k >= 4) return -1;
    pads[k] = p; return k;
  }
  // Someone else picked up a controller. During a game on this screen, they take over from the helper.
  function joined(k) {
    SOUND.ready(); crewLine();
    if (state !== 'playing' && state !== 'paused') return;
    joinWait = 1.5;
    if (net) return; // The room finds them a cook
    var n = -1; auto.forEach(function (a, i) { if (a && n < 0) n = i; });
    if (ui.mine[k] != null || n < 0) return;
    auto[n] = false; s.cooks[n].plan = []; s.steer(n, 0, 0); ui.mine.push(n); label(crew); say(called(n) + ' has joined');
  }
  function press(i, p) {
    SOUND.wake();
    var fresh = pads.indexOf(p) < 0, k = enter(p); if (k < 0) return true;
    // A newcomer's first press only lets them in, so it can't start the game under someone else's thumb
    if (fresh && couch() > 1) { joined(k); return true; }
    if (fresh) crewLine();
    if (resting && !peek && i !== 8) return false;
    if (i === 9) { if (state === 'playing' && !peek) pause(); else if (state === 'paused' || peek) resume(); return true; }
    if (i === 8) { mute(); return true; }
    if (i === 1 && (state === 'paused' || peek)) { resume(); return true; }
    if (state !== 'playing' || peek) return false;
    if (i === 0 && can() && ui.mine[k] != null) use(ui.mine[k]);
    return true;
  }
  function panelChoices() { return [].filter.call($('panel').querySelectorAll('button, a'), function (b) { return !b.disabled && b.getClientRects().length; }); }
  PAD.start({
    choices: function () { return state === 'playing' && !peek && !resting ? null : panelChoices(); },
    first: function () { var h = $('host'); return h && h.getClientRects().length ? h : panelChoices()[0]; },
    press: press, change: crewLine
  });
  window.addEventListener('gamepaddisconnected', function (e) {
    var k = pads.indexOf(e.gamepad ? e.gamepad.index : -1); if (k < 0) return;
    var mid = state === 'playing' || state === 'paused';
    if (mid && ui.mine[k] != null) order(ui.mine[k], { go: [0, 0] });
    // On this screen their cook waits for them. Online, the room gives it to the computer.
    if (mid && !net) pads[k] = null; else pads.splice(k, 1);
    sticks = []; crewLine(); pause();
  });

  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var k = e.key.toLowerCase();
    if (e.target && e.target.tagName === 'INPUT') return;
    if (k === 'm') { if (!e.repeat) mute(); return; }
    if (k === 'p' || k === 'escape') { if (e.repeat) return; if (peek && k === 'p') resume(); else if (state === 'playing') pause(); else if (state === 'paused' && k === 'p') resume(); return; }
    if (state !== 'playing' || peek || resting) return;
    SOUND.wake();
    if (WAYS[k]) { e.preventDefault(); if (!held[k]) { held[k] = true; if (can()) steer(whose(k)); } }
    else if ((k === ' ' || k === 'enter') && !(document.activeElement && document.activeElement.closest('button'))) { e.preventDefault(); if (!e.repeat && can()) use(whose(k)); }
  });
  window.addEventListener('keyup', function (e) { var k = e.key.toLowerCase(); if (held[k]) { delete held[k]; if (can()) steer(whose(k)); } });
  window.addEventListener('blur', letGo);
  document.addEventListener('visibilitychange', function () { if (document.hidden) { if (!net) pause(); letGo(); SOUND.quiet(); }
    // The computer cooks for a host who's in another app.
    if (net && room.hosting && state === 'playing') { ui.mine.forEach(function (n) { auto[n] = document.hidden; if (!document.hidden) s.cooks[n].plan = []; }); if (!document.hidden) last = 0; } });
  window.addEventListener('resize', resize); if (document.fonts && document.fonts.ready) document.fonts.ready.then(resize);

  // ---------- The end screen, and playing together ----------

  END = window.CONVOY_END.create({
    name: 'Camp Kitchen', folder: 'camp-kitchen', icon: '🍳', box: $('share'),
    // One square for each truck that came: green got everything just right, yellow was fed, black left hungry
    lines: function (run) { var rows = ['']; run.marks.forEach(function (m, i) { if (i && i % 13 === 0) rows.push(''); rows[rows.length - 1] += ['⬛', '🟨', '🟩'][m]; }); return [run.fed + ' of ' + run.total + ' trucks fed' + (run.crew > 1 ? ', ' + run.crew + ' cooks' : '')].concat(rows); },
    marks: function (run) { return run.marks.map(function (m) { return ['#66737C', '#E0A23A', '#6F9A5B'][m]; }); }, scene: photo
  });
  // The picture shows the busiest moment of the evening, not the empty camp at the end of it.
  function watch(dt) {
    if ((lookIn -= dt) > 0) return; lookIn = 0.5;
    var busy = s.slots.filter(function (x) { return x.truck && x.truck.state === 'waiting'; }).length * 2 + s.grill.filter(function (g) { return g && s.stage(g) !== 'burnt'; }).length + s.cooks.filter(function (c) { return c.hand; }).length + s.raccoons.filter(function (r) { return r.state === 'creeping'; }).length * 2 + (s.fire > 45 ? 2 : 0);
    if (!moment || busy >= moment.busy) moment = { busy: busy, camp: CREW.pack(s), map: s.map, crew: crew, time: ui.time };
  }
  // Where cooks stand, in the same order on either layout
  function spots(p) { var m = SIM.MAPS[p.map], k = p.block(), list = Object.keys(m.places).map(function (n) { return { x: m.places[n].stand[0], y: m.places[n].stand[1] }; }); p.slots.forEach(function (_, i) { list.push({ x: p.slotX(i), y: m.serve }); }); p.grill.forEach(function (_, i) { list.push({ x: p.spot(i).x, y: k.t }, { x: p.spot(i).x, y: k.b }); }); return list; }
  function photo() {
    var p = new SIM.Sim(1, { cooks: moment ? moment.crew : crew, map: moment ? moment.map : s.map }); if (moment) CREW.unpack(p, moment.camp);
    // The picture is wide, so an upright camp is laid out again as the wide one, with everyone by the same thing they were by
    if (p.map === 'tall') {
      var from = spots(p); p.map = 'wide'; var to = spots(p);
      p.cooks.concat(p.raccoons).forEach(function (c) { var n = 0; from.forEach(function (q, i) { if (Math.hypot(q.x - c.x, q.y - c.y) < Math.hypot(from[n].x - c.x, from[n].y - c.y)) n = i; }); c.x = to[n].x + (c.x - from[n].x) * 0.6; c.y = to[n].y + (c.y - from[n].y) * 0.4; });
    }
    return D.photo(p, { time: moment ? moment.time : 0, calm: true, mine: [], names: {}, pops: [], puffs: [], hints: [], shake: 0, playing: false }, 1200, 490);
  }
  function say(words) { tips.unshift(words); if (tipFor > 0.2) tipFor = 0.2; }
  // "On this screen": a cook for each controller, or else two on one keyboard
  function here() { if (couch() > 1) solo(0); else { tidy(); begin(2, { two: true, mine: [0, 1], auto: [false, false] }); } }
  // Who's run from this device, after someone here or elsewhere came or went
  function places() { var mine = room.mine(); if (mine.length && String(mine) !== String(ui.mine)) { ui.mine = mine; label(crew); sticks = []; } }

  room = window.CONVOY_ROOM({
    game: 'camp-kitchen', name: 'Camp Kitchen', version: 7, most: 4, box: $('room'), go: $('again'), colors: COLORS, computers: 'computer cook', place: 'cook', here: function () { SOUND.wake(); here(); }, couch: couch,
    show: function (v) {
      SOUND.wake(); if (state === 'playing' || state === 'paused') stats('end', 'left'); END.drop(); net = null; two = false;
      if (state !== 'lobby') idle(); state = 'lobby'; show(v.title, v.note, { again: v.start && 'Start', leave: v.back }, v.part || 'room');
    },
    look: function () { return { wide: shapeOf() === 'wide' }; },
    joined: function () { SOUND.ready(); },
    took: function (n, back, extra) { auto[n] = false; if (!extra) { net.heard[n] = 0; net.since[n] = net.tick; } s.steer(n, 0, 0); places(); say(called(n) + (back ? ' is back' : ' has joined')); net.send = 0; },
    left: function (n) { auto[n] = true; s.steer(n, 0, 0); places(); say(called(n) + ' left. A computer takes over'); },
    away: function (n, is) { auto[n] = is; if (is) s.steer(n, 0, 0); else s.cooks[n].plan = []; },
    hostAway: function () { say('The host has stepped away'); },
    background: function (dt) { if (state === 'playing') { advance(dt); rest(dt); } wire(dt); },
    message: function (n, m) { if (n >= 0) fromGuest(n, m); else if (m.t === 's') fromHost(m); }
  });
  // For Trail Crew's campsites: how many trucks this visit has fed
  room.hook({ view: '#view', begin: function () { fedHere = 0; }, progress: function () { return fedHere; } });

  function startCrew() {
    var players = room.start(), n = players.length; net = { ev: [], tick: 0, send: 0, heard: players.map(function () { return 0; }), since: players.map(function () { return 0; }) };
    // The upright camp fits every screen well enough. The wide one doesn't.
    var wide = shapeOf() === 'wide' && players.every(function (p) { var d = p && (p.of || p); return !d || d.id === null || !!d.look && d.look.wide === true; });
    begin(n, { map: wide ? 'wide' : 'tall', mine: room.mine(), people: room.seats.length, auto: players.map(function (p) { return !p || p.away; }) });
  }
  function fromGuest(n, m) {
    if (m.t !== 'do' || m.run !== room.run || !net || state !== 'playing' || !Array.isArray(m.o)) return;
    var theirs = room.mine(n);
    m.o.slice(0, 40).forEach(function (o) { if (!o || !(o.n > net.heard[n]) || o.n > net.heard[n] + 1000) return; net.heard[n] = Math.floor(o.n); net.since[n] = net.tick; if (theirs.indexOf(o.c) >= 0) CREW.apply(s, o.c, o); });
  }
  function yours(list, cooks) { return Array.isArray(list) ? list.slice(0, 4).map(function (n) { return CREW.int(n, 0, 3); }).filter(function (n, i, all) { return n < cooks && all.indexOf(n) === i; }) : []; }
  function fromHost(m) {
    if (m.run !== room.run) { // The first news of a game starts it, so there's no one message to miss.
      var cooks = Array.isArray(m.c) ? m.c.length : 0, own = yours(m.mine, cooks); if (cooks < 2 || cooks > 4 || !own.length || m.n && m.n[0]) return;
      room.run = m.run; room.playing(own[0]); net = { ahead: new CREW.Ahead(), resend: 0 };
      begin(cooks, { map: m.map === 'wide' ? 'wide' : 'tall', mine: own, auto: [], people: CREW.int(m.people, 1, 4), late: m.w && m.w[0] > 15 }); order(own[0], {}); // An empty order measures how far away the host is.
    }
    if (state !== 'playing' || !net) return;
    var now = yours(m.mine, s.cooks.length); if (now.length && String(now) !== String(ui.mine)) { ui.mine = now; label(crew); sticks = []; }
    net.ahead.take(s, ui.mine, m, CREW.int(m.heard, 0, 1e9), CREW.int(m.since, 0, 1e6)); confirmed = Math.max(confirmed, s.score);
    s.events = CREW.events(m.e); react();
    if (s.state !== 'playing' && !endIn) endIn = 1.4;
  }
  // Every frame: what goes over the wire.
  function wire(dt) {
    if (!net) return;
    if (!room.hosting) { net.ahead.settle(dt); if ((net.resend -= dt) <= 0) { net.resend = 0.25; if (net.ahead.open.length && state === 'playing') room.send({ t: 'do', run: room.run, o: net.ahead.open }); } return; }
    if ((net.send -= dt) > 0) return;
    // After the end, the result goes out a little longer, in case it was missed.
    net.send = state === 'over' ? 1 : 0.08; var all = CREW.pack(s); all.t = 's'; all.run = room.run; all.map = s.map; all.people = room.seats.length; all.e = net.ev.splice(0);
    // Once to each device, told which cooks are its own
    s.cooks.forEach(function (_, n) { var theirs = room.mine(n); if (n && theirs[0] === n) { all.mine = theirs; all.heard = net.heard[n]; all.since = net.tick - net.since[n]; room.tell(n, all); } });
  }

  // ---------- Frames ----------

  function frame(now) {
    requestAnimationFrame(frame);
    var dt = last ? Math.min(net ? 0.5 : 0.1, (now - last) / 1000) : 0; last = now;
    if (can()) push();
    if (state === 'playing') advance(dt); else ui.time += dt;
    rest(dt); room.beat(dt); wire(dt);
    ui.calm = still.matches; ui.playing = state === 'playing';
    if (guest() && state === 'playing') net.ahead.smooth(s, function () { D.draw(s, ui); }); else D.draw(s, ui);
  }
  function advance(dt) {
    ui.time += dt; owed += dt;
    while (owed >= SIM.STEP) {
      owed -= SIM.STEP;
      if (guest()) { net.ahead.step(s); continue; }
      s.step(); if (net) net.tick++;
      for (var n = 0; n < crew && !s.between; n++) if (auto[n] && !s.cooks[n].plan.length && (helperIn[n] -= SIM.STEP) <= 0) { var t = BOT.next(s, n, HELPER); if (t) { s.send(n, t); helperIn[n] = HELPER.think * (0.6 + Math.random() * 0.8); } }
    }
    if (net && room.hosting) net.ev = net.ev.concat(s.events).slice(-40);
    if (joinWait > 0 && (joinWait -= dt) <= 0 && couch() > ui.mine.length) say(net ? 'No free cook. They join next evening' : 'Start over to bring them in');
    react(); tell(dt); watch(dt);
    ui.shake = still.matches ? 0 : Math.max(0, ui.shake - dt * 2);
    var c = s.cooks[me()], L = D.where(); if (c.moving && (stepIn -= dt) <= 0) { stepIn = 0.17; SOUND.step(); puff(D.point(s, { type: 'walk', x: c.x, y: c.y }), 1, '#9A6E38'); }
    if (c.need > 0.3 && !c.moving && (stepIn -= dt) <= 0) { stepIn = 0.32; SOUND.chop(); }
    // Anyone about to leave keeps honking
    if ((nagIn -= dt) <= 0) { nagIn = 2.4; s.slots.some(function (x) { var k = x.truck; if (leaving(k)) { SOUND.honk(k.kind); return true; } return false; }); }
    if (Math.random() < dt * (1 + s.fire / 30)) puff({ x: L.x + s.wind * L.spot, y: L.grate - L.spot * 0.2 }, 1);
    s.sparks.forEach(function (f) { if (Math.random() < dt * 5) puff(D.point(s, { type: f.at }), 1, '#5B6F7B'); });
    s.grill.forEach(function (g, i) { var k = g && s.stage(g); if (k && k !== 'raw' && Math.random() < dt * (k === 'ready' ? 1.5 : 6)) puff(D.point(s, { type: 'grill', i: i }), 1, k === 'ready' ? PLAIN : '#3C5361'); });
    ui.puffs = ui.puffs.filter(function (p) { p.x += (p.vx + s.wind * 60) * dt; p.y += p.vy * dt; return (p.age += dt) < p.life; }); ui.pops = ui.pops.filter(function (p) { return (p.age += dt) < p.life; });
    SOUND.frame(s, dt);
    if (endIn > 0 && (endIn -= dt) <= 0) finish();
  }
  window.KITCHEN_GAME = { next: function () { restAt = -1e9; rest(0); driveOn(); }, net: function () { return net; }, room: room, auto: function () { return auto; }, sim: function () { return s; }, state: function () { return state; }, advance: function (sec) { for (var i = 0; i < sec * 60 && state === 'playing'; i++) advance(1 / 60); } };
  menu(); resize(); hud(); requestAnimationFrame(frame); room.enter();
})();
