// Checks the background music and the volume window in every game. Needs Playwright. Run: node assets/tests/music.js [game folder, to check only that one] [folder for screenshots]
// It can't tell whether the music sounds right. Listen to it.
var pretend = require('./pretend.js'), SITE = pretend.SITE, fs = require('fs'), path = require('path'), vm = require('vm'), bad = 0, OUT = process.argv[3];
function check(ok, words) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); }

// A pretend controller, unplugged until a test uses it.
var INIT = function () {
  window.PAD = { id: 'Xbox Wireless Controller', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, function () { return { pressed: false, value: 0 }; }) };
  window.PADS_ON = false; navigator.getGamepads = function () { return [window.PADS_ON ? window.PAD : null, null, null, null]; };
};
var ON = { 'mind-the-gap': 'Enter' };
var NO_PADS = ['camp-kitchen']; // Games that can't be played with a controller yet.
var now = function (p) { return p.evaluate(function () { return CONVOY_MUSIC.now; }); };
async function until(p, f, ms) { for (var end = Date.now() + (ms || 6000); Date.now() < end; await p.waitForTimeout(60)) { var v = await now(p); if (f(v)) return v; } return null; }
async function begin(p, folder) { for (var i = 0; i < 12; i++) { await p.keyboard.press(ON[folder] || 'Space'); var v = await until(p, function (v) { return v.wanted === 1; }, 700); if (v) return v; } return null; }
async function hit(p, i) { await p.evaluate(function (i) { PADS_ON = true; PAD.buttons[i] = { pressed: true, value: 1 }; }, i); await p.waitForTimeout(110); await p.evaluate(function (i) { PAD.buttons[i] = { pressed: false, value: 0 }; }, i); await p.waitForTimeout(110); }
async function flick(p, x, y) { await p.evaluate(function (a) { PADS_ON = true; PAD.axes = [a[0], a[1], 0, 0]; }, [x, y]); await p.waitForTimeout(110); await p.evaluate(function () { PAD.axes = [0, 0, 0, 0]; }); await p.waitForTimeout(110); }
var focus = function (p) { return p.evaluate(function () { var e = document.activeElement; return e.dataset.of || e.className || e.id; }); };

function files() {
  var src = fs.readFileSync(path.join(pretend.root, 'assets/music.js'), 'utf8'), credits = fs.readFileSync(path.join(pretend.root, 'assets/music-credits.md'), 'utf8'), folder = path.join(pretend.root, 'assets/music');
  var names = Object.keys(vm.runInNewContext('(' + /var TRACKS = (\{[\s\S]*?\n  \});/.exec(src)[1] + ')')), games = vm.runInNewContext('(' + /var GAMES = (\{[\s\S]*?\n  \});/.exec(src)[1] + ')');
  var used = [].concat.apply([], Object.keys(games).map(function (g) { return games[g].tracks.concat(games[g].hurry || []); })), there = fs.readdirSync(folder).map(function (f) { return f.replace('.mp3', ''); });
  check(names.every(function (n) { return there.indexOf(n) >= 0 && used.indexOf(n) >= 0; }) && there.every(function (n) { return names.indexOf(n) >= 0; }) && used.every(function (n) { return names.indexOf(n) >= 0; }), names.length + ' tracks: each has a file and a game, and nothing is left over');
  check(names.every(function (n) { return credits.indexOf('`' + n + '`') >= 0; }), 'every track is in music-credits.md');
}

