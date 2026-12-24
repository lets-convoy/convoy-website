// Plays whole games through the real page with real keys, mouse and touch, checks every screen at ten sizes, and tries to
// break it. Needs Playwright. Run: node games/switchback/tests/play.js [folder for screenshots]
const { chromium } = require('playwright'), path = require('path');
const URL = 'file://' + path.resolve(__dirname, '../index.html'), OUT = process.argv[2];
let bad = 0; const check = (ok, what) => { if (!ok) bad++; if (!ok || process.env.ALL) console.log(ok ? 'ok   ' : 'FAIL ', what); };
const shot = (p, name) => OUT ? p.screenshot({ path: path.join(OUT, name + '.png') }) : 0;
async function open(browser, w, h, touch, before) {
  const c = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: !!touch, isMobile: !!touch, deviceScaleFactor: 1 }), p = await c.newPage();
  p.on('pageerror', e => check(false, w + 'x' + h + ' error: ' + e.message)); p.on('console', m => m.type() === 'error' && check(false, 'console: ' + m.text()));
  if (before) await p.addInitScript(before);
  await p.goto(URL); await p.waitForTimeout(400); return p;
}
// What a good driver would do right now.
const wish = (p, o) => p.evaluate(o => { const s = SWITCHBACK_GAME.sim(), i = s.input, b = s.brake, c = SWITCHBACK_GAME.cam(); new SWITCHBACK_SIM.Driver(o).drive(s); const r = { input: s.input, brake: s.brake, state: SWITCHBACK_GAME.state(), x: (s.x - c.x) * c.k + c.cx, y: (s.y - c.y) * c.k + c.cy, dir: s.dir, k: c.k, can: Math.min(1 / 33, s.grip / Math.max(1, s.speed ** 2)) }; s.input = i; s.brake = b; return r; }, o);
const GOOD = { tight: -6, pace: 0.88 };
const result = p => p.evaluate(() => ({ title: document.getElementById('title').textContent, note: document.getElementById('note').textContent, how: SWITCHBACK_GAME.sim().over, clock: SWITCHBACK_GAME.sim().clock }));

async function keys(browser) {
  const p = await open(browser, 1280, 720), down = {}; await p.keyboard.press('Space');
  const set = async (k, on) => { if (!!down[k] !== on) { down[k] = on; await p.keyboard[on ? 'down' : 'up'](k); } };
  for (;;) { const w = await wish(p, GOOD); if (w.state !== 'playing') break; await set('ArrowLeft', w.input < -0.33); await set('ArrowRight', w.input > 0.33); await set('ArrowDown', w.brake); await p.waitForTimeout(16); }
  const r = await result(p); console.log('keyboard:', r.title, '|', r.note); check(r.how === 'clean', 'a whole keyboard run'); await shot(p, 'end-keyboard');
  await p.waitForTimeout(600); await p.keyboard.press('Escape'); check(await p.evaluate(() => SWITCHBACK_GAME.state()) === 'over', 'Escape stays on the end screen');
  await p.locator('#share-text').click(); await p.waitForTimeout(100); console.log('share says:', await p.locator('#share-text').textContent());
  // The second go has a ghost.
  await p.keyboard.press('KeyR'); await p.waitForTimeout(2500);
  check(await p.evaluate(() => !!SWITCHBACK_GAME.ghost() && document.getElementById('best').textContent !== 'None'), 'the ghost shows on the second run'); await shot(p, 'ghost');
}
async function mouse(browser) {
  const p = await open(browser, 1024, 768); await p.locator('#again').click(); let held = false;
  for (;;) {
    const w = await wish(p, GOOD); if (w.state !== 'playing') break;
    const turn = Math.max(-1, Math.min(1, w.input)) / 1.7; await p.mouse.move(w.x + Math.cos(w.dir + turn) * 150, w.y + Math.sin(w.dir + turn) * 150);
    if (w.brake !== held) { held = w.brake; await p.mouse[held ? 'down' : 'up'](); }
    await p.waitForTimeout(16);
  }
  const r = await result(p); console.log('mouse:', r.title, '|', r.note); check(r.how === 'clean', 'a whole mouse run');
}
async function thumbs(browser, w, h, road) {
  const p = await open(browser, w, h, true), cdp = await p.context().newCDPSession(p);
  await p.locator('#roads button').nth(road).tap(); await p.locator('#again').tap(); await p.waitForTimeout(100);
  const at = w * 0.3, y = h - 50; let brake = false, n = 0;
  const pts = x => [{ x, y, id: 1 }].concat(brake ? [{ x: w - 50, y, id: 2 }] : []);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(at) });
  for (;;) {
    const v = await wish(p, GOOD); if (v.state !== 'playing') break;
    const x = at + Math.max(-1, Math.min(1, v.input)) * 57;
    if (v.brake !== brake) { brake = v.brake; await cdp.send('Input.dispatchTouchEvent', { type: brake ? 'touchStart' : 'touchEnd', touchPoints: brake ? pts(x) : [{ x: w - 50, y, id: 2 }] }).catch(() => {}); if (!brake) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(x) }).catch(() => {}); }
    else await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(x) });
    if (++n === 150) await shot(p, 'touch-' + w); await p.waitForTimeout(16);
  }
  const r = await result(p); console.log('touch ' + w + 'x' + h + ':', r.title, '|', r.note); check(r.how === 'clean', 'a whole touch run at ' + w); await shot(p, 'end-touch-' + w);
}

