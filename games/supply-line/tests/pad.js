// Plays with a pretend controller, and nothing else: node tests/pad.js [where] [xbox|sony|nintendo] [folder for pictures]
var chromium = require('playwright').chromium, path = require('path'), where = process.argv[2] || 'desktop', kind = process.argv[3] || 'xbox', out = process.argv[4], bad = 0, shots = 0;
var SIZE = { desktop: [1280, 720], tablet: [820, 1180], upright: [390, 844], sideways: [844, 390], small: [320, 568], short: [568, 320] }[where], phone = where !== 'desktop';
var ID = { xbox: 'Xbox Wireless Controller (Vendor: 045e)', sony: 'DualSense Wireless Controller (Vendor: 054c)', nintendo: 'Pro Controller (Vendor: 057e)' }[kind], NAMES = { xbox: ['A', 'B', 'LB'], sony: ['✕', '○', 'L1'], nintendo: ['B', 'A', 'L'] }[kind];
(async function () {
  var b = await chromium.launch(), c = await b.newContext({ viewport: { width: SIZE[0], height: SIZE[1] }, hasTouch: phone, isMobile: phone }), p = await c.newPage();
  p.on('pageerror', function (e) { bad++; console.log('ERROR', e.stack); });
  function look(f, a) { return p.evaluate(f, a); }
  function ok(v, words) { if (!v) bad++; if (!v || !out) console.log((v ? 'ok   ' : 'FAIL ') + words); }
  async function wait(ms) { await p.waitForTimeout(ms); }
  async function button(i, on) { await look(function (a) { PAD.buttons[a[0]] = { pressed: a[1], value: a[1] ? 1 : 0 }; }, [i, on]); await wait(50); }
  async function hit(i, n) { for (n = n || 1; n; n--) { await button(i, true); await button(i, false); } }
  async function stick(x, y, x2, y2) { await look(function (a) { PAD.axes = a; }, [x, y, x2 || 0, y2 || 0]); }
  async function snap(name) {
    var wrong = await look(function () {
      var list = [], W = innerWidth, H = innerHeight;
      document.querySelectorAll('.hud > *, #tools, #tools button, #info, #panel, #panel button, #banner, .row > *, #keys').forEach(function (e) {
        var r = e.getBoundingClientRect(), id = e.id || e.className || e.textContent; if (!r.width || getComputedStyle(e).visibility === 'hidden') return;
        if (r.left < -1 || r.right > W + 1 || !e.closest('#panel, #info') && (r.top < -1 || r.bottom > H + 1)) list.push(id + ' is off the screen');
        if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') list.push(id + ' is clipped');
      }); return list;
    });
    ok(!wrong.length, name + ' fits ' + wrong.join(', '));
    if (out) await p.screenshot({ path: path.join(out, 'pad-' + where + '-' + (++shots) + '-' + name + '.png') });
  }
  // Steers the pointer to a tile with the stick, as a person would: looking where it is.
  async function to(x, y) {
    for (var n = 0; n < 300; n++) {
      var d = await look(function (a) { var s = SUPPLY_GAME.sim(), c = C(a[0], a[1]), p = SUPPLY_GAME.at(c), q = SUPPLY_GAME.aim(), k = 64 * SUPPLY_GAME.view().k; return [q ? p[0] - q[0] : 1, q ? p[1] - q[1] : 0, SUPPLY_GAME.hover() === c, k]; }, [x, y]);
      var l = Math.hypot(d[0], d[1]); if (d[2] && l < d[3] * 0.25) break;
      var f = Math.max(0.36, Math.min(1, l / d[3] / 1.5)); await stick(d[0] / l * f, d[1] / l * f); await wait(16);
    }
    await stick(0.1, -0.12); await wait(60); // A worn stick rests a little off the middle.
    if (n === 300) ok(false, 'the pointer never got to ' + x + ',' + y);
  }
  var state = function () { return look(function () { return SUPPLY_GAME.state(); }); }, tool = function () { return look(function () { return SUPPLY_GAME.tool(); }); }, tip = function () { return p.textContent('#tip'); }, focus = function () { return look(function () { var e = document.activeElement; return e.id || e.getAttribute('aria-label') || e.textContent; }); };
  async function trucks(n) { for (; n; n--) await hit(0); }
  await p.addInitScript(function (id) {
    window.C = function (x, y) { var s = SUPPLY_GAME.sim(), r = s.region, a = r.tiles[0].at; return (y + a[1] * r.tileH) * s.W + x + a[0] * r.tileW; };
    window.PAD = { id: id, index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: [] }; for (var i = 0; i < 17; i++) PAD.buttons.push({ pressed: i === 0, value: i === 0 ? 1 : 0 });
    navigator.getGamepads = function () { return [window.PAD, null, null, null]; };
  }, ID);
  await p.goto('file://' + path.join(__dirname, '..', 'index.html')); await wait(700);
  ok(await state() === 'menu', 'a button still held from the front page does not start the game'); await button(0, false);
  ok(!await p.locator('#game.pad').count(), 'a controller lying on the desk changes nothing');
  await stick(0, -1); await wait(120); await stick(0, 0); await wait(80); ok(/Ochre|Frost|Bay/.test(await focus()), 'the stick reaches the maps: ' + await focus()); await snap('menu');
  // Whatever way the buttons are laid out.
  async function go(name, ways) { for (var n = 0; n < 12 && !name.test(await focus()); n++) await hit(ways[n % ways.length]); ok(name.test(await focus()), 'moves to ' + name + ': ' + await focus()); }
  await go(/Frostpine/, [12, 14, 15]); await hit(0); await wait(300); ok(/Frostpine/.test(await focus()) && await look(function () { return SUPPLY_GAME.sim().region.id; }) === 'frost', 'picks another map');
  await go(/Ochre/, [14, 12]); await hit(0); await wait(300); await go(/^again$/, [13, 14, 15]);
  await hit(0); await wait(400); ok(await state() === 'playing', 'the bottom button starts');
  ok((await tip()).indexOf('Press ' + NAMES[0] + ' on the forest') === 0, 'lessons name the button: ' + await tip()); await snap('start');
  await to(1, 10); await hit(0); await wait(300); ok(/Timber/.test(await focus()), 'pressing a forest goes to the building'); await snap('build'); await hit(0);
  ok(await look(function () { return !!SUPPLY_GAME.sim().buildings[C(1, 10)]; }), 'a camp'); ok(await focus() === 'view', 'then back to the map');
  await to(3, 7); await hit(0); await wait(200); await hit(0); ok(await look(function () { return !!SUPPLY_GAME.sim().buildings[C(3, 7)]; }), 'a sawmill'); ok(/hold/i.test(await tip()), 'and how to draw: ' + await tip());
  // Hold to draw, with a cancel first.
  await hit(1); await to(1, 10); await button(0, true); await to(2, 10); await to(2, 8); await snap('drawing'); await hit(1); await button(0, false); ok(await look(function () { return !SUPPLY_GAME.sim().ways(C(2, 9)); }), 'the right button cancels a road');
  await to(1, 10); await button(0, true); await to(2, 10); await to(2, 7); await to(3, 7); await button(0, false); ok(await look(function () { return SUPPLY_GAME.sim().options(C(1, 10))[0].road; }), 'holding draws a road');
  await hit(2); ok(await look(function () { return !SUPPLY_GAME.sim().options(C(1, 10))[0].road; }), 'the left button undoes');
  // The same with the arrows, a tile at a time: down the map is right, up is left.
  await to(1, 10); await button(0, true); await hit(13); await hit(12); await hit(13); for (var i = 0; i < 3; i++) await hit(15); await hit(13); await button(0, false); ok(await look(function () { return SUPPLY_GAME.sim().options(C(1, 10))[0].road; }), 'and so do the arrows');
  await to(1, 10); await hit(0); await wait(200); ok(/More trucks/.test(await focus()), 'the camp opens on +'); await trucks(2); ok(await look(function () { return SUPPLY_GAME.sim().trucks.length; }) === 2, 'trucks sent');
  await hit(14); await hit(0); ok(await look(function () { return SUPPLY_GAME.sim().trucks.filter(function (t) { return !t.leaving; }).length <= 2 && SUPPLY_GAME.sim().options(C(1, 10))[0].trucks; }) === 1, 'and called back'); await hit(15); await hit(0); await snap('trucks');
  await hit(1); ok(await focus() === 'view', 'the right button closes the box');
  await to(3, 7); await button(0, true); await to(4, 7); await to(4, 4); await to(5, 4); await to(5, 3); await button(0, false); ok(await look(function () { return SUPPLY_GAME.sim().options(C(3, 7)).some(function (o) { return o.road; }); }), 'a road to the bridge');
  await to(3, 7); await hit(0); await wait(200); await trucks(3); await hit(1);
  await hit(5); ok(await tool() !== 'road', 'the shoulders change tool: ' + await tool()); await hit(4); ok(await tool() === 'road', 'and back'); await hit(8); ok(await p.textContent('#fast') === '2×', 'View changes the speed');
  var v = await look(function () { return [SUPPLY_GAME.view().k, SUPPLY_GAME.view().x]; }); await button(7, true); await wait(500); await button(7, false); await stick(0, 0, 1, 0); await wait(200); await stick(0, 0); var w = await look(function () { return [SUPPLY_GAME.view().k, SUPPLY_GAME.view().x]; }); ok(w[0] > v[0] && w[1] !== v[1], 'zoom and moving the map'); await button(6, true); await wait(900); await button(6, false);
  // Pausing with the stick pushed doesn't move the choice.
  await stick(1, 0); await wait(100); await button(9, true); await wait(300); ok(await state() === 'paused' && await focus() === 'again', 'Menu pauses, and a stick still pushed does nothing'); await stick(0, 0); await button(9, false); await wait(100); await snap('paused');
  await hit(15); ok(await focus() !== 'again', 'the arrows choose: ' + await focus());
  if (await focus() === 'restart') { await hit(0, 2); ok(await state() === 'paused', 'a double press does not clear the map'); }
  await hit(1); ok(await state() === 'playing', 'the right button goes back to the game');
  await p.keyboard.press('Shift'); ok(!await p.locator('#game.pad').count() && !/Press/.test(await tip()), 'touching the keyboard brings its words back'); await hit(3); ok(await p.locator('#game.pad').count() === 1, 'and the controller its own');
  await hit(1); await button(0, true); await look(function () { var g = PAD; window.PAD = null; var e = new Event('gamepaddisconnected'); e.gamepad = g; window.dispatchEvent(e); window.PAD = g; g.buttons[0] = { pressed: false, value: 0 }; }); ok(await state() === 'paused', 'pulling the controller out pauses'); await wait(100); await hit(1);
  // A project done, and then the grand one, while the player is mashing.
  await look(function () { var s = SUPPLY_GAME.sim(), n = s.tile(); while (s.tile() === n) { var b = s.buildings[s.site], g = s.stageNow().needs; Object.keys(g).forEach(function (n) { b.stock[n] = g[n]; }); s.step(); } });
  for (i = 0; i < 90; i++) { await hit(0); if (await p.isVisible('#news') && !shown) var shown = Date.now(); if (shown && Date.now() - shown > 1500) break; }
  ok(shown && await p.isVisible('#news'), 'mashing does not skip what was just built'); await wait(700); await hit(0); await wait(200); ok(await state() === 'playing', 'and then one press goes on');
  await look(function () { var s = SUPPLY_GAME.sim(); while (!s.grand) { var b = s.buildings[s.site], g = s.stageNow().needs; Object.keys(g).forEach(function (n) { b.stock[n] = g[n]; }); s.step(); } });
  for (i = 0; i < 90; i++) { await hit(0); if (await state() === 'over' && !over) var over = Date.now(); if (over && Date.now() - over > 1500) break; }
  ok(await state() === 'over', 'mashing does not skip the end screen'); await wait(700); await snap('end'); await hit(1); ok(await state() === 'over', 'nor does the right button');
  await hit(0); await wait(400); ok(await state() === 'playing', 'then one press goes on'); await snap('newland');
  ok(await look(function () { return SUPPLY_GAME.hover() < 0 || SUPPLY_GAME.hover() < SUPPLY_GAME.sim().size; }), 'the pointer is on the map');
  var tools = []; for (i = 0; i < 5; i++) { await hit(5); tools.push(await tool()); } ok(new Set(tools).size === 5, 'all five tools: ' + tools.join(' '));
  await b.close(); console.log((bad ? 'FAIL ' + bad : 'all fine') + ' ' + where + ' ' + kind); process.exitCode = bad ? 1 : 0;
})().catch(function (e) { console.log('FAIL', e); process.exit(1); });
