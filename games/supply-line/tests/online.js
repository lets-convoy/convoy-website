// Three devices play both ways over real connections: node games/supply-line/tests/online.js [folder for pictures]
// Needs Playwright and `npm install peer`. DELAY=150 slows every message down. PLAY and RELAY work as in Camp Kitchen's.
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const root = path.join(__dirname, '../../..'), out = process.argv[2], DELAY = +process.env.DELAY || 0, PEER = +process.env.PEER || 9141, TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2' };
let bad = 0, browser, url; const wait = ms => new Promise(r => setTimeout(r, ms)), T = () => window.SUPPLY_TEAM.look();
const check = (ok, words) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); return ok; };
async function until(p, test, words, ms, arg) {
  for (const end = Date.now() + (ms || 15000); Date.now() < end;) { if (await p.evaluate(test, arg).catch(() => false)) return check(true, words); await wait(50); }
  return check(false, words + ': ' + await p.evaluate(() => { const l = SUPPLY_TEAM.look(); return JSON.stringify([SUPPLY_GAME.state(), document.getElementById('title').textContent, document.getElementById('note').textContent, l.known, l.clock, l.mine && l.mine.tick, l.held, l.lost]); }).catch(e => e.message));
}
async function device(name, at, size) {
  const [w, h, touch] = size || [1200, 760], c = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: !!touch, isMobile: !!touch }), p = await c.newPage(); p.label = name;
  p.on('pageerror', e => check(false, name + ' error: ' + e.stack)); p.on('console', m => { if (/skipped/.test(m.text()) && !p.expected) check(false, name + ': ' + m.text()); });
  if (process.env.PLAY) await p.addInitScript(a => { window.CONVOY_PLAY_SERVER = a[0]; const R = window.RTCPeerConnection; if (a[1]) window.RTCPeerConnection = function (c) { return new R(Object.assign({}, c, { iceTransportPolicy: 'relay' })); }; }, [process.env.PLAY, process.env.RELAY]);
  else await p.addInitScript(port => { window.CONVOY_ONLINE_SERVICE = { host: '127.0.0.1', port, path: '/', secure: false, config: { iceServers: [] } }; }, PEER);
  await p.addInitScript(delay => { const send = RTCDataChannel.prototype.send, losing = {}; window.lose = (t, n) => { losing[t] = n; };
    RTCDataChannel.prototype.send = function (d) { const t = (/"t":"(\w+)"/.exec(typeof d === 'string' ? d : new TextDecoder().decode(d)) || [])[1]; if (losing[t] > 0) { losing[t]--; return; } if (delay) setTimeout(() => { try { send.call(this, d); } catch (e) {} }, delay); else send.call(this, d); }; }, DELAY);
  await p.goto(at || url); return p;
}
const snap = async (p, n) => { if (out) await p.screenshot({ path: out + '/' + n + '.png' }); };
const sync = async (ps, words) => { // Everyone's map at the same tick has to be the same map.
  await wait(5000 + DELAY * 4); const all = await Promise.all(ps.map(p => p.evaluate(() => SUPPLY_TEAM.look().sums))), k = Object.keys(all[0]).filter(t => all.every(a => a[t] !== undefined)).pop();
  check(k && new Set(all.map(a => a[k])).size === 1, words + ' (tick ' + k + ')'); };
