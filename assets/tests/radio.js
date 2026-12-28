// Laura Radio in every game's volume window, and with a host and a friend in every online game. Needs Playwright and
// `npm install peer`. Run: node assets/tests/radio.js [game folder, to check only that one] [folder for screenshots]
// Spotify itself isn't reached: this checks what's passed on, the game's music, and that everything fits.
const http = require('http'), fs = require('fs'), path = require('path'), chromium = require('playwright').chromium;
const root = path.join(__dirname, '../..'), TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2' }, PEER = +process.env.PEER || 9135;
const only = process.argv[2], out = process.argv[3], JAM = 'https://spotify.link/AbC123xyz';
// How each online game gets to "Host a game"
const ONLINE = { 'last-light': ['#online'], 'mind-the-gap': ['#go-online'], 'powder-day': ['#online'], 'powder-day-host': '#next', 'winch-out': ['#together'], 'trail-crew': ['#go', 'P', '#together'], 'trail-crew/long': ['#go', 'P', '#together'], 'camp-kitchen': ['#together'], 'trail-badges': ['#together'], 'no-way-back': ['#together'], 'rockfall': ['#together'] };
let bad = 0;
function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); return ok; }
const soon = (p, f, arg) => p.waitForFunction(f, arg, { timeout: 20000 }).then(() => true, () => false);

