// Split screen with keys, pretend controllers and fingers: node tests/together.js [folder for pictures]. Needs Playwright.
var path = require('path'), chromium = require('playwright').chromium, out = process.argv[2], bad = 0;
var url = 'file://' + path.join(__dirname, '../index.html');
function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); }
(async function () {
  var b = await chromium.launch();
  async function open(w, h, touch, pads) {
    var c = await b.newContext({ viewport: { width: w, height: h }, screen: { width: w, height: h }, hasTouch: touch, isMobile: touch }), p = await c.newPage();
    p.on('pageerror', function (e) { bad++; console.log('ERROR', e.stack); });
    await p.addInitScript(function (n) {
      window.PADS = [];
      for (var j = 0; j < n; j++) { var g = { id: 'Xbox Wireless Controller (Vendor: 045e)', index: j, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: [] }; for (var i = 0; i < 17; i++) g.buttons.push({ pressed: false, value: 0 }); window.PADS.push(g); }
      navigator.getGamepads = function () { return window.PADS; };
    }, pads || 0);
    await p.goto(url); await p.waitForTimeout(600); return p;
  }
  function peek(p) { return p.evaluate(function () { var c = window.LIGHT_GAME_PARTY.crew(); return { state: window.LIGHT_GAME_PARTY.state(), views: document.querySelectorAll('.view canvas').length, players: c && c.players.map(function (q) { return { x: q.me.x, y: q.me.y, lights: q.lights, honks: q.honks }; }) }; }); }
  async function hit(p, pad, i) { for (var on of [true, false]) { await p.evaluate(function (a) { window.PADS[a[0]].buttons[a[1]] = { pressed: a[2], value: +a[2] }; }, [pad, i, on]); await p.waitForTimeout(120); } }
  function moved(a, b, i) { return Math.hypot(b.players[i].x - a.players[i].x, b.players[i].y - a.players[i].y); }
  async function snap(p, n) { if (out) await p.screenshot({ path: path.join(out, 'together-' + n + '.png') }); }

  // Two halves of one keyboard.
  var p = await open(1280, 720, false);
  await p.click('#together'); await p.click('#party-go'); await p.waitForTimeout(300);
  var a = await peek(p); check(a.views === 2, 'two views for two players');
  await p.keyboard.down('KeyW'); await p.waitForTimeout(900); await p.keyboard.up('KeyW');
  var c = await peek(p); check(moved(a, c, 0) > 40 && moved(a, c, 1) < 5, 'W drives only the first truck');
  await p.keyboard.down('ArrowUp'); await p.waitForTimeout(900); await p.keyboard.up('ArrowUp');
  var d = await peek(p); check(moved(c, d, 1) > 40, 'the arrows drive the second');
  await p.keyboard.press('Space'); await p.keyboard.press('Period'); await p.waitForTimeout(200);
  var e = await peek(p); check(e.players[0].honks === 1 && e.players[1].honks === 0, 'Space honks for the first');
  check(e.players[0].lights && !e.players[1].lights, '. switches the second’s lights');
  await p.keyboard.press('Escape'); await p.waitForTimeout(200); check((await peek(p)).state === 'paused', 'Escape pauses');
  await p.keyboard.press('Escape'); await p.waitForTimeout(200); check((await peek(p)).state === 'paused', 'and doesn’t leave');
  await p.keyboard.press('KeyP'); await p.waitForTimeout(200); check((await peek(p)).state === 'playing', 'P carries on');

  // Four players, two of them on controllers.
  p = await open(1280, 720, false, 2);
  await p.click('#together'); await p.locator('#count button').nth(2).click(); await p.click('#party-go'); await p.waitForTimeout(400);
  a = await peek(p); check(a.views === 4, 'four views');
  await p.evaluate(function () { window.PADS[0].axes = [1, 0, 0, 0]; }); await p.waitForTimeout(900); await p.evaluate(function () { window.PADS[0].axes = [0, 0, 0, 0]; });
  c = await peek(p); check(moved(a, c, 2) > 30 && moved(a, c, 0) < 5 && moved(a, c, 3) < 5, 'the first controller drives the third truck');
  await hit(p, 1, 0); await hit(p, 1, 2);
  c = await peek(p); check(c.players[3].honks === 1 && !c.players[3].lights, 'A honks and X switches lights for the fourth');
  await hit(p, 0, 9); check((await peek(p)).state === 'paused', 'Start pauses');
  await hit(p, 1, 9); check((await peek(p)).state === 'playing', 'and carries on');
  await hit(p, 0, 9); await hit(p, 0, 0); await p.waitForTimeout(200);
  c = await peek(p); check(c.state === 'playing' && c.players[2].honks === 0, 'A on “Keep driving” doesn’t honk too');
  await snap(p, 'four');

  // A tablet: a finger on each half.
  p = await open(1024, 768, true);
  await p.tap('#together'); check(await p.locator('#count button').count() === 1, 'a tablet offers two'); await p.tap('#party-go'); await p.waitForTimeout(400);
  a = await peek(p);
  var cdp = await p.context().newCDPSession(p);
  function touches(type, list) { return cdp.send('Input.dispatchTouchEvent', { type: type, touchPoints: list.map(function (t, i) { return { x: t[0], y: t[1], id: i }; }) }); }
  await touches('touchStart', [[200, 400], [750, 400]]); await touches('touchMove', [[260, 400], [750, 340]]); await p.waitForTimeout(900);
  await snap(p, 'tablet'); await touches('touchEnd', []);
  c = await peek(p); check(moved(a, c, 0) > 40 && moved(a, c, 1) > 40, 'two fingers drive two trucks');
  await p.locator('.view').nth(1).locator('.honk').tap(); await p.waitForTimeout(150);
  c = await peek(p); check(c.players[1].honks === 1 && c.players[0].honks === 0, 'each half has its own horn button');

  // A phone is offered online play instead.
  p = await open(390, 844, true);
  check(!await p.locator('#together').isVisible() && await p.locator('#online').isVisible(), 'a phone offers online only');

  console.log(bad ? bad + ' FAILED' : 'all passed'); await b.close(); process.exit(bad ? 1 : 0);
})();
