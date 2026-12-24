// Plays the real page: node tools/play.js. Needs Playwright with Chromium. Pass a folder to save screenshots in it, and then
// any of keys, drag, tap, pad, panels, sizes and rough to run only those.
// Solves every puzzle with the keyboard, by dragging, by tapping and with a pretend controller, then checks the layout at many sizes.
'use strict';
var chromium = require('playwright').chromium, path = require('path'), SIM = require('../sim.js').TRAIL_SIM, LIST = require('../puzzles.js').TRAIL_PUZZLES;
var URL = 'file://' + path.resolve(__dirname, '../index.html'), out = process.argv[2], only = process.argv.slice(3), bad = 0;
function wrong(what) { bad++; console.log('WRONG  ' + what); }
var KEYS = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'];

async function open(browser, w, h, phone, name, pad, holding) {
  var context = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: !!phone, isMobile: !!phone, permissions: ['clipboard-read', 'clipboard-write'] }), page = await context.newPage();
  page.on('pageerror', function (e) { wrong(name + ' script error: ' + e.message); });
  page.on('console', function (m) { if (m.type() === 'error') wrong(name + ' console: ' + m.text()); });
  if (pad) await page.addInitScript(function (a) {
    var g = window.PAD = { id: a[0], index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: [] };
    for (var i = 0; i < 17; i++) g.buttons.push({ pressed: false, value: 0 });
    if (a[1]) g.buttons[0].pressed = true;
    navigator.getGamepads = function () { return [window.PAD, null, null, null]; };
  }, [pad, !!holding]);
  await page.goto(URL); await page.evaluate(function () { return document.fonts.ready; });
  if (pad && !holding) await page.waitForTimeout(600);
  return page;
}
function get(page) { return page.evaluate(function () { var g = window.TRAIL_GAME.get(); return { at: g.at, state: g.state, s: g.s, moves: g.moves, hints: g.hints, picked: g.picked, driving: g.driving, won: g.won }; }); }
async function until(page, test) { for (var i = 0; i < 200; i++) { var g = await get(page); if (test(g)) return g; await page.waitForTimeout(20); } throw new Error('Waited too long'); }

// One finger or mouse gesture from one place to another, sent the way the browser would.
async function drag(page, cell, d) {
  var p = await page.evaluate(function (c) { return window.TRAIL_GAME.point(c); }, cell), v = SIM.DIRS[d];
  await page.mouse.move(p[0], p[1]); await page.mouse.down(); await page.mouse.move(p[0] + v[0] * 40, p[1] + v[1] * 40, { steps: 3 }); await page.mouse.up();
}
async function tap(page, cell) { var p = await page.evaluate(function (c) { return window.TRAIL_GAME.point(c); }, cell); await page.touchscreen.tap(p[0], p[1]); }

async function solveAll(browser, how, w, h, phone) {
  var page = await open(browser, w, h, phone, how);
  if (how === 'keys') await page.keyboard.press('Space'); else await page.click('#again');
  for (var n = 0; n < LIST.length; n++) {
    var L = SIM.read(LIST[n].rows), s = L.start, moves = SIM.solve(L).moves, g = await until(page, function (g) { return g.state === 'playing' && g.at === n; });
    for (var i = 0; i < moves.length; i++) {
      var t = moves[i][0], d = moves[i][1];
      if (how === 'keys') { await page.keyboard.press(String(t + 1)); await page.keyboard.press(KEYS[d]); }
      else if (how === 'drag') await drag(page, s[t], d);
      else { if ((await get(page)).picked !== t) await tap(page, s[t]); await tap(page, L.next[d][s[t]]); }
      s = SIM.move(L, s, t, d); g = await get(page);
      if (g.s.join() !== s.join() || g.moves !== i + 1) { wrong(how + ', ' + LIST[n].name + ': the page and the rules disagree at move ' + (i + 1)); return page; }
      await page.waitForTimeout(how === 'keys' ? 0 : 30);
    }
    await until(page, function (g) { return g.state === 'over'; });
    if (out && n % 9 === 8) await page.screenshot({ path: out + '/won-' + how + '-' + (n + 1) + '.png' });
    var title = await page.textContent('#title');
    if (title !== (n === LIST.length - 1 ? 'Everyone made camp' : 'Perfect run')) wrong(how + ', ' + LIST[n].name + ': ends with “' + title + '”');
    await page.waitForTimeout(380);
    if (how === 'keys') await page.keyboard.press('Space'); else if (n < LIST.length - 1) await page.click('#again');
  }
  console.log(how + ': all ' + LIST.length + ' solved through the page');
  return page;
}

