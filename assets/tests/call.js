// Voice and chat: a group joins the call, talks, and stays connected while the host changes games. Everything goes
// through the real relay, so it needs our own server (see "Playing online" in CLAUDE.md):
//   PLAY=http://localhost:8099 PORT=8123 node assets/tests/call.js [folder for pictures]
// Needs Playwright. The microphones are the browser's pretend ones.
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright'), out = process.argv[2];
const root = path.join(__dirname, '../..'), TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', png: 'image/png' };
if (!process.env.PLAY) { console.log('Set PLAY to a server of your own.'); process.exit(1); }
let bad = 0; const check = (ok, words) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); return ok; }, wait = ms => new Promise(r => setTimeout(r, ms));
(async function () {
  const web = http.createServer((q, r) => { let f = path.join(root, q.url.split('?')[0]); if (/[\\/]$/.test(f)) f += 'index.html'; fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] || 'text/plain' }); r.end(d); }); });
  await new Promise(done => web.listen(+process.env.PORT || 8123, done)); const url = 'http://localhost:' + web.address().port + '/';
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  async function device(label, at, size) {
    const c = await browser.newContext(Object.assign({ permissions: ['microphone'] }, size ? { viewport: size, hasTouch: true, isMobile: true } : { viewport: { width: 1100, height: 760 } })), p = await c.newPage(); p.label = label;
    p.on('pageerror', e => check(false, label + ' error: ' + (e.stack || e.message)));
    await p.addInitScript(at => {
      // The chat sits beside the group on the front page, and over the game everywhere else.
      window.TALK = () => { const mine = document.querySelector('.talk-panel'); if (mine) return mine; const f = document.getElementById('page'); return f.contentDocument.querySelector('.talk-panel'); };
      window.CONVOY_PLAY_SERVER = at; window.CONVOY_PARTY_HERE = true; try { localStorage.setItem('high-scores-auto', 'false'); } catch (e) {}
      // Keeps hold of every connection, to see what the call's are doing.
      const Real = window.RTCPeerConnection; window.PCS = []; window.RTCPeerConnection = function (c) { const pc = new Real(c); pc.asked = c; window.PCS.push(pc); return pc; }; window.RTCPeerConnection.prototype = Real.prototype;
    }, process.env.PLAY);
    await p.goto(at || url); return p;
  }
  const inner = p => p.mainFrame().childFrames()[0] || p.mainFrame();
  async function until(p, test, words, arg, frame) { for (const end = Date.now() + 30000; Date.now() < end;) { if (await (frame ? inner(p) : p).evaluate(test, arg).catch(() => false)) return check(true, words); await wait(100); } if (out) await p.screenshot({ path: out + '/failed-' + bad + '.png' }); return check(false, words + ': ' + p.url() + ' ' + (await p.evaluate(() => document.body.innerText.slice(0, 200)).catch(e => e.message)).replace(/\n+/g, ' / ')); }
  // The call's own connections: those with a chat channel or voice, that are up. Says how many, and how many go by the relay.
  const links = p => p.evaluate(async () => { let up = 0, relayed = 0, heard = 0; for (const pc of window.PCS) { if (pc.connectionState !== 'connected' || !pc.getTransceivers().length) continue; up++; const s = await pc.getStats(); let pair; s.forEach(x => { if (x.type === 'transport' && x.selectedCandidatePairId) pair = s.get(x.selectedCandidatePairId); if (x.type === 'inbound-rtp') heard += x.bytesReceived; }); if (pair && s.get(pair.localCandidateId).candidateType === 'relay' && s.get(pair.remoteCandidateId).candidateType === 'relay') relayed++; } return { up, relayed, heard }; });
  async function connected(p, n, words) { let got; for (const end = Date.now() + 30000; Date.now() < end;) { got = await links(p); if (got.up === n) break; await wait(200); } check(got.up === n && got.relayed === n, words + ' (' + JSON.stringify(got) + ')'); return got; }
  // Where the chat is showing: beside the group, or over the game once its button is pressed.
  const open = async p => { if (await inner(p).isVisible('#group-talk .talk-panel').catch(() => false)) return inner(p); if (!await p.isVisible('#talk .talk-panel')) await p.click('.talk-chip'); return p; };

  const host = await device('host'); await host.click('#together-open'); await host.click('#host');
  await until(host, () => location.pathname.endsWith('/') || location.pathname.endsWith('index.html'), 'hosting moves into the shell, at the same address');
  await until(host, () => !!document.getElementById('page') && !document.querySelector('#talk').hidden, 'with a call button');
  await until(host, () => /^[A-Z]{6}$/.test((document.getElementById('the-code') || {}).textContent), 'and a code', null, true); const code = await inner(host).innerText('#the-code');
  const one = await device('one', url + '#join-' + code, { width: 390, height: 844 }), two = await device('two', url + '#join-' + code, { width: 568, height: 320 });
  await until(host, () => document.querySelectorAll('#crew li').length === 3, 'two friends join', null, true);
  for (const p of [host, one, two]) await connected(p, 2, p.label + ' is in the chat without pressing anything, through the relay');
  check(!await host.evaluate(() => window.PCS.some(pc => pc.getSenders().some(s => s.track))), 'and no microphone is on');
  for (const p of [host, one, two]) { const at = await open(p); await at.click('.talk-bar button:has-text("Join voice")'); }
  for (const p of [host, one, two]) await connected(p, 2, p.label + ' is connected to both, through the relay');
  await wait(1500); for (const p of [host, one, two]) check((await links(p)).heard > 1000, p.label + ' is being sent sound');
  await until(host, () => TALK().querySelectorAll('.talk-people li.talking').length > 0, 'it shows who is talking');
  let at = await open(one); await at.fill('.talk-say input', 'meet at <b>the pass</b>'); await at.press('.talk-say input', 'Enter');
  for (const p of [host, two]) await until(p, () => /Friend 1meet at <b>the pass<\/b>/.test(TALK().querySelector('.talk-log').textContent) || /Friend \d.*meet at <b>the pass<\/b>/.test(TALK().querySelector('.talk-log').textContent), p.label + ' reads it, as words and not as a page');
  if (out) for (const p of [host, one, two]) await p.screenshot({ path: out + '/' + p.label + '-call.png' });

  const number = ((await inner(one).innerText('#crew')).match(/Friend \d/) || [''])[0];
  await until(host, n => TALK().querySelector('.talk-log b').textContent === n, 'the call numbers a friend as the group list does (' + number + ')', number);
  // Reloading puts someone at the end of the group list. The call has to follow.
  await one.reload();
  await until(one, () => /Friend 2/.test(document.getElementById('crew').textContent), 'after a reload they move down the group list', null, true);
  await until(host, () => [...TALK().querySelectorAll('.talk-people li span')].map(e => e.textContent).sort().join() === 'Friend 1,Friend 2,You', 'the call still has one of each');
  for (const p of [host, one, two]) await connected(p, 2, p.label + ' is connected again');
  at = await open(one); await at.fill('.talk-say input', 'back again'); await at.press('.talk-say input', 'Enter');
  await until(host, () => [...TALK().querySelectorAll('.talk-log li')].some(l => l.textContent === 'Friend 2back again'), 'and the call gives them the new number');

  const before = await Promise.all([host, one, two].map(p => p.evaluate(() => window.PCS.length)));
  // The host's page changes go the way a tap would, inside the shell.
  const goto = (p, u) => inner(p).evaluate(u => location.assign(u), u), shut = async p => { if (await p.isVisible('.talk-panel')) await p.click('.talk-panel [aria-label="Close"]'); };
  const stayed = async (words, n, who) => { for (const p of who) await connected(p, n, words + ': ' + p.label + ' is still in the call'); check((await host.evaluate(() => window.PCS.length)) === before[0], words + ': over the very same connections'); };
  for (const folder of ['camp-kitchen', 'no-way-back', 'rockfall']) {
    await shut(host); await inner(host).click('#games a[href*="games/' + folder + '/"]');
    for (const p of [host, one, two]) await until(p, f => location.pathname.includes('/games/' + f + '/'), folder + ': ' + p.label + ' arrives, with the address showing it', folder, true);
    await until(host, () => /^[A-Z]{6}$/.test(document.getElementById('the-code').textContent) && document.querySelectorAll('#crew li').length === 3, folder + ': the group is there', null, true);
    await stayed(folder, 2, [host, one, two]);
    if (folder === 'camp-kitchen') {
    // A phone's keyboard, pretended: it covers the page and scrolls it, without resizing it.
    const typing = (seen, top) => one.evaluate(([h, t]) => { const v = window.visualViewport; Object.defineProperty(v, 'height', { get: () => h, configurable: true }); Object.defineProperty(v, 'offsetTop', { get: () => t, configurable: true }); v.dispatchEvent(new Event('resize')); }, [seen, top]);
    const shown = () => one.evaluate(() => ['.talk-panel', '.talk-say input', '.talk-log li'].map(s => document.querySelector(s).getBoundingClientRect()).map(r => [Math.round(r.top), Math.round(r.bottom)]));
    await open(one); await wait(500); await one.focus('.talk-say input');
    for (const [seen, top, what] of [[500, 250, 'upright'], [170, 120, 'on its side']]) { await typing(seen, top); const r = await shown(); check(r.every(x => x[0] >= top && x[1] <= top + seen), 'with the keyboard up, ' + what + ', the messages and the box stay in sight (' + JSON.stringify(r) + ')'); if (out) await one.screenshot({ path: out + '/keyboard-' + seen + '.png' }); }
    await one.evaluate(() => { document.activeElement.blur(); delete window.visualViewport.height; delete window.visualViewport.offsetTop; }); await until(one, () => !document.querySelector('.talk-panel').style.top, 'and the panel goes back when the keyboard shuts');
      await shut(one);
    }
    await goto(host, url); for (const p of [host, one, two]) await until(p, () => !location.pathname.includes('/games/'), folder + ': ' + p.label + ' is back', null, true);
    await until(host, () => document.querySelectorAll('#crew li').length === 3, folder + ': all three', null, true);
  }
  await stayed('after three games', 2, [host, one, two]);
  at = await open(one); await at.click('.talk-bar button:has-text("Join voice")'); await at.click('.talk-bar button:has-text("Mute")'); at = await open(host); await until(host, () => TALK().querySelectorAll('.talk-people li').length === 3, 'muting keeps them in the call');
  const theirs = await open(two); await theirs.click('.talk-bar button:has-text("Leave voice")'); await connected(host, 2, 'leaving voice keeps them in the chat'); await theirs.click('.talk-bar button:has-text("Join voice")');
  // Settings: push to talk
  await at.click('.talk-panel [aria-label="Settings"]'); await at.locator('.talk-settings label:has-text("Friend 1’s volume") input').fill('0'); check(await host.evaluate(() => window.PCS.length > 0), 'one friend can be turned down'); await at.selectOption('.talk-settings label:has-text("Talking") select', '1'); if (out) await host.screenshot({ path: out + '/settings.png' }); await at.click('.talk-panel [aria-label="Back to the chat"]');
  const sending = () => host.evaluate(() => window.PCS.filter(pc => pc.connectionState === 'connected').map(pc => pc.getSenders()).flat().filter(s => s.track).every(s => s.track.enabled));
  check(!await sending(), 'push to talk: quiet until the key is held'); await shut(host); await inner(host).evaluate(() => window.focus()); await host.keyboard.down('KeyY'); await wait(200); check(await sending(), 'push to talk: holding the key in the game talks'); await host.keyboard.up('KeyY'); await wait(200); check(!await sending(), 'push to talk: letting go stops');
  // A reload of the whole tab: the group comes back, and so does the call
  await two.reload(); await connected(two, 2, 'after a reload, a friend is back in the call');
  // Removed from the group, removed from the call
  await inner(host).click('#crew li:nth-child(2) .room-remove'); await wait(600); await inner(host).click('#crew li:nth-child(2) .room-remove'); await until(one, () => document.querySelector('#talk').hidden, 'someone removed loses the call'); for (const p of [host, two]) await connected(p, 1, p.label + ' is left with one other');
  const three = await device('three', url + '#join-' + code); await until(three, () => !document.querySelector('#talk').hidden, 'another friend arrives, with a call button'); await inner(three).click('#group-leave'); await until(three, () => document.querySelector('#talk').hidden, 'a guest who leaves the group leaves the call');
  await inner(host).click('#group-leave'); await until(two, () => document.querySelector('#talk').hidden, 'the group ends, and the call with it');
  console.log(bad ? bad + ' problems' : 'all ok'); await browser.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
