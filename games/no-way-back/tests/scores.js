// Real races end on the high score tables: node games/no-way-back/tests/scores.js [folder for pictures] (needs Playwright, PART=limits or PART=races does half of it, and SHARE=1/4 a quarter of the limits)
// Uses a small stand-in that believes times by the same rules as the real server (hear() in convoy-scores/scores.go). PLAY=http://localhost:8099 uses the real one, at normal speed. With the stand-in, its clock and the pages' all run five times as fast.
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright'), root = path.join(__dirname, '../../..'), out = process.argv[2], FAST = require('../../../assets/tests/fast.js'), PART = process.env.PART, SHARE = (process.env.SHARE || '1/1').split('/').map(Number), mine = i => i % SHARE[1] === SHARE[0] - 1;
const SPEED = process.env.PLAY ? 1 : +process.env.SPEED || 5, began = Date.now(), clock = () => began + (Date.now() - began) * SPEED;
global.window = global; ['assets/3d/road.js', 'assets/3d/drive.js', 'games/no-way-back/sim.js', 'games/no-way-back/stages.js', 'games/no-way-back/daily.js'].forEach(f => require(path.join(root, f)));
// These belong in boards.json in the convoy-scores repository. least: hundredths of a second nobody can beat.
const LEAST = { cottonwood: 5900, elephant: 8300, rubicon: 8900, glamis: 8900, longcanyon: 8700, blackbear: 10300, dusy: 10600,
  imogene: 7600, engineer: 7100, ophir: 8200, slate: 6800, medano: 7600, blackcanyon: 6900, fins: 7700, potato: 7700, poison: 7500, redcone: 7800, mirror: 8700, hagerman: 7500, cinder: 7900, devils: 6900, crater: 8600,
  'elephant-trail': 8700, 'longcanyon-trail': 8700, 'fins-trail': 9500, 'poison-trail': 10200, 'imogene-trail': 9100, 'engineer-trail': 8900, 'ophir-trail': 9500, 'blackbear-trail': 11400,
  'slate-trail': 8800, 'redcone-trail': 10300, 'hagerman-trail': 10000, 'medano-trail': 8900, 'rubicon-trail': 8600, 'dusy-trail': 8100, sunday: 5750, leftfork: 6150, shortcut: 5850,
  canary: 6850, argument: 6350, mydust: 7350, secondgear: 7400, dontstop: 8250, breakup: 7700, headsup: 6200, loosechange: 6750, gravity: 6800, heavylid: 5950, shovel: 6750, seeyou: 6900 };