async function meet(modeName, sizes) {
  const host = await device('host', '', sizes && sizes[0]); await host.fill('#my-name', 'Laura'); await snap(host, modeName + '-choose'); await host.click('#host'); await until(host, () => document.getElementById('the-code').textContent.length === 6, 'the host gets a code', 25000);
  const code = await host.innerText('#the-code'), link = await host.evaluate(() => SUPPLY_TEAM.look().room.link()); check(link === url + '#join-' + code, 'the invite link goes to this page');
  await host.click('#ways button[data-mode="' + modeName + '"]');
  const one = await device('sam', '', sizes && sizes[1]), two = await device('kit', '', sizes && sizes[2]);
  for (const [p, n] of [[one, 'Sam'], [two, 'Kit <b>']]) { await p.fill('#my-name', n); await p.fill('#code', code); await p.click('#join button'); await until(p, () => document.querySelectorAll('#crew li').length > 1, n + ' is in the lobby', 25000); await p.waitForFunction(() => document.getElementById('ready').offsetWidth > 0); await p.click('#ready'); }
  await until(host, () => !document.getElementById('again').disabled && document.querySelectorAll('#crew li').length === 3, 'everyone is ready'); await wait(1200); await snap(host, modeName + '-lobby'); await snap(two, modeName + '-lobby-guest');
  await host.click('#again'); for (const p of [host, one, two]) await until(p, () => SUPPLY_GAME.state() === 'playing' && SUPPLY_TEAM.look().players.length === 3, p.label + ' starts');
  check(await two.evaluate(() => SUPPLY_TEAM.look().players.map(p => p.name).join()) === 'Laura,Sam,Kit b', 'names arrive, without anything odd in them'); return { all: [host, one, two], code };
}
async function pausing([host, one, two]) {
  await one.keyboard.press('p'); for (const p of [host, one, two]) await until(p, () => SUPPLY_GAME.state() === 'paused' && /paused the game for everyone/.test(document.getElementById('note').textContent), p.label + ' is paused when Sam pauses', 4000 + DELAY * 4);
  check(/^Sam paused/.test(await host.innerText('#note')) && /^You paused/.test(await one.innerText('#note')), 'and it says who did it'); await snap(two, 'paused'); await wait(500);
  const at = async () => Promise.all([host, one, two].map(p => p.evaluate(() => SUPPLY_TEAM.look().mine.tick))), a = await at(); await wait(1200); check((await at()).join() === a.join(), 'nobody’s map moves meanwhile');
  await two.click('#again'); for (const p of [host, one, two]) await until(p, () => SUPPLY_GAME.state() === 'playing', p.label + ' goes on when Kit says so', 4000 + DELAY * 4);
}
async function speeds([host, one, two]) {
  await host.keyboard.press('f'); await one.keyboard.press('f'); await wait(600 + DELAY * 4); check(await two.evaluate(() => SUPPLY_TEAM.look().speed) === 1, 'two of three wanting 2× isn’t enough'); await two.keyboard.press('f'); for (const p of [host, one, two]) await until(p, () => SUPPLY_TEAM.look().speed === 2, p.label + ' goes at 2× once everyone wants it');
}

