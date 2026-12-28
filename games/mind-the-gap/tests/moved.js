// The old address, from when this was Bad Road: node tests/moved.js [folder of the old site]. Needs Playwright and `npm install peer`.
// With a copy of the whole site from before the move, it also checks that a page left open on it moves over by itself.
var http = require('http'), fs = require('fs'), path = require('path'), chromium = require('playwright').chromium;
var now = path.join(__dirname, '../../..'), old = process.argv[2], root = now, bad = 0, TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', png: 'image/png' };
function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); }
(async function () {
  var web = http.createServer(function (q, r) { var f = path.join(root, q.url.split('?')[0].replace(/\/$/, '/index.html')); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) { r.writeHead(301, { location: q.url + '/' }); r.end(); return; } fs.readFile(f, function (e, d) { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] || 'text/plain' }); r.end(d); }); }).listen(0);
  var site = 'http://localhost:' + web.address().port + '/', port = +process.env.PEER || 9128; require('peer').PeerServer({ port: port, host: '127.0.0.1', path: '/' });
  var b = await chromium.launch();
  async function device(at, size) {
    var p = await (await b.newContext({ viewport: size || { width: 1280, height: 720 } })).newPage(); p.on('pageerror', function (e) { bad++; console.log('ERROR', e.stack); });
    await p.addInitScript(function (port) { window.CONVOY_ONLINE_SERVICE = { host: '127.0.0.1', port: port, path: '/', config: { iceServers: [] } }; }, port);
    await p.goto(at); return p;
  }
  function there(p) { return p.waitForURL(/\/games\/mind-the-gap\//, { timeout: 15000 }).then(function () { return true; }, function () { return false; }); }
  function joined(p) { return p.waitForFunction(function () { return document.getElementById('online-title').textContent === 'You’re in'; }, null, { timeout: 20000 }).then(function () { return true; }, function () { return false; }); }
  async function hosting(p) { await p.click('#go-online'); await p.click('#host'); await p.waitForFunction(function () { return document.getElementById('the-code').textContent.length === 6; }, null, { timeout: 20000 }); return p.innerText('#the-code'); }

  if (old) {
    root = old; var left = await device(site + 'games/bad-road/'), host = await device(site + 'games/bad-road/');
    await left.evaluate(function () { localStorage['bad-road-trucks'] = '[[1,2],[0,1],[2,0],[3,3]]'; }); await left.reload();
    var before = await left.innerText('#drivers'), oldCode = await hosting(host); root = now;
    await left.waitForTimeout(31000); await left.evaluate(function () { document.dispatchEvent(new Event('visibilitychange')); });
    check(await there(left), 'a page left open on the old game moves over'); await left.waitForSelector('#drivers b'); check(await left.innerText('#drivers') === before, 'with its trucks as they were');
    var mixed = await device(site + 'games/bad-road/#join-' + oldCode); check(await joined(mixed), 'someone on the new game joins a host still on the old one');
  }
  var h = await device(site + 'games/mind-the-gap/'), code = await hosting(h);
  check((await h.evaluate(function () { return window.CONVOY_NET.now.link(); })) === site + 'games/mind-the-gap/#join-' + code, 'invites use the new address');
  var g = await device(site + 'games/bad-road/#join-' + code, { width: 390, height: 844 }); check(await there(g) && await joined(g), 'an old invite link still joins the game');
  var plain = await device(site + 'games/bad-road'); check(await there(plain) && await plain.innerText('h1') === 'Mind the Gap' && await plain.title() === 'Mind the Gap', 'the old address leads to the new game');
  var sizes = [[320, 568], [390, 844], [844, 390], [1280, 720]];
  for (var i = 0; i < sizes.length; i++) {
    var p = await device(site + 'games/mind-the-gap/', { width: sizes[i][0], height: sizes[i][1] }), fits = await p.evaluate(function () { var h = document.querySelector('h1'), r = document.createRange(); r.selectNodeContents(h); return { lines: Math.round(h.offsetHeight / parseFloat(getComputedStyle(h).lineHeight)), wide: document.documentElement.scrollWidth <= innerWidth, start: document.getElementById('start').getBoundingClientRect().bottom <= innerHeight || document.getElementById('menu').scrollHeight > document.getElementById('menu').clientHeight || document.documentElement.scrollHeight > innerHeight, words: r.getBoundingClientRect().width <= h.clientWidth + 1 }; });
    check(fits.lines === 1 && fits.wide && fits.start && fits.words, 'the title fits at ' + sizes[i].join(' × ') + ' ' + JSON.stringify(fits)); if (process.env.OUT) await p.screenshot({ path: process.env.OUT + '/title' + sizes[i][0] + '.png' });
    await p.goto(site); await p.waitForSelector('a[href*="mind-the-gap"]'); check(await p.evaluate(function () { return document.documentElement.scrollWidth <= innerWidth; }), 'and so does the front page'); if (process.env.OUT) { await p.locator('a[href*="mind-the-gap"]').first().scrollIntoViewIfNeeded(); await p.waitForTimeout(400); await p.screenshot({ path: process.env.OUT + '/front' + sizes[i][0] + '.png' }); }
  }
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(function (e) { console.log(e); process.exit(1); });
