// Honking, by key and by touch: node tests/honk.js [folder for pictures]
var chromium = require('playwright').chromium, path = require('path'), out = process.argv[2], bad = 0;
function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); }
var SIZES = { computer: [1280, 720], upright: [390, 844], sideways: [844, 390], small: [320, 568] };
async function run(b, name) {
  var phone = name !== 'computer', p = await (await b.newContext({ viewport: { width: SIZES[name][0], height: SIZES[name][1] }, hasTouch: phone, isMobile: phone })).newPage();
  p.on('pageerror', function (e) { bad++; console.log('ERROR', name, e.stack); });
  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await p.evaluate(function (two) { localStorage.setItem('bad-road-drivers', JSON.stringify(['person', two ? 'person' : 'computer', 'off', 'off'])); }, !phone); await p.reload();
  await p.evaluate(function () { window.HONKS = []; var was = window.BAD_ROAD_SOUND.honk; window.BAD_ROAD_SOUND.honk = function (car, near) { window.HONKS.push(car); was(car, near); }; });
  await p.click('#start'); await p.keyboard.press('KeyH');
  check(await p.evaluate(function () { return !window.HONKS.length; }), name + ': no honking before the drive');
  // Nobody picks or places, so the clocks bring on the drive.
  await p.evaluate(function () { window.SPEED = setInterval(function () { var k = window.BAD_ROAD.peek(); if (k.state === 'pick' || k.state === 'place') k.game.left = Math.min(k.game.left, 0.1); }, 50); });
  await p.waitForFunction(function () { return window.BAD_ROAD.peek().state === 'drive'; }, null, { timeout: 40000 });
  if (phone) {
    check(await p.evaluate(function () { var r = ['steer', 'honk', 'jump'].map(function (i) { return document.getElementById(i).getBoundingClientRect(); }); return r.every(function (q, i) { return q.left >= 0 && q.right <= innerWidth && q.bottom <= innerHeight && q.width >= 60 && q.height >= 48 && r.every(function (o, j) { return i === j || q.right <= o.left || o.right <= q.left || q.bottom <= o.top || o.bottom <= q.top; }); }) && r[0].width >= 120; }), name + ': the three buttons fit without touching');
    await p.tap('#honk');
  } else { await p.keyboard.press('KeyH'); await p.keyboard.press('Slash'); await p.keyboard.press('KeyH'); }
  await p.waitForTimeout(80); if (out) await p.screenshot({ path: path.join(out, 'honk-' + name + '.png') });
  var n = await p.evaluate(function () { return window.HONKS.length; }); check(n === (phone ? 1 : 2), name + ': honks (' + n + ')');
  await p.waitForTimeout(500); if (phone) await p.tap('#honk'); else await p.keyboard.press('KeyH');
  check(await p.evaluate(function () { return window.HONKS.length; }) === n + 1, name + ': and again a moment later');
  await p.close();
}
(async function () { var b = await chromium.launch(); await Promise.all(Object.keys(SIZES).map(function (n) { return run(b, n); })); await b.close(); process.exit(bad ? 1 : 0); })().catch(function (e) { console.log(e); process.exit(1); });
