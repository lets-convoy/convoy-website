// Real fingers and keys at normal speed, and everything around the driving: node tests/touch.js [folder for pictures] [fingers|around|sizes]
var chromium = require('playwright').chromium, path = require('path'), out = process.argv[2], bad = 0, page = 'file://' + path.join(__dirname, '..', 'index.html');
function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); }
function watch(p) { p.on('pageerror', function (e) { bad++; console.log('ERROR', e.stack); }); p.on('console', function (m) { if (m.type() === 'error') { bad++; console.log('CONSOLE', m.text()); } }); }
var G = 'window.WINCH_GAME', state = function (p) { return p.evaluate(G + '.state()'); }, x = function (p, i) { return p.evaluate(G + '.sim().trucks[' + i + '].body.x'); };

async function fingers(b) {
  var c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), p = await c.newPage(), cdp = await c.newCDPSession(p), spot = {}, on = {};
  watch(p); await p.goto(page); await p.waitForTimeout(400); await p.tap('#main'); await p.waitForTimeout(400);
  if (await p.evaluate('!!document.fullscreenElement')) check(await state(p) === 'playing', 'phone: full screen, still playing');
  async function touch() { var list = Object.keys(on).filter(function (k) { return on[k]; }).map(function (k) { return spot[k]; }); return list; }
  async function down(id, n) { var r = await p.locator('#' + id).boundingBox(); spot[id] = { x: r.x + r.width / 2, y: r.y + r.height / 2, id: n }; on[id] = true; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: await touch() }); }
  async function up(id) { on[id] = false; await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [spot[id]] }); }
  await down('gas', 1); await p.waitForTimeout(5200); await up('gas'); await p.waitForTimeout(900);
  var far = await x(p, 0); check(far > 27, 'phone: holding Gas drives to the ledge, ' + far.toFixed(1) + ' m');
  await p.waitForTimeout(1200); check(Math.abs(await x(p, 0) - far) < 0.25, 'phone: letting go holds the brakes');
  var ring = await p.evaluate(function () { var g = window.WINCH_GAME, t = g.targets()[0]; return g.on(t.at[0], t.at[1]); });
  await p.touchscreen.tap(ring[0] + 14, ring[1] - 12); check(await p.evaluate('!!' + G + '.sim().cable()'), 'phone: tapping near a ring hooks the cable');
  await down('in', 2); await down('gas', 1); await p.waitForTimeout(700); if (out) await p.screenshot({ path: path.join(out, 'fingers.png') });
  check(await p.evaluate('var i = ' + G + '.sim().input; i.gas === 1 && i.reel === 1'), 'phone: two fingers, Gas and Reel in together');
  await up('gas'); await p.waitForTimeout(150); check(await p.evaluate('var i = ' + G + '.sim().input; i.gas === 0 && i.reel === 1'), 'phone: lifting one finger keeps the other');
  await down('gas', 1); await p.waitForTimeout(4200); await up('gas'); await up('in');
  check(await p.evaluate(G + '.sim().trucks[0].body.y') > await p.evaluate(G + '.sim().trucks[1].body.y') + 2, 'phone: Rust is up the ledge');
  await p.locator('#trucks button').nth(1).tap(); check(await p.evaluate(G + '.sim().active') === 1, 'phone: truck button switches'); await p.waitForTimeout(300);
  await p.evaluate('document.exitFullscreen && document.fullscreenElement && document.exitFullscreen()'); await p.waitForTimeout(400); check(await state(p) === 'paused', 'phone: leaving full screen pauses'); await p.tap('#main'); await p.waitForTimeout(300);
  await p.evaluate('document.exitFullscreen && document.fullscreenElement && document.exitFullscreen()'); await p.waitForTimeout(300); if (await state(p) === 'paused') await p.tap('#main');
  await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(500);
  var seen = await p.evaluate(function () { var g = window.WINCH_GAME, b = g.sim().trucks[1].body, a = g.on(b.x, b.y); return a[0] > 60 && a[0] < 784 && a[1] > 70 && a[1] < 340; }); check(seen, 'phone: turning it sideways keeps the truck in view');
  if (out) await p.screenshot({ path: path.join(out, 'turned.png') });
  await c.close();
}

