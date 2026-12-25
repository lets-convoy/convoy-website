// Plays the real page at several sizes, with real taps, and takes pictures: node games/camp-kitchen/tests/play.js [folder for pictures] (needs Playwright)
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const out = process.argv[2] || '/tmp/kitchen'; fs.mkdirSync(out, { recursive: true });
const page = process.env.PAGE || 'file://' + path.resolve(__dirname, '../index.html');
const SIZES = [['phone', 390, 760, 1], ['chat', 390, 600, 1], ['small', 320, 568, 1], ['side', 844, 390, 1], ['smallside', 568, 320, 1], ['tablet', 820, 1180, 1], ['desk', 1280, 800, 0]];
(async () => {
  const b = await chromium.launch(); let bad = 0;
  const say = m => { bad++; console.log('  PROBLEM', m); };
  for (const [name, width, height, touch] of SIZES) {
    const c = await b.newContext({ viewport: { width, height }, hasTouch: !!touch, isMobile: !!touch, deviceScaleFactor: touch ? 2 : 1 }), p = await c.newPage();
    p.on('pageerror', e => say(name + ' ' + e.message)); p.on('requestfailed', r => say(name + ' missing ' + r.url()));
    await p.goto(page); await p.waitForTimeout(400); await p.screenshot({ path: `${out}/${name}-menu.png` });
    const tap = (x, y) => touch ? p.touchscreen.tap(x, y) : p.mouse.click(x, y), press = async s => { const r = await p.locator(s).boundingBox(); await tap(r.x + r.width / 2, r.y + r.height / 2); };
    await press('#again'); await p.waitForTimeout(100);
    if (await p.evaluate(() => KITCHEN_GAME.state()) !== 'playing') say(name + ' did not start');
    const wide = await p.evaluate(() => [...document.querySelectorAll('button')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.width < 43 || r.height < 43 || r.left < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || e.scrollWidth > e.clientWidth + 1); }).map(e => e.id || e.dataset.food));
    if (wide.length) say(name + ' buttons too small or cut off: ' + wide);
    await p.evaluate(() => KITCHEN_GAME.advance(3)); await press('[data-food=sausage]'); await press('[data-food=sausage]'); await press('[data-food=sausage]');
    if (await p.evaluate(() => KITCHEN_GAME.sim().grill.filter(Boolean).length) !== 3) say(name + ' three taps should cook three');
    await p.evaluate(() => KITCHEN_GAME.advance(8.2)); await p.waitForTimeout(60); await p.screenshot({ path: `${out}/${name}-first.png` });
    for (let i = 0; i < 4; i++) { const at = await p.evaluate(i => { const s = KITCHEN_GAME.sim(), L = KITCHEN_DRAW.where(); return s.grill[i] && s.stage(s.grill[i]) !== 'raw' ? [L.sx(i), L.grate - L.spot * 0.4] : null; }, i); if (at) await tap(...at); }
    if (!await p.evaluate(() => KITCHEN_GAME.sim().score)) say(name + ' tapping cooked food should serve it');
    // Straight to the busiest convoy
    await p.evaluate(() => { const s = KITCHEN_GAME.sim(); s.index = 6; s.convoy = null; s.gap = 0; s.fire = 70; s.grill = [{ food: 'trout', done: 0.7, was: 'raw' }, { food: 'beans', done: 0.8, was: 'raw' }, { food: 'corn', done: 0.4, was: 'raw' }, null]; KITCHEN_GAME.advance(2.2); });
    await p.evaluate(() => { const s = KITCHEN_GAME.sim(); s.rain = 9; s.raccoon = { state: 'creeping', t: 1.4, side: 1, spot: -1, x: 0, food: null }; s.logs = 5; }); await press('#tarp'); await press('#wood'); await p.evaluate(() => KITCHEN_GAME.advance(1)); await p.waitForTimeout(60); await p.screenshot({ path: `${out}/${name}-busy.png` });
    const r = await p.evaluate(() => { const r = KITCHEN_DRAW.where().raccoon; return r && [r.x, r.y]; }); await tap(...r);
    if (await p.evaluate(() => KITCHEN_GAME.sim().raccoon.state) !== 'running') say(name + ' tapping the raccoon should scare it');
    if (!touch) { // Drag food to an empty spot
      const m = await p.evaluate(() => { const L = KITCHEN_DRAW.where(), s = KITCHEN_GAME.sim(), f = s.grill.findIndex(Boolean); s.grill[3] = null; return [L.sx(f), L.sx(3), L.grate - L.spot * 0.4, s.grill[f].food]; });
      await p.mouse.move(m[0], m[2]); await p.mouse.down(); await p.mouse.move((m[0] + m[1]) / 2, m[2], { steps: 4 }); await p.mouse.move(m[1], m[2], { steps: 4 }); await p.mouse.up();
      if (await p.evaluate(() => KITCHEN_GAME.sim().grill[3] && KITCHEN_GAME.sim().grill[3].food) !== m[3]) say('dragging should move food');
      await p.keyboard.press('Escape'); if (await p.evaluate(() => KITCHEN_GAME.state()) !== 'paused') say('Escape should pause'); await p.screenshot({ path: `${out}/${name}-paused.png` }); await p.keyboard.press('p');
    }
    await p.evaluate(() => KITCHEN_GAME.advance(300)); await p.waitForTimeout(100); await p.screenshot({ path: `${out}/${name}-over.png` });
    if (await p.evaluate(() => KITCHEN_GAME.state()) !== 'over') say(name + ' should have ended');
    await p.waitForTimeout(800); await press('#again'); if (await p.evaluate(() => KITCHEN_GAME.state()) !== 'playing') say(name + ' should start again');
    console.log(name, 'done'); await c.close();
  }
  await b.close(); console.log(bad ? bad + ' problems' : 'OK'); process.exit(bad ? 1 : 0);
})();