// The pretend controller.
var XBOX = 'Xbox Wireless Controller (Vendor: 045e)', SONY = 'DualSense Wireless Controller (Vendor: 054c)', SWITCH = 'Pro Controller (Vendor: 057e)', ARROWS = [12, 15, 13, 14];
async function hold(page, i, on) { await page.evaluate(function (a) { window.PAD.buttons[a[0]].pressed = a[1]; }, [i, on]); await page.waitForTimeout(50); }
async function hit(page, i) { await hold(page, i, true); await hold(page, i, false); }
async function lean(page, x, y) { await page.evaluate(function (a) { window.PAD.axes = [a[0], a[1], 0, 0]; }, [x, y]); await page.waitForTimeout(50); }
async function flick(page, d) { await lean(page, SIM.DIRS[d][0], SIM.DIRS[d][1]); await lean(page, 0.12, -0.1); }
function chosen(page) { return page.evaluate(function () { var a = document.activeElement; return a.id || a.textContent; }); }
async function pickWith(page, t) { for (var i = 0; i < 3 && (await get(page)).picked !== t; i++) await hit(page, 0); }

async function padAll(browser) {
  var page = await open(browser, 1280, 800, false, 'pad', XBOX);
  await hit(page, 0);
  for (var n = 0; n < LIST.length; n++) {
    var L = SIM.read(LIST[n].rows), s = L.start, moves = SIM.solve(L).moves; await until(page, function (g) { return g.state === 'playing' && g.at === n; });
    for (var i = 0; i < moves.length; i++) {
      await pickWith(page, moves[i][0]);
      if (i % 2) await hit(page, ARROWS[moves[i][1]]); else await flick(page, moves[i][1]);
      s = SIM.move(L, s, moves[i][0], moves[i][1]); var g = await get(page);
      if (g.s.join() !== s.join() || g.moves !== i + 1) { wrong('pad, ' + LIST[n].name + ': the page and the rules disagree at move ' + (i + 1)); return; }
    }
    // Mash A from the winning drive until well into the end screen.
    for (i = 0; i < 30; i++) await hit(page, 0);
    g = await get(page); if (g.state !== 'over' || g.at !== n) wrong('pad: mashing A skipped the end screen of ' + LIST[n].name);
    await page.waitForTimeout(650); await hit(page, 0);
  }
  if ((await get(page)).state !== 'menu') wrong('pad: the last end screen leads to the list');
  console.log('pad: all ' + LIST.length + ' solved with a controller, ' + 'without touching anything else');
}

