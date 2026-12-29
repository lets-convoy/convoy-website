// Three devices play a round together over real connections: hosting, joining, taking turns while the others watch, lost
// messages, nonsense, someone leaving, someone wandering off, and a second round. Needs Playwright and peer: node games/rockfall/tests/online.js
// PLAY=http://localhost:8099 uses our own server instead, and RELAY=1 sends everything through it.
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const root = path.join(__dirname, '../../..'), TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2' };
const PEER = +process.env.PEER || 9134;
let bad = 0;
const check = (ok, words) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); return ok; };
const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(p, test, words, ms) {
  for (const end = Date.now() + (ms || 20000); Date.now() < end;) { if (await p.evaluate(test).catch(() => false)) return check(true, words); await wait(100); }
  return check(false, words + ': ' + await p.evaluate(() => ROCKFALL_GAME.state + ' "' + document.getElementById('title').textContent + '" ' + document.getElementById('note').textContent).catch(e => e.message));
}

(async () => {
  const web = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0].replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] || 'application/octet-stream' }); r.end(d); }); });
  await new Promise(done => web.listen(+process.env.PORT || 0, done));
  const url = 'http://localhost:' + web.address().port + '/games/rockfall/';
  if (!process.env.PLAY) require('peer').PeerServer({ port: PEER, host: '127.0.0.1', path: '/' });
  const browser = await chromium.launch({ args: ['--disable-features=WebRtcHideLocalIpsWithMdns', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

  async function device(name) {
    const c = await browser.newContext({ viewport: { width: 640, height: 480 } }), p = await c.newPage();
    p.on('pageerror', e => check(false, name + ' error: ' + e.stack));
    if (process.env.PLAY) await p.addInitScript(a => {
      window.CONVOY_PLAY_SERVER = a[0];
      const RTC = window.RTCPeerConnection;
      if (a[1]) window.RTCPeerConnection = function (cfg) { return new RTC(Object.assign({}, cfg, { iceTransportPolicy: 'relay' })); };
    }, [process.env.PLAY, process.env.RELAY]);
    else await p.addInitScript(port => { window.CONVOY_ONLINE_SERVICE = { host: '127.0.0.1', port: port, path: '/', secure: false, config: { iceServers: [] } }; }, PEER);
    // Every third message can be lost, and nonsense can be sent
    await p.addInitScript(() => {
      const send = RTCDataChannel.prototype.send; let n = 0;
      RTCDataChannel.prototype.send = function (d) { window.LINE = this; if (window.FLAKY && ++n % window.FLAKY === 0) return; send.call(this, d); };
      window.rubbish = list => list.forEach(m => send.call(window.LINE, new TextEncoder().encode(JSON.stringify(m))));
    });
    await p.goto(url); await p.waitForFunction(() => performance.now() > 1000); // Rockfall ignores presses for its first 900 ms
    return p;
  }

  const host = await device('host'), a = await device('A'), b = await device('B');
  await host.click('#together'); await host.click('#host');
  await until(host, () => document.getElementById('the-code') && document.getElementById('the-code').textContent.length === 6, 'the host has a code');
  const code = await host.textContent('#the-code');
  for (const g of [a, b]) { await g.click('#together'); await g.fill('#code', code); await g.press('#code', 'Enter'); }
  await until(host, () => document.querySelectorAll('#crew li').length === 3, 'both join');
  await host.click('#maps [data-map=blackbearpass]');
  await a.evaluate(() => { window.FLAKY = 3; });
  // Guests say they're ready, then the host can start
  const ready = async g => { await until(g, () => !!document.getElementById('ready') && document.getElementById('ready').offsetWidth > 0 && document.getElementById('ready').textContent === 'Ready', 'a guest can say they’re ready'); await g.click('#ready'); };
  const go = async () => { await until(host, () => !document.getElementById('again').disabled, 'the host can start once everyone’s ready'); await host.click('#again'); };
  check(await host.evaluate(() => document.getElementById('again').disabled), 'the guests hold up the start');
  for (const g of [a, b]) await ready(g);
  await a.setViewportSize({ width: 320, height: 568 }); await host.setViewportSize({ width: 568, height: 320 }); await wait(300);
  for (const [g, n] of [[a, 'a guest’s small phone'], [host, 'the host’s small phone sideways']]) { check(await g.evaluate(() => document.documentElement.scrollWidth <= innerWidth), n + ': the lobby fits'); if (process.argv[2]) await g.screenshot({ path: process.argv[2] + '/lobby-' + g.viewportSize().width + '.png' }); }
  check(await host.evaluate(() => document.getElementById('again').getBoundingClientRect().bottom <= innerHeight), 'Start needs no scrolling');
  await go();
  for (const [g, n] of [[host, 'host'], [a, 'A'], [b, 'B']]) await until(g, () => ROCKFALL_GAME.state === 'preview' && ROCKFALL_GAME.sim.map === 'blackbearpass', n + ' gets the flyover of the host’s mountain');
  const G = () => ROCKFALL_GAME;
  const skip = g => g.evaluate(() => ROCKFALL_GAME.step(0)); // Past the flyover
  const sum = g => g.evaluate(() => { const s = ROCKFALL_GAME.sim; return [s.score, s.wrecked, s.hits, s.ball.x.toFixed(6), s.ball.z.toFixed(6), s.cars.map(c => c.x.toFixed(4) + ' ' + c.z.toFixed(4)).join()].join('|'); });
  // A turn here: let go, lean one way and the other for a while, then run it to the end
  const roll = async g => {
    await g.evaluate(() => ROCKFALL_GAME.act()); await wait(1500);
    await g.keyboard.down('KeyD'); await wait(900); await g.keyboard.up('KeyD'); await g.keyboard.down('KeyA'); await wait(900); await g.keyboard.up('KeyA'); await wait(600);
    await g.evaluate(() => ROCKFALL_GAME.step(60 * 60));
  };
  for (const g of [host, a, b]) await skip(g);
  check(await a.evaluate(() => ROCKFALL_GAME.net.show === 0 && document.getElementById('who').textContent === 'Watching Rust'), 'a guest watches the host first');
  await a.evaluate(() => ROCKFALL_GAME.act()); await a.keyboard.down('KeyD'); await wait(500); await a.keyboard.up('KeyD');
  check(await a.evaluate(() => ROCKFALL_GAME.sim.phase === 'aim' && ROCKFALL_GAME.sim.aim === 0), 'and can’t let go or aim for them');
  await roll(host);
  const first = await sum(host);
  for (const [g, n] of [[a, 'A'], [b, 'B']]) { await until(g, () => ROCKFALL_GAME.net.show === 0 && ROCKFALL_GAME.sim.over, n + ' watches it to the end', 40000); check(await sum(g) === first, n + ' saw exactly the same avalanche'); }
  await a.evaluate(() => rubbish([{ t: 'me' }, { t: 'me', run: 1, turn: 1, n: 'x', log: {}, score: -5 }, { t: 'me', run: 1, turn: 1, n: 5, log: [[0, 9, 9, 'x']], score: 1e99, wrecked: 1 }, { t: 'nope' }, { t: 'all', map: '__proto__' }]));
  await host.evaluate(() => rubbish([{ t: 'all', run: 9, you: 1, map: 'nowhere', scores: [] }, { t: 'all' }]));
  await until(a, () => ROCKFALL_GAME.state === 'recap', 'a flyover of what the host hit');
  check(await host.evaluate(() => [...document.querySelectorAll('#others li')].some(li => /You/.test(li.textContent))), 'the host sees their own score');
  await until(a, () => ROCKFALL_GAME.net.show === 1 && ROCKFALL_GAME.state === 'playing' && document.getElementById('who').textContent === 'Your turn', 'then it’s A’s turn');
  await until(b, () => ROCKFALL_GAME.net.show === 1, 'and B watches A');
  check(await host.evaluate(() => ROCKFALL_GAME.net.scores.every(p => isFinite(p.score) && p.score >= 0 && p.score < 2e7)), 'nonsense changes nothing');
  await roll(a);
  const second = await sum(a);
  for (const [g, n] of [[host, 'the host'], [b, 'B']]) { await until(g, () => ROCKFALL_GAME.net.show === 1 && ROCKFALL_GAME.sim.over, n + ' watches A to the end', 40000); check(await sum(g) === second, n + ' saw exactly what A did'); }
  await until(b, () => ROCKFALL_GAME.net.show === 2, 'then it’s B’s turn');
  await b.close(); // and B gives up
  for (const [g, n] of [[host, 'host'], [a, 'A']]) await until(g, () => ROCKFALL_GAME.state === 'over' && /lead|square/i.test(document.getElementById('title').textContent) && document.querySelectorAll('#results li').length === 3, n + ' sees who leads after one mountain, with one gone', 60000);
  const scores = g => g.evaluate(() => [...document.querySelectorAll('#results li')].map(li => li.textContent.replace(/You|Rust|Slate|Ochre|Red/, '')).join());
  check(await scores(host) === await scores(a), 'they agree on the scores: ' + await scores(host));
  if (process.argv[2]) { await host.screenshot({ path: process.argv[2] + '/standings-host.png' }); await a.screenshot({ path: process.argv[2] + '/standings-a.png' }); }
  // On to the pack's last mountain, adding up
  const totals = g => g.evaluate(() => ROCKFALL_GAME.net.totals.join());
  const before = await totals(host);
  await wait(1100); await host.click('#again');
  for (const [g, n] of [[host, 'host'], [a, 'A']]) await until(g, () => ROCKFALL_GAME.state === 'preview' && ROCKFALL_GAME.sim.map === 'poughkeepsiegulch', n + ' goes on to the next mountain');
  check(await a.evaluate(() => ROCKFALL_GAME.net.sums.join()) === before, 'carrying the totals: ' + before);
  for (const g of [host, a]) await skip(g);
  await roll(host);
  await until(a, () => ROCKFALL_GAME.net.show === 1 && ROCKFALL_GAME.state === 'playing', 'A’s turn on the second mountain', 40000);
  await roll(a);
  for (const [g, n] of [[host, 'host'], [a, 'A']]) await until(g, () => ROCKFALL_GAME.state === 'over' && /(wins?|tie).*/i.test(document.getElementById('title').textContent) && !ROCKFALL_GAME.net.more, n + ' sees who wins the pack', 60000);
  check(await totals(host) === await totals(a), 'they agree on the totals: ' + await totals(host));
  await wait(1100); await host.click('#again');
  await until(host, () => document.querySelectorAll('#crew li').length === 2, 'back to the crew');
  await host.click('#maps [data-map=daily]'); // and the day’s own mountain
  await a.click('#again'); await ready(a); await go();
  for (const [g, n] of [[host, 'host'], [a, 'A']]) await until(g, () => ROCKFALL_GAME.state === 'preview' && ROCKFALL_GAME.sim.wrecked === 0 && ROCKFALL_GAME.sim.phase === 'aim', n + ' starts a second round');
  check(await a.evaluate(() => /^daily-/.test(ROCKFALL_GAME.sim.map)), 'on today’s mountain');
  for (const g of [host, a]) await skip(g);
  await roll(host);
  await until(a, () => ROCKFALL_GAME.net.show === 1, 'A’s turn comes round', 40000);
  await a.click('#pause'); // and A wanders off
  await until(host, () => ROCKFALL_GAME.state === 'over', 'the host isn’t kept waiting for someone who’s paused', 45000);
  await a.click('#again');
  await until(a, () => ROCKFALL_GAME.state === 'over', 'who finds it’s over when they come back', 20000);
  await wait(1100); await host.click('#again'); await until(host, () => !!document.querySelector('#crew li'), 'and the crew can carry on');
  await host.close();
  await until(a, () => ROCKFALL_GAME.state === 'lobby', 'the guest is told the host has gone', 40000);
  await browser.close(); web.close(); console.log(bad ? bad + ' problems' : 'all ok'); process.exit(bad ? 1 : 0);
})();
