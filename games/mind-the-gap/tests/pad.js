// Plays with pretend controllers: node tests/pad.js [folder for pictures] [alone|two|phone|online]
// The online part needs `npm install peer`.
var chromium = require('playwright').chromium, path = require('path'), out = process.argv[2], bad = 0;
var url = 'file://' + path.join(__dirname, '..', 'index.html'), XBOX = 'Xbox Wireless Controller (Vendor: 045e)', SONY = 'DualSense Wireless Controller (Vendor: 054c)', NIN = 'Pro Controller (Vendor: 057e)';
function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); }
async function open(b, size, touch, seats, at, port) {
  var p = await (await b.newContext({ viewport: { width: size[0], height: size[1] }, hasTouch: touch, isMobile: touch })).newPage();
  p.on('pageerror', function (e) { bad++; console.log('ERROR', e.stack); });
  await p.addInitScript(function (seats) {
    if (!localStorage['bad-road-drivers']) localStorage['bad-road-drivers'] = JSON.stringify(seats);
    window.PADS = []; navigator.getGamepads = function () { return window.PADS; };
    window.plug = function (i, id) { var g = { id: id, index: i, connected: true, mapping: 'standard', axes: [0.1, -0.12, 0, 0], buttons: [] }; for (var n = 0; n < 17; n++) g.buttons.push({ pressed: false, value: 0 }); PADS[i] = g; };
  }, seats);
  if (port) await p.addInitScript(function (port) { window.CONVOY_ONLINE_SERVICE = { host: '127.0.0.1', port: port, path: '/', config: { iceServers: [] } }; }, port);
  await p.goto(at || url); await p.waitForTimeout(300);
  var t = { p: p,
    plug: async function (i, id) { await p.evaluate(function (a) { plug(a[0], a[1]); }, [i, id]); await p.waitForTimeout(80); },
    pull: async function (i) { await p.evaluate(function (i) { PADS[i] = null; }, i); await p.waitForTimeout(100); },
    set: function (i, n, on) { return p.evaluate(function (a) { PADS[a[0]].buttons[a[1]].pressed = a[2]; }, [i, n, on]); },
    hit: async function (i, n) { await t.set(i, n, true); await p.waitForTimeout(60); await t.set(i, n, false); await p.waitForTimeout(60); },
    lean: function (i, x, y) { return p.evaluate(function (a) { PADS[a[0]].axes = [a[1], a[2], 0, 0]; }, [i, x, y]); },
    flick: async function (i, x, y) { await t.lean(i, x, y); await p.waitForTimeout(70); await t.lean(i, 0, 0); await p.waitForTimeout(70); },
    at: function () { return p.evaluate(function () { return document.activeElement.id || document.activeElement.className || document.activeElement.tagName; }); },
    go: async function (i, id) { for (var tries = 0; tries < 12 && await t.at() !== id; tries++) await t.flick(i, 0, 1); for (tries = 0; tries < 6 && await t.at() !== id; tries++) await t.flick(i, 1, 0); return await t.at() === id; },
    peek: function () { return p.evaluate(function () { var s = BAD_ROAD.peek(), g = s.game; return { state: s.state, paused: s.paused, round: g && g.round, queue: g && g.queue, over: g && g.over, points: g && g.points, together: g && g.together, seats: g && g.seats, hands: g && g.hands.map(function (h) { return { who: h.who, x: h.x, y: h.y, turn: h.turn, done: h.done, ok: h.fit && h.fit.ok, kind: h.kind }; }), trucks: g && g.trucks.map(function (t) { return t && { x: t.x, y: t.y, vx: t.vx, dead: t.dead, done: t.done }; }) }; }); },
    until: async function (f, ms) { for (var end = Date.now() + (ms || 25000); Date.now() < end; await p.waitForTimeout(50)) { var s = await t.peek(); if (f(s)) return s; } return null; },
    snap: async function (n) { if (out) await p.screenshot({ path: path.join(out, 'pad-' + n + '.png') }); },
    fits: function () { return p.evaluate(function () { return document.documentElement.scrollWidth <= innerWidth && [].every.call(document.querySelectorAll('.panel:not([hidden]), #banner:not([hidden]), dialog[open]'), function (e) { return e.scrollWidth <= e.clientWidth + 1; }); }); } };
  return t;
}
// Gets one person from picking to driving.
async function pickAndPlace(t, i, who) {
  await t.until(function (s) { return s.state === 'pick' && s.queue[0] === who; }); await t.p.waitForTimeout(80); await t.hit(i, 0);
}
async function placeIt(t, i, who) {
  for (var n = 0; n < 60; n++) {
    var s = await t.peek(), h = s.state === 'place' && s.hands.filter(function (h) { return h.who === who; })[0];
    if (!h || h.done) return s.state !== 'place' || !!h;
    if (h.ok) await t.hit(i, 0); else await t.flick(i, n % 5 ? 1 : 0, n % 5 ? 0 : -1);
  }
  return false;
}

