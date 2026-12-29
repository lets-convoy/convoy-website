// Three devices play online over real WebRTC, introduced by a PeerJS server running here: node tests/online.js [folder for pictures]
// Needs Playwright and `npm install peer`. With PUBLIC=1 it uses PeerJS's public service instead.
// With PLAY=http://localhost:8099 it uses a play server from the convoy-scores repository running there, and RELAY=1 sends everything through its relay.
var http = require('http'), fs = require('fs'), path = require('path'), chromium = require('playwright').chromium;
var root = path.join(__dirname, '../../..'), out = process.argv[2], real = !!(process.env.PUBLIC || process.env.PLAY), bad = 0, TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2' };
function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); }
(async function () {
  var web = http.createServer(function (q, r) { var f = path.join(root, q.url.split('?')[0].replace(/\/$/, '/index.html')); fs.readFile(f, function (e, d) { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] || 'text/plain' }); r.end(d); }); }).listen(+process.env.PORT || 0);
  var url = 'http://localhost:' + web.address().port + '/games/mind-the-gap/', port = +process.env.PEER || 9123, service;
  if (!real) service = require('peer').PeerServer({ port: port, host: '127.0.0.1', path: '/' });
  var b = await chromium.launch({ proxy: process.env.PUBLIC && process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined, args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] });
  async function device(name, phone, at) {
    var c = await b.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1100, height: 640 }, hasTouch: !!phone, isMobile: !!phone }), p = await c.newPage();
    p.label = name; p.phone = phone;
    p.on('pageerror', function (e) { bad++; console.log('ERROR', name, e.stack); });
    p.on('console', function (m) { if (process.env.PUBLIC && m.type() === 'error') console.log('console', name, m.text()); if (/skipped/.test(m.text())) { bad++; console.log('MESSAGE', name, m.text()); } });
    if (process.env.PLAY) await p.addInitScript(function (a) {
      window.CONVOY_PLAY_SERVER = a[0]; var RTC = window.RTCPeerConnection;
      if (a[1]) window.RTCPeerConnection = function (c) { return new RTC(Object.assign({}, c, { iceTransportPolicy: 'relay' })); };
    }, [process.env.PLAY, process.env.RELAY]);
    if (!real) await p.addInitScript(function (port) { window.CONVOY_ONLINE_SERVICE = { host: '127.0.0.1', port: port, path: '/', config: { iceServers: [] } }; }, port);
    await p.goto(at || url); return p;
  }
  var peek = function (p, f) { return p.evaluate(f); }, state = function (p) { return p.evaluate(function () { return window.BAD_ROAD.peek().state; }); };
  async function until(what, f, ms) { for (var end = Date.now() + (ms || 15000); Date.now() < end;) { if (await f()) { console.log('ok   ' + what); return true; } await new Promise(function (r) { setTimeout(r, 60); }); } check(false, 'timed out: ' + what); return false; }
  async function snap(p, n) { if (out) await p.screenshot({ path: path.join(out, 'online-' + n + '.png') }); }

  var host = await device('host'); await host.click('#go-online'); await snap(host, 'choose'); await host.click('#host');
  if (!await until('host is ready', function () { return host.locator('#the-code').innerText().then(function (t) { return t.length === 6; }); }, 25000)) { console.log(await host.innerText('#online-note')); await b.close(); process.exit(1); }
  var code = await host.innerText('#the-code'), link = await peek(host, function () { return window.CONVOY_NET.now.link(); });
  check(link === url + '#join-' + code, 'the invite link has the code: ' + link);
  var lost = await device('lost'); await lost.click('#go-online'); await lost.fill('#code', 'zzzzzz'); await lost.click('#join button');
  var pair = await Promise.all([device('link', false, link), device('phone', true)]), one = pair[0], two = pair[1];
  await until('the link joins', async function () { return (await one.innerText('#online-title')) === 'You’re in'; });
  await two.tap('#go-online'); await two.fill('#code', code.toLowerCase()); await two.tap('#join button');
  if (!await until('the phone joins', async function () { return (await two.innerText('#online-title')) === 'You’re in'; }, 25000)) console.log('the phone says:', await two.innerText('#online-note'));
  await until('a wrong code says so', async function () { return /Waiting for the host/.test(await lost.innerText('#online-title')); });
  check(await peek(host, function () { return window.BAD_ROAD.peek().net.seats.join(); }) === 'person,person,person,off,off,off,off,off', 'the host sees both guests');
  await host.locator('#crew .role').nth(3).click();
  // Choosing trucks: the link guest takes a plum pickup, the phone tries for plum too, and a computer gives up sage.
  var looks = function (p) { return peek(p, function () { return JSON.stringify(window.BAD_ROAD_DRAW.NAMES.slice(0, 4)) + window.BAD_ROAD.peek().net.looks.slice(0, 4).map(function (l) { return l[0]; }).join(''); }); };
  await two.locator('#crew .look').nth(2).tap();
  await one.locator('#crew .look').nth(1).click(); await one.click('#paints-4'); await until('a guest gets plum', async function () { return /Plum/.test(await looks(two)); }); await one.click('#cars-2');
  check(await two.locator('#paints-4').isDisabled() && await two.locator('#garage').isVisible(), 'plum is taken for the others, and their garage stays open'); await snap(two, 'garage-phone');
  await peek(two, function () { window.CONVOY_NET.now.send({ t: 'look', car: 2, paint: 4 }); }); // As if both pressed at once.
  await until('the same truck in another color is fine', async function () { return (await looks(host)) === '["Rust","Plum","Ochre","Sage"]0223'; });
  await two.tap('#paints-3'); await until('a computer gives up its color', async function () { return (await looks(host)) === '["Rust","Plum","Sage","Ochre"]0223'; });
  await until('all three agree on trucks', async function () { var l = await Promise.all([host, one, two].map(looks)); return l[0] === l[1] && l[1] === l[2]; });
  check(await one.locator('#crew .look').nth(0).isDisabled(), 'guests can only change their own truck'); await one.click('#garage-done'); await two.tap('#garage-done');
   await snap(host, 'lobby'); await snap(two, 'lobby-phone');
  await host.locator('#lobby .stage button').last().click(); await host.locator('#lobby .stage button').last().click();
  await until('guests see the host’s stage', async function () { return (await one.innerText('#lobby .stage b')) === 'Snowfields' && (await two.innerText('#lobby .stage b')) === 'Snowfields'; });
  check(await one.locator('#lobby .stage button:visible').count() === 0, 'only the host can change it');
  // Every guest says they're ready, and then the host can start.
  async function ready(host, start, guests) { for (var k = 0; k < guests.length; k++) if ((await guests[k].innerText('#ready')) === 'Ready') await guests[k].click('#ready'); await host.waitForFunction(function (s) { return !document.querySelector(s).disabled; }, start); await host.click(start); }
  await ready(host, '#online-start', [one, two]);
  await until('everyone is on that stage', async function () { return (await Promise.all([host, one, two].map(function (p) { return peek(p, function () { var g = window.BAD_ROAD.peek().game; return g && g.world.trail.name; }); }))).every(function (n) { return n === 'Snowfields'; }); });
  var all = [host, one, two];
  await until('everyone starts', async function () { return (await Promise.all(all.map(state))).every(function (s) { return s === 'pick'; }); });
  await lost.click('#online-back'); await lost.fill('#code', code); await lost.click('#join button');
  await until('a late joiner is told', async function () { return /already started/.test(await lost.innerText('#online-note')); });
  await lost.close();

  // Counts the horns each device plays. A guest honks in the first round, and everybody should hear that truck's horn.
  for (var q of all) await peek(q, function () { var was = window.BAD_ROAD_SOUND.honk; window.HONKS = []; window.BAD_ROAD_SOUND.honk = function (car, near) { window.HONKS.push(car); was(car, near); }; });
  var heard = (async function () {
    await until('the first countdown', async function () { return /ready|drive/.test(await state(one)); }, 60000); await one.keyboard.press('KeyH');
    await until('everyone hears a guest’s horn, once', async function () { return (await Promise.all(all.map(function (p) { return peek(p, function () { return window.HONKS.join(); }); }))).every(function (h) { return h === '2'; }); });
  })();

  // Plays one device until its scores come up.
  async function play(p, round, quits, idle) {
    for (var end = Date.now() + 45000, down = false, n = 0; Date.now() < end; n++) {
      var v = await peek(p, function () { var k = window.BAD_ROAD.peek(), g = k.game, me = k.net && k.net.me; if (!g) return { s: k.state }; var h = (g.hands || []).filter(function (o) { return o.who === me; })[0], t = g.trucks[g.seats.indexOf(me)]; return { s: k.state, round: g.round, turn: g.queue && g.queue[0] === me, h: h && !h.done && !h.asked, ok: h && h.fit && h.fit.ok, x: t && t.x, over: t && (t.done || t.dead) }; });
      if (v.s === 'scores' && v.round === round) break;
      if (v.s === 'pick' && v.turn) { if (p.phone) await p.locator('#offers button:not([disabled])').first().tap({ timeout: 800 }).catch(function () {}); else await p.keyboard.press('Space'); }
      else if (v.s === 'place' && v.h && idle) { await host.waitForTimeout(300); await peek(host, function () { var k = window.BAD_ROAD.peek(); if (k.state === 'place') k.game.left = Math.min(k.game.left, 0.2); }); }
      else if (v.s === 'place' && v.h) {
        if (p.phone) { if (v.ok) await p.locator('#put').tap({ timeout: 800 }).catch(function () {}); else await peek(p, function () { var k = window.BAD_ROAD.peek(), h = k.game.hands.filter(function (o) { return o.who === k.net.me; })[0]; h.x = 8 + Math.random() * 26; h.y = 8; h.fit = window.BAD_ROAD_PIECES.fit(k.game.world.trail, k.game.pieces, h.kind, h.x, h.y, h.turn); }); }
        else await p.keyboard.press(v.ok && n % 2 ? 'Space' : ['KeyD', 'KeyD', 'KeyW', 'KeyA'][Math.floor(Math.random() * 4)]);
      } else if (v.s === 'drive' && !v.over) {
        if (quits) { await p.close(); return; }
        if (!p.phone) { if (!down) { down = true; await p.keyboard.down('KeyD'); } if ([400, 860, 1190].some(function (e) { return v.x > e - 60 && v.x < e + 20; })) { await p.keyboard.down('Space'); await p.waitForTimeout(330); await p.keyboard.up('Space'); } }
        else { await peek(p, function () { document.getElementById('steer').dispatchEvent(new PointerEvent('pointerdown', { clientX: 300, pointerId: 5 })); }); }
      }
      await p.waitForTimeout(50);
    }
    if (down) await p.keyboard.up('KeyD');
  }
  var gaps = [], watching = true;
  // While they drive, compare where each device shows the first guest's truck with where that guest has it.
  var watch = (async function () { var shot = 0; while (watching) { try { var r = await Promise.all([host, one].map(function (p) { return peek(p, function () { var k = window.BAD_ROAD.peek(), t = k.game && k.state === 'drive' && k.game.trucks[1]; return t && !t.dead && !t.done && t.x > 130 ? [t.x, t.y] : null; }); })); if (r[0] && r[1]) { gaps.push(Math.hypot(r[0][0] - r[1][0], r[0][1] - r[1][1])); if (++shot === 4) { await snap(host, 'drive'); await snap(two, 'drive-phone'); } } } catch (e) {} await new Promise(function (r) { setTimeout(r, 40); }); } })();
  var facts = function (p) { return peek(p, function () { var g = window.BAD_ROAD.peek().game; return JSON.stringify([g.round, g.points, g.pieces, document.getElementById('bars').innerText.replace(' (you)', '')]); }); };
  await Promise.all(all.map(function (p) { return play(p, 1); }));
  watching = false; await watch; await heard;
  var f = await Promise.all(all.map(facts)); check(f[0] === f[1] && f[1] === f[2], 'round 1 is the same on all three'); if (f[0] !== f[1] || f[1] !== f[2]) console.log(f.join('\n'));
  gaps.sort(function (a, b) { return a - b; }); check(gaps.length > 3 && gaps[gaps.length >> 1] < 120, 'trucks match between devices: middle gap ' + Math.round(gaps[gaps.length >> 1]) + ' of 1920 over ' + gaps.length + ' looks');
  await snap(one, 'scores'); check(await one.locator('#next').isDisabled(), 'guests wait for the host after a round');
  await host.waitForTimeout(700); await host.click('#next');
  await Promise.all([play(host, 2), play(one, 2, true), play(two, 2, false, true)]);
  check(await state(two) === 'scores', 'a guest who never places does not hold up the round');
  f = await Promise.all([host, two].map(facts)); check(f[0] === f[1], 'round 2 is the same after a guest closed their page'); if (f[0] !== f[1]) console.log(f.join('\n'));
  check(/Plum: (left|Trapped)/.test(await host.innerText('#bars')), 'the scores say who left'); check(await peek(host, function () { return window.BAD_ROAD.peek().game.kinds[1]; }) === 'computer', 'a computer took over');
  await host.close();
  // A closed page can't be told from a reloading one, so the guest keeps trying until they give up.
  await until('the guest tries to get back to a host who has gone', async function () { return (await two.innerText('#online-title')) === 'Reconnecting'; }, 20000);
  await snap(two, 'lost-phone'); await two.click('#online-back'); check(await two.locator('#choose').isVisible(), 'and can give up and start again');
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(function (e) { console.log(e); process.exit(1); });
