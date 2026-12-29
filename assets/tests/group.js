// A group that stays together: joining on the front page, following the host from game to game, Ready, and the countdown.
//   node assets/tests/group.js [folder for pictures]
// SHELL_IN=1 does it all inside the shell (party.html), as on the live site.
// Needs Playwright and `npm install peer`.
// PLAY=http://localhost:8099 PORT=8123 uses our own server. Its limits for one household are real, so this also shows whether a group keeps within them.
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright'), out = process.argv[2];
const root = path.join(__dirname, '../..'), TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', png: 'image/png' };
let bad = 0; const check = (ok, words) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); return ok; }, wait = ms => new Promise(r => setTimeout(r, ms));
// What each game's Start is called, and how to tell that it's playing
const GAMES = {
  'mind-the-gap': ['#online-start', () => !!window.BAD_ROAD.peek().game], 'winch-out': ['#main', () => window.WINCH_GAME.state() === 'playing'], 'last-light': ['#party-go', () => window.LIGHT_GAME_PARTY.state() === 'playing'],
  'powder-day': ['#next', () => !document.getElementById('builder').hidden], 'camp-kitchen': ['#again', () => window.KITCHEN_GAME.state() === 'playing'], 'trail-badges': ['#again', () => window.BADGES_GAME.state === 'playing'],
  'no-way-back': ['#again', () => window.HOT_GAME.state() === 'playing'], rockfall: ['#again', () => document.getElementById('panel').hidden]
};
(async function () {
  const web = http.createServer((q, r) => { let f = path.join(root, q.url.split('?')[0]); if (/[\\/]$/.test(f)) f += 'index.html'; fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] || 'text/plain' }); r.end(d); }); });
  await new Promise(done => web.listen(+process.env.PORT || 0, done)); const url = 'http://localhost:' + web.address().port + '/', PEER = 20000 + Math.floor(Math.random() * 20000); require('peer').PeerServer({ port: PEER, host: '127.0.0.1', path: '/' });
  const browser = await chromium.launch({ args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] });
  async function device(name, at, size) {
    const c = await browser.newContext(size ? { viewport: size, hasTouch: true, isMobile: true } : { viewport: { width: 1200, height: 800 } }), p = await c.newPage(); p.label = name;
    p.on('pageerror', e => check(false, name + ' error: ' + (e.stack || e.name + ' ' + e.message || JSON.stringify(e) || String(e)))); p.on('console', m => { if (/skipped/.test(m.text())) check(false, name + ': ' + m.text()); });
    if (process.env.PLAY) await p.addInitScript(at => { window.CONVOY_PLAY_SERVER = at; try { localStorage.setItem('high-scores-auto', 'false'); } catch (e) {} }, process.env.PLAY); else await p.addInitScript(port => { window.CONVOY_ONLINE_SERVICE = { host: '127.0.0.1', port, path: '/', secure: false, config: { iceServers: [] } }; try { localStorage.setItem('high-scores-auto', 'false'); } catch (e) {} }, PEER);
    if (process.env.SHELL_IN) await p.addInitScript(() => { window.CONVOY_PARTY_HERE = true; });
    await p.goto(at || url); return process.env.SHELL_IN ? inside(p) : p;
  }
  // In the shell the game is in a frame, so the steps below work on that. Asking for another address goes there the way a link would.
  function inside(p) {
    const has = () => p.mainFrame().childFrames().find(c => c.url().startsWith(url));
    const at = () => has() || p.mainFrame();
    return { label: p.label, page: p, shot: p, click: s => at().click(s), fill: (s, v) => at().fill(s, v), innerText: s => at().innerText(s), isVisible: s => at().isVisible(s),
      evaluate: (fn, a) => at().evaluate(fn, a), url: () => at().url(), screenshot: o => p.screenshot(o), reload: () => at().evaluate(() => location.reload()),
      goto: u => has() ? has().evaluate(u => location.assign(u), u) : p.goto(u) };
  }
  async function until(p, test, words, arg) { for (const end = Date.now() + 25000; Date.now() < end;) { if (await p.evaluate(test, arg).catch(() => false)) return check(true, words); await wait(60); } if (out) await p.screenshot({ path: out + '/failed-' + bad + '.png' }); return check(false, words + ': ' + p.url() + ' ' + (await p.evaluate(() => document.body.innerText.slice(0, 300)).catch(e => e.message)).replace(/\n+/g, ' / ')); }
  const snap = async (p, n) => { if (out) await p.screenshot({ path: out + '/' + n + '.png' }); };
  const at = (p, folder, words) => until(p, f => f ? location.pathname.indexOf('/games/' + f + '/') === 0 : !/games/.test(location.pathname), words, folder);
  const members = (p, n, words) => until(p, n => document.querySelectorAll('#crew li').length === n, words, n);

  const host = await device('host'); await snap(host, 'home'); await host.click('#together-open'); await host.click('#host'); await until(host, () => document.getElementById('the-code').textContent.length === 6, 'a group on the front page has a code'); const code = await host.innerText('#the-code');
  const one = await device('one', url, { width: 390, height: 844 }); await one.click('#together-open'); await one.fill('#code', code.toLowerCase()); await one.click('#join button'); await members(host, 2, 'a friend joins with the code'); await members(one, 2, 'and sees the group'); await snap(host, 'home-group'); await snap(one, 'home-guest');
  const two = await device('two', url + '#join-' + code); await members(host, 3, 'another joins with the link');
  await host.click('#games a[href*="switchback"]'); await wait(500); check(!/games/.test(host.url()) && /one person/.test(await host.innerText('#group-note')), 'a game for one doesn’t open, and says why');
  await one.click('#games a[href*="rockfall"]'); await wait(500); check(!/games/.test(one.url()), 'a guest can’t wander off by accident');

  const list = process.env.ONLY ? process.env.ONLY.split(',') : Object.keys(GAMES);
  for (const folder of list) {
    const [start, playing] = GAMES[folder];
    await host.click('#games a[href*="games/' + folder + '/"]');
    for (const p of [host, one, two]) await at(p, folder, folder + ': ' + p.label + ' arrives');
    await until(host, c => document.getElementById('the-code').textContent === c, folder + ': with the same code', code);
    for (const p of [one, two]) await until(p, () => { const b = document.getElementById('ready'); return b && b.offsetWidth > 0 && b.textContent === 'Ready'; }, folder + ': ' + p.label + ' is in, and has a Ready button');
    await until(host, s => document.querySelector(s).disabled && /^Waiting for .+ and .+\.$/.test(document.getElementById('crew-ready').textContent), folder + ': the host waits for both', start);
    await one.click('#ready'); await until(host, () => /^Waiting for (?!.* and )/.test(document.getElementById('crew-ready').textContent), folder + ': then for one'); await snap(host, folder + '-lobby'); await snap(one, folder + '-guest');
    await two.click('#ready'); await until(host, s => !document.querySelector(s).disabled && /Everyone/.test(document.getElementById('crew-ready').textContent), folder + ': then for nobody', start);
    await wait(1000); await host.click(start); // Games ignore a press in the first second or so after a page or panel opens, in case it's a slip
    if (folder !== 'no-way-back') {
      await until(one, () => /Starting in [123]/.test(document.getElementById('crew-ready').textContent), folder + ': guests see the countdown'); await snap(one, folder + '-count');
      if (folder === list[0]) { await two.click('#ready'); await until(host, () => /^Waiting/.test(document.getElementById('crew-ready').textContent), folder + ': someone not ready stops it'); await wait(3500); check(!await host.evaluate(playing), folder + ': and it stays stopped'); await two.click('#ready'); await until(host, s => !document.querySelector(s).disabled, folder + ': ready again', start); await host.click(start); }
    }
    for (const p of [host, one, two]) await until(p, playing, folder + ': ' + p.label + ' plays');
    // Three ways home: the menu link, the browser's Back button, and leaving in the middle of a game
    const way = list.indexOf(folder) % 2;
    if (way) await host.goto(url); else await host.evaluate(() => { const a = [...document.querySelectorAll('a[href]')].find(a => /^All games/.test(a.textContent.trim())); a.click(); });
    for (const p of [host, one, two]) await at(p, '', folder + ': ' + p.label + ' is back on the front page');
    await members(host, 3, folder + ': with everyone still there'); await until(host, c => document.getElementById('the-code').textContent === c, folder + ': and the same code', code);
  }

  // Trail Crew has no start to be ready for: friends drop into a world that's already going
  if (!process.env.ONLY) {
    await host.click('#games a[href*="games/trail-crew/"]'); for (const p of [host, one, two]) await at(p, 'trail-crew', 'trail-crew: ' + p.label + ' arrives');
    for (const p of [host, one, two]) await until(p, () => window.CREW_GAME.world() && window.CREW_GAME.world().trucks.length === 3, 'trail-crew: ' + p.label + ' sees three trucks'); await snap(host, 'trail-crew');
    await host.goto(url); for (const p of [one, two]) await at(p, '', 'trail-crew: ' + p.label + ' is back too'); await members(host, 3, 'trail-crew: everyone is back');
  }
  // A friend with an old link to another game still finds the group
  const three = await device('three', url + 'games/rockfall/#join-' + code); await at(three, '', 'a link to the wrong game leads to the group'); await members(host, 4, 'and they’re in');
  await host.click('#games a[href*="winch-out"]'); await wait(500); check(!/games/.test(host.url()) && /up to 3/.test(await host.innerText('#group-note')), 'a game that’s too small for the group says so');
  await host.click('#group-leave'); for (const p of [one, two, three]) await until(p, () => /host ended/.test(document.getElementById('group-note').textContent), p.label + ' hears that the group is over');
  await host.reload(); await wait(500); check(await host.isVisible('#together-open') && !await host.isVisible('#group'), 'and it doesn’t come back');
  console.log(bad ? bad + ' problems' : 'all ok'); await browser.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
