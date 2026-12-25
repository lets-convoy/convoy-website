// Three people on one screen, two on the keyboard and one with a pretend controller: node tests/here.js [folder for pictures]
var chromium = require('playwright').chromium, path = require('path'), out = process.argv[2], bad = 0;
function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); }
(async function () {
  var b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  p.on('pageerror', function (e) { check(false, e.stack); });
  await p.addInitScript(function () {
    var g = window.PAD = { id: 'Xbox Wireless Controller (Vendor: 045e)', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: [] };
    for (var i = 0; i < 17; i++) g.buttons.push({ pressed: false, value: 0 });
    navigator.getGamepads = function () { return [window.PAD, null, null, null]; };
  });
  await p.goto('file://' + path.join(__dirname, '..', 'index.html')); await p.waitForTimeout(500);
  function set(i, v) { return p.evaluate(function (a) { PAD.buttons[a[0]] = { pressed: a[1] > 0.3, value: a[1] }; }, [i, v]); }
  async function hit(i) { await set(i, 1); await p.waitForTimeout(90); await set(i, 0); await p.waitForTimeout(90); }
  function get(what) { return p.evaluate(what); }
  function trucks() { return get('WINCH_GAME.team().seats.map(function (o) { return o.truck; }).join()'); }
  function inputs() { return get('WINCH_GAME.team().seats.map(function (o) { return o.input.gas; }).join()'); }
  function snap(n) { return out ? p.screenshot({ path: path.join(out, 'here-' + n + '.png') }) : null; }

  await p.click('#together'); await p.click('#here');
  await p.keyboard.press('Space'); await p.keyboard.press('Enter'); await hit(0);
  check(await get('WINCH_GAME.team().seats.length') === 3 && await trucks() === '0,1,2', 'three join, a truck each'); await snap('join');
  await p.keyboard.press('Space'); await p.waitForTimeout(600);
  if (await get('WINCH_GAME.state()') !== 'playing') await p.click('#main');
  await p.waitForTimeout(600); check(await get('WINCH_GAME.state()') === 'playing', 'the run starts'); await snap('play');
  await p.keyboard.down('KeyD'); await p.waitForTimeout(200); check(await inputs() === '1,0,0', 'left keys drive only their truck');
  await p.keyboard.down('ArrowRight'); await set(7, 1); await p.waitForTimeout(600); check(await inputs() === '1,1,1', 'all three drive at once');
  check(await get('WINCH_GAME.sim().trucks.every(function (t) { return t.body.vx > 0.5; })'), 'and all three move');
  await p.keyboard.up('KeyD'); await p.keyboard.up('ArrowRight'); await set(7, 0); await p.waitForTimeout(150); check(await inputs() === '0,0,0', 'letting go stops each');
  await p.keyboard.press('KeyE'); await hit(5); check(await trucks() === '0,1,2', 'nobody can take a truck somebody is using');
  await p.keyboard.press('KeyP'); await p.waitForTimeout(150); var at = await get('WINCH_GAME.sim().time'); await p.waitForTimeout(300);
  check(await get('WINCH_GAME.state()') === 'paused' && await get('WINCH_GAME.sim().time') === at, 'pause stops the screen'); await snap('pause');
  await hit(9); if (await get('WINCH_GAME.state()') !== 'playing') await p.click('#main');
  var n = await get('WINCH_GAME.sim().rewinds'); await hit(3); check(await get('WINCH_GAME.sim().rewinds') === n + 1, 'a controller can rewind');
  await get('(function () { var s = WINCH_GAME.sim(); s.over = "rolled"; s.rolled = 2; s.events.push({ type: "rolled", truck: 2 }); })()'); await p.waitForTimeout(2600);
  check(await get('WINCH_GAME.state()') === 'rolled', 'a rollover ends the go'); await snap('rolled');
  await p.waitForTimeout(1000); await hit(0); await p.waitForTimeout(200); if (await get('WINCH_GAME.state()') !== 'playing') await p.click('#main');
  check(await get('WINCH_GAME.state()') === 'playing' && !await get('WINCH_GAME.sim().over'), 'and rewinding carries on');
  await get('(function () { var s = WINCH_GAME.sim(); s.over = "won"; s.events.push({ type: "won" }); })()'); await p.waitForTimeout(3600);
  check(await get('WINCH_GAME.state()') === 'over', 'the run can be won'); await snap('over');
  check(await get('!Object.keys(localStorage).some(function (k) { return /winch.*best/.test(k); })'), 'no one person’s best is saved from a group run');
  console.log(bad ? bad + ' problems' : 'all ok'); await b.close(); process.exit(bad ? 1 : 0);
})();
