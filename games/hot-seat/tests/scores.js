// Real rallies end on the high score tables: node games/hot-seat/tests/scores.js [folder for pictures] (needs Playwright, takes about five minutes)
// ONLY=alone, ONLY=crew or ONLY=rest runs one part, so the three can run side by side.
// Uses a small stand-in that believes scores by the same rules as the real server (hear() in convoy-scores/scores.go). PLAY=http://localhost:8099 uses the real one.
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright'), root = path.join(__dirname, '../../..'), out = process.argv[2], only = process.env.ONLY;
const wanted = part => !only || only === part;
// These belong in boards.json in the convoy-scores repository.
const BOARDS = [{ id: 'hot-seat', game: 'Hot Seat', name: 'Alone', kind: 'points', least: 1, most: 30000, rate: 60, burst: 5000 }, { id: 'hot-seat-crew', game: 'Hot Seat', name: 'With a crew', kind: 'points', least: 1, most: 30000, rate: 60, burst: 5000 }];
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
// Finishes the stage being driven alone at once, for the checks that don't care how the score was come by
const rush = p => p.evaluate(() => { HOT_GAME.advance(4); const s = HOT_GAME.sim(); s.time = 100; s.trucks.forEach((t, i) => { const at = s.road.finish - 30 - i * 14; t.s = at; t.x = i % 2 ? 1.6 : -1.6; t.y = s.road.get('y', at); t.v = 20; t.head = t.course = t.steer = t.air = t.vy = t.down = 0; t.old = null; }); HOT_GAME.drive({ pace: 0.8, bend: 0.5, soft: 0.8, push: false, pass: true }); HOT_GAME.advance(20); });
// One stage done, then the road closes on the next, so the rally is over with a score
async function short(p) {
  await p.click('#again'); await rush(p); await wait(900); await p.click('#again'); await p.evaluate(() => { const s = HOT_GAME.sim(); s.time = s.stage.limit + 1; HOT_GAME.advance(5); }); await wait(500);
  return p.evaluate(() => [HOT_GAME.state(), HOT_GAME.total()]);
}
(async () => {
  const web = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0]); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] || 'text/plain' }); r.end(d); }); });
  await new Promise(g => web.listen(process.env.PLAY ? 8123 : 0, g)); await new Promise(g => server.listen(0, g)); const play = process.env.PLAY || 'http://localhost:' + server.address().port, home = 'http://localhost:' + web.address().port + '/games/hot-seat/index.html', b = await chromium.launch();
  // The last two stages in real time, because the server goes by its own clock
  await Promise.all([[false, 'hot-seat', 'SOL', 'alone'], [true, 'hot-seat-crew', 'CRW', 'two on one keyboard']].filter(r => wanted(r[0] ? 'crew' : 'alone')).map(async ([pair, board, name, words]) => {
    const p = await (await b.newContext({ viewport: { width: 900, height: 600 } })).newPage(); p.on('pageerror', e => check(false, words + ' error: ' + e.stack)); await p.addInitScript(a => { window.CONVOY_PLAY_SERVER = a; localStorage.setItem('hot-seat-stage', '5'); }, play); await p.goto(home);
    if (pair) { await p.click('#together'); await p.click('#here'); } else await p.click('#again');
    await p.evaluate(() => HOT_GAME.drive({ pace: 0.97, bend: 0.75, soft: 1, push: true, honk: true, pass: true }));
    let was = 0;
    for (;;) {
      await p.waitForFunction(() => /done|over/.test(HOT_GAME.state()), null, { timeout: 400000, polling: 200 });
      const [state, total, seconds] = await p.evaluate(() => [HOT_GAME.state(), HOT_GAME.total(), Math.round(HOT_GAME.sim().time)]); console.log('     ' + words + ': stage ' + await p.evaluate(() => HOT_GAME.stage() + 1) + ' gave ' + (total - was) + ' points in ' + seconds + ' s'); was = total;
      if (state === 'over') break; await wait(900); await p.click('#again');
    }
    await wait(1200); const score = await p.evaluate(() => HOT_GAME.total());
    if (!score) return check(false, words + ': the scripted drivers got no stage home, so there’s nothing to check');
    check(await p.isVisible('#scores-open'), words + ': ends with ' + score + ' and a High scores button'); if (out) await p.screenshot({ path: out + '/scores-end-' + board + '.png' });
    await p.click('#scores-open'); await p.focus('#scores-name'); await p.keyboard.type(name); await p.keyboard.press('Enter'); await p.waitForFunction(() => document.querySelector('.scores-said').textContent, null, { timeout: 15000 });
    check(/live table/.test(await p.innerText('.scores-said')), words + ': it goes on the live table', [await p.innerText('.scores-said'), Object.values(runs)]); await wait(500);
    const t = await (await fetch(play + '/scores?board=' + board)).json(); check(t.watched.some(r => r.name === name && r.value === score), 'with the score from the screen', t); if (out) await p.screenshot({ path: out + '/scores-' + board + '.png' });
    await p.keyboard.press('Escape'); await wait(200); check(await p.evaluate(() => HOT_GAME.state() === 'over' && !document.querySelector('.scores').open), 'Escape closes only the table');
  }));
  // A game whose table isn't on the server yet doesn't offer one. And the picture can be made.
  if (!process.env.PLAY && wanted('rest')) { const gone = BOARDS.shift(), u = await b.newPage(); u.on('pageerror', e => check(false, 'no table error: ' + e.stack)); await u.addInitScript(a => { window.CONVOY_PLAY_SERVER = a; localStorage.setItem('high-scores-server', '1'); }, play); await u.goto(home);
    const [state, total] = await short(u); await wait(1000); check(state === 'over' && total > 0 && !await u.isVisible('#scores-open'), 'no button for a table the server doesn’t have', [state, total]); BOARDS.unshift(gone);
    check(await u.isVisible('#share-text') && await u.isVisible('#share-picture'), 'and sharing still works'); const [file] = await Promise.all([u.waitForEvent('download', { timeout: 8000 }).catch(() => null), u.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: undefined }); document.getElementById('share-picture').click(); })]); check(!!file && file.suggestedFilename() === 'hot-seat.png', 'the picture can be saved'); if (file && out) await file.saveAs(out + '/shared.png'); }
  // The game is the same with the server off
  if (wanted('rest')) {
  const q = await b.newPage(); q.on('pageerror', e => check(false, 'offline error: ' + e.stack)); await q.addInitScript(() => { window.CONVOY_PLAY_SERVER = 'http://localhost:1'; }); await q.goto(home);
  const [state, total] = await short(q); check(state === 'over' && total > 0 && !await q.isVisible('#scores-open'), 'with no server, the game ends as usual and offers no table', [state, total]);
  }
  console.log(bad ? bad + ' problems' : 'OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
