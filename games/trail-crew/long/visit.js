// Campsites are opened and levelled up by playing a short level of another game on the site. That game runs as it is, in a frame,
// and this watches it until the goal is met.
// A game can offer a hook instead of being watched: see docs/trail-crew-hooks.md.
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  // Each watch() is made fresh for a visit, and answers how much of the goal is done.
  function once(set, key) { set[key] = 1; return Object.keys(set).length; }
  var LIST = {
    elk: { camp: 'Elk Meadow', game: 'Trail Boss', folder: 'trail-boss', keys: ['trail-boss-'], keep: true, levels: [{ goal: 'Solve 4 puzzles', did: 'Solved 4 puzzles', of: 4 }, { goal: 'Solve 4 more puzzles', did: 'Solved 4 more puzzles', of: 4 }, { goal: 'Solve 5 more puzzles', did: 'Solved 5 more puzzles', of: 5 }], view: '#view',
      watch: function () { var solved = {}; return function (w) { var g = w.TRAIL_GAME.get(); if (g.won || g.state === 'over') once(solved, g.at); return Object.keys(solved).length; }; } },
    cabin: { camp: 'Miner’s Cabin', game: 'Convoy', folder: 'convoy', keys: ['convoy-'], levels: [{ goal: 'Get through 3 levels', did: 'Drove 3 levels', of: 3 }, { goal: 'Get through 4 levels', did: 'Drove 4 levels', of: 4 }, { goal: 'Get through 5 levels', did: 'Drove 5 levels', of: 5 }], view: '#game-canvas',
      watch: function () { var from = 0; return function (w, d) { var m = /(\d+)/.exec(d.getElementById('game-level').textContent); if (!m) return 0; from = from && Math.min(from, +m[1]) || +m[1]; return +m[1] - from; }; } },
    arch: { camp: 'Red Arch', game: 'Switchback', folder: 'switchback', keys: ['switchback-'], levels: [{ goal: 'Get every truck down 2 roads', did: 'Drove 2 roads without losing a truck', of: 2 }, { goal: 'Get every truck down 3 roads', did: 'Drove 3 roads without losing a truck', of: 3 }, { goal: 'Get every truck down 4 roads', did: 'Drove 4 roads without losing a truck', of: 4 }], view: '#view',
      watch: function () { var roads = {}; return function (w, d) { var s = w.SWITCHBACK_GAME.sim(); if (s && s.over === 'clean') once(roads, s.road.id); return Object.keys(roads).length; }; } },
    balance: { camp: 'Balanced Rock', game: 'Winch Out', folder: 'winch-out', keys: ['winch-out-'], levels: [{ goal: 'Get all three trucks over a trail', did: 'Winched three trucks over', of: 1 }, { goal: 'Get all three over 2 times', did: 'Winched over 2 times', of: 2 }, { goal: 'Get all three over 3 times', did: 'Winched over 3 times', of: 3 }], view: '#view',
      watch: function () { var n = 0, was = ''; return function (w) { var now = w.WINCH_GAME.state(); if (now === 'over' && was !== 'over') n++; was = now; return n; }; } },
    lake: { camp: 'Frozen Lake', game: 'Last Light', folder: 'last-light', keys: ['last-light-'], levels: [{ goal: 'Bring 4 trucks home in one night', did: 'Brought 4 trucks home in the dark', of: 4 }, { goal: 'Bring 6 trucks home in one night', did: 'Brought 6 trucks home in the dark', of: 6 }, { goal: 'Bring 7 trucks home in one night', did: 'Brought 7 trucks home in the dark', of: 7 }], view: '#view',
      watch: function () { return function (w) { var s = w.LIGHT_GAME.sim(); return w.LIGHT_GAME.state() === 'menu' || !s ? 0 : s.home; }; } },
    spring: { camp: 'Hot Spring', game: 'Supply Line', folder: 'supply-line', keys: ['supply-line-'], keep: true, levels: [{ goal: 'Finish the first 2 stages of the bridge', did: 'Built 2 stages of the bridge', of: 2 }, { goal: 'Reach 3 stages of the bridge', did: 'Built 3 stages of the bridge', of: 3 }, { goal: 'Reach 4 stages of the bridge', did: 'Built 4 stages of the bridge', of: 4 }], view: '#view',
      watch: function () { return function (w) { var s = w.SUPPLY_GAME.sim(); return w.SUPPLY_GAME.state() === 'menu' || !s ? 0 : s.won ? 99 : s.stage; }; } },
    falls: { camp: 'Hidden Falls', game: 'Mind the Gap', folder: 'mind-the-gap', keys: ['bad-road-', 'mind-the-gap'], forget: 'mind-the-gap-hosting',
      // This one plays together, so a crew joins whoever starts it. `start` opens a game, and `code` is what others join it with.
      crew: { start: function (w, d) { d.getElementById('host').click(); }, code: function (w) { var n = w.BAD_ROAD.peek().net; return n && n.host && n.code; } },
      levels: [{ goal: 'Get your truck across 3 times', did: 'Got across 3 times', of: 3 }, { goal: 'Get your truck across 5 times', did: 'Got across 5 times', of: 5 }, { goal: 'Get your truck across 7 times', did: 'Got across 7 times', of: 7 }], view: '#view',
      watch: function () { var rounds = [], game = null, n = 0; return function (w) { var p = w.BAD_ROAD.peek(), g = p.game; if (g !== game) { game = g; rounds = []; } if (g && p.state === 'scores' && !rounds[g.round]) { rounds[g.round] = 1; if (g.trucks.some(function (t) { return t.done && g.kinds[t.who] === 'person'; })) n++; } return n; }; } },
    summit: { camp: 'The Summit', game: 'Hold the Pass', folder: 'hold-the-pass', keys: ['hold-the-pass-'], levels: [{ goal: 'Hold off 6 convoys', did: 'Held off 6 convoys', of: 6 }, { goal: 'Hold off 9 convoys', did: 'Held off 9 convoys', of: 9 }, { goal: 'Hold off 12 convoys', did: 'Held off 12 convoys', of: 12 }], view: '#view',
      watch: function () { return function (w) { var s = w.PASS_GAME.sim(); return s && s.over !== 'lost' ? Math.max(0, s.wave - (s.running ? 1 : 0)) : 0; }; } }
  };

  // ---------- Leaving the other game's saves as they were ----------

  // A visit starts that game fresh, so someone who has played it before can't walk straight through.
  var HELD = 'trail-crew-visit';
  function mine(prefixes) { return Object.keys(localStorage).filter(function (k) { return !/mute|sound/.test(k) && prefixes.some(function (p) { return k.indexOf(p) === 0; }); }); }
  var SAVE = 'trail-crew-visit-save-';
  // With keep, a game carries on from your last visit: new puzzles, the same bridge.
  function hold(v) {
    restore();
    try {
      var kept = {}; mine(v.keys).forEach(function (k) { kept[k] = localStorage.getItem(k); });
      localStorage.setItem(HELD, JSON.stringify({ keys: v.keys, kept: kept, save: v.keep ? v.folder : '' }));
      Object.keys(kept).forEach(function (k) { localStorage.removeItem(k); });
      if (v.keep) { var mineBefore = JSON.parse(localStorage.getItem(SAVE + v.folder)) || {}; Object.keys(mineBefore).forEach(function (k) { localStorage.setItem(k, mineBefore[k]); }); }
    } catch (e) {}
  }
  function restore() {
    try {
      var h = JSON.parse(localStorage.getItem(HELD)); if (!h) return;
      var visit = {};
      mine(h.keys).forEach(function (k) { visit[k] = localStorage.getItem(k); localStorage.removeItem(k); });
      if (h.save) localStorage.setItem(SAVE + h.save, JSON.stringify(visit));
      Object.keys(h.kept).forEach(function (k) { localStorage.setItem(k, h.kept[k]); });
      localStorage.removeItem(HELD);
    } catch (e) {}
  }

  // ---------- The visit ----------

  var now = null;
  function el(tag, props, kids) { var e = document.createElement(tag); Object.assign(e, props); (kids || []).forEach(function (k) { e.appendChild(k); }); return e; }
  function close() {
    if (!now) return;
    clearInterval(now.timer); now.box.remove();
    // Or the game would open its old lobby next time.
    if (now.forget) try { sessionStorage.removeItem(now.forget); } catch (e) {}
    now = null; restore();
  }
  // For someone who joined a crew's game: the count comes from whoever started it, and so does the end.
  function count(n) { if (now && now.follow) { now.count = n; $('visit-count').textContent = n + ' of ' + now.of; } }
  function finish() { if (now && now.follow) now.win(); }
  // done(shot) is called once the goal is met, with the other game's canvas to make a picture from. left() if they give up.
  // With a crew, `crew.ready(code)` and `crew.count(n)` report a game others can join, and `crew.join` is such a code.
  function open(id, level, muted, done, left, crew) {
    close();
    var v = LIST[id], goal = v.levels[level - 1];
    hold(v);
    var view = v.view;
    crew = v.crew && crew || {};
    var at = '../../' + v.folder + '/index.html?crew=' + level + (crew.join ? '#join-' + crew.join : '');
    var frame = el('iframe', { title: v.game, src: at });
    var words = el('p', {}, [el('strong', { textContent: v.game + ' level ' + level + ': ' + goal.goal.toLowerCase() }), el('span', { id: 'visit-count', textContent: '0 of ' + goal.of })]);
    var back = el('button', { type: 'button', textContent: 'Back to camp' });
    var box = el('div', { id: 'visit' }, [el('header', {}, [words, back]), frame]);
    now = { box: box, watch: v.watch(), hushed: !muted, forget: v.forget, follow: !!crew.join, of: goal.of };
    now.win = function () {
      if (now.won) return;
      now.won = true; clearInterval(now.timer);
      $('visit-count').textContent = 'Done!'; back.hidden = true;
      // Leave the winning moment on screen before moving on.
      now.timer = setTimeout(function () { var d, shot, copy = document.createElement('canvas'); try { d = frame.contentWindow.document; shot = d.querySelector(view); copy.width = shot.width; copy.height = shot.height; copy.getContext('2d').drawImage(shot, 0, 0); } catch (e) {} close(); done(copy); }, 1800);
    };
    back.addEventListener('click', function () { if (!back.sure && now.count) { back.sure = true; back.textContent = 'Give up this try?'; return; } close(); left(); });
    frame.addEventListener('load', function () { try { frame.contentWindow.focus(); } catch (e) {} });
    $('game').appendChild(box);
    now.timer = setInterval(function () {
      var w, d, n;
      try { w = frame.contentWindow; d = w.document; if (!d || d.readyState !== 'complete') return; }
      catch (e) { $('visit-count').textContent = 'Can’t watch the level here. Play on letsconvoy.dev.'; return; }
      // Their links lead away from the level, so bring it back.
      if (w.location.href !== 'about:blank' && w.location.pathname.indexOf('/' + v.folder + '/') < 0) { frame.src = at; return; }
      try {
        if (!now.hushed) { var m = d.querySelector('#mute, #game-mute'); if (m) { now.hushed = true; if (m.getAttribute('aria-pressed') !== 'true') m.click(); } }
        // A game with its own hook speaks for itself. The others are watched from outside.
        var hook = w.TRAIL_CREW_HOOK;
        if (hook && !now.begun) { now.begun = true; if (hook.begin) hook.begin(level); }
        if (hook && hook.view) view = hook.view;
        if (crew.ready) {
          if (!now.hosted) { now.hosted = true; (hook && hook.host || v.crew.start)(w, d); }
          var code = !now.told && (hook && hook.code || v.crew.code)(w);
          if (code) { now.told = true; crew.ready(code); }
        }
        if (now.follow) return;
        n = Math.max(0, Math.min(goal.of, Math.floor(hook ? hook.progress(level) : now.watch(w, d)) || 0));
      } catch (e) { return; } // Still starting up.
      if (n !== now.count && crew.count) crew.count(n);
      now.count = n; $('visit-count').textContent = n + ' of ' + goal.of;
      if (n >= goal.of) now.win();
    }, 250);
  }

  // Your truck, in the game you played: kept with the campground.
  function picture(id, level, shot, truck, paint) {
    var v = LIST[id], goal = v.levels[level - 1], c = el('canvas', { width: 900, height: 600 }), x = c.getContext('2d');
    x.fillStyle = '#F3E6CB'; x.fillRect(0, 0, 900, 600);
    if (shot.width && shot.height) { var k = Math.max(900 / shot.width, 460 / shot.height); x.drawImage(shot, (900 - shot.width * k) / 2, (460 - shot.height * k) / 2, shot.width * k, shot.height * k); }
    x.fillStyle = '#22333F'; x.fillRect(0, 460, 900, 140);
    var t = el('canvas', { width: 280, height: 220 }); paint(t, truck); x.drawImage(t, 0, 340);
    function write(string, size, weight, color, y) { do { x.font = weight + ' ' + size + 'px Rokkitt, Rockwell, serif'; size -= 2; } while (x.measureText(string).width > 590 && size > 16); x.fillStyle = color; x.fillText(string, 290, y); }
    write(v.camp + (level > 1 ? ' is level ' + level : ' is open'), 50, 800, '#E0A23A', 525); write(goal.did + ' in ' + v.game, 30, 600, '#FBF6EA', 570);
    return c.toDataURL('image/jpeg', 0.82);
  }

  // The picture, large, with a way to keep it.
  function show(id, level, url, after) {
    var v = LIST[id], goal = v.levels[level - 1];
    var img = el('img', { src: url, alt: 'Your truck after ' + goal.did.toLowerCase() + ' in ' + v.game });
    // Phones get the share sheet. Computers get the picture on the clipboard.
    var phone = matchMedia('(hover: none) and (pointer: coarse)').matches && !!navigator.share;
    var send = el('button', { type: 'button', className: 'quiet', textContent: phone ? 'Share picture' : 'Copy picture' }), ok = el('button', { type: 'button', textContent: 'Back to camp' });
    var box = el('div', { id: 'visit', className: 'shown' }, [el('figure', {}, [img, el('div', {}, [send, ok])])]);
    var bytes = atob(url.split(',')[1]), data = new Uint8Array(bytes.length); for (var i = 0; i < bytes.length; i++) data[i] = bytes.charCodeAt(i);
    var file; try { file = new File([data], 'trail-crew-' + id + '.jpg', { type: 'image/jpeg' }); } catch (e) {}
    // The clipboard only takes PNG, and wants it straight from the click, so it's made ahead.
    var png = null;
    img.addEventListener('load', function () { var c = el('canvas', { width: img.naturalWidth, height: img.naturalHeight }); c.getContext('2d').drawImage(img, 0, 0); c.toBlob(function (b) { png = b; }, 'image/png'); });
    function save() { el('a', { href: url, download: 'trail-crew-' + id + '.jpg' }).click(); send.textContent = 'Saved!'; }
    send.addEventListener('click', function () {
      if (phone && file && (!navigator.canShare || navigator.canShare({ files: [file] }))) { navigator.share({ files: [file] }).catch(function () {}); return; }
      if (!png || !navigator.clipboard || !navigator.clipboard.write || !window.ClipboardItem) { save(); return; }
      navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]).then(function () { send.textContent = 'Copied!'; }, save);
    });
    ok.addEventListener('click', function () { close(); after(); });
    close(); $('game').appendChild(box); now = { box: box }; ok.focus({ preventScroll: true });
  }

  restore(); // In case the page was closed in the middle of a visit.
  window.addEventListener('pagehide', restore);
  window.CREW_VISIT = { list: LIST, open: open, close: close, count: count, finish: finish, picture: picture, show: show };
})();
