// Three devices play online over real WebRTC, introduced by a PeerJS server running here: node tests/online.js [folder for pictures]
// Needs Playwright and `npm install peer`. With PUBLIC=1 it uses PeerJS's public service instead.
// With PLAY=http://localhost:8099 it uses a play server from the convoy-scores repository running there, and RELAY=1 sends everything through its relay.
// LOSE=0.3 drops that share of the game's messages (lobby, state and reports).
var http = require('http'), fs = require('fs'), path = require('path'), chromium = require('playwright').chromium;
var root = path.join(__dirname, '../../..'), out = process.argv[2], real = !!(process.env.PUBLIC || process.env.PLAY), bad = 0, TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2' };
function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); }
function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
(async function () {
  var web = http.createServer(function (q, r) { var f = path.join(root, q.url.split('?')[0].replace(/\/$/, '/index.html')); fs.readFile(f, function (e, d) { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] || 'text/plain' }); r.end(d); }); }).listen(+process.env.PORT || 0);
  var url = 'http://localhost:' + web.address().port + '/games/last-light/', port = +process.env.PEER || 9125;
  if (!real) require('peer').PeerServer({ port: port, host: '127.0.0.1', path: '/' });
  var b = await chromium.launch({ proxy: process.env.PUBLIC && process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined, args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] });
  async function device(name, phone, at) {
    var c = await b.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 900, height: 600 }, hasTouch: !!phone, isMobile: !!phone }), p = await c.newPage();
    p.on('pageerror', function (e) { bad++; console.log('ERROR', name, e.stack); });
    p.on('console', function (m) { if (/skipped/.test(m.text())) { bad++; console.log('MESSAGE', name, m.text()); } });
    if (process.env.PLAY) await p.addInitScript(function (a) {
      window.CONVOY_PLAY_SERVER = a[0]; var RTC = window.RTCPeerConnection;
      if (a[1]) window.RTCPeerConnection = function (c) { return new RTC(Object.assign({}, c, { iceTransportPolicy: 'relay' })); };
    }, [process.env.PLAY, process.env.RELAY]);
    if (!real) await p.addInitScript(function (port) { window.CONVOY_ONLINE_SERVICE = { host: '127.0.0.1', port: port, path: '/', config: { iceServers: [] } }; }, port);
    if (process.env.LOSE) await p.addInitScript(function (share) { var send = window.RTCDataChannel.prototype.send; window.RTCDataChannel.prototype.send = function (d) { if (/"t":"(lobby|s|r)"/.test(new TextDecoder().decode(d)) && Math.random() < share) return; send.call(this, d); }; }, +process.env.LOSE);
    await p.goto(at || url); return p;
  }
  async function until(what, f, ms) { for (var end = Date.now() + (ms || 15000); Date.now() < end;) { try { if (await f()) { console.log('ok   ' + what); return true; } } catch (e) {} await sleep(80); } check(false, 'timed out: ' + what); return false; }
  async function snap(p, n) { if (out) await p.screenshot({ path: path.join(out, 'online-' + n + '.png') }); }
  var title = function (p) { return p.innerText('#party-title'); }, note = function (p) { return p.innerText('#party-note'); };
  function peek(p, f, a) { return p.evaluate(f, a); }
  function crew(p) { return peek(p, function () { var c = window.LIGHT_GAME_PARTY.crew(); if (!c) return null; return { seed: c.w.seed, night: c.w.night, phase: c.phase, score: c.w.score, done: c.w.delivered, cans: c.w.cans.map(function (o) { return o.taken ? 1 : 0; }).join(''), trucks: c.w.trucks.map(function (t) { return t.state + t.by; }).join(), players: c.players.map(function (q) { return { x: q.me.x, y: q.me.y, fuel: q.fuel, gone: q.gone, tow: q.towed.length, state: q.state, picks: q.picks }; }) }; }); }
  async function all(list, f) { return (await Promise.all(list.map(crew))).every(function (c) { return c && f(c); }); }
  // Puts a device's own truck somewhere, standing still.
  function go(p, i, x, y) { return peek(p, function (a) { var m = window.LIGHT_GAME_PARTY.crew().players[a[0]].me; m.x = a[1]; m.y = a[2]; m.vx = m.vy = m.speed = 0; }, [i, x, y]); }
  function thing(p, f) { return peek(p, f); }

  var host = await device('host'); await host.click('#online'); await snap(host, 'choose'); await host.click('#host');
  if (!await until('host is ready', function () { return host.innerText('#the-code').then(function (t) { return t.length === 6; }); }, 25000)) { console.log(await note(host)); await b.close(); process.exit(1); }
  var code = await host.innerText('#the-code');
  check(await peek(host, function () { return window.CONVOY_NET.now.link(); }) === url + '#join-' + code, 'the invite link has the code');
  var lost = await device('lost'); await lost.click('#online'); await lost.fill('#code', 'zzzzzz'); await lost.click('#join button');
  var pair = await Promise.all([device('link', false, url + '#join-' + code), device('phone', true)]), one = pair[0], two = pair[1];
  await until('the link joins', async function () { return (await title(one)) === 'You’re in'; }, 25000);
  await two.tap('#online'); await two.fill('#code', code.toLowerCase()); await two.tap('#join button');
  if (!await until('the phone joins by code', async function () { return (await title(two)) === 'You’re in'; }, 25000)) console.log('the phone says:', await note(two));
  await until('a wrong code says so', async function () { return /Waiting for the host/.test(await title(lost)); });
  await until('everyone sees three players', async function () { return (await Promise.all([host, one, two].map(function (p) { return p.locator('#drivers li').count(); }))).join() === '3,3,3'; });
  await snap(host, 'lobby'); await snap(two, 'lobby-phone');
  var devices = [host, one, two];
  // Every guest says they're ready, and then the host can start.
  async function ready(host, start, guests) { for (var k = 0; k < guests.length; k++) if ((await guests[k].innerText('#ready')) === 'Ready') await guests[k].click('#ready'); await host.waitForFunction(function (s) { return !document.querySelector(s).disabled; }, start); await host.click(start); }
  await ready(host, '#party-go', [one, two]);
  await until('everyone starts in the same desert', async function () { var l = await Promise.all(devices.map(crew)); return l.every(function (c) { return c && c.seed === l[0].seed && c.players.length === 3; }); }, 20000);
  await sleep(600); await snap(host, 'start'); await snap(two, 'start-phone');
  // Which seat the phone and the link guest got depends on who arrived first.
  var seat1 = await peek(one, function () { return window.LIGHT_GAME_PARTY.crew().players.filter(function (p) { return p.local; })[0].i; }), seat2 = 3 - seat1;

  await one.keyboard.down('KeyW'); await sleep(900); await one.keyboard.up('KeyW'); await sleep(700);
  // The truck is still rolling to a stop, so give the other screens a moment to catch up.
  var gap;
  await until('a guest’s truck is where the others see it', async function () {
    var at = await Promise.all(devices.map(crew));
    gap = Math.max.apply(null, [0, 2].map(function (i) { return Math.hypot(at[i].players[seat1].x - at[1].players[seat1].x, at[i].players[seat1].y - at[1].players[seat1].y); }));
    return gap < 25;
  });

  // A can taken by a guest is gone for everyone.
  var can = await thing(host, function () { var c = window.LIGHT_GAME_PARTY.crew().w.cans[0]; return { x: c.x, y: c.y }; });
  var fuel = (await crew(one)).players[seat1].fuel;
  await go(one, seat1, can.x, can.y);
  await until('everyone sees the can gone', function () { return all(devices, function (c) { return c.cans.charAt(0) === '1'; }); });
  await until('and the guest has the fuel', async function () { return (await crew(one)).players[seat1].fuel > fuel + 5 || fuel > 80; });

  // Both guests stop beside the same truck: one gets it.
  var t = await thing(host, function () { var t = window.LIGHT_GAME_PARTY.crew().w.trucks[0]; return { x: t.x, y: t.y }; });
  await go(one, seat1, t.x + 45, t.y); await go(two, seat2, t.x - 45, t.y);
  await until('one of them hooks it, and all agree who', async function () { var l = await Promise.all(devices.map(crew)); return /^towed[12]/.test(l[0].trucks) && l.every(function (c) { return c.trucks === l[0].trucks && c.players[1].tow + c.players[2].tow === 1; }); });
  await snap(one, 'hooked');
  var by = (await crew(host)).players[seat1].tow ? seat1 : seat2, puller = by === seat1 ? one : two, other = by === seat1 ? two : one;
  // Towed home: the score is everyone's, and the one who brought it picks.
  await go(puller, by, 0, -60);
  await until('everyone sees it home', function () { return all(devices, function (c) { return c.done === 1 && c.score > 10; }); });
  await until('the one who brought it chooses', async function () { return (await puller.locator('.vpicks button').count()) === 3 && (await other.locator('.vpicks button').count()) === 0; });
  await snap(puller, 'picks');
  await sleep(600);
  await puller.locator('.vpicks button').first().click();
  await until('everyone gets the upgrade', async function () { return (await Promise.all(devices.map(function (p) { return peek(p, function () { return Object.keys(window.LIGHT_GAME_PARTY.crew().w.levels).join(); }); }))).every(function (v, i, l) { return v && v === l[0]; }); });

  // Running dry, and a friend bringing fuel.
  await go(two, seat2, 1500, 900); await peek(two, function (i) { window.LIGHT_GAME_PARTY.crew().players[i].fuel = 0.05; }, seat2);
  await two.keyboard.down('KeyW'); await sleep(500); await two.keyboard.up('KeyW');
  await until('the others see them run dry', function () { return all([host, one], function (c) { return c.players[seat2].state === 'dry'; }); });
  await sleep(500);
  var dry = (await crew(two)).players[seat2];
  await snap(two, 'dry-phone');
  await go(one, seat1, dry.x + 60, dry.y);
  await until('a friend beside them shares fuel', async function () { var p = (await crew(two)).players[seat2]; return p.state === 'driving' && p.fuel > 10; });
  await snap(one, 'gift');

  // Pausing doesn't stop the others.
  await host.keyboard.press('KeyP');
  var t0 = await peek(one, function () { return window.LIGHT_GAME_PARTY.crew().players[0].fuel; });
  var t1 = await thing(host, function () { return window.LIGHT_GAME_PARTY.crew().w.time; }); await sleep(600);
  check(await thing(host, function () { return window.LIGHT_GAME_PARTY.crew().w.time; }) > t1 + 0.3, 'the night carries on while the host looks at the menu');
  await host.keyboard.press('KeyP');

  // Someone late.
  await lost.click('#party-back'); await lost.click('#online'); await lost.fill('#code', code); await lost.click('#join button');
  await until('a late joiner is told', async function () { return /already started/.test(await note(lost)); }, 20000);
  await lost.close();

  // A guest towing a truck reloads: the truck stays findable, and they get their seat back.
  var t2 = await thing(host, function () { var t = window.LIGHT_GAME_PARTY.crew().w.trucks[1]; return { x: t.x, y: t.y }; });
  await go(one, seat1, t2.x + 45, t2.y);
  await until('the link guest hooks another', async function () { return (await crew(host)).players[seat1].tow === 1; });
  var home = (await crew(one)).done;
  await one.reload();
  await until('their seat comes back', async function () { var c = await crew(one), h = await crew(host); return c && c.done === home && !h.players[seat1].gone && await peek(one, function (i) { var c = window.LIGHT_GAME_PARTY.crew(); return c.players[i].local; }, seat1); }, 30000);
  check((await crew(host)).trucks.split(',')[1] === 'stuck-1', 'what they were towing is out there again');

  // Someone leaves for good.
  await two.close();
  await until('the others carry on without them', async function () { return (await crew(host)).players[seat2].gone && (await crew(one)).players[seat2].gone; }, 30000);

  // The last trucks come home, and the host deals the next night.
  await peek(host, function () { var c = window.LIGHT_GAME_PARTY.crew(); c.w.delivered = 7; var t = c.w.trucks[2], m = c.players[0].me; t.state = 'towed'; t.by = 0; t.x = m.x; t.y = m.y; t.rope = 60; c.players[0].towed.push(t); });
  await until('the night is won for everyone', async function () { return (await title(host)) === 'Everyone’s home' && (await title(one)) === 'Everyone’s home'; }, 25000);
  await snap(host, 'won'); await snap(one, 'won-guest');
  await sleep(700); await host.click('#party-go');
  await until('the next night starts for both', function () { return all([host, one], function (c) { return c.night === 2 && c.done === 0; }); });

  await host.keyboard.press('Escape'); await host.click('#party-back');
  await until('the host leaving takes everyone back to the front page', async function () { return !/games/.test(one.url()) && await one.locator('#crew li').count() === 2; }, 30000);
  await snap(one, 'host-gone');
  console.log(bad ? bad + ' FAILED' : 'all passed'); await b.close(); process.exit(bad ? 1 : 0);
})();
