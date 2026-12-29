// Whole games through the real page, then sharing and the high score table: node games/trail-badges/tests/scores.js [folder for pictures] (needs Playwright)
// Uses a small stand-in that believes scores by the same rules as the real server (hear() in convoy-scores/scores.go). PLAY=http://localhost:8099 uses the real one.
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright'), root = path.join(__dirname, '../../..'), out = process.argv[2];
// This belongs in boards.json in the convoy-scores repository.
const BOARD = { id: 'trail-badges', game: 'Trail Badges', name: 'Alone', kind: 'points', least: 1, most: 20000, rate: 200, burst: 5000 };
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2' }, runs = {}, table = { game: BOARD.game, name: BOARD.name, kind: BOARD.kind, watched: [], offline: [] }; let bad = 0, made = 0;
const check = (ok, w, more) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + w + (ok ? '' : ' ' + JSON.stringify(more))); }, wait = ms => new Promise(r => setTimeout(r, ms));
function hear(r, value) { const now = Date.now(), gap = (now - r.seen) / 1000, rise = value - r.value; r.seen = now; r.value = value; if (r.doubt) return; r.tokens = Math.min(BOARD.burst, r.tokens + gap * BOARD.rate); if (rise < 0) r.doubt = 'went down'; else if (rise > r.tokens) r.doubt = 'too much at once'; else r.tokens -= rise; }
const server = http.createServer((q, w) => {
  const u = new URL(q.url, 'http://x'), send = (c, o) => { w.writeHead(c, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }); w.end(JSON.stringify(o)); }; if (q.method === 'OPTIONS') return send(200, {});
  let body = ''; q.on('data', d => { body += d; }); q.on('end', () => {
    const m = body ? JSON.parse(body) : {};
    if (u.pathname === '/runs') { const id = 'r' + ++made; runs[id] = { seen: Date.now(), value: 0, tokens: BOARD.burst }; return send(200, { run: id }); }
    if (u.pathname.startsWith('/runs/')) { const r = runs[u.pathname.slice(6)]; if (!r) return send(404, {}); hear(r, m.value); return send(200, {}); }
    if (u.pathname === '/scores' && q.method === 'GET') return send(200, table);
    if (u.pathname === '/scores') { const r = runs[m.run], ok = !!r && !r.doubt && r.value === m.value; table[ok ? 'watched' : 'offline'].push({ name: m.name, value: m.value }); return send(200, { best: m.value, watched: ok, record: true, place: 1, why: r && r.doubt }); }
    send(200, {});
  });
});
(async () => {
  const web = http.createServer((q, r) => { let f = path.join(root, q.url.split('?')[0]); if (/[\\/]$/.test(f)) f += 'index.html'; fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] || 'text/plain' }); r.end(d); }); });
  await new Promise(g => web.listen(process.env.PLAY ? 8123 : 0, g)); await new Promise(g => server.listen(0, g));
  const play = process.env.PLAY || 'http://localhost:' + server.address().port, home = 'http://localhost:' + web.address().port + '/games/trail-badges/index.html', b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 640 } })).newPage(); p.on('pageerror', e => check(false, 'error: ' + e.stack));
  await p.addInitScript(a => { window.CONVOY_PLAY_SERVER = a; }, play); await p.goto(home); await p.click('#again');
  // A computer takes each turn, far faster than a person could
  await p.evaluate(async () => { while (BADGES_GAME.auto()) await new Promise(go => setTimeout(go, 150)); });
  const score = await p.evaluate(() => { const g = BADGES_GAME.sim, won = g.winners().includes(0); return g.points(0) * 100 + (won ? 500 + (BADGES_SIM.RULES.rounds - g.round) * 50 : 0); });
  await wait(1200);
  check(await p.evaluate(() => BADGES_GAME.state) === 'over' && await p.isVisible('#share-text') && await p.isVisible('#share-picture'), 'the game ends with Share, on ' + score);
  check((await p.innerText('#note')).includes('Score: ' + score.toLocaleString()), 'the screen says the score', await p.innerText('#note'));
  if (out) await p.screenshot({ path: out + '/end.png' });
  await p.evaluate(() => { window.copied = ''; navigator.clipboard.writeText = t => { window.copied = t; return Promise.resolve(); }; }); await p.click('#share-text');
  const text = await p.evaluate(() => window.copied); console.log(text); check(/Trail Badges/.test(text) && /games\/trail-badges\//.test(text), 'the recap names the game and links to it', text);
  const [file] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }).catch(() => null), p.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: undefined }); document.getElementById('share-picture').click(); })]);
  check(!!file, 'the picture can be saved'); if (file && out) await file.saveAs(out + '/shared.png');
  check(await p.isVisible('#scores-open'), 'there’s a High scores button');
  await p.click('#scores-open'); await p.focus('#scores-name'); await p.keyboard.type('SOL'); await p.keyboard.press('Enter'); await p.waitForFunction(() => document.querySelector('.scores-said').textContent, null, { timeout: 15000 });
  check(/live table/.test(await p.innerText('.scores-said')), 'it goes on the live table', [await p.innerText('.scores-said'), Object.values(runs)]);
  const t = await (await fetch(play + '/scores?board=trail-badges')).json(); check(t.watched.some(r => r.name === 'SOL' && r.value === score), 'with the score from the screen', t); if (out) await p.screenshot({ path: out + '/table.png' });
  await p.keyboard.press('Escape'); await wait(200); check(await p.evaluate(() => BADGES_GAME.state === 'over' && !document.querySelector('.scores').open), 'Escape closes only the table');
  // The game is the same with the server off
  const q = await b.newPage(); q.on('pageerror', e => check(false, 'offline error: ' + e.stack)); await q.addInitScript(() => { window.CONVOY_PLAY_SERVER = 'http://localhost:1'; }); await q.goto(home); await q.click('#again');
  await q.evaluate(async () => { while (BADGES_GAME.auto()) await new Promise(go => setTimeout(go, 20)); });
  check(await q.evaluate(() => BADGES_GAME.state) === 'over' && !await q.isVisible('#scores-open') && await q.isVisible('#share-text'), 'with no server, the game ends as usual and offers no table');
  console.log(bad ? bad + ' problems' : 'OK'); process.exit(bad ? 1 : 0);
})();
