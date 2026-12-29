// Checks the counting in assets/stats.js against a pretend stats server: what is sent, when nothing should be, and that games don't mind it failing.
// node assets/tests/stats.js [Umami's own script.js, to use instead of the short stand-in in pretend.js]
var pretend = require('./pretend.js'), events = pretend.events, has = pretend.has, SITE = pretend.SITE, root = pretend.root, bad = 0;
function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); }

(async function () {
  var site = await pretend(process.argv[2]), open = site.open;
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function score(p) { return p.locator('#game-score').innerText().then(function (t) { return +t.replace(/\D/g, ''); }); }
  var game = SITE + 'games/convoy/index.html';

  async function journey() {
    var p = await open(SITE + '?from=ABCDEF');
    check(p.sent.length === 1 && !p.sent[0].body.name && p.sent[0].body.url === '/', 'the front page is counted as /');
    await p.evaluate(function () { history.replaceState(null, '', '/?code=ABCDEF#join-GHIJKL'); }); await p.waitForTimeout(500);
    await p.keyboard.press('Space'); await p.waitForURL(/games\/convoy/); await p.waitForTimeout(500);
    var view = p.sent.filter(function (s) { return !s.body.name; }).pop().body;
    check(view.url === '/games/convoy/' && view.referrer === '/', 'then Convoy as /games/convoy/, from /');
    await p.evaluate(function () { window.SHORT = 300; });
    await p.keyboard.press('Space'); await p.waitForTimeout(6000);
    check(has(events(p, 'game-started')[0], { game: 'Convoy', level: 1, input: 'keyboard' }) && events(p, 'game-started').length === 1, 'starting sends game-started');
    var got = events(p, 'level-reached'); check(got.length && got[0].level === 2 && got.every(function (e, i) { return e.level === i + 2; }), 'each new level sends level-reached: ' + got.map(function (e) { return e.level; }));
    await p.keyboard.press('KeyP'); check(!events(p, 'run-ended').length, 'pausing doesn’t end the run');
    await p.click('#game-tiles button >> nth=0'); await p.waitForTimeout(200);
    check(has(events(p, 'run-ended')[0], { how: 'restarted' }) && events(p, 'game-started').length === 2, 'picking a level restarts');
    await p.click('#game-exit'); await p.waitForTimeout(200);
    check(events(p, 'run-ended').length === 2 && has(events(p, 'run-ended')[1], { how: 'left' }), 'Exit leaves, once');
    await p.evaluate(function () { window.SHORT = 0; });
    await p.keyboard.press('Space'); await p.waitForTimeout(500); await p.goto(SITE + '#join-MNOPQR'); await p.waitForTimeout(500);
    var last = events(p, 'run-ended').pop(); check(events(p, 'run-ended').length === 3 && has(last, { how: 'left', level: 1, through: 0 }), 'so does closing the page');
    check(!/join|ABCDEF|GHIJKL|MNOPQR|[?&](from|code)|index\.html/i.test(p.sent.map(function (s) { return s.raw; }).join()), 'no join codes, queries or hashes in anything sent');
    check(!(await p.context().cookies()).length, 'no cookies'); quiet(p, 'the journey');
  }
  // An invite link goes into the shell (party.html), and the page inside is the only one counted.
  async function invited() {
    var p = await open(SITE + '#join-ABCDEF'); await p.waitForTimeout(1500);
    var views = p.sent.filter(function (s) { return !s.body.name; });
    check(views.length === 1 && views[0].body.url === '/', 'an invite link counts the front page once: ' + views.map(function (s) { return s.body.url; }));
    check(!/join|ABCDEF|party/i.test(views.map(function (s) { return s.body.url; }).join()), 'with no join code'); quiet(p, 'an invite');
  }
  async function lost() {
    var p = await open(game, { init: function () { localStorage.setItem('convoy-level', 50); } });
    await p.keyboard.press('Space'); await p.keyboard.press('KeyP'); await p.click('#game-tiles button >> nth=49'); await p.keyboard.down('KeyD');
    await p.locator('#game-share').waitFor({ timeout: 55000 }); await p.waitForTimeout(700);
    var end = events(p, 'run-ended').pop();
    check(end.how === 'lost' && end.level === 50 && !!end.by && end.through % 10 === 0, 'losing says where and what to: ' + JSON.stringify(end));
    await p.click('#share-text'); await p.click('#share-picture'); await p.waitForTimeout(300);
    check(same(events(p, 'shared').map(function (e) { return e.what; }), ['text', 'picture']), 'Share is counted');
    var n = events(p, 'run-ended').length; await p.click('#game-again'); await p.waitForTimeout(300);
    check(events(p, 'run-ended').length === n && events(p, 'game-started').length === 3, 'driving again starts a new run and doesn’t end the old one twice'); quiet(p, 'a lost run');
  }
  async function touch() {
    var p = await open(game, {}, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await p.tap('#play'); await p.waitForTimeout(300); check(has(events(p, 'game-started')[0], { input: 'touch' }), 'a phone counts as touch');
  }
  async function pad() {
    var p = await open(game, { init: function () {
      window.PAD = { id: 'Xbox', index: 0, connected: true, axes: [0, 0, 0, 0], buttons: [] };
      for (var i = 0; i < 17; i++) window.PAD.buttons.push({ pressed: false, value: 0 });
      navigator.getGamepads = function () { return [window.PAD]; };
    } });
    await p.waitForTimeout(300); await p.evaluate(function () { PAD.buttons[0] = { pressed: true, value: 1 }; }); await p.waitForTimeout(400);
    check(has(events(p, 'game-started')[0], { input: 'controller' }), 'a controller counts as a controller');
  }
  function quiet(p, name) { check(!p.errors.length && !p.words.length, name + ': no errors and nothing in the console ' + p.errors.concat(p.words).join(' | ')); }
  // The game plays as it should whatever the stats server does.
  async function failing(name, how) {
    var p = await open(game, how);
    await p.keyboard.press('Space'); await p.waitForTimeout(400); var before = await score(p); await p.waitForTimeout(500);
    check(await score(p) > before, name + ': the game still plays');
    await p.click('#game-exit'); await p.waitForTimeout(200); check(!await p.locator('#game').isVisible(), name + ': and exits'); quiet(p, name);
    var note = await p.context().newPage(); await note.goto(SITE + 'privacy.html'); await note.waitForTimeout(200);
    check(/^(Don’t count me)?$/.test(await note.locator('#opt-out').innerText()), name + ': the privacy page works'); await p.context().close();
  }
  async function silent(name, address, how) {
    var p = await open(address, how); await p.keyboard.press('Space'); await p.waitForTimeout(600);
    check(await p.locator('#game').isVisible() && !p.asked, name + ': plays, and the stats server is never contacted'); quiet(p, name);
  }
  async function choice() {
    var p = await open(SITE + 'privacy.html'); check(p.sent.length === 1, 'the privacy page is counted');
    await p.click('#opt-out'); check(await p.locator('#opt-out').innerText() === 'Count me again', 'Don’t count me changes the button');
    var asked = p.asked; await p.goto(game); await p.waitForTimeout(500); await p.keyboard.press('Space'); await p.waitForTimeout(500); check(p.asked === asked, 'and nothing more is sent');
    await p.goto(SITE + 'privacy.html'); await p.click('#opt-out'); await p.goto(game); await p.waitForTimeout(500); check(p.asked > asked, 'until it’s pressed again'); quiet(p, 'choosing');
  }

  // Where people press on the front page, with it off and on.
  async function heatmap() {
    var wait = 2500, said = function (p) { return p.locator('#heatmap').isVisible(); }, tap = async function (p) { await p.mouse.click(5, 300); await p.mouse.wheel(0, 5000); await p.waitForTimeout(wait); };
    var p = await open(SITE, { heatmap: 0 }); await tap(p); await p.goto(SITE + 'privacy.html'); await p.waitForTimeout(300);
    check(!p.heat.length && !await said(p), 'with heatmaps off, nothing is sent, and the privacy page doesn’t mention them'); quiet(p, 'heatmaps off');
    p = await open(SITE + '?from=ABCDEF#join-ABCDEF', {}); await tap(p); await p.keyboard.press('Tab');
    await p.goto(game); await p.waitForTimeout(500); var n = p.heat.length, all = [].concat.apply([], p.heat.map(function (h) { return h.body.payload.events; }));
    var press = all.filter(function (e) { return e.type === 'click'; }), far = all.filter(function (e) { return e.type === 'scroll'; });
    check(press.length === 1 && press[0].x === 5 && press[0].y === 300 && far.length && far[far.length - 1].scrollPct > 50, 'as the site is, it sends the press and how far down: ' + JSON.stringify(all));
    check(all.every(function (e) { return e.url === '/'; }) && !/join|ABCDEF/i.test(p.heat.map(function (h) { return h.raw; }).join()), 'with no join code');
    await tap(p); await p.goto(SITE + 'privacy.html'); await p.waitForTimeout(300);
    check(p.heat.length === n, 'never from a game'); check(await said(p), 'and the privacy page says so');
    await p.click('#opt-out'); await p.goto(SITE); await p.waitForTimeout(400); await tap(p); await p.goto(SITE + 'privacy.html'); check(p.heat.length === n, 'nor from anyone who said no'); quiet(p, 'heatmaps on');
  }

  await Promise.all([journey(), invited(), lost(), touch(), pad(), choice(), heatmap()]);
  await Promise.all([
    failing('server down', { script: 'down', send: 'down' }), failing('server never answers', { script: 'slow', send: 'slow' }), failing('server broken', { script: 'broken', send: 'broken' }),
    failing('wrong script', { script: 'odd' }), failing('goes down later', { send: 'down' }), failing('breaks later', { send: 'broken' }), failing('ad blocker', { blocked: true }), failing('server down, heatmaps on', { heatmap: 1, script: 'down', send: 'down' })
  ]);
  await Promise.all([
    silent('localhost', 'http://localhost:8000/games/convoy/index.html'), silent('an artifact copy', 'https://abc.claudeusercontent.com/games/convoy/index.html'),
    silent('a file', 'file://' + root + '/games/convoy/index.html'), silent('no website ID yet', game, { id: '' }),
    silent('Do Not Track', game, { init: function () { Object.defineProperty(navigator, 'doNotTrack', { get: function () { return '1'; } }); } })
  ]);
  await site.close();
  console.log(bad ? bad + ' failed' : 'All good'); process.exit(bad ? 1 : 0);
})();
process.on('unhandledRejection', function (e) { console.error(e); process.exit(1); });
