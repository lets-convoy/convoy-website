// Joining when the host comes and goes: node tests/joining.js. Needs Playwright and `npm install peer`, or PUBLIC=1.
var http = require('http'), fs = require('fs'), path = require('path'), chromium = require('playwright').chromium;
var root = path.join(__dirname, '../../..'), real = !!process.env.PUBLIC, bad = 0, release = 0, TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2' };
function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); }
(async function () {
  var web = http.createServer(function (q, r) { var f = path.join(root, q.url.split('?')[0].replace(/\/$/, '/index.html')); fs.readFile(f, function (e, d) { var v = +(/v=(\d+)/.exec(q.url) || [])[1]; if (release && /mind-the-gap.index/.test(f)) d = String(d).replace(/\?v=\d+/g, '?v=' + release); if (/mind-the-gap.game\.js/.test(f) && v > 900) d = String(d).replace(/version: \d+/, 'version: ' + v); r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] || 'text/plain' }); r.end(d); }); }).listen(0);
  var url = process.env.URL || 'http://localhost:' + web.address().port + '/games/mind-the-gap/', port = +process.env.PEER || 9124;
  if (!real) require('peer').PeerServer({ port: port, host: '127.0.0.1', path: '/' });
  var b = await chromium.launch({ proxy: real && process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined });
  async function device(at) {
    var p = await (await b.newContext()).newPage(); p.on('pageerror', function (e) { if (/Transition was skipped/.test(e.message)) return; bad++; console.log('ERROR', e.name, e.message, e.stack); });
    if (!real) await p.addInitScript(function (port) { window.CONVOY_ONLINE_SERVICE = { host: '127.0.0.1', port: port, path: '/', config: { iceServers: [] } }; }, port);
    // `away` cuts the line to the service and keeps it cut, as a phone does to a page in the background.
    await p.addInitScript(function () {
      var W = window.WebSocket, all = [], away = false, hidden = false;
      window.WebSocket = class extends W { constructor(u, q) { super(away ? 'ws://127.0.0.1:1/' : u, q); all.push(this);
        var told = 0; this.addEventListener('message', function (e) { if (/"EXPIRE"/.test(e.data) && told++) e.stopImmediatePropagation(); }); } }; // The public service only says it once.
      Object.defineProperty(document, 'hidden', { get: function () { return hidden; } });
      window.away = function (on) { away = hidden = on; if (on) all.forEach(function (s) { s.close(); }); document.dispatchEvent(new Event('visibilitychange')); };
    });
    await p.goto(at || url); return p;
  }
  var title = function (p) { return p.innerText('#online-title'); };
  async function until(p, words, what, ms) { var t = Date.now(); while (Date.now() - t < (ms || 15000)) { if ((await title(p)) === words) { check(true, what + ' (' + ((Date.now() - t) / 1000).toFixed(1) + ' s)'); return; } await p.waitForTimeout(50); } check(false, what + ': still "' + (await title(p)) + '", ' + (await p.innerText('#online-note'))); }
  var IN = 'You’re in', WAIT = 'Waiting for the host';
  var h = await device(); await h.click('#go-online'); await h.click('#host'); await until(h, 'Invite friends', 'the host is ready', 25000);
  var code = await h.innerText('#the-code'), link = url + '#join-' + code, seats = function () { return h.evaluate(function () { return window.BAD_ROAD.peek().net.seats.join(); }); };

  var early = await device(link); await until(early, IN, 'a friend joins');
  await h.evaluate(function () { window.away(true); });
  var one = await device(link); await until(one, WAIT, 'while the host is in another app, a friend waits');
  await one.waitForTimeout(real ? 24000 : 14000); check(await title(one) === WAIT, 'and keeps waiting');
  await h.evaluate(function () { window.away(false); }); await until(one, IN, 'and joins when the host is back', 9000);
  check(await title(early) === IN, 'the friend who was already in stayed in'); check(await seats() === 'person,person,person,off,off,off,off,off', 'the host sees both');

  await one.reload(); await until(one, IN, 'a friend who reloads gets back in');
  await h.reload(); await until(h, 'Invite friends', 'after the host’s page reloads, the lobby comes back');
  check(await h.innerText('#the-code') === code, 'with the same code');
  var two = await device(link); await until(two, IN, 'and the link still works');
  if (!process.env.URL) {
    // A new release that can't play with the old one, while the host and a friend sit in the lobby.
    await early.close(); await h.waitForTimeout(3100); release = 901;
    var fresh = await device(link); await until(fresh, IN, 'someone on a new version joins a host on the old one', 25000);
    await until(two, IN, 'and the friend already there comes too', 25000);
    var builds = await Promise.all([h, two, fresh].map(function (p) { return p.textContent('#refresh'); })); check(builds.every(function (t) { return /901/.test(t); }), 'everyone updated by themselves: ' + builds.join());
    check(await h.innerText('#the-code') === code, 'the host kept the same code'); check((await h.evaluate(function () { return window.CONVOY_NET.now.link(); })) === link, 'and the same link');
    release = 902; await fresh.click('#online-back'); await fresh.click('#refresh'); await fresh.waitForTimeout(600); check(/902/.test(await fresh.textContent('#refresh')), 'the button gets the latest version');
    release = 901;
  }
  await two.click('#online-back'); await two.reload(); check(await two.locator('#menu').isVisible(), 'Back really leaves');
  await h.click('#online-back'); await h.reload(); check(await h.locator('#menu').isVisible(), 'and so does the host’s');
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(function (e) { console.log(e); process.exit(1); });
