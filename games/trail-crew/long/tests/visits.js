// Opens every campsite through the real page: each other game is started in its frame, the goal is reached with that
// game's own test object, and the picture and the unlock are checked. node tests/visits.js [folder for pictures]
// It serves the site itself, because a page opened as a file can't look inside a frame. Needs Playwright.
var http = require('http'), fs = require('fs'), path = require('path'), chromium = require('playwright').chromium;
var root = path.join(__dirname, '../../../..'), out = process.argv[2], bad = 0, TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', png: 'image/png' };
function check(ok, what) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + what); }
var web = http.createServer(function (q, r) { var p = decodeURIComponent(q.url.split('?')[0].split('#')[0]); if (p.endsWith('/')) p += 'index.html'; fs.readFile(path.join(root, p), function (e, d) { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[p.split('.').pop()] || 'application/octet-stream' }); r.end(d); }); });
web.listen(0, async function () {
  var url = 'http://localhost:' + web.address().port + '/games/trail-crew/long/', b = await chromium.launch();
  for (var size of [[1200, 750, false], [390, 844, true]]) {
    var c = await b.newContext({ viewport: { width: size[0], height: size[1] }, hasTouch: size[2], isMobile: size[2] }), p = await c.newPage(), errors = [];
    p.on('pageerror', function (e) { errors.push(e.message); });
    await p.goto(url); await p.evaluate(function () { localStorage.setItem('trail-boss-done', '{"kept":1}'); localStorage.setItem('convoy-level', '9'); localStorage.setItem('supply-line-mine', 'kept'); });
    await p.click('#go');
    var ids = await p.evaluate(function () { return Object.keys(CREW_VISIT.list); });
    for (var id of ids) {
      var tag = size[0] + ' ' + id + ': ';
      await p.evaluate(function (id) { var w = CREW_GAME.world(), M = CREW_MAP; if (w.map !== M.campMap[id]) { w.reached = 3; w.enter(M.campMap[id]); } var s = M.photos.filter(function (s) { return s.id === id; })[0], t = w.truck(1); t.x = s.x; t.y = s.y; t.gas = 40; }, id);
      var name = await p.evaluate(function (id) { return CREW_VISIT.list[id].game; }, id);
      var go = p.locator('#card button', { hasText: 'Play ' + name });
      await go.waitFor({ timeout: 5000 }); if (out) await p.screenshot({ path: path.join(out, size[0] + '-' + id + '-camp.png') });
      await go.click(); await p.waitForTimeout(1500);
      var frame = p.frames()[1];
      check(!!frame && await p.locator('#visit iframe').isVisible() && /^0 of/.test(await p.textContent('#visit-count')), tag + name + ' opens and counts from nothing');
      // Start the other game the way a player would, then stand in for the playing.
      await frame.evaluate(function (id) {
        var $ = function (s) { return document.querySelector(s); };
        if (id === 'cabin') $('#play').click(); else if (id === 'falls') $('#start').click(); else if (id !== 'elk') { var go = $('#again') || $('#main'); go.click(); }
      }, id);
      await p.waitForTimeout(700); if (out) await p.screenshot({ path: path.join(out, size[0] + '-' + id + '-playing.png') });
      for (var n = 0; n < 8; n++) {
        if (!(await p.locator('#visit iframe').count())) break;
        await frame.evaluate(function (a) {
          var id = a[0], n = a[1];
          if (id === 'elk') TRAIL_GAME.get = function () { return { won: true, at: n }; };
          if (id === 'cabin') document.getElementById('game-level').textContent = 'Level 4';
          if (id === 'arch') { var s = SWITCHBACK_GAME.sim(); SWITCHBACK_GAME.sim = function () { return { over: 'clean', road: { id: 'r' + n } }; }; }
          if (id === 'balance') WINCH_GAME.state = function () { return 'over'; };
          if (id === 'lake') { LIGHT_GAME.sim = function () { return { home: 4 }; }; LIGHT_GAME.state = function () { return 'playing'; }; }
          if (id === 'spring') { SUPPLY_GAME.sim = function () { return { stage: 2 }; }; SUPPLY_GAME.state = function () { return 'playing'; }; }
          if (id === 'falls') BAD_ROAD.peek = function () { return { state: 'scores', game: window.FAKE || (window.FAKE = { trucks: [{ done: true, who: 0 }], kinds: ['person'] }) }; }, window.FAKE && (window.FAKE.round = n);
          if (id === 'summit') PASS_GAME.sim = function () { return { wave: 6, running: false, over: '' }; };
        }, [id, n]).catch(function () {});
        await p.waitForTimeout(400);
      }
      await p.locator('#visit.shown img').waitFor({ timeout: 6000 }).catch(function () {});
      var shown = await p.locator('#visit.shown img').count();
      check(shown === 1, tag + 'meeting the goal shows a picture'); if (out && shown) await p.screenshot({ path: path.join(out, size[0] + '-' + id + '-picture.png') });
      if (!shown) { await p.evaluate(function () { CREW_VISIT.close(); }); continue; }
      await p.click('#visit button:has-text("Back to camp")'); await p.waitForTimeout(500);
      check(await p.evaluate(function (id) { return CREW_GAME.world().found[id] === 1 && CREW_GAME.state() === 'playing'; }, id), tag + 'the campsite is open');
      check(await p.locator('#card button', { hasText: 'Your picture' }).count() === 1, tag + 'the picture is kept at the campsite');
      // Level 2, played by a game that offers its own hook.
      var two = p.locator('#card button', { hasText: 'Play level 2' });
      check(await two.count() === 1, tag + 'level 2 is offered'); if (!await two.count()) continue;
      await two.click(); await p.waitForTimeout(1200); frame = p.frames()[p.frames().length - 1];
      await frame.evaluate(function () { window.TRAIL_CREW_HOOK = { begin: function (l) { window.began = l; }, progress: function (l) { return window.began === l && l === 2 ? window.done || 0 : 0; } }; });
      await p.waitForTimeout(600); await frame.evaluate(function () { window.done = 99; });
      await p.locator('#visit.shown img').waitFor({ timeout: 6000 }).catch(function () {});
      check(await p.locator('#visit.shown img').count() === 1, tag + 'the hook’s progress meets the goal');
      await p.click('#visit button:has-text("Back to camp")'); await p.waitForTimeout(500);
      check(await p.evaluate(function (id) { return CREW_GAME.world().found[id] === 2; }, id), tag + 'the campsite is level 2');
    }
    check(await p.evaluate(function () { return localStorage.getItem('trail-boss-done') === '{"kept":1}' && localStorage.getItem('convoy-level') === '9' && localStorage.getItem('supply-line-mine') === 'kept' && !localStorage.getItem('trail-crew-visit'); }), size[0] + ' the other games’ saves are as they were');
    // Giving up opens nothing.
    await p.evaluate(function () { var w = CREW_GAME.world(); delete w.found.summit; var s = CREW_MAP.photos.filter(function (s) { return s.id === 'summit'; })[0], t = w.truck(1); w.enter(3); t.x = s.x; t.y = s.y; });
    await p.evaluate(function () { var w = CREW_GAME.world(); w.photos = w.photos.map(function () { return 0; }); delete w.found.summit; var s = CREW_MAP.photos.filter(function (s) { return s.id === 'summit'; })[0], t = w.truck(1); t.x = s.x; t.y = s.y; });
    var again = p.locator('#card button', { hasText: 'Play Hold the Pass' });
    await again.waitFor({ timeout: 5000 }).catch(function () {});
    if (await again.count()) { await again.click(); await p.waitForTimeout(800); await p.click('#visit header button'); await p.waitForTimeout(400); check(await p.evaluate(function () { return !CREW_GAME.world().found.summit && CREW_GAME.state() === 'playing' && !document.getElementById('visit'); }), size[0] + ' going back early opens nothing'); }
    else check(false, size[0] + ' the offer to play comes back');
    check(!errors.length, size[0] + ' no page errors ' + errors.join('; '));
    await c.close();
  }
  await b.close(); web.close(); console.log(bad ? bad + ' problems' : 'all ok'); process.exit(bad ? 1 : 0);
});
