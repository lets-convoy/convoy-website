// Plays the real page at seven sizes, with keys, touches and a pretend controller: every mountain to the end, turns on one
// device, and the screens in between. Needs Playwright: node games/rockfall/tests/play.js [folder for pictures]
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const root = path.join(__dirname, '../../..'), shots = process.argv[2], TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2' };
let bad = 0;
const check = (ok, words) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); };
const SIZES = [['computer', 1280, 720], ['tablet', 1024, 768, true], ['tablet upright', 768, 1024, true], ['phone', 390, 844, true], ['phone sideways', 844, 390, true], ['small phone', 320, 568, true], ['small phone sideways', 568, 320, true]];

const listening = p => p.waitForFunction(() => performance.now() > 1000); // Rockfall ignores presses for its first 900 ms
(async () => {
  const web = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0].replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] || 'application/octet-stream' }); r.end(d); }); });
  await new Promise(done => web.listen(0, done));
  const url = 'http://localhost:' + web.address().port + '/games/rockfall/';
  // A fresh browser for each size: without a graphics card, one that's drawn several mountains starts missing presses
  const launch = () => chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  let browser;

  for (const [name, w, h, touch] of SIZES) {
    browser = await launch();
    const c = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: !!touch, isMobile: !!touch }), p = await c.newPage(), errors = [];
    p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await p.goto(url); await p.waitForTimeout(600); await listening(p);
    const shot = async n => { if (shots) await p.screenshot({ path: path.join(shots, name.replace(/ /g, '-') + '-' + n + '.png') }); };
    // Nothing runs off the side, buttons are big enough, and what's needed is in sight
    const fits = async (what, ids) => {
      const found = await p.evaluate(ids => {
        const out = [], shown = e => e && e.offsetParent !== null && getComputedStyle(e).visibility !== 'hidden';
        for (const b of document.querySelectorAll('#game button, #game a')) { if (!shown(b)) continue; const r = b.getBoundingClientRect(); if (r.width < 44 || r.height < 43.5) out.push((b.id || b.textContent) + ' is small'); if (r.left < -1 || r.right > innerWidth + 1) out.push((b.id || b.textContent) + ' is off the side'); }
        for (const id of ids) { const e = document.getElementById(id); if (!shown(e)) { out.push(id + ' is hidden'); continue; } const r = e.getBoundingClientRect(), at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (r.bottom > innerHeight + 1 || r.top < -1) out.push(id + ' is out of sight'); else if (!e.contains(at)) out.push(id + ' is covered by ' + (at && (at.id || at.tagName))); }
        const panel = document.getElementById('panel'); if (shown(panel) && panel.scrollWidth > panel.clientWidth + 1) out.push('the panel scrolls sideways');
        return out;
      }, ids);
      check(!found.length, name + ', ' + what + ' fits ' + found.join(', '));
    };
    const tap = async id => { if (touch) await p.tap('#' + id); else await p.click('#' + id); };

    await fits('the start', ['again']); await shot('menu');
    await tap('again'); await p.waitForTimeout(400);
    // The flyover shows the way first, and a tap skips it
    check(await p.evaluate(() => ROCKFALL_GAME.state === 'preview' && document.querySelectorAll('.mark').length === ROCKFALL_GAME.sim.crossings), name + ': it starts with a flyover');
    await fits('the flyover', ['mute']); await shot('flyover'); await p.waitForTimeout(100);
    if (touch) await p.locator('#view').dispatchEvent('pointerdown', { pointerId: 5 }); else await p.keyboard.press('Space');
    await p.waitForTimeout(250); check(await p.evaluate(() => ROCKFALL_GAME.state === 'playing' && ROCKFALL_GAME.sim.rt === 0), name + ': and skips to the start');
    await fits('the hill', touch ? ['t-left', 't-right', 't-go', 'pause', 'mute'] : ['pause', 'mute']); await shot('aim');
    // Aim by key or button, then by dragging, then let go
    if (touch) { await p.locator('#t-right').dispatchEvent('pointerdown', { pointerId: 7 }); await p.waitForTimeout(500); await p.locator('#t-right').dispatchEvent('pointerup', { pointerId: 7 }); }
    else { await p.keyboard.down('KeyD'); await p.waitForTimeout(500); await p.keyboard.up('KeyD'); }
    const a0 = await p.evaluate(() => ROCKFALL_GAME.sim.aim);
    check(a0 > 0.03, name + ': the ' + (touch ? 'button' : 'key') + ' turns the aim');
    const size = p.viewportSize(), at = { pointerId: 9, clientX: size.width / 2, clientY: size.height * 0.4 };
    await p.locator('#view').dispatchEvent('pointerdown', at); await p.locator('#view').dispatchEvent('pointermove', Object.assign({}, at, { clientX: at.clientX - size.width / 4 })); await p.waitForTimeout(300); await p.locator('#view').dispatchEvent('pointerup', at);
    check(await p.evaluate(a0 => ROCKFALL_GAME.sim.aim < a0 - 0.1 && ROCKFALL_GAME.sim.phase === 'aim', a0), name + ': dragging turns it too, and lets nothing go');
    if (touch) await p.locator('#t-go').dispatchEvent('pointerdown', { pointerId: 8 }); else await p.keyboard.press('Space');
    await p.waitForTimeout(600);
    check(await p.evaluate(() => ROCKFALL_GAME.sim.phase === 'roll' && ROCKFALL_GAME.sim.ball.vz < -5), name + ': it lets go');
    // Then you steer it
    const vx = await p.evaluate(() => ROCKFALL_GAME.sim.ball.vx);
    if (touch) await p.locator('#t-right').dispatchEvent('pointerdown', { pointerId: 7 }); else await p.keyboard.down('KeyD');
    // It can't be steered in the air, and how long that lasts in real time depends on how fast this computer draws
    await p.waitForFunction(v => ROCKFALL_GAME.sim.ball.vx > v + 1, vx, { timeout: 15000 }).catch(() => {}); await shot('steering');
    check(await p.evaluate(v => ROCKFALL_GAME.sim.ball.vx > v + 1, vx), name + ': the ' + (touch ? 'button' : 'key') + ' steers it');
    check(await p.evaluate(() => document.getElementById('yours').getBoundingClientRect().width > 0), name + ': yours is marked');
    if (touch) await p.locator('#t-right').dispatchEvent('pointerup', { pointerId: 7 }); else await p.keyboard.up('KeyD');
    // A group hit where you can see it just happens: no slow motion and no replay
    // Put the boulder just above the next group, so it's the one that hits them
    await p.evaluate(() => { const a = ROCKFALL_GAME.sim, c = a.groups.find(q => !q.hit && !q.secret && q.z < a.ball.z - 30).cars[0], b = a.ball; Object.assign(b, { x: c.x, z: c.z + 9, y: ROCKFALL.height(a.g, c.x, c.z + 9) + b.r, vx: 0, vz: -35, vy: 0, air: false }); });
    await p.waitForFunction(() => ROCKFALL_GAME.sim.groups.some(g => g.hit), null, { timeout: 20000 }).catch(() => {});
    await p.waitForTimeout(1800); await shot('hit');
    check(await p.evaluate(() => ROCKFALL_GAME.sim.groups.some(g => g.hit) && !ROCKFALL_GAME.replay && document.getElementById('replay').hidden), name + ': a hit you can see has no replay');
    await p.evaluate(() => ROCKFALL_GAME.step(60)); await p.waitForTimeout(500); await shot('rolling');
    await tap('pause'); await p.waitForTimeout(150); const t0 = await p.evaluate(() => ROCKFALL_GAME.sim.t); await p.waitForTimeout(400);
    check(await p.evaluate(t0 => ROCKFALL_GAME.state === 'paused' && ROCKFALL_GAME.sim.t === t0, t0), name + ': pause stops it');
    await fits('the pause screen', ['again', 'leave']); await tap('again');
    await p.evaluate(() => { while (ROCKFALL_GAME.state === 'playing') { ROCKFALL_GAME.act(); ROCKFALL_GAME.step(60 * 60); } ROCKFALL_GAME.skip(); }); await p.waitForTimeout(1200);
    check(await p.evaluate(() => ROCKFALL_GAME.state === 'over'), name + ': the go ends with its boulder');
    await fits('the end', ['again', 'share-text']); await shot('end');
    // Six figures and more, saved bests, and the longest words
    await p.evaluate(() => { for (const id of ['ophirpass', 'engineerpass', 'imogenepass', 'blackbearpass', 'poughkeepsiegulch']) localStorage.setItem('rockfall-best2-' + id, '5888800'); });
    await p.reload(); await p.waitForTimeout(400); await listening(p); await fits('the start with bests', ['again']);
    // Two taking turns
    await p.locator('#players button').nth(1).click(); await tap('again');
    await p.evaluate(() => { ROCKFALL_GAME.step(0); while (ROCKFALL_GAME.state === 'playing') { ROCKFALL_GAME.act(); ROCKFALL_GAME.step(60 * 60); } ROCKFALL_GAME.skip(); }); await p.waitForTimeout(1100);
    check(await p.evaluate(() => ROCKFALL_GAME.state === 'handover'), name + ': it passes to the second player'); await fits('passing it on', ['again']);
    await tap('again'); await p.evaluate(() => { ROCKFALL_GAME.step(0); while (ROCKFALL_GAME.state === 'playing') { ROCKFALL_GAME.act(); ROCKFALL_GAME.step(60 * 60); } ROCKFALL_GAME.skip(); }); await p.waitForTimeout(1100);
    check(await p.evaluate(() => ROCKFALL_GAME.state === 'over' && ROCKFALL_GAME.results.length === 2), name + ': both have a score'); await fits('the winner', ['again', 'share-text']); await shot('turns');
    // The round carries on down the pack, adding up
    const round = () => p.evaluate(() => { ROCKFALL_GAME.step(0); while (ROCKFALL_GAME.state === 'playing') { ROCKFALL_GAME.act(); ROCKFALL_GAME.step(60 * 60); } ROCKFALL_GAME.skip(); });
    const top = () => p.evaluate(() => Math.max(...[...document.querySelectorAll('#results li')].map(li => +li.textContent.replace(/\D/g, ''))));
    check(await p.evaluate(() => /^Next: /.test(document.getElementById('again').textContent)), name + ': the next mountain is offered');
    const first = await top(), was = await p.evaluate(() => ROCKFALL_GAME.sim.map);
    await tap('again'); check(await p.evaluate(was => ROCKFALL_GAME.sim.map !== was, was), name + ': on to it');
    await round(); await p.waitForTimeout(1100); await tap('again'); await round(); await p.waitForTimeout(1100);
    check(await top() > first, name + ': and the totals add up: ' + first + ' then ' + await top()); await fits('the totals', ['again', 'share-text']); await shot('totals');
    check(!errors.length, name + ': no errors ' + errors.slice(0, 3).join(' | '));
    await browser.close();
  }

  // A crash somewhere else is shown again, with the game stopped where it was
  browser = await launch();
  const r = await browser.newPage(); await r.goto(url); await r.evaluate(() => localStorage.setItem('rockfall-map', JSON.stringify('crater2'))); await r.reload(); await r.waitForTimeout(400); await listening(r); // letting go straight hits one far off
  await r.click('#again'); await r.waitForTimeout(700); await r.keyboard.press('Space'); await r.waitForTimeout(700); await r.keyboard.press('Space');
  check(await r.waitForFunction(() => ROCKFALL_GAME.replay, null, { timeout: 120000 }).then(() => true, () => false), 'a crash you weren’t in gets a replay');
  const now = () => r.evaluate(() => [ROCKFALL_GAME.sim.t, ROCKFALL_GAME.sim.ball.x, ROCKFALL_GAME.sim.ball.z].join());
  const stopped = await now(); await r.waitForTimeout(700);
  check(await r.evaluate(() => !document.getElementById('replay').hidden) && await now() === stopped, 'it says so, and the game waits');
  await r.keyboard.press('Space'); await r.waitForFunction(() => !ROCKFALL_GAME.replay, null, { timeout: 30000 }).catch(() => {}); await r.waitForTimeout(500);
  check(await r.evaluate(() => !ROCKFALL_GAME.replay && document.getElementById('replay').hidden) && await now() !== stopped, 'Space skips it, and the game goes on');
  await browser.close();

  // Every mountain, and a controller
  browser = await launch();
  const p = await browser.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => { window.PRETEND = { axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), connected: true, index: 0, id: 'Xbox' }; navigator.getGamepads = () => [window.PRETEND]; });
  await p.goto(url); await p.bringToFront(); await p.waitForTimeout(400); await listening(p);
  // A press has to last a few frames, which are slow without a graphics card
  const frames = () => p.evaluate(() => new Promise(done => { let n = 3; const next = () => --n ? requestAnimationFrame(next) : done(); requestAnimationFrame(next); }));
  const press = async n => { await frames(); await p.evaluate(n => { PRETEND.buttons[n] = { pressed: true, value: 1 }; }, n); await frames(); await p.evaluate(n => { PRETEND.buttons[n] = { pressed: false, value: 0 }; }, n); await frames(); };
  await press(0); check(await p.evaluate(() => ROCKFALL_GAME.state === 'preview'), 'controller: A starts');
  await p.waitForTimeout(600); await press(0); check(await p.evaluate(() => ROCKFALL_GAME.state === 'playing'), 'controller: A skips the flyover');
  await press(0); check(await p.evaluate(() => ROCKFALL_GAME.sim.phase === 'roll'), 'controller: A lets go');
  await press(9); check(await p.evaluate(() => ROCKFALL_GAME.state === 'paused'), 'controller: Menu pauses');
  await press(9); check(await p.evaluate(() => ROCKFALL_GAME.state === 'playing'), 'controller: and carries on');
  for (const id of ['daily', 'ophirpass', 'engineerpass', 'imogenepass', 'blackbearpass', 'poughkeepsiegulch']) {
    await p.evaluate(() => localStorage.removeItem('rockfall-map')); // Or it opens on the next mountain's pack
    await p.goto(url); await p.waitForTimeout(300); await listening(p); await p.click('#maps [data-map=' + id + ']'); await p.click('#again');
    await p.evaluate(() => { ROCKFALL_GAME.step(0); while (ROCKFALL_GAME.state === 'playing') { ROCKFALL_GAME.act(); ROCKFALL_GAME.step(60 * 60); } ROCKFALL_GAME.skip(); }); await p.waitForTimeout(500);
    check(await p.evaluate(id => ROCKFALL_GAME.state === 'over' && (id === 'daily' ? /^daily-/.test(ROCKFALL_GAME.sim.map) : ROCKFALL_GAME.sim.map === id), id), id + ' plays to the end');
  }
  // Today's Mountain: practice costs nothing, and only a real run uses a try
  await p.goto(url); await p.evaluate(() => (localStorage.removeItem('rockfall-days'), localStorage.removeItem('rockfall-map'))); await p.reload(); await p.waitForTimeout(300); await listening(p); await p.click('#maps [data-map=daily]');
  const used = () => p.evaluate(() => { const d = JSON.parse(localStorage.getItem('rockfall-days') || '{}'); return Object.values(d).reduce((n, q) => n + (q.n || 0), 0); });
  const roll = async () => { await p.click('#again'); await p.evaluate(() => { ROCKFALL_GAME.step(0); while (ROCKFALL_GAME.state === 'playing') { ROCKFALL_GAME.act(); ROCKFALL_GAME.step(60 * 60); } ROCKFALL_GAME.skip(); }); await p.waitForTimeout(1100); };
  const picked = () => p.evaluate(() => document.getElementById('kinds').hidden ? 'none' : document.querySelector('#kinds [aria-checked=true]').id);
  check(await picked() === 'practice', 'daily: it starts on practice');
  await roll(); await roll(); check(await used() === 0, 'daily: practice uses no try');
  for (let n = 1; n <= 3; n++) { await p.click('#real'); await roll(); check(await used() === n && await picked() === (n < 3 ? 'practice' : 'none'), 'daily: real run ' + n + ' uses one, then it is back to practice'); }
  await roll(); check(await used() === 3, 'daily: after three it is all practice');
  await p.click('#leave'); await p.click('#maps [data-map=ophirpass]'); check(await picked() === 'none', 'daily: the passes have no choice to make');
  // A whole pack, in order: the flyover afterwards, on to the next mountain, then the total
  await p.goto(url); await p.waitForTimeout(300); await listening(p);
  const missing = [];
  for (let k = 0, all = await p.evaluate(() => ROCKFALL_PACKS.map(q => q.maps)); k < all.length; k++) {
    const shown = await p.$$eval('#maps button:not([hidden]):not([data-map=daily])', list => list.map(q => q.dataset.map));
    if (String(shown) !== String(all[k])) missing.push(all[k].join(' '));
    await p.click('#pack-on');
  }
  check(!missing.length, 'every pack offers each of its mountains' + (missing.length ? ': not ' + missing.join(', ') : ''));
  await p.click('#pack-on');
  for (let n = 1; n <= 3; n++) {
    await p.click('#again'); await p.evaluate(() => { ROCKFALL_GAME.step(0); while (ROCKFALL_GAME.state === 'playing') { ROCKFALL_GAME.act(); ROCKFALL_GAME.step(60 * 60); } }); await p.waitForTimeout(600);
    check(await p.evaluate(() => ROCKFALL_GAME.state === 'recap' && document.querySelectorAll('.mark.missed, .mark.some, .mark.all').length >= 6), 'area ' + n + ': a flyover shows what was hit');
    await p.waitForTimeout(600); await p.keyboard.press('Space'); await p.waitForTimeout(1100);
    check(await p.evaluate(n => ROCKFALL_GAME.state === 'over' && (n < 3 ? /^Next: / : / total$/).test(document.getElementById('again').textContent), n), 'area ' + n + ': Space skips it, and the next step is offered');
  }
  await p.click('#again'); await p.waitForTimeout(1100);
  check(await p.evaluate(() => /all 3 mountains/.test(document.getElementById('note').textContent) && +localStorage.getItem('rockfall-area-homeroads') > 0 && /^Next: Nosebleed/.test(document.getElementById('again').textContent)), 'area: the three add up, and the next pack follows');
  check(!errors.length, 'no errors ' + errors.join(' | '));
  await browser.close(); web.close(); console.log(bad ? bad + ' problems' : 'all ok'); process.exit(bad ? 1 : 0);
})();
