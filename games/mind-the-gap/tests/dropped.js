// Lost messages, dead lines, reloads and frozen pages around the start of a game: node tests/dropped.js. Needs Playwright and `npm install peer`.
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
    check(await h.evaluate(function () { return window.BAD_ROAD.peek().net.seats.join(); }) === 'person,person,computer,off,off,off,off,off', 'in their own seat');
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
    await blownUp(h, g);
    var stranger = await device(url + '#join-' + (await h.evaluate(function () { return window.BAD_ROAD.peek().net.code; }))); await until(stranger, function () { return /already started/.test(document.getElementById('online-note').textContent); }, 'strangers still can’t join halfway');
  }
  // A debugger stops the page's scripts, so nothing is sent or answered until it's let go.
  async function freeze(p, ms) {
    var cdp = await p.context().newCDPSession(p); await cdp.send('Debugger.enable'); await cdp.send('Debugger.pause');
    p.evaluate(function () { return 1; }).catch(function () {}); // Something to stop on.
    await new Promise(function (done) { setTimeout(done, ms); }); await cdp.send('Debugger.resume'); await cdp.send('Debugger.disable'); await cdp.detach();
  }
  async function frozen(who, ms) {
    var p = await party(), h = p[0], g = p[1], name = who ? 'guest' : 'host';
    await ready(h, '#online-start', [g]); await until(g, PICKING, name + ' freezes: a normal start');
    await freeze(p[who], ms); await h.waitForTimeout(6000); // Time for whatever was dropped to show.
    await until(h, function () { var k = window.BAD_ROAD.peek(); return k.net.seats.join() === 'person,person,computer,off,off,off,off,off' && Object.keys(k.net.ids).join() === '1'; }, 'the ' + name + ' was frozen ' + ms / 1000 + ' s, and the friend is back in their seat', 30000);
    await until(g, function () { var k = window.BAD_ROAD.peek(), t = document.getElementById('online-title').textContent; return k.net && k.net.me === 1 && (!!k.game || /back in/.test(t)); }, 'without pressing anything', 30000);
    await h.close(); await g.close();
  }
  async function leaves() {
    var p = await party(), h = p[0], g = p[1];
    await ready(h, '#online-start', [g]); await until(g, PICKING, 'a game to leave');
    await h.click('#pause'); await h.click('#quit');
    await g.waitForURL(function (u) { return !/games/.test(u.pathname); }, { timeout: 8000 }); check(true, 'the host leaves on purpose, and the friend goes along to the front page');
    await h.close(); await g.close();
  }
  // Someone who came back must number new pieces as the host does, or dynamite misses them on their screen.
  async function blownUp(h, g) {
    await h.evaluate(function () { window.HURRY = setInterval(function () { var k = window.BAD_ROAD.peek(); if (k.state === 'pick') k.game.left = Math.min(k.game.left, 0.3); }, 50); });
    var PLACING = function () { return window.BAD_ROAD.peek().state === 'place'; };
    await h.waitForFunction(PLACING, null, { timeout: 30000 }); await g.waitForFunction(PLACING); await h.evaluate(function () { clearInterval(window.HURRY); });
    function hold(who, kind, x, y) { return Promise.all([h, g].map(function (p) { return p.evaluate(function (a) { var o = window.BAD_ROAD.peek().game.hands.filter(function (o) { return o.who === a[0]; })[0]; o.kind = a[1]; o.x = a[2]; o.y = a[3]; o.turn = 0; }, [who, kind, x, y]); })); }
    var LOG = function () { return window.BAD_ROAD.peek().game.pieces.some(function (p) { return p.kind === 'log' && p.x === 7 && p.y === 5; }); }, GONE = function () { return !window.BAD_ROAD.peek().game.pieces.some(function (p) { return p.kind === 'log' && p.x === 7 && p.y === 5; }); };
    await hold(1, 'log', 7, 5); await g.keyboard.press('Space'); await until(h, LOG, 'a friend builds a log by the start'); await until(g, LOG, 'and sees it');
    await hold(0, 'blast', 8, 4); await h.keyboard.press('Space'); await until(h, GONE, 'the host blows it up');
    await until(g, GONE, 'and it’s gone for the friend too', 3000);
    function pieces(p) { return p.evaluate(function () { return window.BAD_ROAD.peek().game.pieces.map(function (q) { return [q.id, q.kind, q.x, q.y].join(); }).join(' '); }); }
    var a = await pieces(h), c = await pieces(g); check(a === c, 'both have the same trail, numbered alike' + (a === c ? '' : ': ' + a + ' / ' + c));
  }
  await Promise.all([lost(), dead()]); await reload();
  await frozen(0, 8000); await frozen(0, 25000); await frozen(0, 75000); await frozen(1, 25000); await leaves();
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(function (e) { console.log(e); process.exit(1); });
