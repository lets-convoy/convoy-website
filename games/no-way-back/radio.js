// Laura Radio: everyone hears the host's Spotify at the same time. Spotify doesn't let a game play its music, so the
// game only passes on the link to the host's Jam. Spotify does the playing, in its own app, and the game's music stops.
//   HOT_RADIO.read(text)   the Spotify link in what was pasted, or ''
//   HOT_RADIO.hear(url)    for guests: what the host is sharing now, '' for nothing
//   HOT_RADIO.open(host)   the window. HOT_RADIO.reset() on leaving the game
// url: the Jam that's on, or ''. tuned: the game's music is off on this device. changed: called when either changes.
window.HOT_RADIO = (function () {
  'use strict';
  var KEY = 'hot-seat-radio', box = null, hosting = false, radio = { url: '', tuned: false, changed: null };
  // Kept while the page is open, because going to Spotify and back often reloads it
  try { var was = JSON.parse(sessionStorage.getItem(KEY)); if (was) { radio.url = read(was.url); radio.tuned = !!radio.url && was.tuned === true; } } catch (e) {}

  // Only Spotify's own links, so a changed game can't send friends anywhere else
  function read(text) {
    var found = /https:\/\/[^\s"'<>]+/.exec(String(text || '').slice(0, 500)); if (!found) return '';
    try { var u = new URL(found[0]); if (u.username || u.password || u.port || u.href.length > 200) return ''; return u.hostname === 'spotify.link' && u.pathname.length > 1 || u.hostname === 'open.spotify.com' && u.pathname.indexOf('/socialsession/') === 0 ? u.href : ''; } catch (e) { return ''; }
  }
  function set(url, tuned) {
    if (url === radio.url && tuned === radio.tuned) return; radio.url = url; radio.tuned = tuned;
    try { if (url) sessionStorage.setItem(KEY, JSON.stringify({ url: url, tuned: tuned })); else sessionStorage.removeItem(KEY); } catch (e) {}
    draw(); if (radio.changed) radio.changed();
  }
  // A new Jam has to be joined again
  function hear(url) { url = url && read(url); if (url !== radio.url) set(url, false); }

  function part(name) { return box.querySelector('.radio-' + name); }
  function build() {
    box = document.createElement('dialog'); box.className = 'radio'; box.setAttribute('aria-labelledby', 'radio-title');
    box.innerHTML = '<h2 id="radio-title">Laura Radio</h2><p class="radio-say" role="status"></p>' +
      '<form class="radio-form"><label for="radio-link">Your Jam link</label><input id="radio-link" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://spotify.link/…"><button type="submit">Go on air</button></form>' +
      '<a class="radio-tune" target="_blank" rel="noopener noreferrer">Tune in on Spotify</a>' +
      '<p class="radio-small">Listening from somewhere else takes Spotify Premium. People in a Jam can see each other’s Spotify names.</p>' +
      '<div class="radio-end"><button type="button" class="radio-close">Done</button><button type="button" class="radio-quiet radio-off"></button></div>';
    part('form').addEventListener('submit', function (e) {
      e.preventDefault(); var input = box.querySelector('input'), url = read(input.value);
      if (!url) { part('say').textContent = 'That isn’t a Jam link. In Spotify, open your Jam, then tap Share link.'; return; }
      input.value = ''; input.blur(); set(url, true); part('close').focus({ preventScroll: true });
    });
    part('tune').addEventListener('click', function () { set(radio.url, true); });
    // The host takes it off the air. A friend only goes back to the game's music.
    part('off').addEventListener('click', function () { if (hosting) set('', false); else set(radio.url, false); part('close').focus({ preventScroll: true }); });
    part('close').addEventListener('click', close);
    // The game behind mustn't hear any of this
    ['keydown', 'keyup', 'pointerdown', 'pointermove', 'pointerup', 'mousedown', 'touchstart', 'touchmove', 'touchend', 'wheel', 'click'].forEach(function (name) { box.addEventListener(name, function (e) { e.stopPropagation(); }, { passive: true }); });
    (document.getElementById('game') || document.body).appendChild(box);
  }
  function draw() {
    if (!box) return; var on = !!radio.url;
    part('say').textContent = hosting ? (on ? 'You’re on air. Friends have a button to join your Jam, and the game’s music is off.' : 'Play your Spotify for everyone. In Spotify, start a Jam, tap Share link, and paste it here.')
      : !on ? 'The host isn’t on air yet.' : radio.tuned ? 'You’re tuned in, and the game’s music is off. To leave the Jam, use Spotify.' : 'The host is on air. Join their Jam, choose to listen on your own phone, then come back.';
    part('form').hidden = !hosting; part('tune').hidden = hosting || !on; part('tune').classList.toggle('again', radio.tuned);
    if (on) part('tune').href = radio.url; else part('tune').removeAttribute('href');
    part('small').hidden = false; part('off').hidden = hosting ? !on : !radio.tuned; part('off').textContent = hosting ? 'Stop the radio' : 'Game music instead';
  }
  function open(host) { if (box && box.open) return; hosting = !!host; if (!box) build(); draw(); box.showModal(); part('close').focus({ preventScroll: true }); }
  function close() { if (box && box.open) box.close(); }
  function reset() { close(); set('', false); }
  // For controllers: what can be pressed while the window is open, or nothing
  function choices() { return box && box.open ? [].filter.call(box.querySelectorAll('input, button, a[href]'), function (b) { return b.getClientRects().length; }) : null; }

  return Object.assign(radio, { read: read, hear: hear, open: open, close: close, reset: reset, choices: choices });
})();
