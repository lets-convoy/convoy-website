// Checks the counting in assets/stats.js against a pretend stats server: what is sent, when nothing should be, and that games don't mind it failing.
// node assets/tests/stats.js [Umami's own script.js, to use instead of the short stand-in below]
var path = require('path'), fs = require('fs'), http = require('http'), chromium = require('playwright').chromium;
var root = path.join(__dirname, '../..'), bad = 0, SITE = 'https://letsconvoy.dev/', pages = [];
var TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
var CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); }

// Sends what Umami's does, before the address is cleaned: it leaves that to stats.js.
var STANDIN = '(' + function () {
  var set = document.currentScript.dataset, to = document.currentScript.src.replace('script.js', 'api/send');
  function send(more) {
    var p = window[set.beforeSend]('event', Object.assign({ website: set.websiteId, url: location.href, referrer: document.referrer, title: document.title }, more));
    return fetch(to, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'event', payload: p }) }).catch(function () {});
  }
  window.umami = { track: function (name, data) { return send({ name: name, data: data }); } };
  send();
} + ')()';
var tracker = process.argv[2] ? fs.readFileSync(process.argv[2], 'utf8') : STANDIN;

// A real server, because a browser sends a closing page's last message where Playwright can't catch it.
// Each page in the test has its own folder on it, by number.
var server = http.createServer(function (q, r) {
  var part = /^\/(\d+)\/(script\.js|api\/send)$/.exec(q.url), p = part && pages[part[1]], does = p && p.how[part[2] === 'script.js' ? 'script' : 'send'], text = '';
  if (!p) { r.writeHead(404); return r.end(); }
  if (q.method === 'OPTIONS') { r.writeHead(204, CORS); return r.end(); }
  p.asked++;
  q.on('data', function (d) { text += d; });
  q.on('end', function () {
    if (q.method === 'POST') p.sent.push({ raw: text + JSON.stringify(q.headers), body: JSON.parse(text).payload });
    if (does === 'slow') return;
    if (does === 'down') return q.socket.destroy();
    if (does === 'broken') { r.writeHead(502, Object.assign({ 'Content-Type': 'text/html' }, CORS)); return r.end('<h1>Bad gateway</h1>'); }
    r.writeHead(200, Object.assign({ 'Content-Type': q.method === 'POST' ? 'application/json' : 'text/javascript' }, CORS));
    r.end(q.method === 'POST' ? '{"cache":"x"}' : does === 'odd' ? 'var nothing = 1;' : tracker);
  });
}).listen(0, '127.0.0.1', async function () {
  // Nothing in the test may reach the real one.
  var b = await chromium.launch({ args: ['--host-resolver-rules=MAP stats.letsconvoy.dev ~NOTFOUND', '--disable-features=LocalNetworkAccessChecks,PrivateNetworkAccessChecks'] });
  // how: { script, send: what goes wrong with the stats server's script, or with sending. id: the website ID. init: runs before the page. blocked: an ad blocker removed stats.js }
  async function open(address, how, options) {
    how = how || {};
    var c = await b.newContext(Object.assign({ viewport: { width: 1000, height: 700 } }, options)), p = await c.newPage();
    p.how = how; p.sent = []; p.asked = 0; var number = pages.push(p) - 1; p.errors = []; p.words = [];
    p.on('pageerror', function (e) { p.errors.push(e.message); });
    p.on('console', function (m) { if (!/Failed to load resource/.test(m.text())) p.words.push(m.text()); }); // The browser's own words, not ours.
    if (how.init) await c.addInitScript(how.init);
    await c.route(function (u) { return /^https?:$/.test(u.protocol); }, function (r) {
      var u = new URL(r.request().url());
      if (u.port === String(server.address().port)) return r.continue();
      var file = path.join(root, u.pathname.replace(/\/$/, '/index.html'));
      if (!fs.existsSync(file) || how.blocked && /stats\.js$/.test(file)) return r.abort('blockedbyclient');
      var data = fs.readFileSync(file);
      if (/assets\/stats\.js$/.test(file)) data = String(data).replace(/var WEBSITE = '.*?'/, "var WEBSITE = '" + ('id' in how ? how.id : 'test-id') + "'").replace('https://stats.letsconvoy.dev', 'http://127.0.0.1:' + server.address().port + '/' + number);
      if (/convoy\/game\.js$/.test(file)) data = String(data).replace('g.x + 8500', 'g.x + (window.SHORT || 8500)'); // Short, empty levels when a test asks.
      return r.fulfill({ contentType: TYPES[path.extname(file)] || 'application/octet-stream', body: data });
    });
    await p.goto(address); await p.waitForTimeout(500);
    return p;
  }
  function events(p, name) { return p.sent.filter(function (s) { return s.body.name === name; }).map(function (s) { return s.body.data; }); }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function has(a, want) { return !!a && Object.keys(want).every(function (k) { return a[k] === want[k]; }); }
  function score(p) { return p.locator('#game-score').innerText().then(function (t) { return +t.replace(/\D/g, ''); }); }
  var game = SITE + 'games/convoy/index.html';

  async function journey() {
    var p = await open(SITE + '?from=ABCDEF#join-ABCDEF');
    check(p.sent.length === 1 && !p.sent[0].body.name && p.sent[0].body.url === '/', 'the front page is counted as /');
    await p.evaluate(function () { history.replaceState(null, '', '/?code=ABCDEF#join-GHIJKL'); }); await p.waitForTimeout(500);
    await p.keyboard.press('Space'); await p.waitForURL(/convoy/); await p.waitForTimeout(500);
    var view = p.sent.filter(function (s) { return !s.body.name; }).pop().body;
    check(view.url === '/games/convoy/' && view.referrer === '/', 'then Convoy as /games/convoy/, from /');
    await p.evaluate(function () { window.SHORT = 300; });
    await p.keyboard.press('Space'); await p.waitForTimeout(6000);
    check(has(events(p, 'game-started')[0], { level: 1, input: 'keyboard' }) && events(p, 'game-started').length === 1, 'starting sends game-started');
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

  await Promise.all([journey(), lost(), touch(), pad(), choice()]);
  await Promise.all([
    failing('server down', { script: 'down', send: 'down' }), failing('server never answers', { script: 'slow', send: 'slow' }), failing('server broken', { script: 'broken', send: 'broken' }),
    failing('wrong script', { script: 'odd' }), failing('goes down later', { send: 'down' }), failing('breaks later', { send: 'broken' }), failing('ad blocker', { blocked: true })
  ]);
  await Promise.all([
    silent('localhost', 'http://localhost:8000/games/convoy/index.html'), silent('an artifact copy', 'https://abc.claudeusercontent.com/games/convoy/index.html'),
    silent('a file', 'file://' + root + '/games/convoy/index.html'), silent('no website ID yet', game, { id: '' }),
    silent('Do Not Track', game, { init: function () { Object.defineProperty(navigator, 'doNotTrack', { get: function () { return '1'; } }); } })
  ]);
  await b.close();
  console.log(bad ? bad + ' failed' : 'All good'); process.exit(bad ? 1 : 0);
});
process.on('unhandledRejection', function (e) { console.error(e); process.exit(1); });
