// Real evenings end on the high score tables: node games/camp-kitchen/tests/scores.js [folder for pictures] (needs Playwright, takes about four minutes)
// Uses a small stand-in that believes scores by the same rules as the real server (hear() in convoy-scores/scores.go). PLAY=http://localhost:8099 uses the real one.
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright'), root = path.join(__dirname, '../../..'), out = process.argv[2];
// These belong in boards.json in the convoy-scores repository.
const BOARDS = [{ id: 'camp-kitchen', game: 'Camp Kitchen', name: 'Alone', kind: 'points', least: 1, most: 12000, rate: 40, burst: 2000 }, { id: 'camp-kitchen-crew', game: 'Camp Kitchen', name: 'With a crew', kind: 'points', least: 1, most: 12000, rate: 80, burst: 2500 }];
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2' }, runs = {}, tables = {}; let bad = 0, made = 0;
const check = (ok, w, more) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + w + (ok ? '' : ' ' + JSON.stringify(more))); }, wait = ms => new Promise(r => setTimeout(r, ms));
BOARDS.forEach(b => { tables[b.id] = { game: b.game, name: b.name, kind: b.kind, watched: [], offline: [] }; });
function hear(r, value) { const b = BOARDS.find(b => b.id === r.board), now = Date.now(), gap = (now - r.seen) / 1000, rise = value - r.value; r.seen = now; r.value = value; r.heard++; if (r.doubt) return; r.tokens = Math.min(b.burst, r.tokens + gap * b.rate); if (rise < 0) r.doubt = 'went down'; else if (rise > r.tokens) r.doubt = 'too much at once'; else { r.tokens -= rise; if (gap > 45 && rise > 0) r.doubt = 'not heard'; } }
const server = http.createServer((q, w) => {
  const u = new URL(q.url, 'http://x'), send = (c, o) => { w.writeHead(c, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }); w.end(JSON.stringify(o)); }; if (q.method === 'OPTIONS') return send(200, {});
  let body = ''; q.on('data', d => { body += d; }); q.on('end', () => {
    const m = body ? JSON.parse(body) : {}, b = BOARDS.find(b => b.id === (m.board || u.searchParams.get('board')));
    if (u.pathname === '/runs') { if (!b) return send(400, { error: 'board' }); const id = 'r' + ++made; runs[id] = { board: b.id, seen: Date.now(), value: 0, tokens: b.burst, heard: 0 }; return send(200, { run: id }); }
    if (u.pathname.startsWith('/runs/')) { const r = runs[u.pathname.slice(6)]; if (!r) return send(404, {}); hear(r, m.value); return send(200, {}); }
    if (u.pathname === '/scores' && q.method === 'GET') return b ? send(200, tables[b.id]) : send(404, {});
    if (u.pathname === '/scores') { const r = runs[m.run], ok = !!r && r.board === m.board && !r.doubt && r.value === m.value; tables[b.id][ok ? 'watched' : 'offline'].push({ name: m.name, value: m.value }); return send(200, { best: m.value, watched: ok, record: true, place: 1, why: r && r.doubt }); }
    send(200, {});
  });
});
(async () => {
  const web = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0]); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] || 'text/plain' }); r.end(d); }); });
  await new Promise(g => web.listen(process.env.PLAY ? 8123 : 0, g)); await new Promise(g => server.listen(0, g)); const play = process.env.PLAY || 'http://localhost:' + server.address().port, home = 'http://localhost:' + web.address().port + '/games/camp-kitchen/index.html', b = await chromium.launch();
  await Promise.all([['#again', 'camp-kitchen', 'SOL', 'alone', { width: 390, height: 640 }], ['#helper', 'camp-kitchen-crew', 'CRW', 'with a helper', { width: 1000, height: 640 }]].map(async ([button, board, name, words, viewport]) => {
    const p = await (await b.newContext({ viewport })).newPage(); p.on('pageerror', e => check(false, words + ' error: ' + e.stack)); await p.addInitScript(a => { window.CONVOY_PLAY_SERVER = a; }, play); await p.goto(home); await p.click(button);
    // Cooks by script for a minute and a half, then stands still until it's lost
    await p.evaluate(() => { const end = Date.now() + 90000; setInterval(() => { const s = KITCHEN_GAME.sim(); if (s.between) KITCHEN_GAME.next(); if (Date.now() > end) { KITCHEN_GAME.auto()[1] = false; return; } if (KITCHEN_GAME.state() === 'playing' && s.state === 'playing' && !s.cooks[0].plan.length) { const t = KITCHEN_BOT.next(s, 0, {}); if (t) s.send(0, t); } }, 100); });
    await p.waitForFunction(() => KITCHEN_GAME.state() === 'over', null, { timeout: 400000, polling: 200 }); await wait(1200); const score = await p.evaluate(() => KITCHEN_GAME.sim().score);
    check(await p.isVisible('#scores-open'), words + ': ends with ' + score + ' and a High scores button'); if (out) await p.screenshot({ path: out + '/scores-end-' + name + '.png' });
    await p.click('#scores-open'); await p.focus('#scores-name'); await p.keyboard.type(name); await p.keyboard.press('Enter'); await p.waitForFunction(() => document.querySelector('.scores-said').textContent, null, { timeout: 15000 });
    check(/live table/.test(await p.innerText('.scores-said')), words + ': it goes on the live table', [await p.innerText('.scores-said'), Object.values(runs)]); await wait(500);
    const t = await (await fetch(play + '/scores?board=' + board)).json(); check(t.watched.some(r => r.name === name && r.value === score), 'with the score from the screen', t); if (out) await p.screenshot({ path: out + '/scores-' + name + '.png' });
    await p.keyboard.press('Escape'); await wait(200); check(await p.evaluate(() => KITCHEN_GAME.state() === 'over' && !document.querySelector('.scores').open), 'Escape closes only the table');
  }));
  // A game whose table isn't on the server yet doesn't offer one. And the picture can be made.
  if (!process.env.PLAY) { const gone = BOARDS.shift(), u = await b.newPage(); u.on('pageerror', e => check(false, 'no table error: ' + e.stack)); await u.addInitScript(a => { window.CONVOY_PLAY_SERVER = a; localStorage.setItem('high-scores-server', '1'); }, play); await u.goto(home); await u.click('#again'); await wait(500); await u.evaluate(() => { KITCHEN_GAME.sim().score = 50; for (let i = 0; i < 13; i++) { KITCHEN_GAME.advance(300); KITCHEN_GAME.next(); } }); await wait(1500);
    check(await u.evaluate(() => KITCHEN_GAME.state()) === 'over' && !await u.isVisible('#scores-open'), 'no button for a table the server doesn’t have'); BOARDS.unshift(gone);
    check(await u.isVisible('#share-text') && await u.isVisible('#share-picture'), 'and sharing still works'); const [file] = await Promise.all([u.waitForEvent('download', { timeout: 8000 }).catch(() => null), u.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: undefined }); document.getElementById('share-picture').click(); })]); check(!!file && file.suggestedFilename() === 'camp-kitchen.png', 'the picture can be saved'); if (file && out) await file.saveAs(out + '/shared.png'); }
  // The game is the same with the server off
  const q = await b.newPage(); q.on('pageerror', e => check(false, 'offline error: ' + e.stack)); await q.addInitScript(() => { window.CONVOY_PLAY_SERVER = 'http://localhost:1'; }); await q.goto(home); await q.click('#again'); await q.evaluate(() => { KITCHEN_GAME.sim().score = 50; for (let i = 0; i < 13; i++) { KITCHEN_GAME.advance(300); KITCHEN_GAME.next(); } }); await wait(500);
  check(await q.evaluate(() => KITCHEN_GAME.state()) === 'over' && !await q.isVisible('#scores-open'), 'with no server, the game ends as usual and offers no table');
  console.log(bad ? bad + ' problems' : 'OK'); process.exit(bad ? 1 : 0);
})();
