// The lobby everyone waits in (../together.js): saying you're ready, holding up the start, and being removed by the host.
//   node assets/tests/lobby.js no-way-back [folder for pictures]
// Works for any game that has tests/online-lib.js and uses together.js. Needs Playwright and `npm install peer`.
const game = process.argv[2] || 'no-way-back', out = process.argv[3], L = require('../../games/' + game + '/tests/online-lib'), { check, until, wait } = L;
(async function () {
  const { url } = await L.start(), G = { 'no-way-back': 'HOT_GAME', 'camp-kitchen': 'KITCHEN_GAME', 'trail-badges': 'BADGES_GAME' }[game];
  const state = p => p.evaluate(g => { const s = window[g].state; return typeof s === 'function' ? s() : s; }, G);
  const playing = (p, words) => until(p, g => { const s = window[g].state; return (typeof s === 'function' ? s() : s) === 'playing'; }, words, 20000, G);
  const crew = p => p.evaluate(() => [...document.querySelectorAll('#crew li')].map(l => l.childNodes[1].textContent + (l.classList.contains('ready') ? '+' : '')).join(' | '));
  const is = (p, want, words) => until(p, w => [...document.querySelectorAll('#crew li')].map(l => l.childNodes[1].textContent + (l.classList.contains('ready') ? '+' : '')).join(' | ') === w, words + ' (' + want + ')', 25000, want);
  const held = p => p.evaluate(() => document.getElementById('again').disabled), said = p => p.innerText('#crew-ready');
  const snap = async (p, n) => { if (out) await p.screenshot({ path: out + '/' + game + '-' + n + '.png' }); };
  // Everything in reach: nothing sideways, no two buttons on top of each other, and big enough for a thumb
  const tidy = async (p, words) => check(!(await p.evaluate(() => {
    const seen = [...document.querySelectorAll('#panel button')].filter(b => b.offsetWidth), bad = [], go = document.getElementById('again'), box = b => b.getBoundingClientRect(), name = b => b.id || b.getAttribute('aria-label') || b.textContent;
    if (document.documentElement.scrollWidth > innerWidth) bad.push('scrolls sideways');
    [...document.querySelectorAll('#lobby button')].filter(b => b.offsetWidth).forEach(b => { const r = box(b); if (r.width < 43.5 || r.height < 43.5) bad.push(name(b) + ' is ' + Math.round(r.width) + 'x' + Math.round(r.height)); if (r.left < 0 || r.right > innerWidth) bad.push(name(b) + ' is off the side'); });
    seen.forEach((a, i) => seen.slice(i + 1).forEach(b => { if (getComputedStyle(go.parentNode).position === 'sticky' && (go.parentNode.contains(a) || go.parentNode.contains(b))) return; const r = box(a), q = box(b); if (Math.min(r.right, q.right) - Math.max(r.left, q.left) > 1 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 1) bad.push(name(a) + ' covers ' + name(b)); }));
    if (go.offsetWidth && box(go).bottom > innerHeight - 4) bad.push('Start needs scrolling, by ' + Math.round(box(go).bottom - innerHeight + 4));
    return bad.join(', ');
  }).then(b => (b && console.log('     ' + b), b))), words + ' is tidy');

  const host = await L.device('host'); await host.click('#together'); await host.click('#host'); await until(host, () => document.getElementById('the-code').textContent.length === 6, 'a code', 25000);
  check(!await held(host), 'nobody to wait for yet, so the host can start'); const link = url + '#join-' + await host.innerText('#the-code');
  const one = await L.device('one', link, { phone: true }); await is(host, 'You | Friend', 'a friend joins'); check(await held(host), 'and holds up the start'); check(/for Friend\.$/.test(await said(host)), 'the host reads who: ' + await said(host));
  const two = await L.device('two', link); await is(host, 'You | Friend 1 | Friend 2', 'two friends have numbers'); await is(two, 'Host | Friend 1 | You (Friend 2)', 'and know their own'); check(/for Friend 1 and Friend 2\.$/.test(await said(host)), 'the host waits for both');
  check(!await one.evaluate(() => document.querySelector('.room-remove')), 'a guest can’t remove anyone');

  // Ready, and changing your mind
  await one.tap('#ready'); await is(host, 'You | Friend 1+ | Friend 2', 'one is ready'); await is(two, 'Host | Friend 1+ | You (Friend 2)', 'which the other sees'); check(await held(host), 'one of two isn’t enough'); await snap(host, 'waiting'); await snap(one, 'ready-phone');
  await host.keyboard.press('Space'); await host.keyboard.press('Enter'); await host.evaluate(() => { const b = document.getElementById('again'); b.click(); }); await wait(400); check(await state(host) === 'lobby', 'and no key gets round it');
  await two.keyboard.press('Space'); await is(host, 'You | Friend 1+ | Friend 2+', 'Space is enough to be ready'); check(!await held(host) && /Everyone/.test(await said(host)), 'then the host can start');
  await one.tap('#ready'); await is(host, 'You | Friend 1 | Friend 2+', 'one changes their mind'); check(await held(host), 'and the host has to wait again');
  await one.evaluate(() => { window.flaky(2); }); await one.tap('#ready'); await is(host, 'You | Friend 1+ | Friend 2+', 'half the messages lost, and it still gets there'); await one.evaluate(() => { window.flaky(0); });

  // Dropping out holds nobody up, and coming back means saying so again
  const three = await L.device('three', link); await is(host, 'You | Friend 1+ | Friend 2+ | Friend 3', 'a third joins'); check(await held(host), 'and isn’t ready');
  await host.setViewportSize({ width: 320, height: 568 }); await wait(300); await tidy(host, 'a small phone'); await snap(host, 'small'); await host.setViewportSize({ width: 568, height: 320 }); await wait(300); await tidy(host, 'a small phone sideways'); await snap(host, 'small-wide');
  await one.setViewportSize({ width: 320, height: 568 }); await wait(300); await tidy(one, 'a guest’s small phone'); await snap(one, 'guest-small'); await host.setViewportSize({ width: 900, height: 640 });
  await two.reload(); await is(host, 'You | Friend 1+ | Friend 2 | Friend 3', 'someone who reloads isn’t ready any more');

  // Removing someone takes two presses
  const x = n => host.locator('#crew li').nth(n).locator('button'); await x(2).click(); check(/Remove\?/.test(await x(2).innerText()), 'the first press asks'); await snap(host, 'remove'); await wait(4400); check(await x(2).innerText() === '', 'and forgets after a while'); check(/^You \| Friend 1\+ \| /.test(await crew(host)) && (await crew(host)).split('|').length === 4, 'with everyone still there');
  await x(2).dblclick({ delay: 20 }); await wait(200); check((await crew(host)).split('|').length === 4, 'a double tap isn’t two presses'); await wait(500); await x(2).click(); await is(host, 'You | Friend 1+ | Friend 2', 'the second press removes them');
  // Whoever reloaded went to the back, so it was the third to join who had that place
  const gone = three, left = two, told = p => until(p, () => /took you out/.test(document.getElementById('note').textContent), p.label + ' is told the host took them out', 25000); await told(gone);
  check(await gone.evaluate(() => !/join/.test(location.hash)), 'and the link is gone from the address'); await snap(gone, 'removed');
  await wait(5000); check((await crew(host)).split('|').length === 3, 'and doesn’t come back by themselves'); await gone.goto('about:blank'); await gone.goto(link); await told(gone); check((await crew(host)).split('|').length === 3, 'and the link doesn’t get them back in');
  await L.ready(left); await until(host, () => !document.getElementById('again').disabled, 'the other two are enough'); await host.click('#again'); for (const p of [host, one, left]) await playing(p, p.label + ' starts');
  await gone.goto('about:blank'); await gone.goto(link); await told(gone); check(await state(host) === 'playing', 'even once the game has begun');
  await L.finish();
})().catch(e => { console.log(e); process.exit(1); });