async function panels(browser) {
  function is(ok, what) { if (!ok) wrong('panels: ' + what); }
  var page = await open(browser, 1280, 800, false, 'panels', XBOX, true), g, i;
  async function state() { return (await get(page)).state; }
  await page.waitForTimeout(900); is(await state() === 'menu', 'a button held while the page loads started the game'); await hold(page, 0, false);
  is(!await page.locator('.using-pad').count(), 'an untouched controller changed the words'); await lean(page, 0.2, 0.15); is(!await page.locator('.using-pad').count(), 'a worn stick changed the words');
  await lean(page, 0, 0); await flick(page, 2); is(/^1$/.test((await chosen(page)).slice(0, 1)) || /^\d+$/.test(await chosen(page)), 'down reaches the puzzles'); is(/A next truck, B undo, X restart, Y hint, View mute, Menu pause/.test(await page.innerText('#keys')), 'the words name the buttons');
  if (out) await page.screenshot({ path: out + '/pad-menu.png' });
  await flick(page, 2); await flick(page, 1); var want = +(await chosen(page)); is(want > 9, 'the stick reaches the second row'); await hit(page, 0); g = await get(page); is(g.state === 'playing' && g.at === want - 1, 'A starts the chosen puzzle');
  // One push is one drive, however long it's held, and a wobble is nothing.
  await page.evaluate(function () { window.TRAIL_GAME.load(4); }); var L = SIM.read(LIST[4].rows), m = SIM.solve(L).moves[0], v = SIM.DIRS[m[1]];
  await lean(page, v[0] * 0.5, v[1] * 0.5); await lean(page, 0.75, 0.72); await lean(page, 0, 0); is(!(await get(page)).moves, 'a light or slanted push drove');
  await pickWith(page, m[0]); await lean(page, v[0], v[1]); await page.waitForTimeout(1200); is((await get(page)).moves === 1, 'holding the stick drove more than once');
  await lean(page, v[0] * 0.8 + v[1] * 0.6, v[1] * 0.8 + v[0] * 0.6); is((await get(page)).moves === 1, 'a wobble drove');
  // Pausing with the stick held moves nothing, and nor does carrying on.
  await hit(page, 9); is(await state() === 'paused', 'Menu pauses'); await page.waitForTimeout(500); is(await chosen(page) === 'again', 'a held stick moved the choice'); await hit(page, 1); await page.waitForTimeout(200); is(await state() === 'playing' && (await get(page)).moves === 1, 'B carries on, with nothing driven or undone'); await lean(page, 0, 0);
  await hit(page, 9); await hit(page, 9); is(await state() === 'playing', 'Menu carries on'); await hit(page, 1); is(!(await get(page)).moves, 'B undoes');
  await flick(page, m[1]); await hit(page, 2); g = await get(page); is(!g.moves, 'X restarts'); await hit(page, 1); is((await get(page)).moves === 1, 'B undoes the restart');
  await hit(page, 1); await hit(page, 3); is((await get(page)).hints === 1, 'Y hints');
  // Parking hands over to the next truck. A stick still held doesn't send that one off too, not even after a pause.
  search: for (var n = 0; n < LIST.length; n++) {
    var P = SIM.read(LIST[n].rows), q = P.start, sol = SIM.solve(P).moves;
    for (var k = 0; k < sol.length - 1; k++) {
      var after = SIM.move(P, q, sol[k][0], sol[k][1]), parkedNow = P.camp[after[sol[k][0]]], nextUp = [1, 2].map(function (i) { return (sol[k][0] + i) % 3; }).filter(function (t) { return !P.camp[after[t]]; })[0];
      if (parkedNow && SIM.move(P, after, nextUp, sol[k][1])) break search;
      q = after;
    }
  }
  if (n === LIST.length) wrong('panels: no puzzle to try a held stick on');
  else {
    await page.evaluate(function (n) { window.TRAIL_GAME.load(n); }, n);
    for (i = 0; i <= k; i++) { await pickWith(page, sol[i][0]); if (i < k) await flick(page, sol[i][1]); else await lean(page, SIM.DIRS[sol[i][1]][0], SIM.DIRS[sol[i][1]][1]); }
    await page.waitForTimeout(1200); is((await get(page)).moves === k + 1, 'a held stick drove the next truck'); await hit(page, 9); await hit(page, 9); await page.waitForTimeout(200); is((await get(page)).moves === k + 1, 'a held stick drove after a pause'); await lean(page, 0, 0);
  }
  // Held, undo keeps going.
  await page.evaluate(function () { window.TRAIL_GAME.load(26); }); var list = SIM.solve(SIM.read(LIST[26].rows)).moves; for (i = 0; i < 6; i++) { await pickWith(page, list[i][0]); await flick(page, list[i][1]); }
  is((await get(page)).moves === 6, 'six moves'); await hold(page, 1, true); await page.waitForTimeout(1600); await hold(page, 1, false); is(!(await get(page)).moves && await state() === 'playing', 'holding B undoes them all');
  // The bumpers go round both ways.
  await page.evaluate(function () { window.TRAIL_GAME.load(8); }); await hit(page, 5); is((await get(page)).picked === 1, 'right bumper'); await hit(page, 4); await hit(page, 4); is((await get(page)).picked === 2, 'left bumper');
  await hit(page, 8); is(await page.getAttribute('#mute', 'aria-pressed') === 'true', 'View mutes'); await hit(page, 8);
  // Words follow the last thing used.
  await page.keyboard.press('Digit1'); is(!await page.locator('.using-pad').count() && await page.isVisible('#trucks kbd.keys'), 'a key brings its words back'); await hit(page, 5); is(await page.locator('.using-pad').count() && !await page.isVisible('#trucks kbd.keys'), 'the controller brings its own');
  await page.evaluate(function () { window.PAD0 = window.PAD; window.PAD = null; window.dispatchEvent(new Event('gamepaddisconnected')); }); is(await state() === 'paused', 'unplugging pauses'); await page.evaluate(function () { window.PAD = window.PAD0; }); await page.waitForTimeout(100);
  // Every choice on every panel can be reached, and is in view when it is.
  async function reach(what, p) {
    var all = await p.evaluate(function () { return [].filter.call(document.querySelectorAll('#panel button, #panel a'), function (b) { return b.offsetWidth; }).map(function (b) { return b.id || b.textContent; }); }), seen = {}, queue = [[]];
    // Walks from the main button by every route until nothing new turns up.
    while (queue.length) {
      var way = queue.shift(); for (var d = 0; d < 4; d++) {
        var to = await p.evaluate(function (from) { var a = [].filter.call(document.querySelectorAll('#panel button, #panel a'), function (b) { return (b.id || b.textContent) === (from || 'again'); })[0]; a.focus(); return a.id || a.textContent; }, way[0]);
        seen[to] = 1; await flick(p, d); var c = await chosen(p);
        var clear = await p.evaluate(function () { var a = document.activeElement, q = a.getBoundingClientRect(); return a.contains(document.elementFromPoint(q.left + q.width / 2, q.top + 3)) && a.contains(document.elementFromPoint(q.left + q.width / 2, q.bottom - 3)); });
        if (!clear) wrong(what + ': ' + c + ' is chosen but not in view');
        if (!seen[c]) { seen[c] = 1; queue.push([c]); }
      }
    }
    all.forEach(function (n) { if (!seen[n]) wrong(what + ': the stick can’t reach ' + n); });
  }
  await reach('paused', page); await hit(page, 1);
  for (var z of [[1280, 800, 0, XBOX], [320, 568, 1, SWITCH], [568, 320, 1, SONY], [390, 844, 1, SONY]]) {
    var p = await open(browser, z[0], z[1], z[2], 'reach', z[3]), name = z[0] + 'x' + z[1]; await hit(p, 5); await reach(name + ' menu', p);
    await p.evaluate(function () { document.querySelector('#tiles div:last-child').lastChild.focus(); }); is(await p.evaluate(function () { return document.getElementById('keys').getBoundingClientRect().bottom <= innerHeight; }), name + ' the last puzzles bring the controls into view');
    await p.evaluate(function () { document.getElementById('again').focus(); }); await hit(p, 0); var K = SIM.read(LIST[0].rows); for (var o of SIM.solve(K).moves) { await pickWith(p, o[0]); await flick(p, o[1]); }
    await until(p, function (g) { return g.state === 'over'; }); await p.waitForTimeout(700); await reach(name + ' end', p);
    await p.focus('#share-text'); await hit(p, 0); await p.waitForTimeout(100); if (z[0] === 1280) is(await p.textContent('#share-text') === 'Copied!', 'A shares');
    await hit(p, 1); is((await get(p)).state === 'menu', name + ' B goes back to the list'); await p.context().close();
  }
  console.log('panels: done');
}

