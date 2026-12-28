// Calls every sound in a bare page, and listens to what comes out. Needs Playwright: node games/no-way-back/tests/sound.js
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '../../..');
const PAGE = '<!DOCTYPE html><meta charset="utf-8"><link rel="icon" href="data:,"><script src="../../assets/music.js"></script><script src="sound.js"></script>';
const TYPES = { '.js': 'text/javascript', '.html': 'text/html' };
const NEWER = PAGE.replace('<script src="sound.js">', '<script src="engine-sound.js"></script>$&');
let failures = 0;
function check(ok, words) { console.log((ok ? 'ok   ' : 'FAIL ') + words); if (!ok) failures++; }

const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/games/no-way-back/bare.html') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end(PAGE); }
  if (url === '/games/no-way-back/engines.html') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end(NEWER); }
  fs.readFile(path.join(ROOT, path.normalize(url)), (err, data) => {
    if (err) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(url)] || 'application/octet-stream' }); res.end(data);
  });
});

// Runs before the page. Records every sample on its way to the speakers, and counts decoded recordings.
function listen() {
  window.heard = []; window.right = []; window.decoded = 0;
  const Ctx = window.AudioContext; if (!Ctx) return;
  const decode = BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData = function (data, yes, no) { return decode.call(this, data, b => { yes(b); window.decoded++; }, no); };
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (to) {
    if (to instanceof AudioDestinationNode && this.context.state !== undefined && !this.tapped) {
      this.tapped = true;
      const tap = this.context.createScriptProcessor(2048, 2, 2);
      tap.onaudioprocess = e => { window.heard.push(new Float32Array(e.inputBuffer.getChannelData(0))); window.right.push(new Float32Array(e.inputBuffer.getChannelData(1))); };
      connect.call(this, tap); connect.call(tap, to);
    }
    return connect.apply(this, arguments);
  };
}

// Helpers inside the page.
function helpers() {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const base = { speed: 0.8, push: false, heat: 0.2, boiling: false, slip: 0, ground: 'gravel', air: false, truck: 'rust', near: 0, wind: 0.2 };
  async function drive(o, ms) {
    const end = performance.now() + ms; let then = performance.now();
    while (performance.now() < end) { await wait(16); const now = performance.now(); HOT_SOUND.frame(Object.assign({}, base, o), (now - then) / 1000); then = now; }
  }
  // Loudness, peak, and how fast the wave changes for its size, which rises with pitch and brightness.
  function measure() {
    let sum = 0, change = 0, n = 0, peak = 0;
    for (const block of window.heard) for (let i = 0; i < block.length; i++) {
      const v = block[i]; sum += v * v; n++; peak = Math.max(peak, Math.abs(v));
      if (i) change += (v - block[i - 1]) ** 2;
    }
    return { rms: n ? Math.sqrt(sum / n) : 0, peak, pitch: sum ? Math.sqrt(change / sum) : 0, n };
  }
  const forget = () => { window.heard.length = window.right.length = 0; };
  // How much louder the right speaker is than the left
  const lean = () => { const sum = list => list.reduce((a, b) => a + b.reduce((c, v) => c + v * v, 0), 0); return Math.sqrt(sum(window.right) / (sum(window.heard) || 1e-12)); };
  const shots = [['honk', 'rust'], ['honk', 'slate'], ['honk', 'ochre'], ['honk', 'mist'], ['honk', 'sage'], ['hop'], ['bump', 1], ['tumble'], ['land', 1], ['splash'], ['smash'], ['flap'], ['hot'], ['boil'], ['cool'],
    ['count', 3], ['count', 0], ['home', 3], ['won'], ['lost'], ['best'], ['call'], ['elk']];
  const all = () => shots.forEach(s => HOT_SOUND[s[0]](s[1]));
  async function everything() {
    all();
    for (const ground of ['gravel', 'mud', 'sand', 'snow', 'ice', 'water', 'rough', 'lava', undefined])
      for (const truck of ['rust', 'slate', 'ochre', 'mist', 'sage', 'nobody']) HOT_SOUND.frame(Object.assign({}, base, { ground, truck, push: true, heat: 0.9, slip: 0.8, near: 0.5 }), 0.016);
    HOT_SOUND.frame({}, 0.016); HOT_SOUND.frame({ speed: NaN, heat: Infinity, slip: -3, near: 'x', wind: null }, NaN); HOT_SOUND.frame(); HOT_SOUND.bump(NaN); HOT_SOUND.land(); HOT_SOUND.home(); HOT_SOUND.count();
    HOT_SOUND.quiet();
  }
  window.T = { wait, drive, measure, lean, forget, shots, all, everything };
}

