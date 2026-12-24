// How long a frame takes with every truck out: node tests/speed.js <desktop|phone> [slowdown] [saved game, a file with what is under supply-line-save]
// Run it alone: anything else running makes it look slow.
var chromium = require('playwright').chromium, path = require('path'), phone = process.argv[2] === 'phone', slow = +process.argv[3] || 1, save = process.argv[4] && require('fs').readFileSync(process.argv[4], 'utf8');
(async function () {
  var b = await chromium.launch(), c = await b.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1920, height: 1080 }, deviceScaleFactor: phone ? 3 : 1, hasTouch: phone, isMobile: phone }), p = await c.newPage();
  if (save) await p.addInitScript(function (a) { localStorage.setItem('supply-line-map', a[0]); localStorage.setItem('supply-line-save' + (a[0] === 'gorge' ? '' : '-' + a[0]), a[1]); }, [JSON.parse(save).sim.region || path.basename(process.argv[4]).split('-')[0], save]);
  await p.goto('file://' + path.join(__dirname, '..', 'index.html')); await p.waitForTimeout(500);
  if (save) { if (phone) await p.tap('#again'); else await p.click('#again'); await p.waitForTimeout(1500); }
  var cdp = await c.newCDPSession(p); if (slow > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
  // The start screen runs the demo: 30 trucks on a finished network.
  console.log(process.argv[2] || 'desktop', slow + 'x slower:', await p.evaluate(function () { return new Promise(function (done) {
    var real = window.requestAnimationFrame, work = [], gaps = [], last = 0;
    window.requestAnimationFrame = function (f) { return real(function (t) { var a = performance.now(); f(t); work.push(performance.now() - a); if (last) gaps.push(t - last); last = t; if (work.length === 240) { work.sort(function (x, y) { return x - y; }); gaps.sort(function (x, y) { return x - y; }); done(SUPPLY_GAME.sim().trucks.length + ' trucks. Our work in a frame: usually ' + work[120].toFixed(1) + ' ms, worst in 20 ' + work[228].toFixed(1) + ' ms. Between frames: usually ' + gaps[120].toFixed(1) + ' ms'); } }); };
  }); }));
  await b.close();
})();
