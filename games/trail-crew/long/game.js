// Trail Crew: screens, controls, the frame loop and playing together. The rules are in sim.js and the pictures in draw.js.
(function () {
  'use strict';
  var M = window.CREW_MAP, S = window.CREW_SIM, D = window.CREW_DRAW, SOUND = window.CREW_SOUND, SHARE = window.CREW_SHARE, NET = window.CONVOY_NET({ game: 'trail-crew/long', name: 'Trail Crew', version: 9, most: 3 });
  var $ = function (id) { return document.getElementById(id); };
  var root = $('game'), view = $('view'), ctx = view.getContext('2d'), panel = $('panel');
  var touch = window.matchMedia('(hover: none) and (pointer: coarse)'), still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var V = window.CREW_VISIT;
  var STEP = 1 / 60, KEY = 'trail-crew-save-2', web = !/claude/.test(location.hostname);
  var MUSIC = window.CONVOY_MUSIC || ['pad', 'choices', 'move'].reduce(function (o, name) { o[name] = function () {}; return o; }, {});
  var w = null, me = 1, state = 'menu', page = '', last = 0, owed = 0, clock = 0, saved = 0, overAt = 0;
  var cam = { x: 0, y: 0 }, zoom = 1, dpr = 1, stick = null, keys = {}, fx = [], hits = {}, said = {}, tipFor = 0, tipKey = '', shotFor = 0, shown = 0, offers = [], cardKey = '', shake = 0, quietFor = 0, reachKey = '';
  // While playing together: { host, ids: { connection: truck number }, sent: what everyone has, out: news to pass on }
  var net = null;
  var swungAt = -9, askedMap = 0, mapWait = 0;

  function dollars(cents) { return '$' + Math.floor(cents / 100).toLocaleString('en-US'); }
  function store(v) { try { if (v === null) Object.keys(localStorage).forEach(function (k) { if (k.indexOf(KEY) === 0) localStorage.removeItem(k); }); else localStorage.setItem(KEY, v); } catch (e) {} }
  function stored() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function guest() { return !!net && !net.host; }
  function mine() { return w && w.truck(me); }
  // Friends' trucks aren't kept: what they carried goes on the ground or in the yard, as if they had left.
  function save() {
    if (!w || guest() || state === 'menu') return;
    saved = 0;
    if (w.trucks.length < 2) { store(JSON.stringify(w.save())); return; }
    var copy = new S.World(w.save()); copy.trucks.slice().forEach(function (t) { if (t.id !== 1) copy.leave(t.id); }); store(JSON.stringify(copy.save()));
  }
  function load() {
    var text = stored();
    if (text) try {
      var old = new S.World(JSON.parse(text));
      old.trucks.slice().forEach(function (t) { if (t.id !== 1) old.leave(t.id); else { t.ix = t.iy = 0; delete t.remote; } });
      if (!old.truck(1)) old.join(1, '');
      return old;
    } catch (e) { console.warn('Trail Crew: could not read the saved game', e); }
    return null;
  }
  function fresh() { var n = new S.World(); n.join(1, ''); return n; }

  // Finishing is remembered apart from the save, so starting over doesn't forget it.
  var DONE = 'trail-crew-done', done = false;
  function finished(game) {
    if (game && game.won) { done = true; try { localStorage.setItem(DONE, '1'); } catch (e) {} }
    try { return done || !!localStorage.getItem(DONE); } catch (e) { return done; }
  }

  // ---------- Screens ----------

  // Anonymous counts, to learn where people stop. See the README.
  function stats(what, a, b) { var c = window.CONVOY_STATS; if (c && c[what]) c[what](a, b); }
  // A level is a map here.
  function mark() { return w.reached + 1; }
  var rejoined = false; // Back with a host who had dropped out: the same run, not a new one.
  function started() {
    if (rejoined) { rejoined = false; return; }
    stats('start', { level: mark(), resumed: !guest() && w.time > 5 || undefined, plus: w.plus || undefined }, function () { return { through: w.map === w.reached ? Math.floor(w.cleared / M.blocks.length * 10) * 10 : undefined }; });
    if (guest()) stats('event', 'played-online', { players: w.trucks.length });
  }
  var PARTS = ['map', 'maps', 'invite', 'crew', 'join', 'share', 'host', 'tow', 'together', 'plus', 'fresh', 'back', 'volume', 'leave', 'keys', 'go'];
  function show(what, title, note, main, parts) {
    page = what; $('versions').hidden = what !== 'menu' || !!net; $('title').textContent = title; $('note').textContent = note; $('go').textContent = main;
    PARTS.forEach(function (id) { $(id).hidden = parts.indexOf(id) < 0; });
    $('fresh').textContent = 'Start over'; $('fresh').sure = false; $('plus').textContent = 'New Game+'; $('plus').sure = false; $('back').textContent = 'Back';
    panel.hidden = false; panel.scrollTop = 0; stick = null; keys = {};
    if (!touch.matches || pad) (parts.indexOf('go') < 0 ? $('back') : $('go')).focus({ preventScroll: true });
  }
  function menu(note) {
    stats('end', 'left'); rejoined = false;
    V.close();
    if (net) { NET.close(); net = null; }
    try { if (/^#join-/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    state = 'menu'; root.classList.add('menu'); SOUND.quiet();
    var old = load(); w = old || fresh(); me = 1; cam.x = 1.5; cam.y = 3; fx = [];
    var begun = old && old.time > 5;
    show('menu', 'Trail Crew', note || (begun ? M.name + ': ' + old.cleared + ' of ' + M.blocks.length + ' blockages cleared, and ' + dollars(old.money) + ' in the till.' : 'Four old trail networks, and everything on them is blocked. It starts with one truck and your own two hands. Build a crew that can clear the lot.'),
      begun ? 'Keep going' : 'Start', ['go', 'together', 'leave', 'keys'].concat(finished(old) ? ['plus'] : [], begun ? ['fresh'] : []));
  }
  function play() {
    SOUND.wake();
    if (state === 'menu') { started(); SOUND.start(); shown = w.money; var t = mine(); if (t) { cam.x = t.x; cam.y = t.y; } said = {}; cardKey = ''; tipKey = ''; tipFor = 0; $('tip').hidden = true; $('shot').hidden = true; }
    state = 'playing'; root.classList.remove('menu'); panel.hidden = true; last = 0; owed = 0; page = '';
    if (touch.matches && web && root.requestFullscreen && !document.fullscreenElement) try { root.requestFullscreen().catch(function () {}); } catch (e) {}
    view.focus({ preventScroll: true });
  }
  function pause() {
    if (state !== 'playing' && !(state === 'paused' && page !== 'pause')) return;
    state = 'paused'; save(); if (!net) SOUND.quiet();
    var t = mine(), out = t && !t.tow && !M.inCamp(t.x, t.y);
    show('pause', net ? 'Still rolling' : 'Paused', (net ? 'The trails don’t stop while you’re playing together. ' : 'Your game is saved. ') + M.name + ': ' + w.cleared + ' of ' + M.blocks.length + ' blockages cleared. ' + found() + ' of ' + M.pictures + ' campsites open.', 'Keep driving',
      ['go', 'together', 'volume', 'leave', 'keys'].concat(out ? ['tow'] : [], net ? [] : ['fresh']));
    $('together').textContent = net ? 'Your crew' : 'Play together';
  }
  function chart() {
    if (state !== 'playing') return;
    state = 'paused'; if (!net) SOUND.quiet(); show('map', M.name, w.cleared + ' of ' + M.blocks.length + ' cleared, map ' + (w.map + 1) + ' of ' + M.names.length + shut(), 'Back to driving', ['map', 'go'].concat(w.reached && !guest() ? ['maps'] : [])); places(); sites(); sketch();
  }
  function found() { return Object.keys(w.found).length; }
  // What New Game+ still wants before it opens the next map, if the trails aren't what's in the way.
  function shut() {
    var n = w.waiting().length, next = M.names[w.map + 1];
    return n && w.cleared === M.blocks.length ? '. Build ' + (n > 1 ? 'both campsites' : 'the last campsite') + ' to level ' + S.LEVELS + (next ? ' to go on to ' + next : ' to finish') : '';
  }
  // Each campsite on this map: how far it's built, what it still sells, and a free tow there.
  var sitesKey = '';
  function sites() {
    var box = $('sites'), t = mine(), list = M.photos.map(function (p) {
      var n = w.found[p.id] || 0, buy = n ? w.toBuy(p.id) : 0;
      return { to: p.id, name: V.list[p.id].camp, done: n === S.LEVELS && !buy, small: (n ? 'Level ' + n + ' of ' + S.LEVELS : 'Not open yet') + (buy ? ' · ' + buy + ' to buy' : n === S.LEVELS ? ' · all built' : '') };
    });
    list.unshift({ to: 'home', name: 'Home camp', small: '' });
    list.forEach(function (o) { o.can = !!t && w.canHop(t, o.to); o.here = !!t && (o.to === 'home' ? M.inCamp(t.x, t.y) : w.atCamp(t) === o.to); });
    // Campsites left behind with work still to do.
    var left = Object.keys(S.CAMPS).filter(function (id) { var m = M.campMap[id], n = w.found[id] || 0; return m !== w.map && m <= w.reached && (n < S.LEVELS || w.toBuy(id)); }).map(function (id) { return V.list[id].camp + ' (' + M.names[M.campMap[id]] + ')'; });
    var key = JSON.stringify([list, left]);
    if (key === sitesKey && box.firstChild) return;
    sitesKey = key; box.textContent = '';
    list.forEach(function (o) {
      var b = document.createElement('button');
      b.type = 'button'; b.disabled = !o.can; b.className = o.done ? 'done' : '';
      b.append(document.createElement('strong'), document.createElement('small'), document.createElement('b'));
      b.children[0].textContent = o.name; b.children[1].textContent = o.small; b.children[2].textContent = o.here ? 'You’re here' : o.can ? 'Free tow' : '';
      b.addEventListener('click', function () { play(); ask('hop', o.to); });
      box.appendChild(b);
    });
    if (left.length) { var p = document.createElement('p'); p.textContent = 'Also unfinished: ' + left.join(', ') + '.'; box.appendChild(p); }
  }
  // Any map that's been opened can be gone back to, from camp or once it's clear.
  function places() {
    var box = $('maps'), t = mine(), free = t && (M.inCamp(t.x, t.y) || w.cleared === M.blocks.length); box.textContent = '';
    M.names.slice(0, w.reached + 1).forEach(function (n, i) { var b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.className = i === w.map ? '' : 'quiet'; b.disabled = i === w.map || !free; b.addEventListener('click', function () { travel(i); }); box.appendChild(b); });
    if (w.reached && !guest() && !free) $('note').textContent += '. Drive back to camp to change maps.';
  }
  function travel(i) { play(); ask('move', String(i)); }
  function mapped() {
    state = 'paused'; save(); if (!net) SOUND.quiet(); var n = M.names[w.map + 1], missed = M.photos.filter(function (p) { return !w.found[p.id]; }).length;
    show('mapped', M.name + ' is open!', 'All ' + M.blocks.length + ' blockages cleared, after ' + SHARE.clock(w.time) + '. Next is ' + n + '. Your money, upgrades and helpers come with you, what’s in the way is tougher, and it pays far more.' + (missed ? ' There’s still a campsite to open here.' : ''), 'Go to ' + n, ['go', 'back']); $('back').textContent = 'Stay a while';
  }
  function sketch() {
    var c = $('map').querySelector('canvas');
    var wide = $('map').clientWidth, high = Math.max(110, root.clientHeight - (root.clientHeight < 520 ? 190 : 270) - (w.reached && !guest() ? 54 : 0) - (root.clientHeight < 520 ? 0 : $('sites').offsetHeight)), size = Math.min(wide, high * 0.94, root.clientHeight < 520 && wide > high ? wide * 0.45 : wide); reach();
    c.style.width = size + 'px'; c.style.marginInline = 'auto'; c.width = size * dpr; c.height = size * 1.06 * dpr; D.chart(c, w, me);
  }
  function finish() {
    stats('end', 'won');
    state = 'over'; overAt = performance.now(); save(); finished(w); SOUND.quiet(); SOUND.won();
    show('over', 'Every trail is open!', 'It took ' + SHARE.clock(w.time) + '. You hauled ' + w.count.trips + (w.count.trips === 1 ? ' load, earned ' : ' loads, earned ') + dollars(w.count.earned) + ' and found ' + found() + ' of the ' + M.pictures + ' campsites.', 'Keep driving', ['share', 'go', 'leave'].concat(guest() ? [] : ['plus', 'fresh']));
    var c = document.createElement('canvas'); c.width = c.height = 675; D.chart(c, w, me);
    run = { time: w.time, earned: w.count.earned, photos: found(), trips: w.count.trips, tows: w.count.tows, crew: w.trucks.length, map: c };
    $('recap').textContent = SHARE.text(run).split('\n').slice(2, 4).join('\n');
    var now = run; photo = null; setTimeout(function () { if (run === now) photo = SHARE.picture(run); }, 300); // Ready before it's asked for: phones only share straight from a tap.
  }
  var run = null, photo = null;

  // ---------- What's offered, and what to do next ----------

  function reach() {
    var key = w.map + '/' + w.cleared + '/' + w.left.join('');
    if (key === reachKey && w.reach) return;
    reachKey = key; w.reach = w.left.map(function (n, i) { var b = M.blocks[i]; return n ? Math.min(w.home.from(b.e, b.s - 2).d, w.home.from(b.e, b.s + 2).d) : Infinity; });
    w.reach = w.reach.map(function (d) { return d < Infinity ? Math.max(1, d) : 0; });
  }
  function ask(what, arg) {
    if (state !== 'playing') return;
    SOUND.wake();
    if (guest()) { NET.send({ t: 'do', a: what, x: arg }); return; }
    if (!w.act(me, what, arg)) SOUND.no();
    cardKey = '';
  }
  // Late levels of the splitter and crusher raise prices, not speed.
  function level(u, level) { if (u.more && u.more[level]) return u.goods + ' pays +' + u.more[level] + '%'; if (u.says) return ''; var f = u.show || function (v) { return v; }; return u.tell + f(u.is[level]); }
  // What gets built for each upgrade. You pay to build it, and it pays you back.
  var SITES = { bed: 'Wagon barn', tank: 'Fuel shed', engine: 'Engine bay', tools: 'Tool forge', ram: 'Breaker shop', unload: 'Unloading ramp', grab: 'Loading dock', pump: 'Buried fuel tank', drums: 'Fuel drum racks', splitter: 'Splitter shed', crusher: 'Crusher shed', stand: 'Camp store', tents: 'Tent sites', helpers: 'Bunkhouse', rigs: 'Truck shed', pace: 'Graded camp road', skill: 'Training yard', god: 'Summit horn' };
  function offer(k) {
    var u = S.UP[k], l = w.up[k], cost = w.price(k), f = u.show || function (v) { return v; };
    if (cost && u.more && u.more[l + 1]) return { name: SITES[k], small: 'You get: ' + u.goods.toLowerCase() + ' pays ' + (u.more[l] ? '+' + u.more[l] + '% → ' : '') + '+' + u.more[l + 1] + '%', price: cost, act: ['buy', k] };
    return { name: SITES[k], small: !cost ? u.says ? 'All built' : level(u, l) : 'You get: ' + (u.says ? u.says[l].charAt(0).toLowerCase() + u.says[l].slice(1) : u.tell.charAt(0).toLowerCase() + u.tell.slice(1) + f(u.is[l]) + ' → ' + f(u.is[l + 1])), price: cost, most: !cost, act: ['buy', k] };
  }
  function playCard(id) { var n = w.found[id] + 1; return { name: 'Play level ' + n, small: V.list[id].game + ': ' + V.list[id].levels[n - 1].goal.toLowerCase(), act: ['visit', id] }; }
  function card() {
    var t = mine(), list = [], words = '', spot = t && w.atSpot(t), land = t && w.atLanding(t), p = t && w.partner(t);
    if (!t || t.tow) words = t ? 'The tow truck has you. Hold on.' : '';
    else if (t.out) { words = 'Out of gas. ' + (t.cargo.length ? 'A tow leaves half your load here on the trail.' : 'A tow takes you back to camp.') + (w.trucks.length > 1 ? ' A friend can also share theirs.' : ''); list.push({ name: 'Call a tow', act: ['tow'] }); if (w.atCamp(t)) list.push({ name: 'Free tow', small: 'Pick where on the trail map', act: ['chart'] }); }
    else if (spot) {
      var send = null;
      S.ORDER.forEach(function (k) {
        var u = S.UP[k], cost = w.price(k), from = w.campFor(k);
        if (u.spot !== spot || k === 'god' && !w.plus || /rigs|pace|skill/.test(k) && !w.up.helpers && w.sells(t, k)) return;
        if (cost && from && !w.sells(t, k)) {
          var need = w.needs(k), far = w.found[from] && M.campMap[from] !== w.map;
          if (far && need && w.canPlay(t, from)) send = from;
          list.push({ name: SITES[k], small: !w.found[from] ? 'Open ' + V.list[from].camp + (M.campMap[from] > w.map ? ', on a later map' : '') : need ? 'Needs ' + V.list[from].camp + ' level ' + need : 'Pay at ' + V.list[from].camp, locked: true, most: true });
          return;
        }
        list.push(offer(k));
      });
      // A campsite left behind can be played for from home.
      if (send && list.length < 4) list.push(playCard(send));
      if (spot === 'pump') words = 'The first ' + Math.round(w.stats.free) + ' of gas is free. After that it’s ' + S.GAS + '¢ each.';
      else if (spot === 'yard') words = t.cargo.length ? w.up.unload ? 'Unloading' : 'Throw it off a piece at a time.' : S.sum(w.raw) ? S.sum(w.raw) + ' waiting to be split and crushed' : 'Park here with a load to drop it off.';
      else if (spot === 'splitter' || spot === 'crusher') { var q = spot === 'crusher' ? 1 : 0, n = S.sum(w.raw.filter(function (c, k) { return k % 2 === q; })); words = n ? n + (q ? ' rocks to crush into gravel.' : ' logs to split into firewood.') + ' Work it by hand to go faster.' : q ? 'Crushes rock into gravel to sell.' : 'Splits logs into firewood to sell.'; }
      else if (spot === 'shop' && w.stats.god) words = 'Your Summit horn does all the breaking now, so there’s no need to buy more here.';
      else if (spot === 'stand') words = S.sum(w.ready) ? S.sum(w.ready) + ' for sale. Serve campers yourself to go faster.' : 'Campers buy firewood and gravel here.';
      else if (spot === 'bunk') { var h = w.helpers.filter(function (h) { return h.why === 'gas'; }).length; words = !w.up.helpers ? 'Helpers haul what’s left on the trails and at the landings.' : h ? 'Waiting for money to buy gas.' : w.up.skill > S.UP.skill.top ? 'Helpers haul, break things down and open the trails themselves. Between trips they speed up the camp.' : w.up.skill ? 'Helpers haul, and break things down to the last piece. The last piece is yours. Between trips they speed up the camp.' : 'Helpers haul anything that pays for its gas. Between trips they speed up the camp.'; }
    } else if (w.atCamp(t)) {
      var id = w.atCamp(t), v = V.list[id], stars = w.found[id] || 0;
      if (!stars) {
        words = v.camp + ' campsite. To open it, play ' + v.game + ': ' + v.levels[0].goal.toLowerCase() + '. About 4 minutes.';
        list.push({ name: 'Play ' + v.game, small: 'Opens this campsite', act: ['visit', id] });
      } else {
        words = v.camp + ', level ' + stars + ' of ' + S.LEVELS + '. Pay to build up the campsite, and you get better. Gas here too.';
        Object.keys(S.CAMPS[id]).forEach(function (k) {
          if (list.length > 1 || w.campFor(k) !== id) return;
          var need = w.needs(k);
          list.push(need ? { name: SITES[k], small: 'Needs level ' + need, locked: true, most: true } : offer(k));
        });
        if (stars < S.LEVELS) list.push(playCard(id));
        if (kept(id)) list.push({ name: 'Your picture', small: 'From ' + v.game, act: ['look', id] });
      }
      if (list.length < 4) list.push({ name: 'Free tow', small: 'To camp or a campsite', act: ['chart'] });
    } else if (land) {
      var name = M.landings[land.id - 1].name, there = S.sum(land.n);
      words = name + (there ? ': ' + there + ' waiting. ' : '. ') + (w.up.helpers ? 'Helpers haul from here.' : 'Leave a load here and come back for it, or hire a helper to.') + (w.stats.drums ? ' Gas is ' + S.GAS + '¢ each.' : '');
      if (t.cargo.length) list.push({ name: 'Leave load', small: t.cargo.length + (t.cargo.length > 1 ? ' pieces' : ' piece'), act: ['drop'] });
      if (there && t.cargo.length < w.stats.bed) list.push({ name: 'Load up', small: 'Room for ' + (w.stats.bed - t.cargo.length), act: ['take'] });
    }
    if (p && list.length < 4 && !t.out) list.push(p.out ? { name: 'Share gas', small: 'Half of yours', act: ['gas'] } : { name: 'Hand over load', small: p.o.helper ? 'To your helper' : 'To ' + (p.o.name || 'your friend'), act: ['give'] });
    var key = pad + words + JSON.stringify(list) + list.map(function (o) { return o.price > w.money ? 0 : 1; }).join('');
    if (key === cardKey) return;
    cardKey = key; offers = list; var box = $('card'), had = document.activeElement && box.contains(document.activeElement) ? [].indexOf.call(box.lastElementChild.children, document.activeElement) : -1;
    box.hidden = !words && !list.length; box.firstElementChild.textContent = words;
    var div = box.lastElementChild, old = div.children, on = pad ? buttons(list) : [];
    list.forEach(function (o, i) {
      var b = old[i] || document.createElement('button');
      if (!old[i]) { b.type = 'button'; b.append(document.createElement('strong'), document.createElement('small'), document.createElement('b')); b.addEventListener('click', function () { press(i); }); div.appendChild(b); }
      b.children[0].textContent = o.name; b.children[1].textContent = o.small || ''; b.children[2].textContent = o.price ? dollars(o.price) : o.most && !o.locked ? '✓' : '';
      b.dataset.pad = pad && !o.most ? PADS[pad][on[i]] : ''; b.className = o.most ? 'most' : o.price ? o.price > w.money ? 'poor quiet' : 'buy' : ''; b.disabled = !!o.most; b.setAttribute('aria-disabled', o.price > w.money);
    });
    while (old.length > list.length) old[old.length - 1].remove();
    if (had >= 0 && !box.contains(document.activeElement)) view.focus({ preventScroll: true });
  }
  function press(i) { var o = offers[i]; if (!o || o.most) return; if (o.price > w.money) { SOUND.no(); tip('You need ' + dollars(o.price - w.money + 99) + ' more for that.', 2.5); return; } if (o.act[0] === 'visit') visit(o.act[1]); else if (o.act[0] === 'look') look(o.act[1]); else if (o.act[0] === 'chart') chart(); else ask(o.act[0], o.act[1]); }

  // ---------- Campgrounds ----------

  function kept(id) { try { return localStorage.getItem(KEY + '-pic-' + id); } catch (e) { return null; } }
  function back() { state = 'playing'; last = 0; owed = 0; cardKey = ''; keys = {}; stick = null; SOUND.start(); view.focus({ preventScroll: true }); }
  function look(id) { state = 'visit'; SOUND.quiet(); V.show(id, w.found[id], kept(id), back); }
  // A level of another game at a campsite. If it can be played together, the crew joins whoever starts it.
  var trip = null; // the crew's level we're in, when it's shared
  function visit(id) {
    if (state !== 'playing') return;
    var n = (w.found[id] || 0) + 1, crew = null;
    if (V.list[id].crew && net && (guest() || Object.keys(net.ids).length)) {
      trip = { lead: true };
      crew = { ready: function (code) { NET.send({ t: 'visit', what: 'start', id: id, n: n, code: code }); tip('Your crew is joining. Press Start when everyone’s in.', 6); }, count: function (c) { NET.send({ t: 'visit', what: 'count', c: c }); } };
    }
    playLevel(id, n, crew);
  }
  function playLevel(id, n, crew) {
    save(); state = 'visit'; keys = {}; stick = null; SOUND.quiet();
    var lead = trip && trip.lead, follow = crew && crew.join;
    function camp(what) { if (!follow) stats('event', 'camp-' + what, { camp: id, level: n }); }
    camp('started');
    V.open(id, n, SOUND.muted(), function (shot) {
      var url = V.picture(id, n, shot, me, D.portrait); camp('done');
      try { localStorage.setItem(KEY + '-pic-' + id, url); } catch (e) {}
      // Whoever started it is at the campsite, so the level counts once, through them.
      if (lead) NET.send({ t: 'visit', what: 'done' });
      if (!follow) { if (guest()) NET.send({ t: 'do', a: 'unlock', x: id }); else w.act(me, 'unlock', id); }
      trip = null; save(); V.show(id, n, url, back);
    }, function () { camp('left'); if (lead) NET.send({ t: 'visit', what: 'end' }); trip = null; back(); }, crew);
  }
  // News of a crew mate's level. Nothing in it is taken on trust.
  function hearVisit(m) {
    if (m.what === 'start') {
      var v = Object.prototype.hasOwnProperty.call(V.list, m.id) && V.list[m.id];
      if (!v || !v.crew || !(m.n === 1 || m.n === 2 || m.n === 3) || !/^[A-Z]{6}$/.test(m.code) || state !== 'playing' && state !== 'paused') return;
      if (state === 'paused') play();
      trip = { lead: false };
      playLevel(m.id, m.n, { join: m.code });
    } else if (trip && !trip.lead) {
      if (m.what === 'count') V.count(Math.max(0, Math.min(99, m.c | 0)));
      else if (m.what === 'done') V.finish();
      else if (m.what === 'end') { V.close(); trip = null; back(); }
    }
  }

  function tip(words, time) { $('tip').textContent = words; $('tip').hidden = !words; tipFor = time || 0; tipKey = words; }
  // One line of help and an arrow, only when there's something worth saying.
  function next() {
    var t = mine(), c = w.count, camp, arrow = null, words = '';
    if (!t || t.tow || t.out) return { words: '' };
    camp = M.inCamp(t.x, t.y); reach();
    function home(x, y, to) { if (camp || M.inCamp(t.x, t.y)) return { x: x, y: y }; var n = M.nearest(t.x, t.y), legs = (to || w.home).path(n.e, n.s); if (!legs || S.length(legs) < 4) return { x: x, y: y }; return S.onPath(legs, 4); }
    var yard = M.spots.yard, spent = c.spent > 0, fuel = w.toFuel(t.x, t.y), need = fuel.d;
    var key = pad ? PADS[pad][6] : touch.matches ? 'the big button' : 'Space', early = !w.map && c.trips < 4, task = w.task(t), hut = !w.map && !camp ? null : w.atSpot(t);
    if (!w.map && !w.cleared && !c.trips && !S.sum(w.raw)) {
      if (task === 'break') words = c.made[0] ? 'Keep going. ' + w.left[0] + ' to break off.' : 'Press ' + key + ' to swing. Hit again as the rings meet: clean hits count far more.';
      else if (t.cargo.length >= w.stats.bed) { words = 'That’s all it holds. Take it back to camp.'; arrow = home(yard[0], yard[1]); }
      else { words = pad ? 'Left stick to drive. Head for the fallen tree.' : touch.matches ? 'Drag anywhere to drive. Head for the fallen tree.' : 'W A S D to drive, or hold the mouse. Head for the fallen tree.'; arrow = camp && t.y > -5 ? { x: 0, y: -9 } : M.blocks[0]; }
    } else if (!camp && task === 'load' && !w.up.grab && early) words = 'Press ' + key + ' to load each piece.';
    else if (camp && t.cargo.length && !w.up.unload) { words = hut === 'yard' ? early ? 'Press ' + key + ' to throw each piece off.' : '' : 'Park in Unload.'; if (hut !== 'yard') arrow = { x: yard[0], y: yard[1] }; }
    else if (camp && early && !spent && S.sum(w.raw) && !S.sum(w.ready)) { words = hut === 'splitter' ? 'Split them by hand. Find the beat.' : 'Logs sell once they’re split. Park at the Splitter.'; if (hut !== 'splitter') arrow = { x: M.spots.splitter[0], y: M.spots.splitter[1] }; }
    else if (camp && early && !spent && S.sum(w.ready) && w.money < 2000) { words = hut === 'stand' ? 'Serve the campers. Keep the beat.' : 'Firewood’s ready. Sell it at the Stand.'; if (hut !== 'stand') arrow = { x: M.spots.stand[0], y: M.spots.stand[1] }; }
    else if (!spent && w.money >= 2000 && c.trips < 14) { words = 'You can afford better tools. Park at Tools.'; arrow = home(M.spots.shop[0], M.spots.shop[1]); if (hut === 'shop') { words = 'Pick one.'; arrow = null; } }
    else if (c.trips < 3 && camp && t.gas < w.stats.free - 8) { words = 'Fill up before you go. This much gas is free.'; arrow = { x: M.spots.pump[0], y: M.spots.pump[1] }; }
    else if (!camp && need > 0 && t.gas < need * 1.12 + 5) { var camped = fuel.field !== w.home; words = t.gas < need ? 'You might not make it back.' : camped ? 'Low on gas. A campsite is closest.' : 'Low on gas. Head back now.'; arrow = home(0, -6, fuel.field); arrow.color = '#A3352A'; if (!said.low) { said.low = 1; SOUND.full(); } }
    else if (!camp && t.cargo.length >= w.stats.bed) { words = c.trips < 8 && task !== 'break' ? 'Your truck is full. Take it home.' : ''; arrow = home(yard[0], yard[1]); }
    else if (camp && shut()) words = shut().slice(2) + '.';
    else if (camp && !w.won && !w.plus && !w.reach.some(function (d) { return d && d * 2 * w.stats.use < w.stats.tank - 6; }) && t.gas > w.stats.free * 0.8) words = 'Everything still in the way is a long drive out. A bigger tank gets you there and back.';
    else if (w.won && state === 'playing') words = '';
    if (camp) said.low = 0;
    return { words: words, arrow: arrow };
  }
  function pic(i) {
    var p = M.photos[i], box = $('shot'); D.photo(box.children[0], i);
    box.children[1].textContent = p.name; box.children[2].textContent = '+' + dollars(p.pay * 100) + '. ' + p.perk + '.'; box.hidden = true; void box.offsetWidth; box.hidden = false; shotFor = 6;
  }

  // ---------- Working by hand ----------

  var JOBS = { 'break': ['Chop', 'Smash'], load: 'Load', unload: 'Unload', split: 'Split', crush: 'Crush', sell: 'Sell' };
  function onBeat() { var g = clock - swungAt; return g >= S.BEAT.from && g <= S.BEAT.to; }
  // One press of the work button. Answers whether there was anything to do.
  function work() {
    var t = mine(), what = state === 'playing' && t && w.task(t);
    if (!what) return state === 'playing' && !!t && !!resting(t); // Space mustn't go on to buy something.
    SOUND.wake();
    if (what === 'load' || what === 'unload') { carry(); return true; }
    if (clock - swungAt < S.BEAT.rest) return true;
    var arg = onBeat() ? 'clean' : ''; swungAt = clock;
    if (guest()) NET.send({ t: 'do', a: 'swing', x: arg }); else w.act(me, 'swing', arg);
    return true;
  }
  function carry() { if (state !== 'playing') return; SOUND.wake(); if (guest()) NET.send({ t: 'do', a: 'load' }); else w.act(me, 'load'); }
  // At the yard, saw, crusher and stand the button stays when the work runs out, so a thumb still hammering it
  // can't land on an upgrade that slid into its place.
  var RESTS = { yard: 'unload', splitter: 'split', crusher: 'crush', stand: 'sell' };
  function resting(t) { return !t.tow && !w.task(t) && RESTS[w.atSpot(t)] || ''; }
  function hands(t) {
    var what = w.task(t), rest = resting(t), b = $('work'), l = $('lift'), n = rest ? 'All done' : JOBS[what], extra = what === 'break' && !w.up.grab && !!w.loose(t);
    if (what === 'break') n = n[M.blocks[w.beside(t)].kind % 2];
    if (b.hidden !== !(what || rest)) b.hidden = !(what || rest);
    if (b.classList.contains('done') !== !!rest) { b.classList.toggle('done', !!rest); b.setAttribute('aria-disabled', !!rest); } if (l.hidden !== !extra) l.hidden = !extra;
    if (n && b.firstElementChild.textContent !== n) b.firstElementChild.textContent = n;
    var on = !!what && !/load/.test(what) && onBeat(); if (b.classList.contains('beat') !== on) b.classList.toggle('beat', on);
    var k = pad ? PADS[pad][6] : 'Space'; if (b.lastElementChild.textContent !== k) { b.lastElementChild.textContent = k; l.lastElementChild.textContent = pad ? PADS[pad][7] : 'E'; }
  }
  function ring() {
    var t = mine(), what = state === 'playing' && t && w.task(t); if (!what || /load/.test(what)) return null;
    var i = what === 'break' ? w.beside(t) : -1, at = i < 0 ? M.spots[w.atSpot(t)] : null;
    return i < 0 ? { x: at[0], y: at[1], r: 1.15, gap: clock - swungAt } : { x: M.blocks[i].x, y: M.blocks[i].y, r: 1.25, gap: clock - swungAt, n: w.left[i] };
  }

  // ---------- News from the rules ----------

  function word(x, y, text, color, size) { if (fx.length < 260) fx.push({ type: 'word', x: x, y: y, text: text, color: color, size: size, age: 0, life: 1.3 }); }
  function puff(x, y, n, spread, color) { while (n-- && fx.length < 260) fx.push({ type: 'puff', x: x + (Math.random() - 0.5) * spread, y: y + (Math.random() - 0.5) * spread, r: 5 + Math.random() * 7, up: 0.3 + Math.random() * 0.8, color: color, age: 0, life: 0.6 + Math.random() * 0.5 }); }
  function chips(x, y, n, color) { while (n-- && fx.length < 260) { var a = Math.random() * 6.3, d = 0.5 + Math.random() * 1.3; fx.push({ type: 'chip', x: x, y: y, dx: Math.cos(a) * d, dy: Math.sin(a) * d, color: color, age: 0, life: 0.45 + Math.random() * 0.25 }); } }
  var bill = 0, billFor = 0;
  function news(list) {
    list.forEach(function (e) {
      var self = !e.who || e.who === me, close = e.x === undefined || Math.abs(e.x - cam.x) < 14 && Math.abs(e.y - cam.y) < 20;
      if (e.type === 'chip') { if (close) { SOUND.chip(!(e.kind % 2)); chips(e.x, e.y, 5, D.LOOK[e.kind][1]); } }
      else if (e.type === 'swing') {
        if (e.who !== me && !close) return;
        var wood = e.what === 'break' ? !(M.blocks[e.i] && M.blocks[e.i].kind % 2) : e.what !== 'crush';
        if (e.clean) SOUND.clean(wood, e.streak); else SOUND.swing(wood);
        if (e.what !== 'sell') chips(e.x, e.y, e.clean ? 9 : 3, e.what === 'break' && M.blocks[e.i] ? D.LOOK[M.blocks[e.i].kind][1] : wood ? '#93603A' : '#8FA3AB');
        if (e.clean && e.who === me && e.streak > 1) word(e.x + 1.4, e.y - 0.6, e.streak >= S.BEAT.most ? 'Max!' : '×' + (S.BEAT.clean * (1 + e.streak * S.BEAT.each)).toFixed(1), '#E0A23A');
      }
      else if (e.type === 'moved') { stats('reach', { level: mark() }); reachKey = ''; cardKey = ''; fx = []; swungAt = -9; var t0 = mine(); if (t0) { cam.x = t0.x; cam.y = t0.y; } tip('Welcome to ' + M.name + '.', 4); SOUND.open(); save(); }
      else if (e.type === 'mapped') { SOUND.won(); save(); if (guest()) tip('Every trail here is open! The host picks when to move on.', 8); else askedMap = clock + 1.6; }
      else if (e.type === 'move') { if (close) { if (e.kind !== undefined) fx.push({ type: 'fly', x: e.x, y: e.y, u: e.u, v: e.v, kind: e.kind, age: 0, life: 0.26 }); SOUND.load(); } }
      else if (e.type === 'unload') { if (close) { SOUND.unload(!(e.kind % 2)); fx.push({ type: 'fly', x: e.x, y: e.y, u: -5.8, v: e.kind % 2 ? -3 : -4.9, kind: e.kind, age: 0, life: 0.3 }); } }
      else if (e.type === 'sold') { bill += e.cents; if (Math.abs(cam.x) < 13 && cam.y > -16) SOUND.sold(); }
      else if (e.type === 'open') { SOUND.open(); puff(e.x, e.y, 22, 3); if (close) shake = 1; if (w.cleared === M.blocks.length && shut()) tip(shut().slice(2) + '.', 8); else if (w.cleared < M.blocks.length) tip(w.cleared === 1 ? 'That trail is open for good.' : 'Trail open. ' + w.cleared + ' of ' + M.blocks.length + '.', 3); save(); }
      else if (e.type === 'photo') { SOUND.photo(); pic(e.i); save(); }
      else if (e.type === 'stars') { SOUND.photo(); tip(V.list[e.camp].camp + ' is level ' + e.n + '. There’s more to build there.', 4); save(); }
      else if (e.type === 'hop') { if (self) { var th = mine(); if (th) { cam.x = th.x; cam.y = th.y; } cardKey = ''; SOUND.wake(); } }
      else if (e.type === 'bought') { if (!guest()) stats('event', 'upgraded', { what: e.id }); SOUND.buy(); var u = S.UP[e.id], s = M.spots[u.spot] || [mine().x, mine().y]; word(s[0], s[1] - 0.4, SITES[e.id] + '!'); puff(s[0], s[1], 12, 2.6); save(); }
      else if (e.type === 'hired') { if (e.cents) word(e.x, e.y, '−' + dollars(e.cents + 99) + ' gas'); }
      else if (e.type === 'gas') { word(e.x, e.y, '+' + e.n + ' gas'); SOUND.gas(); }
      else if (!self) return;
      else if (e.type === 'full') { SOUND.full(); var t = mine(); if (t) word(t.x, t.y - 0.4, 'Full'); }
      else if (e.type === 'out') SOUND.out();
      else if (e.type === 'tow') { SOUND.tow(); if (e.n) tip(e.n + (e.n > 1 ? ' pieces are' : ' piece is') + ' still on the trail where you stopped.', 5); }
      else if (e.type === 'towed') SOUND.gas();
      else if (e.type === 'won') setTimeout(function () { if (state === 'playing' || state === 'paused') finish(); }, 1600);
    });
  }

  // ---------- Frame loop ----------

  function steer(t) {
    var x = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0), y = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0), n = 1;
    if (stick) { x = stick.x - stick.ax; y = stick.y - stick.ay; n = Math.min(1, Math.max(0, Math.hypot(x, y) - 6) / 34); }
    else if (!x && !y && lean.n) { x = lean.x; y = lean.y; n = lean.n; }
    // The ground is seen at a slant, so up and down on the screen covers more of it.
    y /= D.R; var l = Math.hypot(x, y);
    if (state !== 'playing' || !l) { t.ix = t.iy = 0; return; }
    t.ix = x / l * n; t.iy = y / l * n;
  }
  function advance(dt) {
    var t = mine();
    if (guest()) { if (t) follow(t, dt); return; }
    if (t) steer(t);
    owed = Math.min(owed + dt, 0.25);
    while (owed >= STEP) { w.step(STEP); owed -= STEP; }
    var list = w.events.splice(0);
    if (net) pass(list, dt);
    if (list.length) news(list);
  }
  function tick(now) {
    var dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now; requestAnimationFrame(tick);
    if (!w) return;
    readPads(dt);
    var looking = state === 'paused' && page === 'map';
    if (state === 'playing' || looking || net) advance(dt);
    if (state !== 'paused' || net) { clock += dt; effects(dt); }
    if (looking && (mapWait -= dt) <= 0) { mapWait = 0.1; reach(); sites(); D.chart($('map').querySelector('canvas'), w, me); }
    if (askedMap && clock > askedMap && state === 'playing') { askedMap = 0; mapped(); }
    if (state === 'playing') { hud(dt); saved += dt; if (saved > 4) save(); }
    if (state !== 'over' && state !== 'visit' && !(state === 'paused' && !net && page && painted)) paint(dt);
    painted = state === 'paused';
  }
  var painted = false;
  function effects(dt) {
    fx = fx.filter(function (f) { return (f.age += dt) < f.life; });
    shake = Math.max(0, shake - dt * 3.5);
    if (state === 'menu') return;
    w.trucks.forEach(function (t) {
      var v = Math.hypot(t.vx, t.vy), top = w.stats.engine;
      if ((v > 1.5 || t.tow) && Math.random() < dt * (t.tow ? 20 : 4 + v * 1.6)) puff(t.x - Math.cos(t.a) * 0.8, t.y - Math.sin(t.a) * 0.8, 1, 0.4);
      if (t.hit >= 0 && w.left[t.hit]) { var b = M.blocks[t.hit]; if (t.id === me || Math.hypot(b.x - cam.x, b.y - cam.y) < 9) SOUND.hit(!(b.kind % 2)); if (Math.random() < dt * 16) chips((b.x * 2 + t.x) / 3, (b.y * 2 + t.y) / 3, 1, D.LOOK[b.kind][Math.random() < 0.5 ? 0 : 1]); }
      if (t.filling && t.id === me) SOUND.gas();
      if (t.id === me) SOUND.frame(t.tow ? 0.7 : Math.min(1, v / top), D.zone(t.x, t.y) === 2);
    });
    billFor -= dt;
    if (bill && billFor <= 0) { word(M.spots.stand[0] + 3.2, M.spots.stand[1] - 1.4, '+' + dollars(bill)); bill = 0; billFor = 0.55; }
  }
  function text(id, v) { if ($(id).textContent !== String(v)) $(id).textContent = v; }
  function width(q, v) { v = Math.round(Math.max(0, Math.min(1, v)) * 1000) / 10 + '%'; if (q.style.width !== v) q.style.width = v; }
  function hud(dt) {
    var t = mine(), gas = $('gas'), box = $('load');
    if (!t) return;
    shown += (w.money - shown) * Math.min(1, dt * 9); if (Math.abs(shown - w.money) < 60) shown = w.money;
    text('money', dollars(shown)); $('money').classList.toggle('big', dollars(shown).length > 9); text('done', w.cleared + '/' + M.blocks.length + ' ' + M.name);
    var need = w.toFuel(t.x, t.y).d, camp = M.inCamp(t.x, t.y), low = !camp && t.gas < need * 1.12 + 5, bar = gas.children[1], b = gas.lastElementChild;
    width(bar.children[0], t.gas / w.stats.tank); bar.children[1].hidden = camp || need === Infinity; bar.children[1].style.left = Math.min(100, need / w.stats.tank * 100) + '%';
    if (gas.classList.contains('low') !== low) gas.classList.toggle('low', low);
    var g = String(Math.ceil(t.gas)); if (b.textContent !== g) b.textContent = g;
    width(box.children[1].children[0], t.cargo.length / w.stats.bed); g = t.cargo.length + '/' + w.stats.bed; b = box.lastElementChild; if (b.textContent !== g) b.textContent = g;
    box.classList.toggle('full', t.cargo.length >= w.stats.bed);
    card(); hands(t);
    if (shotFor > 0 && (shotFor -= dt) <= 0) $('shot').hidden = true;
    if (tipFor > 0 && (tipFor -= dt) <= 0) tip('');
    var n = next(); aim = n.arrow;
    if (tipFor <= 0 && n.words !== tipKey) tip(n.words);
    if (shotFor > 0 !== $('tip').classList.contains('sr')) $('tip').classList.toggle('sr', shotFor > 0); // The picture takes its place.
  }
  var aim = null;
  function paint(dt) {
    var t = mine(), W = view.width, HH = view.height;
    if (t && state !== 'menu') {
      var k = Math.min(1, dt * 5);
      cam.x += (t.x + t.vx * 0.25 - cam.x) * k; cam.y += (t.y + t.vy * 0.25 - cam.y) * k;
      if (Math.abs(cam.x - t.x) + Math.abs(cam.y - t.y) > 40) { cam.x = t.x; cam.y = t.y; }
    }
    hits = {}; w.trucks.forEach(function (q) { if (q.hit >= 0) hits[q.hit] = 1; });
    D.scene(ctx, w, { x: cam.x, y: cam.y, k: zoom * dpr, w: W, h: HH }, { time: clock, still: still.matches, me: state === 'menu' ? 0 : me, spot: state !== 'menu' && t ? w.atSpot(t) : '', hits: hits, ring: ring(), fx: fx, arrow: state === 'playing' ? aim : null, names: !!net, dpr: dpr, shake: still.matches ? 0 : Math.sin(clock * 70) * 5 * shake * dpr });
    if (stick && state === 'playing') {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); var x = stick.x - stick.ax, y = stick.y - stick.ay, l = Math.hypot(x, y), m = l > 40 ? 40 / l : 1;
      ctx.globalAlpha = 0.85; ctx.lineWidth = 3; ctx.strokeStyle = '#22333F'; ctx.fillStyle = 'rgba(243,230,203,.35)'; ctx.beginPath(); ctx.arc(stick.ax, stick.ay, 46, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#22333F'; ctx.beginPath(); ctx.arc(stick.ax + x * m, stick.ay + y * m, 20, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
    }
  }
  function resize() {
    var W = root.clientWidth, HH = root.clientHeight;
    if (!W || !HH) return;
    dpr = Math.min(2, window.devicePixelRatio || 1); view.width = Math.round(W * dpr); view.height = Math.round(HH * dpr);
    zoom = Math.max(0.78, Math.min(1.9, Math.sqrt(W * HH) / 610));
    if (page === 'map') sketch();
    painted = false;
  }

  // ---------- Playing together ----------
  // One device hosts: the world is theirs, and it's saved on their device. It decides everything about cargo, money
  // and what's in the way. Everyone else only drives their own truck, says where it is, and asks for things.

  var WHY = {
    service: 'Couldn’t reach the service that connects players. Check your connection and try again.',
    nobody: 'No game has that code. Check it with whoever is hosting.',
    unreachable: 'Couldn’t connect to that game. Some mobile, work and school networks block direct connections, so try another network.',
    full: 'That crew is full.', ended: 'The host ended the game.', version: 'You have different versions of the game. Both of you: reload the page.', gone: 'The connection to the host was lost.'
  };
  function together(note) {
    if (state === 'playing') state = 'paused';
    if (!web) { show('together', 'Play together', 'This preview can’t connect devices. Playing together works once the game is on the website.', '', ['back']); return; }
    if (net && net.host) { crew(); return; }
    if (guest()) { show('together', 'Your crew', 'You’re on a friend’s trails. The money, the camp and what gets cleared are saved on their device.', '', ['crew', 'back']); people(); return; }
    show('together', 'Play together', note || 'Up to four trucks on the same trails, sharing one camp and one till. Hand loads from truck to truck and make a chain down the trail. Your devices connect directly, so only play with people you know.', '', ['host', 'join', 'back']);
  }
  function crew() {
    show('together', 'Invite friends', net.code ? 'Send them the link, or tell them the code. They can join at any time while you’re in the game.' : 'Setting up. One moment.', '', ['crew', 'back'].concat(net.code ? ['invite'] : []));
    if (net.code) { $('code').textContent = net.code; $('copy').hidden = !NET.link(); }
    people();
  }
  function people() {
    if (page !== 'together' || !net) return;
    var ul = $('crew'); ul.textContent = '';
    w.trucks.forEach(function (t) { var li = document.createElement('li'), dot = document.createElement('i'); dot.style.background = D.PAINTS[(t.id - 1) % 4][0]; li.append(dot, D.PAINTS[(t.id - 1) % 4][1] + (t.id === me ? ' (you)' : t.id === 1 ? ' (host)' : '')); ul.appendChild(li); });
  }
  function nick(id) { return D.PAINTS[(id - 1) % 4][1]; }

  function hostGame(was) {
    if (state === 'menu') { play(); state = 'paused'; }
    net = { host: true, ids: {}, sent: {}, out: [], wait: 0, code: '' }; mine().name = nick(1); crew();
    NET.host({
      ready: function (code) { net.code = code; if (page === 'together') crew(); },
      lost: function (why) { endNet(); if (page === 'together') together(WHY[why]); else tip(WHY[why], 6); },
      joined: function (id) {
        for (var n = 2; w.truck(n); n++);
        var t = w.join(n, nick(n)); t.remote = true; net.ids[id] = n; w.changed();
        if (w.trucks.length > (net.most || 1)) { net.most = w.trucks.length; stats('event', 'played-online', { players: net.most }); }
        NET.tell(id, { t: 'welcome', you: n, all: w.save() });
        tip(nick(n) + ' joined your crew.', 4); SOUND.buy(); people();
      },
      left: function (id) { var n = net.ids[id]; delete net.ids[id]; if (!n) return; w.leave(n); tip(nick(n) + ' left. Their load stays with the crew.', 5); people(); save(); },
      aside: function (id, away) { var n = net.ids[id]; if (n && away) tip(nick(n) + ' has stepped away.', 3); },
      message: function (id, m) {
        var n = net.ids[id]; if (!n) return;
        if (m.t === 'at') w.report(n, m);
        else if (m.t === 'visit') { NET.send(m, id); hearVisit(m); }
        else if (m.t === 'do' && typeof m.a === 'string') w.act(n, m.a, typeof m.x === 'string' ? m.x : undefined);
      }
    }, was);
  }
  function endNet() { NET.close(); if (net && net.host) w.trucks.slice().forEach(function (t) { if (t.id !== 1) w.leave(t.id); }); net = null; }

  // Ten times a second the host sends whatever has changed, in whole parts, so nobody can drift out of step.
  var ALWAYS = ['map', 'reached', 'found', 'money', 'up', 'left', 'photos', 'raw', 'ready', 'piles', 'count', 'won', 'time'];
  function round(v) { return Math.round(v * 100) / 100; }
  function trim(t) { return { id: t.id, name: t.name, x: round(t.x), y: round(t.y), a: round(t.a), vx: round(t.vx || 0), vy: round(t.vy || 0), gas: Math.round(t.gas * 10) / 10, cargo: t.cargo, out: t.out, tow: t.tow ? 1 : 0, warp: t.warp, hit: t.hit, lifted: t.lifted, filling: t.filling, moving: t.moving, helper: t.helper, why: t.why }; }
  function pass(list, dt) {
    list.forEach(function (e) { if (net.out.length < 80) net.out.push(e); });
    net.wait -= dt;
    if (net.wait > 0) return;
    net.wait = 0.1;
    var p = {}, any = false;
    function put(k, v) { var s = JSON.stringify(v); if (net.sent[k] !== s) { net.sent[k] = s; p[k] = v; any = true; } }
    ALWAYS.forEach(function (k) { put(k, k === 'time' ? Math.floor(w.time) : w[k]); }); put('trucks', w.trucks.map(trim)); put('helpers', w.helpers.map(trim));
    if (any || net.out.length) NET.send({ t: 'news', p: p, e: net.out }); net.out = [];
  }

  function joinGame(code) {
    code = NET.clean(code);
    if (code.length < 6) { together('The code is six letters.'); $('join-code').focus(); return; }
    if (net) endNet();
    if (state !== 'menu') { save(); stats('end', 'left'); }
    show('joining', 'Joining ' + code, 'Looking for the game.', '', ['back']);
    try { history.replaceState(null, '', location.pathname + location.search + '#join-' + code); } catch (e) {}
    net = { host: false, code: code, wait: 0 };
    NET.join(code, {
      // A host whose page is reloading usually comes back, so wait for them.
      lost: function (why) { if (why === 'gone') { rejoined = true; state = 'menu'; root.classList.add('menu'); joinGame(code); $('note').textContent = 'Lost the host. Waiting for them to come back.'; return; } net = null; menu(); together(WHY[why] || WHY.unreachable); $('join-code').value = code; },
      missing: function () { if (page === 'joining') $('note').textContent = 'Waiting for the host, who may have switched apps to send the link. You’ll join as soon as they’re back in the game.'; },
      stale: function () { if (page === 'joining') $('note').textContent = WHY.version; },
      aside: function (id, away) { tip(away ? 'The host has stepped away, so everything waits for them.' : '', away ? 60 : 0); },
      message: function (id, m) {
        if (m.t === 'welcome') { w = new S.World(m.all); me = m.you; fx = []; state = 'menu'; play(); tip('You’re driving the ' + nick(me).toLowerCase() + ' truck.', 4); }
        else if (m.t === 'news' && w && me) hear(m);
        else if (m.t === 'visit' && w && me) hearVisit(m);
      }
    });
  }
  function hear(m) {
    var p = m.p || {}, was = mine();
    if (p.map !== undefined && p.left) { M.use(p.map); reachKey = ''; }
    ALWAYS.forEach(function (k) { if (p[k] !== undefined) w[k] = p[k]; });
    if (p.up || p.left || p.photos) w.changed();
    if (p.trucks) {
      w.trucks = p.trucks.map(function (n) {
        var o = w.truck(n.id);
        if (!o) return n;
        // My own truck is where I drove it, unless the host has moved it.
        if (n.id === me && was && n.warp === was.warp && !n.tow) { n.x = was.x; n.y = was.y; n.a = was.a; n.vx = was.vx; n.vy = was.vy; }
        else if ((n.id !== me || n.tow) && Math.hypot(n.x - o.x, n.y - o.y) < 6) glide(n, o);
        return n;
      }); people();
    }
    if (p.helpers) { var had = w.helpers; w.helpers = p.helpers.map(function (n) { var o = had.filter(function (h) { return h.id === n.id; })[0]; if (o && Math.hypot(n.x - o.x, n.y - o.y) < 6) glide(n, o); return n; }); }
    if (Array.isArray(m.e)) news(m.e);
  }
  function glide(n, o) { n.tx = n.x; n.ty = n.y; n.ta = n.a; n.x = o.x; n.y = o.y; n.a = o.a; }
  function follow(t, dt) {
    var k = Math.min(1, dt * 11);
    w.trucks.concat(w.helpers).forEach(function (o) {
      if (o.tx === undefined || o === t && !t.tow) return;
      o.x += (o.tx - o.x) * k; o.y += (o.ty - o.y) * k; o.a += Math.atan2(Math.sin(o.ta - o.a), Math.cos(o.ta - o.a)) * k;
    });
    steer(t);
    owed = Math.min(owed + dt, 0.25);
    while (owed >= STEP) { owed -= STEP; if (!t.tow) { var gone = w.drive(t, STEP); if (!M.inCamp(t.x, t.y)) t.gas = Math.max(0, t.gas - gone * w.stats.use); } }
    net.wait -= dt;
    if (net.wait <= 0 && !t.tow) { net.wait = 0.05; NET.send({ t: 'at', x: Math.round(t.x * 1000) / 1000, y: Math.round(t.y * 1000) / 1000, a: round(t.a), w: t.warp, m: Math.hypot(t.vx, t.vy) > 0.4 ? 1 : 0 }); }
  }
  // Browsers stop drawing a page that's out of sight, so a host's world runs on a timer instead.
  setInterval(function () { if (document.hidden && net && net.host && w) { var n = performance.now(), dt = Math.min(1.5, (n - quietFor) / 1000); quietFor = n; while (dt > 0) { var s = Math.min(0.1, dt); advance(s); dt -= s; } last = 0; } else quietFor = performance.now(); }, 250);

  // ---------- Controls ----------

  view.addEventListener('pointerdown', function (e) {
    if (state !== 'playing' || e.button > 0) return;
    if (stick) { if (e.pointerType === 'touch') work(); return; } // A tap from another finger, while one steers.
    SOUND.wake(); stick = { id: e.pointerId, ax: e.clientX, ay: e.clientY, x: e.clientX, y: e.clientY, bx: e.clientX, by: e.clientY, at: performance.now(), far: false };
    try { view.setPointerCapture(e.pointerId); } catch (err) {}
  });
  view.addEventListener('pointermove', function (e) {
    if (!stick || stick.id !== e.pointerId) return;
    stick.x = e.clientX; stick.y = e.clientY; if (Math.hypot(stick.x - stick.bx, stick.y - stick.by) > 10) stick.far = true;
    // The stick follows a thumb that wanders, so turning back is always quick.
    var x = stick.x - stick.ax, y = stick.y - stick.ay, l = Math.hypot(x, y); if (l > 56) { stick.ax = stick.x - x / l * 56; stick.ay = stick.y - y / l * 56; }
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (n) { view.addEventListener(n, function (e) { if (!stick || stick.id !== e.pointerId) return; var tap = n === 'pointerup' && !stick.far && performance.now() - stick.at < 260; stick = null; if (tap) work(); }); });
  // Buttons act on the press itself: phones send no click for a second finger while the first is steering.
  [['work', work], ['lift', carry]].forEach(function (b) { $(b[0]).addEventListener('pointerdown', function (e) { e.preventDefault(); if (e.button > 0) return; b[1](); }); $(b[0]).addEventListener('click', function (e) { if (!e.detail) b[1](); }); $(b[0]).addEventListener('mousedown', function (e) { e.preventDefault(); }); });
  root.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  window.addEventListener('keydown', function (e) {
    if (state === 'visit' || e.ctrlKey || e.metaKey || e.altKey || e.target.tagName === 'INPUT') return;
    var onButton = /^(BUTTON|A)$/.test(e.target.tagName);
    if (e.code === 'Escape') { if (state === 'playing') pause(); return; } // Never leaves the game.
    if (e.repeat) { if (/^(Arrow|Space)/.test(e.code) && !onButton) e.preventDefault(); return; }
    if (e.code === 'KeyM') { sound(); return; }
    if (e.code === 'KeyP') { if (state === 'playing') pause(); else if (state === 'paused') play(); return; }
    if (e.code === 'KeyT') { if (state === 'playing') chart(); else if (page === 'map') play(); return; }
    if (state !== 'playing') { if (e.code === 'Space' && !onButton && !$('go').hidden) { e.preventDefault(); go(); } return; }
    if (/^(Key[WASD]|Arrow)/.test(e.code)) { e.preventDefault(); keys[e.code] = true; SOUND.wake(); if (onButton) view.focus({ preventScroll: true }); }
    else if (/^(Digit|Numpad)[1-4]$/.test(e.code)) press(e.code.slice(-1) - 1);
    else if (e.code === 'KeyE') carry();
    else if (e.code === 'Space' && !(onButton && $('card').contains(e.target))) { e.preventDefault(); if (work()) return; var i = offers.findIndex(function (o) { return !o.most && !(o.price > w.money); }); if (i >= 0) press(i); }
  });
  window.addEventListener('keyup', function (e) { delete keys[e.code]; });

  // Controllers. The left stick or the pad of arrows drives, and the four round buttons press what's offered, in order.
  // On a panel, the stick moves between buttons. Buttons are named by where they sit, as on the player's own controller.
  var PADS = {
    xbox: ['A', 'B', 'X', 'Y', 'View', 'Menu', 'RB', 'LB'], sony: ['✕', '○', '□', '△', 'Create', 'Options', 'R1', 'L1'], nintendo: ['B', 'A', 'Y', 'X', '−', '+', 'R', 'L']
  };
  // Upgrades have their own buttons, the left and top ones, so the button that works and picks things can't spend money.
  // Answers with the button for each thing on the card.
  function buttons(list) {
    var buy = pad === 'nintendo' ? [3, 2] : [2, 3], rest = [0, 1, buy[1], buy[0]];
    var out = list.map(function (o) { return o.price ? buy.shift() : -1; });
    return out.map(function (b) { while (b === undefined || b < 0) { b = rest.shift(); if (out.indexOf(b) >= 0) b = -1; } return b; });
  }
  var pad = '', lean = { x: 0, y: 0, n: 0 }, held = {}, since = 0, way = '', again = 0, words = $('keys').innerHTML;
  function brand(id) { return /054c|sony|playstation|dualsh|dualsen|^wireless controller/i.test(id) ? 'sony' : /057e|nintendo|joy-?con|switch/i.test(id) ? 'nintendo' : 'xbox'; }
  // The words on screen follow whatever was touched last.
  function using(kind) {
    if (pad === kind) return;
    pad = kind; root.classList.toggle('pad', !!kind); var k = PADS[kind];
    $('keys').innerHTML = !k ? words : '<kbd>Left stick</kbd> drive, ' + (kind === 'nintendo' ? [k[3], k[2]] : [k[2], k[3]]).map(function (n) { return '<kbd>' + n + '</kbd>'; }).join(' ') + ' buy, <kbd>' + k[0] + '</kbd> <kbd>' + k[1] + '</kbd> choose, <kbd>' + k[6] + '</kbd> work, <kbd>' + k[7] + '</kbd> load, <kbd>' + k[4] + '</kbd> trail map, <kbd>' + k[5] + '</kbd> pause';
  }
  function readPads(dt) {
    var list = [], x = 0, y = 0, far = 0;
    if (state === 'visit') { lean.n = 0; held = {}; since = 0; return; }
    if (window.top !== window || document.hasFocus()) try { list = [].filter.call(navigator.getGamepads(), function (p) { return p && p.connected; }); } catch (e) {}
    // The press that opened this page or left a campground may still be held. It has already done its job.
    since = since || performance.now();
    var pressed = [], early = performance.now() - since < 500;
    list.forEach(function (p) {
      var was = held[p.index], fresh = was || !early, now = {}, on = function (i) { return p.buttons[i] && p.buttons[i].pressed ? 1 : 0; };
      p.buttons.forEach(function (b, i) { now[i] = b.pressed; if (b.pressed && fresh && !(was && was[i])) { using(brand(p.id)); pressed.push(i); } });
      held[p.index] = now;
      var sx = p.axes[0] || 0, sy = p.axes[1] || 0, ax = on(15) - on(14), ay = on(13) - on(12); if (ax || ay) { sx = ax; sy = ay; }
      var l = Math.hypot(sx, sy); if (l > far) { far = l; x = sx; y = sy; } if (l > 0.5) using(brand(p.id));
    });
    // Worn sticks don't rest at zero, so the middle does nothing.
    lean = { x: x, y: y, n: Math.min(1, Math.max(0, far - 0.2) / 0.7) };
    if (lean.n || pressed.length) SOUND.wake();
    pressed.forEach(padPress);
    var to = far < 0.6 ? '' : Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up', turned = to !== way; way = to;
    if (state === 'playing' || !to) again = Infinity; // Pausing in the middle of a turn doesn't move the choice.
    else if (turned) { again = 0.4; choose(to); }
    else if ((again -= dt) <= 0) { again = 0.15; choose(to); }
  }
  function padPress(i) {
    if (MUSIC.pad(i)) return;
    if (i === 9) { if (state === 'playing') pause(); else if (state === 'paused') play(); else if (state === 'menu' && !$('go').hidden) go(); }
    else if (i === 8) { if (state === 'playing') chart(); else if (page === 'map') play(); }
    else if (state === 'playing') { if (i === 5 || i === 7) work(); else if (i === 4 || i === 6) carry(); else if (i < 4) { var at = buttons(offers).indexOf(i); if (at >= 0) press(at); else if (!i) work(); } }
    else if (i === 0) { var b = choices().indexOf(document.activeElement) < 0 ? $($('go').hidden ? 'back' : 'go') : document.activeElement; b.click(); }
    else if (i === 1) { if (!$('back').hidden) $('back').click(); else if (state === 'paused') play(); }
  }
  function choices() {
    return [].filter.call(root.querySelectorAll('#panel button, #panel a, #panel input, #mute'), function (e) {
      var q = e.getBoundingClientRect(); if (!q.width || e.disabled || getComputedStyle(e).visibility === 'hidden') return false;
      return e.id !== 'mute' || e.contains(document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2));
    });
  }
  function choose(to) {
    if (MUSIC.move(to)) return;
    var all = choices(), from = document.activeElement, best = null, least = Infinity, side = to === 'left' || to === 'right', sign = to === 'right' || to === 'down' ? 1 : -1;
    if (all.indexOf(from) < 0) { best = $($('go').hidden ? 'back' : 'go'); best.focus(); return; }
    var a = from.getBoundingClientRect();
    all.forEach(function (e) {
      if (e === from) return;
      var b = e.getBoundingClientRect(), dx = (b.left + b.right - a.left - a.right) / 2, dy = (b.top + b.bottom - a.top - a.bottom) / 2, on = (side ? dx : dy) * sign, off = Math.abs(side ? dy : dx);
      if (on > 8 && (!side || off < on * 2) && on + off * (side ? 3 : 0.3) < least) { least = on + off * (side ? 3 : 0.3); best = e; }
    });
    if (best) best.focus();
  }
  window.addEventListener('gamepaddisconnected', function (e) { delete held[e.gamepad.index]; if (pad && state === 'playing') pause(); });
  window.addEventListener('pointerdown', function () { using(''); }, true);
  window.addEventListener('keydown', function () { using(''); }, true);

  function sound() { SOUND.wake(); SOUND.mute(!SOUND.muted()); $('mute').setAttribute('aria-pressed', SOUND.muted()); }
  if (window.CONVOY_MUSIC) CONVOY_MUSIC.start({
    game: 'trail-crew', muted: SOUND.muted, mute: sound, pause: pause,
    ready: function () { return state !== 'visit'; }, // A game opened inside this one has music of its own.
    level: function () { return state === 'playing' ? 1 : state === 'over' || state === 'paused' && (net || page !== 'pause') ? 0.5 : 0; }
  });
  $('mute').setAttribute('aria-pressed', SOUND.muted());
  function go() { if (page === 'mapped') { travel(w.map + 1); return; } if (state === 'over' && performance.now() - overAt < 700) return; play(); }
  $('mute').addEventListener('click', sound); $('pause').addEventListener('click', pause); $('chart').addEventListener('click', chart); $('go').addEventListener('click', go);
  $('together').addEventListener('click', function () { together(); });
  $('back').addEventListener('click', function () { if (page === 'mapped') play(); else if (page === 'joining') { NET.close(); net = null; menu(); } else if (state === 'menu') menu(); else if (net) play(); else { page = ''; pause(); } });
  $('host').addEventListener('click', hostGame);
  $('join').addEventListener('submit', function (e) { e.preventDefault(); joinGame($('join-code').value); });
  $('tow').addEventListener('click', function () { play(); ask('tow'); });
  // Starting over takes two presses.
  $('fresh').addEventListener('click', function () { var b = $('fresh'); if (!b.sure) { b.sure = true; b.textContent = 'Erase everything?'; return; } stats('end', 'restarted'); if (net) endNet(); store(null); w = fresh(); me = 1; state = 'menu'; reachKey = ''; play(); save(); });
  $('plus').addEventListener('click', function () {
    var b = $('plus'); if (w.time > 5 && !b.sure) { b.sure = true; b.textContent = 'Erase this game and start?'; return; }
    stats('end', 'restarted'); if (net) endNet(); store(null); w = new S.World(); w.newPlus(); w.join(1, ''); me = 1; state = 'menu'; reachKey = ''; play(); save();
    tip('New Game+. You keep every upgrade but helpers. Build each campsite up to move on, and watch your gas.', 8);
  });
  $('leave').addEventListener('click', save);
  // A clicked button gives the keyboard back to the truck.
  root.addEventListener('pointerup', function () { setTimeout(function () { if (state === 'playing' && document.activeElement !== view) view.focus({ preventScroll: true }); }, 0); });

  function answer(id, task) {
    var b = $(id), label = b.textContent;
    b.addEventListener('click', function () {
      function say(words) { if (!words) return; b.textContent = words; clearTimeout(b.timer); b.timer = setTimeout(function () { b.textContent = label; }, 2000); }
      task().then(say, function () { say('Didn’t work'); });
    });
  }
  if (touch.matches) $('share-picture').textContent = 'Share picture';
  answer('share-text', function () { return SHARE.shareText(run, touch.matches); });
  answer('share-picture', function () { return (photo || (photo = SHARE.picture(run))).then(function (blob) { return SHARE.sharePicture(blob, run, touch.matches); }); });
  answer('copy', function () { var link = NET.link(); if (touch.matches && navigator.share) return navigator.share({ url: link }).then(function () { return ''; }, function () { return ''; }); return SHARE.copy(link).then(function () { return 'Copied!'; }); });

  window.addEventListener('blur', function () { keys = {}; stick = null; });
  document.addEventListener('visibilitychange', function () { if (document.hidden) { save(); if (!net) pause(); SOUND.quiet(); } else last = 0; });
  window.addEventListener('pagehide', save);
  document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement && state === 'playing') pause(); });
  window.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(root);
  if (document.fonts) document.fonts.load('700 20px Rokkitt').then(function () { painted = false; }, function () {});
  window.addEventListener('hashchange', function () { var m = /^#join-([A-Za-z]{6})$/.exec(location.hash); if (m && web && !(net && net.code === m[1].toUpperCase())) joinGame(m[1]); });

  resize(); menu(); var invited = /^#join-([A-Za-z]{6})$/.exec(window.CREW_HASH || '');
  var group = NET.kept();
  if (invited && web) joinGame(invited[1]); else if (group && web) hostGame(group); // The group came along from another game.
  requestAnimationFrame(tick);
  window.CREW_GAME = { world: function () { return w; }, me: function () { return me; }, state: function () { return state; }, net: function () { return net; }, set: function (n) { w = n; M.use(w.map); reachKey = ''; cardKey = ''; } }; // For testing.
})();
