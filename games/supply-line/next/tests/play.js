// Plays the first map's first land by hand, through the real page: node tests/play.js <where> [folder for pictures] [layout]
// where: desktop, upright, sideways, small (320 wide), short (568 x 320). layout: careful (default) or careless.
// Every road is drawn with the mouse or a finger and every button is pressed. Only the waiting is sped up.
var chromium = require('playwright').chromium, path = require('path');
var where = process.argv[2] || 'desktop', out = process.argv[3], layout = process.argv[4] || 'careful';
var SIZES = { desktop: [1280, 720], upright: [390, 844], sideways: [844, 390], small: [320, 568], short: [568, 320], wide: [1920, 1080] }, size = SIZES[where], phone = where !== 'desktop' && where !== 'wide', bad = 0, shots = 0;
// What to do in each stage. b: build, r: road by its corners (the pointer visits each one), o: the same with the overpass, t: trucks.
var PLANS = {
  careful: [
    ['b logging 1,10', 'b sawmill 3,7', 'r 1,10 2,10 2,7 3,7', 't 1,10 3,7 2', 'r 3,7 3,6 1,6 1,3 5,3', 't 3,7 5,3 3'],
    ['b quarry 9,10', 'r 9,10 9,9 8,9 8,6 9,6 9,3 5,3', 't 9,10 5,3 3', 't 1,10 3,7 1'],
    ['t 3,7 5,3 2', 't 9,10 5,3 3'],
    ['b mine 0,6', 'b logging 10,6', 'b smelter 7,7', 'o 10,6 10,7 7,7', 'r 0,6 1,6', 'r 3,6 4,6 4,7 7,7', 'r 7,7 7,6 6,6 6,4 5,4 5,3', 't 0,6 7,7 3', 't 10,6 7,7 1', 't 7,7 5,3 3'],
    ['t 0,6 7,7 2', 't 10,6 7,7 1', 't 7,7 5,3 2', 't 3,7 5,3 1', 't 9,10 5,3 2', 't 1,10 3,7 1']
  ],
  careless: [
    ['b logging 1,10', 'b sawmill 3,7', 'r 1,10 2,10 2,7 3,7', 't 1,10 3,7 2', 'r 3,7 4,7 4,4 5,4 5,3', 't 3,7 5,3 3'],
    ['b quarry 9,10', 'r 9,10 9,9 4,9 4,7', 't 9,10 5,3 3', 't 1,10 3,7 1'],
    ['t 3,7 5,3 2', 't 9,10 5,3 3'],
    ['b mine 0,6', 'b smelter 7,7', 'r 0,6 4,6', 'r 4,6 6,6 6,7 7,7', 'r 2,7 2,6', 't 0,6 7,7 3', 't 1,10 7,7 3', 't 7,7 5,3 1'],
    ['t 1,10 3,7 1', 't 9,10 5,3 1', 't 0,6 7,7 2', 't 1,10 7,7 2', 't 7,7 5,3 3']
  ]
};
(async function () {
  var b = await chromium.launch(), c = await b.newContext({ viewport: { width: size[0], height: size[1] }, hasTouch: phone, isMobile: phone, deviceScaleFactor: phone ? 2 : 1 }), p = await c.newPage();
  p.on('pageerror', function (e) { bad++; console.log('ERROR', e.stack); });
  p.on('console', function (m) { if (m.type() === 'error' && !/cancelable=false/.test(m.text())) { // That one is Chromium's own, about the touches this sends.
      bad++; console.log('CONSOLE', m.text()); } });
  await require('./map.js')(p, 'gorge'); await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await p.waitForTimeout(500);
  var cdp = await c.newCDPSession(p);
  function look(f, a) { return p.evaluate(f, a); }
  function check(ok, words) { if (!ok) bad++; if (!ok || !/^\./.test(words)) console.log((ok ? 'ok   ' : 'FAIL ') + words); }
  async function fits(name) { // Nothing past the edges, clipped, or too small to press.
    var list = await look(function () {
      var out = [], W = innerWidth, H = innerHeight;
      document.querySelectorAll('#game button, #game a, .hud > *, .facts > *, #tools span, #info, #tools, #panel, #banner, #needs > span, #tip, .row > *').forEach(function (e) {
        var r = e.getBoundingClientRect(), st = getComputedStyle(e), box = e.closest('#panel, #info'), id = e.id || e.className || e.textContent;
        if (!r.width || st.visibility === 'hidden') return;
        if (r.left < -1 || r.right > W + 1 || (!box || box === e) && (r.top < -1 || r.bottom > H + 1)) out.push(id + ' is off the screen');
        if (e.closest('#tools button') && e.tagName === 'SPAN') { var o = e.parentElement.getBoundingClientRect(); if (r.left < o.left || r.right > o.right) out.push(id + ' sticks out of its button'); }
        if (e.scrollWidth > e.clientWidth + 1 && st.display !== 'inline') out.push(id + ' is clipped');
        if (/^(BUTTON|A)$/.test(e.tagName) && (r.height < 43.5 || r.width < 43.5)) out.push(id + ' is ' + Math.round(r.width) + 'x' + Math.round(r.height));
      });
      var parts = [].filter.call(document.querySelectorAll('#goal, .facts, .buttons, #tools, #info'), function (e) { return getComputedStyle(e).visibility !== 'hidden' && e.getClientRects().length; }).map(function (e) { return [e.id || e.className, e.getBoundingClientRect()]; });
      parts.forEach(function (a, i) { parts.slice(i + 1).forEach(function (b) { var x = Math.min(a[1].right, b[1].right) - Math.max(a[1].left, b[1].left), y = Math.min(a[1].bottom, b[1].bottom) - Math.max(a[1].top, b[1].top); if (x > 1 && y > 1) out.push(a[0] + ' covers ' + b[0]); }); });
      return out;
    });
    check(!list.length, '. ' + name + ' fits' + (list.length ? ': ' + list.join(', ') : ''));
  }
  async function snap(name) { await fits(name); if (out) await p.screenshot({ path: path.join(out, where + '-' + (++shots) + '-' + name + '.png') }); }
  async function press(sel) { if (phone) await p.tap(sel, { timeout: 3000 }); else await p.click(sel, { timeout: 3000 }); }
  // Where a tile is on the screen, after moving the map if it is hidden, by dragging as a player would.
  async function spot(t, area) { // The map can be anywhere no button covers it.
    await p.waitForFunction(function () { return SUPPLY_GAME.still(); }, null, { timeout: 5000 }); // It glides to each new lesson.
    for (var i = 0; i < 8; i++) {
      var q = await look(function (t) { var s = SUPPLY_GAME.sim(), a = SUPPLY_GAME.at(t[1] * s.W + t[0]), r = document.getElementById('stage').getBoundingClientRect(), i = document.getElementById('info').getBoundingClientRect(); return { x: a[0], y: a[1], l: r.left + 20, r: r.right - 20, t: r.top + 10, b: Math.min(r.bottom, i.width > r.width * 0.8 ? i.top : 1e4) - 14, clear: a[0] > 30 && a[1] > r.top + 10 && a[0] < innerWidth - 30 && a[1] < innerHeight - 30 && document.elementFromPoint(a[0], a[1]) === document.getElementById('view'), stick: !!(document.elementFromPoint(a[0], a[1]) || document.body).closest('#stick') }; }, t);
      var dx = q.x < q.l ? q.l - q.x + 40 : q.x > q.r ? q.r - q.x - 40 : 0, dy = q.y < q.t ? q.t - q.y + 30 : q.y > q.b ? q.b - q.y - 30 : 0;
      if (q.clear || area) return q;
      if (q.stick) { dx = -40; dy = -90; } // Out from under the joystick.
      if (!dx && !dy) dy = 40;
      dx = Math.max(-(q.r - q.l) / 2, Math.min((q.r - q.l) / 2, dx)); dy = Math.max(-(q.b - q.t) / 2, Math.min((q.b - q.t) / 2, dy));
      await press('#tool-look'); await drag([[(q.l + q.r) / 2, (q.t + q.b) / 2], [(q.l + q.r) / 2 + dx, (q.t + q.b) / 2 + dy]]);
    }
    return q;
  }
  async function center(t) {
    for (var n = 0; n < 4; n++) {
      var q = await spot(t, true), w = (q.r - q.l) / 2, h = (q.b - q.t) / 2, dx = q.l + w - q.x, dy = q.t + h - q.y;
      if (Math.abs(dx) + Math.abs(dy) < 25) return;
      dx = Math.max(-w, Math.min(w, dx)); dy = Math.max(-h, Math.min(h, dy));
      await press('#tool-look'); await drag([[q.l + w - dx / 2, q.t + h - dy / 2], [q.l + w + dx / 2, q.t + h + dy / 2]]);
    }
  }
  async function drag(points, pic) {
    async function to(type, x, y) { if (phone) await cdp.send('Input.dispatchTouchEvent', { type: 'touch' + type, touchPoints: type === 'End' ? [] : [{ x: x, y: y }] }); else await p.mouse[type === 'Start' ? 'down' : type === 'End' ? 'up' : 'move'](x, y); }
    if (!phone) await p.mouse.move(points[0][0], points[0][1]);
    await to('Start', points[0][0], points[0][1]);
    for (var i = 1; i < points.length; i++) for (var k = 1; k <= 7; k++) { await to('Move', points[i - 1][0] + (points[i][0] - points[i - 1][0]) * k / 7, points[i - 1][1] + (points[i][1] - points[i - 1][1]) * k / 7); await p.waitForTimeout(8); }
    if (pic) { await p.waitForTimeout(60); await snap(pic); }
    if (phone) await to('End'); else await p.mouse.up();
    await p.waitForTimeout(phone ? 120 : 60);
  }
  async function tapTile(t) { var q = await spot(t); if (phone) await p.touchscreen.tap(q.x, q.y); else await p.mouse.click(q.x, q.y); await p.waitForTimeout(60); }
  function xy(t) { t = t.split(',').map(Number); return [t[0] + home[0], t[1] + home[1]]; } // From the corner of the first piece of land.
  var drawn = 0, home = await look(function () { var r = SUPPLY_DATA.REGIONS[0]; return [r.tiles[0].at[0] * r.tileW, r.tiles[0].at[1] * r.tileH]; });
  async function act(step) {
    var w = step.split(' '), k = w[0];
    if (k === 'b') {
      await press('#tool-look'); await tapTile(xy(w[2]));
      await press('#rows .build:has-text("' + { logging: 'Timber', quarry: 'Quarry', mine: 'Ore', sawmill: 'Sawmill', smelter: 'Smelter' }[w[1]] + '")');
      check(await look(function (a) { var s = SUPPLY_GAME.sim(); return (s.buildings[a[1] * s.W + a[0]] || {}).kind === a[2]; }, xy(w[2]).concat(w[1])), '. ' + step);
    } else if (k === 'r' || k === 'o') {
      // On a phone a long road may not fit on the screen: draw it in pieces, as people do.
      var list = w.slice(1).map(xy);
      for (var i = 0, tries = 0; i < list.length - 1 && tries < 30; tries++) {
        var a = list[i], z = list[i + 1], q = await spot(a, true), e = await spot(z, true);
        if (!q.clear || !e.clear) { // Bring this piece of road to the middle of the screen, or do half of it if it is too long.
          await center([(a[0] + z[0]) / 2, (a[1] + z[1]) / 2]); q = await spot(a, true); e = await spot(z, true);
          if (!q.clear || !e.clear) {
            var half = [Math.round((a[0] + z[0]) / 2), Math.round((a[1] + z[1]) / 2)];
            if (half.join() === a.join() || half.join() === z.join()) { await spot(a); await center(z); if (!(await spot(a, true)).clear || !(await spot(z, true)).clear) { check(false, 'could not see ' + a + ' and ' + z + ' at once'); break; } } else list.splice(i + 1, 0, half);
            continue;
          }
        }
        await press(k === 'o' ? '#tool-overpass' : '#tool-road');
        var pts = [];
        for (var j = i; j < list.length; j++) { q = await spot(list[j], true); if (!q.clear) break; pts.push([q.x, q.y]); }
        await drag(pts, !drawn++ ? 'drawing' : ''); i = j - 1;
      }
      check(await look(function (l) { var s = SUPPLY_GAME.sim(); return l.every(function (t) { return s.ways(t[1] * s.W + t[0]) > 0; }); }, w.slice(1).map(xy)), '. ' + step);
    } else {
      await press('#tool-look');
      await look(function () { var c = document.getElementById('close'); if (c.getClientRects().length) c.click(); });
      await tapTile(xy(w[1]));
      var n = await look(function (a) { var s = SUPPLY_GAME.sim(); return s.options(a[1] * s.W + a[0]).findIndex(function (o) { return o.to === a[3] * s.W + a[2]; }); }, xy(w[1]).concat(xy(w[2])));
      for (var m = 0; m < +w[3]; m++) await press('.row:nth-child(' + (n + 1) + ') button[aria-label^="More"]').catch(function (e) { check(false, step + ': ' + e.message.split('\n')[0]); });
      if (shots < 5) await snap('trucks');
    }
  }
  await snap('menu');
  await p.click('#maps button:has-text("New game")'); await press('#again'); await p.waitForTimeout(400); await snap('begin');
  var stages = PLANS[layout], times = [];
  for (var n = 0; n < stages.length; n++) {
    for (var i = 0; i < stages[n].length; i++) {
      await act(stages[n][i]);
      if (bad) { if (out) await p.screenshot({ path: path.join(out, where + '-failed.png') }); throw new Error('stopped at ' + stages[n][i]); }
    }
    await snap('stage' + (n + 1));
    // Skip ahead, a second at a time so the page keeps up with what happens.
    for (var t = 0; t < 1500; t++) {
      var st = await look(function (n) { var s = SUPPLY_GAME.sim(); for (var i = 0; i < 90 && s.stage === n; i++) s.step(); return [s.stage, s.time]; }, n);
      if (t === 40) { await p.waitForTimeout(700); await snap('busy' + (n + 1)); }
      if (st[0] > n) break;
    }
    times.push(Math.round(st[1])); await p.waitForTimeout(700); await snap('done' + (n + 1));
  }
  check(await look(function () { return SUPPLY_GAME.sim().tile() === 1 && SUPPLY_GAME.state() === 'playing'; }), layout + ' at ' + where + ': bridge open, new land open. Stage ends: ' + times.join(' '));
  await p.waitForSelector('#news:not([hidden])', { timeout: 9000 }); await p.waitForTimeout(700); await snap('milestone'); await press('#gifts button'); await press('#again'); await p.waitForTimeout(900);
  check(await look(function () { return document.getElementById('panel').hidden && !SUPPLY_GAME.sim().due; }), '. picking a reward closes the card'); await snap('newland');
  await press('#pause'); await p.waitForTimeout(300); await snap('paused'); await press('#again');
  await p.reload(); await p.waitForTimeout(500); check(await p.textContent('#again') === 'Continue', '. offers to continue'); await press('#again'); await p.waitForTimeout(300);
  check(await look(function () { var s = SUPPLY_GAME.sim(); return s.tile() === 1 && s.trucks.length > 10; }), '. carries on after a reload');
  await b.close();
  console.log(bad ? 'FAIL ' + bad : 'all fine'); process.exitCode = bad ? 1 : 0;
})().catch(function (e) { console.log('FAIL', e); process.exit(1); });
