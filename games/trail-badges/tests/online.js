// Three devices play a whole game over real WebRTC: node games/trail-badges/tests/online.js [folder for pictures]
// Needs Playwright and `npm install peer`. PLAY, RELAY, PUBLIC and DELAY work as in ../../camp-kitchen/tests/online.js.
const { device, start, check, until, wait, ready, go, finish } = require('./online-lib'), out = process.argv[2];
(async function () {
  const { url } = await start(), host = await device('host');
  const snap = async (p, n) => { if (out) await p.screenshot({ path: out + '/online-' + n + '.png' }); };
  await host.click('#together'); await snap(host, 'choose'); await host.click('#host'); await until(host, () => document.getElementById('the-code').textContent.length === 6, 'the host gets a code', 25000);
  const code = await host.innerText('#the-code');
  const one = await device('link', url + '#join-' + code), two = await device('phone', url, { phone: true });
  await two.tap('#together'); await two.fill('#code', code.toLowerCase()); await two.tap('#join button');
  const all = [host, one, two]; for (const p of all) await until(p, () => document.querySelectorAll('#crew li').length === 3, p.label + ' sees three players', 25000);
  await host.click('#computer'); await until(one, () => document.querySelectorAll('#crew li').length === 4, 'guests see the computer'); await snap(two, 'lobby-phone');
  for (const p of [one, two]) await ready(p); await go(host); for (const p of all) await until(p, () => BADGES_GAME.state === 'playing' && BADGES_GAME.view.players.length === 4, p.label + ' starts');
  await wait(1500); await snap(host, 'play'); await snap(two, 'play-phone');

  // Nobody is sent another player's hand, or the order of any deck
  const truth = await host.evaluate(() => BADGES_GAME.sim.players.map(p => p.hand.join()));
  const seen = await one.evaluate(() => ({ seat: BADGES_GAME.seat, view: BADGES_GAME.view, sim: BADGES_GAME.sim }));
  check(seen.sim === null && seen.view.me.hand.join() === truth[seen.seat], 'a guest sees their own hand and holds no game of their own');
  const sent = await host.evaluate(() => { const got = []; const tell = BADGES_GAME.room.tell; BADGES_GAME.room.tell = (n, m) => { got.push([n, JSON.stringify(m)]); tell(n, m); }; return new Promise(r => setTimeout(() => { BADGES_GAME.room.tell = tell; r(got); }, 2500)); });
  const keys = o => !o || typeof o !== 'object' ? [] : Object.keys(o).concat(...Object.values(o).map(keys));
  const msgs = sent.map(([n, t]) => [n, JSON.parse(t)]);
  check(msgs.length > 1 && msgs.every(([n, m]) => m.v.me && m.you === n && m.v.me.hand.join() === truth[n]), 'each message has only that player’s hand');
  check(msgs.every(([, m]) => typeof m.v.me.deck === 'number' && typeof m.v.me.discard === 'number' && m.v.players.every(p => !('hand' in p) && !('deck' in p) && !('discard' in p))), 'and no deck, discard pile or other hand', [...new Set(msgs.flatMap(([, m]) => keys(m.v.players)))]);

  // Out of turn, a guest can look but do nothing
  const state = () => host.evaluate(() => { const g = BADGES_GAME.sim; return JSON.stringify([g.turn, g.round, g.supply, g.players.map(p => [p.hand, p.jobs, p.got])]); });
  const nonsense = (p) => p.evaluate(() => { const run = BADGES_GAME.room.run, r = BADGES_GAME.view.round; [{ t: 'do', run, orders: 'x' }, { t: 'do', run, orders: [null, 7, { n: 'a' }, { n: 50, r, o: { do: 'buy', id: 'rubicon' } }, { n: 51, r, o: { do: 'buy', id: '__proto__' } }, { n: 52, r, o: { do: 'play', i: -1 } }, { n: 53, r, o: { do: 'play', i: 1e9 } }, { n: 54, r, o: { do: 'toString' } }, { n: 55, r: r + 1, o: { do: 'end' } }] }, { t: 's', run }, { t: 'toString' }].forEach(m => BADGES_GAME.room.send(m)); });
  one.expected = two.expected = true;
  let before = await state();
  await two.evaluate(() => { const run = BADGES_GAME.room.run, r = BADGES_GAME.view.round; BADGES_GAME.room.send({ t: 'do', run, orders: [{ n: 5, r, o: { do: 'end' } }, { n: 6, r, o: { do: 'buy', id: 'creek' } }, { n: 7, r, o: { do: 'play', i: 0 } }] }); });
  await wait(600); check(await state() === before, 'a guest can’t act out of turn');
  check(await one.evaluate(() => document.getElementById('end').disabled && /Host’s turn/.test(document.getElementById('end').textContent)), 'and sees whose turn it is');

  // A guest's turn: what they ask for happens on the host
  await host.evaluate(() => { BADGES_GAME.sim.players[1].hand = ['tanker', 'tanker', 'jerry', 'hatchet', 'jerry']; BADGES_GAME.auto(); });
  await until(one, () => BADGES_GAME.view.turn === 1 && BADGES_GAME.view.me.fuel === 8, 'the turn passes to a guest');
  await nonsense(one); await wait(600); check(await host.evaluate(() => BADGES_GAME.sim.turn === 1 && !BADGES_GAME.sim.players[1].got.length), 'nonsense and cheating from a guest change nothing');
  await host.evaluate(() => { const run = BADGES_GAME.room.run; [{ t: 's', run }, { t: 's', run, v: 5, you: 1, k: [] }, { t: 's', run, you: 1, k: [], v: { me: {}, players: 'x' } }, { t: 's', run, you: 2, k: [], v: { me: { hand: ['<b>'] }, players: [{}, {}, {}] } }].forEach(m => BADGES_GAME.room.send(m)); });
  await wait(400); check(await two.evaluate(() => BADGES_GAME.state === 'playing' && BADGES_GAME.view.players.length === 4), 'nonsense from a host is ignored'); one.expected = two.expected = false;
  // Their orders are numbered past the nonsense
  await one.evaluate(() => { BADGES_GAME.net.n = 100; document.querySelector('#market .tile.can').click(); document.getElementById('sheet-go').click(); });
  await until(host, () => BADGES_GAME.sim.players[1].got.length === 1, 'a guest buys a card');
  await until(one, () => BADGES_GAME.view.me.buys === 0, 'and hears that it happened');
  await until(two, () => / (bought|won) /.test(document.getElementById('caption').textContent), 'and the others are shown it'); await snap(two, 'watching-phone');

  // Turns go round, the computer takes its own, and the host's menu doesn't stop any of it
  await wait(700); await host.keyboard.press('p');
  await one.evaluate(() => BADGES_GAME.auto()); await until(two, () => BADGES_GAME.view.turn === 2, 'the next guest’s turn'); await two.evaluate(() => BADGES_GAME.auto());
  for (const p of all) await until(p, () => BADGES_GAME.view.round === 2 && BADGES_GAME.view.turn === 0, p.label + ' is in round 2', 30000);
  await host.keyboard.press('p'); await host.evaluate(() => BADGES_GAME.auto());

  // Someone who takes too long has their turn ended
  await until(one, () => BADGES_GAME.view.turn === 1, 'round 2 reaches the first guest');
  await host.evaluate(() => { BADGES_GAME.net.clock = 59; }); await until(two, () => BADGES_GAME.view.turn === 2, 'the time limit moves the game on');
  await host.evaluate(() => { BADGES_GAME.net.clock = 42; }); await until(two, () => document.getElementById('round-label').textContent === 'Time', 'and the last 20 seconds count down'); await snap(two, 'time-phone');
  await two.evaluate(() => BADGES_GAME.auto());
  await until(host, () => BADGES_GAME.view.round === 3 && BADGES_GAME.view.turn === 0, 'round 3', 30000);

  // Someone leaves: the computer takes over. They come back to the same seat.
  await host.evaluate(() => BADGES_GAME.auto());
  await one.reload(); await until(host, () => BADGES_GAME.net.auto[1] === true, 'the computer takes over for someone who left', 25000); await until(one, () => BADGES_GAME.state === 'playing' && BADGES_GAME.room.me === 1, 'and they get the same seat back', 30000);
  check(await host.evaluate(() => BADGES_GAME.net.auto[1] === false), 'which the computer lets go of');
  await until(one, () => BADGES_GAME.view.turn === 1, 'and their turn comes round', 60000); await wait(700); await one.evaluate(() => BADGES_GAME.auto()); await until(one, () => BADGES_GAME.view.turn !== 1, 'and they can play on');

  // One message in five never arrives. Everyone plays to the end.
  for (const p of [one, two]) await p.evaluate(() => window.flaky(5));
  for (const p of all) await p.evaluate(() => { window.PLAY_ON = setInterval(() => { if (BADGES_GAME.state === 'playing' && BADGES_GAME.view.turn === BADGES_GAME.seat && !(BADGES_GAME.net.open && BADGES_GAME.net.open.length)) BADGES_GAME.auto('builder'); }, 700); });
  for (const p of all) await until(p, () => BADGES_GAME.state === 'over', p.label + ' gets to the end', 240000);
  const ends = await Promise.all(all.map(p => p.evaluate(() => BADGES_GAME.view.players.map(q => q.points + '/' + q.cards).join(' ')))); check(new Set(ends).size === 1, 'everyone has the same result: ' + ends[0], ends);
  await snap(host, 'over'); await snap(two, 'over-phone');
  for (const p of all) await p.evaluate(() => clearInterval(window.PLAY_ON));

  // Another game, then the host goes
  await wait(800); await host.click('#again'); await until(host, () => !document.getElementById('lobby').hidden, 'the host is back with the others'); for (const p of [one, two]) { await p.click('#again'); await ready(p); } await go(host); await until(two, () => BADGES_GAME.state === 'playing' && BADGES_GAME.view.round === 1, 'a second game starts for everyone', 15000);
  await host.close(); await until(two, () => document.getElementById('title').textContent === 'Waiting for the host', 'guests wait for a host whose page is gone', 30000); await snap(two, 'lost-phone');
  // Pass and play from the choices on a computer
  const pair = await device('keyboard'); await pair.click('#together'); await pair.click('#here'); await pair.click('#two'); await until(pair, () => BADGES_GAME.state === 'pass', 'the choices offer passing one screen around');
  await finish();
})().catch(e => { console.log(e); process.exit(1); });
