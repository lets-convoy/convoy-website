// Counts visits and how games go, on our own Umami server. What we count is in README.md, and what visitors are told is in privacy.html.
// A game calls it through this, because ad blockers often stop a file with this name:
//   function stats(what, a, b) { var c = window.CONVOY_STATS; if (c && c[what]) c[what](a, b); }
//   stats('start', { level: 1 }, function () { return { through: 40 }; }); // the second part is asked for when the run ends
//   stats('reach', { level: 2 });
//   stats('end', 'lost', { by: 'rock' });
// Closing the page and pressing Share are counted here, for every game.
// It only counts on letsconvoy.dev, and a server that is slow, down or blocked changes nothing for the player.
window.CONVOY_STATS = (function () {
  'use strict';
  var HOME = 'letsconvoy.dev', SERVER = 'https://stats.letsconvoy.dev';
  var WEBSITE = '9ab020ef-3cf2-44b4-8de1-20a7002b0a3c'; // The website ID from Umami. It isn't secret. If it's empty, nothing is counted.
  var OPT_OUT = 'umami.disabled'; // Umami's own name for it, so its script obeys it too.
  var waiting = [], ready = false;
  // Trail Crew opens the other games in a frame, as short levels. They're marked, and aren't counted as visits, or they'd look like someone choosing that game.
  var inside = window.parent !== window && /[?&]crew=/.test(location.search) ? 'trail-crew' : undefined;

  function optedOut() { try { return !!localStorage.getItem(OPT_OUT); } catch (e) { return false; } }
  function doNotTrack() { return [navigator.doNotTrack, window.doNotTrack].some(function (v) { return v === '1' || v === 'yes'; }); }
  var on = !!WEBSITE && location.protocol === 'https:' && location.hostname === HOME && !optedOut() && !doNotTrack();

  // Join codes live after the # in an address, so only the page's path is ever sent. For other sites, only their name.
  function clean(address) {
    if (!address) return '';
    var url = new URL(address, location.href);
    return url.origin === location.origin ? url.pathname.replace(/index\.html$/, '') : url.origin;
  }
  window.CONVOY_STATS_CLEAN = function (type, sent) {
    try { sent.url = clean(sent.url); sent.referrer = clean(sent.referrer); return sent; } catch (e) { return null; }
  };

  function input() {
    if (document.documentElement.classList.contains('using-pad')) return 'controller';
    return window.matchMedia('(hover: none) and (pointer: coarse)').matches ? 'touch' : 'keyboard';
  }
  function send(e) {
    try { Promise.resolve(window.umami.track(e.name, e.data)).catch(function () {}); } catch (err) {}
  }
  function stop() { on = false; waiting = []; run = null; }
  function load() {
    var s = document.createElement('script');
    s.src = SERVER + '/script.js';
    s.dataset.websiteId = WEBSITE;
    s.dataset.domains = HOME;
    s.dataset.doNotTrack = s.dataset.excludeSearch = s.dataset.excludeHash = 'true';
    s.dataset.beforeSend = 'CONVOY_STATS_CLEAN';
    if (inside) s.dataset.autoTrack = 'false';
    s.onload = function () { if (!window.umami) return stop(); ready = true; waiting.splice(0).forEach(send); };
    s.onerror = stop;
    document.head.appendChild(s);
  }
  // After everything else, so a slow server can't hold up a page.
  if (on) { if (document.readyState === 'complete') load(); else window.addEventListener('load', load); }

  // Every event also says whether the player is using touch, a keyboard or a controller.
  function event(name, data) {
    if (!on) return;
    var e = { name: name, data: Object.assign({ input: input(), inside: inside }, data) };
    if (ready) send(e); else if (waiting.length < 50) waiting.push(e);
  }

  // The run being played: { level, seen: levels already counted, more, time: seconds played, from: when it was last in view }
  var run = null;
  function timed() { var now = performance.now(); if (run && run.from) run.time += (now - run.from) / 1000; if (run) run.from = document.hidden ? 0 : now; }
  document.addEventListener('visibilitychange', timed);
  // `more` answers with details for the end. Call this before clearing the old run away, as it may end that one.
  function start(data, more) {
    if (!on) return;
    end('restarted');
    run = { level: data.level, seen: {}, more: more, time: 0, from: 0 }; run.seen[data.level] = true; timed();
    event('game-started', data);
  }
  function reach(data) {
    if (!run || run.seen[data.level]) return;
    run.level = data.level; run.seen[data.level] = true; event('level-reached', data);
  }
  // Only the first end of a run counts.
  function end(how, data) {
    if (!run) return;
    timed(); var was = run, more = {}; run = null;
    try { more = was.more ? was.more() : {}; } catch (e) {}
    event('run-ended', Object.assign({ how: how, level: was.level, minutes: Math.round(was.time / 60) }, more, data));
  }
  // Trail Crew closes its frames itself, and counts how those levels went.
  if (!inside) window.addEventListener('pagehide', function () { end('left'); });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('#share-text, #share-picture');
    if (b) event('shared', { what: b.id === 'share-text' ? 'text' : 'picture' });
  }, true);

  return {
    event: event, start: start, reach: reach, end: end,
    // For the button in privacy.html. The choice counts from the next page. Answers false if the browser won't save it.
    optedOut: optedOut,
    optOut: function (no) {
      try { if (no) localStorage.setItem(OPT_OUT, '1'); else localStorage.removeItem(OPT_OUT); } catch (e) {}
      if (no) stop();
      return optedOut() === no;
    }
  };
})();
