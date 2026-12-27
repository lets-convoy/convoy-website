// Couch co-op with pretend controllers, on one screen and online: node games/camp-kitchen/tests/pad.js [folder for pictures]
// Needs Playwright and `npm install peer`, like online.js.
const { device, start, check, until, wait, ready, go, finish } = require('./online-lib'), out = process.argv[2];
function pretend() {
  window.PADS = [null, null, null, null];
  navigator.getGamepads = () => window.PADS;
  window.plug = i => { window.PADS[i] = { id: 'Xbox Wireless Controller (Vendor: 045e)', index: i, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; };
  window.unplug = i => { window.PADS[i] = null; const e = new Event('gamepaddisconnected'); e.gamepad = { index: i }; window.dispatchEvent(e); };
}
(async function () {
  const { url } = await start();
  const open = async (name, at, how) => { const p = await device(name, 'about:blank', how); await p.addInitScript(pretend); await p.goto(at || url); await p.bringToFront(); await wait(700); return p; };
  const set = (p, pad, i, on) => p.evaluate(([pad, i, on]) => { PADS[pad].buttons[i] = { pressed: on, value: +on }; }, [pad, i, on]);
  const hit = async (p, pad, i) => { await p.bringToFront(); await p.evaluate(n => { if (!PADS[n]) plug(n); }, pad); await set(p, pad, i, true); await wait(150); await set(p, pad, i, false); await wait(150); };
  const lean = (p, pad, x, y) => p.evaluate(([pad, x, y]) => { PADS[pad].axes = [x, y, 0, 0]; }, [pad, x, y]);
  const cooks = p => p.evaluate(() => KITCHEN_GAME.sim().cooks.map(c => [c.x, c.y]));
  const state = p => p.evaluate(() => KITCHEN_GAME.state()), auto = p => p.evaluate(() => KITCHEN_GAME.auto().join()), text = (p, id) => p.evaluate(id => document.getElementById(id).textContent, id);
  const snap = async (p, n) => { if (out) await p.screenshot({ path: out + '/pad-' + n + '.png' }); };
  // Runs two controllers opposite ways and checks each moved its own cook
  async function apart(p, a, b, mine, words, see) {
    await p.bringToFront(); const before = await cooks(see || p); await lean(p, a, -1, 0); await lean(p, b, 1, 0); await wait(350); await lean(p, a, 0, 0); await lean(p, b, 0, 0); await wait(400); const after = await cooks(see || p);
    check(after[mine[0]][0] < before[mine[0]][0] - 0.5 && after[mine[1]][0] > before[mine[1]][0] + 0.5, words);
  }

  // ---------- On one screen ----------
  const p = await open('couch');
  await hit(p, 0, 1); check(await state(p) === 'menu' && await text(p, 'again') === 'Cook alone', 'one controller still cooks alone');
  await hit(p, 1, 0); check(await state(p) === 'menu', 'a second controller’s first press only joins'); check(await text(p, 'again') === 'Cook together', 'and the button says so'); check(/2 controllers are in: Rust and Slate/.test(await text(p, 'couch')), 'and who’s in'); await snap(p, 'menu');
  await hit(p, 0, 0); await until(p, () => KITCHEN_GAME.state() === 'playing' && KITCHEN_GAME.sim().cooks.length === 2, 'A starts with two cooks');
  check(await auto(p) === 'false,false', 'neither is a computer'); await apart(p, 0, 1, [0, 1], 'each stick runs its own cook'); await snap(p, 'play');
  await p.evaluate(() => { const s = KITCHEN_GAME.sim(), m = KITCHEN_SIM.MAPS[s.map].places.sausage.stand; s.cooks[1].x = m[0]; s.cooks[1].y = m[1]; }); await hit(p, 1, 0);
  await until(p, () => (KITCHEN_GAME.sim().cooks[1].hand || {}).food === 'sausage' && !KITCHEN_GAME.sim().cooks[0].hand, 'the second A does the second cook’s job');
  await hit(p, 1, 9); check(await state(p) === 'paused', 'Menu pauses'); await hit(p, 1, 1); check(await state(p) === 'playing', 'B carries on');
  await p.evaluate(() => unplug(1)); await wait(200); check(await state(p) === 'paused', 'unplugging pauses');
  await hit(p, 1, 9); if (await state(p) === 'paused') await hit(p, 1, 1); await apart(p, 0, 1, [0, 1], 'plugged back in, it has the same cook');
  await p.close();

  // With a helper, someone who picks up a controller halfway takes the helper over
  const h = await open('helper'); await h.click('#helper'); await wait(300); await hit(h, 0, 2); await hit(h, 1, 0);
  await until(h, () => KITCHEN_GAME.auto()[1] === false, 'a second controller takes over from the helper'); await apart(h, 0, 1, [0, 1], 'and both can run');
  await hit(h, 2, 0); await wait(1800); check(/Start over/.test(await text(h, 'tip')) || /bring them/.test(await text(h, 'tip')), 'a third hears how to get in: ' + await text(h, 'tip'));
  await h.close();

  // ---------- A couch joins an online game, and a couch hosts one ----------
  const host = await open('host'); await hit(host, 0, 1); await hit(host, 1, 0); await host.click('#together'); await host.click('#host');
  await until(host, () => document.getElementById('the-code').textContent.length === 6, 'a couch hosts', 25000);
  await until(host, () => document.querySelectorAll('#crew li').length === 2, 'with a place for each controller');
  const guest = await open('guest', url + '#join-' + await text(host, 'the-code'));
  await until(guest, () => document.querySelectorAll('#crew li').length === 3, 'a guest joins them', 25000);
  await hit(guest, 0, 1); await hit(guest, 1, 0); await host.bringToFront();
  await until(host, () => document.querySelectorAll('#crew li').length === 4, 'the guest’s second controller gets a place too');
  await until(guest, () => /You, controller 2/.test(document.getElementById('crew').textContent), 'and the guest sees which are theirs'); await snap(guest, 'lobby-guest'); await snap(host, 'lobby-host');
  await ready(guest); await go(host); for (const d of [host, guest]) await until(d, () => KITCHEN_GAME.state() === 'playing' && KITCHEN_GAME.sim().cooks.length === 4, d.label + ' starts with four cooks', 25000);
  check(await auto(host) === 'false,false,false,false', 'none of them a computer'); await wait(500);
  await apart(host, 0, 1, [0, 1], 'the host’s two cooks run their own ways', guest);
  await apart(guest, 0, 1, [2, 3], 'and so do the guest’s, on the host’s screen', host); await snap(guest, 'play-guest');
  await guest.evaluate(() => unplug(1)); await until(host, () => KITCHEN_GAME.auto()[3] === true, 'a computer cooks for an unplugged controller');
  await hit(guest, 1, 0); await until(host, () => KITCHEN_GAME.auto()[3] === false, 'until it’s back'); await hit(guest, 0, 1); await wait(600);
  await apart(guest, 0, 1, [2, 3], 'and it runs the same cook', host);
  await guest.reload(); await until(host, () => KITCHEN_GAME.auto()[2] === true && KITCHEN_GAME.auto()[3] === true, 'a couch that leaves is covered', 25000);
  await until(guest, () => KITCHEN_GAME.state() === 'playing', 'and comes back', 30000);
  await finish();
})().catch(e => { console.log(e); process.exit(1); });