async function team() {
  console.log('--- shared map'); const { all, code } = await meet('team', [null, null, [390, 844, true]]), [host, one, two] = all;
  const W = await host.evaluate(() => SUPPLY_TEAM.look().mine.W), H = 12, at = (x, y) => (y + H) * W + x, tap = (p, c) => p.evaluate(c => { const q = SUPPLY_GAME.at(c), v = document.getElementById('view'); ['pointerdown', 'pointerup'].forEach(t => v.dispatchEvent(new PointerEvent(t, { clientX: q[0], clientY: q[1], pointerId: 5, pointerType: 'mouse', bubbles: true }))); }, c);
  // Each builds a part of the first job, by the game's own buttons
  await tap(one, at(1, 10)); await until(one, () => /Timber camp/.test(document.getElementById('rows').textContent), 'a guest taps the forest'); await one.click('#rows .build'); for (const p of all) await until(p, c => (SUPPLY_TEAM.look().mine.buildings[c] || {}).kind === 'logging', p.label + ' sees Sam’s timber camp', 5000, at(1, 10));
  await tap(two, at(3, 7)); await until(two, () => /Sawmill/.test(document.getElementById('rows').textContent), 'the phone taps a plot'); await two.tap('#rows .build'); await until(host, c => (SUPPLY_TEAM.look().mine.buildings[c] || {}).kind === 'sawmill', 'the host sees the sawmill', 5000, at(3, 7));
  const road = (p, a, b) => p.evaluate(([a, b]) => { const s = SUPPLY_GAME.sim(); return !!s.draw([a].concat(s.trace(a, b)), false); }, [a, b]);
  check(await road(host, at(1, 10), at(3, 7)), 'the host draws a road'); check(await road(one, at(3, 7), at(5, 3)), 'a guest draws another'); await wait(500 + DELAY * 3);
  await one.evaluate(([a, b, c]) => { const s = SUPPLY_GAME.sim(); s.addTruck(a, b, 'timber'); s.addTruck(a, b, 'timber'); s.addTruck(b, c, 'plank'); }, [at(1, 10), at(3, 7), at(5, 3)]); await until(two, () => SUPPLY_TEAM.look().mine.trucks.length === 3, 'everyone has Sam’s 3 trucks'); await sync(all, 'all three maps are the same'); await snap(host, 'team-play'); await snap(two, 'team-play-phone');
  // Undo only takes back your own
  await host.keyboard.press('1'); await host.evaluate(() => 0); const links = () => host.evaluate(() => SUPPLY_TEAM.look().mine.links.filter(l => l).length), n0 = await links();
  await two.evaluate(([a, b]) => { const s = SUPPLY_GAME.sim(), v = document.getElementById('view'); document.getElementById('tool-road').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); const p = SUPPLY_GAME.at(a), q = SUPPLY_GAME.at(b), f = (t, x, y) => v.dispatchEvent(new PointerEvent(t, { clientX: x, clientY: y, pointerId: 9, pointerType: 'touch', bubbles: true })); f('pointerdown', p[0], p[1]); for (let i = 1; i <= 12; i++) f('pointermove', p[0] + (q[0] - p[0]) * i / 12, p[1] + (q[1] - p[1]) * i / 12); f('pointerup', q[0], q[1]); }, [at(5, 9), at(9, 9)]);
  await wait(600 + DELAY * 3); const n1 = await links(); check(n1 > n0, 'the phone draws a road by hand'); await road(host, at(7, 4), at(10, 4)); await wait(400 + DELAY * 3); const n2 = await links(); await two.tap('#undo'); await wait(600 + DELAY * 3); check(await links() === n0 + n2 - n1, 'and undo takes back only that one', [n0, n1, n2]);
  await sync(all, 'the maps still agree');
  // Pointing, and seeing where the others are
  await one.hover('#view', { position: { x: 500, y: 400 } }); await until(host, () => { const c = SUPPLY_TEAM.look().cursors[1]; return c && c.c >= 0; }, 'the host sees where Sam is'); await one.click('#crewbar .point'); await tap(one, at(6, 8)); await until(two, () => SUPPLY_TEAM.look().pings.some(p => p.n === 1), 'Sam points at something and Kit sees it'); await snap(two, 'team-ping-phone');
  await pausing(all); await speeds(all);
  // Lost messages, nonsense, and a map that has gone wrong
  await host.evaluate(() => window.lose('turn', 3)); await wait(2500); await sync(all, 'after lost messages they agree again'); one.expected = host.expected = true;
  await one.evaluate(() => { const l = SUPPLY_TEAM.look(), s = l.mine; [['build', ['site', 5]], ['draw', [[1, 2, 'x']]], ['draw', [[-1, 1e9]]], ['constructor', []], ['undo', [{ l: 4 }]], ['undo', [{ l: [[1, 2, 0]], o: [], b: [[5, 'site', 0]], g: [], h: [[1, 2, 'x', 9]], add: [], gone: [{ cells: [1, 2, 3], d: 9 }] }]], ['addTruck', [1, 2, '__proto__']], ['turn', ['a']]].forEach(c => l.room.send({ t: 'do', run: l.run, w: s.W, n: c[0], a: c[1] })); l.room.send({ t: 'world' }); l.room.send({ t: 'save', x: 5 }); l.room.send({ t: 'speed', run: l.run, n: 99 }); });
  await sync(all, 'nonsense changes nothing'); await two.evaluate(() => { SUPPLY_TEAM.look().mine.bonus += 5; }); await until(two, () => SUPPLY_TEAM.look().lost > 0, 'a map that went wrong is noticed', 20000); await wait(1500 + DELAY * 4); await sync(all, 'and put right'); const lost0 = await two.evaluate(() => SUPPLY_TEAM.look().lost);
  // A bot plays on through the host's own calls, over several projects, while the others watch their own maps keep up
  const src = fs.readFileSync(path.join(__dirname, 'auto.js'), 'utf8').replace(/^require\(.*\n/m, '').replace(/var SIM = require\([^)]*\), DATA = globalThis\.SUPPLY_DATA/, 'var SIM = window.SUPPLY_SIM, DATA = window.SUPPLY_DATA').replace(/if \(require\.main[\s\S]*$/, '');
  for (const p of all) await p.evaluate(() => SUPPLY_TEAM.faster());
  await host.evaluate(src => { const module = {}; new Function('module', src)(module); let stage = -1, hauls; window.BOT = setInterval(() => { const s = SUPPLY_TEAM.look().mine; if (SUPPLY_GAME.state() !== 'playing') return; try { if (s.stage !== stage) { hauls = module.exports.plan(s); stage = s.stage; } module.exports.share(s, hauls); } catch (e) { window.BOTERR = e.message; } }, 1500); }, src);
  await until(one, () => SUPPLY_TEAM.look().mine.tile() >= 1, 'together they finish a project', 600000); console.log('     bot: ' + await host.evaluate(() => { const s = SUPPLY_TEAM.look().mine; return (window.BOTERR || 'fine') + ' ' + s.stageNow().name + ' ' + JSON.stringify(s.buildings[s.site].stock) + s.hauls.filter(h => s.count(h)).map(h => s.buildings[h.from].kind + '>' + s.buildings[h.to].kind + ':' + s.count(h)).join(' ') + ' free ' + s.free(); })); await wait(3000); await sync(all, 'on new land the maps still agree'); await snap(one, 'team-tile'); await snap(two, 'team-tile-phone');
  const lost = await Promise.all([one, two].map(p => p.evaluate(() => SUPPLY_TEAM.look().lost))); check(lost[0] === 0 && lost[1] === lost0, 'and never went wrong by themselves: ' + lost); await host.evaluate(() => clearInterval(BOT));
  // Leaving and coming back
  await one.close(); await until(host, () => SUPPLY_GAME.state() === 'paused' && /Waiting for Sam/.test(document.getElementById('title').textContent), 'when Sam goes, everyone waits', 25000); await until(two, () => /Waiting for Sam/.test(document.getElementById('title').textContent), 'and Kit sees why'); await snap(two, 'team-waiting-phone');
  const back = await device('sam again', url + '#join-' + code); await until(back, () => SUPPLY_GAME.state() === 'playing' && SUPPLY_TEAM.look().mine.tile() >= 1, 'Sam comes back to the same map', 25000); await until(host, () => SUPPLY_GAME.state() === 'playing', 'and the game goes on by itself'); await sync([host, back, two], 'and the maps agree');
  const people = await host.evaluate(() => SUPPLY_TEAM.look().mine.people()); await host.keyboard.press('p'); await host.click('#leave'); await until(two, () => /lost|connection|ended/i.test(document.getElementById('note').textContent), 'when the host leaves, guests are told', 25000);
  await host.click('#host'); await until(host, () => !document.getElementById('old').hidden, 'the host can continue it later', 20000); await host.click('#again'); await until(host, n => SUPPLY_GAME.state() === 'playing' && SUPPLY_TEAM.look().mine.people() === n, 'and it’s as they left it', 9000, people);
  for (const p of [host, two, back]) await p.context().close();
}

