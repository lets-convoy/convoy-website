// The clock's data channel in a real browser, through the relay. Nothing is drawn, so it needs no graphics card.
// Start our play server first, with ORIGINS=http://localhost:8123 (CLAUDE.md says how), then:
//   PLAY=http://localhost:8099 node assets/tests/channel.js
const http = require('http'), fs = require('fs'), path = require('path'), chromium = require('playwright').chromium;
const PLAY = process.env.PLAY || 'http://localhost:8099', PORT = +process.env.PORT || 8123;
(async function () {
  const web = http.createServer((q, r) => { const js = /^\/(server|rewind)\.js$/.exec(q.url); r.writeHead(200, { 'content-type': js ? 'text/javascript' : 'text/html' }); r.end(js ? fs.readFileSync(path.join(__dirname, '..', js[1] + '.js')) : '<!doctype html>'); });
  await new Promise(done => web.listen(PORT, done));
  const browser = await chromium.launch(), p = await browser.newPage();
  await p.addInitScript(a => { window.CONVOY_PLAY_SERVER = a; }, PLAY);
  await p.goto('http://localhost:' + PORT + '/'); for (const s of ['server', 'rewind']) await p.addScriptTag({ url: '/' + s + '.js' });
  const got = await p.evaluate(async () => {
    const only = (await CONVOY_SERVER.meet('')).options.config.iceTransportPolicy, out = { only, socket: 0, channel: 0, echoed: false }, servers = await CONVOY_SERVER.channel(), s = new WebSocket(CONVOY_SERVER.clock('BBBBBB') + '?room=try-' + Math.random().toString(36).slice(2) + '&seats=2&need=1&seat=0&key=abc');
    let fast = null;
    s.onmessage = e => { const m = JSON.parse(e.data); if (m.s) fast.answer(m.s); else if (m.n !== undefined) out.socket++; };
    await new Promise(done => { s.onopen = done; });
    fast = CONVOY_REWIND.channel(s, servers, t => { out.channel++; if ((t.c || []).some(c => c[0] === 0 && c[1] === 7)) out.echoed = true; });
    for (let i = 0; i < 300 && !fast.open(); i++) await new Promise(r => setTimeout(r, 50));
    out.open = fast.open(); fast.send({ i: 7, t: 0 }); await new Promise(r => setTimeout(r, 2500)); fast.close(); s.close();
    return out;
  });
  const ok = got.only === 'relay' && got.open && got.channel > 30 && got.socket > 30 && got.echoed;
  console.log((ok ? 'ok   ' : 'FAIL ') + 'games keep to our relay, ticks come both ways, and a press sent by the channel is in one: ' + JSON.stringify(got));
  await browser.close(); web.close(); process.exit(ok ? 0 : 1);
})().catch(e => { console.log(e); process.exit(1); });
