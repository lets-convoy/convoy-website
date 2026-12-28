// What the online tests share: a web server for the site, the service that connects devices, and devices to play on.
const http = require('http'), fs = require('fs'), path = require('path'), chromium = require('playwright').chromium, FAST = require('../../../assets/tests/fast.js');
const root = path.join(__dirname, '../../..'), TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2' };
const real = !!(process.env.PUBLIC || process.env.PLAY), PEER = +process.env.PEER || 9133;
let browser, url, bad = 0;

function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); return ok; }
const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(p, test, words, ms, arg) {
  for (const end = Date.now() + (ms || 15000); Date.now() < end;) { if (await p.evaluate(test, arg).catch(() => false)) return check(true, words); await wait(50); }
  const seen = await p.evaluate(() => window.HOT_GAME.state() + ' "' + document.getElementById('title').textContent + '" ' + document.getElementById('note').textContent).catch(e => e.message);
  return check(false, words + ': ' + seen);
}

async function start() {
  const web = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0].replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] || 'text/plain' }); r.end(d); }); });
  await new Promise(done => web.listen(+process.env.PORT || 0, done));
  url = 'http://localhost:' + web.address().port + '/games/no-way-back/';
  if (!real) require('peer').PeerServer({ port: PEER, host: '127.0.0.1', path: '/' });
  browser = await chromium.launch({ proxy: process.env.PUBLIC && process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined, args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] });
  return { url };
}

async function device(name, at, how) {
  how = how || {};
  const c = await browser.newContext({ viewport: how.size || how.phone ? how.size || { width: 390, height: 844 } : { width: 900, height: 560 }, hasTouch: !!how.phone, isMobile: !!how.phone }), p = await c.newPage();
  p.label = name; await FAST.install(p);
  p.on('pageerror', e => check(false, name + ' error: ' + e.stack));
  p.on('console', m => { if (/skipped/.test(m.text()) && !p.expected) check(false, name + ': ' + m.text()); });
  // `now` moves this device's clock, and `days` is what it remembers of Today's race
  if (how.now) await p.addInitScript(by => { const Real = Date; window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + by); } static now() { return Real.now() + by; } }; }, how.now - Date.now());
  if (how.days) await p.addInitScript(d => localStorage.setItem('hot-seat-days', JSON.stringify(d)), how.days);
  if (process.env.PLAY) await p.addInitScript(a => {
    try { localStorage.setItem('high-scores-auto', 'false'); } catch (e) {} // Nobody is asked for initials here. tests/scores.js does that
    window.CONVOY_PLAY_SERVER = a[0];
    const RTC = window.RTCPeerConnection;
    if (a[1]) window.RTCPeerConnection = function (cfg) { return new RTC(Object.assign({}, cfg, { iceTransportPolicy: 'relay' })); };
  }, [process.env.PLAY, process.env.RELAY]);
  if (!real) await p.addInitScript(port => { window.CONVOY_ONLINE_SERVICE = { host: '127.0.0.1', port: port, path: '/', secure: false, config: { iceServers: [] } }; }, PEER);
  // `deaden` makes every line open so far go quiet. `lose` drops the next few messages of one type, `flaky` one in so many.
  // Everything can be held back, in order, to stand for a slow network.
  await p.addInitScript(delay => {
    const send = RTCDataChannel.prototype.send, all = [], losing = {};
    let dead = [], every = 0, n = 0;
    RTCDataChannel.prototype.send = function (d) {
      if (all.indexOf(this) < 0) all.push(this);
      if (dead.indexOf(this) >= 0) return;
      const t = (/"t":"(\w+)"/.exec(typeof d === 'string' ? d : new TextDecoder().decode(d)) || [])[1];
      if (losing[t] > 0) { losing[t]--; return; }
      if (every && ++n % every === 0) return;
      if (delay) setTimeout(() => { try { send.call(this, d); } catch (e) {} }, delay); else send.call(this, d);
    };
    window.deaden = () => { dead = all.slice(); };
    window.lose = (t, k) => { losing[t] = k; };
    window.flaky = k => { every = k; };
  }, how.delay !== undefined ? how.delay : +process.env.DELAY || 0);
  await p.goto(at || url);
  return p;
}

// Long drives go five times as fast, on every device at once, drawing one frame in six. Do anything about timing at normal speed first.
const SPEED = +process.env.SPEED || 5;
async function hurry(list, on) {
  await FAST.hurry(list, on ? SPEED : 1);
  await Promise.all(list.map(p => p.evaluate(on => { const D = window.HOT_GAME.draw; if (!D.whole) D.whole = D.draw; let n = 0; D.draw = on ? function () { if (n++ % 6 === 0) return D.whole.apply(D, arguments); } : D.whole; }, on)));
}

async function finish() { console.log(bad ? bad + ' problems' : 'all ok'); await browser.close(); process.exit(bad ? 1 : 0); }

// In the lobby, a guest says they're ready, and then the host can start.
async function ready(p) { await until(p, () => !!document.getElementById('ready') && document.getElementById('ready').offsetWidth > 0 && document.getElementById('ready').textContent === 'Ready', p.label + ' can say they’re ready', 25000); await p.click('#ready'); }
async function go(host) { await until(host, () => !document.getElementById('again').disabled, 'the host can start once everyone’s ready'); await host.click('#again'); }

module.exports = { start, device, check, until, wait, hurry, ready, go, finish };
