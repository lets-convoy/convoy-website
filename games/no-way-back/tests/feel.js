// What you see and feel on the road: shadows, tire tracks, speed lines, a rumbling controller and a buzzing phone. Needs Playwright: node games/no-way-back/tests/feel.js
'use strict';
const { chromium } = require('playwright'), path = require('path'), URL = 'file://' + path.resolve(__dirname, '../index.html');
let bad = 0; const check = (ok, what) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + what); };
(async () => {
  const b = await chromium.launch();
  async function open(o) {
    const c = await b.newContext(Object.assign({ viewport: { width: 844, height: 390 } }, o)), p = await c.newPage(); p.on('pageerror', e => check(false, 'error: ' + e.stack));
    await p.addInitScript(() => {
      window.shakes = []; window.buzzes = []; window.PAD = null;
      Object.defineProperty(navigator, 'vibrate', { value: ms => { window.buzzes.push(ms); return true; }, configurable: true });
      window.plug = broken => { window.PAD = { id: 'Xbox Wireless Controller', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), vibrationActuator: { playEffect: (kind, e) => { window.shakes.push(e); return broken ? Promise.reject(new Error('no')) : Promise.resolve('complete'); } } }; };
      navigator.getGamepads = () => [window.PAD, null, null, null];
    });
    await p.goto(URL); await p.waitForTimeout(400); return { c, p };
  }
  const tell = (p, type, more) => p.evaluate(([type, more]) => { const s = HOT_GAME.sim(); s.events.push(Object.assign({ type, truck: HOT_GAME.views()[0].truck }, more)); HOT_GAME.advance(1 / 60); }, [type, more]);

  { // A computer with a controller
    const { c, p } = await open({}); await p.evaluate(() => plug()); await p.waitForTimeout(600);
    await p.evaluate(() => { PAD.buttons[0] = { pressed: true, value: 1 }; }); await p.waitForTimeout(100); await p.evaluate(() => { PAD.buttons[0] = { pressed: false, value: 0 }; }); await p.waitForTimeout(100);
    await p.evaluate(() => HOT_GAME.advance(4)); await p.evaluate(() => { shakes.length = 0; }); await tell(p, 'roll');
    let all = await p.evaluate(() => shakes); check(all.some(e => e.strongMagnitude === 1), 'a tumble shakes the controller'); check(all.every(e => e.strongMagnitude <= 1 && e.weakMagnitude <= 1 && e.duration <= 600), 'never too strong or long');
    await p.evaluate(() => { shakes.length = 0; }); await tell(p, 'land', { hard: 0.1 }); await p.evaluate(() => HOT_GAME.advance(0.5)); await tell(p, 'land', { hard: 1 }); all = (await p.evaluate(() => shakes)).filter(e => e.weakMagnitude === 0.4); check(all.length === 2 && all[1].strongMagnitude > all[0].strongMagnitude, 'a hard landing shakes more than a soft one');
    await p.evaluate(() => { shakes.length = 0; const s = HOT_GAME.sim(); s.events.push({ type: 'roll', truck: s.trucks.find(t => !s.players[t.i]).i }); HOT_GAME.advance(1 / 60); }); check(!(await p.evaluate(() => shakes)).some(e => e.strongMagnitude === 1), 'somebody else’s tumble doesn’t');
    check(!(await p.evaluate(() => buzzes.length)), 'a computer doesn’t buzz');
    await p.evaluate(() => { plug(true); }); await tell(p, 'out'); await p.waitForTimeout(50); check(true, 'a controller that refuses is no trouble'); await c.close();
  }
  for (const calm of [false, true]) { // A phone
    const { c, p } = await open({ hasTouch: true, isMobile: true, reducedMotion: calm ? 'reduce' : 'no-preference' });
    await p.tap('#again'); await p.waitForTimeout(200); await p.evaluate(() => { HOT_GAME.advance(4); buzzes.length = 0; }); for (let i = 0; i < 5; i++) await tell(p, 'knock');
    const all = await p.evaluate(() => buzzes); check(calm ? !all.length : all.length === 1 && all[0] < 250, calm ? 'less motion: no buzzing' : 'five knocks in a row are one short buzz: ' + all); check(!(await p.evaluate(() => shakes.length)), 'no controller, no shaking'); await c.close();
  }
  // The drawing alone, a stage at a time, each on a page of its own
  const see = async (n, calm) => {
    const p = await b.newPage(); p.on('pageerror', e => check(false, 'error: ' + e.stack)); await p.setContent('<body></body>');
    for (const f of ['assets/3d/road', 'assets/3d/drive', 'games/no-way-back/sim', 'games/no-way-back/stages', 'assets/3d/models', 'games/no-way-back/look/models', 'games/no-way-back/look/gl', 'games/no-way-back/look/land', 'games/no-way-back/look/elk', 'games/no-way-back/draw']) await p.addScriptTag({ path: path.resolve(__dirname, '../../..', f + '.js') });
    const r = await p.evaluate(([n, calm]) => {
    const st = HOT_STAGES[n], road = CONVOY_ROAD.build(st), s = new HOT_SIM.Sim(st, { road }), big = document.createElement('canvas'), D = HOT_DRAW.create(big, { keep: true }), gl = big.getContext('webgl'), v = { player: 0, truck: 0, x: 0, y: 0, w: 300, h: 200 }, o = { calm, time: 0, dt: 1 / 60 };
    const run = to => { while (s.time < to) { s.trucks[0].input = s.mate(s.trucks[0], { pace: 1, bend: 0.6, alone: true }); s.step(); D.tick(s, 1 / 60, calm); s.events.length = 0; } };
    D.stage(st, road); D.size(300, 200, 1); run(14); s.trucks[0].push = false; s.trucks[0].kick = 0; D.draw(s, [v], o); const first = D.marks(), plain = first.lines; s.trucks[0].push = true; for (let i = 0; i < 30; i++) { o.time += 1 / 60; D.draw(s, [v], o); } const fast = D.marks().lines;
    s.front = 1e5; D.tick(s, 1 / 60, calm); const gone = D.marks().tracks; run(15); D.clear(); return { first, lines: fast && !plain, gone, cleared: D.marks().tracks, err: gl.getError() };
  }, [n, calm]); await p.close(); if (process.env.SHOW) console.log(JSON.stringify(r)); return r; };
  for (const [n, what, soft] of [[5, 'snow', true], [3, 'sand', true], [2, 'gravel', false]]) {
    const r = await see(n, false); check(soft ? r.first.tracks > 20 : !r.first.tracks, what + ': ' + r.first.tracks + ' pieces of tire track'); check(r.first.shadows >= 5, what + ': a shadow under every truck (' + r.first.shadows + ')'); check(r.lines, what + ': lines while boosting'); check(!r.gone && !r.cleared && !r.err, what + ': tracks go with the road, and are wiped for the next race');
  }
  check(!(await see(5, true)).lines, 'less motion: no lines');
  await b.close(); console.log(bad ? bad + ' failed' : 'All good'); process.exit(bad ? 1 : 0);
})();
