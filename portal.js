// Fills the front page with a card for each game in games.js.
(function () {
  'use strict';
  var list = document.getElementById('games'), games = window.CONVOY_GAMES;

  function add(parent, tag, words) {
    var el = document.createElement(tag);
    if (words) el.textContent = words;
    parent.appendChild(el);
    return el;
  }
  function best(keys) {
    try { return Math.max.apply(null, keys.map(function (key) { return +localStorage.getItem(key) || 0; })); } catch (e) { return 0; }
  }
  // Your best scores. Coming back with the Back button can show the old page, so this runs again then.
  function scores() {
    games.forEach(function (game, i) {
      var words = list.children[i].querySelector('a > span'), line = words.querySelector('em'), score = game.best ? best(game.best) : 0;
      if (!score) { if (line) line.remove(); return; }
      if (!line) { line = document.createElement('em'); words.insertBefore(line, words.querySelector('.hint')); }
      line.textContent = 'Best ' + score.toLocaleString();
    });
  }
  function fill() {
    games.forEach(function (game, i) {
      var item = add(list, 'li'), link = add(item, 'a'), words;
      item.style.setProperty('--i', i);
      link.href = 'games/' + game.folder + '/index.html';
      // The cards are pictures and names. What a game is slides up over its picture for a pointer or the keyboard (style.css)
      var picture = add(link, 'img');
      picture.src = 'games/' + game.folder + '/' + (game.picture || 'picture.png'); picture.alt = ''; picture.width = 640; picture.height = 480;
      words = add(link, 'span');
      add(words, 'strong', game.name);
      add(words, 'span', game.online ? '1–' + game.online + ' players' : '1 player').className = 'who';
      add(words, 'span', (/^.*?[.!?](?= |$)/.exec(game.about) || [game.about])[0]).className = 'about'; // One sentence fits over a picture
      if (!i) {
        var hint = add(words, 'span'); hint.className = 'hint';
        hint.append('Press ');
        add(hint, 'kbd', 'Space').className = 'keys';
        var button = add(add(hint, 'span'), 'kbd');
        button.parentNode.className = 'pad'; button.dataset.pad = 0;
        hint.append(' to play');
      }
    });
  }
  fill(); scores();
  window.addEventListener('pageshow', function (e) { if (e.persisted) { scores(); [].forEach.call(list.querySelectorAll('.going'), function (a) { a.classList.remove('going'); }); } });

  // From a game's "All games" link, start at that game's card instead of the top of the list.
  var from = document.referrer.indexOf(new URL('games/', location.href).href) === 0 && document.referrer.split('/games/')[1].split('/')[0];
  var entry = window.performance && performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
  if (from && entry && entry.type === 'navigate') {
    var left = [].filter.call(list.querySelectorAll('a'), function (a) { return a.getAttribute('href').split('/')[1] === from; })[0], box = left && left.getBoundingClientRect();
    if (box && box.bottom > innerHeight) left.scrollIntoView({ block: 'center' });
  }

  // ---------- A group ----------

  // Friends meet here with a code, and go from game to game together: the host opens one, and everyone's page follows (assets/together.js).
  var room = null, box = document.getElementById('group'), note = document.getElementById('group-note'), leaving = document.getElementById('group-leave');
  function here() { return room ? room.seats.length : 0; }
  function mark() { games.forEach(function (game, i) { list.children[i].classList.toggle('not', !!room && room.online() && (!game.online || room.hosting && here() > game.online)); }); }
  // The group panel stays shut until you ask for it, unless there's a group or a problem to show
  var together = document.getElementById('together-open'), section = document.getElementById('group'), asked = false, busy = false;
  // It grows and shrinks, so the games slide out of its way rather than jumping
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)'), shown = false, moving = null, tall = 0;
  function glide(from, to, done) {
    if (moving) moving.cancel();
    var gap = parseFloat(getComputedStyle(section.parentNode).rowGap) || 0, pad = getComputedStyle(section);
    function frame(h) { return h ? { height: h + 'px', opacity: 1, marginBottom: '0px', paddingTop: pad.paddingTop, paddingBottom: pad.paddingBottom } : { height: '0px', opacity: 0, marginBottom: -gap + 'px', paddingTop: '0px', paddingBottom: '0px' }; }
    var a = frame(from), b = frame(to); section.style.overflow = 'hidden';
    moving = section.animate([a, b], { duration: 320, easing: 'cubic-bezier(0.3, 0.7, 0.2, 1)', fill: 'forwards' });
    moving.onfinish = function () { moving.cancel(); moving = null; section.style.overflow = ''; if (done) done(); tall = section.offsetHeight; };
  }
  // Opening, and anything that changes its height once it's open: a code appearing, friends arriving
  if (window.ResizeObserver && section.animate) new ResizeObserver(function () {
    if (moving || !shown) return;
    var h = section.offsetHeight, was = tall; tall = h;
    if (h && Math.abs(h - was) > 2 && !calm.matches) glide(was, h);
  }).observe(section);
  function reveal(open) {
    if (open === shown) return;
    shown = open;
    if (open) { if (moving) { moving.cancel(); moving = null; section.style.overflow = ''; tall = 0; } section.hidden = false; return; }
    var h = section.offsetHeight; tall = 0;
    if (!h || calm.matches || !section.animate) { section.hidden = true; return; }
    glide(h, 0, function () { section.hidden = true; });
  }
  function panel() {
    var open = !!room && !room.blocked && (asked || busy || !!(window.CONVOY_RADIO && window.CONVOY_RADIO.tuned));
    reveal(open); together.hidden = !room || room.blocked || busy; together.setAttribute('aria-expanded', open);
  }
  together.addEventListener('click', function () { asked = !shown; panel(); if (asked) section.scrollIntoView({ block: 'nearest' }); });
  if (window.CONVOY_ROOM) {
    room = window.CONVOY_ROOM({
      game: '', name: 'Convoy', version: 1, most: 8, box: document.getElementById('group-box'), colors: ['#A9672F', '#3C5361', '#E0A23A', '#4C6B45', '#7A4A6B', '#2B7F7C', '#94273F', '#DE9596'], place: 'place',
      note: function (host) { return !host ? 'The host picks the game. Your page follows along by itself.' : here() > 1 ? 'Pick a game, and everyone comes along.' : 'Send friends the link or the code. Then pick a game, and everyone comes along.'; },
      show: function (v) {
        // Anything but the plain "Play together" is something to read, so it opens the panel
        document.getElementById('group-title').textContent = v.title; note.textContent = v.note; leaving.hidden = v.part === 'choose'; leaving.textContent = v.part === 'lobby' ? 'Leave group' : 'Back';
        busy = v.part !== 'choose' || v.title !== 'Play together'; mark(); panel();
      }
    });
    panel();
    leaving.addEventListener('click', function () { room.choose(); });
    // Laura Radio (assets/music.js) is put on once, here or in any game, and stays on as the group moves about
    var radio = window.CONVOY_RADIO, dial = document.getElementById('group-radio');
    if (radio) {
      dial.addEventListener('click', radio.open);
      setInterval(function () { dial.hidden = !room.online() && !radio.tuned; var words = radio.words() || 'Laura Radio'; if (dial.textContent !== words) dial.textContent = words; }, 250);
    }
    var was = performance.now(); setInterval(function () { var now = performance.now(); room.beat((now - was) / 1000); was = now; }, 250);
    if (!room.enter()) room.choose();
  }
  list.addEventListener('click', function (e) {
    var a = e.target.closest('a'); if (!a || !room || !room.online()) return;
    e.preventDefault(); e.stopImmediatePropagation();
    var game = games[[].indexOf.call(list.children, a.parentNode)], words = !room.hosting ? 'The host picks the game.' : room.on !== 'lobby' ? '' : !game.online ? game.name + ' is for one person. Pick another, or leave the group to play it.' : here() > game.online ? game.name + ' is for up to ' + game.online + ' people, and there are ' + here() + ' of you.' : '';
    if (words) { note.textContent = words; box.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return; }
    if (room.hosting && room.on === 'lobby' && room.go(game.folder)) { note.textContent = 'Opening ' + game.name + '.'; a.classList.add('going'); }
  });

  // The card you chose stays pressed while its game loads.
  list.addEventListener('click', function (e) {
    var a = e.target.closest('a');
    if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) { a.classList.add('going'); setTimeout(function () { a.classList.remove('going'); }, 5000); }
  });

  window.addEventListener('keydown', function (e) {
    if (e.code !== 'Space' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest && e.target.closest('input, button, #group a')) return;
    e.preventDefault();
    // A card you have tabbed to wins over the first one.
    var card = e.target.closest && e.target.closest('#games a') || list.querySelector('a');
    if (card && !(room && room.online() && card === list.querySelector('a') && card !== document.activeElement)) card.click();
  });

  // The link to the high scores shows once our server has answered this browser. scores.js also sends any scores still waiting.
  var server = window.CONVOY_SERVER, link = document.getElementById('scores-link');
  function reachable() { link.hidden = !server.known(); }
  if (server) { reachable(); if (link.hidden && server.on) server.ask('GET', '/scores').then(reachable, function () {}); }

  // Controllers: the stick moves between cards, and A opens one.
  window.CONVOY_PAD.start({
    choices: function () { return [].filter.call(document.querySelectorAll('#together-open, #group button, #games a, #scores-link'), function (a) { return a.offsetWidth; }); },
    first: function () { return list.querySelector('a'); }
  });
})();
