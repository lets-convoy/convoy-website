// Three devices play together over real WebRTC, introduced by a PeerJS server running here: node tests/online.js [folder for pictures]
// Needs Playwright and `npm install peer`. With PUBLIC=1 it uses PeerJS's public service instead.
// With PLAY=http://localhost:8099 it uses a play server from the convoy-scores repository running there, and RELAY=1 sends everything through its relay.
var http = require('http'), fs = require('fs'), path = require('path'), chromium = require('playwright').chromium;
var root = path.join(__dirname, '../../../..'), out = process.argv[2], real = !!(process.env.PUBLIC || process.env.PLAY), bad = 0, TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2' };
function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); }
(async function () {
  var web = http.createServer(function (q, r) { var f = path.join(root, q.url.split('?')[0].replace(/\/$/, '/index.html')); fs.readFile(f, function (e, d) { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] || 'text/plain' }); r.end(d); }); }).listen(+process.env.PORT || 0);
  var url = 'http://localhost:' + web.address().port + '/games/trail-crew/long/', port = +process.env.PEER || 9147;
  if (!real) require('peer').PeerServer({ port: port, host: '127.0.0.1', path: '/' });
  var b = await chromium.launch({ proxy: process.env.PUBLIC && process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined, args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] });
  async function device(name, phone, at) {
    var c = await b.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1000, height: 640 }, hasTouch: !!phone, isMobile: !!phone }), p = await c.newPage();
    p.on('pageerror', function (e) { bad++; console.log('ERROR', name, e.stack); });
    p.on('console', function (m) { if (/skipped/.test(m.text())) { bad++; console.log('MESSAGE', name, m.text()); } });
    if (process.env.PLAY) await p.addInitScript(function (a) {
      window.CONVOY_PLAY_SERVER = a[0]; var RTC = window.RTCPeerConnection;
      if (a[1]) window.RTCPeerConnection = function (c) { return new RTC(Object.assign({}, c, { iceTransportPolicy: 'relay' })); };
    }, [process.env.PLAY, process.env.RELAY]);
    if (!real) await p.addInitScript(function (port) { window.CONVOY_ONLINE_SERVICE = { host: '127.0.0.1', port: port, path: '/', config: { iceServers: [] } }; }, port);
    await p.goto(at || url); return p;
  }
  async function until(what, f, ms) { for (var end = Date.now() + (ms || 15000); Date.now() < end;) { try { if (await f()) { console.log('ok   ' + what); return true; } } catch (e) {} await new Promise(function (r) { setTimeout(r, 60); }); } check(false, 'timed out: ' + what); return false; }
  async function snap(p, n) { if (out) await p.screenshot({ path: path.join(out, 'online-' + n + '.png') }); }
  // Money, cargo and trails, which every device must agree on.
  function facts(p) { return p.evaluate(function () { var w = CREW_GAME.world(); return JSON.stringify([w.money, w.up, w.left, w.photos, w.raw, w.ready, w.piles, w.trucks.map(function (t) { return [t.id, t.cargo]; }), w.count.made, w.count.sold]); }); }
  function whole(p) { return p.evaluate(function () { var w = CREW_GAME.world(); return w.tally().join() === w.count.made.join() && w.money === w.count.earned - w.count.spent; }); }
  function where(p, id) { return p.evaluate(function (id) { var t = CREW_GAME.world().truck(id); return t && [t.x, t.y, t.cargo.length, t.gas]; }, id); }

  var host = await device('host'); await host.click('#go'); await host.keyboard.press('KeyP'); await host.click('#together'); await snap(host, 'choose'); await host.click('#host');
  if (!await until('host is ready', async function () { return /^[A-Z]{6}$/.test(await host.innerText('#code')); }, 25000)) { console.log(await host.innerText('#note')); await b.close(); process.exit(1); }
  var code = await host.innerText('#code'), link = await host.evaluate(function () { return window.CONVOY_NET.now.link(); });
  check(link === url + '#join-' + code, 'the invite link has the code'); await snap(host, 'invite');
  var one = await device('link', false, link), two = await device('phone', true);
  await until('the link joins straight in', async function () { return await one.evaluate(function () { return CREW_GAME.state() === 'playing' && CREW_GAME.me() === 2; }); });
  await two.click('#together'); await two.fill('#join-code', code.toLowerCase()); await two.click('#join button');
  await until('the phone joins with the code', async function () { return await two.evaluate(function () { return CREW_GAME.me() === 3 && CREW_GAME.state() === 'playing'; }); });
  check(await host.locator('#crew li').count() === 3, 'the host sees a crew of three'); await snap(host, 'crew');
  await host.click('#back');

  // The first guest drives out and breaks up the first tree; everyone sees it go.
  await one.keyboard.down('KeyW');
  await one.waitForSelector('#work:not([hidden])', { timeout: 25000 }); await one.keyboard.up('KeyW');
  // Guest and host both see work happen as the guest presses.
  async function labor(p, done) { for (var i = 0; i < 200 && !await done(); i++) { await p.keyboard.press('Space'); await p.waitForTimeout(300); } }
  await host.evaluate(function () { CREW_GAME.world().left[0] = 1; });
  await labor(one, function () { return host.evaluate(function () { return CREW_GAME.world().cleared === 1; }); });
  await until('a guest drives, and the host sees it move', async function () { var p = await where(host, 2); return p[1] < -9; });
  await until('a guest clears a blockage', async function () { return await host.evaluate(function () { return CREW_GAME.world().cleared === 1; }); }, 25000); 
  await until('everyone sees the trail open', async function () { return (await two.evaluate(function () { return CREW_GAME.world().cleared; })) === 1 && (await one.evaluate(function () { return CREW_GAME.world().cleared; })) === 1; });
  await labor(one, async function () { return (await where(one, 2))[2] > 0; });
  await until('the guest has the logs', async function () { return (await where(one, 2))[2] > 0; });
  var g = await Promise.all([where(host, 2), where(one, 2)]); check(Math.hypot(g[0][0] - g[1][0], g[0][1] - g[1][1]) < 0.5, 'both show the truck in the same place');

  // The host parks beside it, and the load is handed over with the button.
  await host.evaluate(function () { var w = CREW_GAME.world(), a = w.truck(1), t = w.truck(2); a.x = t.x; a.y = t.y + 0.4; });
  await one.waitForSelector('#card button'); await snap(one, 'give'); check(/Hand over/.test(await one.innerText('#card')), 'the guest is offered a hand-over');
  await one.click('#card button'); await until('the load moves to the host’s truck', async function () { var a = await where(host, 1), t = await where(host, 2); return a[2] === 1 && t[2] === 0; });
  check(await whole(host), 'nothing lost or doubled'); await until('the guest’s own copy agrees', async function () { return (await facts(host)) === (await facts(one)); });

  // It sells, and a guest buys something for everybody.
  await host.evaluate(function () { var t = CREW_GAME.world().truck(1); t.x = CREW_MAP.spots.yard[0]; t.y = CREW_MAP.spots.yard[1]; var w = CREW_GAME.world(); w.earn(20000); w.up.unload = 1; w.up.splitter = 4; w.up.stand = 4; w.changed(); });
  await until('the load is sold', async function () { return await host.evaluate(function () { return CREW_GAME.world().count.sold[0] === 1; }); }, 25000);
  var garage = await two.evaluate(function () { return CREW_MAP.spots.garage; });
  await host.evaluate(function (s) { var t = CREW_GAME.world().truck(3); t.x = s[0]; t.y = s[1]; t.warp++; }, garage);
  await two.waitForSelector('#card button.buy'); await snap(two, 'garage-phone'); await two.locator('#card button.buy').first().tap();
  await until('a guest’s purchase reaches everyone', async function () { return (await one.evaluate(function () { return CREW_GAME.world().up.bed; })) === 1 && (await host.evaluate(function () { return CREW_GAME.world().up.bed; })) === 1; });
  // Two presses at once can only be paid for once.
  await host.evaluate(function () { var w = CREW_GAME.world(); w.pay(w.money - 3000); });
  await Promise.all([two.evaluate(function () { window.CONVOY_NET.now.send({ t: 'do', a: 'buy', x: 'tank' }); }), two.evaluate(function () { window.CONVOY_NET.now.send({ t: 'do', a: 'buy', x: 'tools' }); window.CONVOY_NET.now.send({ t: 'do', a: 'buy', x: 'engine' }); })]);
  await two.waitForTimeout(500); check(await whole(host) && await host.evaluate(function () { var u = CREW_GAME.world().up; return u.tank + u.tools + u.engine === 1; }), 'the till can’t be spent twice');

  // A campground opened by a guest is open for everyone.
  await host.evaluate(function () { var w = CREW_GAME.world(), c = CREW_MAP.photos[0], t = w.truck(3); t.x = c.x; t.y = c.y; t.warp++; });
  await two.waitForTimeout(600); await two.evaluate(function () { window.CONVOY_NET.now.send({ t: 'do', a: 'unlock', x: 'elk' }); });
  await until('a guest can open a campsite for everyone', async function () { return (await one.evaluate(function () { return CREW_GAME.world().found.elk === 1; })) && (await host.evaluate(function () { return CREW_GAME.world().found.elk === 1; })); });

  // The connection drops in the middle of a hand-over.
  await host.evaluate(function () { var w = CREW_GAME.world(), a = w.truck(1), t = w.truck(2), p = CREW_MAP.along(0, 14); [a, t].forEach(function (o) { o.x = p.x; o.y = p.y; o.warp++; o.gas = 60; }); for (var i = 0; i < 8; i++) { t.cargo.push(i % 2); w.count.made[i % 2]++; } });
  await one.waitForTimeout(500); await one.evaluate(function () { window.CONVOY_NET.now.send({ t: 'do', a: 'give' }); }); await one.waitForTimeout(330); await one.context().close();
  await until('the host notices', async function () { return !(await where(host, 2)); }, 25000); check(await whole(host), 'a connection lost halfway through a hand-over loses nothing');
  await host.evaluate(function () { CREW_GAME.world().up.grab = 1; CREW_GAME.world().changed(); });
  await until('the host can pick up what was left', async function () { return await host.evaluate(function () { var w = CREW_GAME.world(); return w.truck(1).cargo.length === w.stats.bed; }); }); await snap(host, 'dropped');
  one = await device('back', false, link); await until('someone can come back', async function () { return await one.evaluate(function () { return CREW_GAME.me() === 2 && CREW_GAME.state() === 'playing'; }); });

  // Everyone drives about for a while, and every copy still agrees.
  var keys = ['KeyW', 'KeyA', 'KeyS', 'KeyD'];
  await Promise.all([host, one].map(async function (p, n) { for (var i = 0; i < 24; i++) { var k = keys[(i * 7 + n * 3 + (i >> 2)) % 4]; await p.keyboard.down(k); await p.waitForTimeout(260); await p.keyboard.up(k); } }));
  await host.waitForTimeout(700); check(await whole(host), 'the host’s sums still add up');
  var apart = await Promise.all([where(host, 2), where(one, 2)]); check(Math.hypot(apart[0][0] - apart[1][0], apart[0][1] - apart[1][1]) < 0.5, 'positions still agree'); await snap(one, 'three');

  // The host reloads. Their world is saved, without the guests' trucks, and guests are told.
  var had = await host.evaluate(function () { return CREW_GAME.world().count.earned; }); await host.reload();
  check(await host.evaluate(function () { var w = CREW_GAME.world(); return w.trucks.length === 1 && w.tally().join() === w.count.made.join(); }) && had === await host.evaluate(function () { return CREW_GAME.world().count.earned; }), 'the host’s game is saved, whole');
  await until('guests are told', async function () { return /Lost the host|Waiting for the host/.test(await one.innerText('#note')); }, 25000); await snap(one, 'lost');
  await until('and they’re back in when the host’s page is', async function () { return await one.evaluate(function () { return CREW_GAME.world().trucks.length >= 2; }) && await host.evaluate(function () { return CREW_GAME.world().trucks.length >= 2; }); }, 30000);
  await host.close(); await until('a host who is gone for good is waited for', async function () { return await one.locator('#back').isVisible(); }, 30000);
  await one.click('#back'); check(await one.evaluate(function () { return CREW_GAME.state() === 'menu' && CREW_GAME.world().count.earned === 0; }), 'and go back to their own game, untouched');
  console.log(bad ? bad + ' problems' : 'all ok'); await b.close(); process.exit(bad ? 1 : 0);
})();
