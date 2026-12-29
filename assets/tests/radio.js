// Laura Radio in every game's volume window, on the front page for a group (run with `front`), and with a host and a friend in every online game. Needs Playwright and
// `npm install peer`. Run: node assets/tests/radio.js [game folder, to check only that one] [folder for screenshots]
// A Soundspan station is played from a stand-in server here, which answers the way Soundspan's share links do.
// Spotify itself isn't reached: this checks what's passed on, the game's music, and that everything fits.
const http = require('http'), fs = require('fs'), path = require('path'), chromium = require('playwright').chromium;
const root = path.join(__dirname, '../..'), TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2' }, PEER = +process.env.PEER || 9135;
// Three half-minute songs, on another address from the game, so the browser treats it as somebody else's server
const TOKEN = 'ab'.repeat(32), SONGS = ['First <b>gear</b>', 'Second wind', 'Third pass'];
const WAV = (() => { const n = 8000 * 30, b = Buffer.alloc(44 + n, 128); b.write('RIFF'); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); [16, 0x10001, 8000, 8000, 0x80001].forEach((v, i) => b.writeUInt32LE(v, 16 + i * 4)); b.write('data', 36); b.writeUInt32LE(n, 40); return b; })();
function soundspan(q, r) {
  const at = '/api/share-links/access/' + TOKEN, head = { 'access-control-allow-origin': q.headers.origin || '*' };
  if (q.url === at) { r.writeHead(200, { ...head, 'content-type': 'application/json' }); return r.end(JSON.stringify({ resourceType: 'playlist', resource: { items: SONGS.map((title, i) => ({ track: { id: 'song' + i, title: title, duration: 30, album: { artist: { name: 'The Testers' } } } })) } })); }
  if (q.url.indexOf(at + '/stream/song') !== 0) { r.writeHead(404, head); return r.end(); }
  const m = /bytes=(\d*)-(\d*)/.exec(q.headers.range || ''), from = m ? +m[1] : 0, to = m && m[2] ? +m[2] : WAV.length - 1;
  r.writeHead(m ? 206 : 200, { 'content-type': 'audio/wav', 'accept-ranges': 'bytes', 'content-length': to - from + 1, ...(m ? { 'content-range': 'bytes ' + from + '-' + to + '/' + WAV.length } : {}) }); r.end(WAV.subarray(from, to + 1));
}
const only = process.argv[2], out = process.argv[3], JAM = 'https://spotify.link/AbC123xyz';
// How each online game gets to "Host a game"
const ONLINE = { 'last-light': ['#online'], 'mind-the-gap': ['#go-online'], 'powder-day': ['#online'], 'powder-day-host': '#next', 'winch-out': ['#together'], 'trail-crew': ['#go', 'P', '#together'], 'trail-crew/long': ['#go', 'P', '#together'], 'camp-kitchen': ['#together'], 'trail-badges': ['#together'], 'no-way-back': ['#together'], 'rockfall': ['#together'] };
let bad = 0;
function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); return ok; }
const soon = (p, f, arg) => p.waitForFunction(f, arg, { timeout: 20000 }).then(() => true, () => false);

