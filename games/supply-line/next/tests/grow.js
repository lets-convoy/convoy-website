// Watches a map grow on the real page: node tests/grow.js <where> <map> [tiles] [folder for pictures] [seed]
// where: desktop, wide, tablet, upright, sideways, small (320 wide), short (568 x 320). map: gorge, frost, bay.
// The planner from auto.js lays the roads, straight into the page's own rules. Only the waiting is sped up.
var chromium = require('playwright').chromium, fs = require('fs'), path = require('path');
var where = process.argv[2] || 'desktop', map = process.argv[3] || 'gorge', tiles = +process.argv[4] || 6, out = process.argv[5], seed = +process.argv[6] || Date.now() % 1e6, bad = 0, shots = 0;
var SIZES = { desktop: [1280, 720], wide: [1920, 1080], tablet: [820, 1180], upright: [390, 844], sideways: [844, 390], small: [320, 568], short: [568, 320] }, size = SIZES[where], phone = where !== 'desktop' && where !== 'wide';
var bot = '(function () { var module = { exports: {} }, require = function (f) { return /sim/.test(f) ? SUPPLY_SIM : {}; }; require.main = null; var globalThis = window;\n' + fs.readFileSync(path.join(__dirname, 'auto.js'), 'utf8') + '\nwindow.BOT = module.exports; })();';
// Served, not opened as a file: a browser may forget what a page from a file has saved.
var site = require('http').createServer(function (q, a) {
  var f = path.join(__dirname, '../../../..', decodeURIComponent(q.url.split('?')[0])), type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }[path.extname(f)];
  fs.readFile(f, function (e, d) { a.writeHead(e ? 404 : 200, { 'Content-Type': type || 'application/octet-stream' }); a.end(e ? '' : d); });
});
function serve() { return new Promise(function (ok) { site.listen(0, '127.0.0.1', function () { ok('http://127.0.0.1:' + site.address().port + '/games/supply-line/next/index.html'); }); }); }
(async function () {
  var b = await chromium.launch(), c = await b.newContext({ viewport: { width: size[0], height: size[1] }, hasTouch: phone, isMobile: phone }), p = await c.newPage();
  p.on('pageerror', function (e) { bad++; console.log('ERROR', e.stack); });
  var tile = 0;
  function look(f, a) { return p.evaluate(f, a); }
  function check(ok, words) { if (!ok) { bad++; console.log('FAIL ' + words); } }
  async function press(id) { if (phone) await p.tap(id, { timeout: 3000 }); else await p.click(id, { timeout: 3000 }); }
  async function snap(name) {
    var wrong = await look(function () {
      var W = innerWidth, H = innerHeight, list = [];
      document.querySelectorAll('.hud > *, .facts > *, #tools, #tools button, #tools span, #info, #panel, #panel button, #panel a, #banner, #needs > span, .row > *').forEach(function (e) {
        var r = e.getBoundingClientRect(), id = e.id || e.className || e.textContent; if (!r.width || getComputedStyle(e).visibility === 'hidden') return;
        if (r.left < -1 || r.right > W + 1 || !e.closest('#panel, #info') && (r.top < -1 || r.bottom > H + 1)) list.push(id + ' is off the screen');
        if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') list.push(id + ' is clipped');
        if (/^(BUTTON|A)$/.test(e.tagName) && (r.height < 43.5 || r.width < 43.5)) list.push(id + ' is small');
      });
      return list;
    });
    check(!wrong.length, where + ' ' + name + ': ' + wrong.join(', '));
    if (out) await p.screenshot({ path: path.join(out, map + '-' + where + '-' + (++shots) + '-' + name + '.png') });
  }
  // Nothing goes on until a reward is picked, whichever way you try.
  async function reward(when) {
    await p.waitForTimeout(500);
    check(await look(function () { var l = [].slice.call(document.querySelectorAll('#gifts button')); return l.length === 3 && l.every(function (e) { var r = e.getBoundingClientRect(); return r.bottom <= innerHeight && e.scrollWidth <= e.clientWidth + 1; }); }), 'no three rewards in sight ' + when);
    await press('#again'); await p.keyboard.press('p'); await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    check(await look(function () { return SUPPLY_GAME.state() === 'paused' && SUPPLY_GAME.sim().due === 1; }), 'the reward could be skipped ' + when);
    await press('#gifts button:nth-child(' + (1 + tile % 3) + ')'); await p.waitForTimeout(100); await press('#again'); await p.waitForTimeout(300);
    check(await look(function () { return !SUPPLY_GAME.sim().due; }), 'no reward given ' + when);
  }
  await p.addInitScript(function (a) { if (!localStorage.getItem('supply-line-map')) localStorage.setItem('supply-line-map', a[0]); var n = a[1], real = Math.random; Math.random = function () { Math.random = real; return n / 1e6; }; }, [map, seed]);
  await require('./map.js')(p, map); await p.goto(await serve()); await p.waitForTimeout(300);
  await p.addScriptTag({ content: bot });
  await snap('menu'); await p.click('#maps button:has-text("New game")'); await press('#again'); await p.waitForTimeout(300);
  for (tile = 0; tile < tiles; tile++) {
    await p.waitForTimeout(700); await snap('land' + (tile + 1));
    var high = await look(function () { return SUPPLY_GAME.still(); }), done = false;
    for (var i = 0; i < 900 && !done; i++) done = await look(function (tile) {
      var s = SUPPLY_GAME.sim(); if (window.at !== s.stage) { window.at = s.stage; window.hauls = BOT.plan(s); }
      for (var n = 0; n < 240 && s.tile() === tile && s.stage === window.at; n++) { if (s.tick % 60 === 0) BOT.share(s, window.hauls); s.step(); }
      return s.tile() > tile;
    }, tile);
    check(done, 'tile ' + (tile + 1) + ' was never finished');
    if (!done) break;
    await p.waitForTimeout(400);
    if (await look(function () { var s = SUPPLY_GAME.sim(); return !!s.region.tiles[s.tile() - 1].grand; })) {
      await snap('celebrate');
      await p.waitForFunction(function () { return SUPPLY_GAME.state() === 'over'; }, null, { timeout: 9000 }).catch(function () { check(false, 'no end screen'); });
      await p.waitForTimeout(900); await snap('end');
      await p.keyboard.press('Escape'); check(await look(function () { return SUPPLY_GAME.state(); }) === 'over', 'Escape left the end screen');
      check(await look(function () { return document.getElementById('more').hidden; }) === (map === 'bay'), 'the next map is offered wrongly');
      check(await p.isVisible('#share-text'), 'nothing to share at the end');
      await press('#again'); await p.waitForTimeout(300); await reward('after the end screen'); await p.waitForTimeout(300);
      check(/New land/.test(await p.textContent('#banner')), 'the new land was not announced');
      check(await look(function () { return SUPPLY_GAME.state() === 'playing' && !SUPPLY_GAME.sim().locked(SUPPLY_GAME.sim().site); }), 'the game did not go on');
    } else {
      await p.waitForFunction(function () { return SUPPLY_GAME.state() === 'paused'; }, null, { timeout: 9000 }).catch(function () { check(false, 'nothing said about tile ' + (tile + 1)); });
      await p.waitForTimeout(700); await snap('milestone');
      check(await look(function () { var s = SUPPLY_GAME.sim(), t = document.getElementById('news').textContent; return t.indexOf(s.region.tiles[s.tile()].hello) > 0; }), 'it does not say what is next');
      check(await look(function () { var a = document.getElementById('again').getBoundingClientRect(); return a.bottom <= innerHeight; }), 'Keep building needs scrolling');
      await reward('after tile ' + (tile + 1)); if (await p.isVisible('#panel') && await p.textContent('#title') === 'Two new things') { await p.waitForTimeout(500); await snap('new'); await press('#again'); await p.waitForTimeout(300); }
      check(await look(function () { return SUPPLY_GAME.state(); }) === 'playing', 'the game stopped after tile ' + (tile + 1));
    }
  }
  // The box about a building, a pause, and coming back.
  await look(function () { var s = SUPPLY_GAME.sim(); window.keep = s.design(); });
  await press('#pause'); await p.waitForTimeout(500); await snap('paused'); check(!await p.isVisible('#news'), 'old news on the pause screen');
  if (tiles >= 4) { check(await p.isVisible('#share-text'), 'nothing to share from the pause'); await press('#share-text'); await p.waitForTimeout(150); }
  var was = await look(function () { var s = SUPPLY_GAME.sim(); return JSON.stringify([s.design(), s.tile(), s.W]); });
  await p.reload(); await p.waitForTimeout(500); await snap('back'); await press('#again'); await p.waitForTimeout(300);
  check(await look(function () { var s = SUPPLY_GAME.sim(); return JSON.stringify([s.design(), s.tile(), s.W]); }) === was, 'a reload changed the map');
  await b.close(); site.close();
  console.log((bad ? 'FAIL ' + bad : 'ok') + ' ' + map + ' ' + where + ' seed ' + seed + ', ' + tile + ' tiles'); process.exitCode = bad ? 1 : 0;
})().catch(function (e) { console.log('FAIL', where, map, seed, e.message); process.exit(1); });