async function alone(b) {
  var t = await open(b, [1280, 720], false, ['person', 'computer', 'off', 'off']), p = t.p, s;
  await p.evaluate(function (id) { plug(0, id); PADS[0].buttons[0].pressed = true; }, XBOX); await p.waitForTimeout(120);
  check((await t.peek()).state === 'menu' && await t.at() === 'start' && await p.locator('body.pad').count() === 1, 'the press that wakes a controller only chooses Start'); await t.set(0, 0, false); await p.waitForTimeout(80);
  await t.flick(0, 0, -1); check(await t.at() !== 'start', 'the stick moves the choice (' + await t.at() + ')'); await t.snap('menu');
  check(/Controller/.test(await p.innerText('#drivers')), 'the menu says controller');
  check(await p.evaluate(function () { var c = getComputedStyle(document.activeElement); return c.outlineStyle === 'solid' && parseFloat(c.outlineWidth) >= 3; }), 'the choice has a ring');
  await p.locator('#drivers .look').first().focus(); await t.hit(0, 0); check(await p.locator('#garage').isVisible(), 'A opens the garage');
  await t.flick(0, 0, -1); await t.snap('garage'); await t.hit(0, 1); check(await p.locator('#menu').isVisible() && await t.at() === 'look', 'B goes back to where you were');
  await p.locator('#menu .ask').focus(); await t.hit(0, 0); check(await p.evaluate(function () { return document.getElementById('help').open; }), 'A opens the help');
  await t.lean(0, 0, 1); await p.waitForTimeout(300); await t.lean(0, 0, 0); check(await p.evaluate(function () { return document.getElementById('help').scrollTop > 60; }), 'the stick scrolls it'); await t.hit(0, 1); check(!await p.evaluate(function () { return document.getElementById('help').open; }), 'B closes it');
  await p.locator('#go-online').focus(); await t.hit(0, 0); check(await p.locator('#online').isVisible() && await t.at() === 'host', 'online opens'); await t.hit(0, 1); check(await p.locator('#menu').isVisible(), 'B goes back');
  // Held stick and button.
  await t.go(0, 'start'); await t.set(0, 0, true); await t.lean(0, 1, 0); await p.waitForTimeout(400); s = await t.peek(); check(s.state === 'pick' && s.queue.indexOf(0) >= 0, 'a held button starts the game but doesn’t pick'); await t.set(0, 0, false); await t.lean(0, 0, 0);
  await t.until(function (s) { return s.queue[0] === 0; }); await t.snap('pick');
  var chosen = function () { return p.evaluate(function () { return [].findIndex.call(document.querySelectorAll('#offers button'), function (b) { return b.classList.contains('at'); }); }); }, was = await chosen(); await t.flick(0, 1, 0); await p.waitForTimeout(150); check(await chosen() !== was || await p.locator('#offers .taken').count() > 0, 'the stick moves between pieces');
  await t.hit(0, 0); s = await t.until(function (s) { return s.state === 'place'; }); check(!!s, 'A picks'); await t.snap('place');
  check(/Stick/.test(await p.innerText('#banner')) && !/mouse/.test(await p.innerText('#banner')), 'placing names the controller’s buttons');
  await p.keyboard.press('KeyA'); check(/W A S D/.test(await p.innerText('#banner')), 'a key brings the keyboard’s words back');
  var before = (await t.peek()).hands.filter(function (h) { return h.who === 0; })[0]; await t.flick(0, 0, -1); await t.flick(0, 1, 0); var now = (await t.peek()).hands.filter(function (h) { return h.who === 0; })[0]; check(now.x > before.x, 'the stick moves the piece');
  await t.hit(0, 9); check((await t.peek()).paused && await t.at() === 'resume', 'Menu pauses'); check(/Menu/.test(await p.innerText('#keys')), 'the pause screen names the button'); await t.snap('paused');
  await t.go(0, 'sound'); await t.hit(0, 0); check(/off/.test(await p.innerText('#sound')), 'sound turns off'); await t.hit(0, 1); check(!(await t.peek()).paused, 'B resumes');
  check(await placeIt(t, 0, 0), 'A places the piece'); await t.until(function (s) { return s.state === 'ready'; }); check(/Stick/.test(await p.innerText('#banner')), 'the countdown names the buttons'); await t.snap('ready');
  await t.until(function (s) { return s.state === 'drive'; });
  await t.hit(0, 9); await t.set(0, 0, true); await p.waitForTimeout(250); s = await t.peek(); var y = s.trucks[0].y; await p.waitForTimeout(150); check(!s.paused && Math.abs((await t.peek()).trucks[0].y - y) < 12, 'resuming with A held doesn’t jump'); await t.set(0, 0, false); await p.waitForTimeout(60);
  await t.lean(0, 1, 0); await p.waitForTimeout(450); s = await t.peek(); check(s.trucks[0].vx > 120, 'the stick drives (' + Math.round(s.trucks[0].vx) + ')');
  y = s.trucks[0].y; await t.set(0, 0, true); await p.waitForTimeout(150); s = await t.peek(); check(s.trucks[0].y < y - 15 || s.trucks[0].dead, 'A jumps'); await t.set(0, 0, false); await t.snap('drive');
  await t.pull(0); s = await t.peek(); check(s.paused, 'pulling it out pauses'); check(/unplugged/.test(await p.innerText('#keys')), 'and says why'); await t.snap('unplugged');
  await t.plug(0, SONY); await t.hit(0, 0); check(!(await t.peek()).paused, 'plugging one in carries on');
  // Mash through to the scores, on what becomes the last round.
  await p.evaluate(function () { BAD_ROAD.peek().game.round = 12; }); await t.lean(0, 1, 0);
  for (var n = 0; n < 500 && (await t.peek()).state !== 'scores'; n++) await t.hit(0, 0);
  for (n = 0; n < 18; n++) await t.hit(0, 0);
  s = await t.peek(); check(s.state === 'scores' && s.over, 'mashing doesn’t skip the end screen'); await t.lean(0, 0, 0); await p.waitForTimeout(700); check(await t.at() === 'next', 'then Play again is chosen'); await t.snap('end');
  await t.hit(0, 9); await t.hit(0, 1); check((await t.peek()).state === 'scores', 'Menu and B leave the end screen up');
  await t.hit(0, 0); s = await t.peek(); check(s.state === 'pick' && s.round === 1, 'A plays again');
  await p.context().close();
}
async function together(b, size, touch, name) {
  var t = await open(b, size, touch, ['person', 'person', 'off', 'off']), p = t.p, s;
  await t.plug(0, XBOX); await t.plug(1, SONY); await t.hit(1, 3); await p.locator('#start').focus(); await t.hit(0, 0);
  s = await t.peek(); check(s.state === 'pick', name + ': starts');
  var one = s.queue[0]; await t.hit(1 - one, 0); check((await t.peek()).queue[0] === one, name + ': only the one picking can pick');
  await pickAndPlace(t, one, one); await pickAndPlace(t, 1 - one, 1 - one); s = await t.until(function (s) { return s.state === 'place'; });
  if (touch) check(s.together, name + ': a controller each means playing at once');
  await t.snap(name + '-place'); var words = await p.innerText('#banner'); check(/✕/.test(words) && await t.fits(), name + ': each sees their own buttons');
  check(await placeIt(t, 1, 1) && await placeIt(t, 0, 0), name + ': both place'); s = await t.until(function (s) { return s.state === 'drive' || s.state === 'pass'; }); check(s.state === 'drive', name + ': both drive at once');
  await t.lean(0, 1, 0); await t.lean(1, -1, 0); await p.waitForTimeout(300); s = await t.peek(); check(s.trucks[0].vx > 60 && s.trucks[1].vx <= 0, name + ': each drives their own (' + s.trucks.map(function (t) { return Math.round(t.vx); }) + ')'); await t.snap(name + '-drive');
  await t.pull(1); check((await t.peek()).paused && /unplugged/.test(await p.innerText('#keys')), name + ': pulling one out pauses: ' + (await p.innerText('#keys')).split('\n')[0]); await t.snap(name + '-unplugged');
  await t.plug(1, NIN); await t.lean(0, 0, 0); await t.hit(0, 0); check(!(await t.peek()).paused, name + ': the other can carry on'); await t.lean(0, 0, 0); await t.lean(1, 1, 0); await p.waitForTimeout(350); s = await t.peek(); check(s.trucks[1].vx > 60 || s.trucks[1].dead, name + ': and the new one drives the same truck');
  await p.context().close();
}
// Taking turns on one phone with one controller, then by touch.
async function phone(b, size, name) {
  var t = await open(b, size, true, ['person', 'person', 'computer', 'computer']), p = t.p, s, okay = true;
  await t.plug(0, NIN); await t.hit(0, 3); okay = await t.fits(); await t.snap(name + '-menu'); await p.locator('#start').focus(); await t.hit(0, 0);
  for (var n = 0; n < 2; n++) { s = await t.until(function (s) { return s.state === 'pick' && s.queue[0] < 2; }); if (!n) { await t.snap(name + '-pick'); okay = okay && await t.fits(); } await p.waitForTimeout(80); await t.hit(0, 0); }
  await t.until(function (s) { return s.state === 'place'; }); await t.snap(name + '-place'); okay = okay && await t.fits(); check(await p.locator('#placing').isHidden() && /Stick/.test(await p.innerText('#banner')), name + ': no touch buttons while the controller’s in use');
  await p.touchscreen.tap(size[0] / 2, size[1] * 0.6); await p.waitForTimeout(80); check(await p.locator('#placing').isVisible() && /Drag/.test(await p.innerText('#banner')), name + ': touching brings them back');
  await placeIt(t, 0, 0); await placeIt(t, 0, 1); s = await t.until(function (s) { return s.state === 'pass'; }); check(!!s, name + ': one controller places for both'); await p.waitForTimeout(900); await t.snap(name + '-pass'); await t.hit(0, 0);
  await t.until(function (s) { return s.state === 'ready'; }); await t.snap(name + '-ready'); okay = okay && await t.fits(); await t.until(function (s) { return s.state === 'drive'; }); await t.lean(0, 1, 0); await p.waitForTimeout(350); s = await t.peek(); check(s.trucks[0].vx > 60, name + ': and drives');
  // An idle controller doesn't get in the way of fingers.
  await t.lean(0, 0, 0); await t.hit(0, 9); await t.snap(name + '-paused'); okay = okay && await t.fits(); await p.locator('#paused .ask').focus(); await t.hit(0, 0); await t.snap(name + '-help'); okay = okay && await t.fits(); await t.hit(0, 1); await t.hit(0, 1);
  await p.touchscreen.tap(size[0] / 2, size[1] * 0.4); await p.waitForTimeout(80); var j = await p.locator('#jump').boundingBox(), d = await p.context().newCDPSession(p); s = await t.peek();
  if (j && !s.trucks[0].dead && !s.trucks[0].done) { var y = s.trucks[0].y; await d.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: j.x + j.width / 2, y: j.y + j.height / 2 }] }); await p.waitForTimeout(150); s = await t.peek(); check(s.trucks[0].y < y - 10 || s.trucks[0].dead, name + ': the Jump button works beside an idle controller'); await d.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
  else console.log('note: ' + name + ': the truck was out before the touch check');
  check(okay, name + ': nothing too wide'); await p.context().close();
}
// A host and a guest, each with a controller, over real WebRTC.
async function online(b) {
  var http = require('http'), fs = require('fs'), TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2' };
  var web = http.createServer(function (q, r) { var f = path.join(__dirname, '../../..', q.url.split('?')[0].replace(/\/$/, '/index.html')); fs.readFile(f, function (e, d) { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] || 'text/plain' }); r.end(d); }); }).listen(0);
  var port = +process.env.PEER || 9124, at = 'http://localhost:' + web.address().port + '/games/mind-the-gap/', seats = ['person', 'computer', 'off', 'off']; require('peer').PeerServer({ port: port, host: '127.0.0.1', path: '/' });
  var h = await open(b, [1100, 640], false, seats, at, port), s;
  await h.plug(0, XBOX); await h.hit(0, 3); await h.p.locator('#go-online').focus(); await h.hit(0, 0); await h.p.waitForTimeout(100); await h.hit(0, 0);
  await h.p.waitForFunction(function () { return document.getElementById('the-code').innerText.length === 6; }, null, { timeout: 25000 }); var code = await h.p.innerText('#the-code');
  await h.p.waitForTimeout(150); check(await h.at() === 'copy-link', 'online: a controller hosts, and a stray press won’t leave (' + await h.at() + ')');
  var q = await open(b, [1100, 640], false, seats, at + '#join-' + code, port);
  await q.p.waitForFunction(function () { return /in$/.test(document.getElementById('online-title').innerText); }, null, { timeout: 25000 }); await q.plug(0, SONY); await q.hit(0, 3);
  await q.hit(0, 1); await q.p.waitForTimeout(200); check(/in$/.test(await q.p.innerText('#online-title')), 'online: B in the lobby doesn’t leave (' + await q.at() + ')');
  await h.p.waitForTimeout(300); await h.snap('online-lobby'); await q.flick(0, 0, -1); check(await q.at() === 'ready', 'online: the stick reaches Ready, not ' + await q.at()); await q.hit(0, 0); await h.p.waitForFunction(function () { return !document.getElementById('online-start').disabled; }); check(await h.go(0, 'online-start'), 'online: the stick reaches Start'); await h.hit(0, 0);
  check(!!await q.until(function (s) { return s.state === 'pick'; }), 'online: both start');
  var both = [h, q];
  await Promise.all(both.map(async function (t, n) { await t.until(function (s) { return s.state === 'pick' && s.queue[0] === n; }); await t.p.waitForTimeout(80); await t.hit(0, 0); }));
  await Promise.all(both.map(function (t) { return t.until(function (s) { return s.state === 'place'; }); })); await q.snap('online-place'); check(/✕/.test(await q.p.innerText('#banner')), 'online: the guest sees their own buttons');
  var put = await Promise.all(both.map(function (t, n) { return placeIt(t, 0, n); })); check(put[0] && put[1], 'online: both place');
  await Promise.all(both.map(function (t) { return t.until(function (s) { return s.state === 'drive'; }, 40000); }));
  await q.lean(0, 1, 0); await q.p.waitForTimeout(350); s = await q.peek(); check(s.trucks[1].vx > 60, 'online: the guest drives');
  await q.pull(0); await q.p.waitForTimeout(150); check(!(await q.peek()).paused && !(await h.peek()).paused, 'online: unplugging doesn’t pause anyone'); check(/unplugged/.test(await q.p.innerText('#notice')), 'online: but says so: ' + await q.p.innerText('#notice')); await q.snap('online-unplugged');
  await q.p.keyboard.down('KeyA'); await q.p.waitForTimeout(500); s = await q.peek(); check(s.trucks[1].vx < 60 || s.trucks[1].dead, 'online: the keyboard takes over'); await q.p.keyboard.up('KeyA');
  var left = function () { return h.p.evaluate(function () { return BAD_ROAD.peek().game.trucks[1].x; }); };
  await h.hit(0, 9); check(await h.p.locator('#paused').isVisible(), 'online: Menu opens the pause screen'); await q.p.keyboard.down('KeyA'); await h.p.waitForTimeout(300); await q.p.keyboard.up('KeyA'); check((await q.peek()).state !== 'pick' && await q.p.locator('#paused').isHidden() && await left() !== undefined, 'online: only for the host'); await h.hit(0, 1);
  s = await Promise.all(both.map(function (t) { return t.until(function (s) { return s.state === 'scores'; }, 50000); })); check(s[0] && s[1], 'online: the round finishes for both');
  await h.p.waitForTimeout(1200); await h.hit(0, 0); check(!!await q.until(function (s) { return s.round === 2; }, 8000), 'online: the host’s A starts the next round');
}
(async function () {
  var b = await chromium.launch({ args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] }), only = process.argv[3];
  if (!only || only === 'alone') await alone(b);
  if (!only || only === 'two') { await together(b, [1280, 720], false, 'computer'); await together(b, [1024, 768], true, 'tablet'); }
  if (!only || only === 'phone') { await phone(b, [320, 568], 'small'); await phone(b, [568, 320], 'small-sideways'); }
  if (!only || only === 'online') await online(b);
  await b.close(); process.exit(bad ? 1 : 0);
})();
