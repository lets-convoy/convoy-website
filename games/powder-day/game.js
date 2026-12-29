// Powder Day: the screens, the controls and the order of play. The rules are in sim.js and the pictures in draw.js.
(function () {
  'use strict';
  var SIM = window.POWDER_SIM, BOTS = window.POWDER_BOTS, D = window.POWDER_DRAW, SOUND = window.POWDER_SOUND, SHARE = window.POWDER_SHARE, PAD = window.CONVOY_PAD;
  var $ = function (id) { return document.getElementById(id); };
  // The game works without the high scores.
  var SCORES = window.CONVOY_SCORES || ['start', 'finish', 'drop'].reduce(function (o, n) { o[n] = function () {}; return o; }, {});
  var root = $('game'), view = $('view'), ctx = view.getContext('2d'), panel = $('panel');
  var touch = window.matchMedia('(hover: none) and (pointer: coarse)'), still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var BUILD_TIME = 90, MAX = 5, STYLES = ['mix', 'race', 'trick', 'mix', 'race'];

  var state = 'menu', paused = '', match = null, W = 0, H = 0, v = { w: 0, h: 0, k: 10, camX: 0, camY: 40, top: 0 };
  var last = 0, owed = 0, clock = 0, shownAt = 0, puffs = [], pops = [], tracks = [], bannerFor = 0, shake = 0;
  var keys = {}, stick = { x: 0, y: 0, id: null }, pressed = { jump: false, grab: false };
  var build = null, heat = null, onNext = null;
  var NET = window.CONVOY_NET({ game: 'powder-day', name: 'Powder Day', version: 3, most: 4 }), net = null; // Set while playing on separate devices.

  // Also kept here, for browsers that block saving.
  var kept = {};
  function read(key, or) { if (key in kept) return kept[key]; try { var t = localStorage.getItem('powder-day-' + key); return t === null ? or : JSON.parse(t); } catch (e) { return or; } }
  function save(key, value) { kept[key] = value; try { localStorage.setItem('powder-day-' + key, JSON.stringify(value)); } catch (e) {} }

  // Anonymous counts, to learn where people stop. See the README.
  function stats(what, a, b) { var c = window.CONVOY_STATS; if (c && c[what]) c[what](a, b); }

  // Seats: who's playing. role is 'you' (a person), 'computer' or 'off'.
  var seats = read('setup', null);
  if (!Array.isArray(seats) || seats.length !== MAX || seats.some(function (s) { return !s || !D.LOOKS[s.look]; })) seats = [0, 1, 2, 3, 4].map(function (i) { return { look: i, role: i === 0 ? 'you' : i < 3 ? 'computer' : 'off' }; });

  // ---------- Fitting ----------

  function resize() {
    W = root.clientWidth; H = root.clientHeight;
    var r = D.dpr();
    view.width = W * r; view.height = H * r;
    v.w = W; v.h = H;
  }
  function skyHeight() { return Math.max(46, Math.min(120, H * 0.13)); }
  // A skier rides higher up the screen the faster they go, so there's time to see what's coming.
  function skiView() { v.k = Math.min(34, W / 20, H / 33); v.top = H * 0.4; }
  function buildView() {
    var foot = $('builder').hidden ? 0 : $('builder').offsetHeight, room = H - foot;
    v.k = Math.max(6, Math.min(24, (W - 30) / 33, room / 26)); v.top = room / 2; v.h = H;
    build.half = room / 2 / (v.k * D.SQUASH);
  }

  // ---------- Panels ----------

  function show(title, note, main, then, extras) {
    $('title').textContent = title; $('note').textContent = note || ''; $('next').textContent = main;
    $('body').innerHTML = ''; $('keys').textContent = '';
    $('share-text').hidden = !(extras && extras.share); $('quit').hidden = !(extras && extras.quit);
    $('quit').textContent = extras && extras.back ? 'Back' : net ? 'Leave' : 'New game';
    $('next').disabled = false;
    $('volume').hidden = !paused; $('next').hidden = !!(extras && extras.waits); $('online').hidden = !(extras && extras.online);
    onNext = then; shownAt = performance.now();
    panel.classList.toggle('over', !!(extras && extras.share));
    panel.classList.remove('scores');
    panel.hidden = false; panel.scrollTop = 0; $('banner').hidden = true; $('combo').hidden = true;
    ($('next').hidden ? $('quit') : $('next')).focus({ preventScroll: true });
  }
  function hidePanel() { panel.hidden = true; view.focus({ preventScroll: true }); }
  function next() {
    SOUND.wake();
    // A frantic last press shouldn't skip the screen it lands on.
    if (performance.now() - shownAt < 450 && state !== 'menu' && !paused) return;
    if (onNext) onNext();
  }
  function row(look, title, small, right) {
    var el = document.createElement('div'); el.className = 'row';
    var c = document.createElement('canvas'); c.width = c.height = 96; D.portrait(c, look);
    var words = document.createElement('div'), b = document.createElement('b'), s = document.createElement('small');
    b.textContent = title; s.textContent = small || ''; words.appendChild(b); words.appendChild(s);
    el.appendChild(c); el.appendChild(words);
    if (right) el.appendChild(right);
    $('body').appendChild(el);
    return el;
  }
  function points(n) { var e = document.createElement('span'); e.className = 'points'; e.textContent = n.toLocaleString(); return e; }
  function name(i) { return D.LOOKS[match.players[i].look].name; }
  function humans() { return match.players.filter(function (p) { return !p.cpu; }).length; }
  // What to call a player: "You" when there's only one person.
  function who(i) { return (match.online ? i === match.me : !match.players[i].cpu && humans() === 1) ? 'You' : name(i); }

  function menu() {
    if (match && state !== 'over') stats('end', 'left');
    SCORES.drop();
    leave();
    state = 'menu'; paused = ''; match = null; build = null; heat = null; SOUND.skis(0);
    $('hud').hidden = $('builder').hidden = $('touch').hidden = true;
    demo();
    show('Powder Day', 'Build a ski run to trip up your friends, then race down everyone’s.', 'Start', start, { online: true });
    var rows = function (focus) {
      $('body').innerHTML = '';
      seats.forEach(function (seat, i) {
        var role = document.createElement('button'); role.type = 'button'; role.className = 'role quiet';
        role.textContent = seat.role === 'you' ? 'Person' : seat.role === 'computer' ? 'Computer' : 'Add';
        role.disabled = i === 0;
        role.setAttribute('aria-label', 'Seat ' + (i + 1) + ': ' + role.textContent);
        role.onclick = function () { seat.role = seat.role === 'off' ? 'computer' : seat.role === 'computer' ? 'you' : 'off'; save('setup', seats); rows(['role', i]); };
        var el = row(seat.look, seat.role === 'off' ? 'Empty seat' : D.LOOKS[seat.look].name, i === 0 ? 'Tap the face to change' : '', role);
        var face = document.createElement('button'); face.type = 'button'; face.className = 'face';
        face.setAttribute('aria-label', 'Change skier for seat ' + (i + 1));
        face.appendChild(el.firstChild); el.insertBefore(face, el.firstChild);
        // Choosing a skier swaps with whoever had it, so no two ever match.
        face.onclick = function () {
          var to = (seat.look + 1) % D.LOOKS.length;
          seats.forEach(function (o) { if (o !== seat && o.look === to) o.look = seat.look; });
          seat.look = to; save('setup', seats); rows(['face', i]);
        };
        el.style.opacity = seat.role === 'off' ? 0.6 : 1;
      });
      if (focus) { var b = $('body').querySelectorAll('.' + focus[0])[focus[1]]; if (b) b.focus({ preventScroll: true }); }
    };
    rows();
    var best = read('best-run', 0);
    $('keys').textContent = (best ? 'Best run ' + best.toLocaleString() + '. ' : '') + (touch.matches ? 'Left thumb steers. Right thumb jumps and grabs.' : 'A D steer, S tuck, W brake, Space jump, Shift grab, P pause, M mute.');
  }

  // Something to look at behind the menu.
  var backdrop = null;
  function demo() {
    var pieces = BOTS.fill([], BOTS.hand(), BOTS.seeded(12));
    backdrop = { pieces: pieces };
    skiView(); v.camX = 0; v.camY = 60;
  }

  function start() {
    var players = seats.filter(function (s) { return s.role !== 'off'; }).map(function (s, i) { return { look: s.look, cpu: s.role === 'computer', points: 0, tricks: 0, crashes: 0 }; });
    if (players.length < 2) { $('note').textContent = 'Add at least one more skier.'; return; }
    // Everyone skis every run, so people taking turns on one device get fewer rounds.
    var people = players.filter(function (p) { return !p.cpu; }).length;
    match = { players: players, round: 1, rounds: rounds(people, players.length), seed: Math.floor(Math.random() * 1e9) };
    if (touch.matches && root.requestFullscreen && !document.fullscreenElement) try { root.requestFullscreen().catch(function () {}); } catch (e) {}
    stats('start', { level: 1, players: people });
    match.best = 0;
    var mine = match;
    SCORES.start({ board: 'powder-day', read: function () { return mine.best; } });
    round();
  }
  function rounds(people, all) { return people > 3 ? 1 : people > 2 || all > 3 ? 2 : 3; }
  function round() { match.courses = []; match.course = 0; match.sheet = []; match.whole = match.whole || []; builder(0); }

  // ---------- Building ----------

  function builder(i) {
    if (i >= match.players.length) { ski(0); return; }
    var p = match.players[i], random = BOTS.seeded(match.seed + match.round * 101 + i);
    if (p.cpu) { finishCourse(i, BOTS.fill([], BOTS.hand(), random)); return; }
    state = 'handover'; heat = null; $('hud').hidden = $('touch').hidden = $('builder').hidden = true;
    show('Round ' + match.round + ' of ' + match.rounds, (humans() > 1 ? name(i) + ', build' : 'Build') + ' your ski run. Everyone has to get down it, you too.', 'Build', function () { openBuilder(i, random, BUILD_TIME); });
  }
  function openBuilder(i, random, time) {
    state = 'build'; hidePanel();
    build = { i: i, pieces: [], left: {}, tool: 'kicker', time: time, random: random, camY: SIM.CLEAR_TOP + 14, ghost: null, drag: null, half: 20 };
    SIM.ORDER.forEach(function (k) { build.left[k] = SIM.PIECES[k].hand; });
    $('builder').hidden = false; $('hud').hidden = false;
    $('label-a').textContent = 'Time left'; $('label-b').textContent = 'To place'; $('label-c').textContent = 'Builder'; $('stat-c').textContent = name(i);
    tray(); buildView(); tip();
  }
  function tray() {
    var box = $('tray'); box.innerHTML = '';
    SIM.ORDER.forEach(function (k, n) {
      var b = document.createElement('button'); b.type = 'button';
      var c = document.createElement('canvas'); c.width = 80; c.height = 64;
      icon(c, k);
      var t = document.createElement('span'), count = document.createElement('b');
      t.textContent = SIM.PIECES[k].name; count.textContent = build.left[k];
      b.appendChild(c); b.appendChild(t); b.appendChild(count);
      b.setAttribute('aria-label', SIM.PIECES[k].name + ', ' + build.left[k] + ' left');
      b.setAttribute('aria-pressed', build.tool === k);
      b.className = build.left[k] ? '' : 'none';
      b.onmousedown = function (e) { e.preventDefault(); };
      b.onclick = function () { build.tool = k; build.ghost = null; tray(); tip(); };
      box.appendChild(b);
    });
    var left = SIM.ORDER.reduce(function (s, k) { return s + build.left[k]; }, 0);
    $('stat-b').textContent = left;
    $('auto').disabled = !left;
  }
  function icon(canvas, kind) {
    // Fitted to everything the picture reaches, so nothing is cut off.
    var c = canvas.getContext('2d'), P = SIM.PIECES[kind], r = D.dpr();
    var box = D.BOX[kind] || [P.w / 2, P.h * D.SQUASH / 2, P.h * D.SQUASH / 2];
    var mini = { w: canvas.width / r, h: canvas.height / r, camX: 0, camY: 0 };
    mini.k = Math.min(mini.w / (box[0] * 2), mini.h / (box[1] + box[2]));
    mini.top = (mini.h - (box[1] + box[2]) * mini.k) / 2 + box[1] * mini.k;
    D.use(c); c.setTransform(D.dpr(), 0, 0, D.dpr(), 0, 0);
    var course = { pieces: [{ kind: kind, x: 0, y: 0 }] };
    if (kind === 'ice' || kind === 'moguls') { D.ground(mini, course); }
    else D.put(mini, kind, 0, 0);
    D.use(ctx);
  }
  function tip(words, bad) {
    $('tip').textContent = words || SIM.PIECES[build.tool].tip + ' ' + (touch.matches ? 'Tap to place, drag to scroll.' : 'Click to place, scroll to move.');
    $('tip').style.color = bad ? '#A3352A' : '';
    build.tipFor = words ? 2.5 : 0;
  }
  function pieceAt(x, y) {
    for (var i = build.pieces.length - 1; i >= 0; i--) {
      var p = build.pieces[i], P = SIM.PIECES[p.kind];
      if (Math.abs(p.x - x) <= Math.max(1, P.w / 2) && Math.abs(p.y - y) <= Math.max(2, P.h / 2)) return i;
    }
    return -1;
  }
  function placeAt(x, y) {
    var i = pieceAt(x, y);
    if (i >= 0) { // Picks it back up.
      var p = build.pieces.splice(i, 1)[0]; build.left[p.kind]++; build.tool = p.kind; SOUND.place(); tray(); tip('Picked up the ' + SIM.PIECES[p.kind].name.toLowerCase() + '.'); return;
    }
    var k = build.tool;
    if (!build.left[k]) { tip('None of those left.', true); SOUND.no(); return; }
    var piece = { kind: k, x: Math.round(x), y: Math.round(y) }, no = SIM.refuse(build.pieces, piece);
    if (no) { tip(no, true); SOUND.no(); return; }
    build.pieces.push(piece); build.left[k]--; SOUND.place();
    if (!build.left[k]) build.tool = SIM.ORDER.filter(function (o) { return build.left[o]; })[0] || k;
    tray(); tip();
  }
  function scrollTo(y) { build.camY = Math.max(build.half - 8, Math.min(SIM.LENGTH + 10 - build.half, y)); }
  function autoPlace() {
    if (state !== 'build') return;
    var kinds = BOTS.hand().filter(function (k, n, all) { return all.slice(0, n + 1).filter(function (o) { return o === k; }).length <= build.left[k]; });
    var before = build.pieces.length;
    build.pieces = BOTS.fill(build.pieces, kinds, build.random);
    build.pieces.slice(before).forEach(function (p) { build.left[p.kind]--; });
    SOUND.place(); tray(); tip('Placed. Tap anything to move it.');
  }
  function doneBuilding() {
    if (state !== 'build') return;
    autoPlace();
    var b = build; build = null; $('builder').hidden = true;
    if (match.online) sendCourse(b.pieces); else finishCourse(b.i, b.pieces);
  }
  function finishCourse(i, pieces) {
    var course = { pieces: pieces };
    match.courses[i] = { course: course, owner: i, par: BOTS.par(course), results: [], tracks: {} };
    builder(i + 1);
  }

  // ---------- Skiing ----------

  // Everyone skis every run. One person at a time, with all the computer's skiers in the first turn.
  // Earlier turns come back as ghosts.
  function ski(c) {
    match.course = c;
    var all = match.players.map(function (p, i) { return i; });
    var people = all.filter(function (i) { return !match.players[i].cpu; }), cpus = all.filter(function (i) { return match.players[i].cpu; });
    match.courses[c].queue = people.map(function (i, n) { return n ? [i] : [i].concat(cpus); });
    turn();
  }
  function skier(i) { return new BOTS.Skier(STYLES[i], 'normal', match.seed + match.round * 17 + i * 5 + match.course); }
  // How each fall in SIM.FALLS reads when it happens to someone else.
  var FELL = ['hugged a tree', 'met a rock', 'clipped a rail', 'hit a rail straight on', 'landed sideways', 'landed on their head', 'never let go of their skis'];
  // Who fell for what on a mountain, for whoever built it.
  function fallen(results, owner) {
    var said = [], more = 0;
    results.forEach(function (r) {
      if (r.id === owner || !r.crashes) return;
      var times = [], bits = [];
      (r.hits || []).forEach(function (h) { if (FELL[h]) times[h] = (times[h] || 0) + 1; });
      times.forEach(function (n, h) {
        if (said.length + bits.length >= 4) more += n;
        else bits.push(FELL[h] + (n > 2 ? ' ' + n + ' times' : n > 1 ? ' twice' : ''));
      });
      if (bits.length) said.push(who(r.id) + ' ' + bits.join(' and ') + '.');
    });
    if (more) said.push('And ' + more + ' more.');
    return said.join(' ');
  }
  function mountain(owner) { return who(owner) === 'You' ? 'Your mountain' : name(owner) + '’s mountain'; }
  function startHeat(course, ids) {
    heat = { run: new SIM.Run(course, ids), me: ids[0], bots: {}, others: {}, count: 2.4, ended: 0, trace: {}, tick: 0 };
    ids.forEach(function (i) { heat.trace[i] = []; if (match.players[i].cpu && !match.online) heat.bots[i] = skier(i); });
    $('hud').hidden = $('touch').hidden = true; puffs = []; pops = []; tracks = [];
    skiView(); v.camX = 0; v.camY = 4; follow(1);
  }
  function dropIn() {
    state = 'ski'; hidePanel(); owed = 0; keys = {}; releaseTouch();
    $('hud').hidden = false; $('label-a').textContent = 'Time'; $('label-b').textContent = 'Tricks'; $('label-c').textContent = 'Speed +';
    $('touch').hidden = !touch.matches;
  }
  function turn() {
    var course = match.courses[match.course], ids = course.queue.shift(), owner = course.owner;
    startHeat(course.course, ids); state = 'ready';
    show(mountain(owner), humans() > 1 ? name(ids[0]) + ', you’re up.' : 'You’re up.', 'Drop in', dropIn);
    $('keys').textContent = touch.matches ? 'Pull the stick down to tuck. In the air it spins and flips.' : 'A D steer, S tuck, Space jump. In the air: A D spin, W S flip, Shift grab.';
  }

  // ---------- Online ----------
  // Each device skis its own skier. The host alone holds the game: the courses, the computer's skiers,
  // the clocks and the points. It sends the whole state every second, so a lost message mends itself.

  var JOINED_KEY = 'convoy-joined';
  var READY = window.CONVOY_READY({
    net: NET, box: $('lobby-ready'), go: $('next'), seat: function (id) { return net ? seatOf(id) : -1; }, name: function (i) { return D.LOOKS[net.seats[i].look].name; },
    can: function () { return !!net && net.seats.filter(function (s) { return s.role !== 'off'; }).length > 1; }, changed: function () { if (net && net.last && state === 'lobby') lobby(net.last); }
  });
  var BUILD_LIMIT = BUILD_TIME + 8, SKI_LIMIT = 3 + SIM.LIMIT + 8, LOOK_TIME = 45, COUNT = 2.4, QUICKEST = 14;
  var ADDRESS = 'Players can see each other’s internet address.';
  var WHY = {
    service: 'Couldn’t reach the service that connects players. Check your connection and try again.',
    nobody: 'No game has that code. Check it with whoever is hosting.',
    unreachable: 'Couldn’t connect to that game. Some mobile, work and school networks block direct connections, so try another network.',
    ended: 'The host ended the game.', full: 'That game is full.', busy: 'That game has already started. Try again when it’s over.',
    version: 'You have different versions of the game. Both of you: reload the page.', gone: 'The connection to the host was lost, so the game is over. If they’re still playing, join again to get your skier back.'
  };
  function stored(key) { try { return sessionStorage.getItem(key); } catch (e) { return null; } }
  function store(key, v) { try { if (v === null) sessionStorage.removeItem(key); else sessionStorage.setItem(key, v); } catch (e) {} }
  function address(hash) { try { history.replaceState(null, '', location.pathname + location.search + hash); } catch (e) {} }
  // Whatever arrives is checked: anything that isn't a number in range counts as the least.
  function num(x, a, b) { x = +x; return x >= a && x <= b ? x : a; }
  function whole(x, a, b) { return Math.round(num(x, a, b)); }
  function falls(list) { return (Array.isArray(list) ? list.slice(0, 60) : []).map(function (h) { return whole(h, 0, SIM.FALLS.length - 1); }); }
  // Trick names are shown on screen, so only plain words get through.
  function tricked(list) {
    return (Array.isArray(list) ? list.slice(0, 40) : []).filter(function (t) { return Array.isArray(t) && typeof t[0] === 'string' && /^[A-Za-z0-9 ]{1,40}$/.test(t[0]); }).map(function (t) { return [t[0], whole(t[1], 1, 999), whole(t[2], 0, 1e5)]; });
  }
  // One skier's line on a score screen, as it arrives from the host.
  function cleanRow(r) {
    r = r || {};
    var out = { id: whole(r.id, 0, match.players.length - 1), time: num(r.time, 0, 1e4), hits: falls(r.hits), did: tricked(r.did) };
    ['pace', 'speed', 'style', 'place', 'lost', 'trap', 'total', 'dropped'].forEach(function (k) { out[k] = whole(r[k], 0, 1e7); });
    out.crashes = whole(r.crashes, 0, 999);
    return out;
  }
  function person(role) { return role === 'host' || role === 'friend'; }
  function fullScreen() { if (touch.matches && root.requestFullscreen && !document.fullscreenElement) try { root.requestFullscreen().catch(function () {}); } catch (e) {} }
  function button(words, name, press) { var b = document.createElement('button'); b.type = 'button'; b.className = name; b.textContent = words; b.onclick = press; return b; }

  function leave() {
    if (!net) return;
    clearInterval(net.timer); net = null; NET.close(); READY.shut(); address('');
  }
  function begin(host) {
    menu(); state = 'lobby';
    net = { host: host, me: 0, n: -1, code: '', seats: [], game: null, pending: null, sig: '', at: performance.now(), since: 0, count: 0 };
    // A timer, not the frame loop, so a host in another app keeps the game going.
    net.timer = setInterval(netTick, 100);
  }
  function waiting(title, note) { state = 'waiting'; paused = ''; $('hud').hidden = $('touch').hidden = $('builder').hidden = true; show(title, note, '', null, { waits: true, quit: true }); }

  function playOnline(note, code) {
    menu(); state = 'online';
    show(!note ? 'Play online' : note === WHY.ended ? 'Game over' : code ? 'Couldn’t join' : 'Something went wrong', note || 'Everyone skis on their own device. ' + ADDRESS, 'Host a game', function () { fullScreen(); hostGame(); }, { quit: true, back: true });
    var form = document.createElement('form'); form.id = 'join';
    var label = document.createElement('label'); label.htmlFor = 'code'; label.textContent = 'Got a code?';
    var input = document.createElement('input'); input.id = 'code'; input.maxLength = 8; input.autocomplete = 'off'; input.spellcheck = false; input.setAttribute('autocapitalize', 'characters'); input.value = code || '';
    var go = button('Join', 'quiet', null); go.type = 'submit';
    form.appendChild(label); form.appendChild(input); form.appendChild(go);
    form.onsubmit = function (e) {
      e.preventDefault();
      var c = NET.clean(input.value);
      if (c.length < 6) { $('note').textContent = 'The code is six letters.'; input.focus(); return; }
      SOUND.wake(); fullScreen(); joinGame(c);
    };
    $('body').appendChild(form);
    if (note) $('keys').textContent = ADDRESS;
  }
  // An invite link. Ask first, unless this tab has already said yes and was reloaded.
  function invited(code) {
    code = NET.clean(code);
    if (stored(JOINED_KEY) === code) { joinGame(code); return; }
    menu(); state = 'online'; address('#join-' + code);
    show('Join a game', 'Code ' + code + '. ' + ADDRESS, 'Join', function () { fullScreen(); joinGame(code); }, { quit: true, back: true });
  }

  function hostGame(was) {
    begin(true);
    var mine = net;
    // The same skiers as on one device, with this device's person in the first seat.
    net.seats = seats.map(function (s, i) { return { look: s.look, role: i === 0 ? 'host' : s.role === 'off' ? 'off' : 'computer', id: '', key: '' }; });
    waiting('One moment', 'Setting up your game.');
    NET.host({
      ready: function (code) { if (net !== mine) return; net.code = code; net.sig = ''; push(); },
      lost: function (why) { playOnline(WHY[why] || WHY.service); }, stale: function () { freshen(); },
      // Once a game is on, only someone who dropped out of it can come in.
      allow: function (key) { return !net.game || net.seats.some(function (s, i) { return s.key === key && !person(s.role) && playerAt(i) >= 0; }); },
      joined: joined, left: left, message: fromGuest,
      aside: function (id, away) { var i = net.game ? playerOf(id) : -1; if (i >= 0 && away) banner(name(i) + ' has stepped away', 2.5); }
    }, was);
  }
  function joinGame(code) {
    code = NET.clean(code);
    begin(false);
    var mine = net;
    net.me = -1; net.code = code; address('#join-' + code); store(JOINED_KEY, code);
    waiting('Joining ' + code, 'Looking for the game.');
    NET.join(code, {
      // Losing the host usually means their page is reloading, or on its way to another game, so wait for them.
      lost: function (why) { if (net !== mine) return; if (why === 'gone') joinGame(code); else { store(JOINED_KEY, null); playOnline(WHY[why] || WHY.unreachable, code); } },
      stale: function () { waiting('Different versions', 'You and the host have different versions of the game. Both should update in a moment. If not, ask them to reload and send a new link.'); freshen(); },
      missing: function () { waiting('Waiting for the host', 'They may have switched apps to send the link. You’ll join as soon as they’re back, so keep this open. The code is ' + code + '.'); },
      idle: function () { return !match; },
      message: function (id, m) { if (net !== mine) return; if (m.t === 'state') apply(m); else if (m.t === 'ps' && m.n === net.n) positions(m.l); },
      aside: function (id, away) { if (away) banner('The host has stepped away', 2.5); },
      broke: function (type) { banner('Something went wrong on this device (' + type + ')', 3, true); }
    });
  }
  // Looks for a newer version than the one that's loaded, and switches to it.
  function freshen() {
    var v = +(/v=(\d+)/.exec((document.querySelector('script[src^="game.js"]') || {}).src) || [])[1] || 0;
    if (!v || !/^https?:$/.test(location.protocol)) return;
    fetch(location.pathname + '?look=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (page) {
      var latest = +(/game\.js\?v=(\d+)/.exec(page) || [])[1] || 0;
      if (latest > v && location.search !== '?v=' + latest) location.replace(location.pathname + '?v=' + latest + location.hash);
    }).catch(function () {});
  }

  // --- The host's side ---

  function playerAt(seat) { var g = net.game; for (var i = 0; g && i < g.players.length; i++) if (g.players[i].seat === seat) return i; return -1; }
  function seatOf(id) { for (var i = 1; i < net.seats.length; i++) if (net.seats[i].id === id) return i; return -1; }
  function playerOf(id) { var s = seatOf(id); return s < 0 ? -1 : playerAt(s); }

  function joined(id, key) {
    var s = net.seats, i = -1, k;
    for (k = 1; k < s.length; k++) if (s[k].key === key && !person(s[k].role)) i = k;
    if (i < 0 && !net.game) ['computer', 'off'].forEach(function (role) { for (k = 1; k < s.length; k++) if (i < 0 && s[k].role === role) i = k; });
    if (i < 0) return;
    s[i].role = 'friend'; s[i].id = id; s[i].key = key; SOUND.place();
    var g = net.game, p = playerAt(i);
    // Back in the middle of a run, they watch this one and ski the next.
    if (g && p >= 0) { g.players[p].cpu = false; g.players[p].id = id; if (g.ph === 'ski') g.players[p].sits = true; }
    push();
  }
  // Someone left, so a computer takes their skier from here on.
  function left(id) {
    var i = seatOf(id);
    if (i < 0) return;
    net.seats[i].role = 'computer'; net.seats[i].id = '';
    var g = net.game, p = playerAt(i);
    if (g && p >= 0) {
      g.players[p].cpu = true; g.players[p].sits = false;
      if (g.ph === 'build' && !g.courses[p]) { hostCourse(p, []); return; }
      if (g.ph === 'ski' && !g.fins[p]) computers([p]);
    }
    push();
  }
  // Choosing a skier somebody else has takes the next one along. A computer swaps.
  function setLook(seat, to) {
    var s = net.seats;
    for (var k = 0; k < D.LOOKS.length; k++) {
      var look = (to + k) % D.LOOKS.length, holder = s.filter(function (o) { return o.look === look; })[0];
      if (holder === s[seat]) continue;
      if (holder && person(holder.role)) continue;
      if (holder) holder.look = s[seat].look;
      s[seat].look = look;
      break;
    }
    push();
  }
  function fromGuest(id, m) {
    var seat = seatOf(id);
    if (seat < 0) return;
    var g = net.game;
    if (!g) { if (m.t === 'look') setLook(seat, whole(m.to, 0, D.LOOKS.length - 1)); return; }
    var i = playerAt(seat);
    if (i < 0 || m.n !== g.n) return;
    if (m.t === 'course') hostCourse(i, m.pieces);
    else if (m.t === 'fin' && m.r) hostFinish(i, m.r);
    else if (m.t === 'p' && g.ph === 'ski' && Array.isArray(m.s) && m.s.length === 7) g.pos[i] = m.s.map(function (x) { return num(x, -1000, 1000); });
  }

  function hostStart() {
    var list = net.seats.map(function (s, i) { return { seat: i, look: s.look, cpu: s.role === 'computer', id: s.id, points: 0, tricks: 0, crashes: 0, sits: false, off: s.role === 'off' }; }).filter(function (p) { return !p.off; });
    if (list.length < 2) { $('note').textContent = 'Add at least one more skier.'; return; }
    var people = list.filter(function (p) { return !p.cpu; }).length;
    net.game = { id: Math.floor(Math.random() * 1e9), players: list, round: 1, rounds: rounds(people, list.length), seed: Math.floor(Math.random() * 1e9), ph: '', n: 0, t: 0, whole: [] };
    hostBuild();
  }
  function phase(ph) { var g = net.game; g.ph = ph; g.n = ++net.count; g.t = 0; }
  function builderRandom(seed, round, i) { return BOTS.seeded(seed + round * 101 + i); }
  function hostBuild() {
    var g = net.game;
    phase('build'); g.courses = []; g.sheet = [];
    g.players.forEach(function (p, i) { if (p.cpu) g.courses[i] = { pieces: checked([], builderRandom(g.seed, g.round, i)) }; });
    push();
  }
  // Only what the rules allow gets onto the mountain. Whatever is missing is placed for them.
  function checked(list, random) {
    var out = [], left = {};
    SIM.ORDER.forEach(function (k) { left[k] = SIM.PIECES[k].hand; });
    (Array.isArray(list) ? list.slice(0, 60) : []).forEach(function (p) {
      if (!p || SIM.ORDER.indexOf(p.kind) < 0 || !left[p.kind] || !Number.isInteger(p.x) || !Number.isInteger(p.y)) return;
      var piece = { kind: p.kind, x: p.x, y: p.y };
      if (!SIM.refuse(out, piece)) { out.push(piece); left[p.kind]--; }
    });
    return BOTS.fill(out, BOTS.hand().filter(function (k) { return left[k]-- > 0; }), random);
  }
  function hostCourse(i, pieces) {
    var g = net.game;
    if (!g || g.ph !== 'build' || g.courses[i]) return;
    g.courses[i] = { pieces: checked(pieces, builderRandom(g.seed, g.round, i)) };
    for (var k = 0; k < g.players.length; k++) if (!g.courses[k]) { push(); return; }
    g.courses.forEach(function (c) { c.par = BOTS.par(c); });
    hostSki(0);
  }
  function hostSki(c) {
    var g = net.game;
    phase('ski'); g.c = c; g.fins = {}; g.pos = {}; g.traces = {}; g.botsDone = 0;
    var cpus = [];
    g.players.forEach(function (p, i) { p.sits = false; if (p.cpu) cpus.push(i); });
    computers(cpus);
    push();
  }
  // Computer skiers are run here all at once, then played back as the others ski.
  function computers(ids) {
    var g = net.game;
    if (!ids.length) return;
    var run = new SIM.Run(g.courses[g.c], ids), bots = {}, inputs = {}, tick = 0;
    ids.forEach(function (i) { bots[i] = new BOTS.Skier(STYLES[i], 'normal', g.seed + g.round * 17 + i * 5 + g.c); g.traces[i] = []; });
    while (!run.over) {
      run.skiers.forEach(function (s) { inputs[s.id] = s.done ? { x: 0, y: 0 } : bots[s.id].step(run, s, SIM.STEP); });
      run.step(inputs); run.events.length = 0;
      if (++tick % 4 === 0) run.skiers.forEach(function (s) { g.traces[s.id].push(snapshot(s)); });
    }
    run.skiers.forEach(function (s) { g.fins[s.id] = { y: s.y, time: s.time, fast: s.fast, style: s.style, crashes: s.crashes, hits: s.hits, did: SIM.did(s.log), dropped: s.dropped, tricks: tricksOf(s) }; g.botsDone = Math.max(g.botsDone, COUNT + s.time + 1.5); });
  }
  function snapshot(s) { return [s.x, s.y, s.z, s.a + s.spin, s.flip, s.down > 0 ? s.down : 0, s.done ? 1 : 0].map(function (v) { return Math.round(v * 100) / 100; }); }
  // A person's run, as their device reports it. Nothing that couldn't have happened counts.
  function hostFinish(i, r) {
    var g = net.game;
    if (!g || g.ph !== 'ski' || g.fins[i] || g.players[i].cpu || g.players[i].sits) return;
    var time = num(r.time, 0, SIM.LIMIT), y = num(r.y, 0, SIM.LENGTH);
    if (y >= SIM.LENGTH && !(time >= QUICKEST && time <= g.t + 1)) y = 0;
    g.fins[i] = { y: y, time: time, fast: num(r.fast, 0, time * SIM.SCORE.fast + 1), style: whole(r.style, 0, 8000), crashes: whole(r.crashes, 0, 60), hits: falls(r.hits), did: tricked(r.did), dropped: whole(r.dropped, 0, 1e5), tricks: whole(r.tricks, 0, 40) };
    push();
  }
  function hostResults() {
    var g = net.game, list = g.players.map(function (p, i) {
      var f = g.fins[i] || { y: g.pos[i] ? g.pos[i][1] : 0, time: SIM.LIMIT, fast: 0, style: 0, crashes: 0, tricks: 0 };
      p.crashes += f.crashes; p.tricks += f.tricks; p.sits = false;
      return SIM.result({ id: i, y: f.y, time: f.time, fast: f.fast, style: f.style, crashes: f.crashes, hits: f.hits, did: f.did, dropped: f.dropped }, g.courses[g.c].par);
    });
    g.got = score(g.players, g.c, list);
    addUp(g.sheet, g.c, g.got); addUp(g.whole, g.c, g.got);
    phase('course'); push();
  }
  function hostNext() {
    var g = net.game;
    if (!g) return;
    if (g.ph === 'course') {
      if (g.c + 1 < g.players.length) { hostSki(g.c + 1); return; }
      phase(g.round >= g.rounds ? 'over' : 'round'); push();
    } else if (g.ph === 'round') { g.round++; hostBuild(); }
  }
  function hostAgain() { net.game = null; net.sig = ''; push(); }

  // Everything a guest needs to draw their screen. `you` is their seat in the lobby, or their player in a game.
  function stateFor(you) {
    var g = net.game;
    if (!g) return { t: 'state', n: 0, ph: 'lobby', you: you, seats: net.seats.map(function (s) { return { look: s.look, role: s.role }; }) };
    var m = { t: 'state', n: g.n, ph: g.ph, you: you, key: g.id, round: g.round, rounds: g.rounds, seed: g.seed, c: g.c,
      players: g.players.map(function (p) { return { look: p.look, cpu: p.cpu, points: p.points, tricks: p.tricks, crashes: p.crashes, sits: p.sits }; }) };
    var limit = g.ph === 'build' ? BUILD_LIMIT : g.ph === 'ski' ? SKI_LIMIT : LOOK_TIME;
    m.left = Math.max(0, Math.ceil(limit - g.t));
    if (g.ph === 'build') m.built = g.players.map(function (p, i) { return !!g.courses[i]; });
    if (g.ph === 'ski') { m.course = g.courses[g.c]; m.done = g.players.map(function (p, i) { return p.cpu || p.sits ? g.t >= g.botsDone : !!g.fins[i]; }); }
    if (g.ph === 'course') m.got = g.got;
    if (g.ph === 'round') m.sheet = g.sheet;
    if (g.ph === 'over') m.sheet = g.whole;
    return m;
  }
  function push() {
    if (!net || !net.host || !net.code) return;
    var g = net.game;
    net.seats.forEach(function (s, i) { if (s.role === 'friend') NET.tell(s.id, stateFor(g ? playerAt(i) : i)); });
    net.since = 0;
    apply(stateFor(0));
  }

  function netTick() {
    if (!net) return;
    var now = performance.now(), dt = (now - net.at) / 1000;
    net.at = now; net.since += dt;
    var me = heat && heat.online && state === 'ski' ? heat.run.skiers[0] : null;
    if (!net.host) {
      if (me && !me.done && heat.count <= 0) NET.send({ t: 'p', n: net.n, s: snapshot(me) });
      // Said again until the host has it.
      if (net.since >= 1) { net.since = 0; if (net.pending) NET.send(net.pending); }
      return;
    }
    var g = net.game;
    if (g) {
      g.t += dt;
      if (g.ph === 'build' && g.t >= BUILD_LIMIT) { for (var i = 0; g.ph === 'build' && i < g.players.length; i++) hostCourse(i, []); }
      else if (g.ph === 'ski') {
        if (me && heat.count <= 0) g.pos[0] = snapshot(me);
        var list = [];
        g.players.forEach(function (p, i) {
          var trace = g.traces[i], s = trace ? trace[Math.min(trace.length - 1, Math.floor(Math.max(0, g.t - COUNT) * 30))] : g.pos[i];
          if (s) list.push([i].concat(s));
        });
        net.seats.forEach(function (s) { if (s.role === 'friend') NET.tell(s.id, { t: 'ps', n: g.n, l: list }); });
        positions(list);
        var all = g.players.every(function (p, i) { return g.fins[i]; });
        if (all && g.t >= g.botsDone || g.t >= SKI_LIMIT) hostResults();
      } else if ((g.ph === 'course' || g.ph === 'round') && g.t >= LOOK_TIME) hostNext();
    }
    if (net && net.since >= 1) push();
  }

  // --- Everyone's side ---

  function positions(list) {
    if (!heat || !heat.online || !Array.isArray(list)) return;
    list.slice(0, 5).forEach(function (e) {
      if (!Array.isArray(e)) return;
      var i = e[0];
      if (!Number.isInteger(i) || !match.players[i] || i === heat.me) return;
      var to = { x: num(e[1], -20, 20), y: num(e[2], 0, SIM.LENGTH), z: num(e[3], 0, 40), h: num(e[4], -100, 100), flip: num(e[5], -100, 100), down: num(e[6], 0, 5), done: !!e[7] };
      var o = heat.others[i] || (heat.others[i] = { x: to.x, y: to.y });
      if (to.down > 0 && o.down === 0 && state === 'ski' && match.course === match.me) banner(name(i) + ' went down on your mountain!', 1.8);
      o.to = to; o.z = to.z; o.h = to.h; o.flip = to.flip; o.down = to.down; o.done = to.done;
    });
  }
  function glide(dt) {
    Object.keys(heat.others).forEach(function (i) { var o = heat.others[i], k = Math.min(1, dt * 14); o.x += (o.to.x - o.x) * k; o.y += (o.to.y - o.y) * k; });
  }

  function apply(m) {
    if (!net) return;
    if (m.ph === 'lobby') { lobby(m); return; }
    if (!Array.isArray(m.players) || m.players.length < 2 || m.players.length > 5) return;
    var me = whole(m.you, 0, m.players.length - 1), was = match && match.online && match.key === m.key ? match.players : null;
    var players = m.players.map(function (p) { p = p || {}; return { look: whole(p.look, 0, D.LOOKS.length - 1), cpu: !!p.cpu, points: whole(p.points, 0, 1e7), tricks: whole(p.tricks, 0, 1e5), crashes: whole(p.crashes, 0, 1e5), sits: !!p.sits }; });
    var round = whole(m.round, 1, 9);
    if (!was) {
      match = { online: true, key: m.key, players: players, round: round, rounds: whole(m.rounds, 1, 9), seed: whole(m.seed, 0, 1e9), courses: [], course: 0, best: 0, me: me };
      heat = null; net.n = -1;
      var people = players.filter(function (p) { return !p.cpu; }).length;
      stats('start', { level: round, players: people }); stats('event', 'played-online', { players: people });
      var mine = match;
      SCORES.start({ board: 'powder-day', read: function () { return mine.best; } });
    } else {
      match.players = players; match.me = me;
      if (round > match.round) stats('reach', { level: round });
      match.round = round;
      was.forEach(function (p, i) { if (!p.cpu && players[i] && players[i].cpu) banner(name(i) + ' left, so a computer takes over', 3); });
    }
    if (m.n !== net.n) { READY.shut(true); net.n = m.n; net.pending = null; net.sig = ''; paused = ''; build = null; $('builder').hidden = true; SOUND.skis(0); enter(m); }
    update(m);
  }
  function enter(m) {
    var me = match.me, guest = !net.host;
    if (m.ph === 'build') {
      heat = null; match.courses = []; match.course = 0; $('hud').hidden = $('touch').hidden = true;
      if (m.built && m.built[me]) waiting('Waiting for the others', '');
      else { openBuilder(me, builderRandom(match.seed, match.round, me), num(m.left - 8, 1, BUILD_TIME)); banner('Round ' + match.round + ' of ' + match.rounds + ': build a run. You ski it too.', 3); }
    } else if (m.ph === 'ski') {
      var c = whole(m.c, 0, match.players.length - 1), course = m.course || {};
      var pieces = (Array.isArray(course.pieces) ? course.pieces.slice(0, 60) : []).filter(function (p) { return p && SIM.ORDER.indexOf(p.kind) >= 0; }).map(function (p) { return { kind: p.kind, x: num(p.x, -SIM.HALF, SIM.HALF), y: num(p.y, 0, SIM.LENGTH) }; });
      match.course = c; match.courses = []; match.courses[c] = { course: { pieces: pieces }, owner: c, par: num(course.par, 1, SIM.LIMIT), results: [], tracks: {} };
      if (match.players[me].sits) { heat = null; waiting('You’re back in', 'You ski from the next run.'); return; }
      startHeat(match.courses[c].course, [me]); heat.online = true; heat.at = performance.now(); dropIn();
      banner(mountain(c), 2.4);
    } else if (m.ph === 'course') {
      var got = m.got || {}, list = (Array.isArray(got.results) ? got.results.slice(0, 5) : []).map(cleanRow);
      list.forEach(function (r) { if (r.id === me) match.best = Math.max(match.best, r.total); });
      heat = null; match.course = whole(m.c, 0, match.players.length - 1);
      if (!match.courses[match.course]) match.courses[match.course] = { course: { pieces: [] }, owner: match.course, tracks: {} };
      showCourse(match.course, { results: list, crashes: whole(got.crashes, 0, 999), pay: whole(got.pay, 0, 1e5) }, hostNext, { quit: true, waits: guest });
    } else if (m.ph === 'round' || m.ph === 'over') {
      var sheet = (Array.isArray(m.sheet) ? m.sheet.slice(0, 5) : []).map(cleanRow);
      if (m.ph === 'round') { match.sheet = sheet; showRound(false, hostNext, { quit: true, waits: guest }); }
      else { match.whole = sheet; showRound(true, hostAgain, { share: true, quit: true, waits: guest }); }
    }
  }
  // What changes while a screen is up: who is still being waited for, and how long is left.
  function update(m) {
    var left = whole(m.left, 0, 999), me = match.me;
    function still(list) { return match.players.map(function (p, i) { return list && !list[i] ? name(i) : ''; }).filter(Boolean).join(', '); }
    if (m.ph === 'build' && state === 'waiting') $('note').textContent = 'Still building: ' + (still(m.built) || 'nobody') + '. (' + left + ' s)';
    else if (m.ph === 'ski' && state === 'ski' && heat && heat.run.skiers[0].done) banner('Waiting for ' + (still(m.done) || 'the scores'), 1.5);
    else if ((m.ph === 'course' || m.ph === 'round') && !paused) $('note').textContent = (net.host ? 'Moves on by itself in ' : 'The next part starts in ') + left + ' s.';
    else if (m.ph === 'over' && !net.host && !match.asked) { match.asked = true; $('keys').textContent = 'The host can start another game.'; }
    if (m.ph === 'ski' && heat && m.done && m.done[me]) net.pending = null;
  }

  function lobby(m) {
    if (!Array.isArray(m.seats) || m.seats.length !== 5) return;
    var list = m.seats.map(function (s) { s = s || {}; return { look: whole(s.look, 0, D.LOOKS.length - 1), role: ['host', 'friend', 'computer', 'off'].indexOf(s.role) >= 0 ? s.role : 'off' }; });
    var me = whole(m.you, 0, 4), sig = JSON.stringify([list, me, net.code, list.map(function (s, i) { return READY.is(i); })]); net.last = m;
    if (match) {
      if (state !== 'over') stats('end', 'left');
      SCORES.drop(); match = null; heat = null; build = null; net.n = -1; demo();
    }
    if (sig === net.sig && state === 'lobby') return;
    var at = [].indexOf.call($('body').querySelectorAll('button'), document.activeElement), first = state !== 'lobby';
    net.sig = sig; net.me = me; net.pending = null; state = 'lobby'; paused = '';
    $('hud').hidden = $('touch').hidden = $('builder').hidden = true;
    var keep = !first && document.activeElement;
    var since = shownAt;
    show(net.host ? 'Invite friends' : 'You’re in', net.host ? 'Send the link or say the code, then come back here.' : 'The host starts once everyone’s ready.', 'Start', function () { fullScreen(); READY.start(hostStart); }, { waits: !net.host, quit: true });
    if (!first) shownAt = since; // Someone getting ready redraws this, and mustn't swallow a press on Start.
    if (net.host) {
      var invite = document.createElement('div'); invite.id = 'invite';
      var code = document.createElement('strong'); code.id = 'the-code'; code.textContent = net.code; invite.appendChild(code);
      var link = NET.link();
      if (link) invite.appendChild(button(touch.matches ? 'Send link' : 'Copy link', 'quiet', function () { sendLink(this, link); }));
      $('body').appendChild(invite);
    }
    list.forEach(function (seat, i) {
      var role = null, toggle = net.host && !person(seat.role);
      if (toggle) {
        role = button(seat.role === 'computer' ? 'Computer' : 'Add', 'role quiet', function () { net.seats[i].role = net.seats[i].role === 'computer' ? 'off' : 'computer'; push(); });
        role.setAttribute('aria-label', 'Seat ' + (i + 1) + ': ' + role.textContent);
      }
      var words = i === me ? 'You. Tap the face to change.' : seat.role === 'host' ? 'Host' : seat.role === 'friend' ? 'Friend' : seat.role === 'computer' ? 'Computer' : ''; if (person(seat.role) && READY.is(i)) words = (i === me ? 'You' : words) + ', ready';
      var el = row(seat.look, seat.role === 'off' ? 'Empty seat' : D.LOOKS[seat.look].name, words, role);
      el.style.opacity = seat.role === 'off' ? 0.6 : 1;
      if (i !== me) return;
      var face = button('', 'face', function () { var to = (seat.look + 1) % D.LOOKS.length; if (net.host) setLook(i, to); else NET.send({ t: 'look', to: to }); });
      face.setAttribute('aria-label', 'Change your skier'); face.appendChild(el.firstChild); el.insertBefore(face, el.firstChild);
    });
    $('keys').textContent = ADDRESS;
    READY.open(net.host);
    var buttons = $('body').querySelectorAll('button');
    // Friends arriving don't move the choice.
    if (at >= 0 && buttons[at]) buttons[at].focus({ preventScroll: true });
    else if (keep && keep.isConnected && panel.contains(keep)) keep.focus({ preventScroll: true });
  }
  function sendLink(b, link) {
    var words = b.textContent;
    function tell(w) { b.textContent = w; setTimeout(function () { b.textContent = words; }, 2000); }
    function copy() { if (!navigator.clipboard) { tell('Can’t copy'); return; } navigator.clipboard.writeText(link).then(function () { tell('Copied!'); }, function () { tell('Can’t copy'); }); }
    if (touch.matches && navigator.share) navigator.share({ title: 'Powder Day', text: 'Race me in Powder Day', url: link }).catch(function (e) { if (e.name !== 'AbortError') copy(); });
    else copy();
  }
  function sendCourse(pieces) {
    waiting('Waiting for the others', 'Your run is in.');
    if (net.host) { hostCourse(0, pieces); return; }
    net.pending = { t: 'course', n: net.n, pieces: pieces }; NET.send(net.pending);
  }
  function sendFinish(s) {
    if (heat.sent) return;
    heat.sent = true;
    var r = { time: s.time, y: s.y, fast: s.fast, style: s.style, crashes: s.crashes, hits: s.hits, did: SIM.did(s.log), dropped: s.dropped, tricks: tricksOf(s) };
    if (net.host) { hostFinish(0, r); return; }
    net.pending = { t: 'fin', n: net.n, r: r }; NET.send(net.pending);
  }

  // ---------- Input ----------

  function down(codes) { return codes.some(function (k) { return keys[k]; }); }
  function pads() { try { return [].filter.call(navigator.getGamepads(), function (p) { return p && p.connected; }); } catch (e) { return []; } }
  function padInput(p) {
    function held(i) { return !!p.buttons[i] && p.buttons[i].pressed; }
    var x = (held(15) ? 1 : 0) - (held(14) ? 1 : 0), y = (held(13) ? 1 : 0) - (held(12) ? 1 : 0);
    if (!x && Math.abs(p.axes[0]) > 0.25) x = p.axes[0];
    if (!y && Math.abs(p.axes[1]) > 0.45) y = p.axes[1];
    return { x: x, y: y, jump: held(0), grab: held(2) };
  }
  function mix(a, b) { return { x: Math.abs(b.x) > Math.abs(a.x) ? b.x : a.x, y: Math.abs(b.y) > Math.abs(a.y) ? b.y : a.y, jump: a.jump || b.jump, grab: a.grab || b.grab }; }
  // One person skis at a time, so every key, the screen and any controller all drive them.
  function input() {
    if (paused) return { x: 0, y: 0 };
    var keyboard = {
      x: (down(['KeyD', 'ArrowRight']) ? 1 : 0) - (down(['KeyA', 'ArrowLeft']) ? 1 : 0),
      y: (down(['KeyS', 'ArrowDown']) ? 1 : 0) - (down(['KeyW', 'ArrowUp']) ? 1 : 0),
      jump: down(['Space']), grab: down(['ShiftLeft', 'ShiftRight', 'KeyE', 'KeyJ'])
    };
    return pads().map(padInput).reduce(mix, mix(keyboard, { x: stick.x, y: stick.y, jump: pressed.jump, grab: pressed.grab }));
  }

  function releaseTouch() { stick.x = stick.y = 0; stick.id = null; pressed.jump = pressed.grab = false; $('jump').classList.remove('held'); $('grab').classList.remove('held'); knob(0, 0); }
  function knob(x, y) { $('stick').firstChild.style.transform = 'translate(' + x * 40 + 'px,' + y * 40 + 'px)'; }
  function stickAt(e) {
    var r = $('stick').getBoundingClientRect();
    var x = (e.clientX - stick.ox) / 46, y = (e.clientY - stick.oy) / 46, l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    stick.x = Math.abs(x) < 0.15 ? 0 : x; stick.y = Math.abs(y) < 0.45 ? 0 : y > 0 ? 1 : -1;
    knob(x, y); return r;
  }
  $('pad-zone').addEventListener('pointerdown', function (e) {
    if (stick.id !== null) return;
    e.preventDefault(); stick.id = e.pointerId;
    try { this.setPointerCapture(e.pointerId); } catch (err) {}
    // The stick starts wherever the thumb lands.
    stick.ox = e.clientX; stick.oy = e.clientY; stickAt(e);
  });
  $('pad-zone').addEventListener('pointermove', function (e) { if (e.pointerId === stick.id) stickAt(e); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (t) { $('pad-zone').addEventListener(t, function (e) { if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; knob(0, 0); } }); });
  ['jump', 'grab'].forEach(function (id) {
    var b = $(id);
    b.addEventListener('pointerdown', function (e) { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (err) {} pressed[id] = true; b.classList.add('held'); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (t) { b.addEventListener(t, function () { pressed[id] = false; b.classList.remove('held'); }); });
    b.addEventListener('touchend', function (e) { e.preventDefault(); });
  });

  view.addEventListener('pointerdown', function (e) {
    if (state !== 'build' || paused) return;
    e.preventDefault(); view.focus({ preventScroll: true });
    try { view.setPointerCapture(e.pointerId); } catch (err) {}
    build.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, camY: build.camY, moved: false, map: e.clientX > W - 34 };
    if (build.drag.map) scrollTo(e.clientY / (H - $('builder').offsetHeight) * SIM.LENGTH);
  });
  function ground(e) { return { x: v.camX + (e.clientX - W / 2) / v.k, y: v.camY + (e.clientY - v.top) / (v.k * D.SQUASH) }; }
  view.addEventListener('pointermove', function (e) {
    if (state !== 'build' || paused) return;
    var d = build.drag;
    if (d && d.id === e.pointerId) {
      if (d.map) { scrollTo(e.clientY / (H - $('builder').offsetHeight) * SIM.LENGTH); return; }
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 9) d.moved = true;
      if (d.moved) { scrollTo(d.camY - (e.clientY - d.y) / (v.k * D.SQUASH)); build.ghost = null; }
    } else if (e.pointerType === 'mouse') { var g = ground(e); build.ghost = { x: Math.round(g.x), y: Math.round(g.y) }; }
  });
  view.addEventListener('pointerup', function (e) {
    if (state !== 'build' || paused) return;
    var d = build.drag; build.drag = null;
    if (!d || d.moved || d.map) return;
    var g = ground(e); placeAt(g.x, g.y);
  });
  view.addEventListener('pointercancel', function () { if (build) build.drag = null; });
  view.addEventListener('pointerleave', function () { if (build) build.ghost = null; });
  view.addEventListener('wheel', function (e) { if (state === 'build' && !paused) { e.preventDefault(); scrollTo(build.camY + e.deltaY / v.k); } }, { passive: false });

  // In the builder, a keyboard or controller moves a marker over the snow.
  function cursor(dx, dy) {
    var g = build.ghost || { x: 0, y: Math.round(build.camY) };
    g = { x: Math.max(-14, Math.min(14, g.x + dx)), y: Math.max(SIM.CLEAR_TOP, Math.min(SIM.LENGTH - SIM.CLEAR_END, g.y + dy)) };
    build.ghost = g; scrollTo(g.y);
  }
  function cycle(step) { var i = SIM.ORDER.indexOf(build.tool); build.tool = SIM.ORDER[(i + step + SIM.ORDER.length) % SIM.ORDER.length]; tray(); tip(); }

  document.addEventListener('keydown', function (e) {
    var c = e.code;
    // Typing a join code.
    if (e.target && e.target.tagName === 'INPUT') return;
    if (c === 'KeyM' && !e.repeat) { mute(); return; }
    if ((c === 'KeyP' || c === 'Escape') && !e.repeat) { if (paused) resume(); else pause(); return; }
    if (paused) return;
    if (state === 'ski') { keys[c] = true; if (/^(Arrow|Space|Enter)/.test(c)) e.preventDefault(); return; }
    if (state === 'build') {
      var step = e.shiftKey ? 8 : 2;
      if (c === 'ArrowLeft' || c === 'KeyA') cursor(-1, 0);
      else if (c === 'ArrowRight' || c === 'KeyD') cursor(1, 0);
      else if (c === 'ArrowUp' || c === 'KeyW') cursor(0, -step);
      else if (c === 'ArrowDown' || c === 'KeyS') cursor(0, step);
      else if (/^Digit[1-7]$/.test(c)) { build.tool = SIM.ORDER[+c.slice(5) - 1]; tray(); tip(); }
      else if (c === 'KeyQ' || c === 'KeyE') cycle(c === 'KeyQ' ? -1 : 1);
      // Space places, unless a button has the focus.
      else if (c === 'Space' && !/BUTTON|A/.test(document.activeElement.tagName) && build.ghost) placeAt(build.ghost.x, build.ghost.y);
      else return;
      e.preventDefault(); return;
    }
    if ((c === 'Space' || c === 'Enter') && !panel.hidden && !/BUTTON|SUMMARY|^A$/.test(document.activeElement.tagName)) { e.preventDefault(); if (!e.repeat) next(); }
  });
  document.addEventListener('keyup', function (e) {
    delete keys[e.code];
    // A button with the focus would press itself when Space is let go after skiing.
    if (state === 'ski' && e.code === 'Space') e.preventDefault();
  });
  window.addEventListener('blur', function () { keys = {}; releaseTouch(); });

  function mute() { SOUND.wake(); SOUND.mute(!SOUND.muted()); $('mute').setAttribute('aria-pressed', SOUND.muted()); }
  if (window.CONVOY_MUSIC) CONVOY_MUSIC.start({
    game: 'powder-day', muted: SOUND.muted, mute: mute, pause: pause,
    level: function () { return paused ? (net ? 0.5 : 0) : state === 'build' || state === 'ski' || state === 'ready' ? 1 : /handover|waiting|results|over/.test(state) ? 0.5 : 0; },
    // The drums keep up with your skis.
    pace: function () { var me = state === 'ski' && !paused && heat && skierOf(heat.me); return me && !me.done && me.down <= 0 ? Math.max(0.95, Math.min(1.2, 0.95 + (me.v - 8) / 14 * 0.25)) : 1; }
  });
  function pause() {
    if (state !== 'ski' && state !== 'build') return;
    paused = state; keys = {}; releaseTouch(); SOUND.skis(0);
    // Online, the others don't wait, so the run carries on behind the menu.
    show(match.online ? 'Menu' : 'Paused', match.online ? 'The others keep going.' : 'Round ' + match.round + ' of ' + match.rounds, 'Keep going', resume, { quit: true });
  }
  function resume() { if (!paused) return; paused = ''; last = 0; hidePanel(); }
  document.addEventListener('visibilitychange', function () { if (document.hidden) { if (!net) pause(); SOUND.skis(0); } });
  $('mute').onclick = mute; $('mute').setAttribute('aria-pressed', SOUND.muted());
  $('pause').onclick = pause;
  ['mute', 'pause', 'auto', 'done'].forEach(function (id) { $(id).onmousedown = function (e) { e.preventDefault(); }; });
  $('auto').onclick = autoPlace; $('done').onclick = doneBuilding;
  $('next').onclick = next; $('quit').onclick = function () { address(''); store(JOINED_KEY, null); menu(); };
  $('online').onclick = function () { SOUND.wake(); playOnline(); };

  PAD.start({
    choices: function () {
      if (state === 'ski' && !paused) return null;
      if (state === 'build' && !paused) return null;
      return [].filter.call(panel.querySelectorAll('button, a, summary'), function (el) { return el.offsetParent && !el.disabled; });
    },
    first: function () { return $('next'); },
    press: function (i) {
      if (i === 9) { if (paused) resume(); else pause(); return true; }
      if (paused) { if (i === 1) { resume(); return true; } return false; }
      if (state === 'ski') return true;
      if (state === 'build') {
        if (i === 12) cursor(0, -2); else if (i === 13) cursor(0, 2); else if (i === 14) cursor(-1, 0); else if (i === 15) cursor(1, 0);
        else if (i === 0) { if (build.ghost) placeAt(build.ghost.x, build.ghost.y); else cursor(0, 0); }
        else if (i === 4) cycle(-1); else if (i === 5) cycle(1);
        else if (i === 3) doneBuilding(); else if (i === 2) autoPlace();
        return true;
      }
      return false;
    }
  });

  // ---------- Playing ----------

  function banner(words, time, danger) { $('banner').textContent = words; $('banner').className = danger ? 'danger' : ''; $('banner').hidden = false; bannerFor = time; }
  function pop(x, y, words, color) { pops.push({ x: x, y: y, age: 0, text: words, color: color || '#22333F' }); }
  function puff(x, y, size) { if (!still.matches && puffs.length < 140) puffs.push({ x: x + (Math.random() - 0.5) * 0.6, y: y, age: 0, size: size }); }

  function skierOf(id) { return heat.run.skiers.filter(function (s) { return s.id === id; })[0]; }
  function handle(e) {
    var s = e.who >= 0 ? skierOf(e.who) : null, mine = e.who === heat.me;
    if (e.type === 'jump') { if (mine) SOUND.jump(); }
    else if (e.type === 'land') { if (mine) SOUND.land(); for (var i = 0; i < 6; i++) puff(s.x, s.y, 0.5); }
    else if (e.type === 'trick') { if (mine) { SOUND.trick(e.mult); pop(s.x, s.y, e.name + ' +' + e.points, '#A9672F'); } }
    else if (e.type === 'bank') { if (mine) { SOUND.bank(); pop(s.x, s.y - 2, 'Banked ' + e.points, '#22333F'); } }
    else if (e.type === 'crash') { for (i = 0; i < 12; i++) puff(s.x, s.y, 1); if (mine) { SOUND.crash(); shake = 1; banner(e.why, 1.4); if (navigator.vibrate && touch.matches) navigator.vibrate(60); }
      else if (match.course === heat.me) banner(name(e.who) + ' ' + FELL[s.hits[s.hits.length - 1]] + ' on your mountain!', 1.8); }
    else if (e.type === 'finish' && mine) { banner('Down in ' + s.time.toFixed(1) + ' seconds', 2); SOUND.bank(); }
  }

  function follow(snap) {
    var f = skierOf(heat.me);
    // Once you're down, watch someone who's still going.
    if (match.online && f.done) f = Object.keys(heat.others).map(function (i) { return heat.others[i]; }).filter(function (o) { return !o.done; })[0] || f;
    var room = Math.max(0, 18 - W / 2 / v.k), x = Math.max(-room, Math.min(room, f.x));
    v.camX += (x - v.camX) * (snap || 0.12);
    v.camY = f.y;
    var pace = Math.max(0, Math.min(1, ((f.speed || (f.to ? 16 : 0)) - 12) / 9));
    v.top += (H * (0.4 - 0.1 * pace) - v.top) * (snap || 0.04);
  }

  function step(dt) {
    var run = heat.run;
    owed += dt;
    while (owed >= SIM.STEP && !run.over) {
      owed -= SIM.STEP;
      var all = {};
      all[heat.me] = input();
      run.skiers.forEach(function (s) { if (heat.bots[s.id]) all[s.id] = s.done ? { x: 0, y: 0 } : heat.bots[s.id].step(run, s, SIM.STEP); });
      run.step(all);
      if (++heat.tick % 4 === 0) run.skiers.forEach(function (s) { heat.trace[s.id].push([s.x, s.y, s.z, s.a + s.spin, s.flip, s.down, s.done]); });
      run.events.splice(0).forEach(handle);
    }
    run.skiers.forEach(function (s) {
      if (s.done || s.air || s.down > 0) return;
      if (heat.tick % 3 === 0) tracks.push({ id: s.id, x: s.x, y: s.y });
      if ((s.tuck || Math.abs(s.a) > 0.6) && Math.random() < 0.3) puff(s.x, s.y - 0.3, 0.6);
    });
    if (tracks.length > 900) tracks.splice(0, tracks.length - 900);
    follow();
    var me = skierOf(heat.me);
    SOUND.skis(me && !me.done && !me.air && me.down <= 0 ? me.v : 0, me && !me.rail);
    hud(me);
    if (match.online) { if (me.done) sendFinish(me); }
    else if (run.over) { heat.ended += dt; if (heat.ended > 1.6) endTurn(); }
  }
  function text(id, value) { if ($(id).textContent !== String(value)) $(id).textContent = value; }
  function hud(me) {
    var s = me;
    text('stat-a', (s.done ? s.time : heat.run.time).toFixed(1));
    text('stat-b', s.style.toLocaleString()); text('stat-c', Math.round(s.fast));
    var show = me && me.chain > 0;
    $('combo').hidden = !show;
    if (show) { $('combo').firstChild.textContent = 'Combo ' + me.pending + ' × ' + SIM.mult(me.chain); $('combo').lastChild.style.width = Math.max(0, me.hold / SIM.SCORE.hold) * 100 + '%'; }
  }

  function tricksOf(s) { return Object.keys(s.used).filter(function (k) { return !/^gate|Gate|Close/.test(k); }).length; }
  function endTurn() {
    var course = match.courses[match.course];
    heat.run.skiers.forEach(function (s) {
      course.results.push(SIM.result(s, course.par));
      course.tracks[s.id] = heat.trace[s.id];
      var p = match.players[s.id]; p.crashes += s.crashes; p.tricks += tricksOf(s);
    });
    SOUND.skis(0);
    if (course.queue.length) turn(); else courseResults();
  }
  // Totals a course's runs, adds them to the match, and pays its builder for the others' crashes.
  function score(players, owner, list) {
    var results = SIM.standings(list).sort(function (a, b) { return b.total - a.total; }), crashes = 0;
    results.forEach(function (r) { players[r.id].points += r.total; if (r.id !== owner) crashes += r.crashes; });
    players[owner].points += crashes * SIM.SCORE.trap;
    return { results: results, crashes: crashes, pay: crashes * SIM.SCORE.trap };
  }
  // Adds one run's scores, and what its builder won, to a sheet with a line for each skier.
  function addUp(sheet, owner, got) {
    function line(id) {
      var l = sheet.filter(function (o) { return o.id === id; })[0];
      if (!l) { l = { id: id, time: 0, pace: 0, speed: 0, style: 0, place: 0, lost: 0, crashes: 0, trap: 0, total: 0, dropped: 0, did: [], hits: [] }; sheet.push(l); }
      return l;
    }
    got.results.forEach(function (r) {
      var l = line(r.id);
      ['time', 'pace', 'speed', 'style', 'place', 'lost', 'crashes', 'total', 'dropped'].forEach(function (k) { l[k] += r[k] || 0; });
      l.hits = l.hits.concat(r.hits || []);
      (r.did || []).forEach(function (t) {
        var same = l.did.filter(function (o) { return o[0] === t[0]; })[0];
        if (same) { same[1] += t[1]; same[2] += t[2]; } else l.did.push(t.slice());
      });
      l.did.sort(function (a, b) { return b[2] - a[2]; });
    });
    var builder = line(owner); builder.trap += got.pay; builder.total += got.pay;
  }
  function courseResults() {
    var owner = match.courses[match.course].owner, got = score(match.players, owner, match.courses[match.course].results);
    addUp(match.sheet, owner, got); addUp(match.whole, owner, got);
    got.results.forEach(function (r) { if (!match.players[r.id].cpu) match.best = Math.max(match.best, r.total); });
    var more = match.course + 1 < match.players.length;
    showCourse(owner, got, function () { if (more) ski(match.course + 1); else roundResults(); });
  }
  function showCourse(owner, got, then, extras) {
    state = 'results'; $('hud').hidden = $('touch').hidden = true;
    show(mountain(owner), '', 'Next', then, extras);
    var sheet = [];
    addUp(sheet, owner, got);
    breakdown(sheet, { owner: owner, pay: got.pay, said: got.crashes ? fallen(got.results, owner) : 'The others got down ' + (who(owner) === 'You' ? 'your' : name(owner) + '’s') + ' run clean.' });
  }

  // ---------- Why everyone got what they got ----------

  var KINDS = [
    { key: 'pace', name: 'Time', why: 'for time' }, { key: 'speed', name: 'Speed', why: 'for speed' },
    { key: 'style', name: 'Tricks', why: 'for tricks' }, { key: 'place', name: 'Order', why: 'for finishing order' },
    { key: 'lost', name: 'Crashes', why: 'lost to crashes', minus: true }, { key: 'trap', name: 'Traps', why: 'for traps' }
  ];
  function el(tag, words, name) { var e = document.createElement(tag); if (words !== undefined) e.textContent = words; if (name) e.className = name; return e; }
  function worth(line, kind) { return kind.minus ? -line[kind.key] : line[kind.key]; }
  // One sentence on what made the difference between two skiers.
  function difference(a, b) {
    var gaps = KINDS.map(function (k) { return { k: k, by: worth(a, k) - worth(b, k) }; }).filter(function (g) { return g.by; }).sort(function (x, y) { return y.by - x.by; });
    var won = gaps.filter(function (g) { return g.by > 0; }).slice(0, 2), lost = gaps.filter(function (g) { return g.by < 0; }).pop();
    var bit = function (g) {
      var n = Math.abs(g.by).toLocaleString();
      if (g.k.minus) return n + (g.by > 0 ? ' fewer' : ' more') + ' lost to crashes';
      return n + ' more ' + g.k.why;
    };
    if (a.total === b.total) return who(a.id) + ' and ' + who(b.id).replace('You', 'you') + ' tied.';
    var by = a.total - b.total, words = who(a.id) + ' beat ' + who(b.id).replace('You', 'you') + ' by ' + by.toLocaleString() + ': ' + won.map(bit).join(' and ') + '.';
    if (lost) words += ' ' + who(b.id) + ' got ' + Math.abs(lost.by).toLocaleString() + (lost.k.minus ? ' less taken off for crashes.' : ' more ' + lost.k.why + '.');
    return words;
  }
  function rules() {
    var s = SIM.SCORE, n = function (x) { return x.toLocaleString(); };
    return [
      'Time: ' + n(s.pace) + ' for matching the computer’s best clean line, more if you’re quicker, less if you’re slower. Nothing if you don’t get down.',
      'Speed: ' + s.fast + ' for each second above 40 mph. Tuck to get there.',
      'Tricks: each one in a row multiplies the combo, up to ' + s.maxMult + '×. It counts after ' + s.hold + ' seconds on your feet, and a crash throws it away. Repeating a trick is worth half.',
      'Order: ' + s.place.join(', ') + ' from first down to fourth.',
      'Crashes: ' + s.crash + ' off each.',
      'Traps: ' + s.trap + ' to the builder each time someone else crashes on their run.'
    ];
  }
  // A table with a column for each skier and a row for each way to score. opts: { owner, pay, said, sofar }
  function breakdown(sheet, opts) {
    sheet = sheet.slice().sort(function (a, b) { return b.total - a.total; });
    panel.classList.add('scores');
    var table = el('table', undefined, 'sheet'), head = el('tr');
    head.appendChild(el('td'));
    sheet.forEach(function (l) {
      var th = el('th'), c = document.createElement('canvas'); c.width = c.height = 96; D.portrait(c, match.players[l.id].look);
      th.appendChild(c); th.appendChild(el('span', who(l.id))); head.appendChild(th);
    });
    table.appendChild(head);
    function row(label, cell, name) {
      var tr = el('tr', undefined, name); tr.appendChild(el('th', label));
      sheet.forEach(function (l) { var td = el('td'); cell(td, l); tr.appendChild(td); });
      table.appendChild(tr);
    }
    // Totals first, so who's ahead shows without scrolling. Why is underneath.
    row(opts.sofar ? 'Round' : 'Total', function (td, l) { td.appendChild(el('span', l.total.toLocaleString(), 'points')); }, 'total');
    if (opts.sofar) row('Game', function (td, l) { td.textContent = match.players[l.id].points.toLocaleString(); }, 'total');
    KINDS.forEach(function (k) {
      if (!sheet.some(function (l) { return l[k.key]; }) && (k.key === 'trap' || k.key === 'place')) return;
      var best = Math.max.apply(null, sheet.map(function (l) { return worth(l, k); }));
      row(k.name, function (td, l) {
        var v = worth(l, k);
        td.textContent = (v < 0 ? '−' : '') + Math.abs(v).toLocaleString();
        if (v > 0 && v === best && sheet.length > 1) td.className = 'best';
        // The thing behind the number, where it isn't obvious.
        var note = k.key === 'pace' && opts.owner !== undefined && l.time ? (l.pace ? l.time.toFixed(1) + ' s' : 'not down') : k.key === 'lost' && l.crashes ? l.crashes + '×' : k.key === 'trap' && l.id === opts.owner ? 'built it' : '';
        if (note) td.appendChild(el('small', note));
      });
    });
    var box = $('body');
    box.appendChild(table);
    if (sheet.length > 1) {
      // With one person playing, compare the winner with them. Otherwise the top two.
      var mine = sheet.filter(function (l) { return who(l.id) === 'You'; })[0];
      var other = mine && mine !== sheet[0] ? mine : sheet[1];
      box.appendChild(el('p', difference(sheet[0], other), 'why'));
    }
    if (opts.said) box.appendChild(el('p', opts.said, 'why'));
    var more = el('details'); more.appendChild(el('summary', 'Who did what, and how points work'));
    sheet.forEach(function (l) {
      var bits = l.did.map(function (t) { return t[0] + (t[1] > 1 ? ' ×' + t[1] : '') + ' +' + t[2].toLocaleString(); });
      var text = bits.length ? bits.join(', ') + '.' : 'No tricks landed.';
      if (l.hits.length) {
        var times = {};
        l.hits.forEach(function (h) { if (FELL[h]) { var w = FELL[h].replace(/\btheir\b/, who(l.id) === 'You' ? 'your' : 'their'); times[w] = (times[w] || 0) + 1; } });
        text += ' Crashes: ' + Object.keys(times).map(function (w) { return w + (times[w] > 1 ? ' ×' + times[w] : ''); }).join(', ') + '.';
      }
      if (l.dropped) text += ' A crash threw away a ' + l.dropped.toLocaleString() + ' combo.';
      var p = el('p'); p.appendChild(el('b', who(l.id) + ': ')); p.appendChild(document.createTextNode(text)); more.appendChild(p);
    });
    rules().forEach(function (r) { more.appendChild(el('p', r, 'rule')); });
    box.appendChild(more);
  }
  function ranked() { return match.players.map(function (p, i) { return i; }).sort(function (a, b) { return match.players[b].points - match.players[a].points; }); }
  function roundResults() {
    var over = match.round >= match.rounds;
    showRound(over, function () {
      if (over) { start(); return; }
      match.round++; stats('reach', { level: match.round }); round();
    }, { share: over, quit: over });
  }
  function showRound(over, then, extras) {
    var order = ranked(); state = over ? 'over' : 'results'; $('hud').hidden = $('touch').hidden = true;
    var top = order[0], title = over ? (who(top) === 'You' ? 'You win!' : name(top) + ' wins') : 'After round ' + match.round;
    show(title, over ? '' : match.rounds - match.round > 1 ? match.rounds - match.round + ' rounds to go.' : 'Last round next.', over ? 'Play again' : 'Next round', then, extras);
    breakdown(over ? match.whole : match.sheet, { sofar: !over && match.round > 1 });
    if (!over) return;
    // Whose game this device counts: its own player online, otherwise the best placed person.
    var mine = match.online ? match.me : order.filter(function (i) { return !match.players[i].cpu; })[0];
    stats('end', (match.online ? top === mine : !match.players[top].cpu) ? 'won' : 'lost');
    SCORES.finish(match.best);
    if (match.best > read('best-run', 0)) {
      // On their own line, so it can't read as being about whoever won.
      save('best-run', match.best);
      $('note').textContent = 'Best run yet: ' + match.best.toLocaleString() + ' points.';
    } else if (match.best) $('note').textContent = 'Best run this game: ' + match.best.toLocaleString() + ' points.';
    var words = SHARE.text(order.map(function (i) { return { name: name(i), points: match.players[i].points, mine: i === mine }; }), match.players[mine]);
    $('share-text').onclick = function () { SHARE.send(words, $('share-text')); };
  }

  // ---------- Drawing ----------

  function drawSkier(look, x, y, z, p, alpha) {
    var k = v.k, X = D.sx(v, x), Y = D.sy(v, y);
    ctx.globalAlpha = alpha || 1;
    if (z > 0.05) D.oval('rgba(34,51,63,.22)', X, Y, k * 0.6 * Math.max(0.5, 1 - z / 8), k * 0.25);
    D.skier(look, X, Y - z * k, k * 1.25, p);
    ctx.globalAlpha = 1;
  }
  function render() {
    var r = D.dpr();
    D.use(ctx);
    ctx.setTransform(r, 0, 0, r, 0, 0);
    if (shake > 0 && !still.matches) ctx.translate((Math.random() - 0.5) * 10 * shake, (Math.random() - 0.5) * 10 * shake);
    var course = state === 'build' || paused === 'build' ? { pieces: build.pieces } : heat ? heat.run.course : match && match.courses[match.course] ? match.courses[match.course].course : backdrop;
    if (!course) return;
    if (build) { buildView(); v.camX = 0; v.camY = build.camY; }
    D.ground(v, course);
    var extra = [];
    if (heat && !build) {
      tracks.forEach(function (t) { ctx.fillStyle = '#C6D5DC'; [-0.22, 0.22].forEach(function (d) { ctx.fillRect(D.sx(v, t.x + d) - v.k * 0.06, D.sy(v, t.y), v.k * 0.12, v.k * 0.3); }); });
      var run = heat.run, past = match.courses[match.course].tracks, at = heat.tick >> 2;
      Object.keys(past).forEach(function (id) {
        var g = past[id][Math.min(at, past[id].length - 1)];
        if (!g || g[6]) return;
        extra.push({ y: g[1], draw: function () { drawSkier(match.players[id].look, g[0], g[1], g[2], { heading: g[3], flip: g[4], down: g[5], air: g[2] > 0.05 }, 0.45); } });
      });
      Object.keys(heat.others).forEach(function (id) {
        var o = heat.others[id];
        if (o.done) return;
        extra.push({ y: o.y, draw: function () { drawSkier(match.players[id].look, o.x, o.y, o.z, { heading: o.h, flip: o.flip, down: o.down, air: o.z > 0.05 }, 0.8); } });
      });
      run.skiers.forEach(function (s) {
        if (s.sits) return;
        extra.push({ y: s.y + (s.rail ? 8 : 0), draw: function () {
          drawSkier(match.players[s.id].look, s.x, s.y, s.z, { heading: s.a + s.spin, flip: s.flip, air: s.air, tuck: s.tuck, grab: s.air && s.grabbing, down: s.down });
          // A marker over your own skier.
          if (s.id === heat.me && (run.skiers.length > 1 || match.online)) { var X = D.sx(v, s.x), Y = D.sy(v, s.y) - s.z * v.k - v.k * 2.9; D.shape('#A9672F', [X - 6, Y - 7, X + 6, Y - 7, X, Y + 1]); }
        } });
      });
    }
    D.standing(v, course, extra);
    puffs.forEach(function (p) { ctx.globalAlpha = Math.max(0, 0.9 - p.age * 1.6); D.disc('#FFFFFF', D.sx(v, p.x), D.sy(v, p.y) - p.age * v.k, v.k * 0.18 * p.size * (1 + p.age * 2)); });
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center'; ctx.font = '800 ' + Math.max(16, v.k) + 'px Rokkitt, Rockwell, Georgia, serif';
    pops.forEach(function (p) {
      var X = Math.max(80, Math.min(W - 80, D.sx(v, p.x))), Y = D.sy(v, p.y) - v.k * 3 - p.age * 30;
      ctx.globalAlpha = Math.max(0, Math.min(1, 2.4 - p.age * 2));
      ctx.lineWidth = 4; ctx.strokeStyle = '#FBF6EA'; ctx.lineJoin = 'round'; ctx.strokeText(p.text, X, Y); ctx.fillStyle = p.color; ctx.fillText(p.text, X, Y);
    });
    ctx.globalAlpha = 1;
    if (build) builderMarks(course); else D.skyline(W, skyHeight());
    if (state === 'ski' && heat) {
      // How far down, with everyone on it.
      var top = skyHeight() + 34, tall = H * 0.3, lx = W - 12;
      D.line('#3C5361', 3, [lx, top, lx, top + tall]);
      Object.keys(heat.others).forEach(function (id) { D.disc(D.LOOKS[match.players[id].look].jacket, lx, top + tall * heat.others[id].y / SIM.LENGTH, 4); });
      heat.run.skiers.forEach(function (s) { var c = D.LOOKS[match.players[s.id].look]; D.disc(c.jacket, lx, top + tall * s.y / SIM.LENGTH, s.id === heat.me ? 6 : 4); });
    }
    if (state === 'ski' && heat.count > 0) {
      ctx.font = '800 ' + Math.min(W, H) * 0.22 + 'px Rokkitt, Rockwell, Georgia, serif';
      var n = String(Math.ceil(heat.count / 0.8));
      ctx.lineWidth = 8; ctx.strokeStyle = '#FBF6EA'; ctx.strokeText(n, W / 2, H * 0.62); ctx.fillStyle = '#22333F'; ctx.fillText(n, W / 2, H * 0.62);
    }
  }
  function builderMarks(course) {
    var g = build.ghost;
    if (g && build.left[build.tool] && pieceAt(g.x, g.y) < 0) {
      var P = SIM.PIECES[build.tool], no = SIM.refuse(build.pieces, { kind: build.tool, x: g.x, y: g.y });
      ctx.globalAlpha = 0.35; ctx.fillStyle = no ? '#A3352A' : '#E0A23A';
      ctx.fillRect(D.sx(v, g.x - P.w / 2), D.sy(v, g.y - P.h / 2), P.w * v.k, P.h * v.k * D.SQUASH);
      ctx.globalAlpha = 1;
    } else if (g) { D.line('#A9672F', 3, [D.sx(v, g.x) - 8, D.sy(v, g.y), D.sx(v, g.x) + 8, D.sy(v, g.y)]); D.line('#A9672F', 3, [D.sx(v, g.x), D.sy(v, g.y) - 8, D.sx(v, g.x), D.sy(v, g.y) + 8]); }
    // The whole run down the right-hand side.
    var tall = H - $('builder').offsetHeight - 70, top = 62, x = W - 26;
    ctx.fillStyle = '#FBF6EA'; ctx.fillRect(x, top, 20, tall); ctx.strokeStyle = '#22333F'; ctx.lineWidth = 2; ctx.strokeRect(x, top, 20, tall);
    var colors = { kicker: '#A9672F', rail: '#22333F', gate: '#A3352A', grove: '#2F5446', rocks: '#3C5361', moguls: '#8FA3AB', ice: '#6FA0B0' };
    course.pieces.forEach(function (p) { ctx.fillStyle = colors[p.kind]; ctx.fillRect(x + 10 + p.x / SIM.HALF * 8 - 2, top + p.y / SIM.LENGTH * tall - 2, 4, 4); });
    ctx.strokeStyle = '#E0A23A'; ctx.lineWidth = 3;
    ctx.strokeRect(x - 1, top + Math.max(0, build.camY - build.half) / SIM.LENGTH * tall, 22, Math.min(1, 2 * build.half / SIM.LENGTH) * tall);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    if (paused && !net) { render(); return; }
    clock += dt;
    if (state === 'menu' || state === 'online' || state === 'lobby' || state === 'waiting' && !match) { v.camY += dt * 4; if (v.camY > SIM.LENGTH - 40) v.camY = 30; }
    else if (state === 'build') {
      build.time -= dt;
      text('stat-a', Math.max(0, Math.ceil(build.time)));
      if (build.tipFor > 0 && (build.tipFor -= dt) <= 0) tip();
      var p = pads()[0];
      if (p && Math.abs(p.axes[3] || 0) > 0.25) scrollTo(build.camY + p.axes[3] * 40 * dt);
      if (build.time <= 0) doneBuilding();
    } else if (state === 'ski') {
      var passed = dt;
      // Online, a slow frame or a hidden page is made up, so everyone stays on the same clock.
      if (match.online) { passed = heat.at ? Math.min(SIM.LIMIT, (now - heat.at) / 1000) : 0; heat.at = now; }
      if (heat.count > 0) {
        var was = Math.ceil(heat.count / 0.8);
        heat.count -= passed;
        if (Math.ceil(heat.count / 0.8) !== was) SOUND.count(heat.count <= 0);
        hud(skierOf(heat.me));
      } else step(passed);
      if (match.online) glide(dt);
    }
    if (bannerFor > 0 && (bannerFor -= dt) <= 0) $('banner').hidden = true;
    if (shake > 0) shake = Math.max(0, shake - dt * 3);
    puffs = puffs.filter(function (p) { return (p.age += dt) < 0.6; });
    pops = pops.filter(function (p) { return (p.age += dt) < 1.2; });
    render();
  }

  window.addEventListener('resize', function () { resize(); if (state === 'build' || paused === 'build') { buildView(); scrollTo(build.camY); } else skiView(); });
  window.POWDER_GAME = {
    get state() { return paused ? 'paused' : state; }, get net() { return net; }, get match() { return match; }, get heat() { return heat; }, get build() { return build; }, view: v,
    // For tests: skip the clock forward.
    advance: function (seconds) { while (seconds > 0 && state === 'ski') { if (heat.count > 0) heat.count = 0; step(Math.min(0.05, seconds)); seconds -= 0.05; } }
  };

  var asked = /^#join-([A-Za-z]{6})$/.exec(location.hash), open = NET.kept();
  resize(); D.use(ctx); menu();
  // An invite link, or a host whose phone reloaded the page.
  if (asked) invited(asked[1]);
  else if (open) hostGame(open);
  window.addEventListener('hashchange', function () { var m = /^#join-([A-Za-z]{6})$/.exec(location.hash); if (m) invited(m[1]); });
  requestAnimationFrame(frame);
})();
