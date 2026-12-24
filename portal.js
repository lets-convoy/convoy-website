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
  function fill() {
    list.textContent = '';
    games.forEach(function (game, i) {
      var link = add(add(list, 'li'), 'a'), words, score = game.best ? best(game.best) : 0;
      link.href = 'games/' + game.folder + '/index.html';
      var picture = add(link, 'img');
      picture.src = 'games/' + game.folder + '/' + (game.picture || 'picture.png'); picture.alt = ''; picture.width = 640; picture.height = 480;
      words = add(link, 'span');
      add(words, 'strong', game.name);
      add(words, 'span', game.about);
      if (score) add(words, 'em', 'Your best: ' + score.toLocaleString());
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
  fill();
  // Coming back with the Back button can show the old page, so read the scores again.
  window.addEventListener('pageshow', function (e) { if (e.persisted) { fill(); window.CONVOY_PAD.label(); } });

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
