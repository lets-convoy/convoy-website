// Checks that every game in games.js is counted: that it loads assets/stats.js, and says when a run starts, moves on and ends.
// A new game fails here until it does both, and has a line in GAMES below. node assets/tests/stats-games.js [game folder, to check only that one]
var pretend = require('./pretend.js'), events = pretend.events, has = pretend.has, SITE = pretend.SITE, fs = require('fs'), path = require('path'), vm = require('vm'), bad = 0;
function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); }

// key: what starts it. first: what game-started should say. leave: how a run is given up by hand, if not by closing the page.
// play(p, t): plays on through the page or the game's test object. t(words, event, what it should say) waits for the newest event of that name.
var GAMES = {
  'convoy': { key: 'Space', first: { level: 1 }, play: async function (p, t) {
    await p.click('#game-exit'); await t('Exit leaves', 'run-ended', { how: 'left', level: 1 }); // The rest is in stats.js beside this.
  } },
  'hold-the-pass': { key: 'Space', first: { level: 1 }, play: async function (p, t) {
    await p.click('#send'); await p.waitForTimeout(200);
    await p.evaluate(function () { var s = PASS_GAME.sim(); s.running = false; s.queue = []; s.trucks = []; }); await p.click('#send');
    await t('the second convoy is a new level', 'level-reached', { level: 2 });
    await p.evaluate(function () { PASS_GAME.sim().end('won'); }); await t('winning', 'run-ended', { how: 'won', level: 2 });
    await p.click('#more'); await t('carrying on is a new run', 'game-started', { level: 3, resumed: true });
    await p.evaluate(function () { PASS_GAME.sim().end('lost'); }); await t('losing', 'run-ended', { how: 'lost', level: 3 });
  } },
  'last-light': { key: 'Space', first: { level: 1 }, play: async function (p, t) {
    await p.evaluate(function () { var s = LIGHT_GAME.sim(); s.delivered = 3; s.events.push({ type: 'won' }); }); await t('surviving the night', 'run-ended', { how: 'won', level: 1, home: 3 });
    await p.waitForTimeout(700); await p.click('#more'); await t('the next night', 'game-started', { level: 2, resumed: true });
    await p.evaluate(function () { LIGHT_GAME.sim().events.push({ type: 'lost' }); }); await t('running dry', 'run-ended', { how: 'lost', level: 2 });
  } },
  'mind-the-gap': { key: 'Enter', first: { level: 1, players: 1 }, play: async function (p, t) {
    await round(p); await p.waitForTimeout(1500); await p.click('#next'); await t('the second round', 'level-reached', { level: 2 });
    await p.evaluate(function () { BAD_ROAD.peek().game.points[0] = 999; }); await round(p); await t('winning', 'run-ended', { how: 'won', level: 2 });
  } },
  'supply-line': { key: 'Space', first: { level: 1 }, play: async function (p, t) {
    await p.evaluate(function () { var s = SUPPLY_GAME.sim(); s.events.push({ type: 'won' }); }); await t('finishing the grand project', 'run-ended', { how: 'won', level: 1 });
    await p.waitForTimeout(600); await p.click('#again'); await t('building on is a new run', 'game-started', { resumed: true });
    await p.keyboard.press('KeyP'); await p.click('#leave'); await t('leaving', 'run-ended', { how: 'left' });
  } },
  'switchback': { key: 'Space', first: { level: 1 }, play: async function (p, t) {
    await p.click('#retry'); await t('trying again', 'run-ended', { how: 'restarted', level: 1, home: 3 }); await t('which', 'game-started', { level: 1 });
    await p.evaluate(function () { var s = SWITCHBACK_GAME.sim(); s.over = 'clean'; s.events.push({ type: 'end' }); }); await t('getting everyone down', 'run-ended', { how: 'won', home: 3 });
    await p.click('#next'); await t('the next road', 'game-started', { level: 2 });
    await p.keyboard.down('KeyD'); await p.keyboard.down('KeyW'); await t('driving off the edge', 'run-ended', { how: 'lost', level: 2, home: 0, by: 'lead' }, 25000);
  } },
  'trail-boss': { key: 'Space', first: { level: 1 }, play: async function (p, t) {
    var moves = await p.evaluate(function () { return TRAIL_SIM.solve(TRAIL_GAME.get().L).moves; });
    for (var m of moves) {
      var at = await p.evaluate(function (m) { return TRAIL_GAME.point(TRAIL_GAME.get().s[m[0]]); }, m), way = [[0, -1], [1, 0], [0, 1], [-1, 0]][m[1]];
      way = await p.evaluate(function (d) { return TRAIL_SIM.DIRS[d]; }, m[1]) || way;
      await p.mouse.move(at[0], at[1]); await p.mouse.down(); await p.mouse.move(at[0] + way[0] * 40, at[1] + way[1] * 40, { steps: 3 }); await p.mouse.up();
      await p.waitForFunction(function () { return !TRAIL_GAME.get().driving; });
    }
    await t('solving it', 'run-ended', { how: 'won', level: 1, hints: 0, extra: 0 });
    await p.waitForTimeout(800); await p.click('#again'); await t('the next puzzle', 'game-started', { level: 2 });
  } },
  'winch-out': { key: 'Space', first: { level: 1 }, play: async function (p, t) {
    await p.evaluate(function () { var s = WINCH_GAME.sim(); s.over = 'won'; s.events.push({ type: 'won' }); }); await t('getting over the pass', 'run-ended', { how: 'won', level: 1, rewinds: 0 });
  } },
  'powder-day': { key: 'Space', first: { level: 1, players: 1 }, play: async function (p, t) {
    await slopes(p); await t('the second round', 'level-reached', { level: 2 });
    await p.evaluate(function () { POWDER_GAME.match.round = POWDER_GAME.match.rounds; POWDER_GAME.match.players[0].points = 99999; });
    await slopes(p); await t('winning', 'run-ended', { how: 'won', level: 2 });
  } },
  'camp-kitchen': { key: 'Space', first: { level: 1, players: 1 }, play: async function (p, t) {
    await p.evaluate(function () { KITCHEN_GAME.sim().events.push({ type: 'call', convoy: 1, name: 'Hells Gate' }); }); await t('the second convoy', 'level-reached', { level: 2 });
    await p.evaluate(function () { var s = KITCHEN_GAME.sim(); s.end(true); }); await t('feeding everyone', 'run-ended', { how: 'won', level: 2 });
  } },
  'trail-badges': { key: 'Space', first: { level: 1, players: 1 }, play: async function (p, t) {
    await p.evaluate(function () { BADGES_GAME.auto(); }); await t('the second round', 'level-reached', { level: 2 });
    await p.evaluate(async function () { while (BADGES_GAME.auto()) await new Promise(function (go) { setTimeout(go, 20); }); }); await t('the last badge', 'run-ended', {});
  } },
  'no-way-back': { key: 'Space', first: { level: 1, players: 1 }, play: async function (p, t) {
    var home = function () { var s = HOT_GAME.sim(); s.time = 60; s.trucks.forEach(function (o) { o.home = 60; }); s.homes = 5; HOT_GAME.advance(4); }, on = function () { HOT_GAME.skip(); HOT_GAME.advance(20); }; // The road leads on to the next stage
    await p.evaluate(home); await p.evaluate(on); await t('the second stage', 'level-reached', { level: 2 });
    await p.evaluate(home); await p.evaluate(on); await t('the third stage', 'level-reached', { level: 3 });
    await p.evaluate(function () { var s = HOT_GAME.sim(); s.time = 60; s.front = s.trucks[0].s + 1; HOT_GAME.advance(4); }); await t('going down with the road', 'run-ended', { how: 'lost', level: 3 });
    await p.waitForTimeout(800); await p.click('#again'); await t('racing again', 'game-started', { level: 1 });
  } },
  'rockfall': { key: 'Space', first: { level: 1, players: 1 }, play: async function (p, t) {
    await p.keyboard.press('Space'); await p.evaluate(function () { ROCKFALL_GAME.step(60 * 300); }); await t('the last one gone', 'run-ended', { how: 'won', level: 1 });
  } },
  'trail-crew': { key: 'Space', first: { level: 1 }, play: crew(function () {
    var w = CREW_GAME.world(); w.left = w.left.map(function (n, i) { return i < w.left.length / 5 + 1 ? 0 : n; }); w.changed(); w.tell('open', { x: 0, y: 0, i: 0 });
  }, { level: 3 }) },
  'trail-crew/long': { key: 'Space', first: { level: 1 }, play: crew(function () { var w = CREW_GAME.world(); w.reached = 1; w.enter(1); }, { level: 2 }) }
};
function crew(on, reached) {
  return async function (p, t) {
    await p.evaluate(on); await t('getting further', 'level-reached', reached);
    await p.evaluate(function () { var w = CREW_GAME.world(); w.tell('bought', { id: Object.keys(CREW_SIM.UP)[0] }); }); await t('an upgrade', 'upgraded', {});
    await p.evaluate(function () { CREW_GAME.world().tell('won'); }); await t('opening every trail', 'run-ended', Object.assign({ how: 'won' }, reached));
  };
}
// One round of Mind the Gap, with the time for choosing cut short, and no driving: every truck falls at once.
async function round(p) {
  for (var end = Date.now() + 30000; Date.now() < end; await p.waitForTimeout(100)) {
    var s = await p.evaluate(function () {
      var k = BAD_ROAD.peek(), g = k.game;
      if (k.state === 'drive') g.trucks.forEach(function (t) { if (!t.done) t.dead = t.dead || 'fell'; });
      if (k.state === 'pick' || k.state === 'place') g.left = Math.min(g.left, 0.1);
      return k.state;
    });
    if (s === 'scores') return;
  }
}

