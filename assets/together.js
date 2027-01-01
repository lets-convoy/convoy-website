// Playing online, for any game. Three parts:
//   CONVOY_NET(o)    the line between devices. o: { game: its folder in games/, or '' for the front page, name, version, most: guests at most, stays: true if the host leaving a game ends the group }
//   CONVOY_ROOM(o)   everything around a game: hosting, codes, invite links, the lobby, and people leaving and coming back
//   CONVOY_READY(o)  Ready, the countdown and "Pick another game", for the older games that draw a lobby of their own
// A group keeps its code from game to game. When the host opens another game, or the front page, everyone else's page follows.
// A game only decides what to send while it's played. Needs server.js and end.js (for copying) first, and together.css for the looks.
// Changing this file changes every online game, so run each one's tests/online.js.

// ---------- The line ----------

// One device hosts, the others connect straight to it over WebRTC, and the host passes on what everyone needs to know. Our play server
// introduces the devices to each other, and passes the game along when they can't reach each other. If it isn't answering, PeerJS's free
// public service does both. server.js picks.
// Every page uses the same kind of code, so a code works wherever the group is: the wrong page is told which one to open instead.
window.CONVOY_NET = (function () {
  'use strict';
  var HERE = document.currentScript.src;
  return function (o) {
  // Raise a game's version when its messages change.
  var PREFIX = 'letsconvoy-group-', HOME = new URL('../', HERE), GAME = o.game || '', VERSION = o.version || 1;
  var LETTERS = 'BCDFGHJKLMNPQRSTVWXZ', SERVER = window.CONVOY_SERVER || { meet: function () { return { letters: LETTERS, options: {} }; } }, place = null, MAX = o.most || 3; // no vowels, so no words
  var PATIENCE = 600000, QUIET = 15000, ASIDE = 60000, LOBBY = 8000, FROZE = 8000; // how long to wait for a silent device, for one whose page is in the background, and for the host before a game
  var peer = null, conns = [], on = {}, hosting = false, code = '', beat = 0, live = 0, joined = false, token = '', hid = 0, moving = false, saved = null, order = [], api;
  // Trail Crew opens games in a frame, for a visit. The group there is its own, and never goes anywhere.
  var framed = window.top !== window && !window.CONVOY_SHELLED;

  // Lets the host know a guest who drops out and comes back, so they get their own seat again.
  var KEY = framed ? GAME + '-guest' : 'convoy-guest', GROUP = framed ? GAME + '-hosting' : 'convoy-hosting', key = '';
  try { key = sessionStorage.getItem(KEY) || ''; } catch (e) {}
  if (!key) { key = Math.random().toString(36).slice(2) + Date.now().toString(36); try { sessionStorage.setItem(KEY, key); } catch (e) {} }

  function library() {
    return new Promise(function (done, fail) {
      if (window.Peer) { done(); return; }
      var s = document.createElement('script');
      s.src = new URL('peerjs.min.js', HERE).href; s.onload = done; s.onerror = function () { s.remove(); fail(); };
      document.head.appendChild(s);
    });
  }
  function options(more) { return Object.assign({ debug: 0 }, more, place.options, window.CONVOY_ONLINE_SERVICE); } // The tests point it at a service of their own.
  function call(name, a, b) { if (on[name]) on[name](a, b); }
  function clean(text) { return String(text).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6); }
  // Friends go by their high score initials, when they've given some. Nothing else typed by anyone is ever shown.
  function initials(v) { return typeof v === 'string' && /^[A-Z0-9]{3}$/.test(v) ? v : ''; }
  var seats = null, heard = [];
  function seatNames() { var at = hosting && seats && seats(); return at ? Array.prototype.slice.call(at, 0, 8).map(function (id) { return api.who(id); }) : undefined; }
  function myInitials() { try { return initials(JSON.parse(localStorage.getItem('high-scores-name'))); } catch (e) { return ''; } }

  // ---------- The shell ----------

  // A group lives inside party.html, which stays loaded while the pages in it change, so a call (talk.js) isn't cut.
  // On letsconvoy.dev only, so it stays out of the way of local changes and tests. Set window.CONVOY_PARTY_HERE to try it.
  function shell() { return window.CONVOY_SHELLED ? window.parent.CONVOY_SHELL : null; }
  function inParty(address) {
    if (window.top !== window || !/^https?:$/.test(location.protocol) || !(location.hostname === 'letsconvoy.dev' || window.CONVOY_PARTY_HERE)) return address;
    return new URL('party.html#' + encodeURIComponent(address.slice(HOME.href.length)), HOME).href;
  }
  // Moves this page into the shell, where it opens or joins the same group again. False if there's nowhere to move.
  function moveIn(hash) {
    var here = location.origin + location.pathname + location.search + hash, to = inParty(here);
    if (to === here) return false;
    moving = true; shut(); location.replace(to); return true;
  }
  // What the call needs to know: which group this is, who's been let into it, and who's been removed.
  function tellShell() {
    var s = shell(); if (!s) return;
    s.group({ code: code, host: hosting, key: key, keys: conns.filter(function (c) { return c.welcome; }).map(function (c) { return c.key; }), barred: saved ? saved.barred || [] : [], order: order });
  }
  function noShell() { var s = shell(); if (s) s.group(null); }

  function radio(role) { if (window.CONVOY_RADIO) window.CONVOY_RADIO.role(role); }
  // What a host needs to open the same group again: after a reload, or in the next game.
  function keep(v) { saved = v; try { if (v) sessionStorage.setItem(GROUP, JSON.stringify(v)); else sessionStorage.removeItem(GROUP); } catch (e) {} }
  function kept() { try { var v = JSON.parse(sessionStorage.getItem(GROUP)); return v && /^[A-Z]{6}$/.test(v.code) && Date.now() - v.at < 600000 ? v : null; } catch (e) { return null; } }
  function guests() { return hosting ? conns.filter(function (c) { return c.welcome; }).map(function (c) { return c.peer; }) : []; }
  function page(game) { return new URL((game ? 'games/' + game + '/' : '') + (game === 'supply-line' ? 'together.html' : 'index.html'), HOME).href; } // Supply Line's online game is still on a page of its own
  // The host takes everyone to another game, or to the front page to pick one.
  function go(game) {
    if (moving || framed || !hosting || !code) return false;
    moving = true; keep(Object.assign({}, saved, { at: Date.now() }));
    conns.forEach(function (c) { put(c, { t: 'room-go', game: game }); });
    setTimeout(function () { location.assign(inParty(page(game))); }, guests().length ? 300 : 0); // Long enough for the word to leave
    return true;
  }
  // The host is on another page. It's only ever a page of ours, whatever they say.
  function follow(game) {
    if (moving || framed || typeof game !== 'string' || !/^([a-z-]+(\/long)?)?$/.test(game) || game === GAME) return false;
    var c = code; moving = true; shut(); try { sessionStorage.setItem('convoy-joined', c); } catch (e) {} // They've said yes to this group
     location.replace(inParty(page(game) + '#join-' + c)); return true;
  }
  // Leaving in the middle of a game takes the group back to the front page. Leaving a lobby ends it.
  function close() {
    if (moving) return;
    if (!hosting || !peer) { if (!hosting && code && shell()) shell().leaving(); shut(); return; } // A guest leaving the group leaves its call too
    if (!api.lobby && !o.stays && guests().length && go('')) { on = {}; return; } // The game has already put itself away
    var old = peer; order = []; peer = null; keep(null); noShell(); conns.slice().forEach(function (c) { refuse(c, 'ended'); }); setTimeout(function () { old.destroy(); }, 1200); shut();
  }
  function shut() {
    live++; clearInterval(beat); joined = false;
    conns.forEach(function (c) { c.gone = true; c.close(); }); conns = [];
    if (peer) peer.destroy();
    peer = null; on = {}; code = '';
    radio('');
  }
  function lose(c, why) {
    if (c.gone) return;
    c.gone = true; conns = conns.filter(function (o) { return o !== c; });
    try { c.close(); } catch (e) {}
    if (hosting) { if (c.welcome) { call('left', c.peer); tellShell(); } } else if (!joined && !why && c.retry) c.retry(); else { if (why === 'ended' || why === 'removed') noShell(); call('lost', why || (joined ? 'gone' : 'unreachable')); }
  }
  // Says why first, then hangs up, so the other end doesn't take it for a bad connection and try again.
  function refuse(c, why) { put(c, { t: 'no', why: why }); c.gone = true; conns = conns.filter(function (o) { return o !== c; }); setTimeout(function () { c.close(); }, 1000); }
  function put(c, m) { if (!c.gone && c.open) try { c.send(m); } catch (e) {} }

  // Both ends check on each other, because a closed page doesn't always say goodbye.
  function watch() {
    clearInterval(beat);
    var ticked = Date.now();
    beat = setInterval(function () {
      // If this device was frozen (a debugger, or the computer asleep), the silence was ours. Don't drop everyone for it.
      var now = Date.now(), froze = now - ticked > FROZE; ticked = now;
      if (froze) { conns.forEach(function (c) { c.heard = now; }); fresh(); }
      conns.slice().forEach(function (c) {
        if (!c.open) return;
        put(c, { t: 'beat', aside: document.hidden, who: myInitials(), seats: seatNames(), radio: hosting && c.welcome && window.CONVOY_RADIO ? window.CONVOY_RADIO.share() : undefined }); // Only people let into the game hear the host's Laura Radio (music.js)
        // Coming back to a lobby is quick, so a guest there doesn't wait long. Their line may have died without a word.
        if (Date.now() - c.heard > (!hosting && on.idle && on.idle() ? LOBBY : c.aside ? ASIDE : QUIET)) lose(c);
      });
    }, 2000);
  }
  function wire(c) {
    c.heard = Date.now(); c.aside = false;
    c.on('data', function (m) {
      if (c.gone || !m || typeof m !== 'object') return;
      c.heard = Date.now();
      if (m.t === 'beat') { if (!hosting && m.radio !== undefined && window.CONVOY_RADIO) window.CONVOY_RADIO.hear(m.radio); if (!hosting && Array.isArray(m.seats)) heard = m.seats.slice(0, 8).map(initials); if (c.who !== initials(m.who)) { c.who = initials(m.who); call('named'); } if (c.aside !== !!m.aside) { c.aside = !!m.aside; call('aside', c.peer, c.aside); } return; }
      if (hosting && !c.welcome) {
        var who = String(m.key || c.peer).slice(0, 60);
        if (m.t === 'hello' && m.game !== GAME) { put(c, { t: 'no', why: 'elsewhere', game: GAME }); c.gone = true; conns = conns.filter(function (o) { return o !== c; }); setTimeout(function () { c.close(); }, 1000); return; }
        if (m.t === 'hello' && m.v === VERSION) conns.slice().forEach(function (o) { if (o !== c && o.welcome && o.key === who) lose(o); }); // Their old line.
        var may = on.allow ? on.allow(who) : true, no = m.t !== 'hello' ? 'unreachable' : m.v !== VERSION ? 'version' : conns.filter(function (o) { return o.welcome; }).length >= MAX ? 'full' : typeof may === 'string' ? may : may ? '' : 'busy';
        if (no === 'version') call('stale');
        if (no) { refuse(c, no); return; }
        c.welcome = true; c.key = who; call('joined', c.peer, who); tellShell(); return;
      }
      if (!hosting && m.t === 'no' && m.why === 'version' && c.outdated) { c.outdated(); return; }
      if (!hosting && (m.t === 'room-go' || m.t === 'no' && m.why === 'elsewhere')) { if (!follow(m.game) && m.t === 'no') lose(c, 'unreachable'); return; }
      if (!hosting && m.t === 'no') { lose(c, m.why); return; }
      if (!hosting && !joined) { joined = true; tellShell(); }
      if (api.hear && api.hear(c.peer, m)) return;
      // One bad message shouldn't stop the game.
      try { call('message', c.peer, m); } catch (e) { console.warn(o.name + ': skipped a message', e); call('broke', m.t, e); }
    });
    c.on('close', function () { lose(c); }); c.on('error', function () { lose(c); });
    c.on('iceStateChanged', function (s) { if (s === 'failed') lose(c); });
  }

  // handlers: ready(code), joined(id, key), left(id), lost(why), missing(), stale(), message(id, m), aside(id, away), allow(key): yes, no, or a word for why not, idle(), broke(type, error)
  // `to` is the join code, if there is one already. It says which service to use.
  function begin(handlers, to, start) {
    if (moving) return; shut(); radio(hosting ? 'host' : 'guest'); on = handlers; var mine = live;
    Promise.all([library(), SERVER.meet(to)]).then(function (got) { if (mine !== live) return; place = got[1]; start(mine); }, function () { if (mine === live) call('lost', 'service'); });
  }
  // `was` is an earlier ticket(), which opens the same game again after the page has reloaded.
  function host(handlers, was) {
    hosting = true; var tries = 0;
    begin(handlers, was && was.code, function open(mine) {
      var last = was; code = was ? was.code : ''; token = was ? was.token : Math.random().toString(36).slice(2);
      if (!code) code = place.letters[Math.floor(Math.random() * place.letters.length)];
      while (code.length < 6) code += LETTERS[Math.floor(Math.random() * LETTERS.length)];
      peer = new window.Peer(PREFIX + code, options({ token: token })); // The token is how the service knows it's us coming back.
      var up = false, own = peer;
      // Friends are waiting on a code we already have, so give a busy service a few chances before changing it.
      function shaky() { if (mine !== live || up) return; if (!last || ++tries > 6) { stuck(); return; } clearTimeout(slow); own.destroy(); setTimeout(function () { if (mine === live) open(mine); }, 2000); }
      // If our server isn't working, start again on the public service, with a new code.
      function stuck() { clearTimeout(slow); if (mine !== live || up) return; if (!place.ours) { call('lost', 'service'); return; } own.destroy(); was = null; SERVER.meet('', true).then(function (p) { if (mine !== live) return; place = p; open(mine); }); }
      var slow = setTimeout(stuck, place.ours ? 6000 : 15000);
      peer.on('open', function () { clearTimeout(slow); if (mine !== live || up) return; up = true; keep({ code: code, token: token, at: Date.now(), barred: last && Array.isArray(last.barred) ? last.barred : [] }); if (moveIn('')) return; watch(); call('ready', code); tellShell(); });
      peer.on('connection', function (c) { if (mine !== live) return; conns.push(c); wire(c); });
      peer.on('disconnected', function () { if (mine === live && up) setTimeout(back, 1500); });
      peer.on('error', function (e) {
        if (mine !== live || own !== peer) return;
        // The service may take a moment to notice that our last page has gone. Friends are waiting on this code, so don't give it up at once.
        if (e.type === 'unavailable-id' && !up) { clearTimeout(slow); own.destroy(); if (last && ++tries < 6) setTimeout(function () { if (mine === live) open(mine); }, 1000); else { was = null; open(mine); } return; }
        if (!up) shaky();
      });
    });
  }
  // Keeps trying, because the host is often missing for a moment: their phone drops its line to the service while
  // they're in another app, sending the link.
  function join(text, handlers) {
    hosting = false; if (shell()) shell().staying(); // Trying again isn't leaving
    if (clean(text).length === 6 && moveIn('#join-' + clean(text))) return;
    begin(handlers, clean(text), function (mine) {
      code = clean(text);
      var c = null, up = false, blocked = 0, since = Date.now(), timer = setTimeout(function () { fail('service'); }, 20000), own, tries = 0;
      function over() { return mine !== live || joined; }
      function fail(why) { clearTimeout(timer); if (over()) return; var tell = on.lost; shut(); if (tell) tell(why); }
      function again(wait) { clearTimeout(timer); if (!over()) timer = setTimeout(attempt, wait); }
      function drop() { if (c) { c.gone = true; try { c.close(); } catch (e) {} } c = null; conns = []; }
      function miss() { if (over()) return; drop(); if (++blocked >= 2) fail('unreachable'); else again(500); }
      function attempt() {
        if (over()) return;
        drop();
        if (own.disconnected) { try { own.reconnect(); } catch (e) {} again(4000); return; }
        var now = c = own.connect(PREFIX + clean(text), { reliable: true, serialization: 'json' });
        if (!now) { again(2500); return; }
        conns = [now]; wire(now); now.retry = miss; now.outdated = function () { drop(); call('stale'); again(4000); };
        now.on('open', function () { if (now.gone) return; now.heard = Date.now(); watch(); put(now, { t: 'hello', v: VERSION, game: GAME, key: key }); });
        // The service only says once that the host is missing, and later tries just go unanswered. If the host did answer
        // and the devices still can't connect, that's the network.
        timer = setTimeout(function () { var pc = now.peerConnection; if (pc && pc.remoteDescription) timer = setTimeout(miss, 12000); else absent(); }, 3000);
      }
      function absent() { if (over()) return; drop(); if (Date.now() - since > PATIENCE) fail('nobody'); else { call('missing'); again(700); } }
      (function dial() {
        var line = own = peer = new window.Peer(options());
        line.on('open', function () { if (over() || line !== own) return; up = true; again(0); });
        line.on('error', function (e) {
          if (over() || line !== own) return;
          // The service may only be busy, so ask a few times before giving up.
          if (!up) { if (++tries > 6) { fail('service'); return; } own = null; line.destroy(); setTimeout(function () { if (!over()) dial(); }, 2000); }
          else if (e.type === 'peer-unavailable') { absent(); again(2500); }
          else again(2500);
        });
      })();
    });
  }
  // A phone drops the line to the service while its page is in the background. Friends can't join until it's back.
  function back() { if (peer && !peer.destroyed && peer.disconnected && hosting) try { peer.reconnect(); } catch (e) {} }
  document.addEventListener('visibilitychange', function () {
    conns.forEach(function (c) { put(c, { t: 'beat', aside: document.hidden, who: myInitials(), seats: seatNames() }); if (!document.hidden) c.heard = Date.now(); });
    if (document.hidden) { hid = Date.now(); return; }
    // After a while away the line can be dead without either end knowing, so start a fresh one. Friends already in stay connected.
    if (Date.now() - hid > 4000) fresh(); else back();
  });
  function fresh() { if (hosting && peer && peer.open) peer.disconnect(); back(); }
  var parked = false;
  window.addEventListener('pagehide', function () { parked = !!peer; if (hosting && saved && peer) keep(Object.assign({}, saved, { at: Date.now() })); shut(); });
  window.addEventListener('pageshow', function (e) { if (e.persisted && (parked || moving)) location.reload(); }); // The Back button can show the page as it was, with its lines cut.
  // "All games" takes the group along.
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]'); if (!a || a.target === '_blank' || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    if (hosting && peer && GAME && a.href.replace(/index\.html$/, '') === HOME.href && go('')) e.preventDefault();
  }, true);

  return CONVOY_NET.now = api = { // `now` is for the browser checks
    // lobby: is the group waiting for a game, rather than in one? hear(id, m): sees every message first, and answers true to keep it.
    lobby: true, hear: null, framed: framed, go: go, guests: guests,
    // Name labels. The host says whose each place is (f gives a friend's id, null for itself, or undefined for nobody), and everyone hears.
    seating: function (f) { seats = f; },
    nameAt: function (n) { if (!hosting) return heard[n] || ''; var at = seats && seats(); return at ? api.who(at[n]) : ''; },
    tidy: initials, who: function (id) { return id === null ? myInitials() : conns.filter(function (c) { return c.peer === id; }).map(function (c) { return c.who || ''; })[0] || ''; }, kept: kept, key: function (id) { return conns.filter(function (c) { return c.peer === id; }).map(function (c) { return c.key; })[0]; },
    // The keys of the friends in the order the group list numbers them, for the call to use the same numbers.
    order: function (keys) { if (String(keys) !== String(order)) { order = keys; tellShell(); } },
    bar: function (who) { if (saved) keep(Object.assign({}, saved, { barred: saved.barred.concat(who).slice(-40) })); tellShell(); }, barred: function () { return saved ? saved.barred : []; },
    host: host, join: join, close: close, clean: clean,
    // Host to everyone (or everyone but one), or guest to the host.
    send: function (m, but) { conns.forEach(function (c) { if ((!hosting || c.welcome) && c.peer !== but) put(c, m); }); },
    tell: function (id, m) { conns.forEach(function (c) { if (c.peer === id) put(c, m); }); },
    remove: function (id, why) { conns.slice().forEach(function (c) { if (c.peer === id) refuse(c, why); }); },
    link: function () { return /^https?:$/.test(location.protocol) && !/claude/.test(location.hostname) ? location.origin + location.pathname + '#join-' + code : ''; }
  };
  };
})();