async function near() {
  console.log('--- neighbors'); const { all, code } = await meet('near', [null, null, [844, 390, true]]), [host, one, two] = all;
  check((await Promise.all(all.map(p => p.evaluate(() => SUPPLY_TEAM.look().mine.region.id)))).join() === 'gorge-near,frost-near,bay-near', 'everyone has their own map'); for (const [p, n] of [[host, 'gorge'], [one, 'frost'], [two, 'bay-phone']]) await snap(p, 'near-' + n);
  // Bots build on all three
  const bot = fs.readFileSync(path.join(__dirname, 'near.js'), 'utf8'), plan = bot.slice(bot.indexOf('function plan'), bot.indexOf('function region')), auto = fs.readFileSync(path.join(__dirname, 'auto.js'), 'utf8'), share = auto.slice(auto.indexOf('function share'), auto.indexOf('module.exports ='));
  await Promise.all(all.map(p => p.evaluate(src => { const f = new Function('NEAR', 'B', src + '; return { plan: plan, share: share };')(SUPPLY_NEAR, SUPPLY_DATA.BUILDINGS); let key = '', hauls; window.BOT = setInterval(() => { const s = SUPPLY_TEAM.look().mine; if (!s || SUPPLY_GAME.state() !== 'playing') return; try { const k = s.stage + '/' + s.trade.rail; if (k !== key) { hauls = f.plan(s); key = k; } f.share(s, hauls.filter(h => s.takes(s.buildings[h.to], h.good))); } catch (e) { window.BOTERR = e.message; } }, 1000); }, plan + share)));
  await pausing(all); await speeds(all); for (const p of all) await p.keyboard.press('f'); await until(host, () => SUPPLY_TEAM.look().speed === 3, 'and at 3×');
  await until(host, () => SUPPLY_TEAM.look().mine.trade.got[1] > 0, 'planks from Sam reach the host', 120000); await until(two, () => SUPPLY_TEAM.look().mine.trade.got[0] > 0, 'and the host’s steel reaches Kit', 200000);
  // Asking, by the depot's own button
  await one.evaluate(() => { const s = SUPPLY_GAME.sim(), c = SUPPLY_NEAR.cell(s, 'glass'), q = SUPPLY_GAME.at(c), v = document.getElementById('view'); ['pointerdown', 'pointerup'].forEach(t => v.dispatchEvent(new PointerEvent(t, { clientX: q[0], clientY: q[1], pointerId: 5, pointerType: 'mouse', bubbles: true }))); }); await until(one, () => /Glass from Lantern Bay/.test(document.getElementById('tip').textContent), 'a depot says what it has'); await snap(one, 'near-depot');
  if (await one.evaluate(() => [...document.querySelectorAll('#rows .build')].some(b => /Ask for 20/.test(b.textContent)))) { await one.click('#rows .build'); await until(host, () => { const o = SUPPLY_TEAM.look().all[1]; return o && o.ask.glass; }, 'the others hear what Sam asked for'); await until(one, () => SUPPLY_TEAM.look().mine.trade.filled.glass > 0, 'and it’s brought', 240000); } else check(false, 'Sam can ask for glass');
  // Looking over the fence
  await host.click('#crewbar button:nth-child(2)'); await until(host, () => SUPPLY_GAME.sim().region.id === 'frost-near' && SUPPLY_TEAM.look().visiting.sim.trucks.length > 0, 'the host looks at Sam’s map'); const t0 = await host.evaluate(() => SUPPLY_TEAM.look().mine.tick); await wait(1500); await snap(host, 'near-visit'); check(await host.evaluate(() => { const s = SUPPLY_GAME.sim(), n = s.trucks.length; s.addTruck(0, 1, 'timber'); return s.trucks.length === n && s.build('sawmill', 0) === null; }), 'and can’t change it'); check(await host.evaluate(() => SUPPLY_TEAM.look().mine.tick) > t0 + 30, 'while their own trucks keep going');
  await host.click('#crewbar .point'); await host.mouse.click(600, 420); await until(one, () => SUPPLY_TEAM.look().pings.some(p => p.n === 0 && p.m === 1), 'and Sam sees them point at something'); await snap(one, 'near-ping'); await host.click('#crewbar .home'); await until(host, () => SUPPLY_GAME.sim().region.id === 'gorge-near', 'then goes back');
  await two.tap('#crewbar button:nth-child(1)'); await until(two, () => SUPPLY_GAME.sim().region.id === 'gorge-near', 'a guest can look too'); await wait(700); await snap(two, 'near-visit-phone'); await two.tap('#crewbar .home');
  // Someone leaves. Their trucks keep driving, and they come back to them
  const built = await two.evaluate(() => SUPPLY_TEAM.look().mine.hauls.length); await wait(7000); await two.close(); await until(host, () => /Waiting for Kit/.test(document.getElementById('title').textContent), 'when Kit goes, everyone waits', 25000); await one.click('#again'); await until(host, () => SUPPLY_GAME.state() === 'playing' && !!SUPPLY_TEAM.look().stand[2], 'they can go on without Kit'); const s0 = await host.evaluate(() => SUPPLY_TEAM.look().stand[2].tick); await wait(3000); check(await host.evaluate(() => SUPPLY_TEAM.look().stand[2].tick) > s0 + 60, 'and Kit’s trucks keep driving');
  const back = await device('kit again', url + '#join-' + code); await until(back, n => SUPPLY_GAME.state() === 'playing' && SUPPLY_TEAM.look().mine.region.id === 'bay-near' && SUPPLY_TEAM.look().mine.hauls.length >= n - 1, 'Kit comes back to the same map', 25000, built); check(await host.evaluate(() => !SUPPLY_TEAM.look().stand[2]), 'and has it to themselves');
  await until(back, () => { const l = SUPPLY_TEAM.look(); return l.known - l.mine.tick < 60; }, 'and has caught up');
  // The railway: skip ahead by finishing it on every map
  for (const p of [host, one, back]) await p.evaluate(() => { clearInterval(window.BOT); const s = SUPPLY_TEAM.look().mine, t = s.tile(); if (!t) while (!s.tile()) { const n = s.stageNow().needs, b = s.buildings[s.site]; Object.keys(n).forEach(g => { b.stock[g] = n[g]; s.made[g] += n[g]; }); s.work(b); } });
  for (const p of [host, one, back]) await until(p, () => SUPPLY_TEAM.look().mine.trade.rail === 1, p.label + ' can start the railway', 20000); await wait(3500); await snap(host, 'near-rail');
  for (const p of [host, one, back]) await p.evaluate(() => { const s = SUPPLY_TEAM.look().mine, b = s.buildings[SUPPLY_NEAR.cell(s, 'rail')]; Object.keys(b.needs).forEach(g => { b.stock[g] = b.needs[g]; }); }); for (const p of [host, one, back]) await until(p, () => SUPPLY_TEAM.look().mine.trade.won, p.label + ' hears the railway is running', 20000); await wait(500); await snap(host, 'near-won');
  check(await Promise.all([host, one].map(p => p.evaluate(() => window.BOTERR || ''))).then(e => !e.join('')), 'the bots had no trouble'); 
  const got = await host.evaluate(() => SUPPLY_TEAM.look().all.map(o => o.tile)); await wait(6500); await host.keyboard.press('p'); await host.click('#leave'); await host.click('#host'); await until(host, () => !document.getElementById('old').hidden, 'it can be continued', 20000); await host.click('#again'); await until(host, n => SUPPLY_GAME.state() === 'playing' && SUPPLY_TEAM.look().mine.tile() === n && SUPPLY_TEAM.look().mine.region.id === 'gorge-near', 'from where they were', 9000, got[0]);
}
(async function () {
  const web = http.createServer((q, r) => { const f = path.join(root, q.url.split(/[?#]/)[0].replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] || 'text/plain' }); r.end(d); }); });
  await new Promise(d => web.listen(+process.env.PORT || 0, d)); url = 'http://localhost:' + web.address().port + '/games/supply-line/together.html';
  if (!process.env.PLAY) require('peer').PeerServer({ port: PEER, host: '127.0.0.1', path: '/' });
  browser = await chromium.launch({ args: ['--disable-features=WebRtcHideLocalIpsWithMdns', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
  if (process.env.ONLY !== 'near') await team(); if (process.env.ONLY !== 'team') await near();
  console.log(bad ? bad + ' problems' : 'all ok'); await browser.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL', e.stack); process.exit(1); });
