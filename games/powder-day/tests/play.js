// Plays the real page in a browser (needs Playwright): node tests/play.js [folder for pictures] [sizes...]
// A whole game on each size: menu, build, ski every course, results. Fails on page errors or sideways scrolling.
var playwright = require('playwright'), path = require('path');
var SIZES = { desktop: [1280, 800, false], tablet: [1024, 768, true], upright: [390, 844, true], sideways: [844, 390, true], small: [320, 568, true], smallside: [568, 320, true] };
var folder = process.argv[2] || '', wanted = process.argv.slice(3).length ? process.argv.slice(3) : Object.keys(SIZES);
var page_url = 'file://' + path.resolve(__dirname, '../index.html');

(async function () {
  var browser = await playwright.chromium.launch(), failed = 0;
  for (var name of wanted) {
    var size = SIZES[name], phone = size[2];
    var context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, hasTouch: phone, isMobile: phone });
    var page = await context.newPage(), errors = [];
    page.on('pageerror', function (e) { errors.push(e.message); });
    page.on('console', function (m) { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(page_url);
    var shots = {};
    async function shot(tag) { if (folder && !shots[tag]) { shots[tag] = 1; await page.screenshot({ path: path.join(folder, name + '-' + tag + '.png') }); } }
    async function check(tag) {
      var bad = await page.evaluate(function () {
        var out = [];
        if (document.documentElement.scrollWidth > innerWidth) out.push('scrolls sideways');
        // Every button on show has to be on screen (or in the panel's scroll), and big enough to tap.
        [].forEach.call(document.querySelectorAll('button, a.quiet'), function (b) {
          var r = b.getBoundingClientRect();
          if (!r.width) return;
          if (r.left < -1 || r.right > innerWidth + 1) out.push('off the side: ' + (b.id || b.textContent));
          if (!b.closest('#panel') && (r.bottom > innerHeight + 1 || r.top < -1)) out.push('off screen: ' + (b.id || b.textContent));
          if (r.width < 43 || r.height < 43) out.push('small: ' + (b.id || b.textContent) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
        });
        var n = document.getElementById('next'), p = document.getElementById('panel');
        if (!p.hidden && n.getBoundingClientRect().bottom > innerHeight) out.push('main button needs scrolling');
        return out;
      });
      bad.forEach(function (b) { errors.push(tag + ': ' + b); });
    }
    var state = function () { return page.evaluate(function () { return window.POWDER_GAME.state; }); };
    await page.waitForTimeout(300);
    await shot('menu'); await check('menu');
    await page.click('#next');
    var turns = 0, seen = {};
    for (var i = 0; i < 80; i++) {
      var s = await state();
      if (s === 'handover') { await shot('handover'); await check('handover'); await page.waitForTimeout(500); await page.click('#next'); }
      else if (s === 'build') {
        await shot('build-empty'); await check('build');
        if (!seen.build) {
          seen.build = 1;
          var box = await page.evaluate(function () { return { w: innerWidth, h: innerHeight - document.getElementById('builder').offsetHeight }; });
          if (phone) await page.touchscreen.tap(box.w / 2, box.h / 2); else await page.mouse.click(box.w / 2, box.h / 2);
          var placed = await page.evaluate(function () { return window.POWDER_GAME.build.pieces.length; });
          if (placed !== 1) errors.push('a tap placed ' + placed + ' pieces');
          await page.click('#auto'); await page.waitForTimeout(100); await shot('build-full');
        }
        await page.click('#done');
      } else if (s === 'ready') { await shot('ready-' + Math.min(turns, 1)); await check('ready'); await page.waitForTimeout(500); await page.click('#next'); }
      else if (s === 'ski') {
        turns++;
        if (turns === 1 && !phone) await page.keyboard.down('KeyS');
        await page.evaluate(function () { window.POWDER_GAME.advance(3.5); });
        await page.waitForTimeout(150); await shot('ski-a' + Math.min(turns, 2)); await check('ski');
        await page.evaluate(function () { window.POWDER_GAME.advance(6); });
        await page.waitForTimeout(100); await shot('ski-b' + Math.min(turns, 2));
        if (turns === 1) {
          if (!phone) await page.keyboard.up('KeyS');
          await page.keyboard.press('Escape'); if (await state() !== 'paused') errors.push('Escape did not pause');
          await shot('paused'); await page.keyboard.press('Escape'); if (await state() !== 'ski') errors.push('Escape did not resume');
        }
        await page.evaluate(function () { window.POWDER_GAME.advance(200); });
      } else if (s === 'results') { await shot(seen.result ? 'round' : 'results'); seen.result = 1; await check('results'); await page.waitForTimeout(500); await page.click('#next'); }
      else if (s === 'over') { await shot('over'); await check('over'); break; }
    }
    if (await state() !== 'over') errors.push('the game never ended, at ' + await state());
    console.log(name.padEnd(10), errors.length ? 'FAILED' : 'ok', turns, 'turns');
    errors.filter(function (e, n) { return errors.indexOf(e) === n; }).slice(0, 12).forEach(function (e) { console.log('   ', e); });
    if (errors.length) failed++;
    await context.close();
  }
  await browser.close();
  process.exit(failed ? 1 : 0);
})();
