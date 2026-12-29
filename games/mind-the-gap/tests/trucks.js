// Choosing trucks and colors on one device: node tests/trucks.js [folder for pictures]
var chromium = require('playwright').chromium, path = require('path'), out = process.argv[2], bad = 0;
function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); }
var SIZES = { computer: [1280, 720], upright: [390, 844], sideways: [844, 390], small: [320, 568] };
async function run(b, name) {
  var phone = name !== 'computer', c = await b.newContext({ viewport: { width: SIZES[name][0], height: SIZES[name][1] }, hasTouch: phone, isMobile: phone }), p = await c.newPage();
  var snap = async function (n) { if (out) await p.screenshot({ path: path.join(out, 'trucks-' + n + '-' + name + '.png') }); };
  var fits = async function (id) { return p.evaluate(function (id) { var e = document.getElementById(id); return document.documentElement.scrollWidth <= innerWidth && e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight + 1; }, id); };
  p.on('pageerror', function (e) { bad++; console.log('ERROR', name, e.stack); });
  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  var names = function () { return p.evaluate(function () { return window.BAD_ROAD_DRAW.NAMES.slice(0, 4).join(); }); };
  await p.locator('#drivers .role').nth(1).click(); await p.locator('#drivers .role').nth(1).click(); // Slate becomes a person.
  check(await p.evaluate(function () { return JSON.parse(localStorage['bad-road-drivers'])[1]; }) === 'person', name + ': the lower button still changes who drives');
  await snap('menu'); if (name !== 'small') check(await fits('menu'), name + ': the menu fits without scrolling');
  if (name === 'upright') check(await p.evaluate(function () { return document.getElementById('menu').getBoundingClientRect().top >= document.getElementById('mute').getBoundingClientRect().bottom; }), 'upright: the menu is clear of the mute button');
  await p.locator('#drivers .look').nth(0).click(); await snap('garage');
  check(await p.evaluate(function () { return [].every.call(document.querySelectorAll('.pick'), function (b) { return b.scrollWidth <= b.clientWidth; }); }), name + ': labels fit their buttons'); if (name !== 'small') check(await fits('garage'), name + ': the garage fits without scrolling');
  check(await p.locator('#paints-1').isDisabled(), name + ': another person’s color is taken');
  await p.click('#cars-1'); await p.click('#paints-2'); check(await names() === 'Ochre,Slate,Rust,Sage', name + ': taking a computer’s color swaps them (' + await names() + ')');
  await p.click('#paints-7'); await p.click('#garage-done'); check(await names() === 'Rose,Slate,Rust,Sage' && await p.locator('#menu').isVisible(), name + ': a free color changes nobody else');
  await p.reload(); check(await names() === 'Rose,Slate,Rust,Sage', name + ': choices are remembered');
  await p.click('#start'); await p.waitForTimeout(400); check(/Rose/.test(await p.locator('#chips').innerHTML()), name + ': the game uses them'); await snap('game');
  await p.evaluate(function () { localStorage['bad-road-trucks'] = '[[0,0],[9,0],"x"]'; }); await p.reload(); check(await names() === 'Rust,Slate,Ochre,Sage', name + ': damaged settings fall back');
  await c.close();
}
(async function () { var b = await chromium.launch(); await Promise.all(Object.keys(SIZES).map(function (n) { return run(b, n); })); await b.close(); process.exit(bad ? 1 : 0); })();
