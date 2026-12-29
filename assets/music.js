// Background music for every game, and the window that sets how loud music and effects are. Needs music.css.
//   CONVOY_MUSIC.start({
//     game: 'convoy',                        // picks the tracks, from GAMES below
//     level: function () { return 1; },      // how much music right now: 1 while playing, about 0.5 between rounds, 0 when paused or on the start screen
//     muted: SOUND.muted, mute: toggleSound, // the game's own mute
//     pause: pause,                          // V pauses the game, then opens the window
//     pace: function () { return 1; },       // optional: how fast to play it, about 0.95 to 1.2. The notes stay the same
//     hurry: function () { return false; }   // optional: true while time is nearly up, for a game with a `hurry` track
//   })
//   CONVOY_MUSIC.effects(ctx)   what a game's sound.js connects to instead of ctx.destination, so the Effects slider works
//   CONVOY_MUSIC.key()          the key of the song that's playing, like 'C', or '' if it isn't known
//   CONVOY_MUSIC.open()         the volume window. A button with data-volume opens it by itself
//   CONVOY_RADIO                Laura Radio, further down: a button in the volume window of every game
//   CONVOY_MUSIC.choices(), pad(i) and move(way)   for controllers. All answer nothing while the window is closed. pad.js already asks
// Both volumes are shared by every game. If a track can't be loaded, the game just goes without.
// Laura Radio: everyone in a game hears the host's Spotify at the same time. Spotify doesn't let games play its music,
// so this only passes on the link to a Spotify Jam. Spotify does the playing, in its own app, and the game's music stops.
// The button is in the volume window, so every game has it. Online, the line between devices (together.js, or a game's
// net.js) calls role('host', 'guest' or ''), sends share() to friends, and gives what arrives to hear().
// It also takes a share link from a Soundspan server, a "station". That one the game does play: the host picks the songs,
// and friends who tune in play the same one at the same place. A share link needs no login, so nobody's password goes near a game.
window.CONVOY_RADIO = (function () {
  'use strict';
  // mine: the link pasted here. on: the Jam this device tuned in to. theirs: the host's. seen: the notice has been answered
  var KEY = 'convoy-radio', box = null, chip = null, mine = '', on = '', theirs = '', role = '', seen = '', radio = {};

  // Spotify's own links, or a Soundspan share link, and nothing else
  var HOME = /^(localhost|127\.0\.0\.1)$/, SHARE = /^\/share\/[0-9a-f]{64}$/;
  function read(text) {
    var found = /https?:\/\/[^\s"'<>]+/.exec(String(text || '').slice(0, 500)); if (!found) return '';
    try {
      var u = new URL(found[0]), safe = u.protocol === 'https:', local = HOME.test(u.hostname) && HOME.test(location.hostname); // Tests run their own server
      if (u.username || u.password || u.href.length > 200 || !safe && !local) return '';
      if (SHARE.test(u.pathname)) return u.origin + u.pathname;
      return safe && !u.port && (u.hostname === 'spotify.link' && u.pathname.length > 1 || u.hostname === 'open.spotify.com' && u.pathname.indexOf('/socialsession/') === 0) ? u.href : '';
    } catch (e) { return ''; }
  }
  function station(link) { try { return !!link && SHARE.test(new URL(link).pathname); } catch (e) { return false; } }
  // Kept while the tab is open: going to Spotify and back often reloads the page, and the Jam carries on into other games
  function load() { try { var v = JSON.parse(sessionStorage.getItem(KEY)) || {}; mine = read(v.mine); on = read(v.on); kept = { i: num(v.i, 9999) | 0, at: num(v.at, 36000), p: v.p !== false }; } catch (e) {} }
  function save() { try { sessionStorage.setItem(KEY, JSON.stringify({ mine: mine, on: on, i: st.link === mine ? st.i : kept.i, at: st.link === mine ? Math.round(st.at) : kept.at, p: st.link === mine ? st.p : kept.p })); } catch (e) {} }
  function changed() { save(); draw(); if (radio.changed) radio.changed(); }
  function num(n, most) { n = +n; return n > 0 ? Math.min(n, most) : 0; }
  // kept: where the host's station had got to. heard: where the host says theirs is now. st: the station on this device
  var kept = { i: 0, at: 0, p: true }, heard = { i: 0, at: 0, p: false, when: 0 }, st = empty(''), audio = null;
  // Trail Crew opens games inside its own page, and only the outer page may play, or it's heard twice
  var framed = window.top !== window && !window.CONVOY_SHELLED;
  load();
  window.addEventListener('storage', function (e) { if (e.key === KEY) { load(); draw(); if (radio.changed) radio.changed(); } });

  function url() { return role === 'guest' ? theirs : mine; }
  function hear(what) {
    var deck = what && typeof what === 'object' ? what : null;
    what = read(deck ? deck.s : what);
    if (role === 'guest' && deck && station(what)) heard = { i: num(deck.i, 9999) | 0, at: num(deck.at, 36000), p: !!deck.p, when: performance.now() };
    if (role !== 'guest' || what === theirs && !(on && on !== mine && on !== what)) return;
    theirs = what; if (on && on !== mine && on !== what) on = ''; // The host stopped, or started a new Jam
    changed();
  }
  function setRole(to) { if (to === role) return; role = to; theirs = ''; seen = ''; changed(); }

  // ---------- A station: songs from the host's Soundspan server ----------

  function empty(link) { return { link: link, tracks: null, i: 0, at: 0, p: true, src: '', seek: 0, error: '', failed: 0, fails: 0, blocked: false }; }
  function api(link) { return link.replace('/share/', '/api/share-links/access/'); }
  // What the server sends is somebody else's text, so it's cut short and only ever shown as text
  function songs(data) {
    var r = data.resource, type = data.resourceType;
    var rows = type === 'playlist' ? r.items.map(function (x) { return x.playback && x.playback.isPlayable === false ? null : x.track; }) : type === 'album' ? r.tracks : [r];
    return rows.filter(function (t) { return t && /^[\w-]{1,80}$/.test(t.id); }).slice(0, 500).map(function (t) {
      var by = t.album && t.album.artist || r.artist;
      return { id: t.id, title: String(t.displayTitle || t.title || 'A song').slice(0, 120), artist: String(by && by.name || '').slice(0, 80) };
    });
  }
  function start(link) {
    var mineNow = link === mine;
    quiet(); st = empty(link); if (mineNow) { st.i = kept.i; st.at = st.seek = kept.at; st.p = kept.p; }
    var asked = st;
    fetch(api(link), { credentials: 'omit', referrerPolicy: 'no-referrer' }).then(function (a) { if (!a.ok) throw a.status; return a.json(); }).then(function (data) {
      if (st !== asked) return; var list = songs(data); if (!list.length) throw 404; st.tracks = list; if (st.i >= list.length) st.i = st.at = st.seek = 0; draw(); run();
    }).catch(function (e) { if (st !== asked) return; st.error = e === 404 || e === 410 ? 'gone' : 'unreachable'; st.failed = performance.now(); draw(); });
    draw();
  }
  function quiet() { if (audio) { audio.pause(); if (audio.getAttribute('src')) { audio.removeAttribute('src'); audio.load(); } } }
  function player() {
    if (audio) return audio;
    audio = new Audio(); audio.preload = 'auto';
    audio.addEventListener('ended', function () { if (role !== 'guest') turn(1); });
    audio.addEventListener('playing', function () { st.fails = 0; });
    // A song this browser can't play is skipped, unless none of them will
    audio.addEventListener('error', function () {
      if (role === 'guest' || !st.tracks || !audio.getAttribute('src') || audio.getAttribute('src') !== st.src) return;
      if (++st.fails < Math.min(st.tracks.length, 5)) turn(1); else { st.p = false; st.error = 'silent'; draw(); }
    });
    return audio;
  }
  // Phones only let sound start inside a tap, so the player is woken in one, before the song list has arrived
  function wake() {
    var a = player(); st.blocked = false; if (a.getAttribute('src')) { if (st.p || role === 'guest') a.play().catch(function () {}); return; }
    a.src = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA=='; a.play().catch(function () {});
  }
  function play(i) { if (!st.tracks) return; st.i = (i + st.tracks.length) % st.tracks.length; st.at = st.seek = 0; st.src = ''; st.p = true; st.error = ''; wake(); run(); draw(); save(); }
  function turn(by) { if (!st.tracks) return; st.i = (st.i + by + st.tracks.length) % st.tracks.length; st.at = st.seek = 0; st.src = ''; run(); draw(); save(); }
  function run() {
    var link = !framed && station(on) && on === url() ? on : '';
    if (!link) { if (st.link) { if (st.link === mine) kept = { i: st.i, at: st.at, p: st.p }; quiet(); st = empty(''); } return; }
    if (st.link !== link) { start(link); return; }
    if (!st.tracks) { if (st.error && performance.now() - st.failed > 15000) start(link); return; }
    var a = player(), guest = role === 'guest', i = guest ? heard.i : st.i, going = guest ? heard.p : st.p;
    if (i >= st.tracks.length) return; // The host's list has grown since this one was fetched
    var src = api(link) + '/stream/' + encodeURIComponent(st.tracks[i].id), v = window.CONVOY_MUSIC ? window.CONVOY_MUSIC.loudness() : 1;
    if (st.src !== src) { st.src = src; st.i = i; a.src = src; draw(); }
    a.volume = Math.min(1, v); a.muted = !v;
    if (a.readyState >= 1) {
      if (guest) {
        var to = heard.at + (going ? (performance.now() - heard.when) / 1000 : 0);
        if (a.duration) to = Math.min(to, a.duration - 0.2);
        if (!a.seeking && Math.abs(a.currentTime - to) > (going ? 0.6 : 0.3)) a.currentTime = Math.max(0, to);
      } else if (st.seek) { a.currentTime = st.seek; st.seek = 0; } else st.at = a.currentTime;
    }
    if (going && a.paused && !a.ended && !a.error && !st.blocked) a.play().catch(function (e) { if (e && e.name === 'NotAllowedError' && !st.blocked) { st.blocked = true; draw(); } });
    if (!going && !a.paused) a.pause();
  }
  // After a reload the browser wants a tap before it plays anything, and any tap will do
  ['pointerdown', 'keydown'].forEach(function (name) { window.addEventListener(name, function () { if (st.blocked) { st.blocked = false; if (audio) audio.play().catch(function () {}); draw(); } }, true); });
  var saved = 0;
  setInterval(function () { run(); if (st.link && st.link === mine && performance.now() - saved > 3000) { saved = performance.now(); save(); } }, 250);
  // What goes to friends: the Jam's link, or the station's and where it is
  function share() {
    if (role !== 'host') return '';
    if (!station(mine)) return mine;
    var live = st.link === mine && st.tracks;
    return { s: mine, i: live ? st.i : kept.i, at: live ? Math.round((audio && !st.seek && audio.readyState ? audio.currentTime : st.at) * 100) / 100 : kept.at, p: !!live && st.p && !st.blocked };
  }

  function part(name) { return box.querySelector('.radio-' + name); }
  // Inside the game, so it shows in full screen, unless the game is put away just now
  function place(el) { var home = document.getElementById('game'); if (!home || !home.getClientRects().length) home = document.body; if (el.parentNode !== home) home.appendChild(el); }
  // The game behind mustn't hear any of this
  function hush(el) { ['keydown', 'keyup', 'pointerdown', 'pointermove', 'pointerup', 'mousedown', 'touchstart', 'touchmove', 'touchend', 'wheel', 'click'].forEach(function (name) { el.addEventListener(name, function (e) { e.stopPropagation(); }, { passive: true }); }); }
  function build() {
    box = document.createElement('dialog'); box.className = 'radio'; box.setAttribute('aria-labelledby', 'radio-title');
    box.innerHTML = '<h2 id="radio-title">Laura Radio</h2><p class="radio-say" role="status"></p>' +
      '<form class="radio-form"><label for="radio-link">Your Jam or Soundspan link</label><input id="radio-link" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://…"><button type="submit">Go on air</button></form>' +
      '<a class="radio-tune" target="_blank" rel="noopener noreferrer">Tune in on Spotify</a>' +
      '<button type="button" class="radio-join">Tune in</button><p class="radio-now" hidden></p>' +
      '<div class="radio-deck"><button type="button" class="radio-back">Previous</button><button type="button" class="radio-play"></button><button type="button" class="radio-next">Next</button></div><ol class="radio-songs"></ol>' +
      '<p class="radio-small"></p>' +
      '<div class="radio-end"><button type="button" class="radio-close">Done</button><button type="button" class="radio-quiet radio-off"></button></div>';
    part('form').addEventListener('submit', function (e) {
      e.preventDefault(); var input = box.querySelector('input'), link = read(input.value);
      if (!link) { part('say').textContent = 'That isn’t a link Laura Radio knows. Paste a Spotify Jam link, or a share link from Soundspan.'; return; }
      input.value = ''; input.blur(); kept = { i: 0, at: 0, p: true }; if (st.link === link) st = empty('');
      mine = on = link; if (station(link)) wake(); changed(); run(); part('close').focus({ preventScroll: true });
    });
    part('join').addEventListener('click', function () { on = url(); wake(); changed(); run(); part('close').focus({ preventScroll: true }); });
    part('back').addEventListener('click', function () { play(st.i - 1); });
    part('next').addEventListener('click', function () { play(st.i + 1); });
    part('play').addEventListener('click', function () { st.p = !st.p; st.error = ''; wake(); run(); draw(); save(); });
    part('songs').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) play(+b.dataset.i); });
    part('tune').addEventListener('click', function () { on = url(); changed(); });
    // The host takes it off the air. A friend only goes back to the game's music.
    part('off').addEventListener('click', function () { if (role !== 'guest') mine = ''; on = ''; changed(); part('close').focus({ preventScroll: true }); });
    part('close').addEventListener('click', close);
    hush(box);
  }
  function draw() {
    if (!box) return; var guest = role === 'guest', now = url(), tuned = radio.tuned, deck = station(now), here = deck && st.link === now;
    var trouble = !here ? '' : st.error === 'gone' ? 'That share link doesn’t work any more, or has nothing in it. Make a new one in Soundspan.' : st.error === 'unreachable' ? 'Couldn’t reach that Soundspan server. It has to be on, and it has to allow letsconvoy.dev.' : st.error === 'silent' ? 'This browser couldn’t play those songs.' : st.blocked ? 'Tap anywhere to hear it.' : '';
    part('say').textContent = trouble ? trouble
      : guest ? (deck ? (tuned ? 'You’re tuned in, and the game’s music is off.' : 'Your friend is on air. Tune in to hear what they hear.') : tuned ? 'You’re tuned in, and the game’s music is off. To leave the Jam, use Spotify.' : now ? 'Your friend is on air. Tune in, choose to listen on your own phone, then come back.' : 'Nothing on air yet. When the host turns their radio on, you can tune in here.')
      : now ? (role === 'host' ? 'You’re on air, to the friends in your game and nobody else. The game’s music is off.' : (deck ? 'Your station is on' : 'Your Jam is on') + ', and the game’s music is off.')
      : 'Play your own music instead of the game’s. Paste a Spotify Jam link, or a share link from Soundspan. Play together with friends, and they can tune in.';
    part('form').hidden = guest; part('tune').hidden = !now || deck || role === 'host'; part('tune').classList.toggle('again', tuned);
    if (now && !deck) part('tune').href = now; else part('tune').removeAttribute('href');
    part('join').hidden = !(guest && deck && !tuned);
    var list = here && st.tracks, song = list && list[st.i];
    part('now').hidden = !song || !tuned; part('now').textContent = song ? '“' + song.title + '”' + (song.artist ? ' by ' + song.artist : '') : '';
    part('deck').hidden = guest || !song;
    part('play').textContent = st.p ? 'Pause' : 'Play';
    var ol = part('songs'); ol.hidden = guest || !list;
    if (list && !guest && ol.of !== list) {
      ol.of = list; ol.textContent = '';
      list.forEach(function (t, i) { var li = document.createElement('li'), b = document.createElement('button'); b.type = 'button'; b.dataset.i = i; b.textContent = t.title + (t.artist ? ', ' + t.artist : ''); li.appendChild(b); ol.appendChild(li); });
    }
    [].forEach.call(ol.querySelectorAll('button'), function (b) { if (+b.dataset.i === st.i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    part('small').textContent = deck ? (guest ? 'The songs come from your friend’s own server, which can see your internet address.' : 'Anyone with this link can play and download these songs. Soundspan can end the link for you.')
      : now ? 'Listening from somewhere else takes Spotify Premium. People in a Jam can see each other’s Spotify names.' : '';
    part('small').hidden = !part('small').textContent;
    part('off').hidden = guest ? !tuned : !mine && !tuned; part('off').textContent = guest || !mine ? 'Game music instead' : 'Stop the radio';
  }
  function open() { if (box && box.open) return; if (!box) build(); place(box); seen = theirs; draw(); box.showModal(); part('close').focus({ preventScroll: true }); if (chip) chip.hidden = true; }
  function close() { if (box && box.open) box.close(); }
  // For controllers: what can be pressed while the window is open, or nothing
  function choices() { return box && box.open ? [].filter.call(box.querySelectorAll('input, button, a[href]'), function (b) { return b.getClientRects().length; }) : null; }

  // Online, a small button at the top while nobody is driving, so it can be found from any lobby or pause screen
  function says() { return st.blocked ? 'Tap to hear Laura Radio' : role === 'host' ? (mine ? 'Laura Radio: on air' : 'Laura Radio') : role === 'guest' && theirs && theirs !== on ? 'Laura Radio is on' : ''; }
  function notice(playing, game) {
    var words = playing || box && box.open ? '' : says();
    if (!words) { if (chip) chip.hidden = true; return; }
    if (!chip) { chip = document.createElement('button'); chip.type = 'button'; chip.className = 'radio-chip at-' + game; chip.addEventListener('click', open); hush(chip); }
    place(chip);
    if (chip.textContent !== words) chip.textContent = words; chip.classList.toggle('new', role === 'guest' && theirs !== seen); chip.hidden = false;
  }

  Object.defineProperties(radio, { url: { get: url }, tuned: { get: function () { return !!on && (framed || !station(on) || on === url()); } }, // A station stops when its host is gone. A Jam carries on in Spotify
    now: { get: function () { return { songs: st.tracks ? st.tracks.length : 0, i: st.i, playing: !!(audio && !audio.paused && st.src), time: audio ? audio.currentTime : 0, loudness: audio && !audio.muted ? audio.volume : 0 }; } } }); // Read fresh each time. now is for tests
  return Object.assign(radio, { read: read, hear: hear, role: setRole, share: share, open: open, close: close, choices: choices, notice: notice, words: says, changed: null });
})();

window.CONVOY_MUSIC = (function () {
  'use strict';
  var FOLDER = new URL('music/', document.currentScript.src).href;
  // Where each came from is in music-credits.md. All are about as loud as each other. A third word is the key, for games that play along.
  var TRACKS = {
    'still-pickin': ['Still Pickin', 'Kevin MacLeod'], 'folk-song': ['Folk Song', 'Brian Boyko'], 'jethro-on-the-run': ['Jethro on the Run', 'Kevin MacLeod'], 'country-bumpkin': ['Country Bumpkin', 'Beetlemuse'],
    'snow-drift': ['Snow Drift', 'Holizna'], 'first-snow': ['First Snow', 'Holizna'], 'blue-skies': ['Blue Skies', 'Holizna'], '2-hour-delay': ['2 Hour Delay', 'Holizna'],
    'ukulele-island': ['Happy Ukelele Island', 'Tarush Singhal'], 'weekly-fair': ['The Weekly Fair', 'Komiku'], 'on-a-scooter': ['Poupi on a Scooter', 'Komiku'],
    'back-home': ['Back Home', 'BaDoink'], 'smooth-country-rock': ['Smooth Country Rock', 'BaDoink'], 'waterford': ['Waterford', 'Kevin MacLeod'],
    'dreaming-of-you': ['Dreaming of You', 'Komiku'], 'shimmering-guitar': ['Shimmering Guitar', 'bassimat'],
    'barque-sur-le-lac': ['Barque sur le lac', 'Komiku'], 'de-lherbe-sous-les-pieds': ['De l’herbe sous les pieds', 'Komiku'], 'keepin-the-pace': ['Keepin’ the Pace', 'noel.wav'], 'morning-breeze': ['Morning Breeze', 'noel.wav'], 'letting-go-of-the-past': ['Letting Go of the Past', 'Holizna'],
    'drunken-saloon': ['Drunken Saloon', 'iamoneabe'], 'no-country-for-old-alex': ['No Country for Old Alex', 'Pro Sensory'],
    'scaling-up': ['Scaling Up', 'Ruskerdax'], 'a-cup-of-tea': ['A Cup of Tea', 'TAD'], 'cue': ['Cue', 'TAD'], 'countryside': ['Countryside', 'TAD'],
    'apple-cider': ['Apple Cider', 'Zane Little Music'], 'down-the-river': ['Down the River', 'Komiku'], 'joy-ride': ['Joy Ride', 'Pro Sensory'], 'fouler-lhorizon': ['Fouler l’horizon', 'Komiku'], 'gone-fishin': ['Gone Fishin’', 'Memoraphile'], 'champ-de-tournesol': ['Champ de tournesol', 'Komiku'], 'a-small-fire': ['A Small Fire Will Do', 'Trex0n'],
    'hillbilly-swing': ['Hillbilly Swing', 'Kevin MacLeod'], 'acoustic-rock': ['Acoustic Rock', 'BaDoink'],
    'goodnightmare': ['Goodnightmare', 'Kevin MacLeod', 'C'], 'jungle-break': ['Jungle Break', 'CVLTIV8R', 'A#'], 'action-rocker': ['Action Rocker', 'BaDoink', 'D'], 'soft-reset': ['Soft Reset', 'Holizna', 'G#'],
    'sunny-side-up': ['Sunny Side Up', 'Pro Sensory'], 'banjo-something': ['Banjo Something', 'G_P'], 'country': ['Country', 'Pro Sensory']
  };
  // `rest` is the quiet between two tracks, in seconds. Calm games get more of it.
  // `soft` turns the music down in games without engines, so it doesn't drown their clicks and thumps.
  // The first track is the favourite, so it plays first. `hurry` is played instead while time is nearly up, and goes round and round between the two times in `loop`.
  var GAMES = {
    'convoy': { rest: 2, tracks: ['folk-song', 'jethro-on-the-run', 'country-bumpkin'] },
    'hold-the-pass': { rest: 4, soft: 0.7, tracks: ['blue-skies', 'snow-drift', 'first-snow', '2-hour-delay'] },
    'mind-the-gap': { rest: 2, soft: 0.7, tracks: ['ukulele-island', 'weekly-fair', 'on-a-scooter', 'hillbilly-swing'] },
    'switchback': { rest: 2, tracks: ['smooth-country-rock', 'back-home', 'waterford'] },
    'last-light': { rest: 10, tracks: ['barque-sur-le-lac', 'shimmering-guitar', 'de-lherbe-sous-les-pieds', 'dreaming-of-you'] },
    'trail-boss': { rest: 8, soft: 0.5, tracks: ['a-cup-of-tea', 'letting-go-of-the-past', 'keepin-the-pace', 'morning-breeze'] },
    'winch-out': { rest: 8, tracks: ['still-pickin', 'drunken-saloon', 'no-country-for-old-alex'] },
    'supply-line': { rest: 6, soft: 0.5, tracks: ['scaling-up', 'cue', 'countryside'] },
    'trail-crew': { rest: 8, soft: 0.8, tracks: ['apple-cider', 'gone-fishin', 'down-the-river', 'joy-ride', 'fouler-lhorizon', 'champ-de-tournesol', 'a-small-fire'] },
    'powder-day': { rest: 2, soft: 0.9, tracks: ['goodnightmare', 'action-rocker', 'jungle-break', 'soft-reset'] },
    'camp-kitchen': { rest: 2, tracks: ['acoustic-rock', 'sunny-side-up', 'country'], hurry: 'banjo-something', loop: [0.2, 44.51] },
    'trail-badges': { rest: 8, soft: 0.5, tracks: ['a-small-fire', 'barque-sur-le-lac', 'de-lherbe-sous-les-pieds', 'apple-cider'] },
    'no-way-back': { rest: 2, tracks: ['action-rocker', 'acoustic-rock', 'joy-ride', 'smooth-country-rock'] },
    'rockfall': { rest: 2, tracks: ['jethro-on-the-run', 'acoustic-rock', 'back-home', 'country-bumpkin'] }
  };

  // ---------- The two volumes ----------

  var thrifty = navigator.connection && navigator.connection.saveData; // They asked their phone to use less data, so music waits to be turned up.
  var volume = { music: thrifty ? 0 : 60, effects: 70 }, outs = [];
  function load() { ['music', 'effects'].forEach(function (k) { try { var v = localStorage.getItem('sound-' + k); if (v !== null && v >= 0 && v <= 100) volume[k] = +v; } catch (e) {} }); }
  load();
  var hushed = 1; // Turned down while someone is talking in a call (talk.js).
  // Ears hear in steps like this, so halfway along the slider sounds about half as loud.
  function gain(k) { return Math.pow(volume[k] / 100, 2) * hushed; }
  function spread() { outs.forEach(function (o) { o.gain.setTargetAtTime(gain('effects'), o.context.currentTime, 0.03); }); tick(); }
  function set(k, v) { volume[k] = Math.max(0, Math.min(100, Math.round(v))); try { localStorage.setItem('sound-' + k, volume[k]); } catch (e) {} spread(); }
  // Another tab, or the game that Trail Crew has open inside it.
  window.addEventListener('storage', function (e) { if (/^sound-/.test(e.key)) { load(); spread(); refresh(); } });
  function effects(ctx) { var o = ctx.createGain(); o.gain.value = gain('effects'); o.connect(ctx.destination); outs.push(o); return o; }

  // ---------- Playing ----------

  var page = null, list = [], at = 0, current = '', ac = null, fader = null, el = null, address = '';
  // Straight from a folder, browsers won't let a page read the file or put it through the mixer, so the player's own volume has to do.
  var direct = location.protocol === 'file:';
  var ready = false, loading = false, stopped = false, asked = false, restUntil = 0, fadeOut = 0, misses = 0;

  function safe(f) { try { return f(); } catch (e) { return undefined; } }
  function silence() { // A tenth of a second of nothing.
    var n = 800, s = 'RIFF' + four(36 + n) + 'WAVEfmt ' + four(16) + '\x01\x00\x01\x00' + four(8000) + four(8000) + '\x01\x00\x08\x00data' + four(n);
    function four(v) { return String.fromCharCode(v & 255, v >> 8 & 255, v >> 16 & 255, v >> 24 & 255); }
    return 'data:audio/wav;base64,' + btoa(s + new Array(n + 1).join('\x80'));
  }
  // Phones only let a player start inside a tap, and remember which one did. So one player is woken with silence, and used for everything.
  function wake() {
    if (!page) return;
    stopped = false;
    try {
      if (!el) {
        // Lets someone's own music carry on, and keeps quiet when the phone is on silent.
        if (navigator.audioSession) safe(function () { navigator.audioSession.type = 'ambient'; });
        el = new Audio(); el.preload = 'auto';
        el.addEventListener('ended', function () { if (!current) return; current = ''; at++; restUntil = performance.now() + GAMES[page.game].rest * 1000; tick(); });
        el.addEventListener('error', function () { if (current) missed(); });
        // Paused by unplugged headphones or a media key: leave it until they come back to the game.
        el.addEventListener('pause', function () { if (!asked && !el.ended && current) stopped = true; });
        if (!direct) { ac = new (window.AudioContext || window.webkitAudioContext)(); fader = ac.createGain(); fader.gain.value = 0; ac.createMediaElementSource(el).connect(fader); fader.connect(ac.destination); }
        el.src = silence();
        el.play().then(function () { ready = true; tick(); }, function () { el = null; if (ac) ac.close(); ac = null; });
      }
      if (ac && ac.state !== 'running') ac.resume().catch(function () {});
    } catch (e) { page = null; } // No music here, then.
    tick();
  }
  ['pointerup', 'touchend', 'click', 'keydown'].forEach(function (n) { window.addEventListener(n, wake, true); });

  function wanted() {
    if (!page || !volume.music || document.hidden || page.muted() || window.CONVOY_RADIO.tuned) return 0;
    return shown() ? 1 : safe(page.level) || 0;
  }
  function missed() {
    current = ''; loading = false; at++; misses++;
    restUntil = performance.now() + (misses % list.length ? 1000 : 60000); // Offline, some of the others may have been kept.
  }
  function fetchTrack() {
    var name = list[at % list.length], url = FOLDER + name + '.mp3';
    loading = true;
    (direct ? Promise.resolve(url) : fetch(url).then(function (a) { if (!a.ok) throw 0; return a.blob(); }).then(function (b) { keep(url); return URL.createObjectURL(b); })).then(function (ready) {
      if (address) URL.revokeObjectURL(address);
      address = direct ? '' : ready;
      loading = false; current = name; asked = true; el.src = ready; asked = false; refresh(); tick();
    }).catch(missed);
  }
  // On a first visit sw.js isn't listening yet, so ask it to keep a copy for playing offline.
  function keep(url) { var sw = navigator.serviceWorker; if (sw && !sw.controller) sw.getRegistration().then(function (r) { if (r && r.active) r.active.postMessage({ keep: [url] }); }).catch(function () {}); }

  // The hurry music. It's kept ready beside the song, so it can cut in at once and the song can carry on after.
  var rush = null, rushGain = null, rushing = null, rushEnd = 0, rushAsked = 0;
  function prepare() {
    var name = GAMES[page.game].hurry, url = FOLDER + name + '.mp3';
    rushAsked = performance.now();
    fetch(url).then(function (a) { if (!a.ok) throw 0; return a.arrayBuffer(); }).then(function (b) { keep(url); return new Promise(function (yes, no) { ac.decodeAudioData(b, yes, no); }); }).then(function (b) { rush = b; }).catch(function () {});
  }
  // How loud the song should be, from 0 to 1: nothing while the hurry music plays.
  function hurry(want, now) {
    var g = GAMES[page.game];
    if (!g.hurry || !page.hurry || !ac) return 1;
    var close = want === 1 && !shown() && !!safe(page.hurry);
    if (!rush) { if ((close || el.currentTime > 5) && (!rushAsked || now - rushAsked > 30000)) prepare(); return 1; }
    if (close) rushEnd = now + 3000; // Long enough that it never flickers on and off.
    if (now < rushEnd && want === 1 && !shown()) {
      if (!rushing) {
        rushGain = ac.createGain(); rushGain.gain.value = 0; rushGain.connect(ac.destination);
        rushing = ac.createBufferSource(); rushing.buffer = rush; rushing.loop = true; rushing.loopStart = g.loop[0]; rushing.loopEnd = g.loop[1]; rushing.connect(rushGain); rushing.start(0, g.loop[0]);
      }
      rushGain.gain.setTargetAtTime(loud(), ac.currentTime, 0.06);
      return 0;
    }
    calm(); return 1;
  }
  function calm() {
    if (!rushing) return;
    rushGain.gain.setTargetAtTime(0, ac.currentTime, 0.15); rushing.stop(ac.currentTime + 1); rushing = null; rushEnd = 0;
  }
  // Speeds up and slows down a little at a time. Straight from a folder there's no hurry music, so the song hurries instead.
  function pace() {
    var to = shown() ? 1 : page.pace ? safe(page.pace) || 1 : direct && page.hurry && safe(page.hurry) ? 1.15 : 1, is = el.playbackRate;
    to = Math.max(0.8, Math.min(1.25, to));
    if (Math.abs(to - is) > 0.015) el.playbackRate = Math.abs(to - is) < 0.04 ? to : is + (to - is) * 0.3;
  }

  function loud() { return gain('music') * (GAMES[page.game].soft || 1); }
  // Says whether the game or the radio is what's playing, on the sound button (music.css draws it)
  function mark() {
    var tuned = window.CONVOY_RADIO.tuned;
    if (document.documentElement.classList.contains('radio-tuned') === tuned) return;
    document.documentElement.classList.toggle('radio-tuned', tuned);
    [].forEach.call(document.querySelectorAll('#mute, #game-mute, #party-mute'), function (b) { b.setAttribute('aria-label', tuned ? 'Mute, Laura Radio is on' : 'Mute'); b.title = tuned ? 'Laura Radio' : ''; });
  }
  function tick() {
    if (!ready) { if (page && !el && navigator.userActivation && navigator.userActivation.hasBeenActive && wanted()) wake(); return; } // Started with a controller.
    var now = performance.now(), want = wanted();
    if (want && !stopped) {
      fadeOut = 0;
      var share = hurry(want, now);
      if (!current) { if (!loading && now > restUntil) fetchTrack(); return; }
      if (el.paused && !el.ended) {
        if (ac && ac.state !== 'running') ac.resume().catch(function () {});
        el.play().then(function () { misses = 0; }, function (e) { if (e && e.name === 'NotAllowedError') stopped = true; });
      }
      pace();
      if (ac) fader.gain.setTargetAtTime(want * loud() * share, ac.currentTime, shown() ? 0.05 : share ? 0.5 : 0.1); else el.volume = want * loud();
      return;
    }
    calm();
    if (!el.paused) {
      if (!fadeOut) { fadeOut = now; if (ac) fader.gain.setTargetAtTime(0, ac.currentTime, 0.12); else el.volume = 0; }
      if (document.hidden || now - fadeOut > 500) { fadeOut = 0; asked = true; el.pause(); setTimeout(function () { asked = false; }, 50); if (ac) ac.suspend().catch(function () {}); }
    }
  }
  setInterval(function () { tick(); mark(); window.CONVOY_RADIO.notice(!page || safe(page.level) === 1, page && page.game); }, 200);
  document.addEventListener('visibilitychange', tick);
  function skip() { if (!el || loading) return; asked = true; el.pause(); setTimeout(function () { asked = false; }, 50); current = ''; at++; restUntil = 0; refresh(); tick(); }

  // ---------- The window ----------

  var box = null;
  function shown() { return !!(box && box.open); }
  function part(name) { return box.querySelector('.volume-' + name); }
  function slider(k, words) { return '<label><span>' + words + '</span><input type="range" min="0" max="100" step="5" data-of="' + k + '"><output></output></label>'; }
  function build() {
    box = document.createElement('dialog'); box.className = 'volume'; box.setAttribute('aria-labelledby', 'volume-title');
    box.innerHTML = '<h2 id="volume-title">Volume</h2>' + slider('music', 'Music') + slider('effects', 'Effects') +
      '<p class="volume-song"></p><div class="volume-end"><button type="button" class="volume-close">Done</button><button type="button" class="volume-quiet volume-mute"></button><button type="button" class="volume-quiet volume-skip">Next song</button></div><button type="button" class="volume-quiet volume-radio">Laura Radio</button>';
    [].forEach.call(box.querySelectorAll('input'), function (e) {
      e.addEventListener('input', function () { change(e.dataset.of, +e.value); });
    });
    part('radio').addEventListener('click', function () { window.CONVOY_RADIO.open(); });
    part('close').addEventListener('click', close); part('skip').addEventListener('click', skip);
    part('mute').addEventListener('click', function () { page.mute(); refresh(); tick(); });
    box.addEventListener('click', function (e) { if (e.target === box) { var q = box.getBoundingClientRect(); if (e.clientX < q.left || e.clientX > q.right || e.clientY < q.top || e.clientY > q.bottom) close(); } });
    box.addEventListener('keydown', function (e) {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'KeyV') close(); else if (e.code === 'KeyM') { page.mute(); refresh(); tick(); }
    });
    // The game behind mustn't hear any of this.
    ['keydown', 'keyup', 'pointerdown', 'pointermove', 'pointerup', 'mousedown', 'touchstart', 'touchmove', 'touchend', 'wheel', 'click'].forEach(function (name) { box.addEventListener(name, function (e) { e.stopPropagation(); }, { passive: true }); });
    box.addEventListener('close', tick);
    (document.getElementById('game') || document.body).appendChild(box);
  }
  function change(k, v) {
    if (page.muted()) page.mute(); // Moving a slider means they want to hear something.
    set(k, v); refresh();
    if (k === 'effects') knock();
  }
  // A soft knock, to hear how loud effects are now.
  var knocked = 0;
  function knock() {
    if (!ac || ac.state !== 'running' || performance.now() - knocked < 120) return;
    knocked = performance.now();
    var o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
    o.type = 'triangle'; o.frequency.setValueAtTime(300, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.16);
    g.gain.setValueAtTime(0.5 * gain('effects'), t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.2);
  }
  function refresh() {
    if (!box || !page) return;
    [].forEach.call(box.querySelectorAll('input'), function (e) { var v = volume[e.dataset.of]; e.value = v; e.style.setProperty('--at', v + '%'); e.nextElementSibling.textContent = v || 'Off'; });
    part('mute').textContent = page.muted() ? 'Sound: off' : 'Sound: on';
    var t = TRACKS[current || list[at % list.length]];
    part('song').textContent = window.CONVOY_RADIO.tuned ? 'Laura Radio is on, so the game’s music is off' : '“' + t[0] + '” by ' + t[1];
    part('skip').hidden = window.CONVOY_RADIO.tuned;
  }
  function open() {
    if (!page || shown()) return;
    if (!box) build();
    refresh(); box.showModal(); box.querySelector('input').focus({ preventScroll: true }); tick();
  }
  function close() { if (shown()) box.close(); }

  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-volume]')) open(); });
  window.addEventListener('keydown', function (e) {
    if (e.code !== 'KeyV' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || !page || e.target.tagName === 'INPUT' || document.querySelector('dialog[open]')) return;
    if (page.ready && !page.ready()) return;
    if (page.pause) page.pause();
    open();
  });

  function choices() { var r = window.CONVOY_RADIO.choices(); if (r) return r; return shown() ? [].filter.call(box.querySelectorAll('input, button'), function (b) { return b.offsetWidth; }) : null; }
  function pad(i) {
    var all = choices(); if (!all) return false;
    if (i === 1 || i === 9) { if (window.CONVOY_RADIO.choices()) window.CONVOY_RADIO.close(); else close(); } else if (i === 0 && /^(BUTTON|A)$/.test(document.activeElement.tagName)) document.activeElement.click();
    return true;
  }
  // Left and right move a slider. Anything else moves between them.
  function move(way) {
    var all = choices(); if (!all) return false;
    var on = document.activeElement, n = all.indexOf(on), by = way === 'right' || way === 'down' ? 1 : -1;
    if (n < 0) all[0].focus();
    else if (on.tagName === 'INPUT' && (way === 'left' || way === 'right')) change(on.dataset.of, volume[on.dataset.of] + by * 5);
    else {
      if (way === 'up' && on.tagName === 'BUTTON' && !window.CONVOY_RADIO.choices()) n = 2; // From any button, up is the lower slider.
      if (all[n + by]) all[n + by].focus();
    }
    return true;
  }

  window.CONVOY_RADIO.changed = function () { refresh(); tick(); mark(); };

  return {
    key: function () { return el && !el.paused && current && TRACKS[current][2] || ''; },
    start: function (o) { page = o; list = GAMES[o.game].tracks; at = 0; },
    loudness: function () { return page && page.muted() ? 0 : gain('music'); },
    effects: effects, open: open, choices: choices, pad: pad, move: move, set: set,
    hush: function (is) { var v = is ? 0.35 : 1; if (v !== hushed) { hushed = v; spread(); } },
    // For tests.
    get now() { return { playing: !!(el && ready && current && !el.paused), track: current, time: el ? el.currentTime : 0, hurrying: !!rushing, hurryReady: !!rush, rate: el ? el.playbackRate : 1, loudness: fader ? fader.gain.value : el ? el.volume : 0, volume: { music: volume.music, effects: volume.effects }, open: shown(), wanted: wanted() }; },
    GAMES: GAMES, TRACKS: TRACKS
  };
})();
