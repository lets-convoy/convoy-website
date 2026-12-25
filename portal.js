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
      line.textContent = 'Your best: ' + score.toLocaleString();
    });
  }
  function fill() {
    games.forEach(function (game, i) {
      var item = add(list, 'li'), link = add(item, 'a'), words;
      item.style.setProperty('--i', i);
      link.href = 'games/' + game.folder + '/index.html';
      var picture = add(link, 'img');
      picture.src = 'games/' + game.folder + '/' + (game.picture || 'picture.png'); picture.alt = ''; picture.width = 640; picture.height = 480;
      words = add(link, 'span');
      add(words, 'strong', game.name);
      add(words, 'span', game.about);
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

  // The card you chose stays pressed while its game loads.
  list.addEventListener('click', function (e) {
    var a = e.target.closest('a');
    if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) { a.classList.add('going'); setTimeout(function () { a.classList.remove('going'); }, 5000); }
  });

  window.addEventListener('keydown', function (e) {
    if (e.code !== 'Space' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    // A card you have tabbed to wins over the first one.
    var card = e.target.closest && e.target.closest('#games a') || list.querySelector('a');
    if (card) card.click();
  });

  // The link to the high scores shows once our server has answered this browser. scores.js also sends any scores still waiting.
  var server = window.CONVOY_SERVER, link = document.getElementById('scores-link');
  function reachable() { link.hidden = !server.known(); }
  if (server) { reachable(); if (link.hidden && server.on) server.ask('GET', '/scores').then(reachable, function () {}); }

  // Controllers: the stick moves between cards, and A opens one.
  window.CONVOY_PAD.start({
    choices: function () { return [].filter.call(document.querySelectorAll('#games a, #scores-link'), function (a) { return a.offsetWidth; }); },
    first: function () { return list.querySelector('a'); }
  });
})();
