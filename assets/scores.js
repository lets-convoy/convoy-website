// Shared high scores, for any game. Needs server.js, and scores.css for the looks.
//   CONVOY_SCORES.start({ board: 'convoy', read: function () { return score; } })   a run begins. `read` says how it's going
//       time: true     it's a time, not points
//       saved: true    the run can be put down and picked up another day
//       again: true    this is one of those, being picked up
//       with: 'Wagon'  what it's played with, such as a vehicle, shown beside the score. attempt: 2  and which try it was. Only for boards that take them
//   CONVOY_SCORES.look('convoy')   opens a table to read, without having just played
//   CONVOY_SCORES.finish(value, { more: true })   it ended. Adds a High scores button beside Share. `more` if the player can still carry on
//   For games with a table for every level, so nobody types initials each time:
//       CONVOY_SCORES.ask(then)      asks for initials once, and calls `then` with true (or false for no thanks). Closing the window any other way calls nothing. `ask.wanted()` is true if this browser was never asked
//       CONVOY_SCORES.initials()     what they picked, or ''
//       auto: true, in start         the score goes in by itself under those initials, and the button says where it came
//   For a total that runs across several games, such as every mountain in a pack, alongside each one's own table:
//       var total = CONVOY_SCORES.hold(o)   like start, but kept to one side. It goes on being told how it's going
//       CONVOY_SCORES.take(total)           makes it the current run, ready to finish. CONVOY_SCORES.release(total) gives it up
//   CONVOY_SCORES.drop()    it was abandoned, or nobody is playing now
//   CONVOY_SCORES.pad(i) and CONVOY_SCORES.choices()   for controllers. Both answer nothing while the window is closed. pad.js already asks
// Points are whole numbers. Times are in hundredths of a second. The boards and what's possible on each are in boards.json, in the convoy-scores repository.
// The server listens to a run while it's played, so it knows the score is real. A score it didn't hear, such as one from a game
// played offline, waits here until the server can be reached, and goes in a table of its own.
window.CONVOY_SCORES = (function () {
  'use strict';
  var SERVER = window.CONVOY_SERVER, EVERY = 8000, KEY = 'high-scores-', MOST = 40;
  var run = null, made = null, box = null, button = null, sending = null, tables = {};

  var kept = {}; // What couldn't be saved, because the browser blocks it: remembered until the page closes
  function read(name) { if (name in kept) return kept[name]; try { return JSON.parse(localStorage.getItem(KEY + name)); } catch (e) { return null; } }
  function save(name, v) { try { if (v === null) localStorage.removeItem(KEY + name); else localStorage.setItem(KEY + name, JSON.stringify(v)); delete kept[name]; } catch (e) { kept[name] = v; } }
  function random() { return [].map.call(crypto.getRandomValues(new Uint8Array(16)), function (n) { return (n + 256).toString(16).slice(1); }).join(''); }
  // Who we are to the server: a random number nobody else knows, and nothing about the person.
  var secret = '';
  function player() { if (!secret) { secret = read('player') || random(); save('player', secret); } return secret; }

  // ---------- While playing ----------

  function start(o) { clear(); run = hold(o); }
  function clear() { drop(); made = null; if (button) button.hidden = true; }
  // Watches a run without making it the current one
  function hold(o) {
    if (!SERVER.on) return null;
    var r = { board: o.board, read: o.read, time: o.time, saved: o.saved, auto: o.auto, with: o.with, attempt: o.attempt, since: Date.now(), id: '', busy: false }, old = o.saved && o.again && read('run-' + o.board);
    if (old) { r.id = old.id; r.since = old.since; r.line = Promise.resolve(); beat(r); }
    // A saved game that began without the server stays that way.
    else if (o.again) { save('run-' + o.board, null); r.line = Promise.resolve(); }
    else r.line = SERVER.ask('POST', '/runs', { board: o.board, player: player(), with: o.with, attempt: o.attempt }).then(function (a) { r.id = a.run; }, function (e) { r.none = e.status === 400; }).then(function () { if (r.saved && r.timer) save('run-' + r.board, r.id ? { id: r.id, since: r.since } : null); });
    r.timer = setInterval(function () { beat(r); }, EVERY);
    return r;
  }
  function release(r) { if (r) { clearInterval(r.timer); r.timer = 0; } }
  function take(r) { clear(); run = r; }
  // One message at a time, so they arrive in order. If one gets lost, the next one makes up for it.
  function beat(r, value, done) {
    if (r.busy && value === undefined) return;
    r.busy = true;
    r.line = r.line.then(function () {
      if (!r.id || value === undefined && !r.timer) return;
      return SERVER.ask('POST', '/runs/' + r.id, { value: value === undefined ? Math.max(0, Math.floor(r.read() || 0)) : value, done: !!done }, { insist: true, ms: 5000 })
        .catch(function (e) { if (e.status === 404) r.id = ''; });
    }).then(function () { r.busy = false; });
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { if (run) beat(run); flush(); } });
  function drop() { release(run); run = null; }

  function finish(value, o) {
    var r = run; value = Math.floor(value);
    if (!r || !(value > 0)) return;
    beat(r, value, !(o && o.more));
    made = { run: r, post: { id: random(), board: r.board, player: player(), name: '', value: value, with: r.with, attempt: r.attempt, seconds: Math.max(0, Math.ceil((Date.now() - r.since) / 1000)), at: Date.now() } };
    // The clock in a saved game knows better than ours how long it was played.
    if (r.saved) made.post.seconds = Math.max(made.post.seconds, Math.ceil(value / 100));
    if (!(o && o.more)) { drop(); if (r.saved) save('run-' + r.board, null); }
    var mine = made;
    if (button) button.textContent = 'High scores';
    offer();
    r.line.then(function () { if (made === mine) { offer(); if (r.none && button) button.hidden = true; } });
    if (r.auto && initials()) auto(mine);
  }
  function nth(n) { return n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'); }
  // Adds it without being asked again. The button tells them, because there's nothing to press.
  function auto(m) {
    m.busy = true; m.post.name = initials();
    add(m.post.name, m).then(function (a) {
      m.busy = false; if (a.error === 'name') save('auto', null); // The server won't have those initials, so ask again.
      if (!a.error && !m.run.none) m.sent = a.answer || { waiting: true, best: m.post.value };
      if (made !== m) return;
      if (a.answer && button) button.textContent = a.answer.record && a.answer.watched ? 'High scores: ' + nth(a.answer.place) : 'High scores';
      if (box && box.open && !asking) open();
    });
  }
  // The button only shows once the server has answered this browser, today or before.
  function offer() {
    var row = document.querySelector('#share, #game-share');
    if (!row || !SERVER.known() || made.run.none) return; // none: the server has no table for this game yet.
    if (!button) {
      button = document.createElement('button'); button.type = 'button'; button.id = 'scores-open'; button.className = 'quiet'; button.textContent = 'High scores';
      button.addEventListener('click', open);
    }
    row.appendChild(button); button.hidden = false;
  }

  // ---------- Sending ----------

  function queue() { var q = read('queue'); return Array.isArray(q) ? q : []; }
  function unqueue(id) { save('queue', queue().filter(function (p) { return p.id !== id; })); }
  // Sends whatever is waiting. Answers what happened to each: { answer }, { error } or { waiting: true }.
  // The server counts a score once however often it's sent, so trying again is always safe.
  function flush() {
    if (sending) return sending;
    var done = {}, list = SERVER.on ? queue() : [];
    if (!list.length) return Promise.resolve(done);
    sending = list.reduce(function (before, post) {
      return before.then(function (go) {
        if (!go) { done[post.id] = { waiting: true }; return false; }
        return SERVER.ask('POST', '/scores', post, { insist: true }).then(function (a) { unqueue(post.id); done[post.id] = { answer: a }; return true; }, function (e) {
          if (e.status === 400 || e.status === 422) { unqueue(post.id); done[post.id] = { error: e.what }; return true; } // It will never be taken.
          done[post.id] = { waiting: true }; return false;
        });
      });
    }, Promise.resolve(true)).then(function () { sending = null; return done; });
    return sending;
  }
  function add(name, m) {
    var post = m.post;
    save('name', name);
    return Promise.race([m.run.line, new Promise(function (go) { setTimeout(go, 4000); })]).then(function () {
      post.name = name; if (m.run.id) post.run = m.run.id;
      if (m.run.none) throw new Error('No table');
      return sending; // Anything already on its way goes first.
    }).then(function () {
      save('queue', queue().filter(function (p) { return p.id !== post.id; }).concat(post).slice(-MOST));
      return flush();
    }).then(function (done) { return done[post.id] || { waiting: true }; }, function () { return { error: 'none' }; });
  }
  window.addEventListener('online', flush);
  setInterval(flush, 60000);
  setTimeout(flush, 2500);

  // ---------- The tables ----------

  function el(tag, words, name) { var e = document.createElement(tag); if (words) e.textContent = words; if (name) e.className = name; return e; }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function show(kind, v) {
    if (kind !== 'time') return v.toLocaleString();
    var s = Math.floor(v / 100), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
    return h ? h + ':' + two(m) + ':' + two(s % 60) : m + ':' + two(s % 60) + '.' + two(v % 100);
  }
  // One list, with this player's row marked.
  function list(table, which, words, mine) {
    var part = el('div', '', 'scores-list'), rows = table[which], ol = el('ol');
    part.appendChild(el('h3', words));
    if (!rows.length) { part.appendChild(el('p', 'Nobody yet.')); return part; }
    rows.forEach(function (r, i) {
      var li = el('li'); li.append(el('i', i + 1 + '.'), el('b', r.name), el('span', show(table.kind, r.value)));
      if (r.with || r.attempt) li.append(el('small', [r.with, r.attempt && 'try ' + r.attempt].filter(Boolean).join(', ')));
      if (mine && mine.value === r.value && mine.name === r.name) { li.className = 'mine'; mine = null; }
      ol.appendChild(li);
    });
    part.appendChild(ol); return part;
  }
  function lists(table, answer, name) {
    var both = el('div', '', 'scores-lists'), mine = answer && { value: answer.best, name: name };
    both.append(list(table, 'watched', 'Live', mine && answer.watched && mine), list(table, 'offline', 'Played offline', mine && !answer.watched && mine));
    return both;
  }

  // ---------- The window ----------

  var WAITING = 'Saved. We’ll add it when you’re back online.';
  var SLOTS = [0, 1, 2], LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  function build() {
    box = el('dialog', '', 'scores'); box.setAttribute('aria-labelledby', 'scores-title');
    box.innerHTML = '<h2 id="scores-title" class="scores-title">High scores</h2><p class="scores-which"></p>' +
      '<form><p class="scores-value"></p><label for="scores-name">Your initials</label><div class="scores-name"><input id="scores-name" maxlength="3" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="done">' +
      SLOTS.map(function (i) { return '<span><button type="button" data-slot="' + i + '" data-by="1" aria-label="Next letter, place ' + (i + 1) + '">▲</button><b aria-hidden="true"></b><button type="button" data-slot="' + i + '" data-by="-1" aria-label="Previous letter, place ' + (i + 1) + '">▼</button></span>'; }).join('') +
      '</div><button class="scores-add" type="submit">Add my score</button><button class="scores-no" type="button">No thanks</button></form>' +
      '<p class="scores-said" role="status"></p><div class="scores-tables"></div><div class="scores-end"><button type="button" class="scores-close">Close</button><button type="button" class="scores-forget">Remove my scores</button></div>';
    var input = box.querySelector('input');
    input.addEventListener('input', function () { type(input.value); });
    box.querySelector('.scores-name').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var text = (input.value + '   ').slice(0, 3).split(''), i = +b.dataset.slot, n = LETTERS.indexOf(text[i]);
      // Going up from an empty place starts at A.
      text[i] = LETTERS[n < 0 ? 0 : (n + +b.dataset.by + LETTERS.length) % LETTERS.length];
      for (var j = 0; j < i; j++) if (text[j] === ' ') text[j] = 'A';
      type(text.join(''));
    });
    box.querySelector('form').addEventListener('submit', function (e) { e.preventDefault(); if (asking) answered(true); else post(); });
    box.querySelector('.scores-no').addEventListener('click', function () { answered(false); });
    box.querySelector('.scores-close').addEventListener('click', close);
    box.querySelector('.scores-forget').addEventListener('click', forget);
    box.addEventListener('close', function () { asking = null; if (button && button.offsetWidth) button.focus({ preventScroll: true }); });
    box.addEventListener('click', function (e) { if (e.target === box) { var q = box.getBoundingClientRect(); if (e.clientX < q.left || e.clientX > q.right || e.clientY < q.top || e.clientY > q.bottom) close(); } });
    // Typing works wherever you are in the window, such as after pressing an arrow.
    box.addEventListener('keydown', function (e) {
      if (box.querySelector('form').hidden || e.target === input || e.ctrlKey || e.metaKey || e.altKey || !/^[a-z0-9]$/i.test(e.key)) return;
      e.preventDefault(); input.focus({ preventScroll: true }); type(input.value.length < 3 ? input.value + e.key : e.key);
    });
    // The game behind mustn't hear any of this.
    ['keydown', 'pointerdown', 'pointermove', 'pointerup', 'mousedown', 'touchstart', 'touchmove', 'touchend', 'wheel', 'click'].forEach(function (name) { box.addEventListener(name, function (e) { e.stopPropagation(); }, { passive: true }); });
    (document.getElementById('game') || document.body).appendChild(box);
  }
  function part(name) { return box.querySelector('.scores-' + name); }
  function type(text) {
    text = text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3); box.querySelector('input').value = text;
    [].forEach.call(box.querySelectorAll('.scores-name b'), function (b, i) { b.textContent = text[i] || '_'; });
    part('add').disabled = text.length < 3;
  }
  // Asking for initials once, for every score from now on
  var asking = null;
  function initials() { return read('auto') && read('name') || ''; }
  function ask(then) {
    if (!SERVER.on) return then(false);
    if (!box) build(); asking = then; dress(true);
    part('which').textContent = 'Your best scores go in the public tables by themselves, under these letters. Everyone can see them.';
    part('tables').textContent = part('said').textContent = ''; box.querySelector('form').hidden = false; type(read('name') || '');
    if (!box.open) box.showModal(); box.scrollTop = 0;
    // Computers can type straight away. A phone's keyboard would cover everything, so there it waits.
    (window.matchMedia('(hover: none) and (pointer: coarse)').matches ? box.querySelector('.scores-name button') : box.querySelector('input')).focus({ preventScroll: true });
  }
  ask.wanted = function () { return SERVER.on && read('auto') === null; };
  function answered(yes) {
    var then = asking, name = box.querySelector('input').value; if (yes && name.length < 3) return;
    save('auto', yes); if (yes) save('name', name); close(); then(yes);
  }
  function dress(on) {
    part('title').textContent = on ? 'Your initials' : 'High scores'; part('value').hidden = box.querySelector('label').hidden = box.querySelector('.scores-end').hidden = on;
    part('no').hidden = !on; part('add').textContent = on ? 'Use these' : 'Add my score';
  }
  var shown = ''; // the board in the window
  function clean(board) {
    if (!box) build(); asking = null; dress(false); shown = board;
    part('which').textContent = ''; part('said').textContent = ''; part('tables').textContent = ''; part('forget').sure = false; part('forget').textContent = 'Remove my scores';
  }
  function look(board) {
    if (!SERVER.on) return; clean(board); box.querySelector('form').hidden = part('value').hidden = true;
    if (!box.open) box.showModal(); box.scrollTop = 0; part('close').focus({ preventScroll: true }); fill(board);
  }
  function open() {
    var m = made, board = m && m.post.board; if (!m) return; clean(board);
    box.querySelector('form').hidden = !!m.sent;
    part('value').textContent = show(m.run.time ? 'time' : 'points', m.post.value);
    type(m.post.name || read('name') || '');
    if (!box.open) box.showModal(); box.scrollTop = 0; if (m.sent) part('said').textContent = m.sent.waiting ? WAITING : said(m.sent);
    // A phone's keyboard would cover everything, so it waits to be asked for.
    var finger = window.matchMedia('(hover: none) and (pointer: coarse)').matches, input = box.querySelector('input');
    (m.sent ? part('close') : finger ? part('add').disabled ? box.querySelector('.scores-name button') : part('add') : input).focus({ preventScroll: true });
    if (!m.sent && !finger) input.select();
    fill(board);
  }
  function close() { if (box && box.open) box.close(); }
  function fill(board) {
    function put(t) { tables[board] = t; if (shown !== board) return; var m = made && made.post.board === board ? made : null; part('which').textContent = t.game + (t.name ? ': ' + t.name : ''); part('tables').textContent = ''; part('tables').appendChild(lists(t, m && m.sent, m && m.post.name)); }
    if (tables[board]) put(tables[board]);
    return SERVER.ask('GET', '/scores?board=' + board, null, { insist: true }).then(put, function () { if (!tables[board] && shown === board) part('tables').textContent = 'The tables can’t be reached right now.'; });
  }
  function post() {
    var m = made, name = box.querySelector('input').value, b = part('add');
    if (name.length < 3 || m.busy) return;
    m.busy = true; b.textContent = 'Adding…';
    add(name, m).then(function (a) {
      m.busy = false; b.textContent = 'Add my score';
      if (made !== m) return;
      if (a.error) { part('said').textContent = a.error === 'name' ? 'Please pick different initials.' : a.error === 'closed' ? 'This day’s table has closed.' : a.error === 'tries' ? 'That try already has a time on the table.' : 'The server couldn’t accept that score.'; return; }
      m.sent = a.answer || { waiting: true, best: m.post.value };
      box.querySelector('form').hidden = true; part('close').focus({ preventScroll: true });
      part('said').textContent = a.waiting ? WAITING : said(m.sent);
      if (a.answer) fill(m.post.board);
    });
  }
  function said(a) {
    var where = a.watched ? 'the live table' : 'the offline table';
    return (a.record ? 'You’re number ' + a.place + ' in ' + where + '.' : 'Your best is still ahead of this one, at number ' + a.place + ' in ' + where + '.') + (a.watched ? '' : ' The server couldn’t follow this game all the way through, so it’s listed apart.');
  }
  function forget() {
    var b = part('forget');
    if (!b.sure) { b.sure = true; b.textContent = 'Remove them from every table?'; return; }
    save('queue', null);
    SERVER.ask('DELETE', '/scores', { player: player() }, { insist: true }).then(function () { save('name', null); if (read('auto')) save('auto', false); part('said').textContent = 'Your scores are gone.'; if (made) made.sent = null; if (shown) fill(shown); }, function () { part('said').textContent = 'That didn’t work. Try again when you’re online.'; });
    b.sure = false; b.textContent = 'Remove my scores';
  }

  function choices() { return box && box.open ? [].filter.call(box.querySelectorAll('button'), function (b) { return b.offsetWidth && !b.disabled; }) : null; }
  function pad(i) {
    var all = choices(); if (!all) return false;
    if (i === 1) close(); else if (i === 0) { var on = all.indexOf(document.activeElement) < 0 ? all[0] : document.activeElement; on.click(); }
    return true;
  }
  return { look: look, ask: ask, initials: initials, start: start, hold: hold, take: take, release: release, finish: finish, drop: drop, choices: choices, pad: pad, lists: lists, flush: flush };
})();
