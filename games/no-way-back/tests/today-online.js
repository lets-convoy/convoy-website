// Friends on a day's circuit over real connections: node games/no-way-back/tests/today-online.js [folder for pictures] (needs what online.js needs, takes about a minute)
const { device, start, check, until, wait, hurry, ready, go, finish } = require('./online-lib'), fs = require('fs'), path = require('path'), out = process.argv[2];
const FIRST = fs.readFileSync(path.join(__dirname, '../daily.js'), 'utf8').match(/FIRST = '([\d-]+)'/)[1], plus = n => new Date(Date.parse(FIRST) + n * 864e5).toISOString().slice(0, 10), DAY = plus(4), NOW = Date.parse(DAY + 'T17:00:00Z');
const same = p => p.evaluate(() => JSON.stringify([HOT_GAME.day() && HOT_GAME.day().date, HOT_GAME.circuit().id, HOT_GAME.leg(), HOT_GAME.sim().stage.id, HOT_GAME.sim().stage.road.length])), kept = p => p.evaluate(d => (JSON.parse(localStorage.getItem('hot-seat-days') || '{}') || {})[d] || null, DAY);
const fast = p => p.evaluate(() => HOT_GAME.drive({ pace: 1, bend: 0.8, alone: true }));
(async function () {
  const { url } = await start(), days = { [DAY]: { n: 1, done: true } }, host = await device('host', url + '?day=' + DAY, { now: NOW, days }), snap = async (p, n) => { if (out) await p.screenshot({ path: out + '/friends-' + n + '.png' }); };
  await host.click('#together'); await host.click('#host'); await until(host, () => document.getElementById('the-code').textContent.length === 6, 'the host gets a code', 25000); const code = await host.innerText('#the-code');
  const link = await host.evaluate(() => HOT_GAME.room.link()), one = await device('one', link, { now: NOW }), two = await device('two', link, { now: NOW, phone: true, size: { width: 320, height: 568 } });
  const words = await host.innerText('#stages b'); for (const p of [one, two]) await until(p, w => (document.querySelector('#stages b') || {}).textContent === w && document.getElementById('stages').offsetHeight > 0, p.label + ' sees the day in the lobby', 25000, words);
  check(!await host.locator('#stages button:visible').count(), 'the day stays put in the lobby'); await wait(300); await snap(host, 'lobby'); await snap(two, 'lobby-phone'); await snap(one, 'lobby-guest');
  // Nonsense about the circuit
  for (const p of [one, two]) p.expected = true;
  await host.evaluate(() => { const r = HOT_GAME.room; ['x', { n: 99 }, { day: '2050-01-01' }, { day: '<img src=x>' }, { day: {} }, null].forEach(about => r.send({ t: 'room', you: 1, crew: [], of: 5, ready: [], about })); }); await wait(1500);
  check(await one.innerText('#stages b') === words, 'nonsense about the circuit changes nothing'); for (const p of [one, two]) p.expected = false;
  // The host's page reloads: the same day is still picked
  await host.reload(); await until(host, w => (document.querySelector('#stages b') || {}).textContent === w && document.querySelectorAll('#crew li').length === 3, 'after the host reloads, everyone’s back on the same day', 30000, words);
  for (const p of [one, two]) await ready(p); await go(host); for (const p of [host, one, two]) await until(p, () => HOT_GAME.state() === 'playing', p.label + ' starts', 25000);
  const all = await Promise.all([host, one, two].map(same)); check(new Set(all).size === 1 && all[0].includes(DAY), 'everyone is on the same road ' + all[0]);
  // Someone who has never opened the day joins late, and a guest reloads
  const late = await device('late', link, { now: NOW }); await until(late, () => HOT_GAME.state() === 'playing' && HOT_GAME.my() === 3, 'a friend joins late', 25000);
  const mine = await one.evaluate(() => HOT_GAME.my()); await one.reload(); await until(one, n => HOT_GAME.state() === 'playing' && HOT_GAME.my() === n, 'a guest reloads and is back in their own truck', 25000, mine); // 1 or 2: after the host's reload, guests come back in either order
  const four = [host, one, two, late], roads = await Promise.all(four.map(same)); check(new Set(roads).size === 1, 'all four on the same road', roads);
  for (const p of four) await fast(p); await hurry(four, true); for (const p of four) await until(p, () => !!HOT_GAME.sim().link, p.label + ' finishes the stage', 180000); await hurry(four, false);
  const kepts = await Promise.all([host, one, two, late].map(kept)); check(kepts[0].n === 1 && !kepts.slice(1).some(k => k && k.n), 'no tries used', kepts); check(!await host.isVisible('#scores-open'), 'and nothing for the table');
  await wait(800); await host.click('#skip'); for (const p of four) await until(p, () => HOT_GAME.state() === 'playing' && HOT_GAME.leg() === 1 && !HOT_GAME.sim().link, p.label + ' goes on to the second stage', 25000); check(new Set(await Promise.all(four.map(same))).size === 1, 'the same one again');
  await host.close(); await until(one, () => HOT_GAME.state() !== 'playing', 'when the host goes, the race ends', 40000);
  await finish();
})();