(async function () {
  const web = http.createServer((q, r) => { const f = path.join(root, q.url.split(/[?#]/)[0].replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] || 'application/octet-stream' }); r.end(d); }); });
  await new Promise(done => web.listen(0, done));
  require('peer').PeerServer({ port: PEER, host: '127.0.0.1', path: '/' });
  const browser = await chromium.launch({ args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] }), url = 'http://localhost:' + web.address().port + '/games/';
  async function device(at, phone, errors) {
    const c = await browser.newContext(phone ? { viewport: phone, hasTouch: true, isMobile: true } : { viewport: { width: 1000, height: 650 } }), p = await c.newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(port => { const s = { host: '127.0.0.1', port: port, path: '/', secure: false, config: { iceServers: [] } }; ['CONVOY_ONLINE_SERVICE', 'BAD_ROAD_SERVICE', 'POWDER_SERVICE', 'LIGHT_SERVICE', 'WINCH_SERVICE', 'CREW_SERVICE'].forEach(k => window[k] = s); try { localStorage.setItem('high-scores-auto', 'false'); } catch (e) {} }, PEER);
    await p.goto(at); await p.waitForTimeout(700);
    return p;
  }
  const radio = p => p.evaluate(() => [CONVOY_RADIO.url, CONVOY_RADIO.tuned]).then(String);
  // Whatever screen the game is on, the volume window opens over it
  const volume = p => p.evaluate(() => { CONVOY_MUSIC.open(); document.querySelector('.volume-radio').click(); });
  const shut = p => p.evaluate(() => { CONVOY_RADIO.close(); const v = document.querySelector('dialog.volume'); if (v) v.close(); });
  const fits = p => p.evaluate(() => { const d = document.querySelector('dialog.radio'), r = d.getBoundingClientRect(); return d.scrollWidth <= d.clientWidth && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; });

  const games = ['convoy', 'hold-the-pass', 'mind-the-gap', 'switchback', 'last-light', 'trail-boss', 'winch-out', 'supply-line', 'trail-crew', 'trail-crew/long', 'powder-day', 'camp-kitchen', 'trail-badges', 'no-way-back', 'rockfall'].filter(g => !only || g === only);
  {
    const p = await device(url + games[0] + '/', null, []);
    check(await p.evaluate(() => ['https://spotify.link/AbC123', 'Join my Jam https://spotify.link/AbC123', 'https://open.spotify.com/socialsession/abc?si=1'].every(t => CONVOY_RADIO.read(t))), 'Jam links are accepted');
    check(await p.evaluate(() => ['', 'spotify.link/AbC', 'http://spotify.link/AbC', 'https://spotify.link.evil.com/a', 'https://evil.com/?https://spotify.link', 'javascript:alert(1)', 'https://open.spotify.com/track/1', 'https://a@spotify.link/x', 'https://spotify.link/' + 'x'.repeat(300)].every(t => !CONVOY_RADIO.read(t))), 'anything else is not');
    await p.context().close();
  }
  for (const g of games) {
    const errors = [], name = g.replace('/', '-');
    for (const size of [{ width: 320, height: 568 }, { width: 568, height: 320 }]) {
      const p = await device(url + g + '/', size, errors), tag = g + ' ' + size.width + '×' + size.height;
      await volume(p); check(await fits(p), tag + ': the window fits'); await p.fill('.radio input', 'https://open.spotify.com/socialsession/' + 'a'.repeat(150)); await p.press('.radio input', 'Enter');
      check(await p.evaluate(() => CONVOY_RADIO.tuned && CONVOY_MUSIC.now.wanted === 0) && await fits(p), tag + ': on the radio, the game’s music is off');
      if (out && size.width === 320) await p.screenshot({ path: out + '/' + name + '-window.png' });
      await p.click('.radio-off'); check(await radio(p) === ',false', tag + ': and can be stopped'); await p.context().close();
    }
    if (ONLINE[g]) {
      const host = await device(url + g + '/', null, errors);
      for (const step of ONLINE[g]) { if (step === 'P') await host.keyboard.press('KeyP'); else await host.click(step); await host.waitForTimeout(700); }
      await host.click(ONLINE[g + '-host'] || '#host');
      const has = await soon(host, () => [...document.querySelectorAll('*')].some(e => !e.children.length && /^[A-Z]{6}$/.test(e.textContent.trim()) && e.getClientRects().length));
      if (check(has, g + ': the host gets a code')) {
        const code = await host.evaluate(() => [...document.querySelectorAll('*')].find(e => !e.children.length && /^[A-Z]{6}$/.test(e.textContent.trim()) && e.getClientRects().length).textContent.trim());
        const friend = await device(url + g + '/#join-' + code, { width: 390, height: 844 }, errors);
        // Powder Day asks a friend before connecting
        if (g === 'powder-day') await friend.tap('#next');
        await volume(host); await host.fill('.radio input', JAM); await host.press('.radio input', 'Enter'); await shut(host);
        check(await soon(friend, j => CONVOY_RADIO.url === j, JAM), g + ': the friend gets the host’s link');
        // Trail Crew drops a friend straight into the work, so the notice waits for the pause screen
        if (g.indexOf('trail-crew') === 0) { await friend.waitForTimeout(1500); await friend.keyboard.press('KeyP'); }
        check(await soon(friend, () => { const b = document.querySelector('.radio-chip'); return !!b && !b.hidden && b.textContent === 'Laura Radio is on'; }), g + ': and is told it’s on');
        if (out) { await friend.screenshot({ path: out + '/' + name + '-friend.png' }); await host.screenshot({ path: out + '/' + name + '-host.png' }); }
        await friend.tap('.radio-chip'); check(await friend.getAttribute('.radio-tune', 'href') === JAM && await friend.isHidden('.radio-form'), g + ': with a button to the Jam, and nothing to type');
        await friend.context().route('https://spotify.link/**', r => r.fulfill({ body: 'spotify' }));
        const [tab] = await Promise.all([friend.context().waitForEvent('page'), friend.tap('.radio-tune')]); await tab.close(); await shut(friend);
        check(await friend.evaluate(() => CONVOY_RADIO.tuned && CONVOY_MUSIC.now.wanted === 0), g + ': tuned in, with the game’s music off');
        await volume(host); await host.click('.radio-off'); await shut(host);
        check(await soon(friend, () => !CONVOY_RADIO.url && !CONVOY_RADIO.tuned), g + ': the friend hears it stop');
        await friend.context().close();
        // Somebody who reaches the host without being let into the game hears nothing of the radio
        const prefix = { 'no-way-back': 'letsconvoy-no-way-back-', 'mind-the-gap': 'letsconvoy-bad-road-' }[g];
        if (prefix) {
          await volume(host); await host.fill('.radio input', JAM); await host.press('.radio input', 'Enter'); await shut(host);
          const stranger = await device(url + g + '/', null, errors);
          const heard = await stranger.evaluate(async id => {
            if (!window.Peer) await new Promise(done => { const s = document.createElement('script'); s.src = '../../assets/peerjs.min.js'; s.onload = done; document.head.appendChild(s); });
            const peer = new Peer(window.CONVOY_ONLINE_SERVICE), got = [];
            await new Promise(done => peer.on('open', done));
            const line = peer.connect(id, { reliable: true, serialization: 'json' }); line.on('data', m => got.push(m));
            await new Promise(done => setTimeout(done, 5000));
            return { open: line.open, beats: got.filter(m => m.t === 'beat').length, link: JSON.stringify(got).indexOf('spotify') >= 0 };
          }, prefix + code);
          check(heard.open && heard.beats > 0 && !heard.link, g + ': a stranger on the line never gets the link ' + JSON.stringify(heard));
          await stranger.context().close();
        }
      }
      await host.context().close();
    }
    check(!errors.length, g + ': no page errors' + (errors.length ? ': ' + errors[0] : ''));
  }
  console.log(bad ? bad + ' problems' : 'all ok'); await browser.close(); process.exit(bad ? 1 : 0);
})();
