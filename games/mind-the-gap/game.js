// Mind the Gap. Each round everyone picks a piece, places it on the trail, then drives the trail.
// The rules are in rules.js, the pieces in pieces.js, the driving in sim.js and the computer's drivers in bots.js.
(function () {
  'use strict';
  var SIM = window.BAD_ROAD_SIM, PIECES = window.BAD_ROAD_PIECES, RULES = window.BAD_ROAD_RULES, BOTS = window.BAD_ROAD_BOTS;
  var DRAW = window.BAD_ROAD_DRAW, NET = window.CONVOY_NET({ game: 'mind-the-gap', name: 'Mind the Gap', version: 12, most: 7 }), SOUND = window.BAD_ROAD_SOUND, SHARE = window.BAD_ROAD_SHARE, C = SIM.CELL, NAMES = DRAW.NAMES, COLORS = DRAW.COLORS;
  // A friend's initials, when they've given them, and otherwise the truck's name
  function nm(i) { return net && NET.nameAt(i) || NAMES[i]; }
  var $ = function (id) { return document.getElementById(id); };
  var canvas = $('view'), ctx = canvas.getContext('2d');
  var touch = window.matchMedia('(hover: none) and (pointer: coarse)');
  var SETUP_KEY = 'bad-road-drivers', SKILL_KEY = 'bad-road-skill', SEATS = 8, MAPS = window.BAD_ROAD_MAPS;

  // The stage. `stage` is the choice, one of TRAILS or -1 for a surprise, and `trail` is the one on screen.
  var TRAILS = window.BAD_ROAD_TRAILS, STAGE_KEY = 'bad-road-stage', stage = 0, home = 0;
  // `trail` is that stage's map for a day and a size of party. The day is the host's, so everyone has the same road.
  var date = MAPS.today(), trail = MAPS.make(TRAILS[0], 3, date);
  var MUSIC = window.CONVOY_MUSIC || ['pad', 'choices', 'move'].reduce(function (o, name) { o[name] = function () {}; return o; }, {});
  var state = 'menu', paused = false, vw = 0, vh = 0, ratio = 1, last = 0, clock = 0; // clock runs all the time, for scenery
  var cam = null, shotAll = false;
  var NOBODY = ['person', 'computer', 'computer', 'off', 'off', 'off', 'off', 'off'];
  var setup = load(SETUP_KEY, NOBODY), skill = load(SKILL_KEY, 'normal');
  var g = null; // the game
  // Online: { host, me (this device's seat), seats, ids (seat to connection) }. The host deals, drives the computers and
  // keeps score. Each device drives its own truck and tells the others where it is.
  var net = null;
  var puffs = [], pops = [], falls = [];

  function load(key, or) { try { var v = JSON.parse(localStorage.getItem(key)); return v || or; } catch (e) { return or; } }
  function save(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) {} }
  // Each seat's truck on this device, and the one this device's owner likes to take online.
  var TRUCKS_KEY = 'bad-road-trucks', MINE_KEY = 'bad-road-mine', trucks = load(TRUCKS_KEY, null), favorite = load(MINE_KEY, null), fitting = -1;
  trucks = DRAW.fill(trucks);
  if (!Array.isArray(favorite) || !DRAW.CARS[favorite[0]] || !DRAW.PAINTS[favorite[1]]) favorite = null;
  if (!Array.isArray(setup) || setup.length !== 4 && setup.length !== SEATS) setup = NOBODY;
  while (setup.length < SEATS) setup = setup.concat('off'); // Saved when there were four seats.
  stage = Math.round(num(load(STAGE_KEY, 0), -1, TRAILS.length - 1));
  if (['easy', 'normal', 'hard'].indexOf(skill) < 0) skill = 'normal';
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function show(id, on) { $(id).hidden = !on; }
  function buzz(ms) { if (touch.matches && navigator.vibrate) navigator.vibrate(ms); }

  // ---------- Controls ----------

  // Each keyboard set drives one truck. A person on their own can use the first two.
  var SETS = [
    { left: ['KeyA'], right: ['KeyD'], up: ['KeyW'], down: ['KeyS'], jump: ['Space', 'KeyW'], ok: ['Space', 'KeyE'], turn: ['KeyQ', 'KeyR'], honk: ['KeyH'], says: ['A D', 'Space', 'W A S D', 'Q', 'H'] },
    { left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'], jump: ['Enter', 'ArrowUp', 'NumpadEnter'], ok: ['Enter', 'NumpadEnter'], turn: ['ShiftRight', 'Slash'], honk: ['Slash'], says: ['← →', 'Enter', 'Arrows', '/', '/'] },
    { left: ['KeyJ'], right: ['KeyL'], up: ['KeyI'], down: ['KeyK'], jump: ['KeyO', 'KeyI'], ok: ['KeyO'], turn: ['KeyU'], honk: ['KeyY'], says: ['J L', 'O', 'I J K L', 'U', 'Y'] }
  ];
  // hands[driver] = { sets, pads, held (touch), stick (controllers), kind (the controller they last used, or '') }
  var down = {}, hands = [];
  // Buttons are named by where they sit, as on the player's own controller: bottom, right, left, top, then the menu button.
  var PADS = { xbox: ['A', 'B', 'X', 'Y', 'Menu'], sony: ['✕', '○', '□', '△', 'Options'], nintendo: ['B', 'A', 'Y', 'X', '+'] };
  var pad = '', padAt = -1, pads = {}; // The kind of controller used last ('' after a key, mouse or finger), which one, and what each is doing.

  function gamepads() { try { return [].filter.call(navigator.getGamepads(), function (p) { return p && p.connected; }); } catch (e) { return []; } }
  function brand(id) { return /054c|sony|playstation|dualsh|dualsen|^wireless controller/i.test(id) ? 'sony' : /057e|nintendo|joy-?con|switch/i.test(id) ? 'nintendo' : 'xbox'; }
  // Who holds what. Controllers go to the last people first, so the first person keeps the keyboard.
  function deal(list) {
    var people = [], p = gamepads(), out = [];
    list.forEach(function (s, i) { if (s === 'person') people.push(i); });
    var boards = Math.max(1, people.length - p.length), all = people.length <= p.length;
    people.forEach(function (who, n) {
      var h = { who: who, sets: n < Math.min(boards, SETS.length) ? (people.length === 1 || boards === 1 ? [0, 1] : [n]) : [], held: {}, stick: {}, kind: '' };
      var mine = p.filter(function (q, k) { return all ? k % people.length === n : k === n - boards; });
      h.pads = mine.map(function (q) { return q.index; });
      if (mine.length && (pad || !h.sets.length)) h.kind = brand(mine[0].id);
      h.none = !touch.matches && !mine.length && (!h.sets.length || h.sets[0] > 2);
      out[who] = h;
    });
    return out;
  }
  function says(h) {
    if (touch.matches) return 'Touch';
    if (h.none) return 'Needs a controller';
    if (h.kind || !h.sets.length) return 'Controller';
    return ['W A S D', 'Arrows', 'I J K L'][h.sets[0]];
  }
  function fingers() { return touch.matches && !pad; }             // playing by touch right now
  function rings() { return !touch.matches || !!pad; }             // a chosen button should be marked
  // One person, or one taking a turn, can use any controller. Otherwise everyone has their own.
  function shared() { return turnwise() || hands.filter(Boolean).length < 2; }
  // The names of someone's controls: drive, jump and place, move a piece, turn it, honk.
  function names(h) {
    var kind = shared() ? pad : h.kind, k = PADS[kind];
    return k ? ['Stick', k[0], 'Stick', k[1], k[2]] : h.sets.length ? SETS[h.sets[0]].says : ['Stick', 'A', 'Stick', 'B', 'X'];
  }
  function person(who) { return !!hands[who]; }                    // someone at this device
  function far(who) { return !!(net && g && g.far[who]); }         // driven by another device
  function bot(who) { return !person(who) && !far(who); }          // a computer driver this device runs
  function human(who) { return person(who) || far(who) && g.kinds[who] === 'person'; }
  function guest() { return !!net && !net.host; }
  function turnwise() { return touch.matches && !net && !(g && g.together); } // passing one phone around, unless everyone has a controller
  function playing() { return !paused && !$('help').open && ['pick', 'place', 'ready', 'drive'].indexOf(state) >= 0; }

  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.tagName === 'INPUT') return;
    if (e.code === 'Escape' || e.code === 'KeyP') { if ($('help').open && e.code === 'Escape') return; // Closes the help by itself.
      if (!e.repeat) { if (e.code === 'KeyP' && paused) resume(); else pause(); } return; }
    if (e.code === 'KeyM' && !e.repeat) { toggleSound(); return; }
    if (paused || ['pick', 'place', 'ready', 'drive'].indexOf(state) < 0) return;
    var used = false;
    hands.forEach(function (h) {
      h.sets.forEach(function (n) {
        Object.keys(SETS[n]).forEach(function (a) {
          if (a === 'says' || SETS[n][a].indexOf(e.code) < 0) return;
          used = true;
          if (e.repeat) return;
          down[e.code] = true; if (h.kind) { h.kind = ''; relabel(); }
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
    return !!h.held[action] || !!h.stick[action] || h.sets.some(function (n) { return SETS[n][action].some(function (k) { return down[k]; }); });
  }
  // What was used last decides the words on screen, and whether the chosen button is marked.
  function using(kind, at) {
    padAt = kind ? at : -1;
    if (pad === kind) return;
    pad = kind; document.body.classList.toggle('pad', !!kind); relabel();
  }
  // Only changes words, never replaces a button, because this can happen in the middle of pressing one.
  function relabel() {
    if (state === 'menu') { var now = deal(setup); [].forEach.call($('drivers').querySelectorAll('.role'), function (b, i) { if (now[i]) label(b, i, seatWords(now, i)); }); }
    if ($('help').open) helpText();
    if (!g) return;
    if (paused) pauseWords();
    if (state === 'pick' && g.queue.length) mark(); else if (state === 'place') guide(); else if (state === 'ready' && !g.scouting) hint();
  }
  // Whose truck a controller moves right now.
  function owner(index) {
    if (!shared()) return hands.filter(function (h) { return h && h.pads.indexOf(index) >= 0; })[0];
    if (!turnwise()) return hands.filter(Boolean)[0];
    var h = state === 'pick' ? { who: g.queue[0] } : state === 'place' ? active()[0] : me();
    return h && hands[h.who];
  }
  // A controller turns up in the middle of a game: whoever lost theirs gets it, or else someone who had none.
  function plugged(p) {
    if (state === 'menu') drivers();
    if (!g || shared()) return;
    var all = hands.filter(Boolean), h = all.filter(function (o) { return o.lost; })[0] || all.filter(function (o) { return !o.pads.length; }).pop();
    if (!h) return;
    h.pads.push(p.index); h.lost = false; h.kind = brand(p.id); relabel();
  }
  function unplugged(index) {
    delete pads[index];
    if (state === 'menu') { if (padAt === index) using(''); drivers(); return; }
    var alone = shared(), h = g && !alone && owner(index), why = '';
    if (padAt === index) { if (alone && g) why = 'Controller unplugged.'; using(''); }
    if (h) {
      h.pads = h.pads.filter(function (n) { return n !== index; });
      if (!h.pads.length) {
        h.lost = true; h.kind = ''; why = nm(h.who) + '’s controller was unplugged.';
        if (!h.sets.length && !touch.matches) { // They get some keys, so they aren't left without any controls.
          var two = hands.filter(function (o) { return o && o.sets.length > 1; })[0], used = [].concat.apply([], hands.filter(Boolean).map(function (o) { return o.sets; }));
          h.sets = two ? [two.sets.pop()] : [0, 1, 2].filter(function (n) { return used.indexOf(n) < 0; }).slice(0, 1);
          why += h.sets.length ? ' Plug it back in, or use ' + says(h) + '.' : ' Plug it back in to carry on.';
        }
        else if (touch.matches) why += ' Plug it back in, or use the screen.';
        relabel();
      }
    }
    if (!why) return;
    if (net) { notice(why + (touch.matches ? ' The buttons on screen still work.' : ' The keyboard still works.')); setTimeout(function () { if (g) notice(''); }, 4000); } else pause(why);
  }
  var stick = '', again = 0, topmost = null, calm = 0;
  function readPads(dt) {
    var list = gamepads(), all = Object.keys(pads), best = null, far = 0, hits = [];
    all.forEach(function (n) { if (!list.some(function (p) { return p.index === +n; })) unplugged(+n); });
    hands.forEach(function (h) { h.stick = {}; });
    if (window.top === window && !document.hasFocus()) return;
    list.forEach(function (p) {
      var fresh = !pads[p.index], st = pads[p.index] = pads[p.index] || { was: {}, stale: false }, was = st.was;
      function b(n) { return !!(p.buttons[n] && p.buttons[n].pressed); }
      // Worn sticks don't rest at zero, so the middle does nothing, and letting go takes a little more than starting.
      function past(v, side) { return v > (was[side] ? 0.35 : 0.5); }
      var x = b(15) - b(14), y = b(13) - b(12); if (!x && !y) { x = p.axes[0] || 0; y = p.axes[1] || 0; }
      var size = Math.max(Math.abs(x), Math.abs(y)), mx = x, my = y;
      if (state === 'pick') { if (Math.abs(x) >= Math.abs(y)) my = 0; else mx = 0; } // One way at a time.
      var now = { left: past(-mx, 'left'), right: past(mx, 'right'), up: past(-my, 'up'), down: past(my, 'down'), jump: b(0), ok: b(0), turn: b(1) || b(2) || b(3), honk: b(2), back: b(1), start: b(9) };
      st.was = now;
      if (fresh) { st.stale = true; plugged(p); if (size > 0.5 || p.buttons.some(function (q) { return q.pressed; })) using(brand(p.id), p.index); return; } // Browsers hide a controller until it's used, so the first press only wakes it.
      var hit = Object.keys(now).filter(function (a) { return now[a] && !was[a]; }), h = g && playing() && owner(p.index);
      if (hit.length || size > 0.5) {
        if (h && h.kind !== brand(p.id)) { h.kind = brand(p.id); if (!shared()) relabel(); }
        using(brand(p.id), p.index);
      }
      if (hit.length) SOUND.wake();
      if (!now.jump) st.stale = false;
      if (size > far) { far = size; best = [x, y]; }
      if (!playing()) { hit.forEach(function (a) { hits.push([a, st]); }); return; }
      hit.forEach(function (a) {
        if (a === 'start') pause(); else if (h && a !== 'jump' && a !== 'back' && playing()) press(h.who, a);
      });
      if (h) ['left', 'right', 'up', 'down', 'jump'].forEach(function (a) { if (now[a] && !(a === 'jump' && st.stale)) h.stick[a] = true; });
    });
    menuPads(dt, hits, best, far);
  }

  // Panels: the stick moves between buttons, the bottom button presses, and the right one goes back.
  function panel() { return $('help').open ? $('help') : !$('paused').hidden ? $('paused') : document.querySelector('.panel:not([hidden])'); }
  function choices(top) {
    return [].filter.call(document.querySelectorAll('button, a, input'), function (e) {
      var q = e.getBoundingClientRect(), extra = e.id === 'mute' || e.id === 'refresh';
      if (!q.width || e.disabled || !extra && !top.contains(e)) return false;
      return !extra || !$('help').open && e.contains(document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2));
    });
  }
  function first(all) {
    return ['help-close', 'resume', 'garage-done', 'start', 'online-start', 'ready', 'host', 'pass-go', 'next', 'share-text', 'online-back'].map($).filter(function (e) { return all.indexOf(e) >= 0; })[0] || all[0];
  }
  function menuPads(dt, hits, best, far) {
    var top = playing() ? null : panel(), was = stick, late = top && (top.id === 'scores' || top.id === 'pass');
    stick = !best || far < (was ? 0.45 : 0.6) ? '' : Math.abs(best[0]) > Math.abs(best[1]) ? (best[0] > 0 ? 'right' : 'left') : best[1] > 0 ? 'down' : 'up';
    if (MUSIC.choices()) { // The volume window is on top.
      hits.forEach(function (hit) { MUSIC.pad(hit[0] === 'ok' ? 0 : hit[0] === 'back' || hit[0] === 'start' ? 1 : -1); });
      if (!stick) again = Infinity; else if (stick !== was) { again = 0.4; MUSIC.move(stick); } else if ((again -= dt) <= 0) { again = 0.15; MUSIC.move(stick); }
      return;
    }
    // Whatever is still held when a panel opens does nothing there.
    if (top !== topmost) { topmost = top; again = Infinity; calm = late ? 0.7 : 0; if (top) return; }
    if (!top) return;
    calm = Math.max(0, calm - dt);
    // Scores arrive while people are still hammering Jump, so wait until they stop.
    if (calm && hits.length) calm = Math.max(calm, 0.5);
    if (calm || !pad) return;
    var all = choices(top), at = all.indexOf(document.activeElement) < 0 ? null : document.activeElement;
    if (!at && all.length) (at = first(all)).focus({ preventScroll: top.id === 'help' });
    hits.forEach(function (hit) {
      if (panel() !== top || playing()) return; // The last press already changed the screen.
      if (hit[0] === 'ok') { hit[1].stale = true; if (at) at.click(); }
      else if (hit[0] === 'start') { if (top.id === 'paused') resume(); else if (top.id === 'menu') $('start').click(); else pause(); }
      else if (hit[0] === 'back') {
        if (top.id === 'help') unhelp(); else if (top.id === 'paused') resume(); else if (top.id === 'garage') $('garage-done').click();
        else if (top.id === 'online') { if (net) $('online-back').focus(); else $('online-back').click(); } // Leaving a lobby takes a second press.
      }
    });
    if (panel() !== top || playing()) return;
    if (top.id === 'help') { if (best && Math.abs(best[1]) > 0.3) top.scrollTop += best[1] * 900 * dt; }
    else {
      if (!stick) again = Infinity;
      else if (stick !== was) { again = 0.4; at = move(all, at, stick) || at; }
      else if ((again -= dt) <= 0) { again = 0.15; at = move(all, at, stick) || at; }
    }
  }
  function move(all, from, to) {
    if (!from) return null;
    var best = null, least = Infinity, side = to === 'left' || to === 'right', sign = to === 'right' || to === 'down' ? 1 : -1, a = from.getBoundingClientRect();
    all.forEach(function (e) {
      if (e === from) return;
      var b = e.getBoundingClientRect(), dx = (b.left + b.right - a.left - a.right) / 2, dy = (b.top + b.bottom - a.top - a.bottom) / 2, on = (side ? dx : dy) * sign, off = Math.abs(side ? dy : dx);
      if (on > 8 && (!side || off < on * 2) && on + off * (side ? 3 : 0.3) < least) { least = on + off * (side ? 3 : 0.3); best = e; }
    });
    if (best) best.focus();
    return best;
  }
  window.addEventListener('pointerdown', function () { using(''); }, true);
  window.addEventListener('keydown', function () { using(''); }, true);
  function letGo() { down = {}; hands.forEach(function (h) { h.held = {}; h.stick = {}; }); Object.keys(pads).forEach(function (n) { pads[n].stale = true; }); $('steer').className = ''; $('jump').classList.remove('down'); }

  // A press, as opposed to a hold.
  function press(who, action) {
    if (action === 'honk') { if (honk(who) && net) NET.send({ t: 'honk', who: who }); return; }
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

  // Just for fun, from the countdown on, by any truck that's still in one piece. The others hear it too. True if it honked.
  function honk(who) {
    var t = (state === 'ready' || state === 'drive') && (!paused || net) && g.now.indexOf(who) >= 0 && g.trucks[seat(who)];
    if (!t || t.dead || clock - (g.honks[who] || -9) < 0.4) return false;
    g.honks[who] = clock; SOUND.honk(DRAW.car(who), person(who) ? 1 : 0.6);
    return true;
  }

  // ---------- The menu ----------

  // Browsers, phones above all, can hold on to an old copy, and people on different versions can't play together.
  // So look for a newer one, by the number on this file's address in index.html, and switch to it when no game is on.
  // An invite code or a host's lobby carries over.
  var BUILD = +(/v=(\d+)/.exec((document.currentScript || {}).src) || [])[1] || 0, web = /^https?:$/.test(location.protocol), looked = 0;
  function freshen(soon) {
    if (!web || !BUILD || Date.now() - looked < (soon ? 3000 : 30000)) return;
    looked = Date.now();
    fetch(location.pathname + '?look=' + looked, { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (page) {
      var latest = +(/game\.js\?v=(\d+)/.exec(page) || [])[1] || 0;
      // If this address already asked for the latest and still got an old copy, trying again would go round in circles.
      if (latest > BUILD && !g && location.search !== '?v=' + latest) location.replace(location.pathname + '?v=' + latest + location.hash);
    }).catch(function () {});
  }
  $('refresh').innerHTML = '<span>Version ' + BUILD + ' </span>↻'; $('refresh').setAttribute('aria-label', 'Version ' + BUILD + '. Get the latest version.');
  $('refresh').addEventListener('click', function () { location.replace(location.pathname + '?v=' + Date.now() + location.hash); });

  function menu(back) { // `back`: only getting back into the same game, so it isn't counted as leaving.
    if (back !== true) countEnd('left');
    clearTimeout(retry);
    if (guest()) stage = home; NET.close(); net = null; READY.shut(); if (/^#join-/.test(location.hash)) address(''); notice(''); fitting = -1; DRAW.dress(trucks);
    state = 'menu'; g = null; hands = []; paused = false; shotAll = true;
    ['pick', 'pass', 'scores', 'paused', 'online', 'garage', 'placing', 'driving', 'banner', 'hud'].forEach(function (id) { show(id, id === 'hud'); });
    show('menu', true); show('refresh', web && BUILD > 0); freshen(); show('round', false); show('pause', false); $('chips').innerHTML = '';
    drivers(); SOUND.quiet();
    if (rings()) $('start').focus();
  }
  function label(role, i, words) { role.lastChild.textContent = words; role.setAttribute('aria-label', nm(i) + ': ' + words + (role.disabled ? '' : '. Press to change.')); }
  // One driver: their truck, which opens the garage, and who drives it. `change` is missing if that's not up to this device.
  function card(i, s, words, mine, change) {
    var box = document.createElement('div'), look = document.createElement('button'), c = document.createElement('canvas'), n = document.createElement('b'), role = document.createElement('button'), d = document.createElement('small');
    box.className = 'card' + (s === 'off' ? ' off' : ''); box.style.setProperty('--of', COLORS[i]);
    look.type = role.type = 'button'; look.className = 'look'; role.className = 'role';
    n.textContent = nm(i); look.append(c, n); role.append(d); box.append(look, role); DRAW.truckIcon(c, i, 84);
    look.disabled = !mine; look.setAttribute('aria-label', nm(i) + (mine ? ': choose a truck and color' : ''));
    role.disabled = !change; label(role, i, words);
    look.addEventListener('click', function () { fitting = i; garage(); if (rings()) $('garage-done').focus(); });
    if (change) role.addEventListener('click', change);
    return box;
  }

  // Everyone's [car, paint], by seat. A color someone has is taken. One a computer has can be taken from it, and it gets the old one.
  function looks() { return net ? net.looks : trucks; }
  function kinds() { return net ? net.seats : setup; }
  function holder(who, paint) { var w = looks().map(function (l) { return l[1]; }).indexOf(paint); return w === who ? -1 : w; }
  function taken(who, paint) { var w = holder(who, paint); return w >= 0 && kinds()[w] === 'person'; }
  function relook(who, car, paint) {
    var all = looks(), was = all[who][1], w = holder(who, paint);
    if (taken(who, paint)) paint = was; else if (w >= 0) all[w][1] = was;
    all[who] = [car, paint]; DRAW.dress(all);
  }
  function garage() {
    if (fitting < 0) return;
    var who = fitting, now = looks()[who], many = kinds().filter(function (s) { return s === 'person'; }).length > 1, at = document.activeElement && document.activeElement.id;
    show('menu', false); show('online', false); show('garage', true);
    $('garage-title').textContent = kinds()[who] === 'person' && (net || !many) ? 'Choose your truck' : nm(who) + '’s truck';
    $('cars').innerHTML = $('paints').innerHTML = '';
    function option(id, words, on, car, paint) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'pick'; b.id = id; b.setAttribute('aria-pressed', on); b.append(words); $(id.split('-')[0]).appendChild(b);
      b.addEventListener('click', function () { choose(who, car, paint); });
      return b;
    }
    DRAW.CARS.forEach(function (name, i) { var c = document.createElement('canvas'); option('cars-' + i, name, i === now[0], i, now[1]).prepend(c); DRAW.carIcon(c, i, COLORS[who], 104); });
    DRAW.PAINTS.forEach(function (p, i) {
      var b = option('paints-' + i, p[0], i === now[1], now[0], i), dot = document.createElement('i'), note = document.createElement('small');
      dot.style.setProperty('--of', p[1]); b.prepend(dot); b.disabled = taken(who, i);
      if (b.disabled) { note.textContent = 'Taken'; b.append(note); }
    });
    if (at && $(at) && /^(cars|paints)-/.test(at)) $(at).focus();
  }
  function choose(who, car, paint) {
    SOUND.wake(); SOUND.pick();
    if (guest()) { favorite = [car, paint]; save(MINE_KEY, favorite); NET.send({ t: 'look', car: car, paint: paint }); return; } // The host answers with everyone's.
    relook(who, car, paint);
    if (!net) save(TRUCKS_KEY, trucks); else { if (who === net.me) { favorite = looks()[who].slice(); save(MINE_KEY, favorite); } crew(); }
    garage();
  }
  $('garage-done').addEventListener('click', function () {
    var who = fitting; fitting = -1; show('garage', false);
    if (net) { show('online', true); crew(); } else { show('menu', true); drivers(); }
    if (rings()) { var b = $(net ? 'crew' : 'drivers').querySelectorAll('.look')[who]; if (b) b.focus(); }
  });
  function seatWords(dealt, i) {
    var all = dealt.filter(Boolean);
    return !touch.matches ? says(dealt[i]) : all.length > 1 ? 'Player ' + (all.indexOf(dealt[i]) + 1) : 'You';
  }
  function drivers() {
    var box = $('drivers'), dealt = deal(setup), at = [].indexOf.call(box.querySelectorAll('button'), document.activeElement);
    box.innerHTML = '';
    setup.forEach(function (s, i) {
      box.appendChild(card(i, s, s === 'person' ? seatWords(dealt, i) : s === 'computer' ? 'Computer' : 'Not playing', true, function () {
        var order = ['person', 'computer', 'off'], next = setup.slice();
        for (var k = order.indexOf(next[i]) + 1; ; k++) {
          next[i] = order[k % 3];
          if (next[i] !== 'person' || !deal(next).some(function (h) { return h && h.none; })) break;
        }
        setup = next; save(SETUP_KEY, setup); drivers();
      }));
    });
    if (at >= 0) box.querySelectorAll('button')[at].focus();
    if (state === 'menu') stages(); // More drivers, longer road.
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

  // The stage chooser, in the menu and the host's lobby. The stage itself shows behind it.
  function party() { return Math.max(2, kinds().filter(function (s) { return s !== 'off'; }).length); }
  function visit(i, drivers, day) {
    var s = TRAILS[i] || TRAILS[0];
    trail = MAPS.make(s, drivers || party(), day || (date = MAPS.today())); DRAW.enter(trail); cam = null; document.body.classList.toggle('dark', !!window.BAD_ROAD_THEMES[trail.theme].night);
  }
  function stages() {
    if (stage >= 0) visit(stage);
    [].forEach.call(document.querySelectorAll('.stage'), function (box) {
      if (!box.firstChild) [-1, 0, 1].forEach(function (way) {
        var b = document.createElement(way ? 'button' : 'b');
        if (way) { b.type = 'button'; b.textContent = way < 0 ? '‹' : '›'; b.setAttribute('aria-label', way < 0 ? 'Previous stage' : 'Next stage'); b.addEventListener('click', function () { tour(way); }); } else b.setAttribute('aria-live', 'polite');
        box.appendChild(b);
      });
      box.children[1].textContent = stage < 0 ? 'Surprise me' : TRAILS[stage].name;
      box.children[0].hidden = box.children[2].hidden = guest();
    });
  }
  function tour(way) {
    var n = TRAILS.length + 1;
    stage = (stage + 1 + way + n) % n - 1; save(STAGE_KEY, stage); SOUND.wake(); SOUND.pick(); stages();
    if (net && net.host) crew();
  }
  // Which one to play. A surprise is never the same twice running.
  function route() { var i = stage; while (i < 0 || stage < 0 && TRAILS[i].shape === trail.shape) i = Math.floor(Math.random() * TRAILS.length); return i; }

  // ---------- A game ----------

  // Anonymous counts, to learn where people stop. See the README.
  function stats(what, a, b) { var c = window.CONVOY_STATS; if (c && c[what]) c[what](a, b); }
  // The host may deal the same round twice, or send the start again, so this remembers the last round counted. 0 when no game is on.
  var counted = 0;
  function countRound() {
    var players = g.kinds.filter(function (k) { return k === 'person'; }).length, data = { level: g.round, map: trail.theme };
    if (counted && g.round >= counted) stats('reach', data);
    else {
      stats('start', Object.assign({ players: players }, data));
      if (net) stats('event', 'played-online', { players: players });
    }
    counted = g.round;
  }
  function countEnd(how) { counted = 0; stats('end', how); }

  function begin() {
    if (guest()) return;
    visit(route());
    if (!net) start(setup);
    else { g = null; net.back = {}; NET.send(opening()); start(net.seats); }
  }
  function start(kinds) {
    if (net) READY.shut(true); paused = false; unhelp();
    try { SOUND.wake(); setTimeout(SOUND.start, 400); } catch (e) {} // Neither sound nor full screen is worth missing the game for.
    hands = deal(kinds.map(function (s, i) { return net && s === 'person' && i !== net.me ? 'computer' : s; })); letGo();
    // Full screen needs a tap, which guests haven't just made.
    if (touch.matches && !guest() && document.documentElement.requestFullscreen) try { var r = document.documentElement.requestFullscreen(); if (r && r.catch) r.catch(function () {}); } catch (e) {}
    g = { seats: [], points: [], round: 0, pieces: [], hands: [], ids: 1, hopeless: false, path: null, history: [], trucks: [], time: 0, kinds: kinds.slice(), far: {}, here: {}, slow: 0 };
    kinds.forEach(function (s, i) {
      if (s !== 'off') g.seats.push(i);
      if (net && s !== 'off' && i !== net.me && (guest() || s === 'person')) g.far[i] = true;
    });
    g.points = g.seats.map(function () { return 0; });
    g.world = PIECES.world(trail, []); g.start = RULES.waiting(g.world);
    var plan = new BOTS.Plan(g.world, g.start, {}); plan.run(400); g.path = plan.path || [];
    fitting = -1;
    ['refresh', 'menu', 'scores', 'paused', 'online', 'garage', 'pick'].forEach(function (id) { show(id, false); }); show('round', true); show('pause', true);
    if (!guest()) nextRound();
  }
  function seat(who) { return g.seats.indexOf(who); }

  // `dealt` is the host's word on the round, for guests.
  function nextRound(dealt) {
    if (net) READY.pause();
    if (net && net.host) Object.keys(net.back).forEach(function (w) { seatBack(+w); NET.tell(net.ids[w], opening(+w)); });
    // With a controller each, people around a tablet can all play at once.
    if (touch.matches && !net) { hands = deal(g.kinds); var many = hands.filter(Boolean).length; g.together = many > 1 && gamepads().length >= many; }
    g.slow = 0; g.at = 0; g.left = dealt ? dealt.left : RULES.PICK;
    g.hands = (dealt ? dealt.hands : []).map(function (h) { return hand(h.who, h.kind); });
    g.round++; g.trucks = []; g.honks = {}; g.bumps = {}; puffs = []; pops = []; falls = [];
    show('scores', false); show('driving', false); show('placing', false);
    g.offers = dealt ? dealt.offers : RULES.offers(g.seats.length, g.round, g.hopeless, Math.random, trail, g.pieces.length);
    g.queue = dealt ? dealt.queue : RULES.order(g.points).map(function (n) { return g.seats[n]; });
    if (dealt) { g.round = dealt.round; g.points = dealt.points; g.pieces = dealt.pieces; g.ids = dealt.ids; g.world = PIECES.world(trail, g.pieces); }
    else if (net) NET.send(dealing());
    g.wait = 0.9; state = 'pick'; shotAll = true;
    $('round').textContent = 'Round ' + g.round; countRound();
    show('banner', false); cards(); chips();
    if (dealt) { notice(''); NET.send({ t: 'here', round: g.round }); }
  }
  function hand(who, kind) { return { who: who, kind: kind, x: 0, y: 0, turn: 0, done: false, wait: 0 }; }
  // The round so far, for the guests. `ids` numbers the next piece: dynamite names what it hits by number, and
  // a guest who came back would otherwise start counting again.
  function dealing() { return { t: 'round', round: g.round, offers: g.offers, queue: g.queue, points: g.points, pieces: g.pieces, ids: g.ids, left: g.left, hands: g.hands.map(function (h) { return { who: h.who, kind: h.kind }; }) }; }
  // Guests answer each round they're dealt. Whoever hasn't gets it again, from the beginning, for as long as pieces are being picked.
  function chase(dt) {
    var late = Object.keys(g.far).filter(function (w) { return g.far[w] && g.kinds[w] === 'person' && g.here[w] !== g.round; });
    if (!late.length) { if (g.slow > 5) notice(''); g.slow = 0; return; }
    var was = g.slow; g.slow += dt;
    if (Math.floor(g.slow / 2.5) > Math.floor(was / 2.5)) late.forEach(function (w) { NET.tell(net.ids[w], opening(+w)); NET.tell(net.ids[w], dealing()); });
    if (was <= 5 && g.slow > 5) notice('Waiting for ' + late.map(function (w) { return nm(w); }).join(' and '));
  }
  function opening(you) { return { t: 'begin', you: you, seats: g ? g.kinds : net.seats, looks: net.looks, stage: TRAILS.map(function (s) { return s.shape; }).indexOf(trail.shape), date: trail.date, size: trail.drivers }; }

  function chips() {
    var box = $('chips'); box.innerHTML = '';
    g.seats.forEach(function (who, n) {
      var c = document.createElement('div'), s = document.createElement('span'), b = document.createElement('b');
      c.className = 'chip' + ((state === 'pick' && g.queue[0] === who) ? ' now' : ''); c.style.background = COLORS[who]; c.style.color = DRAW.INKS[who];
      s.textContent = nm(who); b.textContent = g.points[n]; c.append(s, b); c.setAttribute('aria-label', nm(who) + ', ' + g.points[n] + ' points'); box.appendChild(c);
    });
  }

  // Picking: one at a time, whoever is behind first.
  function cards() {
    var box = $('offers'), who = g.queue[0]; box.innerHTML = '';
    if (who === undefined) return;
    var mine = person(who);
    $('pick-title').textContent = mine ? (g.seats.filter(person).length > 1 ? nm(who) + ', pick a piece' : 'Pick a piece') : nm(who) + ' is picking';
    if (g.offers[g.at].taken) look(1, true);
    g.offers.forEach(function (o, i) {
      var b = document.createElement('button'), c = document.createElement('canvas');
      b.type = 'button'; b.append(c, PIECES.on(trail, o.kind).name); b.disabled = !!o.taken || !mine; b.tabIndex = -1;
      b.style.setProperty('--of', COLORS[who]);
      if (o.taken) { b.className = 'taken'; b.style.setProperty('--by', COLORS[o.by]); }
      else if (mine && i === g.at && !fingers()) b.className = 'at';
      b.addEventListener('click', function () { if (state === 'pick' && !paused && g.queue[0] === who && mine) take(who, i); });
      b.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse' && mine && !o.taken && g.at !== i) { g.at = i; mark(); } });
      box.appendChild(b); DRAW.pieceIcon(c, o.kind);
    });
    mark(); show('pick', true);
  }
  function mark() {
    var mine = person(g.queue[0]);
    [].forEach.call($('offers').children, function (b, i) { b.classList.toggle('at', mine && !fingers() && i === g.at && !g.offers[i].taken); });
    var about = PIECES.on(trail, g.offers[g.at].kind);
    $('pick-about').textContent = mine && !fingers() ? about.about : '';
  }
  function look(way, quiet) {
    for (var n = 0; n < g.offers.length; n++) { g.at = (g.at + way + g.offers.length) % g.offers.length; if (!g.offers[g.at].taken) break; }
    if (!quiet) mark();
  }
  function take(who, i, told) {
    var o = g.offers[i];
    if (!o || o.taken) return;
    if (guest() && !told) { NET.send({ t: 'want', i: i }); return; }
    if (net && net.host) NET.send({ t: 'take', who: who, i: i });
    o.taken = true; o.by = who; g.queue.shift(); SOUND.pick(); g.wait = 0.75; g.left = RULES.PICK;
    g.hands.push(hand(who, o.kind));
    chips();
    if (g.queue.length) cards(); else { cards(); show('pick', false); build(); }
  }

  // Placing: everyone at once on a computer, one after another on a phone.
  function build() {
    state = 'place'; g.left = RULES.PLACE; shotAll = !turnwise() && !(net && touch.matches);
    g.hands.forEach(function (h, i) {
      var s = PIECES.size(h.kind, 0), mid = trail.wide / 2;
      h.x = clamp(mid + (i - (g.hands.length - 1) / 2) * 4 - s.w / 2, 7, trail.wide - 7 - s.w); h.y = Math.round(trail.tall * 0.4); refit(h);
      if (bot(h.who)) h.placer = 1;
    });
    chips(); guide();
  }
  function holding(who) { return active().filter(function (h) { return h.who === who; })[0]; }
  function active() {
    var list = g.hands.filter(function (h) { return !h.done && !h.asked && person(h.who); });
    return turnwise() ? list.slice(0, 1) : list;
  }
  // Fingers move whoever has no controller, if everyone else has one.
  function touched() { var l = active(); return l.filter(function (h) { return !shared() && !hands[h.who].pads.length; })[0] || l[0]; }
  function guide() {
    var list = active(), h = list[0];
    show('placing', touch.matches && !!h && state === 'place');
    if (!h) { var b = g.hands.filter(function (p) { return !p.done; })[0]; if (b) say(human(b.who) && net ? 'Waiting for ' + nm(b.who) : nm(b.who) + ' is building'); return; }
    var name = PIECES.on(trail, h.kind).name, many = g.seats.filter(person).length > 1;
    show('turn', PIECES.KINDS[h.kind].turns > 1);
    if (fingers()) say((many ? nm(h.who) + ': place' : 'Place') + ' your piece', name + '. Drag to move it');
    else if (list.length > 1) say('Place your pieces', keysFor(list));
    else say('Place your piece', PIECES.on(trail, h.kind).about + '<br>' + keysFor(list));
  }
  function keysFor(list) {
    return list.map(function (h) {
      var d = hands[h.who], k = names(d), turns = PIECES.KINDS[h.kind].turns > 1;
      var mouse = d.sets.length && k === SETS[d.sets[0]].says && d.who === g.seats.filter(person)[0] ? ' or mouse' : '';
      return (list.length > 1 ? nm(h.who) + ': ' : '') + '<kbd>' + k[2] + '</kbd>' + mouse + ' move, <i><kbd>' + k[1] + '</kbd> place</i>' + (turns ? ', <i><kbd>' + k[3] + '</kbd> turn</i>' : '');
    }).join('<br>');
  }
  function say(head, more) { $('banner').innerHTML = '<strong>' + head + '</strong>' + (more ? '<span>' + more + '</span>' : ''); show('banner', true); }

  function refit(h) {
    var f = PIECES.fit(trail, g.pieces, h.kind, h.x, h.y, h.turn), key = [f.x, f.y, f.turn, g.pieces.length].join();
    if (key !== h.key) { h.key = key; h.preview = f.ok && PIECES.KINDS[h.kind].type !== 'tool' ? PIECES.world(trail, g.pieces.concat(Object.assign({ id: g.ids }, f))) : null; }
    h.fit = f;
  }
  function nudge(h, way) {
    var s = PIECES.size(h.kind, h.turn);
    // Ground pieces sit wherever they landed, so moving up or down starts from there.
    if (h.fit.ok && PIECES.KINDS[h.kind].ground && (way === 'up' || way === 'down')) h.y = way === 'up' ? h.fit.y - 1 : h.fit.y;
    h.x = clamp(Math.round(h.x) + (way === 'left' ? -1 : way === 'right' ? 1 : 0), 1, trail.wide - 1 - s.w);
    h.y = clamp(Math.round(h.y) + (way === 'up' ? -1 : way === 'down' ? 1 : 0), 2, trail.tall - 2 - s.h);
    refit(h);
  }
  function turn(h) {
    if (PIECES.KINDS[h.kind].turns < 2) return;
    var a = PIECES.size(h.kind, h.turn); h.turn = h.turn ? 0 : 1;
    var b = PIECES.size(h.kind, h.turn); h.x += (a.w - b.w) / 2; h.y += (a.h - b.h) / 2; refit(h); SOUND.pick();
  }
  function put(h) {
    refit(h);
    if (!h.fit.ok) { if (!far(h.who)) refuse(h); return false; }
    if (guest()) { h.asked = true; NET.send({ t: 'put', x: h.fit.x, y: h.fit.y, turn: h.fit.turn }); guide(); return true; }
    settle(h, h.fit); built();
    return true;
  }
  function built() { var now = g; if (g.hands.every(function (o) { return o.done; })) setTimeout(function () { if (g === now && state === 'place') ready(0); }, 450); }
  // The countdown while people pick and place, so nobody can hold up a round. When it runs out, a piece goes down
  // where it's being held, or is skipped if it can't go there. Online, the host's clock is the one that counts.
  function hurry(dt) {
    var late = state === 'pick' ? human(g.queue[0]) : state === 'place' ? (turnwise() ? active() : g.hands.filter(function (h) { return !h.done && human(h.who); })) : null;
    var on = !!late && late.length !== 0;
    show('timer', on);
    if (!on) return;
    g.left -= dt;
    var left = Math.max(0, Math.ceil(g.left)), words = String(left);
    if ($('timer').textContent !== words) { $('timer').textContent = words; $('timer').className = left <= 10 ? 'soon' : ''; }
    if (g.left > 0 || guest()) return;
    if (state === 'pick') {
      var open = g.offers.map(function (o, i) { return i; }).filter(function (i) { return !g.offers[i].taken; });
      take(g.queue[0], open[Math.floor(Math.random() * open.length)]);
    } else {
      late.forEach(function (h) { refit(h); settle(h, h.fit.ok ? h.fit : null); }); built();
    }
  }
  function refuse(h) { SOUND.no(); buzz(40); h.shake = 0.3; }
  // A piece goes down, or dynamite goes off. The host has the last word on where, and `f` is null if there was no room.
  function settle(h, f) {
    h.done = true; h.asked = false;
    if (net && net.host) NET.send({ t: 'placed', who: h.who, fit: f && { kind: f.kind, x: f.x, y: f.y, turn: f.turn }, hits: f && f.hits ? f.hits.map(function (p) { return p.id; }) : [] });
    if (person(h.who)) drag = null;
    if (turnwise()) g.left = RULES.PLACE;
    if (!f) { if (human(h.who)) pop((h.x + 1) * C, h.y * C, 'Out of time, so no piece'); guide(); return; }
    var r = PIECES.rect(f), x = (r.x + r.w / 2) * C, y = (r.y + r.h) * C;
    if (PIECES.KINDS[h.kind].type === 'tool') {
      var big = h.kind === 'bomb', wide = r.w * 20;
      g.pieces = g.pieces.filter(function (p) { return f.hits.indexOf(p) < 0; });
      SOUND.blast(); if (big) setTimeout(SOUND.blast, 160);
      for (var i = 0; i < (big ? 90 : 40); i++) puff(x + rand(-wide, wide), y - rand(0, r.h * C), i % 3 ? '#8FA3AB' : '#E0A23A', big ? 4.5 : 2.6);
    } else {
      g.pieces.push({ kind: f.kind, x: f.x, y: f.y, turn: f.turn, id: g.ids++, owner: h.who });
      SOUND.place(h.kind); for (i = 0; i < 10; i++) puff(x + rand(-r.w * 18, r.w * 18), y, '#F3E6CB', 1.2);
    }
    if (person(h.who)) buzz(20);
    g.world = PIECES.world(trail, g.pieces);
    g.hands.forEach(function (o) { if (!o.done) { refit(o); if (o.placer) { o.placer = 1; } } });
    guide();
  }
  function building(dt) {
    if (net) showGhosts(dt);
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
    if (!b.placer.best) { settle(b, null); built(); return; }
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
    if (!turnwise() || people.length < 2) return [people.concat(bots)];
    return people.map(function (w, i) { return i ? [w] : [w].concat(bots); });
  }
  function ready(turnNumber) {
    g.runs = groups(); g.turn = turnNumber; g.now = g.runs[turnNumber]; g.time = 0; g.after = 0; g.limit = trail.limit; g.honks = {}; g.bumps = {};
    show('placing', false); show('driving', false); letGo();
    if (net && net.host) NET.send({ t: 'ready' });
    if (!turnNumber) { g.trucks = []; g.check = new BOTS.Plan(g.world, g.start, {}); }
    if (g.runs.length > 1) {
      state = 'pass'; shotAll = true; show('banner', false);
      $('pass-title').textContent = nm(g.now[0]) + ', your turn'; $('pass-note').textContent = 'Everyone gets the same trail.';
      DRAW.truckIcon($('pass-truck'), g.now[0], 140); show('pass', true);
    } else line();
  }
  function line() {
    show('pass', false);
    g.now.forEach(function (who) {
      var t = SIM.copy(g.start); t.who = who; t.person = person(who); t.face = 1; t.way = 1; t.shown = true;
      t.snaps = [];
      if (bot(who)) t.driver = new BOTS.Driver(g.world, t, skill);
      g.trucks[seat(who)] = t;
    });
    state = 'ready'; g.count = 2.6; g.told = 9; shotAll = true; hint();
    show('driving', touch.matches && g.now.some(person));
  }
  function hint() {
    var people = g.now.filter(person);
    if (!people.length) { say('Watch this'); return; }
    if (fingers()) { say('Get ready', 'Hold Jump to go higher'); return; }
    say('Get ready', people.map(function (who) {
      var d = hands[who], k = names(d);
      return (people.length > 1 ? nm(who) + ': ' : '') + '<kbd>' + k[0] + '</kbd> drive, <kbd>' + k[1] + '</kbd> jump';
    }).join('<br>') + (people.length === 1 ? ', hold it to go higher' : ''));
  }
  function counting(dt) {
    var set = !guest(); // Guests wait for the host's word.
    if (set && !g.check.over) { g.check.run(5); set = g.check.over; }
    g.trucks.forEach(function (t) { if (set && t.driver && t.driver.plan) set = t.driver.think(9); });
    g.count -= dt;
    if (g.count < 1.6) shotAll = false;
    if (g.count <= 0 && !set) { g.count = 0.05; if (!g.scouting && !guest()) { g.scouting = true; say('The computers are looking for a way through'); } return; }
    if (g.count <= 0) {
      g.hopeless = !g.check.solved; if (g.check.solved) g.path = g.check.path;
      if (net) NET.send({ t: 'go' });
      go();
    }
  }
  function go() {
    g.scouting = false; state = 'drive'; shotAll = false; g.carry = 0; g.beam = 0; show('banner', false); SOUND.count(true);
    pop(g.start.x + 40, g.start.y - 90, 'Go!');
  }

  function running() { return g.now.map(function (w) { return g.trucks[seat(w)]; }).filter(function (t) { return !t.done && !t.dead; }); }
  function driving(dt) {
    var out = running(), people = out.some(function (t) { return human(t.who); });
    // No need to watch the computers at length once everyone else is through or out.
    g.carry += dt * (people || !g.now.some(human) ? 1 : 2.4);
    var steps = Math.min(16, Math.floor(g.carry / SIM.STEP)), n;
    g.carry -= steps * SIM.STEP; if (g.carry > 0.1) g.carry = 0;
    for (n = 0; n < steps; n++) advance();
    if (net) { follow(); beam(dt); }
    if (guest()) return;
    if (!g.after && !running().length) g.after = 1.3;
    if (g.after > 0 && (g.after -= dt) <= 0) { if (g.turn + 1 < g.runs.length) ready(g.turn + 1); else score(); }
  }
  function advance() {
    g.time += SIM.STEP;
    var left = running();
    if (left.length === 1 && g.now.length > 1) g.limit = Math.min(g.limit, g.time + 12);
    if (g.time > g.limit) left.forEach(function (t) {
      // Another device ends its own truck. The host only steps in if it never does.
      if (far(t.who) && (guest() || g.time < g.limit + 5)) return;
      t.dead = 'time'; pop(t.x, t.y - 60, 'Out of time'); tellEnd(t);
    });
    g.now.forEach(function (who) {
      var t = g.trucks[seat(who)], dir = 0, jump = false;
      if (t.dead || far(who)) return;
      if (t.done) { // Roll in past the flag and stop.
        var on = trail.goal.x1 > 1e8 ? 1 : -1, parked = g.trucks.filter(function (o) { return o && o.done && o !== t && o.parkAt; }).length;
        t.parkAt = t.parkAt || trail.flag[0] * C + on * (60 + parked % 4 * 26);
        dir = (t.parkAt - t.x) * on > 45 ? on : 0;
        if (on > 0 && t.x > trail.wide * C - 40) { t.x = trail.wide * C - 40; t.vx = 0; }
      } else if (t.person) {
        var h = hands[who]; dir = (held(h, 'right') ? 1 : 0) - (held(h, 'left') ? 1 : 0); jump = held(h, 'jump');
      } else {
        var m = t.driver.drive(t); dir = m[0]; jump = !!m[1]; if (m[1] === 'again') t.held = false;
      }
      var was = t.done, fall = t.vy, near = t.person ? 1 : 0.35, snag = t.snag;
      SIM.step(t, dir, jump, g.world, 0);
      if (t.driver && !t.done && !t.dead) t.driver.tick(t, 2);
      t.dir = dir;
      if (dir && t.stun <= 0) t.way = dir;
      if (t.jumped) { SOUND.jump(near); dust(t, 4); }
      if (t.snag && !snag) { SOUND.snag(near); if (t.person) buzz(40); }
      if (t.event) { g.bumps[t.by.id] = g.time; if (t.event === 'spring') SOUND.bounce(near); else { SOUND.kick(near); buzz(50); } dust(t, 8); }
      else if (t.hard > 330 && fall > 200) { SOUND.land(near, t.hard); dust(t, 6); }
      if (t.wheels && Math.abs(t.vx) > 160 && Math.random() < 0.07) puff(t.x - t.way * 34, t.y + 28, t.mud ? PIECES.on(trail, 'mud').look[0].length > 1 ? PIECES.on(trail, 'mud').look[0] : '#5A4028' : '#F3E6CB', 0.8);
      if (t.done && !was) { SOUND.finish(); pop(t.x, t.y - 60, nm(who) + ' made it!'); buzz(30); }
      if (t.dead) wreck(t);
      if (t.dead || t.done && !was) tellEnd(t);
    });
  }
  function wreck(t) {
    var near = t.person ? 1 : 0.4, by = t.killer && t.killer.owner;
    SOUND.wreck(t.dead, near); if (t.person) buzz(120);
    t.shown = false;
    if (t.dead === 'fell') {
      for (var i = 0; i < 22; i++) puff(t.x + rand(-44, 44), trail.water * C + rand(-6, 10), DRAW.theme().splash[i % 2], 2.2);
    } else {
      falls.push({ who: t.who, x: t.x, y: t.y, a: t.a, vx: -t.vx * 0.3 + rand(-60, 60), vy: -520, turn: rand(4, 7) * (Math.random() < 0.5 ? -1 : 1), face: t.face });
      for (i = 0; i < 16; i++) puff(t.x + rand(-30, 30), t.y + rand(-20, 20), i % 2 ? '#F3E6CB' : '#8FA3AB', 1.7);
    }
    var y = Math.min(t.y - 60, trail.tall * C - 180);
    if (by !== undefined && by !== null) pop(t.x, y, by === t.who ? 'Caught by their own ' + PIECES.on(trail, t.killer.kind).name.toLowerCase() + '!' : 'Trapped by ' + nm(by) + '!');
    else pop(t.x, y, nm(t.who) + ' is out');
  }

  // ---------- Scores ----------

  function score() {
    if (net && net.host) NET.send({ t: 'score', hopeless: g.hopeless, points: g.points, fates: g.trucks.map(function (t) { return { done: t.done, at: t.at, dead: t.dead, by: t.killer ? t.killer.owner : null }; }) });
    var r = RULES.score(g.trucks), end, best = -1;
    r.points.forEach(function (p, i) { if (p && (best < 0 || p > r.points[best])) best = i; });
    g.history.push(r.all ? 'easy' : best < 0 ? 'hard' : g.seats[best]);
    var before = g.points.slice();
    g.points = g.points.map(function (p, i) { return p + r.points[i]; });
    end = RULES.over(g.points, g.round); state = 'scores'; letGo(); show('driving', false); show('pick', false); show('placing', false); show('banner', false); SOUND.quiet(); chips();
    var most = Math.max.apply(null, g.points), won = g.seats.filter(function (w, i) { return g.points[i] === most; }).map(function (w) { return nm(w); });
    $('scores-title').textContent = end ? (won.length > 1 ? won.join(' and ') + ' tie!' : won[0] + ' wins!') : r.all ? 'Too easy!' : r.none ? 'Too hard!' : 'Round ' + g.round;
    $('scores-note').textContent = r.all ? 'Everybody got through, so nobody scores.' : r.none ? 'Nobody got through.' + (g.hopeless ? ' There’s dynamite next round.' : '') : end ? 'After ' + g.round + ' rounds.' : '';
    show('scores-note', !!$('scores-note').textContent);
    var box = $('bars'), scale = Math.max(RULES.TARGET, most); box.innerHTML = '';
    g.seats.map(function (w, i) { return i; }).sort(function (a, b) { return end ? g.points[b] - g.points[a] : a - b; }).forEach(function (i) {
      var row = document.createElement('div'), c = document.createElement('canvas'), why = document.createElement('span'), bar = document.createElement('i'), n = document.createElement('b'), t = g.trucks[i];
      row.className = 'bar'; row.style.setProperty('--of', COLORS[g.seats[i]]);
      why.textContent = nm(g.seats[i]) + (net && g.seats[i] === net.me ? ' (you): ' : ': ') + (r.parts[i].length ? r.parts[i].map(function (p) { return p[0] + ' +' + p[1]; }).join(', ') : t.done ? 'finished' : { fell: 'fell', cactus: PIECES.on(trail, 'cactus').hit, weed: PIECES.on(trail, 'weed').hit, rock: PIECES.on(trail, 'slide').hit, elk: PIECES.on(trail, 'elk').hit, mud: PIECES.on(trail, 'mud').hit, time: 'ran out of time', left: 'left the game' }[t.dead]);
      var old = document.createElement('i'), fresh = document.createElement('i');
      old.style.width = before[i] / scale * 100 + '%'; fresh.style.width = r.points[i] / scale * 100 + '%'; if (r.points[i]) fresh.className = 'new';
      bar.append(old, fresh); n.textContent = g.points[i]; row.append(c, why, n, bar); box.appendChild(row); DRAW.truckIcon(c, g.seats[i], 56);
    });
    g.over = end;
    $('next').textContent = end ? (net ? 'Back to the crew' : 'Play again') : 'Next round'; show('change', end && !net); show('leave', end); show('end-share', end);
    if (end) {
      countEnd(g.seats.some(function (w, i) { return person(w) && g.points[i] === most; }) ? 'won' : 'lost');
      g.result = { trail: trail.name, winners: won, rounds: g.history.map(function (h) { return DRAW.EMOJI[h] || h; }), points: g.seats.map(function (w, i) { return { name: nm(w), color: COLORS[w], ink: DRAW.INKS[w], points: g.points[i] }; }) };
      g.photo = null; $('recap').textContent = SHARE.recap(g.result); SOUND.fanfare();
    }
    show('scores', true); $('scores').scrollTop = 0;
    if (net && !end) { var said = $('scores-note').textContent; READY.next(function (n) { $('scores-note').textContent = (said ? said + ' ' : '') + (n ? 'The next round starts in ' + n + '.' : 'Here we go.'); show('scores-note', true); }, net.host && function () { if (state === 'scores') nextRound(); }); }
    // A moment's grace, so a last press of Jump doesn't skip the scores.
    $('next').disabled = true;
    if (guest()) { $('next').textContent = 'Waiting for the host'; return; }
    setTimeout(function () { $('next').disabled = false; if (state === 'scores' && !paused && rings()) $('next').focus({ preventScroll: !pad }); }, 600);
  }
  $('next').addEventListener('click', function () { if (state !== 'scores' || guest()) return; SOUND.wake(); if (g.over) { if (net) lobby(); else begin(); } else nextRound(); });
  $('change').addEventListener('click', function () { menu(); });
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
    var W = trail.wide * C, H = trail.tall * C, z = Math.min(1200 / W, 675 / H);
    var view = { x: (W - 1200 / z) / 2, y: H - 675 / z, s: z, w: 1200 / z, h: 675 / z };
    x.scale(view.s, view.s); x.translate(-view.x, -view.y); DRAW.use(x); scene(view); DRAW.use(ctx);
    return c;
  }

  // ---------- Help ----------

  // Written from the rules, keys and pieces themselves, so it stays true when they change.
  function helpText() {
    function rows(list) { return '<table>' + list.map(function (r) { return '<tr><th scope="row">' + r[0] + '</th><td>' + r[1] + '</td></tr>'; }).join('') + '</table>'; }
    function key(k) { return '<kbd>' + k + '</kbd>'; }
    var out = '<ol><li><b>Pick</b> a piece. Whoever’s behind goes first. You get ' + RULES.PICK + ' seconds.</li><li><b>Place</b> it on the trail, to help yourself or to trap the others. You get ' + RULES.PLACE + ' seconds.</li><li><b>Drive</b> to the flag within ' + trail.limit + ' seconds.</li></ol>' +
      '<p>Pieces stay until someone blows them up. First to ' + RULES.TARGET + ' points wins.</p><h3>Points</h3>' +
      rows([['Reach the flag', '+3'], ['First there, or the only one', '+1'], ['Each rival your pieces wreck', '+1'], ['Everybody gets through', 'Nobody scores']]) + '<h3>Controls</h3>';
    var k = PADS[pad] || PADS.xbox;
    if (pad && touch.matches) out += rows([['Pick', 'Stick, then ' + key(k[0])], ['Place', 'Stick, then ' + key(k[0]) + '. ' + key(k[1]) + ' turns some pieces'], ['Drive', 'Stick'], ['Jump', key(k[0]) + ', held for a higher jump'], ['Honk', key(k[2])], ['Pause', key(k[4])]]);
    else if (touch.matches) out += rows([['Pick', 'Tap a piece'], ['Place', 'Drag it, then press Place. Some pieces have a Turn button'], ['Drive', 'Hold the arrows'], ['Jump', 'Hold for a higher jump'], ['Honk', 'Just for fun']]);
    else out += '<div class="keys-table"><table><tr><td></td><th scope="col">Drive</th><th scope="col">Jump, pick, place</th><th scope="col">Move a piece</th><th scope="col">Turn it</th><th scope="col">Honk</th></tr>' +
      SETS.map(function (s, i) { return '<tr><th scope="row">Player ' + (i + 1) + '</th>' + [0, 1, 2, 3, 4].map(function (n) { return '<td>' + key(s.says[n]) + '</td>'; }).join('') + '</tr>'; }).join('') +
      '<tr><th scope="row">Controller</th><td>Stick</td><td>' + key(k[0]) + '</td><td>Stick</td><td>' + key(k[1]) + '</td><td>' + key(k[2]) + '</td></tr></table></div><p>On your own, either of the first two sets works, and so does the mouse for pieces. ' + key('P') + ' pauses and ' + key('M') + ' mutes. On a controller, ' + key(k[4]) + ' pauses.</p>';
    out += '<p>Hold jump for longer to go higher. You can steer in the air.</p><h3>Pieces on ' + trail.name + '</h3><p>Every stage has its own.</p><div id="help-pieces"></div>';
    $('help-text').innerHTML = out;
    Object.keys(PIECES.KINDS).forEach(function (k) {
      var box = document.createElement('div'), c = document.createElement('canvas'), words = document.createElement('p'), name = document.createElement('b');
      name.textContent = PIECES.on(trail, k).name; words.append(name, PIECES.on(trail, k).about); box.append(c, words); $('help-pieces').appendChild(box); DRAW.pieceIcon(c, k);
    });
  }
  function help() {
    helpText(); letGo(); $('help').showModal(); $('help').scrollTop = 0; $('help-title').focus({ preventScroll: true });
  }
  function unhelp() { if ($('help').open) $('help').close(); }
  [].forEach.call(document.querySelectorAll('.ask'), function (b) { b.addEventListener('click', help); });
  $('help-close').addEventListener('click', unhelp);
  $('help').addEventListener('click', function (e) { if (e.target === this) unhelp(); }); // Outside it.

  // ---------- Pausing and sound ----------

  function pauseWords() {
    $('keys').textContent = pauseWhy; if (pauseWhy) $('keys').append(document.createElement('br'));
    $('keys').insertAdjacentHTML('beforeend', 'First to ' + RULES.TARGET + ' points wins.' + (pad ? ' <kbd>' + PADS[pad][4] + '</kbd> pause' : touch.matches ? '' : ' <kbd>M</kbd> sound, <kbd>V</kbd> volume, <kbd>P</kbd> pause') + (net ? '<br>The game carries on while this is open.' : ''));
  }
  var pauseWhy = '';
  function pause(why) {
    if (paused || state === 'menu' || state === 'lobby' || state === 'scores' && (!net || g.over) || state === 'pass' || !g) return;
    paused = true; letGo(); if (!net) SOUND.quiet();
    $('paused-title').textContent = net ? 'Menu' : 'Paused'; $('quit').textContent = net ? 'Leave game' : 'Start over'; show('paused', true);
    pauseWhy = typeof why === 'string' ? why : ''; pauseWords();
    if (rings()) $('resume').focus();
  }
  function resume() { if (!paused) return; unhelp(); paused = false; last = 0; show('paused', false); SOUND.wake(); if (document.activeElement) document.activeElement.blur(); }
  function soundLabel() { $('mute').setAttribute('aria-pressed', SOUND.muted()); $('sound').textContent = SOUND.muted() ? 'Sound: off' : 'Sound: on'; }
  function toggleSound() { SOUND.mute(!SOUND.muted()); soundLabel(); }
  if (window.CONVOY_MUSIC) CONVOY_MUSIC.start({
    game: 'mind-the-gap', muted: SOUND.muted, mute: toggleSound, pause: pause,
    level: function () { return !g || state === 'menu' || state === 'lobby' ? 0 : paused ? (net ? 0.5 : 0) : state === 'scores' || state === 'pass' ? 0.5 : 1; }
  });
  soundLabel();
  $('mute').addEventListener('click', function () { toggleSound(); if (!pad) $('mute').blur(); }); $('sound').addEventListener('click', toggleSound);
  $('pause').addEventListener('click', pause); $('resume').addEventListener('click', resume); $('quit').addEventListener('click', function () { menu(); });
  $('start').addEventListener('click', begin);
  $('pass-go').addEventListener('click', function () { SOUND.wake(); line(); });
  window.addEventListener('blur', function () { if (net) letGo(); else pause(); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { freshen(); if (g && !paused) SOUND.wake(); return; } if (net) letGo(); else pause(); SOUND.sleep(); });
  document.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  // ---------- Mouse and touch ----------

  function toTrail(e) { return [cam.x + e.clientX / cam.s, cam.y + e.clientY / cam.s]; }
  function mouseHand() { var first = g && g.seats.filter(person)[0]; return state === 'place' && !paused && !touch.matches ? holding(first) : null; }
  canvas.addEventListener('pointermove', function (e) {
    if (drag && e.pointerId === drag.id) {
      var h = touched();
      if (state !== 'place' || !h || paused) return;
      h.x += (e.clientX - drag.x) / cam.s / C * 1.15; h.y += (e.clientY - drag.y) / cam.s / C * 1.15; drag.x = e.clientX; drag.y = e.clientY;
      var z = PIECES.size(h.kind, h.turn); h.x = clamp(h.x, 1, trail.wide - 1 - z.w); h.y = clamp(h.y, 2, trail.tall - 2 - z.h);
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
  $('turn').addEventListener('click', function () { var h = touched(); if (h && state === 'place') turn(h); });
  $('put').addEventListener('click', function () { var h = touched(); if (h && state === 'place') put(h); });

  function me() { var l = g && g.now ? g.now.filter(person) : [], w = l.filter(function (n) { return !shared() && !hands[n].pads.length; })[0]; if (w === undefined) w = l[0]; return w === undefined || w === null ? null : hands[w]; }
  // One pad for both ways, so a thumb can slide across without lifting.
  var steer = $('steer'), steering = null;
  function aim(e) { var h = me(), r = steer.getBoundingClientRect(), right = e.clientX > r.left + r.width / 2; if (!h) return; h.held.left = !right; h.held.right = right; steer.className = right ? 'right' : 'left'; }
  steer.addEventListener('pointerdown', function (e) { e.preventDefault(); steering = e.pointerId; try { steer.setPointerCapture(steering); } catch (err) {} aim(e); });
  steer.addEventListener('pointermove', function (e) { if (e.pointerId === steering) aim(e); });
  ['pointerup', 'pointercancel'].forEach(function (n) { steer.addEventListener(n, function (e) { if (e.pointerId !== steering) return; steering = null; steer.className = ''; var h = me(); if (h) h.held.left = h.held.right = false; }); });
  $('jump').addEventListener('pointerdown', function (e) { e.preventDefault(); try { $('jump').setPointerCapture(e.pointerId); } catch (err) {} $('jump').classList.add('down'); var h = me(); if (h) h.held.jump = true; });
  ['pointerup', 'pointercancel'].forEach(function (n) { $('jump').addEventListener(n, function () { $('jump').classList.remove('down'); var h = me(); if (h) h.held.jump = false; }); });

  $('honk').addEventListener('pointerdown', function (e) { e.preventDefault(); SOUND.wake(); var h = me(); if (h) press(h.who, 'honk'); });

  // ---------- Playing online ----------

  var WHY = {
    service: 'Couldn’t reach the service that connects players. Check your connection and try again.',
    nobody: 'No game has that code. Check it with whoever is hosting.',
    unreachable: 'Couldn’t connect to that game. Some mobile, work and school networks block direct connections, so try another network.',
    ended: 'The host ended the game.',
    full: 'That game is full.', busy: 'That game has already started. Try again when it’s over.',
    version: 'You have different versions of the game. Both of you: reload the page.', gone: 'The connection to the host was lost. If they’re still playing, press Join to get your truck back.'
  };
  function notice(text) { $('notice').textContent = text; show('notice', !!text); }

  var READY = window.CONVOY_READY({
    net: NET, box: $('lobby-ready'), go: $('online-start'), seat: whose, name: function (i) { return nm(i); }, changed: function () { if (net && !g) crew(); },
    can: function () { return !!net && net.seats.filter(function (s) { return s !== 'off'; }).length >= 2; }
  });
  function address(hash) { try { history.replaceState(null, '', location.pathname + location.search + hash); } catch (e) {} }

  // The first online screen, with a note if something went wrong.
  function online(note, code, back) {
    menu(back); state = 'lobby'; show('menu', false); show('online', true); show('choose', true); show('lobby', false);
    $('online-title').textContent = !note ? 'Play online' : code ? 'Couldn’t join' : 'Something went wrong'; $('online-note').className = note ? 'wrong' : ''; if (code) $('code').value = code; $('online-note').textContent = note || 'Everyone plays on their own device. One person hosts and invites up to seven friends.';
    if (rings()) $('host').focus();
  }
  function waiting(title, note) { $('online-title').textContent = title; $('online-note').textContent = note; show('choose', false); show('lobby', true); show('invite', false); show('crew', false); show('online-start', false); document.querySelector('#lobby .stage').hidden = true; }
  function hostGame(was) {
    online(); waiting('One moment', 'Setting up your game.');
    net = { host: true, me: 0, seats: NOBODY.slice(), ids: {}, keys: {}, back: {}, looks: trucks.map(function (l) { return l.slice(); }) }; // keys: whose seat it is, back: seats to give back next round
    if (favorite) relook(0, favorite[0], favorite[1]);
    NET.seating(function () { return net && net.seats.map(function (s, i) { return !i ? null : s === 'person' ? net.ids[i] : undefined; }); });
    NET.host({
      ready: function (code) { net.code = code; lobby(); }, lost: function (why) { online(WHY[why]); }, stale: function () { freshen(true); },
      // Once a game is on, only someone who dropped out of it can come in.
      allow: function (key) { return state === 'lobby' || !!g && seatOf(key) > 0; },
      joined: function (id, key) {
        var i = seatOf(key);
        if (!i) for (i = 1; i < SEATS; i++) if (net.seats[i] !== 'person') break;
        net.seats[i] = 'person'; net.ids[i] = id; net.keys[i] = key; SOUND.pick();
        if (!g) { crew(); return; }
        net.back[i] = true;
        if (state === 'pick') { seatBack(i); chips(); cards(); NET.tell(id, opening(i)); NET.tell(id, dealing()); } else NET.tell(id, { t: 'soon', seats: net.seats, looks: net.looks, you: i });
      },
      left: function (id) { var who = whose(id); if (who < 0) return; delete net.ids[who]; delete net.back[who]; net.seats[who] = 'computer'; notice(''); if (g) standIn(who); else crew(); },
      aside: function (id, away) { var who = whose(id); if (g && who >= 0) notice(away ? nm(who) + ' has stepped away' : ''); },
      broke: function () {},
      message: function (id, m) { var who = whose(id); if (who >= 0) { if (g) { if (g.far[who]) fromGuest(who, id, m); } else if (m.t === 'look') { relook(who, num(m.car, 0, 3) | 0, num(m.paint, 0, 7) | 0); crew(); } } }
    }, was);
  }
  // A line to the host that drops is tried again by itself, for as long as we'd wait for a host to begin with.
  var AGAIN = 600000, retry = 0;
  function joinGame(code, since) { // `since`: when the line dropped, while getting back in
    code = NET.clean(code);
    if (code.length < 6) { $('online-note').textContent = 'The code is six letters.'; $('code').focus(); return; }
    var words = 'Lost the line to the host. Trying to get you back in, so keep this open. Press Back to stop.';
    online('', '', !!since); address('#join-' + code); waiting(since ? 'Reconnecting' : 'Joining ' + code, since ? words : 'Looking for the game.'); net = { host: false, me: -1, seats: [], ids: {}, looks: trucks }; home = stage;
    NET.join(code, {
      // Losing the host usually means their page is reloading, or on its way to another game, so wait for them.
      lost: function (why) {
        if (why === 'gone') { joinGame(code, Date.now()); return; }
        // This device may be the one that's offline for a moment.
        if (since && (why === 'service' || why === 'unreachable') && Date.now() - since < AGAIN) { retry = setTimeout(joinGame, 3000, code, since); return; }
        online(WHY[since && why === 'nobody' ? 'gone' : why] || WHY.unreachable, code);
      },
      stale: function () { waiting('Different versions', 'You and the host have different versions of the game. Both should update in a moment. If not, ask them to reload the page and send a new link.'); freshen(true); },
      missing: function () { if (since) waiting('Reconnecting', words); else waiting('Waiting for the host', 'They may have switched apps to send the link. You’ll join as soon as they’re back in the game, so keep this open. If they started over, ask for a new link. This code is ' + code + '.'); }, message: function (id, m) { fromHost(m); },
      idle: function () { return !g; },
      broke: function (type, e) { notice('Something went wrong on this device (' + type + ': ' + (e && e.message || e) + ')'); },
      aside: function (id, away) { notice(away ? 'Waiting for the host, who has stepped away' : ''); }
    });
  }
  // The empty seat that belongs to whoever has this key, or 0.
  function seatOf(key) { for (var i = 1; i < SEATS; i++) if (net.keys[i] === key && net.seats[i] !== 'person' && (!g || g.seats.indexOf(i) >= 0)) return i; return 0; }
  function seatBack(who) { delete net.back[who]; g.kinds[who] = 'person'; g.far[who] = true; NET.send({ t: 'back', who: who }); notice(''); }
  function whose(id) { for (var i = 1; i < SEATS; i++) if (net.ids[i] === id) return i; return -1; }

  // Everyone waits here until the host starts. The host comes back here from the end screen.
  function lobby() {
    countEnd('left');
    g = null; hands = []; paused = false; fitting = -1; state = 'lobby'; shotAll = true; letGo(); SOUND.quiet(); notice('');
    ['pick', 'scores', 'paused', 'placing', 'driving', 'banner', 'round', 'pause', 'choose', 'menu', 'garage'].forEach(function (id) { show(id, false); });
    $('chips').innerHTML = ''; show('online', true); show('lobby', true); show('crew', true);
    show('invite', net.host); show('online-start', net.host); document.querySelector('#lobby .stage').hidden = false;
    $('online-title').textContent = net.host ? 'Invite friends' : 'You’re in';
    $('online-note').textContent = net.host ? 'Send them the link, or tell them the code. Then come back here: friends can’t join while you’re in another app.' : 'The host starts once everyone’s ready.';
    if (net.host) { $('the-code').textContent = net.code; show('copy-link', !!NET.link()); }
    crew();
    // While connecting, Back was the only choice. A stray press shouldn't leave, or start before friends arrive.
    if (pad && net.host) $(NET.link() && !Object.keys(net.ids).length ? 'copy-link' : 'online-start').focus();
  }
  function crew() {
    stages();
    if (net.host) Object.keys(net.ids).forEach(function (i) { NET.tell(net.ids[i], { t: 'lobby', seats: net.seats, looks: net.looks, stage: stage, you: +i }); });
    var box = $('crew'), at = [].indexOf.call(box.querySelectorAll('button'), document.activeElement); box.innerHTML = '';
    net.seats.forEach(function (s, i) {
      var words = i === net.me ? 'You' : s === 'person' ? (i ? 'Friend' : 'Host') : s === 'computer' ? 'Computer' : 'Not playing'; if (s === 'person' && READY.is(i)) words += ', ready';
      box.appendChild(card(i, s, words, i === net.me || net.host && s !== 'person', net.host && s !== 'person' && function () { net.seats[i] = s === 'computer' ? 'off' : 'computer'; crew(); $('crew').querySelectorAll('.role')[i].focus(); }));
    });
    if (at >= 0) box.querySelectorAll('button')[at].focus(); // Friends arriving don't move the choice.
    if (fitting >= 0 && fitting !== net.me && net.seats[fitting] === 'person') { fitting = -1; show('garage', false); show('online', true); } // A friend took the seat being painted.
    garage();
    READY.open(net.host);
  }
  // Someone left mid-game, so a computer takes their truck from here on.
  function standIn(who) {
    g.kinds[who] = 'computer'; NET.send({ t: 'left', who: who }); notice(nm(who) + ' left, so a computer takes over'); setTimeout(function () { if (g) notice(''); }, 4000);
    var t = g.trucks[seat(who)], h = g.hands.filter(function (o) { return o.who === who; })[0];
    if ((state === 'drive' || state === 'ready') && t && !t.done && !t.dead) { t.dead = 'left'; t.shown = false; tellEnd(t); }
    delete g.far[who];
    if (state === 'pick') cards();
    if (state === 'place' && h && !h.done) { h.placer = 1; guide(); }
  }

  function num(v, a, b) { v = +v; return v >= a && v <= b ? v : a; } // Also catches anything that isn't a number.
  function fromGuest(who, id, m) {
    var h = g.hands.filter(function (o) { return o.who === who && !o.done; })[0];
    if (m.t === 'here') g.here[who] = m.round;
    else if (m.t === 'honk') { if (honk(who)) NET.send({ t: 'honk', who: who }, id); }
    else if (m.t === 'want') { if (state === 'pick' && g.queue[0] === who) take(who, num(m.i, 0, 9)); }
    else if (m.t === 'ghost') { if (state === 'place' && h) { moveGhost(h, m); NET.send({ t: 'ghost', who: who, x: h.x, y: h.y, turn: h.turn }, id); } }
    else if (m.t === 'put') { if (state === 'place' && h) { moveGhost(h, m); if (!put(h)) NET.tell(id, { t: 'no' }); } }
    else if (m.t === 'p') { if (state === 'drive' && Array.isArray(m.l) && m.l[0]) { m.l = [m.l[0]]; m.l[0][0] = who; snapshot(m); NET.send(m, id); } }
    else if (m.t === 'end') { if (state === 'drive') { m.who = who; if (ended(m)) NET.send(m, id); } }
  }
  function fromHost(m) {
    if (m.looks) { if (!DRAW.proper(m.looks)) return; net.looks = m.looks; DRAW.dress(net.looks); }
    if (m.t === 'lobby') {
      var first = net.me < 0; net.seats = m.seats; net.me = m.you;
      stage = Math.round(num(m.stage, -1, TRAILS.length - 1));
      if (fitting >= 0 && !g) crew(); else lobby();
      if (first && favorite) NET.send({ t: 'look', car: favorite[0], paint: favorite[1] });
      return;
    }
    if (m.t === 'soon') { net.seats = m.seats; net.me = m.you; waiting('You’re back in', 'You’ll get your truck back when the next round starts.'); return; }
    if (m.t === 'begin') { net.seats = m.seats; if (m.you > 0) net.me = m.you; visit(num(m.stage, 0, TRAILS.length - 1) | 0, num(m.size, 2, SEATS) | 0, /^\d{4}-\d\d-\d\d$/.test(m.date) ? m.date : null); start(m.seats); return; }
    if (!g) return;
    var h = g.hands && g.hands.filter(function (o) { return o.who === m.who; })[0], mine = g.hands && g.hands.filter(function (o) { return person(o.who); })[0];
    if (m.t === 'round') nextRound(m);
    else if (m.t === 'take') take(m.who, m.i, true);
    else if (m.t === 'ghost') { if (h && far(m.who)) moveGhost(h, m); }
    else if (m.t === 'no') { if (mine) { mine.asked = false; refit(mine); refuse(mine); guide(); } }
    else if (m.t === 'placed') { if (h) { if (m.fit) m.fit.hits = g.pieces.filter(function (p) { return m.hits.indexOf(p.id) >= 0; }); settle(h, m.fit); } }
    else if (m.t === 'honk') { if (far(m.who)) honk(m.who); }
    else if (m.t === 'ready') ready(0);
    else if (m.t === 'go') go();
    else if (m.t === 'p') snapshot(m);
    else if (m.t === 'end') ended(m);
    else if (m.t === 'back') g.kinds[m.who] = 'person';
    else if (m.t === 'left') { g.kinds[m.who] = 'computer'; notice(nm(m.who) + ' left, so a computer takes over'); setTimeout(function () { if (g) notice(''); }, 4000); if (state === 'place') guide(); }
    else if (m.t === 'score') {
      g.hopeless = m.hopeless; g.points = m.points;
      g.trucks = m.fates.map(function (f, i) { var t = g.trucks[i] || SIM.copy(g.start); t.who = g.seats[i]; t.done = f.done; t.at = f.at; t.dead = f.dead; t.killer = f.by === null ? null : { owner: f.by }; return t; });
      score();
    }
  }

  function moveGhost(h, m) { h.x = num(m.x, 0, trail.wide); h.y = num(m.y, 0, trail.tall); h.turn = m.turn ? 1 : 0; h.seen = true; refit(h); }
  // Let the others watch pieces being moved about.
  function showGhosts(dt) {
    g.ghosts = (g.ghosts || 0) - dt;
    if (g.ghosts > 0) return;
    g.ghosts = 0.1;
    g.hands.forEach(function (h) {
      if (h.done || h.asked || far(h.who) || h.placer && !h.glide) return;
      var key = [h.x.toFixed(1), h.y.toFixed(1), h.turn].join();
      if (key !== h.told) { h.told = key; NET.send({ t: 'ghost', who: h.who, x: +h.x.toFixed(1), y: +h.y.toFixed(1), turn: h.turn }); }
    });
  }
  // Twenty times a second, where this device's trucks are.
  function beam(dt) {
    g.beam -= dt;
    if (g.beam > 0) return;
    g.beam = 0.05;
    var list = g.now.map(function (w) { return g.trucks[seat(w)]; }).filter(function (t) { return !far(t.who) && !t.dead; });
    if (list.length) NET.send({ t: 'p', l: list.map(function (t) { return [t.who, t.x, t.y, t.a, t.vx, t.way, t.spin, t.sink[0], t.sink[1]].map(function (v) { return Math.round(v * 100) / 100; }); }) });
  }
  function snapshot(m) {
    m.l.forEach(function (p) {
      var t = g.trucks[seat(p[0])];
      if (!t || !t.snaps || !far(p[0]) || p.length !== 9 || !p.every(isFinite)) return;
      t.snaps.push({ at: performance.now(), p: p }); if (t.snaps.length > 12) t.snaps.shift();
    });
  }
  // Other devices' trucks are shown a tenth of a second late, which leaves room to smooth between reports.
  function follow() {
    var now = performance.now() - 110;
    g.now.forEach(function (who) {
      var t = g.trucks[seat(who)], s = t.snaps, n = 0;
      if (!far(who) || t.dead || !s.length) return;
      while (n < s.length - 1 && s[n + 1].at <= now) n++;
      var a = s[n].p, b = (s[n + 1] || s[n]).p, k = s[n + 1] ? clamp((now - s[n].at) / (s[n + 1].at - s[n].at || 1), 0, 1) : 0, turn = b[3] - a[3];
      if (turn > Math.PI) turn -= Math.PI * 2; else if (turn < -Math.PI) turn += Math.PI * 2;
      t.x = a[1] + (b[1] - a[1]) * k; t.y = a[2] + (b[2] - a[2]) * k; t.a = a[3] + turn * k; t.vx = a[4]; t.way = a[5] < 0 ? -1 : 1; t.spin = a[6] + (b[6] - a[6]) * k; t.sink = [a[7], a[8]];
    });
  }
  function tellEnd(t) { if (net) NET.send({ t: 'end', who: t.who, done: t.done, at: t.at, dead: t.dead, by: t.killer ? t.killer.id : null, x: Math.round(t.x), y: Math.round(t.y) }); }
  // Word that a truck finished or crashed. False if we already knew.
  function ended(m) {
    var t = g.trucks[seat(m.who)];
    if (!t || t.done || t.dead) return false;
    if (m.done) { t.done = true; t.at = num(m.at, 1, 999); SOUND.finish(); pop(t.x, t.y - 60, nm(t.who) + ' made it!'); return true; }
    t.dead = ['fell', 'cactus', 'weed', 'rock', 'elk', 'mud', 'time', 'left'].indexOf(m.dead) < 0 ? 'fell' : m.dead;
    t.killer = g.pieces.filter(function (p) { return p.id === m.by; })[0] || null;
    if (t.dead === 'left') { t.shown = false; return true; }
    t.x = num(m.x, 0, trail.wide * C); t.y = num(m.y, -500, trail.tall * C + 200);
    if (t.dead === 'time') pop(t.x, t.y - 60, 'Out of time'); else wreck(t);
    return true;
  }

  $('go-online').addEventListener('click', function () { SOUND.wake(); online(); });
  $('host').addEventListener('click', function () { hostGame(); });
  $('join').addEventListener('submit', function (e) { e.preventDefault(); SOUND.wake(); joinGame($('code').value); });
  $('online-start').addEventListener('click', function () { READY.start(begin); });
  $('online-back').addEventListener('click', function () { if (net) online(); else menu(); });
  $('copy-link').addEventListener('click', function () {
    var b = $('copy-link'), link = NET.link();
    function tell(words) { b.textContent = words; clearTimeout(b.timer); b.timer = setTimeout(function () { b.textContent = touch.matches ? 'Send link' : 'Copy link'; }, 2000); }
    function copy() { SHARE.copy(link).then(function () { tell('Copied!'); }, function () { tell('Didn’t work'); }); }
    if (touch.matches && navigator.share) navigator.share({ title: 'Mind the Gap', text: 'Join my game of Mind the Gap', url: link }).catch(function (e) { if (e.name !== 'AbortError') copy(); }); else copy();
  });
  if (touch.matches) $('copy-link').textContent = 'Send link';
  // An invite link ends in #join- and the code.
  function invited() {
    var m = /^#join-([A-Za-z]{6})$/.exec(location.hash);
    if (!m) return;
    joinGame(m[1]);
    return true;
  }
  window.addEventListener('hashchange', invited);

  // ---------- Drawing ----------

  function puff(x, y, color, size) { if (puffs.length < 160) puffs.push({ x: x, y: y, color: color, r: rand(4, 8) * size, up: rand(16, 46) * size, age: 0 }); }
  function dust(t, n) { for (var i = 0; i < n; i++) puff(t.x + rand(-30, 30), t.y + 28, '#F3E6CB', 1); }
  function pop(x, y, text) { pops.push({ x: clamp(x, 130, trail.wide * C - 130), y: Math.max(130, y), text: text, age: 0 }); }

  function resize() { vw = window.innerWidth; vh = window.innerHeight; ratio = Math.min(2, window.devicePixelRatio || 1); canvas.width = vw * ratio; canvas.height = vh * ratio; cam = null; }

  // The whole trail if it fits at a readable size. Otherwise follow whoever is building or driving.
  function aimCamera(dt) {
    var W = trail.wide * C, H = trail.tall * C;
    var fit = Math.min(vw / W, vh / H), least = vh > vw ? 0.52 : 0.5, want = { s: fit }, foot = 0, spot = null;
    if (fingers() && (state === 'place' || state === 'ready' || state === 'drive')) foot = vh < 480 ? 62 : 116;
    if (fit < least && !shotAll) {
      if (state === 'place') { var h = active()[0] || g.hands.filter(function (p) { return !p.done; })[0]; if (h) { var z = PIECES.size(h.kind, h.turn); spot = [(h.x + z.w / 2) * C, (h.y + z.h / 2) * C, 0.5]; } }
      else if (g && g.now && (state === 'ready' || state === 'drive')) {
        var list = g.now.map(function (w) { return g.trucks[seat(w)]; }), mine = list.filter(function (t) { return t.person && !t.dead && !t.done; });
        var lead = mine[0] || list.filter(function (t) { return t.person && t.done; })[0] || running()[0] || list[0];
        // Look further the way they're going.
        spot = [clamp(lead.x, 0, W), Math.min(lead.y, H - 180), lead.way < 0 ? 0.64 : 0.36];
        if (mine.length > 1) { // Sharing a screen: keep everyone in the picture, as close as that allows.
          var xs = mine.map(function (t) { return t.x; }), ys = mine.map(function (t) { return Math.min(t.y, H - 180); });
          var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
          least = clamp(Math.min(vw / (x1 - x0 + 520), vh / (y1 - y0 + 420)), fit, least);
          spot = [(x0 + x1) / 2, (y0 + y1) / 2, 0.5];
        }
      }
    }
    if (spot) {
      want.s = least;
      var w = vw / least, h2 = (vh - foot) / least;
      want.x = w > W + 120 ? W / 2 - w / 2 : clamp(spot[0] - w * spot[2], -60, W + 60 - w);
      want.y = h2 > H ? H - h2 : clamp(spot[1] - h2 * 0.55, -200, H - h2);
      if (vh > vw && h2 > H) want.y += (h2 - H) * 0.35;
    } else {
      want.x = W / 2 - vw / fit / 2;
      want.y = vh / fit > H + 220 ? H / 2 - vh / fit / 2 : H - vh / fit;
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
    if (state === 'place') DRAW.plot(trail, view);
    if (live) DRAW.birds(g.world, t); // Behind their nests.
    g.pieces.forEach(function (p) {
      var bump = g.bumps && g.bumps[p.id] !== undefined && live ? t - g.bumps[p.id] : 9;
      DRAW.piece(p, t, bump, g.world.elk.concat(live ? g.world.birds : []).filter(function (e) { return e.piece === p; })[0], view);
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
      if (h.done || far(h.who) && !h.seen || (h.placer && (h.placer === 1 || !h.glide)) || (!h.placer && !h.asked && !far(h.who) && active().indexOf(h) < 0)) return;
      ctx.save(); if (h.shake > 0) { h.shake -= dt; ctx.translate(Math.sin(h.shake * 50) * 6, 0); }
      DRAW.ghost(h.fit, h.who, clock, h.preview); ctx.restore();
    });
    if (state === 'ready' || state === 'drive' || state === 'scores') {
      var list = g.now.map(function (w) { return g.trucks[seat(w)]; }).filter(Boolean).sort(function (a, b) { return (a.person ? 1 : 0) - (b.person ? 1 : 0); });
      list.forEach(function (t) {
        if (!t.shown) return;
        t.face += clamp(t.way - t.face, -dt * 12, dt * 12);
        if (t.shown && !t.dead) DRAW.lights(t.x, t.y, t.a, t.face);
        DRAW.outlined(function () { DRAW.truck(t.who, t.x, t.y + Math.min(24, t.deep * 14), t.a, t.face, t.sink, t.spin); }); // Lower as quicksand takes it.
        var loud = (clock - (g.honks[t.who] || -9)) / 0.45; if (loud >= 0 && loud < 1 && !t.dead) DRAW.honk(t.x, t.y, t.way < 0 ? -1 : 1, loud);
      });
      falls.forEach(function (f) { DRAW.outlined(function () { DRAW.truck(f.who, f.x, f.y, f.a, f.face, [0, 0], 0); }); });
      // Names, stacked where trucks are bunched up.
      var tags = [];
      if (state !== 'scores') list.slice().reverse().forEach(function (t) {
        if (!t.shown) return;
        var y = t.y - 42;
        for (var n = 0; n < 4; n++) if (tags.some(function (o) { return Math.abs(o[0] - t.x) < 74 && Math.abs(o[1] - y) < 34; })) y -= 35;
        tags.push([t.x, y]); DRAW.tag(t.who, t.x, y, t.person && g.seats.filter(person).length === 1 ? 'You' : nm(t.who));
      });
      if (state === 'drive' && g.limit - g.time < 10 && running().length) DRAW.text(String(Math.ceil(g.limit - g.time)), cam.x + cam.w / 2, cam.y + 150 / cam.s, 64 / cam.s, '#A3352A', '#FBF6EA');
    }
    pops.forEach(function (p) { ctx.globalAlpha = 1 - Math.pow(p.age / 1.6, 3); DRAW.text(p.text, p.x, p.y - 34 * p.age, 32, '#22333F', '#FBF6EA'); });
    ctx.globalAlpha = 1;
  }

  function tick(now) {
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0; last = now;
    readPads(dt);
    if (!paused || net) {
      clock += dt;
      if (g) hurry(dt); else show('timer', false);
      if (state === 'pick') {
        if (net && net.host) chase(dt);
        if (g.queue.length && bot(g.queue[0]) && (g.wait -= dt) <= 0) take(g.queue[0], BOTS.choose(g.offers, g.hopeless, g.pieces.length));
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
  DRAW.use(ctx); resize();
  var asked = location.hash, open = NET.kept();
  menu();
  if (asked) { address(asked); invited(); } else if (open) hostGame(open);
  requestAnimationFrame(tick);
  window.BAD_ROAD = { peek: function () { return { state: state, paused: paused, game: g, cam: cam, net: net }; } }; // For the browser checks in tests/.
})();
