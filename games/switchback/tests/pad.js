// Plays the real page with a pretend controller. Needs Playwright. Run: node games/switchback/tests/pad.js [folder for screenshots]
const { chromium } = require('playwright'), path = require('path');
const URL = 'file://' + path.resolve(__dirname, '../index.html'), OUT = process.argv[2];
const XBOX = 'Xbox Wireless Controller (Vendor: 045e)', SONY = 'DualSense Wireless Controller (Vendor: 054c)', NINTENDO = 'Pro Controller (Vendor: 057e)';
let bad = 0; const check = (ok, what) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const shot = (p, name) => OUT ? p.screenshot({ path: path.join(OUT, 'pad-' + name + '.png') }) : 0;
async function open(browser, w, h, touch, id, holdA) {
  const c = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: !!touch, isMobile: !!touch }), p = await c.newPage();
  p.on('pageerror', e => check(false, 'error: ' + e.stack));
  await p.addInitScript(([id, holdA]) => {
    window.PAD = { id, index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: !!holdA && !i, value: 0 })) };
    navigator.getGamepads = () => [window.PAD, null, null, null];
  }, [id, holdA]);
  await p.goto(URL); await p.waitForTimeout(700); return p;
}
const set = (p, i, on) => p.evaluate(([i, on]) => { PAD.buttons[i] = { pressed: on, value: +on }; }, [i, on]);
const hit = async (p, i) => { await set(p, i, true); await p.waitForTimeout(80); await set(p, i, false); await p.waitForTimeout(80); };
const lean = async (p, x, y) => { await p.evaluate(a => { PAD.axes = [...a, 0, 0]; }, [x, y]); await p.waitForTimeout(120); };
const flick = async (p, x, y) => { await lean(p, x, y); await lean(p, 0, 0); };
const state = p => p.evaluate(() => SWITCHBACK_GAME.state()), on = p => p.evaluate(() => document.activeElement.id || document.activeElement.childNodes[1]?.textContent || document.activeElement.textContent);
const sim = (p, k) => p.evaluate(k => SWITCHBACK_GAME.sim()[k], k), picked = p => p.evaluate(() => document.querySelector('#roads [aria-pressed=true]').childNodes[1].textContent);
// Drives as a good driver would, with the stick's own dead zone and curve undone.
const drive = (p, brake) => p.evaluate(brake => new Promise(done => {
  const t = setInterval(() => {
    if (SWITCHBACK_GAME.state() !== 'playing') { clearInterval(t); PAD.axes = [0, 0, 0, 0]; PAD.buttons[brake] = { pressed: false, value: 0 }; return done(); }
    const s = SWITCHBACK_GAME.sim(), i = s.input, b = s.brake; new SWITCHBACK_SIM.Driver({ tight: -6, pace: 0.88 }).drive(s);
    const v = Math.abs(s.input) < 0.02 ? 0 : Math.sign(s.input) * (0.2 + 0.7 * Math.abs(s.input) ** (1 / 1.3)), hold = s.brake; s.input = i; s.brake = b;
    PAD.axes = [v, 0, 0, 0]; PAD.buttons[brake] = { pressed: hold, value: +hold };
  }, 16);
}), brake);

