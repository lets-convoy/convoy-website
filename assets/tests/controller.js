// Checks the controller test page with pretend controllers. node assets/tests/controller.js [folder for pictures]
var path = require('path'), chromium = require('playwright').chromium, out = process.argv[2], bad = 0;
var url = 'file://' + path.join(__dirname, '../../controller.html');
function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); }
(async function () {
  var b = await chromium.launch();
  async function open(size, before) {
    var p = await (await b.newContext({ viewport: { width: size[0], height: size[1] }, hasTouch: true })).newPage();
    p.on('pageerror', function (e) { bad++; console.log('ERROR', e.stack); });
    await p.addInitScript(function () {
      window.TEST = []; navigator.getGamepads = function () { return TEST; };
      window.PAD = function (mapping) { var g = { id: '8BitDo Pro 2 Extended Gamepad', index: 0, connected: true, mapping: mapping, axes: [0, 0, 0, 0], buttons: [] }; for (var i = 0; i < 17; i++) g.buttons.push({ pressed: false, value: 0 }); return g; };
    });
    if (before) await p.addInitScript(before);
    await p.goto(url); await p.waitForTimeout(200); return p;
  }
  async function says(p, words, name) { await p.waitForTimeout(100); var t = await p.locator('#verdict').textContent(); check(words.test(t), name + ': ' + t); }
  for (var size of [[820, 1180], [1180, 820], [320, 568], [568, 320], [1280, 800]]) {
    var n = size.join('×') + ' ', p = await open(size);
    await says(p, /^No controller yet\. Tap/, n + 'before a tap');
    await p.touchscreen.tap(300, size[1] - 5); await says(p, /nothing is reaching/, n + 'after a tap');
    await p.keyboard.press('KeyK'); await says(p, /keyboard/, n + 'a key');
    await p.evaluate(function () { TEST = [null, null, null, null]; TEST[0] = PAD('standard'); }); await says(p, /sees a controller/, n + 'found');
    await p.evaluate(function () { TEST[0].buttons[0] = { pressed: true, value: 1 }; }); await says(p, /should work in our games/, n + 'pressed');
    check(await p.locator('.lamps .on').count() === 1, n + 'the button lights up');
    await p.evaluate(function () { TEST[0].buttons[0] = { pressed: false, value: 0 }; TEST[0].axes = [-1, 0.5, 0, 0]; }); await p.waitForTimeout(100);
    check(await p.locator('.lamps .seen').count() === 1, n + 'and is remembered');
    var r = await p.evaluate(function () { return CONTROLLER_TEST.report(); }); check(/8BitDo Pro 2.*worked: 0 .*-1\.00 to 0\.00/.test(r), n + 'the report has it all');
    check(await p.evaluate(function () { return document.documentElement.scrollWidth <= innerWidth && [].every.call(document.querySelectorAll('main *'), function (e) { return e.getBoundingClientRect().right <= innerWidth + 1; }); }), n + 'fits');
    if (out) await p.screenshot({ path: path.join(out, size.join('x') + '.png'), fullPage: true });
    await p.evaluate(function () { TEST[0].mapping = ''; }); await says(p, /unusual layout/, n + 'an odd layout');
    await p.evaluate(function () { TEST[0].mapping = 'standard'; document.hasFocus = function () { return false; }; }); await says(p, /isn’t in front/, n + 'no focus');
    await p.evaluate(function () { TEST = []; }); await p.waitForTimeout(100); check(!await p.locator('.one').count(), n + 'unplugged'); await p.context().close();
  }
  p = await open([820, 1180], function () { navigator.getGamepads = function () { throw new Error('blocked here'); }; }); await says(p, /refused.*blocked here/, 'blocked');
  p = await open([820, 1180], function () { Object.defineProperty(navigator, 'getGamepads', { value: undefined }); }); await says(p, /can’t read/, 'not offered');
  console.log(bad ? bad + ' problems' : 'all ok'); await b.close(); process.exit(bad ? 1 : 0);
})();
