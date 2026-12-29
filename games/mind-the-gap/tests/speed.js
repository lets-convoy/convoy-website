// Times drawing and rival planning on a full trail with the processor slowed to about a mid-range phone: node tests/speed.js [slowdown]
var chromium = require('playwright').chromium, path = require('path'), slow = +process.argv[2] || 4;
(async function () {
  var b = await chromium.launch(), c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), p = await c.newPage();
  await p.addInitScript(function () { localStorage.setItem('bad-road-drivers', '["computer","computer","computer","computer"]'); });
  await p.goto('file://' + path.join(__dirname, '..', 'index.html')); await p.waitForTimeout(300);
  await (await c.newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: slow });
  await p.evaluate(function () { window.T = {}; var was = 0, name = ''; (function f(n) { var s = window.BAD_ROAD.peek().state; if (was && s === name) (T[s] = T[s] || []).push(n - was); was = n; name = s; requestAnimationFrame(f); })(0); });
  await p.tap('#start');
  // Crowd the trail, as it is late in a long game.
  await p.evaluate(function () {
    var g = window.BAD_ROAD.peek().game, P = window.BAD_ROAD_PIECES, kinds = Object.keys(P.KINDS).filter(function (k) { return k !== 'blast'; });
    for (var n = 0; n < 900 && g.pieces.length < 32; n++) { var f = P.fit(g.world.trail, g.pieces, kinds[n % kinds.length], Math.random() * g.world.trail.wide, Math.random() * 20, n % 2); if (f.ok) g.pieces.push(Object.assign({ id: g.ids++, owner: n % 4 }, f)); }
  });
  for (var end = Date.now() + 45000; Date.now() < end;) { if (await p.evaluate(function () { return window.BAD_ROAD.peek().state === 'scores' && !document.getElementById('next').disabled; })) await p.tap('#next'); await p.waitForTimeout(150); }
  console.log(await p.evaluate(function () { return window.BAD_ROAD.peek().game.pieces.length + ' pieces\n' + Object.keys(T).map(function (k) { var a = T[k].sort(function (x, y) { return x - y; }); return k + ': middle ' + a[a.length >> 1].toFixed(0) + ' ms, slowest 5% ' + a[Math.floor(a.length * 0.95)].toFixed(0) + ' ms, ' + (a.reduce(function (s, v) { return s + v; }, 0) / 1000).toFixed(1) + ' s in all'; }).join('\n'); }));
  await b.close();
})();
