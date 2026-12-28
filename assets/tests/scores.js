// Plays games to the end and puts the scores on a real play server: node assets/tests/scores.js [folder for pictures]
// Needs Playwright, and a play server (https://github.com/lets-convoy/convoy-scores) that allows http://localhost:8123. PLAY says where it is (http://localhost:8099).
// With ONLY=switchback,queue it runs just those parts.
var http = require('http'), fs = require('fs'), path = require('path'), chromium = require('playwright').chromium;
var root = path.join(__dirname, '../..'), out = process.argv[2], play = process.env.PLAY || 'http://localhost:8099', home = 'http://localhost:8123/', bad = 0, TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', png: 'image/png' };
function check(ok, words, more) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words + (ok || more === undefined ? '' : ' ' + JSON.stringify(more))); }
function nap(ms) { return new Promise(function (go) { setTimeout(go, ms); }); }
(async function () {
  var web = http.createServer(function (q, r) { var f = path.join(root, q.url.split('?')[0].replace(/\/$/, '/index.html')); fs.readFile(f, function (e, d) { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[f.split('.').pop()] || 'text/plain' }); r.end(d); }); });
  await new Promise(function (go) { web.listen(8123, go); });
  var b = await chromium.launch(), PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
  async function open(where, size, address) {
    var c = await b.newContext(size || { viewport: { width: 1100, height: 760 } }), p = await c.newPage();
    p.on('pageerror', function (e) { bad++; console.log('ERROR', where, e.stack); });
    if (address !== null) await c.addInitScript(function (a) { window.CONVOY_PLAY_SERVER = a; }, address || play);
    await p.goto(home + where); return p;
  }
  async function until(p, f, ms) { try { await p.waitForFunction(f, null, { timeout: ms || 60000, polling: 100 }); return true; } catch (e) { return false; } }
  async function snap(p, n) { if (out) await p.screenshot({ path: path.join(out, n + '.png') }); }
  async function table(board) { return (await fetch(play + '/scores?board=' + board)).json(); }
  function said(p) { return p.innerText('.scores-said'); }
  // Types initials, adds the score and says what the window answered.
  async function add(p, name) {
    await p.click('#scores-open'); await p.waitForSelector('.scores[open]');
    await p.focus('#scores-name'); await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.type(name); await p.keyboard.press('Enter');
    await p.waitForFunction(function () { return document.querySelector('.scores-said').textContent; }, null, { timeout: 15000 }); return said(p);
  }
  async function has(board, which, name) { return (await table(board))[which].some(function (r) { return r.name === name; }); }

  var parts = {
    convoy: async function () {
      var p = await open('games/convoy/index.html'); await p.keyboard.press('Space');
      check(await until(p, function () { return !document.querySelector('#game-share').hidden && !document.querySelector('#scores-open').hidden; }, 150000), 'Convoy ends, and has a High scores button'); await nap(700);
      check(/live table/.test(await add(p, 'cvy')), 'Convoy: a real game is live', await said(p)); await snap(p, 'scores-convoy');
      check(await has('convoy', 'watched', 'CVY'), 'and is in the live table');
      await p.keyboard.press('Escape'); await nap(200);
      check(await p.evaluate(function () { return !document.querySelector('.scores').open && document.activeElement.id === 'scores-open'; }), 'Escape closes the window and leaves the end screen');
    },
    hold: async function () {
      var p = await open('games/hold-the-pass/index.html', PHONE); await p.tap('#again');
      // Nobody defends the mountain.
      await p.evaluate(function () { setInterval(function () { var g = document.querySelector('#send'); if (g && !g.disabled && PASS_GAME.state() === 'playing') g.click(); }, 400); });
      var over = await until(p, function () { return PASS_GAME.state() === 'over'; }, 150000); await nap(1200);
      // Without one truck stopped there's nothing to be proud of, so no button.
      var score = await p.evaluate(function () { return PASS_GAME.sim().score; }), shown = await p.evaluate(function () { var e = document.querySelector('#scores-open'); return !!e && !e.hidden; });
      check(over && shown === score > 0, 'Hold the Pass ends with ' + score); if (shown) check(/live table/.test(await add(p, 'HTP')), 'and is live', await said(p)); await snap(p, 'scores-hold');
    },
    switchback: async function () {
      var p = await open('games/switchback/index.html'); await p.click('#again'); await p.evaluate(function () { SWITCHBACK_GAME.drive({}); });
      await until(p, function () { return SWITCHBACK_GAME.state() === 'over'; }, 90000); await nap(1000);
      var clean = await p.evaluate(function () { return SWITCHBACK_GAME.sim().over === 'clean' && Math.floor(SWITCHBACK_GAME.sim().clock * 100 + 1e-6); });
      check(clean, 'Switchback: a clean run', clean);
      check(/live table/.test(await add(p, 'SWB')), 'and is live', await said(p)); await snap(p, 'scores-switchback');
      check((await table('switchback-grade')).watched.some(function (r) { return r.name === 'SWB' && r.value === clean; }), 'with the time from the screen');
      // The same road driven in no time at all
      var q = await open('games/switchback/index.html'); await q.click('#again'); await nap(500);
      await q.evaluate(function () { var s = SWITCHBACK_GAME.sim(), d = new SWITCHBACK_SIM.Driver({}); while (!s.over) { d.drive(s); s.step(1 / 60); } });
      await until(q, function () { return SWITCHBACK_GAME.state() === 'over'; }); await nap(1000); await q.click('#scores-open'); await q.fill('#scores-name', 'CHT'); await q.click('.scores-add'); await nap(1500);
      check(!await has('switchback-grade', 'watched', 'CHT'), 'a sped-up run doesn’t get into the live table', await said(q));
    },
    light: async function () {
      var p = await open('games/last-light/index.html', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }); await p.tap('#again');
      await nap(9000); await p.evaluate(function () { var s = LIGHT_GAME.sim(); s.score = 1200; }); await nap(9000);
      await p.evaluate(function () { var s = LIGHT_GAME.sim(); s.me.x = 2600; s.me.y = 900; s.spares = 0; s.fuel = 0.01; });
      await until(p, function () { var e = document.querySelector('#scores-open'); return LIGHT_GAME.state() === 'over' && e && !e.hidden; }, 60000); await nap(900);
      await p.tap('#scores-open'); await snap(p, 'scores-light-form');
      // By touch, with the arrows
      for (var i = 0; i < 3; i++) await p.tap('.scores-name span:nth-of-type(' + (i + 1) + ') button');
      await p.tap('[data-slot="1"][data-by="-1"]'); check(await p.inputValue('#scores-name') === 'A9A', 'the arrows change one letter', await p.inputValue('#scores-name'));
      await p.tap('.scores-add'); await nap(1500); check(/live table/.test(await said(p)), 'Last Light is live', await said(p)); await snap(p, 'scores-light');
    },
    queue: async function () {
      // The connection goes while playing, and the page is closed before it's back.
      var p = await open('games/convoy/index.html', PHONE); await p.tap('.play, #play, main button'); await nap(1500);
      check(await until(p, function () { return CONVOY_SERVER.known(); }, 9000), 'the server is known'); await p.context().setOffline(true);
      check(await until(p, function () { return document.querySelector('#scores-open') && !document.querySelector('#scores-open').hidden && document.querySelector('#scores-open').offsetWidth; }, 150000), 'the button is there offline'); await nap(700);
      check(/back online/.test(await add(p, 'LTR')), 'an offline score is kept', await said(p)); await snap(p, 'scores-kept');
      var state = await p.context().storageState(); await p.context().close();
      var c = await b.newContext({ storageState: state }), q = await c.newPage(); await c.addInitScript(function (a) { window.CONVOY_PLAY_SERVER = a; }, play); await q.goto(home); await nap(4500);
      var t = await table('convoy'); check(t.watched.concat(t.offline).some(function (r) { return r.name === 'LTR'; }), 'and arrives the next time any page is opened', t);
      check(await q.evaluate(function () { return localStorage.getItem('high-scores-queue') === '[]'; }), 'once');
      check(await q.isVisible('#scores-link'), 'the front page links to the scores'); await q.click('#scores-link'); await nap(1200); await snap(q, 'scores-page');
      check(/LTR/.test(await q.innerText('#tables')), 'the scores page has it');
    },
    pad: async function () {
      // A controller, in a game with its own controller code and in one without
      var games = { 'hold-the-pass': function () { var s = PASS_GAME.sim(); s.score = 900; s.flags = 9; }, switchback: null };
      for (var g in games) {
        var c = await b.newContext({ viewport: { width: 1280, height: 720 } }), p = await c.newPage();
        await c.addInitScript(function (a) { window.CONVOY_PLAY_SERVER = a; var pad = window.PAD_ = { id: 'xbox', index: 0, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, function () { return { pressed: false, value: 0 }; }) }; navigator.getGamepads = function () { return [pad]; }; }, play);
        p.on('pageerror', function (e) { bad++; console.log('ERROR', e.stack); });
        await p.goto(home + 'games/' + g + '/index.html'); await nap(700);
        var press = async function (i) { await p.evaluate(function (i) { PAD_.buttons[i] = { pressed: true, value: 1 }; }, i); await nap(150); await p.evaluate(function (i) { PAD_.buttons[i] = { pressed: false, value: 0 }; }, i); await nap(200); };
        await press(0); await nap(500);
        if (g === 'switchback') { await p.evaluate(function () { SWITCHBACK_GAME.drive({}); }); await until(p, function () { return SWITCHBACK_GAME.state() === 'over'; }, 90000); }
        else { await p.evaluate(games[g]); await p.evaluate(function () { setInterval(function () { var g = document.querySelector('#send'); if (g && !g.disabled && PASS_GAME.state() === 'playing') g.click(); }, 400); }); await until(p, function () { return PASS_GAME.state() === 'over'; }, 120000); }
        await nap(1800);
        for (var i = 0; i < 9 && await p.evaluate(function () { return document.activeElement.id; }) !== 'scores-open'; i++) await press(i < 3 ? 13 : 15);
        check(await p.evaluate(function () { return document.activeElement.id; }) === 'scores-open', g + ': the stick reaches High scores', await p.evaluate(function () { return document.activeElement.id; }));
        await press(0); check(await p.evaluate(function () { var d = document.querySelector('.scores'); return d && d.open; }), g + ': A opens it');
        for (i = 0; i < 3; i++) { await press(0); if (i < 2) await press(15); }
        await snap(p, 'scores-pad-' + g); var name = await p.inputValue('#scores-name'); check(name === 'AAA', g + ': letters by controller', name);
        await press(13); await press(13); await press(0); await nap(1500); check(/table/.test(await said(p)), g + ': added by controller', await said(p));
        await press(1); check(await p.evaluate(function () { return !document.querySelector('.scores').open && !document.querySelector('#panel').hidden; }), g + ': B closes only the window'); await c.close();
      }
    },
    powder: async function () {
      // A small phone, with the runs placed for us. Skiers go on to the finish from wherever they've got to.
      var p = await open('games/powder-day/index.html', { viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true }); await p.tap('#next');
      var over = await until(p, function () {
        var g = POWDER_GAME, n = document.getElementById('next'); if (g.state === 'over') return true;
        if (g.state === 'build') document.getElementById('done').click();
        else if (g.state === 'ski') { g.advance(12); g.heat && g.heat.run.skiers.forEach(function (s) { s.y = Math.max(s.y, 419); }); g.advance(4); }
        else n.click();
      }, 120000); await nap(1200);
      var best = await p.evaluate(function () { return POWDER_GAME.match.best; });
      check(over && best > 0, 'Powder Day ends with a best run of ' + best); await snap(p, 'scores-powder-end');
      check(/live table/.test(await add(p, 'PWD')), 'and is live', await said(p)); await snap(p, 'scores-powder');
      check((await table('powder-day')).watched.some(function (r) { return r.name === 'PWD' && r.value === best; }), 'with the best run from the game');
    },
    saved: async function () {
      // Supply Line put down and picked up again keeps the same run.
      var p = await open('games/supply-line/index.html'); await p.click('#again'); await nap(1500);
      var id = await p.evaluate(function () { return localStorage.getItem('high-scores-run-supply-line-gorge-people'); }); check(id, 'Supply Line: a run is being followed');
      await nap(6000); await p.reload(); await p.click('#again'); await nap(1500);
      check(id && id === await p.evaluate(function () { return localStorage.getItem('high-scores-run-supply-line-gorge-people'); }), 'and is picked up after a reload');
      // The score can go in at any pause, and again when it's higher.
      async function build(n) {
        await p.evaluate(function (n) { var s = SUPPLY_GAME.sim(); while (s.tile() < n) { var g = s.stageNow().needs, b = s.buildings[s.site]; Object.keys(g).forEach(function (k) { b.stock[k] = g[k]; }); s.step(); } }, n);
        await until(p, function () { return SUPPLY_GAME.state() === 'paused'; }, 20000); await nap(900); await p.click('#again'); await nap(600); await p.keyboard.press('KeyP'); await nap(900);
      }
      await build(4); var people = await p.evaluate(function () { return SUPPLY_GAME.sim().people(); });
      check(/live table/.test(await add(p, 'SUP')), 'four projects go in the live table', await said(p));
      check((await table('supply-line-gorge-people')).watched.some(function (r) { return r.name === 'SUP' && r.value === people; }), 'with as many people as the game shows');
      await p.click('.scores-close'); await p.click('#again'); await build(12); check(/couldn’t accept/.test(await add(p, 'SUP')), 'a city in a few seconds is refused', await said(p));
      var q = await open('games/trail-crew/index.html'); await q.click('#go'); await nap(1500); check(await q.evaluate(function () { return !!localStorage.getItem('high-scores-run-trail-crew'); }), 'Trail Crew: a run is being followed');
      await q.evaluate(function () { CREW_GAME.world().time = 4000; }); await nap(9000); await q.evaluate(function () { var w = CREW_GAME.world(); w.won = true; w.events.push({ type: 'won' }); });
      await until(q, function () { return CREW_GAME.state() === 'over'; }, 9000); await nap(900); check(/offline table/.test(await add(q, 'CRW')), 'a clock that jumps is listed as offline', await said(q)); await snap(q, 'scores-crew');
      var w = await open('games/winch-out/index.html', PHONE); await w.tap('#main'); await nap(1000); await w.evaluate(function () { var s = WINCH_GAME.sim(); s.time = 90; s.over = 'won'; s.events && s.events.push({ type: 'won' }); });
      await nap(1000);
    },
    without: async function () {
      // No server set, a dead one, and one that answers nonsense: games just play.
      for (var a of [null, 'http://localhost:9', home + 'nothing']) {
        var p = await open('games/switchback/index.html', null, a); await p.click('#again'); await nap(500);
        await p.evaluate(function () { var s = SWITCHBACK_GAME.sim(), d = new SWITCHBACK_SIM.Driver({}); while (!s.over) { d.drive(s); s.step(1 / 60); } });
        check(await until(p, function () { return SWITCHBACK_GAME.state() === 'over'; }, 20000) && !await p.isVisible('#scores-open'), 'without a server (' + a + ') the game ends as before');
        await p.goto(home); await nap(400); check(!await p.isVisible('#scores-link'), 'and the front page has no link');
      }
      var c = await b.newContext(), q = await c.newPage(); q.on('pageerror', function (e) { bad++; console.log('ERROR', e.stack); });
      await c.route(/assets\/(server|scores)\.js/, function (r) { r.abort(); });
      for (var g of ['convoy', 'hold-the-pass', 'switchback', 'last-light', 'winch-out', 'supply-line', 'trail-crew', 'mind-the-gap', 'powder-day']) { await q.goto(home + 'games/' + g + '/index.html'); await nap(200); await q.keyboard.press('Space'); await nap(700); }
      await q.goto(home); check(await q.evaluate(function () { return document.querySelectorAll('#games a').length === CONVOY_GAMES.length; }), 'every page works if the files are blocked');
    }
  };
  var only = process.env.ONLY ? process.env.ONLY.split(',') : Object.keys(parts);
  await Promise.all(only.map(function (n) { return parts[n]().catch(function (e) { bad++; console.log('FAIL', n, e.message.slice(0, 600)); }); }));
  await b.close(); web.close(); console.log(bad ? bad + ' wrong' : 'all fine'); process.exit(bad ? 1 : 0);
})();
