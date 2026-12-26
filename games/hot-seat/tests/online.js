// Four devices drive a rally together over real WebRTC: node games/hot-seat/tests/online.js [folder for pictures]
// Needs Playwright and `npm install peer`. PLAY, RELAY, PUBLIC and DELAY work as in ../../winch-out/tests/online.js.
const { device, start, check, until, wait, finish } = require('./online-lib'), delay = +process.env.DELAY || 0, out = process.argv[2];
// Slow, so that nobody gets home before the test is ready, and never pushing, so nobody has to hop
const DRIVE = { pace: 0.45, bend: 0.5, soft: 0.8, push: false, honk: false, pass: true };
const snap = async (p, n) => { if (out) await p.screenshot({ path: out + '/online-' + n + '.png' }); };
const drive = p => p.evaluate(how => HOT_GAME.drive(how), DRIVE);
const seats = p => p.evaluate(() => { const s = HOT_GAME.sim(); return JSON.stringify({ drivers: s.trucks.map(t => t.driver), at: s.players.map(q => q.truck) }); });
// Every screen says the same about who sits where, given a moment
async function agree(list, words, ms) {
  let seen = [];
  for (const end = Date.now() + (ms || 6000); Date.now() < end; await wait(100)) { seen = await Promise.all(list.map(seats)); if (new Set(seen).size === 1) break; }
  check(new Set(seen).size === 1, words + ': ' + seen[0], seen); return JSON.parse(seen[0]);
}
// Puts a truck somewhere. Only the device that works it out can.
const move = (p, i, s, x, v) => p.evaluate(([i, s, x, v]) => { const sim = HOT_GAME.sim(), t = sim.trucks[i]; t.s = s; t.x = x; t.y = sim.road.get('y', s); t.v = v; t.head = t.course = t.steer = t.air = t.vy = t.down = 0; t.old = null; }, [i, s, x, v]);
// Brings every truck to the last stretch, then waits for everyone to hear it's over
async function home(list, state) {
  const host = list[0];
  // The host won't believe a truck is home in the first few seconds
  await until(host, () => HOT_GAME.state() === 'playing' && HOT_GAME.sim().time > 0, 'the stage is under way', 20000);
  await host.evaluate(() => { const s = HOT_GAME.sim(); if (s.time < 30) s.time = 30; }); await wait(500 + delay * 2);
  await Promise.all(list.map(p => p.evaluate(() => { const s = HOT_GAME.sim(); s.trucks.forEach((t, i) => { if (t.remote || t.home) return; const at = s.road.finish - 30 - i * 14; t.s = at; t.x = i % 2 ? 1.6 : -1.6; t.y = s.road.get('y', at); t.v = 20; t.head = t.course = t.steer = t.air = t.vy = t.down = 0; t.old = null; }); })));
  for (const p of list) await until(p, state => HOT_GAME.state() === state, p.label + ' gets to the end of the stage', 40000, state);
}
// With the computer not taking a departed friend's truck on a new stage, hand it over here so the rest can still be tried
const mend = host => host.evaluate(() => { const s = HOT_GAME.sim(); s.leave(3); s.trucks.forEach(t => { if (t.driver < 0) t.remote = false; }); });
const same = list => list.every(e => { const a = JSON.parse(e), b = JSON.parse(list[0]); return Math.abs(a.time - b.time) < 0.15 && a.points === b.points && a.medal === b.medal; });
const result = p => p.evaluate(() => { const s = HOT_GAME.sim(), r = s.result(); return JSON.stringify({ time: Math.round(s.last * 10) / 10, points: r.points, medal: r.medal }); });

