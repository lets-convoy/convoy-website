// Plays the real page. node tests/play.js <desktop|upright|sideways|pad|sizes|speed> [folder for pictures]
// The first four go from a fresh start to the first upgrade by keyboard, mouse, touch or a pretend controller, then through the other screens.
var path = require('path'), chromium = require('playwright').chromium, M = require('../map.js'), mode = process.argv[2] || 'desktop', out = process.argv[3], bad = 0;
var url = 'file://' + path.join(__dirname, '../index.html'), SIZE = { desktop: [1200, 750], upright: [390, 844], sideways: [844, 390], pad: [1280, 800] };
function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); }
(async function () {
  var b = await chromium.launch();
  async function open(w, h, phone) { var c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: phone, isMobile: phone }), p = await c.newPage(); p.on('pageerror', function (e) { bad++; console.log('ERROR', e.stack); }); await p.goto(url); await p.waitForTimeout(300); return p; }
  // A pretend controller: what the browser would report, set by the test.
  async function plug(p, id) { await p.evaluate(function (id) { var g = window.PAD = { id: id, index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: [] }; for (var i = 0; i < 17; i++) g.buttons.push({ pressed: false, value: 0 }); navigator.getGamepads = function () { return [window.PAD, null, null, null]; }; }, id); await p.waitForTimeout(80); }
  async function hit(p, i) { for (var on of [true, false]) { await p.evaluate(function (a) { PAD.buttons[a[0]].pressed = a[1]; }, [i, on]); await p.waitForTimeout(80); } }
  function snap(p, n) { return out ? p.screenshot({ path: path.join(out, mode + '-' + n + '.png') }) : null; }
  function peek(p, f, a) { return p.evaluate(f, a); }
  // Anything off the screen, too small to press, cut short or lying on top of something else.
  function wrong(p) {
    return peek(p, function () {
      var bad = [], W = innerWidth, H = innerHeight, seen = [];
      document.querySelectorAll('button, a, .bar, #cash, #tip, #card, #card *, #shot, #panel, #panel *, input').forEach(function (e) {
        var r = e.getBoundingClientRect(), s = getComputedStyle(e), n = e.id || e.className || e.tagName + ' ' + e.textContent.slice(0, 20);
        if (!r.width || s.visibility === 'hidden' || e.closest('.sr') || e.closest('svg')) return;
        var scroll = e.closest('#panel, #card') && e.closest('#panel, #card').scrollHeight > e.closest('#panel, #card').clientHeight + 1;
        if (r.left < -0.5 || r.right > W + 0.5 || (!scroll && (r.top < -0.5 || r.bottom > H + 0.5))) bad.push(n + ' is off the screen');
        if (/BUTTON|INPUT/.test(e.tagName) && (r.height < 44 || r.width < 44)) bad.push(n + ' is small, ' + Math.round(r.width) + '×' + Math.round(r.height));
        if (e.scrollWidth > e.clientWidth + 1 && s.display !== 'inline' && !/CANVAS|INPUT/.test(e.tagName) && e.id !== 'done') bad.push(n + ' is cut short');
      });
      ['cash', 'tip', 'card'].map(function (i) { return document.getElementById(i); }).concat([document.querySelector('.bars'), document.querySelector('.buttons')]).forEach(function (e) { var r = e.getBoundingClientRect(); if (!r.width || getComputedStyle(e).visibility === 'hidden') return; seen.forEach(function (o) { if (r.left < o.r.right - 1 && r.right > o.r.left + 1 && r.top < o.r.bottom - 1 && r.bottom > o.r.top + 1) bad.push((e.id || e.className) + ' covers ' + o.n); }); seen.push({ r: r, n: e.id || e.className }); });
      return bad;
    });
  }
  async function neat(p, words) { var l = await wrong(p); check(!l.length, words + (l.length ? ': ' + l.slice(0, 5).join('; ') : '')); }
  function rich(p, big) { return peek(p, function (big) { var w = CREW_GAME.world(), S = CREW_SIM; Object.keys(w.up).forEach(function (k) { w.up[k] = big ? S.UP[k].cost.length : Math.min(1, S.UP[k].cost.length); }); w.left = w.left.map(function (n, i) { return big && i !== 40 ? 0 : n; }); w.changed(); w.earn(big ? 987654321 : 5000); var t = w.truck(1); t.gas = w.stats.tank; t.cargo = []; for (var i = 0; i < w.stats.bed; i++) { t.cargo.push(i % 6); w.count.made[i % 6]++; } [0, 1, 2, 3, 4, 5].forEach(function (k) { w.raw[k] += 150; w.ready[k] += 150; w.count.made[k] += 300; }); }, big); }
  function park(p, spot) { return peek(p, function (s) { var t = CREW_GAME.world().truck(1), q = CREW_MAP.spots[s] || CREW_MAP.landings[s] || CREW_MAP.photos[s.slice(5)]; t.x = q[0] === undefined ? q.x : q[0]; t.y = q[1] === undefined ? q.y : q[1]; }, spot); }

  if (mode === 'sizes') {
    // Every kind of screen at every size, with the smallest and the largest numbers.
    await Promise.all([[320, 568, 1], [360, 640, 1], [390, 844, 1], [430, 932, 1], [568, 320, 1], [667, 375, 1], [844, 390, 1], [768, 1024, 1], [1024, 768, 0], [1366, 768, 0], [1920, 1080, 0]].map(async function (s) {
      var p = await open(s[0], s[1], !!s[2]), n = s[0] + '×' + s[1] + ' '; await neat(p, n + 'menu'); await p.click('#together'); await neat(p, n + 'play together'); if (out) await snap(p, s[0] + '-together'); await p.click('#back'); await p.click('#go'); await p.waitForTimeout(150); await neat(p, n + 'start');
      for (var big = 0; big < 2; big++) {
        await rich(p, big);
        for (var spot of ['yard', 'pump', 'splitter', 'crusher', 'stand', 'garage', 'bunk', '0', 'photo' + big * 6]) { await park(p, spot); await p.waitForTimeout(110); await neat(p, n + spot + (big ? ' at the end' : '')); if (out && (spot === 'garage' || spot === '0')) await snap(p, s[0] + '-' + spot + big); }
        await peek(p, function () { var t = CREW_GAME.world().truck(1); t.gas = 0; t.out = 1; }); await p.waitForTimeout(110); await neat(p, n + 'out of gas');
        await p.click('#chart'); await neat(p, n + 'map'); if (out) await snap(p, s[0] + '-map' + big); await p.click('#go'); await p.click('#pause'); await neat(p, n + 'paused'); if (out && big) await snap(p, s[0] + '-paused'); await p.click('#go');
      }
      await peek(p, function () { var w = CREW_GAME.world(), b = CREW_MAP.blocks[40], t = w.truck(1); w.left[40] = 1; t.x = b.x - b.dx * 2; t.y = b.y - b.dy * 2; t.gas = 99; t.tow = null; t.out = 0; });
      await p.waitForFunction(function () { return CREW_GAME.state() === 'over'; }, null, { timeout: 9000 }).catch(function () {}); await p.waitForTimeout(100); check(await peek(p, function () { return CREW_GAME.state(); }) === 'over', n + 'ends when the last trail opens'); await neat(p, n + 'end screen'); if (out) await snap(p, s[0] + '-end'); await p.context().close();
    }));
  } else if (mode === 'speed') {
    // Late in the game: everything bought, helpers out, stacks everywhere, and the processor slowed down like a phone's.
    for (var s of [[390, 844, 3, 4], [1920, 1080, 1, 1]]) {
      var c = await b.newContext({ viewport: { width: s[0], height: s[1] }, deviceScaleFactor: s[2] }), p = await c.newPage(); await p.goto(url); await p.click('#go'); await rich(p, true); var cdp = await c.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: s[3] });
      for (var at of ['stand', '1', '3']) { await park(p, at); await p.waitForTimeout(700); var ms = await peek(p, function () { return new Promise(function (done) { var n = 0, all = [], was = performance.now(); function f() { var t = performance.now(); all.push(t - was); was = t; if (++n < 60) requestAnimationFrame(f); else { all.sort(function (a, b) { return a - b; }); done([all[30], all[56]]); } } requestAnimationFrame(f); }); }); console.log(s[0] + '×' + s[1] + ' at ' + s[3] + '× slower, near ' + at + ': ' + ms[0].toFixed(1) + ' ms a frame, slowest ' + ms[1].toFixed(1)); }
      await c.close();
    }
  } else {
    var phone = mode !== 'desktop', p = await open(SIZE[mode][0], SIZE[mode][1], phone), held = [], down = false; await snap(p, '1-menu');
    if (mode === 'pad') {
      // The front page opens games with A, which is still held while this page loads.
      var c2 = await b.newContext({ viewport: { width: 1280, height: 800 } }); await c2.addInitScript(function () { var g = window.PAD = { id: 'Xbox', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: [] }; for (var i = 0; i < 17; i++) g.buttons.push({ pressed: i === 0, value: 0 }); navigator.getGamepads = function () { return [g, null, null, null]; }; });
      var q = await c2.newPage(); await q.goto(url); await q.waitForTimeout(1000); check(await peek(q, function () { return CREW_GAME.state(); }) === 'menu', 'a button held since the last page doesn’t start the game');
      await peek(q, function () { PAD.buttons[0].pressed = false; }); await q.waitForTimeout(80); await hit(q, 0); check(await peek(q, function () { return CREW_GAME.state(); }) === 'playing', 'pressing it again does');
      await c2.close();
    }
    if (mode === 'pad') { await plug(p, 'Xbox Wireless Controller (Vendor: 045e)'); await hit(p, 0); } else if (phone) await p.tap('#go'); else await p.keyboard.press('Space');
    check(await peek(p, function () { return CREW_GAME.state(); }) === 'playing', 'the game starts');
    // Steers with the arrow keys or a thumb, the way a person would: toward the next bend.
    async function steer(dx, dy) {
      if (mode === 'pad') { var r = Math.hypot(dx, dy * 0.62) || 1; await peek(p, function (a) { PAD.axes = [a[0], a[1], 0, 0]; }, [dx / r, dy * 0.62 / r]); return; }
      if (phone) { var x = SIZE[mode][0] * 0.6, y = SIZE[mode][1] * 0.7, l = Math.hypot(dx, dy * 0.62) || 1; if (!down) { await p.mouse.move(x, y); await p.mouse.down(); down = true; } await p.mouse.move(x + dx / l * 45, y + dy * 0.62 / l * 45); return; }
      var a = Math.atan2(dy * 0.62, dx), want = []; if (Math.cos(a) > 0.38) want.push('KeyD'); if (Math.cos(a) < -0.38) want.push('KeyA'); if (Math.sin(a) > 0.38) want.push('KeyS'); if (Math.sin(a) < -0.38) want.push('KeyW');
      for (var k of held) if (want.indexOf(k) < 0) await p.keyboard.up(k); for (k of want) if (held.indexOf(k) < 0) await p.keyboard.down(k); held = want;
    }
    async function rest() { if (mode === 'pad') await peek(p, function () { PAD.axes = [0.12, -0.1, 0, 0]; }); if (down) { await p.mouse.up(); down = false; } for (var k of held) await p.keyboard.up(k); held = []; }
    async function drive(what, x, y, close, until, ms) {
      for (var end = Date.now() + (ms || 25000); Date.now() < end;) {
        var g = await peek(p, function (o) { var w = CREW_GAME.world(), t = w.truck(1), inside = CREW_MAP.inCamp(t.x, t.y), there = CREW_MAP.inCamp(o[0], o[1]), n = CREW_MAP.nearest(t.x, t.y), a = { x: o[0], y: o[1] }; if (inside && !there) a = { x: 0, y: -10 }; if (!inside || !there && t.y < -8.6) { var goal = there ? w.home : (function (m) { return w.field(m.e, m.s); })(CREW_MAP.nearest(o[0], o[1])), legs = n && goal.path(n.e, n.s); if (legs && CREW_SIM.length(legs) > 1.6) a = CREW_SIM.onPath(legs, 2); } return [a.x - t.x, a.y - t.y, Math.hypot(o[0] - t.x, o[1] - t.y)]; }, [x, y]);
        if (until ? await peek(p, until) : g[2] < close) { await rest(); check(true, what); return true; }
        if (g[2] < 0.4) await rest(); else await steer(g[0], g[1]); await p.waitForTimeout(40);
      }
      await rest(); check(false, what); await snap(p, 'failed'); process.exit(1);
    }
    var first = M.along(0, 6.6);
    await drive('drives out to the fallen tree', first.x, first.y, 1); await p.waitForTimeout(900); await snap(p, '2-tree');
    await drive('breaks it up and has the logs', first.x, first.y, 0, 'CREW_GAME.world().cleared === 1 && CREW_GAME.world().truck(1).cargo.length === 4'); await snap(p, '3-open');
    await drive('hauls them back and unloads', M.spots.yard[0], M.spots.yard[1], 0, 'CREW_GAME.world().count.trips === 1'); await snap(p, '4-yard');
    await drive('fills up', M.spots.pump[0], M.spots.pump[1], 0, 'CREW_GAME.world().truck(1).gas > 69'); await snap(p, '5-pump');
    var b2 = M.blocks[1], near = M.along(b2.e, b2.s - 2.4); await drive('clears the next one', near.x, near.y, 0, 'CREW_GAME.world().cleared === 2 || CREW_GAME.world().truck(1).cargo.length === 6', 40000);
    await drive('unloads again', M.spots.yard[0], M.spots.yard[1], 0, 'CREW_GAME.world().count.trips === 2'); await drive('sells enough for an upgrade', M.spots.garage[0], M.spots.garage[1], 0, 'CREW_GAME.world().money >= 3000', 40000); await p.waitForTimeout(300); await snap(p, '6-garage');
    if (mode === 'pad') await hit(p, 0); else if (phone) await p.locator('#card button').first().tap(); else await p.keyboard.press('Digit1'); await p.waitForTimeout(300);
    check(await peek(p, function () { var w = CREW_GAME.world(); return w.up.bed === 1 && w.stats.bed === 10 && w.money < 3000; }), 'buys a bigger bed'); await snap(p, '7-bought'); console.log('     after ' + Math.round(await peek(p, function () { return CREW_GAME.world().time; })) + ' s of play');

    if (mode === 'pad') {
      var state = function () { return peek(p, function () { return CREW_GAME.state(); }); }, on = function () { return peek(p, function () { return document.activeElement.id; }); };
      var lean = async function (x, y) { await peek(p, function (a) { PAD.axes = [a[0], a[1], 0, 0]; }, [x, y]); await p.waitForTimeout(120); };
      var x = await peek(p, function () { return CREW_GAME.world().truck(1).x; }); await p.waitForTimeout(500); check(Math.abs(x - await peek(p, function () { return CREW_GAME.world().truck(1).x; })) < 0.02, 'a worn stick doesn’t creep');
      check(await peek(p, function () { return document.querySelectorAll('#card button')[1].dataset.pad; }) === 'B', 'choices show their button');
      await lean(0, 1); await hit(p, 9); check(await state() === 'paused' && await on() === 'go', 'Menu pauses, and a held stick doesn’t move the choice'); await p.waitForTimeout(700); check(await on() === 'go', 'even if it’s held for a while'); await lean(0, 0); await snap(p, '8-paused');
      await lean(0, 1); check(await on() !== 'go', 'the stick moves the choice'); await lean(0, 0); await snap(p, '9-moved');
      var seen = {}; for (var d of [[0, -1], [0, -1], [0, -1], [0, -1], [0, 1], [1, 0], [0, 1], [-1, 0], [0, 1], [1, 0], [0, 1], [-1, 0], [0, 1]]) { await lean(d[0], d[1]); seen[await on()] = 1; await lean(0, 0); }
      check(['mute', 'go', 'together', 'fresh', 'leave'].every(function (i) { return seen[i]; }), 'every button on the pause screen can be reached: ' + Object.keys(seen).join(' '));
      await hit(p, 1); check(await state() === 'playing', 'B goes back to driving'); await hit(p, 8); check(await p.locator('#map').isVisible(), 'View opens the map'); await hit(p, 8); check(await state() === 'playing', 'and closes it');
      await hit(p, 9); await peek(p, function () { document.getElementById('together').focus(); }); await hit(p, 0); check(await p.locator('#host').isVisible(), 'A opens Play together'); await hit(p, 1); check(await p.locator('#go').isVisible() && await state() === 'paused', 'B goes back a screen'); await hit(p, 9); check(await state() === 'playing', 'Menu carries on');
      await p.keyboard.press('KeyM'); check(!await p.locator('#game.pad').count(), 'touching the keyboard brings its words back'); await hit(p, 5); check(await p.locator('#game.pad').count(), 'and the controller its own');
      await peek(p, function () { var g = PAD; window.PAD = null; var e = new Event('gamepaddisconnected'); e.gamepad = g; window.dispatchEvent(e); }); check(await state() === 'paused', 'pulling the controller out pauses');
      await peek(p, function () { var w = CREW_GAME.world(), t = w.truck(1), b = CREW_MAP.blocks[40]; w.left = w.left.map(function (n, i) { return i === 40 ? 1 : 0; }); w.changed(); t.x = b.x - b.dx * 2; t.y = b.y - b.dy * 2; t.gas = 60; }); await plug(p, 'DualSense'); await hit(p, 9);
      await p.waitForFunction(function () { return CREW_GAME.state() === 'over'; }, null, { timeout: 9000 }); await hit(p, 0); await hit(p, 1); await hit(p, 9); check(await state() === 'over', 'mashing buttons doesn’t skip the end screen'); await p.waitForTimeout(700); await hit(p, 0); check(await state() === 'playing', 'then ✕ carries on');
      // The button names have to fit too.
      await Promise.all([[320, 568, 1], [390, 844, 1], [568, 320, 1], [844, 390, 1], [768, 1024, 1], [1280, 800, 0], [1920, 1080, 0]].map(async function (s) {
        var p = await open(s[0], s[1], !!s[2]), n = s[0] + '×' + s[1] + ' '; await plug(p, s[2] ? 'Pro Controller (Vendor: 057e)' : 'DualSense Wireless Controller (Vendor: 054c)'); await hit(p, 5); await neat(p, n + 'menu'); await hit(p, 9);
        for (var big of [false, true]) { await rich(p, big); for (var spot of ['garage', 'pump', 'bunk', '0']) { await park(p, spot); await p.waitForTimeout(200); await neat(p, n + spot + (big ? ' at the end' : '')); if (spot === 'garage' && !big) await snap(p, s[0] + '-garage'); } }
        await hit(p, 9); await neat(p, n + 'paused'); await snap(p, s[0] + '-paused');
      }));
      console.log(bad ? bad + ' problems' : 'all ok'); await b.close(); process.exit(bad ? 1 : 0);
    }

    // Escape, pausing, saving and coming back.
    await p.keyboard.press('Escape'); check(await peek(p, function () { return CREW_GAME.state(); }) === 'paused', 'Escape pauses'); await snap(p, '8-paused'); await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); check(await p.locator('#panel').isVisible() && /trail-crew/.test(p.url()), 'and pressing it again does nothing');
    var was = await peek(p, function () { return JSON.stringify(CREW_GAME.world().save()); }); await p.reload(); await p.waitForTimeout(200); check(was === await peek(p, function () { return JSON.stringify(CREW_GAME.world().save()); }), 'reloading brings back exactly the same game'); await p.click('#go');
    check(await peek(p, function () { return Object.keys(localStorage).every(function (k) { return k.indexOf('trail-crew-') === 0; }); }), 'saved keys start with trail-crew-');
    await p.click('#mute'); check(await p.getAttribute('#mute', 'aria-pressed') === 'true', 'mute works'); await p.click('#mute');
    // Out of gas.
    await peek(p, function () { var t = CREW_GAME.world().truck(1), q = CREW_MAP.along(0, 12); t.x = q.x; t.y = q.y; t.gas = 0; t.out = 1; t.cargo = [0, 0, 0, 0]; CREW_GAME.world().count.made[0] += 4; }); await p.waitForTimeout(400); await snap(p, '9-out'); await p.click('#card button'); await p.waitForTimeout(700); await snap(p, '10-tow');
    await p.waitForFunction(function () { var t = CREW_GAME.world().truck(1); return !t.tow && t.gas > 60; }, null, { timeout: 20000 }); check(await peek(p, function () { var w = CREW_GAME.world(); return w.tally().join() === w.count.made.join() && w.truck(1).cargo.length === 2; }), 'a tow brings the truck home with half its load, and the pump fills it');
    // A picture, a landing and a helper.
    await rich(p, false); await park(p, 'photo0'); await p.waitForTimeout(800); await snap(p, '11-photo'); check(await p.locator('#shot').isVisible(), 'the picture shows'); await park(p, '0'); await p.waitForTimeout(1500); await p.locator('#card button').first().click(); await p.waitForTimeout(1500); await snap(p, '12-landing'); check(await peek(p, function () { return CREW_SIM.sum(CREW_GAME.world().pile(1).n) > 5; }), 'a load can be left at a landing');
    // The end.
    await peek(p, function () { var w = CREW_GAME.world(), t = w.truck(1), b = CREW_MAP.blocks[40]; w.left = w.left.map(function (n, i) { return i === 40 ? 1 : 0; }); w.changed(); t.x = b.x - b.dx * 2; t.y = b.y - b.dy * 2; t.gas = 90; }); await p.waitForFunction(function () { return CREW_GAME.state() === 'over'; }, null, { timeout: 9000 }); await p.waitForTimeout(500); await snap(p, '13-end');
    await p.keyboard.press('Escape'); check(await p.locator('#share').isVisible(), 'Escape stays on the end screen');
    var size = await peek(p, function () { var c = document.createElement('canvas'); c.width = c.height = 675; CREW_DRAW.chart(c, CREW_GAME.world(), 1); return CREW_SHARE.picture({ time: 4000, earned: 3342400, photos: 8, trips: 91, tows: 1, crew: 1, map: c }).then(function (b) { return new Promise(function (d) { var r = new FileReader(); r.onload = function () { d(r.result); }; r.readAsDataURL(b); }); }); }); if (out) require('fs').writeFileSync(path.join(out, mode + '-share.png'), Buffer.from(size.split(',')[1], 'base64')); check(size.length > 20000, 'the share picture is made'); console.log((await peek(p, function () { return CREW_SHARE.text({ time: 4000, earned: 3342400, photos: 7, trips: 91, tows: 1, crew: 2 }); })).replace(/^/gm, '     '));
    await p.click('#share-text'); await p.waitForTimeout(300); console.log('     Share says: ' + await p.innerText('#share-text'));
    await p.waitForTimeout(500); await p.click('#go'); check(await peek(p, function () { return CREW_GAME.state(); }) === 'playing', 'and you can keep driving');
  }
  console.log(bad ? bad + ' problems' : 'all ok'); await b.close(); process.exit(bad ? 1 : 0);
})();