const WITH = CONVOY_DRIVE.TRUCKS.map(t => t.name), BOARDS = HOT_STAGES.map(s => ({ id: 'no-way-back-' + s.id, game: 'No Way Back', name: s.name, kind: 'time', least: LEAST[s.id], most: 60000, speed: 1, with: WITH }));
// One line for every day's race. Days before `first` have no table, so it has to be the same as FIRST in daily.js.
const DAILY = { id: 'no-way-back-daily', game: 'No Way Back', name: 'Today’s race', kind: 'time', least: 23000, most: 240000, speed: 1, first: HOT_DAILY.FIRST, tries: HOT_DAILY.TRIES || 3, with: WITH };
if (process.env.LINES) { BOARDS.concat(DAILY).forEach(b => console.log('  ' + JSON.stringify(b).replace(/":/g, '": ').replace(/,"/g, ', "') + ',')); process.exit(); }
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2' }, runs = {}, tables = {}; let bad = 0, made = 0;
const check = (ok, w, more) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + w + (ok ? '' : ' ' + JSON.stringify(more))); }, wait = ms => new Promise(r => setTimeout(r, ms));
if (PART !== 'races' && mine(0)) { // The same for the daily race: all four stages, on days spread over two years
  let best = 1e9; for (let i = 0; i < 24; i++) { const all = [0, 0, 0, 0, 0]; HOT_DAILY.circuit(HOT_DAILY.date(HOT_DAILY.count(HOT_DAILY.FIRST) + i * 29)).stages.forEach(st => { const road = CONVOY_ROAD.build(st); all.forEach((_, k) => { const s = new HOT_SIM.Sim(st, { road, kinds: [k], players: 1 }), t = s.trucks[0]; s.trucks.length = 1; s.hand(0, false); t.how = { pace: 1.3, bend: 1, alone: true }; while (!s.over && s.time < 300) s.step(); all[k] += t.home || 1e9; }); }); best = Math.min(best, ...all); }
  check(DAILY.least < best * 92 && DAILY.least > best * 75, 'the daily race’s limit is under the fastest time, ' + best.toFixed(1) + ' s', DAILY.least);
}
// The limits: a perfect driver with an empty road can't get near one
if (PART !== 'races') HOT_STAGES.filter((_, i) => mine(i)).forEach(st => {
  const road = CONVOY_ROAD.build(st); let best = 1e9;
  for (let k = 0; k < 5; k++) for (const bend of [0.9, 1, 1.1]) { const s = new HOT_SIM.Sim(st, { road, kinds: [k], players: 1 }), t = s.trucks[0]; s.trucks.length = 1; s.hand(0, false); t.how = { pace: 1.3, bend, alone: true }; while (!s.over && s.time < 300) s.step(); if (t.home) best = Math.min(best, t.home); }
  const room = 1 - LEAST[st.id] / best / 100; check(room > 0.075 && room < 0.2, st.name + ': the fastest script takes ' + best.toFixed(1) + ' s, and the limit is ' + Math.round(room * 100) + '% under it');
});
if (PART === 'limits') { console.log(bad ? bad + ' problems' : 'OK'); process.exit(bad ? 1 : 0); }
BOARDS.forEach(b => { tables[b.id] = { game: b.game, name: b.name, kind: b.kind, watched: [], offline: [] }; });
function hear(r, value) { const now = clock(), gap = (now - r.seen) / 1000, rise = value - r.value; r.seen = now; r.value = value; if (r.doubt) return; if (rise < 0) r.doubt = 'went back in time'; else if (value / 100 > (now - r.since) / 1000 + 5 * SPEED) r.doubt = 'clock too fast'; else if (gap > 45 && rise > 0) r.doubt = 'not heard'; }
const server = http.createServer((q, w) => {
  const u = new URL(q.url, 'http://x'), send = (c, o) => { w.writeHead(c, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }); w.end(JSON.stringify(o)); }; if (q.method === 'OPTIONS') return send(200, {});
  let body = ''; q.on('data', d => { body += d; }); q.on('end', () => {
    const m = body ? JSON.parse(body) : {}, b = BOARDS.find(b => b.id === (m.board || u.searchParams.get('board')));
    if (u.pathname === '/runs') { if (!b) return send(400, { error: 'board' }); const id = 'r' + ++made; runs[id] = { board: b.id, since: clock(), seen: clock(), value: 0 }; return send(200, { run: id }); }
    if (u.pathname.startsWith('/runs/')) { const r = runs[u.pathname.slice(6)]; if (!r) return send(404, {}); hear(r, m.value); return send(200, {}); }
    if (u.pathname === '/scores' && q.method === 'GET') return b ? send(200, tables[b.id]) : send(404, {});
    if (u.pathname === '/scores') { if (!b || m.value < b.least || m.value > b.most) return send(422, { error: 'value' }); const r = runs[m.run], ok = !!r && r.board === m.board && !r.doubt && r.value === m.value; tables[b.id][ok ? 'watched' : 'offline'].push({ name: m.name, value: m.value }); return send(200, { best: m.value, watched: ok, record: true, place: 1 }); }
    send(200, {});
  });
});
(async () => {
  const web = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0]); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] || 'text/plain' }); r.end(d); }); });
  await new Promise(g => web.listen(process.env.PLAY ? 8123 : 0, g)); await new Promise(g => server.listen(0, g)); const play = process.env.PLAY || 'http://localhost:' + server.address().port, home = 'http://localhost:' + web.address().port + '/games/no-way-back/index.html', b = await chromium.launch();
  const open = async (words, viewport, address, fresh) => { const p = await (await b.newContext({ viewport })).newPage(); p.on('pageerror', e => check(false, words + ' error: ' + e.stack)); await FAST.install(p); await p.addInitScript(k => hurry(k, Date.now()), SPEED); await p.addInitScript(a => { window.CONVOY_PLAY_SERVER = a[0]; if (!a[1]) localStorage.setItem('high-scores-auto', 'false'); }, [address || play, fresh]); await p.goto(home); await wait(400); return p; };
  // Between stages, the result and the table are a pause away
  const link = async p => { await p.waitForFunction(() => !!HOT_GAME.sim().link, null, { timeout: 200000, polling: 100 }); await wait(200); await p.keyboard.press('p'); await wait(300); return p.evaluate(() => HOT_GAME.state() === 'paused' && !!HOT_GAME.sim().link); };
  const over = (p, state) => p.waitForFunction(s => HOT_GAME.state() === s, state, { timeout: 200000, polling: 100 }), time = p => p.evaluate(() => HOT_GAME.sim().link ? HOT_GAME.homes()[HOT_GAME.leg()][0] : Math.floor(HOT_GAME.sim().trucks[0].home * 100 + 1e-6)), drive = p => p.evaluate(() => HOT_GAME.drive({ pace: 1, bend: 0.8, alone: true }));
  const add = async (p, board, name, words) => {
    const value = await time(p); check(await p.isVisible('#scores-open'), words + ': home in ' + value / 100 + ' s, with a High scores button');
    check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('#again').getBoundingClientRect().bottom <= innerHeight), words + ': the main button still shows'); if (out) await p.screenshot({ path: out + '/scores-end-' + name + '.png' });
    await p.click('#scores-open'); await p.focus('#scores-name'); await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.type(name); await p.keyboard.press('Enter'); await p.waitForFunction(() => document.querySelector('.scores-said').textContent, null, { timeout: 15000 });
    check(/live table/.test(await p.innerText('.scores-said')), words + ': it goes on the live table', [await p.innerText('.scores-said'), Object.values(runs)]); await wait(500); if (out) await p.screenshot({ path: out + '/scores-' + name + '.png' });
    const t = await (await fetch(play + '/scores?board=no-way-back-' + board)).json(); check(t.watched.some(r => r.name === name && r.value === value), words + ': with the time from the race', t);
    const was = await p.evaluate(() => HOT_GAME.state()); await p.keyboard.press('Escape'); await wait(200); check(await p.evaluate(w => HOT_GAME.state() === w && !document.querySelector('.scores').open, was), words + ': Escape closes only the table');
  };
  await Promise.all([
    // Asked for initials once, and every time goes in by itself. Escape at the question starts nothing.
    (async () => {
      const p = await open('initials', { width: 390, height: 760 }, null, true), state = () => p.evaluate(() => HOT_GAME.state()), shown = () => p.evaluate(() => document.querySelector('.scores').open);
      await p.keyboard.press('Space'); await wait(200); check(await shown() && await state() === 'menu', 'the first race waits for initials'); await p.keyboard.press('Escape'); await wait(200); check(!await shown() && await state() === 'menu', 'Escape at the question starts nothing');
      await p.keyboard.press('Space'); await wait(200); await p.keyboard.type('kit'); await p.keyboard.press('Enter'); await wait(200); check(await state() === 'playing', 'then it starts'); await drive(p); await link(p);
      const value = await time(p); await p.waitForFunction(() => /1st|2nd|3rd|th/.test((document.querySelector('#scores-open') || {}).textContent), null, { timeout: 15000 }).catch(() => check(false, 'the button says the place'));
      const t = await (await fetch(play + '/scores?board=no-way-back-cottonwood')).json(); check(t.watched.some(r => r.name === 'KIT' && r.value === value), 'the time went in by itself', t);
      await p.click('#scores-open'); await wait(300); check(/live table/.test(await p.innerText('.scores-said')) && !await p.isVisible('.scores-add'), 'with nothing left to add'); await p.click('.scores-close');
      await wait(800); await p.click('#leave'); await wait(200); await p.click('#settings'); await wait(300); check(/KIT/.test(await p.innerText('#initials')), 'Settings says who'); await p.click('#initials'); await p.click('.scores-no'); check(/off/.test(await p.innerText('#initials')), 'and it can be turned off'); await p.click('#settings'); await wait(300);
      await p.click('#again'); await wait(200); check(await state() === 'playing' && !await shown(), 'without being asked again');
    })(),
    // A stage in real time, with a pause in it
    (async () => {
      const p = await open('a phone', { width: 320, height: 568 }); await p.click('#again'); await drive(p); await wait(12000 / SPEED); await p.keyboard.press('Escape'); await wait(9000 / SPEED); await p.keyboard.press('p'); await link(p); await wait(1000);
      await add(p, 'cottonwood', 'ONE', 'after a stage'); check(await p.evaluate(() => !document.querySelector('#share-text').offsetWidth), 'nothing to share between stages'); await p.click('#again'); await p.click('#skip'); await p.waitForFunction(() => !HOT_GAME.sim().link, null, { timeout: 20000 }); await wait(500); check(!await p.isVisible('#scores-open'), 'the button goes when the next stage starts');
    })(),
    // The last stage of a rally ends on the end screen, with its own time
    (async () => { const p = await open('the end', { width: 1000, height: 700 }); await p.click('#again'); await drive(p); await p.evaluate(() => { HOT_GAME.advance(300); HOT_GAME.enter(1); HOT_GAME.advance(300); HOT_GAME.enter(2); }); await over(p, 'over'); await wait(1200); await add(p, 'rubicon', 'END', 'at the end'); check(await p.isVisible('#share-text') && await p.isVisible('#share-picture'), 'and sharing is there too'); })(),
    // Everyone who has no time to add
    (async () => {
      const p = await open('no time', { width: 844, height: 390 }); await p.evaluate(() => localStorage.setItem('high-scores-server', '1')); await p.click('#again'); await wait(800); await p.evaluate(() => { HOT_GAME.drive({ pace: 0.01, bend: 0.01, steady: true }); HOT_GAME.advance(90); }); await wait(600);
      check(await link(p) && await p.evaluate(() => !HOT_GAME.homes()[0][0]) && !await p.isVisible('#scores-open'), 'no button for a truck that went down with the road');
      await p.evaluate(() => { HOT_GAME.enter(1); HOT_GAME.enter(2); HOT_GAME.advance(90); }); await wait(600); check(await p.evaluate(() => HOT_GAME.state()) === 'over' && !await p.isVisible('#scores-open'), 'nor on the end screen');
      await wait(400); await p.click('#leave'); await wait(300); await p.click('#together'); await p.click('#here'); await drive(p); await p.evaluate(() => HOT_GAME.advance(300)); await wait(800); check(await link(p) && !await p.isVisible('#scores-open'), 'none for two on one keyboard');
      // A made-up clock is caught
      const q = await open('fast', { width: 1000, height: 700 }); await q.click('#again'); await drive(q); await wait(500); await q.evaluate(() => HOT_GAME.advance(300)); await link(q); await wait(700); await q.click('#scores-open'); await q.focus('#scores-name'); await q.keyboard.type('FST'); await q.keyboard.press('Enter'); await q.waitForFunction(() => document.querySelector('.scores-said').textContent, null, { timeout: 15000 }); check(!/number . in the live/.test(await q.innerText('.scores-said')), 'a clock that ran too fast never goes live');
      if (!process.env.PLAY) { const u = await open('no table', { width: 1000, height: 700 }); await u.evaluate(() => localStorage.setItem('high-scores-server', '1')); const i = BOARDS.findIndex(b => b.id === 'no-way-back-dusy'), gone = BOARDS.splice(i, 1)[0]; await u.evaluate(() => HOT_GAME.begin(HOT_STAGES.findIndex(s => s.id === 'dusy'))); await drive(u); await wait(800); await u.evaluate(() => HOT_GAME.advance(300)); await wait(800); check(await link(u) && !await u.isVisible('#scores-open'), 'no button for a table the server doesn’t have'); BOARDS.push(gone); }
      const off = await open('offline', { width: 1000, height: 700 }, 'http://localhost:1'); await off.click('#again'); await drive(off); await off.evaluate(() => HOT_GAME.advance(300)); await wait(500); check(await link(off) && !await off.isVisible('#scores-open'), 'with no server, the race ends as usual');
    })()
  ]);
  console.log(bad ? bad + ' problems' : 'OK'); process.exit(bad ? 1 : 0);
})();
