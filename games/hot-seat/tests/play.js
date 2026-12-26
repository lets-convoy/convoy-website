// Plays the real page at seven sizes, with real keys and touches, and takes pictures: node games/hot-seat/tests/play.js [folder for pictures] [size] (needs Playwright)
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const out = process.argv[2] || '/tmp/hot-seat', only = process.argv[3]; fs.mkdirSync(out, { recursive: true });
const page = process.env.PAGE || 'file://' + path.resolve(__dirname, '../index.html');
const SIZES = [['phone', 390, 760, 1], ['side', 844, 390, 1], ['small', 320, 568, 1], ['smallside', 568, 320, 1], ['tablet', 820, 1180, 1], ['desk', 1280, 800, 0], ['wide', 1920, 700, 0]].filter(s => !only || s[0] === only);
const BEST = { pace: 0.97, bend: 0.78, soft: 1, push: true, honk: true, pass: true };
(async () => {
  const b = await chromium.launch(); let bad = 0; const say = m => { bad++; console.log('  PROBLEM', m); };
  for (const [name, width, height, touch] of SIZES) {
    const c = await b.newContext({ viewport: { width, height }, hasTouch: !!touch, isMobile: !!touch, deviceScaleFactor: touch ? 2 : 1 }), p = await c.newPage(), E = (f, a) => p.evaluate(f, a), cdp = await c.newCDPSession(p);
    p.on('pageerror', e => say(name + ' ' + e.message)); p.on('requestfailed', r => say(name + ' missing ' + r.url())); p.on('console', m => { if (m.type() === 'error') say(name + ' ' + m.text()); });
    const shot = n => p.screenshot({ path: `${out}/${name}-${n}.png` }), state = () => E(() => HOT_GAME.state()), rest = ms => p.waitForTimeout(ms);
    const press = async s => { const r = await p.locator(s).boundingBox(); if (!r) return say(name + ' no ' + s); const x = r.x + r.width / 2, y = r.y + r.height / 2; await (touch ? p.touchscreen.tap(x, y) : p.mouse.click(x, y)); };
    const finger = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
    // Nothing cut off, too small to press, or on top of something else
    const fits = async what => { const wrong = await E(() => {
      const all = [...document.querySelectorAll('#game button, #game a, #tip, #huds *, #title, #note, #table')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height && getComputedStyle(e).visibility !== 'hidden'; }), box = e => e.getBoundingClientRect(), list = document.documentElement.scrollWidth > innerWidth ? ['page scrolls sideways'] : [];
      for (const e of all) { const r = box(e), id = e.id || e.className.baseVal || e.className || e.tagName, panel = e.closest('#panel'); if (r.left < -1 || r.right > innerWidth + 1 || !panel && (r.top < -1 || r.bottom > innerHeight + 1)) list.push(id + ' cut off'); if (e.tagName === 'BUTTON' && !e.closest('#stages') && (r.width < 43 || r.height < 43)) list.push(id + ' small'); }
      const main = document.querySelector('#again'); if (!document.querySelector('#panel').hidden && main && main.getClientRects().length && box(main).bottom > innerHeight) list.push('main button needs scrolling');
      const press = all.filter(e => e.tagName === 'BUTTON' && !e.closest('#panel')); if (document.querySelector('#panel').hidden) press.forEach((a, i) => press.slice(i + 1).forEach(z => { const p = box(a), q = box(z); if (Math.hypot(p.left + p.width / 2 - q.left - q.width / 2, p.top + p.height / 2 - q.top - q.height / 2) < (Math.min(p.width, p.height) + Math.min(q.width, q.height)) / 2 - 1) list.push(a.id + ' covers ' + z.id); }));
      return list; }); if (wrong.length) say(`${name} ${what}: ${wrong.join(', ')}`); };
    await p.goto(page); await rest(500); await shot('menu'); await fits('menu');
    if (touch) await press('#again'); else await p.keyboard.press('Space'); await rest(150); if (await state() !== 'playing') say(name + ' did not start');
    if (touch) { if (!await E(() => !!document.fullscreenElement)) say(name + ' should be full screen'); await E(() => document.exitFullscreen()); await rest(300); if (await state() !== 'paused') say(name + ' leaving full screen should pause'); await shot('paused'); await fits('paused'); await press('#again'); await rest(200); }
    await E(() => HOT_GAME.advance(5)); await rest(120); await shot('road'); await fits('road');
    const gap = await E(() => { const c = document.querySelector('.call'), t = document.querySelector('#tip'), was = [c.hidden, t.hidden]; c.hidden = t.hidden = false; const g = t.getBoundingClientRect().top - c.getBoundingClientRect().bottom; c.hidden = was[0]; t.hidden = was[1]; return g; }); if (gap < 6) say(name + ' the tip touches the pace note: ' + gap.toFixed(0));
    // Steering, pushing and braking, by hand
    const me = () => E(() => { const G = HOT_GAME, t = G.sim().trucks[G.views()[0].truck]; return { i: t.i, steer: t.input.steer, push: t.input.push, brake: t.input.brake, heat: t.heat }; });
    if (touch) {
      const y = height * 0.55, q = await p.locator('#t-push').boundingBox(), px = q.x + q.width / 2, py = q.y + q.height / 2;
      await finger('touchStart', [[width * 0.25, y, 1]]); await finger('touchMove', [[width * 0.25 + 30, y, 1]]); await finger('touchStart', [[width * 0.25 + 30, y, 1], [px, py, 2]]); await rest(150); let t = await me(); if (!(t.steer > 0.2) || !t.push) say(name + ' two thumbs should steer and push: ' + JSON.stringify(t)); await shot('thumbs');
      await finger('touchEnd', []); await rest(100); t = await me(); if (t.steer || t.push) say(name + ' should let go: ' + JSON.stringify(t));
    } else {
      await p.keyboard.down('a'); await p.keyboard.down('ArrowUp'); await rest(150); let t = await me(); if (t.steer !== -1 || !t.push) say('A and up should steer and push: ' + JSON.stringify(t)); await p.keyboard.up('a'); await p.keyboard.up('ArrowUp'); await p.keyboard.down('s'); await rest(100); t = await me(); if (!t.brake || t.steer) say('S should brake'); await p.keyboard.up('s');
      await p.keyboard.press('Escape'); if (await state() !== 'paused') say('Escape should pause'); await shot('paused'); await fits('paused'); await p.keyboard.press('Escape'); if (await state() !== 'paused') say('Escape should not start it again'); await p.keyboard.press('p'); if (await state() !== 'playing') say('P should start it again');
    }
    const was = (await me()).i; if (touch) await press('#t-hop'); else await p.keyboard.press('Space'); await rest(200); await shot('hop'); await rest(500); if ((await me()).i === was) say(name + ' should have hopped');
    if (touch) await press('#t-honk'); else await p.keyboard.press('h'); await rest(60); if (!await E(() => HOT_GAME.sim().players[0].honk > 0 || HOT_GAME.sim().trucks.some(t => t.honks))) say(name + ' should have honked');
    // Then the whole rally, with the computer's hands on the wheel
    await E(h => HOT_GAME.drive(h), BEST); await rest(1500); const fps = await E(() => Math.round(HOT_GAME.fps()));
    let n = 0; while (await state() !== 'over' && n++ < 7) {
      await E(() => HOT_GAME.advance(38)); await rest(200); await shot('stage' + n); await fits('stage ' + n); await E(() => HOT_GAME.advance(200)); await rest(900); const st = await state(); if (n === 1) { await shot('done'); await fits('done'); }
      if (st === 'done') { if (touch) await press('#again'); else await p.keyboard.press('Space'); await rest(300); if (await state() !== 'playing') say(name + ' the next stage did not start'); }
    }
    const end = await E(() => [HOT_GAME.state(), HOT_GAME.stage() + 1, HOT_GAME.total(), HOT_GAME.sim().over]); if (end[0] !== 'over' || end[1] !== 6 || end[3] !== 'home') say(name + ' should have won the rally: ' + end); await rest(700); await shot('won'); await fits('won');
    // The end screen forgets nothing, and doing nothing loses
    if (touch) await press('#again'); else await p.keyboard.press('Space'); await rest(300); if (await state() !== 'playing') say(name + ' should drive again'); await E(() => { HOT_GAME.drive(null); HOT_GAME.enter(3); HOT_GAME.advance(300); }); await rest(1500); if (await E(() => HOT_GAME.sim().over) !== 'closed') say(name + ' doing nothing should lose'); await shot('closed'); await fits('closed');
    console.log(name, 'done', end.join(' '), fps + ' fps'); await c.close();
  }
  await b.close(); console.log(bad ? bad + ' problems' : 'OK'); process.exit(bad ? 1 : 0);
})();
