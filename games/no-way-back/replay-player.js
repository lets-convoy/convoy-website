// Watching replays, and the button that shares one. replay.js keeps what happened. This shows it, with the game's own drawing and sounds.
// game.js makes one of these and lends it what it needs (`g`). Nothing from a replay is ever put into the page as HTML.
window.HOT_PLAYER = { create: function (g) {
  'use strict';
  var R = window.HOT_REPLAY, SERVER = window.CONVOY_SERVER, SIM = window.HOT_SIM, SPEEDS = [1, 2, 4, 0.5], SKIP = 5;
  var phase = '', code = '', data = null, legs = [], total = 0, on = -1, tape = null, now = 0, playing = false, speed = 0, truck = 0, outside = false, asked = 0; // phase: 'ask' on the start screen, then 'watch'
  var made = { film: null, code: '' };

  // ---------- The bar along the bottom ----------

  var PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5Z"/></svg>', PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>', AGAIN = '<svg class="line" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12a7 7 0 1 0 2.3-5.2M5 4v4.5h4.5"/></svg>';
  var SEAT = '<svg class="line" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M3.8 11h16.4M12 12.5V20"/></svg>', BEHIND = '<svg class="line" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 17V11l3-5h10l3 5v6ZM4 11h16M7 17v2.5M17 17v2.5"/></svg>';
  function make(tag, id, label) { var e = document.createElement(tag); if (id) e.id = id; if (label) e.setAttribute('aria-label', label); if (tag === 'button') e.type = 'button'; return e; }
  var bar = make('div', 'replay', 'Replay'), slide = make('input', 'r-slide', 'Skip along the race'), marks = make('div', 'r-marks'), play = make('button', 'r-play'), clock = make('span', 'r-clock'), fast = make('button', 'r-speed'), eye = make('button', 'r-eye'), row = make('div', 'r-trucks', 'Which truck to follow'), shut = make('button', 'r-close', 'Close the replay'), track = make('div', 'r-track');
  bar.hidden = true; bar.setAttribute('role', 'group'); row.setAttribute('role', 'radiogroup'); slide.type = 'range'; slide.min = 0; slide.step = 1; shut.innerHTML = '<svg class="line" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
  track.append(marks, slide); bar.append(track, play, clock, fast, eye, row, shut); g.root.insertBefore(bar, g.root.querySelector('#panel'));
  // On the press, because phones send no click for a second finger. Keys and screen readers still click
  function press(b, f) { b.addEventListener('mousedown', function (e) { e.preventDefault(); }); b.addEventListener('pointerdown', function (e) { if (e.button) return; e.preventDefault(); f(); }); b.addEventListener('click', function (e) { if (!e.detail) f(); }); b.addEventListener('touchend', function (e) { if (e.cancelable) e.preventDefault(); }); }
  press(play, toggle); press(fast, function () { speed = (speed + 1) % SPEEDS.length; words(); }); press(eye, look); shut.addEventListener('click', function () { g.menu(); });
  var tapped = null; // Where the bar is being dragged to
  document.getElementById('view').addEventListener('pointerup', function (e) { if (phase === 'watch' && !e.button) toggle(); });
  // The race waits while a finger is on the bar. Another stage takes a moment to build, so going to one waits for the finger to lift
  slide.addEventListener('input', function () { tapped = +slide.value; if (legAt(tapped) === on) seek(tapped, true); else words(); });
  function drop() { if (tapped === null) return; var to = tapped; tapped = null; seek(to); }
  slide.addEventListener('change', drop); slide.addEventListener('pointerup', function () { setTimeout(drop, 0); }); slide.addEventListener('pointercancel', drop);
  slide.addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Escape' || e.key.toLowerCase() === 'p') key(e.key.toLowerCase(), e); });

  function lineup() {
    row.textContent = ''; data.kinds.forEach(function (k, i) {
      var b = make('button', '', g.paint(data.paints[i])[0] + ' ' + SIM.TRUCKS[k].name.toLowerCase() + (data.who[i] ? ', a player' : '')); b.setAttribute('role', 'radio'); b.innerHTML = g.icon(SIM.TRUCKS[k].id, data.paints[i]); b.classList.toggle('player', data.who[i]); press(b, function () { follow(i); }); row.appendChild(b);
    });
    slide.max = Math.ceil(total); marks.textContent = ''; legs.slice(1).forEach(function (l) { var m = make('i'); m.style.left = l.at / total * 100 + '%'; marks.appendChild(m); });
  }
  function put(el, v) { if (el.textContent !== v) el.textContent = v; }
  function words() {
    if (phase !== 'watch') return; var t = tapped === null ? now : tapped, n = legAt(t), done = now >= total - 0.01, sign = playing ? 'Pause' : done ? 'Watch again' : 'Play'; if (play.sign !== sign) { play.sign = sign; play.innerHTML = playing ? PAUSE : done ? AGAIN : PLAY; play.setAttribute('aria-label', sign); }
    put(clock, g.minutes(t) + ' / ' + g.minutes(total)); var stage = g.stages[legs[n].index].name; if (tapped === null) slide.value = now; slide.setAttribute('aria-valuetext', g.minutes(t) + ', ' + stage); slide.style.setProperty('--done', t / total * 100 + '%');
    put(fast, (SPEEDS[speed] === 0.5 ? '½' : SPEEDS[speed]) + '×'); fast.setAttribute('aria-label', 'Speed: ' + SPEEDS[speed] + ' times'); if (eye.was !== outside) { eye.was = outside; eye.innerHTML = outside ? BEHIND : SEAT; eye.setAttribute('aria-label', outside ? 'Camera: behind the truck' : 'Camera: the driver’s seat'); }
    [].forEach.call(row.children, function (b, i) { b.setAttribute('aria-checked', i === truck); });
  }

  // ---------- Moving through the race ----------

  function legAt(t) { var n = 0; legs.forEach(function (l, i) { if (t >= l.at) n = i; }); return n; }
  function load(n) {
    var l = legs[n], st = g.stages[l.index], road = g.road(l.index), c = g.circuits.filter(function (q) { return q.id === data.circuit; })[0]; on = n;
    // A circuit ends in a village, as it did in the race
    g.scenery(l.index, legs.length > 1 && !st.after && (data.date ? n === legs.length - 1 : !!c && c.stages[c.stages.length - 1] === st.id));
    tape = R.tape(l.leg, { road: road, stage: st, kinds: data.kinds, paints: g.dress(data), who: data.who }); seat(); g.stage(tape.sim, truck); g.view().outside = outside;
  }
  // Rain, dust and the shadows on the road are only drawn around players, so the truck we're with is the one player
  function seat() { tape.sim.players = []; tape.sim.players[truck] = { truck: truck, honk: 0 }; }
  function seek(t, stay) {
    t = Math.max(0, Math.min(total, t)); var n = legAt(t), l; if (n !== on) load(n); l = legs[n]; now = t; var to = tape.from + t - l.at;
    // The last few seconds again, quickly, so dust, tracks and falling road are where they'd be
    g.draw.clear(); if (g.draw.herd()) g.draw.herd().clear(); for (var a = Math.max(tape.from, to - (stay ? 1 : 3)); a < to; a += 0.05) g.draw.tick(tape.at(a), 0.05, true); tape.at(to); tape.sim.events.length = 0; g.view().called = null; g.dials(); if (!playing) g.quiet(); words();
  }
  function toggle() { if (phase !== 'watch') return; if (!playing && now >= total - 0.01) seek(0); playing = !playing; if (!playing) g.quiet(); words(); }
  function look() { outside = !outside; g.view().outside = outside; words(); }
  function follow(i) { if (i === truck || !(i >= 0 && i < 5)) return; truck = i; seat(); g.follow(i); g.view().outside = outside; words(); }
  function frame(dt) {
    if (phase !== 'watch') { g.play(dt); return dt; } if (!playing || tapped !== null) { g.dials(); return dt; }
    var step = dt * SPEEDS[speed], l = legs[on], a = tape.from + now - l.at, b = Math.min(tape.end, a + step), last = on === legs.length - 1; now = Math.min(total, now + step);
    var s = tape.at(b); s.events = tape.happened(a, b); g.react(); g.draw.tick(s, step, g.still.matches); g.dials(); g.sound(dt);
    if (a + step >= tape.end) { if (last) { now = total; playing = false; g.quiet(); } else { now = legs[on + 1].at; g.quiet(); load(on + 1); } }
    words(); return dt;
  }
  function key(k, e) {
    if (phase === 'ask' && (k === ' ' || k === 'enter') && e.target.tagName !== 'BUTTON' && data) { e.preventDefault(); if (!e.repeat) watch(); } if (phase !== 'watch') return; var by = { arrowleft: -SKIP, arrowright: SKIP, a: -SKIP, d: SKIP }[k];
    if (k === ' ' || k === 'p') { if (e.target.tagName === 'BUTTON' && k === ' ' && bar.contains(e.target)) return; e.preventDefault(); if (!e.repeat) toggle(); } else if (k === 'escape') { if (playing) toggle(); } else if (by) { e.preventDefault(); seek(now + by, true); } else if (k === 'c') { if (!e.repeat) look(); } else if (k >= '1' && k <= '5' && k.length === 1) follow(+k - 1);
  }
  function pad(i) { if (phase !== 'watch') return false; if (i === 0 || i === 9) toggle(); else if (i === 3) look(); else if (i === 4 || i === 5) follow((truck + (i === 4 ? 4 : 1)) % 5); else if (i === 14 || i === 15) seek(now + (i === 14 ? -SKIP : SKIP), true); else if (i === 1) g.menu(); return true; }

  // ---------- Opening one ----------

  var TROUBLE = {
    code: 'That replay code doesn’t look right. Check the link you were sent.', none: 'There’s no replay with that code. The link may be wrong, or too old: we remove ones nobody has watched for a year.', off: 'The replay can’t be fetched right now. You can still race.', busy: 'That’s a lot of replays at once. Try again in a minute.',
    bad: 'This replay is damaged, so it won’t play.', fresh: 'This replay was made by a newer version of the game. Reload the page to get it.', old: 'This browser is too old to play replays. You can still race.', road: 'The road has changed since this replay was made, so it won’t play any more.', day: 'This race hasn’t opened where you are yet. Try again tomorrow.'
  };
  function trouble(why) { data = null; g.show('Replay', TROUBLE[why], { again: why === 'off' || why === 'busy' ? 'Try again' : false, leave: 'Menu' }); }
  function open(text) {
    var mine = ++asked; phase = 'ask'; g.root.classList.add('asking'); data = null; code = String(text).trim().toUpperCase(); g.ask(); if (!/^[0-9A-Z]{6}$/.test(code)) return trouble('code'); if (!SERVER || !SERVER.on) return trouble('off');
    g.show('Replay', 'Getting it ready…', { leave: 'Menu' });
    return SERVER.ask('GET', '/replays/' + code, null, { ms: 15000, insist: true }).then(function (a) { if (!a || a.game !== 'no-way-back') throw { why: 'bad' }; return R.unpack(a.data); }).then(function (d) { if (mine === asked) ready(d); }).catch(function (e) {
      if (mine !== asked) return; trouble(e.status === 404 ? 'none' : e.status === 429 ? 'busy' : e.why === 'new' ? 'fresh' : e.why && TROUBLE[e.why] ? e.why : e.status !== undefined ? 'off' : 'bad');
    });
  }
  function ready(d) {
    if (d.date) { if (!g.real(d.date)) throw { why: 'day' }; g.setDay(d.date); }
    var at = 0, circuit = g.circuits.filter(function (c) { return d.date ? c.date === d.date : c.id === d.circuit; })[0], list = d.legs.map(function (l) {
      var i = g.stages.map(function (s) { return s.id; }).indexOf(l.stage); if (i < 0 || !R.fits(l, g.road(i), g.stages[i])) throw { why: 'road' }; var o = { leg: l, index: i, at: at }; at += (l.trucks[0].v.length - 1) * R.EACH; return o;
    });
    data = d; legs = list; total = at; on = -1; now = 0; truck = Math.max(0, d.who.indexOf(true));
    g.show('Replay', (d.date ? g.when(d.date, 'year') : circuit ? circuit.name : g.stages[list[0].index].name) + ', ' + (list.length === 1 ? 'one stage' : list.length + ' stages') + ', ' + g.minutes(total) + '.\nFollow any truck, from its seat or from behind.', { again: 'Watch', leave: 'Menu' });
  }
  function watch() { if (!data) return open(code); phase = 'watch'; g.root.classList.remove('asking'); speed = 0; outside = false; g.root.classList.add('replaying'); bar.hidden = false; lineup(); on = -1; playing = true; seek(0); }
  // Back to the start screen. The address forgets the replay, so a reload doesn't open it again
  function close() {
    asked++; tapped = null; if (!phase) return; phase = ''; playing = false; data = tape = null; legs = []; on = -1; bar.hidden = true; g.root.classList.remove('replaying', 'asking'); g.quiet(); g.draw.clear();
    try { var u = new URL(location.href); if (u.searchParams.has('replay')) { u.searchParams.delete('replay'); history.replaceState(history.state, '', u); } } catch (e) {}
  }

  // ---------- Sharing one. Nothing leaves this device until the button is pressed ----------

  var box = document.getElementById('share'), share = make('button', 'share-replay'), note = make('p', 'share-note'); share.textContent = 'Share replay'; note.setAttribute('aria-live', 'polite'); note.hidden = true; box.append(share, note);
  if (!SERVER || !SERVER.on || !R) share.hidden = true;
  function say(t) { put(note, t || ''); note.hidden = !t; if (t) note.scrollIntoView({ block: 'nearest' }); }
  function send() { var text = 'Watch my race in No Way Back\n' + location.href.split(/[?#]/)[0] + '?replay=' + made.code; share.textContent = 'Share replay'; return window.CONVOY_END.send(share, { text: text }, text); }
  share.addEventListener('click', function () {
    var film = g.film(); if (!film || film.empty() || share.disabled) return; say(''); if (made.film === film && made.code) return send(); made = { film: film, code: '' }; share.disabled = true; share.textContent = 'Sending…'; var mine = made;
    R.pack(film.data()).then(function (t) { return SERVER.ask('POST', '/replays', { game: 'no-way-back', data: t }, { ms: 25000, insist: true }); }).then(function (a) {
      if (!a || !/^[0-9A-Z]{6}$/.test(a.code)) throw { status: 0 }; mine.code = a.code; if (made !== mine) return; share.disabled = false;
      // Phones only open their share sheet straight from a tap, so it takes one more
      if (g.touch.matches && navigator.share) { share.textContent = 'Send the link'; return; } send();
    }).catch(function (e) { if (made !== mine) return; share.disabled = false; share.textContent = 'Share replay'; say(e.status === 409 ? 'There’s no room for more replays right now.' : e.status === 429 ? 'That’s a lot of replays. Try again in a minute.' : e.status === 413 ? 'This race was too long to share.' : 'The replay couldn’t be sent. Try again in a bit.'); });
  });

  return {
    // A stage driven again makes another replay, so the old code is forgotten
    recorder: function (about) { var film = R.recorder(about), leg = film.leg; film.leg = function (n, s) { made = { film: null, code: '' }; share.disabled = false; share.textContent = 'Share replay'; say(''); leg(n, s); }; return film; },
    enter: function () { var c = new URLSearchParams(location.search).get('replay'); if (c !== null && !/^#join-/.test(location.hash)) open(c); }, open: open, watch: watch, close: close, frame: frame, key: key, pad: pad, seek: seek, follow: follow, look: look, toggle: toggle,
    pause: function () { if (playing) toggle(); }, music: function () { return phase === 'watch' && playing ? 1 : 0; }, bar: function () { return phase === 'watch' ? Math.ceil(bar.getBoundingClientRect().height) : 0; },
    now: function () { return { phase: phase, time: now, total: total, leg: on, playing: playing, speed: SPEEDS[speed], truck: truck, outside: outside, stages: legs.map(function (l) { return l.at; }) }; }, shared: function () { return made.code; }
  };
} };
