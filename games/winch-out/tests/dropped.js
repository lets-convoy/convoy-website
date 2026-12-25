// Lost messages, dead lines, reloads and late arrivals: node tests/dropped.js
// Takes the same settings as online.js.
const { device, start, check, until, wait, finish } = require('./online-lib');

(async function () {
  const { url } = await start();
  const playing = () => window.WINCH_GAME.state() === 'playing', seats = n => window.WINCH_GAME.team().seats.length === n;
  const mine = p => p.evaluate(() => { const t = window.WINCH_GAME.team(); return t.seats[t.me].truck + ' ' + t.seats[t.me].n; });
  const host = await device('host');
  await host.click('#together'); await host.click('#host');
  await until(host, () => document.getElementById('the-code').textContent.length === 6, 'the host gets a code', 25000);
  const code = await host.innerText('#the-code'), link = url + '#join-' + code;
  await host.reload();
  await until(host, c => document.getElementById('the-code').textContent === c, 'a host who reloads in the lobby keeps the code', 25000, code);

  const one = await device('one', link);
  await until(one, () => document.querySelectorAll('#crew li').length === 2, 'a guest joins', 25000);
  await host.evaluate(() => window.lose('s', 15)); await host.click('#main');
  await until(one, playing, 'the start gets lost, and the guest still gets in', 6000);

  // One message in four goes missing, both ways.
  for (const p of [host, one]) await p.evaluate(() => window.flaky(4));
  await one.keyboard.down('ArrowRight'); await wait(1200); await one.keyboard.up('ArrowRight'); await wait(1200);
  const xs = p => p.evaluate(() => window.WINCH_GAME.sim().trucks.map(t => t.body.x));
  let a = await xs(host), b = await xs(one);
  check(Math.max(...a.map((x, i) => Math.abs(x - b[i]))) < 0.1, 'with a quarter of messages lost, both screens still agree');
  await wait(600); b = await xs(one);
  check(Math.abs(b[1] - a[1]) < 0.1, 'and a lifted finger is heard: the truck has stopped');
  for (const p of [host, one]) await p.evaluate(() => window.flaky(0));

  const had = await mine(one);
  await one.reload();
  await until(one, playing, 'a guest who reloads gets back in', 30000);
  check((await mine(one)) === had, 'in the same truck with the same number: ' + had);
  await until(host, seats, 'and the host counts them once', 6000, 2);

  const late = await device('late', link);
  await until(late, playing, 'a late friend joins in the middle of the game', 25000);
  await until(host, seats, 'and there are three', 6000, 3);
  const fourth = await device('fourth', link);
  await until(fourth, () => /full/.test(document.getElementById('note').textContent), 'a fourth is told the game is full', 25000);
  await fourth.close();

  // The guest's line dies without a word, with their foot on the gas.
  await late.keyboard.down('ArrowRight'); await wait(300);
  await late.evaluate(() => window.deaden());
  await wait(1500);
  check(await host.evaluate(() => window.WINCH_GAME.team().seats.every(o => !o.input.gas)), 'a guest who goes silent lets go of the pedals');
  await until(late, () => /Waiting for the host/.test(document.getElementById('tip').textContent) || window.WINCH_GAME.state() !== 'playing', 'the silent guest isn’t left driving alone', 30000);

  // Back to the lobby and off again.
  await host.click('#pause'); await host.click('#pick');
  await until(one, () => window.WINCH_GAME.state() === 'lobby', 'the host picks another trail, and guests come back to the lobby', 8000);
  await host.click('#trails button >> nth=3'); await host.click('#main');
  await until(one, () => window.WINCH_GAME.state() === 'playing' && /Drop/.test(window.WINCH_GAME.sim().trail.name), 'and everyone starts the new one', 8000);

  await one.click('#pause'); await one.click('#leave');
  await one.reload();
  check(await one.locator('#main').innerText() === 'Start', 'a guest who leaves really leaves');
  await host.click('#pause'); await host.click('#leave'); await host.reload();
  check(await host.locator('#main').innerText() === 'Start', 'and so does the host');
  await finish();
})().catch(e => { console.log(e); process.exit(1); });
