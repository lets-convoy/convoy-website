// Plays the real page at several sizes, with real taps, and takes pictures: node games/camp-kitchen/tests/play.js [folder for pictures] (needs Playwright)
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const out = process.argv[2] || '/tmp/kitchen'; fs.mkdirSync(out, { recursive: true });
const page = process.env.PAGE || 'file://' + path.resolve(__dirname, '../index.html');
const SIZES = [['phone', 390, 760, 1], ['chat', 390, 600, 1], ['small', 320, 568, 1], ['side', 844, 390, 1], ['smallside', 568, 320, 1], ['tablet', 820, 1180, 1], ['desk', 1280, 800, 0]];
(async () => {
  const b = await chromium.launch(); let bad = 0; const say = m => { bad++; console.log('  PROBLEM', m); };
  for (const [name, width, height, touch] of SIZES) {
    const c = await b.newContext({ viewport: { width, height }, hasTouch: !!touch, isMobile: !!touch, deviceScaleFactor: touch ? 2 : 1 }), p = await c.newPage(), E = (f, a) => p.evaluate(f, a);
    p.on('pageerror', e => say(name + ' ' + e.message)); p.on('requestfailed', r => say(name + ' missing ' + r.url()));
    await p.goto(page); await p.waitForTimeout(300); await p.screenshot({ path: `${out}/${name}-menu.png` });
    const tap = (x, y) => touch ? p.touchscreen.tap(x, y) : p.mouse.click(x, y), press = async s => { const r = await p.locator(s).boundingBox(); await tap(r.x + r.width / 2, r.y + r.height / 2); };
    const at = async (t, wait = 2.5) => { const q = await E(t => KITCHEN_DRAW.point(KITCHEN_GAME.sim(), t), t); if (q.x < 0 || q.y < 0 || q.x > width || q.y > height) say(name + ' off screen: ' + JSON.stringify(t)); await tap(q.x, q.y); await E(w => KITCHEN_GAME.advance(w), wait); };
    const hand = () => E(() => KITCHEN_GAME.sim().cooks[0].hand), grill = i => E(i => KITCHEN_GAME.sim().grill[i], i), kind = async () => { const h = await hand(); return h && h.kind; };
    await press('#again'); await p.waitForTimeout(80); if (await E(() => KITCHEN_GAME.state()) !== 'playing') say(name + ' did not start');
    if (await E(() => !!document.fullscreenElement) !== !!touch) say(name + (touch ? ' should be full screen' : ' should not be full screen'));
    if (touch) { await E(() => document.exitFullscreen()); await p.waitForTimeout(300); if (await E(() => KITCHEN_GAME.state()) !== 'paused') say(name + ' leaving full screen should pause'); await press('#again'); await p.waitForTimeout(300); if (!await E(() => document.fullscreenElement && KITCHEN_GAME.state() === 'playing')) say(name + ' should be back in full screen'); }
    const wide = await E(() => [document.documentElement.scrollWidth > innerWidth && 'page', ...[...document.querySelectorAll('button, #tip, .hud > *')].map(e => { const r = e.getBoundingClientRect(); return r.width && (r.left < -1 || r.right > innerWidth + 1 || e.tagName === 'BUTTON' && (r.width < 43 || r.height < 43)) && (e.id || e.className); })].filter(Boolean)); if (wide.length) say(name + ' cut off or small: ' + wide);
    // Everything on the ground can be tapped, and is big enough
    const small = await E(() => { const s = KITCHEN_GAME.sim(), miss = []; for (const n of Object.keys(KITCHEN_SIM.MAPS[s.map].places).filter(n => (n !== 'steak' && n !== 'chili') || s.menu().includes(n))) { const q = KITCHEN_DRAW.point(s, { type: n }); for (const [x, y] of [[0, 0], [20, 0], [-20, 0], [0, -18]]) { const h = KITCHEN_DRAW.hit(s, Math.min(innerWidth - 2, Math.max(2, q.x + x)), q.y + y); if (h.type !== n) miss.push(n); } } return miss; }); if (small.length) say(name + ' hard to tap: ' + small);
    // One dish from crate to truck
    await at({ type: 'sausage' }); if (await kind() !== 'food') say(name + ' should be holding sausages');
    // The flames are what people aim for. Food tapped there goes on the burner above, not up in smoke.
    const flames = await E(() => { const L = KITCHEN_DRAW.where(); return { x: L.sx(2), y: L.ground - L.spot * 0.25 }; }); await tap(flames.x, flames.y); await E(() => KITCHEN_GAME.advance(2.5)); if (!await grill(2)) say(name + ' food tapped on the flames should go on the burner');
    await E(() => { KITCHEN_GAME.sim().grill[2] = null; }); await at({ type: 'sausage' });
    await at({ type: 'grill', i: 1 }); if (!await grill(1)) say(name + ' sausages should be on the grill');
    await E(() => { const s = KITCHEN_GAME.sim(); s.grill[1].done = 0.6; }); await at({ type: 'grill', i: 1 }, 1); let h = await hand(); if (!h || h.plated || h.done > 0.5) say(name + ' lifting it early should leave it raw and cooler');
    await E(() => { while (!KITCHEN_GAME.sim().waiting(0)) KITCHEN_GAME.advance(0.2); }); const before = await E(() => KITCHEN_GAME.sim().slots[0].truck.patience); await at({ type: 'truck', i: 0 }, 2);
    if (await hand() || await E(b => b - KITCHEN_GAME.sim().slots[0].truck.patience, before) < 8) say(name + ' raw food should cost patience'); await E(() => KITCHEN_GAME.advance(0)); await p.screenshot({ path: `${out}/${name}-raw.png` });
    await E(() => { KITCHEN_GAME.sim().grill[2] = { food: 'sausage', done: 1.1, was: 'ready' }; }); await at({ type: 'grill', i: 2 }, 2); await at({ type: 'truck', i: 0 }, 2); if (!await E(() => KITCHEN_GAME.sim().fed)) say(name + ' should have fed a truck');
    await E(() => KITCHEN_GAME.advance(2)); await at({ type: 'truck', i: 0 }); if (await kind() !== 'dirty') say(name + ' should be holding a dirty plate'); await at({ type: 'wash' }, 4); if (await hand()) say(name + ' plate should be washed');
    // Unwanted food goes in the trash. A full can brings a bear, and emptying it in time sends the bear off.
    const binned = () => E(() => ({ n: KITCHEN_GAME.sim().trash, bear: KITCHEN_GAME.sim().bear && KITCHEN_GAME.sim().bear.state }));
    await at({ type: 'sausage' }); await at({ type: 'trash' }, 3); if (await hand() || (await binned()).n !== 1) say(name + ' food should go in the trash');
    await E(() => { KITCHEN_GAME.sim().trash = 3; }); await at({ type: 'sausage' }); await at({ type: 'trash' }, 2.2); if ((await binned()).bear !== 'eyes') say(name + ' a full can should bring a bear');
    await E(() => KITCHEN_GAME.advance(0)); await p.screenshot({ path: `${out}/${name}-eyes.png` });
    await at({ type: 'trash' }, 4.5); let t = await binned(); if (t.n || t.bear) say(name + ' emptying should send the bear off: ' + JSON.stringify(t));
    // Left alone, it eats what's on the grill and flattens whoever is in the way
    await E(() => { const s = KITCHEN_GAME.sim(), c = s.cooks[0], p = KITCHEN_SIM.MAPS[s.map].places.trash.stand; c.plan = []; c.x = p[0]; c.y = p[1]; s.grill[0] = { food: 'sausage', done: 0.2, was: 'raw' }; s.trash = 4; s.bear = Object.assign({ state: 'coming', t: 0, hit: 0 }, s.prowl()); KITCHEN_GAME.advance(1.2); });
    if (!await E(() => KITCHEN_GAME.sim().cooks[0].down > 0)) say(name + ' the bear should swat the cook');
    await p.screenshot({ path: `${out}/${name}-swat.png` }); await E(() => KITCHEN_GAME.advance(2)); await p.screenshot({ path: `${out}/${name}-bear.png` });
    await E(() => KITCHEN_GAME.advance(6)); if (await grill(0) || (await binned()).bear) say(name + ' the bear should eat from the grill and leave');
    await E(() => { KITCHEN_GAME.sim().cooks[0].down = 0; });
    await at({ type: 'wood' }, 4); await at({ type: 'fire' }, 3); if (await hand()) say(name + ' log should be on the fire');
    // The last convoy at its worst
    await E(() => { const s = KITCHEN_GAME.sim(); s.hungry = 1; s.convoy = 7; s.queue = s.queue.slice(-9); s.slots.forEach((x, i) => { x.truck = Object.assign(s.queue.shift(), { state: 'waiting' }); x.truck.patience *= [0.25, 0.8, 0.5][i]; x.dirty = i; }); s.fire = 66; s.wind = s.blow = 0.9; s.grill = [{ food: 'trout', done: 0.7, was: 'raw' }, { food: 'beans', done: 1.1, was: 'ready' }, { food: 'corn', done: 2.1, was: 'burnt' }, null]; s.raccoons = [{ id: 99, state: 'creeping', t: 1, side: -1, x: 1.4, y: KITCHEN_SIM.MAPS[s.map].fire.y + 1.8, food: null }]; s.cooks[0].hand = { kind: 'food', food: 'corn', prepped: true, done: 0, plated: false }; KITCHEN_GAME.advance(0.6); });
    await p.waitForTimeout(60); await p.screenshot({ path: `${out}/${name}-busy.png` }); await at({ type: 'raccoon', id: 99 }, 1.6); if (await E(() => KITCHEN_GAME.sim().raccoons.some(r => r.id === 99 && r.state !== 'running'))) say(name + ' the raccoon should run');
    if (!touch) { await p.keyboard.down('a'); await p.waitForTimeout(300); const x = await E(() => KITCHEN_GAME.sim().cooks[0].moving); await p.keyboard.up('a'); if (!x) say('A should run left'); await p.keyboard.press('Escape'); if (await E(() => KITCHEN_GAME.state()) !== 'paused') say('Escape should pause'); await p.keyboard.press('p'); }
    // Up high: flip a steak, serve a bowl from the pot, get hit by a side-by-side, and see each country
    await E(() => { const s = KITCHEN_GAME.sim(), c = s.cooks[0]; s.follow = true; s.convoy = 11; s.hungry = 0; s.raccoons = []; s.bear = null; c.hand = null; c.plan = []; c.down = 0; s.fire = 80; s.plates = 6; s.grill = [{ food: 'steak', done: 0.55, was: 'raw', flipped: false }, { food: 'chili', done: 1.1, was: 'ready', n: 3 }, null, null]; KITCHEN_GAME.advance(0.1); });
    const hard = await E(() => { const s = KITCHEN_GAME.sim(), miss = []; for (const n of ['steak', 'chili']) { const q = KITCHEN_DRAW.point(s, { type: n }); for (const [x, y] of [[0, 0], [18, 0], [-18, 0]]) if (KITCHEN_DRAW.hit(s, q.x + x, q.y + y).type !== n) miss.push(n); } return miss; }); if (hard.length) say(name + ' hard to tap: ' + hard);
    await p.waitForTimeout(60); await p.screenshot({ path: `${out}/${name}-high.png` });
    await at({ type: 'grill', i: 0 }, 1.5); if (!(await grill(0) || {}).flipped) say(name + ' the steak should be flipped');
    await at({ type: 'grill', i: 1 }, 1.5); if ((await grill(1) || {}).n !== 2 || (await hand() || {}).food !== 'chili') say(name + ' should take one bowl of three');
    await E(() => { const s = KITCHEN_GAME.sim(), c = s.cooks[0], y = KITCHEN_SIM.MAPS[s.map].lane; c.plan = []; c.x = 4; c.y = y; s.buggy = { side: -1, t: 0, x: -1.4, hit: 0 }; KITCHEN_GAME.advance(1); }); await p.waitForTimeout(60); await p.screenshot({ path: `${out}/${name}-warn.png` });
    await E(() => KITCHEN_GAME.advance(1.75)); await p.waitForTimeout(30); await p.screenshot({ path: `${out}/${name}-buggy.png` }); await E(() => KITCHEN_GAME.advance(0.4)); if (!await E(() => KITCHEN_GAME.sim().cooks[0].down > 0)) say(name + ' the side-by-side should knock the cook down');
    for (const [level, look] of [[8, 'aspen'], [9, 'snow'], [10, 'redrock'], [11, 'pines'], [12, 'dark']]) { await E(l => { KITCHEN_GAME.sim().convoy = l; KITCHEN_GAME.sim().cooks[0].down = 0; KITCHEN_GAME.advance(0.1); }, level); await p.waitForTimeout(60); await p.screenshot({ path: `${out}/${name}-${look}.png` }); }
    await E(() => { const s = KITCHEN_GAME.sim(); s.follow = false; s.convoy = 7; s.buggy = null; s.buggyIn = 0; });
    // A level ends on its own screen, and the next is somewhere new
    await E(() => { const s = KITCHEN_GAME.sim(); window.NEXT = s.queue[0].convoy; s.convoy = NEXT - 1; s.hungry = 0; s.slots.forEach(x => { x.truck = null; }); KITCHEN_GAME.advance(0.1); });
    await p.waitForTimeout(150); if (!await E(() => KITCHEN_GAME.sim().between && !document.getElementById('panel').hidden)) say(name + ' the level should end with a screen'); await p.screenshot({ path: `${out}/${name}-done.png` });
    const low = await E(() => { const r = document.getElementById('again').getBoundingClientRect(); return r.bottom > innerHeight; }); if (low) say(name + ' Drive on is off screen');
    await p.waitForTimeout(800); await press('#again'); await p.waitForTimeout(500); if (!await E(() => !KITCHEN_GAME.sim().between && KITCHEN_GAME.sim().convoy === NEXT && document.getElementById('panel').hidden)) say(name + ' should have driven on'); await p.screenshot({ path: `${out}/${name}-drive.png` });
    for (let l = 0; l < 8; l++) { await E(l => { KITCHEN_GAME.sim().convoy = l; KITCHEN_GAME.advance(0.1); }, l); await p.waitForTimeout(1500); await p.screenshot({ path: `${out}/${name}-camp${l + 1}.png` }); }
    // A whole evening of nothing, then one with the helper and a computer in your place
    await E(() => { for (let i = 0; i < 13; i++) { KITCHEN_GAME.advance(400); KITCHEN_GAME.next(); } }); if (await E(() => KITCHEN_GAME.state()) !== 'over') say(name + ' should have ended'); await p.waitForTimeout(800); await press('#helper'); if (await E(() => KITCHEN_GAME.sim().crew) !== 2) say(name + ' should have a helper');
    const end = await E(() => { const G = KITCHEN_GAME; let n = 0; while (G.state() === 'playing' && n++ < 12000) { const s = G.sim(); if (s.state === 'playing' && !s.cooks[0].plan.length) { const t = KITCHEN_BOT.next(s, 0, {}); if (t) s.send(0, t); } G.advance(0.1); if (G.sim().between) G.next(); } return [G.state(), G.sim().state, G.sim().score, G.sim().hungry]; }); await p.waitForTimeout(80); await p.screenshot({ path: `${out}/${name}-over.png` }); if (end[0] !== 'over') say(name + ' helper evening should end');
    console.log(name, 'done', end.join(' ')); await c.close();
  }
  await b.close(); console.log(bad ? bad + ' problems' : 'OK'); process.exit(bad ? 1 : 0);
})();