// One round of Powder Day, with the run placed for you and every skier put at the finish. Stops at the next round, or the end.
async function slopes(p) {
  var from = await p.evaluate(function () { return POWDER_GAME.match.round; });
  for (var end = Date.now() + 40000; Date.now() < end; await p.waitForTimeout(150)) {
    var on = await p.evaluate(function (from) {
      var g = POWDER_GAME, b = document.getElementById('next');
      if (g.state === 'over' || g.match.round !== from) return false;
      if (g.state === 'build') document.getElementById('done').click();
      else if (g.state === 'ski') { g.heat.run.skiers.forEach(function (s) { s.y = Math.max(s.y, 419); }); g.advance(4); }
      else b.click();
      return true;
    }, from);
    if (!on) return;
  }
}

(async function () {
  var site = await pretend(), box = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(pretend.root, 'games.js'), 'utf8'), box);
  var folders = box.window.CONVOY_GAMES.map(function (g) { return g.folder; }).concat('trail-crew/long');
  var names = { 'trail-crew/long': 'Trail Crew (long)' }; box.window.CONVOY_GAMES.forEach(function (g) { names[g.folder] = g.name; }); // As the reports say them
  if (process.argv[2]) folders = folders.filter(function (f) { return f === process.argv[2]; });

  async function until(f, ms) { for (var end = Date.now() + ms; Date.now() < end; await new Promise(function (r) { setTimeout(r, 50); })) if (f()) return true; return false; }
  async function game(folder) {
    var G = GAMES[folder], at = SITE + 'games/' + folder + '/index.html', name = folder + ': ';
    if (!G) return check(false, name + 'it has no line in GAMES in this file, so nobody has checked that it’s counted');
    if (!/assets\/stats\.js"/.test(fs.readFileSync(path.join(pretend.root, 'games', folder, 'index.html'), 'utf8'))) return check(false, name + 'its page doesn’t load assets/stats.js');
    var p = await site.open(at + '#join-ZZQQXX'), before = { };
    async function t(words, event, want, ms) {
      var n = before[event] || 0, ok = await until(function () { return events(p, event).length > n; }, ms || 9000), got = events(p, event).pop();
      before[event] = events(p, event).length;
      check(ok && has(got, want), name + words + ' sends ' + event + ': ' + JSON.stringify(got));
    }
    await p.waitForTimeout(500); await p.evaluate(function () { history.replaceState(null, '', location.pathname); }); await p.reload(); await p.waitForTimeout(1000); // Nobody has that code, so back to the menu.
    check(!p.sent.some(function (s) { return s.body.name; }), name + 'the menu, and trucks driving behind it, aren’t a run');
    var viewed = p.sent.filter(function (s) { return !s.body.name; }); check(viewed.length && viewed.every(function (s) { return s.body.url === '/games/' + folder + '/'; }), name + 'the visit is counted');
    await p.keyboard.press(G.key); await t('starting', 'game-started', Object.assign({ input: 'keyboard', game: names[folder] }, G.first));
    try { await G.play(p, t); } catch (e) { check(false, name + e.message.split('\n')[0]); }
    // Closing the page ends a run that's on, and only that.
    p = await site.open(at); before = {}; await p.waitForFunction(listening); await p.keyboard.press(G.key); await t('starting again', 'game-started', {});
    await p.goto(SITE + 'privacy.html'); await t('closing the page', 'run-ended', { how: 'left' }); await p.waitForTimeout(300);
    check(events(p, 'run-ended').length === 1 && events(p, 'game-started').length === 1, name + 'one start has one end');
    check(!/ZZQQXX|join-|index\.html/.test(p.sent.map(function (s) { return s.raw; }).join()), name + 'no join codes sent'); quiet(p, name);
    // An ad blocker, or a server that's down, changes nothing.
    var ways = [{ blocked: true }, { script: 'down', send: 'down' }];
    for (var how of ways) { p = await site.open(at, how); await p.waitForFunction(listening); var was = await look(p); await p.keyboard.press(G.key); for (var i = 0, now = was; now === was && i < 50; i++) { await p.waitForTimeout(100); now = await look(p); } check(was !== now, name + 'plays with ' + (how.blocked ? 'an ad blocker' : 'the server down')); quiet(p, name); await p.context().close(); }
  }
  function listening() { return performance.now() > 1000; } // Rockfall ignores presses for its first 900 ms
  function look(p) { return p.evaluate(function () { return document.documentElement.className + document.body.className + [].map.call(document.querySelectorAll('[id]'), function (e) { return e.id + !!e.offsetParent; }).join(); }); }
  function quiet(p, name) { check(!p.errors.length && !p.words.length, name + 'no errors and nothing in the console ' + p.errors.concat(p.words).join(' | ')); }

  // Trail Crew's long version opens the others in a frame. Those runs are marked, and aren't visits.
  async function camp() {
    var p = await site.open(SITE + 'games/trail-crew/long/index.html'), name = 'a campsite: '; await p.keyboard.press('Space');
    await p.evaluate(function () { var s = CREW_MAP.photos[0], t = CREW_GAME.world().truck(1); CREW_GAME.world().enter(CREW_MAP.campMap[s.id]); t.x = s.x; t.y = s.y; t.gas = 40; });
    await p.locator('#card button', { hasText: 'Play ' }).first().click(); await p.waitForTimeout(1500);
    check(has(events(p, 'camp-started')[0], { level: 1 }), name + 'opening it sends camp-started: ' + JSON.stringify(events(p, 'camp-started')[0]));
    await p.frames()[1].evaluate(function () { var b = ['#play', '#start', '#again', '#main'].map(function (s) { return document.querySelector(s); }).filter(Boolean)[0]; if (b && b.offsetParent) b.click(); }); await p.waitForTimeout(700);
    var starts = events(p, 'game-started'); check(starts.length === 2 && !starts[0].inside && starts[1].inside === 'trail-crew' && starts[0].game === 'Trail Crew (long)' && / \(in Trail Crew\)$/.test(starts[1].game), name + 'the game inside is marked: ' + JSON.stringify(starts[1]));
    check(p.sent.filter(function (s) { return !s.body.name; }).length === 1, name + 'and isn’t a visit');
    await p.click('#visit header button'); await p.waitForTimeout(400);
    check(events(p, 'camp-left').length === 1 && !events(p, 'camp-done').length && !events(p, 'run-ended').length, name + 'going back sends camp-left, and the trails carry on'); quiet(p, name);
  }
  // The page of Supply Line for playing together has its own name, as its levels are its own.
  async function together() {
    var p = await site.open(SITE + 'games/supply-line/together.html'); await p.evaluate(function () { CONVOY_STATS.event('played-online', { players: 2 }); });
    await until(function () { return events(p, 'played-online').length; }, 5000);
    check(has(events(p, 'played-online')[0], { game: 'Supply Line (together)' }), 'supply-line/together.html: has its own name'); quiet(p, 'supply-line/together.html: ');
  }
  // Three at once. Nothing here depends on speed: every step waits for what it expects.
  var jobs = folders.map(function (f) { return function () { return game(f); }; });
  if (!process.argv[2] || process.argv[2] === 'trail-crew/long') jobs.unshift(camp);
  if (!process.argv[2] || process.argv[2] === 'supply-line') jobs.unshift(together);
  await Promise.all([0, 1, 2].map(async function () { while (jobs.length) await jobs.shift()(); }));
  await site.close(); console.log(bad ? bad + ' failed' : 'All good'); process.exit(bad ? 1 : 0);
})();
process.on('unhandledRejection', function (e) { console.error(e); process.exit(1); });
