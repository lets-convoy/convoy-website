// Plays the real page with a pretend controller: node games/no-way-back/tests/pad.js [folder for pictures] (needs Playwright)
const { chromium } = require('playwright'), path = require('path'), URL = 'file://' + path.resolve(__dirname, '../index.html'), OUT = process.argv[2];
let bad = 0; const check = (ok, what) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + what); };
(async () => {
  const b = await chromium.launch();
  for (const [w, h, touch, id] of [[1280, 720, 0, 'Xbox Wireless Controller (Vendor: 045e)'], [844, 390, 1, 'DualSense Wireless Controller (Vendor: 054c)']]) {
    const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: !!touch, isMobile: !!touch }), p = await c.newPage(), n = w + 'x' + h + ' ', rest = ms => p.waitForTimeout(ms), state = () => p.evaluate(() => HOT_GAME.state());
    p.on('pageerror', e => check(false, 'error: ' + e.stack));
    await p.addInitScript(id => { window.PAD = { id, index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [window.PAD, null, null, null]; }, id);
    const set = (i, on) => p.evaluate(([i, on]) => { PAD.buttons[i] = { pressed: on, value: +on }; }, [i, on]), hit = async i => { await set(i, true); await rest(80); await set(i, false); await rest(80); }, lean = async (x, y) => { await p.evaluate(a => { PAD.axes = [...a, 0, 0]; }, [x, y]); await rest(130); };
    const me = () => p.evaluate(() => { const s = HOT_GAME.sim(), t = s.trucks[s.players[0].truck]; return { steer: t.input.steer, gas: t.input.gas, push: t.input.push, brake: t.input.brake, honk: s.players[0].honk }; });
    await p.goto(URL); await rest(500); await hit(0); await rest(200); check(await state() === 'playing', n + 'A starts'); if (OUT) await p.screenshot({ path: path.join(OUT, 'pad-' + w + '.png') });
    await p.evaluate(() => HOT_GAME.advance(4)); await lean(0.05, 0); check((await me()).steer === 0, n + 'a worn stick doesn’t steer'); await lean(0.5, 0); const half = (await me()).steer; await lean(1, 0); check(half > 0.2 && half < 0.7 && (await me()).steer === 1, n + 'half a lean is a gentle turn: ' + half.toFixed(2)); await lean(0, 0);
    await set(7, true); await rest(100); check((await me()).gas && !(await me()).push, n + 'the right trigger is the gas'); await set(7, false); await set(6, true); await rest(100); check((await me()).brake, n + 'the left trigger brakes'); await set(6, false);
    await set(0, true); await rest(100); check((await me()).push, n + 'A boosts'); await set(0, false); await set(2, true); await rest(60); check((await me()).honk > 0, n + 'X honks'); await set(2, false);
    await hit(9); check(await state() === 'paused', n + 'Menu pauses'); if (OUT) await p.screenshot({ path: path.join(OUT, 'pad-paused-' + w + '.png') });
    const seen = {}; for (const d of [[0, 0], [0, 1], [1, 0], [1, 0], [0, 1], [1, 0], [0, -1], [-1, 0], [0, 1], [-1, 0], [-1, 0], [0, 1], [0, -1]]) { await lean(...d); await lean(0, 0); seen[await p.evaluate(() => (document.activeElement || {}).id)] = 1; } check(['again', 'restart', 'leave'].every(k => seen[k]), n + 'the stick reaches every button: ' + Object.keys(seen));
    await hit(1); check(await state() === 'playing', n + 'B carries on'); await p.evaluate(() => { window.PAD = null; window.dispatchEvent(new Event('gamepaddisconnected')); }); await rest(150); check(await state() === 'paused', n + 'unplugging pauses'); await c.close();
  }
  await b.close(); console.log(bad ? bad + ' failed' : 'All good'); process.exit(bad ? 1 : 0);
})();
