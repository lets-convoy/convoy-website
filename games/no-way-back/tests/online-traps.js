// Towers in an online race, or rock slides with CIRCUIT=loose-ground (deep-trouble for avalanches): node games/no-way-back/tests/online-traps.js. Needs the same as online.js
// The host decides when each goes, so every screen has to show the same ones gone, and nobody's own guess may stand
const { device, start, check, until, wait, hurry, ready, go, finish } = require('./online-lib');
(async function () {
  const kind = process.env.CIRCUIT === 'deep-trouble' ? 'avalanches' : process.env.CIRCUIT ? 'slides' : 'towers', { url } = await start(), host = await device('host'), guest = await device('guest');
  await host.evaluate(id => localStorage.setItem('hot-seat-circuit', JSON.stringify(id)), process.env.CIRCUIT || 'old-diggings'); await host.reload(); await wait(500);
  await host.click('#together'); await host.click('#host'); await until(host, () => document.getElementById('the-code').textContent.length === 6, 'the host gets a code', 25000);
  await guest.click('#together'); await guest.fill('#code', await host.innerText('#the-code')); await guest.click('#join button'); const both = [host, guest];
  await until(guest, () => document.querySelectorAll('#crew li').length === 2, 'the guest is in', 25000); await ready(guest); await go(host);
  for (const p of both) await until(p, () => HOT_GAME.state() === 'playing' && HOT_GAME.sim().traps.length > 1, p.label + ' starts on a stage with ' + kind);
  await host.evaluate(() => HOT_GAME.drive({ pace: 0.96, bend: 0.75, alone: true })); await guest.evaluate(() => HOT_GAME.drive({ pace: 0.9, bend: 0.72, alone: true })); await hurry(both, 3);
  for (const p of both) await until(p, () => HOT_GAME.sim().traps[1].open && HOT_GAME.sim().time > HOT_GAME.sim().traps[1].open + 2, p.label + ' sees two ' + kind + ' come down', 90000);
  const when = await Promise.all(both.map(p => p.evaluate(() => HOT_GAME.sim().traps.slice(0, 2).map(f => f.open)))); check(when[0].every((t, i) => Math.abs(t - when[1][i]) < 0.02), 'at the same moments on both screens', when);
  check(!(await Promise.all(both.map(p => p.evaluate(() => HOT_GAME.state())))).some(s => s !== 'playing'), 'and the race goes on');
  await finish();
})();