(async function () {
  const { url } = await start(), host = await device('host');
  await host.click('#together'); await snap(host, 'choose'); await host.click('#host'); await until(host, () => document.getElementById('the-code').textContent.length === 6, 'the host gets a code', 25000);
  const code = await host.innerText('#the-code'); check(await host.evaluate(() => HOT_GAME.room.link()) === url + '#join-' + code, 'the invite link has the code');
  const one = await device('link', url + '#join-' + code), two = await device('phone', url, { phone: true });
  await two.tap('#together'); await two.fill('#code', code.toLowerCase()); await snap(two, 'choose-phone'); await two.tap('#join button');
  const three = await device('third', url + '#join-' + code);
  let all = [host, one, two, three]; for (const p of all) await until(p, () => document.querySelectorAll('#crew li').length === 4, p.label + ' sees four drivers', 25000);
  await snap(host, 'lobby'); await snap(two, 'lobby-phone');
  const extra = await device('extra', url + '#join-' + code); await until(extra, () => /full/.test(document.getElementById('note').textContent), 'a fifth is told it’s full', 25000); await extra.context().close();
  await host.click('#again'); for (const p of all) await until(p, () => HOT_GAME.state() === 'playing' && HOT_GAME.sim().trucks.length === 5, p.label + ' starts, with five trucks for four drivers', 25000);
  await Promise.all([host, two, three].map(drive));
  let at = await agree(all, 'all agree on trucks and seats'); check(at.drivers.join() === '0,1,2,3,-1', 'one truck is free');
  check((await Promise.all(all.map(p => p.evaluate(() => HOT_GAME.views()[0].player)))).join() === '0,1,2,3', 'each has their own seat');

  // A guest's own truck answers at once and never jumps
  await until(one, () => HOT_GAME.sim().time > 2, 'the countdown ends', 20000);
  await one.evaluate(() => { const L = window.LOG = []; window.T0 = 0; addEventListener('keydown', () => { window.T0 = window.T0 || performance.now(); }, true); (function look() { const t = HOT_GAME.sim().trucks[1]; L.push([T0 ? performance.now() - T0 : -1, t.x, t.steer, t.s, t.v, performance.now()]); if (L.length < 150) requestAnimationFrame(look); })(); });
  await wait(300); await one.keyboard.down('ArrowLeft'); await wait(500); await one.keyboard.up('ArrowLeft'); await wait(500);
  const feel = await one.evaluate(() => { const L = LOG, k = L.findIndex(e => e[0] >= 0), first = L.slice(k).find(e => e[2] < -0.05); let back = 0, step = 0, side = 0; for (let i = Math.max(1, k); i < L.length; i++) { back = Math.max(back, L[i - 1][3] - L[i][3]); step = Math.max(step, Math.abs(L[i][3] - L[i - 1][3] - L[i][4] * (L[i][5] - L[i - 1][5]) / 1000)); side = Math.max(side, Math.abs(L[i][1] - L[i - 1][1])); } return { after: first ? Math.round(first[0]) : null, back, step, side, moved: L[L.length - 1][1] - L[k][1] }; });
  check(feel.after !== null && feel.after < 120 && feel.moved < -0.3, 'a guest’s truck answers ' + feel.after + ' ms after the key, with ' + delay + ' ms of delay each way', feel);
  check(feel.back < 0.1 && feel.step < 2 && feel.side < 1, 'and doesn’t jump: back ' + feel.back.toFixed(2) + ', off its speed by ' + feel.step.toFixed(2) + ', sideways in a frame ' + feel.side.toFixed(2), feel);
  await drive(one); await wait(1200);
  // Another device's truck moves smoothly on the host
  const smooth = await host.evaluate(() => new Promise(done => { const L = []; (function look() { const t = HOT_GAME.sim().trucks[1]; L.push({ s: t.s, x: t.x, v: t.v, down: t.down, rolls: t.rolls, now: performance.now(), remote: t.remote }); if (L.length < 180) return requestAnimationFrame(look); let back = 0, step = 0, side = 0, n = 0; for (let i = 1; i < L.length; i++) { const a = L[i - 1], b = L[i]; if (a.down || b.down || a.rolls !== b.rolls) continue; n++; back = Math.max(back, a.s - b.s); step = Math.max(step, Math.abs(b.s - a.s - b.v * (b.now - a.now) / 1000)); side = Math.max(side, Math.abs(b.x - a.x)); } done({ back, step, side, n, went: L[L.length - 1].s - L[0].s, remote: L.every(e => e.remote) }); })(); }));
  check(smooth.remote && smooth.went > 10 && smooth.n > 100, 'the host is shown the guest’s truck driving', smooth);
  check(smooth.back <= 0.5 && smooth.step < 2 && smooth.side < 0.8, 'smoothly: back ' + smooth.back.toFixed(2) + ', off its speed by ' + smooth.step.toFixed(2) + ', sideways in a frame ' + smooth.side.toFixed(2), smooth);
  await snap(host, 'play'); await snap(two, 'play-phone');

  // A guest hops, and the host agrees
  await one.keyboard.press('Space'); await until(host, () => HOT_GAME.sim().trucks[4].driver === 1 && HOT_GAME.sim().trucks[1].driver === -1, 'a guest hops, and the host agrees', 5000);
  at = await agree(all, 'and so does everyone');
  // Two go for the free truck at the same moment
  await wait(900); await Promise.all([two, three].map(p => p.evaluate(() => HOT_GAME.hop(1)))); await wait(800 + delay * 3);
  at = await agree(all, 'two hop for one truck at once, and all agree');
  check([2, 3].filter(n => at.at[n] === 1).length === 1 && at.drivers.filter(d => d >= 0).length === 4 && at.drivers.every((d, i) => d < 0 || at.at[d] === i), 'exactly one of them gets it, and the other stays put', at);

  // A guest honks, and the elk goes for everyone
  const elk = await one.evaluate(() => { const s = HOT_GAME.sim(), o = s.things.find(o => o.what === 'elk' && !o.gone); return { i: o.i, s: o.s }; });
  check((await Promise.all(all.map(p => p.evaluate(i => !HOT_GAME.sim().things[i].gone, elk.i)))).every(Boolean), 'the elk is on the road');
  await move(one, at.at[1], elk.s - 50, 0, 8); await wait(300); await one.keyboard.press('h');
  for (const p of all) await until(p, i => !!HOT_GAME.sim().things[i].gone, p.label + ' sees the elk leave after a guest honks', 5000, elk.i);

  // Escape doesn't stop it for the others
  const t0 = await one.evaluate(() => HOT_GAME.sim().time); await host.keyboard.press('Escape'); await wait(1200);
  check(await one.evaluate(() => HOT_GAME.sim().time) - t0 > 0.8, 'the host’s menu doesn’t stop the rally'); await snap(host, 'menu'); await host.click('#again');

  // Nonsense from a guest changes nothing and breaks nothing
  all.forEach(p => { p.expected = true; });
  await one.evaluate(() => { const run = HOT_GAME.room.run, go = HOT_GAME.net().go, k = Array(17).fill('x'); [{ t: 'me' }, { t: 'me', run, go: 99 }, { t: 'me', run, go, hop: 'x', i: 1e9, k: 'x' }, { t: 'me', run, go, hop: [-1, 99], i: {}, k: [1, 2] }, { t: 'me', run, go, hop: [null, null], i: 0, k, g: 7 }, { t: 'me', run, go, i: 2, k, g: [[null], [1e9, '<b>'], 'x', 5] }, { t: 'toString' }, { t: 's', run, k: [] }, { t: 'constructor', run }].forEach(m => HOT_GAME.room.send(m)); }); await wait(600);
  check(await host.evaluate(() => HOT_GAME.state() === 'playing' && HOT_GAME.sim().trucks.every(t => [t.s, t.x, t.y, t.v, t.heat].every(isFinite))), 'nonsense from a guest is ignored');
  await host.evaluate(() => { const run = HOT_GAME.room.run, go = HOT_GAME.net().go; [{ t: 's', run }, { t: 's', run, go, k: [], d: [], at: [], g: [] }, { t: 's', run, go, stage: 'x', k: 5 }, { t: 's', run, go, k: [[1], [2], [3], [4], [5]], d: 'x', at: {}, g: null }, { t: 's', run: 999, you: 3, drivers: 1, k: [] }, { t: 'me' }, { t: 'lobby2' }].forEach(m => HOT_GAME.room.send(m)); }); await wait(600);
  check((await Promise.all([two, three].map(p => p.evaluate(() => HOT_GAME.state() === 'playing' && HOT_GAME.sim().trucks.length === 5 && HOT_GAME.sim().trucks.every(t => [t.s, t.x, t.y].every(isFinite)))))).every(Boolean), 'nonsense from a host is ignored');
  all.forEach(p => { p.expected = false; });
  await agree(all, 'and the seats are still right');

  // From here on, a bad connection: one message in seven never arrives
  await Promise.all(all.map(p => p.evaluate(() => window.flaky(7))));
  // Someone leaves mid-stage: the computer takes the truck. They come back.
  const left = at.at[1], was = await host.evaluate(i => HOT_GAME.sim().trucks[i].s, left);
  await one.goto('about:blank'); await until(host, i => HOT_GAME.sim().trucks[i].driver === -1 && !HOT_GAME.sim().trucks[i].remote, 'the computer takes over for someone who left', 25000, left);
  await wait(1500); check(await host.evaluate(i => HOT_GAME.sim().trucks[i].s, left) > was + 8, 'and drives on');
  await one.goto(url + '#join-' + code); await until(one, () => HOT_GAME.state() === 'playing' && HOT_GAME.views()[0] && HOT_GAME.views()[0].player === 1, 'they come back to their own seat', 30000);
  await drive(one); await one.evaluate(() => window.flaky(7)); at = await agree(all, 'and everyone agrees where they sit');
  check(at.drivers[at.at[1]] === 1, 'with a truck to drive');
  // A latecomer takes the place of someone who has gone for good
  await three.context().close(); await until(host, () => HOT_GAME.sim().trucks.every(t => t.driver !== 3), 'another leaves for good', 25000);
  const late = await device('late', url + '#join-' + code); await until(late, () => HOT_GAME.state() === 'playing' && HOT_GAME.views()[0].player === 3, 'a latecomer takes the empty seat', 25000); await drive(late);
  all = [host, one, two, late]; await agree(all, 'and everyone agrees');
  const fifth = await device('fifth', url + '#join-' + code); await until(fifth, () => /full/.test(document.getElementById('note').textContent), 'and a fifth, mid-stage, is told it’s full', 25000); await fifth.context().close();

  // One goes before the stage ends, so their truck has to be driven on the next stage too
  await late.context().close(); await until(host, () => HOT_GAME.sim().trucks.every(t => t.driver !== 3), 'the latecomer leaves as well', 25000);
  all = [host, one, two];
  await home(all, 'done');
  let ends = await Promise.all(all.map(result)); check(same(ends), 'everyone who is there has the same time and score: ' + ends[0], ends);
  const fed = await Promise.all(all.map(p => p.evaluate(() => TRAIL_CREW_HOOK.progress()))); check(fed[0] === 5, 'the host counts five trucks home', fed); check(fed[2] === 5, 'and so does a guest who was there all along', fed);
  await snap(host, 'done'); await snap(two, 'done-phone');

  // The next stage starts for all
  await wait(800); await host.click('#again'); for (const p of all) await until(p, () => HOT_GAME.state() === 'playing' && HOT_GAME.stage() === 1, p.label + ' starts the next stage', 15000);
  await agree(all, 'with the same seats');
  await until(host, () => HOT_GAME.sim().time > 2.5, 'it gets going', 20000);
  const empty = await host.evaluate(() => { const s = HOT_GAME.sim(); return s.trucks.map((t, i) => ({ i, driver: t.driver, remote: !!t.remote, v: Math.round(t.v), gone: t.driver > 0 && !HOT_GAME.room.players[t.driver] || t.driver > 0 && HOT_GAME.room.players[t.driver].gone })).filter(t => t.gone || t.driver === 3); });
  const stuck = !check(!empty.length, 'the computer still has the truck of someone who left on the stage before', empty); if (stuck) await mend(host);
  // The other stages, quickly
  for (let n = 1; n < 6; n++) {
    if (n > 1) { await wait(800); await host.click('#again'); for (const p of all) await until(p, n => HOT_GAME.state() === 'playing' && HOT_GAME.stage() === n, p.label + ' starts stage ' + (n + 1), 15000, n); if (stuck) await mend(host); }
    // Someone reloads when there's already a score on the board
    if (n === 3) {
      await one.goto('about:blank'); await until(host, () => HOT_GAME.sim().trucks.every(t => t.driver !== 1), 'a friend drops out on stage 4', 25000);
      await one.goto(url + '#join-' + code); await until(one, () => HOT_GAME.state() === 'playing' && HOT_GAME.stage() === 3 && HOT_GAME.views()[0].player === 1, 'and is back on the same stage', 30000); await drive(one);
    }
    await home(all, n < 5 ? 'done' : 'over');
    ends = await Promise.all(all.map(result)); check(same(ends), 'stage ' + (n + 1) + ' is the same for all: ' + ends[0], ends);
  }
  const totals = await Promise.all(all.map(p => p.evaluate(() => [HOT_GAME.total(), document.getElementById('recap').textContent].join(' | '))));
  check(totals[0] === totals[2], 'the rally ends the same for those there all along', totals); check(totals[1] === totals[0], 'and for the one who reloaded on stage 4', totals);
  await wait(300); await snap(host, 'over'); await snap(two, 'over-phone');

  // Another rally, then the host goes
  await wait(800); await host.click('#again'); await until(host, () => !document.getElementById('lobby').hidden, 'the host is back with the crew'); await until(host, () => document.querySelectorAll('#crew li').length === 3, 'who are all still there');
  await host.click('#again'); for (const p of all) await until(p, () => HOT_GAME.state() === 'playing' && HOT_GAME.sim().time < 6 && HOT_GAME.total() === 0, p.label + ' starts a second rally', 15000);
  await agree(all, 'with the same seats on every screen');
  await host.context().close(); for (const p of [one, two]) await until(p, () => /lost/.test(document.getElementById('note').textContent), p.label + ' hears that the host has gone', 40000); await snap(two, 'lost-phone');
  await one.context().close(); await two.context().close();

  // Trail Crew opens the game in a frame, hosts through the hook, and a crewmate joins with the code it's given
  const camp = await device('camp'); await camp.evaluate(() => { TRAIL_CREW_HOOK.begin(1); TRAIL_CREW_HOOK.host(); }); await until(camp, () => TRAIL_CREW_HOOK.code().length === 6, 'the Trail Crew hook hosts and gives a code', 25000);
  const mate = await device('mate', url + '?crew=1#join-' + await camp.evaluate(() => TRAIL_CREW_HOOK.code())); await until(camp, () => document.querySelectorAll('#crew li').length === 2, 'a crewmate joins with it', 25000); await camp.click('#again'); await until(mate, () => HOT_GAME.state() === 'playing', 'and they drive together');
  // A host whose page is in the background keeps the rally going, and their truck stays on the road
  await until(camp, () => HOT_GAME.sim().time > 1, 'off they go', 20000);
  const bend = await camp.evaluate(() => { const s = HOT_GAME.sim(), b = s.road.bends.find(b => b.tight < 6 && b.from > s.road.start + 100); return { from: b.from, i: s.players[0].truck }; });
  await move(camp, bend.i, bend.from - 25, 0, 22); const before = await mate.evaluate(() => HOT_GAME.sim().time), rolls = await camp.evaluate(i => HOT_GAME.sim().trucks[i].rolls, bend.i);
  await camp.evaluate(() => hide(true)); await wait(5000); const after = await mate.evaluate(() => HOT_GAME.sim().time); check(after - before > 3.5, 'the rally goes on with the host’s page hidden: ' + (after - before).toFixed(1) + ' s in 5');
  const crashed = await camp.evaluate(i => HOT_GAME.sim().trucks[i].rolls, bend.i) - rolls; check(!crashed, 'and the computer minds the hidden host’s truck', { rolls: crashed }); await camp.evaluate(() => hide(false));
  await camp.evaluate(() => TRAIL_CREW_HOOK.begin(1)); await drive(camp); await drive(mate); await home([camp, mate], 'done'); check(await camp.evaluate(() => TRAIL_CREW_HOOK.progress()) === 3, 'and the hook counts trucks home', await camp.evaluate(() => TRAIL_CREW_HOOK.progress()));
  await camp.context().close(); await mate.context().close();

  // Two on one keyboard
  const pair = await device('keyboard'); await pair.click('#together'); await pair.click('#here'); await until(pair, () => HOT_GAME.state() === 'playing' && HOT_GAME.sim().time > 2, 'two start on one keyboard', 20000);
  const steer = () => pair.evaluate(() => HOT_GAME.views().map(v => HOT_GAME.sim().trucks[v.truck].steer)); await pair.keyboard.down('a'); await pair.keyboard.down('ArrowRight'); await wait(400); const s = await steer(); await pair.keyboard.up('a'); await pair.keyboard.up('ArrowRight');
  check(s.length === 2 && s[0] < -0.5 && s[1] > 0.5, 'and steer different ways', s); await snap(pair, 'pair'); await pair.keyboard.press('Escape'); check(await pair.evaluate(() => HOT_GAME.state()) === 'paused', 'and can pause');
  // The test helper's drive(null) hands the wheel back
  await pair.click('#again'); await drive(pair); await wait(200); await pair.evaluate(() => HOT_GAME.drive(null)); await pair.keyboard.down('a'); await wait(400); const after2 = await steer(); await pair.keyboard.up('a');
  check(after2[0] < -0.9, 'HOT_GAME.drive(null) stops the scripted driving', after2);
  await finish();
})().catch(e => { console.log(e); process.exit(1); });
