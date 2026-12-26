// Hot Seat: input, screens and the frame loop. The rules are in sim.js, the pictures in draw.js and online play in crew.js.
(function () {
  'use strict';
  var SIM = window.HOT_SIM, ROAD = window.HOT_ROAD, STAGES = window.HOT_STAGES, SOUND = window.HOT_SOUND, CREW = window.HOT_CREW, PAD = window.CONVOY_PAD, $ = function (id) { return document.getElementById(id); };
  var root = $('game'), canvas = $('view'), touch = window.matchMedia('(hover: none) and (pointer: coarse)'), still = window.matchMedia('(prefers-reduced-motion: reduce)');
  // In Trail Crew's frame the picture has to stay readable after it's drawn, because Trail Crew photographs it.
  var D = window.HOT_DRAW.create(canvas, { keep: /[?&]crew=/.test(location.search) }), END = null, room = null, roads = {};
  // state: 'menu', 'lobby', 'loading', 'playing', 'paused', 'done' between stages, or 'over'
  var s = null, state = 'menu', at = 0, from = 0, total = 0, marks = [], homes = 0, homeHere = 0, two = false, net = null, peek = false, late = false, views = [], notes = [], last = 0, owed = 0, clock = 0, endIn = 0, endedAt = 0, next = 0, moment = null, lookIn = 0, tips = [], told = {}, tipFor = 0, fps = 60, sharp = 2;
  var DEMO = { pace: 0.9, bend: 0.6, soft: 0.9, honk: true, pass: true, push: true }, COLORS = ['#A9672F', '#3C5361', '#E0A23A', '#8FA3AB', '#6F8F72'], TINT = { rust: '#A9672F', slate: '#3C5361', ochre: '#E0A23A', mist: '#8FA3AB', sage: '#6F8F72' };

  // Anonymous counts, to learn where people stop. See the README.
  function stats(what, a, b) { var c = window.CONVOY_STATS; if (c && c[what]) c[what](a, b); }
  function text(el, v) { if (el.textContent !== String(v)) el.textContent = v; }
  // Saved things live in memory too, because storage can be blocked
  var memory = {};
  function load(k, or) { if (k in memory) return memory[k]; try { var v = JSON.parse(localStorage.getItem('hot-seat-' + k)); if (v !== null) return (memory[k] = v); } catch (e) {} return or; }
  function save(k, v) { memory[k] = v; try { localStorage.setItem('hot-seat-' + k, JSON.stringify(v)); } catch (e) {} }
  function open() { return Math.max(1, Math.min(STAGES.length, +load('stage', 1) || 1)); } // How many stages can be started from
  function best(id) { var t = load('times', {}); return t && t[id] > 0 ? t[id] : 0; }
  function medal(st, t) { return !t ? '' : t <= st.gold ? 'gold' : t <= st.silver ? 'silver' : 'bronze'; }
  function minutes(t, fine) { t = Math.max(0, t); var m = Math.floor(t / 60), r = t - m * 60; return m + ':' + (r < 10 ? '0' : '') + (fine ? r.toFixed(1) : Math.floor(r)); }
  function guest() { return !!net && !room.hosting; }
  function me() { return views[0] ? views[0].player : 0; }

  // ---------- The screen ----------

  function make(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  // Small side views of the trucks, traced from the logo
  var SHAPES = {
    rust: 'M2-62 5-94Q5-97 9-97H94L103-66 148-62V-30H-4V-40H2Z|M13-90H58V-68H11ZM66-90H89L96-68H66Z|34|130', slate: 'M0-62 5-92H86V-95H146L156-66 204-62V-42H216V-30H-5V-40H0Z|M14-86H44V-69H11ZM49-86H79V-69H49ZM93-88H114V-67H93ZM119-88H141L148-67H119Z|42|180', ochre: 'M0-62H84L87-88Q88-92 92-92H124Q128-92 130-89L148-63 188-58Q196-56 197-48V-22H-4V-31H0Z|M93-86H105V-64H91ZM109-86H123L138-64H109Z|42|160',
    mist: 'M0-60 3-98H98L108-64 146-60V-28H-4V-40H0Z|M12-91H52V-68H10ZM60-91H92L100-68H60Z|34|126', sage: 'M0-40 4-98Q4-102 10-102H138L166-62 178-56V-28H-4Z|M14-94H58V-70H12ZM66-94H100V-70H66ZM108-94H134L150-70H108Z|40|146'
  };
  function icon(id) { var p = SHAPES[id].split('|'), w = +p[3] + 40, body = id === 'ochre' ? '#22333F' : TINT[id]; return '<svg viewBox="-14 -108 ' + (w + 16) + ' 112" aria-hidden="true"><path d="' + p[0] + '" fill="' + body + '" stroke="#FBF6EA" stroke-width="7" stroke-linejoin="round" paint-order="stroke"/>' + (id === 'ochre' ? '<path d="M4-104H80V-86H4Z" fill="#E0A23A"/>' : '') + '<path d="' + p[1] + '" fill="#FBF6EA"/>' + [p[2], p[3]].map(function (x) { return '<circle cx="' + x + '" cy="-22" r="25" fill="#111B22" stroke="#FBF6EA" stroke-width="4"/><circle cx="' + x + '" cy="-22" r="10" fill="#FBF6EA"/>'; }).join('') + '</svg>'; }
  function arrow(tight, way) {
    // From a hairpin to barely a bend
    var d = [0, 'M12 34V16a8 8 0 0 1 16 0v9', 'M12 34V20a8 8 0 0 1 8-8h8', 'M13 34V24L25 11', 'M15 34V22L24 8', 'M17 34V20L23 6', 'M20 34V6'][tight], h = [0, 'M22 21l6 7 6-7', 'M23 6l7 6-7 6', 'M16 10l10 0 0 10', 'M16 9l9-3 2 9', 'M16 10l8-5 4 8', 'M13 13l7-8 7 8'][tight];
    return '<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' + (way < 0 ? ' style="transform:scaleX(-1)"' : '') + '><path d="' + d + '"/><path d="' + h + '"/></svg>';
  }
  var SIGNS = {
    rock: '<path d="M6 32 11 16 22 8 33 17 35 32Z" fill="currentColor"/>', log: '<path d="M5 17H31a5 5 0 0 1 0 12H5Z" fill="currentColor"/>', elk: '<path d="M8 6v8l8 5h12l5 5v11M12 19v16M32 24H14M20 6v8" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>',
    water: '<path d="M5 15q5-6 10 0t10 0 10 0M5 26q5-6 10 0t10 0 10 0" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/>', mud: '<path d="M4 30q3-10 11-9 3-8 11-4 9 1 10 13Z" fill="currentColor"/>', ice: '<path d="M20 5v30M7 12l26 16M33 12 7 28" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>', crest: '<path d="M4 31Q14 31 20 14 26 31 36 31" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>'
  };
  function sign(k) { return '<svg viewBox="0 0 40 40" aria-hidden="true">' + SIGNS[k] + '</svg>'; }

  // The co-driver's notes: everything on the road worth a word, in order
  function takeNotes(sim) {
    var r = sim.road, list = [], i, was = r.base, WORDS = ['', 'Hairpin', 'Tight', 'Sharp', '', 'Easy'];
    r.bends.forEach(function (b) { if (b.tight < 6 && b.to > r.start && b.from < r.finish) list.push({ s: b.from, to: b.to, words: (WORDS[b.tight] + (b.way > 0 ? ' right' : ' left')).trim().replace(/^./, function (c) { return c.toUpperCase(); }), icon: arrow(b.tight, b.way), hard: b.tight < 3 }); });
    for (i = 0; i < r.n; i++) { var on = r.on[i]; if (on !== was && on !== r.base && SIGNS[on]) list.push({ s: i * r.ds, to: i * r.ds + 8, words: { water: 'Ford', mud: 'Mud', ice: 'Ice' }[on], icon: sign(on), hard: on === 'ice' }); was = on; }
    for (i = 8; i < r.n - 8; i++) if (r.g[i - 4] - r.g[i + 5] > 0.17 && i * r.ds < r.finish) { list.push({ s: i * r.ds, to: i * r.ds + 8, words: 'Crest', icon: sign('crest') }); i += 25; }
    sim.things.forEach(function (o) { if (SIM.THINGS[o.what].stop) list.push({ s: o.s, to: o.s + 2, thing: o, words: { rock: 'Rock', log: 'Log', elk: 'Elk! Honk' }[o.what] + (o.what === 'elk' ? '' : o.x < -0.8 ? ', keep right' : o.x > 0.8 ? ', keep left' : ''), icon: sign(o.what), hard: true }); });
    return list.sort(function (a, b) { return a.s - b.s; });
  }

  // One set of dials for each driver on this screen
  function hud(v) {
    var h = v.hud = make('div', 'hud'), q = function (c, html, in_) { var e = make('div', c, html); (in_ || h).appendChild(e); return e; };
    v.clock = q('clock plate', '<b></b><span></span>'); v.mirrorBox = q('mirror'); v.call = q('call plate', '<i></i><span></span><small></small>'); v.big = q('big'); v.speed = q('speed plate', '<b></b><span>km/h</span>'); v.list = q('trucks'); v.call.hidden = true;
    v.rows = s.trucks.map(function (t, i) {
      var b = make('button', '', icon(t.kind.id) + '<span class="gap"><span></span>' + (two || touch.matches ? '' : '<kbd>' + (i + 1) + '</kbd>') + '</span><span class="heat"><i></i></span>'); b.type = 'button'; b.addEventListener('mousedown', function (e) { e.preventDefault(); });
      b.addEventListener('pointerdown', function (e) { e.preventDefault(); hop(v, i); }); b.addEventListener('click', function (e) { if (!e.detail) hop(v, i); }); b.setAttribute('aria-label', 'Hop to ' + t.kind.name); v.list.appendChild(b);
      return { box: b, gap: b.querySelector('.gap span'), heat: b.querySelector('.heat i') };
    });
    $('huds').appendChild(h);
  }
  function layout() {
    var w = root.clientWidth, h = root.clientHeight; if (!w || !h || !D) return;
    D.size(w, h, Math.min(sharp, window.devicePixelRatio || 1)); var n = views.length, wide = w > h;
    views.forEach(function (v, i) {
      v.x = n > 1 && wide ? Math.round(i * w / 2) + (i ? 2 : 0) : 0; v.y = n > 1 && !wide ? Math.round(i * h / 2) + (i ? 2 : 0) : 0; v.w = n > 1 && wide ? Math.floor(w / 2) - 2 : w; v.h = n > 1 && !wide ? Math.floor(h / 2) - 2 : h;
      if (!v.hud) return;
      v.hud.style.cssText = 'left:' + v.x + 'px;top:' + v.y + 'px;width:' + v.w + 'px;height:' + v.h + 'px'; v.hud.classList.toggle('half', n > 1);
      // Between the clock and the buttons if there's room, or else under the row of trucks
      var tall = v.h > v.w, mw = Math.round(Math.min(330, v.w * (tall ? 0.6 : 0.27))), mh = Math.round(mw * 0.25), box = v.clock.getBoundingClientRect(), top = tall ? v.list.getBoundingClientRect().bottom - v.y + 12 : Math.max(9, box.top - v.y + 3), room2 = v.w - 2 * (box.width + 26);
      if (!tall && room2 < mw) mw = Math.max(110, room2), mh = Math.round(mw * 0.25);
      var mx = Math.round((v.w - mw) / 2); v.mirror = { x: v.x + mx, y: v.y + top, w: mw, h: mh }; v.mirrorBox.style.cssText = 'left:' + mx + 'px;top:' + top + 'px;width:' + mw + 'px;height:' + mh + 'px'; v.call.style.top = top + mh + 12 + 'px';
      if (!i) root.style.setProperty('--tip', v.y + top + mh + (v.h < 520 ? 58 : 82) + 'px');
    });
  }
  function dials() {
    if (!s) return;
    var left = s.stage.limit - (s.over === 'home' ? s.last : s.time), rear = s.trucks.reduce(function (a, t) { return t.home ? a : Math.min(a, t.s); }, 1e9), toGo = rear > 1e8 ? 0 : Math.max(0, s.road.finish - rear);
    root.classList.toggle('hurry', left < 15 && !s.over);
    views.forEach(function (v) {
      if (!v.hud) return; var t = s.trucks[v.truck], to = s.needy(v.player); v.next = to;
      text(v.clock.firstChild, minutes(Math.min(left, s.stage.limit))); text(v.clock.lastChild, s.time < 0 ? 'to get home' : !toGo ? 'all home' : 'last truck ' + (toGo >= 1000 ? (toGo / 1000).toFixed(1) + ' km' : Math.round(toGo / 10) * 10 + ' m') + ' to go');
      text(v.speed.firstChild, Math.round(t.v * 3.6));
      v.rows.forEach(function (row, i) {
        var o = s.trucks[i], gap = Math.round(o.s - t.s), mine = i === v.truck; text(row.gap, o.home ? 'Home' : mine ? (o.boil ? 'Boiled' : 'You') : o.driver >= 0 ? 'Friend' : (gap > 0 ? '+' : gap < 0 ? '−' : '') + Math.abs(gap) + ' m');
        row.heat.style.width = Math.round(o.heat * 100) + '%'; var c = (mine ? 'mine ' : '') + (i === to ? 'next ' : '') + (o.boil || o.heat > 0.78 ? 'hot ' : '') + (o.home || o.driver >= 0 && !mine ? 'in' : ''); if (row.box.className !== c) row.box.className = c;
      });
      // The next thing on the road, a few seconds ahead
      var n = null, reach = Math.max(70, t.v * 4.2); for (var i = 0; i < notes.length; i++) { var o = notes[i]; if (o.to < t.s || o.thing && o.thing.gone) continue; if (o.s - t.s < reach) n = o; break; }
      if (t.home || s.over || t.down > 0 || s.time < 0) n = null;
      if (v.note !== n) { v.note = n; v.call.hidden = !n; if (n) { v.call.children[0].innerHTML = n.icon; text(v.call.children[1], n.words); v.call.classList.toggle('hard', !!n.hard); } }
      if (n) text(v.call.lastChild, n.s > t.s + 4 ? Math.round((n.s - t.s) / 10) * 10 + ' m' : '');
      v.bigFor = Math.max(0, (v.bigFor || 0) - 1 / 60); if (!v.bigFor) text(v.big, '');
    });
  }
  function shout(words, sec) { views.forEach(function (v) { if (v.hud) { text(v.big, words); v.bigFor = sec; } }); }

  // ---------- Screens ----------

  var ROW = ['again', 'together', 'restart', 'leave', 'games'];
  // buttons: { again: 'words', ... }. The rest are hidden.
  function show(title, note, buttons, part) {
    text($('title'), title); text($('note'), note); ROW.forEach(function (id) { $(id).hidden = !buttons[id]; if (buttons[id] && id !== 'games') text($(id), buttons[id]); });
    $('room').hidden = part !== 'choose' && part !== 'lobby'; $('share').hidden = part !== 'over'; $('stages').hidden = !(state === 'menu' && open() > 1); $('table').hidden = part !== 'done'; $('keys').hidden = state !== 'menu' && state !== 'paused'; $('volume').hidden = state !== 'paused' && !peek;
    $('panel').hidden = false; $('panel').scrollTop = 0; root.classList.add('busy'); var first = ROW.filter(function (id) { return !$(id).hidden; })[0]; if (first && part !== 'choose') $(first).focus({ preventScroll: true });
  }
  function road(i) { return roads[i] || (roads[i] = ROAD.build(STAGES[i])); }
  function scenery(i) { if (scenery.on === i) { D.clear(); return; } D.stage(STAGES[i], road(i)); scenery.on = i; root.classList.toggle('dark', STAGES[i].look === 'night'); }
  // Behind the menu, the computer drives the chosen stage by itself.
  function demo(i) {
    at = i; scenery(i); s = new SIM.Sim(STAGES[i], { road: road(i) }); s.time = 0; s.trucks.forEach(function (t, n) { t.s += 60 + n * 14; t.v = 18; }); views = [{ player: 0, truck: 0 }]; $('huds').textContent = ''; notes = []; $('touch').hidden = true; root.classList.add('menu'); root.classList.remove('hurry'); $('tip').hidden = true; tips = []; tipFor = 0; owed = 0; layout();
  }
  function choices() {
    var box = $('stages'); box.textContent = '';
    STAGES.forEach(function (st, i) { var b = make('button', '', i + 1 + '<i class="' + medal(st, best(st.id)) + '"></i>'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', i === from); b.setAttribute('aria-label', 'Stage ' + (i + 1) + ', ' + st.name + (best(st.id) ? ', best ' + minutes(best(st.id), true) : '')); b.disabled = i >= open(); b.addEventListener('click', function () { from = i; demo(i); front(); box.children[i].focus({ preventScroll: true }); }); box.appendChild(b); });
  }
  function front() { choices(); var st = STAGES[from], b = best(st.id); show('Hot Seat', open() > 1 ? 'Stage ' + (from + 1) + ', ' + st.name + '. ' + st.about + (b ? '\nYour best is ' + minutes(b, true) + '.' : '') : 'Three trucks, one driver. Push one until it’s hot, then hop into the next.\nThe clock stops when the last truck is home.', { again: 'Drive', together: 'Play together', games: true }); }
  function menu(stay) {
    if (state === 'playing' || state === 'paused' || state === 'done') stats('end', 'left'); END.drop(); state = 'menu'; two = false; net = null; peek = false; SOUND.quiet(); if (!stay) from = Math.min(from, open() - 1); demo(from); front();
  }
  // A rally begins, from stage i. o: { drivers, mine: [places on this screen], late }
  function begin(i, o) {
    o = o || {}; from = i; total = 0; marks = []; homes = 0; late = !!o.late; begin.drivers = o.drivers || 1; begin.mine = o.mine || [0]; told = {}; moment = null;
    var box = document.querySelector('dialog.scores'); if (box && box.open) box.close();
    END.start({ board: late ? '' : begin.drivers > 1 ? 'hot-seat-crew' : 'hot-seat', read: function () { return total; } });
    stats('start', { level: i + 1, players: begin.drivers }, function () { return { home: homes }; }); if (net) stats('event', 'played-online', { players: o.people }); enter(i);
  }
  function trucksFor(drivers) { return Math.max(3, drivers + 1); } // Always at least one more truck than drivers, so there's always a seat to hop to
  function enter(i) {
    if (!guest()) enter.had = { total: total, homes: homes, marks: marks.slice() }; // For a friend who comes back halfway
    at = i; if (i !== from) stats('reach', { level: i + 1 }); var n = trucksFor(begin.drivers), seats = []; for (var p = 0; p < begin.drivers; p++) seats.push(p);
    scenery(i); s = new SIM.Sim(STAGES[i], { road: road(i), trucks: n, drivers: seats }); s.remote = guest(); notes = takeNotes(s); $('huds').textContent = ''; views = begin.mine.map(function (p) { return { player: p, truck: s.players[p].truck, fly: 1 }; });
    if (guest()) s.trucks.forEach(function (t) { t.remote = t.driver !== me(); }); else if (net) {
      // Friends who have left, or stepped away, are still gone in the next stage
      room.players.forEach(function (q, n) { if (n && (!q || q.gone || q.away)) s.leave(n); }); s.trucks.forEach(function (t) { t.remote = t.driver > 0; });
    }
    root.classList.remove('menu'); views.forEach(hud); tips = []; tipFor = 0; $('tip').hidden = true; endIn = 0; next = 0; $('touch').hidden = !touch.matches || two; owed = last = 0; held = {}; aimX = null; state = 'playing'; resume(); layout(); dials(); shout(STAGES[i].name, 1); if (!told.start) tip('start');
  }
  function resume() { state = 'playing'; peek = false; $('panel').hidden = true; root.classList.remove('busy'); if (!net) last = 0; canvas.focus({ preventScroll: true }); aimMouse = false; }
  // Online, the panel opens but the rally goes on: pausing mustn't stop it for everyone else.
  function pause() {
    if (state !== 'playing' || s.over || peek) return; letGo();
    if (net) { peek = true; show('Still driving', 'The rally goes on while this is open.', { again: 'Back to it', leave: 'Leave game' }); return; }
    state = 'paused'; SOUND.quiet(); show('Paused', 'Stage ' + (at + 1) + ', ' + s.stage.name + '. ' + minutes(s.stage.limit - s.time) + ' until the road closes.', { again: 'Keep driving', restart: 'Start stage over', leave: 'Menu' });
  }
  // A stage has ended, one way or the other.
  function finish() {
    var r = s.result(), st = s.stage, won = !!r.medal, was = best(st.id), record = won && (!was || r.time < was); total += r.points; homes += s.homes; marks.push(r.medal || 'closed'); SOUND.quiet(); endedAt = performance.now(); peek = false; letGo();
    if (won) { if (record) { var t = Object.assign({}, load('times', {})); t[st.id] = Math.round(r.time * 100) / 100; save('times', t); } if (at + 2 > open() && at + 1 < STAGES.length) save('stage', at + 2); }
    if (won && at + 1 < STAGES.length) {
      state = 'done'; next = net ? 15 : 0; var rows = [['', 'Last truck home', minutes(r.time, true)], ['', r.left + ' seconds to spare', '+' + r.left * SIM.POINTS.second], ['', r.clean === s.trucks.length ? 'Nobody rolled over' : r.clean + (r.clean === 1 ? ' truck' : ' trucks') + ' never rolled over', '+' + Math.round(r.clean * SIM.POINTS.clean * 3 / s.trucks.length)], [r.medal, r.medal === 'gold' ? 'Gold' : r.medal === 'silver' ? 'Silver. Gold is ' + minutes(st.gold) : 'Bronze. Silver is ' + minutes(st.silver), '+' + SIM.POINTS[r.medal]], ['', 'Score', total.toLocaleString()]], box = $('table'); box.textContent = '';
      rows.forEach(function (c) { var tr = make('tr'), a = make('td'), b = make('td'); if (c[0]) a.appendChild(make('i', c[0])); a.appendChild(document.createTextNode(c[1])); b.textContent = c[2]; tr.appendChild(a); tr.appendChild(b); box.appendChild(tr); });
      var n = STAGES[at + 1]; show('All home', (record && was ? 'That’s your best time here. ' : '') + 'Next is ' + n.name + '. ' + n.about, guest() ? { leave: 'Leave game' } : { again: 'Next stage', leave: net ? 'Leave game' : 'Menu' }, 'done'); return;
    }
    state = 'over'; if (net) room.over(); var key = begin.drivers > 1 ? 'best-crew' : 'best', b = END.best(key), top = total > b; if (top) END.keep(key, total);
    stats('end', won ? 'won' : 'lost', { home: homes }); END.show({ score: total, record: top, marks: marks.slice(), homes: homes, from: from, crew: begin.drivers });
    var out = s.trucks.length - s.homes, words = won ? 'Every stage driven, and ' + homes + ' trucks home.' : 'The road closed with ' + (out === 1 ? 'one truck' : out + ' trucks') + ' still out there.\n' + (marks.length > 1 ? 'You finished ' + (marks.length - 1) + (marks.length === 2 ? ' stage.' : ' stages.') : ['Hop to the truck furthest back, and push it.', 'A hot engine cools while the computer drives.', 'Closer trucks cool faster. Keep them together.'][Math.floor(clock) % 3]);
    show(won ? 'Rally won' : 'Road closed', words + '\nYou scored ' + total.toLocaleString() + '.' + (top ? ' That’s your best yet!' : b ? ' Your best is ' + b.toLocaleString() + '.' : '') + (guest() ? '\nWaiting for the host to start another.' : ''), net ? (room.hosting ? { again: 'Back to the crew', leave: 'Leave game' } : { leave: 'Leave game' }) : { again: won ? 'Drive again' : 'Try ' + st.name + ' again', together: two ? '' : 'Play together', leave: 'Menu' }, 'over'); if (won) SOUND.won();
  }
  // Phones get the whole screen. A mouse needs no such thing.
  function fullScreen() { if (touch.matches && root.requestFullscreen && !document.fullscreenElement) try { root.requestFullscreen().catch(function () {}); } catch (e) {} }
  function go() {
    SOUND.wake(); fullScreen(); if (state === 'paused' || peek) return resume(); if ((state === 'over' || state === 'done') && performance.now() - endedAt < 700) return;
    if (state === 'lobby') { if (room.on === 'lobby' && room.hosting) startCrew(); return; }
    if (state === 'done') { if (!guest()) forward(); return; }
    if (state === 'over' && net) { net = null; room.lobby(); return; }
    if (state === 'over') { begin(marks[marks.length - 1] === 'closed' ? at : 0, { drivers: begin.drivers, mine: begin.mine }); return; }
    if (state === 'menu') begin(from);
  }
  function forward() { enter(at + 1); if (net) net.go++; }

  // ---------- One line of radio at a time, the first time it matters ----------

  var TIPS = {
    start: ['A and D steer. It keeps itself rolling', 'Slide your left thumb to steer. It keeps itself rolling'], push: ['Hold W to push. Fast, but it heats the engine', 'Hold Push to go faster. It heats the engine'],
    hop: ['Getting hot! Press Space to hop trucks, and this one cools down', 'Getting hot! Tap Hop, and this one cools down'], last: ['The clock stops when the last truck is home. Help whoever’s behind'], elk: ['Elk! Press H to honk', 'Elk! Tap Honk'], honk: ['Press H, and your friends move over', 'Tap Honk, and your friends move over'],
    boil: ['Boiled over! Hop out while it cools'], tow: ['Tucked in behind a friend, your engine cools faster'], water: ['Water cools a hot engine'], mud: ['Mud slows everyone. Ochre minds it least'], ice: ['Ice! Steer gently, and brake before it'], roll: ['No harm done. The clock kept running, though'],
    two: ['Left: A, D, W, S, and Space hops. Right: arrows, and Enter hops']
  };
  function tip(name) { if (told[name]) return; told[name] = true; tips.push(name); if (tips.length > 3) tips.splice(1, 1); }
  function tell(dt) {
    if (tipFor > 0 && (tipFor -= dt) <= 0) $('tip').hidden = true;
    if (tipFor <= 0 && tips.length) { var n = tips.shift(), t = TIPS[n]; text($('tip'), t ? (touch.matches && t[1]) || t[0] : n); $('tip').hidden = false; tipFor = 4.2; SOUND.call(); }
  }
  function say(words) { tips.unshift(words); if (tipFor > 0.2) tipFor = 0.2; }
  function teach() {
    if (at === from && s.time > 5) tip('push'); views.forEach(function (v) {
      var t = s.trucks[v.truck]; if (t.driver !== v.player) return; if (t.heat > 0.6 && !t.home) tip(two ? 'last' : 'hop'); if (told.hopped && s.time > 20) tip('last'); if (t.tow && t.heat > 0.4 && s.time > 30) tip('tow'); if (t.ground === 'mud') tip('mud'); if (t.ground === 'ice') tip('ice');
      if (v.note && v.note.thing && v.note.thing.what === 'elk') tip('elk'); if (t.push && s.trucks.some(function (o) { return o !== t && o.driver < 0 && o.s - t.s > 3 && o.s - t.s < 11 && Math.abs(o.x - t.x) < 2; })) tip('honk');
    });
  }

  // ---------- What just happened, seen and heard ----------

  function mineIs(n) { return views.some(function (v) { return v.truck === n; }); }
  function near(n) { var t = s.trucks[n]; return views.some(function (v) { return Math.abs(s.trucks[v.truck].s - t.s) < 70; }); }
  function react() {
    s.events.splice(0).forEach(function (e) {
      var t = e.type, own = e.truck != null && mineIs(e.truck), k = e.truck != null ? s.trucks[e.truck].kind : null; if (state === 'menu' || state === 'lobby') return; D.event(s, e);
      if (t === 'count') { SOUND.count(e.n); shout(e.n || 'Go!', e.n ? 0.95 : 0.8); }
      else if (t === 'splash') { if (near(e.truck)) SOUND.splash(); if (own && s.trucks[e.truck].heat > 0.2) tip('water'); } else if (t === 'land') { if (own) SOUND.land(e.hard); }
      else if (t === 'roll') { if (near(e.truck)) SOUND.tumble(); if (own) tip('roll'); else say(k.name + ' rolled over. Back in a moment'); }
      else if (t === 'knock') { if (own) SOUND.bump(0.6); } else if (t === 'hot') { if (own) SOUND.hot(); } else if (t === 'boil') { if (near(e.truck)) SOUND.boil(); if (own) tip('boil'); } else if (t === 'cool') { if (own) SOUND.cool(); }
      else if (t === 'honk') { if (near(e.truck)) SOUND.honk(k.id); } else if (t === 'elk') SOUND.elk();
      else if (t === 'hop') { views.forEach(function (v) { if (v.player === e.player) { v.truck = e.truck; SOUND.hop(); told.hopped = true; letGo(v); } }); }
      else if (t === 'home') { homeHere++; SOUND.home(e.n); if (e.n < s.trucks.length) say(k.name + ' is home' + (s.trucks.length - e.n === 1 ? '. One to go' : '')); }
      else if (t === 'over') { endIn = e.how === 'home' ? 2.2 : 1.8; if (e.how === 'home') { shout('All home!', 2.5); SOUND.best(); } else { shout('Road closed', 2.5); SOUND.lost(); } }
    });
  }

  // ---------- Input ----------

  var held = {}, aimX = null, aimMouse = false, thumbs = {}, KEYS = { a: 'left', d: 'right', w: 'push', s: 'brake', arrowleft: 'left2', arrowright: 'right2', arrowup: 'push2', arrowdown: 'brake2' };
  function driving() { return state === 'playing' && !s.over && !peek; }
  function hop(v, n) {
    if (!driving()) return; var t = s.trucks[v.truck]; if (n == null) n = s.needy(v.player); if (n < 0 || n === v.truck) return; if (!s.free(n)) { SOUND.bump(0.2); return; }
    if (guest()) { net.hop = [++net.hops, n]; net.send = 0; } else s.hop(v.player, n);
  }
  function honk(v) { if (!driving()) return; var t = s.trucks[v.truck]; if (t.driver !== v.player) return; if (s.honk(v.truck)) t.honks = (t.honks || 0) + 1; }
  function letGo(v) { if (!v) { held = {}; thumbs = {}; aimX = null; $('steer').firstChild.style.transform = ''; ['push', 'brake'].forEach(function (k) { $('t-' + k).classList.remove('on'); }); } }
  // What each driver on this screen is asking for right now
  function drive() {
    views.forEach(function (v, i) {
      var t = s.trucks[v.truck]; if (t.driver !== v.player || t.home || t.remote) return; if (net && document.hidden) { t.input = s.mate(t, SIM.MATE); return; } var x = 0, push = false, brake = false, own = two ? (i ? ['2'] : ['']) : ['', '2'];
      own.forEach(function (n) { x += (held['right' + n] ? 1 : 0) - (held['left' + n] ? 1 : 0); push = push || held['push' + n]; brake = brake || held['brake' + n]; }); x = Math.max(-1, Math.min(1, x));
      if (!i) { if (aimX !== null) x = aimX; push = push || thumbs.push; brake = brake || thumbs.brake; if (PAD.using()) { if (Math.abs(PAD.stick.x) > 0.05) x = PAD.stick.x * Math.abs(PAD.stick.x) * 0.4 + PAD.stick.x * 0.6; push = push || PAD.down(7); brake = brake || PAD.down(6); } }
      t.input = { steer: x, push: !!push && !brake, brake: !!brake };
    });
  }
  function mute() { SOUND.mute(!SOUND.muted()); $('mute').setAttribute('aria-pressed', SOUND.muted()); }
  if (window.CONVOY_MUSIC) CONVOY_MUSIC.start({ game: 'hot-seat', muted: SOUND.muted, mute: mute, pause: pause, level: function () { return state === 'playing' ? (peek ? 0.5 : 1) : state === 'done' || state === 'over' ? 0.5 : 0; }, pace: function () { return state === 'playing' && !s.over && s.stage.limit - s.time < 20 ? 1.08 : 1; } });
  $('mute').setAttribute('aria-pressed', SOUND.muted()); ['mute', 'pause'].forEach(function (id) { $(id).addEventListener('mousedown', function (e) { e.preventDefault(); }); });
  $('mute').addEventListener('click', mute); $('pause').addEventListener('click', pause); $('again').addEventListener('click', go); $('together').addEventListener('click', function () { SOUND.wake(); if (state === 'over' && performance.now() - endedAt < 700) return; room.choose(); });
  $('restart').addEventListener('click', function () { SOUND.wake(); fullScreen(); enter(at); }); $('leave').addEventListener('click', function () { SOUND.wake(); if ((state === 'over' || state === 'done') && performance.now() - endedAt < 700) return; if (net || room.online()) { if (state === 'playing' || state === 'done') stats('end', 'left'); state = 'menu'; room.leave(); } menu(); });
  $('room').addEventListener('click', function (e) { if (e.target.closest('#host, #join button')) fullScreen(); }); canvas.addEventListener('pointerup', function () { if (state === 'playing') fullScreen(); });
  document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement) pause(); }); root.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  document.addEventListener('touchmove', function (e) { if (e.cancelable && state === 'playing' && !peek) e.preventDefault(); }, { passive: false });

  // Anywhere on the left half steers, from wherever the thumb comes down. How far it slides is how far the wheel turns.
  var thumb = null;
  canvas.addEventListener('pointerdown', function (e) { if (!driving()) return; SOUND.wake(); if (e.pointerType === 'mouse' || two || e.clientX > root.clientWidth * 0.55 || thumb) return; e.preventDefault(); thumb = { id: e.pointerId, x: e.clientX }; aimX = 0; try { canvas.setPointerCapture(e.pointerId); } catch (x) {} });
  canvas.addEventListener('pointermove', function (e) { if (!thumb || e.pointerId !== thumb.id) return; var most = Math.min(64, root.clientWidth * 0.15), d = e.clientX - thumb.x; if (Math.abs(d) > most) thumb.x = e.clientX - Math.sign(d) * most; d = Math.max(-1, Math.min(1, d / most)); aimX = Math.abs(d) < 0.06 ? 0 : d; $('steer').firstChild.style.transform = 'translateX(' + d * ($('steer').clientWidth / 2 - 38) + 'px) rotate(' + d * 70 + 'deg)'; });
  ['pointerup', 'pointercancel'].forEach(function (n) { canvas.addEventListener(n, function (e) { if (thumb && e.pointerId === thumb.id) { thumb = null; aimX = null; $('steer').firstChild.style.transform = ''; } }); });
  ['push', 'brake'].forEach(function (k) { var b = $('t-' + k); function off() { thumbs[k] = false; b.classList.remove('on'); } b.addEventListener('pointerdown', function (e) { e.preventDefault(); SOUND.wake(); thumbs[k] = true; b.classList.add('on'); try { b.setPointerCapture(e.pointerId); } catch (x) {} }); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off); });
  [['hop', hop], ['honk', honk]].forEach(function (o) { var b = $('t-' + o[0]); b.addEventListener('pointerdown', function (e) { e.preventDefault(); SOUND.wake(); if (views[0]) o[1](views[0]); }); b.addEventListener('click', function (e) { if (!e.detail && views[0]) o[1](views[0]); }); });
  [].forEach.call(document.querySelectorAll('#touch button'), function (b) { b.addEventListener('touchend', function (e) { e.preventDefault(); }); b.addEventListener('mousedown', function (e) { e.preventDefault(); }); });

  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target && e.target.tagName === 'INPUT') return; var k = e.key.toLowerCase(), v = views[0], w = views[1];
    if (k === 'm') { if (!e.repeat) mute(); return; }
    if (k === 'p' || k === 'escape') { if (e.repeat) return; if (peek && k === 'p') resume(); else if (state === 'playing') pause(); else if (state === 'paused' && k === 'p') resume(); return; }
    if (state !== 'playing' || peek) return; SOUND.wake();
    if (KEYS[k]) { e.preventDefault(); held[KEYS[k]] = true; return; } if (document.activeElement && document.activeElement.closest('button') && (k === ' ' || k === 'enter')) canvas.focus({ preventScroll: true });
    if (k === ' ') { e.preventDefault(); if (!e.repeat) hop(v); } else if (k === 'enter') { e.preventDefault(); if (!e.repeat) hop(w || v); } else if (k === 'h' || k === 'q') { if (!e.repeat) honk(v); } else if (k === '/' || k === 'shift') { if (!e.repeat) honk(w || v); if (k === '/') e.preventDefault(); } else if (!two && k >= '1' && k <= '5') { if (!e.repeat && +k <= s.trucks.length) hop(v, +k - 1); }
  });
  window.addEventListener('keyup', function (e) { var k = KEYS[e.key.toLowerCase()]; if (k) held[k] = false; }); window.addEventListener('blur', function () { letGo(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) { if (!net) pause(); letGo(); SOUND.quiet(); } else last = 0; });
  window.addEventListener('resize', layout); if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  PAD.start({
    choices: function () { return driving() ? null : [].filter.call($('panel').querySelectorAll('button, a'), function (b) { return !b.disabled && b.getClientRects().length; }); }, first: function () { return ROW.map($).filter(function (b) { return !b.hidden; })[0]; }, lost: pause,
    press: function (i) { SOUND.wake(); if (i === 9) { if (state === 'playing' && !peek) pause(); else if (state === 'paused' || peek) resume(); return true; } if (i === 8) { mute(); return true; } if (i === 1 && (state === 'paused' || peek)) { resume(); return true; } if (!driving()) return false; if (i === 0) hop(views[0]); if (i === 2 || i === 1) honk(views[0]); if (i === 14 || i === 15) return true; return i < 6; }
  });

  // ---------- The end screen, and playing together ----------

  var SQUARE = { gold: '🥇', silver: '🥈', bronze: '🥉', closed: '⬛' };
  END = window.CONVOY_END.create({
    name: 'Hot Seat', folder: 'hot-seat', icon: '🏁', box: $('share'),
    lines: function (run) { var done = run.marks.filter(function (m) { return m !== 'closed'; }).length; return [done + ' of ' + (STAGES.length - run.from) + ' stages, ' + run.homes + ' trucks home' + (run.crew > 1 ? ', ' + run.crew + ' drivers' : ''), run.marks.map(function (m) { return SQUARE[m]; }).join('')]; },
    marks: function (run) { return run.marks.map(function (m) { return { gold: '#E0A23A', silver: '#8FA3AB', bronze: '#A9672F', closed: '#66737C' }[m]; }); }, scene: photo
  });
  // The picture is of the moment the trucks were closest together, or somebody was flying.
  function watch(dt) {
    if ((lookIn -= dt) > 0 || s.time < 4 || s.over) return; lookIn = 0.4; var t = s.trucks[views[0].truck], close = s.trucks.filter(function (o) { return o !== t && !o.down && o.s > t.s && o.s - t.s < 45; }).length, good = close * 3 + (t.air > 0.2 ? 3 : 0) + (Math.abs(t.slip) > 0.15 ? 1 : 0) + at * 0.2;
    if (t.down <= 0 && (!moment || good >= moment.good)) moment = { good: good, stage: at, truck: t.i, trucks: s.trucks.length, time: s.time, rows: CREW.pack(s).k, gone: s.things.filter(function (o) { return o.gone; }).map(function (o) { return o.i; }) };
  }
  function photo() {
    var i = moment ? moment.stage : at, p = new SIM.Sim(STAGES[i], { road: road(i), trucks: moment ? moment.trucks : s.trucks.length }), was = scenery.on; if (moment) { p.time = moment.time; p.trucks.forEach(function (t, n) { var a = moment.rows[n]; t.s = a[0]; t.x = a[1]; t.y = a[2]; t.v = a[4]; t.head = a[5]; t.steer = a[7]; t.air = a[10]; }); moment.gone.forEach(function (n) { p.things[n].gone = 0.01; }); }
    // On the way past, dust from now would hang in the wrong place
    if (was !== i) { D.stage(STAGES[i], road(i)); scenery.on = i; } else D.clear(); for (var n = 0; n < 40; n++) D.tick(p, 1 / 60, true); var c = D.photo(p, { truck: moment ? moment.truck : 0 }, 1200, 490); if (was !== i) scenery(was); D.clear(); layout(); return c;
  }
  function here() { two = true; net = null; begin(from, { drivers: 2, mine: [0, 1] }); told.push = told.start = true; tips = []; tip('two'); }

  room = window.CONVOY_ROOM({
    game: 'hot-seat', name: 'Hot Seat', version: 1, most: 4, box: $('room'), colors: COLORS, place: 'seat', here: function () { SOUND.wake(); here(); },
    show: function (v) { SOUND.wake(); if (state === 'playing' || state === 'paused' || state === 'done') stats('end', 'left'); END.drop(); net = null; two = false; peek = false; if (state !== 'lobby' && state !== 'menu') demo(at); state = 'lobby'; SOUND.quiet(); show(v.title, v.part === 'lobby' && room.hosting ? v.note + '\nYou’ll start with ' + STAGES[from].name + '.' : v.note, { again: v.start && 'Start', leave: v.back }, v.part || 'room'); },
    joined: function () { SOUND.call(); },
    took: function (n, back) { s.enter(n); own(); net.heard[n] = 0; say(back ? 'Your friend is back' : 'A friend has joined'); net.send = 0; }, left: function (n) { s.leave(n); own(); say('A friend left. The computer has their truck'); }, away: function (n, is) { if (is) s.leave(n); else s.enter(n); own(); },
    hostAway: function () { say('The host has stepped away'); }, background: function (dt) { if (state === 'playing') advance(dt); else if (state === 'done') wait(dt); wire(dt); }, message: function (n, m) { if (n >= 0) fromGuest(n, m); else if (m.t === 's') fromHost(m); }
  });
  // For Trail Crew's campsites: how many trucks this visit has brought home
  room.hook({ view: '#view', begin: function () { homeHere = 0; }, progress: function () { return homeHere; } });

  function own() { if (net && room.hosting && s) s.trucks.forEach(function (t) { var was = t.remote; t.remote = t.driver > 0; if (was && !t.remote) t.net = null; }); } // The host drives whatever no guest is driving
  function startCrew() { var players = room.start(); net = { send: 0, go: 1, hops: 0, heard: players.map(function () { return 0; }) }; begin(from, { drivers: players.length, mine: [0], people: players.length }); players.forEach(function (p, i) { if (i && (!p || p.away)) s.leave(i); }); own(); }
  function fromGuest(n, m) {
    if (m.t !== 'me' || m.run !== room.run || !net || m.go !== net.go || !s || !s.players[n]) return; if (s.players[n].away) s.enter(n);
    var h = m.hop; if (Array.isArray(h) && h[0] > net.heard[n]) { net.heard[n] = CREW.int(h[0], 0, 1e6); s.players[n].hop = 0; s.hop(n, CREW.int(h[1], 0, 4)); own(); net.send = 0; return; }
    if (state === 'playing') CREW.heard(s, n, m);
  }
  function fromHost(m) {
    var stage = CREW.int(m.stage, 0, STAGES.length - 1), go = CREW.int(m.go, 1, 1e6), drivers = CREW.int(m.drivers, 1, 4), you = CREW.int(m.you, 0, 3);
    if (m.run !== room.run) { // The first news of a rally starts it, so there's no one message to miss
      if (you >= drivers || !Array.isArray(m.k) || m.done) return; room.run = m.run; room.playing(you); net = { send: 0, go: go, hops: CREW.int(m.hops, 0, 1e6), heard: [] }; begin(stage, { drivers: drivers, mine: [you], people: CREW.int(m.people, 1, 4), late: m.time > 15 || CREW.int(m.from, 0, 9) !== stage }); from = CREW.int(m.from, 0, stage); var had = m.had || {}; total = CREW.int(had.total, 0, 1e6); homes = CREW.int(had.homes, 0, 99); marks = (Array.isArray(had.marks) ? had.marks : []).slice(0, 6).filter(function (k) { return ['gold', 'silver', 'bronze'].indexOf(k) >= 0; });
    } else if (go !== net.go) { if (state === 'over' || go < net.go) return; if (state === 'playing') finish(); net.go = go; enter(stage); }
    if (state !== 'playing' || !net) return; CREW.take(s, m, me());
  }
  // Every frame: what goes over the wire
  function wire(dt) {
    if (!net || !s || (net.send -= dt) > 0) return; net.send = state === 'playing' ? 1 / 15 : 0.5;
    if (guest()) { if (state === 'playing') { var o = CREW.mine(s, me()); o.t = 'me'; o.run = room.run; o.go = net.go; o.hop = net.hop; room.send(o); } return; }
    var all = CREW.pack(s); all.t = 's'; all.run = room.run; all.go = net.go; all.stage = at; all.from = from; all.had = enter.had; all.drivers = begin.drivers; all.people = room.seats.length; all.done = state === 'over' ? 1 : 0; s.players.forEach(function (_, n) { if (n) { all.you = n; all.hops = net.heard[n]; room.tell(n, all); } });
  }

  // ---------- Frames ----------

  function frame(now) {
    requestAnimationFrame(frame); var dt = last ? Math.min(net ? 0.5 : 0.1, (now - last) / 1000) : 0; last = now; clock += dt;
    if (state === 'playing') advance(dt); else if (state === 'done') wait(dt); else if (state === 'menu' || state === 'lobby') play(dt);
    room.beat(dt); wire(dt); views.forEach(function (v) { if (s.players[v.player]) v.truck = s.players[v.player].truck; });
    if (state !== 'paused' || layout.stale) between(owed / SIM.STEP, function () { D.draw(s, views, { calm: still.matches, time: s.time, dt: dt }); views.forEach(function (v) { if (v.mirrorBox && v.mirrorBox.hidden === !!v.inside) v.mirrorBox.hidden = !v.inside; }); }); measure(dt);
  }
  // Steps and frames don't line up, so what's drawn is part of the way from the last step to this one. Otherwise the road judders.
  var LERP = ['s', 'x', 'y', 'head'];
  function between(k, paint) {
    var T = s.trucks, now = T.map(function (t) { return LERP.map(function (c) { return t[c]; }); }); T.forEach(function (t) { if (t.old && Math.abs(t.old[0] - t.s) < 3 && Math.abs(t.old[1] - t.x) < 1) LERP.forEach(function (c, i) { t[c] = t.old[i] + (t[c] - t.old[i]) * k; }); });
    try { paint(); } finally { T.forEach(function (t, n) { LERP.forEach(function (c, i) { t[c] = now[n][i]; }); }); }
  }
  function step() { s.trucks.forEach(function (t) { t.old = [t.s, t.x, t.y, t.head]; }); s.step(); if (net) CREW.coast(s); }
  function play(dt) { owed += dt; while (owed >= SIM.STEP) { owed -= SIM.STEP; var t = s.trucks[views[0].truck]; t.input = s.mate(t, DEMO); step(); s.events.length = 0; } if (s.time > 45 || s.over) { var i = at; demo(i); } D.tick(s, dt, still.matches); }
  function advance(dt) {
    owed += dt; drive(); var n = 0; while (owed >= SIM.STEP && n++ < 60) { owed -= SIM.STEP; step(); react(); } if (n >= 60) owed = 0;
    D.tick(s, dt, still.matches); dials(); tell(dt); teach(); watch(dt);
    // When your truck is home, you're straight into the one that needs you
    views.forEach(function (v) { var t = s.trucks[v.truck]; if (t.home && !s.over && s.time - t.home > 1.1) { v.idle = (v.idle || 0) - dt; if (v.idle <= 0) { v.idle = 0.5; var to = s.needy(v.player); if (to >= 0) hop(v, to); } } });
    var t = s.trucks[views[0].truck], close = s.trucks.reduce(function (a, o) { return o === t ? a : Math.max(a, 1 - Math.abs(o.s - t.s) / 40); }, 0);
    SOUND.frame({ speed: t.v / t.kind.cruise, push: t.push, heat: t.heat, boiling: !!t.boil, slip: Math.min(1, Math.abs(t.slip) * 3), ground: t.ground === 'rock' ? 'gravel' : t.ground, air: t.air > 0, truck: t.kind.id, near: Math.max(0, close), wind: Math.min(1, t.v / 36) }, dt);
    if (endIn > 0 && (endIn -= dt) <= 0) finish();
  }
  // Between stages. Online, nobody waits long for the host.
  function wait(dt) { D.tick(s, dt, still.matches); owed += dt; while (owed >= SIM.STEP) { owed -= SIM.STEP; step(); s.events.length = 0; } if (next > 0 && room.hosting && (next -= dt) <= 0) forward(); else if (next > 0 && net && room.hosting) text($('again'), 'Next stage (' + Math.ceil(next) + ')'); }
  // A phone that can't keep up draws fewer pixels.
  var slow = 0;
  function measure(dt) { if (!dt || dt > 0.09 || document.hidden) return; fps += (1 / dt - fps) * 0.03; if (fps < 44 && state === 'playing') { if ((slow += dt) > 2.5 && sharp > 1) { sharp = Math.max(1, sharp - 0.35); slow = 0; fps = 60; layout(); } } else slow = 0; }

  var byHand = drive;
  window.HOT_GAME = { sim: function () { return s; }, state: function () { return state; }, room: room, net: function () { return net; }, views: function () { return views; }, stage: function () { return at; }, total: function () { return total; }, fps: function () { return fps; }, draw: D, hop: function (n) { hop(views[0], n); }, begin: begin, enter: enter, drive: function (how) { drive = how ? function () { views.forEach(function (v) { var t = s.trucks[v.truck]; if (!t.home && !t.remote && t.driver === v.player) { t.input = s.mate(t, how); if (t.heat > 0.88 || t.boil) hop(v); } }); } : byHand; }, advance: function (sec) { for (var i = 0; i < sec * 60 && state === 'playing'; i++) advance(1 / 60); } };
  if (!D) { // Very old devices, and browsers with graphics turned off
    state = 'none'; show('Hot Seat', 'This game draws in 3D, and this browser can’t right now. Turning on graphics acceleration in its settings may help. The other games don’t need it.', { games: true }); $('keys').hidden = true; root.classList.add('menu'); return;
  }
  from = open() - 1; menu(true); requestAnimationFrame(frame); room.enter();
})();
