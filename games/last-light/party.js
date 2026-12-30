// More than one player: split screen on one device, or online with a screen each. The rules are in crew.js and the
// pictures in draw.js. game.js runs the game for one, and hands over the screen through LIGHT_SHELL.
window.LIGHT_PARTY = (function () {
  'use strict';
  var SIM = window.LIGHT_SIM, CREW = window.LIGHT_CREW, D = window.LIGHT_DRAW, SOUND = window.LIGHT_SOUND, PAD = window.CONVOY_PAD, NET = window.CONVOY_NET && window.CONVOY_NET({ game: 'last-light', name: 'Last Light', version: 2, most: 3 });
  var $ = function (id) { return document.getElementById(id); };
  var root = $('game'), views = $('views'), box = $('party-panel'), bar = $('party-bar');
  var touch = window.matchMedia('(hover: none) and (pointer: coarse)'), still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var NAMES = ['Rust', 'Ochre', 'Sage', 'Plum'], COLORS = ['#A9672F', '#E0A23A', '#4C6B45', '#7A4A6B'];
  // A friend's initials, when they've given them, and otherwise the truck's name
  function nm(i) { return net && NET.nameAt(i) || NAMES[i]; }
  // Keys on a shared keyboard, one half each.
  var HANDS = [
    { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], honk: ['Space'], lights: ['KeyQ', 'KeyL'], picks: ['Digit1', 'Digit2', 'Digit3'], words: 'W A S D drive, Space honk, Q lights' },
    { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], honk: ['Enter', 'NumpadEnter'], lights: ['Period', 'Slash', 'ShiftRight'], picks: ['Digit8', 'Digit9', 'Digit0'], words: 'Arrows drive, Enter honk, . lights' }
  ];

  var on = false, mode = '', state = 'off', crew = null, me = 0, players = 2, seats = [], round = 0, last = 0, owed = 0, clock = 0, frame = 0;
  var keys = {}, puffs = [], pops = [], sent = 0, heardAt = 0, endIn = 0, endedAt = 0, quality = 1, slow = 0, frames = 0, ratio = 1, counted = 0, dawn = 0, worker = null, workerOff = false;
  var net = null; // { host, code, mates: [{ id, key }], you, n }

  function show(el, yes) { $(el).hidden = !yes; }
  function text(el, value) { if (el.textContent !== String(value)) el.textContent = value; }
  function make(tag, cls, words) { var e = document.createElement(tag); if (cls) e.className = cls; if (words) e.textContent = words; return e; }
  function stats(what, a, b) { var c = window.CONVOY_STATS; if (c && c[what]) c[what](a, b); }
  function countEnd(how) { if (counted) { counted = 0; stats('end', how); } }
  function miles(d) { return (d / 1000).toFixed(1) + ' mi'; }

  // Trail Crew opens the game as a campsite, and watches the truck of one player.
  function framed() { try { return window.parent !== window && /trail-crew/.test(window.parent.location.pathname); } catch (e) { return false; } }
  function canSplit() { return !touch.matches || Math.min(window.screen.width, window.screen.height) >= 600; }

  // ---------- Panels ----------

  function panel(title, note, o) {
    o = o || {};
    $('party-title').textContent = title; $('party-note').textContent = note; $('party-note').className = o.wrong ? 'wrong' : '';
    ['count', 'drivers', 'invite', 'choose'].forEach(function (id) { show(id, !!o[id]); });
    show('party-go', !!o.go); $('party-go').textContent = o.go || '';
    show('party-again', !!o.again); $('party-again').textContent = o.again || '';
    $('party-back').textContent = o.back || 'Back';
    show('party-volume', state === 'paused' || state === 'menu');
    box.hidden = false; box.scrollTop = 0;
    var f = o.go ? $('party-go') : o.choose ? $('host') : o.again ? $('party-again') : $('party-back');
    if (!touch.matches) f.focus({ preventScroll: true });
  }
  function hidePanel() { box.hidden = true; if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }
  function crewList(list) {
    var ul = $('drivers'); ul.textContent = '';
    list.forEach(function (d) { var li = make('li'); li.style.setProperty('--of', d.color); li.appendChild(make('b', '', d.name)); li.appendChild(make('small', '', d.words)); ul.appendChild(li); });
  }

  function open() {
    on = true; SOUND.wake(); window.LIGHT_SHELL.enter(); crew = null; puffs = []; pops = []; keys = {};
    views.textContent = ''; views.hidden = true; bar.hidden = true; counted = 0;
  }
  function leave() {
    countEnd('left'); on = false; state = 'off'; mode = ''; crew = null; if (NET) { NET.close(); READY.shut(); } net = null; stopWorker(); SOUND.quiet();
    box.hidden = true; views.hidden = true; bar.hidden = true; views.textContent = ''; address('');
    window.LIGHT_SHELL.leave();
  }

  // ---------- One device ----------

  function together() {
    open(); mode = 'split'; state = 'setup';
    setup();
  }
  function setup() {
    state = 'setup';
    panel('Play together', 'Search the same desert, each with your own headlights and fuel. Find each other by their lights and horns, and share fuel when someone runs dry.', { count: true, drivers: true, go: 'Start' });
    var row = $('count'); row.textContent = '';
    var most = touch.matches ? 2 : Math.min(4, window.innerWidth >= 900 && window.innerHeight >= 560 ? 4 : 2);
    players = Math.min(players, most);
    for (var n = 2; n <= most; n++) (function (n) {
      var b = make('button', 'quiet', n + ' players'); b.type = 'button'; b.setAttribute('aria-pressed', n === players);
      b.addEventListener('click', function () { players = n; setup(); $('count').children[n - 2].focus({ preventScroll: true }); });
      row.appendChild(b);
    })(n);
    crewList(NAMES.slice(0, players).map(function (name, i) {
      return { name: name, color: COLORS[i], words: touch.matches ? 'Drag on your half' : PAD.using() || i > 1 ? 'A controller' : HANDS[i].words };
    }));
  }

  // ---------- Online ----------

  var WHY = {
    service: 'Couldn’t reach the service that connects players. Check your connection and try again.',
    nobody: 'No game has that code. Check it with whoever is hosting.',
    unreachable: 'Couldn’t connect to that game. Some mobile, work and school networks block direct connections, so try another network.',
    ended: 'The host ended the game.', full: 'That game is full.', busy: 'That game has already started. Try again when it’s over.',
    version: 'You have different versions of the game. Both of you: reload the page.',
    gone: 'The connection to the host was lost, so the night is over.'
  };
  function address(hash) { try { history.replaceState(null, '', location.pathname + location.search + hash); } catch (e) {} }
  var READY = NET && window.CONVOY_READY({
    net: NET, box: $('lobby-ready'), go: $('party-go'), seat: function (id) { return net ? whose(id) : -1; }, name: function (i) { return nm(i); },
    can: function () { return !!net && net.mates.length > 1; }, changed: function () { if (net && state === 'lobby') cast(); }
  });
  function online(note, code) {
    if (!on) open();
    if (NET) { NET.close(); READY.shut(); }
    countEnd('left'); net = null; crew = null; mode = 'online'; state = 'lobby'; stopWorker(); SOUND.quiet(); address('');
    views.hidden = true; bar.hidden = true; views.textContent = '';
    if (code) $('code').value = code;
    panel(note ? (code ? 'Couldn’t join' : note === WHY.ended ? 'The night is over' : 'Something went wrong') : 'Play online', note || (canSplit() ? 'Everyone plays on their own device. One person hosts and invites up to three friends.' : 'On a phone, each player uses their own. One person hosts and invites up to three friends.'), { choose: true, wrong: !!note });
  }
  function hostGame(was) {
    online(); panel('One moment', 'Setting up your game.', {});
    net = { host: true, code: '', mates: [{ id: null, key: '' }], you: 0 };
    NET.host({
      ready: function (code) { net.code = code; lobby(); },
      lost: function (why) { online(WHY[why] || WHY.service); },
      stale: function () { notice('A friend has a different version of the game. Both of you: reload the page.'); },
      // Once a night is on, only someone who dropped out of it can come back.
      allow: function (key) { return state === 'lobby' ? true : seatOf(key) > 0; },
      joined: joined, left: left, broke: function () {},
      aside: function (id, away) { var i = whose(id); if (i > 0 && crew) say(mine(), nm(i) + (away ? ' has stepped away' : ' is back'), '', 3); },
      message: function (id, m) {
        var i = whose(id);
        if (i > 0 && crew && m.t === 'r' && m.r === round && m.p && state !== 'lobby') crew.hear(i, m.p);
      }
    }, was);
  }
  NET.seating(function () { return net && net.mates && Array.from(net.mates, function (m, i) { return !i ? null : m ? m.id : undefined; }); });
  function whose(id) { for (var i = 1; i < net.mates.length; i++) if (net.mates[i] && net.mates[i].id === id) return i; return -1; }
  function seatOf(key) { for (var i = 1; i < net.mates.length; i++) if (net.mates[i] && net.mates[i].key === key) return i; return 0; }
  function joined(id, key) {
    var i = seatOf(key);
    if (state === 'lobby') {
      if (i) net.mates[i].id = id; else net.mates.push({ id: id, key: key });
      SOUND.can(); lobby(); return;
    }
    if (!i || !crew) return;
    net.mates[i].id = id;
    crew.leave(i); crew.rejoin(i);
    sent = 0;
  }
  function left(id) {
    var i = whose(id);
    if (i < 0) return;
    if (state === 'lobby') { net.mates.splice(i, 1); lobby(); return; }
    net.mates[i].id = null;
    if (crew) crew.leave(i);
  }
  function lobby() {
    state = 'lobby';
    if (net.host) {
      panel('Invite friends', 'Send them the link, or tell them the code. Then come back here: friends can’t join while you’re in another app.', { invite: true, drivers: true, go: 'Start' });
      $('the-code').textContent = net.code; show('copy-link', !!NET.link());
      tellLobby();
    } else panel('You’re in', 'The host starts once everyone’s ready.', { drivers: true });
    cast(); READY.open(net.host);
  }
  function cast() {
    var n = net.host ? net.mates.length : net.n;
    crewList(NAMES.slice(0, n).map(function (name, i) { return { name: name, color: COLORS[i], words: (i === net.you ? 'You' : i ? 'Friend' : 'Host') + (READY.is(i) ? ', ready' : '') }; }));
  }
  function tellLobby() { for (var i = 1; i < net.mates.length; i++) if (net.mates[i].id) NET.tell(net.mates[i].id, { t: 'lobby', n: net.mates.length, you: i }); }

  function joinGame(code) {
    code = NET.clean(code);
    if (!on) online();
    if (code.length < 6) { $('party-note').textContent = 'The code is six letters.'; $('party-note').className = 'wrong'; $('code').focus(); return; }
    address('#join-' + code); state = 'joining'; panel('Joining ' + code, 'Looking for the game.', {});
    net = { host: false, code: code, you: -1, n: 0, mates: [] };
    NET.join(code, {
      // Losing the host usually means their page is reloading, or on its way to another game, so wait for them.
      lost: function (why) { if (why === 'gone') { countEnd('left'); crew = null; views.hidden = bar.hidden = true; joinGame(code); } else online(WHY[why] || WHY.unreachable, crew ? '' : code); },
      stale: function () { panel('Different versions', 'You and the host have different versions of the game. Reload the page, and ask them to do the same.', {}); },
      missing: function () { if (!crew) panel('Waiting for the host', 'They may have switched apps to send the link. You’ll join as soon as they’re back in the game. This code is ' + code + '.', {}); },
      message: function (id, m) { fromHost(m); },
      idle: function () { return !crew; },
      broke: function (type) { notice('Something went wrong on this device (' + String(type).slice(0, 20) + ')'); },
      aside: function (id, away) { if (away) notice('Waiting for the host, who has stepped away'); }
    });
  }
  function int(v, a, b) { v = Math.floor(+v); return v >= a && v <= b ? v : null; }
  function fromHost(m) {
    if (!net || net.host) return;
    heardAt = performance.now();
    if (m.t === 'lobby') {
      var n = int(m.n, 1, 4), you = int(m.you, 1, 3);
      if (n === null || you === null) return;
      var same = state === 'lobby' && net.n === n && net.you === you;
      if (crew) { countEnd('left'); crew = null; views.hidden = true; bar.hidden = true; }
      net.n = n; net.you = you; if (!same) lobby();
      return;
    }
    if (m.t !== 's' || !m.s) return;
    var r = int(m.r, 1, 1e9), count = int(m.count, 2, 4), seed = int(m.seed, 0, 4294967295), place = int(m.place, 0, 99), night = int(m.night, 1, 999), i = int(m.you, 1, 3);
    if (r === null || count === null || seed === null || place === null || night === null || i === null || i >= count) return;
    if (!crew || r !== round) {
      var s = m.s;
      round = r; me = i; net.you = i;
      crew = new CREW.Crew(seed, place, count, { night: night, host: false, local: [i], carry: { score: +s.score || 0, home: +s.home || 0, levels: levels(s.levels), marks: [] } });
      crew.apply(s);
      if (Array.isArray(s.players)) crew.resume(i, s.players[i]);
      // Only what happens from now on is news.
      crew.events.length = 0;
      start();
    } else crew.apply(m.s);
  }
  function levels(o) { var out = {}; Object.keys(SIM.UPGRADES).forEach(function (k) { var v = o && +o[k]; if (v > 0) out[k] = Math.min(SIM.UPGRADES[k].top, Math.floor(v)); }); return out; }

  // ---------- A night ----------

  // Host or one device: deal a desert. A new one if `carry` is missing, the next night if it's there.
  function deal(next) {
    var n = mode === 'split' ? players : net.mates.length, w = next && crew.w;
    var seed = next ? w.seed : Math.floor(Math.random() * 4294967296), place = Math.floor(Math.random() * SIM.PLACES.length), night = next ? w.night + 1 : 1;
    var gone = next ? crew.players.filter(function (p) { return p.gone; }).map(function (p) { return p.i; }) : [];
    round = round ? round + 1 : 1 + Math.floor(Math.random() * 1e6);
    me = 0;
    crew = new CREW.Crew(seed, place, n, { night: night, carry: next ? { score: w.score, home: w.home, levels: w.levels, marks: w.marks } : null, local: mode === 'split' ? null : [0] });
    crew.dealt = { seed: seed, place: place, night: night, count: n };
    if (mode === 'online') { net.mates.forEach(function (mate, i) { if (i && !mate.id) crew.leave(i); }); gone.forEach(function (i) { if (!net.mates[i].id) crew.leave(i); }); }
    start(); sent = 0;
  }

  function start() {
    if (net) READY.shut(true);
    state = 'playing'; puffs = []; pops = []; keys = {}; owed = 0; endIn = 0; dawn = 0; hidePanel(); SOUND.quiet();
    build();
    var n = crew.present().length;
    counted = 1; stats('start', { level: crew.w.night, players: n }, function () { return { home: crew ? crew.w.delivered : 0 }; });
    if (mode === 'online' && crew.w.night === 1) stats('event', 'played-online', { players: n });
    local().forEach(function (v) { say(v, crew.w.night > 1 ? 'Night ' + crew.w.night + ': ' + crew.w.place.name : crew.w.place.name, crew.w.place.note, 5); });
    SOUND.start();
    if (net && net.host) ensureWorker();
  }

  // ---------- The screen ----------

  var screens = [];
  function local() { return screens; }
  function mine() { return screens[0]; }
  function build() {
    views.textContent = ''; views.hidden = false; screens = [];
    var mineList = crew.players.filter(function (p) { return p.local; });
    mineList.forEach(function (p) {
      var v = { p: p, i: p.i, camera: { x: p.me.x, y: p.me.y }, bright: 1, shake: 0, trail: [], tip: '', tipAt: 0, bannerFor: 0, stick: null, mouse: null, letGo: false, picks: '', was: {} };
      var el = v.el = make('div', 'view'); el.style.setProperty('--of', COLORS[p.i]);
      var c = v.canvas = make('canvas'); c.setAttribute('aria-label', nm(p.i) + '’s view of the desert'); el.appendChild(c);
      var hud = v.hud = make('div', 'vhud'); el.appendChild(hud);
      hud.appendChild(make('div', 'who', nm(p.i)));
      var fuel = make('div', 'vfuel'); fuel.appendChild(make('span', '', 'Fuel')); var g = make('div', 'vgauge'); v.fuel = make('i', 'f'); v.need = make('i', 'n'); g.appendChild(v.fuel); g.appendChild(v.need); fuel.appendChild(g); hud.appendChild(fuel);
      function stat(label) { var d = make('div', '', label + ' '), b = make('b'); d.appendChild(b); hud.appendChild(d); return b; }
      v.camp = stat('Camp'); v.home = stat('Home'); v.score = stat('Score');
      v.banner = make('div', 'vbanner'); v.banner.appendChild(make('strong')); v.banner.appendChild(make('span')); v.banner.hidden = true; el.appendChild(v.banner);
      var foot = make('div', 'vfoot'); el.appendChild(foot);
      v.tipEl = make('p', 'vtip'); v.tipEl.hidden = true; foot.appendChild(v.tipEl);
      v.picksEl = make('div', 'vpicks'); v.picksEl.hidden = true; foot.appendChild(v.picksEl);
      v.walk = make('button', 'walk', 'Walk back to camp (−' + CREW.WALK_COST + ')'); v.walk.type = 'button'; v.walk.hidden = true; foot.appendChild(v.walk);
      press(v.walk, function () { crew.walk(v.i); });
      // Each half of a shared keyboard has its keys, so buttons are for fingers, and for one screen each.
      if (mode === 'online' || touch.matches) {
        var acts = make('div', 'vacts'); v.lights = make('button', 'lights', 'Lights'); v.honk = make('button', 'honk', 'Honk');
        v.lights.type = v.honk.type = 'button';
        press(v.lights, function () { flick(v.i); }); press(v.honk, function () { honk(v.i); });
        acts.appendChild(v.lights); acts.appendChild(v.honk); foot.appendChild(acts);
      }
      drive(v);
      views.appendChild(el); screens.push(v);
    });
    if (screens.length === 3 && !wide(3)) { var spare = make('div', 'view spare'); spare.appendChild(make('p', '', 'Honk when you need each other.')); views.appendChild(spare); }
    bar.textContent = ''; bar.hidden = false;
    var mute = $('mute').cloneNode(true), halt = $('pause').cloneNode(true); mute.id = 'party-mute'; halt.id = 'party-pause';
    bar.appendChild(mute); bar.appendChild(halt);
    mute.addEventListener('click', toggleSound); halt.addEventListener('click', pause);
    mute.setAttribute('aria-pressed', SOUND.muted());
    resize();
  }
  function wide(n) { return root.clientWidth / root.clientHeight > (n === 3 ? 1.9 : 1); }
  function press(b, act) {
    b.addEventListener('pointerdown', function (e) { if (e.button === 0) { SOUND.wake(); act(); } });
    b.addEventListener('mousedown', function (e) { e.preventDefault(); });
    b.addEventListener('click', function (e) { if (!e.detail) act(); });
  }
  // A finger on a view is that player's stick. The mouse button drives toward the pointer.
  function drive(v) {
    var c = v.canvas;
    c.addEventListener('pointerdown', function (e) {
      if (state !== 'playing') return;
      SOUND.wake();
      var r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      if (e.pointerType === 'mouse') { if (e.button === 0) v.mouse = { id: e.pointerId, x: x, y: y }; }
      else if (!v.stick) v.stick = { id: e.pointerId, x: x, y: y, dx: 0, dy: 0, left: r.left, top: r.top };
      try { c.setPointerCapture(e.pointerId); } catch (err) {}
    });
    c.addEventListener('pointermove', function (e) {
      var r = c.getBoundingClientRect(), t = v.stick;
      if (v.mouse && v.mouse.id === e.pointerId) { v.mouse.x = e.clientX - r.left; v.mouse.y = e.clientY - r.top; }
      if (!t || t.id !== e.pointerId) return;
      var dx = e.clientX - r.left - t.x, dy = e.clientY - r.top - t.y, d = Math.hypot(dx, dy);
      if (d > 52) { t.x += dx * (1 - 52 / d); t.y += dy * (1 - 52 / d); dx *= 52 / d; dy *= 52 / d; }
      t.dx = dx; t.dy = dy;
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (n) { c.addEventListener(n, function (e) {
      if (v.stick && v.stick.id === e.pointerId) { v.stick = null; v.letGo = true; }
      if (v.mouse && v.mouse.id === e.pointerId) { v.mouse = null; v.letGo = true; }
    }); });
  }

  function resize() {
    if (!on || !screens.length || views.hidden) return;
    var n = screens.length, W = root.clientWidth, H = root.clientHeight;
    var cols = n === 1 ? 1 : n === 2 ? (W >= H ? 2 : 1) : n === 3 && wide(3) ? 3 : 2, rows = Math.ceil(n / cols);
    views.style.gridTemplateColumns = 'repeat(' + cols + ', minmax(0, 1fr))'; views.style.gridTemplateRows = 'repeat(' + rows + ', minmax(0, 1fr))';
    screens.forEach(function (v, i) { v.el.classList.toggle('corner', i === cols - 1); });
    ratio = Math.min(quality < 1 || n > 2 ? 1 : 2, window.devicePixelRatio || 1);
    var first = screens[0], w = first.el.clientWidth, h = first.el.clientHeight;
    if (!w || !h) return;
    D.size(first.canvas, w, h, ratio, quality, { top: Math.min(first.hud.offsetTop + first.hud.offsetHeight, h * 0.3), bottom: 0, left: 0, right: 0 });
    screens.forEach(function (v) { v.w = w; v.h = h; if (v !== first) { v.canvas.width = first.canvas.width; v.canvas.height = first.canvas.height; } });
  }

  // ---------- What players do ----------

  function honk(i) { if (state === 'playing' && crew.honk(i)) { if (!crew.host) SOUND.honk(); sent = 0; } }
  function flick(i) { if (state === 'playing') crew.flick(i); }
  function choose(v, n) {
    if (state !== 'playing' || !v.p.picks || clock - v.offered < 0.45) return;
    if (crew.choose(v.i, n)) sent = 0;
  }
  function any(list) { return list.some(function (k) { return keys[k]; }); }
  function pads() { try { return [].filter.call(navigator.getGamepads(), function (p) { return p && p.connected; }); } catch (e) { return []; } }
  // With fewer controllers than players, they go to the last players, who have no keys of their own.
  function padsFor(v, list) {
    if (mode === 'online') return list;
    var first = Math.max(0, players - list.length);
    return list.filter(function (p, j) { return first + j === v.i; });
  }
  var padHeld = {};
  function readPads() {
    var list = pads(), now = {};
    screens.forEach(function (v) {
      v.pad = null;
      padsFor(v, list).forEach(function (p) {
        var down = now[p.index] = p.buttons.map(function (b) { return b.pressed || b.value > 0.5; }), was = padHeld[p.index];
        function hit(i) { return down[i] && was && !was[i]; }
        var x = p.axes[0] || 0, y = p.axes[1] || 0, l = Math.hypot(x, y), n = Math.min(1, Math.max(0, l - 0.2) / 0.7);
        if (n || down[7] || down[1] || down[6]) v.pad = { x: l ? x / l * n : 0, y: l ? y / l * n : 0, back: down[1] || down[6], floored: down[7] };
        if (state !== 'playing') return;
        if (hit(0)) honk(v.i);
        if (hit(2)) flick(v.i);
        [14, 12, 15].forEach(function (b, k) { if (hit(b)) { if (v.p.picks) choose(v, k); else if (k === 0) crew.walk(v.i); } });
      });
    });
    padHeld = now;
  }
  function input(v) {
    var m = v.p.me, hand = mode === 'split' ? HANDS[v.i] : null;
    if (state !== 'playing') return { hold: true };
    if (v.stick) { var d = Math.hypot(v.stick.dx, v.stick.dy); return d > 9 ? { aim: Math.atan2(v.stick.dy, v.stick.dx), power: Math.min(1, d / 44) } : { hold: true }; }
    if (v.mouse) { var k = D.scale(), x = v.mouse.x - (v.w / 2 + (m.x - v.camera.x) * k), y = v.mouse.y - (v.h / 2 + (m.y - v.camera.y) * k), far = Math.hypot(x, y); return far > 34 ? { aim: Math.atan2(y, x), power: Math.min(1, far / 170) } : { hold: true }; }
    if (v.pad) {
      v.letGo = true;
      if (v.pad.back) return { gas: -1, turn: v.pad.x };
      var push = Math.hypot(v.pad.x, v.pad.y);
      return { aim: push ? Math.atan2(v.pad.y, v.pad.x) : m.angle, power: v.pad.floored ? 1 : push };
    }
    // Online, everyone has the whole keyboard.
    var both = hand ? [hand] : HANDS;
    function key(way) { return both.some(function (h) { return any(h[way]); }); }
    var gas = (key('up') ? 1 : 0) - (key('down') ? 1 : 0), turn = (key('right') ? 1 : 0) - (key('left') ? 1 : 0);
    if (gas || turn) v.letGo = false;
    return { gas: gas, turn: turn, hold: v.letGo };
  }

  // ---------- What happens ----------

  function say(v, title, words, time) {
    if (!v) return;
    v.banner.firstChild.textContent = title; v.banner.lastChild.textContent = words || ''; v.banner.hidden = false; v.bannerFor = time || 3;
  }
  function all(title, words, time) { screens.forEach(function (v) { say(v, title, words, time); }); }
  function of(i) { return screens.filter(function (v) { return v.i === i; })[0]; }
  function puff(x, y, size, color) { if (puffs.length < 220) puffs.push({ x: x + (Math.random() - 0.5) * 10, y: y + (Math.random() - 0.5) * 10, r: (3 + Math.random() * 4) * size, age: 0, color: color }); }
  function pop(x, y, words) { pops.push({ x: x, y: y, age: 0, text: words }); }
  function buzz(ms) { if (touch.matches && navigator.vibrate) navigator.vibrate(ms); }
  var THANKS = ['“You found me!”', '“Am I glad to see you.”', '“Radiator’s shot.”', '“Both spares are flat.”', '“I saw your lights.”', '“Is there coffee?”', '“I walked in circles for an hour.”', '“Never again. Maybe Saturday.”'];

  function news() {
    crew.events.splice(0).forEach(function (e) {
      var v = of(e.who), name = nm(e.who), i, w = crew.w, first = mine(), m = first.p.me;
      if (e.type === 'crash') { if (v) { SOUND.crash(e.hard); v.shake = Math.max(v.shake, e.hard ? 1 : 0.5); buzz(e.hard ? 60 : 25); if (e.cost > 1.5) pop(e.x, e.y, '−' + Math.round(e.cost) + ' fuel'); for (i = 0; i < 7; i++) puff(e.x, e.y, 1.2); } }
      else if (e.type === 'cactus') { if (v) { SOUND.cactus(); for (i = 0; i < 6; i++) puff(e.x, e.y, 0.9, '#4C6B45'); } }
      else if (e.type === 'snap') { if (v) { SOUND.snap(); say(v, 'The rope broke', 'Go back and hook up again.', 3); buzz(80); } }
      else if (e.type === 'hook') {
        var t = w.trucks[e.truck]; if (!t) return;
        SOUND.hook(); pop(t.x, t.y, THANKS[(t.id + w.seed) % THANKS.length]); if (v) buzz(30);
        screens.forEach(function (o) { say(o, o === v ? (e.count > 1 ? e.count + ' in tow' : SIM.KINDS[t.kind].name + ' hooked up') : name + ' hooked up a truck', o === v ? '' : 'Light their way home.', 2.4); });
      }
      else if (e.type === 'can') { pop(e.x, e.y, '+22 fuel'); if (v) SOUND.can(); }
      else if (e.type === 'station') { SOUND.fill(); all('Gas station', 'One last tank in the pump, for whoever is here.', 3.5); }
      else if (e.type === 'mast') { SOUND.fill(); all('Radio mast', 'Everyone heard. Watch for flares.', 4); }
      else if (e.type === 'flare') SOUND.answer(Math.max(-0.9, Math.min(0.9, (e.x - m.x) / 900)), Math.min(1, Math.hypot(e.x - m.x, e.y - m.y) / 4000));
      else if (e.type === 'honk') {
        var p = crew.players[e.who]; if (!p) return;
        p.honkedAt = clock;
        if (crew.host || !v) SOUND.honk();
        if (v && e.heard === 0 && !w.flares.length && p.out) pop(e.x, e.y, 'No answer'); else if (!v) pop(e.x, e.y, 'Honk!');
      }
      else if (e.type === 'lights') SOUND.lights();
      else if (e.type === 'spare') { if (v) { SOUND.can(); say(v, 'Spare can', 'That was your last 20 fuel.', 3); } }
      else if (e.type === 'rolledIn') { if (v) say(v, 'Rolled in on fumes', '', 2.5); }
      else if (e.type === 'gift') { SOUND.fill(); screens.forEach(function (o) { if (o.i === e.who) say(o, 'You shared ' + (+e.amount | 0) + ' fuel', 'With ' + nm(e.to) + '.', 3); else if (o.i === e.to) say(o, name + ' brought fuel', 'You’ve got ' + (+e.amount | 0) + ' more.', 3); else say(o, name + ' shared fuel with ' + nm(e.to), '', 3); }); }
      else if (e.type === 'home') { SOUND.home(); pop(e.x, e.y - 20, '+' + (+e.pay || 0).toLocaleString()); all(e.who !== undefined ? (v ? 'You brought ' : name + ' brought ') + (e.count > 1 ? e.count + ' trucks home' : 'a truck home') : 'Home', '+' + (+e.pay || 0).toLocaleString(), 3); }
      else if (e.type === 'upgrade') { var U = SIM.UPGRADES[e.name]; if (U) { SOUND.upgrade(); all((v && mode === 'online' ? 'You' : name) + ' chose ' + U.name.toLowerCase(), 'Everyone gets it.', 3); } }
      else if (e.type === 'walk') all((v && mode === 'online' ? 'You' : name) + ' walked back to camp', '−' + CREW.WALK_COST + ' points', 3.5);
      else if (e.type === 'left') all(name + ' left', 'What they were towing is out there again.', 4);
      else if (e.type === 'back') all(name + ' is back', '', 3);
      else if (e.type === 'won') { SOUND.won(); dawn = 0.001; }
      else if (e.type === 'lost') SOUND.dry();
    });
  }

  // Friends running dry. Their own device knows at once, and everyone else hears here.
  function watchDry() {
    screens.forEach(function (v) {
      crew.players.forEach(function (p) {
        var dry = p.state === 'dry' && !p.gone;
        if (dry && !v.was[p.i]) {
          if (p.i === v.i) { SOUND.dry(); buzz([60, 60, 200]); say(v, 'Out of fuel', 'A friend can bring you some.', 3.5); }
          else say(v, nm(p.i) + ' is out of fuel', 'Stop beside them to share.', 4);
        }
        v.was[p.i] = dry;
      });
    });
  }

  function tip(v, s) {
    var p = v.p, m = s.me, words = '', close = s.closest(), d = close ? Math.hypot(close.x - m.x, close.y - m.y) : 1e9, out = Math.hypot(m.x, m.y);
    var dry = crew.players.filter(function (q) { return q !== p && !q.gone && q.state === 'dry'; })[0];
    if (p.state === 'dry') words = crew.canWalk(v.i) ? 'Nobody coming? You can walk back to camp.' : 'Out of fuel. Honk so they can find you.';
    else if (dry && p.fuel > 14) words = Math.hypot(dry.me.x - m.x, dry.me.y - m.y) < 200 ? 'Stop beside ' + nm(dry.i) + ' to share fuel.' : nm(dry.i) + ' needs fuel. Find them and stop beside them.';
    else if (s.towed.length && s.fuel < s.needed() * 1.2) words = 'Fuel is low. Follow the warm glow back to camp.';
    else if (s.fuel < s.needed() * 1.2 && out > 400) words = 'That’s just enough fuel to get home.';
    else if (out > s.edge + 1500) words = 'Nobody is out this far. Turn back.';
    else if (s.towed.length) words = 'Tow it home. Friends can light your way.';
    else if (d < 260) words = 'Stop beside the truck to hook it up.';
    else if (clock < 14) words = 'Split up to search. Honk to say where you are.';
    if (words !== v.tip && clock - v.tipAt > (words ? 0.6 : 1.6)) { v.tip = words; v.tipAt = clock; v.tipEl.textContent = words; v.tipEl.hidden = !words; }
  }

  function picks(v) {
    var p = v.p, key = p.picks && state === 'playing' && !p.chose ? p.pickId + ':' + p.picks.join() : '';
    if (key !== v.picks) {
      v.picks = key; v.picksEl.textContent = ''; v.picksEl.hidden = !key;
      if (key) {
        v.offered = clock; v.count = make('p'); v.picksEl.appendChild(v.count);
        p.picks.forEach(function (name, n) {
          var U = SIM.UPGRADES[name], b = make('button'), hint = mode === 'split' && !touch.matches && HANDS[v.i] && !padsFor(v, pads()).length ? HANDS[v.i].picks[n].slice(-1) + '. ' : '';
          b.type = 'button'; b.appendChild(make('strong', '', hint + U.name)); b.appendChild(make('span', '', U.note));
          press(b, function () { choose(v, n); });
          v.picksEl.appendChild(b);
        });
      }
    }
    if (key) text(v.count, 'Choose for the crew, ' + Math.max(1, Math.ceil(p.pickFor)) + 's');
  }

  function hud(v, s) {
    var need = s.needed(), tank = s.tank(), p = v.p;
    text(v.camp, miles(Math.max(0, Math.hypot(s.me.x, s.me.y) - SIM.CAMP))); text(v.home, crew.w.delivered + '/' + SIM.TRUCKS); text(v.score, crew.w.score.toLocaleString());
    v.fuel.style.width = p.fuel / tank * 100 + '%'; v.need.style.width = Math.min(100, need / tank * 100) + '%'; v.need.style.visibility = need ? '' : 'hidden';
    v.el.classList.toggle('low', p.fuel < Math.max(need * 1.2, 14));
    if (v.honk) { v.lights.setAttribute('aria-pressed', p.lights); v.honk.disabled = p.hornRest > 0; }
    var walk = crew.canWalk(v.i) && state === 'playing';
    if (v.walk.hidden === walk) v.walk.hidden = !walk;
  }

  // ---------- The loop ----------

  // The night carries on: rules, messages and words. Returns false once there's nothing left to run.
  function advance(dt) {
    var inputs = {};
    screens.forEach(function (v) { inputs[v.i] = input(v); });
    owed += dt;
    while (owed > 1 / 60) {
      if (crew.phase === 'driving') crew.step(1 / 60, inputs);
      else crew.players.forEach(function (p) { if (p.local) { var m = p.me, k = Math.exp(-4 / 60); m.vx *= k; m.vy *= k; m.x += m.vx / 60; m.y += m.vy / 60; m.speed = Math.hypot(m.vx, m.vy); m.gas = 0; } });
      if (crew.phase !== 'driving' && crew.host) crew.drivers(1 / 60);
      owed -= 1 / 60;
    }
    if (!crew.host && crew.phase !== 'driving' && crew.phase === 'won' && !dawn) dawn = 0.001;
    crew.glide(dt);
    news();
  }
  function send(now) {
    if (mode !== 'online' || !crew) return;
    if (now - sent < (crew.host ? 66 : 50)) return;
    sent = now;
    if (crew.host) {
      var shot = null;
      net.mates.forEach(function (mate, i) {
        if (!i || !mate.id) return;
        shot = shot || crew.snapshot();
        NET.tell(mate.id, Object.assign({ t: 's', r: round, you: i, s: shot }, crew.dealt));
      });
    } else NET.send({ t: 'r', r: round, p: crew.report(me) });
  }

  function running() { return state === 'playing' || state === 'menu' && mode === 'online'; }
  function tick(now) {
    requestAnimationFrame(tick);
    if (!on) { last = 0; return; }
    var gap = last ? (now - last) / 1000 : 0, dt = Math.min(0.05, gap);
    last = now;
    // A lost message must not leave anyone staring at the lobby, so it's said again and again.
    if (state === 'lobby' && net && net.host && now - sent > 1000) { sent = now; tellLobby(); }
    if (!crew || views.hidden) return;
    readPads();
    if (state !== 'paused') clock += dt;
    if (running()) { advance(dt); send(now); watchDry(); }
    else if (state === 'over') send(now); // Friends still need to hear how it ended.
    if (!crew) return;
    if (dawn) dawn += dt;
    if (running()) {
      if (crew.phase === 'won' && dawn > 5.2 || crew.phase === 'lost' && (endIn += dt) > 1.6) over();
      if (mode === 'online' && !crew.host && now - heardAt > 2500) screens.forEach(function (v) { say(v, 'Waiting for the host', 'Their device has gone quiet.', 1); });
      if (gap && gap < 0.25) { frames++; slow += gap; if (frames === 90) { if (slow / frames > 0.024 && quality > 0.5) { quality = quality > 0.75 ? 0.75 : 0.5; resize(); } frames = slow = 0; } }
    }
    if (state !== 'paused') {
      puffs = puffs.filter(function (p) { return (p.age += dt * 0.9) < 1; });
      pops = pops.filter(function (p) { return (p.age += dt * 0.55) < 1; });
      render(dt);
    }
  }

  function render(dt) {
    var w = crew.w, tracks = [], day = dawn ? Math.max(0, Math.min(1, (dawn - 0.9) / 3.6)) : 0, sound = mine();
    // Everyone's tire tracks show, which is one way to find each other.
    crew.players.forEach(function (p) {
      var trail = p.trail || (p.trail = []), m = p.me, end = trail[trail.length - 1];
      if (p.gone) return;
      var jumped = end && Math.hypot(end.x - m.x, end.y - m.y) > 200;
      if (!end || Math.hypot(end.x - m.x, end.y - m.y) > 16) { trail.push({ x: m.x, y: m.y, on: !jumped }); if (trail.length > 420) trail.shift(); if (trail[0]) trail[0].on = false; }
      var pace = Math.min(1, Math.abs(m.speed) / 250);
      if (state === 'playing' && Math.random() < pace * dt * 26) puff(m.x - Math.cos(m.angle) * 20, m.y - Math.sin(m.angle) * 20, m.sand ? 1.4 : 1);
      tracks = tracks.concat(trail);
    });
    screens.forEach(function (v) {
      var p = v.p, m = p.me, s = crew.view(v.i), c = v.camera, x, y;
      // Look ahead, along the beam.
      var lead = (p.lights ? 95 : 40) + Math.abs(m.speed) * 0.42; if (m.speed < -5) lead = 0;
      lead = Math.min(lead, Math.min(v.w, v.h) / D.scale() * 0.3);
      if (dawn) { x = m.x * 0.35; y = m.y * 0.35; } else { x = m.x + Math.cos(m.angle) * lead; y = m.y + Math.sin(m.angle) * lead; }
      if (Math.hypot(x - c.x, y - c.y) > 700) { c.x = x; c.y = y; }
      var e = 1 - Math.exp(-dt * (dawn ? 1.2 : 3)); c.x += (x - c.x) * e; c.y += (y - c.y) * e;
      var want = p.state === 'dry' ? Math.max(0, 0.8 - p.dry * 0.3) * (Math.sin(clock * 40) > -0.5 ? 1 : 0.55) : !p.lights ? 0 : p.fuel < 8 && Math.sin(clock * 27) * Math.sin(clock * 5.3) > 0.72 ? 0.45 : 1;
      v.bright += (want - v.bright) * Math.min(1, dt * 16);
      v.shake = Math.max(0, v.shake - dt * 2.4);
      var friends = crew.players.filter(function (q) { return q !== p && !q.gone; }).map(function (q) {
        return { me: q.me, towed: q.towed, lights: q.lights, dry: q.state === 'dry', name: nm(q.i), color: COLORS[q.i], tag: COLORS[q.i], reach: w.reach(), spread: w.spread(), honked: q.honkedAt === undefined ? -1 : clock - q.honkedAt };
      });
      var cam = v.shake > 0 && !still.matches ? { x: c.x + Math.sin(clock * 71) * 5 * v.shake, y: c.y + Math.cos(clock * 57) * 5 * v.shake } : c;
      D.target(v.canvas);
      D.frame(s, { camera: cam, dawn: day, bright: v.bright * (1 - day), puffs: puffs, trail: tracks, pops: pops, time: clock, stick: state === 'playing' && v.stick, friends: friends, paint: COLORS[v.i] });
      if (v.bannerFor > 0 && (v.bannerFor -= dt) <= 0) v.banner.hidden = true;
      if (state === 'playing' && !dawn) tip(v, s); else v.tipEl.hidden = true;
      picks(v); hud(v, s);
      v.el.classList.toggle('choosing', !v.picksEl.hidden);
    });
    if (sound && state === 'playing') {
      var s = sound.p, m = s.me;
      SOUND.frame({ running: s.state !== 'dry', speed: Math.min(1, Math.abs(m.speed) / 250), gas: m.gas, weight: crew.view(sound.i).weight(), sand: m.sand, slip: m.slip, far: Math.min(1, Math.hypot(m.x, m.y) / 5000), low: s.fuel < 9 && s.state === 'driving' });
    }
  }

  // A host in another app still runs the night for everyone else. Pages in the background get no frames, so a worker keeps time.
  function ensureWorker() {
    if (worker || workerOff) return;
    try {
      worker = new Worker(URL.createObjectURL(new Blob(['setInterval(function(){postMessage(0)},50)'])));
      var was = 0;
      worker.onmessage = function () {
        var now = performance.now();
        if (!document.hidden || !crew || !on || state === 'lobby') { was = 0; return; }
        var dt = was ? Math.min(0.25, (now - was) / 1000) : 0; was = now; clock += dt;
        if (running()) advance(dt);
        send(now);
      };
    } catch (e) { workerOff = true; }
  }
  function stopWorker() { if (worker) worker.terminate(); worker = null; }

  // ---------- Pausing and the end ----------

  function notice(words) { if (crew && screens.length) all(words, '', 4); else { $('party-note').textContent = words; $('party-note').className = 'wrong'; } }
  function pause() {
    if (state !== 'playing') return;
    keys = {}; screens.forEach(function (v) { v.stick = v.mouse = null; v.letGo = false; });
    if (mode === 'split') { state = 'paused'; SOUND.quiet(); panel('Paused', crew.w.delivered + ' of ' + SIM.TRUCKS + ' trucks home, score ' + crew.w.score.toLocaleString(), { go: 'Keep driving', back: 'Leave' }); }
    else { state = 'menu'; panel('Still driving', 'This doesn’t stop the others. ' + (net.host ? 'If you leave, the game ends for everyone.' : 'If you leave, what you’re towing stays out there.'), { go: 'Keep driving', back: 'Leave' }); }
  }
  function resume() { state = 'playing'; hidePanel(); last = 0; }
  // The host brings everyone back to the lobby. Whoever dropped out for good gives up their place.
  function regroup() { countEnd('left'); crew = null; stopWorker(); views.hidden = true; bar.hidden = true; net.mates = net.mates.filter(function (m, i) { return !i || m.id; }); lobby(); }
  function over() {
    var won = crew.phase === 'won', w = crew.w, left = SIM.TRUCKS - w.delivered;
    state = 'over'; endedAt = performance.now(); countEnd(won ? 'won' : 'lost'); SOUND.quiet(); keys = {};
    screens.forEach(function (v) { v.stick = v.mouse = null; v.tipEl.hidden = true; v.banner.hidden = true; });
    var note = won ? 'All ' + SIM.TRUCKS + ' trucks made it back to camp, and the sun is up. Your crew scored ' + w.score.toLocaleString() + '.'
      : 'Everyone ran dry, with ' + left + (left === 1 ? ' truck' : ' trucks') + ' still out there. Your crew scored ' + w.score.toLocaleString() + '.';
    var boss = mode === 'split' || net.host;
    panel(won ? 'Everyone’s home' : 'Lights out', note + (boss ? '' : ' Waiting for the host.'), { go: boss && (won ? 'Next night' : net ? 'Back to the crew' : 'Play again'), again: boss && won && (net ? 'Back to the crew' : 'New game'), back: 'Leave' });
    if (net && won) { var said = $('party-note').textContent; READY.next(function (n) { $('party-note').textContent = said + ' ' + (n ? 'The next night starts in ' + n + '.' : 'Here we go.'); }, net.host && function () { if (state === 'over') deal(true); }); }
  }

  // ---------- Input ----------

  function toggleSound() { SOUND.mute(!SOUND.muted()); $('mute').setAttribute('aria-pressed', SOUND.muted()); if ($('party-mute')) $('party-mute').setAttribute('aria-pressed', SOUND.muted()); }
  window.addEventListener('keydown', function (e) {
    if (!on || e.ctrlKey || e.metaKey || e.altKey || e.target.tagName === 'INPUT') return;
    if (e.code === 'Escape') { pause(); return; } // Never leaves the game.
    if (e.code === 'KeyM' && !e.repeat) { toggleSound(); return; }
    if (e.code === 'KeyP' && !e.repeat) { if (state === 'playing') pause(); else if (state === 'paused' || state === 'menu') resume(); return; }
    if (state !== 'playing') return;
    if (/^(Arrow|Space|Enter|Slash|Period)/.test(e.code)) e.preventDefault();
    keys[e.code] = true;
    if (e.repeat) return;
    screens.forEach(function (v) {
      var hands = mode === 'split' ? HANDS[v.i] ? [HANDS[v.i]] : [] : HANDS;
      hands.forEach(function (h) {
        if (h.honk.indexOf(e.code) >= 0) honk(v.i);
        if (h.lights.indexOf(e.code) >= 0) flick(v.i);
        var n = h.picks.indexOf(e.code);
        if (mode === 'online' && /^(Digit|Numpad)[1-3]$/.test(e.code)) n = e.code.slice(-1) - 1;
        if (n >= 0) { if (v.p.picks) choose(v, n); else if (n === 0) crew.walk(v.i); }
      });
    });
  });
  window.addEventListener('keyup', function (e) { keys[e.code] = false; });
  window.addEventListener('blur', function () { keys = {}; if (mode === 'split') pause(); });
  // On one device a hidden page stops the night. Online it never does.
  document.addEventListener('visibilitychange', function () { if (!on) return; if (document.hidden) { keys = {}; SOUND.quiet(); if (mode === 'split') pause(); } else last = 0; });
  window.addEventListener('resize', function () { resize(); });

  $('together').addEventListener('click', together);
  $('online').addEventListener('click', function () { online(); });
  $('party-back').addEventListener('click', leave);
  $('party-go').addEventListener('click', function () {
    SOUND.wake();
    if (state === 'setup') deal();
    else if (state === 'paused' || state === 'menu') resume();
    else if (state === 'lobby' && net && net.host && net.mates.length > 1) READY.start(function () { deal(); });
    else if (state === 'over' && performance.now() - endedAt > 600) { if (net && crew.phase !== 'won') regroup(); else deal(crew.phase === 'won'); }
  });
  $('party-again').addEventListener('click', function () { if (state === 'over' && performance.now() - endedAt > 600) { if (net) regroup(); else deal(); } });
  $('host').addEventListener('click', function () { SOUND.wake(); hostGame(); });
  $('join').addEventListener('submit', function (e) { e.preventDefault(); SOUND.wake(); joinGame($('code').value); });
  $('copy-link').addEventListener('click', function () {
    var b = $('copy-link'), link = NET.link();
    function done(words) { b.textContent = words; setTimeout(function () { b.textContent = 'Copy link'; }, 2000); }
    if (touch.matches && navigator.share) navigator.share({ title: 'Last Light', url: link }).catch(function () {});
    else if (navigator.clipboard) navigator.clipboard.writeText(link).then(function () { done('Copied!'); }, function () { done('Didn’t work'); });
  });

  // A link with a code goes straight to joining. game.js has to have set up first.
  function fromLink() { var m = /^#join-([A-Za-z]{6})$/.exec(location.hash); if (m && NET && !framed()) { open(); mode = 'online'; joinGame(m[1]); return true; } var was = !m && NET && !framed() && NET.kept(); if (was) { open(); hostGame(was); return true; } return false; }
  window.addEventListener('load', fromLink);
  window.addEventListener('hashchange', function () { if (/^#join-/.test(location.hash) && (!net || net.code !== location.hash.slice(6).toUpperCase())) fromLink(); });
  requestAnimationFrame(tick);

  window.LIGHT_GAME_PARTY = { crew: function () { return crew; }, state: function () { return state; }, mode: function () { return mode; }, quality: function () { return quality; } }; // For testing.

  return {
    offered: function () {
      var yes = !framed();
      $('together').hidden = !canSplit(); $('online').hidden = !NET;
      return yes;
    },
    choices: function () { return box.hidden ? null : [].filter.call(box.querySelectorAll('button, input'), function (b) { return b.getClientRects().length && !b.disabled; }); },
    first: function () { return $('party-go').hidden ? $('party-back') : $('party-go'); },
    // During a night, controllers are read here, one for each player.
    press: function (i) {
      if (i === 8) { toggleSound(); return true; }
      // Start is handled only here, so one press can't pause and carry straight on.
      if (i === 9 && state === 'playing') { pause(); return true; }
      if (i === 9 && (state === 'paused' || state === 'menu')) { resume(); return true; }
      if (state === 'playing') return true; if (i === 1) { if (state === 'paused' || state === 'menu') resume(); return true; }
      return false;
    },
    lost: function () { if (mode === 'split') pause(); },
    pause: pause,
    // How much music, for music.js.
    music: function () { return state === 'playing' ? 1 : state === 'over' || state === 'menu' ? 0.5 : 0; }
  };
})();
