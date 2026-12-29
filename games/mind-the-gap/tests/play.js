// Plays the real page in a browser and reports errors: node tests/play.js <where> [folder for pictures]
// where: desktop, two (two people, one keyboard), upright, sideways (phones, two people taking turns)
var chromium = require('playwright').chromium, path = require('path');
var where = process.argv[2] || 'desktop', out = process.argv[3], phone = where === 'upright' || where === 'sideways', bad = 0;
(async function () {
  var b = await chromium.launch();
  var c = await b.newContext({ viewport: where === 'upright' ? { width: 390, height: 844 } : where === 'sideways' ? { width: 844, height: 390 } : { width: 1280, height: 720 }, hasTouch: phone, isMobile: phone, deviceScaleFactor: phone ? 2 : 1 });
  var p = await c.newPage(), shots = 0;
  p.on('pageerror', function (e) { bad++; console.log('ERROR', e.stack); });
  p.on('console', function (m) { if (m.type() === 'error') { bad++; console.log('CONSOLE', m.text()); } });
  await p.addInitScript(function (w) { if (w !== 'desktop') localStorage.setItem('bad-road-drivers', '["person","person","computer","computer"]'); localStorage.setItem('convoy-high-score', '7'); }, where);
  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await p.waitForTimeout(500);
  function look(f) { return p.evaluate(f); }
  async function snap(name) { if (out) await p.screenshot({ path: path.join(out, where + '-' + (++shots) + '-' + name + '.png') }); }
  function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); }
  var state = function () { return look(function () { return window.BAD_ROAD.peek().state; }); };
  await snap('menu');
  if (phone) await p.tap('#start'); else await p.keyboard.press('Enter');
  var keys = [['Space', 'KeyD', 'ArrowRight'], ['Enter', 'ArrowRight', 'ArrowRight']], end = Date.now() + 140000, seen = {}, rounds = 0, stuck = 0;
  while (Date.now() < end && rounds < 2) {
    var s = await state();
    if (!seen[s]) { seen[s] = 1; await p.waitForTimeout(s === 'scores' ? 800 : 250); await snap(s); s = await state(); }
    if (s === 'pick') {
      var who = await look(function () { return window.BAD_ROAD.peek().game.queue[0]; });
      if (phone) { if (who < 2) await p.locator('#offers button:not([disabled])').first().tap({ timeout: 1000 }).catch(function () {}); }
      else if (who === 0 || who === 1 && where === 'two') await p.keyboard.press(keys[who][0]);
    } else if (s === 'place') {
      var list = await look(function () { return window.BAD_ROAD.peek().game.hands.map(function (h) { return { who: h.who, ok: h.fit.ok, done: h.done, bot: !!h.placer }; }); });
      list = list.filter(function (h) { return !h.done && !h.bot; });
      if (list.length) {
        var h = list[0];
        if (phone) {
          if (h.ok && Math.random() < 0.5) await p.tap('#put'); else {
            var t = await c.newCDPSession(p), x = 120, y = 300 % (where === 'sideways' ? 200 : 400);
            await t.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x, y: y }] });
            for (var i = 1; i < 6; i++) await t.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + i * (Math.random() * 34 - 12), y: y - i * 4 }] });
            await t.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await t.detach();
          }
        } else await p.keyboard.press(h.ok && Math.random() < 0.5 ? keys[h.who][0] : Math.random() < 0.7 ? ['KeyD', 'ArrowRight'][h.who] : ['KeyW', 'ArrowUp'][h.who]);
      }
    } else if (s === 'pass') { await p.waitForTimeout(250); await p.tap('#pass-go'); }
    else if (s === 'ready' && !seen.held) {
      seen.held = 1;
      if (!phone) { await p.keyboard.press('Escape'); await p.waitForTimeout(100); check(await look(function () { return window.BAD_ROAD.peek().paused; }), 'Escape pauses'); await snap('paused'); await p.click('#resume'); check(!(await look(function () { return window.BAD_ROAD.peek().paused; })), 'and the game carries on'); }
    } else if (s === 'drive') {
      if (rounds === 1) await look(function () { window.BAD_ROAD.peek().game.round = 12; });
      if (phone) {
        var d = await c.newCDPSession(p), r = await p.locator('#steer').boundingBox(), j = await p.locator('#jump').boundingBox();
        if (r && j) {
          var go = { x: r.x + r.width * 0.75, y: r.y + r.height / 2, id: 1 }, up = { x: j.x + j.width / 2, y: j.y + j.height / 2, id: 2 };
          await d.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [go] }); await p.waitForTimeout(620);
          var speed = await look(function () { var g = window.BAD_ROAD.peek().game; var t = g.trucks[g.now[0]]; return t && t.vx; });
          if (!seen.touch) { seen.touch = 1; check(speed > 150, 'the touch pad drives (' + Math.round(speed) + ')'); await snap('touch'); }
          await d.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [go, up] }); await p.waitForTimeout(320);
          await d.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [go] }); await p.waitForTimeout(300); if (seen.touch++ === 1) await snap('air');
          await d.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        }
        await d.detach();
      } else {
        await p.keyboard.down('KeyD'); if (where === 'two') await p.keyboard.down('ArrowRight'); await p.waitForTimeout(500);
        if (!seen.both) { seen.both = 1; var v = await look(function () { var g = window.BAD_ROAD.peek().game; return g.trucks.map(function (t) { return Math.round(t.vx); }); }); check(v[0] > 150 && (where !== 'two' || v[1] > 150), 'the keys drive (' + v + ')'); await snap('driving'); }
        await p.keyboard.down('Space'); if (where === 'two') await p.keyboard.down('Enter'); await p.waitForTimeout(330); await p.keyboard.up('Space'); if (where === 'two') await p.keyboard.up('Enter');
      }
    } else if (s === 'scores') {
      rounds++; await p.waitForTimeout(650); await p.keyboard.up('KeyD'); await p.keyboard.up('ArrowRight');
      if (rounds < 2) { if (phone) await p.tap('#next'); else await p.keyboard.press('Enter'); }
    }
    await p.waitForTimeout(70);
  }
  check(rounds >= 2, rounds + ' rounds played');
  // Make a round the last one, to see the end screen and try its buttons.
  if (await state() !== 'scores') console.log('note: ran out of time before the last screen');
  else {
    check(await p.locator('#end-share').isVisible(), 'the end screen offers sharing'); await snap('end');
    check(await look(function () { return window.BAD_ROAD_SHARE.text(window.BAD_ROAD.peek().game.result); }).then(function (t) { console.log(t); return /won|tied/.test(t); }), 'there is text to share');
    if (!phone) { await p.click('#share-text'); await p.waitForTimeout(200); console.log('     share button says: ' + await p.innerText('#share-text')); }
    if (out) { var pic = await look(function () { return document.getElementById('share-picture') && new Promise(function (done) { var real = HTMLCanvasElement.prototype.toBlob; HTMLCanvasElement.prototype.toBlob = function (f) { done(this.toDataURL()); real.call(this, f); }; document.getElementById('share-picture').click(); }); }); require('fs').writeFileSync(path.join(out, where + '-shared.png'), Buffer.from(pic.split(',')[1], 'base64')); }
    await p.keyboard.press('Escape'); check(await state() === 'scores' && await p.locator('#scores').isVisible(), 'Escape leaves the end screen up');
    await p.click('#change'); check(await state() === 'menu', 'back to the menu');
  }
  var wide = await look(function () { return document.documentElement.scrollWidth - innerWidth; }); check(wide <= 0, 'nothing wider than the screen');
  var store = await look(function () { return Object.keys(localStorage).filter(function (k) { return k.indexOf('bad-road') && k !== 'convoy-high-score'; }).concat(localStorage['convoy-high-score'] === '7' ? [] : ['score changed']); }); check(!store.length, 'only its own saved settings ' + store);
  check(await look(function () { return document.querySelector('#menu a').getAttribute('href'); }) === '../../', 'a way back to the front page');
  await b.close(); process.exit(bad ? 1 : 0);
})();
