// Lets a page you've opened before work without an internet connection. sw.js, at the top of the site, does the work.
// data-keep on the script tag names files the page only loads later, like its sounds, with spaces between them.
// On localhost it's off, so it can't get in the way of your changes. Set window.CONVOY_OFFLINE_HERE before this file to try it.
(function () {
  'use strict';
  var sw = navigator.serviceWorker, later = document.currentScript.dataset.keep, file = new URL('../sw.js', document.currentScript.src);
  if (!sw || window.top !== window && !window.CONVOY_SHELLED || location.origin !== file.origin || !(location.hostname === 'letsconvoy.dev' || window.CONVOY_OFFLINE_HERE)) return;
  function go() {
    sw.register(file.href).then(function () { return sw.ready; }).then(function (r) {
      // The first visit was over before sw.js was listening, so tell it what the page used.
      var used = performance.getEntriesByType('resource').map(function (e) { return e.name; }).filter(function (u) { return u.indexOf(location.origin + '/') === 0; });
      r.active.postMessage({ keep: [location.origin + location.pathname].concat(used, (later || '').split(/\s+/).filter(Boolean).map(function (f) { return new URL(f, location.href).href; })) });
    }).catch(function () {});
  }
  if (document.readyState === 'complete') go(); else window.addEventListener('load', go);
})();
