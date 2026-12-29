// Today's race on the real page, with a pretend clock: node games/no-way-back/tests/today.js [folder for pictures] (needs Playwright, takes about a minute)
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright'), root = path.join(__dirname, '../../..'), out = process.argv[2]; if (out) fs.mkdirSync(out, { recursive: true });
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2' }, FIRST = fs.readFileSync(path.join(__dirname, '../daily.js'), 'utf8').match(/FIRST = '([\d-]+)'/)[1];
const plus = n => new Date(Date.parse(FIRST) + n * 864e5).toISOString().slice(0, 10), DAY = plus(4), NOON = DAY + 'T17:00:00Z'; let bad = 0;
const check = (ok, w, more) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + w + (ok || more === undefined ? '' : ' ' + JSON.stringify(more))); };
// A stand-in for the score server that takes the daily tables. It keeps what it's sent, so we can look.
const sent = [], tables = {}; let made = 0;
const server = http.createServer((q, w) => {
  const u = new URL(q.url, 'http://x'), send = (c, o) => { w.writeHead(c, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }); w.end(JSON.stringify(o)); }; if (q.method === 'OPTIONS') return send(200, {});
  let body = ''; q.on('data', d => { body += d; }); q.on('end', () => {
    const m = body ? JSON.parse(body) : {}, id = m.board || u.searchParams.get('board') || '', t = tables[id] = tables[id] || { id, game: 'No Way Back', name: 'Today’s race', kind: 'time', watched: [{ name: 'ABC', value: 46120, day: DAY, with: 'Wagon', attempt: 2 }, { name: 'OLD', value: 49000, day: DAY }], offline: [] };
    if (q.method === 'POST') sent.push([u.pathname, m]); if (u.pathname === '/runs') return send(200, { run: 'r' + ++made }); if (u.pathname === '/scores' && q.method === 'GET') return send(200, t);
    if (u.pathname === '/scores') { t.watched.push({ name: m.name, value: m.value, with: m.with, attempt: m.attempt }); return send(200, { best: m.value, watched: true, record: true, place: 2 }); } send(200, {});
  });
});
(async () => {
  const web = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0]); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] || 'text/plain' }); r.end(d); }); });
  await new Promise(g => web.listen(0, g)); await new Promise(g => server.listen(0, g)); const home = 'http://localhost:' + web.address().port + '/games/no-way-back/index.html', b = await chromium.launch(process.env.GPU ? { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] } : {});
  const open = async (words, o = {}) => {
    const c = await b.newContext({ viewport: { width: 390, height: 760 }, ...o.size }), p = await c.newPage(); p.setDefaultTimeout(60000); p.on('pageerror', e => check(false, words + ' error: ' + e.stack)); await p.clock.install({ time: new Date(o.now || NOON) });
    await p.addInitScript(a => { window.CONVOY_PLAY_SERVER = a[0]; if (a[1]) Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }); else { localStorage.setItem('high-scores-auto', 'false'); if (a[2]) localStorage.setItem('high-scores-server', '1'); } }, [o.server === false ? 'http://localhost:1' : 'http://localhost:' + server.address().port, o.blocked, o.server !== false]);
    if (o.days) await p.addInitScript(d => { if (!localStorage.getItem('hot-seat-days')) localStorage.setItem('hot-seat-days', JSON.stringify(d)); }, o.days);
    await p.goto(home + (o.q || '')); await p.clock.runFor(600); p.snap = async n => { if (out) await p.screenshot({ path: out + '/today-' + n + '.png' }); }; return p;
  };
  const press = async (p, id) => { await p.clock.runFor(800); await p.click(id); await p.clock.runFor(200); }, state = p => p.evaluate(() => HOT_GAME.state()), day = p => p.evaluate(() => (HOT_GAME.day() || {}).date), note = p => p.innerText('#note'), kept = (p, d) => p.evaluate(d => (JSON.parse(localStorage.getItem('hot-seat-days')) || {})[d] || {}, d || DAY);
  const stage = async (p, how) => { await p.evaluate(h => { HOT_GAME.drive(h); HOT_GAME.advance(300); }, how || { pace: 1, bend: 0.8, alone: true }); await p.clock.runFor(900); }, race = async (p, slow) => { for (let i = 0; i < 4; i++) { await stage(p, i === slow ? { pace: 0.01, bend: 0.01, steady: true } : null); if (i < 3) { if (!await p.evaluate(() => !!HOT_GAME.sim().link)) return check(false, 'stage ' + (i + 1) + ' should end', await state(p)); await p.evaluate(() => { HOT_GAME.skip(); HOT_GAME.advance(20); }); await p.clock.runFor(400); } } };
  await Promise.all([
    // Three tries: one finished, one lost to the road, one abandoned. Then only for fun.
    (async () => {
      const p = await open('tries'); check(/3 tries left/.test(await p.innerText('#today')), 'the start screen says how many tries are left', await p.innerText('#today')); await press(p, '#today'); await p.snap('front');
      check(await p.innerText('#title') === 'Today’s race' && !await p.isVisible('#together') && /race friends/.test(await p.innerText('#stages')), 'friends wait until it has been raced'); await p.click('#card-truck'); await p.click('#pick button:nth-child(2)'); await press(p, '#again');
      check(await state(p) === 'playing' && await day(p) === DAY && (await kept(p)).n === 1, 'starting it uses a try'); await p.keyboard.press('Escape'); await p.clock.runFor(200); check(/ends this try/.test(await note(p)) && await p.innerText('#restart') === 'Start over', 'pausing warns that leaving ends the try', await note(p)); await p.snap('paused'); await press(p, '#again');
      await race(p); const k = await kept(p); check(await state(p) === 'over' && k.best > 30000 && k.done && k.on === 1 && k.by === 1, 'four stages, one time', k); await p.snap('end'); check(/2 tries left/.test(await note(p)) && await p.isVisible('#together'), 'and now friends can join', await note(p));
      const run = sent.filter(x => x[0] === '/runs' && x[1].with === 'Wagon').map(x => x[1]); check(run.length === 1 && run[0].board === 'no-way-back-daily-' + DAY && run[0].with === 'Wagon' && run[0].attempt === 1, 'one run on the day’s table, with its vehicle and try', run);
      const said = await p.evaluate(() => HOT_GAME.end.text()); check(said.includes('?day=' + DAY) && /Wagon, try 1/.test(said), 'the shared text has the day’s link, vehicle and try', said);
      await press(p, '#scores-open'); await p.focus('#scores-name'); await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.type('KIT'); await p.keyboard.press('Enter'); await p.waitForFunction(() => document.querySelector('.scores-said').textContent); const post = sent.filter(x => x[0] === '/scores').pop()[1]; check(post.value === k.best && post.with === 'Wagon' && post.attempt === 1, 'the time on the table is the one on the screen', [post, k]);
      check(/Wagon, try 2/.test(await p.innerText('.scores-tables')), 'the table shows vehicles and tries'); await p.snap('table'); await p.click('.scores-close');
      await press(p, '#again'); await race(p, 1); const l = await kept(p); check(l.n === 2 && l.best === k.best, 'a try the road took has no time', l); check(/no time/.test(await note(p)) && !await p.isVisible('#scores-open'), 'and says so', await note(p));
      await press(p, '#again'); await stage(p); await p.keyboard.press('p'); await press(p, '#leave'); check((await kept(p)).n === 3 && await state(p) === 'menu', 'leaving uses the try up'); check(await p.innerText('#again') === 'Drive for fun' && await p.innerText('#title') === 'Today’s race', 'after three it’s only for fun', await p.innerText('#panel')); await p.snap('used');
      const n = sent.length; await press(p, '#again'); await race(p); const m = await kept(p); check(m.n === 3 && m.best === k.best && /isn’t kept/.test(await note(p)) && !sent.slice(n).some(x => x[0] === '/runs' && x[1].with === 'Wagon'), 'and nothing counts', [m, await note(p)]);
      // Two on one keyboard uses no tries
      await press(p, '#leave'); await press(p, '#together'); if (await p.isVisible('#here')) { await p.click('#here'); await p.clock.runFor(300); check(await state(p) === 'playing' && await day(p) === DAY && (await kept(p)).n === 3, 'two on one keyboard race the same day'); await stage(p); await p.snap('two'); }
      await p.reload(); await p.clock.runFor(600); check(/best/i.test(await p.innerText('#today')), 'it’s all remembered after a reload', await p.innerText('#today'));
    })(),
    // Your best run drives beside you next time
    (async () => {
      const p = await open('ghost', { q: '?day=' + DAY }), look = () => p.evaluate(() => { HOT_GAME.advance(12); const g = HOT_GAME.ghost(), t = HOT_GAME.sim().trucks[0]; return g && { kind: g.kind, off: Math.abs(g.s - t.s), up: Math.abs(g.up) }; });
      await press(p, '#again'); check(!await p.evaluate(() => HOT_GAME.ghost()), 'no ghost before there’s a best run'); await race(p); await press(p, '#again');
      await p.evaluate(() => HOT_GAME.drive({ pace: 1, bend: 0.8, alone: true })); const g = await look(); check(g && g.kind === 'rust' && g.off < 60 && g.up < 5, 'the best run drives beside you', g); await p.clock.runFor(100); await p.snap('ghost');
      await stage(p); await p.keyboard.press('p'); check(/your best run/.test(await note(p)), 'and the stage is set against it', await note(p)); const size = await p.evaluate(() => localStorage.getItem('hot-seat-ghosts').length); check(size < 60000, 'it takes little room', size);
      await p.evaluate(() => { const all = {}; for (let i = 1; i < 9; i++) all['2026-01-0' + i] = { by: 0, homes: [1], legs: ['x', null] }; localStorage.setItem('hot-seat-ghosts', JSON.stringify(all)); }); await p.reload(); await p.clock.runFor(600); await press(p, '#again'); check(!await look(), 'other days’ ghosts stay away');
    })(),
    // Starting over from the first stage ends the try
    (async () => { const p = await open('again', { q: '?day=' + DAY }); await press(p, '#again'); await stage(p); await p.keyboard.press('p'); await press(p, '#restart'); check((await kept(p)).n === 2 && await p.evaluate(() => HOT_GAME.leg()) === 0 && await state(p) === 'playing', 'starting over is a new try, from the first stage', await kept(p)); })(),
    // Midnight in New York is five in the morning in Greenwich
    (async () => {
      const p = await open('midnight', { now: plus(5) + 'T04:58:30Z', q: '?day=' + DAY }); check(/3 tries/.test(await p.innerText('#stages')), 'just before midnight it’s still that day'); await press(p, '#again'); await p.clock.runFor(1000); await p.clock.setFixedTime(new Date(plus(5) + 'T05:03:00Z')); await race(p); const k = await kept(p); check(await day(p) === DAY && k.best > 0 && k.on === 1, 'a race across midnight keeps its day', k);
      await press(p, '#leave'); check(await p.innerText('#title') === 'Past race' && !/tries/.test(await p.innerText('#stages')), 'and then it’s a past race', await p.innerText('#panel'));
      const q = await open('late', { now: plus(5) + 'T04:58:30Z' }); await press(q, '#today'); await q.clock.setFixedTime(new Date(plus(5) + 'T05:03:00Z')); await press(q, '#again'); check(await state(q) === 'menu' && /3 tries/.test(await q.innerText('#stages')) && !(await kept(q)).n && !(await kept(q, plus(5))).n, 'Race on a screen left open past midnight shows the new day first', await q.innerText('#stages'));
    })(),
    // A past day: as many goes as you like, and your own best
    (async () => {
      const p = await open('past', { q: '?day=' + plus(1), now: plus(70) + 'T17:00:00Z' }), D = plus(1); check(await p.innerText('#title') === 'Past race', 'a link opens its day'); await press(p, '#again'); await race(p); const k = await kept(p, D); check(!k.n && k.best > 0 && k.done && /best yet|All four/.test(await note(p)), 'a past day keeps a best, and uses no tries', k); check(await p.innerText('#again') === 'Race again' && await p.isVisible('#together'), 'and can be raced again');
      await press(p, '#leave'); await press(p, '#past'); await p.snap('days'); const n = await p.locator('#days button').count(); check(n === 61, 'the list starts with sixty days', n); await p.locator('#days button').last().click(); check(await p.locator('#days button').count() === 71, 'and goes back to the first', await p.locator('#days button').count());
      await p.locator('#days button').last().click(); check(await p.isDisabled('#stages button:first-child'), 'nothing before the first day'); await press(p, '#leave'); check(await p.innerText('#title') === 'No Way Back' && /Home Roads/.test(await p.innerText('#stages')), 'Back goes to the start'); await p.click('#stages button:first-child'); await p.click('#stages button:last-child'); check(/Home Roads/.test(await p.innerText('#stages')), 'the arrows never reach a day’s race');
      await press(p, '#again'); check(await state(p) === 'playing' && !await day(p) && (await p.evaluate(() => HOT_GAME.stage())) === 0, 'and the usual circuits start as before');
    })(),
    // Links to days that never were, or aren't yet
    (async () => { for (const bad of [plus(40), '2020-01-01', '2027-02-30', '<b>', '../..']) { const p = await open('link ' + bad, { q: '?day=' + encodeURIComponent(bad) }); check(await p.innerText('#title') === 'Today’s race', 'a link to ' + bad + ' opens today'); await p.close(); } const p = await open('early', { now: plus(-3) + 'T17:00:00Z', q: '?day=' + plus(1) }); check(!await p.isVisible('#today') && await p.innerText('#title') === 'No Way Back', 'before the first day there’s no sign of it'); })(),
    // Nothing saved, and no server
    (async () => { const p = await open('blocked', { blocked: true }); await press(p, '#today'); await press(p, '#again'); await p.click('.scores-no'); await p.clock.runFor(300); await stage(p); await p.keyboard.press('p'); await press(p, '#leave'); check(/2 tries/.test(await p.innerText('#stages')), 'with storage blocked, tries are counted until the page closes', await p.innerText('#stages')); const q = await open('off', { server: false, q: '?day=' + DAY }); await press(q, '#again'); await race(q); check(await state(q) === 'over' && (await kept(q)).best > 0 && !await q.isVisible('#scores-open'), 'with no server, it all works but the table'); })(),
    // Reading the table without racing
    (async () => { const p = await open('look', { q: '?day=' + DAY }); if (!await p.isVisible('#best')) return check(false, 'there should be a High scores button'); await p.click('#best'); await p.waitForFunction(() => /ABC/.test(document.querySelector('.scores-tables').textContent)); check(!await p.isVisible('.scores form'), 'the table can be read before racing'); await p.snap('look'); })(),
  ]);
  // Nothing cut off at any size, before and after. On its own, or a busy computer can't load the pages in time
  await Promise.all([
    (async () => { for (const [w, h] of [[320, 568], [568, 320], [390, 760], [844, 390], [820, 1180], [1280, 800]]) for (const [k, days] of [['new', null], ['done', { [DAY]: { n: 3, best: 61234, on: 3, by: 3, done: true } }]]) {
      const p = await open(w + ' ' + k, { size: { viewport: { width: w, height: h }, hasTouch: w < 1000, isMobile: w < 1000 }, days }), fits = async what => { const wrong = await p.evaluate(() => { const n = document.getElementById('panel'), l = []; if (n.scrollHeight - n.clientHeight > 1) l.push('scrolls ' + (n.scrollHeight - n.clientHeight)); n.querySelectorAll('button, a, h1, #stages p, #note').forEach(e => { const r = e.getBoundingClientRect(); if (!r.width || e.closest('#days')) return; if (r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || e.scrollWidth > e.clientWidth + 2) l.push(e.id || e.className || e.tagName); if (e.tagName === 'BUTTON' && r.height < 43) l.push(e.id + ' too small'); }); return l; }); check(!wrong.length, w + '×' + h + ' ' + k + ' ' + what + ' fits', wrong); await p.snap([w, h, k, what].join('-')); };
      await p.evaluate(() => { document.getElementById('initials').hidden = false; }); await fits('start'); await press(p, '#today'); await fits('day'); await press(p, '#past'); await fits('past'); await p.close(); } })()
  ]);
  console.log(bad ? bad + ' problems' : 'OK'); process.exit(bad ? 1 : 0);
})();
