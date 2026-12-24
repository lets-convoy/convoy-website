// Convoy, the game. Space on its start page opens it.
// You drive the lead truck and the others follow your tracks. Each hit strands the
// last truck in line; pass close to a broken-down truck to tow it back in.
// The levels live in levels/, in the order index.html loads them. After the last one they repeat, faster.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var root = $('game'), canvas = $('game-canvas'), ctx = canvas.getContext('2d');
  var playButton = $('play'), panel = $('game-panel'), title = $('game-title'), note = $('game-note');
  var again = $('game-again'), banner = $('game-banner'), picker = $('game-levels'), page = document.querySelector('main');

  var LENGTH = 0.56;      // truck drawing scale
  var GAP = 158;          // distance between trucks
  var JUMP = 430, GRAVITY = 1120;
  var BEST_KEY = 'convoy-high-score', LEVEL_KEY = 'convoy-level';

  // Each level is its theme plus its own settings. See levels/README.md for what they mean.
  var LEVELS = window.CONVOY_LEVELS.map(function (l) { return Object.assign({ lanes: 4, grip: 12, max: 2, wides: 0, herds: 0, gardens: 0, slides: 0, climbs: 0, dropoffs: 0, animal: 'elk' }, window.CONVOY_THEMES[l.theme], l); });

  var KEYS = {
    KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'slow', ArrowLeft: 'slow', KeyD: 'fast', ArrowRight: 'fast',
    ShiftLeft: 'boost', ShiftRight: 'boost', KeyE: 'boost'
  };
  var LOW = { rock: 1, log: 1, weed: 1, cone: 1, roller: 1 };     // can be jumped
  var WIDE = { gap: 1, water: 1, ledge: 1, ford: 1, deep: 1 };    // right across the road
  var MOVES = { weed: 1, car: 1, oncoming: 1, roller: 1, elk: 1 }; // can reach the trucks behind you
  var SCENE = { track: 1, climb: 1, dropoff: 1 };                             // drawn on the road, never hit
  var REACH = 40;         // how far to each side an obstacle hits. Over half a lane, so there is no safe line between lanes
  var TALL = 90;          // height needed to clear a tree. A jump peaks at 82, so only a ramp does it
  var DEEP = 230;         // half the length of a deep crossing
  var CARS = ['#A9672F', '#3C5361', '#FBF6EA', '#7E3B27'];
  var held = {};
  var touch = window.matchMedia('(hover: none) and (pointer: coarse)');
  var finger = null, touchY = null;  // the finger that steers, and where it wants the lead truck
  var picked = 0;                    // the level chosen on the panel, on touch screens
  var state = 'closed', frame = 0, last = 0, endedAt = 0;
  var SOUND = window.CONVOY_SOUND, SHARE = window.CONVOY_SHARE, PAD = window.CONVOY_PAD;
  var S, vw, vh, top, depth;         // screen scale, view size, road top and road depth
  var g, env;                        // the current run and its current level

  var best = 0, unlocked = 1;
  try {
    best = +localStorage.getItem(BEST_KEY) || 0;
    unlocked = clamp(+localStorage.getItem(LEVEL_KEY) || 1, 1, LEVELS.length);
  } catch (e) {}
  function save(key, value) { try { localStorage.setItem(key, value); } catch (e) {} }

  // The truck art is the same SVG that assets/scene.js animates.
  var models = [].map.call(document.querySelectorAll('.convoy .truck'), function (el) {
    return {
      rear: +el.dataset.rear, front: +el.dataset.front,
      parts: [].map.call(el.querySelector('.body').children, function (p) {
        var path;
        if (p.tagName === 'rect') {
          path = new Path2D();
          path.rect(+p.getAttribute('x'), +p.getAttribute('y'), +p.getAttribute('width'), +p.getAttribute('height'));
        } else path = new Path2D(p.getAttribute('d'));
        return { path: path, fill: p.getAttribute('fill'), stroke: p.getAttribute('stroke'), width: +p.getAttribute('stroke-width') };
      })
    };
  });

  function lanes() { return env ? env.lanes : 4; }
  function laneY(i) { return top + 46 + i * 76; }
  // How far across the screen the lead truck drives. Upright phones are narrow, so it sits further back to see more road.
  function seat() { return vh > vw ? 0.36 : 0.42; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  // A level's normal speed. It climbs gently after level 27, and faster again once the levels repeat.
  function cruising(level) { return 295 + Math.min(level - 1, 26) * 11 + clamp(level - 27, 0, 23) * 2 + Math.max(0, level - 50) * 8; }
  function hash(n) { return Math.abs(Math.sin(n) * 43758.5453) % 1; }

  function resize() {
    var w = root.clientWidth, h = root.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
    if (!w || !h) return;
    var oldTop = top, oldDepth = depth;
    canvas.width = w * dpr; canvas.height = h * dpr;
    S = Math.min(h / 640, w / (touch.matches ? 920 : 820)); // Upright phones see a little further ahead.
    vw = w / S; vh = h / S;
    depth = 72 + (lanes() - 1) * 76;
    // A four-lane shelf road sits higher, so the drop below it shows.
    top = Math.max(vh * (env && env.cliff && lanes() > 3 ? 0.38 : 0.46), vh - depth - 150);
    // Leave room below the road for the touch buttons, where they show.
    var pads = document.querySelector('.pads').offsetHeight, below = pads ? (pads + 26) / S : 24;
    if (top + depth > vh - below) top = vh - depth - below;
    ctx.setTransform(S * dpr, 0, 0, S * dpr, 0, 0);
    // Keep everything in its place on the road when the window changes size.
    if (g && oldDepth) {
      var move = top - oldTop;
      g.y = clamp(g.y + move, laneY(0) - 14, laneY(lanes() - 1) + 14);
      [g.trail, g.things, g.wrecks, g.puffs, g.convoy, g.pops, g.falls].forEach(function (list) { list.forEach(function (o) { o.y += move; }); });
      if (touchY !== null) touchY = clamp(touchY + move, laneY(0), laneY(lanes() - 1));
      if (finger) { finger.y = finger.lastY; finger.from = g.y; }
      g.trail.forEach(function (o) { o.y = clamp(o.y, laneY(0) - 14, laneY(lanes() - 1) + 14); });
    }
  }

  // Anonymous counts, to learn where people stop. See the README.
  // The game works without the high scores.
  var SCORES = window.CONVOY_SCORES || ['start', 'finish', 'drop', 'pad', 'choices'].reduce(function (o, name) { o[name] = function () {}; return o; }, {});
  function count(name, data) { if (window.CONVOY_STATS) window.CONVOY_STATS.event(name, data); }
  // Each run ends once: lost (and what to), left, or restarted from the pause screen.
  function ended(how, by) {
    if (!g || g.ended) return;
    g.ended = true;
    count('run-ended', { how: how, by: by, level: g.level, through: Math.floor(clamp((g.x - g.from) / (g.finish - g.from), 0, 1) * 10) * 10 });
  }
  function letGo() { held = {}; finger = null; touchY = null; }
  function buzz(ms) { if (touch.matches && navigator.vibrate) navigator.vibrate(ms); }

  function reset(level) {
    g = null; env = LEVELS[(level - 1) % LEVELS.length];
    resize();
    g = {
      time: 0, x: 0, y: laneY(1), vy: 0, z: 0, vz: 0, speed: cruising(level), screenX: vw * seat(),
      start: level, level: level, marks: [], score: 0, bonus: 0, fuel: 0.5, boosting: false, honk: 0, drag: 1, jumpAt: -1, safe: 1, blink: 0, wipe: 0,
      convoy: [], trail: [], things: [], wrecks: [], puffs: [], pops: [], falls: []
    };
    for (var i = 0; i < 3; i++) g.convoy.push({ model: i, x: -i * GAP, y: g.y, z: 0, tow: false });
    for (var x = -900; x <= 0; x += 12) g.trail.push({ x: x, y: g.y, z: 0 });
    letGo();
    enter(level);
  }

  // Set up a level from wherever the convoy is now.
  function enter(level) {
    g.level = level;
    env = LEVELS[(level - 1) % LEVELS.length];
    g.things = []; g.wrecks = [];
    resize();
    g.safe = Math.min(g.safe, lanes() - 1);
    g.from = g.x;
    g.finish = g.x + 8500 + Math.min(level, LEVELS.length) * 200;
    g.gate = false;
    g.nextRow = g.x + 1250;
    g.lastWide = ''; g.blocked = []; g.climb = null;
    plan();
    if (level !== g.start) count('level-reached', { level: level });
    if (level <= LEVELS.length && level > unlocked) { unlocked = level; save(LEVEL_KEY, unlocked); }
    root.classList.toggle('night', !!env.night);
    $('game-level').textContent = 'Level ' + level;
    $('banner-title').textContent = 'Level ' + level + ': ' + env.name;
    $('banner-place').textContent = env.place || '';
    $('banner-keys').innerHTML = env.tip;
    $('banner-touch').innerHTML = env.touch || env.tip;
    $('banner-pad').innerHTML = env.pad || env.tip;
    PAD.label();
    banner.hidden = false;
    g.bannerFor = level === g.start ? 6 : 4.5;
  }

  // Everything a level is known for turns up at least once, spread along it in a random order.
  function plan() {
    var list = (env.wides ? env.wide.filter(function (k, i) { return env.wide.indexOf(k) === i; }) : []);
    ['herd', 'garden', 'slide', 'climb', 'dropoff'].forEach(function (k) { if (env[k + 's']) list.push(k); });
    for (var i = list.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = list[i]; list[i] = list[j]; list[j] = t; }
    var from = g.nextRow + 500, step = (g.finish - 2600 - from) / Math.max(1, list.length);
    g.due = list.map(function (k, i) { return { kind: k, x: from + step * (i + rand(0, 0.7)) }; });
  }

  // ---------- Opening, closing and pausing ----------

  // Real full screen where the browser allows it. The game fills the window either way.
  function fullscreen() {
    if (!root.requestFullscreen || document.fullscreenElement) return;
    try { var r = root.requestFullscreen(); if (r && r.catch) r.catch(function () {}); } catch (e) {}
  }
  function open() {
    if (state !== 'closed') return;
    root.hidden = false;
    document.body.classList.add('playing');
    page.inert = true;
    fullscreen();
    SOUND.start();
    resize();
    play(1);
  }

  function play(level) {
    ended('restarted');
    reset(level);
    count('game-started', { level: level });
    SCORES.start({ board: 'convoy', read: function () { return g.score; } });
    state = 'playing';
    panel.hidden = true;
    root.focus();
    last = 0;
    hud();
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(tick);
  }

  function close() {
    if (state === 'closed') return;
    ended('left');
    SCORES.drop();
    state = 'closed';
    SOUND.quiet(); SOUND.sleep();
    cancelAnimationFrame(frame);
    root.hidden = true;
    document.body.classList.remove('playing');
    page.inert = false;
    if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
    playButton.focus({ preventScroll: true });
  }

  var resumeText = '';
  // The recap to share, on the end screen only.
  var run = null, photo = null;
  function recap(result) {
    var mine = run = result;
    photo = null;
    $('game-recap').textContent = SHARE.text(run).split('\n').slice(2, -1).join('\n');
    $('game-share').hidden = false;
    // Taken once the dust starts to settle, and ready before it is asked for: phones only share straight from a tap.
    setTimeout(function () {
      if (state === 'over' && run === mine) photo = SHARE.picture(canvas, (top + depth / 2) / vh, run);
    }, 500);
  }
  function shareWith(id, task) {
    var b = $(id), label = b.innerHTML;
    b.addEventListener('click', function () {
      if (state !== 'over') return;
      count('shared', { what: id === 'share-text' ? 'text' : 'picture' });
      function say(words) {
        if (!words) return;
        b.textContent = words;
        clearTimeout(b.timer); b.timer = setTimeout(function () { b.innerHTML = label; }, 2000);
      }
      task().then(say, function () { say('Didn’t work'); });
    });
  }
  function show(heading, text, button, levels) {
    title.textContent = heading; note.textContent = text; again.textContent = button;
    banner.hidden = true; $('game-share').hidden = true; picked = 0; resumeText = button;
    picker.hidden = !levels || unlocked < 2;
    $('game-pick').textContent = 'Pick a level to start from';
    [].forEach.call(picker.querySelectorAll('button'), function (b, i) { b.disabled = i >= unlocked; b.setAttribute('aria-pressed', false); });
    panel.scrollTop = 0;
    panel.hidden = false;
    // Keeps a chosen level clear of the buttons, which stay on top while the levels scroll.
    panel.style.scrollPaddingTop = panel.querySelector('.actions').offsetHeight + 12 + 'px';
    again.focus();
  }

  function pause() {
    if (state !== 'playing') return;
    state = 'paused';
    SOUND.quiet();
    letGo();
    show('Paused', env.name + ', score ' + g.score.toLocaleString(), 'Keep driving', true);
  }

  function resume() {
    state = 'playing';
    panel.hidden = true;
    root.focus();
    last = 0;
  }

  function finish(by) {
    state = 'over';
    ended('lost', by);
    SCORES.finish(g.score);
    endedAt = performance.now();
    var record = g.score > best;
    if (record) { best = g.score; save(BEST_KEY, best); }
    hud();
    show(record ? 'New high score!' : 'Convoy stranded',
      'You scored ' + g.score.toLocaleString() + ' and made it to ' + env.name + ', level ' + g.level + '.' + (record ? '' : ' The high score is ' + best.toLocaleString() + '.'), 'Drive again', true);
    g.marks.push(0);
    recap({ score: g.score, level: g.level, name: env.name, place: env.place, start: g.start, record: record, marks: g.marks });
  }

  function go() {
    SOUND.wake();
    if (touch.matches && state !== 'playing') fullscreen();
    if (picked && (state === 'paused' || state === 'over')) play(picked);
    else if (state === 'paused') resume();
    // A short wait, so a key pressed in the final moment doesn't skip the result.
    else if (state === 'over' && performance.now() - endedAt > 500) play(g.start);
  }

  function hud() {
    $('game-score').textContent = g.score.toLocaleString();
    $('game-best').textContent = Math.max(best, g.score).toLocaleString();
    $('game-progress').style.width = clamp((g.x - g.from) / (g.finish - g.from), 0, 1) * 100 + '%';
    $('game-fuel').style.width = $('touch-fuel').style.width = g.fuel * 100 + '%';
    $('touch-boost').classList.toggle('on', g.boosting);
    $('touch-boost').classList.toggle('empty', g.fuel < 0.02);
    $('touch-honk').classList.toggle('cue', g.things.some(function (o) {
      return o.x > g.x && (o.kind === 'elk' ? !o.run && o.x < g.x + 900 : o.kind === 'car' && o.v < 500 && o.x < g.x + 520 && Math.abs(o.y - g.y) < 40);
    }));
  }

  // ---------- Moves ----------

  function jump() {
    if (state !== 'playing') return;
    // Pressed just before landing: jump again on touchdown.
    if (g.z > 0) { g.jumpAt = g.time; return; }
    buzz(12);
    SOUND.jump();
    g.vz = JUMP; g.z = 0.01;
    for (var i = 0; i < 5; i++) puff(g.x - 40 + i * 18, g.y, env.dust);
  }

  function honk() {
    if (state !== 'playing' || g.honk > 0.15) return;
    g.honk = 0.45;
    var startled = false;
    g.things.forEach(function (o) {
      if (o.kind === 'elk' && !o.run && o.x > g.x - 80 && o.x < g.x + 900) { o.run = o.y < top + depth / 2 ? -1 : 1; startled = true; }
      if (o.kind === 'car' && o.x > g.x && o.x < g.x + 520) o.v = 900; // Slow traffic gets the message.
    });
    SOUND.honk(startled && env.animal);
  }

  // ---------- The run ----------

  function trailAt(x) {
    var t = g.trail;
    for (var i = t.length - 1; i > 0; i--) {
      if (t[i - 1].x <= x) {
        var k = clamp((x - t[i - 1].x) / (t[i].x - t[i - 1].x || 1), 0, 1);
        return { y: t[i - 1].y + (t[i].y - t[i - 1].y) * k, z: t[i - 1].z + (t[i].z - t[i - 1].z) * k };
      }
    }
    return t[0];
  }

  // One row of the road. The safe lane moves at most one lane a row, so there is always a way through.
  // Full-width rows, herds, rock gardens, rockslides, climbs and drop-offs never come twice running.
  function addRow() {
    var x = g.nextRow, roll = Math.random(), wide = '', n = lanes(), l;
    // Rows are timed for the level's normal speed, and get closer together from level 8 to 40.
    var pace = Math.max(g.speed, cruising(g.level)), hard = clamp((g.level - 8) / 32, 0, 1);
    var space = Math.max(300 - 50 * hard, pace * (0.8 - 0.24 * hard));
    if (!g.lastWide) {
      if (g.due.length && x >= g.due[0].x) wide = g.due.shift().kind;
      else if (roll < env.wides) wide = pick(env.wide);
      else ['herd', 'garden', 'slide', 'climb', 'dropoff'].reduce(function (sum, k) { sum += env[k + 's']; if (!wide && roll < sum) wide = k; return sum; }, env.wides);
    }
    // The long ones need room before the finish.
    if (x + ({ garden: pace * 2.4, climb: 1500, dropoff: pace * 3 + 200, deep: DEEP * 2 + 200 }[wide] || 0) > g.finish - 300) wide = '';
    g.lastWide = wide;
    var blocked = [];
    if (wide === 'herd') {
      for (l = 0; l < n; l++) g.things.push({ kind: 'elk', x: x + (l % 2 ? 22 : -22), y: laneY(l), face: Math.random() < 0.5 ? 1 : -1, run: 0, lead: !l });
    } else if (wide === 'garden') x = garden(x, pace);
    else if (wide === 'slide') {
      // Where it lands is settled when you get close. See slide().
      x += space * 0.25;
      g.things.push({ kind: 'slide', x: x, y: laneY(0), seed: rand(0, 99) });
    } else if (wide === 'climb') {
      g.things.push({ kind: 'climb', x: x, y: top, len: 1000, next: 0.2 });
      g.things.push({ kind: 'can', x: x + 40, y: laneY(g.safe) });
      x += 1000;
    } else if (wide === 'dropoff') x = dropoff(x, pace, space);
    else if (wide === 'deep') {
      g.safe = clamp(g.safe + Math.floor(rand(-1, 2)), 0, n - 1);
      g.things.push({ kind: 'deep', x: x + DEEP, y: top, lane: g.safe, seed: rand(0, 99) });
      x += DEEP * 2;
    } else if (wide) g.things.push({ kind: wide, x: x, y: top, seed: rand(0, 99) });
    else {
      g.safe = clamp(g.safe + Math.floor(rand(-1, 2)), 0, n - 1);
      var free = [];
      for (l = 0; l < n; l++) if (l !== g.safe) free.push(l);
      var count = Math.random() < Math.min(0.8, 0.2 + g.level * 0.03) ? env.max : 1;
      while (count--) {
        var lane = free.splice(Math.floor(Math.random() * free.length), 1)[0], kind = pick(env.kinds);
        // Oncoming cars roll back through the row before, so they need its lane open.
        if (kind === 'oncoming' && g.blocked.indexOf(lane) >= 0) kind = env.kinds.filter(function (k) { return k !== 'oncoming'; })[0] || kind;
        var o = { kind: kind, x: x + rand(-25, 25), y: laneY(lane), size: rand(0.9, 1.15) };
        if (kind === 'weed') o.v = -90;
        if (kind === 'car') { o.v = 130; o.size = 1.2; o.color = pick(CARS); }
        if (kind === 'oncoming') { o.v = -110; o.size = 1.2; o.color = pick(CARS); }
        else if (kind !== 'weed') blocked.push(lane);
        g.things.push(o);
      }
      var waiting = g.things.some(function (t) { return t.kind === 'truck'; });
      if (g.convoy.length < 3 && !waiting && Math.random() < 0.2) {
        g.things.push({ kind: 'truck', x: x + 20, y: laneY(g.safe), model: spare() });
      } else if (Math.random() < 0.5) {
        g.things.push({ kind: 'can', x: x + rand(-20, 20), y: laneY(Math.random() < 0.6 || !free.length ? g.safe : free[0]) });
      }
      if (Math.random() < (env.mud || 0)) g.things.push({ kind: 'mud', x: x + 165, y: laneY(Math.floor(rand(0, n))), size: rand(0.9, 1.2) });
      if (free.length && Math.random() < (env.ramps || 0)) g.things.push({ kind: 'ramp', x: x, y: laneY(pick(free)) });
    }
    // Cars can't drive back through a full-width row either.
    g.blocked = wide ? [0, 1, 2, 3] : blocked;
    g.nextRow = x + space * rand(0.95, 1.2) * (wide ? 1.35 : 1);
  }

  // A few rows of boulders with one way through, which steps over a lane at every row.
  // Tire tracks show the line. Returns where it ends.
  function garden(x, pace) {
    var n = lanes(), rows = 2 + Math.floor(Math.random() * ((env.rows || 3) - 1)), step = Math.max(230, pace * (env.grip < 4 ? 0.75 : env.grip < 8 ? 0.58 : 0.5));
    var lane = clamp(g.safe + Math.floor(rand(-1, 2)), 0, n - 1), way = Math.random() < 0.5 ? 1 : -1, track = { kind: 'track', x: x, y: top, pts: [] };
    g.things.push(track);
    for (var i = 0; i < rows; i++) {
      if (i) {
        if (Math.random() < 0.35) way = -way;
        if (lane + way < 0 || lane + way >= n) way = -way;
        lane += way;
      }
      var at = x + i * step;
      track.pts.push([at, lane]);
      for (var l = 0; l < n; l++) if (l !== lane) g.things.push({ kind: 'boulder', x: at + rand(-14, 14), y: laneY(l), size: rand(0.9, 1.05) });
      if (i && Math.random() < 0.35) g.things.push({ kind: 'can', x: at, y: laneY(lane) });
    }
    g.safe = lane;
    return x + (rows - 1) * step;
  }

  // The cliff side of the road has fallen away, taking one or two lanes with it for a second or two.
  // Returns where the road is whole again.
  function dropoff(x, pace, space) {
    var n = lanes(), lost = g.level > 4 && !env.view && Math.random() < 0.5 ? 2 : 1, left = n - lost, len = pace * rand(1.3, 2.1);
    x += space * 0.35 * lost; // Time to steer clear of it.
    g.safe = Math.min(g.safe, left - 1);
    g.things.push({ kind: 'dropoff', x: x, y: top, len: len, left: left, seed: rand(0, 99) });
    // Something to steer around on what's left of the road.
    var still = env.kinds.filter(function (k) { return !MOVES[k]; });
    if (left > 1 && still.length && Math.random() < 0.6) {
      var lane = pick([0, 1, 2].filter(function (l) { return l < left && l !== g.safe; }));
      g.things.push({ kind: pick(still), x: x + len * 0.6, y: laneY(lane), size: rand(0.9, 1.1) });
    } else if (Math.random() < 0.6) g.things.push({ kind: 'can', x: x + len * 0.6, y: laneY(left - 1) });
    return x + len;
  }

  // Driving beside a drop-off, or over it.
  function besideDrop(o, dt) {
    var from = o.x + 40, to = o.x + o.len - 40, edge = laneY(o.left - 1);
    // Traffic and tumbleweeds go over too.
    g.things.forEach(function (c) { if (c.v && c.x > from && c.x < to && c.y > edge + 40) { c.gone = true; burst(c, env.dust, '#8FA3AB'); } });
    if (g.x < from || g.x > to) return;
    if (g.blink) {
      // Just been hit, or just taken over: the truck is steered back onto the road.
      if (g.y > edge + 24) { g.y = Math.max(edge + 24, g.y - 700 * dt); g.vy = Math.min(0, g.vy); }
      if (touchY !== null) touchY = Math.min(touchY, edge);
      if (finger) { finger.y = finger.lastY; finger.from = Math.min(g.y, edge); }
    } else if (g.z < 5 && g.y > edge + REACH) goOver();
  }

  // The lead truck goes over the cliff, and the next one in line takes the lead from where it is.
  function goOver() {
    var lost = g.convoy.shift(), next = g.convoy[0];
    g.falls.push({ model: lost.model, x: g.x, y: g.y, v: 40, speed: g.speed, turn: 0 });
    burst({ x: g.x, y: g.y }, env.dust, '#8FA3AB');
    pop(g.x, g.y - 80, 'Over the edge!');
    SOUND.crash('ledge'); SOUND.slide();
    buzz(next ? 90 : [120, 60, 200]);
    if (!next) return finish('cliff');
    next.tow = false;
    g.screenX = Math.max(70, g.screenX - (g.x - next.x)); // The view stays put, then catches up.
    g.x = next.x; g.y = next.y; g.z = next.z; g.vy = g.vz = 0;
    while (g.trail.length > 2 && g.trail[g.trail.length - 1].x > g.x) g.trail.pop();
    g.speed *= 0.6;
    g.blink = 1.8;
  }

  // A rockslide picks your lane as you come up to it, and lands about a second later.
  function slide(o) {
    var n = lanes(), mine = clamp(Math.round((g.y - laneY(0)) / 76), 0, n - 1), two = env.slideRocks > 1 && n > 3;
    o.fall = 1.1; o.y = laneY(mine);
    // A second rock never leaves you boxed in.
    if (two) g.things.push({ kind: 'slide', x: o.x + rand(-20, 20), y: laneY(mine === 0 ? 2 : mine === n - 1 ? n - 3 : mine + (Math.random() < 0.5 ? 1 : -1)), fall: 1.1, second: true, seed: o.seed + 9 });
    SOUND.slide();
  }

  // Rocks keep rolling down a climb until you are nearly up it, so a slow climb meets more of them.
  function climbing(o, dt) {
    var edge = g.x + vw - g.screenX + 60;
    if (g.x > o.x && g.x < o.x + o.len) { g.climb = o; if (!g.boosting) g.drag = Math.min(g.drag, 0.6); }
    if (edge < o.x + 250 || edge > o.x + o.len + 100 || g.wipe) return;
    o.next -= dt;
    if (o.next > 0) return;
    var lane = Math.floor(rand(0, lanes()));
    if (lane === o.lane) lane = (lane + 1) % lanes();
    o.lane = lane; o.next = rand(0.6, 0.9);
    g.things.push({ kind: 'roller', x: edge, y: laneY(lane), v: -180, size: rand(0.9, 1.1) });
  }

  // The first truck that isn't in the convoy.
  function spare() {
    for (var m = 0; m < 2 && g.convoy.some(function (t) { return t.model === m; }); m++);
    return m;
  }

  function puff(x, y, color, size) {
    g.puffs.push({ x: x, y: y, r: rand(5, 9) * (size || 1), up: rand(12, 34), age: 0, color: color });
  }
  function burst(o, a, b) { for (var i = 0; i < 14; i++) puff(o.x + rand(-28, 28), o.y - rand(0, 34), i % 2 ? a : b, 1.6); }
  function pop(x, y, text) { g.pops.push({ x: x, y: y, age: 0, text: text }); }

  // `which` is the truck that was struck: the lead truck costs you the last in line, any other is lost itself.
  function hit(o, which) {
    var at = which ? g.convoy[which] : g;
    if (o.kind === 'elk') o.run = o.y < top + depth / 2 ? -1 : 1;
    else if (!WIDE[o.kind]) o.gone = true;
    burst({ x: at.x + 30, y: at.y }, '#FBF6EA', '#8FA3AB');
    SOUND.crash(o.kind);
    buzz(g.convoy.length > 1 ? 90 : [120, 60, 200]);
    var lost = g.convoy.splice(which || g.convoy.length - 1, 1)[0];
    g.wrecks.push({ model: lost.model, x: lost.x, y: lost.y, next: 0 });
    if (!g.convoy.length) return finish(o.kind);
    g.blink = 1.8;
    if (which) pop(at.x, at.y - 70, 'Truck lost!'); else g.speed *= 0.6;
  }

  // On levels with `tail`, anything that moves can also catch the trucks behind you.
  function tailHit(o) {
    for (var i = 1; i < g.convoy.length; i++) {
      var t = g.convoy[i];
      if (t.x > g.x - i * GAP + 1 || Math.abs(o.x - t.x) > 35 + 20 * (o.size || 1) || Math.abs(o.y - t.y) > (o.kind === 'elk' ? 22 : 30)) continue;
      if (t.z > (LOW[o.kind] ? 24 : TALL)) continue;
      if (g.boosting && LOW[o.kind]) { smash(o); return; }
      hit(o, i);
      return;
    }
  }

  function smash(o) { o.gone = true; g.bonus += 25; burst(o, env.dust, '#8FA3AB'); pop(o.x, o.y - 55, 'Smash! +25'); SOUND.smash(o.kind); }

  function crossFinish() {
    g.gate = true;
    g.marks.push(g.convoy.length);
    var bonus = 200 + 100 * g.convoy.length;
    g.bonus += bonus;
    pop(g.x + 40, g.y - 80, (env.trail ? 'Trail badge earned! +' : 'Level complete! +') + bonus);
    g.things = [];
    g.wipe = 1.6;
    SOUND.fanfare();
  }

  function update(dt) {
    g.time += dt;
    g.blink = Math.max(0, g.blink - dt);
    g.honk = Math.max(0, g.honk - dt);
    g.bannerFor -= dt;
    if (g.bannerFor < 0) banner.hidden = true;

    var lean = PAD.stick;
    // The stick steers gently or hard. Leaning it well over to a side brakes or speeds up.
    var fast = held.fast || lean.x > 0.5, slow = held.slow || lean.x < -0.5;
    g.boosting = (held.boost || PAD.down(2) || PAD.down(7)) && g.fuel > 0;
    if (g.boosting) g.fuel = Math.max(0, g.fuel - dt * 0.42);
    else if (touch.matches) held.boost = false; // An empty tank switches the Boost button off.
    var cruise = cruising(g.level) + (g.x - g.from) / (g.finish - g.from) * 60;
    var target = cruise * (g.boosting ? 1.65 : fast ? 1.3 : slow ? 0.62 : 1) * g.drag;
    g.speed += (target - g.speed) * Math.min(1, dt * (g.boosting || g.drag < 1 ? 6 : 3));
    g.drag = 1; g.climb = null;
    g.x += g.speed * dt;
    g.screenX += (vw * (seat() + (g.boosting ? 0.14 : fast ? 0.1 : slow ? -0.1 : 0)) - g.screenX) * Math.min(1, dt * 2);

    var want = (held.down ? 340 : 0) - (held.up ? 340 : 0) || lean.y * 340;
    if (want) touchY = null;
    else if (touchY !== null) want = clamp((touchY - g.y) * Math.min(10, env.grip * 1.6), -400, 400);
    g.vy += (want - g.vy) * Math.min(1, dt * (g.z > 0 ? Math.min(6, env.grip) : env.grip));
    g.y += g.vy * dt;
    var lowest = laneY(0) - 14, highest = laneY(lanes() - 1) + 14;
    if (g.y < lowest || g.y > highest) { g.y = clamp(g.y, lowest, highest); g.vy = 0; }

    if (g.z > 0) {
      g.vz -= GRAVITY * dt; g.z += g.vz * dt;
      if (g.z <= 0) { SOUND.land(g.vz < -500); g.z = 0; g.vz = 0; for (var n = 0; n < 7; n++) puff(g.x - 50 + n * 16, g.y, env.dust, 1.2); if (g.time - g.jumpAt < 0.16) jump(); }
    }

    g.trail.push({ x: g.x, y: g.y, z: g.z });
    while (g.trail.length > 2 && g.trail[1].x < g.x - 1000) g.trail.shift();

    g.convoy.forEach(function (t, i) {
      if (!i) { t.x = g.x; t.y = g.y; t.z = g.z; }
      else {
        // A rescued truck waits where it is until its place in line comes past. One with a gap ahead closes it.
        var spot = g.x - i * GAP;
        if (t.x < spot) t.x = Math.min(spot, t.x + g.speed * dt * 1.7);
        var at = trailAt(t.x), inLine = t.x <= g.x - i * GAP + 1;
        t.y = t.tow && t.settle > 0 ? t.y + (at.y - t.y) * Math.min(1, dt * 7) : at.y;
        t.z = inLine ? at.z : 0;
        if (inLine) t.settle -= dt;
      }
      if (!t.z && Math.random() < dt * (g.boosting ? 22 : 8)) puff(t.x - 52, t.y - 3, Math.random() < 0.5 ? env.low : env.dust, g.boosting ? 1.4 : 1);
    });

    while (!g.wipe && g.nextRow < g.x + vw + 200 && g.nextRow < g.finish - 380) addRow();

    var wet = '';
    for (var i = 0; i < g.things.length && state === 'playing'; i++) {
      var o = g.things[i];
      if (o.v) { o.x += o.v * dt; if (o.v > 500 && o.x > g.x + vw + 200) o.gone = true; }
      if (o.run) { o.y += o.run * 540 * dt; o.x += 60 * dt; if (o.y < top - 25 || o.y > vh + 70) o.gone = true; }
      var dx = Math.abs(o.x - g.x), dy = Math.abs(o.y - g.y);
      if (o.gone) continue;
      if (o.kind === 'climb') { climbing(o, dt); continue; }
      if (o.kind === 'dropoff') { besideDrop(o, dt); continue; }
      if (SCENE[o.kind]) continue;
      if (o.kind === 'slide') {
        if (!o.fall && o.x - g.x < g.speed * 1.25) slide(o);
        if (!o.fall || (o.fall -= dt) > 0) continue;
        // Down it comes. From here on it is a boulder in the road.
        o.kind = 'boulder'; o.size = 1; o.fell = true;
        burst(o, env.dust, '#8FA3AB'); SOUND.smash('boulder'); buzz(20);
      }
      // Slow traffic knocks cones flying.
      if (o.kind === 'car') g.things.forEach(function (c) { if (c.kind === 'cone' && c.y === o.y && Math.abs(c.x - o.x) < 60) { c.gone = true; burst(c, '#C9602B', env.dust); } });
      if (env.tail && !g.blink && (MOVES[o.kind] || o.fell)) { tailHit(o); if (o.gone) continue; }
      if (o.kind === 'can') {
        if (dx < 66 && dy < 32) { o.gone = true; g.bonus += 50; g.fuel = Math.min(1, g.fuel + 0.3); pop(o.x, o.y - 50, '+50'); SOUND.pickup(); }
      } else if (o.kind === 'truck') {
        if (dx < 80 && dy < 52 && g.convoy.length < 3) {
          o.gone = true;
          g.convoy.push({ model: o.model, x: o.x, y: o.y, z: 0, tow: true, settle: 0.8 });
          pop(o.x, o.y - 70, 'Hooked up!');
          SOUND.hook();
        }
      } else if (o.kind === 'mud' || o.kind === 'ford') {
        if (g.z < 5 && (o.kind === 'ford' ? dx < 130 : dx < 72 * o.size && dy < 30)) {
          g.drag = o.kind === 'ford' ? 0.6 : 0.45;
          wet = o.kind;
          if (Math.random() < dt * 40) puff(g.x + rand(-50, 50), g.y, o.kind === 'ford' ? '#CFE0DF' : '#5A4028', 1.3);
        }
      } else if (o.kind === 'ramp') {
        if (dx < 40 && dy < 28 && !g.z) { g.vz = 540; g.z = 0.01; g.bonus += 25; pop(g.x, g.y - 70, 'Air! +25'); SOUND.jump(); }
      } else if (o.kind === 'deep') {
        // Shallow along the marked lane, and deep enough to drown an engine everywhere else.
        if (dx < DEEP && g.z < 5) {
          g.drag = 0.75; wet = 'ford';
          if (Math.random() < dt * 40) puff(g.x + rand(-50, 50), g.y, '#CFE0DF', 1.3);
          if (!g.blink && dx < DEEP - 20 && Math.abs(g.y - laneY(o.lane)) > REACH) hit(o);
        }
      } else if (g.blink) continue;
      else if (WIDE[o.kind]) { if (dx < 44 && g.z < (o.kind === 'ledge' ? 14 : 5)) hit(o); }
      else if (o.kind === 'elk') { if (dx < 62 && dy < REACH && g.z < TALL) hit(o); }
      else if (dx < 40 + 20 * o.size && dy < REACH) {
        if (g.z > (LOW[o.kind] ? 24 : TALL)) continue;
        if (g.boosting && o.kind !== 'car' && o.kind !== 'oncoming') smash(o);
        else hit(o);
      }
    }
    if (state !== 'playing') { SOUND.quiet(); return; } // The final score is already set.
    SOUND.frame({ speed: g.speed, cruise: cruise, boosting: g.boosting, vy: g.vy, air: g.z > 0, mud: wet === 'mud', ford: wet === 'ford', trucks: g.convoy.length }, env);
    if (!g.gate && g.x > g.finish) crossFinish();
    if (g.wipe) {
      var before = g.wipe;
      g.wipe = Math.max(0, g.wipe - dt);
      if (before > 0.5 && g.wipe <= 0.5) {
        // The camp patches up one lost truck.
        if (g.convoy.length < 3) g.convoy.push({ model: spare(), x: g.x - g.convoy.length * GAP, y: g.y, z: 0, tow: false, settle: 0 });
        enter(g.level + 1);
      }
    }
    g.things = g.things.filter(function (o) { return !o.gone && o.x + (o.len || 0) > g.x - vw * 1.5; });
    g.wrecks = g.wrecks.filter(function (o) { return o.x > g.x - vw; });
    g.score = Math.floor(g.x / 20) + g.bonus;
    hud();
  }

  function fade(dt) {
    g.puffs.forEach(function (p) { p.age += dt; });
    g.puffs = g.puffs.filter(function (p) { return p.age < 1; });
    g.pops.forEach(function (p) { p.age += dt; });
    g.pops = g.pops.filter(function (p) { return p.age < 1; });
    g.falls.forEach(function (f) { f.v += 1100 * dt; f.y += f.v * dt; f.x += f.speed * 0.6 * dt; f.turn += 2.4 * dt; });
    g.falls = g.falls.filter(function (f) { return f.y < vh + 200; });
    g.wrecks.forEach(function (w) {
      w.next -= dt;
      if (w.next <= 0) { w.next = 0.12; puff(w.x + 40, w.y - 45, '#3C5361', 1.2); }
    });
  }

  // ---------- Drawing ----------

  function shape(color, points) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (var i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath();
    ctx.fill();
  }
  // One rule for the whole game: anything solid you can hit, collect, drive or drive past gets this outline.
  // The ground (mud, water, gaps, tracks) and the far scenery stay flat. `paint` draws the object with the usual
  // calls. It runs twice: first everything it draws is widened into one pale silhouette, then it draws as normal on top.
  var RIM = 2.5, pass = 0;
  function outlined(paint) {
    var pale = env.snow ? '#7390A0' : '#FBF6EA', full = ctx.getTransform(), unit = Math.hypot(full.a, full.b);
    function wide(draw, extra) {
      var t = ctx.getTransform(), color = ctx.strokeStyle, width = ctx.lineWidth, join = ctx.lineJoin;
      ctx.strokeStyle = pale; ctx.lineJoin = 'round';
      ctx.lineWidth = (extra ? width : 0) + RIM * 2 * unit / Math.hypot(t.a, t.b);
      draw();
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = join;
    }
    var stroke = ctx.stroke, rect = ctx.strokeRect;
    pass = 1;
    ctx.fill = function (path) { wide(function () { if (path) stroke.call(ctx, path); else stroke.call(ctx); }); };
    ctx.stroke = function (path) { wide(function () { if (path) stroke.call(ctx, path); else stroke.call(ctx); }, true); };
    ctx.fillRect = function (x, y, w, h) { wide(function () { rect.call(ctx, x, y, w, h); }); };
    try { paint(); } finally { delete ctx.fill; delete ctx.stroke; delete ctx.fillRect; }
    pass = 2;
    paint();
    pass = 0;
  }
  function disc(color, x, y, r) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }

  // Skylines as x, height pairs over 860 units.
  var SKYLINES = {
    peak: [0, 0.35, 150, 1, 215, 0.72, 262, 0.86, 430, 0.1, 520, 0.5, 580, 0.36, 700, 0.8, 760, 0.6],
    mesa: [0, 0.18, 80, 0.18, 104, 0.74, 250, 0.74, 262, 0.5, 300, 0.42, 420, 0.3, 440, 1, 556, 1, 580, 0.24, 740, 0.18, 756, 0.52, 820, 0.52, 836, 0.18],
    hill: []
  };
  for (var h = 0; h < 860; h += 20) SKYLINES.hill.push(h, 0.5 + 0.32 * Math.sin(h / 860 * 6.2832) + 0.18 * Math.sin(h / 860 * 12.5664 + 1));

  function ridge(color, cam, slow, height, stretch) {
    var line = SKYLINES[env.ridge], period = 860 * stretch, start = -((cam * slow) % period);
    if (start > 0) start -= period;
    var pts = [start, top + 4];
    for (var base = start; base < vw + period; base += period) {
      for (var i = 0; i < line.length; i += 2) pts.push(base + line[i] * stretch, top - 20 - line[i + 1] * height);
    }
    pts.push(vw + period * 2, top + 4);
    shape(color, pts);
  }

  function pine(x, y, k, color) {
    shape(color, [x, y - 40 * k, x + 9 * k, y - 21 * k, x + 5 * k, y - 21 * k, x + 13 * k, y + 2, x - 13 * k, y + 2, x - 5 * k, y - 21 * k, x - 9 * k, y - 21 * k]);
  }
  function snowcap(x, y, k) {
    shape('#FBF6EA', [x, y - 40 * k, x + 6 * k, y - 27 * k, x + 2 * k, y - 30 * k, x - 1 * k, y - 26 * k, x - 6 * k, y - 27 * k]);
  }
  function cactus(x, y, k, color) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = color; ctx.lineWidth = 13 * k;
    ctx.beginPath(); ctx.moveTo(x, y - 6 * k); ctx.lineTo(x, y - 58 * k); ctx.stroke();
    ctx.lineWidth = 9 * k;
    ctx.beginPath(); ctx.moveTo(x, y - 22 * k); ctx.lineTo(x + 18 * k, y - 22 * k); ctx.lineTo(x + 18 * k, y - 42 * k);
    ctx.moveTo(x, y - 30 * k); ctx.lineTo(x - 17 * k, y - 30 * k); ctx.lineTo(x - 17 * k, y - 48 * k); ctx.stroke();
  }
  function elk(o, x, y) {
    var step = o.run ? Math.sin(g.time * 26 + o.x) * 7 : 0, f = o.face;
    ctx.save(); ctx.translate(x, y); ctx.scale(f, 1);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var kind = env.animal, body = kind === 'cow' ? '#3A2418' : kind === 'sheep' ? '#A98A63' : '#7A4A2B', horn = env.night || kind === 'cow' ? '#F3E6CB' : '#3A2418';
    ctx.strokeStyle = '#3A2418'; ctx.lineWidth = 5; ctx.beginPath();
    [[-20, step], [-13, -step], [13, step], [20, -step]].forEach(function (l) { ctx.moveTo(l[0], -26); ctx.lineTo(l[0] + l[1], 0); });
    ctx.stroke();
    if (kind === 'cow') {
      shape(body, [-32, -52, 22, -54, 34, -60, 50, -56, 52, -42, 34, -38, 26, -24, -28, -22, -34, -32]);
      shape('#FBF6EA', [-14, -52, 6, -53, 2, -34, -10, -30]); shape('#FBF6EA', [44, -57, 51, -55, 52, -42, 44, -41]);
    } else {
      shape(body, [-28, -46, 14, -48, 26, -68, 34, -72, 46, -64, 45, -58, 34, -58, 27, -30, 18, -22, -22, -22, -29, -32]);
      if (kind === 'elk') shape('#3A2418', [14, -48, 26, -68, 34, -60, 27, -30, 18, -30]);
      shape('#F3E6CB', [-28, -46, -20, -45, -22, -30, -29, -32]);
    }
    ctx.strokeStyle = horn; ctx.lineWidth = kind === 'elk' ? 3.5 : 6; ctx.beginPath();
    if (kind === 'cow') { ctx.moveTo(34, -59); ctx.quadraticCurveTo(26, -70, 34, -76); ctx.moveTo(41, -59); ctx.quadraticCurveTo(50, -70, 44, -77); }
    else if (kind === 'sheep') { ctx.arc(27, -64, 10, -1.2, 3.4, true); }
    else { ctx.moveTo(30, -71); ctx.lineTo(24, -86); ctx.lineTo(28, -102); ctx.moveTo(25, -84); ctx.lineTo(12, -94); ctx.moveTo(35, -71); ctx.lineTo(42, -86); ctx.lineTo(40, -102); ctx.moveTo(41, -84); ctx.lineTo(53, -94); }
    ctx.stroke();
    ctx.restore();
  }

  function oak(x, y, k, color, trunk) {
    ctx.fillStyle = trunk || color; ctx.fillRect(x - 4 * k, y - 26 * k, 8 * k, 27 * k);
    [[-13, -32, 14], [13, -34, 15], [0, -47, 17], [0, -34, 13]].forEach(function (c) { disc(color, x + c[0] * k, y + c[1] * k, c[2] * k); });
  }
  function car(o, x, y) {
    var k = 1.05;
    ctx.save(); ctx.translate(x, y); ctx.scale(o.kind === 'oncoming' ? -k : k, k);
    shape(o.color, [-52, -12, -52, -30, -44, -34, -30, -52, 10, -52, 26, -34, 48, -30, 53, -24, 53, -12]);
    shape('#22333F', [-38, -35, -27, -47, -10, -47, -10, -35]); shape('#22333F', [-5, -35, -5, -47, 8, -47, 19, -35]);
    [-30, 30].forEach(function (w) { disc('#111B22', w, -11, 11.5); disc('#F3E6CB', w, -11, 5); });
    ctx.restore();
  }

  // What stands along the far side of the road.
  function scenery(x, r) {
    var y = top + 5;
    if (env.scenery === 'cactus') { if (r > 0.6) cactus(x, y, 0.5 + r * 0.45, env.near); }
    else if (env.scenery === 'oak') oak(x, y, 0.7 + r * 0.6, env.near);
    else if (env.scenery === 'bush') { disc(env.near, x, y - 4, 8 + r * 7); disc(env.near, x + 13, y - 2, 6 + r * 5); }
    else if (env.scenery === 'grass') { for (var i = 0; i < 5; i++) shape(env.near, [x + i * 6, y, x + i * 6 + 3 + (i - 2) * 3, y - 14 - r * 16, x + i * 6 + 5, y]); }
    else if (env.scenery === 'pole') {
      if (r > 0.55) { ctx.fillStyle = env.near; ctx.fillRect(x - 3, y - 92, 6, 92); ctx.fillRect(x - 19, y - 84, 38, 5); ctx.fillRect(x - 15, y - 72, 30, 4); }
      else { ctx.fillStyle = env.near; ctx.fillRect(x - 40, y - 13, 80, 5); ctx.fillRect(x - 30, y - 12, 4, 12); ctx.fillRect(x + 26, y - 12, 4, 12); }
    } else {
      pine(x, y - 2, 0.9 + r * 0.8, env.snow ? '#22333F' : env.near); // The hills behind are the same color as `near`.
      if (env.snow) snowcap(x, y - 2, 0.9 + r * 0.8);
    }
  }

  // One big thing to drive past, about halfway along.
  var LANDMARKS = {
    arch: function (x, y) {
      ctx.fillStyle = env.mid; ctx.beginPath(); ctx.moveTo(x - 130, y); ctx.lineTo(x - 104, y - 118); ctx.quadraticCurveTo(x - 40, y - 176, x + 50, y - 158); ctx.quadraticCurveTo(x + 116, y - 140, x + 130, y);
      ctx.lineTo(x + 74, y); ctx.quadraticCurveTo(x + 66, y - 104, x + 4, y - 112); ctx.quadraticCurveTo(x - 58, y - 104, x - 66, y); ctx.fill();
    },
    spires: function (x, y) {
      [[-100, 120, 30], [-48, 176, 34], [6, 140, 26], [52, 196, 38], [108, 110, 30]].forEach(function (p, i) {
        shape(i % 2 ? env.mid : env.far, [x + p[0] - p[2] / 2, y, x + p[0] - p[2] / 3, y - p[1] * 0.8, x + p[0] - p[2] / 2.2, y - p[1], x + p[0] + p[2] / 2.4, y - p[1] * 0.97, x + p[0] + p[2] / 3.4, y - p[1] * 0.7, x + p[0] + p[2] / 2, y]);
      });
    },
    dome: function (x, y) {
      ctx.fillStyle = env.mid; ctx.beginPath(); ctx.ellipse(x, y, 190, 120, 0, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = env.near; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(x, y, 160, 88, 0, Math.PI * 1.08, Math.PI * 1.7); ctx.moveTo(x - 120, y - 20); ctx.ellipse(x, y, 125, 52, 0, Math.PI * 1.15, Math.PI * 1.8); ctx.stroke();
    },
    falls: function (x, y) {
      shape(env.near, [x - 120, y, x - 96, y - 176, x - 30, y - 206, x + 44, y - 196, x + 108, y - 150, x + 124, y]);
      ctx.fillStyle = '#CFE0DF'; ctx.fillRect(x - 12, y - 198, 20, 198);
      ctx.fillStyle = '#FBF6EA'; for (var i = 0; i < 5; i++) ctx.fillRect(x - 9 + i % 3 * 6, y - 198 + (i * 43 + g.time * 210) % 176, 3, 22);
      for (i = 0; i < 4; i++) disc('#FBF6EA', x - 24 + i * 15, y - 4, 10 + Math.sin(g.time * 5 + i) * 3);
    },
    mine: function (x, y) {
      shape('#7E5636', [x - 92, y, x - 92, y - 70, x - 40, y - 104, x + 10, y - 70, x + 10, y]);
      shape('#5A3A26', [x + 10, y, x + 10, y - 52, x + 96, y - 34, x + 96, y]);
      shape('#8FA3AB', [x - 100, y - 66, x - 40, y - 110, x + 20, y - 66, x + 12, y - 60, x - 40, y - 98, x - 94, y - 60]);
      ctx.fillStyle = '#22333F'; ctx.fillRect(x - 56, y - 44, 32, 44); ctx.fillRect(x - 50, y - 78, 20, 18); ctx.fillRect(x + 40, y - 28, 24, 16);
    },
    cabin: function (x, y) {
      ctx.fillStyle = '#7E5636'; ctx.fillRect(x - 64, y - 54, 128, 54);
      ctx.strokeStyle = '#5A3A26'; ctx.lineWidth = 3; ctx.beginPath(); for (var i = 1; i < 5; i++) { ctx.moveTo(x - 64, y - i * 11); ctx.lineTo(x + 64, y - i * 11); } ctx.stroke();
      shape('#3C5361', [x - 80, y - 50, x - 44, y - 96, x + 44, y - 96, x + 80, y - 50]);
      ctx.fillStyle = '#22333F'; ctx.fillRect(x - 14, y - 38, 26, 38); ctx.fillStyle = '#EDBE68'; ctx.fillRect(x + 28, y - 38, 20, 16); ctx.fillRect(x - 48, y - 38, 20, 16);
    },
    lake: function (x, y) {
      ctx.fillStyle = '#6FA0B0'; ctx.beginPath(); ctx.ellipse(x, y - 4, 290, 30, 0, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#CFE0DF'; for (var i = 0; i < 9; i++) ctx.fillRect(x - 210 + i * 48 + Math.sin(g.time * 2 + i) * 6, y - 8 - (i % 3) * 7, 26, 3);
    },
    windmill: function (x, y) {
      ctx.strokeStyle = '#22333F'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x - 24, y); ctx.lineTo(x, y - 138); ctx.lineTo(x + 24, y); ctx.moveTo(x - 18, y - 38); ctx.lineTo(x + 18, y - 38); ctx.moveTo(x - 11, y - 78); ctx.lineTo(x + 11, y - 78); ctx.stroke();
      shape('#A9672F', [x, y - 141, x + 44, y - 156, x + 44, y - 124]);
      ctx.save(); ctx.translate(x, y - 140); ctx.rotate(g.time * 1.6);
      for (var i = 0; i < 10; i++) { ctx.rotate(Math.PI / 5); shape('#FBF6EA', [-3, -6, 3, -6, 8, -38, -8, -38]); ctx.strokeStyle = '#22333F'; ctx.lineWidth = 1.5; ctx.stroke(); }
      ctx.restore(); disc('#22333F', x, y - 140, 7);
    },
    bridge: function (x, y) {
      ctx.fillStyle = env.mid; ctx.fillRect(x - 210, y - 96, 420, 16);
      ctx.strokeStyle = env.mid; ctx.lineWidth = 7; ctx.beginPath(); for (var i = -4; i <= 4; i++) { ctx.moveTo(x + i * 50, y - 88); ctx.lineTo(x + i * 50, y); } ctx.moveTo(x - 200, y); ctx.quadraticCurveTo(x, y - 150, x + 200, y); ctx.stroke();
    }
  };
  // A sign with the level's name on it near the start.
  function sign(x, y) {
    ctx.font = '700 24px Rokkitt, Rockwell, serif'; ctx.textAlign = 'center';
    var w = Math.max(120, ctx.measureText(env.name).width + 44);
    ctx.fillStyle = '#5A3A26'; ctx.fillRect(x - w / 2 + 14, y - 80, 9, 82); ctx.fillRect(x + w / 2 - 23, y - 80, 9, 82);
    shape(env.paved ? '#2F5446' : '#7E5636', [x - w / 2, y - 92, x + w / 2, y - 92, x + w / 2, y - 48, x - w / 2, y - 48]);
    ctx.fillStyle = '#FBF6EA'; ctx.fillText(env.name, x, y - 62);
  }

  function shadow(x, y, w) {
    if (pass === 2) return; // Already there, under the outline.
    ctx.fillStyle = 'rgba(17,27,34,.22)';
    ctx.beginPath(); ctx.ellipse(x, y + 1, w, 6, 0, 0, 7); CanvasRenderingContext2D.prototype.fill.call(ctx);
  }

  function truck(index, x, y, worldX, tilt, z) {
    var m = models[index], mid = (m.rear + m.front) / 2;
    if (z !== null) shadow(x, y, 62 - (z || 0) * 0.2); // Nothing under a falling truck to cast one on.
    ctx.save();
    ctx.translate(x, y - (z || 0)); ctx.rotate(tilt); ctx.scale(LENGTH, LENGTH); ctx.translate(-mid, 0);
    ctx.save();
    ctx.translate(0, Math.sin(worldX / 17) * 1.6 + Math.sin(worldX / 7) * 0.8);
    m.parts.forEach(function (p) {
      if (p.fill && p.fill !== 'none') { ctx.fillStyle = p.fill; ctx.fill(p.path); }
      if (p.stroke) { ctx.strokeStyle = p.stroke; ctx.lineWidth = p.width; ctx.stroke(p.path); }
    });
    ctx.restore();
    [m.rear, m.front].forEach(function (wx) {
      ctx.save();
      ctx.translate(wx, -25); ctx.rotate(worldX / (25 * LENGTH));
      disc('#22333F', 0, 0, 25); disc('#111B22', 0, 0, 21.5);
      ctx.strokeStyle = '#8FA3AB'; ctx.lineWidth = 3.5; ctx.beginPath();
      for (var a = 0; a < 3; a++) { var c = Math.cos(a * Math.PI / 3) * 18, s = Math.sin(a * Math.PI / 3) * 18; ctx.moveTo(-c, -s); ctx.lineTo(c, s); }
      ctx.stroke();
      disc('#FBF6EA', 0, 0, 10.5);
      ctx.restore();
    });
    ctx.restore();
  }

  function thing(o, x) {
    var y = o.y, k = o.size || 1;
    if (WIDE[o.kind] || SCENE[o.kind] || o.kind === 'mud') return;
    if (o.kind === 'truck') {
      truck(o.model, x, y, 0, 0);
      if (g.time % 0.8 < 0.45) {
        disc('#FBF6EA', x, y - 78, 13);
        ctx.fillStyle = '#A9672F'; ctx.fillRect(x - 2, y - 86, 4, 10); ctx.fillRect(x - 2, y - 74, 4, 4);
      }
      return;
    }
    shadow(x, y, o.kind === 'can' || o.kind === 'cone' ? 14 : o.color ? 58 : 30 * k);
    if (o.kind === 'elk') {
      elk(o, x, y);
    } else if (o.kind === 'rock') {
      var c = env.rock || ['#3C5361', env.snow ? '#FBF6EA' : '#8FA3AB'];
      shape(c[0], [x - 30 * k, y, x - 26 * k, y - 22 * k, x - 6 * k, y - 38 * k, x + 16 * k, y - 32 * k, x + 30 * k, y - 10 * k, x + 28 * k, y]);
      shape(c[1], [x - 26 * k, y - 22 * k, x - 6 * k, y - 38 * k, x + 16 * k, y - 32 * k, x + 4 * k, y - 20 * k, x - 12 * k, y - 12 * k]);
    } else if (o.kind === 'log') {
      ctx.lineCap = 'round'; ctx.lineWidth = 22 * k; ctx.strokeStyle = env.night ? '#3A2418' : '#22333F';
      ctx.beginPath(); ctx.moveTo(x - 20 * k, y - 11 * k); ctx.lineTo(x + 20 * k, y - 11 * k); ctx.stroke();
      ctx.fillStyle = '#F3E6CB'; ctx.beginPath(); ctx.ellipse(x + 22 * k, y - 11 * k, 7 * k, 9 * k, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = '#A9672F'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x + 22 * k, y - 11 * k, 3 * k, 4.5 * k, 0, 0, 7); ctx.stroke();
    } else if (o.kind === 'tree') {
      if (env.scenery === 'oak') { oak(x, y, 1.15 * k, env.leaf, '#5A4028'); return; }
      pine(x, y, 1.75 * k, env.leaf || '#22333F');
      if (env.snow) { snowcap(x, y, 1.75 * k); }
    } else if (o.color) {
      car(o, x, y);
    } else if (o.kind === 'cone') {
      shape('#C9602B', [x - 15, y, x - 4, y - 34, x + 4, y - 34, x + 15, y]); shape('#FBF6EA', [x - 9, y - 14, x - 6, y - 23, x + 6, y - 23, x + 9, y - 14]);
    } else if (o.kind === 'boulder') {
      var b = env.rock || ['#3C5361', '#8FA3AB'];
      shape(b[0], [x - 40 * k, y, x - 42 * k, y - 34 * k, x - 18 * k, y - 66 * k, x + 18 * k, y - 62 * k, x + 41 * k, y - 28 * k, x + 38 * k, y]);
      shape(b[1], [x - 38 * k, y - 34 * k, x - 17 * k, y - 63 * k, x + 17 * k, y - 59 * k, x + 6 * k, y - 38 * k, x - 14 * k, y - 26 * k]);
    } else if (o.kind === 'ramp') {
      var t = env.slab || ['#8FA3AB', '#3C5361'];
      shape(t[1], [x - 46, y + 8, x + 40, y - 26, x + 46, y + 8]); shape(t[0], [x - 46, y + 6, x - 26, y - 14, x + 52, y - 40, x + 40, y - 24]);
    } else if (o.kind === 'roller') {
      var q = env.rock || ['#3C5361', '#8FA3AB'], R = 24 * k;
      ctx.save(); ctx.translate(x, y - R); ctx.rotate(o.x / R);
      shape(q[0], [-R, -4, -R * 0.6, -R * 0.8, 3, -R, R * 0.8, -R * 0.6, R, 4, R * 0.55, R * 0.85, -4, R, -R * 0.8, R * 0.6]);
      shape(q[1], [-R * 0.6, -R * 0.7, 2, -R * 0.85, R * 0.4, -R * 0.2, -R * 0.4, 0]);
      ctx.restore();
    } else if (o.kind === 'cactus') {
      cactus(x, y, k, '#2F5446');
    } else if (o.kind === 'weed') {
      var hop = Math.abs(Math.sin(o.x / 38)) * 9, r = 19 * k;
      ctx.save(); ctx.translate(x, y - r - hop); ctx.rotate(o.x / r);
      disc('#C98529', 0, 0, r);
      ctx.strokeStyle = '#5A2A1D'; ctx.lineWidth = 2.5;
      for (var a = 0; a < 4; a++) { ctx.rotate(0.785); ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.42, 0, 0, 7); ctx.stroke(); }
      ctx.restore();
    } else {
      var up = y - 6 - Math.sin(g.time * 5 + o.x) * 3;
      ctx.fillStyle = '#FBF6EA'; ctx.strokeStyle = '#22333F'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.rect(x - 13, up - 32, 26, 32); ctx.moveTo(x - 6, up - 32); ctx.lineTo(x - 6, up - 40); ctx.lineTo(x + 7, up - 40); ctx.lineTo(x + 7, up - 32); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - 7, up - 25); ctx.lineTo(x + 7, up - 7); ctx.moveTo(x + 7, up - 25); ctx.lineTo(x - 7, up - 7); ctx.stroke();
    }
  }

  // A rockslide: loose rubble on the bank, then a shadow in the lane and a boulder coming down on it.
  function falling(o, x) {
    var b = env.rock || ['#3C5361', '#8FA3AB'], n;
    if (!o.second) outlined(function () { for (n = 0; n < 9; n++) {
      var px = x - 60 + n * 15 + hash(o.seed + n) * 8, r = 5 + hash(o.seed + n + 20) * 8;
      shape(b[n % 2], [px - r, top + 14, px - r * 0.5, top + 14 - r * 1.3, px + r * 0.6, top + 14 - r, px + r, top + 14]);
    } });
    if (!o.fall) return;
    var k = clamp(1 - o.fall / 1.1, 0, 1);
    ctx.fillStyle = 'rgba(17,27,34,' + (0.18 + k * 0.4) + ')';
    ctx.beginPath(); ctx.ellipse(x, o.y - 2, 26 + k * 30, 9 + k * 9, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#C9402B'; ctx.lineWidth = 4;
    if (g.time % 0.24 < 0.15) { ctx.beginPath(); ctx.ellipse(x, o.y - 2, 60, 21, 0, 0, 7); ctx.stroke(); }
    var up = (1 - k * k) * 420;
    ctx.save(); ctx.translate(x + up * 0.12, o.y - 32 - up); ctx.rotate(k * 7);
    outlined(function () {
      shape(b[0], [-38, 14, -40, -14, -16, -36, 18, -34, 40, -6, 34, 26, 4, 36]);
      shape(b[1], [-36, -12, -15, -32, 16, -30, 6, -8, -14, 2]);
    });
    ctx.restore();
  }

  // The line through a rock garden, worn in by whoever came before.
  function track(o, cam) {
    var p = o.pts;
    ctx.strokeStyle = env.snow || env.night ? 'rgba(17,27,34,.4)' : 'rgba(17,27,34,.26)'; ctx.lineWidth = 7; ctx.lineCap = 'butt'; ctx.setLineDash([15, 6]);
    [-13, 5].forEach(function (off) {
      ctx.beginPath(); ctx.moveTo(p[0][0] - cam - 230, laneY(p[0][1]) + off);
      p.forEach(function (q, i) {
        var x = q[0] - cam, y = laneY(q[1]) + off;
        if (i) { var w = p[i - 1][0] - cam, m = (w + x) / 2; ctx.bezierCurveTo(m, laneY(p[i - 1][1]) + off, m, y, x - 40, y); }
        ctx.lineTo(x + 40, y);
      });
      ctx.lineTo(p[p.length - 1][0] - cam + 130, laneY(p[p.length - 1][1]) + off);
      ctx.stroke();
    });
    ctx.setLineDash([]);
  }

  // A steep pitch: paler ground with arrows up it.
  function climb(o, x) {
    var y = top + 16, n, l;
    ctx.fillStyle = env.night ? 'rgba(243,230,203,.12)' : 'rgba(17,27,34,.13)'; ctx.fillRect(x, y, o.len, depth - 16);
    ctx.fillStyle = env.night ? 'rgba(243,230,203,.2)' : 'rgba(17,27,34,.2)'; ctx.fillRect(x, y, 10, depth - 16); ctx.fillRect(x + o.len - 10, y, 10, depth - 16);
    ctx.strokeStyle = 'rgba(251,246,234,.6)'; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    for (n = 0; n * 170 < o.len - 90; n++) for (l = 0; l < lanes(); l++) {
      var ax = x + 70 + n * 170 + (l % 2) * 60, ay = laneY(l) - 5;
      ctx.moveTo(ax - 11, ay - 13); ctx.lineTo(ax + 6, ay); ctx.lineTo(ax - 11, ay + 13);
    }
    ctx.stroke();
  }

  // Deep water, with stakes along the one shallow lane.
  function deep(o, x) {
    var y0 = top + 4, h = (env.cliff ? depth - 4 : vh), n, y = laneY(o.lane), w = DEEP;
    ctx.fillStyle = env.rut; ctx.fillRect(x - w - 12, y0, w * 2 + 24, h);
    ctx.fillStyle = '#2F5F73'; ctx.fillRect(x - w, y0, w * 2, h);
    ctx.fillStyle = '#4F8597';
    for (n = 0; n < 26; n++) ctx.fillRect(x - w + 8 + hash(n + o.seed) * (w * 2 - 60), y0 + (n * 41 + g.time * 45) % h, 38, 3);
    ctx.fillStyle = '#A9CCD0'; ctx.fillRect(x - w, y - 36, w * 2, 62);
    ctx.fillStyle = env.rut;
    for (n = 0; n < 16; n++) { ctx.beginPath(); ctx.ellipse(x - w + 20 + n * (w * 2 - 40) / 15, y - 24 + hash(n * 3 + o.seed) * 40, 9, 4, 0, 0, 7); ctx.fill(); }
    outlined(function () { for (n = 0; n < 5; n++) [y - 40, y + 30].forEach(function (sy) {
      var sx = x - w + 14 + n * (w * 2 - 28) / 4;
      ctx.fillStyle = '#5A3A26'; ctx.fillRect(sx - 3, sy - 24, 6, 26); ctx.fillStyle = '#C9602B'; ctx.fillRect(sx - 4, sy - 26, 8, 9);
    }); });
  }

  // How far you can see on a level with `view`, which is in seconds of driving. Dust and snow hide everything past it, and so does the night.
  function murk() {
    var from = g.screenX + cruising(g.level) * env.view, color = env.night ? '11,18,23' : env.snow ? '225,234,238' : '214,178,128';
    if (from > vw) return;
    var fog = ctx.createLinearGradient(from - 90, 0, from + 110, 0);
    fog.addColorStop(0, 'rgba(' + color + ',0)'); fog.addColorStop(1, 'rgba(' + color + ',.97)');
    ctx.fillStyle = fog; ctx.fillRect(from - 90, env.night ? top - 110 : 0, vw, vh);
    if (!env.night) {
      ctx.fillStyle = 'rgba(' + color + ',.35)';
      for (var n = 0; n < 9; n++) { ctx.beginPath(); ctx.ellipse(from + 20 + Math.sin(g.time * 1.3 + n * 2) * 34, top - 90 + n * (depth + 150) / 8, 90, 34, 0, 0, 7); ctx.fill(); }
      return;
    }
    // Headlights and eyes give some of it away.
    g.things.forEach(function (o) {
      var x = o.x - g.x + g.screenX;
      if (x < from - 40) return;
      if (o.kind === 'oncoming') { disc('rgba(251,246,234,.25)', x - 52, o.y - 26, 17); disc('#FBF6EA', x - 52, o.y - 26, 6); }
      if (o.kind === 'elk' && !o.run) [-4, 6].forEach(function (d) { disc('#EDBE68', x + (kindHead() + d) * o.face, o.y - 64, 2.6); });
    });
  }
  function kindHead() { return env.animal === 'cow' ? 42 : 36; }

  // Below a shelf road: the cut bank, then treetops a long way down.
  function drop(cam) {
    var y = top + depth;
    valley(cam, y);
    bank(cam, y, 0, vw + 120);
    ctx.fillStyle = env.edge; ctx.fillRect(0, y - 4, vw, 12);
  }
  function valley(cam, from) {
    var y = top + depth, n;
    ctx.fillStyle = env.far; ctx.fillRect(0, from, vw, vh - from);
    for (n = Math.floor(cam * 0.5 / 44) - 1; n * 44 - cam * 0.5 < vw + 44; n++) pine(n * 44 - cam * 0.5 + hash(n) * 20, y + 118 + hash(n + 9) * 30, 1.1 + hash(n + 3) * 0.7, env.mid);
    ctx.fillStyle = env.mid; ctx.fillRect(0, y + 138, vw, vh);
  }
  function bank(cam, y, from, to) {
    var pts = [from, y];
    for (var n = Math.floor((cam + from) / 60) - 1; n * 60 - cam < to; n++) pts.push(n * 60 - cam, y + 26 + hash(n * 3.7) * 34);
    pts.push(to, y);
    shape(env.near, pts);
  }

  // Where the cliff side of the road has fallen away: a bite out of it with the valley showing through.
  function bite(o, x, cam) {
    var y = laneY(o.left - 1) + 32, y1 = top + depth, end = x + o.len, line = [x - 14, y1 + 12, x + 4, (y + y1) / 2 + 8], n, count = Math.round(o.len / 45);
    if (x > vw + 60 || end < -60) return;
    for (n = 0; n <= count; n++) line.push(x + 26 + n * (o.len - 52) / count, y + hash(o.seed + n) * 9);
    line.push(end - 4, (y + y1) / 2 + 8, end + 14, y1 + 12);
    ctx.save();
    ctx.beginPath();
    for (n = 0; n < line.length; n += 2) ctx.lineTo(line[n], line[n + 1]);
    ctx.lineTo(end + 14, vh + 20); ctx.lineTo(x - 14, vh + 20); ctx.closePath(); ctx.clip();
    valley(cam, y);
    var dim = ctx.createLinearGradient(0, y, 0, vh);
    dim.addColorStop(0, 'rgba(17,27,34,.6)'); dim.addColorStop(1, 'rgba(17,27,34,.2)');
    ctx.fillStyle = dim; ctx.fillRect(x - 20, y, o.len + 40, vh);
    bank(cam, y, x - 20, end + 80);
    ctx.restore();
    ctx.strokeStyle = env.edge; ctx.lineWidth = 9; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath(); for (n = 0; n < line.length; n += 2) ctx.lineTo(line[n], line[n + 1]); ctx.stroke();
    // Stakes mark the first of it.
    outlined(function () { for (n = 0; n < 3; n++) {
      var sx = x - 40 + n * 26, sy = y1 - 14 - n * (y1 - y - 8) / 2;
      ctx.fillStyle = '#5A3A26'; ctx.fillRect(sx - 3, sy - 26, 6, 28); ctx.fillStyle = '#C9602B'; ctx.fillRect(sx - 4, sy - 28, 8, 10);
    } });
  }

  function across(o, x) {
    var y0 = top + 4, y1 = top + depth, h = vh + 20, n;
    if (o.kind === 'ford') {
      ctx.fillStyle = env.rut; ctx.fillRect(x - 142, y0, 284, h);
      ctx.fillStyle = '#6FA0B0'; ctx.fillRect(x - 130, y0, 260, h);
      ctx.fillStyle = '#CFE0DF';
      for (n = 0; n < 22; n++) ctx.fillRect(x - 118 + hash(n + o.seed) * 200, y0 + (n * 41 + g.time * 60) % (vh - y0), 30, 3);
    } else if (o.kind === 'ledge') {
      var c = env.slab || ['#8FA3AB', '#3C5361'];
      outlined(function () {
        shape(c[1], [x - 34, y0 + 14, x - 20, y0 - 8, x + 34, y0 - 8, x + 34, h, x - 34, h]);
        for (n = 0; y0 + n * 38 < (env.cliff ? y1 : h); n++) shape(c[0], [x - 18 + hash(o.seed + n) * 8, y0 - 8 + n * 38, x + 34, y0 - 8 + n * 38, x + 34, y0 + 26 + n * 38, x - 22 + hash(o.seed + n) * 8, y0 + 26 + n * 38]);
      });
    } else if (o.kind === 'deep') deep(o, x);
    else gap(o, x);
  }

  // A washout, stream or crevasse right across the road.
  function gap(o, x) {
    var left = [], right = [], n = 0;
    for (var y = top; y < vh + 40; y += 34, n++) {
      left.push(x - 27 - hash(o.seed + n) * 11, y);
      right.unshift(x + 27 + hash(o.seed + n + 50) * 11, y);
    }
    shape(env.snow ? '#B3C5CE' : o.kind === 'water' ? '#EBDDBB' : env.low, left.map(function (v, i) { return i % 2 ? v : v - 8; }).concat(right.map(function (v, i) { return i % 2 ? v : v + 8; })));
    shape(o.kind === 'water' ? '#4F8597' : env.gap, left.concat(right));
    if (o.kind === 'water') {
      ctx.strokeStyle = '#CFE0DF'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath();
      for (n = 0; n < 12; n++) {
        var wy = top + (n * 53 + g.time * 90) % (vh - top + 30), wx = x - 14 + hash(n + o.seed) * 22;
        ctx.moveTo(wx, wy); ctx.lineTo(wx + 3, wy + 16);
      }
      ctx.stroke();
    }
  }

  function chain(from, to, cam) {
    var ax = from.x - cam + 54, ay = from.y - from.z - 15, bx = to.x - cam - 56, by = to.y - to.z - 18;
    if (bx < ax) return;
    ctx.strokeStyle = '#111B22'; ctx.lineWidth = 2.2;
    for (var i = 0; i < 7; i++) {
      var k = (i + 0.5) / 7;
      ctx.beginPath();
      ctx.ellipse(ax + (bx - ax) * k, ay + (by - ay) * k + 32 * k * (1 - k), (bx - ax) / 11 + 1, i % 2 ? 1 : 3, Math.atan2(by - ay, bx - ax), 0, 7);
      ctx.stroke();
    }
  }

  function pole(x, y) { ctx.fillStyle = '#22333F'; ctx.fillRect(x - 4, y - 118, 8, 118); disc('#FBF6EA', x, y - 118, 7); }
  function bunting(x) {
    var y0 = top + 10 - 112, y1 = top + depth - 112, colors = ['#A9672F', '#FBF6EA', '#3C5361', '#E0A23A'];
    ctx.strokeStyle = '#22333F'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, y0); ctx.quadraticCurveTo(x + 34, (y0 + y1) / 2, x, y1); ctx.stroke();
    for (var i = 0; i < 9; i++) {
      var k = (i + 0.5) / 9, fx = x + 68 * k * (1 - k), fy = y0 + (y1 - y0) * k;
      shape(colors[i % 4], [fx, fy - 12, fx, fy + 12, fx + 26 + Math.sin(g.time * 7 + i) * 4, fy + 3]);
    }
  }
  function camp(x) {
    [[90, '#A9672F', '#7E3B27'], [235, '#3C5361', '#22333F']].forEach(function (t) {
      shape(t[1], [x + t[0], top + 8, x + t[0] + 50, top - 54, x + t[0] + 108, top + 8]);
      shape(t[2], [x + t[0] + 34, top + 8, x + t[0] + 50, top - 54, x + t[0] + 62, top + 8]);
    });
    var f = Math.sin(g.time * 13) * 4;
    shape('#C98529', [x + 203, top + 10, x + 214, top - 20 - f, x + 226, top + 10]);
    shape('#FBF6EA', [x + 209, top + 10, x + 215, top - 6 - f / 2, x + 220, top + 10]);
  }

  function slope(x) { return g.things.some(function (o) { return o.kind === 'climb' && x > o.x && x < o.x + o.len; }); }

  function draw() {
    var cam = g.x - g.screenX, n, r, l;
    ctx.fillStyle = env.sky; ctx.fillRect(0, 0, vw, vh);
    if (env.night) for (n = 0; n < 70; n++) disc(n % 5 ? '#8FA3AB' : '#FBF6EA', hash(n + 1) * vw, hash(n + 200) * top * 0.75, n % 5 ? 1.3 : 2.2);
    if (env.sun) {
      disc(env.sun, vw * 0.72, top * 0.36, env.night ? 34 : 52);
      if (env.night) disc(env.sky, vw * 0.72 + 15, top * 0.36 - 8, 29);
    }
    var tall = Math.min(top * 0.62, 260) * (env.rise || 1);
    ridge(env.far, cam + 300, 0.06, tall, 1.25);
    ridge(env.mid, cam, 0.14, tall * 0.72, 1);
    ridge(env.near, cam + 500, 0.26, tall * 0.42, 0.8);

    for (n = Math.floor((cam * 0.6 - 60) / 95); n * 95 - cam * 0.6 < vw + 60; n++) {
      r = hash(n * 12.9898);
      if (r < 0.35) continue;
      var sx = n * 95 + r * 60 - cam * 0.6;
      scenery(sx, r);
    }
    var mark = g.from + (g.finish - g.from) * 0.55 - cam, post = g.from + 2500 - cam;
    if (env.landmark && mark > -320 && mark < vw + 320) {
      if (env.landmark === 'lake') LANDMARKS.lake(mark, top + 6);
      else outlined(function () { LANDMARKS[env.landmark](mark, top + 6); });
    }
    if (post > -200 && post < vw + 200) outlined(function () { sign(post, top + 6); });

    ctx.fillStyle = env.edge; ctx.fillRect(0, top, vw, vh - top);
    ctx.fillStyle = env.road; ctx.fillRect(0, top + 16, vw, vh - top);
    if (!env.cliff) { ctx.fillStyle = env.low; ctx.fillRect(0, top + depth, vw, vh - top); }
    // Ruts and pebbles, so the speed shows.
    for (n = Math.floor((cam - 80) / 46); n * 46 - cam < vw + 80; n++) {
      if (env.paved) continue;
      var a = hash(n * 78.233), b = hash(n * 39.425);
      ctx.fillStyle = b > 0.5 ? env.low : env.rut;
      ctx.fillRect(n * 46 - cam, top + 28 + a * (depth - 40), 14 + b * 44, 3);
    }
    if (env.paved) {
      ctx.fillStyle = env.rut;
      for (l = 0; l < lanes() - 1; l++) for (n = Math.floor(cam / 130); n * 130 - cam < vw; n++) ctx.fillRect(n * 130 - cam, laneY(l + 0.5) - 8, 62, 4);
    }
    g.things.forEach(function (o) {
      if (o.kind === 'climb') climb(o, o.x - cam);
      else if (o.kind === 'track') track(o, cam);
      else if (WIDE[o.kind]) across(o, o.x - cam);
      else if (o.kind === 'mud') {
        ctx.fillStyle = '#5A4028'; ctx.beginPath(); ctx.ellipse(o.x - cam, o.y - 2, 78 * o.size, 22, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#7A5A3C'; ctx.beginPath(); ctx.ellipse(o.x - cam - 14, o.y - 7, 40 * o.size, 7, 0, 0, 7); ctx.fill();
      }
    });
    if (env.cliff) drop(cam);
    g.things.forEach(function (o) { if (o.kind === 'dropoff') bite(o, o.x - cam, cam); });

    var gate = g.finish - cam, gateOn = gate > -420 && gate < vw + 60;
    if (gateOn) {
      for (n = 0; n < 24; n++) { ctx.fillStyle = (n + (n >> 1)) % 2 ? '#22333F' : '#FBF6EA'; ctx.fillRect(gate - 12 + n % 2 * 12, top + 16 + (n >> 1) * (depth - 16) / 12, 12, (depth - 16) / 12); }
      outlined(function () { camp(gate); });
    }

    g.puffs.forEach(function (p) {
      ctx.globalAlpha = 0.55 * (1 - p.age);
      disc(p.color, p.x - cam, p.y - p.up * p.age, p.r * (1 + 1.6 * p.age));
    });
    ctx.globalAlpha = 1;

    // Nearest last, so things lower on the road overlap things behind them.
    var items = g.things.map(function (o) { return { y: o.y, draw: function () { if (o.kind === 'slide') falling(o, o.x - cam); else outlined(function () { thing(o, o.x - cam); }); } }; });
    if (gateOn) [top + 10, top + depth].forEach(function (y) { items.push({ y: y, draw: function () { outlined(function () { pole(gate, y); }); } }); });
    g.wrecks.forEach(function (w) { items.push({ y: w.y, draw: function () { outlined(function () { truck(w.model, w.x - cam, w.y, 0, -0.09); }); } }); });
    g.convoy.forEach(function (t, i) {
      items.push({ y: t.y, draw: function () {
        if (g.blink && g.time % 0.2 < 0.09) return;
        if (t.tow) chain(t, g.convoy[i - 1], cam);
        if (!i && g.boosting) {
          var flick = rand(16, 34);
          shape('#C98529', [t.x - cam - 54, t.y - t.z - 22, t.x - cam - 62 - flick, t.y - t.z - 15, t.x - cam - 54, t.y - t.z - 9]);
          shape('#FBF6EA', [t.x - cam - 54, t.y - t.z - 19, t.x - cam - 56 - flick / 2, t.y - t.z - 15, t.x - cam - 54, t.y - t.z - 12]);
        }
        outlined(function () { truck(t.model, t.x - cam, t.y, t.x, (i ? (t.z ? -0.05 : 0) : clamp(g.vy / 2600 - g.vz / 2600, -0.17, 0.17)) - (slope(t.x) ? 0.13 : 0), t.z); });
      } });
    });
    g.falls.forEach(function (f) { items.push({ y: vh * 2, draw: function () { outlined(function () { truck(f.model, f.x - cam, f.y, f.x, f.turn, null); }); } }); });
    items.sort(function (p, q) { return p.y - q.y; }).forEach(function (o) { o.draw(); });
    if (gateOn) outlined(function () { bunting(gate); });

    if (g.honk) {
      ctx.strokeStyle = '#FBF6EA'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      for (n = 0; n < 3; n++) { ctx.beginPath(); ctx.arc(g.screenX + 60, g.y - g.z - 32, 20 + n * 18 + (0.45 - g.honk) * 60, -0.5, 0.5); ctx.stroke(); }
    }

    if (env.night) {
      var lx = g.screenX + 55, ly = g.y - g.z - 24;
      var beam = ctx.createLinearGradient(lx, 0, lx + 470, 0);
      beam.addColorStop(0, 'rgba(251,246,234,.34)'); beam.addColorStop(1, 'rgba(251,246,234,0)');
      ctx.fillStyle = beam;
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + 470, ly - 95); ctx.lineTo(lx + 470, ly + 115); ctx.fill();
      var dark = ctx.createRadialGradient(lx + 190, ly, 150, lx + 190, ly, 640);
      dark.addColorStop(0, 'rgba(11,18,23,0)'); dark.addColorStop(1, 'rgba(11,18,23,.62)');
      ctx.fillStyle = dark; ctx.fillRect(0, top, vw, vh - top);
    }
    if (env.snow) {
      for (n = 0; n < 60; n++) {
        var fx = (hash(n + 7) * vw * 2 - g.time * 40 - cam * (0.3 + hash(n) * 0.3)) % vw;
        disc('#FFFFFF', fx < 0 ? fx + vw : fx, (hash(n + 90) * vh + g.time * (50 + hash(n) * 50)) % vh, 2 + hash(n + 40) * 2.5);
      }
    }

    if (env.view) murk();

    ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    function label(text, x, y, alpha) {
      ctx.globalAlpha = alpha; ctx.font = '700 26px Rokkitt, Rockwell, serif'; ctx.lineWidth = 6;
      ctx.strokeStyle = '#FBF6EA'; ctx.fillStyle = '#22333F';
      ctx.strokeText(text, x, y); ctx.fillText(text, x, y); ctx.globalAlpha = 1;
    }
    g.things.forEach(function (o) {
      if (o.kind === 'climb' && g.climb === o && !g.boosting && g.fuel > 0.02 && g.x < o.x + 500) label('Boost!', g.screenX, g.y - 96, 1);
      if (o.x < g.x || o.x > g.x + Math.min(900, env.view ? cruising(g.level) * env.view : 900)) return;
      if (o.kind === 'slide' && !o.second && o.fall) label('Rockslide!', o.x - cam, top - 16, 1);
      if (o.kind === 'dropoff' && !g.blink) label('Drop-off!', o.x - cam + 100, laneY(o.left) + 14, 1);
      if (o.kind === 'deep') label('Shallow', o.x - cam - 120, laneY(o.lane) - 40, 1);
      if (o.kind === 'elk' && o.lead && !o.run) label('Honk!', o.x - cam, o.y - 116, 1);
      if ((o.kind === 'gap' || o.kind === 'water' || o.kind === 'ledge') && g.time < 60) label('Jump!', o.x - cam, top - 16, 1);
    });
    g.pops.forEach(function (p) { label(p.text, p.x - cam, p.y - 40 * p.age, 1 - p.age * p.age); });

    if (g.wipe && g.wipe < 1) {
      ctx.globalAlpha = clamp(1 - Math.abs(g.wipe - 0.5) * 2, 0, 1) ;
      ctx.fillStyle = '#22333F'; ctx.fillRect(0, 0, vw, vh); ctx.globalAlpha = 1;
    }
  }

  function tick(now) {
    if (state === 'closed') return;
    var dt = last ? Math.min(0.04, (now - last) / 1000) : 0;
    last = now;
    if (state === 'playing') update(dt);
    if (state !== 'paused') fade(dt);
    draw();
    frame = requestAnimationFrame(tick);
  }

  // ---------- Input ----------

  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (state === 'closed') {
      if (e.code !== 'Space') return;
      e.preventDefault();
      if (!e.repeat) open();
      return;
    }
    if (e.code === 'Escape') { pause(); return; } // Only the Exit button leaves the game.
    if (e.code === 'Space') {
      // Let Space press whichever other button has focus.
      if (e.target.tagName === 'BUTTON' && e.target !== again && state !== 'playing') return;
      e.preventDefault();
      if (e.repeat) return;
      if (state === 'playing') jump(); else go();
      return;
    }
    if (e.code === 'KeyP' && !e.repeat) { if (state === 'playing') pause(); else if (state === 'paused') resume(); return; }
    if (e.code === 'KeyM' && !e.repeat) { toggleSound(); return; }
    if (e.code === 'KeyH' && !e.repeat) { honk(); return; }
    if (KEYS[e.code] && state === 'playing') { e.preventDefault(); held[KEYS[e.code]] = true; }
  });
  window.addEventListener('keyup', function (e) {
    if (KEYS[e.code]) held[KEYS[e.code]] = false;
    // Space already acted on the way down, so don't let it click a focused button too.
    if (e.code === 'Space' && (e.target === playButton || e.target === again || (state === 'playing' && e.target.tagName === 'BUTTON'))) e.preventDefault();
  });

  // Touch: drag anywhere and the lead truck moves by the same amount, so your thumb never has to cover it.
  // Lifting settles it into the nearest lane. A quick tap, or a tap from a second finger, honks on the
  // left half of the screen and jumps on the right half.
  function tap(x) { if (x < root.clientWidth / 2) { honk(); buzz(20); } else jump(); }
  canvas.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse' || state !== 'playing') return;
    if (finger) { tap(e.clientX); return; }
    finger = { id: e.pointerId, x: e.clientX, y: e.clientY, lastY: e.clientY, from: g.y, at: performance.now(), moved: false };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!finger || e.pointerId !== finger.id || state !== 'playing') return;
    finger.lastY = e.clientY;
    if (!finger.moved) {
      if (Math.abs(e.clientY - finger.y) < 8) return;
      finger.moved = true; finger.y = e.clientY; finger.from = g.y;
    }
    var y = finger.from + (e.clientY - finger.y) / S * 1.25;
    touchY = clamp(y, laneY(0), laneY(lanes() - 1));
    finger.from += touchY - y; // Past the edge of the road, turning back responds at once.
  });
  ['pointerup', 'pointercancel'].forEach(function (n) {
    canvas.addEventListener(n, function (e) {
      if (!finger || e.pointerId !== finger.id) return;
      if (finger.moved) { if (touchY !== null) touchY = laneY(clamp(Math.round((touchY - laneY(0)) / 76), 0, lanes() - 1)); }
      else if (n === 'pointerup' && performance.now() - finger.at < 250) tap(finger.x);
      finger = null;
    });
  });

  // Controllers. On the panel and the start page, the stick moves between buttons and A presses one.
  function padPress(i) {
    SOUND.wake();
    if (state === 'closed') {
      if (i === 9) open(); else if (i === 1) document.querySelector('.start a').click();
      return i !== 0;
    }
    if (state === 'playing') {
      if (i === 0) jump(); else if (i === 1) honk(); else if (i === 9) pause();
      return true;
    }
    // Buttons mashed in the final moment don't skip the result.
    if (state === 'over' && performance.now() - endedAt < 700) return true;
    if (i === 9) go(); else if (i === 1 && state === 'paused') resume();
    return i !== 0;
  }
  PAD.start({
    choices: function () {
      if (state === 'playing') return null;
      return [].filter.call((state === 'closed' ? page : panel).querySelectorAll('button, a'), function (b) { return !b.disabled && b.offsetWidth; });
    },
    first: function () { return state === 'closed' ? playButton : again; },
    press: padPress,
    change: function () { if (state !== 'closed') resize(); }, // The touch buttons come and go.
    lost: pause
  });

  // The touch buttons.
  function pad(id, down, up) {
    var b = $(id);
    b.addEventListener('pointerdown', function (e) { e.preventDefault(); b.classList.add('down'); down(); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) {
      b.addEventListener(n, function () { if (b.classList.contains('down')) { b.classList.remove('down'); if (up) up(); } });
    });
  }
  pad('touch-jump', jump);
  pad('touch-honk', function () { honk(); buzz(20); });
  // Boost works both ways: hold it, or tap it on and off so the thumb is free to jump.
  var boostAt = 0;
  pad('touch-boost', function () {
    if (state !== 'playing') return;
    held.boost = !held.boost && g.fuel > 0;
    boostAt = held.boost ? performance.now() : 0;
    if (held.boost) buzz(20);
  }, function () { if (boostAt && performance.now() - boostAt > 350) held.boost = false; });
  $('touch-pause').addEventListener('click', pause);
  root.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  LEVELS.forEach(function (l, i) {
    var b = document.createElement('button');
    b.type = 'button'; b.textContent = i + 1; b.title = l.name;
    b.style.background = l.near; b.style.borderColor = l.road; b.style.color = '#FBF6EA';
    ['pointerenter', 'focus'].forEach(function (n) { b.addEventListener(n, function () { $('game-pick').textContent = (i + 1) + '. ' + l.name + (l.place ? ', ' + l.place : ''); }); });
    b.setAttribute('aria-label', 'Start at level ' + (i + 1) + ', ' + l.name);
    b.addEventListener('click', function () {
      if (state !== 'over' && state !== 'paused') return;
      if (!touch.matches || PAD.using()) { play(i + 1); return; }
      // Fingers can't hover to see the name, so the first tap chooses and the main button starts.
      picked = picked === i + 1 ? 0 : i + 1;
      [].forEach.call($('game-tiles').children, function (t, n) { t.setAttribute('aria-pressed', n + 1 === picked); });
      again.textContent = picked ? 'Start level ' + picked : resumeText;
      $('game-pick').textContent = picked ? l.name + (l.place ? ', ' + l.place : '') : 'Pick a level to start from';
    });
    $('game-tiles').appendChild(b);
  });

  function soundLabel() {
    $('game-mute').setAttribute('aria-pressed', SOUND.muted());
    $('game-sound').textContent = SOUND.muted() ? 'Sound: off' : 'Sound: on';
  }
  function toggleSound() {
    SOUND.mute(!SOUND.muted());
    soundLabel();
    if (state === 'playing') pop(g.x, g.y - 80, SOUND.muted() ? 'Sound off' : 'Sound on');
  }
  soundLabel();
  $('game-sound').addEventListener('click', toggleSound);
  $('game-mute').addEventListener('click', toggleSound);

  playButton.addEventListener('click', open);
  shareWith('share-text', function () { return SHARE.shareText(run, touch.matches); });
  shareWith('share-picture', function () {
    var taken = photo || (photo = SHARE.picture(canvas, (top + depth / 2) / vh, run));
    return taken.then(function (blob) { return SHARE.sharePicture(blob, run, touch.matches); });
  });

  again.addEventListener('click', go);
  $('game-exit').addEventListener('click', close);
  $('game-leave').addEventListener('click', close);
  window.addEventListener('blur', pause);
  window.addEventListener('pagehide', function () { if (state !== 'closed') ended('left'); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) pause(); });
  // Leaving full screen, with Esc or a phone's back gesture, pauses a run and leaves any other screen as it is.
  document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement) pause(); });
  window.addEventListener('resize', function () {
    if (state === 'closed') return;
    var tall = vh > vw;
    resize();
    if (touch.matches && tall !== vh > vw) pause(); // Turning the phone takes a moment.
  });
})();
