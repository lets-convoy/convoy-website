// No Way Back: input, screens and the frame loop. The rules are in sim.js, the pictures in draw.js.
(function () {
  'use strict';
  var SIM = window.HOT_SIM, ROAD = window.CONVOY_ROAD, STAGES = window.HOT_STAGES.slice(), CIRCUITS = window.HOT_CIRCUITS.slice(), DAY = window.HOT_DAILY, LOOKS = window.HOT_LAND.LOOKS, SOUND = window.HOT_SOUND, SCORES = window.CONVOY_SCORES, PAD = window.CONVOY_PAD, CREW = window.HOT_CREW, $ = function (id) { return document.getElementById(id); };
  // The campaign: 20 stages, each a race of its own, after all the usual stages and circuits. PLAIN and CYCLE: how many usual ones there are. PATH: the campaign's stages in order, with the leg each is on
  var PLAIN = STAGES.length, CYCLE = CIRCUITS.length, LEGS = (window.HOT_CAMPAIGN || { legs: [] }).legs, PATH = [];
  LEGS.forEach(function (leg, l) { leg.stages.forEach(function (id) { var st = window.HOT_CAMPAIGN.stages.filter(function (s) { return s.id === id; })[0]; CIRCUITS.push({ id: id, camp: true, name: st.name, about: st.about, stages: [id], real: st.trail }); PATH.push({ id: id, name: st.name, leg: l }); STAGES.push(st); }); });
  var root = $('game'), canvas = $('view'), touch = window.matchMedia('(hover: none) and (pointer: coarse)'), still = window.matchMedia('(prefers-reduced-motion: reduce)');
  // In Trail Crew's frame the picture has to stay readable after it's drawn, because Trail Crew photographs it.
  var D = window.HOT_DRAW.create(canvas, { keep: /[?&]crew=/.test(location.search) }), trip = window.HOT_TRIP && window.HOT_TRIP(D, $('trip')), END = null, room = null, line = null, roads = {};
  // state: 'menu', 'lobby', 'loading', 'playing', 'paused', 'done' between stages, or 'over'
  // round: the circuit being raced. order: its stages, by number. leg: how far into it we are, from 0. at: the stage being driven. got: the points everyone earned, a list for each leg, and homes: their times. net: playing online, or null. kinds: which truck each racer has, people first
  var PLAYER = null, film = null; // Watching replays, and the recording of the race being driven
  var s = null, state = 'menu', at = 0, round = 0, order = [], leg = 0, got = {}, homes = {}, times = {}, kinds = [0, 1, 2, 3, 4], paints = [0, 1, 2, 3, 4], coats = [0, 0, 0, 0, 0], homeHere = 0, two = false, net = null, peek = false, views = [], notes = [], last = 0, owed = 0, clock = 0, endIn = 0, endedAt = 0, next = 0, moment = null, lookIn = 0, tips = [], told = {}, tipFor = 0, fps = 60, sharp = 2;
  // The first five are the colors the five vehicles are known by, in the same order. Racers go by their color.
  var PAINTS = [['Rust', '#A9672F'], ['Slate', '#3C5361'], ['Ochre', '#E0A23A'], ['Mist', '#8FA3AB'], ['Sage', '#6F8F72'], ['Cream', '#EAD9B4'], ['Lake', '#5F8FA6'], ['Night', '#22333F']];
  // What the paint is like. The second word is what look/gl.js calls it
  var FINISHES = [['Matte', ''], ['Gloss', 'gloss'], ['Metallic', 'metallic'], ['Brushed', 'brushed'], ['Muddy', 'muddy']];
  var NTH = ['', '1st', '2nd', '3rd', '4th', '5th'];

  // Anonymous counts, to learn where people stop. See the README.
  function stats(what, a, b) { var c = window.CONVOY_STATS; if (c && c[what]) c[what](a, b); }
  function text(el, v) { if (el.textContent !== String(v)) el.textContent = v; }
  // Saved things live in memory too, because storage can be blocked
  var memory = {};
  // Saved under the game's first name, Hot Seat, so nobody loses their bests
  function load(k, or) { if (k in memory) return memory[k]; try { var v = JSON.parse(localStorage.getItem('hot-seat-' + k)); if (v !== null) return (memory[k] = v); } catch (e) {} return or; }
  function save(k, v) { memory[k] = v; try { localStorage.setItem('hot-seat-' + k, JSON.stringify(v)); } catch (e) {} }
  function mine() { return Math.max(0, Math.min(4, +load('truck', 0) || 0)); } // The truck you picked
  function color() { var c = load('paint', null); return c === null ? mine() : Math.max(0, Math.min(PAINTS.length - 1, +c || 0)); }
  function gloss() { return Math.max(0, Math.min(FINISHES.length - 1, Math.floor(+load('finish', 0)) || 0)); }
  function wear(list) { coats = list || [gloss(), 0, 0, 0, 0]; D.coats(coats.map(function (c) { return FINISHES[c][1]; })); }
  function best(id) { var t = load('race-times', {}); return t && t[id] > 0 ? t[id] : 0; }
  // A race is one circuit: three or four stages in a row, with one overall place. It can start on any of them, and goes round.
  function number(id) { for (var i = 0; i < STAGES.length; i++) if (STAGES[i].id === id) return i; return 0; }
  function circuit(n, first) { round = n; order = CIRCUITS[n].stages.map(number); var k = Math.max(0, order.indexOf(first)); order = order.slice(k).concat(order.slice(0, k)); }
  function allBest(n) { var c = CIRCUITS[n == null ? round : n], t = load('circuit-times', {}); return c.date ? kept(c.date).best / 100 : c.camp ? best(c.id) : t && t[c.id] > 0 ? t[c.id] : 0; }

  // ---------- Today's race ----------

  // A day's circuit goes after all the others, and its four stages after theirs. There's only ever one day here at a time.
  // tab: which start screen: '' the usual one, 'day' one day's race, 'past' the list of days, 'campaign' its list of stages, or 'stage' one of those. camp: that stage, from 0. day: the one that's picked. fresh: what today was when the screen was drawn
  // daily: null, or the day's race being driven: { date, n: which try this is, or 0, counts: whether a time is kept }. seen: the circuit the host has picked, or -1
  var FIXED = STAGES.length, DAILY = CIRCUITS.length, TRIES = 3, tab = '', camp = 0, day = '', fresh = '', daily = null, seen = -1;
  function setDay(date) {
    if (CIRCUITS[DAILY] && CIRCUITS[DAILY].date === date) return; var c = DAY.circuit(date); if (scenery.on >= FIXED) scenery.on = -1;
    c.stages.forEach(function (st, i) { STAGES[FIXED + i] = st; delete roads[FIXED + i]; }); CIRCUITS[DAILY] = { id: c.id, date: date, name: when(date), stages: c.stages.map(function (st) { return st.id; }) };
  }
  // 'Tue, Jan 5', or 'Jan 5' if it's short. The year only shows when it isn't this one, or when asked for
  function when(date, short) { var o = { timeZone: 'UTC', month: 'short', day: 'numeric' }; if (!short) o.weekday = 'short'; if (short === 'year' || date.slice(0, 4) !== DAY.today().slice(0, 4)) o.year = 'numeric'; return new Date(date + 'T00:00:00Z').toLocaleDateString('en-US', o); }
  // What this browser remembers of a day. n: tries used. best: in hundredths, and the try and vehicle that did it. done: got to the end of it, which is when friends can join in
  function kept(date) { var all = load('days', {}), d = all && all[date] || {}; return { n: Math.max(0, Math.min(TRIES, d.n | 0)), best: d.best > 0 ? +d.best : 0, on: d.on | 0, by: d.by | 0, done: d.done === true }; }
  function keep(date, what) { var all = Object.assign({}, load('days', {})); all[date] = Object.assign(kept(date), what); save('days', all); }
  // Your best run of a day's race is driven again beside you, by a pale truck. trail: where you've been on this stage, five
  // times a second, four whole numbers each. trails: every stage of this run. Only the last week's are kept, because they're big.
  var EACH = 0.2, trail = [], trails = [];
  function alone() { return !!daily && !net && begin.players === 1; }
  function best4() { var g = state !== 'replay' && alone() && (load('ghosts', {}) || {})[daily.date]; return g && SIM.TRUCKS[g.by] && Array.isArray(g.legs) && Array.isArray(g.legs[leg]) && g.homes ? g : null; }
  function trace() {
    var t = s.trucks[0]; if (s.link || !alone() || s.time < trail.length / 4 * EACH || t.home || t.out) return;
    trail.push(Math.round(t.s * 10), Math.round(t.x * 100), Math.round((t.y - s.road.get('y', t.s)) * 100), Math.round(t.head * 100));
  }
  function ghost(time) {
    var g = !s.link && best4(), i = Math.max(0, time) / EACH, n = Math.floor(i) * 4, k = i % 1, a = g && g.legs[leg]; if (!g || !(n + 7 < a.length)) return null;
    function mix(j, by) { return ((+a[n + j] || 0) * (1 - k) + (+a[n + 4 + j] || 0) * k) / by; } return { kind: SIM.TRUCKS[g.by].id, s: mix(0, 10), x: mix(1, 100), up: mix(2, 100), head: mix(3, 100) };
  }
  function remember() { var all = Object.assign({}, load('ghosts', {})); delete all[daily.date]; all[daily.date] = { by: kinds[0], homes: Object.keys(homes).map(function (k) { return homes[k][0]; }), legs: trails.slice() }; Object.keys(all).slice(0, -7).forEach(function (d) { delete all[d]; }); save('ghosts', all); }
  // How this stage went beside your best run
  function versus(home) { var g = best4(), d = g && home ? hundredths(home) - g.homes[leg] : NaN; return !isFinite(d) ? '' : d ? ' That’s ' + (Math.abs(d) / 100).toFixed(2) + ' seconds ' + (d < 0 ? 'quicker' : 'slower') + ' than on your best run.' : ' That’s the same as on your best run.'; }
  function left(date) { return date === DAY.today() ? TRIES - kept(date).n : 0; }
  function shared(date) { var k = kept(date); return k.done || k.n >= TRIES; } // Racing friends on it is for people who've had their go
  function tries(n) { return n === 1 ? '1 try left' : (n || 'No') + ' tries left'; }
  // From the start line of the first stage to now, as the table counts it
  function elapsed() { var t = s.trucks[0], a = 0; for (var k = 0; k < leg; k++) a += times[k] ? times[k].t : 0; return a + (s.link ? times[leg].t : hundredths(t.home || s.time)); }
  // Back to whatever the start screen was on
  function turn() { if (tab === 'campaign' || tab === 'stage') circuit(CYCLE + camp); else if (tab) { setDay(day); circuit(DAILY); } else circuit(Math.max(0, window.HOT_CIRCUITS.map(function (c) { return c.id; }).indexOf(load('circuit', '')))); demo(order[0]); }
  function toDay(date) { tab = 'day'; day = date; turn(); front(); }
  // From the start screen. If midnight has passed since it was drawn, the race they were looking at isn't today's any more, so show them the new one.
  function set() { if (tab === 'day' && day === fresh && fresh !== DAY.today()) toDay(DAY.today()); else begin(order[0]); }
  function dayFront() {
    var now = day === fresh, some = left(day); choices();
    show(now ? 'Today’s race' : 'Past race', now ? 'Four new stages every day, and three tries at them.' : 'Its high scores are closed, but you can still beat your own time.', { again: now && !some ? 'Drive for fun' : 'Race', together: shared(day) && 'Race friends', past: true, best: SCORES && SCORES.look && window.CONVOY_SERVER.on, leave: 'Back' });
  }
  function pastFront(from) {
    var box = $('days'), n = DAY.count(fresh), first = DAY.count(DAY.FIRST), i = from || n, to = Math.max(first, i - 59); if (!from) box.textContent = '';
    for (; i >= to; i--) (function (date) {
      var k = kept(date), b = make('button', 'quiet'); b.type = 'button'; [['b', date === fresh ? 'Today' : when(date, 'short')], ['span', k.best ? minutes(k.best / 100, true) + (k.on ? ', try ' + k.on : '') : k.done || k.n ? 'No time yet' : '']].forEach(function (x) { var e = make(x[0]); e.textContent = x[1]; b.appendChild(e); });
      b.addEventListener('click', function () { toDay(date); }); box.appendChild(b);
    })(DAY.date(i));
    if (i >= first) { var more = make('button', 'quiet', 'Earlier'); more.type = 'button'; more.addEventListener('click', function () { var at = box.children.length - 1; more.remove(); pastFront(i); box.children[at].focus(); }); box.appendChild(more); }
    if (from) return; show('Past days', '', { leave: 'Back' }); list('Past days', box.firstChild);
  }
  // A screen that's only a long list
  function list(label, on) { var box = $('days'); $('pick').hidden = $('paint').hidden = $('traits').hidden = $('stages').hidden = $('keys').hidden = true; box.hidden = false; box.setAttribute('aria-label', label); $('panel').classList.add('past'); box.scrollTop = Math.max(0, on.offsetTop - box.offsetTop - box.clientHeight / 2); on.focus({ preventScroll: true }); }

  // ---------- The campaign ----------

  // Getting home on a stage, in any place, opens the next one. Saved: your best place on each, by the stage's name.
  function placed(k) { var all = load('campaign', {}); return Math.max(0, Math.min(5, (all && all[PATH[k].id]) | 0)); }
  function open(k) { return !!PATH[k] && (!k || placed(k - 1) > 0 || placed(k) > 0); }
  function onward() { for (var k = 0; k < PATH.length; k++) if (!placed(k)) return k; return 0; } // The first one that's still to do
  function toCamp(k) { tab = 'stage'; camp = k; turn(); front(); }
  function campWords(k) { return placed(k) ? 'Best: ' + NTH[placed(k)] + (best(PATH[k].id) ? ', ' + minutes(best(PATH[k].id), true) : '') : 'Get home to open the next one'; }
  function stageFront() { var leg = LEGS[PATH[camp].leg]; choices(); show(leg.name, 'Stage ' + (camp + 1) + ' of ' + PATH.length + '. ' + leg.grade + '.', { again: 'Race', leave: 'Back' }); }
  function campFront() {
    var box = $('days'), now = null; box.textContent = '';
    PATH.forEach(function (st, k) {
      if (!k || PATH[k - 1].leg !== st.leg) { var h = make('h2'); [['b', LEGS[st.leg].name], ['span', LEGS[st.leg].grade]].forEach(function (x) { var e = make(x[0]); e.textContent = x[1]; h.appendChild(e); }); box.appendChild(h); }
      var b = make('button', 'quiet'), on = open(k); b.type = 'button'; b.disabled = !on; if (!on) b.setAttribute('aria-label', (k + 1) + '. ' + st.name + '. Locked');
      [['b', (k + 1) + '. ' + st.name], ['span', placed(k) ? NTH[placed(k)] : '']].forEach(function (x) { var e = make(x[0]); e.textContent = x[1]; b.appendChild(e); });
      if (!on) b.lastChild.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="3"/><rect x="4" y="11" width="16" height="10" rx="2.5" fill="currentColor"/></svg>';
      b.addEventListener('click', function () { toCamp(k); }); box.appendChild(b); if (k === camp) now = b;
    });
    var n = PATH.filter(function (_, k) { return placed(k); }).length; show('Campaign', n === PATH.length ? 'All ' + n + ' stages done. Now win them all.' : n ? n + ' of ' + PATH.length + ' stages done.' : 'Twenty stages, each a bit worse than the last.', { leave: 'Back' }); list('Campaign stages', now);
  }
  // What the campaign's end screen says about what comes next. first: they'd never got home on it before
  function campEnd(k, home, first) {
    if (!home) return '\nGet home in any place to open the next stage.'; var n = PATH[k + 1], all = PATH.every(function (_, i) { return placed(i); });
    if (!n) return first && all ? '\nThat was the last one. You’ve driven the whole campaign!' : ''; return '\n' + (n.leg !== PATH[k].leg ? (first ? LEGS[PATH[k].leg].name + ' is done. ' : '') + 'Next is ' + LEGS[n.leg].name + ', and it’s harder.' : 'Next is ' + n.name + '.');
  }

  // Everyone's points so far. Every screen that shows a score gets it from here.
  function score(n) { return Object.keys(got).reduce(function (a, k) { return a + got[k][n]; }, 0); }
  function standings() { return kinds.map(function (_, n) { return n; }).sort(function (a, b) { return score(b) - score(a) || a - b; }); }
  function minutes(t, fine) { t = Math.max(0, t); if (fine) t = hundredths(t) / 100; var m = Math.floor(t / 60), r = t - m * 60; return m + ':' + (r < 10 ? '0' : '') + (fine ? r.toFixed(2) : Math.floor(r)); } // Fine is to the hundredth, as on the high score tables
  function tenths(t) { t = Math.floor(Math.max(0, t) * 10 + 1e-6); var r = t % 600; return Math.floor(t / 600) + ':' + (r < 100 ? '0' : '') + Math.floor(r / 10) + '.' + r % 10; } // For the clock while driving
  // Each stage has its own high score table, of times. It listens from the start line, and only ever for the stage being driven.
  function hundredths(t) { return Math.max(0, Math.floor(t * 100 + 1e-6)); }
  function timed(sim) { if (!SCORES || daily) return; if (two || net && net.helped || racing()) { SCORES.drop(); return; } SCORES.start({ board: 'no-way-back-' + sim.stage.id, time: true, auto: true, with: SIM.TRUCKS[kinds[my()]].name, read: function () { return hundredths(sim.trucks[my()].home || sim.time); } }); }
  function racing() { return !!CIRCUITS[round].camp; } // On a campaign stage
  function guest() { return !!net && !room.hosting; }
  function my() { return net ? net.me : 0; } // The truck driven here. With two on one keyboard, the left one's
  function named(n) { return net && room && room.initials(n) || PAINTS[paints[n]][0]; }

  // Miles or kilometers, for the speed and every distance. Remembered.
  function miles() { return load('units', 'mph') !== 'kmh'; }
  function speed(v) { return Math.round(v * (miles() ? 2.23694 : 3.6)); }
  function short(m, to) { return miles() ? Math.round(m * 3.28084 / (to * 4)) * to * 4 + ' ft' : Math.round(m / to) * to + ' m'; }
  function long(m) { return m >= (miles() ? 320 : 1000) ? (m / (miles() ? 1609.34 : 1000)).toFixed(1) + (miles() ? ' mi' : ' km') : short(m, 10); }
  function units() { text($('units'), miles() ? 'Units: mph' : 'Units: km/h'); text($('engines'), 'Engines: ' + SOUND.engines()); text($('initials'), 'Initials: ' + (SCORES && SCORES.initials() || 'off')); }

  // ---------- The screen ----------

  function make(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  // Small side views of the trucks, traced from the logo
  var SHAPES = {
    rust: 'M2-62 5-94Q5-97 9-97H94L103-66 148-62V-30H-4V-40H2Z|M13-90H58V-68H11ZM66-90H89L96-68H66Z|34|130', slate: 'M0-62 5-92H86V-95H146L156-66 204-62V-42H216V-30H-5V-40H0Z|M14-86H44V-69H11ZM49-86H79V-69H49ZM93-88H114V-67H93ZM119-88H141L148-67H119Z|42|180', ochre: 'M0-62H84L87-88Q88-92 92-92H124Q128-92 130-89L148-63 188-58Q196-56 197-48V-22H-4V-31H0Z|M93-86H105V-64H91ZM109-86H123L138-64H109Z|42|160',
    mist: 'M0-60 3-98H98L108-64 146-60V-28H-4V-40H0Z|M12-91H52V-68H10ZM60-91H92L100-68H60Z|34|126', sage: 'M0-40 4-98Q4-102 10-102H138L166-62 178-56V-28H-4Z|M14-94H58V-70H12ZM66-94H100V-70H66ZM108-94H134L150-70H108Z|40|146'
  };
  function icon(id, tint) { var classic = id === 'ochre' && (tint == null || tint === 2), p = SHAPES[id].split('|'), w = +p[3] + 40, body = classic ? '#22333F' : PAINTS[tint][1]; return '<svg viewBox="-14 -108 ' + (w + 16) + ' 112" aria-hidden="true"><path d="' + p[0] + '" fill="' + body + '" stroke="#FBF6EA" stroke-width="7" stroke-linejoin="round" paint-order="stroke"/>' + (id === 'ochre' ? '<path d="M4-104H80V-86H4Z" fill="#E0A23A"/>' : '') + '<path d="' + p[1] + '" fill="#FBF6EA"/>' + [p[2], p[3]].map(function (x) { return '<circle cx="' + x + '" cy="-22" r="25" fill="#111B22" stroke="#FBF6EA" stroke-width="4"/><circle cx="' + x + '" cy="-22" r="10" fill="#FBF6EA"/>'; }).join('') + '</svg>'; }
  function arrow(tight, way) {
    // From a hairpin to barely a bend
    var d = [0, 'M12 34V16a8 8 0 0 1 16 0v9', 'M12 34V20a8 8 0 0 1 8-8h8', 'M13 34V24L25 11', 'M15 34V22L24 8', 'M17 34V20L23 6', 'M20 34V6'][tight], h = [0, 'M22 21l6 7 6-7', 'M23 6l7 6-7 6', 'M16 10l10 0 0 10', 'M16 9l9-3 2 9', 'M16 10l8-5 4 8', 'M13 13l7-8 7 8'][tight];
    return '<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' + (way < 0 ? ' style="transform:scaleX(-1)"' : '') + '><path d="' + d + '"/><path d="' + h + '"/></svg>';
  }
  var SIGNS = {
    flag: '<path d="M9 5V36M9 7H33L27 14 33 21H9" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>',
    fall: '<path d="M12 4 5 36M28 4 35 36M21 5l-5 9 7 6-6 8 5 8" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>',
    rock: '<path d="M6 32 11 16 22 8 33 17 35 32Z" fill="currentColor"/>', log: '<path d="M3 14H27v14H3Z" fill="currentColor"/><circle cx="30" cy="21" r="7" fill="none" stroke="currentColor" stroke-width="3.5"/>', elk: '<path d="M16 21Q7 18 6 4M8 13 2 9M24 21Q33 18 34 4M32 13l6-4M13 18 14 6M27 18 26 6" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/><path d="M14 20H26L24 34q-4 4-8 0Z" fill="currentColor"/>',
    wood: '<path d="M3 15H37M3 24H37M9 9V34M20 9V24M31 9V34" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>', sand: '<path d="M3 31Q13 29 19 13 23 28 37 31Z" fill="currentColor"/>',
    water: '<path d="M5 15q5-6 10 0t10 0 10 0M5 26q5-6 10 0t10 0 10 0" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/>', river: '<path d="M4 11q5-6 10 0t10 0 10 0M4 21q5-6 10 0t10 0 10 0M4 31q5-6 10 0t10 0 10 0" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/>', jump: '<path d="M3 34 17 22V34ZM29 34V26H38V34Z" fill="currentColor"/><path d="M14 13Q24 3 34 16M35 7v10H25" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>',
    bigtree: '<path d="M16 37V25H24V37M20 3a10 10 0 0 1 9 14 7 7 0 0 1-5 8H16a7 7 0 0 1-5-8A10 10 0 0 1 20 3Z" fill="currentColor"/>', drivethru: '<path d="M2 20 20 5 38 20H34V36H26V23H14V36H6V20Z" fill="currentColor"/>', washing: '<path d="M6 8H34L36 32H24L20 20 16 32H4Z" fill="currentColor"/>',
    up: '<path d="M4 34H36V8Z" fill="currentColor"/>', down: '<path d="M4 34H36L4 8Z" fill="currentColor"/>', scree: '<path d="M4 33l4-9 8-1 4 10ZM22 33l3-12 9 1 3 11ZM13 18l4-9 8 1 2 8Z" fill="currentColor"/>', stuck: '<path d="M4 20H36M12 11 4 20l8 9M28 11l8 9-8 9" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>',
    mud: '<path d="M4 30q3-10 11-9 3-8 11-4 9 1 10 13Z" fill="currentColor"/>', ice: '<path d="M20 5v30M7 12l26 16M33 12 7 28" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>', crest: '<path d="M4 31Q14 31 20 14 26 31 36 31" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>',
    slide: '<path d="M4 6 34 36H4Z" fill="currentColor"/><circle cx="20" cy="9" r="4.5" fill="currentColor"/><circle cx="32" cy="18" r="5.5" fill="currentColor"/>',
    tower: '<path d="M6 36 27 7M17 37 34 14M10 30l12 2M16 21l11 3" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><circle cx="31" cy="9" r="6" fill="currentColor"/>', thin: '<path d="M3 24H15L20 31 26 24H37" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M20 4V15M12 10l5 6M28 10l-5 6" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>',
    forkleft: '<path d="M20 37V26Q20 17 10 14M20 26Q20 13 31 6M9 21 7 13l8-3" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>', forkright: '<path d="M20 37V26Q20 17 30 14M20 26Q20 13 9 6M31 21l2-8-8-3" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>'
  };
  function sign(k) { return '<svg viewBox="0 0 40 40" aria-hidden="true">' + SIGNS[k] + '</svg>'; }

  var CALLS = { bigtree: 'Tree!', drivethru: 'Cabin!', washing: 'Underwear!', river: 'Drive into the river, Bob!' };
  // The co-driver's notes: everything on the road worth a word, in order
  function takeNotes(sim) {
    var r = sim.road, list = [], i, was = r.base, WORDS = ['', 'Hairpin', 'Tight', 'Sharp', '', 'Easy'], GROUND = { water: 'Ford', mud: 'Mud', ice: 'Ice', sand: 'Sand', wood: 'Bridge', river: 'River', powder: 'Deep snow', scree: 'Loose rock', gravel: 'Gravel' };
    r.bends.forEach(function (b) { if (b.tight < 6 && b.to > r.start && b.from < r.finish) list.push({ s: b.from, to: b.to, words: (WORDS[b.tight] + (b.way > 0 ? ' right' : ' left')).trim().replace(/^./, function (c) { return c.toUpperCase(); }), icon: arrow(b.tight, b.way), bend: true }); });
    for (i = 0; i * r.ds < r.finish; i++) { var on = r.on[i]; if (on !== was && on !== r.base && on !== 'gravel' && GROUND[on]) list.push({ s: i * r.ds, to: i * r.ds + 8, words: GROUND[on] + (r.half[i] ? ', keep ' + (r.half[i] > 0 ? 'left' : 'right') : ''), icon: sign(on === 'powder' ? 'ice' : on), river: on === 'river' }); was = on; }
    for (i = 8; i < r.n - 8; i++) if (r.g[i - 4] - r.g[i + 5] > 0.17 && i * r.ds < r.finish && !r.gaps.some(function (g) { return g.s - i * r.ds < 40 && i * r.ds - g.to < 60; })) { list.push({ s: i * r.ds, to: i * r.ds + 8, words: 'Crest', icon: sign('crest') }); i += 25; }
    r.gaps.forEach(function (g) { list.push({ s: g.s, to: g.to, jump: true, words: 'Jump! Don’t slow down', icon: sign('jump') }); });
    // Hills steep enough to change how you drive
    if (r.haul) for (i = Math.round(r.start / r.ds); i * r.ds < r.finish - 60; i++) { var g = r.g[i], way = g > 0.24 ? 1 : g < -0.24 ? -1 : 0, n = i; if (!way) continue; while (r.g[n] * way > 0.2) n++; if (n - i > 22) list.push({ s: i * r.ds, to: i * r.ds + 8, hill: way, words: way > 0 ? 'Steep climb' : 'Steep way down', icon: sign(way > 0 ? 'up' : 'down') }); i = n; }
    sim.falls.forEach(function (f) { list.push({ s: f.s, to: f.to, fall: true, i: f.i, words: 'Road’s going, keep ' + (f.side > 0 ? 'left' : 'right'), icon: sign('fall') }); });
    sim.traps.forEach(function (f) { var side = f.side > 0 ? 'left' : 'right'; list.push(f.what === 'ice' ? { s: f.s, to: f.to, thin: true, words: 'Thin ice, keep ' + side, icon: sign('thin') } : f.what === 'slide' ? { s: f.s, to: f.to, trap: f.i, slide: true, words: (/snow|frozen|powder|blizzard/.test(sim.stage.look) ? 'Avalanche' : 'Rock slide') + ', keep ' + side, icon: sign('slide') } : { s: f.s, to: f.to, trap: f.i, words: 'Tower coming down, keep ' + side, icon: sign('tower') }); });
    sim.forks.forEach(function (f) { var side = f.short > 0 ? 'right' : 'left'; list.push({ s: f.s, to: f.s + 6, fork: true, words: 'Road splits, ' + side + ' is shorter', icon: sign('fork' + side) }); });
    sim.big.forEach(function (o) { list.push({ s: o.s - SIM.THINGS[o.what].deep / 2, to: o.s, big: o.what, words: CALLS[o.what], icon: sign(o.what) }); });
    if (sim.stage.after) list.push({ s: r.finish, to: r.finish + 14, big: 'river', words: CALLS.river, icon: sign('river') });
    sim.things.forEach(function (o) { if (SIM.THINGS[o.what].stop) list.push({ s: o.s, to: o.s + 2, thing: o, words: { rock: 'Rock', log: 'Log', elk: 'Elk! Honk' }[o.what] + (o.what === 'elk' ? '' : o.x < -0.8 ? ', keep right' : o.x > 0.8 ? ', keep left' : ''), icon: sign(o.what) }); });
    return list.sort(function (a, b) { return a.s - b.s; });
  }

  var STUCK = { words: touch.matches ? 'Stuck! Slide left and right' : 'Stuck! Swing left and right', icon: sign('stuck') };

  var HOME = { words: 'To the finish', icon: sign('flag') };
  // What the two lights show while they're off, just visible like the picture on an old dash
  var OFF = { hazard: '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 6 36 34H4Z" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/><path d="M20 16v8M20 29v.5" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>', way: arrow(6, 1) };

  // One set of dials for each driver on this screen
  function hud(v) {
    var h = v.hud = make('div', 'hud'), q = function (c, html, in_) { var e = make('div', c, html); (in_ || h).appendChild(e); return e; };
    v.clock = q('clock plate', '<b></b><time></time><span></span>'); v.lights = q('lights', '<i class="hazard">' + OFF.hazard + '</i><i class="way">' + OFF.way + '</i>'); v.big = q('big'); v.speed = q('speed', '<b></b><span></span>'); v.list = q('track');
    // The whole stage as a line: who's where, and how much of the road is gone
    v.gone = make('i', 'gone'); v.list.appendChild(v.gone);
    v.rows = s.trucks.map(function (t, i) { var e = make('b', i === v.truck ? 'mine' : ''); e.style.background = PAINTS[paints[i]][1]; v.list.appendChild(e); return e; });
    $('huds').appendChild(h);
  }
  function part(d) { return Math.max(0, Math.min(100, (d - s.road.start) / (s.road.finish - s.road.start) * 100)); }
  function layout() {
    var w = root.clientWidth, h = canvas.clientHeight || root.clientHeight; if (!w || !h || !D) return;
    D.size(w, h, Math.min(sharp, window.devicePixelRatio || 1)); if (state === 'replay') h -= PLAYER.bar(); var n = views.length, wide = w > h;
    views.forEach(function (v, i) {
      v.x = n > 1 && wide ? Math.round(i * w / 2) + (i ? 2 : 0) : 0; v.y = n > 1 && !wide ? Math.round(i * h / 2) + (i ? 2 : 0) : 0; v.w = n > 1 && wide ? Math.floor(w / 2) - 2 : w; v.h = n > 1 && !wide ? Math.floor(h / 2) - 2 : h;
      v.snug = touch.matches && w > h && h < 370; // Between the thumbs on a small phone
      v.square = touch.matches && w > h && w / h < 1.6; // A tablet, where the buttons reach the dash
      if (!v.hud) return;
      v.hud.style.cssText = 'left:' + v.x + 'px;top:' + v.y + 'px;width:' + v.w + 'px;height:' + v.h + 'px'; v.hud.classList.toggle('half', n > 1);
      // Between the clock and the buttons if there's room, or else under the row of trucks
      var tall = v.h > v.w, mw = Math.round(Math.min(330, v.w * (tall ? 0.6 : 0.27))), mh = Math.round(mw * 0.25), box = v.clock.getBoundingClientRect(), top = tall ? v.list.getBoundingClientRect().bottom - v.y + 12 : Math.max(14, box.top - v.y + 6), room2 = v.w - 2 * (box.width + 26);
      if (!tall && room2 < mw) mw = Math.max(110, room2), mh = Math.round(mw * 0.25);
      var mx = Math.round((v.w - mw) / 2); v.mirror = tall && s.link ? null : { x: v.x + mx, y: v.y + top, w: mw, h: mh }; // The card needs the room
      if (!i) root.style.setProperty('--tip', v.y + Math.max(top + mh * 1.85 + 12, v.list.getBoundingClientRect().bottom - v.y + 12) + 'px');
    });
  }
  // The number sits in the open bottom of the speed gauge, and shakes with the dash
  function dial(v) {
    if (!v.speed) return; v.speed.hidden = !v.inside; if (!v.inside || !v.dial) return; var d = v.dial, size = Math.round(d.r * 0.5);
    if (v.dialSize !== size) { v.dialSize = size; v.speed.style.fontSize = size + 'px'; v.speed.lastChild.hidden = size < 17; }
    v.speed.style.transform = 'translate(' + d.x.toFixed(1) + 'px,' + (d.y + d.r * 0.2).toFixed(1) + 'px) translateX(-50%)';
  }
  // The warning lights, laid over the housings the drawing made
  function lights(v) {
    if (!v.lights) return; v.lights.hidden = !v.inside; if (!v.inside || !v.lamps) return; var g = v.lamps, w = Math.round(g.w), h = Math.round(g.h);
    if (v.lampSize !== w + 'x' + h) { v.lampSize = w + 'x' + h; v.lights.style.cssText = 'width:' + w + 'px;height:' + h + 'px;font-size:' + h + 'px'; }
    v.lights.style.transform = 'translate(' + g.x.toFixed(1) + 'px,' + g.y.toFixed(1) + 'px) rotate(' + g.turn.toFixed(4) + 'rad) translate(-50%,-50%)';
    // Only what shows through the steering wheel
    var cos = Math.cos(g.turn), sin = Math.sin(g.turn), shape = [g.inside, g.spokes].map(function (list) { return 'M' + list.map(function (q) { var x = q.x - g.x, y = q.y - g.y; return (x * cos + y * sin + w / 2).toFixed(1) + ' ' + (y * cos - x * sin + h / 2).toFixed(1); }).join('L') + 'Z'; }).join('');
    v.lights.style.clipPath = 'path(evenodd,"' + shape + '")';
  }
  function light(v, n, note, off) { var e = v.lights.children[n]; if (e.note === note) return; e.note = note; e.innerHTML = note ? note.icon : off; e.classList.toggle('on', !!note); }
  function dials() {
    if (!s) return;
    views.forEach(function (v) {
      if (!v.hud) return; var t = s.trucks[v.truck], place = s.place(v.truck), gone = t.s - s.front, close = !t.home && !t.out && s.time > SIM.FRONT.wait && gone < 85, toGo = Math.max(0, s.road.finish - t.s);
      v.hud.classList.toggle('hurry', close); text(v.clock.firstChild, t.out ? 'Out' : NTH[place]);
      v.clock.children[1].hidden = !!t.out; text(v.clock.children[1], tenths(t.home || s.time));
      text(v.clock.lastChild, t.home ? 'home in ' + minutes(t.home, true) : t.out ? 'fell with the road' : close ? 'road gone ' + short(Math.max(0, gone), 5) + ' back' : 'of 5, ' + long(toGo) + ' to go');
      text(v.speed.firstChild, speed(t.v)); text(v.speed.children[1], miles() ? 'mph' : 'km/h');
      if (v === views[0]) { $('t-boost').style.setProperty('--heat', Math.round(t.heat * 100) + '%'); $('t-boost').classList.toggle('hot', !!t.boil); }
      v.gone.style.width = part(s.front) + '%'; v.rows.forEach(function (e, i) { e.style.left = part(s.trucks[i].s) + '%'; e.hidden = !!s.trucks[i].out; e.classList.toggle('friend', !!net && i !== v.truck && line.person(i)); });
      // Red: what's in the way or underfoot. Rocks, logs and elk are shown late, and a fall only once it starts to go, but before all else.
      // White: the bend you're in or coming to, and the finish.
      var hazard = null, way = null, reach = Math.max(70, t.v * 4.2), off = t.home || t.out || s.over || t.down > 0 || s.time < 0;
      for (var i = 0; !off && i < notes.length; i++) {
        var o = notes[i]; if (o.to < t.s || o.thing && o.thing.gone) continue;
        if (o.bend) { if (!way && o.s - t.s < reach) way = o; } else if (o.fall) { if (t.saw[o.i] !== undefined && !(hazard && hazard.fall)) hazard = o; } else if (o.trap != null) { if (s.traps[o.trap].open && o.s - t.s < Math.max(120, reach)) hazard = hazard && hazard.fall ? hazard : o; } else if (!hazard && o.s - t.s < (o.thing ? s.reach(t) : reach)) hazard = o;
      }
      // Some things are worth shouting about
      if (!off) notes.forEach(function (o) { if (o.big && !(v.called || (v.called = [])).includes(o) && o.to > t.s && o.s - t.s < Math.max(75, t.v * (o.big === 'river' ? 4.6 : 3.4))) { v.called.push(o); if (o.big === 'river') { shout(o.words, 3.6, v.truck); if (tipFor > 0.2) tipFor = 0.2; } else { shout(o.words, 1.5, v.truck); tip('big-' + o.big); } } });
      if (t.stuck > 0 && !off) hazard = STUCK; if (!way && !off && !s.link && toGo < Math.max(200, reach)) way = HOME;
      light(v, 0, hazard, OFF.hazard); light(v, 1, way, OFF.way); v.note = hazard;
      v.bigFor = Math.max(0, (v.bigFor || 0) - 1 / 60); if (!v.bigFor) text(v.big, '');
    });
  }
  function shout(words, sec, only) { views.forEach(function (v) { if (v.hud && (only == null || v.truck === only)) { text(v.big, words); v.bigFor = sec; } }); }

  // ---------- Screens ----------

  var ROW = ['again', 'today', 'campaign', 'together', 'restart', 'past', 'best', 'units', 'engines', 'initials', 'leave', 'games'], FIXED_WORDS = ['today', 'campaign', 'past', 'best', 'units', 'engines', 'initials', 'games'];
  // The start screens have the modes down the side, and your truck and circuit in a bar with Race. One drawer is open at a time: 'truck', 'circuit', 'settings' or ''.
  var drawer = '';
  function slide(what) {
    drawer = what; $('panel').setAttribute('data-open', what);
    [['card-truck', 'truck'], ['card-circuit', 'circuit'], ['settings', 'settings']].forEach(function (x) { $(x[0]).setAttribute('aria-expanded', what === x[1]); });
  }
  function arrange(on) {
    var panel = $('panel'), again = $('again'), box = on ? $('bar') : panel.querySelector('.actions');
    panel.classList.toggle('front', on); $('bar').hidden = $('home').hidden = !on; $('settings').hidden = !on || tab !== '';
    if (on) { $('today').hidden = !(DAY && DAY.real(fresh)); $('campaign').hidden = !PATH.length; } // Every mode stays in reach
    if (again.parentNode !== box) box.insertBefore(again, on ? null : box.firstChild);
    if (panel.getAttribute('data-tab') !== tab) { panel.setAttribute('data-tab', tab); slide(''); } else slide(on ? drawer : '');
  }
  // On an upright phone the sheet covers the lower screen, so the road is drawn in what's left above it
  function fit() {
    var front = !$('panel').hidden && $('panel').classList.contains('front') && window.matchMedia('(max-width: 700px) and (orientation: portrait)').matches;
    var h = front ? Math.round($('title').offsetTop + 30) + 'px' : ''; if (canvas.style.height !== h) { canvas.style.height = h; layout(); }
  }
  // What's on the two cards
  function card(id, title, words, picture) { var b = $(id); text(b.querySelector('b'), title); text(b.querySelector('small'), words); if (picture) { b.querySelector('i').textContent = ''; b.querySelector('i').appendChild(picture); } }
  // buttons: { again: 'words', ... }. The rest are hidden.
  function show(title, note, buttons, part) {
    text($('title'), title); text($('note'), note); ROW.forEach(function (id) { $(id).hidden = !buttons[id]; if (buttons[id] && FIXED_WORDS.indexOf(id) < 0) text($(id), buttons[id]); });
    $('room').hidden = part !== 'choose' && part !== 'lobby'; $('share').hidden = part !== 'over' && part !== 'done'; $('share').classList.toggle('stage', part === 'done'); $('panel').classList.toggle('crew', part === 'lobby'); $('pick').hidden = $('paint').hidden = state !== 'menu' && part !== 'lobby'; $('traits').hidden = state !== 'menu'; $('stages').hidden = state !== 'menu' && !(part === 'lobby' && (room.hosting || seen >= 0)); $('days').hidden = true; $('panel').classList.remove('past'); units(); $('table').hidden = part !== 'done'; $('keys').hidden = (state !== 'menu' || !!tab) && state !== 'paused'; $('volume').hidden = state !== 'paused' && !peek;
    arrange(state === 'menu' && !part && ['', 'day', 'stage'].indexOf(tab) >= 0);
    $('panel').hidden = false; $('panel').scrollTop = 0; fit(); root.classList.add('busy'); var first = ROW.filter(function (id) { return !$(id).hidden; })[0]; if (first && part !== 'choose') $(first).focus({ preventScroll: true });
  }
  function road(i) { return roads[i] || (roads[i] = ROAD.build(STAGES[i])); }
  function scenery(i, town) { town = !!town; var then = ahead(i); if (scenery.on === i && scenery.town === town && scenery.then === then) { D.clear(); return; } D.stage(STAGES[i], road(i), town, then); scenery.on = i; scenery.town = town; scenery.then = then; if (trip) trip.from(road(i)); root.classList.toggle('dark', !!LOOKS[STAGES[i].look].night); }
  // Behind the menu, the computer drives the chosen stage by itself. Surprises are left out, so nobody sees them before they race.
  function demo(i) {
    at = i; scenery(i, ends(i)); kinds = lineup(1); paints = lineup.paints; wear(); s = new SIM.Sim(Object.assign({}, STAGES[i], { things: STAGES[i].things.filter(function (t) { return !SIM.THINGS[t[1]].secret; }) }), { road: road(i), players: 0, kinds: kinds, paints: paints.map(coat) }); s.time = 0; s.trucks.forEach(function (t, n) { t.s = s.road.start + 60 + (n ? 6 + n * 13 : 0); t.v = 18; }); views = [{ player: 0, truck: 0 }]; $('huds').textContent = ''; notes = []; $('touch').hidden = true; root.classList.add('menu'); $('tip').hidden = true; tips = []; tipFor = 0; owed = 0; layout();
  }
  // Everyone's vehicles, yours first. The rest keep the color they're known by, unless you've taken it. `lineup.paints` has the colors, never the same one twice.
  function lineup(players) {
    var list = players > 1 ? [mine(), (mine() + 1) % 5] : [mine()], p = [color()]; for (var i = 0; i < 5; i++) if (list.indexOf(i) < 0) list.push(i);
    list.slice(1).forEach(function (k) { p.push(k === color() ? mine() : k); }); lineup.paints = p; return list;
  }
  // What the drawing wants: a color, or nothing for the pickup's own dark body and ochre rack
  function coat(c, n) { return kinds[n] === 2 && c === 2 ? '' : PAINTS[c][1]; }
  // The menu is made again after each pick. From the keyboard, stay where you were. After a click, Space should start the race.
  function refocus(e, b) { (e.detail ? $('again') : b).focus({ preventScroll: true }); }
  function choose(box, i, on, html, label, pressed) { var b = make('button', '', html); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', on); b.setAttribute('aria-label', label); b.addEventListener('click', function (e) { pressed(); picked(); refocus(e, box.children[i]); }); box.appendChild(b); }
  function look() { return { kind: mine(), paint: color(), coat: gloss() }; }
  // Picking works in the lobby too, and the host needs to know
  function picked() { if (state === 'menu') { front(); return; } choices(); if (room.guest()) room.send({ t: 'room-look', look: look() }); }
  function choices() {
    // Guests see what the host picked. A day's race stays put in the lobby, because the host has to have raced it.
    var box = $('stages'), pick = $('pick'), n = room.guest() && seen >= 0 ? seen : round, c = CIRCUITS[n], names = c.stages.map(function (id) { return STAGES[number(id)].name; }), fixed = room.guest() || c.date && state !== 'menu'; if (n === round) names = order.map(function (n) { return STAGES[n].name; }); box.textContent = pick.textContent = ''; box.classList.toggle('day', !!c.date || !!c.camp);
    [-1, 1].forEach(function (way, i) {
      var b = make('button', '', '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + (i ? 'm9 5 7 7-7 7' : 'm15 5-7 7 7 7') + '"/></svg>'); b.type = 'button'; b.setAttribute('aria-label', c.date ? (i ? 'Next day' : 'Day before') : c.camp ? (i ? 'Next stage' : 'Stage before') : i ? 'Next circuit' : 'Circuit before'); b.hidden = !!fixed; if (c.date) b.disabled = !DAY.real(DAY.date(DAY.count(c.date) + way)); if (c.camp) b.disabled = !open(camp + way);
      b.addEventListener('click', function (e) { if (tab) { if (c.camp) toCamp(camp + way); else toDay(DAY.date(DAY.count(day) + way)); var again = box.querySelectorAll('button')[i]; if (!e.detail && !again.disabled) again.focus({ preventScroll: true }); return; } circuit((round + way + CYCLE) % CYCLE); save('circuit', CIRCUITS[round].id); demo(order[0]); picked(); refocus(e, box.querySelectorAll('button')[i]); }); box.appendChild(b);
      if (!i) { var p = make('p', ''); p.setAttribute('aria-live', 'polite'); (c.date ? [['b', c.name], ['span', names.join(', ')]] : c.camp ? [['b', c.name], ['span', c.about]].concat(c.real ? [['i', 'Maps: USGS, USFS, NPS, UGRC']] : []) : [['b', c.name], ['span', c.about], ['small', names.join(', ')]].concat(c.real ? [['i', 'Maps: USGS, USFS, NPS, UGRC']] : [])).concat(c.camp ? [['em', campWords(camp)]] : c.date && state === 'menu' && dayWords(c.date) ? [['em', dayWords(c.date)]] : allBest(n) && !fixed ? [['em', 'Your best: ' + minutes(allBest(n), true)]] : []).forEach(function (x) { var e = make(x[0], ''); e.textContent = x[1]; p.appendChild(e); }); box.appendChild(p); }
    });
    var mineBest = box.querySelector('em'); card('card-circuit', c.name, mineBest && mineBest.textContent || (c.date ? names.join(', ') : c.about));
    SIM.TRUCKS.forEach(function (k, i) { choose(pick, i, i === mine(), icon(k.id, i === mine() ? color() : i), k.name + '. ' + k.good + '. ' + k.bad, function () { save('truck', i); demo(order[0]); }); });
    var tins = $('paint'); tins.textContent = ''; PAINTS.forEach(function (c, i) { choose(tins, i, i === color(), '<i style="background:' + c[1] + '"></i>', c[0], function () { save('paint', i); demo(order[0]); }); });
    var tin = make('button', ''); tin.type = 'button'; tin.id = 'finish'; tin.textContent = FINISHES[gloss()][0]; tin.setAttribute('aria-label', 'Finish: ' + FINISHES[gloss()][0] + '. Press for the next one');
    tin.addEventListener('click', function (e) { save('finish', (gloss() + 1) % FINISHES.length); wear(state === 'menu' ? null : coats); picked(); refocus(e, $('finish')); }); tins.appendChild(tin); portrait();
    var k = SIM.TRUCKS[mine()]; SOUND.prepare(k.id); $('traits').innerHTML = '<b>' + k.name + '</b><span class="plus">' + k.good + '</span><span class="minus">' + k.bad + '</span>';
    card('card-truck', k.name + ', ' + PAINTS[color()][0].toLowerCase(), k.good);
  }
  // The vehicle you picked is a picture of the real one, so the finish shows
  function portrait() {
    var b = $('pick').querySelector('[aria-checked="true"]'), pic; if (!b || $('pick').hidden) return;
    function draw() { var p = D.portrait(SIM.TRUCKS[mine()].id, mine() === 2 && color() === 2 ? '' : PAINTS[color()][1], FINISHES[gloss()][1], '#FBF6EA', 264, 198); p.setAttribute('aria-hidden', 'true'); return p; }
    var small = $('card-truck').querySelector('i'); small.innerHTML = icon(SIM.TRUCKS[mine()].id, color()); // The drawing will do if a picture can't be made
    try { pic = draw(); } catch (e) { return; }
    var copy = make('canvas'); copy.width = pic.width; copy.height = pic.height; copy.getContext('2d').drawImage(pic, 0, 0); copy.setAttribute('aria-hidden', 'true'); small.textContent = ''; small.appendChild(copy);
    b.textContent = ''; b.appendChild(pic);
  }
  function dayWords(date) { var k = kept(date), best = k.best ? 'Your best: ' + minutes(k.best / 100, true) + (k.on ? ', try ' + k.on : '') : ''; return (date === DAY.today() ? [tries(left(date))] : []).concat(best || (shared(date) ? [] : 'Finish it to race friends')).join('. '); }
  function front() {
    fresh = DAY ? DAY.today() : ''; if (tab) return { day: dayFront, past: pastFront, campaign: campFront, stage: stageFront }[tab]();
    var on = !!DAY && DAY.real(fresh), k = on && kept(fresh); if (on) text($('today').lastChild, k.n >= TRIES && k.best ? 'Best ' + minutes(k.best / 100, true) : when(fresh, true) + ', ' + (k.n < TRIES ? tries(TRIES - k.n) : 'raced'));
    choices(); show('No Way Back', 'Five trucks race home on a road that’s falling apart behind them.', { again: 'Race', today: on, campaign: PATH.length > 0, together: 'With friends', units: true, engines: true, initials: !!SCORES && window.CONVOY_SERVER.on, games: true });
  }
  function menu(stay) {
    if (state === 'playing' || state === 'paused' || state === 'done') stats('end', 'left'); END.drop(); room.leave(); line.stop(); if (PLAYER) PLAYER.close(); state = 'menu'; result(); two = false; net = null; peek = false; daily = null; seen = -1; hosted(''); SOUND.quiet(); turn(); front();
  }
  // Racing begins, from stage i, on the circuit it belongs to. o: { players, kinds, paints }, and for someone joining online { leg, done, who, late }
  function begin(i, o) {
    o = o || {}; for (var n = 0; n < CIRCUITS.length; n++) if (CIRCUITS[n].stages.indexOf(STAGES[i].id) >= 0) circuit(n, i); got = {}; homes = {}; times = {}; trails = []; film = null; past(o.done || []); begin.players = o.players || 1; kinds = o.kinds || lineup(begin.players); paints = o.paints || lineup.paints; wear(o.coats); told = {}; moment = null;
    // A day's race is one long run for one table, and starting it is what uses up a try. Friends, and anything after the last try, are only for fun.
    daily = CIRCUITS[round].date ? { date: CIRCUITS[round].date, n: 0, counts: false } : null;
    if (daily && !net && begin.players === 1) { if (left(daily.date)) { daily.n = TRIES + 1 - left(daily.date); keep(daily.date, { n: daily.n }); } daily.counts = !!daily.n || daily.date !== DAY.today(); }
    END.start(daily && daily.n ? { board: 'no-way-back-daily-' + daily.date, time: true, auto: true, with: SIM.TRUCKS[kinds[0]].name, attempt: daily.n, read: elapsed } : {});
    stats('start', Object.assign(level(o.leg || 0), { players: begin.players }), daily || racing() ? function () { return { map: level(0).map }; } : undefined); if (net) stats('event', 'played-online', { players: begin.players }); (o.link ? connect : enter)(o.leg || 0, o);
  }
  function level(k) { return daily ? { map: 'daily', level: k + 1 } : CIRCUITS[round].camp ? { map: 'campaign', level: round - CYCLE + 1 } : { level: order[k] + 1 }; } // For the counts
  // How the stages before this one went, for someone who wasn't there or missed the end of one
  function past(done) { done.forEach(function (d, k) { got[k] = d.points; homes[k] = d.homes; if (!times[k]) times[k] = { name: STAGES[order[k]].name, t: d.homes[my()], best: false }; }); }
  // Leg n of the rally
  function enter(n, o) {
    o = o || {}; var i = order[n], fresh = state !== 'done' && state !== 'playing', box = document.querySelector('dialog.scores'); leg = n; at = i; delete got[n]; delete homes[n]; delete times[n]; if (n && !(net && fresh)) stats('reach', level(n)); result(); if (o.on) { trip.on('next'); scenery.on = i; scenery.town = ends(i); scenery.then = ahead(i); root.classList.toggle('dark', !!LOOKS[STAGES[i].look].night); } else scenery(i, ends(i)); if (net && box && box.open) box.close();
    // helped: the computer drove some of it, so it's nobody's best time. old: what happened before we came isn't news
    if (net) { net.helped = !!o.late || room.hosting && !line.person(0); net.ever = net.ever || net.helped; }
    var who = net ? o.who || line.people() : null; s = new SIM.Sim(STAGES[i], { road: road(i), players: begin.players, kinds: kinds, paints: paints.map(coat), who: who }); s.who = who; s.onward = joins(n); if (PLAYER) { film = film || PLAYER.recorder({ kinds: kinds.slice(), paints: paints.slice(), coats: coats.slice(), date: CIRCUITS[round].date || '', circuit: CIRCUITS[round].id || '' }); film.leg(n, s); } notes = takeNotes(s); timed(s); board(o); if (net && room.hosting) line.next(n * 2); shout(STAGES[i].name, 1); tip(two ? 'two' : 'start'); trail = []; if (best4()) tip('ghost'); if (net && !o.late && !leg && paints[my()] !== color()) say('A friend has that color, so yours is ' + PAINTS[paints[my()]][0].toLowerCase()); if (o.late) say('You’re driving the ' + PAINTS[paints[my()]][0] + ' ' + SIM.TRUCKS[kinds[my()]].name.toLowerCase());
  }
  // Everyone takes their seat. on: they were driving already, so nothing they hold is let go
  function board(o) {
    pressing = { steer: 0 }; honks = 0; skipping = false;
    $('huds').textContent = ''; views = net ? [{ player: net.me, truck: net.me }] : s.players.map(function (p, n) { return { player: n, truck: p.truck }; }); if (!o.on) { views.forEach(function (v) { v.fly = 1; }); held = {}; aimX = null; last = 0; }
    root.classList.remove('menu'); views.forEach(hud); tips = []; tipFor = 0; $('tip').hidden = true; endIn = owed = 0; next = 0; $('touch').hidden = !touch.matches || two; state = 'playing'; resume(); layout(); dials();
  }
  // Whether the road carries on from leg n to the next stage, instead of stopping for a panel
  function joins(n) { return !!trip && !racing() && n + 1 < order.length && trip.can(STAGES[order[n]], STAGES[order[n + 1]]); }
  function plan() { var i = order[leg + 1]; trip.plan(STAGES[at], STAGES[i], function () { return new SIM.Sim(STAGES[i], { road: road(i), players: begin.players, kinds: kinds, paints: paints.map(coat) }); }, ends(i), ahead(i)); }
  // The stage the road leads on to from stage i, if it does
  function ahead(i) { var n = order.indexOf(i); return n >= 0 && joins(n) ? STAGES[order[n + 1]] : null; }
  // Whether this is where a circuit ends, or a leg of the campaign: in a village. A stage with its own way to finish keeps that
  function ends(i) { var list = racing() ? CIRCUITS[round].stages.map(number) : order; return list.length > 1 && list[list.length - 1] === i && !STAGES[i].after; }
  // On from leg n, along the road to the next stage. It isn't timed, and it's over when everyone is in line at the start. o: as for enter
  function connect(n, o) {
    o = o || {}; var i = order[n], was = leg === n && !s.link && s.over && s.stage === STAGES[i] && state === 'playing' ? s : null; leg = n; at = i; if (!was) { result(); scenery(i); passed = null; }
    plan(); trip.on('link'); scenery.on = -1; var from = net && line.ended(); if (from) was = { road: road(order[n]), trucks: from };
    var who = net ? o.who || line.people() : null; s = window.HOT_JOINED.link(trip.J, was, trip.next, { players: begin.players, kinds: kinds, paints: paints.map(coat), who: who }); s.who = who; notes = [];
    
    result(Object.assign({ next: 'Next: ' + STAGES[order[n + 1]].name, skip: !guest() }, passed)); board({ on: !!was }); if (net && room.hosting) line.next(n * 2 + 1);
  }
  // The small card about the stage just driven, while the road leads on
  var passed = null;
  function result(o) { if (trip) trip.card(o); root.classList.toggle('linking', !!o); }
  // Builds what's ahead, a little every frame: more while there's nothing to steer, and most when everyone would be waiting for it
  function rollOn(dt) {
    var waits = endIn > 0 && endIn <= dt; if (s.link || joins(leg)) { if (!s.link && !trip.J && trip.soon(s)) plan(); trip.work(waits ? 25 : s.link && s.trucks[my()].home || s.over ? 12 : 4); }
    if (endIn > 0) { if (waits && !guest() && (s.link || joins(leg)) && !trip.ready(s.link ? 'next' : 'link')) { plan(); return; } if ((endIn -= dt) <= 0) { if (!s.link) finish(); else if (!guest()) enter(leg + 1, { on: true }); } }
  }
  // A guest whose news of the end got lost hears how it went from what comes next
  function decide(d) {
    if (s.over) return; s.trucks.forEach(function (t, n) { if (d.homes[n]) t.home = t.home || d.homes[n] / 100; else if (t.driver >= 0) t.out = t.out || s.time; });
    s.order = [0, 1, 2, 3, 4].sort(function (a, b) { return d.points[b] - d.points[a] || a - b; }); s.over = 'done'; s.events.length = 0;
  }
  function resume() { state = 'playing'; peek = false; $('panel').hidden = true; root.classList.remove('busy'); if (!net) last = 0; canvas.focus({ preventScroll: true }); aimMouse = false; }
  // Online, the panel opens but the rally goes on: pausing mustn't stop it for everyone else.
  function pause() {
    if (state !== 'playing' || s.over || peek) return; letGo();
    if (net) { peek = true; show('Still driving', 'The rally goes on while this is open.', { again: 'Back to it', units: true, engines: true, leave: 'Leave game' }); return; }
    state = 'paused'; SOUND.quiet(); if (s.link) { show(passed.title, passed.words, { again: 'Keep driving', restart: daily ? 'Start over' : 'Race it again', leave: 'Menu' }, 'done'); return; } show('Paused', (racing() ? 'Campaign, stage ' + (camp + 1) + ' of ' + PATH.length : 'Stage ' + (leg + 1) + ' of ' + order.length) + ', ' + s.stage.name + '. You’re ' + NTH[s.place(0)] + ' of 5.' + (daily && daily.n ? '\nLeaving or starting over ends this try. ' + tries(left(daily.date)) + ' after it.' : ''), { again: 'Keep driving', restart: daily ? 'Start over' : 'Start stage over', units: true, engines: true, leave: 'Menu' });
  }
  // A stage has ended, one way or the other.
  function finish() {
    var st = s.stage, own = my(), me = s.trucks[own], place = s.place(own), was = daily ? 0 : best(st.id), record = !!me.home && !daily && !(net && net.helped) && (!was || me.home < was); got[leg] = s.trucks.map(function (_, n) { return s.points(n); }); homes[leg] = s.trucks.map(function (t) { return hundredths(t.home || 0); }); times[leg] = { name: st.name, t: hundredths(me.home || 0), best: record && !two }; var on = joins(leg); if (!on) { SOUND.quiet(); peek = false; letGo(); } endedAt = performance.now(); if (net && room.hosting) homeHere += s.trucks.filter(function (t, n) { return t.home && line.person(n); }).length; else if (me.home) homeHere++; if (SCORES && (!me.home || net && net.helped)) SCORES.drop();
    if (record) { var t = Object.assign({}, load('race-times', {})); t[st.id] = hundredths(me.home) / 100; save('race-times', t); }
    var box = $('table'), done = leg + 1 >= order.length, table = standings(); box.textContent = '';
    table.forEach(function (n, i) { var here = net ? n === own : n < begin.players, tr = make('tr', here ? 'mine' : ''), k = SIM.TRUCKS[kinds[n]]; [NTH[i + 1], '', '+' + got[leg][n], score(n)].forEach(function (c, j) { var td = make('td'); if (j === 1) { td.innerHTML = icon(k.id, paints[n]); td.appendChild(document.createTextNode(here ? (two ? (n ? 'Right' : 'Left') : 'You') : named(n) + (net && line.person(n) ? ' (friend)' : ''))); } else td.textContent = c; tr.appendChild(td); }); box.appendChild(tr); });
    if (racing()) { finishCamp(me, place, was, record); return; }
    var how = me.out ? 'The road went, and you went with it. No points here.' : 'You came ' + NTH[place] + ' in ' + minutes(me.home, true) + '.' + (record && was ? ' That’s your best time here.' : was && !record ? ' Your best is ' + minutes(was, true) + '.' : '') + versus(me.home); trails[leg] = trail;
    if (!done) {
      if (SCORES && me.home && !daily && !(net && net.helped)) SCORES.finish(hundredths(me.home)); var n = STAGES[order[leg + 1]], title = two ? 'Stage done' : me.out ? 'Road’s gone' : place === 1 ? 'First home!' : NTH[place] + ' place', words = (two ? '' : how + (me.out && daily && daily.counts ? ' No time for this race either, but you can finish it.' : '') + '\n') + 'Next is ' + n.name + '. ' + n.about;
      if (on) { endIn = 0; passed = { title: title, words: words, head: two ? 'Left ' + (me.out ? 'fell' : NTH[place]) + ', right ' + (s.trucks[1].out ? 'fell' : NTH[s.place(1)]) : title, note: two ? 'Left ' + score(0) + ' points, right ' + score(1) : (me.out ? 'No points' : minutes(me.home, true) + (record && was ? ', your best!' : '')) + '. ' + NTH[table.indexOf(own) + 1] + ' overall' }; if (!guest()) connect(leg); return; }
      state = 'done'; show(title, words, net ? { again: room.hosting && 'Next stage', leave: 'Leave game' } : { again: 'Next stage', restart: daily ? 'Start over' : 'Race it again', leave: 'Menu' }, 'done'); if (net) { net.note = $('note').textContent; net.next = NEXT; } return;
    }
    state = 'over'; if (net) room.over(); var won = net ? table[0] === own : table[0] < begin.players, total = score(own), run = { value: hundredths(me.home || 0), score: total, places: Object.keys(got).map(function (k) { return got[k][own]; }), times: Object.keys(times).map(function (k) { return times[k]; }), overall: table.indexOf(own) + 1, circuit: daily ? when(daily.date, true) : CIRCUITS[round].name, daily: daily, by: SIM.TRUCKS[kinds[own]].name }, all = whole(run), before = allBest(), better = all && (!before || all / 100 < before);
    if (daily) { run.value = daily.n ? all : 0; if (alone() && better && daily.counts) remember(); if (!net && !two) keep(daily.date, Object.assign({ done: true }, better && daily.counts ? { best: all, on: daily.n, by: kinds[own] } : {})); }
    else if (better && !two && !(net && net.ever)) { var c = Object.assign({}, load('circuit-times', {})); c[CIRCUITS[round].id] = all / 100; save('circuit-times', c); }
    stats('end', won ? 'won' : 'lost'); END.show(run);
    show(two ? (table[0] > 1 ? named(table[0]) + ' wins it' : table[0] ? 'Right wins it!' : 'Left wins it!') : won ? 'You won it!' : NTH[table.indexOf(own) + 1] + ' overall', two ? 'That’s every stage.' : how + (daily && !net ? dayEnd(all, before) : all ? '\n' + run.circuit + ' in ' + minutes(all / 100, true) + '.' + (before && all / 100 < before ? ' Your best yet!' : before ? ' Your best is ' + minutes(before, true) + '.' : '') : ''), net ? { again: 'Back to the crew', leave: 'Leave game' } : daily ? { again: left(daily.date) ? 'Try again' : daily.date === DAY.today() ? 'Drive for fun' : 'Race again', together: !two && 'Race friends', leave: 'Menu' } : { again: 'Race again', restart: 'Redo this stage', leave: 'Menu' }, 'over'); $('table').hidden = false; if (won) SOUND.won();
  }
  // A campaign stage is over in one go, so it's about the place and the time, not points
  function finishCamp(me, place, was, record) {
    var k = round - CYCLE, own = my(), old = placed(k), all, run = { value: hundredths(me.home || 0), score: score(own), places: [got[leg][own]], times: [times[leg]], overall: place, circuit: 'Campaign, stage ' + (k + 1), by: SIM.TRUCKS[kinds[own]].name };
    if (me.home) { all = Object.assign({}, load('campaign', {})); all[PATH[k].id] = old ? Math.min(old, place) : place; save('campaign', all); }
    [].forEach.call($('table').rows, function (tr, i) { var n = standings()[i], t = homes[leg][n]; tr.cells[0].textContent = t ? NTH[i + 1] : '–'; tr.cells[2].textContent = ''; tr.cells[3].textContent = t ? minutes(t / 100, true) : 'Fell'; });
    camp = k; state = 'over'; stats('end', me.home ? 'won' : 'lost'); END.show(run); var on = !!me.home && k + 1 < PATH.length;
    show(me.out ? 'Road’s gone' : place === 1 ? 'First home!' : NTH[place] + ' place', (me.out ? 'The road went, and you went with it.' : 'Stage ' + (k + 1) + ' in ' + minutes(me.home, true) + '.' + (record && was ? ' Your best yet!' : was && !record ? ' Your best is ' + minutes(was, true) + '.' : '')) + campEnd(k, me.home, !old), { again: on ? 'Next stage' : me.home ? 'Race it again' : 'Try again', restart: on && 'Race it again', leave: 'Menu' }, 'over');
    $('table').hidden = false; if (place === 1) SOUND.won();
  }
  function dayEnd(all, before) {
    return '\n' + (all ? 'All four stages in ' + minutes(all / 100, true) + '.' : 'The road took a stage, so there’s no time.') + (!daily.counts ? ' Just for fun, so it isn’t kept.' : !all ? '' : before && all / 100 < before ? ' Your best yet!' : before ? ' Your best is ' + minutes(before, true) + '.' : '') + (daily.n ? ' ' + tries(left(daily.date)) + '.' : '');
  }
  // Phones get the whole screen. A mouse needs no such thing.
  function fullScreen() { if (touch.matches && root.requestFullscreen && !document.fullscreenElement) try { root.requestFullscreen().catch(function () {}); } catch (e) {} }
  function go() {
    SOUND.wake(); if (state === 'replay') { fullScreen(); PLAYER.watch(); return; } if (state === 'menu' && tab !== 'stage' && SCORES && SCORES.ask.wanted()) { SCORES.ask(function () { fullScreen(); set(); }); return; } // Full screen would cover the question
    fullScreen(); if (state === 'paused' || peek) return resume(); if ((state === 'over' || state === 'done') && performance.now() - endedAt < 700) return;
    if (state === 'lobby') { if (room.on === 'lobby' && room.hosting && room.ready()) startCrew(); return; }
    if (state === 'done') { if (!guest()) enter(leg + 1); return; }
    if (state === 'over' && net) { line.stop(true); if (room.hosting) room.lobby(); else room.again(); return; }
    if (state === 'over' && racing() && s.trucks[0].home && camp + 1 < PATH.length) { camp++; tab = 'stage'; menu(); return; }
    if (state === 'over') { begin(order[0], { players: begin.players, kinds: kinds, paints: paints, coats: coats }); return; }
    if (state === 'menu') set();
  }
  // ---------- One line of radio at a time, the first time it matters ----------

  var TIPS = {
    ghost: ['The pale truck is your best run'], start: ['Hold W to drive. A and D steer', 'Slide your left thumb to steer. The gas is automatic'], boost: ['Straight road! Hold Space to boost', 'Straight road! Hold Boost'], hot: ['Too hot to boost. It’ll cool while you drive'],
    front: ['The road’s breaking up behind you. Don’t let it catch you'], fall: ['Cracks mean half the road is going. Get to the other side'], tow: ['Tucked in behind someone, you go faster. Then pull out and pass'],
    elk: ['Elk! Press H to honk', 'Elk! Tap Honk'], water: ['Fords slow you down, but cool your engine'], roll: ['Back on the road. Mind what’s behind you'], river: ['Dark water is deep. Keep to the pale side'], stuck: ['Swing the wheel from side to side to rock free', 'Slide your thumb left and right to rock free'], jump: ['Red flags mean the road stops for a bit. Fly over it'], short: ['Too slow for that one. Boost up the ramp'], utv: ['Side-by-sides crossing! Clip one for a boost'],
    up: ['Get a run at steep hills, and boost up them'], down: ['It runs away with you downhill. Brake early'],
    'big-bigtree': ['Mirrors in! Straight through the middle'], 'big-drivethru': ['In the front door and out the back. Wipe your feet'], 'big-washing': ['Low washing! Swing the wheel to shake off anything you catch', 'Low washing! Slide left and right to shake off anything you catch'],
    'worn-cracked': ['Potholes ahead. Steer round them'], 'worn-washboard': ['Washboard! Go easy on the wheel, it slides'], 'worn-ruts': ['Deep ruts slow you down and tug at the wheel'], 'worn-stones': ['Loose stones. Brake before the bends, not in them'], 'worn-ledges': ['Rock ledges. Hit them straight, and not flat out'],
    thin: ['Dark ice is thin. It cracks as soon as anyone drives on it'], slide: ['Rocks are coming down! Get past, or go round the outside'], avalanche: ['Avalanche! Get past, or go round the outside'], tower: ['That old tower’s coming down across the road. Go round the end of it'], fork: ['The orange arrow is shorter, but narrow and twisty'], track: ['The dark line is packed snow. It’s faster and grips better'], tracksand: ['The dark line is packed sand. It’s faster and grips better'],
    dusty: ['Can’t see for dust? Pull out to one side'], flags: ['Flags on a crest show which side of the road is still there'],
    two: ['Left: W A S D, Space to boost. Right: arrows, Enter to boost']
  };
  var URGENT = { thin: true, tower: true, slide: true, avalanche: true }; // These can't wait for the tip before them
  function tip(name) { if (told[name]) return; told[name] = true; if (URGENT[name]) { say(name); return; } tips.push(name); if (tips.length > 3) tips.splice(1, 1); }
  function tell(dt) {
    if (tipFor > 0 && (tipFor -= dt) <= 0) $('tip').hidden = true;
    if (tipFor <= 0 && tips.length) { var n = tips.shift(), t = TIPS[n]; text($('tip'), t ? (touch.matches && t[1]) || t[0] : n); $('tip').hidden = false; tipFor = 4.2; SOUND.call(); }
  }
  function say(words) { tips.unshift(words); if (tipFor > 0.2) tipFor = 0.2; }
  function teach() {
    if (s.link) return;
    views.forEach(function (v) {
      var t = s.trucks[v.truck]; if (t.home || t.out) return; if (s.time > SIM.FRONT.wait + 1) tip('front'); if (!two && s.time > 12 && t.heat < 0.1 && t.v > 24 && !told.boosted) tip('boost'); if (t.push) told.boosted = true; if (t.tow && s.time > 18) tip('tow');
      var worn = s.road.worn(t.s + t.v * 1.5); if (worn) tip('worn-' + worn); if (v.note && v.note.thin) tip('thin'); if (v.note && v.note.trap != null) tip(v.note.slide ? /snow|frozen|powder|blizzard/.test(s.stage.look) ? 'avalanche' : 'slide' : 'tower'); if (v.note && v.note.fork) tip('fork'); if (s.time > 7 && s.stage.track) tip(s.stage.on === 'sand' ? 'tracksand' : 'track'); if (s.stage.dusty && s.trucks.some(function (o) { return o.s > t.s + 4 && o.s - t.s < 34 && !o.out; }) && s.time > 14) tip('dusty'); if (s.things.some(function (o) { return o.what === 'flag' && o.s > t.s && o.s - t.s < 80; })) tip('flags'); if (v.note && v.note.fall) tip('fall'); if (v.note && v.note.river) tip('river'); if (v.note && v.note.jump) tip('jump'); if (v.note && v.note.hill) tip(v.note.hill > 0 ? 'up' : 'down'); if (!told.utv && s.things.some(function (o) { return o.what === 'utv' && !o.gone && o.s > t.s && o.s - t.s < 160; })) { told.utv = true; say('utv'); } if (s.stage.after && s.road.finish - t.s < 300) { told.down = true; tips = []; } /* Nothing else to say on the way to the river */ if (v.note && v.note.thing && v.note.thing.what === 'elk') tip('elk');
    });
  }

  // ---------- What just happened, seen and heard ----------

  function mineIs(n) { return views.some(function (v) { return v.truck === n; }); }
  function near(n) { var t = s.trucks[n]; return views.some(function (v) { return Math.abs(s.trucks[v.truck].s - t.s) < 70; }); }
  // Which side of the driver a truck is on, from -1 (left) to 1. In the middle when two people share the screen, since they'd hear it differently
  function side(n) {
    var t = s.trucks[views[0].truck], o = s.trucks[n]; if (two || o === t) return 0; var x = o.x - t.x, d = o.s - t.s, r = x * Math.cos(t.head) - d * Math.sin(t.head);
    return Math.max(-0.9, Math.min(0.9, 1.4 * r / (Math.hypot(x, d) + 2)));
  }

  // What the controller or phone does in your hands: strong and weak shaking from 0 to 1, and how long in milliseconds. Phones only buzz for the big ones.
  var FEEL = { roll: [1, 0.8, 420], out: [1, 1, 600], through: [0.7, 0.6, 180], knock: [0.5, 0.5, 130], rock: [0.35, 0.5, 100], stuck: [0.6, 0.4, 260], free: [0.4, 0.5, 160], splash: [0.45, 0.5, 220], kick: [0.5, 0.8, 200] }, felt = 0, buzzed = 0;
  function feel(strong, weak, ms) {
    if (still.matches) return; felt = s.time + ms / 1000;
    if (PAD.using()) PAD.shake(strong, weak, ms); else if (touch.matches && strong >= 0.4 && Math.abs(s.time - buzzed) > 0.4) try { buzzed = s.time; navigator.vibrate(Math.round(ms * 0.35)); } catch (e) {} // iPhones have no vibrate
  }
  // Between those, a controller hums along with the road
  // Every truck's engine, for the sound. A truck driven elsewhere says what its driver is doing
  function engines(me) {
    return s.trucks.map(function (o) {
      if (o.out) return null; var how = !o.far && o.does || o.input || {}, up = !(o.down > 0), mine = o === me;
      return { truck: o.kind.id, own: mine, gas: up && how.gas, brake: how.brake, push: up && o.push, air: o.air > 0, speed: o.v / 25, gap: mine || two && o === s.trucks[views[1].truck] ? 0 : Math.hypot(o.s - me.s, o.x - me.x), side: mine ? 0 : side(o.i) };
    });
  }
  function hum(t) {
    if (felt > s.time + 1) felt = 0; // A new race starts its clock again
    if (!PAD.using() || still.matches || !driving() || t.home || t.out || t.down > 0 || t.air > 0 || s.time < felt) return;
    var face = SIM.FACES[s.road.worn(t.s)], k = Math.min(1, t.v / 25), edge = s.rush > 1 ? Math.max(0, 1 - (t.s - s.front) / 60) : 0, weak = k * ((t.ground === 'rough' ? 0.35 : t.ground === 'scree' ? 0.12 : 0) + (face ? face.shake * 0.3 : 0) + (t.push ? 0.16 : 0)), strong = edge * 0.3;
    felt = s.time + 0.1; if (weak > 0.04 || strong > 0.04) PAD.shake(strong, Math.min(0.6, weak), 130);
  }
  function react() {
    s.events.splice(0).forEach(function (e) {
      var t = e.type, own = e.truck != null && mineIs(e.truck), k = e.truck != null ? s.trucks[e.truck].kind : null; if (state === 'menu' || state === 'lobby' ) return; D.event(s, e);
      if (e.truck === views[0].truck && !s.trucks[e.truck].home && state !== 'replay') { if (t === 'land') feel(0.3 + 0.7 * (e.hard || 0), 0.4, 120 + 160 * (e.hard || 0)); else if (FEEL[t]) feel.apply(null, FEEL[t]); }
      if (t === 'count') { SOUND.count(e.n); shout(e.n || 'Go!', e.n ? 0.95 : 0.8); }
      else if (t === 'through') { if (near(e.truck)) SOUND.smash(side(e.truck)); } else if (t === 'pants') { if (own) SOUND.flap(); }
      else if (t === 'splash') { if (near(e.truck)) SOUND.splash(side(e.truck)); if (own && s.trucks[e.truck].home) shout('Splash!', 2, e.truck); else if (own && s.trucks[e.truck].heat > 0.3) tip('water'); } else if (t === 'land') { if (own) SOUND.land(e.hard); }
      else if (t === 'roll') { if (near(e.truck)) SOUND.tumble(side(e.truck)); if (own) tip(e.why === 'gap' ? 'short' : e.why === 'ice' ? 'thin' : 'roll'); }
      else if (t === 'stuck') { if (near(e.truck)) SOUND.splash(side(e.truck)); if (own && !told.stuck && !s.trucks[e.truck].home) { told.stuck = true; say('stuck'); } } else if (t === 'rock') { if (own) SOUND.bump(0.35); } else if (t === 'free') { if (near(e.truck)) SOUND.splash(side(e.truck)); if (own && !s.trucks[e.truck].home) shout('Free!', 0.8, e.truck); }
      else if (t === 'knock') { if (own) SOUND.bump(0.6); } else if (t === 'kick') { if (own) { SOUND.kick(); shout('Boost!', 0.8, e.truck); } } else if (t === 'hot') { if (own) SOUND.hot(); } else if (t === 'boil') { if (own) { SOUND.boil(); tip('hot'); } } else if (t === 'cool') { if (own) SOUND.cool(); }
      else if (t === 'honk') { if (near(e.truck)) SOUND.honk(k.id, side(e.truck)); } else if (t === 'elk') SOUND.elk();
      else if (t === 'fall') { if (!own) return; var f = s.falls[e.fall], d = Math.min.apply(null, views.map(function (v) { return Math.abs(s.trucks[v.truck].s - f.s); })); SOUND.fall(1 - d / 260); }
      else if (t === 'trap') { var p = s.traps[e.trap], far = Math.min.apply(null, views.map(function (v) { return Math.abs(s.trucks[v.truck].s - p.s); })); if (far < 200) { if (p.what === 'ice') SOUND.crack(1 - far / 200); else if (p.what === 'slide') SOUND[/snow|frozen|powder|blizzard/.test(s.stage.look) ? 'avalanche' : 'slide'](1 - far / 200); else SOUND.creak(1 - far / 200); } }
      else if (t === 'home') { if (own) { SOUND.home(5 - e.n); shout(two ? NTH[e.n] : e.n === 1 ? 'First!' : NTH[e.n], 2.5, e.truck); if (e.n === 1) SOUND.best(); } }
      else if (t === 'out') { if (own) { SOUND.fall(1); SOUND.lost(); shout('Road’s gone!', 2.5, e.truck); tips = []; tipFor = 0; $('tip').hidden = true; } else if (!views.some(function (v) { return s.trucks[v.truck].out; })) say(named(e.truck) + ' went down with the road'); }
      else if (t === 'over') endIn = s.link ? 0.01 : !joins(leg) ? scenery.town ? 1.8 : 0.8 : net ? 0.4 : 0.1; // Straight on, if the road does
    });
  }

  // ---------- Input ----------

  var held = {}, aimX = null, aimMouse = false, thumbs = {}, KEYS = { a: 'left', d: 'right', w: 'gas', s: 'brake', arrowleft: 'left2', arrowright: 'right2', arrowup: 'gas2', arrowdown: 'brake2', ' ': 'push', enter: 'push2' };
  function driving() { return state === 'playing' && !s.over && !peek; }
  // Online, what's pressed goes to the clock, and the truck hears it a tick later with everyone else's
  var pressing = { steer: 0 }, honks = 0, skipping = false;
  function honk(v) { if (!driving() || s.trucks[v.truck].out) return; if (net) honks++; else s.honk(v.truck); }
  function letGo(v) { if (!v) { held = {}; thumbs = {}; aimX = null; $('steer').firstChild.style.transform = ''; ['boost', 'brake'].forEach(function (k) { $('t-' + k).classList.remove('on'); }); } }
  // What each driver on this screen is asking for right now
  function drive() {
    views.forEach(function (v, i) {
      var t = s.trucks[v.truck]; if (t.home && !s.onward || t.out) return; var x = 0, gas = false, push = false, brake = false, own = two ? (i ? ['2'] : ['']) : ['', '2'];
      own.forEach(function (n) { x += (held['right' + n] ? 1 : 0) - (held['left' + n] ? 1 : 0); gas = gas || held['gas' + n]; push = push || held['push' + n]; brake = brake || held['brake' + n]; }); x = Math.max(-1, Math.min(1, x));
      if (!i) { if (aimX !== null) x = aimX; gas = gas || touch.matches && !two; push = push || thumbs.boost; brake = brake || thumbs.brake; if (PAD.using()) { if (Math.abs(PAD.stick.x) > 0.05) x = PAD.stick.x * Math.abs(PAD.stick.x) * 0.4 + PAD.stick.x * 0.6; gas = gas || PAD.down(7); push = push || PAD.down(0); brake = brake || PAD.down(6); } }
      var input = { steer: x, gas: !!gas && !brake, push: !!push && !brake, brake: !!brake }; if (net) pressing = input; else t.input = input;
    });
  }
  function mute() { SOUND.mute(!SOUND.muted()); $('mute').setAttribute('aria-pressed', SOUND.muted()); }
  if (window.CONVOY_MUSIC) CONVOY_MUSIC.start({ game: 'no-way-back', muted: SOUND.muted, mute: mute, pause: pause, level: function () { return state === 'playing' ? (peek ? 0.5 : 1) : state === 'replay' ? PLAYER.music() : state === 'done' || state === 'over' ? 0.5 : 0; }, pace: function () { return state === 'playing' && !s.over && s.trucks[my()].s - s.front < 85 && s.time > 8 ? 1.08 : 1; } });
  $('mute').setAttribute('aria-pressed', SOUND.muted()); ['mute', 'pause'].forEach(function (id) { $(id).addEventListener('mousedown', function (e) { e.preventDefault(); }); });
  $('mute').addEventListener('click', mute); $('pause').addEventListener('click', pause); $('again').addEventListener('click', go); $('together').addEventListener('click', function () { SOUND.wake(); if (state === 'over' && performance.now() - endedAt < 700) return; if (state === 'menu' || state === 'over' && !net) room.choose(); });
  $('today').addEventListener('click', function () { SOUND.wake(); toDay(DAY.today()); }); $('campaign').addEventListener('click', function () { SOUND.wake(); tab = 'campaign'; camp = onward(); turn(); front(); }); $('past').addEventListener('click', function () { tab = 'past'; front(); });
  $('best').addEventListener('click', function () { SCORES.look('no-way-back-daily-' + day); });
  $('home').addEventListener('click', function () { SOUND.wake(); if (!tab) return; tab = ''; turn(); front(); });
  [['card-truck', 'truck'], ['card-circuit', 'circuit'], ['settings', 'settings']].forEach(function (x) { $(x[0]).addEventListener('click', function () { SOUND.wake(); slide(drawer === x[1] ? '' : x[1]); }); });
  canvas.addEventListener('pointerdown', function () { if (state === 'menu') slide(''); });
  $('units').addEventListener('click', function () { save('units', miles() ? 'kmh' : 'mph'); units(); dials(); });
  $('engines').addEventListener('click', function () { SOUND.engines(SOUND.engines() === 'new' ? 'old' : 'new'); units(); });
  $('initials').addEventListener('click', function () { SCORES.ask(function () { units(); $('again').focus({ preventScroll: true }); }); });
  function skip() { if (driving() && s.link && !guest()) { if (net) skipping = true; else s.skip = true; } }
  $('skip').addEventListener('pointerdown', function (e) { e.preventDefault(); SOUND.wake(); skip(); }); $('skip').addEventListener('mousedown', function (e) { e.preventDefault(); }); $('skip').addEventListener('click', function (e) { if (!e.detail) skip(); });
  $('restart').addEventListener('click', function () { SOUND.wake(); fullScreen(); if (daily || racing() && state === 'over') begin(order[0], { players: begin.players, kinds: kinds, paints: paints, coats: coats }); else enter(leg); });
  $('leave').addEventListener('click', function () { SOUND.wake(); if (state === 'menu') { tab = { past: 'day', stage: 'campaign' }[tab] || ''; if (!tab) turn(); front(); return; } if ((state === 'over' || state === 'done') && performance.now() - endedAt < 700) return; menu(); });
  $('room').addEventListener('click', function (e) { if (e.target.closest('#host, #join button')) fullScreen(); }); canvas.addEventListener('pointerup', function () { if (state === 'playing') fullScreen(); });
  document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement) pause(); }); root.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  document.addEventListener('touchmove', function (e) { if (e.cancelable && state === 'playing' && !peek) e.preventDefault(); }, { passive: false });

  // Anywhere on the left half steers, from wherever the thumb comes down. How far it slides is how far the wheel turns.
  var thumb = null;
  canvas.addEventListener('pointerdown', function (e) { if (!driving()) return; SOUND.wake(); if (e.pointerType === 'mouse' || two || e.clientX > root.clientWidth * 0.55 || thumb) return; e.preventDefault(); thumb = { id: e.pointerId, x: e.clientX }; aimX = 0; try { canvas.setPointerCapture(e.pointerId); } catch (x) {} });
  canvas.addEventListener('pointermove', function (e) { if (!thumb || e.pointerId !== thumb.id) return; var most = Math.min(64, root.clientWidth * 0.15), d = e.clientX - thumb.x; if (Math.abs(d) > most) thumb.x = e.clientX - Math.sign(d) * most; d = Math.max(-1, Math.min(1, d / most)); aimX = Math.abs(d) < 0.06 ? 0 : d; $('steer').firstChild.style.transform = 'translateX(' + d * ($('steer').clientWidth / 2 - 38) + 'px) rotate(' + d * 70 + 'deg)'; });
  ['pointerup', 'pointercancel'].forEach(function (n) { canvas.addEventListener(n, function (e) { if (thumb && e.pointerId === thumb.id) { thumb = null; aimX = null; $('steer').firstChild.style.transform = ''; } }); });
  ['boost', 'brake'].forEach(function (k) { var b = $('t-' + k); function off() { thumbs[k] = false; b.classList.remove('on'); } b.addEventListener('pointerdown', function (e) { e.preventDefault(); SOUND.wake(); thumbs[k] = true; b.classList.add('on'); try { b.setPointerCapture(e.pointerId); } catch (x) {} }); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off); });
  [['honk', honk]].forEach(function (o) { var b = $('t-' + o[0]); b.addEventListener('pointerdown', function (e) { e.preventDefault(); SOUND.wake(); if (views[0]) o[1](views[0]); }); b.addEventListener('click', function (e) { if (!e.detail && views[0]) o[1](views[0]); }); });
  [].forEach.call(document.querySelectorAll('#touch button'), function (b) { b.addEventListener('touchend', function (e) { e.preventDefault(); }); b.addEventListener('mousedown', function (e) { e.preventDefault(); }); });

  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target && e.target.tagName === 'INPUT') return; var k = e.key.toLowerCase(), v = views[0], w = views[1];
    if (k === 'm') { if (!e.repeat) mute(); return; } if (state === 'replay') { PLAYER.key(k, e); return; }
    if (k === 'escape' && state === 'menu' && drawer) { var was = $(drawer === 'settings' ? 'settings' : 'card-' + drawer); slide(''); was.focus(); return; }
    if (k === 'p' || k === 'escape') { if (e.repeat) return; if (peek && k === 'p') resume(); else if (state === 'playing') pause(); else if (state === 'paused' && k === 'p') resume(); return; }
    if (state !== 'playing' || peek) return; SOUND.wake(); if (k === 'n') { if (!e.repeat) skip(); return; }
    if (KEYS[k]) { e.preventDefault(); held[KEYS[k]] = true; if (document.activeElement !== canvas) canvas.focus({ preventScroll: true }); return; }
    if (k === 'h' || k === 'q') { if (!e.repeat) honk(v); } else if (k === '/') { if (!e.repeat) honk(w || v); e.preventDefault(); }
  });
  window.addEventListener('keyup', function (e) { var k = KEYS[e.key.toLowerCase()]; if (k) held[k] = false; }); window.addEventListener('blur', function () { letGo(); });
  document.addEventListener('visibilitychange', function () { if (net) line.away(document.hidden); if (document.hidden) { if (!net) pause(); if (PLAYER) PLAYER.pause(); letGo(); SOUND.quiet(); } else last = 0; });
  window.addEventListener('resize', function () { fit(); layout(); }); if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  PAD.start({
    choices: function () { return driving() ? null : [].filter.call($('panel').querySelectorAll('button, a'), function (b) { return !b.disabled && b.getClientRects().length; }); }, first: function () { return ROW.map($).filter(function (b) { return !b.hidden; })[0]; }, lost: pause,
    press: function (i) { SOUND.wake(); if (state === 'replay' && PLAYER.pad(i)) return true; if (i === 9) { if (state === 'playing' && !peek) pause(); else if (state === 'paused' || peek) resume(); return true; } if (i === 8) { mute(); return true; } if (i === 1 && (state === 'paused' || peek)) { resume(); return true; } if (!driving()) return false; if (i === 3 && s.link) { skip(); return true; } if (i === 2 || i === 1) honk(views[0]); if (i === 14 || i === 15) return true; return i < 6; }
  });

  // ---------- The end screen, and playing together ----------

  var SQUARE = { 10: '🥇', 8: '🥈', 6: '🥉', 4: '4️⃣', 2: '5️⃣', 0: '🕳️' };
  function whole(run) { return run.times.every(function (t) { return t.t; }) ? run.times.reduce(function (a, t) { return a + t.t; }, 0) : 0; }
  D.ready(function () { if (state === 'menu') portrait(); }); // The textures for finishes have come
  END = window.CONVOY_END.create({
    name: 'No Way Back', folder: 'no-way-back', icon: '🏁', box: $('share'),
    link: function (run) { return run.daily ? '?day=' + run.daily.date : ''; },
    lines: function (run) { return [(run.daily ? when(run.daily.date, 'year') + ', ' + run.by + (run.daily.n ? ', try ' + run.daily.n : '') : run.circuit) + ': ' + NTH[run.overall] + ' overall' + (whole(run) ? '' : ', ' + run.times.filter(function (t) { return t.t; }).length + ' of ' + run.times.length + ' home')].concat(run.times.map(function (t, i) { return SQUARE[run.places[i]] + ' ' + t.name + (t.t ? ' ' + minutes(t.t / 100, true) : ''); })); },
    // The time for the whole rally, or the place if the road took a stage
    head: function (run) {
      var all = whole(run), home = run.times.filter(function (t) { return t.t; }).length, place = NTH[run.overall];
      return { big: all ? minutes(all / 100, true) : place, small: all ? place + ' overall, ' + run.circuit + (run.daily ? ', ' + run.by + (run.daily.n ? ', try ' + run.daily.n : '') : '') : 'overall, ' + home + ' of ' + run.times.length + ' home', rows: run.times.map(function (t, i) { return t.t ? [t.name, minutes(t.t / 100, true), NTH[5 - run.places[i] / 2 + 1] + (t.best ? ', my best yet' : '')] : [t.name, '', 'Fell with the road']; }) };
    }, scene: photo
  });
  // The picture is of the moment the trucks were closest together, or somebody was flying.
  function watch(dt) {
    if ((lookIn -= dt) > 0 || s.time < 4 || s.over || s.link) return; lookIn = 0.4; var t = s.trucks[views[0].truck], close = s.trucks.filter(function (o) { return o !== t && !o.down && o.s > t.s && o.s - t.s < 45; }).length, good = close * 3 + (t.s - s.front < 80 ? 2 : 0) + (t.air > 0.2 ? 5 : 0) + (Math.abs(t.slip) > 0.15 ? 1 : 0) + leg * 0.2;
    if (t.down <= 0 && !t.out && (!moment || good >= moment.good)) moment = { good: good, stage: at, truck: t.i, time: s.time, front: s.front, rows: s.trucks.map(function (t) { return { s: t.s, x: t.x, y: t.y, v: t.v, head: t.head, steer: t.steer, air: t.air }; }), gone: s.things.filter(function (o) { return o.gone; }).map(function (o) { return o.i; }) };
  }
  function photo() {
    var i = moment ? moment.stage : at, p = new SIM.Sim(STAGES[i], { road: road(i), kinds: kinds, paints: paints.map(coat) }), was = scenery.on, town = scenery.town; if (moment) { p.time = moment.time; p.front = moment.front; p.trucks.forEach(function (t, n) { Object.assign(t, moment.rows[n]); }); moment.gone.forEach(function (n) { p.things[n].gone = 0.01; }); }
    // On the way past, dust from now would hang in the wrong place
    if (was !== i) { scenery(i); } else D.clear(); for (var n = 0; n < 40; n++) D.tick(p, 1 / 60, true); var c = D.photo(p, { truck: moment ? moment.truck : 0 }, 1200, 490); if (was !== i) scenery(was, town); D.clear(); layout(); return c;
  }
  function here() { two = true; net = null; begin(order[0], { players: 2 }); }

  // ---------- Racing online ----------

  // Everyone drives their own truck on their own device. The host decides the rest: the road, the rivals, places and points. online.js and assets/rewind.js have the details.
  // net: { me: my truck, next: seconds to the next stage, note, helped, ever, old, hold }
  var NEXT = 20; // seconds between stages, so nobody waits long for the host
  line = window.HOT_ONLINE({
    room: { get hosting() { return room.hosting; }, get code() { return room.code; }, get run() { return room.run; }, set run(v) { room.run = v; }, send: function (m) { room.send(m); }, tell: function (n, m) { room.tell(n, m); }, playing: function (n) { room.playing(n); } },
    sim: function () { return s; }, press: function () { var v = CREW.press(driving() ? pressing : { steer: 0 }, honks, skipping); if (!s.link) skipping = false; return v; },
    ran: function (old) { if (film && !s.link) film.step(); if (!old) trace(); }, events: function () { react(); }, over: function () { s.events.push({ type: 'over' }); react(); },
    hand: function (n, person, first) {
      if (n === net.me) { if (!person) { net.helped = net.ever = true; if (SCORES) SCORES.drop(); } return; }
      if (!first) say(named(n) + (person ? ' has a friend at the wheel' : '’s driver is away. The computer has the wheel'));
    },
    setup: function () { return CREW.setup({ day: daily ? daily.date : '', first: order[0], leg: leg, link: !!s.link, kinds: kinds, paints: paints, coats: coats, people: begin.players, who: s.who, done: Object.keys(got).filter(function (k) { return k < leg + (s.link ? 1 : 0); }).map(function (k) { return { points: got[k], homes: homes[k] }; }) }); },
    begin: function (m, o) {
      var r = CREW.readSetup(m, FIXED, PAINTS.length, function (first) { if (first >= PLAIN) throw new Error('the campaign is for one'); return CIRCUITS.filter(function (c) { return c.stages.indexOf(STAGES[first].id) >= 0; })[0].stages.length; }), late = o.late;
      if (r.day) setDay(r.day);
      if (o.again) {
        var here = leg === r.leg && !s.link && !got[leg], on = !r.link && !!s.link && r.leg === leg + 1 && state === 'playing'; if (r.link && here && state === 'playing') decide(r.done[leg]);
        if (state === 'playing' && !s.link && s.over && !got[leg]) finish(); past(r.done); pressing = { steer: 0 }; (r.link ? connect : enter)(r.leg, { who: r.who, late: late, on: on }); return;
      }
      net = { me: o.you, next: NEXT }; two = false; begin(r.first, { players: r.people, kinds: r.kinds, paints: r.paints, coats: r.coats, done: r.done, leg: r.leg, link: r.link, who: r.who, late: late });
    }
  });
  // At the start line until everyone's device is ready
  function holding() { return !!net && s.time < -2.99 && line.waiting(); }
  var asked = false; // For initials, once
  // A host whose page reloads comes back to the same day's race
  function hosted(date) { try { if (date) sessionStorage.setItem('hot-seat-day', date); else sessionStorage.removeItem('hot-seat-day'); } catch (e) {} }
  function lobby(v) {
    if (room.hosting) hosted(CIRCUITS[round].date || '');
    SOUND.wake(); if (state === 'playing' || state === 'paused' || state === 'done') stats('end', 'left'); END.drop(); line.stop(); net = daily = null; two = false; peek = false; SOUND.quiet();
    if (state !== 'lobby') { state = 'lobby'; circuit(round); demo(order[0]); } if (v.part === 'lobby') choices(); if (v.part === 'lobby' && SCORES && !asked && SCORES.ask.wanted()) { asked = true; SCORES.ask(function () {}); }
    show(v.title, v.note, { again: v.start && 'Start', leave: v.back }, v.part || 'room');
  }
  function startCrew() {
    var people = room.seats.length; room.computers = 5 - people; var players = room.start(); room.computers = 0;
    var all = CREW.line(players.map(function (p, n) { return !p ? null : !n ? look() : p.look && typeof p.look === 'object' ? p.look : { kind: n, paint: n, coat: 0 }; }), PAINTS.length);
    net = { me: 0, next: NEXT }; two = false; line.start(players.map(function (p) { return !!p && !p.away; })); begin(order[0], { players: people, kinds: all.kinds, paints: all.paints, coats: all.coats });
  }
  room = window.CONVOY_ROOM({
    game: 'no-way-back', name: 'No Way Back', version: 15, most: 5, box: $('room'), go: $('again'), colors: ['#8FA3AB', '#8FA3AB', '#8FA3AB', '#8FA3AB', '#8FA3AB'], place: 'truck', here: function () { SOUND.wake(); here(); },
    show: lobby, look: look,
    // Everyone in the lobby sees the circuit the host has picked
    about: function () { return { n: round, day: CIRCUITS[round].date || '' }; },
    told: function (v) { var d = CREW.readDay(v && v.day), n = d ? DAILY : CREW.num(v && v.n, 0, CYCLE - 1); if (d) setDay(d); if (seen === n && $('stages').querySelector('b') && $('stages').querySelector('b').textContent === CIRCUITS[n].name) return; seen = Math.floor(n); choices(); $('stages').hidden = false; },
    joined: function () { SOUND.call(); },
    took: function (n) { line.hand(n, true); }, left: function (n) { line.hand(n, false); }, away: function (n, is) { line.hand(n, !is); },
    hostAway: function () { say('The host has stepped away. The race goes on'); },
    background: function (dt) { if (state === 'playing') advance(dt); else if (state === 'done') wait(dt); line.wire(dt); },
    message: function (n, m) { line.message(n, m); }
  });
  // For Trail Crew's campsites: how many trucks this visit has brought home
  room.hook({ view: '#view', begin: function () { homeHere = 0; }, progress: function () { return homeHere; } });

  // ---------- Frames ----------

  function frame(now) {
    requestAnimationFrame(frame); var dt = last ? Math.min(net ? 0.5 : 0.1, (now - last) / 1000) : 0; last = now; clock += dt;
    room.beat(dt); if (state === 'playing') advance(dt); else if (state === 'done') wait(dt); else if (state === 'menu' || state === 'lobby') play(dt); else if (state === 'replay') dt = PLAYER.frame(dt);
    line.wire(dt); views.forEach(function (v) { if (s.players[v.player]) v.truck = s.players[v.player].truck; });
    if (state !== 'paused' || layout.stale) between(net ? line.between() : owed / SIM.STEP, function () { line.smooth(function () { D.draw(s, views, { calm: still.matches, time: s.time, dt: dt, kmh: !miles(), ghost: ghost(s.time + (net ? 0 : owed - SIM.STEP)), inside: !!s.link || s.onward }); }); if (s.link) root.classList.toggle('dark', D.where().dark > 0.5); views.forEach(function (v) { dial(v); lights(v); }); }); measure(dt);
  }
  // Steps and frames don't line up, so what's drawn is part of the way from the last step to this one. Otherwise the road judders.
  var LERP = ['s', 'x', 'y', 'head'];
  function between(k, paint) {
    var T = s.trucks, now = T.map(function (t) { return LERP.map(function (c) { return t[c]; }); }); T.forEach(function (t) { if (t.old && Math.abs(t.old[0] - t.s) < 3 && Math.abs(t.old[1] - t.x) < 1) LERP.forEach(function (c, i) { t[c] = t.old[i] + (t[c] - t.old[i]) * k; }); });
    try { paint(); } finally { T.forEach(function (t, n) { LERP.forEach(function (c, i) { t[c] = now[n][i]; }); }); }
  }
  function step() { s.trucks.forEach(function (t) { t.old = [t.s, t.x, t.y, t.head]; }); s.step(); }
  function play(dt) { owed += dt; while (owed >= SIM.STEP) { owed -= SIM.STEP; step(); s.events.length = 0; } if (s.time > 45 || s.over) { var i = at; demo(i); } D.tick(s, dt, still.matches); }
  // `quick` is for tests that jump ahead and don't look on the way: no dust or tracks, and the dials wait until the end
  function advance(dt, quick) {
    if (net) { if (holding()) shout('Get ready', 0.2); else if (line.stalled()) shout(line.stalled(), 0.2); drive(); line.frame(dt); } // The clock says how many steps are due
    else { owed += dt; drive(); var n = 0; while (owed >= SIM.STEP && n++ < 60) { owed -= SIM.STEP; step(); if (film && !s.link) film.step(); trace(); react(); } if (n >= 60) owed = 0; }
    if (!quick) { D.tick(s, dt, still.matches); dials(); } tell(dt); teach(); watch(dt);
    hear(dt);
    rollOn(dt);
  }
  function hear(dt) {
    var t = s.trucks[views[0].truck], by = null, close = s.trucks.reduce(function (a, o) { var k = 1 - Math.abs(o.s - t.s) / 40; if (o === t || o.out || k <= a) return a; by = o.i; return k; }, 0); hum(t);
    if (!document.hidden) SOUND.frame({ speed: t.v / 25, rumble: t.home ? 0 : Math.max(0, 1 - (t.s - s.front) / 190) * (s.rush > 1 ? 1 : 0), push: t.push, heat: t.heat * 0.9, boiling: false, slip: Math.min(1, Math.abs(t.slip) * 3), ground: t.ground === 'rock' ? 'gravel' : t.ground, air: t.air > 0, truck: t.kind.id, near: close, cars: engines(t), side: by === null ? 0 : side(by), wind: Math.min(1, t.v / 36) }, dt);
  }
  // Between stages. Online, the next one starts by itself.
  function wait(dt) {
    if (net) { net.next -= dt; text($('note'), net.note + '\n' + (net.next > 0 ? 'It starts in ' + Math.ceil(net.next) + '.' : 'Here we go.')); if (net.next <= 0 && room.hosting) { enter(leg + 1); return; } }
    D.tick(s, dt, still.matches); if (net) { line.frame(dt); s.events.length = 0; return; } owed += dt; while (owed >= SIM.STEP) { owed -= SIM.STEP; step(); s.events.length = 0; }
  }
  // A phone that can't keep up draws fewer pixels.
  var slow = 0;
  function measure(dt) { if (!dt || dt > 0.09 || document.hidden) return; fps += (1 / dt - fps) * 0.03; if (fps < 44 && state === 'playing') { if ((slow += dt) > 2.5 && sharp > 1) { sharp = Math.max(1, sharp - 0.35); slow = 0; fps = 60; layout(); } } else slow = 0; }

  // Replays: replay.js keeps them, replay-player.js shows them. This is what the player may do to the game
  if (window.HOT_PLAYER && D) PLAYER = window.HOT_PLAYER.create({
    root: root, draw: D, stages: STAGES, circuits: CIRCUITS, still: still, touch: touch, road: road, scenery: scenery, real: function (d) { return !!DAY && DAY.real(d); }, setDay: setDay, when: when, minutes: minutes, show: show, react: react, layout: layout, dials: dials, play: play, menu: menu, icon: icon,
    ask: function () { state = 'replay'; }, film: function () { return film; }, paint: function (n) { return PAINTS[n]; }, dress: function (d) { kinds = d.kinds; paints = d.paints; wear(d.coats); return paints.map(coat); },
    stage: function (sim, truck) { s = sim; at = STAGES.indexOf(s.stage); notes = takeNotes(s); owed = 0; views = [{ player: truck, truck: truck, fly: 1 }]; $('huds').textContent = ''; hud(views[0]); $('touch').hidden = $('tip').hidden = $('panel').hidden = true; root.classList.remove('menu', 'busy'); layout(); dials(); canvas.focus({ preventScroll: true }); },
    follow: function (truck) { var v = views[0]; v.player = v.truck = truck; v.called = null; $('huds').textContent = ''; hud(v); layout(); dials(); }, view: function () { return views[0]; }, sound: hear, quiet: function () { SOUND.quiet(); }
  });
  var byHand = drive;
  window.HOT_GAME = { end: END, sim: function () { return s; }, state: function () { return state; }, room: room, net: function () { return net; }, views: function () { return views; }, stage: function () { return at; }, leg: function () { return leg; }, order: function () { return order; }, circuit: function () { return CIRCUITS[round]; }, day: function () { return daily; }, tab: function () { return tab; }, campaign: function () { return { at: camp, path: PATH }; }, notes: function () { return notes; }, total: function () { return score(my()); }, my: my, line: function () { return line; }, homes: function () { return homes; }, fps: function () { return fps; }, draw: D, player: function () { return PLAYER; }, film: function () { return film; }, begin: begin, enter: enter, drive: function (how) { drive = how ? function () { views.forEach(function (v) { var t = s.trucks[v.truck]; if (!t.home && !t.out) { var pace = t.pace, burn = t.burn, want = s.mate(t, how); if (net) { pressing = want; t.pace = pace; t.burn = burn; } else t.input = want; } }); } : byHand; }, trip: trip, skip: skip, ghost: function () { return s && ghost(s.time); }, drive: function (how) { drive = how ? function () { views.forEach(function (v) { var t = s.trucks[v.truck]; if (!t.home && !t.out) { var pace = t.pace, burn = t.burn, want = s.mate(t, how); if (net) { pressing = want; t.pace = pace; t.burn = burn; } else t.input = want; } }); } : byHand; }, trip: trip, skip: skip, ghost: function () { return s && ghost(s.time); }, advance: function (sec) { for (var i = 0, was = s; i < sec * 60 && state === 'playing' && s === was; i++) advance(1 / 60); } /* Stops where the race does */ };
  if (!D) { // Very old devices, and browsers with graphics turned off
    state = 'none'; show('No Way Back', 'This game draws in 3D, and this browser can’t right now. Turning on graphics acceleration in its settings may help. The other games don’t need it.', { games: true }); $('keys').hidden = true; root.classList.add('menu'); return;
  }
  // A link to a day opens that day. One that hasn't come yet, or never will, opens today's.
  (function () {
    if (!DAY || !DAY.real(DAY.today())) return; var asked = new URLSearchParams(location.search).get('day'); if (!asked) try { asked = sessionStorage.getItem('hot-seat-day'); } catch (e) {}
    if (asked) { tab = 'day'; day = DAY.real(asked) ? asked : DAY.today(); }
  })();
  menu(); room.enter(); if (PLAYER) PLAYER.enter(); requestAnimationFrame(frame);
})();
