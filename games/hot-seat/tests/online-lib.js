// What the online tests share: a web server for the site, the service that connects devices, and devices to play on.
const http = require('http'), fs = require('fs'), path = require('path'), chromium = require('playwright').chromium;
const root = path.join(__dirname, '../../..'), TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2' };
const real = !!(process.env.PUBLIC || process.env.PLAY), PEER = 9133;
let browser, url, bad = 0;

function check(ok, words, more) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words + (!ok && more !== undefined ? ' ' + JSON.stringify(more) : '')); return ok; }
const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(p, test, words, ms, arg) {
  for (const end = Date.now() + (ms || 15000); Date.now() < end;) { if (await p.evaluate(test, arg).catch(() => false)) return check(true, words); await wait(50); }
  const seen = await p.evaluate(() => window.HOT_GAME.state() + ' "' + document.getElementById('title').textContent + '" ' + document.getElementById('note').textContent).catch(e => e.message);
  return check(false, words + ': ' + seen);
}

async function start() {
  const web = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0].replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] || 'text/plain' }); r.end(d); }); });
  await new Promise(done => web.listen(+process.env.PORT || 0, done));
  url = 'http://localhost:' + web.address().port + '/games/hot-seat/';
  if (!real) require('peer').PeerServer({ port: PEER, host: '127.0.0.1', path: '/' });
  browser = await chromium.launch({ proxy: process.env.PUBLIC && process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined, args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] });
  return { url };
}

// how: { phone, delay, limit: extra seconds on every stage's clock }
async function device(name, at, how) {
  how = how || {};
  // Small windows, because several 3D games draw at once
  const c = await browser.newContext({ viewport: how.phone ? { width: 390, height: 844 } : { width: 800, height: 500 }, hasTouch: !!how.phone, isMobile: !!how.phone }), p = await c.newPage();
  p.label = name;
  p.on('pageerror', e => check(false, name + ' error: ' + e.stack));
  p.on('console', m => { if (/skipped/.test(m.text()) && !p.expected) check(false, name + ': ' + m.text()); });
  // The same on every device, so that the road can't close while the test is busy with other things. An init script, so it survives a reload.
  await p.addInitScript(more => { addEventListener('DOMContentLoaded', () => { (window.HOT_STAGES || []).forEach(s => { s.limit += more; }); }); }, how.limit === undefined ? 600 : how.limit);
  if (process.env.PLAY) await p.addInitScript(a => {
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
  // Lets a test hide a page the way a phone does: the flag is set and frames stop.
  await p.addInitScript(() => {
    const frame = window.requestAnimationFrame.bind(window); let hidden = false, parked = [];
    window.requestAnimationFrame = f => hidden ? (parked.push(f), 0) : frame(f);
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    window.hide = is => { hidden = is; document.dispatchEvent(new Event('visibilitychange')); if (!is) parked.splice(0).forEach(frame); };
  });
  await p.goto(at || url);
  return p;
}

async function finish() { console.log(bad ? bad + ' problems' : 'all ok'); await browser.close(); process.exit(bad ? 1 : 0); }

module.exports = { start, device, check, until, wait, finish };
