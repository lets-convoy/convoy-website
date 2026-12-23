// Playing from separate devices. One device hosts, the others connect straight to it over WebRTC, and the host
// passes on what everyone needs to know. PeerJS's free public service introduces the devices to each other;
// nothing about the game goes through it. To use another service, change SERVICE (see peerjs.com/docs).
// game.js decides what the messages mean. This file only gets them there.
window.BAD_ROAD_NET = (function () {
  'use strict';
  var SERVICE = {};                                 // {} is PeerJS's own
  var PREFIX = 'letsconvoy-bad-road-', VERSION = 1; // raise VERSION when the messages change
  var LETTERS = 'BCDFGHJKLMNPQRSTVWXZ', MAX = 3;    // no vowels, so no words; at most three guests
  var QUIET = 15000, ASIDE = 60000;                 // how long to wait for a silent device, and for one whose page is in the background
  var peer = null, conns = [], on = {}, hosting = false, code = '', beat = 0, live = 0, joined = false;

  function library() {
    return new Promise(function (done, fail) {
      if (window.Peer) { done(); return; }
      var s = document.createElement('script');
      s.src = 'assets/peerjs.min.js'; s.onload = done; s.onerror = function () { s.remove(); fail(); };
      document.head.appendChild(s);
    });
  }
  function options() { return Object.assign({ debug: 0 }, SERVICE, window.BAD_ROAD_SERVICE); } // The tests point it at a service of their own.
  function call(name, a, b) { if (on[name]) on[name](a, b); }
  function clean(text) { return String(text).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6); }

  function close() {
    live++; clearInterval(beat); joined = false;
    conns.forEach(function (c) { c.gone = true; c.close(); }); conns = [];
    if (peer) peer.destroy();
    peer = null; on = {}; code = '';
  }
  function lose(c, why) {
    if (c.gone) return;
    c.gone = true; conns = conns.filter(function (o) { return o !== c; });
    try { c.close(); } catch (e) {}
    if (hosting) { if (c.welcome) call('left', c.peer); } else call('lost', joined ? 'gone' : why || 'unreachable');
  }
  function put(c, m) { if (!c.gone && c.open) try { c.send(m); } catch (e) {} }

  // Both ends check on each other, because a closed page doesn't always say goodbye.
  function watch() {
    clearInterval(beat);
    beat = setInterval(function () {
      conns.slice().forEach(function (c) {
        if (!c.open) return;
        put(c, { t: 'beat', aside: document.hidden });
        if (Date.now() - c.heard > (c.aside ? ASIDE : QUIET)) lose(c);
      });
    }, 2000);
  }
  function wire(c) {
    c.heard = Date.now(); c.aside = false;
    c.on('data', function (m) {
      if (c.gone || !m || typeof m !== 'object') return;
      c.heard = Date.now();
      if (m.t === 'beat') { if (c.aside !== !!m.aside) { c.aside = !!m.aside; call('aside', c.peer, c.aside); } return; }
      if (hosting && !c.welcome) {
        var no = m.t !== 'hello' ? 'unreachable' : m.v !== VERSION ? 'version' : conns.filter(function (o) { return o.welcome; }).length >= MAX ? 'full' : on.allow && !on.allow() ? 'busy' : '';
        if (no) { put(c, { t: 'no', why: no }); c.gone = true; conns = conns.filter(function (o) { return o !== c; }); setTimeout(function () { c.close(); }, 1000); return; }
        c.welcome = true; call('joined', c.peer); return;
      }
      if (!hosting && m.t === 'no') { lose(c, m.why); return; }
      if (!hosting) joined = true;
      // One bad message shouldn't stop the game.
      try { call('message', c.peer, m); } catch (e) { console.warn('Bad Road: skipped a message', e); }
    });
    c.on('close', function () { lose(c); }); c.on('error', function () { lose(c); });
    c.on('iceStateChanged', function (s) { if (s === 'failed') lose(c); });
  }

  // handlers: ready(code), joined(id), left(id), lost(why), message(id, m), aside(id, away), allow()
  function begin(handlers, start) {
    close(); on = handlers; var mine = live;
    library().then(function () { if (mine === live) start(mine); }, function () { if (mine === live) call('lost', 'service'); });
  }
  function host(handlers) {
    hosting = true;
    begin(handlers, function open(mine) {
      code = ''; for (var i = 0; i < 6; i++) code += LETTERS[Math.floor(Math.random() * LETTERS.length)];
      peer = new window.Peer(PREFIX + code, options());
      var up = false, own = peer;
      var slow = setTimeout(function () { if (mine === live && !up) call('lost', 'service'); }, 15000);
      peer.on('open', function () { clearTimeout(slow); if (mine !== live || up) return; up = true; watch(); call('ready', code); });
      peer.on('connection', function (c) { if (mine !== live) return; conns.push(c); wire(c); });
      peer.on('disconnected', function () { if (mine === live && up) setTimeout(back, 1500); });
      peer.on('error', function (e) {
        if (mine !== live || own !== peer) return;
        if (e.type === 'unavailable-id' && !up) { clearTimeout(slow); own.destroy(); open(mine); return; }
        if (!up) { clearTimeout(slow); call('lost', 'service'); }
      });
    });
  }
  function join(text, handlers) {
    hosting = false;
    begin(handlers, function (mine) {
      peer = new window.Peer(options());
      var c = null, slow = setTimeout(function () { if (mine === live && !joined) fail(c ? 'unreachable' : 'service'); }, 20000);
      function fail(why) { clearTimeout(slow); if (mine !== live || joined) return; var tell = on.lost; close(); if (tell) tell(why); }
      peer.on('open', function () {
        if (mine !== live || c) return;
        c = peer.connect(PREFIX + clean(text), { reliable: true, serialization: 'json' }); conns = [c]; wire(c);
        c.on('open', function () { c.heard = Date.now(); watch(); put(c, { t: 'hello', v: VERSION }); });
      });
      peer.on('error', function (e) { if (mine === live) fail(e.type === 'peer-unavailable' ? 'nobody' : c ? 'unreachable' : 'service'); });
    });
  }
  // A phone drops the line to the service while its page is in the background. Friends can't join until it's back.
  function back() { if (peer && !peer.destroyed && peer.disconnected && hosting) try { peer.reconnect(); } catch (e) {} }
  document.addEventListener('visibilitychange', function () {
    conns.forEach(function (c) { put(c, { t: 'beat', aside: document.hidden }); if (!document.hidden) c.heard = Date.now(); });
    if (!document.hidden) back();
  });
  window.addEventListener('pagehide', function (e) { if (!e.persisted) close(); });

  return {
    host: host, join: join, close: close, clean: clean,
    // Host to everyone (or everyone but one), or guest to the host.
    send: function (m, but) { conns.forEach(function (c) { if ((!hosting || c.welcome) && c.peer !== but) put(c, m); }); },
    tell: function (id, m) { conns.forEach(function (c) { if (c.peer === id) put(c, m); }); },
    link: function () { return /^https?:$/.test(location.protocol) && !/claude/.test(location.hostname) ? location.href.split('#')[0] + '#join-' + code : ''; }
  };
})();
