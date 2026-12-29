// Opens every game once, takes the website away, and plays them all again: node assets/tests/offline.js
// Needs Playwright.
var http = require('http'), fs = require('fs'), path = require('path'), chromium = require('playwright').chromium;
var root = path.join(__dirname, '../..'), bad = 0, changed = null, TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', png: 'image/png' };
var GAMES = ['convoy', 'hold-the-pass', 'mind-the-gap', 'switchback', 'last-light', 'trail-boss', 'winch-out', 'supply-line', 'trail-crew', 'trail-crew/long', 'powder-day', 'camp-kitchen', 'trail-badges', 'no-way-back', 'rockfall'];
function check(ok, words, more) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words + (ok || more === undefined ? '' : ' ' + JSON.stringify(more))); }
function nap(ms) { return new Promise(function (go) { setTimeout(go, ms); }); }
(async function () {
  function serve() { return new Promise(function (go) { var web = http.createServer(function (q, r) { var u = q.url.split('?')[0].replace(/\/$/, '/index.html'), f = path.join(root, u); fs.readFile(f, function (e, d) { if (changed && u === '/index.html') d = String(d).replace(/<title>.*?</, '<title>' + changed + '<'); r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] || 'text/plain', 'cache-control': 'no-cache' }); r.end(d); }); }); web.listen(8124, function () { go(web); }); }); }
  var web = await serve(), home = 'http://localhost:8124/', b = await chromium.launch(), c = await b.newContext({ viewport: { width: 1100, height: 760 } });
  await c.addInitScript(function () { window.CONVOY_OFFLINE_HERE = true; });
  var p = await c.newPage(), lost = [];
  function begin(g) { return p.keyboard.press(g === 'convoy' ? 'Space' : 'Enter'); }
  function listening() { return performance.now() > 1000; } // Rockfall ignores presses for its first 900 ms
  function song() { return p.waitForFunction(function () { return CONVOY_MUSIC.now.playing; }, null, { timeout: 12000 }).then(function () { return true; }, function () { return false; }); }
  await p.goto(home); await p.evaluate(function () { return navigator.serviceWorker.ready.then(function () {}); }); await nap(1500);
  for (var g of GAMES) { await p.goto(home + 'games/' + g + '/'); await p.waitForFunction(listening); await begin(g); await song(); }
  await new Promise(function (go) { web.close(go); web.closeAllConnections(); });
  p.on('pageerror', function (e) { bad++; console.log('ERROR', p.url(), e.stack); });
  p.on('requestfailed', function (r) { lost.push(r.url().replace(home, '')); });
  await p.goto(home); check(await p.locator('#games a').count() === GAMES.length - 1, 'the front page opens without the website'); await nap(500);
  for (g of GAMES) {
    lost = []; await p.goto(home + 'games/' + g + '/'); await p.waitForFunction(listening); await begin(g); await nap(1200);
    // Only songs heard before are kept, so it may try a few. It should find one that was.
    check(await song(), g + ' has music without it');
    lost = lost.filter(function (u) { return !/assets\/music\/.*\.mp3$/.test(u); });
    check(!lost.length && await p.locator('canvas').count() > 0 && await p.evaluate(function () { return document.fonts.check('16px Rokkitt') && document.styleSheets.length > 0; }), g + ' plays without it', lost);
  }
  await p.goto(home + '?from=somewhere'); check(await p.locator('#games a').count() === GAMES.length - 1, 'a link with something added still opens');
  // A new version shows straight away once the website is back.
  changed = 'New version'; web = await serve(); await p.goto(home); check(await p.title() === 'New version', 'the newest page is used as soon as it can be');
  await b.close(); web.close(); console.log(bad ? bad + ' wrong' : 'all fine'); process.exit(bad ? 1 : 0);
})();
