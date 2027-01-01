// The keyboard, the traffic tools, undo and Escape through the real page: node tests/controls.js [folder for pictures]
var chromium = require('playwright').chromium, path = require('path'), out = process.argv[2], bad = 0;
(async function () {
  var b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  p.on('pageerror', function (e) { bad++; console.log('ERROR', e.stack); });
  // Tiles are counted from the corner of the first piece of land.
  await p.addInitScript(function () { window.C = function (x, y) { var s = SUPPLY_GAME.sim(), r = s.region, a = r.tiles[0].at; return (y + a[1] * r.tileH) * s.W + x + a[0] * r.tileW; }; });
  await require('./map.js')(p, 'gorge'); await p.goto('file://' + path.join(__dirname, '..', 'index.html')); await p.waitForTimeout(400);
  function ok(v, words) { if (!v) bad++; console.log((v ? 'ok   ' : 'FAIL ') + words); }
  function look(f, a) { return p.evaluate(f, a); }
  async function keys(list) { for (var k of list.split(' ')) await p.keyboard.press(k); await p.waitForTimeout(80); }
  var state = function () { return look(function () { return SUPPLY_GAME.state(); }); };
  await p.click('#maps button:has-text("New game")'); await p.focus('#again');
  await keys('Space'); ok(await state() === 'playing', 'Space starts');
  await keys('d'); await keys('Enter'); await keys('Tab'); 
  ok(await look(function () { return document.activeElement.textContent; }) !== '', 'Tab reaches the buttons');
  await look(function () { document.querySelector('#rows .build').focus(); }); await keys('Enter');
  ok(await look(function () { var s = SUPPLY_GAME.sim(); return !!s.buildings[C(1, 10)]; }), 'a camp by keyboard');
  // From the forest at 1,10 to the plot at 3,7: right along the map is S or down, back is D or right.
  await keys('s s d d d Enter'); await look(function () { document.querySelector('#rows .build').focus(); }); await keys('Enter');
  ok(await look(function () { var s = SUPPLY_GAME.sim(); return !!s.buildings[C(3, 7)]; }), 'a sawmill by keyboard');
  await keys('2 a a a w w Space s d d d s Space');
  ok(await look(function () { var s = SUPPLY_GAME.sim(); return s.options(C(1, 10))[0].road; }), 'a road by keyboard');
  await keys('w w a a a Enter + +'); ok(await look(function () { return SUPPLY_GAME.sim().trucks.length; }) === 2, '+ adds trucks');
  await keys('-'); ok(await look(function () { return SUPPLY_GAME.sim().trucks.length; }) === 1, '- takes one off');
  await keys('Escape'); ok(await state() === 'playing', 'Escape lets go of what is picked first');
  await keys('Space s'); await keys('Escape'); ok(await state() === 'playing', 'then cancels a road being drawn');
  await keys('Escape'); ok(await state() === 'paused', 'then pauses'); await keys('Escape'); ok(await state() === 'paused', 'and never leaves'); await keys('p');
  await keys('z'); ok(await look(function () { var s = SUPPLY_GAME.sim(); return !s.options(C(1, 10))[0].road; }), 'Z takes the road back');
  await keys('c'); ok(await look(function () { return localStorage.getItem('supply-line-next-colors'); }) === 'off', 'C turns the road colors off'); await keys('c');
  await keys('m'); ok(await p.getAttribute('#mute', 'aria-pressed') === 'true', 'M mutes'); await keys('f f'); ok(await p.textContent('#fast') === '3×', 'F speeds up');
  // The tools, with the mouse.
  await look(function () { SUPPLY_GAME.sim().stage = 3; SUPPLY_GAME.sim().events.push({ type: 'stage' }); }); await p.waitForTimeout(400);
  async function at(x, y) { return look(function (a) { return SUPPLY_GAME.at(C(a[0], a[1])); }, [x, y]); }
  async function drag(tool, list) { await p.click('#tool-' + tool); for (var i = 0; i < list.length; i++) { var q = await at(list[i][0], list[i][1]); await p.mouse.move(q[0], q[1], { steps: 8 }); if (!i) await p.mouse.down(); } await p.mouse.up(); await p.waitForTimeout(60); }
  async function click(tool, x, y) { await p.click('#tool-' + tool); var q = await at(x, y); await p.mouse.click(q[0], q[1]); await p.waitForTimeout(60); }
  await drag('road', [[3, 9], [8, 9]]); await drag('road', [[6, 7], [6, 11]]);
  await click('overpass', 6, 9); ok(await look(function () { var s = SUPPLY_GAME.sim(); return s.over[C(6, 9)]; }), 'tapping a crossroads makes an overpass');
  await click('oneway', 4, 9); ok(await look(function () { var s = SUPPLY_GAME.sim(); return s.oneway(C(4, 9), 0) || s.oneway(C(4, 9), 2); }), 'tapping a road makes it one-way');
  await drag('overpass', [[4, 11], [4, 8]]); ok(await look(function () { var s = SUPPLY_GAME.sim(); return s.over[C(4, 9)]; }), 'drawing with Overpass goes over');
  if (out) await p.screenshot({ path: path.join(out, 'tools.png') });
  await drag('remove', [[3, 9], [5, 9]]); ok(await look(function () { var s = SUPPLY_GAME.sim(); return !s.ways(C(5, 9)) && !s.over[C(4, 9)]; }), 'dragging with Remove clears a road');
  // Clearing a side road with the mouse leaves the road it meets, and the box of a crossroads can make it an overpass.
  await p.click('#undo'); await p.waitForTimeout(60); await drag('remove', [[4, 11], [4, 9]]); ok(await look(function () { var s = SUPPLY_GAME.sim(); return !s.ways(C(4, 10)) && s.link(C(4, 9), 0) && s.link(C(4, 9), 2); }), 'clearing a side road leaves the main one');
  await p.click('#undo'); await p.waitForTimeout(60); await click('look', 4, 9); await p.click('#rows button:has-text("crossroads")'); ok(await look(function () { var s = SUPPLY_GAME.sim(); return s.junction(C(4, 9)); }), 'an overpass can go back to a crossroads from its box');
  await p.click('#rows button:has-text("overpass")'); ok(await look(function () { var s = SUPPLY_GAME.sim(); return s.over[C(4, 9)]; }), 'and the other way');
  await keys('Escape'); await drag('remove', [[3, 9], [5, 9]]);
  await p.click('#undo'); await p.waitForTimeout(60); ok(await look(function () { var s = SUPPLY_GAME.sim(); return s.ways(C(5, 9)) && s.over[C(4, 9)]; }), 'Undo brings back the road and its overpass');
  // Sliding back along a road shortens it.
  await p.click('#tool-road'); var q = await at(8, 4); await p.mouse.move(q[0], q[1]); await p.mouse.down(); q = await at(3, 4); await p.mouse.move(q[0], q[1], { steps: 10 }); q = await at(7, 4); await p.mouse.move(q[0], q[1], { steps: 10 }); await p.mouse.up();
  ok(await look(function () { var s = SUPPLY_GAME.sim(); return s.ways(C(7, 4)) === 1 && !s.ways(C(5, 4)); }), 'sliding back shortens the road');
  var saved = await look(function () { return JSON.stringify(SUPPLY_GAME.sim().design()); }); await p.reload(); await p.waitForTimeout(400); await p.click('#again');
  ok(await look(function () { return JSON.stringify(SUPPLY_GAME.sim().design()); }) === saved, 'a reload brings back the same map');
  await p.keyboard.press('Escape'); await p.click('#restart'); ok(await state() === 'paused', 'Start over asks first'); await p.click('#restart'); ok(await look(function () { return SUPPLY_GAME.sim().trucks.length + SUPPLY_GAME.sim().stage; }) === 0, 'then clears the map');
  ok(await look(function () { return Object.keys(localStorage).every(function (k) { return !k.indexOf('supply-line-'); }); }), 'every saved key starts with supply-line-');
  await b.close(); console.log(bad ? 'FAIL ' + bad : 'all fine'); process.exitCode = bad ? 1 : 0;
})().catch(function (e) { console.log('FAIL', e); process.exit(1); });
