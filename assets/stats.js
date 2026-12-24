// Counts visits and how games go, on our own Umami server. What we count is in README.md, and what visitors are told is in privacy.html.
//   if (window.CONVOY_STATS) window.CONVOY_STATS.event('level-reached', { level: 3 });
// Always check it's there: ad blockers often stop a file with this name.
// It only counts on letsconvoy.dev, and a server that is slow, down or blocked changes nothing for the player.
window.CONVOY_STATS = (function () {
  'use strict';
  var HOME = 'letsconvoy.dev', SERVER = 'https://stats.letsconvoy.dev';
  var WEBSITE = '9ab020ef-3cf2-44b4-8de1-20a7002b0a3c'; // The website ID from Umami. It isn't secret. If it's empty, nothing is counted.
  var OPT_OUT = 'umami.disabled'; // Umami's own name for it, so its script obeys it too.
  var waiting = [], ready = false;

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
  function stop() { on = false; waiting = []; }
  function load() {
    var s = document.createElement('script');
    s.src = SERVER + '/script.js';
    s.dataset.websiteId = WEBSITE;
    s.dataset.domains = HOME;
    s.dataset.doNotTrack = s.dataset.excludeSearch = s.dataset.excludeHash = 'true';
    s.dataset.beforeSend = 'CONVOY_STATS_CLEAN';
    s.onload = function () { if (!window.umami) return stop(); ready = true; waiting.splice(0).forEach(send); };
    s.onerror = stop;
    document.head.appendChild(s);
  }
  // After everything else, so a slow server can't hold up a page.
  if (on) { if (document.readyState === 'complete') load(); else window.addEventListener('load', load); }

  return {
    // Every event also says whether the player is using touch, a keyboard or a controller.
    event: function (name, data) {
      if (!on) return;
      var e = { name: name, data: Object.assign({ input: input() }, data) };
      if (ready) send(e); else if (waiting.length < 50) waiting.push(e);
    },
    // For the button in privacy.html. The choice counts from the next page. Answers false if the browser won't save it.
    optedOut: optedOut,
    optOut: function (no) {
      try { if (no) localStorage.setItem(OPT_OUT, '1'); else localStorage.removeItem(OPT_OUT); } catch (e) {}
      if (no) stop();
      return optedOut() === no;
    }
  };
})();
