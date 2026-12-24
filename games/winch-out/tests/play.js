// Plays the real page in a browser: node tests/play.js <desktop|upright|sideways|small> [trail id] [folder for pictures]
// Every key press and tap goes through the page. The test driver in bot.js only decides what to press.
var chromium = require('playwright').chromium, path = require('path');
var where = process.argv[2] || 'desktop', id = process.argv[3] || 'ledge', out = process.argv[4], phone = where !== 'desktop', bad = 0, shots = 0;
var size = { desktop: [1280, 720], upright: [390, 844], sideways: [844, 390], small: [320, 568] }[where];
(async function () {
  var b = await chromium.launch(), c = await b.newContext({ viewport: { width: size[0], height: size[1] }, hasTouch: phone, isMobile: phone, deviceScaleFactor: 1 }), p = await c.newPage();
  p.on('pageerror', function (e) { bad++; console.log('ERROR', e.stack); });
  p.on('console', function (m) { if (m.type() === 'error') { bad++; console.log('CONSOLE', m.text()); } });
  function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + where + ' ' + id + ': ' + words); }
  async function snap(name) { if (out) await p.screenshot({ path: path.join(out, where + '-' + id + '-' + (++shots) + '-' + name + '.png') }); }
  // Nothing may stick out of the window, and no word may be cut off.
  async function fits(name) {
    var wrong = await p.evaluate(function () {
      var bad = [], W = innerWidth, H = innerHeight;
      document.querySelectorAll('header, header *, footer *, #tip, #panel, #panel *').forEach(function (e) {
        var r = e.getBoundingClientRect(), s = getComputedStyle(e);
        if (!r.width || s.visibility === 'hidden' || e.closest('svg') && e.tagName !== 'svg') return;
        var inPanel = e.closest('#panel') && e.id !== 'panel';
        if (r.left < -1 || r.right > W + 1 || !inPanel && (r.top < -1 || r.bottom > H + 1)) bad.push('outside: ' + (e.id || e.tagName));
        if (/^(BUTTON|A)$/.test(e.tagName) && (r.width < 43.5 || r.height < 43.5)) bad.push('small button: ' + (e.id || e.textContent));
        if (/^(BUTTON|A|B|DIV|SPAN)$/.test(e.tagName) && e.scrollWidth > e.clientWidth + 2 && e.clientWidth) bad.push('cut off: ' + (e.id || e.textContent.trim().slice(0, 20)));
      });
      return bad;
    });
    check(!wrong.length, name + ' fits' + (wrong.length ? ': ' + wrong.join(', ') : ''));
  }
  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await p.waitForTimeout(600); await snap('menu'); await fits('menu');
  var n = await p.evaluate(function (id) { return window.WINCH_TRAILS.findIndex(function (t) { return t.id === id; }); }, id);
  if (phone) { await p.locator('#trails button').nth(n).tap(); await p.tap('#main'); } else { await p.locator('#trails button').nth(n).click(); await p.keyboard.press('Tab'); await p.click('#main'); }
  await p.addScriptTag({ path: path.join(__dirname, 'bot.js') });
  await p.waitForTimeout(300); check(await p.evaluate(function () { return window.WINCH_GAME.state(); }) === 'playing', 'starts');
  await fits('playing');
  // The driver sees a copy of the controls, and what it does to them is turned into real presses.
  await p.evaluate(function () {
    var real = window.WINCH_GAME.sim(), want = window.WANT = { gas: 0, reel: 0, todo: [] };
    var face = Object.create(real, { input: { value: want } });
    face.pick = function (i) { if (i !== real.active) want.todo.push(['pick', i]); };
    face.attach = function (t) { want.todo.push(['hook', t.tree >= 0 ? 't' + t.tree : 'k' + t.truck]); };
    face.detach = function () { if (real.cable()) want.todo.push(['unhook']); };
    face.rewind = function () { want.todo.push(['rewind']); };
    window.WINCH_GAME.speed = 3;
    var bot = window.BOT = new window.WINCH_BOT(face), seen = real.ticks;
    window.THINK = function () { var n = Math.round((real.ticks - seen) / 4); seen = real.ticks; if (!want.todo.length) for (var i = 0; i < Math.max(1, Math.min(n, 12)) && !want.todo.length; i++) bot.think(); return { gas: want.gas, reel: want.reel, todo: want.todo.splice(0), state: window.WINCH_GAME.state(), time: real.time, over: real.over }; };
  });
  var cdp = await c.newCDPSession(p), down = {}, spots = {}, end = Date.now() + 100000, s, stuck = 0, nextShot = 4;
  async function hold(id, on) {
    if (!!down[id] === !!on) return;
    down[id] = on;
    if (!phone) { await p.keyboard[on ? 'down' : 'up']({ gas: 'ArrowRight', brake: 'KeyA', in: 'ArrowUp', out: 'KeyS' }[id]); return; }
    if (!spots[id]) { var r = await p.locator('#' + id).boundingBox(); spots[id] = { x: r.x + r.width / 2, y: r.y + r.height / 2, id: { gas: 1, brake: 2, in: 3, out: 4 }[id] }; }
    var fingers = Object.keys(down).filter(function (k) { return down[k]; }).map(function (k) { return spots[k]; });
    await cdp.send('Input.dispatchTouchEvent', { type: on ? 'touchStart' : fingers.length ? 'touchMove' : 'touchEnd', touchPoints: fingers });
  }
  async function none() { for (var k in down) await hold(k, false); }
  while (Date.now() < end) {
    s = await p.evaluate('THINK()');
    if (s.state === 'over') break;
    if (s.state === 'rolled') { await none(); await snap('rolled'); await fits('rolled'); await p.waitForTimeout(600); if (phone) await p.tap('#main'); else await p.keyboard.press('Space'); await p.evaluate('BOT.fresh(), BOT.rewinds++, WANT.todo.length = 0'); continue; }
    for (var i = 0; i < s.todo.length; i++) {
      var t = s.todo[i]; await none();
      if (t[0] === 'pick') { if (phone) await p.locator('#trucks button').nth(t[1]).tap(); else await p.keyboard.press('Digit' + (t[1] + 1)); }
      else if (t[0] === 'unhook') { if (phone) await p.tap('#hook'); else await p.keyboard.press('Space'); }
      else if (t[0] === 'hook') {
        // Tap or click the ring itself, once the camera has it in view.
        await p.waitForTimeout(350);
        var at = await p.evaluate(function (k) { var G = window.WINCH_GAME, o = G.targets().filter(function (o) { return (o.tree >= 0 ? 't' + o.tree : 'k' + o.truck) === k; })[0]; return o && G.on(o.at[0], o.at[1]); }, t[1]);
        if (at) { if (phone) await p.touchscreen.tap(at[0], at[1]); else await p.mouse.click(at[0], at[1]); }
        var got = await p.evaluate(function () { return !!window.WINCH_GAME.sim().cable(); });
        if (at && !got) { check(false, 'ring at ' + at.map(Math.round) + ' did not hook'); await snap('missed'); await p.keyboard.press('Space'); }
      }
    }
    await hold('gas', s.gas > 0); await hold('brake', s.gas < 0); await hold('in', s.reel > 0); await hold('out', s.reel < 0);
    if (s.time > nextShot) { nextShot += 14; await snap('play'); if (nextShot < 60) await fits('playing'); }
    await p.waitForTimeout(12);
  }
  await none();
  s = await p.evaluate(function () { var s = window.WINCH_GAME.sim(); return { state: window.WINCH_GAME.state(), time: s.time, score: s.result().score, rewinds: s.rewinds, note: document.getElementById('note').textContent, log: window.BOT.log }; });
  check(s.state === 'over', 'finished in ' + s.time.toFixed(0) + ' s with ' + s.score + ' points, ' + s.rewinds + ' rewinds'); if (s.state !== 'over') console.log(s.log.slice(-12).join('\n'), JSON.stringify(await p.evaluate(function () { var b = window.BOT; return [b.stage, b.mode, b.fetch, b.leap, b.called, b.runup, b.stops, b.s.trucks.map(function (t) { return t.body.x; })]; })));
  await p.waitForTimeout(500); await snap('end'); await fits('end');
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  check(await p.evaluate(function () { return window.WINCH_GAME.state() === 'over' && !document.getElementById('panel').hidden; }), 'Escape stays on the end screen');
  await b.close();
  process.exitCode = bad ? 1 : 0;
})();
