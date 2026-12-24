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
  // The driver sees a copy of the controls. What it does to them becomes key presses or touches on the page's own buttons, once per step.
  await p.evaluate(function (phone) {
    var G = window.WINCH_GAME, real = G.sim(), want = { gas: 0, reel: 0 }, down = {}, CODE = { gas: 'ArrowRight', brake: 'KeyA', in: 'ArrowUp', out: 'KeyS' }, $ = function (id) { return document.getElementById(id); };
    window.MISSED = [];
    function key(type, code) { document.getElementById('view').dispatchEvent(new KeyboardEvent(type, { code: code, bubbles: true, cancelable: true })); }
    function finger(el, type, x, y, id) { el.dispatchEvent(new PointerEvent(type, { pointerId: id || 1, pointerType: phone ? 'touch' : 'mouse', button: 0, clientX: x, clientY: y, bubbles: true, cancelable: true })); }
    function hold(id, on) {
      if (!!down[id] === !!on) return; down[id] = on;
      if (phone) finger($(id), on ? 'pointerdown' : 'pointerup', 0, 0, { gas: 11, brake: 12, in: 13, out: 14 }[id]); else key(on ? 'keydown' : 'keyup', CODE[id]);
    }
    function none() { for (var k in down) hold(k, false); }
    var face = Object.create(real, { input: { value: want } });
    ['trucks', 'cables', 'over', 'time', 'active'].forEach(function (k) { Object.defineProperty(face, k, { get: function () { return real[k]; }, set: function () {} }); });
    face.pick = function (i) { if (i === real.active) return; none(); if (phone) $('trucks').children[i].click(); else key('keydown', 'Digit' + (i + 1)); if (real.active !== i) window.MISSED.push('truck ' + i); };
    face.attach = function (t) {
      none();
      var at = G.on(t.at[0], t.at[1]), k = function (o) { return o.tree + ' ' + o.truck; }, open = document.elementFromPoint(at[0], at[1]) === $('view');
      if (open && G.targets().some(function (o) { return k(o) === k(t); })) { finger($('view'), 'pointerdown', at[0], at[1]); finger($('view'), 'pointerup', at[0], at[1]); window.RINGS = (window.RINGS || 0) + 1; }
      else { for (var n = 0; n < 8 && !document.querySelector('#hook[data-at="' + k(t) + '"]'); n++) key('keydown', 'KeyX'); if (phone) $('hook').click(); else key('keydown', 'Space'); }
      if (!real.cable()) window.MISSED.push('hook ' + k(t) + ' at ' + at.map(Math.round) + ' reach ' + G.targets().map(k) + ' off ' + $('hook').disabled);
    };
    face.detach = function () { if (!real.cable()) return; none(); if (phone) $('hook').click(); else key('keydown', 'Space'); if (real.cable()) window.MISSED.push('unhook'); };
    face.rewind = function () {};
    var bot = window.BOT = new window.WINCH_BOT(face);
    G.speed = 5;
    G.each = function () { if (real.over) { none(); return; } want.gas = want.gas; bot.think(); hold('gas', want.gas > 0); hold('brake', want.gas < 0); hold('in', want.reel > 0); hold('out', want.reel < 0); };
  }, phone);
  var end = Date.now() + 90000, nextShot = 4, s;
  while (Date.now() < end) {
    s = await p.evaluate(function () { return { state: window.WINCH_GAME.state(), time: window.WINCH_GAME.sim().time }; });
    if (s.state === 'over') break;
    if (s.state === 'rolled') { await snap('rolled'); await fits('rolled'); await p.waitForTimeout(550); if (phone) await p.tap('#main'); else await p.keyboard.press('Space'); await p.evaluate('BOT.fresh(), BOT.rewinds++'); continue; }
    if (s.time > nextShot) { nextShot = s.time + 12; await snap('play'); await fits('playing at ' + s.time.toFixed(0) + ' s'); }
    await p.waitForTimeout(60);
  }
  var odd = await p.evaluate('MISSED'); check(!odd.length, 'every hook and switch worked, ' + await p.evaluate('window.RINGS || 0') + ' by ring' + (odd.length ? ': ' + odd.slice(0, 5).join(', ') : ''));
  s = await p.evaluate(function () { var s = window.WINCH_GAME.sim(); return { state: window.WINCH_GAME.state(), time: s.time, score: s.result().score, rewinds: s.rewinds, note: document.getElementById('note').textContent, log: window.BOT.log }; });
  check(s.state === 'over', 'finished in ' + s.time.toFixed(0) + ' s with ' + s.score + ' points, ' + s.rewinds + ' rewinds'); if (s.state !== 'over') console.log(s.log.slice(-12).join('\n'), JSON.stringify(await p.evaluate(function () { var b = window.BOT; return [b.stage, b.mode, b.fetch, b.leap, b.called, b.runup, b.stops, b.s.trucks.map(function (t) { return t.body.x; })]; })));
  await p.waitForTimeout(500); await snap('end'); await fits('end');
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  check(await p.evaluate(function () { return window.WINCH_GAME.state() === 'over' && !document.getElementById('panel').hidden; }), 'Escape stays on the end screen');
  await b.close();
  process.exitCode = bad ? 1 : 0;
})();
