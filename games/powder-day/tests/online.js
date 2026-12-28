// Devices play online over real WebRTC, introduced by a PeerJS server running here: node tests/online.js [folder for pictures]
// Needs Playwright and `npm install peer`. With PUBLIC=1 it uses PeerJS's public service instead.
// With PLAY=http://localhost:8099 it uses a play server from the convoy-scores repository running there, and RELAY=1 sends everything through its relay.
// FIVE=1 plays a game with five people. Set PORT=8123 to match the server's ORIGINS.
var http = require('http'), fs = require('fs'), path = require('path'), chromium = require('playwright').chromium;
var root = path.join(__dirname, '../../..'), out = process.argv[2], real = !!(process.env.PUBLIC || process.env.PLAY), bad = 0, TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', png: 'image/png' };
function check(ok, words, more) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words + (ok || more === undefined ? '' : ' ' + JSON.stringify(more))); }
function nap(ms) { return new Promise(function (go) { setTimeout(go, ms); }); }
(async function () {
  var web = http.createServer(function (q, r) { var f = path.join(root, q.url.split('?')[0].replace(/\/$/, '/index.html')); fs.readFile(f, function (e, d) { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] || 'text/plain' }); r.end(d); }); }).listen(+process.env.PORT || 0);
  var url = 'http://localhost:' + web.address().port + '/games/powder-day/', port = +process.env.PEER || 9131, service;
  if (!real) service = require('peer').PeerServer({ port: port, host: '127.0.0.1', path: '/' });
  var b = await chromium.launch({ proxy: process.env.PUBLIC && process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined, args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] });
  var SIZES = { desk: [1100, 700], phone: [390, 844, true], small: [320, 568, true], wide: [568, 320, true], tablet: [1024, 768, true] };
  async function device(label, size, at) {
    var z = SIZES[size || 'desk'], c = await b.newContext({ viewport: { width: z[0], height: z[1] }, hasTouch: !!z[2], isMobile: !!z[2] }), p = await c.newPage();
    p.label = label; p.phone = !!z[2];
    p.on('pageerror', function (e) { bad++; console.log('ERROR', label, e.stack); });
    p.on('console', function (m) { if (/skipped|went wrong/.test(m.text())) { bad++; console.log('MESSAGE', label, m.text()); } });
    if (process.env.PLAY) await p.addInitScript(function (a) {
      window.CONVOY_PLAY_SERVER = a[0]; var RTC = window.RTCPeerConnection;
      if (a[1]) window.RTCPeerConnection = function (c) { return new RTC(Object.assign({}, c, { iceTransportPolicy: 'relay' })); };
    }, [process.env.PLAY, process.env.RELAY]);
    // `lose` drops messages of one type, once each.
    await p.addInitScript(function (a) {
      if (!a[1]) window.CONVOY_ONLINE_SERVICE = { host: '127.0.0.1', port: a[0], path: '/', config: { iceServers: [] } };
      var send = RTCDataChannel.prototype.send, losing = {};
      RTCDataChannel.prototype.send = function (d) { var t = (/"t":"(\w+)"/.exec(new TextDecoder().decode(d)) || [])[1]; if (losing[t] > 0) { losing[t]--; return; } send.call(this, d); };
      window.lose = function (t, n) { losing[t] = n; };
    }, [port, real]);
    await p.goto(at || url); return p;
  }
  function peek(p) { return p.evaluate(function () { var g = POWDER_GAME, m = g.match, h = g.heat, n = g.net; return { state: g.state, title: document.getElementById('title').textContent, note: document.getElementById('note').textContent, me: m && m.me, points: m && m.players.map(function (x) { return x.points; }), looks: m ? m.players.map(function (x) { return x.look; }) : n && n.seats.map(function (s) { return s.look; }), cpu: m && m.players.map(function (x) { return x.cpu; }), others: h && Object.keys(h.others).length, ph: n && n.game && n.game.ph }; }); }
  async function until(what, f, ms) { for (var end = Date.now() + (ms || 15000); Date.now() < end;) { try { if (await f()) { console.log('ok   ' + what); return true; } } catch (e) {} await nap(100); } check(false, 'timed out: ' + what); return false; }
  async function snap(p, n) { if (out) await p.screenshot({ path: path.join(out, 'online-' + n + '.png') }); }
  async function press(p, sel) { if (p.phone) await p.tap(sel); else await p.click(sel); }
  var title = function (p) { return p.locator('#title').innerText(); };
  var is = function (p, t) { return async function () { return (await title(p)) === t; }; };
  var everyone = function (list, f) { return async function () { return (await Promise.all(list.map(peek))).every(f); }; };

  var five = !!process.env.FIVE;
  var host = await device('host');
  await press(host, '#online'); check(/internet address/.test(await host.innerText('#note')), 'the address warning comes before connecting'); await snap(host, 'choose');
  await nap(500); await press(host, '#next');
  if (!await until('host is ready', function () { return host.locator('#the-code').innerText({ timeout: 500 }).then(function (t) { return t.length === 6; }); }, 25000)) { console.log(await host.innerText('#note')); await b.close(); process.exit(1); }
  var code = await host.innerText('#the-code'), link = await host.evaluate(function () { return window.CONVOY_NET.now.link(); });
  check(link === url + '#join-' + code, 'the invite link has the code: ' + link);

  var lost = await device('lost'); await press(lost, '#online'); await lost.fill('#code', 'zzzzzz'); await press(lost, '#join button');
  var one = await device('link', 'phone', link); await snap(one, 'invited');
  check(/internet address/.test(await one.innerText('#note')), 'an invite link asks before connecting'); await nap(500); await press(one, '#next');
  await until('the link joins', is(one, 'You’re in'), 25000);
  var two = await device('typed', 'small'); await press(two, '#online'); await snap(two, 'choose-small'); await two.fill('#code', code.toLowerCase()); await press(two, '#join button');
  await until('typing the code joins', is(two, 'You’re in'), 25000);
  var guests = [one, two];
  if (five) {
    for (var size of ['wide', 'tablet']) { var more = await device(size, size); await press(more, '#online'); await more.fill('#code', code); await press(more, '#join button'); await until(size + ' joins', is(more, 'You’re in'), 25000); guests.push(more); }
  }
  await until('a wrong code says it is waiting', async function () { return (await title(lost)) === 'Waiting for the host'; }, 20000);
  var all = [host].concat(guests);
  // Everyone picks the same skier as the host. The host settles it.
  await press(two, '.face'); await nap(400); await press(one, '.face'); await nap(1500);
  var lobbies = await Promise.all(all.map(function (p) { return p.evaluate(function () { return [].map.call(document.querySelectorAll('#body .row b'), function (e) { return e.textContent; }).join(); }); }));
  check(lobbies.every(function (l) { return l === lobbies[0]; }), 'the lobby is the same everywhere', lobbies);
  var taken = lobbies[0].split(',').filter(function (n) { return n !== 'Empty seat'; }); check(new Set(taken).size === taken.length, 'no two skiers look the same', taken);
  await snap(host, 'lobby'); await snap(two, 'lobby-small'); await snap(one, 'lobby-phone'); if (five) { await snap(guests[2], 'lobby-wide'); }

  // Every guest says they're ready, and then the host can start.
  async function ready(host, guests) { for (var g of guests) if ((await g.innerText('#ready')) === 'Ready') await press(g, '#ready'); await host.waitForFunction(function () { return !document.getElementById('next').disabled; }); await press(host, '#next'); }
  // The start gets lost once, and the next repeat makes up for it.
  await host.evaluate(function () { lose('state', 1); });
  await ready(host, guests);
  await until('everyone is building', everyone(all, function (s) { return s.state === 'build'; }));
  var late = await device('late'); await press(late, '#online'); await late.fill('#code', code); await press(late, '#join button');
  await until('a late joiner is told', async function () { return (five ? /game is full/ : /already started/).test(await late.innerText('#note')); }, 20000);
  await late.close(); await lost.close();
  await snap(one, 'build-phone');
  // Guests finish building; one of their runs gets lost on the way the first time.
  await one.evaluate(function () { lose('course', 1); });
  for (var g of guests) await g.evaluate(function () { document.getElementById('done').click(); });
  await until('a guest who is done waits for the host', async function () { return /Still building/.test(await two.innerText('#note')); });
  await snap(two, 'waiting-small');
  await host.evaluate(function () { document.getElementById('done').click(); });
  await until('everyone skis at once', everyone(all, function (s) { return s.state === 'ski'; }));
  await nap(4500);
  // Steer a little so the skiers spread out.
  await host.keyboard.down('KeyA'); await nap(300); await host.keyboard.up('KeyA');
  await until('everyone sees the others', everyone(all, function (s) { return s.others === (five ? 4 : 2); }), 8000);
  await nap(2500); await snap(host, 'ski'); await snap(one, 'ski-phone'); await snap(two, 'ski-small');
  // How far apart one device shows a guest from where that guest has them.
  var gaps = [];
  for (var i = 0; i < 12; i++) {
    var r = await Promise.all([host, one].map(function (p) { return p.evaluate(function () { var h = POWDER_GAME.heat; return h && { mine: h.run.skiers[0].y, seen: h.others[1] && h.others[1].y }; }); }));
    if (r[0] && r[1] && r[0].seen !== undefined && r[1].mine < 400) gaps.push(Math.abs(r[0].seen - r[1].mine));
    await nap(200);
  }
  gaps.sort(function (a, b) { return a - b; }); check(gaps.length > 3 && gaps[gaps.length >> 1] < 8, 'skiers match between devices: middle gap ' + (gaps[gaps.length >> 1] || 0).toFixed(1) + ' m');
  // Pausing doesn't stop anyone, and a finish gets lost once.
  await two.evaluate(function () { lose('fin', 1); });
  var before = (await one.evaluate(function () { return POWDER_GAME.heat.run.time; }));
  await host.keyboard.press('KeyP'); await nap(800);
  check(await host.evaluate(function () { return POWDER_GAME.state; }) === 'paused' && await one.evaluate(function () { return POWDER_GAME.heat.run.time; }) > before + 0.4, 'the host pausing stops nobody');
  await host.keyboard.press('KeyP');
  await until('the scores come up for everyone', everyone(all, function (s) { return s.state === 'results'; }), 110000);
  async function facts(p) { return p.evaluate(function () { return JSON.stringify([POWDER_GAME.match.players.map(function (x) { return x.points; }), [].map.call(document.querySelectorAll('#body .points'), function (e) { return e.textContent; })]); }); }
  var f = await Promise.all(all.map(facts)); check(f.every(function (x) { return x === f[0]; }), 'results match on every screen', f);
  await snap(host, 'results'); await snap(two, 'results-small');
  check(!await two.locator('#next').isVisible(), 'guests wait for the host after a run');

  // A guest reloads in the middle of a run and gets the same seat back.
  await nap(700); await press(host, '#next');
  await until('the second run starts', everyone(all, function (s) { return s.state === 'ski'; }));
  var seat = (await peek(one)).me;
  await nap(3000); await one.reload();
  await until('a guest who reloads is back in', async function () { var s = await peek(one); return s.me === seat && (s.title === 'You’re back in' || s.state === 'results'); }, 30000);
  await until('the scores for that run', everyone(all, function (s) { return s.state === 'results'; }), 110000);
  check((await peek(host)).cpu[seat] === false, 'and is a person again');
  await nap(700); await press(host, '#next');
  await until('and skis the next run', everyone(all, function (s) { return s.state === 'ski'; }), 20000);

  // A guest leaves for good: a computer takes over, and the game gets to the end without waiting on them.
  await nap(3500); await two.close(); all.splice(all.indexOf(two), 1); guests.splice(guests.indexOf(two), 1);
  var goneSeat = 2;
  await until('a computer takes over', async function () { return (await peek(host)).cpu[goneSeat] === true; }, 70000);
  // Hurry the rest along: skiers jump near the finish, and the host presses on.
  async function hurry(p) { await p.evaluate(function () { window.HURRY = setInterval(function () { var g = POWDER_GAME; if (g.state === 'build') document.getElementById('done').click(); var h = g.heat; if (g.state === 'ski' && h && h.count <= 0 && h.run.time > 16) h.run.skiers.forEach(function (s) { if (!s.done) s.y = Math.max(s.y, 419); }); var n = document.getElementById('next'); if (g.net && g.net.host && g.state === 'results' && n.offsetWidth && !n.disabled) n.click(); }, 300); }); }
  for (var p of all) await hurry(p);
  await until('the game gets to the end', everyone(all, function (s) { return s.state === 'over'; }), 600000);
  f = await Promise.all(all.map(facts)); check(f.every(function (x) { return x === f[0]; }), 'the final scores match', f);
  await snap(host, 'over'); await snap(one, 'over-phone');
  for (p of all) await p.evaluate(function () { clearInterval(window.HURRY); });
  await nap(600); await press(host, '#next');
  await until('Play again brings everyone back to the lobby', everyone(all, function (s) { return s.state === 'lobby'; }));
  await host.close();
  await until('the guest is told the host has gone', async function () { return /host was lost|No game|Waiting for the host/.test((await one.innerText('#note')) + (await title(one))); }, 30000);
  // Losing the host in the middle of a game, too: they may be on their way to another one.
  var h2 = await device('host2'); await press(h2, '#online'); await nap(500); await press(h2, '#next');
  await until('a second game', function () { return h2.locator('#the-code').innerText({ timeout: 500 }).then(function (t) { return t.length === 6; }); }, 25000);
  var g2 = await device('guest2', 'wide'); await press(g2, '#online'); await g2.fill('#code', await h2.innerText('#the-code')); await press(g2, '#join button');
  await until('joins', is(g2, 'You’re in'), 25000); await nap(600); await ready(h2, [g2]);
  await until('building', everyone([h2, g2], function (s) { return s.state === 'build'; }));
  await h2.close();
  await until('losing the host mid-game says to wait', async function () { return (await title(g2)) === 'Waiting for the host'; }, 30000);
  await snap(g2, 'lost-wide');
  await b.close(); web.close(); console.log(bad ? bad + ' wrong' : 'all fine'); process.exit(bad ? 1 : 0);
})().catch(function (e) { console.log(e); process.exit(1); });
