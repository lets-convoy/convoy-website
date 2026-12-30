// Drives whole circuits as one trip through the real page: each finish runs on into the next start, and nothing stops for a panel.
//   node games/no-way-back/tests/trip.js [folder for pictures] [size] (needs Playwright)
// The desktop size runs at normal speed, so its frame times mean something. The others go five times as fast, or SPEED times
const { chromium } = require('playwright'), path = require('path'), fs = require('fs'), FAST = require('../../../assets/tests/fast.js');
const out = process.argv[2] || '/tmp/no-way-back-trip', only = process.argv[3]; fs.mkdirSync(out, { recursive: true });
const page = process.env.PAGE || 'file://' + path.resolve(__dirname, '../index.html');
const SIZES = [['desk', 1280, 800, 0, 'long-haul'], ['phone', 390, 760, 1, 'deep-winter'], ['side', 844, 390, 1, 'canyon-country'], ['small', 320, 568, 1, 'home-roads'], ['smallside', 568, 320, 1, 'high-country']].filter(s => !only || s[0] === only);
const BEST = { pace: 1, bend: 0.8, alone: true };
(async () => {
  const b = await chromium.launch(process.env.GPU ? { args: ['--use-angle=' + (process.platform === 'darwin' ? 'metal' : 'd3d11'), '--enable-gpu', '--ignore-gpu-blocklist'] } : {}); let bad = 0; const check = (ok, m) => { if (!ok) { bad++; console.log('  PROBLEM', m); } };
  for (const [name, width, height, touch, id] of SIZES) {
    const c = await b.newContext({ viewport: { width, height }, hasTouch: !!touch, isMobile: !!touch }), p = await c.newPage(); p.on('pageerror', e => check(false, name + ' ' + e.message));
    if (name !== 'desk') { await FAST.install(p); await p.addInitScript(k => hurry(k, Date.now()), +process.env.SPEED || 5); }
    await p.goto(page); await p.waitForTimeout(400);
    const E = (f, a) => p.evaluate(f, a), shot = n => p.screenshot({ path: path.join(out, name + '-' + n + '.png') });
    const info = await E(([id, how]) => { const G = HOT_GAME, c = HOT_CIRCUITS.find(c => c.id === id); G.begin(HOT_STAGES.findIndex(s => s.id === c.stages[0])); G.drive(how); return c.stages; }, [id, BEST]);
    for (let n = 0; n < info.length; n++) {
      const last = n === info.length - 1;
      // Nearly to the finish in one go, then the rest frame by frame, with the drawing on
      await E(() => { const G = HOT_GAME, s = G.sim(); while (G.sim() === s && !s.over && s.trucks[0].s < s.road.finish - 850 && !s.trucks[0].out) G.advance(0.5); });
      const r = await E(() => new Promise(done => { const G = HOT_GAME, s = G.sim(), gaps = []; let was = 0, t0 = performance.now(); (function f(now) { if (was) gaps.push(now - was); was = now; if (G.sim() !== s || G.state() !== 'playing' || now - t0 > 120000) done({ gaps: gaps.sort((a, b) => a - b), link: !!G.sim().link, state: G.state(), at: G.sim().stage.id }); else requestAnimationFrame(f); })(performance.now()); }));
      const g = k => Math.round(r.gaps[Math.floor((r.gaps.length - 1) * k)]); console.log(name, info[n], 'to', last ? 'the end' : info[n + 1] + ':', 'frames', r.gaps.length, 'middle', g(0.5), '95%', g(0.95), '99%', g(0.99), 'worst', g(1), 'ms');
      if (last) { await shot('end'); check(r.state === 'over', 'the last stage should end the trip, not ' + r.state); break; }
      check(r.link && r.state === 'playing', 'the road should lead on after ' + info[n]); check(await p.isVisible('#trip') && !await p.isVisible('#panel'), 'a small card instead of the panel');
      await shot('card' + n);
      const box = await p.evaluate(() => { const q = i => { const e = document.getElementById(i), r = e.getBoundingClientRect(); return r.width ? [r.left, r.top, r.right, r.bottom] : null; }, hit = (a, b) => a && b && a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]; return { hits: ['mute', 'pause', 'steer', 't-boost', 't-brake', 't-honk'].filter(i => hit(q('trip'), q(i))), skip: q('skip') }; });
      check(!box.hits.length, 'the card covers ' + box.hits); check(box.skip && box.skip[3] - box.skip[1] >= 44, 'Skip is easy to press');
      if (!n) { await p.keyboard.press('p'); await p.waitForTimeout(250); check(await E(() => HOT_GAME.state()) === 'paused' && await p.isVisible('#table') && await p.isVisible('#restart'), 'pausing shows how the stage went'); await shot('paused'); await p.click('#again'); }
      await E(() => { window.link = HOT_GAME.sim(); }); if (n === 1) { if (touch) await p.tap('#skip'); else await p.keyboard.press('n'); }
      const l = await E(() => new Promise(done => { const G = HOT_GAME, s = window.link, gaps = []; let was = 0; (function f(now) { if (was) gaps.push(now - was); was = now; if (G.sim() !== s) done({ gaps: gaps.sort((a, b) => a - b), took: s.time, at: G.sim().stage.id, time: G.sim().time, s: G.sim().trucks[0].s }); else requestAnimationFrame(f); })(performance.now()); }));
      const h = k => Math.round(l.gaps[Math.floor((l.gaps.length - 1) * k)]); console.log('  the road between:', l.took.toFixed(1), 's, middle', h(0.5), '95%', h(0.95), '99%', h(0.99), 'worst', h(1), 'ms', n === 1 ? '(skipped)' : '');
      check(l.at === info[n + 1], 'then ' + info[n + 1] + ', not ' + l.at); check(l.took < 45, 'nobody waits long'); check(!await p.isVisible('#trip'), 'the card goes away'); await p.waitForTimeout(500); await shot('start' + (n + 1));
    }
    const end = await E(() => ({ got: Object.keys(HOT_GAME.homes()).length, text: HOT_GAME.end.text() })); check(end.got === info.length, 'every stage counts'); if (name === 'desk') console.log(end.text);
    await p.click('#leave', { timeout: 3000 }).catch(() => check(false, 'the way to the menu')); await p.waitForTimeout(900); await p.click('#leave').catch(() => {}); await p.waitForTimeout(300); check(await E(() => HOT_GAME.state()) === 'menu', 'back to the menu'); await shot('menu'); await c.close();
  }
  await b.close(); console.log(bad ? bad + ' problems' : 'All good. Pictures in ' + out); process.exit(bad ? 1 : 0);
})();