async function around(b) {
  var c = await b.newContext({ viewport: { width: 1280, height: 720 }, permissions: ['clipboard-read', 'clipboard-write'] }), p = await c.newPage();
  watch(p); await p.goto(page); await p.waitForTimeout(400);
  await p.keyboard.press('Escape'); check(await state(p) === 'menu', 'Escape on the start screen does nothing');
  await p.keyboard.press('Space'); await p.waitForTimeout(200); check(await state(p) === 'playing', 'Space starts');
  await p.keyboard.down('ArrowRight'); await p.waitForTimeout(1500); await p.keyboard.press('Escape'); check(await state(p) === 'paused', 'Escape pauses');
  await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); check(await state(p) === 'paused' && !!(await p.$('#game')), 'more Escapes change nothing');
  var t = await p.evaluate(G + '.sim().time'); await p.waitForTimeout(400); check(await p.evaluate(G + '.sim().time') === t, 'the clock stops while paused');
  await p.keyboard.up('ArrowRight'); await p.keyboard.press('KeyP'); await p.waitForTimeout(700); check(await state(p) === 'playing' && await p.evaluate(G + '.sim().input.gas') === 0, 'P carries on, with no key stuck down');
  await p.keyboard.press('KeyM'); check(await p.evaluate("localStorage.getItem('winch-out-muted')") === '1', 'M mutes and is remembered'); await p.keyboard.press('KeyM');
  await p.waitForTimeout(800); var before = await x(p, 0); await p.keyboard.press('KeyR'); check(await p.evaluate(G + '.sim().rewinds') === 1 && await x(p, 0) < before, 'R rewinds');
  // Hold everything at once, switch trucks and hook wildly for a few seconds.
  for (var i = 0; i < 70; i++) { await p.keyboard.press(['Space', 'KeyX', 'Digit1', 'Digit2', 'Digit3', 'KeyR', 'KeyA', 'KeyW', 'KeyS', 'KeyD'][i * 7 % 10]); if (i % 9 === 0) await p.keyboard.down('KeyD'); if (i % 13 === 0) await p.keyboard.down('KeyW'); if (i % 17 === 0) await p.mouse.click(200 + i * 13, 200 + i * 4); }
  await p.keyboard.up('KeyD'); await p.keyboard.up('KeyW'); check(await p.evaluate(G + '.sim().trucks.every(function (t) { return isFinite(t.body.x); })'), 'mashing keys breaks nothing');
  // Roll one.
  await p.evaluate(function () { var s = window.WINCH_GAME.sim(), t = s.trucks[1]; s.keep(); t.body.a += 3; t.body.y += 1.5; t.wheels.forEach(function (w) { w.x = 2 * t.body.x - w.x; w.y = 2 * t.body.y - w.y; }); });
  await p.waitForTimeout(3400); check(await state(p) === 'rolled', 'a truck on its roof ends the run'); if (out) await p.screenshot({ path: path.join(out, 'rolled.png') });
  await p.keyboard.press('Escape'); check(await state(p) === 'rolled', 'Escape stays there'); await p.click('#main'); await p.waitForTimeout(300);
  check(await state(p) === 'playing' && !(await p.evaluate(G + '.sim().over')), 'Rewind puts it back on its wheels');
  // Win: put all three past the flag.
  await p.evaluate(function () { var s = window.WINCH_GAME.sim(); s.cables = [null, null, null]; s.trucks.forEach(function (t, i) { var x = s.trail.finish + 17 - i * 6, dx = x - t.body.x, dy = s.ground.height(x) + 1.1 - t.body.y; [t.body].concat(t.wheels).forEach(function (b) { b.x += dx; b.y += dy; b.vx = b.vy = 0; }); }); });
  await p.waitForTimeout(2600); check(await state(p) === 'over', 'three trucks over wins'); if (out) await p.screenshot({ path: path.join(out, 'won.png') });
  await p.click('#share-text'); await p.waitForTimeout(200); var words = await p.evaluate('navigator.clipboard.readText()'); check(/Winch Out/.test(words) && /letsconvoy\.dev\/games\/winch-out/.test(words), 'Share copies: ' + words.replace(/\n/g, ' | '));
  await p.click('#share-picture'); await p.waitForTimeout(700); check(/Copied|Saved/.test(await p.textContent('#share-picture')), 'Copy picture works');
  if (out) { var data = await p.evaluate(async function () { var l = await navigator.clipboard.read(), b = await l[0].getType('image/png'); return new Promise(function (d) { var r = new FileReader(); r.onload = function () { d(r.result); }; r.readAsDataURL(b); }); }).catch(function () { return ''; }); if (data) require('fs').writeFileSync(path.join(out, 'shared.png'), Buffer.from(data.split(',')[1], 'base64')); }
  var saved = await p.evaluate('Object.keys(localStorage)'); check(saved.every(function (k) { return k.indexOf('winch-out-') === 0; }), 'saved keys: ' + saved.join(', '));
  await p.click('#main'); await p.waitForTimeout(300); check(await p.evaluate(G + '.sim().trail.id') === 'mud', 'Next trail moves on');
  await p.keyboard.press('Escape'); await p.click('#pick'); check(await state(p) === 'menu', 'Pick a trail goes back to the list');
  await p.click('a.quiet'); await p.waitForTimeout(500); check(/convoy-website\/index\.html$/.test(p.url()) || /\/index\.html$/.test(p.url()) && !/winch-out/.test(p.url()), 'All games opens the front page');
  await c.close();
}

