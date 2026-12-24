// Makes picture.png, the game's card on the front page: node tests/picture.js
var chromium = require('playwright').chromium, path = require('path');
(async function () {
  var b = await chromium.launch(), p = await b.newPage({ viewport: { width: 640, height: 480 } });
  await p.goto('file://' + path.join(__dirname, '..', 'index.html')); await p.waitForTimeout(500);
  await p.evaluate(function () {
    var S = window.WINCH_SIM, T = Object.create(window.WINCH_TRAILS[0]); T.starts = [36.6, 24.6, 17]; T.tips = [];
    var s = new S.Sim(T), c = document.createElement('canvas'); s.active = 1; s.input.gas = 1;
    for (var i = 0; i < 40; i++) s.step();
    s.attach(s.targets().filter(function (t) { return t.truck === 0; })[0]); s.input.reel = 1;
    for (i = 0; i < 600 && s.trucks[1].body.a < 0.42; i++) s.step();
    c.width = 640; c.height = 480; c.style.cssText = 'position:fixed;inset:0;z-index:9';
    window.WINCH_DRAW.scene(c, 1, { x: 32, y: s.ground.height(32) + 1.1, k: 42, cy: 270 }, s, { still: true }); document.body.appendChild(c);
  });
  await p.screenshot({ path: path.join(__dirname, '..', 'picture.png') }); await b.close();
})();