// Nothing may stick out of the window or its own box, touch anything else, or be too small to press.
function layout() {
  var W = innerWidth, H = innerHeight, bad = [], seen = [], over = !document.getElementById('panel').hidden;
  [].forEach.call(document.querySelectorAll('#game button, #game a, .hud > div, #info, #info p, #title, #note, #recap'), function (el) {
    var r = el.getBoundingClientRect(), inPanel = document.getElementById('panel').contains(el), id = el.id || el.textContent.trim().slice(0, 20), box = document.getElementById('panel').getBoundingClientRect();
    if (!r.width || getComputedStyle(el).visibility === 'hidden' || inPanel !== over) return;
    if (r.left < -0.5 || r.right > W + 0.5 || (!inPanel && (r.top < -0.5 || r.bottom > H + 0.5))) bad.push(id + ' is off the screen');
    if (inPanel && (r.left < box.left || r.right > box.right)) bad.push(id + ' sticks out of the panel');
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline') bad.push(id + ' is clipped');
    if (/BUTTON|A/.test(el.tagName) && (r.height < 43.5 || r.width < 43.5)) bad.push(id + ' is ' + Math.round(r.width) + '×' + Math.round(r.height));
    if (!/^P$|^H1$/.test(el.tagName)) { seen.forEach(function (o) { if (r.left < o.r.right - 0.5 && r.right > o.r.left + 0.5 && r.top < o.r.bottom - 0.5 && r.bottom > o.r.top + 0.5) bad.push(id + ' overlaps ' + o.id); }); seen.push({ id: id, r: r }); }
  });
  var hud = document.querySelector('.hud').getBoundingClientRect(), share = document.getElementById('share-text').getBoundingClientRect();
  if (!over && hud.top > 40) bad.push('the top bar is not at the top');
  if (share.height && share.bottom > H) bad.push('Share is out of sight');
  if (!over) {
    var L = window.TRAIL_GAME.get().L, a = window.TRAIL_GAME.point(0), b = window.TRAIL_GAME.point(L.W * L.H - 1), half = L.W > 1 ? (window.TRAIL_GAME.point(1)[0] - a[0]) / 2 : 0;
    var g = { left: a[0] - half, right: b[0] + half, top: a[1] - half * 1.2, bottom: b[1] + half * 0.76 };
    seen.forEach(function (o) { if (g.left < o.r.right - 1 && g.right > o.r.left + 1 && g.top < o.r.bottom - 1 && g.bottom > o.r.top + 1) bad.push('the board runs under ' + o.id); });
    if (half * 2 < 28) bad.push('cells are only ' + Math.round(half * 2) + ' wide');
  }
  return bad;
}
async function sizes(browser, id) {
  var list = [[320, 568, 1], [360, 640, 1], [375, 667, 1], [390, 844, 1], [430, 932, 1], [568, 320, 1], [667, 375, 1], [740, 360, 1], [844, 390, 1], [932, 430, 1], [768, 1024, 1], [1024, 768, 0], [1280, 800, 0], [1440, 900, 0], [1920, 1080, 0]], count = 0;
  await Promise.all(list.map(async function (z) {
    var name = z[0] + 'x' + z[1], page = await open(browser, z[0], z[1], z[2], name, id);
    if (id) { name = 'pad-' + name; await hit(page, 5); }
    async function look(what) { await page.waitForTimeout(60); count++; (await page.evaluate(layout)).forEach(function (b) { wrong(name + ' ' + what + ': ' + b); }); if (out) await page.screenshot({ path: out + '/' + name + '-' + what + '.png' }); }
    await look('menu');
    await page.evaluate(function () { var d = {}, s = {}; window.TRAIL_PUZZLES.forEach(function (p, i) { if (i > 3) d[p.id] = 12345; if (i % 2) s[p.id] = 1; }); localStorage.setItem('trail-boss-done', JSON.stringify(d)); localStorage.setItem('trail-boss-stars', JSON.stringify(s)); });
    await page.reload(); if (id) { await page.waitForTimeout(600); await hit(page, 5); } await look('menu-full');
    for (var n = 0; n < LIST.length; n++) { await page.evaluate(function (n) { window.TRAIL_GAME.load(n); }, n); if (n === 4 || n === 12 || n === 18 || n === 26) await look('puzzle-' + (n + 1)); else { count++; (await page.evaluate(layout)).forEach(function (b) { wrong(name + ' puzzle ' + (n + 1) + ': ' + b); }); } }
    // The longest message, and a silly number of moves.
    await page.evaluate(function () { window.TRAIL_GAME.load(18); document.getElementById('moves').textContent = '1234'; document.getElementById('name').textContent = ''; document.getElementById('tip').textContent = 'The wagon is stuck in the mud. The pickup can tow it out from right in front.'; }); 
    count++; (await page.evaluate(layout)).forEach(function (b) { wrong(name + ' long words: ' + b); });
    if (id) await hit(page, 9); else await page.keyboard.press('Escape'); await look('paused');
    await page.evaluate(function () { window.TRAIL_GAME.load(0); }); // A win with extra moves.
    var L = SIM.read(LIST[0].rows), s = L.start;
    for (var m of [[2, 0], [2, 2]].concat(SIM.solve(L).moves)) { if (!SIM.move(L, s, m[0], m[1])) continue; await page.keyboard.press(String(m[0] + 1)); await page.keyboard.press(KEYS[m[1]]); s = SIM.move(L, s, m[0], m[1]); }
    if (!SIM.won(L, s)) for (m of SIM.solve(L, s).moves) { await page.keyboard.press(String(m[0] + 1)); await page.keyboard.press(KEYS[m[1]]); }
    await until(page, function (g) { return g.state === 'over'; }); if (id) await hit(page, 5); await look('over');
    await page.context().close();
  }));
  console.log((id ? 'sizes with a controller: ' : 'sizes: ') + count + ' screens at ' + list.length + ' sizes');
}