// Every screen size from the smallest phone to a big monitor, with silly numbers.
async function sizes(b) {
  var list = [[320, 568], [320, 480], [360, 640], [375, 667], [412, 915], [568, 320], [667, 375], [740, 360], [932, 430], [768, 1024], [1024, 768], [1280, 600], [1366, 768], [1920, 1080], [2560, 1080]];
  var c = await b.newContext({ viewport: { width: 320, height: 568 } }), p = await c.newPage(); watch(p); await p.goto(page);
  await p.evaluate("window.WINCH_TRAILS.forEach(function (t) { localStorage.setItem('winch-out-best-' + t.id, 1234567); localStorage.setItem('winch-out-marks-' + t.id, 3); })"); await p.reload(); await p.waitForTimeout(300);
  for (var i = 0; i < list.length; i++) {
    var name = list[i].join('x'), wrong = [];
    await p.setViewportSize({ width: list[i][0], height: list[i][1] });
    for (var m of ['menu', 'playing', 'paused', 'over']) {
      if (m === 'menu') { await p.reload(); await p.waitForTimeout(250); } else if (m === 'playing') { await p.click('#main'); await p.evaluate(G + '.sim().time = 35999; ' + G + '.sim().rewinds = 88'); await p.waitForTimeout(250); }
      else if (m === 'paused') { await p.keyboard.press('KeyP'); await p.waitForTimeout(80); }
      else { await p.keyboard.press('KeyP'); await p.evaluate(function () { var s = window.WINCH_GAME.sim(), r = s.result.bind(s); s.result = function () { var o = r(); o.score = 12345678; o.quick = 9345678; return o; }; s.trucks.forEach(function (t, i) { var x = s.trail.finish + 17 - i * 6, dx = x - t.body.x, dy = s.ground.height(x) + 1.1 - t.body.y; [t.body].concat(t.wheels).forEach(function (b) { b.x += dx; b.y += dy; }); }); }); for (var n = 0; n < 40 && await state(p) !== 'over'; n++) await p.waitForTimeout(100); }
      if (await state(p) !== m) wrong.push('not ' + m);
      (await p.evaluate(function () {
        var bad = [], W = innerWidth, H = innerHeight, start = document.getElementById('main').getBoundingClientRect(), panel = document.getElementById('panel');
        document.querySelectorAll('header, header *, footer *, #tip, #panel, #panel *').forEach(function (e) {
          var r = e.getBoundingClientRect(), s = getComputedStyle(e), inside = e.closest('#panel') && e !== panel;
          if (!r.width || s.visibility === 'hidden' || e.closest('svg') && e.tagName !== 'svg') return;
          if (r.left < -1 || r.right > W + 1 || !inside && (r.top < -1 || r.bottom > H + 1)) bad.push('outside ' + (e.id || e.tagName));
          if (/^(BUTTON|A)$/.test(e.tagName) && (r.width < 43.5 || r.height < 43.5)) bad.push('small ' + (e.id || e.textContent));
          if (e.id !== 'panel' && /^(BUTTON|A|B|DIV|SPAN|SMALL|P|H1)$/.test(e.tagName) && e.clientWidth && e.scrollWidth > e.clientWidth + 2) bad.push('cut off ' + (e.id || e.textContent.trim().slice(0, 16)));
        });
        if (start.width && start.bottom > panel.getBoundingClientRect().bottom) bad.push('main button out of sight');
        // Controls must not cover each other.
        var all = [].slice.call(document.querySelectorAll('footer button, header button, #tip')).map(function (e) { return [e, e.getBoundingClientRect()]; }).filter(function (a) { return a[1].width && getComputedStyle(a[0]).visibility !== 'hidden'; });
        all.forEach(function (a, i) { all.slice(i + 1).forEach(function (b) { if (a[1].left < b[1].right - 1 && b[1].left < a[1].right - 1 && a[1].top < b[1].bottom - 1 && b[1].top < a[1].bottom - 1) bad.push((a[0].id || a[0].textContent) + ' covers ' + (b[0].id || b[0].textContent)); }); });
        return bad;
      })).forEach(function (w) { wrong.push(m + ': ' + w); });
      if (out) await p.screenshot({ path: path.join(out, 'size-' + name + '-' + m + '.png') });
    }
    check(!wrong.length, name + ' fits' + (wrong.length ? ': ' + wrong.join(', ') : ''));
  }
  await c.close();
}
(async function () { var b = await chromium.launch(); var parts = { fingers: fingers, around: around, sizes: sizes }, only = process.argv[3]; await Promise.all(Object.keys(parts).filter(function (k) { return !only || k === only; }).map(function (k) { return parts[k](b); })); await b.close(); process.exitCode = bad ? 1 : 0; })();
