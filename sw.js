// Keeps a copy of every page and file you open, so games you've played before still work without a connection.
// The internet always comes first, so a new version of the site shows straight away. The copy is only for when there's no answer.
'use strict';
var CACHE = 'convoy-files-1', PAGE_WAIT = 4000, FILE_WAIT = 10000;
var fromCopy = {}; // Pages that came from the copy. Their files do too, so old and new don't mix and nothing waits twice.

self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (all) { return Promise.all(all.filter(function (n) { return n.indexOf('convoy-files-') === 0 && n !== CACHE; }).map(function (n) { return caches.delete(n); })); }));
});

// The same file whether it's asked for as games/convoy/, games/convoy/index.html or game.js?v=4.
function name(address) { var u = new URL(address); return u.origin + u.pathname.replace(/index\.html$/, ''); }
function keep(key, answer) {
  if (answer.status !== 200 || answer.type !== 'basic' || answer.redirected) return Promise.resolve();
  return caches.open(CACHE).then(function (c) { return c.put(key, answer); }).catch(function () {}); // The disk may be full.
}
function copy(key) { return caches.open(CACHE).then(function (c) { return c.match(key); }); }

self.addEventListener('fetch', function (e) {
  var q = e.request, page = q.mode === 'navigate';
  if (q.method !== 'GET' || q.headers.has('range') || new URL(q.url).origin !== self.location.origin || /\/sw\.js$/.test(q.url)) return;
  var key = name(q.url);
  e.respondWith((page || !fromCopy[e.clientId] ? Promise.resolve() : copy(key)).then(function (had) {
    if (had) return had;
    var net = fetch(q);
    e.waitUntil(net.then(function (a) { return keep(key, a.clone()); }, function () {}));
    return new Promise(function (done, fail) {
      var over = false;
      function old(why) {
        copy(key).then(function (c) {
          if (over) return;
          if (c) { over = true; if (page && e.resultingClientId) fromCopy[e.resultingClientId] = true; done(c); }
          else if (why) { over = true; fail(why); }
        });
      }
      var timer = setTimeout(old, page ? PAGE_WAIT : FILE_WAIT);
      net.then(function (a) { clearTimeout(timer); if (a.status >= 500) copy(key).then(function (c) { if (!over) { over = true; done(c || a); } }); else if (!over) { over = true; done(a); } }, function (why) { clearTimeout(timer); old(why); });
    });
  }));
});

self.addEventListener('message', function (e) {
  if (!e.data || !Array.isArray(e.data.keep)) return;
  e.waitUntil(Promise.all(e.data.keep.map(function (address) {
    if (new URL(address).origin !== self.location.origin) return;
    var key = name(address);
    return copy(key).then(function (c) { return c || fetch(address).then(function (a) { return keep(key, a); }); }).catch(function () {});
  })));
});
