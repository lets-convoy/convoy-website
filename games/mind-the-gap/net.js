// Playing from separate devices. One device hosts, the others connect straight to it over WebRTC, and the host
// passes on what everyone needs to know. Our play server introduces the devices to each other, and passes the
// game along when they can't reach each other. If it isn't answering, PeerJS's free public service does both. assets/server.js picks.
// game.js decides what the messages mean. This file only gets them there.
window.BAD_ROAD_NET = (function () {
  'use strict';
  var PREFIX = 'letsconvoy-bad-road-', VERSION = 10; // raise VERSION when the messages change
  var LETTERS = 'BCDFGHJKLMNPQRSTVWXZ', SERVER = window.CONVOY_SERVER || { meet: function () { return { letters: LETTERS, options: {} }; } }, place = null, MAX = 3;    // no vowels, so no words; at most three guests
  var PATIENCE = 600000, QUIET = 15000, ASIDE = 60000, LOBBY = 8000, FROZE = 8000; // how long to wait for a silent device, for one whose page is in the background, and for the host before a game
  var peer = null, conns = [], on = {}, hosting = false, code = '', beat = 0, live = 0, joined = false, token = '', hid = 0;

  // Lets the host know a guest who drops out and comes back, so they get their own seat again.
  var KEY = 'bad-road-guest', key = '';
  try { key = sessionStorage.getItem(KEY) || ''; } catch (e) {}
  if (!key) { key = Math.random().toString(36).slice(2) + Date.now().toString(36); try { sessionStorage.setItem(KEY, key); } catch (e) {} }

  function library() {
    return new Promise(function (done, fail) {
      if (window.Peer) { done(); return; }
      var s = document.createElement('script');
      s.src = 'assets/peerjs.min.js'; s.onload = done; s.onerror = function () { s.remove(); fail(); };
      document.head.appendChild(s);
    });
  }
  function options(more) { return Object.assign({ debug: 0 }, more, place.options, window.BAD_ROAD_SERVICE); } // The tests point it at a service of their own.
  function call(name, a, b) { if (on[name]) on[name](a, b); }
  function clean(text) { return String(text).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6); }

  function radio(role) { if (window.CONVOY_RADIO) window.CONVOY_RADIO.role(role); }
  function close() {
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
    if (hosting) { if (c.welcome) call('left', c.peer); } else if (!joined && !why && c.retry) c.retry(); else call('lost', joined ? 'gone' : why || 'unreachable');
  }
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
        put(c, { t: 'beat', aside: document.hidden, radio: hosting && c.welcome && window.CONVOY_RADIO ? window.CONVOY_RADIO.share() : undefined }); // Only people let into the game hear the host's Laura Radio (music.js)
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
      if (m.t === 'beat') { if (!hosting && window.CONVOY_RADIO) window.CONVOY_RADIO.hear(m.radio); if (c.aside !== !!m.aside) { c.aside = !!m.aside; call('aside', c.peer, c.aside); } return; }
      if (hosting && !c.welcome) {
        var who = String(m.key || c.peer).slice(0, 60);
        if (m.t === 'hello' && m.v === VERSION) conns.slice().forEach(function (o) { if (o !== c && o.welcome && o.key === who) lose(o); }); // Their old line.
        var no = m.t !== 'hello' ? 'unreachable' : m.v !== VERSION ? 'version' : conns.filter(function (o) { return o.welcome; }).length >= MAX ? 'full' : on.allow && !on.allow(who) ? 'busy' : '';
        if (no === 'version') call('stale');
        if (no) { put(c, { t: 'no', why: no }); c.gone = true; conns = conns.filter(function (o) { return o !== c; }); setTimeout(function () { c.close(); }, 1000); return; }
        c.welcome = true; c.key = who; call('joined', c.peer, who); return;
      }
      if (!hosting && m.t === 'no' && m.why === 'version' && c.outdated) { c.outdated(); return; }
      if (!hosting && m.t === 'no') { lose(c, m.why); return; }
      if (!hosting) joined = true;
      // One bad message shouldn't stop the game.
      try { call('message', c.peer, m); } catch (e) { console.warn('Mind the Gap: skipped a message', e); call('broke', m.t, e); }
    });
    c.on('close', function () { lose(c); }); c.on('error', function () { lose(c); });
    c.on('iceStateChanged', function (s) { if (s === 'failed') lose(c); });
  }

  // handlers: ready(code), joined(id, key), left(id), lost(why), missing(), stale(), message(id, m), aside(id, away), allow(key), idle(), broke(type, error)
  // `to` is the join code, if there is one already. It says which service to use.
  function begin(handlers, to, start) {
    close(); radio(hosting ? 'host' : 'guest'); on = handlers; var mine = live;
    Promise.all([library(), SERVER.meet(to)]).then(function (got) { if (mine !== live) return; place = got[1]; start(mine); }, function () { if (mine === live) call('lost', 'service'); });
  }
  // `was` is an earlier ticket(), which opens the same game again after the page has reloaded.
  function host(handlers, was) {
    hosting = true;
    begin(handlers, was && was.code, function open(mine) {
      code = was ? was.code : ''; token = was ? was.token : Math.random().toString(36).slice(2); was = null;
      if (!code) code = place.letters[Math.floor(Math.random() * place.letters.length)];
      while (code.length < 6) code += LETTERS[Math.floor(Math.random() * LETTERS.length)];
      peer = new window.Peer(PREFIX + code, options({ token: token })); // The token is how the service knows it's us coming back.
      var up = false, own = peer;
      // If our server isn't working, start again on the public service, with a new code.
      function stuck() { clearTimeout(slow); if (mine !== live || up) return; if (!place.ours) { call('lost', 'service'); return; } own.destroy(); SERVER.meet('', true).then(function (p) { if (mine !== live) return; place = p; open(mine); }); }
      var slow = setTimeout(stuck, place.ours ? 6000 : 15000);
      peer.on('open', function () { clearTimeout(slow); if (mine !== live || up) return; up = true; watch(); call('ready', code); });
      peer.on('connection', function (c) { if (mine !== live) return; conns.push(c); wire(c); });
      peer.on('disconnected', function () { if (mine === live && up) setTimeout(back, 1500); });
      peer.on('error', function (e) {
        if (mine !== live || own !== peer) return;
        if (e.type === 'unavailable-id' && !up) { clearTimeout(slow); own.destroy(); open(mine); return; }
        if (!up) stuck();
      });
    });
  }
  // Keeps trying, because the host is often missing for a moment: their phone drops its line to the service while
  // they're in another app, sending the link.
  function join(text, handlers) {
    hosting = false;
    begin(handlers, clean(text), function (mine) {
      var c = null, up = false, blocked = 0, since = Date.now(), timer = setTimeout(function () { fail('service'); }, 20000), own = peer = new window.Peer(options());
      function over() { return mine !== live || joined; }
      function fail(why) { clearTimeout(timer); if (over()) return; var tell = on.lost; close(); if (tell) tell(why); }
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
        now.on('open', function () { if (now.gone) return; now.heard = Date.now(); watch(); put(now, { t: 'hello', v: VERSION, key: key }); });
        // The service only says once that the host is missing, and later tries just go unanswered. If the host did answer
        // and the devices still can't connect, that's the network.
        timer = setTimeout(function () { var pc = now.peerConnection; if (pc && pc.remoteDescription) timer = setTimeout(miss, 12000); else absent(); }, 3000);
      }
      function absent() { if (over()) return; drop(); if (Date.now() - since > PATIENCE) fail('nobody'); else { call('missing'); again(700); } }
      own.on('open', function () { if (over()) return; up = true; again(0); });
      own.on('error', function (e) {
        if (over()) return;
        if (!up) fail('service');
        else if (e.type === 'peer-unavailable') { absent(); again(2500); }
        else again(2500);
      });
    });
  }
  // A phone drops the line to the service while its page is in the background. Friends can't join until it's back.
  function back() { if (peer && !peer.destroyed && peer.disconnected && hosting) try { peer.reconnect(); } catch (e) {} }
  document.addEventListener('visibilitychange', function () {
    conns.forEach(function (c) { put(c, { t: 'beat', aside: document.hidden }); if (!document.hidden) c.heard = Date.now(); });
    if (document.hidden) { hid = Date.now(); return; }
    // After a while away the line can be dead without either end knowing, so start a fresh one. Friends already in stay connected.
    if (Date.now() - hid > 4000) fresh(); else back();
  });
  function fresh() { if (hosting && peer && peer.open) peer.disconnect(); back(); }
  window.addEventListener('pagehide', function (e) { if (!e.persisted) close(); });

  return {
    host: host, join: join, close: close, clean: clean,
    // Host to everyone (or everyone but one), or guest to the host.
    send: function (m, but) { conns.forEach(function (c) { if ((!hosting || c.welcome) && c.peer !== but) put(c, m); }); },
    tell: function (id, m) { conns.forEach(function (c) { if (c.peer === id) put(c, m); }); },
    ticket: function () { return { code: code, token: token, at: Date.now() }; },
    link: function () { return /^https?:$/.test(location.protocol) && !/claude/.test(location.hostname) ? location.origin + location.pathname + '#join-' + code : ''; }
  };
})();