async function open(browser, setup, errors, ignore, name, route) {
  const context = await browser.newContext(), page = await context.newPage(); page.asked = [];
  page.on('request', r => { if (/sounds\/.*mp3/.test(r.url())) page.asked.push(r.url().split('/').pop()); }); if (route) await page.route('**/*.mp3', route);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !(ignore && ignore.test(m.text()))) errors.push(m.text()); });
  if (setup) await page.addInitScript(setup);
  await page.addInitScript(helpers);
  await page.goto('http://127.0.0.1:' + server.address().port + '/games/no-way-back/' + (name || 'bare') + '.html');
  return { context, page };
}
const calm = (page, errors, words) => page.evaluate(() => HOT_SOUND.broke).then(broke => check(!errors.length && !broke, words + (errors.length ? ': ' + errors.join(' | ') : '') + (broke ? ' (' + broke + ')' : '')));

async function main() {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const args = ['--autoplay-policy=no-user-gesture-required'];
  const browser = await chromium.launch({ args }).catch(() => chromium.launch({ args, channel: 'chrome' }));
  try {
    let errors = [], { context, page } = await open(browser, listen, errors);
    await page.evaluate(() => T.everything());
    await calm(page, errors, 'everything before wake()');
    await page.evaluate(() => { CONVOY_MUSIC.set('effects', 100); HOT_SOUND.wake(); });
    await page.waitForFunction(() => window.decoded >= 21, null, { timeout: 15000 });
    check(true, 'all 21 recordings decoded');
    await page.evaluate(async () => { await T.everything(); HOT_SOUND.mute(true); await T.everything(); HOT_SOUND.mute(false); HOT_SOUND.wake(); });
    await calm(page, errors, 'everything after wake(), muted and not');

    const run = (o, ms) => page.evaluate(async ([o, ms]) => { await T.drive(o, 1200); T.forget(); await T.drive(o, ms); return T.measure(); }, [o, ms]);
    await page.evaluate(() => T.wait(2500)); // Let the last one-offs ring out.
    for (const truck of ['rust', 'slate', 'ochre']) {
      const cruise = await run({ truck, speed: 0.75 }, 1000), push = await run({ truck, speed: 1.1, push: true }, 1000);
      check(push.rms > cruise.rms * 1.2 && push.pitch > cruise.pitch * 1.1, `${truck}: pushing is louder (${cruise.rms.toFixed(3)} to ${push.rms.toFixed(3)}) and higher (${cruise.pitch.toFixed(3)} to ${push.pitch.toFixed(3)})`);
    }
    for (const ground of ['gravel', 'mud', 'sand', 'snow', 'ice', 'water', 'rough']) {
      const m = await page.evaluate(async ground => { T.forget(); await T.drive({ ground, speed: 1, slip: 0.7 }, 700); return T.measure(); }, ground);
      check(m.rms > 0.005 && m.peak < 0.99, `${ground}: rms ${m.rms.toFixed(3)}, peak ${m.peak.toFixed(2)}`);
    }

    const silent = () => page.evaluate(async () => { HOT_SOUND.quiet(); await T.wait(3200); T.forget(); await T.wait(500); return T.measure(); });
    let m = await silent();
    check(m.n > 0 && m.peak < 0.0005, `quiet() is silent (peak ${m.peak.toExponential(1)})`);
    // Each one-off by itself, so one that does nothing can't hide behind the others.
    const each = await page.evaluate(async () => {
      const out = [];
      for (const s of T.shots) {
        await T.wait(s[0] === 'best' ? 100 : 30); T.forget(); HOT_SOUND[s[0]](s[1]); await T.wait(s[0] === 'best' ? 1500 : 350);
        out.push([s.join(' '), T.measure()]); await T.wait(s[0] === 'won' || s[0] === 'lost' ? 900 : s[0] === 'boil' || s[0] === 'elk' ? 1200 : 300);
      }
      return out;
    });
    const faint = each.filter(([, m]) => m.peak < 0.005), loud = each.filter(([, m]) => m.peak >= 0.99);
    check(!faint.length, 'every one-off is heard' + (faint.length ? ': not ' + faint.map(f => f[0]).join(', ') : ''));
    check(!loud.length, 'no one-off clips (highest ' + Math.max(...each.map(e => e[1].peak)).toFixed(2) + ')');

    for (const [side, words, right] of [[-0.9, 'left', r => r < 0.6], [0.9, 'right', r => r > 1.7], [0, 'middle', r => r > 0.95 && r < 1.05]]) {
      const rival = await page.evaluate(async side => { HOT_SOUND.quiet(); await T.drive({ speed: 0, near: 1, side, wind: 0 }, 1000); T.forget(); await T.drive({ speed: 0, near: 1, side, wind: 0 }, 700); return T.lean(); }, side);
      check(side < 0 ? rival < 0.97 : side > 0 ? rival > 1.03 : right(rival), `a rival's engine on the ${words}: ${rival.toFixed(2)}`); await silent();
      for (const one of ['honk', 'tumble', 'splash', 'smash']) { const r = await page.evaluate(async ([one, side]) => { T.forget(); one === 'honk' ? HOT_SOUND.honk('rust', side) : HOT_SOUND[one](side); await T.wait(500); const l = T.lean(); await T.wait(900); return l; }, [one, side]); check(right(r), `${one} on the ${words}: ${r.toFixed(2)}`); }
    }
    m = await page.evaluate(async () => {
      T.forget();
      const worst = { speed: 1.4, push: true, heat: 1, slip: 1, ground: 'rough', near: 1, wind: 1, truck: 'ochre' };
      await T.drive(worst, 800); T.all(); await T.drive(worst, 1800); return T.measure();
    });
    check(m.peak < 0.99, `everything at once doesn't clip (peak ${m.peak.toFixed(2)})`);
    await silent();
    m = await page.evaluate(async () => { HOT_SOUND.mute(true); await T.wait(400); T.forget(); await T.drive({ push: true }, 300); T.all(); await T.wait(400); return T.measure(); });
    check(m.peak < 0.0005, `muted is silent (peak ${m.peak.toExponential(1)})`);
    check(await page.evaluate(() => HOT_SOUND.muted() && localStorage.getItem('hot-seat-muted') === '1'), 'mute is saved as hot-seat-muted');
    await page.reload();
    check(await page.evaluate(() => HOT_SOUND.muted() === true), 'mute is remembered');
    await calm(page, errors, 'no errors while listening');
    await context.close();

    for (const [words, setup] of [
      ['AudioContext missing', () => { delete window.AudioContext; delete window.webkitAudioContext; Object.defineProperty(window, 'AudioContext', { value: undefined }); Object.defineProperty(window, 'webkitAudioContext', { value: undefined }); }],
      ['localStorage blocked', () => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }); }]
    ]) {
      errors = []; ({ context, page } = await open(browser, setup, errors));
      await page.evaluate(async () => { await T.everything(); HOT_SOUND.wake(); HOT_SOUND.mute(true); await T.everything(); HOT_SOUND.mute(false); });
      check(await page.evaluate(() => HOT_SOUND.muted() === false), words + ': muted() answers');
      await calm(page, errors, words);
      await context.close();
    }

    // The browser itself reports the blocked file. That line is expected.
    errors = []; ({ context, page } = await open(browser, listen, errors, /Failed to load resource/));
    let tries = 0;
    await page.route('**/assets/sounds.js', r => { tries++; return r.abort(); });
    await page.evaluate(async () => { HOT_SOUND.wake(); await T.wait(300); await T.everything(); HOT_SOUND.wake(); await T.wait(300); });
    check(tries === 2, 'sounds.js unreachable: tried again on the next wake');
    m = await page.evaluate(async () => { T.forget(); HOT_SOUND.honk('rust'); await T.wait(400); return T.measure(); });
    check(m.peak > 0.005, 'sounds.js unreachable: the horn still sounds');
    await calm(page, errors, 'sounds.js unreachable');
    await context.close();

    // The new engines: everyone in the race has one, and the old recordings stand in when they can't
    const field = `(gas, push) => ['rust', 'slate', 'ochre', 'mist', 'sage'].map((truck, i) => ({ truck, own: !i, gas, brake: false, push: push && !i, air: false, speed: 0.9, gap: i * 8, side: i % 2 ? -0.6 : 0.6 }))`;
    const drive = (page, o, cars, ms) => page.evaluate(async ([o, cars, ms, field]) => { if (cars) o.cars = eval(field)(true, !!o.push); await T.drive(o, 1200); T.forget(); await T.drive(o, ms); return T.measure(); }, [o, cars, ms, field]);
    errors = []; ({ context, page } = await open(browser, listen, errors, null, 'engines'));
    await page.evaluate(() => HOT_SOUND.prepare('slate')); await page.waitForTimeout(700);
    check(page.asked.length === 8 && page.asked.slice(0, 4).every(f => /^v8/.test(f)), 'the picked truck\'s engine loads first: ' + page.asked.join(' '));
    await page.evaluate(() => { CONVOY_MUSIC.set('effects', 100); HOT_SOUND.wake(); }); await page.waitForFunction(() => window.decoded >= 29, null, { timeout: 15000 }); check(true, 'all 8 engine loops decoded');
    for (const truck of ['rust', 'slate', 'ochre', 'mist', 'sage']) for (const push of [false, true]) {
      const got = {}; for (const way of ['old', 'new']) {
        await page.evaluate(way => HOT_SOUND.engines(way), way);
        got[way] = await page.evaluate(async ([truck, push]) => { const o = { truck, push, speed: push ? 1.1 : 0.75, wind: 0, ground: 'gravel', cars: [{ truck, own: true, gas: true, push, speed: push ? 1.1 : 0.75, gap: 0, side: 0 }] }; await T.drive(o, 1500); T.forget(); await T.drive(o, 1500); return T.measure(); }, [truck, push]);
      }
      const by = 20 * Math.log10(got.new.rms / got.old.rms); check(Math.abs(by) < 5 && got.new.peak < 0.99, `${truck}${push ? ', boosting' : ''}: ${by.toFixed(1)} dB against the old sound`);
    }
    m = await drive(page, { push: true, speed: 1.1 }, true, 1500); check(m.peak < 0.99 && m.rms > 0.01, `five trucks together: rms ${m.rms.toFixed(3)}, peak ${m.peak.toFixed(2)}`);
    m = await page.evaluate(async () => { HOT_SOUND.quiet(); await T.wait(3200); T.forget(); await T.wait(500); return T.measure(); }); check(m.peak < 0.0005, 'quiet() silences the new engines');
    await page.evaluate(() => HOT_SOUND.engines('old')); page.asked.length = 0; await page.reload(); await page.evaluate(() => { HOT_SOUND.prepare('rust'); HOT_SOUND.wake(); }); await page.waitForTimeout(600);
    check(await page.evaluate(() => HOT_SOUND.engines()) === 'old' && !page.asked.length, 'the old choice is remembered, and fetches nothing');
    await page.evaluate(() => { HOT_SOUND.mute(true); HOT_SOUND.engines('new'); HOT_SOUND.prepare('rust'); }); await page.waitForTimeout(300); check(!page.asked.length, 'muted fetches nothing');
    await page.evaluate(() => HOT_SOUND.mute(false)); await page.waitForTimeout(700); check(page.asked.length === 8, 'unmuting fetches them');
    await calm(page, errors, 'no errors with the new engines'); await context.close();
    errors = []; ({ context, page } = await open(browser, listen, errors, /Failed to load resource/, 'engines', r => r.abort()));
    await page.evaluate(() => { HOT_SOUND.wake(); }); await page.waitForFunction(() => window.decoded >= 21, null, { timeout: 15000 });
    const still = await drive(page, { wind: 0 }, true, 700); await page.evaluate(() => HOT_SOUND.engines('old')); const old = await drive(page, { wind: 0 }, true, 700);
    check(Math.abs(20 * Math.log10(still.rms / old.rms)) < 1.5, 'engine files missing: the old engines play'); await calm(page, errors, 'engine files missing'); await context.close();
  } finally { await browser.close(); server.close(); }
  console.log(failures ? failures + ' failed' : 'All passed');
  process.exit(failures ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