// Nothing off the screen, nothing cut off, and every button big enough to press.
const layout = p => p.evaluate(() => {
  const out = [], W = innerWidth, H = innerHeight, panel = document.getElementById('panel');
  if (document.documentElement.scrollWidth > W) out.push('page scrolls sideways');
  if (!panel.hidden && panel.scrollHeight > panel.clientHeight + 1) out.push('panel scrolls by ' + (panel.scrollHeight - panel.clientHeight));
  const seen = [...document.querySelectorAll('#game *')].filter(e => e.checkVisibility({ checkVisibilityCSS: true }) && !e.closest('svg') && !e.closest('canvas'));
  for (const e of seen) {
    const r = e.getBoundingClientRect(), n = e.id || e.className || e.textContent.slice(0, 20);
    if (r.left < -0.5 || r.right > W + 0.5 || ((r.top < -0.5 || r.bottom > H + 0.5) && !panel.contains(e))) out.push(n + ' is off the screen');
    if (/^(BUTTON|A)$/.test(e.tagName) && (r.width < 43.5 || r.height < 43.5)) out.push(n + ' is only ' + r.width + 'x' + r.height);
    if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth && e !== panel) out.push(n + ' is too wide for its box');
  }
  const cards = [...document.querySelectorAll('.hud > *')].map(e => e.getBoundingClientRect());
  cards.forEach((a, i) => cards.slice(i + 1).forEach(b => { if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) out.push('the numbers overlap'); }));
  return out;
});
async function sizes(browser, list) {
  for (const [w, h, touch] of list) {
    const big = "for (const id of ['grade','ladder','mesa','long','winter']) localStorage.setItem('switchback-best-' + id, JSON.stringify({ time: 754.56, splits: [700,701,702,703,704,705], path: [0,0,0,0,0,0] }));";
    const p = await open(browser, w, h, touch, big), see = async n => { const l = await layout(p); check(!l.length, w + 'x' + h + ' ' + n + ': ' + [...new Set(l)].join('; ')); await shot(p, n + '-' + w + 'x' + h); };
    await see('menu'); await p.locator('#roads button').nth(4).click(); await p.locator('#again').click(); await p.waitForTimeout(1500);
    await p.evaluate(() => { SWITCHBACK_GAME.sim().clock = 725.5; }); await p.waitForTimeout(100); await see('playing');
    await p.locator('#pause').click(); await see('paused'); await p.locator('#again').click(); await p.waitForTimeout(50);
    for (const [n, o] of [['whole', { tight: -8 }], ['short', { tight: 17, save: false }]]) {
      if (n === 'short') { await p.keyboard.press('KeyR'); await p.waitForTimeout(200); }
      await p.evaluate(o => { const s = SWITCHBACK_GAME.sim(), d = new SWITCHBACK_SIM.Driver(o); while (!s.over) { d.drive(s); s.step(1 / 60); } }, o);
      await p.waitForFunction(() => SWITCHBACK_GAME.state() === 'over'); await p.waitForTimeout(60); await see(n);
      await p.waitForTimeout(550);
    }
    await p.context().close();
  }
}
async function breaking(browser) {
  const state = p => p.evaluate(() => SWITCHBACK_GAME.state());
  let p = await open(browser, 800, 600, false, "localStorage.setItem('switchback-best-grade', '{\"time\":3'); localStorage.setItem('switchback-best-ladder', '{\"time\":\"x\"}');");
  await p.keyboard.press('Escape'); check(await state(p) === 'menu', 'Escape on the menu');
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('Enter'); await p.waitForTimeout(300); check(await state(p) === 'playing', 'Enter starts');
  await p.keyboard.press('Escape'); check(await state(p) === 'paused', 'Escape pauses'); await p.keyboard.press('Escape'); check(await state(p) === 'paused', 'Escape again stays paused');
  await p.keyboard.press('KeyP'); check(await state(p) === 'playing', 'P resumes');
  await p.evaluate(() => window.dispatchEvent(new Event('blur'))); check(await state(p) === 'paused', 'leaving the window pauses');
  await p.keyboard.press('Space'); check(await state(p) === 'playing', 'Space resumes');
  for (let i = 0; i < 25; i++) await p.keyboard.press('KeyR'); check(await state(p) === 'playing', 'R again and again');
  await p.setViewportSize({ width: 320, height: 500 }); await p.waitForTimeout(100); await p.setViewportSize({ width: 1500, height: 300 }); await p.waitForTimeout(100);
  // Drive straight off, three times over.
  await p.waitForFunction(() => SWITCHBACK_GAME.state() === 'over', null, { timeout: 60000 }); console.log('hands off:', JSON.stringify(await result(p))); await shot(p, 'hands-off');
  p = await open(browser, 1280, 720); await p.locator('#again').click(); await p.waitForTimeout(1600);
  check(await p.evaluate(() => Math.abs(SWITCHBACK_GAME.sim().dir)) < 0.02, 'a mouse left where Start was does not steer');
  await p.locator('#pause').click(); await p.locator('#restart').click(); await p.waitForTimeout(1500);
  check(await p.evaluate(() => Math.abs(SWITCHBACK_GAME.sim().dir)) < 0.02, 'nor one left on Start again');
  await p.keyboard.press('KeyM'); check(await p.evaluate(() => localStorage.getItem('switchback-muted')) === '1', 'M mutes');
  check((await p.evaluate(() => Object.keys(localStorage))).every(k => k.startsWith('switchback-')), 'saved keys start with switchback-');
  check(await p.evaluate(() => document.querySelector('a.quiet').getAttribute('href')) === '../../index.html', 'link back to the front page');
  p = await open(browser, 800, 600, false, "Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });");
  await p.keyboard.press('Space'); await p.waitForTimeout(500); check(await state(p) === 'playing', 'plays with storage blocked');
}
(async () => {
  const browser = await chromium.launch();
  await Promise.all([keys(browser), mouse(browser), thumbs(browser, 390, 844, 0), thumbs(browser, 667, 375, 1), breaking(browser),
    sizes(browser, [[320, 568, 1], [360, 640, 1], [390, 844, 1], [768, 1024, 1], [1920, 1080]]), sizes(browser, [[568, 320, 1], [667, 375, 1], [844, 390, 1], [1024, 768], [1280, 720]])].map(j => j.catch(e => check(false, e.stack))));
  await browser.close(); console.log(bad ? bad + ' failed' : 'All passed'); process.exit(bad ? 1 : 0);
})();
