// Plays with a pretend controller: node tests/pad.js [folder for pictures]
var chromium = require('playwright').chromium, path = require('path'), out = process.argv[2], bad = 0;
var XBOX = 'Xbox Wireless Controller (Vendor: 045e)', SONY = 'DualSense Wireless Controller (Vendor: 054c)', SWITCH = 'Pro Controller (Vendor: 057e)';
function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); }
(async function () {
  var b = await chromium.launch();
  async function open(w, h, phone, id, holdA) {
    var c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: phone, isMobile: phone }), p = await c.newPage();
    p.on('pageerror', function (e) { bad++; console.log('ERROR', e.stack); });
    await p.addInitScript(function (a) {
      var g = window.PAD = { id: a[0], index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: [] };
      for (var i = 0; i < 17; i++) g.buttons.push({ pressed: false, value: 0 });
      if (a[1]) g.buttons[0] = { pressed: true, value: 1 };
      navigator.getGamepads = function () { return [window.PAD, null, null, null]; };
    }, [id, holdA]);
    await p.goto('file://' + path.join(__dirname, '..', 'index.html')); await p.waitForTimeout(800); return p;
  }
  function set(p, i, v) { return p.evaluate(function (a) { PAD.buttons[a[0]] = { pressed: a[1] > 0.3, value: a[1] }; }, [i, v]); }
  async function hit(p, i) { await set(p, i, 1); await p.waitForTimeout(90); await set(p, i, 0); await p.waitForTimeout(90); }
  async function lean(p, x, y, rx, ry) { await p.evaluate(function (a) { PAD.axes = a; }, [x, y, rx || 0, ry || 0]); await p.waitForTimeout(130); }
  async function flick(p, x, y) { await lean(p, x, y); await lean(p, 0, 0); }
  function on(p) { return p.evaluate(function () { var a = document.activeElement; return a.id || a.textContent; }); }
  function state(p) { return p.evaluate('WINCH_GAME.state()'); }
  function sim(p, what) { return p.evaluate('WINCH_GAME.sim().' + what); }
  function text(p, s) { return p.locator(s).innerText(); }
  function using(p) { return p.locator('.using-pad').count(); }
  function snap(p, n) { return out ? p.screenshot({ path: path.join(out, 'pad-' + n + '.png') }) : null; }
  async function reach(p, moves) { var seen = {}; for (var i = 0; i < moves.length; i++) { seen[await on(p)] = 1; await flick(p, { l: -1, r: 1 }[moves[i]] || 0, { u: -1, d: 1 }[moves[i]] || 0); } seen[await on(p)] = 1; return Object.keys(seen); }

  // Starting.
  var p = await open(1280, 800, false, XBOX, true);
  check(await state(p) === 'menu', 'A still held from the front page doesn’t start the game'); await set(p, 0, 0);
  await lean(p, 0.15, 0.12); check(!await using(p) && /Space hook/.test(await text(p, '#keys')), 'a worn stick changes nothing'); await lean(p, 0, 0);
  await flick(p, 0, -1); check(await using(p) && /RT gas, LT brake and reverse, LB RB switch trucks, A hook.*View mute/.test(await text(p, '#keys')), 'the menu names the Xbox buttons'); await snap(p, 'menu');
  var seen = await reach(p, 'uuulldrrulddl'); check(seen.length === 8, 'the stick reaches all six trails, Start and All games: ' + seen.join(', '));
  await flick(p, 0, -1); await flick(p, 0, -1); var tile = await on(p); await hit(p, 0); check(await on(p) === 'main' && await p.evaluate(function (t) { return document.querySelector('#trails [aria-pressed="true"]').textContent === t; }, tile), 'A picks a trail, then waits on Start');
  await p.evaluate(function () { document.querySelector('#trails button').click(); document.getElementById('main').focus(); });
  await set(p, 7, 1); await set(p, 0, 1); await p.waitForTimeout(500); check(await state(p) === 'playing' && await sim(p, 'input.gas') === 0, 'A starts, and a trigger held since the menu does nothing yet');
  await set(p, 7, 0); await set(p, 0, 0); await p.waitForTimeout(100);
  check(/Hold RT to drive/.test(await text(p, '#tip')), 'the first tip says RT'); await snap(p, 'play');

  // Driving.
  await set(p, 7, 0.05); await p.waitForTimeout(80); check(await sim(p, 'input.gas') === 0, 'a trigger that rests a little off zero does nothing');
  await set(p, 7, 0.25); await p.waitForTimeout(80); check(Math.abs(await sim(p, 'input.gas') - 0.25) < 0.01, 'a light pull is light gas');
  await set(p, 7, 1); await p.waitForTimeout(700); check(await sim(p, 'input.gas') === 1 && await sim(p, 'trucks[WINCH_GAME.sim().active].body.vx') > 1, 'a full pull drives'); await snap(p, 'gas'); await set(p, 7, 0);
  await set(p, 6, 1); await p.waitForTimeout(80); check(await sim(p, 'input.gas') === -1, 'the left trigger brakes'); await set(p, 6, 0);
  await lean(p, -1, 0.1); check(await sim(p, 'input.gas') === -1 && await p.locator('#out.down').count() === 0, 'the stick drives too'); await lean(p, 0, 0);
  var was = await sim(p, 'active'), target; await set(p, 7, 1); await hit(p, 5); check(await sim(p, 'active') === (was + 1) % 3 && await sim(p, 'input.gas') === 0, 'RB switches trucks, and held gas doesn’t carry over'); await set(p, 7, 0);
  target = await p.locator('#hook').getAttribute('data-at'); await hit(p, 2); check(await p.locator('#hook').getAttribute('data-at') !== target, 'X chooses another hook');
  await hit(p, 4); check(await sim(p, 'active') === was, 'LB switches back');
  await hit(p, 0); check(await p.evaluate('!!WINCH_GAME.sim().cable()'), 'A hooks'); await lean(p, 0.1, -1); check(await sim(p, 'input.reel') === 1 && await sim(p, 'input.gas') === 0, 'stick up reels in, and only that'); await snap(p, 'reel');
  await lean(p, 0.7, -0.7); check(await sim(p, 'input.reel') === 1 && await sim(p, 'input.gas') > 0.9, 'up and right reels and drives'); await lean(p, 0, 1); check(await sim(p, 'input.reel') === -1, 'down lets out'); await lean(p, 0, 0);
  await hit(p, 0); check(!await p.evaluate('!!WINCH_GAME.sim().cable()'), 'A unhooks');
  var x = await p.evaluate('WINCH_GAME.cam.x'); await lean(p, 0, 0, 1, 0); await p.waitForTimeout(700); var far = await p.evaluate('WINCH_GAME.cam.x'); await lean(p, 0, 0); await p.waitForTimeout(1300); check(far > x + 3 && Math.abs(await p.evaluate('WINCH_GAME.cam.x') - x) < 1.5, 'the right stick looks around and comes back');
  var n = await sim(p, 'rewinds'); await hit(p, 3); check(await sim(p, 'rewinds') === n + 1, 'Y rewinds');
  await hit(p, 8); check(await p.locator('#mute[aria-pressed="true"]').count() === 1, 'View mutes'); await hit(p, 8);

  // Pausing.
  await lean(p, 0, 1); await hit(p, 9); await p.waitForTimeout(600); check(await state(p) === 'paused' && await on(p) === 'main', 'Menu pauses, and a held stick doesn’t move the choice'); await lean(p, 0, 0); await snap(p, 'paused');
  seen = await reach(p, 'rrrlll'); check(seen.length === 4, 'the stick reaches all four buttons: ' + seen.join(', '));
  await hit(p, 1); check(await state(p) === 'playing', 'B carries on'); await hit(p, 9); await hit(p, 9); check(await state(p) === 'playing', 'so does Menu');
  await hit(p, 9); await hit(p, 0); check(await state(p) === 'playing' && !await p.evaluate('!!WINCH_GAME.sim().cable()'), 'so does A, without hooking anything');
  await p.keyboard.press('ArrowUp'); check(!await using(p) && !/RT|LT|LB|RB/.test(await text(p, 'footer')), 'a key brings the keyboard’s words back'); await flick(p, 0, 1);
  await p.evaluate(function () { window.dispatchEvent(new Event('gamepaddisconnected')); }); check(await state(p) === 'paused', 'pulling the controller out pauses');
  await hit(p, 1);

  // A whole trail. The test driver only decides what to press, and every press goes through the pretend controller.
  await p.addScriptTag({ path: path.join(__dirname, 'bot.js') });
  await p.evaluate(function () {
    document.getElementById('again').click();
    var G = WINCH_GAME, real = G.sim(), want = { gas: 0, reel: 0 }, jobs = [], down = -1, thought = 0, face = Object.create(real, { input: { value: want } }), k = function (o) { return o.tree + ' ' + o.truck; };
    ['trucks', 'cables', 'over', 'time', 'active'].forEach(function (n) { Object.defineProperty(face, n, { get: function () { return real[n]; }, set: function () {} }); });
    // Each job says which button to press next, or -1 once it's done.
    face.pick = function (i) { jobs.push(function () { return real.active === i ? -1 : 5; }); };
    face.attach = function (t) { var tries = 0; jobs.push(function () { return real.cable() || tries++ > 12 ? -1 : document.getElementById('hook').dataset.at === k(t) ? 0 : 2; }); };
    face.detach = function () { jobs.push(function () { return real.cable() ? 0 : -1; }); };
    face.rewind = function () {};
    var bot = window.BOT = new WINCH_BOT(face);
    G.speed = 3;
    function button(i, on) { PAD.buttons[i] = { pressed: on, value: +on }; }
    window.DRIVER = function () {
      if (real.over || G.state() !== 'playing') return;
      if (down >= 0) { button(down, false); down = -1; }
      else {
        while (jobs.length && (down = jobs[0]()) < 0) { jobs.shift(); if (!jobs.length) bot.mark = [real.time, real.trucks[real.active].body.x]; }
        if (down >= 0) { button(down, true); want.gas = want.reel = 0; }
        else while (thought < real.time && !jobs.length) { bot.think(); thought += 1 / 60; }
        if (jobs.length) thought = real.time;
      }
      PAD.axes = [0, jobs.length ? 0 : -want.reel, 0, 0]; button(7, !jobs.length && want.gas > 0); button(6, !jobs.length && want.gas < 0);
    };
    (function frame() { window.DRIVER(); if (!real.over) requestAnimationFrame(frame); else window.MASH = true; })();
  });
  var end = Date.now() + 100000, s;
  while (Date.now() < end && !await p.evaluate('window.MASH')) { if (await state(p) === 'rolled') break; await p.waitForTimeout(60); }
  // Mashes from the moment it's won, well into the end screen.
  await p.evaluate(function () { return new Promise(function (done) { var n = 0, t = setInterval(function () { n++; PAD.buttons[0] = { pressed: n % 2 === 0, value: 0 }; PAD.axes = [0, 0, 0, 0]; if (n > 100) { clearInterval(t); PAD.buttons[0] = { pressed: false, value: 0 }; done(); } }, 40); }); });
  s = await p.evaluate(function () { return [WINCH_GAME.state(), WINCH_GAME.sim().over, Math.round(WINCH_GAME.sim().time)]; });
  check(s[0] === 'over' && s[1] === 'won', 'finishes a whole trail, and mashing doesn’t skip the end screen: ' + s); if (s[1] !== 'won') console.log(await p.evaluate('BOT.log.slice(-30).join("\\n")'));
  await p.evaluate('WINCH_GAME.speed = 1'); await p.waitForTimeout(600); await snap(p, 'end');
  seen = await reach(p, 'rrrlllddrrll'); check(seen.length === 6 && seen.indexOf('view') < 0, 'the stick reaches all six buttons: ' + seen.join(', '));
  await hit(p, 1); check(await state(p) === 'menu', 'B goes back to the trails'); await hit(p, 0); check(await state(p) === 'playing', 'A plays again');

  // Other makers' names on every size of screen.
  for (var i = 0, all = [[320, 568, 1], [568, 320, 1], [390, 844, 1], [844, 390, 1], [768, 1024, 1], [1920, 1080, 0]]; i < all.length; i++) {
    var w = all[i][0], h = all[i][1], id = i % 2 ? SONY : SWITCH, name = w + '×' + h;
    p = await open(w, h, !!all[i][2], id);
    var neat = async function (where) {
      var list = await p.evaluate(function () {
        var list = [], kbds = [].slice.call(document.querySelectorAll('footer kbd'));
        document.querySelectorAll('header *, footer *, #tip, #panel, #panel *').forEach(function (e) {
          var r = e.getBoundingClientRect(), s = getComputedStyle(e), n = e.id || e.textContent.trim().slice(0, 20);
          if (!r.width || s.visibility === 'hidden') return;
          if (r.left < -1 || r.right > innerWidth + 1 || !e.closest('#panel') && (r.top < -1 || r.bottom > innerHeight + 1)) list.push('outside: ' + n);
          if (/^(BUTTON|A|SPAN)$/.test(e.tagName) && e.clientWidth && e.scrollWidth > e.clientWidth + 2) list.push('cut off: ' + n);
        });
        // A badge may not cover the words or the picture beside it.
        kbds.forEach(function (e) {
          var r = e.getBoundingClientRect(), o = e.parentNode.getBoundingClientRect(), word = e.parentNode.querySelector('span');
          if (!r.width || getComputedStyle(e).visibility === 'hidden') return;
          if (r.bottom > o.bottom + 1 || word && word.getBoundingClientRect().bottom > r.top + 2) list.push('badge over ' + e.parentNode.textContent);
        });
        return list;
      });
      check(!list.length, name + ' ' + where + ' fits ' + list.join(', '));
    };
    await flick(p, 0, -1); await neat('menu'); await snap(p, w + '-menu'); await hit(p, 9); await p.waitForTimeout(300);
    check((await text(p, '#tip')).indexOf(i % 2 ? 'Hold R2' : 'Hold ZR') === 0 && (await text(p, '#hook')).indexOf(i % 2 ? '✕' : 'B') > 0 && (await text(p, '#gas')).indexOf(i % 2 ? 'R2' : 'ZR') > 0, name + ' names the right buttons'); await neat('playing');
    await set(p, 7, 1); await p.waitForTimeout(200); await snap(p, w + '-play'); await set(p, 7, 0);
    await hit(p, 9); await neat('paused'); await snap(p, w + '-paused');
    if (all[i][2]) { await hit(p, 9); await p.touchscreen.tap(w / 2, h * 0.45); check(!await using(p) && !await p.locator('footer kbd:visible').count(), name + ' a finger brings the touch words back'); }
    await p.context().close();
  }
  console.log(bad ? bad + ' problems' : 'all ok'); await b.close(); process.exitCode = bad ? 1 : 0;
})();
