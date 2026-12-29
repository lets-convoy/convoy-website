// Plays the front page and Convoy with a pretend controller. node games/convoy/tests/pad.js [folder for pictures]
var path = require('path'), http = require('http'), fs = require('fs'), chromium = require('playwright').chromium;
var root = path.join(__dirname, '../../..'), out = process.argv[2], bad = 0;
var TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); }
var server = http.createServer(function (q, r) {
  var file = path.join(root, path.normalize(q.url.split('?')[0]).replace(/[\\/]$/, '/index.html'));
  fs.readFile(file, function (e, d) { r.writeHead(e ? 404 : 200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); r.end(d); });
}).listen(0, async function () {
  var url = 'http://localhost:' + server.address().port + '/', b = await chromium.launch();
  // The pretend controller survives page changes, as a real one does. It may start with A held down.
  async function open(w, h, phone, id, at) {
    var c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: phone, isMobile: phone }), p = await c.newPage();
    p.on('pageerror', function (e) { bad++; console.log('ERROR', e.stack); });
    await p.addInitScript(function (id) {
      var g = window.PAD = { id: id, index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: [] };
      for (var i = 0; i < 17; i++) g.buttons.push({ pressed: false, value: 0 });
      if (sessionStorage.holdA) g.buttons[0] = { pressed: true, value: 1 };
      navigator.getGamepads = function () { return [window.PAD, null, null, null]; };
    }, id);
    await p.goto(url + at); await p.waitForTimeout(700); return p;
  }
  function set(p, i, on) { return p.evaluate(function (a) { PAD.buttons[a[0]] = { pressed: a[1], value: +a[1] }; }, [i, on]); }
  // Long enough for the page to look at the controller, however slowly this computer is drawing.
  async function beat(p, ms) { await p.waitForTimeout(ms); await p.evaluate(function () { return new Promise(function (done) { var n = 3; (function next() { if (n--) requestAnimationFrame(next); else done(); })(); }); }); }
  async function hit(p, i) { await set(p, i, true); await beat(p, 60); await set(p, i, false); await beat(p, 60); }
  async function lean(p, x, y) { await p.evaluate(function (a) { PAD.axes = [a[0], a[1], 0, 0]; }, [x, y]); await beat(p, 90); }
  async function flick(p, x, y) { await lean(p, x, y); await lean(p, 0, 0); }
  function on(p) { return p.evaluate(function () { var a = document.activeElement; return a.id || a.textContent; }); }
  function text(p, s) { return p.locator(s).innerText(); }
  function open_(p) { return p.locator('#game-panel').isVisible(); }
  function snap(p, n) { return out ? p.screenshot({ path: path.join(out, 'pad-' + n + '.png') }) : null; }
  // Anything cut short or off the side of the screen.
  async function neat(p, n) {
    var list = await p.evaluate(function () {
      return [].filter.call(document.querySelectorAll('.game:not([hidden]) :is(button, .banner, .gauges, .panel), body:not(.playing) :is(.start *, .games a)'), function (e) {
        var q = e.getBoundingClientRect(); return q.width && (q.left < 0 || q.right > innerWidth + 0.5 || e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== 'inline');
      }).map(function (e) { return e.id || e.className || e.tagName; });
    });
    check(!list.length && await p.evaluate(function () { return document.documentElement.scrollWidth <= innerWidth; }), n + ' fits ' + list.join(' '));
  }

  // The front page.
  var p = await open(1280, 800, false, 'Xbox Wireless Controller (Vendor: 045e)', '');
  check(!await p.locator('.using-pad').count(), 'a controller that isn’t touched changes nothing');
  await flick(p, 0.15, 0.12); check(!await p.locator('.using-pad').count(), 'nor does a worn stick');
  await flick(p, 0, 1); check(/^Convoy/.test(await on(p)), 'the stick picks the first card'); check(/Press A to play/.test(await text(p, '.hint')), 'the hint says A'); await snap(p, 'front');
  var games = await p.locator('#games a').count(), seen = {};
  // Along each row and back, then down. There are three columns at this size, and going on past the last leads up to Play together.
  for (var i = 0; i < games; i++) {
    seen[await on(p)] = 1;
    for (var x of [1, 1, -1, -1]) { await flick(p, x, 0); if (await p.evaluate(function () { return !!document.activeElement.closest('#games'); })) seen[await on(p)] = 1; }
    var was = await on(p); await flick(p, 0, 1); if (await on(p) === was) break;
  }
  check(Object.keys(seen).length === games, 'it reaches all ' + games + ' cards'); if (Object.keys(seen).length !== games) console.log(Object.keys(seen).map(function (s) { return s.slice(0, 14); }));
  for (i = 0; i < games; i++) await flick(p, 0, -1);
  check(await p.evaluate(function () { return !!document.activeElement.closest('#group'); }), 'and Play together, above them'); await flick(p, 0, 1); for (i = 0; i < 3; i++) await flick(p, -1, 0);
  await p.evaluate(function () { sessionStorage.holdA = 1; }); await set(p, 0, true); await p.waitForURL(/games\/convoy/); await p.waitForTimeout(700);
  check(!await p.locator('#game').isVisible(), 'A opens Convoy, and still holding it doesn’t start the game'); await set(p, 0, false); await p.evaluate(function () { delete sessionStorage.holdA; });

  // The start page.
  await flick(p, 0, 1); await flick(p, 1, 0); check(await on(p) === 'All games', 'the stick reaches All games'); await snap(p, 'start');
  await set(p, 1, true); check(await p.waitForURL(function (u) { return !/convoy\//.test(u); }, { timeout: 8000 }).then(function () { return true; }, function () { return false; }), 'B goes back to all games');
  await p.evaluate(function () { localStorage.setItem('convoy-level', 50); }); await p.goto(url + 'games/convoy/index.html'); await p.waitForTimeout(700); await hit(p, 0);
  check(await p.locator('#game').isVisible() && !await open_(p), 'A starts the game'); check(/A jump, X or RT boost, B honk/.test(await text(p, '#banner-pad')), 'the first card names its buttons'); await snap(p, 'level');
  // Driving, seen through what's on screen: the fuel gauge drains, and the score climbs faster with gas than braking.
  async function gain(x) { await lean(p, x, 0); await p.waitForTimeout(500); var n = +(await text(p, '#game-score')).replace(/\D/g, ''); await p.waitForTimeout(700); return +(await text(p, '#game-score')).replace(/\D/g, '') - n; }
  var slow = await gain(-1), fast = await gain(1); await lean(p, 0, 0); check(fast > slow * 1.4, 'left brakes and right speeds up: ' + slow + ', ' + fast);
  var fuel = function () { return p.evaluate(function () { return parseFloat(document.getElementById('game-fuel').style.width); }); }, had = await fuel();
  await set(p, 7, true); await p.waitForTimeout(500); await set(p, 7, false); check(await fuel() < had - 10, 'the trigger boosts');

  // Pausing.
  await lean(p, 0, 1); await hit(p, 9); await p.waitForTimeout(700); check(await open_(p) && await on(p) === 'game-again', 'Menu pauses, and a held stick doesn’t move the choice'); await lean(p, 0, 0); await snap(p, 'paused');
  await hit(p, 1); check(!await open_(p), 'B carries on'); await hit(p, 9); await hit(p, 9); check(!await open_(p), 'so does Menu'); await hit(p, 9);
  seen = {}; for (i = 0; i < 5; i++) { seen[await on(p)] = 1; await flick(p, i === 2 ? 0 : 1, i === 2 ? 1 : 0); }
  check(seen['game-again'] && seen['game-sound'] && seen['game-volume'] && seen['game-leave'], 'the stick reaches Sound, Volume and Exit');
  var clear = true; for (i = 0; i < 12; i++) {
    await flick(p, 0, 1);
    clear = clear && await p.evaluate(function () { var a = document.activeElement, q = a.getBoundingClientRect(); return a.contains(document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2)); });
  }
  check(+(await on(p)) > 40 && clear, 'it reaches the last levels, always in view'); await snap(p, 'levels');
  for (i = 0; i < 14; i++) { await flick(p, 0, -1); clear = clear && await p.evaluate(function () { var a = document.activeElement, q = a.getBoundingClientRect(); return a.contains(document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2)); }); }
  check(/^game-/.test(await on(p)) && clear, 'and comes back up');
  await p.keyboard.press('KeyM'); check(!await p.locator('.using-pad').count(), 'a key brings the keyboard’s words back');
  await flick(p, 0, 1); var level = await on(p); if (!/^\d+$/.test(level)) { await flick(p, 0, 1); level = await on(p); } await hit(p, 0); check(await text(p, '#game-level') === 'Level ' + level, 'A starts the chosen level, ' + level);
  await p.evaluate(function () { window.dispatchEvent(new Event('gamepaddisconnected')); }); check(await open_(p), 'pulling the controller out pauses');

  // The end: drive the hardest level without steering until it's over, mashing all the while.
  await p.evaluate(function () { [].slice.call(document.querySelectorAll('#game-tiles button')).pop().click(); });
  // Mashes every frame, and stops shortly after the end screen appears.
  var over = await p.evaluate(function () {
    return new Promise(function (done) {
      var n = 0, at = 0, t = setInterval(function () {
        n++; PAD.buttons[0] = { pressed: n % 2 === 0, value: 0 }; PAD.axes = [1, 0, 0, 0];
        var up = !document.getElementById('game-panel').hidden; if (up && !at) at = n;
        if (at && n > at + 10 || n > 2400) { clearInterval(t); PAD.buttons[0] = { pressed: false, value: 0 }; PAD.axes = [0, 0, 0, 0]; done(up); }
      }, 35);
    });
  });
  await p.waitForTimeout(500); check(over && await open_(p) && await p.locator('#game-share').isVisible(), 'mashing doesn’t skip the end screen'); await snap(p, 'over');
  await flick(p, 0, 1); check(/share/.test(await on(p)), 'the stick reaches Share'); await flick(p, 0, -1); await hit(p, 0); check(!await open_(p), 'A drives again');

  // Other makers' names, on every size of screen.
  await Promise.all([[320, 568, 1], [390, 844, 1], [568, 320, 1], [844, 390, 1], [768, 1024, 1], [1920, 1080, 0]].map(async function (s) {
    var n = s[0] + '×' + s[1], p = await open(s[0], s[1], !!s[2], s[2] ? 'Pro Controller (Vendor: 057e)' : 'DualSense Wireless Controller (Vendor: 054c)', '');
    await hit(p, 5); await neat(p, n + ' front page'); await p.goto(url + 'games/convoy/index.html'); await p.evaluate(function () { localStorage.setItem('convoy-level', 50); }); await p.reload(); await p.waitForTimeout(700);
    await hit(p, 5); await neat(p, n + ' start page'); await snap(p, s[0] + '-start'); await hit(p, 0); await neat(p, n + ' driving'); await snap(p, s[0] + '-level');
    check((await text(p, '#banner-pad')).indexOf(s[2] ? 'B jump, Y or ZR boost, A honk' : '✕ jump, □ or R2 boost, ○ honk') > 0 && !await p.locator('.pads').isVisible() && await p.locator('#game-fuel').isVisible(), n + ' names the right buttons and shows the boost gauge');
    if (s[2]) { await p.touchscreen.tap(s[0] / 2, s[1] / 2); await beat(p, 0); check(await p.locator('.pads').isVisible() && !await p.locator('#banner-pad').isVisible(), n + ' a finger brings the touch buttons back'); }
    await hit(p, 9); await neat(p, n + ' paused'); await snap(p, s[0] + '-paused');
  }));
  console.log(bad ? bad + ' problems' : 'all ok'); await b.close(); server.close(); process.exit(bad ? 1 : 0);
});