// ---------- The room ----------

// CONVOY_ROOM({
//   game: 'camp-kitchen', name: 'Camp Kitchen', version: 1, most: 4,   // most: players, host included
//   box: element,            // where the choices and the lobby go
//   go: element,             // the game's Start button. It's switched off until every guest has said they're ready
//   colors: ['#A9672F'],     // one for each place
//   computers: 'computer cook',   // what an empty place can be filled with. Leave out for none
//   place: 'cook',           // what someone gets back when they return
//   here: function () {},    // optional: play together on this screen
//   couch: function () {},   // optional: how many are playing on this device, each on their own controller. Each gets a place
//   show: function (view) {},     // put up the game's own panel: { title, note, part: 'choose', 'lobby' or '', start, back: words }
//   look: function () {},    // what the host should know about a player before the game, such as the shape of their screen
//   message: function (n, m) {},  // the host gets place n's message, guests get the host's with n = -1
//   took: function (n, returned, extra) {}, left: function (n) {}, away: function (n, is) {},   // for the host, during a game. extra: a second player on a device
//   hostAway: function () {}, lost: function () {},   // for guests. lost: about to go back to the choices
//   background: function (dt) {}  // the host's page is hidden, and the game has to go on
// })
// mine(n) is every place played on the same device as place n, the host's if n is left out.
// Guests press Ready in the lobby, and the host can remove someone there. ready() says if everyone is, so check it before start(), or
// call count(f), which counts down for everyone and then calls f.
// Then: choose(note), host(), join(code), leave(), start() (the host's Start: answers who has each place, null for a computer), playing() (a guest's
// game has begun), over(), lobby() (the host's way back after a game), again() (a guest's), send(m), tell(n, m), beat(dt) every frame, enter() once at the start, and hook() for Trail Crew.
window.CONVOY_ROOM = function (o) {
  'use strict';
  var NET = window.CONVOY_NET({ game: o.game, name: o.name, version: o.version, most: o.most - 1, stays: o.stays }), touch = window.matchMedia('(hover: none) and (pointer: coarse)');
  var place = o.place || 'place', worker = null, wait = 0, ready = false, soon = 0, then = null, words0 = '', asking = null, askedAt = 0;
  // Claude's previews and other sites' frames block these connections.
  var blocked = /claude/.test(location.hostname) || window.top !== window && !window.CONVOY_SHELLED && !/^(localhost|127\.|letsconvoy)/.test(location.hostname);
  var WHY = {
    service: 'Couldn’t reach the service that connects players. Check your connection and try again.', nobody: 'No game has that code. Check it with whoever is hosting.',
    unreachable: 'Couldn’t connect to that game. Some mobile, work and school networks block direct connections, so try another network.', full: 'That game is full.', busy: 'That game is full.',
    ended: 'The host ended the game.', removed: 'The host took you out of that game.', version: 'You have different versions of the game. Both of you: reload the page.', gone: 'The connection to the host was lost. If they’re still playing, press Join to get your ' + place + ' back.'
  };
  var BACK = 150000, lostGame = { code: '', until: 0 }, retrying = 0;
  // on: 'off', 'choose', 'joining', 'lobby', 'playing' or 'over'. seats: who's here, the host first. players: who has each place in the game.
  var room = { on: 'off', hosting: false, code: '', me: 0, seats: [], computers: 0, players: [], run: 0, blocked: blocked };

  // ---------- What's on screen ----------

  function make(tag, props, kids) { var e = document.createElement(tag); Object.keys(props || {}).forEach(function (k) { if (k === 'id' || k === 'textContent' || k === 'type' || k === 'className' || k === 'hidden') e[k] = props[k]; else e.setAttribute(k, props[k]); }); (kids || []).forEach(function (c) { e.appendChild(c); }); return e; }
  function button(id, words, quiet) { return make('button', { id: id, type: 'button', textContent: words, className: quiet ? 'quiet' : 'main' }); }
  var host = button('host', o.game ? 'Host a game' : 'Host a group'), here = button('here', 'On this screen', true), code = make('input', { id: 'code', type: 'text', maxlength: 8, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' });
  var join = make('form', { id: 'join', className: 'room-row' }, [make('label', { 'for': 'code', textContent: 'Got a code?' }), code, make('button', { type: 'submit', textContent: 'Join' })]);
  var small = make('p', { className: 'room-small', textContent: 'Our server passes the game along. Only if it’s down could the people you play with see your internet address. Only play with people you know.' });
  var theCode = make('strong', { id: 'the-code' }), copy = button('copy', touch.matches ? 'Send link' : 'Copy link'), invite = make('div', { id: 'invite', className: 'room-row' }, [theCode, copy]), list = make('ul', { id: 'crew', 'aria-label': 'Who’s playing' }), computer = button('computer', '', true);
  var status = make('p', { id: 'crew-ready', className: 'room-small', role: 'status' }), set = button('ready', 'Ready'), other = button('other-game', 'Pick another game', true);
  var choices = make('div', { id: 'choose', hidden: true }, [make('div', { className: 'room-row' }, [host, here]), join, small]), lobbyBox = make('div', { id: 'lobby', hidden: true }, [invite, list, status, set, computer, other]);
  if (o.go) o.go.classList.add('room-go');
  o.box.classList.add('room'); o.box.appendChild(choices); o.box.appendChild(lobbyBox);
  function show(view) { choices.hidden = view.part !== 'choose'; lobbyBox.hidden = view.part !== 'lobby'; o.show(view); }
  function icon(d) { var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 20 20'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); s.appendChild(p); return s; }
  // kinds: 0 the host, 1 a friend, 2 a computer. of: whose device a place is on, if it isn't its first, or else -1. Friends get a number once there are two.
  function names(kinds, of, you, who) {
    var many = kinds.filter(function (k, i) { return k === 1 && !(of[i] >= 0); }).length > 1, n = 0, count = {}, plain = [];
    return kinds.map(function (k, i) {
      if (of[i] >= 0 && of[i] < i) { count[of[i]] = (count[of[i]] || 1) + 1; return plain[i] = plain[of[i]] + ', controller ' + count[of[i]]; }
      var number = k === 1 ? 'Friend' + (many ? ' ' + ++n : '') : 'Host', own = k !== 2 && who && who[i] || '', name = k === 2 ? 'Computer' : own || number;
      plain[i] = i === you ? 'You' : name; return i === you && (own || k && many) ? 'You (' + name + ')' : plain[i];
    });
  }
  NET.seating(function () { return (room.on === 'playing' ? room.players : room.seats).map(function (s) { return !s || s.of ? undefined : s.id; }); });
  function crewList(words, isReady, seats) {
    var had = list.contains(document.activeElement) && document.activeElement.getAttribute('data-n'); list.textContent = '';
    words.forEach(function (w, i) {
      var dot = make('i'), seat = seats && seats[i], li = make('li', {}, [dot, document.createTextNode(w)]); dot.style.background = o.colors[i];
      if (isReady[i]) { li.className = 'ready'; li.appendChild(icon('M4 11l4 4 8-10')); li.appendChild(make('span', { className: 'room-said', textContent: ', ready' })); }
      if (seat && seat.id !== null && !seat.of) {
        var sure = asking === seat, b = make('button', { type: 'button', className: sure ? 'room-remove sure' : 'room-remove', 'data-n': i, 'aria-label': (sure ? 'Yes, remove ' : 'Remove ') + w }, [sure ? document.createTextNode('Remove?') : icon('M5 5l10 10M15 5L5 15')]);
        b.addEventListener('click', function () { remove(seat); }); li.appendChild(b); if (had === String(i)) setTimeout(function () { b.focus({ preventScroll: true }); }, 0);
      }
      list.appendChild(li);
    });
  }

  function address(hash) { try { history.replaceState(null, '', location.pathname + location.search + hash); } catch (e) {} }

  function leave() {
    clearTimeout(retrying);
    if (room.on !== 'off' && room.on !== 'choose') { NET.close(); if (/^#join-/.test(location.hash)) address(''); }
    ready = false; asking = null; calm(); if (o.go) o.go.disabled = false;
    room.on = 'off'; room.hosting = false; room.code = ''; room.me = 0; room.seats = []; room.players = []; room.computers = 0; room.run = 0; hidden();
  }
  function choose(note, was) {
    leave(); room.on = 'choose';
    noHere(); host.hidden = join.hidden = small.hidden = blocked; if (was) code.value = was;
    show({ part: 'choose', title: note ? 'Couldn’t play' : 'Play together', back: 'Back', note: note || (blocked ? 'Playing online only works on letsconvoy.dev, not in this preview.' : 'Up to ' + ['', '', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'][o.most] + ' of you, each on your own device. One person hosts and invites the others.') });
  }
  // Sharing a screen takes a keyboard, or a controller each.
  function noHere() { here.hidden = !o.here || touch.matches && !(o.couch && o.couch() > 1); }
  function waiting(title, note) { show({ part: '', title: title, note: note, back: 'Back' }); }

  // ---------- Hosting ----------

  function seatOf(id) { return room.seats.filter(function (s) { return s.id === id; })[0]; }
  // A place this person could take: their own if they had one, or else one the computer has for nobody in particular.
  function spare(key) { var own = -1, any = -1; room.players.forEach(function (s, n) { if (s && s.gone && s.key === key) own = n; if (n && (!s || s.gone) && any < 0) any = n; }); return own >= 0 ? own : any; }
  function hostGame(was) {
    leave(); NET.lobby = true; room.hosting = true; room.on = 'joining'; room.seats = [{ id: null, key: '', look: null, away: false, ready: true }];
    waiting('One moment', 'Setting up your game.');
    NET.host({
      ready: function (c) { room.code = c; if (room.on === 'joining') toLobby(); }, lost: function (why) { choose(WHY[why] || WHY.service); }, stale: function () {}, broke: function () {}, named: function () { if (room.on === 'lobby') crew(); },
      // Mid-game, a friend can take over from the computer, and whoever dropped out gets their own place back.
      allow: function (key) { return NET.barred().indexOf(key) >= 0 ? 'removed' : room.on === 'playing' ? spare(key) >= 0 : room.seats.length < o.most; },
      joined: function (id, key) {
        var seat = { id: id, key: key, look: null, away: false, ready: false }; room.seats.push(seat); if (o.joined) o.joined();
        if (room.on === 'playing') { var n = spare(key); if (n >= 0) { var old = room.players[n]; room.players[n] = seat; o.took(n, !!old && old.key === key); } } else if (room.on === 'lobby') toLobby();
      },
      left: function (id) {
        var theirs = seatsOf(id); if (!theirs.length) return; theirs.forEach(drop); if (room.on === 'lobby') toLobby();
      },
      aside: function (id, is) { seatsOf(id).forEach(function (seat) { var n = room.players.indexOf(seat); seat.away = is; if (n >= 0 && room.on === 'playing') o.away(n, is); }); },
      message: function (id, m) { var seat = seatOf(id); if (!seat) return; if (m.t === 'room-look') { seat.look = m.look; return; } if (m.t === 'room-ready') { if (room.on === 'lobby' && seat.ready !== (m.is === true)) { seat.ready = m.is === true; crew(); } return; } if (m.t === 'room-couch') { couch(seat, m.n); return; } var n = room.players.indexOf(seat); if (n >= 0 && room.on === 'playing') o.message(n, m); }
    }, was);
  }
  function seatsOf(id) { return room.seats.filter(function (s) { return s.id === id; }); }
  function drop(seat) { room.seats.splice(room.seats.indexOf(seat), 1); var n = room.players.indexOf(seat); if (n >= 0 && room.on === 'playing') { seat.gone = true; o.left(n); } }
  // A device with more than one controller has a seat for each. The first is the device's own, and the others are `of` it.
  function couch(main, many) {
    if (!o.couch || room.on !== 'lobby' && room.on !== 'playing') return;
    var want = Math.max(1, Math.min(o.most, Math.floor(+many) || 1)) - 1, extra = room.seats.filter(function (s) { return s.of === main; }), changed = false;
    while (extra.length > want) { drop(extra.pop()); changed = true; }
    while (extra.length < want) {
      var seat = { id: main.id, key: main.key + '#' + (extra.length + 1), of: main, look: null, away: main.away }, n = -1;
      // In the lobby there has to be room, and during a game a computer to take over from.
      if (room.on === 'lobby' ? room.seats.length >= o.most : (n = spare(seat.key)) < 0) break;
      room.seats.push(seat); extra.push(seat); changed = true;
      if (n >= 0) { var old = room.players[n]; room.players[n] = seat; o.took(n, !!old && old.key === seat.key, true); }
    }
    if (changed && room.on === 'lobby') toLobby();
  }
  function mine(n) { var one = room.players[n || 0], list = []; if (one) room.players.forEach(function (s, i) { if (s && !s.gone && s.id === one.id) list.push(i); }); return list; }
  function toLobby() {
    room.on = 'lobby'; NET.lobby = true; wait = 0; room.players = []; room.computers = Math.min(room.computers, o.most - room.seats.length);
    show({ part: 'lobby', title: 'Invite friends', start: true, back: 'Leave game', note: o.note ? o.note(true) : room.seats.some(function (s) { return s.id !== null; }) ? '' : 'Send them the link, or tell them the code. Friends can’t join while you’re in another app, so come back here after.' }); // Once one has made it, the rest fits a phone on its side
    var full = room.seats.length + room.computers >= o.most; invite.hidden = false; theCode.textContent = room.code; copy.hidden = !NET.link(); set.hidden = true; other.hidden = !o.game || NET.framed; crew();
    computer.hidden = !o.computers || full && !room.computers; computer.textContent = full ? 'No ' + o.computers + 's' : 'Add a ' + o.computers;
  }
  // Who's here and who's ready. The host's Start is their own way of saying so.
  function notReady() { return room.seats.filter(function (s) { return s.id !== null && !s.of && !s.ready; }); }
  function owners() { return room.seats.map(function (s) { return s.of ? room.seats.indexOf(s.of) : -1; }); }
  function said() { return room.seats.map(function (s) { return s.id !== null && !!(s.of || s).ready; }); }
  function and(all) { return all.length < 2 ? all.join('') : all.slice(0, -1).join(', ') + ' and ' + all[all.length - 1]; }
  function numbered() { NET.order(room.seats.filter(function (s) { return s.id !== null && !s.of; }).map(function (s) { return s.key; })); }
  function whos() { return room.seats.map(function (s) { return s.of ? '' : s.id === null ? NET.who(null) : NET.who(s.id); }); }
  function crew() {
    if (soon && notReady().length) calm(); // Someone new, or a change of mind
    wait = 0; numbered(); var words = names(kinds(), owners(), 0, whos()), slow = notReady(), friends = room.seats.some(function (s) { return s.id !== null; });
    crewList(words, said(), room.seats); status.hidden = !friends || !o.game;
    status.textContent = soon ? starting(soon) : slow.length ? 'Waiting for ' + and(slow.map(function (s) { return words[room.seats.indexOf(s)]; })) + '.' : 'Everyone’s ready.';
    if (o.go) o.go.disabled = slow.length > 0;
  }
  // The host's Start gives everyone three seconds to get their hands ready. Pressing it again stops it. Alone, there's nobody to warn.
  function starting(n) { return 'Starting in ' + Math.ceil(n) + '.'; }
  function calm() { if (soon && o.go && words0) o.go.textContent = words0; soon = 0; then = null; }
  function count(go) {
    if (!room.hosting || room.on !== 'lobby' || notReady().length) return;
    if (soon) { calm(); crew(); return; }
    if (!room.seats.some(function (s) { return s.id !== null; })) { go(); return; }
    soon = 3; then = go; if (o.go) { words0 = o.go.textContent; o.go.textContent = 'Wait'; } crew();
  }
  // The first press asks, because on a phone it's easy to press by mistake. A second one just after is the same slip.
  function remove(seat) {
    if (!room.hosting || room.on !== 'lobby' || room.seats.indexOf(seat) < 0) return; var now = performance.now();
    if (asking !== seat) { asking = seat; askedAt = now; crew(); setTimeout(function () { if (asking === seat && askedAt === now) { asking = null; if (room.on === 'lobby') crew(); } }, 4000); return; }
    if (now - askedAt < 350) return;
    asking = null; NET.bar(seat.key); NET.remove(seat.id, 'removed'); seatsOf(seat.id).forEach(drop); toLobby();
  }
  // 0 the host, 1 a friend, 2 a computer
  function kinds() { return room.seats.map(function (s) { return s.id === null ? 0 : 1; }).concat(Array(room.computers).fill(2)); }
  function start() { calm(); NET.lobby = false; if (o.go) o.go.disabled = false; asking = null; room.seats.forEach(function (s) { s.ready = s.id === null; }); room.run++; room.on = 'playing'; room.players = room.seats.slice(); for (var i = 0; i < room.computers; i++) room.players.push(null); return room.players; }

  // ---------- Joining ----------

  function joinGame(text, still) {
    var c = NET.clean(text); if (c.length < 6) { show({ part: 'choose', title: 'Play together', note: 'The code is six letters.', back: 'Back' }); code.focus(); return; }
    if (blocked) { choose(); return; }
    leave(); ready = !!still; room.on = 'joining'; room.me = -1; room.run = -1; room.code = c; code.value = c; address('#join-' + c);
    var back = lostGame.code === c && Date.now() < lostGame.until;
    if (back) waiting('Reconnecting', 'Lost the connection, and trying to get back in. Keep this open. The code is ' + c + '.'); else waiting('Joining ' + c, 'Looking for the game.');
    NET.join(c, {
      // Losing the host usually means their page is reloading, or on its way to another game, so wait for them.
      lost: function (why) {
        var mid = room.on === 'playing';
        // Somebody who was in gets a couple of minutes of trying, long enough for our server to be updated and come back.
        if (why === 'gone') { if (room.on !== 'joining') lostGame = { code: c, until: Date.now() + BACK }; if (mid && o.lost) o.lost(); joinGame(c, !mid && ready); return; }
        if ((why === 'service' || why === 'unreachable') && lostGame.code === c && Date.now() < lostGame.until) { retrying = setTimeout(function () { joinGame(c, ready); }, 3000); return; }
        if (o.lost) o.lost(); choose(WHY[why] || WHY.unreachable, why === 'removed' ? '' : c);
      },
      stale: function () { waiting('Different versions', 'You and the host have different versions of the game. Both of you: reload the page.'); },
      missing: function () { waiting('Waiting for the host', 'They may have switched apps to send the link. You’ll join as soon as they’re back, so keep this open. The code is ' + c + '.'); },
      idle: function () { return room.on !== 'playing'; }, broke: function () {}, aside: function (id, is) { if (is && room.on === 'playing' && o.hostAway) o.hostAway(); },
      message: function (id, m) { if (m.t === 'room') inLobby(m); else if (typeof m.t === 'string' && m.t.indexOf('room') !== 0) o.message(-1, m); }
    });
  }
  function inLobby(m) {
    if (room.on === 'over') return; // They can keep looking at the last result until the next game starts.
    var you = Math.floor(+m.you); if (!(you > 0 && you < o.most) || !Array.isArray(m.crew)) return;
    var first = room.on !== 'lobby'; room.on = 'lobby'; room.me = you;
    if (o.told) try { o.told(m.about); } catch (e) {} // What they sent may be nonsense
    if (first) { show({ part: 'lobby', title: 'You’re in', note: o.note ? o.note(false) : 'The host starts once everyone’s ready.', back: 'Leave game' }); NET.send({ t: 'room-look', look: o.look ? o.look() : null }); }
    invite.hidden = computer.hidden = other.hidden = true; set.hidden = !o.game; var left = +m.soon > 0 && +m.soon <= 3 ? +m.soon : 0; status.hidden = !left; if (left) status.textContent = starting(left); tellReady();
    var many = m.crew.slice(0, o.most).map(function (k) { return k === 0 || k === 2 ? k : 1; }), of = Array.isArray(m.of) ? m.of : [], done = Array.isArray(m.ready) ? m.ready : [];
    var who = Array.isArray(m.who) ? m.who : [];
    crewList(names(many, many.map(function (_, i) { return Number.isInteger(of[i]) ? of[i] : -1; }), you, many.map(function (_, i) { return NET.tidy(who[i]); })), many.map(function (_, i) { return i === you ? ready : done[i] === true; }));
    if (first && o.game) set.focus({ preventScroll: true }); // The game's own first button here is the one that leaves.
  }
  function tellReady() { var words = ready ? 'Not ready' : 'Ready'; if (set.textContent !== words) set.textContent = words; set.className = ready ? 'quiet' : 'main'; NET.send({ t: 'room-ready', is: ready }); }
  // From the result back to the lobby. The host's next word fills it in.
  function again() { ready = false; room.on = 'joining'; show({ part: '', title: 'You’re in', note: 'Waiting for the host.', back: 'Leave game' }); }

  // ---------- Keeping it going ----------

  // The lobby is sent every second, so there's no single message to miss.
  function beat(dt) {
    if (o.couch) share(dt);
    if (soon && room.on === 'lobby') { var was = Math.ceil(soon); if ((soon -= dt) <= 0) { var go = then; calm(); go(); return; } if (Math.ceil(soon) !== was) crew(); }
    if (!room.hosting || room.on !== 'lobby' || (wait -= dt) > 0) return; wait = 1;
    room.seats.forEach(function (s, i) { if (s.id !== null && !s.of) NET.tell(s.id, { t: 'room', you: i, crew: kinds(), of: owners(), who: whos(), ready: said(), soon: Math.ceil(soon), about: o.about ? o.about() : undefined }); });
  }
  // Controllers come and go. The host counts its own, and a guest keeps saying how many it has, so no message matters much.
  var told = 0;
  function share(dt) {
    if (room.on === 'choose') { noHere(); return; }
    if (room.hosting) { if (room.seats[0]) couch(room.seats[0], o.couch()); return; }
    if ((told -= dt) <= 0 && (room.on === 'lobby' || room.on === 'playing' || room.on === 'over')) { told = 0.5; NET.send({ t: 'room-couch', n: o.couch() }); }
  }
  // A hidden page stops drawing, which mustn't stop the game for everyone else. A worker's clock keeps ticking.
  function hidden() {
    if (!(room.hosting && document.hidden && (room.on === 'playing' || room.on === 'lobby'))) { if (worker) { worker.terminate(); worker = null; } return; }
    if (worker) return;
    try {
      worker = new Worker(URL.createObjectURL(new Blob(['setInterval(function () { postMessage(0); }, 40);']))); var was = performance.now();
      worker.onmessage = function () { var now = performance.now(), dt = Math.min(0.25, (now - was) / 1000); was = now; if (!document.hidden) return; if (room.on === 'playing') o.background(dt); beat(dt); };
    } catch (e) {}
  }
  document.addEventListener('visibilitychange', hidden);
  // An invite link ends in #join- and the code. A host whose page reloaded, often just from switching apps, opens the same game again.
  function invited() { var m = /^#join-([A-Za-z]{6})$/.exec(location.hash); if (m) joinGame(m[1]); return !!m; }
  function enter() { if (invited()) return true; var was = !blocked && NET.kept(); if (was) hostGame(was); return !!was; }

  host.addEventListener('click', function () { hostGame(); }); here.addEventListener('click', function () { leave(); o.here(); });
  other.addEventListener('click', function () { NET.go(''); });
  join.addEventListener('submit', function (e) { e.preventDefault(); code.blur(); joinGame(code.value); });
  set.addEventListener('click', function () { if (room.hosting || room.on !== 'lobby') return; ready = !ready; tellReady(); });
  computer.addEventListener('click', function () { room.computers = room.seats.length + room.computers >= o.most ? 0 : room.computers + 1; toLobby(); computer.focus({ preventScroll: true }); });
  copy.addEventListener('click', function () { window.CONVOY_END.send(copy, { title: o.name, text: o.game ? 'Join my game of ' + o.name : 'Join my group on Convoy', url: NET.link() }, NET.link()); });
  window.addEventListener('hashchange', invited);

  Object.assign(room, {
    go: NET.go, initials: NET.nameAt, count: count, choose: choose, host: hostGame, join: joinGame, leave: leave, start: start, lobby: toLobby, beat: beat, enter: enter, link: NET.link, send: function (m) { NET.send(m); },
    // To place n. Computers and people who have gone hear nothing.
    tell: function (n, m) { var s = room.players[n]; if (s && s.id !== null && !s.gone && !s.of) NET.tell(s.id, m); },
    mine: mine,
    ready: function () { return !notReady().length; }, again: again,
    playing: function (n) { ready = false; room.on = 'playing'; room.me = n; }, over: function () { room.on = 'over'; hidden(); },
    guest: function () { return !room.hosting && (room.on === 'joining' || room.on === 'lobby' || room.on === 'playing' || room.on === 'over'); },
    online: function () { return room.on !== 'off' && room.on !== 'choose'; },
    // Lets Trail Crew take its whole crew into the game. more: { view, begin, progress }, as in docs/trail-crew-hooks.md.
    hook: function (more) { window.TRAIL_CREW_HOOK = Object.assign({ host: function () { hostGame(); }, code: function () { return room.hosting && room.code || ''; } }, more); }
  });
  return room;
};

// ---------- Ready, for a lobby of the game's own ----------

// CONVOY_READY({
//   net: NET,                     // from CONVOY_NET
//   box: element,                 // where Ready, who's being waited for and "Pick another game" go
//   go: element,                  // the host's Start button
//   seat: function (id) {},       // which place a guest has, or -1
//   name: function (seat) {},     // what to call them
//   can: function () {},          // optional: is there anything else that stops a start?
//   changed: function () {}       // optional: draw the list again. is(seat) says who's ready
// })
// Call open(host) whenever the lobby is drawn, shut() when a game begins or is left, and start(f) from Start: it counts down, then calls f.
window.CONVOY_READY = function (o) {
  'use strict';
  var NET = o.net, on = false, host = false, mine = false, said = {}, list = [], end = 0, then = null, timer = 0, words = '', shown = 0;
  function make(tag, id, cls, text) { var e = document.createElement(tag); e.id = id; e.className = cls; e.textContent = text; if (tag === 'button') e.type = 'button'; o.box.appendChild(e); return e; }
  o.box.classList.add('room', 'room-own'); o.go.classList.add('room-go'); o.box.hidden = true;
  var status = make('p', 'crew-ready', 'room-small', ''), set = make('button', 'ready', 'main', 'Ready'), other = make('button', 'other-game', 'quiet', 'Pick another game'); status.setAttribute('role', 'status');
  function slow() { return NET.guests().filter(function (id) { return !said[id] && o.seat(id) >= 0; }); }
  function left() { return end ? Math.max(1, Math.ceil((end - performance.now()) / 1000)) : 0; }
  function stop() { if (end && words) o.go.textContent = words; end = 0; then = null; }
  function and(all) { return all.length < 2 ? all.join('') : all.slice(0, -1).join(', ') + ' and ' + all[all.length - 1]; }
  function draw() {
    if (!on) return; var many = host ? NET.guests().length : 0, wait = host ? slow() : [];
    if (end && (wait.length || !many)) stop();
    var n = host ? left() : shown, text = n ? 'Starting in ' + n + '.' : wait.length ? 'Waiting for ' + and(wait.map(function (id) { return o.name(o.seat(id)); })) + '.' : 'Everyone’s ready.';
    status.hidden = host ? !many : !n; if (status.textContent !== text) status.textContent = text;
    if (host) o.go.disabled = wait.length > 0 || !!(o.can && !o.can());
    set.hidden = host; set.textContent = mine ? 'Not ready' : 'Ready'; set.className = mine ? 'quiet' : 'main'; other.hidden = !host || NET.framed;
  }
  // Said again and again, so there's no single message to miss.
  function tell() {
    if (!on) return;
    if (!host) { NET.send({ t: 'room-ready', is: mine }); return; }
    list = NET.guests().filter(function (id) { return said[id]; }).map(o.seat); NET.send({ t: 'room-set', ready: list, soon: left() });
  }
  function tick() {
    if (!on) return;
    if (end && performance.now() >= end) { var f = then; stop(); f(); return; }
    var n = left(); draw(); if (n !== shown && host) { shown = n; tell(); }
  }
  function changed() { if (o.changed) o.changed(); draw(); tell(); }
  NET.hear = function (id, m) {
    if (m.t === 'room-ready') { if (on && host && !!said[id] !== (m.is === true)) { said[id] = m.is === true; changed(); } return true; }
    if (m.t !== 'room-set') return false;
    if (on && !host) { var was = String(list); list = Array.isArray(m.ready) ? m.ready.slice(0, 8).filter(Number.isInteger) : []; shown = +m.soon > 0 && +m.soon <= 3 ? Math.ceil(+m.soon) : 0; if (o.changed && was !== String(list)) o.changed(); draw(); }
    return true;
  };
  set.addEventListener('click', function () { if (!on || host) return; mine = !mine; draw(); tell(); });
  other.addEventListener('click', function () { NET.go(''); });
  // Between rounds the next one starts by itself, so nobody waits long for the host. say(n) shows the seconds left. Only the host's f runs.
  var gap = 0;
  function pause() { clearInterval(gap); gap = 0; }
  function next(say, f) {
    pause(); var at = performance.now() + 20000;
    function count() { var n = Math.ceil((at - performance.now()) / 1000); if (n > 0) { say(n); return; } pause(); say(0); if (f) f(); }
    count(); gap = setInterval(count, 250);
  }
  var again = 0;
  function begin() { clearInterval(timer); timer = setInterval(function () { tick(); if (++again % 10 === 0) tell(); }, 100); }
  return {
    open: function (isHost) { var fresh = !on; pause(); if (fresh) { on = true; NET.lobby = true; mine = false; said = {}; list = []; shown = 0; begin(); } host = isHost; o.box.hidden = false; draw(); if (fresh && !host) set.focus({ preventScroll: true }); },
    shut: function (playing) { pause(); stop(); if (on && host) o.go.disabled = false; on = false; clearInterval(timer); o.box.hidden = true; NET.lobby = !playing; },
    is: function (seat) { return host ? NET.guests().some(function (id) { return said[id] && o.seat(id) === seat; }) : list.indexOf(seat) >= 0; },
    ready: function () { return !slow().length; }, next: next, pause: pause,
    start: function (f) {
      if (!on || !host || slow().length) return;
      if (end) { stop(); draw(); tell(); return; }
      if (!NET.guests().length) { f(); return; }
      then = f; end = performance.now() + 3000; words = o.go.textContent; o.go.textContent = 'Wait'; draw(); tell();
    }
  };
};
