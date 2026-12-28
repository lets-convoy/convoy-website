// Laura Radio with a host and two friends: node games/no-way-back/tests/radio.js [folder for pictures]
// Needs what online.js needs. Spotify itself isn't reached: this checks what's passed on, the game's music, and that everything fits.
const { device, start, check, until, wait, ready, go, finish } = require('./online-lib'), out = process.argv[2];
const JAM = 'https://spotify.link/AbC123xyz';
(async function () {
  const { url } = await start(), host = await device('host');
  const snap = async (p, n) => { if (out) await p.screenshot({ path: out + '/radio-' + n + '.png' }); };
  const tuned = p => p.evaluate(() => [HOT_RADIO.url, HOT_RADIO.tuned]).then(String);

  check(await host.evaluate(() => ['https://spotify.link/AbC123', 'Join my Jam https://spotify.link/AbC123', 'https://open.spotify.com/socialsession/abc?si=1'].every(t => HOT_RADIO.read(t))), 'Jam links are accepted');
  check(await host.evaluate(() => ['', 'spotify.link/AbC', 'http://spotify.link/AbC', 'https://spotify.link.evil.com/a', 'https://evil.com/?https://spotify.link', 'javascript:alert(1)', 'https://open.spotify.com/track/1', 'https://a@spotify.link/x', 'https://spotify.link/' + 'x'.repeat(300)].every(t => !HOT_RADIO.read(t))), 'anything else is not');
  check(await host.isHidden('#radio'), 'no radio button on the start screen');

  await host.click('#together'); await host.click('#host'); await until(host, () => document.getElementById('the-code').textContent.length === 6, 'the host gets a code', 25000);
  const code = await host.innerText('#the-code'), one = await device('friend', url + '#join-' + code), two = await device('phone', url + '#join-' + code, { phone: true }), three = [host, one, two];
  for (const p of three) await until(p, () => document.querySelectorAll('#crew li').length === 3, p.label + ' sees three drivers', 25000);
  for (const p of three) await snap(p, 'lobby-' + p.label);

  await one.click('#radio'); check(/isn’t on air/.test(await one.innerText('.radio')), 'a friend is told it’s off'); await one.click('.radio-close');
  await host.click('#radio'); await snap(host, 'host');
  await host.fill('.radio input', 'https://example.com/x'); await host.click('.radio-form button'); check(/isn’t a Jam link/.test(await host.innerText('.radio')) && await tuned(host) === ',false', 'a wrong link is turned down');
  await host.fill('.radio input', JAM); await host.press('.radio input', 'Enter'); check(await tuned(host) === JAM + ',true', 'the host goes on air'); await snap(host, 'host-on'); await host.click('.radio-close');
  for (const p of [one, two]) await until(p, j => HOT_RADIO.url === j && document.getElementById('radio').textContent === 'Laura Radio is on', p.label + ' hears about it', 8000, JAM);
  await snap(two, 'lobby-phone-on');
  await two.tap('#radio'); await snap(two, 'phone'); check(await two.getAttribute('.radio-tune', 'href') === JAM, 'the button goes to the host’s Jam');
  // Spotify opens beside the game. Don't let the test go there
  await two.context().route('https://spotify.link/**', r => r.fulfill({ body: 'spotify' }));
  const [tab] = await Promise.all([two.context().waitForEvent('page'), two.tap('.radio-tune')]); await tab.close();
  check(await tuned(two) === JAM + ',true' && await tuned(one) === JAM + ',false', 'only the one who tuned in is tuned'); await snap(two, 'phone-tuned'); await two.tap('.radio-close');
  check(await two.evaluate(() => CONVOY_MUSIC.now.wanted === 0), 'no game music on the radio');

  for (const p of [one, two]) await ready(p); await go(host); for (const p of three) await until(p, () => HOT_GAME.state() === 'playing', p.label + ' starts', 25000);
  await wait(1500);
  check(await two.evaluate(() => CONVOY_MUSIC.now.wanted === 0) && await one.evaluate(() => CONVOY_MUSIC.now.wanted > 0), 'racing: music only for whoever isn’t tuned in');
  check(await one.isHidden('#radio'), 'the button is out of the way while driving');
  await one.keyboard.press('p'); await until(one, () => document.getElementById('radio').offsetWidth > 0, 'it’s on the pause screen'); await snap(one, 'paused'); await one.click('#radio'); await one.keyboard.press('Escape'); check(await one.isHidden('.radio'), 'Escape closes the window');
  // A reload keeps you tuned
  await two.reload(); await until(two, () => HOT_GAME.state() === 'playing', 'the phone gets back in', 25000); await until(two, j => HOT_RADIO.url === j && HOT_RADIO.tuned, 'and is still tuned in', 8000, JAM);
  // The host takes it off the air
  await host.keyboard.press('p'); await host.click('#radio'); await host.click('.radio-off'); await host.click('.radio-close');
  for (const p of [one, two]) await until(p, () => !HOT_RADIO.url && !HOT_RADIO.tuned, p.label + ' hears it stop', 8000);
  await until(two, () => CONVOY_MUSIC.now.wanted > 0 || HOT_GAME.state() !== 'playing', 'the game’s music comes back', 8000);

  // Every size, in the lobby's shape and in the window
  const long = 'https://open.spotify.com/socialsession/' + 'a'.repeat(150);
  for (const [w, h] of [[320, 568], [568, 320], [390, 844], [844, 390]]) {
    const p = await device(w + 'x' + h, url, { phone: true, size: { width: w, height: h } });
    await p.tap('#together'); await p.tap('#host'); await until(p, () => document.getElementById('the-code').textContent.length === 6, p.label + ' hosts', 25000);
    check(await p.evaluate(() => { const panel = document.getElementById('panel'); return panel.scrollWidth <= panel.clientWidth; }), p.label + ' lobby isn’t wider than the screen'); await snap(p, 'size-' + p.label);
    await p.locator('#radio').tap(); await p.fill('.radio input', long); await p.locator('.radio-form button').tap();
    check(await p.evaluate(() => { const d = document.querySelector('.radio'); return d.scrollWidth <= d.clientWidth && d.getBoundingClientRect().bottom <= innerHeight; }), p.label + ' window fits'); await snap(p, 'size-' + p.label + '-window');
    await p.locator('.radio-close').tap(); await p.locator('#leave').tap(); check(await tuned(p) === ',false', p.label + ' leaving turns it off'); await p.context().close();
  }
  await finish();
})();
