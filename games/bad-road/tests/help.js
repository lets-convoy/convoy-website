// The help, everywhere it's offered: node tests/help.js [folder for pictures]
var chromium = require('playwright').chromium, path = require('path'), out = process.argv[2], bad = 0;
function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); }
var SIZES = { computer: [1280, 720], upright: [390, 844], sideways: [844, 390], small: [320, 568] };
async function run(b, name) {
  var phone = name !== 'computer', p = await (await b.newContext({ viewport: { width: SIZES[name][0], height: SIZES[name][1] }, hasTouch: phone, isMobile: phone })).newPage();
  p.on('pageerror', function (e) { bad++; console.log('ERROR', name, e.stack); });
  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  var snap = async function (n) { if (out) await p.screenshot({ path: path.join(out, 'help-' + n + '-' + name + '.png') }); }, open = function () { return p.evaluate(function () { return document.getElementById('help').open; }); };
  await snap('menu'); check(await p.evaluate(function () { var m = document.getElementById('menu'); return m.scrollHeight <= m.clientHeight + 1; }) || name === 'small', name + ': the menu still fits');
  await p.click('#menu .ask'); check(await open(), name + ': opens from the menu'); await snap('top');
  check(await p.evaluate(function () { var h = document.getElementById('help'); return h.scrollTop === 0 && h.scrollWidth <= h.clientWidth && document.querySelectorAll('#help-pieces canvas').length === Object.keys(window.BAD_ROAD_PIECES.KINDS).length; }), name + ': starts at the top, isn’t cut off at the side, and shows every piece');
  if (name === 'computer') check(/Space/.test(await p.innerText('#help')), 'the computer gets keys'); else check(!/Space/.test(await p.innerText('#help')), name + ': phones get touch controls');
  check(await p.evaluate(function () { var r = document.getElementById('help-close').getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; }), name + ': the way out is always in view');
  await p.evaluate(function () { document.getElementById('help').scrollTop = 1e5; }); await snap('end'); await p.click('#help-close'); check(!await open(), name + ': closes');
  await p.click('#start'); await p.waitForTimeout(200); await p.click('#pause'); await p.locator('#paused .ask').click(); check(await open(), name + ': opens from the pause screen');
  if (!phone) { await p.keyboard.press('Escape'); await p.waitForTimeout(100); check(!await open() && await p.locator('#paused').isVisible(), 'Escape closes the help, not the game'); await p.locator('#paused .ask').click(); await p.keyboard.press('KeyP'); check(!await open() && !await p.evaluate(function () { return window.BAD_ROAD.peek().paused; }), 'P goes back to the game'); }
  else { await p.click('#help-close'); check(await p.locator('#paused').isVisible(), name + ': and goes back to it'); }
  await p.close();
}
(async function () { var b = await chromium.launch(); await Promise.all(Object.keys(SIZES).map(function (n) { return run(b, n); })); await b.close(); process.exit(bad ? 1 : 0); })();
