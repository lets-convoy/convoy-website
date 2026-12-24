// Plays the real page: node tools/play.js. Needs Playwright with Chromium. Pass a folder to save screenshots in it, and then
// any of keys, drag, tap, sizes and rough to run only those.
// Solves every puzzle with the keyboard, by dragging and by tapping, then checks the layout at many sizes.
'use strict';
var chromium = require('playwright').chromium, path = require('path'), SIM = require('../sim.js').TRAIL_SIM, LIST = require('../puzzles.js').TRAIL_PUZZLES;
var URL = 'file://' + path.resolve(__dirname, '../index.html'), out = process.argv[2], only = process.argv.slice(3), bad = 0;
function wrong(what) { bad++; console.log('WRONG  ' + what); }
var KEYS = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'];

async function open(browser, w, h, phone, name) {
  var context = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: !!phone, isMobile: !!phone, permissions: ['clipboard-read', 'clipboard-write'] }), page = await context.newPage();
  page.on('pageerror', function (e) { wrong(name + ' script error: ' + e.message); });
  page.on('console', function (m) { if (m.type() === 'error') wrong(name + ' console: ' + m.text()); });
  await page.goto(URL); await page.evaluate(function () { return document.fonts.ready; });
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
async function sizes(browser) {
  var list = [[320, 568, 1], [360, 640, 1], [375, 667, 1], [390, 844, 1], [430, 932, 1], [568, 320, 1], [667, 375, 1], [740, 360, 1], [844, 390, 1], [932, 430, 1], [768, 1024, 1], [1024, 768, 0], [1280, 800, 0], [1440, 900, 0], [1920, 1080, 0]], count = 0;
  await Promise.all(list.map(async function (z) {
    var name = z[0] + 'x' + z[1], page = await open(browser, z[0], z[1], z[2], name);
    async function look(what) { await page.waitForTimeout(60); count++; (await page.evaluate(layout)).forEach(function (b) { wrong(name + ' ' + what + ': ' + b); }); if (out) await page.screenshot({ path: out + '/' + name + '-' + what + '.png' }); }
    await look('menu');
    await page.evaluate(function () { var d = {}, s = {}; window.TRAIL_PUZZLES.forEach(function (p, i) { if (i > 3) d[p.id] = 12345; if (i % 2) s[p.id] = 1; }); localStorage.setItem('trail-boss-done', JSON.stringify(d)); localStorage.setItem('trail-boss-stars', JSON.stringify(s)); });
    await page.reload(); await look('menu-full');
    for (var n = 0; n < LIST.length; n++) { await page.evaluate(function (n) { window.TRAIL_GAME.load(n); }, n); if (n === 4 || n === 12 || n === 18 || n === 26) await look('puzzle-' + (n + 1)); else { count++; (await page.evaluate(layout)).forEach(function (b) { wrong(name + ' puzzle ' + (n + 1) + ': ' + b); }); } }
    // The longest message, and a silly number of moves.
    await page.evaluate(function () { window.TRAIL_GAME.load(18); document.getElementById('moves').textContent = '1234'; document.getElementById('name').textContent = ''; document.getElementById('tip').textContent = 'The wagon is stuck in the mud. The pickup can tow it out from right in front.'; }); 
    count++; (await page.evaluate(layout)).forEach(function (b) { wrong(name + ' long words: ' + b); });
    await page.keyboard.press('Escape'); await look('paused');
    await page.evaluate(function () { window.TRAIL_GAME.load(0); }); // A win with extra moves.
    var L = SIM.read(LIST[0].rows), s = L.start;
    for (var m of [[2, 0], [2, 2]].concat(SIM.solve(L).moves)) { if (!SIM.move(L, s, m[0], m[1])) continue; await page.keyboard.press(String(m[0] + 1)); await page.keyboard.press(KEYS[m[1]]); s = SIM.move(L, s, m[0], m[1]); }
    if (!SIM.won(L, s)) for (m of SIM.solve(L, s).moves) { await page.keyboard.press(String(m[0] + 1)); await page.keyboard.press(KEYS[m[1]]); }
    await until(page, function (g) { return g.state === 'over'; }); await look('over');
    await page.context().close();
  }));
  console.log('sizes: ' + count + ' screens at ' + list.length + ' sizes');
}

// Things a player might do to it.
async function rough(browser) {
  var page = await open(browser, 1280, 800, false, 'rough'), g, i;
  await page.keyboard.press('Escape'); g = await get(page); if (g.state !== 'menu') wrong('Escape left the menu');
  await page.keyboard.press('Space');
  for (i = 0; i < 400; i++) await page.keyboard.press(['1', '2', '3', 'Space', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'z', 'r', 'h', 'w', 'a', 's', 'd', 'Tab', 'Enter', 'Escape', 'p', 'm'][Math.floor(Math.random() * 20)]);
  g = await get(page); if (!/playing|paused|over|menu/.test(g.state)) wrong('mashing keys broke it');
  if (await page.evaluate(function () { return !/trail-boss\/index\.html$/.test(location.href); })) { console.log('rough: mashing Tab and Enter followed the All games link, as it should'); await page.goto(URL); }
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
  var jobs = { keys: function () { return solveAll(browser, 'keys', 1280, 800); }, drag: function () { return solveAll(browser, 'drag', 1024, 768); }, tap: function () { return solveAll(browser, 'tap', 375, 667, true); }, sizes: function () { return sizes(browser); }, rough: function () { return rough(browser); } };
  await Promise.all(Object.keys(jobs).filter(function (j) { return !only.length || only.indexOf(j) >= 0; }).map(function (j) { return jobs[j]().catch(function (e) { wrong(j + ': ' + e.stack); }); }));
  await browser.close();
  console.log(bad ? bad + ' wrong' : 'Everything worked.');
  process.exit(bad ? 1 : 0);
})();
