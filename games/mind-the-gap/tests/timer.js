// The countdowns, and placing in the air: node tests/timer.js [folder for pictures]
var chromium = require('playwright').chromium, path = require('path'), out = process.argv[2], bad = 0;
function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); }
async function run(b, phone) {
  var c = await b.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 720 }, hasTouch: phone, isMobile: phone }), p = await c.newPage(), name = phone ? 'phone: ' : 'computer: ';
  p.on('pageerror', function (e) { bad++; console.log('ERROR', e.stack); });
  await p.addInitScript(function () { localStorage.setItem('bad-road-drivers', '["person","person","off","off"]'); });
  await p.goto('file://' + path.join(__dirname, '..', 'index.html')); await p.click('#start');
  var until = function (f, a) { return p.waitForFunction(f, a, { timeout: 12000 }).then(function () { return true; }, function () { return false; }); };
  check(await p.locator('#timer').isVisible(), name + 'picking has a countdown');
  // Nobody picks.
  for (var i = 0; i < 2; i++) { await p.evaluate(function () { window.BAD_ROAD.peek().game.left = 0.1; }); check(await until(function (n) { var g = window.BAD_ROAD.peek().game; return g.offers.filter(function (o) { return o.taken; }).length > n; }, i), name + 'a slow pick is made for them'); }
  await until(function () { return window.BAD_ROAD.peek().state === 'place'; });
  await p.waitForTimeout(500);
  // The first holds a cactus in the air, the second an elk by the start, where nothing can go.
  await p.evaluate(function () {
    var h = window.BAD_ROAD.peek().game.hands.slice().sort(function (a, b) { return a.who - b.who; }), g = window.BAD_ROAD.peek().game; g.hands = h;
    h[0].kind = 'cactus'; h[0].x = 13; h[0].y = 9; h[0].turn = 0; h[1].kind = 'elk'; h[1].x = 1; h[1].y = 9; h[1].turn = 0; g.left = 9.5;
  });
  if (phone) { await p.touchscreen.tap(100, 400); } else await p.keyboard.press('KeyD');
  await p.waitForTimeout(150); if (out) await p.screenshot({ path: path.join(out, 'timer-' + (phone ? 'phone' : 'computer') + '.png') });
  for (i = 0; i < (phone ? 2 : 1); i++) { await p.evaluate(function () { window.BAD_ROAD.peek().game.left = 0.1; }); await p.waitForTimeout(400); }
  check(await until(function () { return ['ready', 'pass', 'drive'].indexOf(window.BAD_ROAD.peek().state) >= 0; }), name + 'the round goes on when nobody places');
  var got = await p.evaluate(function () { return window.BAD_ROAD.peek().game.pieces.map(function (q) { return q.kind + ' ' + q.y; }).join(); });
  check(/^cactus (9|10)$/.test(got), name + 'the cactus stays in the air and the elk is skipped (' + got + ')');
  check(!(await p.locator('#timer').isVisible()), name + 'the countdown goes away'); await c.close();
}
(async function () {
  var b = await chromium.launch(); await Promise.all([run(b, false), run(b, true)]); await b.close();
  global.window = {}; ['sim', 'trails', 'maps', 'pieces', 'rules'].forEach(function (f) { require('../' + f + '.js'); });
  var S = window.BAD_ROAD_SIM, P = window.BAD_ROAD_PIECES, T = { theme: 'alpine', wide: 48, tall: 27, water: 27, goal: { x0: 1840, x1: 1e9, y0: 0, y1: 800 }, keep: [], blocks: [], slabs: [], slopes: [], ground: [[-10, 20, 80]] };
  ['ramp', 'spring', 'cactus'].forEach(function (k) { check(P.fit(T, [], k, 12, 9, 0).ok && P.fit(T, [], k, 12, 9, 0).y === 9, k + ' can hang in the air'); });
  // Drop a truck on hanging pieces.
  function drop(kind) { var f = P.fit(T, [], kind, 13, 12, 0), W = P.world(T, [Object.assign({ id: 1, owner: 0 }, f)]), t = S.truck((f.x + P.size(kind, 0).w / 2) * 40, 300), low = 0, up = false; for (var i = 0; i < 160 && !t.dead; i++) { S.step(t, 0, false, W, 0); if (t.event === 'spring') up = true; if (t.wheels) low = t.y; } return { dead: t.dead, up: up, stood: low }; }
  check(drop('spring').up, 'a hanging spring throws a truck'); check(drop('cactus').dead === 'cactus', 'a hanging cactus still hurts'); check(drop('ramp').stood > 0, 'a hanging ramp holds a truck');
  process.exit(bad ? 1 : 0);
})();
