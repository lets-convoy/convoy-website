// Four devices race over real WebRTC: node games/no-way-back/tests/online.js [folder for pictures]
// Needs Playwright and `npm install peer`. PLAY, RELAY, PUBLIC and DELAY work as in ../../winch-out/tests/online.js.
const { device, start, check, until, wait, hurry, ready, go, finish } = require('./online-lib'), delay = +process.env.DELAY || 0, out = process.argv[2];
const playing = () => HOT_GAME.state() === 'playing';
(async function () {
  const { url } = await start(), host = await device('host');
  const snap = async (p, n) => { if (out) await p.screenshot({ path: out + '/online-' + n + '.png' }); };
  await host.click('#together'); await snap(host, 'choose'); await host.click('#host'); await until(host, () => document.getElementById('the-code').textContent.length === 6, 'the host gets a code', 25000);
  const code = await host.innerText('#the-code'); check(await host.evaluate(() => HOT_GAME.room.link()) === url + '#join-' + code, 'the invite link has the code');
  const one = await device('link', url + '#join-' + code), two = await device('phone', url, { phone: true });
  await two.tap('#together'); await two.fill('#code', code.toLowerCase()); await snap(two, 'choose-phone'); await two.tap('#join button');
  const three = [host, one, two]; for (const p of three) await until(p, () => document.querySelectorAll('#crew li').length === 3, p.label + ' sees three drivers', 25000);
  // Vehicles and colors are picked in the lobby. Nobody gets the same color as someone else.
  await one.click('#pick button:nth-child(3)'); await one.click('#paint button:nth-child(1)'); await wait(600 + delay * 3); await snap(host, 'lobby'); await snap(two, 'lobby-phone'); await snap(one, 'lobby-guest');
  for (const p of [one, two]) await ready(p); await go(host); for (const p of three) await until(p, () => HOT_GAME.state() === 'playing' && HOT_GAME.sim().trucks.length === 5, p.label + ' starts');
  const line = await Promise.all(three.map(p => p.evaluate(() => JSON.stringify(HOT_GAME.sim().trucks.map(t => [t.kind.id, t.paint]))))); check(new Set(line).size === 1, 'everyone sees the same trucks', line); check(await host.evaluate(() => HOT_GAME.sim().trucks[1].kind.id) === 'ochre', 'and the vehicle a guest picked in the lobby');
  check((await Promise.all(three.map(p => p.evaluate(() => HOT_GAME.my())))).join() === '0,1,2', 'each drives their own');
  for (const p of three) await until(p, () => HOT_GAME.sim().time > 0.5, p.label + ' is off the line', 20000);
  const clocks = async list => Promise.all(list.map(p => p.evaluate(() => [Date.now() / 1000 - HOT_GAME.sim().time]))), spread = c => Math.max(...c.map(x => x[0])) - Math.min(...c.map(x => x[0]));
  await wait(2500); const off = spread(await clocks(three)); check(off < 0.25, 'the clocks agree to ' + off.toFixed(2) + ' s');

  // A guest's own truck answers at once, and the others move smoothly
  await one.evaluate(() => { window.LOG = []; addEventListener('keydown', () => { window.T0 = window.T0 || performance.now(); }, true); (function look() { const s = HOT_GAME.sim(), t = s.trucks[1]; if (window.T0) LOG.push([performance.now() - T0, t.steer]); if (LOG.length < 60) requestAnimationFrame(look); })(); });
  await one.keyboard.down('ArrowRight'); await wait(300); await one.keyboard.up('ArrowRight'); const after = await one.evaluate(() => (LOG.find(e => Math.abs(e[1] - LOG[0][1]) > 0.02) || [999])[0]); check(after < 100, 'a guest’s truck steers ' + Math.round(after) + ' ms after the key, with ' + delay + ' ms of delay each way');
  const drive = (p, how) => p.evaluate(h => HOT_GAME.drive(h), how); await drive(host, { pace: 0.96, bend: 0.75, alone: true }); await drive(one, { pace: 1, bend: 0.8, alone: true }); await drive(two, { pace: 0.93, bend: 0.72, alone: true }); await wait(3000);
  const jumps = await one.evaluate(async () => { const s = HOT_GAME.sim(), L = []; await new Promise(done => { (function look() { HOT_GAME.line().smooth(() => L.push([performance.now(), s.trucks[0].s, s.trucks[0].x, s.trucks[0].v])); if (L.length < 180) requestAnimationFrame(look); else done(); })(); }); let back = 0, side = 0; for (let i = 1; i < L.length; i++) { back = Math.max(back, L[i - 1][1] - L[i][1]); side = Math.max(side, Math.abs(L[i][2] - L[i - 1][2])); } return [back, side]; });
  check(jumps[0] < 0.3 && jumps[1] < 0.8, 'the host’s truck moves smoothly on a guest’s screen: back ' + jumps[0].toFixed(2) + ' m, sideways ' + jumps[1].toFixed(2) + ' m');
  const where = p => p.evaluate(() => HOT_GAME.sim().trucks.map(t => t.s - t.v * (HOT_GAME.sim().time - 10))), agree = async () => { const w = await Promise.all(three.map(where)); return Math.max(...w[0].map((v, n) => Math.max(...w.map(x => x[n])) - Math.min(...w.map(x => x[n])))); };
  const apart = await agree(); check(apart < 6 + delay / 20, 'three screens agree where all five trucks are, within ' + apart.toFixed(1) + ' m'); await snap(two, 'play-phone'); await snap(one, 'play');
  await one.keyboard.press('h'); await until(host, () => HOT_GAME.sim().trucks[1].honks > 0, 'the host hears a guest honk');

  // Pausing doesn't stop it for the others
  const t0 = await one.evaluate(() => HOT_GAME.sim().time); await host.keyboard.press('Escape'); await wait(1200); check(await one.evaluate(() => HOT_GAME.sim().time) - t0 > 0.8, 'the host’s menu doesn’t stop the race'); await snap(host, 'menu'); await host.click('#again');
  // Nonsense changes nothing and breaks nothing
  one.expected = two.expected = host.expected = true;
  await one.evaluate(() => { const L = HOT_GAME.line(), run = HOT_GAME.room.run; [{ t: 'driver' }, { t: 'driver', run, part: 0, turn: 1, me: 5 }, { t: 'driver', run, part: 0, turn: 1, me: Array(18).fill('x') }, { t: 'driver', run, part: 0, turn: 1, at: 1e99, stamp: 'z', me: Array(18).fill(1e99), more: { home: 1, out: 'a', gone: [9999, null] } }, { t: 'room-look', look: { kind: '<b>', paint: -4 } }].forEach(m => HOT_GAME.room.send(m)); }); await wait(500);
  check(await host.evaluate(() => HOT_GAME.state() === 'playing' && HOT_GAME.sim().trucks.every(t => isFinite(t.s) && isFinite(t.x) && isFinite(t.v)) && !HOT_GAME.sim().trucks[1].home), 'nonsense from a guest is ignored, and so is crossing the line early');
  await host.evaluate(() => { const run = HOT_GAME.room.run; [{ t: 'drivers' }, { t: 'drivers', run, part: 0, all: [], who: [], turn: [], shared: {} }, { t: 'drivers', run: 99, part: 0, now: 3, all: 4 }, { t: 'drivers', run, part: 0, now: 3, all: [[1]], who: [1], turn: [1], you: 1, shared: { front: 'x' }, setup: {} }].forEach(m => HOT_GAME.room.send(m)); }); await wait(400);
  check(await two.evaluate(() => HOT_GAME.state() === 'playing' && HOT_GAME.sim().trucks.every(t => isFinite(t.s))), 'nonsense from a host is ignored'); one.expected = two.expected = host.expected = false;

  // Someone leaves: the computer takes over. They come back to the same truck.
  await one.reload(); await until(host, () => HOT_GAME.line().person(1) === false, 'the computer drives for someone who left', 25000); await until(one, () => HOT_GAME.state() === 'playing' && HOT_GAME.my() === 1, 'and they get the same truck back', 30000); await until(host, () => HOT_GAME.line().person(1) === true, 'which the computer lets go of'); await drive(one, { pace: 1, bend: 0.8, alone: true });
  // A new friend can take over a rival
  const late = await device('late', url + '#join-' + code); await until(late, () => HOT_GAME.state() === 'playing' && HOT_GAME.my() === 3, 'someone new takes over a rival', 25000); await snap(late, 'late'); await drive(late, { pace: 0.95, bend: 0.75, alone: true });
  const last = await device('last', url + '#join-' + code); await until(last, () => HOT_GAME.state() === 'playing' && HOT_GAME.my() === 4, 'and so does a fifth', 25000);
  const extra = await device('extra', url + '#join-' + code); await until(extra, () => /full/.test(document.getElementById('note').textContent), 'a sixth is told it’s full', 25000); await extra.close(); await last.close(); await until(host, () => HOT_GAME.line().person(4) === false, 'the computer takes the fifth truck again', 25000);

  // A bad connection for the rest: one message in seven never arrives
  const four = [host, one, two, late]; for (const p of four) await p.evaluate(() => window.flaky(7)); const homes = () => Promise.all(four.map(p => p.evaluate(() => JSON.stringify([HOT_GAME.homes()[0], HOT_GAME.total() >= 0]))));
  await hurry(four, true); for (const p of four) await until(p, () => HOT_GAME.state() === 'playing' && !!HOT_GAME.sim().link, p.label + ' finishes the stage and drives on', 170000); await hurry(four, false); await wait(1200 + delay * 4); const h = await homes(); check(new Set(h).size === 1, 'everyone has the same times: ' + h[0], h.join(' ')); check(JSON.parse(h[0])[0].slice(0, 2).every(Boolean), 'and guests’ own times count'); await snap(host, 'link'); await snap(two, 'link-phone');
  check(!await one.isVisible('#skip') && await host.isVisible('#skip'), 'only the host can skip ahead');
  // Someone who was never here joins on the road, and takes the fifth truck from there
  const mid = await device('mid', url + '#join-' + code); await until(mid, () => HOT_GAME.state() === 'playing' && !!HOT_GAME.sim().link && HOT_GAME.my() === 4, 'someone new joins on the road between stages', 25000); await snap(mid, 'mid-road');
  // A page that reloads on the way comes back to the same road, or the next start
  await one.reload(); await until(one, () => HOT_GAME.state() === 'playing' && HOT_GAME.my() === 1 && (!!HOT_GAME.sim().link || HOT_GAME.leg() === 1), 'someone who reloads on the way comes back to it', 30000); await one.evaluate(() => window.flaky(7));
  if (await host.isVisible('#skip')) await host.click('#skip'); for (const p of four) await until(p, () => HOT_GAME.state() === 'playing' && HOT_GAME.leg() === 1 && !HOT_GAME.sim().link, p.label + ' is on the second stage', 30000); await until(two, () => HOT_GAME.sim().time > 0, 'which starts', 20000);
  await until(mid, () => HOT_GAME.state() === 'playing' && HOT_GAME.leg() === 1 && !HOT_GAME.sim().link && HOT_GAME.my() === 4, 'the newcomer starts it too', 30000); await mid.close(); await until(host, () => HOT_GAME.line().person(4) === false, 'the computer takes their truck when they go', 25000);
  // The host steps away: the computer drives for them, and nobody else notices
  await host.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); }); await until(one, () => HOT_GAME.line().person(0) === false, 'the computer drives for a host who steps away'); const t1 = await one.evaluate(() => HOT_GAME.sim().trucks[0].s); await wait(4000); check(await one.evaluate(() => HOT_GAME.sim().trucks[0].s) > t1 + 15, 'and their truck goes on');
  await host.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); }); await until(one, () => HOT_GAME.line().person(0) === true, 'until they’re back');
  for (const p of four) await drive(p, { pace: 1, bend: 0.8, alone: true }); await hurry(four, true); for (const p of four) await until(p, () => !!HOT_GAME.sim().link, p.label + ' finishes the second', 170000);
  // Nobody presses anything, and the last one starts by itself
  for (const p of four) await until(p, () => HOT_GAME.state() === 'playing' && HOT_GAME.leg() === 2 && !HOT_GAME.sim().link, p.label + ' is taken to the last stage', 75000);
  for (const p of four) await until(p, () => HOT_GAME.state() === 'over', p.label + ' gets to the end', 190000); await hurry(four, false); await wait(500); const table = await Promise.all(four.map(p => p.evaluate(() => JSON.stringify(HOT_GAME.homes())))); check(new Set(table).size === 1, 'with the same times for every stage', table); check(/overall|You won/.test(await one.innerText('#panel')), 'and the result'); await snap(host, 'over'); await snap(two, 'over-phone');

  // Back to the lobby for another, then the host goes
  await wait(800); await host.click('#again'); await until(host, () => !document.getElementById('lobby').hidden && document.querySelectorAll('#crew li').length === 4, 'the host is back with the crew', 20000); for (const p of [one, two, late]) { await p.click('#again'); await ready(p); } await go(host); await until(two, () => HOT_GAME.state() === 'playing' && HOT_GAME.leg() === 0, 'a second circuit starts for everyone', 20000);
  await host.close(); await until(two, () => document.getElementById('title').textContent === 'Waiting for the host', 'guests wait for a host whose page is gone', 30000); await snap(two, 'lost-phone'); await two.tap('#leave'); check(await two.evaluate(() => HOT_GAME.state()) === 'menu', 'and get back to the menu');
  // Two on one keyboard still works
  const pair = await device('keyboard'); await pair.click('#together'); await pair.click('#here'); await until(pair, () => HOT_GAME.state() === 'playing' && HOT_GAME.views().length === 2, 'two race on one keyboard'); await pair.keyboard.press('Escape'); check(await pair.evaluate(() => HOT_GAME.state()) === 'paused', 'and can pause');
  await finish();
})().catch(e => { console.log(e); process.exit(1); });
