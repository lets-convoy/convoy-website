// Checks the moves between pages in a browser (needs Playwright): node assets/tests/travel.js [folder for pictures]
var http = require('http'), fs = require('fs'), path = require('path'), playwright = require('playwright');
var ROOT = path.resolve(__dirname, '../..'), shots = process.argv[2], bad = 0;
var TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg' };
function check(ok, words) { if (!ok) bad++; if (!ok || !/^ok$/.test(words)) console.log(ok ? 'ok  ' : 'FAIL', words); }
global.window = {}; require(ROOT + '/games.js'); var GAMES = global.window.CONVOY_GAMES;

// Notes which move each page arrived with. It runs before the page's own scripts, so it looks once the move is ready.
function note() {
  Object.defineProperty(navigator, 'doNotTrack', { get: function () { return '1'; } });
  window.MOVE = 'none yet';
  addEventListener('pagereveal', function (e) {
    var move = e.viewTransition; if (!move) { window.MOVE = 'plain'; return; }
    move.ready.then(function () { window.MOVE = document.documentElement.dataset.travel; }, function () { window.MOVE = 'skipped'; });
    move.finished.then(function () { window.DONE = true; });
  });
}

(async function () {
  var server = http.createServer(function (q, a) {
    var file = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (/[\\/]$/.test(file)) file += 'index.html';
    fs.readFile(file, function (e, d) { a.writeHead(e ? 404 : 200, { 'Content-Type': TYPES[path.extname(file)] || 'text/plain' }); a.end(d); });
  });
  await new Promise(function (go) { server.listen(0, go); });
  var SITE = 'http://localhost:' + server.address().port + '/', browser = await playwright.chromium.launch();
  async function open(size, more) {
    var c = await browser.newContext(Object.assign({ viewport: { width: size[0], height: size[1] }, hasTouch: size[0] < 500, isMobile: size[0] < 500, serviceWorkers: 'block' }, more));
    var p = await c.newPage(); p.errors = []; p.on('pageerror', function (e) { p.errors.push(e.message); });
    await p.addInitScript(note); await p.route(function (u) { return u.host !== new URL(SITE).host; }, function (r) { r.abort(); });
    await visit(p); return p;
  }
  // A page that hasn't been drawn yet has nothing to move from, so wait to see it, as a player would.
  async function visit(p) { await p.goto(SITE); await p.evaluate(function () { return new Promise(function (go) { requestAnimationFrame(function () { requestAnimationFrame(go); }); }); }); }
  // Follows a link (or runs `go`), and says how the next page arrived.
  async function follow(p, go, words, want) {
    await Promise.all([p.waitForNavigation({ waitUntil: 'commit' }), typeof go === 'string' ? p.evaluate(function (s) { document.querySelector(s).click(); }, go) : go()]);
    var how = await p.waitForFunction(function () { return window.MOVE !== 'none yet' && window.MOVE; }, null, { timeout: 10000 }).then(function (h) { return h.jsonValue(); }, function () { return 'nothing'; });
    if (how !== 'plain' && how !== 'skipped') {
      if (shots) { await p.waitForTimeout(150); await p.screenshot({ path: path.join(shots, words.replace(/\W+/g, '-') + '.png') }); }
      await p.waitForFunction(function () { return window.DONE; }, null, { timeout: 5000 }).catch(function () { how += ', never ending'; });
      if (await p.evaluate(function () { return document.documentElement.dataset.travel || document.getElementById('travel-trucks') || document.documentElement.style.viewTransitionName; })) how += ', leaving something behind';
    }
    check(how === want, words + ': ' + how + (how === want ? '' : ', not ' + want));
  }
  async function games(size, list) {
    var p = await open(size);
    for (var g of list) {
      var card = '#games a[href^="games/' + g + '/"]';
      await p.evaluate(function (s) { document.querySelector(s).scrollIntoView({ block: 'center' }); }, card);
      await follow(p, card, size[0] + ' into ' + g, 'in');
      var home = await p.evaluate(function () { var a = [].filter.call(document.querySelectorAll('a[href$="../index.html"]'), function (a) { return /All games/.test(a.textContent); })[0]; if (a) a.id = 'way-home'; return !!a; });
      if (home) await follow(p, '#way-home', size[0] + ' out of ' + g, 'out'); else await follow(p, function () { return p.goBack(); }, size[0] + ' back from ' + g, 'out');
      check(await p.evaluate(function (s) { var r = document.querySelector(s).getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }, card), size[0] + ' the card for ' + g + ' is in sight again');
    }
    check(!p.errors.length, size[0] + ' no errors ' + p.errors.join(' | ')); await p.context().close();
  }
  async function pages() {
    var p = await open([1280, 800]);
    await follow(p, 'a[href="privacy.html"]', 'to Privacy', 'right'); await follow(p, function () { return p.goBack(); }, 'back from Privacy', 'left');
    await follow(p, '#scores-link', 'to High scores', 'right'); await follow(p, 'a.button', 'home from High scores', 'left');
    await follow(p, '#games a[href*="trail-crew"]', 'to Trail Crew', 'in'); await follow(p, 'a[href="long/index.html"]', 'to the long haul', 'right');
    await follow(p, 'a[href="../index.html"]', 'to the quick one', 'left'); await follow(p, function () { return p.goBack(); }, 'back to the long haul', 'right');
    await visit(p); await follow(p, function () { return p.keyboard.press('Space'); }, 'Space opens the first game', 'in'); check(/games\/convoy/.test(p.url()), 'which is Convoy');
    await p.context().close();
    p = await open([1280, 800], { reducedMotion: 'reduce' }); await follow(p, 'a[href="privacy.html"]', 'with less motion', 'plain'); await p.context().close();
  }
  // Every page has the two lines, near the top.
  ['index.html', 'privacy.html', 'scores.html', 'games/trail-crew/long/index.html'].concat(GAMES.map(function (g) { return 'games/' + g.folder + '/index.html'; })).forEach(function (f) {
    var head = fs.readFileSync(path.join(ROOT, f), 'utf8').split('</head>')[0]; if (!/travel\.css/.test(head) || !/travel\.js/.test(head)) check(false, f + ' doesn’t load travel.css and travel.js in its <head>');
  });
  var all = GAMES.map(function (g) { return g.folder; }), half = Math.ceil(all.length / 2);
  await Promise.all([games([1280, 800], all.slice(0, half)), games([390, 844], all.slice(half)), pages()].map(function (j) { return j.catch(function (e) { check(false, e.message.split('\n')[0]); }); }));
  await browser.close(); server.close(); console.log(bad ? bad + ' failed' : 'All good'); process.exit(bad ? 1 : 0);
})();
