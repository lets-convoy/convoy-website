// Plays the real page at seven sizes, with real keys and touches, and takes pictures: node games/no-way-back/tests/play.js [folder for pictures] [size, or `circuits` for the last part] (needs Playwright)
const { chromium } = require('playwright'), path = require('path'), fs = require('fs'), FAST = require('../../../assets/tests/fast.js');
const out = process.argv[2] || '/tmp/no-way-back', only = process.argv[3]; fs.mkdirSync(out, { recursive: true });
const page = process.env.PAGE || 'file://' + path.resolve(__dirname, '../index.html');
const SIZES = [['phone', 390, 760, 1], ['side', 844, 390, 1], ['small', 320, 568, 1], ['smallside', 568, 320, 1], ['tablet', 820, 1180, 1], ['desk', 1280, 800, 0], ['wide', 1920, 700, 0]].filter(s => !only || s[0] === only);
const BEST = { pace: 1, bend: 0.8, alone: true };
(async () => {
  const b = await chromium.launch(); let bad = 0; const say = m => { bad++; console.log('  PROBLEM', m); };
  // Links to the old address still work, and so do best times saved under the old name
  if (!process.env.PAGE && (!only || only === 'desk')) {
    const p = await b.newPage(); await p.goto(page.replace(/no-way-back(?=\/index)/, 'hot-seat')); await p.waitForURL(/no-way-back/, { timeout: 8000 }).catch(() => say('the old address goes nowhere')); await p.waitForTimeout(400); if (await p.innerText('#title') !== 'No Way Back') say('the old address should open the game');
    await p.evaluate(() => localStorage.setItem('hot-seat-race-times', '{"cottonwood":99.5,"rubicon":1}')); await p.evaluate(() => localStorage.setItem('hot-seat-circuit-times', '{"home-roads":299.5}')); await p.reload(); await p.waitForTimeout(400); if (!/Your best: 4:59.50/.test(await p.innerText('#stages'))) say('the start screen should show an old best time');
    // Every time is the same wherever it's shown, and a rally without all three has no total
    const rally = slow => p.evaluate(async slow => { HOT_GAME.begin(0); for (let i = 0; i < 3; i++) { HOT_GAME.enter(i); HOT_GAME.drive(i === 1 && slow ? { pace: 0.01, bend: 0.01, steady: true } : { pace: 1, bend: 0.8, alone: true }); HOT_GAME.advance(240); } const t = HOT_GAME.end.text(), b = await HOT_GAME.end.picture(); return { t, note: document.querySelector('#note').innerText, best: JSON.parse(localStorage.getItem('hot-seat-race-times')), pic: await new Promise(d => { const r = new FileReader(); r.onload = () => d(r.result.split(',')[1]); r.readAsDataURL(b); }) }; }, slow);
    const all = await rally(false), hit = await rally(true), cs = x => { const m = x.split(':'); return Math.round((m[0] * 60 + +m[1]) * 100); }, found = all.t.match(/\d+:\d\d\.\d\d/g) || []; fs.writeFileSync(out + '/shared.png', Buffer.from(all.pic, 'base64')); fs.writeFileSync(out + '/shared-fell.png', Buffer.from(hit.pic, 'base64')); console.log(all.t + '\n' + hit.t);
    if (found.length !== 4 || cs(found[0]) !== cs(found[1]) + cs(found[2]) + cs(found[3])) say('the shared total should be the three stages added up: ' + all.t); if (!all.note.includes(found[0]) || !all.note.includes(found[3])) say('the end screen should show the same times: ' + all.note); if (cs(found[1]) !== Math.round(all.best.cottonwood * 100) || all.best.rubicon !== 1) say('only a better time should be saved: ' + JSON.stringify(all.best));
    if ((hit.t.match(/\d+:\d\d\.\d\d/g) || []).length !== 2 || !/overall/.test(hit.t)) say('a lost stage has no time, and no total: ' + hit.t); await p.close();
  }
  for (const [name, width, height, touch] of SIZES) {
    const c = await b.newContext({ viewport: { width, height }, hasTouch: !!touch, isMobile: !!touch, deviceScaleFactor: touch ? 2 : 1 }), p = await c.newPage(), E = (f, a) => p.evaluate(f, a), cdp = await c.newCDPSession(p);
    p.on('pageerror', e => say(name + ' ' + e.message)); p.on('requestfailed', r => say(name + ' missing ' + r.url())); p.on('console', m => { if (m.type() === 'error') say(name + ' ' + m.text()); });
    const shot = n => p.screenshot({ path: `${out}/${name}-${n}.png` }), state = () => E(() => HOT_GAME.state()), rest = ms => p.waitForTimeout(ms);
    const press = async s => { const r = await p.locator(s).boundingBox(); if (!r) return say(name + ' no ' + s); const x = r.x + r.width / 2, y = r.y + r.height / 2; await (touch ? p.touchscreen.tap(x, y) : p.mouse.click(x, y)); };
    const finger = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
    // Nothing cut off, too small to press, or on top of something else. Mid-stage, a jolt can dip the dash for a moment, so only a lasting fault counts
    const fits = async (what, again) => { const wrong = await E(() => {
      const all = [...document.querySelectorAll('#game button, #game a, #tip, #huds *, #title, #note, #table')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height && getComputedStyle(e).visibility !== 'hidden'; }), box = e => e.getBoundingClientRect(), list = document.documentElement.scrollWidth > innerWidth ? ['page scrolls sideways'] : [];
      for (const e of all) { const r = box(e), id = e.id || e.className.baseVal || e.className || e.tagName, panel = e.closest('#panel'); if (r.left < -1 || r.right > innerWidth + 1 || !panel && (r.top < -1 || r.bottom > innerHeight + 1)) list.push(id + ' cut off'); if (e.tagName === 'BUTTON' && (r.width < 43 || r.height < 43)) list.push(id + ' small'); }
      const main = document.querySelector('#again'); if (!document.querySelector('#panel').hidden && main && main.getClientRects().length && box(main).bottom > innerHeight) list.push('main button needs scrolling');
      const press = all.filter(e => e.tagName === 'BUTTON' && !e.closest('#panel')); if (document.querySelector('#panel').hidden) press.forEach((a, i) => press.slice(i + 1).forEach(z => { const p = box(a), q = box(z); if (Math.hypot(p.left + p.width / 2 - q.left - q.width / 2, p.top + p.height / 2 - q.top - q.height / 2) < (Math.min(p.width, p.height) + Math.min(q.width, q.height)) / 2 - 1) list.push(a.id + ' covers ' + z.id); }));
      return list; }); if (wrong.length && /^stage/.test(what) && !again) { await rest(500); return fits(what, true); } if (wrong.length) say(`${name} ${what}: ${wrong.join(', ')}`); };
    await p.goto(page); await rest(500); await shot('menu'); await fits('menu');
    // The arrows go round every circuit, and each fits
    const rounds = await E(() => HOT_CIRCUITS.length); await press('#card-circuit'); for (let i = 0; i < rounds; i++) { await press('#stages button:last-child'); await rest(120); await fits('circuit picker ' + i); if (i === 3) await shot('picker'); } if (await E(() => HOT_GAME.stage())) say(name + ' the circuit picker should come back round');
    if (touch) await press('#again'); else await p.keyboard.press('Space'); await rest(150); if (await state() !== 'playing') say(name + ' did not start');
    if (touch) { if (!await E(() => !!document.fullscreenElement)) say(name + ' should be full screen'); await E(() => document.exitFullscreen()); await rest(300); if (await state() !== 'paused') say(name + ' leaving full screen should pause'); await shot('paused'); await fits('paused'); await press('#again'); await rest(200); }
    await E(() => HOT_GAME.advance(5)); await rest(120); await shot('road'); await fits('road');
    // The two warning lights: big enough, whole through the wheel held straight, and mostly in view turned all the way
    for (const turn of [0, 1, -1]) { await E(turn => { const G = HOT_GAME, t = G.sim().trucks[G.views()[0].truck]; Object.defineProperty(t, 'steer', { configurable: true, get: () => turn, set: () => {} }); }, turn); await rest(120);
      const lamps = await E(() => { const c = document.querySelector('.lights'), m = c.style.clipPath.match(/"(.*)"/); if (c.hidden || !m) return null; const hole = new Path2D(m[1]), x = document.createElement('canvas').getContext('2d');
        return [...c.children].map(e => { const g = e.firstChild, r = g.clientWidth / 2 || g.getBoundingClientRect().width / 2, cx = e.offsetLeft + e.offsetWidth / 2, cy = e.offsetTop + e.offsetHeight / 2; let gone = 0, all = 0; for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { all++; if (!x.isPointInPath(hole, cx + i / 4 * r * 0.9, cy + j / 4 * r * 0.9, 'evenodd')) gone++; } return { size: e.offsetWidth, icon: r * 2, gone: gone / all }; }); });
      if (!lamps) say(name + ' has no warning lights'); else lamps.forEach((l, i) => { if (l.size < 34 || l.icon < 22 || l.gone > (turn ? 0.4 : 0)) say(`${name} light ${i} with the wheel at ${turn}: ${JSON.stringify(l)}`); }); if (turn > 0) await shot('turned'); }
    await E(() => { const G = HOT_GAME, t = G.sim().trucks[G.views()[0].truck]; Object.defineProperty(t, 'steer', { configurable: true, enumerable: true, writable: true, value: 0 }); });
    // Steering, pushing and braking, by hand
    const me = () => E(() => { const G = HOT_GAME, t = G.sim().trucks[G.views()[0].truck]; return { i: t.i, steer: t.input.steer, push: t.input.push, gas: t.input.gas, brake: t.input.brake, heat: t.heat }; });
    if (touch) {
      const y = height * 0.55, q = await p.locator('#t-boost').boundingBox(), px = q.x + q.width / 2, py = q.y + q.height / 2;
      await finger('touchStart', [[width * 0.25, y, 1]]); await finger('touchMove', [[width * 0.25 + 30, y, 1]]); await finger('touchStart', [[width * 0.25 + 30, y, 1], [px, py, 2]]); await rest(150); let t = await me(); if (!(t.steer > 0.2) || !t.push) say(name + ' two thumbs should steer and boost: ' + JSON.stringify(t)); await shot('thumbs');
      await finger('touchEnd', []); await rest(100); t = await me(); if (t.steer || t.push) say(name + ' should let go: ' + JSON.stringify(t));
    } else {
      await p.keyboard.down('a'); await p.keyboard.down(' '); await rest(150); let t = await me(); if (t.steer !== -1 || !t.push) say('A and Space should steer and boost: ' + JSON.stringify(t)); await p.keyboard.up('a'); await p.keyboard.up(' '); await p.keyboard.down('s'); await rest(100); t = await me(); if (!t.brake || t.steer) say('S should brake'); await p.keyboard.up('s');
      await p.keyboard.press('Escape'); if (await state() !== 'paused') say('Escape should pause'); await shot('paused'); await fits('paused'); await p.keyboard.press('Escape'); if (await state() !== 'paused') say('Escape should not start it again'); await p.keyboard.press('p'); if (await state() !== 'playing') say('P should start it again');
    }
    if (touch) await press('#t-honk'); else await p.keyboard.press('h'); await rest(60); if (!await E(() => HOT_GAME.sim().players[0].honk > 0)) say(name + ' should have honked');
    // Then the whole rally, with the computer's hands on the wheel
    await E(h => HOT_GAME.drive(h), BEST); await rest(1500); const fps = await E(() => Math.round(HOT_GAME.fps()));
    let n = 0; while (await state() !== 'over' && n++ < 4) {
      // Every note lights the right lamp: bends in white, everything else in red
      if (name === 'desk') { const wrong = await E(() => { const G = HOT_GAME, s = G.sim(), t = s.trucks[G.views()[0].truck], was = [t.s, t.v, s.time, s.front], out = []; let seen = 0; const lamp = document.querySelector('.lights').children; for (const n of G.notes()) { if (n.fall || n.thing && n.thing.gone) continue; t.s = Math.max(s.road.start, n.s - 12); t.v = 15; t.down = 0; t.stuck = 0; s.time = 9; s.front = t.s - 300; G.advance(1 / 60); const e = lamp[n.bend ? 1 : 0]; if (t.down > 0 || n.thing && n.thing.gone) continue; seen++; if (!e.classList.contains('on')) out.push(n.words + ' at ' + Math.round(n.s)); if (lamp[1].classList.contains('on') && !lamp[1].note.bend && s.road.finish - t.s > 300) out.push('finish shown too soon'); } [t.s, t.v, s.time, s.front] = was; if (seen < 5) out.push('only ' + seen + ' notes tried'); return out; }); if (wrong.length) say('unlit: ' + wrong.slice(0, 6).join(', ')); }
      const odd = await E(() => HOT_GAME.notes().filter(n => !n.words || /undefined/.test(n.words + n.icon)).length); if (odd) say(name + ' ' + odd + ' pace notes with nothing to say'); await E(() => HOT_GAME.advance(38)); await rest(200); await shot('stage' + n); await fits('stage ' + n); await E(() => HOT_GAME.advance(200)); await rest(900); const st = await state(); if (st === 'playing') { // On the road to the next stage
        if (!await E(() => !!HOT_GAME.sim().link)) say(name + ' the road should lead on'); if (n === 1) { await shot('link'); await fits('link'); await p.keyboard.press('p'); await rest(300); await shot('done'); await fits('done'); await press('#again'); await rest(200); }
        if (touch) await press('#skip'); else await p.keyboard.press('n'); await rest(300); await E(() => HOT_GAME.advance(20)); await rest(300); if (await state() !== 'playing' || await E(() => !!HOT_GAME.sim().link)) say(name + ' the next stage did not start'); }
    }
    const end = await E(() => [HOT_GAME.state(), HOT_GAME.stage() + 1, HOT_GAME.total()]); if (end[0] !== 'over' || end[1] !== 3 || end[2] < 20) say(name + ' should have raced three stages well: ' + end); await rest(700); await shot('won'); await fits('won'); if (await E(() => document.querySelector('#share-text').getBoundingClientRect().bottom > document.querySelector('#panel').getBoundingClientRect().bottom)) say(name + ' Share needs scrolling');
    // Doing nothing goes down with the road, and the next stage is still there
    if (touch) await press('#again'); else await p.keyboard.press('Enter'); await rest(300); if (await state() !== 'playing') say(name + ' should race again'); await E(() => { HOT_GAME.drive({ pace: 0.01, bend: 0.01, steady: true }); HOT_GAME.advance(60); }); await rest(1500); if (!await E(() => HOT_GAME.homes()[0] && !HOT_GAME.homes()[0][0]) || !await E(() => !!HOT_GAME.sim().link) || await E(() => HOT_GAME.total())) say(name + ' doing nothing should be caught'); await shot('caught'); await fits('caught');
    console.log(name, 'done', end.join(' '), fps + ' fps'); await c.close();
  }
  // Every circuit from its first start line to its last finish, at its own length, each on two screens
  // Time runs five times as fast here, because most of it is waiting for end screens
  if (!only || only === 'circuits') await Promise.all([['wide', 1000, 640], ['phone', 320, 568]].map(async ([name, width, height]) => {
    const p = await b.newPage({ viewport: { width, height } }); await FAST.install(p); await p.addInitScript(k => hurry(k, Date.now()), +process.env.SPEED || 5); p.on('pageerror', e => say('circuits ' + e.message)); await p.goto(page); await p.waitForTimeout(400);
    for (const c of await p.evaluate(() => HOT_CIRCUITS.map(c => ({ id: c.id, n: c.stages.length, first: HOT_STAGES.findIndex(s => s.id === c.stages[0]) })))) {
      const r = await p.evaluate(async c => {
        const G = HOT_GAME, seen = [], words = new Set(); G.begin(c.first); G.drive({ pace: 1, bend: 0.8, alone: true });
        for (let i = 0; i < c.n; i++) { seen.push(G.sim().stage.id); G.notes().forEach(n => words.add(n.words)); G.advance(260, true); await new Promise(d => setTimeout(d, 60)); if (G.state() === 'playing') { G.skip(); G.advance(20, true); await new Promise(d => setTimeout(d, 60)); } }
        const b = await G.end.picture(), pic = await new Promise(d => { const r = new FileReader(); r.onload = () => d(r.result.split(',')[1]); r.readAsDataURL(b); });
        return { seen, words: [...words], state: G.state(), want: HOT_CIRCUITS.find(x => x.id === c.id).stages, text: G.end.text(), pic, wide: document.documentElement.scrollWidth > innerWidth, again: document.querySelector('#again').getBoundingClientRect().bottom <= innerHeight };
      }, c); if (name === 'wide') fs.writeFileSync(`${out}/shared-${c.id}.png`, Buffer.from(r.pic, 'base64')); await p.screenshot({ path: `${out}/circuit-${name}-${c.id}.png` });
      if (r.state !== 'over' || r.seen.join() !== r.want.join()) say(`${c.id} should race ${r.want}: ${r.seen}, then ${r.state}`); if (r.wide || !r.again) say(`${c.id} end screen doesn't fit at ${width}`); if (r.words.some(w => !w || /undefined/.test(w))) say(c.id + ' has an empty pace note'); if (name === 'wide') console.log(r.text.split('\n').slice(0, 3).join(' / '), '|', r.words.filter(w => !/right|left/.test(w)).join(', '));
      if (await p.evaluate(id => !(JSON.parse(localStorage.getItem('hot-seat-circuit-times')) || {})[id], c.id)) say(c.id + ' should have a best time');
    } await p.close();
  }));
  // The Scenic Route keeps its secret until the race: nothing behind the menu, in its words or in the lobby, and all of it once you're off
  if (!only || only === 'desk') {
    const p = await b.newPage(); p.on('pageerror', e => say('secret ' + e.message)); await p.goto(page); await p.evaluate(() => localStorage.setItem('hot-seat-circuit', '"scenic-route"')); await p.reload(); await p.waitForTimeout(500);
    const r = await p.evaluate(() => { const G = HOT_GAME, n = () => G.sim().things.filter(o => HOT_SIM.THINGS[o.what].secret).length, menu = n(), words = document.querySelector('#panel').innerText, name = G.circuit().name; G.begin(G.order()[0]); return { menu, words, name, race: n() }; });
    if (r.name !== 'The Scenic Route' || r.menu || !r.race || /tree|cabin|under|pants|wash|river|splash/i.test(r.words)) say('the surprise is out: ' + JSON.stringify(r)); await p.close();
  }
  await b.close(); console.log(bad ? bad + ' problems' : 'OK'); process.exit(bad ? 1 : 0);
})();
