// A Trail Crew visit, played through the hook: alone, then two people together online.
//   node games/trail-badges/tests/visit.js [folder for screenshots]
const fs = require('fs'), L = require('./online-lib.js'), SIM = require('../sim.js'), check = L.check, out = process.argv[2];

// The rules: only bought badges count, and the last one ends it for everyone.
const g = new SIM.Game({ seed: 3, players: 2, goal: true, market: SIM.CREWS.market, drums: 2 });
check(g.collected().length === 0, 'the starting creeks don’t count');
check(g.all(0).filter(id => id === 'drum').length === 2, 'level 1 starts with two fuel drums');
['creek', 'imogene', 'rubicon', 'bear'].forEach(function (id, i) {
  const seat = g.turn, p = g.players[seat]; p.bonus = 20; p.wood = p.rock = 4; g.buy(seat, id);
  check(g.collected().length === i + 1 && g.over === (i === 3), id + ' counts' + (i === 3 ? ', and that ends it' : ''));
  if (!g.over) g.end(seat);
});
check(g.winners().length === 2, 'everyone wins together');

const hook = p => p.evaluate(() => window.TRAIL_CREW_HOOK.progress(1));
// Plays whoever's turn it is until the goal is met, going after whatever badge is still missing.
async function playOut(pages) {
  const seen = [];
  for (let i = 0; i < 1500; i++) {
    for (const p of pages) await p.evaluate(() => { const G = BADGES_GAME; if (G.state === 'playing' && G.view && !G.view.over && G.view.turn === G.seat) G.auto('hauler'); });
    const n = await hook(pages[0]); if (seen[seen.length - 1] !== n) seen.push(n);
    if (n === 4) break;
    await pages[0].waitForTimeout(100);
  }
  return seen;
}
(async () => {
  const url = (await L.start()).url, open = async (at, name) => { const p = await L.device(name || at || 'plain', url + 'index.html' + at, { phone: true }); await p.waitForTimeout(400); return p; };
  const plain = await open('');
  check(await plain.evaluate(() => !window.TRAIL_CREW_HOOK), 'no hook outside a visit');

  const solo = await open('?crew=1');
  check(await solo.evaluate(() => window.TRAIL_CREW_HOOK.view === '#view') && await hook(solo) === 0, 'a visit has the hook, starting at 0');
  await solo.click('#again'); await solo.waitForTimeout(300);
  check(await solo.evaluate(() => BADGES_GAME.sim.players.length === 1 && BADGES_GAME.sim.goal), 'alone, there are no computer rivals');
  if (out) await solo.screenshot({ path: out + '/visit-start.png' });
  const seen = await playOut([solo]);
  check(seen[seen.length - 1] === 4 && seen.every((n, i) => !i || n > seen[i - 1]), 'progress only rises, to 4: ' + seen.join(' '));
  check(await solo.evaluate(() => BADGES_GAME.state === 'over' && document.getElementById('title').textContent === 'Every badge is home'), 'and everyone’s told');
  if (out) await solo.screenshot({ path: out + '/visit-end.png' });
  // What Trail Crew photographs.
  if (out) fs.writeFileSync(out + '/visit-photo.png', Buffer.from((await solo.evaluate(() => document.querySelector('#view').toDataURL())).split(',')[1], 'base64'));

  // The last badge bought by hand, from the market.
  const hand = await open('?crew=3', 'by hand');
  await hand.click('#again'); await hand.waitForTimeout(300);
  await hand.evaluate(() => { const g = BADGES_GAME.sim, p = g.players[0]; ['creek', 'imogene', 'rubicon'].forEach(id => p.discard.push(id)); p.discard.push('creek'); p.bonus = 20; p.wood = p.rock = 4; BADGES_GAME.render(); });
  await hand.screenshot(out ? { path: out + '/visit-three.png' } : {});
  await hand.click('#market [data-id="bear"]'); await hand.click('#sheet-go'); await hand.waitForTimeout(300);
  check(await hand.evaluate(() => BADGES_GAME.state === 'over') && await hook(hand) === 4, 'buying the last badge ends it there and then');

  const host = await open('?crew=2', 'host');
  await host.evaluate(() => window.TRAIL_CREW_HOOK.host());
  await L.until(host, () => window.TRAIL_CREW_HOOK.code(), 'the host has a code', 20000);
  const guest = await open('?crew=2#join-' + await host.evaluate(() => window.TRAIL_CREW_HOOK.code()), 'friend');
  await L.until(host, () => BADGES_GAME.room.seats.length === 2, 'a friend joins straight from the address', 20000);
  await L.ready(guest); await L.go(host);
  await L.until(guest, () => BADGES_GAME.view && BADGES_GAME.state === 'playing', 'the friend is playing');
  check(await host.evaluate(() => BADGES_GAME.sim.players.length === 2), 'two people make a table of two');
  const both = await playOut([host, guest]);
  check(both[both.length - 1] === 4, 'together they get all four: ' + both.join(' '));
  await L.until(guest, () => document.getElementById('title').textContent === 'Every badge is home', 'the friend is told too');
  if (out) await guest.screenshot({ path: out + '/visit-friend.png' });
  await L.finish();
})();
