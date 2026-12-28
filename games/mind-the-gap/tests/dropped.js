// Lost messages, dead lines and reloads around the start of a game: node tests/dropped.js. Needs Playwright and `npm install peer`.
var http = require('http'), fs = require('fs'), path = require('path'), chromium = require('playwright').chromium;
var root = path.join(__dirname, '../../..'), bad = 0, TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2' }, PORT = +process.env.PEER || 9126;
function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); }
(async function () {
  var web = http.createServer(function (q, r) { var f = path.join(root, q.url.split('?')[0].replace(/\/$/, '/index.html')); fs.readFile(f, function (e, d) { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] || 'text/plain' }); r.end(d); }); }).listen(0);
  var url = 'http://localhost:' + web.address().port + '/games/mind-the-gap/'; require('peer').PeerServer({ port: PORT, host: '127.0.0.1', path: '/' });
  var b = await chromium.launch();
  async function device(at, tablet) {
    var p = await (await b.newContext(tablet ? { viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true } : {})).newPage(); p.on('pageerror', function (e) { bad++; console.log('ERROR', e.stack); });
    await p.addInitScript(function (port) {
      window.CONVOY_ONLINE_SERVICE = { host: '127.0.0.1', port: port, path: '/', config: { iceServers: [] } };
      // `deaden` makes every line open so far go quiet, without either end being told. `lose` drops messages of one type, once each.
      var send = RTCDataChannel.prototype.send, all = [], dead = [], losing = {};
      RTCDataChannel.prototype.send = function (d) { if (all.indexOf(this) < 0) all.push(this); if (dead.indexOf(this) >= 0) return; var t = (/"t":"(\w+)"/.exec(new TextDecoder().decode(d)) || [])[1]; if (losing[t] > 0) { losing[t]--; return; } send.call(this, d); };
      window.deaden = function () { dead = all.slice(); }; window.lose = function (t, n) { losing[t] = n; };
    }, PORT);
    await p.goto(at || url); return p;
  }
  function state(p) { return p.evaluate(function () { var k = window.BAD_ROAD.peek(); return k.state + ' ' + (k.game ? k.game.round + ' ' + k.game.kinds.join() : ''); }); }
  async function until(p, test, what, ms) { var t = Date.now(); while (Date.now() - t < (ms || 15000)) { if (await p.evaluate(test).catch(function () {})) { check(true, what + ' (' + ((Date.now() - t) / 1000).toFixed(1) + ' s)'); return; } await p.waitForTimeout(50); } check(false, what + ': ' + (await state(p)) + ' "' + (await p.innerText('#online-title')) + '" ' + (await p.textContent('#notice'))); }
  var IN = function () { return document.getElementById('online-title').textContent === 'You’re in'; }, PICKING = function () { return window.BAD_ROAD.peek().state === 'pick' && !document.getElementById('pick').hidden && document.getElementById('online').hidden; };
  async function party() {
    var h = await device(); await h.click('#go-online'); await h.click('#host'); await h.waitForFunction(function () { return document.getElementById('the-code').textContent.length === 6; }, null, { timeout: 20000 });
    var g = await device(url + '#join-' + (await h.innerText('#the-code')), true); await g.waitForFunction(IN, null, { timeout: 15000 }); return [h, g];
  }
  // Every guest says they're ready, and then the host can start.
  async function ready(host, start, guests) { for (var k = 0; k < guests.length; k++) if ((await guests[k].innerText('#ready')) === 'Ready') await guests[k].click('#ready'); await host.waitForFunction(function (s) { return !document.querySelector(s).disabled; }, start); await host.click(start); }
  async function lost() {
    var p = await party(), h = p[0], g = p[1];
    await h.evaluate(function () { window.lose('begin', 1); window.lose('round', 1); }); await ready(h, '#online-start', [g]);
    await until(g, PICKING, 'the start of the game gets lost, and the tablet still gets in', 6000);
    await h.waitForTimeout(3000); check(await h.evaluate(function () { var k = window.BAD_ROAD.peek(); return k.state !== 'pick' || k.game.here[1] === 1; }), 'the host knows they’re in');
    await h.close(); await g.close();
  }
  async function dead() {
    var p = await party(), h = p[0], g = p[1];
    await g.click('#ready'); await h.waitForFunction(function () { return !document.getElementById('online-start').disabled; });
    await h.evaluate(function () { window.deaden(); }); await g.evaluate(function () { window.deaden(); });
    await h.click('#online-start'); await until(g, PICKING, 'the line dies in the lobby and the host starts, and the tablet still gets in', 40000);
    check(await h.evaluate(function () { return window.BAD_ROAD.peek().net.seats.join(); }) === 'person,person,computer,off', 'in their own seat');
    await h.close(); await g.close();
  }
  async function reload() {
    var p = await party(), h = p[0], g = p[1];
    await ready(h, '#online-start', [g]); await until(g, PICKING, 'a normal start');
    await g.reload(); await until(g, PICKING, 'reloading while picking gets you back at once');
    check(await g.evaluate(function () { return window.BAD_ROAD.peek().net.me; }) === 1, 'in the same seat');
    var hurry = function () { window.HURRY = setInterval(function () { var k = window.BAD_ROAD.peek(), g = k.game; if (!g) return; if (k.state === 'pick' || k.state === 'place') g.left = Math.min(g.left, 0.3); if (k.state === 'drive') g.limit = Math.min(g.limit, 1); var n = document.getElementById('next'); if (k.state === 'scores' && window.GO && !n.disabled) n.click(); }, 50); };
    await h.evaluate(hurry); await h.waitForFunction(function () { return /ready|drive/.test(window.BAD_ROAD.peek().state); }, null, { timeout: 30000 });
    await g.reload(); await until(g, function () { return /back in/.test(document.getElementById('online-title').textContent); }, 'reloading while driving says to wait');
    await h.waitForFunction(function () { return window.BAD_ROAD.peek().state === 'scores'; }, null, { timeout: 30000 }); await h.evaluate(function () { clearInterval(window.HURRY); }); await h.waitForTimeout(700); await h.click('#next');
    await until(g, PICKING, 'and the next round brings you back'); check(/person,person/.test(await state(h)) && (await g.evaluate(function () { return window.BAD_ROAD.peek().game.round; })) === 2, 'in round 2, driving your own truck');
    var stranger = await device(url + '#join-' + (await h.evaluate(function () { return window.BAD_ROAD.peek().net.code; }))); await until(stranger, function () { return /already started/.test(document.getElementById('online-note').textContent); }, 'strangers still can’t join halfway');
  }
  await Promise.all([lost(), dead()]); await reload();
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(function (e) { console.log(e); process.exit(1); });