(async function () {
  files();
  var site = await pretend(), box = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(pretend.root, 'games.js'), 'utf8'), box);
  var folders = box.window.CONVOY_GAMES.map(function (g) { return g.folder; }).concat('trail-crew/long');
  if (process.argv[2]) folders = folders.filter(function (f) { return f === process.argv[2]; });

  async function game(folder) {
    var at = SITE + 'games/' + folder + '/index.html', name = folder + ': ', p = await site.open(at, { init: INIT });
    var asked = []; p.on('request', function (r) { if (/\.mp3$/.test(r.url())) asked.push(r.url()); });
    if (!(await p.evaluate(function () { return !!window.CONVOY_MUSIC; }))) return check(false, name + 'its page doesn’t load assets/music.js');
    var v = await now(p); check(!v.playing && !v.wanted, name + 'quiet on the start screen');
    check(await begin(p, folder), name + 'playing asks for music');
    v = await until(p, function (v) { return v.playing && v.loudness > 0.1 && v.time > 0.2; }); check(v, name + 'music plays: ' + (v && v.track));
    check(asked.length === 1, name + 'one track is fetched at a time');
    // Pausing.
    await p.keyboard.press('KeyP'); check(await until(p, function (v) { return !v.playing; }), name + 'pausing stops it');
    var b = p.locator('[data-volume]:visible'); check(await b.count() === 1, name + 'the pause screen has a Volume button');
    if (await b.count()) { var q = await b.first().boundingBox(); check(q.height >= 44, name + 'which is big enough to tap (' + Math.round(q.height) + 'px)'); await b.first().click(); }
    check((await now(p)).open && await until(p, function (v) { return v.playing; }), name + 'the window opens, with the music on to listen to');
    if (OUT) await p.screenshot({ path: path.join(OUT, folder.replace('/', '-') + '.png') });
    // Sliders. The game behind mustn't notice.
    await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft'); v = await now(p); check(v.volume.music === 50, name + 'arrow keys move the slider: ' + v.volume.music);
    // Some games turn taps off outside their buttons, and the window sits inside the game.
    var bar = p.locator('.volume input').first(), wide = await bar.boundingBox(); await bar.click({ position: { x: wide.width * 0.2, y: wide.height / 2 }, timeout: 2000 }).catch(function () {}); v = await now(p); check(v.volume.music < 30, name + 'and so does the mouse: ' + v.volume.music);
// Touch is on for this moment only, because with it a game shows its phone layout.
    var cdp = await p.context().newCDPSession(p), spot = { x: wide.x + wide.width * 0.8, y: wide.y + wide.height / 2 }; await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [spot] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    v = await now(p); check(v.volume.music > 70, name + 'and a finger: ' + v.volume.music);
    await p.evaluate(function () { var e = document.querySelector('.volume input'); e.value = 50; e.dispatchEvent(new Event('input')); e.focus(); });
    await p.keyboard.press('Tab'); await p.keyboard.press('End'); v = await now(p); check(v.volume.effects === 100, name + 'the effects slider too');
    await p.keyboard.press('KeyM'); check(await until(p, function (v) { return !v.playing; }), name + 'M turns everything off'); await p.keyboard.press('KeyM'); check(await until(p, function (v) { return v.playing; }), name + 'and on');
    await p.keyboard.press('KeyV'); check(!(await now(p)).open && await until(p, function (v) { return !v.playing; }), name + 'V closes it, and the game is still paused');
    // V while playing.
    await p.keyboard.press('KeyP'); check(await until(p, function (v) { return v.wanted === 1 && v.playing; }), name + 'carrying on brings it back');
    await p.keyboard.press('KeyV'); v = await now(p); check(v.open, name + 'V opens the window while playing'); await p.keyboard.press('Escape'); check(await until(p, function (v) { return !v.open && !v.wanted; }), name + 'and has paused the game');
    // A controller.
    var pads = NO_PADS.indexOf(folder) < 0;
    if (pads) {
      await flick(p, 0, 0); await p.waitForTimeout(600); await p.locator('[data-volume]:visible').first().focus(); await hit(p, 0); check((await now(p)).open, name + 'a controller opens it');
      await flick(p, 1, 0); v = await now(p); check(v.volume.music === 55, name + 'the stick moves the slider: ' + v.volume.music);
      await flick(p, 0, 1); check(await focus(p) === 'effects', name + 'and goes down to the next'); await flick(p, 0, 1); await hit(p, 0); await p.waitForTimeout(150);
      v = await now(p); check(!v.open && !v.wanted, name + 'A on Done closes it, and doesn’t press anything in the game');
    }
    // Remembered, and shared.
    check(await p.evaluate(function () { return localStorage.getItem('sound-music') + localStorage.getItem('sound-effects'); }) === (pads ? '55100' : '50100'), name + 'both are remembered');
    check(!p.errors.length && !p.words.length, name + 'no errors and nothing in the console ' + p.errors.concat(p.words).join(' | '));
    await p.context().close();

    // Muted, or turned right down, nothing is fetched. If a track won't load, or nothing can be saved, the game plays on.
    p = await site.open(at, { init: "try { localStorage.setItem('sound-music', '0'); } catch (e) {}" }); asked = []; p.on('request', function (r) { if (/\.mp3$/.test(r.url())) asked.push(r.url()); });
    await p.keyboard.press(ON[folder] || 'Space'); await p.waitForTimeout(1500); check(!asked.length && !p.errors.length, name + 'music at zero fetches nothing'); await p.context().close();
    p = await site.open(at, { init: "Object.defineProperty(window, 'localStorage', { get: function () { throw new Error('blocked'); } });" }); await p.context().route(/\.mp3$/, function (r) { return r.abort(); });
    if (await p.evaluate(function () { return !!document.querySelector('#initials') && CONVOY_SCORES.ask.wanted(); })) { await p.keyboard.press('Space'); await p.click('.scores-no'); check(await p.evaluate(function () { return !CONVOY_SCORES.ask.wanted(); }), name + 'asks for initials only once, even so'); }
    check(await begin(p, folder), name + 'plays without the music or anywhere to save'); await p.waitForTimeout(1500); v = await now(p); check(!v.playing && v.wanted === 1 && !p.errors.length, name + 'with no errors ' + p.errors.join(' | ')); await p.context().close();
    // Straight from a folder.
    p = await site.open('file://' + path.join(pretend.root, 'games', folder, 'index.html'), { init: INIT }); check(await begin(p, folder) && await until(p, function (v) { return v.playing && v.time > 0.1 && v.loudness > 0.1; }), name + 'plays from a folder too'); check(!p.errors.length, name + 'with no errors ' + p.errors.join(' | ')); await p.context().close();
  }

  // Things that belong to the player itself, so one game will do.
  async function player() {
    var at = SITE + 'games/switchback/index.html', p = await site.open(at, { init: INIT }), name = 'the player: ';
    await begin(p, 'switchback'); var a = await until(p, function (v) { return v.playing && v.time > 0.2; });
    await p.evaluate(function () { Object.defineProperty(document, 'hidden', { configurable: true, get: function () { return true; } }); document.dispatchEvent(new Event('visibilitychange')); });
    check(await until(p, function (v) { return !v.playing; }, 1000), name + 'a hidden page is silent at once');
    await p.evaluate(function () { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); }); await p.keyboard.press('KeyV');
    var had = (await until(p, function (v) { return v.playing; })).track; await p.click('.volume-skip'); var next = await until(p, function (v) { return v.playing && v.track && v.track !== had; }); check(next, name + 'Next song: ' + had + ', then ' + (next && next.track));
    // To the end of a track: a rest, and then another.
    check(await p.evaluate(function () { return CONVOY_MUSIC.GAMES.switchback.rest; }) === 2, name + 'switchback rests for two seconds'); 
    var was = (await now(p)).track; await p.evaluate(function () { var a = window.PLAYER; a.currentTime = a.duration - 0.4; });
    check(await until(p, function (v) { return !v.track; }, 3000), name + 'a track ends'); var t = Date.now(); next = await until(p, function (v) { return v.playing && v.track !== was; }); check(next && Date.now() - t > 1500, name + 'and after a rest, another begins');
    // Headphones pulled out: the browser pauses it. It mustn't come out of the speaker until they're back.
    await p.evaluate(function () { window.PLAYER.pause(); }); await p.waitForTimeout(900); check(!(await now(p)).playing, name + 'paused from outside, it stays paused'); await p.keyboard.press('ArrowRight'); check(await until(p, function (v) { return v.playing; }), name + 'until the next press');
    check(!p.errors.length, name + 'no errors ' + p.errors.join(' | ')); await p.context().close();
  }
  // Music that follows the game.
  async function kitchen() {
    var p = await site.open(SITE + 'games/camp-kitchen/index.html', { init: INIT }), name = 'camp-kitchen, in a hurry: ';
    await begin(p, 'camp-kitchen'); check(await until(p, function (v) { return v.hurryReady; }, 12000), name + 'the hurry music is ready before it’s needed'); check(!(await now(p)).hurrying, name + 'and waits');
    await p.evaluate(function () { window.TRUCK = { state: 'waiting', kind: 'jeep', wait: 1e9, patience: 1 }; KITCHEN_GAME.sim().slots.some = function (f) { return f({ truck: TRUCK }); }; });
    var v = await until(p, function (v) { return v.hurrying && v.loudness < 0.02 && v.playing; }); check(v, name + 'it takes over when someone is about to leave');
    await p.keyboard.press('KeyP'); check(await until(p, function (v) { return !v.hurrying && !v.playing; }), name + 'pausing stops it'); await p.keyboard.press('KeyP'); check(await until(p, function (v) { return v.hurrying; }), name + 'and carrying on brings it back');
    await p.evaluate(function () { TRUCK.patience = 1e9; }); check(await until(p, function (v) { return !v.hurrying && v.loudness > 0.1; }, 8000), name + 'the song comes back afterwards');
    check(!p.errors.length, name + 'no errors ' + p.errors.join(' | ')); await p.context().close();
  }
  async function skis() {
    var p = await site.open(SITE + 'games/powder-day/index.html', { init: INIT }), name = 'powder-day, speeding up: ';
    await begin(p, 'powder-day'); await until(p, function (v) { return v.playing; });
    check((await now(p)).rate === 1, name + 'normal speed while building');
    for (var i = 0; i < 30 && await p.evaluate(function () { return POWDER_GAME.state; }) !== 'ski'; i++) { await p.evaluate(function () { var b = [document.getElementById('next'), document.getElementById('auto'), document.getElementById('done')].filter(function (b) { return b && b.offsetWidth; }); b.forEach(function (x) { if (x.offsetWidth) x.click(); }); }); await p.waitForTimeout(300); }
    var at = async function (speed) { await p.evaluate(function (v) { clearInterval(window.HOLD); window.HOLD = setInterval(function () { var h = POWDER_GAME.heat; if (h) h.run.skiers.forEach(function (s) { s.v = v; s.y = 20; s.x = 0; s.down = 0; s.air = false; s.rail = null; }); }, 5); }, speed); };
    await at(22); check(await until(p, function (v) { return v.rate > 1.15 && v.playing; }), name + 'fast skis make fast drums'); await at(5); check(await until(p, function (v) { return v.rate < 1; }), name + 'slow skis slow them down');
    check(await p.evaluate(function () { POWDER_SOUND.trick(1); POWDER_SOUND.trick(3); POWDER_SOUND.crash(); return CONVOY_MUSIC.key(); }) === 'C', name + 'the guitar knows the key'); check(!p.errors.length, name + 'no errors ' + p.errors.join(' | '));
    await p.context().close();
  }
  INIT = '(' + INIT + ')();var A0 = window.Audio; window.Audio = function () { return window.PLAYER = new A0(); };';

  var jobs = folders.map(function (f) { return function () { return game(f).catch(function (e) { check(false, f + ': ' + e.message.split('\n')[0]); }); }; });
  if (!process.argv[2] || process.argv[2] === 'switchback') jobs.unshift(function () { return player().catch(function (e) { check(false, 'the player: ' + e.message.split('\n')[0]); }); });
  if (!process.argv[2] || process.argv[2] === 'camp-kitchen') jobs.push(function () { return kitchen().catch(function (e) { check(false, 'camp-kitchen, in a hurry: ' + e.message.split('\n')[0]); }); });
  if (!process.argv[2] || process.argv[2] === 'powder-day') jobs.push(function () { return skis().catch(function (e) { check(false, 'powder-day, speeding up: ' + e.message.split('\n')[0]); }); });
  // Three at once. Every step waits for what it expects.
  await Promise.all([0, 1, 2].map(async function () { while (jobs.length) await jobs.shift()(); }));
  await site.close(); console.log(bad ? bad + ' failed' : 'All good'); process.exit(bad ? 1 : 0);
})();
process.on('unhandledRejection', function (e) { console.error(e); process.exit(1); });
