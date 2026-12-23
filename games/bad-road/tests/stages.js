// Chooses and starts every stage: node tests/stages.js [folder for pictures]
var chromium = require('playwright').chromium, path = require('path'), out = process.argv[2], bad = 0;
function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); }
async function run(b, i) {
  var p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); p.on('pageerror', function (e) { bad++; console.log('ERROR', e.stack); });
  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  // Not an init script: touching storage that early can lose what the page saved before a reload.
  await p.evaluate(function () { localStorage['bad-road-drivers'] = '["computer","computer","off","off"]'; }); await p.reload();
  for (var n = 0; n < i; n++) await p.click('#menu .stage button:last-child');
  var name = await p.innerText('#menu .stage b');
  if (i < 6) check(await p.evaluate(function (i) { var P = window.BAD_ROAD_PIECES, K = window.BAD_ROAD_KITS, T = window.BAD_ROAD_TRAILS[i]; return ['cactus', 'weed', 'slide', 'mud', 'elk', 'log'].some(function (k) { return P.on(T, k).name !== P.KINDS[k].name; }) && Object.keys(K[T.theme]).every(function (k) { return P.KINDS[k]; }); }, i), name + ' has pieces of its own'); await p.reload(); check(await p.innerText('#menu .stage b') === name, name + ' is remembered');
  await p.click('#start'); var at = function () { return p.evaluate(function () { return window.BAD_ROAD.peek().game.world.trail.name; }); }, first = await at();
  check(name === 'Surprise me' || first === name, name + ' starts');
  if (name === 'Surprise me') { await p.keyboard.press('KeyP'); await p.click('#quit'); await p.click('#start'); check(await at() !== first, 'a surprise is never the same twice running'); }
  else {
    var driving = await p.waitForFunction(function () { var k = window.BAD_ROAD.peek(); return k.state === 'drive' && k.game.time > 1.6; }, null, { timeout: 30000 }).then(function () { return true; }, function () { return false; });
    check(driving, name + ': computers build and drive on it'); if (out) await p.screenshot({ path: path.join(out, 'stage-' + i + '.png') });
  }
  await p.close();
}
(async function () { var b = await chromium.launch(); await Promise.all([0, 1, 2].map(function (i) { return run(b, i); })); await Promise.all([3, 4, 5, 6].map(function (i) { return run(b, i); })); await b.close(); process.exit(bad ? 1 : 0); })();
