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
  var HEATMAP = 1; // The share of front page visits, 0 to 1, that send where people press and how far they scroll. 0 is off. It also has to be on in Umami. privacy.html says so by itself when it's above 0.
  var waiting = [], ready = false;
  // Trail Crew opens the other games in a frame, as short levels. They're marked, and aren't counted as visits, or they'd look like someone choosing that game.
  var inside = window.parent !== window && /[?&]crew=/.test(location.search) ? 'trail-crew' : undefined;

  // Every event says which game it's from, because Umami's funnels can't tell from the page. Taken from the folder, so a new game needs nothing: games/hold-the-pass/ is Hold the Pass.
  // A page of its own in the same folder counts levels its own way, so it's named too: Trail Crew (long), Supply Line (together). So are games opened by Trail Crew: Convoy (in Trail Crew).
  function game() {
    var at = /\/games\/([^\/]+)\/([^\/.]*)/.exec(location.pathname); if (!at) return undefined;
    var name = at[1].split('-').map(function (w, i) { return i && w === 'the' ? w : w.charAt(0).toUpperCase() + w.slice(1); }).join(' ');
    var part = inside ? 'in Trail Crew' : at[2] === 'index' ? '' : at[2];
    return part ? name + ' (' + part + ')' : name;
  }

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
    s.onload = function () { if (!window.umami) return stop(); ready = true; waiting.splice(0).forEach(send); if (Math.random() < HEATMAP && location.pathname.replace('index.html', '') === '/') heatmap(); };
    s.onerror = stop;
    document.head.appendChild(s);
  }
  // For Umami's heatmaps. Its own recorder isn't used: it's 60 KB, sends whole addresses with their join codes, and can film the page. This sends places on the page, and nothing about what's there.
  function heatmap() {
    var list = [], page = document.documentElement, far = 0, sent = 0, timer = 0;
    function add(e) {
      list.push(Object.assign({ url: '/', timestamp: Date.now(), viewportW: innerWidth, viewportH: innerHeight, pageW: page.scrollWidth, pageH: page.scrollHeight }, e));
      later();
    }
    function look() { far = Math.max(far, Math.min(100, Math.round((scrollY + innerHeight) / page.scrollHeight * 100))); if (far > sent) later(); }
    function later() { if (!timer) timer = setTimeout(send, 2000); } // Not only when the page closes, as a browser can drop what's sent then.
    function send() {
      clearTimeout(timer); timer = 0;
      if (far > sent) { sent = far; add({ type: 'scroll', scrollPct: far }); clearTimeout(timer); timer = 0; }
      var visit = window.umami.getSession && window.umami.getSession().cache, events = list.splice(0);
      if (!on || !visit || !events.length) return;
      fetch(SERVER + '/api/record', { method: 'POST', keepalive: true, credentials: 'omit', headers: { 'Content-Type': 'application/json', 'x-umami-cache': visit },
        body: JSON.stringify({ type: 'heatmap', payload: { website: WEBSITE, events: events } }) }).catch(function () {});
    }
    document.addEventListener('click', function (e) {
      if (!e.isTrusted || !e.detail) return; // Not a press on the page: a key, or our own code.
      add({ type: 'click', x: Math.round(e.clientX), y: Math.round(e.clientY), pageX: Math.round(e.pageX), pageY: Math.round(e.pageY) });
    }, true);
    window.addEventListener('scroll', look, { passive: true }); look();
    document.addEventListener('visibilitychange', function () { if (document.hidden) send(); }); window.addEventListener('pagehide', send);
  }
  // After everything else, so a slow server can't hold up a page.
  if (on) { if (document.readyState === 'complete') load(); else window.addEventListener('load', load); }

  // Every event also says which game it is, and whether the player is using touch, a keyboard or a controller.
  function event(name, data) {
    if (!on) return;
    var e = { name: name, data: Object.assign({ game: game(), input: input(), inside: inside }, data) };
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
    optedOut: optedOut, heatmap: HEATMAP > 0,
    optOut: function (no) {
      try { if (no) localStorage.setItem(OPT_OUT, '1'); else localStorage.removeItem(OPT_OUT); } catch (e) {}
      if (no) stop();
      return optedOut() === no;
    }
  };
})();
