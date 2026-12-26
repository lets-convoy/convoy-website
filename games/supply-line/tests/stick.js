// The on-screen stick, through the real page with real touches: node tests/stick.js [folder for pictures]
var chromium = require('playwright').chromium, path = require('path'), out = process.argv[2], bad = 0;
var SIZES = { upright: [390, 844], sideways: [844, 390], small: [320, 568], short: [568, 320], tablet: [820, 1180], 'wide tablet': [1180, 820] };
(async function () {
  var b = await chromium.launch();
  // Sideways, because the first land has little room to move up and down.
  for (var where in SIZES) {
    var c = await b.newContext({ viewport: { width: SIZES[where][0], height: SIZES[where][1] }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), p = await c.newPage(), cdp = await c.newCDPSession(p);
    p.on('pageerror', function (e) { bad++; console.log('ERROR', e.stack); });
    var look = function (f, a) { return p.evaluate(f, a); };
    var ok = function (v, words) { if (!v) bad++; console.log((v ? 'ok   ' : 'FAIL ') + where + ': ' + words); };
    var snap = async function (name) { if (out) await p.screenshot({ path: path.join(out, where.replace(' ', '-') + '-' + name + '.png') }); };
    var touch = function (type, points) { return cdp.send('Input.dispatchTouchEvent', { type: 'touch' + type, touchPoints: points }); };
    var view = function () { return look(function () { var v = SUPPLY_GAME.view(); return [v.x, v.y, v.k]; }); };
    // What the stick covers, and whether it is on the screen.
    var clash = function () { return look(function () {
      var r = document.getElementById('stick').getBoundingClientRect(), list = [];
      if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight || !r.width) list.push('off the screen');
      document.querySelectorAll('#goal, .facts, .buttons, #tools button, #info').forEach(function (e) { var q = e.getBoundingClientRect(); if (q.width && Math.min(r.right, q.right) - Math.max(r.left, q.left) > 0 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 0) list.push(e.id || e.className); });
      return list.join(', ');
    }); };
    await p.goto('file://' + path.join(__dirname, '..', 'index.html')); await p.waitForTimeout(400);
    ok(await look(function () { return getComputedStyle(document.getElementById('stick')).visibility; }) === 'hidden', 'no stick on the start screen');
    await p.tap('#again'); await p.waitForTimeout(700); await p.waitForFunction(function () { return SUPPLY_GAME.still(); });
    ok(!await clash(), 'the stick covers nothing' + (await clash() ? ', except ' + await clash() : '')); await snap('stick');
    var box = await p.locator('#stick').boundingBox(), sx = box.x + box.width / 2, sy = box.y + box.height / 2, a = await view(), was;
    // Push right: the view goes right, so the map goes left. Then the other way, well past the edge of the ring.
    await touch('Start', [{ x: sx, y: sy, id: 1 }]); await touch('Move', [{ x: sx + 40, y: sy, id: 1 }]); await p.waitForTimeout(350); was = a; a = await view();
    ok(a[0] < was[0] - 25 && Math.abs(a[1] - was[1]) < 3 && a[2] === was[2], 'right moves right (' + Math.round(a[0] - was[0]) + ')');
    await touch('Move', [{ x: sx + 160, y: sy, id: 1 }]); await touch('Move', [{ x: sx + 80, y: sy, id: 1 }]); await p.waitForTimeout(350); was = a; a = await view();
    ok(a[0] > was[0] + 25, 'and turns back at once after sliding too far (' + Math.round(a[0] - was[0]) + ')');
    await touch('End', []); await p.waitForTimeout(80); a = await view(); await p.waitForTimeout(250); was = await view();
    ok(a.join() === was.join(), 'letting go stops it'); ok(await p.getAttribute('#tool-road', 'aria-pressed') === 'true', 'the road tool is still in hand');
    // One finger draws while the thumb moves the map.
    var from = await look(function () { // An open tile with four more to its right, that no button covers.
      var s = SUPPLY_GAME.sim(), best = null;
      for (var c = 0; c < s.size; c++) if ([0, 1, 2, 3, 4].every(function (n) { return s.open(c + n) && c % s.W + n < s.W; })) { var a = SUPPLY_GAME.at(c), z = SUPPLY_GAME.at(c + 1), v = document.getElementById('view'); if (document.elementFromPoint(a[0], a[1]) === v && document.elementFromPoint(z[0], z[1]) === v && (!best || Math.hypot(a[0] - innerWidth * 0.45, a[1] - innerHeight * 0.58) < best.d)) best = { d: Math.hypot(a[0] - innerWidth * 0.45, a[1] - innerHeight * 0.58), a: a, z: z }; }
      return best;
    });
    box = await p.locator('#stick').boundingBox(); sx = box.x + box.width / 2; sy = box.y + box.height / 2;
    var f = { x: from.a[0], y: from.a[1], id: 2 }; await touch('Start', [f]); f = { x: from.z[0], y: from.z[1], id: 2 }; await touch('Move', [f]);
    await touch('Start', [f, { x: sx, y: sy, id: 3 }]); a = await view(); await touch('Move', [f, { x: sx + 40, y: sy, id: 3 }]); await p.waitForTimeout(500); await snap('drawing'); was = a; a = await view();
    ok(a[0] < was[0] - 25 && a[2] === was[2], 'it moves the map while a finger draws, and does not zoom');
    await touch('End', [f]); await touch('End', []); await p.waitForTimeout(150);
    ok(await look(function () { var s = SUPPLY_GAME.sim(), n = 0; for (var c = 0; c < s.size; c++) if (s.isRoad(c)) n++; return n; }) >= 3, 'and the road grew with it');
    // A pause lets go.
    await touch('Start', [{ x: sx, y: sy, id: 4 }]); await touch('Move', [{ x: sx + 40, y: sy, id: 4 }]); await look(function () { document.getElementById('pause').click(); }); await p.waitForTimeout(100);
    ok(!await look(function () { return document.getElementById('stick').classList.contains('held'); }), 'a pause lets go of it'); await touch('End', []); await p.tap('#again'); await p.waitForTimeout(100);
    a = await view(); await p.waitForTimeout(200); was = await view(); ok(a.join() === was.join(), 'and nothing drifts afterwards');
    // The tallest box: a building with several places to send trucks.
    await look(function () { var s = SUPPLY_GAME.sim(), r = s.region.tiles[0], o = function (x, y) { return (y + r.at[1] * s.region.tileH) * s.W + x + r.at[0] * s.region.tileW; }; s.stage = 4; s.events.push({ type: 'stage' }); [['logging', 1, 10], ['sawmill', 3, 7], ['smelter', 7, 7], ['smelter', 5, 10]].forEach(function (b) { s.build(b[0], o(b[1], b[2])); }); window.camp = o(1, 10); });
    await p.waitForTimeout(400); await p.tap('#tool-look');
    for (var i = 0; i < 3 && !await p.locator('#rows .row').count(); i++) { // Moves the camp into the open with the stick itself.
      for (var n = 0; n < 40; n++) {
        var q = await look(function () { var a = SUPPLY_GAME.at(window.camp), v = document.elementFromPoint(a[0], a[1]); return [a[0], a[1], v && v.id === 'view', innerWidth, innerHeight]; });
        if (q[2] && q[1] < q[4] * 0.75) break;
        box = await p.locator('#stick').boundingBox(); sx = box.x + box.width / 2; sy = box.y + box.height / 2;
        var dx = q[0] - q[3] * 0.6, dy = q[1] - q[4] * 0.45, l = Math.hypot(dx, dy) || 1;
        await touch('Start', [{ x: sx, y: sy, id: 5 }]); await touch('Move', [{ x: sx + dx / l * 40, y: sy + dy / l * 40, id: 5 }]); await p.waitForTimeout(120); await touch('End', []);
      }
      await p.touchscreen.tap(q[0], q[1]); await p.waitForTimeout(500);
    }
    ok(await p.locator('#rows .row').count() >= 3, 'the stick can reach the camp'); ok(!await clash(), 'nothing is covered by a full box' + (await clash() ? ', except ' + await clash() : '')); await snap('box');
    await c.close();
  }
  // A mouse has its right button for this. An iPad with a trackpad says it has a mouse, until a finger comes.
  var d = await b.newContext({ viewport: { width: 1180, height: 820 } }), m = await d.newPage(); await m.goto('file://' + path.join(__dirname, '..', 'index.html')); await m.waitForTimeout(300); await m.click('#again'); await m.waitForTimeout(300);
  where = 'mouse'; ok(!await m.isVisible('#stick'), 'no stick');
  await m.evaluate(function () { document.getElementById('view').dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', pointerId: 9, clientX: 600, clientY: 300, bubbles: true })); }); await m.waitForTimeout(100); ok(await m.isVisible('#stick'), 'until a finger touches the screen');
  await b.close(); console.log(bad ? 'FAIL ' + bad : 'all fine'); process.exitCode = bad ? 1 : 0;
})().catch(function (e) { console.log('FAIL', e); process.exit(1); });