async function menus(browser) {
  let p = await open(browser, 1280, 720, 0, XBOX, true);
  check(await state(p) === 'menu', 'A held from the page before doesn’t start'); await set(p, 0, false); await p.waitForTimeout(100);
  await flick(p, 0.16, 0.12); check(!await p.locator('.using-pad').count(), 'a worn stick changes nothing');
  await flick(p, 0, -1); check(await on(p) === 'Easy Grade' && await picked(p) === 'Easy Grade', 'up goes to the picked road');
  await flick(p, 1, 0); await flick(p, 1, 0); check(await picked(p) === 'Loose Mesa', 'moving picks a road'); await shot(p, 'menu');
  await flick(p, 0, 1); check(await on(p) === 'again', 'down goes to Start'); await flick(p, 1, 0); check(await on(p) === 'All games', 'and right to All games');
  await flick(p, -1, 0); await flick(p, 0, -1); check(await picked(p) === 'Loose Mesa', 'the pick is kept');
  await set(p, 0, true); await p.waitForTimeout(1900); check(await state(p) === 'playing' && await sim(p, 'speed') > 60, 'A starts the road, and holding it doesn’t brake'); await shot(p, 'start');
  check(/A brakes/.test(await p.locator('#banner').innerText()), 'the first card says how to drive'); await set(p, 0, false); await p.waitForTimeout(100);
  for (const b of [0, 6]) { const v = await sim(p, 'speed'); await set(p, b, true); await p.waitForTimeout(250); check(await sim(p, 'speed') < v - 15, 'button ' + b + ' brakes'); await set(p, b, false); await p.waitForTimeout(500); }
  await hit(p, 3); await p.waitForTimeout(900); await p.evaluate(() => { PAD.axes = [0.15, 0.1, 0, 0]; }); await p.waitForTimeout(400); check(await sim(p, 'input') === 0, 'a worn stick doesn’t steer');
  await lean(p, 0.5, 0); const half = await sim(p, 'input'); await lean(p, 1, 0); check(half > 0.1 && half < 0.6 && await sim(p, 'input') === 1, 'half a lean is a gentle turn: ' + half.toFixed(2));
  await hit(p, 9); await lean(p, 0, 1); await p.waitForTimeout(700); check(await state(p) === 'paused' && await on(p) === 'again', 'Menu pauses, and a stick still held does nothing'); await lean(p, 0, 0); await shot(p, 'paused');
  const seen = {}; seen[await on(p)] = 1; for (const d of [[1, 0], [1, 0], [0, 1]]) { await flick(p, ...d); seen[await on(p)] = 1; }
  check(['again', 'restart', 'pick', 'All games'].every(k => seen[k]), 'every pause button is reached: ' + Object.keys(seen));
  await hit(p, 8); check(await p.evaluate(() => localStorage.getItem('switchback-muted')) === '1', 'View mutes');
  await hit(p, 1); check(await state(p) === 'playing', 'B carries on'); await hit(p, 9); await hit(p, 9); check(await state(p) === 'playing', 'so does Menu');
  await p.keyboard.press('ArrowLeft'); check(!await p.locator('.using-pad').count(), 'a key brings its own words back'); await hit(p, 5);
  await p.evaluate(() => { window.PAD = null; window.dispatchEvent(new Event('gamepaddisconnected')); }); check(await state(p) === 'paused' && /unplugged/.test(await p.locator('#note').innerText()), 'unplugging pauses, and says so');
}
async function whole(browser) {
  const p = await open(browser, 1280, 720, 0, SONY); await hit(p, 0); await drive(p, 6);
  check(await sim(p, 'over') === 'clean', 'a whole run with the stick and trigger: ' + await p.locator('#note').innerText());
  for (let i = 0; i < 20; i++) await hit(p, [0, 1, 3, 9][i % 4]); check(await state(p) === 'over', 'mashing doesn’t skip the end screen'); await p.waitForTimeout(500); await shot(p, 'end');
  const seen = {}; for (const d of [[1, 0], [1, 0], [0, 1], [0, 1], [1, 0], [-1, 0], [0, -1], [0, -1], [-1, 0]]) { await flick(p, ...d); seen[await on(p)] = 1; }
  check(['again', 'next', 'pick', 'All games', 'share-text', 'share-picture'].every(k => seen[k]), 'every end button is reached: ' + Object.keys(seen));
  await p.evaluate(() => document.getElementById('share-text').focus()); await hit(p, 0); console.log('     share says: ' + await p.locator('#share-text').textContent());
  await p.evaluate(() => document.getElementById('next').focus()); await hit(p, 0); check(await state(p) === 'playing' && /Ladder/.test(await p.locator('#banner').innerText()), 'Next road'); await drive(p, 0);
  check(await sim(p, 'over') === 'clean', 'The Ladder, braking with ✕'); await p.waitForTimeout(800); await hit(p, 1); check(await state(p) === 'menu', 'B goes back to the roads'); await hit(p, 0); check(await state(p) === 'playing', 'and ✕ plays again');
}
// Nothing cut off or scrolled away, with other makers' names.
async function size(browser, w, h, touch) {
  const p = await open(browser, w, h, touch, touch ? NINTENDO : SONY), n = w + 'x' + h;
  const see = async what => {
    const l = await p.evaluate(() => { const b = document.getElementById('panel'), out = []; if (!b.hidden && b.scrollHeight > b.clientHeight + 1) out.push('panel scrolls by ' + (b.scrollHeight - b.clientHeight)); if (document.documentElement.scrollWidth > innerWidth) out.push('page scrolls'); for (const e of document.querySelectorAll('button, a, #banner, #keys, .hud > *')) { const r = e.getBoundingClientRect(); if (r.width && getComputedStyle(e).visibility !== 'hidden' && (r.left < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5 || e.scrollWidth > e.clientWidth + 1)) out.push(e.id || e.textContent.slice(0, 20)); } return out; });
    check(!l.length, n + ' ' + what + ' fits ' + l.join('; ')); await shot(p, what + '-' + n);
  };
  await p.evaluate(() => ['grade', 'ladder', 'mesa', 'long', 'winter'].forEach(i => localStorage.setItem('switchback-best-' + i, JSON.stringify({ time: 754.56, splits: [], path: [] })))); await p.reload(); await p.waitForTimeout(700);
  await flick(p, 0, -1); await see('menu');
  await hit(p, 0); await p.waitForTimeout(300); await see('playing'); check(!await p.locator('footer').isVisible(), n + ' hides the thumb controls');
  await hit(p, 9); await see('paused'); check((await p.locator('#keys').innerText()).replace(/\s+/g, ' ').includes(touch ? 'B or left trigger brake, X start again, + pause, − mute' : '✕ or left trigger brake, △ start again, Options pause, Create mute'), n + ' names the right buttons');
  if (touch) { await hit(p, 9); await p.touchscreen.tap(w * 0.3, h * 0.7); check(await p.locator('footer').isVisible(), n + ' a finger brings them back'); }
  await p.context().close();
}
(async () => {
  const browser = await chromium.launch(), go = f => f.catch(e => check(false, e.stack));
  await go(menus(browser)); // Timed, so on its own.
  await Promise.all([go(whole(browser)), go((async () => { for (const s of [[320, 568, 1], [360, 640, 1], [390, 844, 1], [568, 320, 1], [667, 375, 1], [844, 390, 1], [768, 1024, 1], [1024, 768], [1280, 720], [1920, 1080]]) await size(browser, ...s); })())]);
  await browser.close(); console.log(bad ? bad + ' failed' : 'All passed'); process.exit(bad ? 1 : 0);
})();
