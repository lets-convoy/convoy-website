// A crew plays a campsite level together: whoever starts Mind the Gap, the others join. node tests/crewplay.js [folder for pictures]
// Needs Playwright and `npm install peer`. With PUBLIC=1 it uses PeerJS's public service instead.
var http = require('http'), fs = require('fs'), path = require('path'), chromium = require('playwright').chromium;
var root = path.join(__dirname, '../../../..'), out = process.argv[2], real = !!process.env.PUBLIC, bad = 0, TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2' };
function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); }
(async function () {
  var web = http.createServer(function (q, r) { var f = path.join(root, q.url.split('?')[0].replace(/\/$/, '/index.html')); fs.readFile(f, function (e, d) { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] || 'text/plain' }); r.end(d); }); }).listen(0);
  var url = 'http://localhost:' + web.address().port + '/games/trail-crew/long/', port = +process.env.PEER || 9148;
  if (!real) require('peer').PeerServer({ port: port, host: '127.0.0.1', path: '/' });
  var b = await chromium.launch({ proxy: real && process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined, args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] });
  async function device(name, phone, at) {
    var c = await b.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1000, height: 640 }, hasTouch: !!phone, isMobile: !!phone }), p = await c.newPage();
    p.on('pageerror', function (e) { bad++; console.log('ERROR', name, e.stack); });
    p.on('console', function (m) { if (/skipped/.test(m.text())) { bad++; console.log('MESSAGE', name, m.text()); } });
    if (!real) await p.addInitScript(function (port) { window.CONVOY_ONLINE_SERVICE = { host: '127.0.0.1', port: port, path: '/', config: { iceServers: [] } }; }, port);
    await p.goto(at || url); return p;
  }
  async function until(what, f, ms) { for (var end = Date.now() + (ms || 15000); Date.now() < end;) { try { if (await f()) { console.log('ok   ' + what); return true; } } catch (e) {} await new Promise(function (r) { setTimeout(r, 60); }); } check(false, 'timed out: ' + what); return false; }
  async function snap(p, n) { if (out) await p.screenshot({ path: path.join(out, 'online-' + n + '.png') }); }
  // Money, cargo and trails, which every device must agree on.
  function facts(p) { return p.evaluate(function () { var w = CREW_GAME.world(); return JSON.stringify([w.money, w.up, w.left, w.photos, w.raw, w.ready, w.piles, w.trucks.map(function (t) { return [t.id, t.cargo]; }), w.count.made, w.count.sold]); }); }
  function whole(p) { return p.evaluate(function () { var w = CREW_GAME.world(); return w.tally().join() === w.count.made.join() && w.money === w.count.earned - w.count.spent; }); }
  function where(p, id) { return p.evaluate(function (id) { var t = CREW_GAME.world().truck(id); return t && [t.x, t.y, t.cargo.length, t.gas]; }, id); }

  var host = await device('host'); await host.click('#go'); await host.keyboard.press('KeyP'); await host.click('#together'); await host.click('#host');
  await until('host is ready', async function () { return /^[A-Z]{6}$/.test(await host.innerText('#code')); }, 25000);
  var one = await device('guest', true, url + '#join-' + await host.innerText('#code'));
  await until('the guest joins', async function () { return await one.evaluate(function () { return CREW_GAME.state() === 'playing' && CREW_GAME.me() === 2; }); });
  await host.click('#back');
  await host.evaluate(function () { var w = CREW_GAME.world(); w.reached = 3; w.enter(3); });
  await one.waitForTimeout(700);
  async function together(starter, other, id, level, names) {
    await host.evaluate(function (id) { var w = CREW_GAME.world(), p = CREW_MAP.photos.filter(function (p) { return p.id === 'falls'; })[0], t = w.truck(id); t.x = p.x; t.y = p.y; t.warp++; }, id);
    await starter.locator('#card button', { hasText: names }).click({ timeout: 8000 });
    function inside(p) { return p.frames()[p.frames().length - 1]; }
    function peek(p, f) { return inside(p).evaluate(f); }
    await until(level + ': the other player is taken into the same game', async function () {
      return await other.locator('#visit iframe').count() === 1 && (await peek(other, function () { var n = BAD_ROAD.peek().net; return !!n && !n.host && n.me > 0; })) && (await peek(starter, function () { return Object.keys(BAD_ROAD.peek().net.ids).length === 1; }));
    }, 30000);
    await peek(other, function () { document.getElementById('ready').click(); }); await until(level + ': they’re ready', function () { return peek(starter, function () { return !document.getElementById('online-start').disabled; }); });
    await peek(starter, function () { document.getElementById('online-start').click(); });
    await until(level + ': both are playing it', async function () { return (await peek(starter, function () { return !!BAD_ROAD.peek().game; })) && (await peek(other, function () { return !!BAD_ROAD.peek().game; })); });
    await snap(starter, level + '-starter'); await snap(other, level + '-joined');
    // Stand in for the rounds, on the starter's device only.
    for (var n = 1; n < 9 && await starter.locator('#visit iframe').count(); n++) {
      await peek(starter, function () { var g = window.FAKE || (window.FAKE = { trucks: [{ done: true, who: 1 }], kinds: ['person', 'person'] }); BAD_ROAD.peek = function () { return { state: 'scores', game: g, net: { host: true, code: 'BBBBBB' } }; }; g.round = (g.round || 0) + 1; }).catch(function () {});
      await starter.waitForTimeout(350);
      if (n === 1) await until(level + ': the count reaches the other player', async function () { return /^1 of/.test(await other.textContent('#visit-count')); });
    }
    await until(level + ': both get a picture', async function () { return await starter.locator('#visit.shown img').count() === 1 && await other.locator('#visit.shown img').count() === 1; }, 12000);
    for (var p of [starter, other]) await p.click('#visit button:has-text("Back to camp")');
    await host.waitForTimeout(600);
    check(await host.evaluate(function (l) { return CREW_GAME.world().found.falls === l; }, level) && await one.evaluate(function (l) { return CREW_GAME.world().found.falls === l; }, level), level + ': the campsite went up one level, once');
  }
  await together(one, host, 2, 1, 'Play Mind the Gap');
  await together(host, one, 1, 2, 'Play level 2');
  // Giving up takes everyone home.
  await host.locator('#card button', { hasText: 'Play level 3' }).click({ timeout: 8000 });
  await until('the guest joins again', async function () { return await one.locator('#visit iframe').count() === 1; });
  await host.click('#visit header button');
  await until('when the starter goes back, so does everyone', async function () { return await one.locator('#visit').count() === 0 && await one.evaluate(function () { return CREW_GAME.state() === 'playing' && CREW_GAME.world().found.falls === 2; }); });
  await b.close(); web.close(); console.log(bad ? bad + ' problems' : 'all ok'); process.exit(bad ? 1 : 0);
})();
