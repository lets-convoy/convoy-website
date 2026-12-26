// Plays Last Light with a pretend controller. node games/last-light/tests/pad.js [folder for pictures]
var path = require('path'), chromium = require('playwright').chromium, out = process.argv[2], bad = 0;
var url = 'file://' + path.join(__dirname, '../index.html'), XBOX = 'Xbox Wireless Controller (Vendor: 045e)', SONY = 'DualSense Wireless Controller (Vendor: 054c)', SWITCH = 'Pro Controller (Vendor: 057e)';
function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); }
(async function () {
  var b = await chromium.launch();
  async function open(w, h, phone, id, holding) {
    var c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: phone, isMobile: phone }), p = await c.newPage();
    p.on('pageerror', function (e) { bad++; console.log('ERROR', e.stack); });
    await p.addInitScript(function (a) {
      var g = window.TEST = { id: a[0], index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: [] };
      for (var i = 0; i < 17; i++) g.buttons.push({ pressed: false, value: 0 });
      if (a[1]) g.buttons[0] = { pressed: true, value: 1 };
      navigator.getGamepads = function () { return [g, null, null, null]; };
    }, [id, holding]);
    await p.goto(url); await p.waitForTimeout(700); return p;
  }
  function set(p, i, on) { return p.evaluate(function (a) { TEST.buttons[a[0]] = { pressed: a[1], value: +a[1] }; }, [i, on]); }
  async function hit(p, i) { await set(p, i, true); await p.waitForTimeout(80); await set(p, i, false); await p.waitForTimeout(80); }
  async function lean(p, x, y) { await p.evaluate(function (a) { TEST.axes = [a[0], a[1], 0, 0]; }, [x, y]); await p.waitForTimeout(120); }
  async function flick(p, x, y) { await lean(p, x, y); await lean(p, 0, 0); }
  function state(p) { return p.evaluate(function () { return LIGHT_GAME.state(); }); }
  function me(p) { return p.evaluate(function () { var s = LIGHT_GAME.sim(), m = s.me; return { angle: m.angle, speed: m.speed, lights: s.lights, horn: s.hornRest, picks: Object.keys(s.levels).reduce(function (n, k) { return n + s.levels[k]; }, 0) }; }); }
  function on(p) { return p.evaluate(function () { var a = document.activeElement; return a.id || (a.parentNode.id === 'picks' ? 'pick' + [].indexOf.call(a.parentNode.children, a) : a.textContent); }); }
  function snap(p, n) { return out ? p.screenshot({ path: path.join(out, 'pad-' + n + '.png') }) : null; }
  // Brings trucks to the edge of camp, already on the rope.
  function deliver(p, n) { return p.evaluate(function (n) { var s = LIGHT_GAME.sim(), m = s.me, k = 0; m.x = 260; m.y = 0; m.angle = Math.PI; m.vx = m.vy = 0; s.trucks.forEach(function (t) { if (t.state !== 'stuck' || k >= n) return; t.state = 'towed'; t.rope = 26; t.x = 340 + k++ * 80; t.y = 0; t.angle = Math.PI; s.towed.push(t); }); }, n); }
  function until(p, want) { return p.waitForFunction(function (w) { return LIGHT_GAME.state() === w; }, want, { timeout: 15000 }).then(function () { return true; }, function () { return false; }); }
  // Presses A every few frames until a while after a panel opens.
  function mash(p, want) {
    return p.evaluate(function (want) { return new Promise(function (done) { var n = 0, at = 0, t = setInterval(function () { n++; TEST.buttons[0] = { pressed: n % 4 < 2, value: 0 }; if (!at && LIGHT_GAME.state() === want) at = n; if (at && n > at + 60 || n > 900) { clearInterval(t); TEST.buttons[0] = { pressed: false, value: 0 }; done(LIGHT_GAME.state()); } }, 35); }); }, want);
  }
  // Anything off the screen, too small, cut short or covered.
  async function neat(p, n) {
    var list = await p.evaluate(function () {
      var bad = [], boxes = [], P = document.getElementById('panel');
      document.querySelectorAll('#game *').forEach(function (e) {
        var r = e.getBoundingClientRect(), s = getComputedStyle(e), n = e.id || e.tagName + ' ' + e.textContent.slice(0, 12);
        if (!r.width || s.visibility === 'hidden' || e.closest('svg') || /^(need|fuel)$/.test(e.id)) return;
        if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1) bad.push(n + ' is off the screen');
        if (/^(BUTTON|A)$/.test(e.tagName) && Math.min(r.width, r.height) < 43.5) bad.push(n + ' is small');
        if (s.display !== 'inline' && e.scrollWidth > e.clientWidth + 1) bad.push(n + ' is cut short');
      });
      if (!P.hidden && P.scrollHeight > P.clientHeight + 1) bad.push('the panel scrolls');
      ['.fuel', '.buttons', '#banner', '#tip', '.acts'].forEach(function (q) { var e = document.querySelector(q), r = e.getBoundingClientRect(); if (!r.width || getComputedStyle(e).visibility === 'hidden') return; boxes.forEach(function (o) { if (r.left < o.r.right - 1 && r.right > o.r.left + 1 && r.top < o.r.bottom - 1 && r.bottom > o.r.top + 1) bad.push(q + ' covers ' + o.q); }); boxes.push({ q: q, r: r }); });
      return bad;
    });
    check(!list.length, n + ' fits ' + list.slice(0, 5).join('; '));
  }

  var p = await open(1280, 800, false, XBOX, true), m, i, seen;
  check(await state(p) === 'menu', 'A still held from the front page doesn’t start the game'); await set(p, 0, false);
  await flick(p, 0.15, 0.12); await p.keyboard.press('Shift'); check(!await p.locator('.using-pad').count(), 'a worn stick changes nothing');
  await flick(p, 1, 0); check(await on(p) === 'All games', 'the stick reaches All games'); await snap(p, 'menu'); await flick(p, -1, 0);
  await hit(p, 0); check(await state(p) === 'playing', 'A starts');
  await p.waitForTimeout(700); check(/left stick/.test(await p.locator('#tip').textContent()), 'the first tip names the stick'); await snap(p, 'start');
  await lean(p, 0, 1); await p.waitForTimeout(1500); m = await me(p); check(Math.abs(m.angle - Math.PI / 2) < 0.4 && m.speed > 80, 'the truck goes the way the stick points'); var full = m.speed;
  await lean(p, 0, 0.5); await p.waitForTimeout(1500); m = await me(p); check(m.speed > 20 && m.speed < full * 0.8, 'half way is slower: ' + Math.round(m.speed) + ' of ' + Math.round(full));
  await lean(p, 0.12, -0.1); await p.waitForTimeout(1500); check(Math.abs((await me(p)).speed) < 25, 'letting go stops');
  await set(p, 1, true); await p.waitForTimeout(700); check((await me(p)).speed < -30, 'B backs up'); await set(p, 1, false);
  await set(p, 7, true); await p.waitForTimeout(1200); check((await me(p)).speed > 60, 'the right trigger drives straight on'); await set(p, 7, false);
  await hit(p, 2); check(!(await me(p)).lights, 'X turns the lights off'); await hit(p, 2); await hit(p, 0); check((await me(p)).horn > 0, 'A honks');
  await hit(p, 8); check(await p.locator('#mute[aria-pressed=true]').count(), 'View mutes'); await hit(p, 8);

  await lean(p, 0, 1); await hit(p, 9); await lean(p, 1, 0); await p.waitForTimeout(600); check(await state(p) === 'paused' && await on(p) === 'again', 'Menu pauses, and a held stick doesn’t move the choice'); await lean(p, 0, 0); await snap(p, 'paused');
  seen = {}; for (i = 0; i < 4; i++) { seen[await on(p)] = 1; await flick(p, i === 2 ? 0 : 1, i === 2 ? 1 : 0); } check(seen.again && seen.restart && seen.volume && seen['All games'], 'the stick reaches every button');
  await hit(p, 1); check(await state(p) === 'playing', 'B carries on'); await hit(p, 9); await hit(p, 9); check(await state(p) === 'playing', 'so does Menu');
  await p.keyboard.press('KeyL'); check(!await p.locator('.using-pad').count() && await p.locator('#honk .key').isVisible(), 'a key brings the keyboard’s words back'); await p.keyboard.press('KeyL');
  await hit(p, 5); check(await p.locator('#honk .pad').textContent() === 'A', 'and the controller its own');
  await p.evaluate(function () { window.dispatchEvent(new Event('gamepaddisconnected')); }); check(await state(p) === 'paused', 'pulling the controller out pauses'); await hit(p, 0);

  // Two trucks home at once, with the stick held and A mashed as the choice appears.
  await deliver(p, 2); await lean(p, -1, 0); check(await mash(p, 'choosing') === 'choosing' && (await me(p)).picks === 0, 'mashing doesn’t choose an upgrade');
  await lean(p, 0, 1); await p.waitForTimeout(600); check(await on(p) === 'pick0', 'nor does a held stick'); await lean(p, 0, 0); await snap(p, 'choose');
  await flick(p, 1, 0); check(await on(p) === 'pick1', 'the stick moves between upgrades'); await p.waitForTimeout(500); await hit(p, 0); check((await me(p)).picks === 1 && await state(p) === 'choosing', 'A picks one, and the second is offered');
  await p.waitForTimeout(700); await hit(p, 0); check((await me(p)).picks === 2 && await state(p) === 'playing', 'then it’s back to driving');

  // Winning, then the next night.
  await p.evaluate(function () { var s = LIGHT_GAME.sim(), left = s.trucks.filter(function (t) { return t.state === 'stuck'; }); left.slice(1).forEach(function (t) { t.state = 'home'; t.parked = 1; t.slot = [0, 1, 2, 3, 4, 5, 6, 7].filter(function (i) { return !s.trucks.some(function (o) { return o.slot === i; }); })[0]; var a = (t.slot + 0.5) / 8 * 6.2832; t.x = Math.cos(a) * 150; t.y = Math.sin(a) * 150; t.angle = a; s.delivered++; s.home++; }); });
  await deliver(p, 1); await lean(p, -1, 0); check(await mash(p, 'over') === 'over', 'mashing doesn’t skip the end screen'); await lean(p, 0, 0); await p.waitForTimeout(600); await snap(p, 'won');
  seen = {}; for (i = 0; i < 3; i++) { seen[await on(p)] = 1; await flick(p, 1, 0); } await flick(p, 0, 1); seen[await on(p)] = 1; await flick(p, -1, 0); seen[await on(p)] = 1; await flick(p, 1, 0); seen[await on(p)] = 1;
  check(seen.more && seen.again && seen['All games'] && seen['share-text'] && seen['share-picture'], 'the stick reaches everything on it: ' + Object.keys(seen).join(', '));
  await hit(p, 1); check(await state(p) === 'over', 'B leaves it alone'); await flick(p, 0, -1); while (await on(p) !== 'more' && i++ < 9) await flick(p, -1, 0);
  await hit(p, 0); check(await state(p) === 'playing' && await p.evaluate(function () { return LIGHT_GAME.sim().night; }) === 2, 'A drives into the next night');
  // Losing, then again.
  await p.evaluate(function () { var s = LIGHT_GAME.sim(); s.me.x = 1500; s.fuel = 0.1; }); await lean(p, 1, 0); check(await mash(p, 'over') === 'over', 'nor when the fuel runs out'); await lean(p, 0, 0); await p.waitForTimeout(600); await snap(p, 'lost'); await hit(p, 0); check(await state(p) === 'playing', 'A plays again');
  await p.context().close();

  // Other makers' names, on every size of screen.
  for (var s of [[320, 568, 1], [375, 667, 1], [390, 844, 1], [568, 320, 1], [844, 390, 1], [768, 1024, 1], [1920, 1080, 0]]) {
    var n = s[0] + '×' + s[1]; p = await open(s[0], s[1], !!s[2], s[2] ? SWITCH : SONY);
    await p.evaluate(function () { localStorage.setItem('last-light-best', 1284550); }); await p.reload(); await p.waitForTimeout(700);
    await hit(p, 5); await neat(p, n + ' menu'); await snap(p, s[0] + '-menu'); await hit(p, 0); await p.waitForTimeout(900); await neat(p, n + ' driving'); await snap(p, s[0] + '-drive');
    check(await p.locator('#honk .pad').innerText() === (s[2] ? 'B' : '✕') && await p.locator('#lights .pad').innerText() === (s[2] ? 'Y' : '□'), n + ' names the right buttons');
    if (s[2]) { await p.touchscreen.tap(s[0] / 2, s[1] / 2); check(!await p.locator('#honk .pad').isVisible() && !await p.locator('#honk .key').isVisible(), n + ' a finger puts the names away'); }
    await hit(p, 9); await neat(p, n + ' paused'); await snap(p, s[0] + '-paused'); await hit(p, 9);
    await deliver(p, 1); await lean(p, -1, 0); check(await until(p, 'choosing'), n + ' brings one home'); await lean(p, 0, 0); await p.waitForTimeout(700); await neat(p, n + ' upgrades'); await snap(p, s[0] + '-choose'); await hit(p, 0);
    // The tank is held empty, since a stray can or the gas station would fill it.
    await p.evaluate(function () { var s = LIGHT_GAME.sim(); s.score = 284550; s.me.x = 1500; var t = setInterval(function () { s.fuel = Math.min(s.fuel, 0.1); if (s.state !== 'driving') clearInterval(t); }, 30); }); await lean(p, 1, 0); check(await until(p, 'over'), n + ' runs dry'); await lean(p, 0, 0); await p.waitForTimeout(700); await neat(p, n + ' end screen'); await snap(p, s[0] + '-end');
    await p.context().close();
  }
  // The High scores button on the end screen, with a pretend server.
  for (var z of [[1106, 829, 1], [390, 844, 1], [320, 568, 1], [568, 320, 1], [1280, 800, 0]]) {
    var w = z[0] + '×' + z[1]; p = await open(z[0], z[1], !!z[2], XBOX);
    await p.evaluate(function () { CONVOY_SERVER.on = true; CONVOY_SERVER.known = function () { return true; }; CONVOY_SERVER.ask = function (how, where) { return Promise.resolve(where === '/runs' ? { run: 'test' } : { game: 'Last Light', kind: 'points', watched: [], offline: [] }); }; });
    await hit(p, 0); await p.evaluate(function () { var s = LIGHT_GAME.sim(); s.score = 284550; s.me.x = 1500; var t = setInterval(function () { s.fuel = Math.min(s.fuel, 0.1); if (s.state !== 'driving') clearInterval(t); }, 30); });
    await lean(p, 1, 0); check(await until(p, 'over'), w + ' ends'); await lean(p, 0, 0); await p.waitForTimeout(700);
    var paint = await p.evaluate(function () { return [getComputedStyle(document.getElementById('scores-open')).color, getComputedStyle(document.getElementById('panel')).backgroundColor]; });
    check(await p.locator('#scores-open').isVisible() && paint[0] !== paint[1], w + ' High scores can be read: ' + paint.join(' on ')); await neat(p, w + ' with High scores'); await snap(p, z[0] + '-scores');
    await p.locator('#scores-open').click(); check(await p.locator('.scores[open]').count(), w + ' and opens'); await p.waitForTimeout(200); await snap(p, z[0] + '-scores-open'); await p.context().close();
  }
  console.log(bad ? bad + ' problems' : 'all ok'); await b.close(); process.exit(bad ? 1 : 0);
})();