// Things a player might do to it.
async function rough(browser) {
  var page = await open(browser, 1280, 800, false, 'rough'), g, i;
  await page.keyboard.press('Escape'); g = await get(page); if (g.state !== 'menu') wrong('Escape left the menu');
  await page.keyboard.press('Space');
  for (i = 0; i < 400; i++) await page.keyboard.press(['1', '2', '3', 'Space', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'z', 'r', 'h', 'w', 'a', 's', 'd', 'Tab', 'Enter', 'Escape', 'p', 'm'][Math.floor(Math.random() * 20)]);
  await page.waitForTimeout(500);
  if (await page.evaluate(function () { return !/trail-boss\/index\.html$/.test(location.href); })) { console.log('rough: mashing Tab and Enter followed the All games link, as it should'); await page.goto(URL); }
  g = await get(page); if (!/playing|paused|over|menu/.test(g.state)) wrong('mashing keys broke it');
  // Undo and restart.
  await page.evaluate(function () { window.TRAIL_GAME.load(5); });
  var start = (await get(page)).s.join();
  await page.keyboard.press('3'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('1'); await page.keyboard.press('ArrowLeft'); var two = (await get(page)).s.join();
  await page.keyboard.press('r'); g = await get(page); if (g.moves || g.s.join() !== start) wrong('restart');
  await page.keyboard.press('z'); g = await get(page); if (g.moves !== 2 || g.s.join() !== two) wrong('undoing a restart');
  await page.keyboard.press('z'); await page.keyboard.press('z'); await page.keyboard.press('z'); g = await get(page); if (g.moves || g.s.join() !== start) wrong('undo');
  // A blocked drive costs nothing.
  await page.keyboard.press('3'); await page.keyboard.press('ArrowRight'); g = await get(page); if (g.moves) wrong('a blocked drive counted as a move');
  // Hints lead all the way to camp, but don't earn the star.
  await page.evaluate(function () { localStorage.clear(); }); await page.goto(URL); await page.evaluate(function () { window.TRAIL_GAME.load(26); });
  for (i = 0; i < 16; i++) { await page.keyboard.press('h'); await page.keyboard.press('h'); var m = SIM.solve(SIM.read(LIST[26].rows), (await get(page)).s).moves[0]; if ((await get(page)).picked !== m[0]) wrong('hint picked the wrong truck'); await page.keyboard.press(KEYS[m[1]]); }
  g = await until(page, function (g) { return g.state === 'over'; }); if (g.hints !== 16) wrong('counted ' + g.hints + ' hints, not 16');
  if (await page.evaluate(function () { return !!localStorage.getItem('trail-boss-stars'); })) wrong('hints earned a star');
  await page.keyboard.press('Escape'); if ((await get(page)).state !== 'over') wrong('Escape left the end screen');
  await page.click('#share-text'); await page.waitForTimeout(150);
  console.log('Shared words:\n' + await page.evaluate(function () { return navigator.clipboard.readText(); }));
  await page.waitForTimeout(300); await page.click('#share-picture'); await page.waitForTimeout(400); console.log('Share picture says: ' + await page.textContent('#share-picture'));
  if (out) { var png = await page.evaluate(async function () { var items = await navigator.clipboard.read(), b = await items[0].getType('image/png'), a = new Uint8Array(await b.arrayBuffer()), s = ''; a.forEach(function (x) { s += String.fromCharCode(x); }); return btoa(s); }); require('fs').writeFileSync(out + '/shared.png', Buffer.from(png, 'base64')); }
  // Lost causes say so.
  await page.evaluate(function () { window.TRAIL_GAME.load(19); }); await page.keyboard.press('3'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('h');
  if (!/no way|There/.test(await page.textContent('#tip'))) console.log('hint after a wrong move: ' + await page.textContent('#tip'));
  // Every key saved starts with the game's name.
  if (await page.evaluate(function () { return Object.keys(localStorage).some(function (k) { return k.indexOf('trail-boss-'); }); })) wrong('a saved key has the wrong name');
  // Broken saved data doesn't stop it.
  await page.evaluate(function () { localStorage.setItem('trail-boss-done', '{oops'); localStorage.setItem('trail-boss-stars', '7'); localStorage.setItem('trail-boss-last', 'nope'); }); await page.goto(URL); if ((await get(page)).state !== 'menu') wrong('broken saves');
  console.log('rough: done');
}

(async function () {
  var browser = await chromium.launch();
  var jobs = { keys: function () { return solveAll(browser, 'keys', 1280, 800); }, drag: function () { return solveAll(browser, 'drag', 1024, 768); }, tap: function () { return solveAll(browser, 'tap', 375, 667, true); }, pad: function () { return padAll(browser); }, panels: function () { return panels(browser); }, sizes: async function () { await sizes(browser); await sizes(browser, SONY); }, rough: function () { return rough(browser); } };
  await Promise.all(Object.keys(jobs).filter(function (j) { return !only.length || only.indexOf(j) >= 0; }).map(function (j) { return jobs[j]().catch(function (e) { wrong(j + ': ' + e.stack); }); }));
  await browser.close();
  console.log(bad ? bad + ' wrong' : 'Everything worked.');
  process.exit(bad ? 1 : 0);
})();
