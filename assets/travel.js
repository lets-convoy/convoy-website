// Smooth moves between pages. Load it and travel.css in the <head>. Each page needs only those two lines.
// Opening a game grows its picture from the front page into the game, and leaving shrinks it back. Anywhere else, the trucks drive across.
// Browsers that can't do this, and people who ask for less motion, simply get the next page.
(function () {
  'use strict';
  // While you're in a group, pages open inside party.html, so a call can carry on from one to the next. That frame counts
  // as the page itself, not as somebody else's. Every page loads this file first, so everything after it can ask.
  try { window.CONVOY_SHELLED = window.parent !== window && window.parent === window.top && !!window.parent.CONVOY_SHELL; } catch (e) {}
  // Full screen is the shell's job, or its call button would be left behind.
  if (window.CONVOY_SHELLED) Element.prototype.requestFullscreen = function () { var el = window.parent.document.documentElement; return el.requestFullscreen ? el.requestFullscreen() : Promise.reject(new Error('No full screen')); };
  if (!('onpagereveal' in window) || window.top !== window && !window.CONVOY_SHELLED) return; // Trail Crew opens other games in a frame.
  var KEY = 'convoy-travel', html = document.documentElement, home = new URL('../', document.currentScript.src).pathname, clicked = '';

  // '' is the front page, and others are like 'privacy.html' and 'games/convoy/'.
  function name(address) { var path = new URL(address, location.href).pathname.replace(/index\.html$/, ''); return path.indexOf(home) === 0 ? path.slice(home.length) : path; }
  function game(page) { var m = /^games\/([^/]+)\//.exec(page); return m ? m[1] : ''; }
  function depth(page) { return page ? page.split('/').length : 0; }
  // A game's picture on the front page, if enough of it is on screen to be worth following.
  function picture(folder) {
    var img = folder && document.querySelector('#games a[href^="games/' + folder + '/"] img'), r = img && img.getBoundingClientRect();
    return r && r.width && r.bottom > r.height / 3 && r.top < innerHeight - r.height / 3 ? img : null;
  }
  function middle(img) { var r = img.getBoundingClientRect(); return [Math.round(r.left + r.width / 2) + 'px', Math.round(r.top + r.height / 2) + 'px']; }
  function tidy() {
    delete html.dataset.travel; html.style.viewTransitionName = '';
    [].forEach.call(document.querySelectorAll('#games img'), function (img) { img.style.viewTransitionName = ''; });
    var t = document.getElementById('travel-trucks'); if (t) t.remove();
  }

  // Not every browser says where it's going, so remember the link.
  document.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[href]'); if (a) clicked = a.href; }, true);

  window.addEventListener('pageswap', function (e) {
    if (!e.viewTransition) return;
    // party.html takes no part in these, so moving into it is a plain change of page.
    ['ready', 'finished', 'updateCallbackDone'].forEach(function (k) { if (e.viewTransition[k]) e.viewTransition[k].catch(function () {}); });
    tidy();
    var here = name(location.href), to = e.activation && e.activation.entry ? e.activation.entry.url : clicked, note = { from: here, root: 'root' };
    var img = here === '' && to ? picture(game(name(to))) : null;
    if (img) { img.style.viewTransitionName = 'place'; note.at = middle(img); }
    else if (game(here)) html.style.viewTransitionName = note.root = 'place';
    clicked = '';
    try { sessionStorage.setItem(KEY, JSON.stringify(note)); } catch (err) {}
  });

  window.addEventListener('pagereveal', function (e) {
    tidy();
    var move = e.viewTransition, here = name(location.href), note = null;
    if (!move) return;
    try { note = JSON.parse(sessionStorage.getItem(KEY)); sessionStorage.removeItem(KEY); } catch (err) {}
    if (!note || note.from === here) { move.skipTransition(); return; } // A game fetching its newest version, for example.
    html.classList.add('travelled');
    var img = here === '' ? picture(game(note.from)) : null, at = note.at;
    if (at && game(here)) { html.dataset.travel = 'in'; html.style.viewTransitionName = 'place'; }
    else if (img) { html.dataset.travel = 'out'; img.style.viewTransitionName = 'place'; at = middle(img); }
    else { at = null; html.style.viewTransitionName = note.root; trucks(depth(here) < depth(note.from) ? 'left' : 'right'); }
    if (at) { html.style.setProperty('--travel-x', at[0]); html.style.setProperty('--travel-y', at[1]); }
    move.ready.catch(function () {});
    move.finished.then(tidy, tidy);
  });

  // The logo's three trucks, as in scene.js, with a wall of dust behind them.
  function trucks(way) {
    var size = Math.max(0.36, Math.min(0.8, innerWidth / 1500)), dust = Math.round(150 * size + 40), wide = Math.round(740 * size + dust), tall = innerHeight, puffs = '';
    // Far puffs first, then near ones, each row a little out of line so it looks like a cloud.
    [['#C98529', 0.5], ['#E0A23A', 0.36]].forEach(function (row, n) {
      var r = dust * row[1], i = 0;
      for (var y = tall + r * 0.3; y > -r; y -= r * 0.85, i++) puffs += '<circle fill="' + row[0] + '" cx="' + (dust * (n ? 0.46 : 0.6) + (i * 7 % 5 - 2) * dust * 0.035).toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (r * (0.86 + i * 3 % 4 * 0.07)).toFixed(1) + '"/>';
    });
    function truck(x, rear, front, art) {
      var wheels = [rear, front].map(function (w) { return '<g transform="translate(' + w + ' -25)"><g class="wheel"><circle r="25" fill="#22333F"/><circle r="21.5" fill="#111B22"/><path stroke="#8FA3AB" stroke-width="3.5" d="M0-18V18M-15.600-9 15.600 9M-15.600 9 15.600-9"/><circle r="10.500" fill="#FBF6EA"/></g></g>'; }).join('');
      return '<g transform="translate(' + x + ' 0)"><g class="body">' + art + '</g>' + wheels + '</g>';
    }
    var el = document.createElement('div'); el.id = 'travel-trucks'; el.setAttribute('aria-hidden', 'true'); el.style.width = wide + 'px';
    el.innerHTML = '<svg viewBox="0 0 ' + wide + ' ' + tall + '">' + puffs + '<g transform="translate(' + dust * 0.75 + ' ' + (tall - 6) + ') scale(' + size + ')">' +
      truck(10, 42, 160, '<path fill="#22333F" d="M0-62H84L87-88Q88-92 92-92H124Q128-92 130-89L148-63 188-58Q196-56 197-48V-30H201V-22H-4V-31H0Z"/><path fill="#FBF6EA" d="M93-86H105V-64H91ZM109-86H123L138-64H109Z"/><path stroke="#8FA3AB" stroke-width="2.500" fill="none" d="M85-61V-27M0-44H84"/><path fill="#E0A23A" d="M4-100Q4-104 8-104H76Q80-104 80-100V-86H4Z"/><path stroke="#3C5361" stroke-width="5" d="M2-84H82M12-84V-60M72-84V-60"/><path fill="#3C5361" d="M24-79H62V-69H24Z"/>') +
      truck(250, 42, 180, '<path fill="#3C5361" d="M0-62 5-92H86V-95H146L156-66 204-62Q209-61 209-55V-42H216V-30H-5V-40H0Z"/><path fill="#FBF6EA" d="M14-86H44V-69H11ZM49-86H79V-69H49ZM93-88H114V-67H93ZM119-88H141L148-67H119Z"/><path stroke="#22333F" stroke-width="2.500" fill="none" d="M86-92V-34M2-63H84M116.500-66V-34M150-64V-34"/>') +
      truck(510, 34, 130, '<rect x="-13" y="-74" width="14" height="40" rx="5" fill="#111B22"/><path fill="#A9672F" d="M2-62 5-94Q5-97 9-97H94L103-66 148-62Q153-61 153-55V-42H162V-30H-4V-40H2Z"/><path fill="#FBF6EA" d="M13-90H58V-68H11ZM66-90H89L96-68H66Z"/><path stroke="#22333F" stroke-width="2.500" fill="none" d="M62-94V-34M99-64V-34M4-63H60"/>') + '</g></svg>';
    html.dataset.travel = way;
    html.style.setProperty('--travel-w', wide + 'px'); html.style.setProperty('--travel-seam', Math.round(dust * 0.5) + 'px');
    html.appendChild(el); // The body may not be here yet.
  }
})();
