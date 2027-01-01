// A pretend stats server, and a browser that plays the site from this folder as if it were letsconvoy.dev. For the other two files here.
var path = require('path'), fs = require('fs'), http = require('http'), chromium = require('playwright').chromium;
var root = path.join(__dirname, '../..'), pages = [];
var TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
var CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };

// Sends what Umami's does, before the address is cleaned: it leaves that to stats.js.
var STANDIN = '(' + function () {
  var set = document.currentScript.dataset, to = document.currentScript.src.replace('script.js', 'api/send');
  function send(more) {
    var p = window[set.beforeSend]('event', Object.assign({ website: set.websiteId, url: location.href, referrer: document.referrer, title: document.title }, more));
    return fetch(to, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'event', payload: p }) }).catch(function () {});
  }
  window.umami = { getSession: function () { return { cache: 'x' }; }, track: function (name, data) { return send({ name: name, data: data }); } };
  if (set.autoTrack !== 'false') send();
} + ')()';
var tracker = STANDIN;

// A real server, because a browser sends a closing page's last message where Playwright can't catch it.
// Each page in the test has its own folder on it, by number.
var server = http.createServer(function (q, r) {
  var part = /^\/(\d+)\/(script\.js|api\/send|api\/record)$/.exec(q.url), p = part && pages[part[1]], does = p && p.how[part[2] === 'script.js' ? 'script' : 'send'], text = '';
  if (!p) { r.writeHead(404); return r.end(); }
  if (q.method === 'OPTIONS') { r.writeHead(204, CORS); return r.end(); }
  p.asked++;
  q.on('data', function (d) { text += d; });
  q.on('end', function () {
    if (part[2] === 'api/record') p.heat.push({ raw: text + JSON.stringify(q.headers), body: JSON.parse(text) });
    else if (q.method === 'POST') p.sent.push({ raw: text + JSON.stringify(q.headers), body: JSON.parse(text).payload });
    if (does === 'slow') return;
    if (does === 'down') return q.socket.destroy();
    if (does === 'broken') { r.writeHead(502, Object.assign({ 'Content-Type': 'text/html' }, CORS)); return r.end('<h1>Bad gateway</h1>'); }
    r.writeHead(200, Object.assign({ 'Content-Type': q.method === 'POST' ? 'application/json' : 'text/javascript' }, CORS));
    r.end(q.method === 'POST' ? '{"cache":"x"}' : does === 'odd' ? 'var nothing = 1;' : tracker);
  });
});

// Answers with { open, close }. script: Umami's own script.js, to use instead of the stand-in.
module.exports = async function (script) {
  if (script) tracker = fs.readFileSync(script, 'utf8');
  await new Promise(function (r) { server.listen(0, '127.0.0.1', r); });
  // Nothing in the test may reach the real one.
  var b = await chromium.launch({ args: ['--host-resolver-rules=MAP stats.letsconvoy.dev ~NOTFOUND', '--disable-features=LocalNetworkAccessChecks,PrivateNetworkAccessChecks'] });
  // how: { script, send: what goes wrong with the stats server's script, or with sending. id: the website ID. heatmap: the share of visits, if not as it is in stats.js. init: runs before the page. blocked: an ad blocker removed stats.js }
  async function open(address, how, options) {
    how = how || {};
    var c = await b.newContext(Object.assign({ viewport: { width: 1000, height: 700 } }, options)), p = await c.newPage();
    p.how = how; p.sent = []; p.heat = []; p.asked = 0; var number = pages.push(p) - 1; p.errors = []; p.words = [];
    p.on('pageerror', function (e) { p.errors.push(e.message); });
    p.on('console', function (m) { if (!/Failed to load resource/.test(m.text())) p.words.push(m.text()); }); // The browser's own words, not ours.
    await c.addInitScript(function () { try { localStorage.setItem('high-scores-auto', 'false'); } catch (e) {} }); // Nobody is asked for initials before a game
    if (how.init) await c.addInitScript(how.init);
    await c.route(function (u) { return /^https?:$/.test(u.protocol); }, function (r) {
      var u = new URL(r.request().url());
      if (u.port === String(server.address().port)) return r.continue();
      // Match on the address, not the file: Windows paths have backslashes
      var file = path.join(root, u.pathname.replace(/\/$/, '/index.html'));
      if (!fs.existsSync(file) || how.blocked && /stats\.js$/.test(u.pathname)) return r.abort('blockedbyclient');
      var data = fs.readFileSync(file);
      if (/assets\/stats\.js$/.test(u.pathname)) data = String(data).replace(/var WEBSITE = '.*?'/, "var WEBSITE = '" + ('id' in how ? how.id : 'test-id') + "'").replace('https://stats.letsconvoy.dev', 'http://127.0.0.1:' + server.address().port + '/' + number);
      if (/assets\/stats\.js$/.test(u.pathname) && 'heatmap' in how) data = data.replace(/var HEATMAP = [\d.]+/, 'var HEATMAP = ' + how.heatmap);
      if (/convoy\/game\.js$/.test(u.pathname)) data = String(data).replace('g.x + 8500', 'g.x + (window.SHORT || 8500)'); // Short, empty levels when a test asks.
      return r.fulfill({ contentType: TYPES[path.extname(file)] || 'application/octet-stream', body: data });
    });
    await p.goto(address); await p.waitForTimeout(500);
    return p;
  }
  return { open: open, close: function () { return b.close(); } };
};
module.exports.SITE = 'https://letsconvoy.dev/'; module.exports.root = root;
module.exports.events = function (p, name) { return p.sent.filter(function (s) { return s.body.name === name; }).map(function (s) { return s.body.data; }); };
module.exports.has = function (a, want) { return !!a && Object.keys(want).every(function (k) { return a[k] === want[k]; }); };
