// Talks to our play server (https://github.com/lets-convoy/convoy-scores): high scores, and introductions and a relay for online games.
// Every game works without it. It's only used on letsconvoy.dev, and if it's slow, down or not set up, nothing waits for it.
// To try a page against a server of your own, set window.CONVOY_PLAY_SERVER before this file loads.
window.CONVOY_SERVER = (function () {
  'use strict';
  var HOME = 'letsconvoy.dev', ADDRESS = 'https://scores.letsconvoy.dev', KNOWN = 'high-scores-server';
  var at = window.CONVOY_PLAY_SERVER || (location.protocol === 'https:' && location.hostname === HOME && (window.top === window || window.CONVOY_SHELLED) ? ADDRESS : '');
  var down = 0, wait = 0; // After a failure it's left alone for a while.
  // The first letter of a join code says where its host is waiting: ours or PeerJS's free public service.
  var OURS = 'BCDFGHJKLM', PUBLIC = 'NPQRSTVWXZ';
  var OUTSIDE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' }]; // What PeerJS uses by itself.
  window.addEventListener('online', function () { down = wait = 0; });

  function known() { try { return !!localStorage.getItem(KNOWN); } catch (e) { return false; } }
  // Fails with an error whose status is 0 if the server couldn't be reached. more: { ms: how long to wait, insist: try even if it was just down }
  function ask(method, path, body, more) {
    more = more || {};
    function failed(status, what) { var e = new Error('Play server: ' + (what || status)); e.status = status; e.what = what || ''; return e; }
    if (!at || navigator.onLine === false || Date.now() < down && !more.insist) return Promise.reject(failed(0));
    var stop = new AbortController(), timer = setTimeout(function () { stop.abort(); }, more.ms || 8000);
    var how = { method: method, signal: stop.signal, credentials: 'omit', cache: 'no-store', referrerPolicy: 'origin' };
    if (body) { how.body = JSON.stringify(body); how.headers = { 'Content-Type': 'application/json' }; }
    return fetch(at + path, how).then(function (r) {
      return r.json().catch(function () { throw 0; }).then(function (a) {
        if (r.status >= 500) throw 0;
        down = wait = 0;
        if (!r.ok) throw failed(r.status, a && a.error);
        if (!known()) try { localStorage.setItem(KNOWN, '1'); } catch (e) {}
        return a;
      });
    }).catch(function (e) {
      if (e && e.status) throw e;
      wait = Math.min(600000, wait * 2 || 15000); down = Date.now() + wait;
      throw failed(0);
    }).finally(function () { clearTimeout(timer); });
  }

  // The way in to the relay lasts 12 hours, and the server only hands out so many to one household. A group changes pages
  // often, so each tab keeps its own for a while instead of asking every time.
  // A voice call asks for its own way in, so the server can keep some of the relay back for the games.
  function ways(insist, call) {
    var key = call ? 'convoy-relay-call' : 'convoy-relay', had = null; try { had = JSON.parse(sessionStorage.getItem(key)); } catch (e) {}
    if (had && had.at === at && Array.isArray(had.list) && had.list.length && Math.abs(Date.now() - had.when) < 6 * 3600000) return Promise.resolve(had.list);
    return ask('GET', call ? '/ice?for=call' : '/ice', null, { ms: 3000, insist: insist }).then(function (a) {
      var list = a.iceServers || [];
      try { if (list.length) sessionStorage.setItem(key, JSON.stringify({ at: at, when: Date.now(), list: list })); } catch (e) {}
      return list;
    });
  }

  // Where to meet for an online game: { ours, letters: what a new code may start with, options: for new Peer() }.
  // Joining goes wherever the code says. Hosting uses our server if it answers. `skip` is for when it answered but then didn't work.
  function meet(code, skip) {
    var ours = !!code && OURS.indexOf(code[0]) >= 0;
    if (!at) return Promise.resolve({ ours: false, letters: PUBLIC, options: {} });
    // Told to slow down (429), the server is still there. Only the relay is missing.
    var there = true;
    return ways(ours).catch(function (e) { there = e.status === 429; return null; }).then(function (relay) {
      if (!code) ours = there && !skip;
      var options = { config: { iceServers: (relay || []).concat(OUTSIDE) } }, url = new URL(at);
      // With our relay, everything goes through it, so nobody sees anyone's internet address. Without it, devices connect directly.
      if (relay && relay.length) options.config.iceTransportPolicy = 'relay';
      if (ours) { options.host = url.hostname; options.secure = url.protocol === 'https:'; options.port = +url.port || (options.secure ? 443 : 80); options.path = '/'; }
      return { ours: ours, letters: ours ? OURS : PUBLIC, options: options };
    });
  }

  // Where the clock for an online game is, if its code is one of ours (rewind.js)
  function clock(code) { return at && code && OURS.indexOf(code[0]) >= 0 ? at.replace(/^http/, 'ws') + '/tick' : ''; }

  // Our relay alone, for the clock's data channel (rewind.js). Nothing, if it can't be had.
  function relayed() { return at ? ways(false).catch(function () { return []; }) : Promise.resolve([]); }

  return { on: !!at, clock: clock, channel: relayed, known: known, ask: ask, meet: meet, relay: function () { return ways(true, true); } }; // relay: our own, for calls (talk.js)
})();