(async function () {
  const web = http.createServer((q, r) => { const f = path.join(root, q.url.split(/[?#]/)[0].replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] || 'application/octet-stream' }); r.end(d); }); });
  await new Promise(done => web.listen(0, done));
  const music = http.createServer(soundspan); await new Promise(done => music.listen(0, done));
  const SHARE = 'http://localhost:' + music.address().port + '/share/' + TOKEN, now = p => p.evaluate(() => CONVOY_RADIO.now);
  require('peer').PeerServer({ port: PEER, host: '127.0.0.1', path: '/' });
  const browser = await chromium.launch({ args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] }), url = 'http://localhost:' + web.address().port + '/games/';
  async function device(at, phone, errors) {
    const c = await browser.newContext(phone ? { viewport: phone, hasTouch: true, isMobile: true } : { viewport: { width: 1000, height: 650 } }), p = await c.newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(port => { const s = { host: '127.0.0.1', port: port, path: '/', secure: false, config: { iceServers: [] } }; ['CONVOY_ONLINE_SERVICE', 'BAD_ROAD_SERVICE', 'POWDER_SERVICE', 'LIGHT_SERVICE', 'WINCH_SERVICE', 'CREW_SERVICE'].forEach(k => window[k] = s); try { localStorage.setItem('high-scores-auto', 'false'); } catch (e) {} }, PEER);
    await p.goto(at); await p.waitForTimeout(700);
    await p.waitForFunction(() => performance.now() > 1000); // Rockfall ignores Play online for its first 900 ms
    return p;
  }
  const radio = p => p.evaluate(() => [CONVOY_RADIO.url, CONVOY_RADIO.tuned]).then(String);
  // Whatever screen the game is on, the volume window opens over it
  const volume = p => p.evaluate(() => { CONVOY_MUSIC.open(); document.querySelector('.volume-radio').click(); });
  const shut = p => p.evaluate(() => { CONVOY_RADIO.close(); const v = document.querySelector('dialog.volume'); if (v) v.close(); });
  const fits = p => p.evaluate(() => { const d = document.querySelector('dialog.radio'), r = d.getBoundingClientRect(); return d.scrollWidth <= d.clientWidth && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; });

  // A group on the front page: the radio is put on once, and follows them into a game
  if (!only || only === 'front') {
    const errors = [], front = url.replace(/games\/$/, '');
    for (const size of [{ width: 320, height: 568 }, { width: 568, height: 320 }]) {
      const host = await device(front, size, errors); await host.tap('#together-open'); await host.tap('#host');
      check(await soon(host, () => !document.getElementById('group-radio').hidden), 'front page ' + size.width + '×' + size.height + ': a host has a Laura Radio button');
      if (out) await host.screenshot({ path: out + '/front-' + size.width + '.png' });
      await host.tap('#group-radio'); check(await fits(host), 'front page ' + size.width + '×' + size.height + ': and its window fits'); await host.context().close();
    }
    const host = await device(front, null, errors); await host.click('#together-open'); await host.click('#host');
    await soon(host, () => !document.getElementById('group-radio').hidden);
    const code = await host.evaluate(() => [...document.querySelectorAll('#group *')].find(e => !e.children.length && /^[A-Z]{6}$/.test(e.textContent.trim())).textContent.trim());
    const friend = await device(front + '#join-' + code, { width: 390, height: 844 }, errors);
    await host.click('#group-radio'); await host.fill('.radio input', SHARE); await host.press('.radio input', 'Enter'); await host.click('.radio-close');
    check(await soon(friend, () => document.getElementById('group-radio').textContent === 'Laura Radio is on'), 'front page: the friend is told it’s on');
    await friend.tap('#group-radio'); await friend.tap('.radio-join'); await friend.tap('.radio-close');
    check(await soon(friend, () => CONVOY_RADIO.now.playing), 'front page: and tunes in');
    await host.click('#games a[href="games/camp-kitchen/index.html"]');
    await friend.waitForURL(/camp-kitchen/); await host.waitForTimeout(2500);
    // A new page may want a tap before it plays
    await host.mouse.click(5, 300); await friend.touchscreen.tap(5, 300);
    check(await soon(host, () => CONVOY_RADIO.now.playing) && await soon(friend, () => CONVOY_RADIO.now.playing), 'front page: it’s still on for both in the next game');
    await host.waitForTimeout(3000);
    const [a, b] = await Promise.all([now(host), now(friend)]);
    check(a.i === b.i && Math.abs(a.time - b.time) < 1.5 && a.time > 3, 'front page: from where it was, together (host ' + a.time.toFixed(1) + ', friend ' + b.time.toFixed(1) + ')');
    check(!errors.length, 'front page: no page errors' + (errors.length ? ': ' + errors[0] : ''));
    await host.context().close(); await friend.context().close();
  }

  const games = ['convoy', 'hold-the-pass', 'mind-the-gap', 'switchback', 'last-light', 'trail-boss', 'winch-out', 'supply-line', 'trail-crew', 'trail-crew/long', 'powder-day', 'camp-kitchen', 'trail-badges', 'no-way-back', 'rockfall'].filter(g => !only || g === only);
  if (games.length) {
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
      await p.click('.radio-off'); check(await radio(p) === ',false', tag + ': and can be stopped');
      await p.fill('.radio input', SHARE); await p.press('.radio input', 'Enter');
      check(await soon(p, () => CONVOY_RADIO.now.playing && CONVOY_MUSIC.now.wanted === 0), tag + ': a Soundspan station plays instead of the game’s music');
      // The sound button, wherever the game keeps it, has to say which is playing
      const icon = () => p.evaluate(() => { const b = document.querySelector('#mute, #game-mute'); return !!b && getComputedStyle(b, '::after').content === '""' && getComputedStyle(b.querySelector('svg')).display === 'none'; });
      check(await soon(p, () => document.documentElement.classList.contains('radio-tuned')) && await icon(), tag + ': the sound button shows a radio');
      check(await fits(p) && await p.evaluate(() => document.querySelectorAll('.radio-songs button').length === 3 && !document.querySelector('.radio-songs b')), tag + ': its songs are listed, as plain text, and it fits');
      if (out && size.width === 320) await p.screenshot({ path: out + '/' + name + '-station.png' });
      await p.click('.radio-off'); check(await soon(p, () => !CONVOY_RADIO.now.playing && !CONVOY_RADIO.tuned), tag + ': and stops');
      check(await soon(p, () => !document.documentElement.classList.contains('radio-tuned')) && !await icon(), tag + ': and the speaker is back'); await p.context().close();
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
        // A station: the friend plays the same song at the same place, and follows what the host does
        await volume(host); await host.fill('.radio input', SHARE); await host.press('.radio input', 'Enter');
        check(await soon(friend, s => CONVOY_RADIO.url === s, SHARE) && !(await now(friend)).playing, g + ': the friend hears of the station, and nothing plays until they tune in');
        await volume(friend); await friend.tap('.radio-join');
        check(await soon(friend, () => CONVOY_RADIO.now.playing && CONVOY_MUSIC.now.wanted === 0), g + ': tuned in');
        const together = async () => { await host.waitForTimeout(3000); const [a, b] = await Promise.all([now(host), now(friend)]); return [a.i === b.i && a.playing === b.playing && Math.abs(a.time - b.time) < 1.5, 'host ' + a.i + ' at ' + a.time.toFixed(1) + ', friend ' + b.i + ' at ' + b.time.toFixed(1)]; };
        let t = await together(); check(t[0], g + ': same song, same place (' + t[1] + ')');
        await host.click('.radio-songs li:nth-child(3) button'); t = await together(); check(t[0] && (await now(friend)).i === 2, g + ': the host picks another song (' + t[1] + ')');
        await host.click('.radio-play'); t = await together(); check(t[0] && !(await now(friend)).playing, g + ': and pauses it');
        await host.click('.radio-play'); t = await together(); check(t[0], g + ': and carries on');
        // The host's page going to the back sends a beat with no radio in it
        await host.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await friend.waitForTimeout(500);
        check(await friend.evaluate(() => CONVOY_RADIO.tuned), g + ': the friend stays tuned when the host looks away');
        await host.click('.radio-off'); await shut(host);
        check(await soon(friend, () => !CONVOY_RADIO.tuned && !CONVOY_RADIO.now.playing), g + ': and hears it stop');
        await shut(friend);
        await friend.context().close();
        // Somebody who reaches the host without being let into the game hears nothing of the radio
        const prefix = (g === 'no-way-back' || g === 'mind-the-gap') && 'letsconvoy-group-';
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
  console.log(bad ? bad + ' problems' : 'all ok'); music.close(); await browser.close(); process.exit(bad ? 1 : 0);
})();
