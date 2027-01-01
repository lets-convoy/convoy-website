// Four devices cook together over real WebRTC: node games/camp-kitchen/tests/online.js [folder for pictures]
// Needs Playwright and `npm install peer`. PLAY, RELAY, PUBLIC and DELAY work as in ../../winch-out/tests/online.js.
const { device, start, check, until, wait, ready, go, finish } = require('./online-lib'), delay = +process.env.DELAY || 0, out = process.argv[2];
const G = () => window.KITCHEN_GAME;
(async function () {
  const { url } = await start(), host = await device('host');
  const snap = async (p, n) => { if (out) await p.screenshot({ path: out + '/online-' + n + '.png' }); };
  await host.click('#together'); await snap(host, 'choose'); await host.click('#host'); await until(host, () => document.getElementById('the-code').textContent.length === 6, 'the host gets a code', 25000);
  const code = await host.innerText('#the-code'); check(await host.evaluate(() => KITCHEN_GAME.room.link()) === url + '#join-' + code, 'the invite link has the code');
  const one = await device('link', url + '#join-' + code), two = await device('phone', url, { phone: true });
  await two.tap('#together'); await two.fill('#code', code.toLowerCase()); await snap(two, 'choose-phone'); await two.tap('#join button');
  const all = [host, one, two]; for (const p of all) await until(p, () => document.querySelectorAll('#crew li').length === 3, p.label + ' sees three cooks', 25000);
  await host.click('#computer'); await until(one, () => document.querySelectorAll('#crew li').length === 4, 'guests see the computer cook'); await snap(host, 'lobby'); await snap(two, 'lobby-phone');
  for (const p of [one, two]) await ready(p); await go(host); for (const p of all) await until(p, () => KITCHEN_GAME.state() === 'playing' && KITCHEN_GAME.sim().cooks.length === 4, p.label + ' starts');
  check((await Promise.all(all.map(p => p.evaluate(() => KITCHEN_GAME.sim().map)))).join() === 'tall,tall,tall', 'one upright phone gives everyone the upright camp');

  // A guest's own cook moves at once and never jumps
  await one.evaluate(() => { const L = window.LOG = [], me = KITCHEN_GAME.room.me; addEventListener('keydown', () => { window.T0 = window.T0 || performance.now(); }, true); (function look() { const s = KITCHEN_GAME.sim(), o = KITCHEN_GAME.net().ahead.off[me] || [0, 0], c = s.cooks[me]; if (window.T0) L.push([performance.now() - T0, c.x + o[0], c.y + o[1]]); if (L.length < 200) requestAnimationFrame(look); })(); });
  await wait(600); await one.keyboard.down('ArrowRight'); await wait(700); await one.keyboard.up('ArrowRight'); await wait(700 + delay * 4);
  const feel = await one.evaluate(() => { const L = LOG, first = L.find(e => Math.abs(e[1] - L[0][1]) > 0.05); let back = 0, step = 0; for (let i = 1; i < L.length; i++) { back = Math.max(back, L[i - 1][1] - L[i][1]); step = Math.max(step, Math.abs(L[i][1] - L[i - 1][1]) / Math.max(1, (L[i][0] - L[i - 1][0]) / 16.7)); } return { after: first && Math.round(first[0]), back, step }; });
  check(feel.after < 120, 'a guest’s cook moves ' + feel.after + ' ms after the key, with ' + delay + ' ms of delay each way'); check(feel.back < 0.4 && feel.step < 0.4, 'and doesn’t jump: back ' + feel.back.toFixed(2) + ', biggest step ' + feel.step.toFixed(2));
  const spots = async () => (await Promise.all([host, one].map(p => p.evaluate(() => { const c = KITCHEN_GAME.sim().cooks[1]; return [c.x, c.y]; })))); let at = await spots(); check(Math.hypot(at[0][0] - at[1][0], at[0][1] - at[1][1]) < 0.15, 'both screens agree where they stopped', at);
  // By touch: sausages to the grill
  const tap = async (p, t) => { const q = await p.evaluate(t => KITCHEN_DRAW.point(KITCHEN_GAME.sim(), t), t); await p.touchscreen.tap(q.x, q.y); };
  await tap(two, { type: 'sausage' }); await until(two, () => (KITCHEN_GAME.sim().cooks[2].hand || {}).food === 'sausage', 'the phone picks up sausages'); await until(host, () => (KITCHEN_GAME.sim().cooks[2].hand || {}).food === 'sausage', 'and the host sees it');
  await until(host, () => KITCHEN_GAME.sim().cooks[3].plan.length || KITCHEN_GAME.sim().cooks[3].hand, 'the computer cook works'); await snap(two, 'play-phone'); await snap(one, 'play');

  // A level ends for everyone, and they all drive on together
  await host.evaluate(() => { const s = KITCHEN_GAME.sim(); s.convoy = 0; s.queue = s.queue.filter(t => t.convoy > 0); s.slots.forEach(x => { x.truck = null; }); });
  for (const p of all) await until(p, () => KITCHEN_GAME.sim().between && /done/.test(document.getElementById('title').textContent) && !document.getElementById('panel').hidden, p.label + ' sees the level end');
  check(await one.evaluate(() => document.getElementById('again').hidden), 'only the host can drive on'); await snap(two, 'done-phone'); await wait(800); await host.click('#again');
  for (const p of all) await until(p, () => !KITCHEN_GAME.sim().between && KITCHEN_GAME.sim().convoy === 1 && document.getElementById('panel').hidden, p.label + ' is at the next camp');

  // Pausing doesn't stop it for the others
  const t0 = await one.evaluate(() => KITCHEN_GAME.sim().time); await host.keyboard.press('Escape'); await wait(1200); check(await one.evaluate(() => KITCHEN_GAME.sim().time) - t0 > 0.8, 'the host’s menu doesn’t stop the game'); await snap(host, 'menu'); await host.click('#again');
  // Nonsense from a guest changes nothing and breaks nothing
  await one.evaluate(() => { const run = KITCHEN_GAME.room.run; [{ t: 'do', run, o: 'x' }, { t: 'do', run, o: [null, 7, { n: 'a' }, { n: 1e12, to: [1, 0] }, { n: 900, to: [99, 1] }, { n: 901, go: ['a', {}] }, { n: 902, to: [1, 1e9] }] }, { t: 'look', wide: '<b>' }, { t: 'toString' }, { t: 's' }].forEach(m => KITCHEN_GAME.room.send(m)); }); await wait(500);
  check(await host.evaluate(() => KITCHEN_GAME.state() === 'playing' && KITCHEN_GAME.sim().cooks.every(c => isFinite(c.x) && isFinite(c.y))), 'nonsense from a guest is ignored');
  // What's new up high gets to guests too
  await host.evaluate(() => { const s = KITCHEN_GAME.sim(); s.grill[0] = { food: 'steak', done: 0.6, was: 'raw', flipped: true }; s.grill[1] = { food: 'chili', done: 1.1, was: 'ready', n: 2 }; s.buggy = { side: -1, t: 0, x: -1.4, hit: 0 }; });
  await until(one, () => { const s = KITCHEN_GAME.sim(), g = s.grill; return !!g[0] && g[0].flipped === true && !!g[1] && g[1].n === 2 && !!s.buggy; }, 'a guest sees a flipped steak, the bowls left in the pot and a side-by-side');
  await host.evaluate(() => { const s = KITCHEN_GAME.sim(); s.grill[0] = s.grill[1] = null; s.buggy = null; });
  one.expected = two.expected = true;
  await host.evaluate(() => { const run = KITCHEN_GAME.room.run; [{ t: 's', run }, { t: 's', run, w: [], n: [], g: [], f: [], a: [], l: [], q: [], c: [] }, { t: 's', run, w: 5 }, { t: 'lobby2' }].forEach(m => KITCHEN_GAME.room.send(m)); }); await wait(300);
  check(await two.evaluate(() => KITCHEN_GAME.state() === 'playing' && KITCHEN_GAME.sim().cooks.length === 4), 'nonsense from a host is ignored'); one.expected = two.expected = false;

  // Someone leaves: the computer takes over. They come back to the same cook.
  await one.reload(); await until(host, () => KITCHEN_GAME.auto()[1] === true, 'the computer takes over for someone who left', 25000); await until(one, () => KITCHEN_GAME.state() === 'playing' && KITCHEN_GAME.room.me === 1, 'and they get the same cook back', 30000); check(await host.evaluate(() => KITCHEN_GAME.auto()[1] === false), 'which the computer lets go of');
  // A new friend can take over the computer's cook
  const late = await device('late', url + '#join-' + code); await until(late, () => KITCHEN_GAME.state() === 'playing' && KITCHEN_GAME.room.me === 3, 'someone new takes over the computer’s cook', 25000);
  const extra = await device('extra', url + '#join-' + code); await until(extra, () => /full/.test(document.getElementById('note').textContent), 'a fifth is told it’s full', 25000); await extra.close();

  // A bad connection: one message in seven never arrives. Everyone cooks by script to the end.
  for (const p of [one, two, late]) await p.evaluate(() => window.flaky(7));
  const cook = p => p.evaluate(() => { window.COOK = setInterval(() => { const g = KITCHEN_GAME, s = g.sim(), n = g.net() ? g.room.me : null; if (s.between && g.room.hosting) g.next(); if (g.state() !== 'playing' || n == null || s.state !== 'playing' || s.cooks[n].plan.length) return; const t = KITCHEN_BOT.next(s, n, {}); if (!t) return; const q = KITCHEN_DRAW.point(s, t); if (q) document.getElementById('view').dispatchEvent(new PointerEvent('pointerdown', { clientX: q.x, clientY: q.y, button: 0 })); }, 150); });
  await Promise.all([host, one, two, late].map(cook)); await wait(9000); await snap(two, 'rush-phone'); await snap(host, 'rush');
  const four = [host, one, two, late], sums = async () => Promise.all(four.map(p => p.evaluate(() => [document.getElementById('score').textContent, KITCHEN_GAME.sim().fed].join('/')))); await wait(300);
  await until(host, () => KITCHEN_GAME.sim().fed >= 4, 'four cooks feed trucks together', 60000);
  // It never goes down on any screen, because the score server wouldn't believe it
  await Promise.all(four.map(p => p.evaluate(() => { window.DOWN = 0; let was = 0; setInterval(() => { const v = +document.getElementById('score').textContent.replace(/\D/g, ''); if (v < was) window.DOWN++; was = v; }, 30); })));
  // A good crew can cook for a very long time. After a level and a drive on, everyone puts their spoons down with one
  // truck left to lose, so the end always comes soon.
  await until(host, () => KITCHEN_GAME.sim().convoy >= 1, 'and drive on to the next camp', 150000);
  const pace = await host.evaluate(() => [KITCHEN_GAME.sim().fed, Math.round(KITCHEN_GAME.sim().time)]); console.log('     ' + pace[0] + ' trucks fed in ' + pace[1] + ' s of the game’s time, ' + (pace[0] * 60 / pace[1]).toFixed(1) + ' a minute');
  await Promise.all(four.map(p => p.evaluate(() => clearInterval(COOK))));
  await host.evaluate(() => { KITCHEN_GAME.sim().hungry = window.KITCHEN_SIM.STRIKES - 1; });
  for (const p of four) await until(p, () => KITCHEN_GAME.state() === 'over', p.label + ' gets to the end', 150000); const ends = await sums(); check(new Set(ends).size === 1, 'everyone has the same result: ' + ends[0], ends); check((await Promise.all(four.map(p => p.evaluate(() => DOWN)))).every(n => !n), 'and no score went down on the way'); await wait(200); await snap(host, 'over'); await snap(two, 'over-phone');

  // Another round, then the host goes
  await wait(800); await host.click('#again'); await until(host, () => !document.getElementById('lobby').hidden, 'the host is back with the crew'); for (const p of [one, two, late]) { await p.click('#again'); await ready(p); } await go(host); await until(two, () => KITCHEN_GAME.state() === 'playing' && KITCHEN_GAME.sim().time < 5, 'a second evening starts for everyone', 15000);
  await host.close(); await until(two, () => document.getElementById('title').textContent === 'Waiting for the host', 'guests wait for a host whose page is gone', 30000); await snap(two, 'lost-phone'); await two.waitForTimeout(100);
  // Trail Crew opens the game in a frame, hosts through the hook, and a crewmate joins with the code it's given
  const camp = await device('camp'); await camp.evaluate(() => { TRAIL_CREW_HOOK.begin(1); TRAIL_CREW_HOOK.host(); }); await until(camp, () => TRAIL_CREW_HOOK.code().length === 6, 'the Trail Crew hook hosts and gives a code', 25000);
  const mate = await device('mate', url + '?crew=1#join-' + await camp.evaluate(() => TRAIL_CREW_HOOK.code())); await until(camp, () => document.querySelectorAll('#crew li').length === 2, 'a crewmate joins with it', 25000); await ready(mate); await go(camp); await until(mate, () => KITCHEN_GAME.state() === 'playing', 'and they cook together');
  await camp.evaluate(() => { const s = KITCHEN_GAME.sim(); s.events.push({ type: 'fed', slot: 0, tip: 0 }); KITCHEN_GAME.advance(0.1); }); check(await camp.evaluate(() => TRAIL_CREW_HOOK.progress()) === 1, 'and the hook counts trucks fed'); await camp.close(); await mate.close();
  // Two on one keyboard
  const pair = await device('keyboard'); await pair.click('#together'); await pair.click('#here'); await wait(300); const x = () => pair.evaluate(() => KITCHEN_GAME.sim().cooks.map(c => c.x)); const a = await x(); await pair.keyboard.down('a'); await pair.keyboard.down('ArrowRight'); await wait(300); await pair.keyboard.up('a'); await pair.keyboard.up('ArrowRight'); const b = await x();
  check(b[0] < a[0] - 0.5 && b[1] > a[1] + 0.5, 'two people run different ways on one keyboard'); await snap(pair, 'pair'); await pair.keyboard.press('Escape'); check(await pair.evaluate(() => KITCHEN_GAME.state()) === 'paused', 'and can pause');
  await finish();
})().catch(e => { console.log(e); process.exit(1); });
