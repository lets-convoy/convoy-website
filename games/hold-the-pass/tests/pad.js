// Plays the real page with a pretend controller. node tests/pad.js [folder for pictures]
var chromium = require('playwright').chromium, path = require('path'), out = process.argv[2], fails = 0;
var url = 'file://' + path.join(__dirname, '../index.html');
function check(ok, words) { if (!ok) fails++; console.log(ok ? 'ok   ' : 'FAIL ', words); }

(async function () {
  var browser = await chromium.launch();
  async function open(w, h, id, phone) {
    var c = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: !!phone, isMobile: !!phone }), p = await c.newPage();
    p.on('pageerror', function (e) { check(false, 'no page error: ' + e.message); });
    await p.goto(url); await p.waitForTimeout(300);
    await p.evaluate(function (id) {
      window.PAD = { id: id, index: 0, connected: true, axes: [0.1, -0.12, 0, 0], buttons: [] };
      for (var i = 0; i < 17; i++) PAD.buttons.push({ pressed: false, value: 0 });
      navigator.getGamepads = function () { return [window.PAD, null]; };
    }, id);
    await p.waitForTimeout(150);
    p.hit = async function (i, wait) { for (var on of [true, false]) { await p.evaluate(function (a) { PAD.buttons[a[0]].pressed = a[1]; }, [i, on]); await p.waitForTimeout(wait || 70); } };
    p.lean = async function (x, y, time) { await p.evaluate(function (a) { PAD.axes = a; }, [x, y, 0, 0]); await p.waitForTimeout(time || 90); if (time !== 0) await p.evaluate(function () { PAD.axes = [0.1, -0.12, 0, 0]; }); await p.waitForTimeout(70); };
    p.now = function () {
      return p.evaluate(function () {
        var g = PASS_GAME, s = g.sim(), t = function (id) { return document.getElementById(id); }, on = document.querySelector('#tools [aria-pressed="true"]');
        return { spot: g.spot(), state: g.state(), tool: on ? on.dataset.kind : '', board: Object.keys(s.board).filter(function (c) { return !s.board[c].fixed; }).map(Number), level: s.board[g.spot()] && s.board[g.spot()].level,
          wave: s.wave, running: s.running, power: s.power, title: t('title').textContent, tip: t('tip').textContent, keys: t('keys').textContent, focus: document.activeElement.id || document.activeElement.textContent, pad: t('game').classList.contains('pad'), fast: t('fast').textContent, upgrade: !t('upgrade').hidden };
      });
    };
    return p;
  }
  // Every label must fit its button, and every button the screen.
  function tight(p) {
    return p.evaluate(function () {
      return [].filter.call(document.querySelectorAll('#tools button, .go button, .buttons button, #upgrade, #remove, #info, #panel button, #panel a'), function (e) {
        var r = e.getBoundingClientRect(); if (!r.width || getComputedStyle(e).visibility === 'hidden') return false;
        return e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1 || r.left < 0 || r.right > innerWidth + 0.5 || !e.closest('#panel') && r.bottom > innerHeight + 0.5;
      }).map(function (e) { return (e.id || e.textContent) + ' ' + e.scrollWidth + '/' + e.clientWidth + ' ' + e.scrollHeight + '/' + e.clientHeight; }).concat(function () {
        // Nothing covers the piece's name or spills out of its box.
        var box = function (id) { return document.getElementById(id).getBoundingClientRect(); }, info = box('info'), range = document.createRange(), bad = [];
        if (document.getElementById('upgrade').hidden) return bad;
        range.selectNodeContents(document.getElementById('tip')); var words = range.getBoundingClientRect();
        ['upgrade', 'remove'].forEach(function (id) {
          var r = box(id); if (r.left < words.right - 1 && r.right > words.left && r.top < words.bottom - 1 && r.bottom > words.top) bad.push(id + ' covers the name');
          if (r.left < info.left || r.right > info.right || r.bottom > info.bottom) bad.push(id + ' leaves its box');
        });
        var under = box('rumble'); if (info.bottom > under.top && info.right > under.left && info.top < under.bottom) bad.push('the box covers rumble');
        return bad;
      }()).join(', ');
    });
  }

  var p = await open(1280, 720, 'Xbox Wireless Controller (Vendor: 045e)'), a, b;
  await p.waitForTimeout(300); check(!(await p.now()).pad, 'a worn stick at rest changes nothing');
  await p.lean(0, -1); a = await p.now(); check(a.pad && /LB/.test(a.keys) && /Mountain|Mesa|Ophir|Winter/.test(a.focus), 'up from Start reaches the mountains: ' + a.focus);
  await p.lean(0, 1); check((await p.now()).focus === 'again', 'and down comes back');
  if (out) await p.screenshot({ path: out + '/pad-menu.png' });
  await p.hit(0); a = await p.now(); check(a.state === 'playing' && !a.board.length, 'A starts, and places nothing');
  await p.lean(1, 0); await p.lean(0.7, -0.7); a = await p.now(); check(a.spot === 31, 'the stick aims where it points: ' + a.spot);
  await p.hit(12); check((await p.now()).spot === 30, 'the arrows match the keyboard');
  await p.lean(0.35, 0.3); check((await p.now()).spot === 30, 'a nudge moves nothing');
  await p.hit(5); await p.hit(5); a = await p.now(); check(a.tool === 'weed', 'RB changes the piece: ' + a.tool); await p.hit(4); await p.hit(5);
  await p.hit(0); b = await p.now(); check(b.board.indexOf(b.spot) >= 0 && b.power === a.power - 30 && b.upgrade, 'A places it, and its buttons show: ' + b.tip);
  if (out) await p.screenshot({ path: out + '/pad-piece.png' });
  await p.hit(0); await p.hit(0); check((await p.now()).power === b.power, 'more presses of A spend nothing');
  await p.evaluate(function () { PASS_GAME.sim().power = 500; });
  await p.hit(2); check((await p.now()).level === 2, 'X upgrades');
  await p.lean(0, 1); check(!(await p.now()).upgrade, 'moving off puts its buttons away'); await p.lean(0, -1); check((await p.now()).upgrade, 'and moving back brings them out');
  await p.hit(3); check(!(await p.now()).board.length, 'Y removes');
  await p.hit(1); check(!(await p.now()).tool, 'B puts the piece away'); await p.hit(4); check((await p.now()).tool === 'storm', 'LB starts from the end');
  await p.lean(-1, 0, 2500); a = await p.now(); await p.lean(-1, 0); check(a.spot === 72 && (await p.now()).spot === 72, 'holding the stick runs to the corner and stops: ' + a.spot);
  await p.hit(8); check((await p.now()).fast === '2×', 'View changes the speed'); await p.hit(8);
  await p.hit(7); a = await p.now(); check(a.running && a.wave === 1, 'RT sends the convoy');
  await p.evaluate(function () { PASS_GAME.sim().rumble = 1; }); await p.waitForTimeout(60); await p.hit(6); check(await p.evaluate(function () { return PASS_GAME.sim().rumble < 0.5; }), 'LT rumbles');
  await p.evaluate(function () { PAD.axes = [0, 1, 0, 0]; }); await p.waitForTimeout(60); await p.hit(9); await p.waitForTimeout(700); a = await p.now(); check(a.state === 'paused' && a.focus === 'again', 'Menu pauses, and a held stick leaves the choice alone');
  await p.lean(0, 0); await p.hit(9); check((await p.now()).state === 'playing', 'Menu carries on'); await p.hit(9);
  var seen = {}; for (var d of [[1, 0], [1, 0], [0, -1], [0, -1], [-1, 0], [0, 1], [0, 1], [1, 0]]) { seen[(await p.now()).focus] = 1; await p.lean(d[0], d[1]); }
  seen = Object.keys(seen).join(', '); check(/again/.test(seen) && /restart/.test(seen) && /All games/.test(seen), 'reaches every pause button: ' + seen);
  await p.hit(1); check((await p.now()).state === 'playing', 'B carries on too');
  await p.keyboard.press('KeyF'); await p.keyboard.press('KeyF'); check(!(await p.now()).pad, 'touching the keyboard brings its words back'); await p.hit(5); check((await p.now()).pad, 'and the controller its own');
  await p.evaluate(function () { var e = new Event('gamepaddisconnected'); e.gamepad = PAD; window.PAD = null; window.dispatchEvent(e); }); check((await p.now()).state === 'paused', 'pulling the controller out pauses');
  await p.context().close();

  // The front page opens games with A, which may still be down.
  var c = await browser.newContext(); p = await c.newPage();
  await p.addInitScript(function () { var g = { id: 'Xbox', index: 0, connected: true, axes: [0, 0], buttons: [{ pressed: true, value: 1 }] }; navigator.getGamepads = function () { return [g]; }; });
  await p.goto(url); await p.waitForTimeout(1500); check(await p.evaluate(function () { return PASS_GAME.state(); }) === 'menu', 'a button held from the front page doesn’t start the game'); await c.close();

  // Losing while hammering A, then what the end screen offers.
  p = await open(1280, 720, 'Wireless Controller (Vendor: 054c)'); await p.hit(0); check(/L1/.test((await p.now()).keys), 'PlayStation names');
  await p.evaluate(function () { var s = PASS_GAME.sim(); s.flags = 9; s.send(); window.HAMMER = setInterval(function () { PAD.buttons[0].pressed = !PAD.buttons[0].pressed; if (document.getElementById('title').textContent === 'They took the summit' && !window.UNTIL) window.UNTIL = setTimeout(function () { clearInterval(HAMMER); PAD.buttons[0].pressed = false; }, 800); if (!s.over) for (var i = 0; i < 300 && !s.over; i++) s.step(1 / 60); }, 40); });
  await p.waitForTimeout(5000); a = await p.now(); check(a.state === 'over', 'hammering A doesn’t skip the score');
  if (out) await p.screenshot({ path: out + '/pad-end.png' });
  await p.hit(0); check((await p.now()).state === 'playing', 'then A plays again'); await p.context().close();

  // Labels, at every size and with the longest names.
  for (var size of [[1280, 800], [1024, 768], [768, 1024], [390, 844], [844, 390], [320, 568], [568, 320]]) {
    var name = size.join('x'), phone = size[0] < 1000;
    p = await open(size[0], size[1], phone ? 'Wireless Controller (Vendor: 054c)' : 'Pro Controller (Vendor: 057e)', phone);
    await p.lean(0, 1); await p.waitForTimeout(100); b = await tight(p); if (out) await p.screenshot({ path: out + '/pad-' + name + '-menu.png' });
    await p.hit(0); for (var i of [5, 5, 0]) await p.hit(i); if ((await p.now()).board.length < 1) await p.hit(0);
    await p.evaluate(function () { var s = PASS_GAME.sim(); s.power = 9999; s.score = 123456; s.rumble = 1; }); await p.waitForTimeout(5300);
    b += await tight(p); await p.hit(2); await p.waitForTimeout(80); a = await p.now(); b += await tight(p); check(a.upgrade && !b, name + ' everything fits ' + b);
    if (out) await p.screenshot({ path: out + '/pad-' + name + '.png' });
    await p.hit(9); b = await tight(p); check(!b, name + ' pause screen fits ' + b); await p.context().close();
  }
  await browser.close(); console.log(fails ? fails + ' failed' : 'all ok'); process.exit(fails ? 1 : 0);
})();
