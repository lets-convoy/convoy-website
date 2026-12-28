// Three devices play online over real WebRTC: node tests/online.js [folder for pictures]
// Needs Playwright and `npm install peer`. PUBLIC=1 uses PeerJS's public service instead.
// PLAY=http://localhost:8099 uses a play server from the convoy-scores repository, and RELAY=1 sends everything through its relay.
// DELAY=200 holds every message back that many milliseconds, each way.
const { device, start, check, until, wait, ready, finish } = require('./online-lib');
const delay = +process.env.DELAY || 0;

(async function () {
  const out = process.argv[2];
  const { url } = await start();
  const host = await device('host');
  await host.click('#together'); await host.click('#host');
  await until(host, () => document.getElementById('the-code').textContent.length === 6, 'the host gets a code', 25000);
  const code = await host.innerText('#the-code');
  check((await host.evaluate(() => window.CONVOY_NET.now.link())) === url + '#join-' + code, 'the invite link has the code');

  const lost = await device('lost'); await lost.click('#together'); await lost.fill('#code', 'zzzzzz'); await lost.click('#join button');
  const one = await device('link', url + '#join-' + code), two = await device('phone', url, { phone: true });
  await two.tap('#together'); await two.fill('#code', code.toLowerCase()); await two.tap('#join button');
  const all = [host, one, two];
  for (const p of all) await until(p, () => document.querySelectorAll('#crew li').length === 3, p.label + ' sees three players', 25000);
  await until(lost, () => document.getElementById('title').textContent === 'Waiting for the host', 'a wrong code keeps waiting and says why', 20000);
  if (out) { await host.screenshot({ path: out + '/online-lobby.png' }); await two.screenshot({ path: out + '/online-lobby-phone.png' }); }

  await host.click('#trails button >> nth=1');
  await until(one, () => /Mud/.test(document.querySelector('#trails [aria-pressed=true]').textContent), 'guests see the host’s trail');
  await host.click('#trails button >> nth=0');
  await ready(host, [one, two]);
  for (const p of all) await until(p, () => window.WINCH_GAME.state() === 'playing', p.label + ' starts');
  const trucks = await Promise.all(all.map(p => p.evaluate(() => window.WINCH_GAME.team().seats[window.WINCH_GAME.team().me].truck)));
  check(new Set(trucks).size === 3, 'everyone has a truck of their own: ' + trucks.join());

  const xs = p => p.evaluate(() => window.WINCH_GAME.sim().trucks.map(t => t.body.x));
  const before = await xs(host);
  // How long after a guest presses gas does their own truck move on their own screen, and does it ever jump?
  await one.evaluate(truck => {
    const G = window.WINCH_GAME, log = window.LOG = [], x0 = G.shown()[truck][0];
    addEventListener('keydown', () => { if (!window.T0) window.T0 = performance.now(); }, true);
    (function look() { const x = G.shown()[truck][0]; if (window.T0) log.push([performance.now() - window.T0, x - x0]); if (log.length < 400) requestAnimationFrame(look); })();
  }, trucks[1]);
  await wait(400);
  await one.keyboard.down('ArrowRight'); await wait(1500); await one.keyboard.up('ArrowRight');
  await wait(900 + delay * 4);
  const feel = await one.evaluate(() => {
    const L = window.LOG, moved = L.find(e => e[1] > 0.02);
    let back = 0, step = 0;
    for (let i = 1; i < L.length; i++) { const d = L[i][1] - L[i - 1][1]; back = Math.min(back, d); step = Math.max(step, d); }
    return { after: moved ? Math.round(moved[0]) : null, back: -back, step: step };
  });
  check(feel.after !== null && feel.after < 250, 'a guest’s own truck moves ' + feel.after + ' ms after the key (delay ' + delay + ' ms each way)');
  check(feel.back < 0.15 && feel.step < 0.3, 'and doesn’t jump: furthest back ' + feel.back.toFixed(2) + ' m, biggest step ' + feel.step.toFixed(2) + ' m a frame');
  const after = await Promise.all(all.map(xs));
  check(after[0][trucks[1]] - before[trucks[1]] > 0.5, 'the host’s world moved that truck');
  const gap = Math.max(...[1, 2].map(k => Math.max(...[0, 1, 2].map(i => Math.abs(after[k][i] - after[0][i])))));
  check(gap < 0.1, 'all three screens agree once it stops, to ' + gap.toFixed(3) + ' m');

  // A guest hooks, and everyone sees the rope.
  const hooked = await one.evaluate(() => !!document.getElementById('hookword').textContent.match(/^Hook/));
  if (hooked) {
    await one.keyboard.press('Space');
    for (const p of all) await until(p, t => !!window.WINCH_GAME.sim().cables[t], p.label + ' sees the guest’s cable', 8000, trucks[1]);
  } else check(false, 'the guest had nothing in reach to hook');

  // Two people reach for one truck: there are none free with three, so nothing changes.
  await one.keyboard.press('Digit' + (trucks[2] + 1)); await wait(300 + delay * 3);
  check((await host.evaluate(() => window.WINCH_GAME.team().seats.map(o => o.truck).join())) === trucks.join(), 'nobody can take a truck that has a driver');

  // A guest rewinds, and everyone is told who.
  await one.keyboard.press('KeyR');
  await until(host, () => /Player 2 rewound/.test(document.getElementById('tip').textContent), 'the host sees who rewound', 6000);
  await until(two, () => /Player 2 rewound/.test(document.getElementById('tip').textContent), 'and so does the other guest', 6000);
  await until(one, () => /You rewound/.test(document.getElementById('tip').textContent), 'and the one who did it', 6000);

  // Pause, and a page in the background, don't stop anyone else.
  const clock = p => p.evaluate(() => window.WINCH_GAME.sim().time);
  await host.click('#pause'); let t = await clock(one); await wait(900);
  check((await clock(one)) - t > 0.5, 'the host’s pause menu doesn’t stop the game');
  await host.click('#main');
  await one.click('#pause'); t = await clock(two); await wait(700);
  check((await clock(two)) - t > 0.4, 'nor does a guest’s');
  await one.click('#main');
  // Going on from the end screen, everyone goes to the next trail too.
  const where = p => p.evaluate(() => window.WINCH_GAME.sim().trail.id);
  await host.evaluate(() => { const s = window.WINCH_GAME.sim(); s.over = 'won'; s.events.push({ type: 'won' }); });
  for (const p of all) await until(p, () => window.WINCH_GAME.state() === 'over', p.label + ' sees the trail finished', 8000);
  await wait(700); await host.click('#main');
  for (const p of all) await until(p, () => window.WINCH_GAME.state() === 'playing' && window.WINCH_GAME.sim().trail.id === 'mud', p.label + ' goes on to the next trail', 8000);
  check(new Set(await Promise.all(all.map(where))).size === 1, 'all three are on the same trail: ' + (await Promise.all(all.map(where))).join());
  await host.evaluate(() => {
    Object.defineProperty(document, 'hidden', { get: () => true, configurable: true });
    window.requestAnimationFrame = () => 0;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  t = await clock(one); await wait(1500);
  check((await clock(one)) - t > 0.9, 'the game goes on while the host’s page is in the background');
  if (out) { await one.screenshot({ path: out + '/online-guest.png' }); await two.screenshot({ path: out + '/online-guest-phone.png' }); }

  await two.close();
  await until(one, () => window.WINCH_GAME.team().seats.length === 2, 'when a guest leaves, their truck is free', 25000);
  await one.keyboard.press('Digit' + (trucks[2] + 1));
  await until(one, t => window.WINCH_GAME.team().seats[window.WINCH_GAME.team().me].truck === t, 'and another guest can take it', 6000, trucks[2]);
  await host.close();
  await until(one, () => document.getElementById('title').textContent === 'Waiting for the host', 'when the host’s page is gone, the guest waits for them', 30000);
  await finish();
})().catch(e => { console.log(e); process.exit(1); });
