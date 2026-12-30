// Supply Line together, on together.html: up to three people, each on their own device. There are two ways to play.
//
// Neighbors: everyone runs a map of their own, and only goods cross the border. near.js has the rules. The host passes on
// what each map says about itself, and keeps a copy of each, so it can keep someone's trucks going while they're away.
//
// Shared map: everyone builds on one map. The rules have no chance in them, so each device works out the whole map by itself.
// The host says which changes happen at which tick, and everyone makes them at that same tick. Now and then the host sends a
// number worked out from everything on its map, and a guest whose own number is different asks for a fresh copy.
//
// Either way the host keeps the clock, and nobody runs ahead of it. Everything a guest needs to start, or to catch up after
// a lost connection, is in one message, `world`. A guest who hears about a game it doesn't have asks for it until it comes.
// game.js calls the functions at the bottom.
(function () {
  'use strict';
  var DATA = window.SUPPLY_DATA, SIM = window.SUPPLY_SIM, NEAR = window.SUPPLY_NEAR, GOODS = DATA.GOODS, KINDS = DATA.BUILDINGS, P = SIM.Sim.prototype, STEP = SIM.STEP;
  var VERSION = 5, MOST = 3, COLORS = ['#C9602B', '#3C6E8A', '#6F9A5B'], INK = '#22333F', CREAM = '#FBF6EA', KEY = 'supply-line-together-';
  var CHUNK = 9000, BIG = 3e6;       // Long texts go in pieces, because one message holds about 16,000 characters.
  var TURN = 0.1, NEWS = 0.5, SAVE = 6, CHECK = 120; // Seconds between messages, between copies of a map, and ticks between checks.
  var api, room, $, on = false, quiet = false;
  var mode = 'near', map = 0, fresh = false, run = 0, me = 0, players = [], mine = null, all = [null, null, null];
  var clock = 0, sent = 0, log = [], queue = [], known = 0, sums = {}, speed = 1, held = null, votes = [], inside = false, after = null, lost = 0;
  var saves = [], stand = [], visiting = null, home = null, pointing = false, pings = [], cursors = [], getting = {}, asked = {}, due = {}, begun = '';

  function read(k) { try { return JSON.parse(localStorage.getItem(KEY + k)); } catch (e) { return null; } }
  function write(k, v) { try { if (v === null) localStorage.removeItem(KEY + k); else localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) {} }
  // People type these, and they come from other devices. They're only ever shown as plain text.
  function tidy(name) { return String(name === undefined || name === null ? '' : name).replace(/[^\p{L}\p{N} .'’-]/gu, '').trim().slice(0, 12); }
  function whole(n, most) { return Number.isInteger(n) && n >= 0 && n <= most; }
  function every(what, seconds) { var now = performance.now(); if (now < (due[what] || 0)) return false; due[what] = now + seconds * 1000; return true; }
  function nameOf(n) { return n === me ? 'You' : (players[n] || {}).name || 'Someone'; }
  function mapOf(n) { return DATA.REGIONS[(players[n] || {}).map || 0]; }
  function whoHas(m) { for (var n = 0; n < players.length; n++) if (players[n].map === m) return n; return -1; }
  function low(g) { return GOODS[g].name.toLowerCase(); }

  // ---------- Changes to a shared map ----------

  // Everything a player can do to the map, with what it's given. Cells are checked, because they can come from another device.
  function cells(s, list) { return Array.isArray(list) && list.length > 0 && list.length < 500 && list.every(function (c) { return whole(c, s.size - 1); }); }
  function one(s, c) { return whole(c, s.size - 1); }
  var DO = {
    build: function (s, a) { return typeof a[0] === 'string' && one(s, a[1]) && P.build.call(s, a[0], a[1]); },
    remove: function (s, a) { return cells(s, a[0]) && P.remove.call(s, a[0]); },
    draw: function (s, a) { return cells(s, a[0]) && P.draw.call(s, a[0], !!a[1]); },
    direct: function (s, a) { return cells(s, a[0]) && P.direct.call(s, a[0]); },
    turn: function (s, a) { return one(s, a[0]) && P.turn.call(s, a[0]); },
    overpass: function (s, a) { return one(s, a[0]) && P.overpass.call(s, a[0]); },
    pave: function (s, a) { return one(s, a[0]) && P.pave.call(s, a[0]); },
    bridge: function (s, a) { return cells(s, a[0]) && P.bridge.call(s, a[0]); },
    unbridge: function (s, a) { var o = one(s, a[0]) && s.ownAt(a[0]); if (!o) return false; P.unbridge.call(s, o); s.mend(); return true; },
    supply: function (s, a) { var b = one(s, a[0]) && s.buildings[a[0]]; return b && b.kind === 'crossing' ? P.supply.call(s, a[0], true) : 0; },
    moveOn: function (s) { return P.moveOn.call(s, true); },
    addTruck: function (s, a) { return one(s, a[0]) && one(s, a[1]) && !!GOODS[a[2]] && P.addTruck.call(s, a[0], a[1], a[2]); },
    takeTruck: function (s, a) { return one(s, a[0]) && one(s, a[1]) && !!GOODS[a[2]] && P.takeTruck.call(s, a[0], a[1], a[2]); },
    undo: function (s, a) { return takeBack(s, a[0]); }
  };
  function act(s, name, args) {
    if (!Object.prototype.hasOwnProperty.call(DO, name) || !Array.isArray(args)) return null;
    inside = true;
    try { return DO[name](s, args); } finally { inside = false; }
  }
  // Undo takes back what you did, and leaves alone what the others have done since. So it's sent as the difference you made.
  function difference(was, now) {
    var d = { l: [], o: [], b: [], g: [], h: [], add: [], gone: [] };
    was.links.forEach(function (v, i) { if (v !== now.links[i]) d.l.push([i, v, now.links[i]]); });
    [['o', 'over'], ['b', 'buildings']].forEach(function (k) { var x = was[k[1]], y = now[k[1]]; Object.keys(Object.assign({}, x, y)).forEach(function (c) { if (x[c] !== y[c]) d[k[0]].push([+c, x[c] || 0, y[c] || 0]); }); });
    var g = was.gravel.split(','), h = now.gravel.split(','); g.concat(h).forEach(function (c) { if (c && (g.indexOf(c) < 0) !== (h.indexOf(c) < 0)) d.g.push([+c, g.indexOf(c) < 0 ? 0 : 1]); });
    was.hauls.forEach(function (w) { var n = now.hauls.filter(function (x) { return x[0] === w[0] && x[1] === w[1] && x[2] === w[2]; })[0], k = w[3] - (n ? n[3] : 0); if (k > 0) d.h.push([w[0], w[1], w[2], k]); });
    var a = JSON.parse(was.own), b = JSON.parse(now.own); function has(list, o) { return list.some(function (p) { return p.id === o.id; }); }
    b.forEach(function (o) { if (!has(a, o)) d.add.push(o.id); }); a.forEach(function (o) { if (!has(b, o)) d.gone.push(o); });
    return d;
  }
  function takeBack(s, d) {
    if (!d || typeof d !== 'object' || ['l', 'o', 'b', 'g', 'h', 'add', 'gone'].some(function (k) { return !Array.isArray(d[k]) || d[k].length > 2000; })) return false;
    var to = s.design(), own = JSON.parse(to.own), gravel = {}, last = s.size - 1;
    d.l.forEach(function (e) { if (whole(e[0], s.size * 4 - 1) && whole(e[1], 2) && to.links[e[0]] === e[2]) to.links[e[0]] = e[1]; });
    d.o.forEach(function (e) { if (whole(e[0], last) && whole(e[1], 2) && (to.over[e[0]] || 0) === e[2]) { if (e[1]) to.over[e[0]] = e[1]; else delete to.over[e[0]]; } });
    d.b.forEach(function (e) { var k = KINDS[e[1]]; if (!whole(e[0], last) || (to.buildings[e[0]] || 0) !== e[2] || KINDS[e[2]] && (KINDS[e[2]].site || KINDS[e[2]].cross)) return; if (!e[1]) delete to.buildings[e[0]]; else if (k && !k.site && !k.cross && k.on === s.spot(e[0]) && s.unlocked(e[1])) to.buildings[e[0]] = e[1]; });
    (to.gravel || '').split(',').forEach(function (c) { if (c) gravel[c] = 1; });
    d.g.forEach(function (e) { if (!whole(e[0], last)) return; if (e[1]) { if (s.mud(e[0]) && Object.keys(gravel).length - Object.keys(s.gravel).length < s.loads()) gravel[e[0]] = 1; } else delete gravel[e[0]]; }); to.gravel = Object.keys(gravel).join();
    own = own.filter(function (o) { return o.done || d.add.indexOf(o.id) < 0; });
    d.gone.slice(0, 5).forEach(function (o) { // A bridge taken down by mistake. It has to fit where it says it stood.
      var g = o && cells(s, o.cells) && o.cells.length > 2 && whole(o.d, 3) && s.gap(o.cells[0], o.d);
      if (g && g.join() === o.cells.join()) own.push({ id: s.ids++, cells: g, d: o.d, done: o.done === true, needs: s.price(), was: [s.ground[g[0]], s.ground[g[g.length - 1]]] });
    });
    to.own = JSON.stringify(own);
    d.h.forEach(function (e) { if (!whole(e[0], last) || !whole(e[1], last) || !GOODS[e[2]] || !whole(e[3], 200)) return; var h = to.hauls.filter(function (h) { return h[0] === e[0] && h[1] === e[1] && h[2] === e[2]; })[0]; if (h) h[3] += e[3]; else to.hauls.push([e[0], e[1], e[2], e[3]]); });
    P.restore.call(s, to);
    return true;
  }
  // On a shared map the game's own calls come through here. The host makes the change at once. A guest tries it on a copy, to
  // know straight away if it's allowed, and sends it to the host.
  function bind(s) {
    Object.keys(DO).concat('restore').forEach(function (name) {
      if (name === 'undo') return;
      s[name] = function () {
        var a = [].slice.call(arguments);
        if (inside || name === 'supply' && !a[1] || name === 'moveOn' && !a[0]) return P[name].apply(s, a);
        if (name === 'restore') return a[0].after ? order('undo', [difference(a[0], a[0].after)]) : null;
        if (name === 'unbridge') return order(name, [a[0].cells[1]]);
        return order(name, a);
      };
    });
    return s;
  }
  function order(name, args) {
    var on = mine, got, plain = name === 'addTruck' || name === 'takeTruck';
    if (!room.hosting) { on = SIM.load(mine.save()); if (!on) return null; }
    got = act(on, name, args);
    if (!got || got.n === 0) return got;
    if (!plain) { after = on.design(); if (typeof got === 'object' && got.links) got.after = after; }
    if (room.hosting) log.push([mine.tick, name, args]); else room.send({ t: 'do', run: run, w: mine.W, n: name, a: args });
    return got;
  }
  // A number from everything that matters on the map. Two devices with the same number have the same map.
  function sum(s) {
    var h = 7; function add(v) { h = Math.imul(h ^ (v | 0), 16777619) ^ h >>> 13; }
    add(s.stage); add(s.trucks.length); add(s.bonus); add(s.ids);
    s.trucks.forEach(function (t) { add(t.id); add(t.p * 1e6); add(t.at); if (t.cur) { add(t.cur.c * 8 + t.cur.d); add(t.cur.k); } });
    s.links.forEach(function (v, i) { if (v) add(i * 3 + v); });
    Object.keys(s.buildings).forEach(function (c) { add(c); var k = s.buildings[c].stock; Object.keys(k).sort().forEach(function (g) { add(k[g]); }); add(s.buildings[c].busy * 1e6); });
    return h | 0;
  }

  // ---------- Starting, saving and stopping ----------

  // A saved map can be from another evening. Its clock is set to this one, and what's been waiting has waited just as long.
  function setClock(s, tick) { var by = tick - s.tick; if (!by) return s; s.tick = tick; s.time = tick * STEP; s.trucks.forEach(function (t) { if (t.since >= 0) t.since += by * STEP; }); s.recent = s.recent.map(function (r) { return r + by; }); return s; }
  function saved() { var o = read(mode === 'near' ? 'near' : DATA.REGIONS[map].id); return o && (o.maps || o.sim) ? o : null; }
  function start() { // The host's.
    if (!room.ready()) return;
    var seats = room.start(), old = fresh ? null : saved(), taken = {};
    reset(); on = true; me = 0; run = room.run + '-' + Math.random().toString(36).slice(2, 7);
    players = seats.map(function (seat, n) { return { name: n ? tidy(seat && seat.look && seat.look.name) || 'Friend ' + n : myName() || 'Host', here: true, map: -1 }; }); votes = players.map(function () { return 1; });
    if (mode === 'near') {
      old = old || { maps: [], tick: 0 }; clock = old.tick || 0;
      function give(p, m) { p.map = m; taken[m] = 1; }
      players.forEach(function (p) { for (var m = 0; m < 3; m++) if (!taken[m] && p.map < 0 && old.maps[m] && old.maps[m].name === p.name) give(p, m); }); // The map they had.
      players.forEach(function (p) { [1, 0].forEach(function (had) { for (var m = 0; m < 3; m++) if (!taken[m] && p.map < 0 && !!old.maps[m] === !!had) give(p, m); }); });
      saves = old.maps.slice(); for (var m = 0; m < 3; m++) if (saves[m] && !taken[m]) saves[m].idle = true;
      players.forEach(function (p) {
        var s = null; try { s = old.maps[p.map] && SIM.load(old.maps[p.map].sim); } catch (e) {}
        s = setClock(s || NEAR.start(p.map, 1 + Math.floor(Math.random() * 1e9)), Math.floor(clock));
        saves[p.map] = { name: p.name, sim: s.save() }; all[p.map] = NEAR.clean(NEAR.tell(s));
        if (p === players[0]) mine = s;
      });
    } else {
      players.forEach(function (p) { p.map = map; });
      try { mine = old && SIM.load(old.sim); } catch (e) {}
      mine = bind(mine || new SIM.Sim(DATA.REGIONS[map], 1 + Math.floor(Math.random() * 1e9))); clock = mine.tick;
    }
    sent = mine.tick; begin();
  }
  function reset() { on = false; mine = visiting = home = held = after = null; all = [null, null, null]; players = []; log = []; queue = []; known = sent = clock = lost = 0; sums = {}; speed = 1; saves = []; stand = []; pings = []; cursors = []; getting = {}; asked = {}; due = {}; pointing = false; bar(); }
  function begin(keep) {
    var again = begun === run; begun = run;
    api.open(mine, { paused: !!held, keep: keep, memory: again && home || (keep ? api.memory() : null) }); home = null;
    api.speed(speed, speed + '×'); bar(); if (held) halt();
    if (again) return;
    api.stats('start', { level: mine.stage + 1, map: mine.region.id }); api.stats('event', 'played-online', { players: players.length });
    if (!held) api.say(mine.region.name, mode === 'near' ? (mine.tick > 300 ? 'Welcome back. ' : '') + 'You make ' + low(mine.region.special) + (mine.tile() < NEAR.LATER ? ', and later ' : ' and ') + low(NEAR.SECOND[mine.region.near - 1]) + ', for the neighbors.' : 'One map for all of you. Everyone can build anywhere.', 5);
  }
  function store() {
    if (!on || !mine) return;
    if (mode === 'team') { write(mine.region.id, { sim: mine.save(), at: Date.now() }); return; } // Everyone keeps a copy, so any of them can host next time.
    if (!room.hosting) return;
    saves[mine.region.near - 1] = { name: players[0].name, sim: mine.save() };
    write('near', { tick: Math.floor(clock), at: Date.now(), maps: [0, 1, 2].map(function (m) { var v = saves[m]; return v ? { name: v.name, sim: stand[m] ? stand[m].save() : v.sim } : null; }) });
  }
  function stop() { store(); reset(); $('game').classList.remove('visiting'); }

  // ---------- The clock ----------

  function trade(s) { if (mode === 'near') { all[s.region.near - 1] = NEAR.tell(s); NEAR.step(s, all); } }
  function step(s) { inside = true; try { s.step(); } finally { inside = false; } if (!visiting || s !== visiting.sim) trade(s); } // A map that's only looked at doesn't trade.
  // Runs a map up to now, for at most a few milliseconds, so catching up doesn't freeze the page.
  function upTo(s, tick, then, budget) {
    var end = performance.now() + (budget || 14);
    while (s.tick < tick) { step(s); if (then) then(); if (performance.now() > end) return; }
  }
  function go(dt) {
    if (!on || !mine) return;
    if (room.hosting) {
      if (!held) clock += dt * speed / STEP;
      if (clock - mine.tick > 90 && !document.hidden) clock = mine.tick + 90; // A slow device sets the pace for a while, rather than falling ever further behind.
    } else if (clock < known) { clock = Math.min(known, clock + dt * speed / STEP); if (known - clock > 9) clock += (known - clock) * Math.min(1, dt * 3); }
    var now = Math.floor(clock);
    if (mode === 'team' && !room.hosting) {
      changes(); upTo(mine, now, function () { check(); if (!visiting) api.news(); changes(); }, 24);
    } else upTo(mine, now, function () { check(); if (!visiting) api.news(); }, 24);
    if (visiting && visiting.sim) upTo(visiting.sim, now, null, 8);
    if (visiting && visiting.sim) visiting.sim.events.length = 0;
    stand.forEach(function (s) { if (s) { upTo(s, now, null, 8); s.events.length = 0; } });
  }
  // A guest makes the host's changes, each at its own tick.
  function changes() {
    var any = false;
    while (queue.length && queue[0][0] <= mine.tick) { var c = queue.shift(); if (c[0] < mine.tick) { want(); return; } try { act(mine, c[1], c[2]); } catch (e) { want(); } any = true; }
    if (any && !visiting) api.fresh();
  }
  function check() {
    if (mode !== 'team' || mine.tick % CHECK) return;
    sums[mine.tick] = sum(mine); delete sums[mine.tick - CHECK * 20];
    if (room.hosting) return;
    compare(mine.tick);
  }
  var theirs = {};
  function compare(tick) { if (theirs[tick] === undefined || sums[tick] === undefined) return; if (theirs[tick] !== sums[tick]) { lost++; want(); } delete theirs[tick]; }

  // ---------- Messages ----------

  function post(n, m, text) { // Long texts, to place n, or to the host if n is -1.
    var id = Math.random().toString(36).slice(2, 8), many = Math.ceil(text.length / CHUNK);
    for (var i = 0; i < many; i++) { var part = Object.assign({}, m, { id: id, i: i, of: many, x: text.slice(i * CHUNK, (i + 1) * CHUNK) }); if (n < 0) room.send(part); else room.tell(n, part); }
  }
  function collect(from, m) { // The whole text once every piece is here, and until then null.
    if (typeof m.x !== 'string' || m.x.length > CHUNK || !whole(m.of, BIG / CHUNK) || !whole(m.i, m.of - 1) || typeof m.id !== 'string') return null;
    var k = from + m.t, g = getting[k]; if (!g || g.id !== m.id) g = getting[k] = { id: m.id, n: 0, all: [] };
    if (g.all[m.i] === undefined) { g.all[m.i] = m.x; g.n++; }
    if (g.n < m.of) return null;
    delete getting[k]; return g.all.join('');
  }
  function flush(full) { // The host's word on what time it is, and what happened since the last one.
    var m = { t: 'turn', run: run, a: sent, b: mode === 'team' ? mine.tick : Math.floor(clock), p: held ? [held.n, held.why] : 0, s: speed };
    if (log.length) { m.c = log; log = []; }
    if (mode === 'team') { var k = Math.floor(mine.tick / CHECK) * CHECK; if (sums[k] !== undefined) m.h = [k, sums[k]]; m.at = cursors.map(function (c) { return c && performance.now() - c.at < 1500 ? [c.c, c.k] : 0; }); }
    if (full) { m.w = players.map(function (p, n) { return [p.name, p.map, p.here ? 1 : 0, votes[n] || 1]; }); if (mode === 'near') m.all = all; }
    sent = m.b; room.send(m);
  }
  function world(n) {
    if (!players[n]) return; flush(true);
    var p = players[n], s = p.map, text = mode === 'team' ? mine.save() : n === 0 ? null : stand[s] ? stand[s].save() : (saves[s] || {}).sim;
    if (!text) return;
    if (mode === 'near' && stand[s]) { saves[s] = { name: p.name, sim: text }; stand[s] = null; }
    post(n, { t: 'world', run: run, mode: mode, you: n, b: sent }, text);
  }
  function want() { if (room.hosting || !every('want', 2)) return; room.send({ t: 'want', run: on ? run : '', name: myName() }); }

  function toHost(n, m) {
    if (!on || !players[n] || typeof m.t !== 'string') return;
    var p = players[n], text, s;
    if (m.t === 'want') { if (tidy(m.name) && !asked[n]) p.name = tidy(m.name); asked[n] = 1; p.here = true; if (every('world' + n, 1.5)) world(n); if (held && held.why && players.every(function (q) { return q.here; })) hold(null); return; }
    if (m.run !== run) return;
    if (m.t === 'do' && mode === 'team') {
      if (held || m.w !== mine.W || typeof m.n !== 'string') return;
      try {
        if (m.n === 'undo') { s = SIM.load(mine.save()); act(s, 'undo', m.a); s.step(); } // The one that carries the most, so it's tried on a copy first.
        var got = act(mine, m.n, m.a); if (got && got.n !== 0) { log.push([mine.tick, m.n, m.a]); if (!visiting) api.fresh(); flush(); }
      } catch (e) { console.warn('Supply Line: skipped a change', e); }
    }
    else if (m.t === 'pub' && mode === 'near') { if (!stand[p.map]) all[p.map] = NEAR.clean(m.p) || all[p.map]; }
    else if (m.t === 'save' && mode === 'near') { text = collect(n, m); if (text && text.length < BIG && !stand[p.map]) saves[p.map] = { name: p.name, sim: text, was: (saves[p.map] || {}).sim }; }
    else if (m.t === 'see') { if (every('see' + n, 1)) show(n, whole(m.m, 2) ? m.m : 0); }
    else if (m.t === 'pause') hold(m.on ? { n: n, why: 0 } : null);
    else if (m.t === 'speed' && whole(m.n, 3) && m.n) { votes[n] = m.n; pace(); flush(true); }
    else if (m.t === 'at' && mode === 'team') cursors[n] = spotted(m);
    else if (m.t === 'ping') ping(n, m.m, m.c, true);
  }
  function toGuest(m) {
    if (m.t === 'world') {
      var text = collect(0, m), s = null; if (!text) return;
      try { s = SIM.load(text); } catch (e) {} if (!s) { want(); return; }
      if (m.mode !== 'near' && m.mode !== 'team' || !whole(m.you, MOST - 1) || typeof m.run !== 'string' || !whole(m.b, 1e12)) return;
      var keep = on && run === m.run, was = keep ? { players: players, all: all, home: home } : null, p = held;
      if (visiting) leaveVisit(true);
      var h = home; if (!keep) { reset(); held = p; } else { queue = []; sums = {}; }
      theirs = {}; on = true; mode = m.mode; run = m.run; me = m.you; mine = s; if (mode === 'team') bind(s); known = m.b; clock = mode === 'team' ? s.tick : Math.min(known, s.tick); home = h;
      if (was) players = was.players; if (first) { players = first.players; all = first.all; held = first.held; }
      room.playing(me); begin(keep); return;
    }
    if (m.t === 'turn') {
      if (typeof m.run !== 'string' || !whole(m.b, 1e12)) return;
      if (!on || m.run !== run) { note(m); want(); return; }
      news(m);
      if (mode === 'team') {
        if (m.a !== known) { want(); return; } // Something got lost on the way.
        if (Array.isArray(m.c)) m.c.forEach(function (c) { if (Array.isArray(c) && whole(c[0], 1e12)) queue.push(c); });
        if (Array.isArray(m.h)) { theirs = {}; theirs[m.h[0]] = m.h[1]; compare(m.h[0]); }
        if (Array.isArray(m.at)) cursors = m.at.slice(0, MOST).map(function (c) { return c ? spotted({ c: c[0], k: c[1] }) : null; });
      }
      known = Math.max(known, m.b); return;
    }
    if (!on || m.run !== run) return;
    if (m.t === 'view') { var v = collect(0, m); if (v && visiting && visiting.m === m.m) seen(v); }
    else if (m.t === 'ping') ping(m.n, m.m, m.c);
  }
  // What a turn says about everyone. It can come before the map does.
  var first = null;
  function note(m) { var w = who(m); first = first && first.run === m.run ? first : { run: m.run, players: [], all: [null, null, null], held: null }; if (w) first.players = w; if (Array.isArray(m.all)) first.all = m.all.slice(0, 3).map(NEAR.clean); first.held = pauser(m); }
  function who(m) { return Array.isArray(m.w) && m.w.length <= MOST ? m.w.map(function (p, n) { p = Array.isArray(p) ? p : []; return { name: tidy(p[0]) || 'Friend', map: whole(p[1], 2) ? p[1] : 0, here: !!p[2], vote: whole(p[3], 3) ? p[3] : 1 }; }) : null; }
  function pauser(m) { return Array.isArray(m.p) && whole(m.p[0], MOST - 1) ? { n: m.p[0], why: m.p[1] ? 1 : 0 } : null; }
  function news(m) {
    var w = who(m), p = pauser(m), sp = whole(m.s, 3) && m.s || 1;
    if (w) { w.forEach(function (q, n) { var o = players[n]; if (o && q.vote > (o.vote || 1) && n !== me && q.vote > speed) wish(n, q.vote); }); players = w; bar(); }
    if (Array.isArray(m.all) && mode === 'near') m.all.slice(0, 3).forEach(function (o, i) { if (i !== mine.region.near - 1) all[i] = NEAR.clean(o); });
    if (sp !== speed) { speed = sp; api.speed(speed, speed + '×'); }
    if (!p !== !held || p && p.why !== held.why) { held = p; if (held) halt(); else api.carryOn(); }
  }
  function spotted(m) { return { at: performance.now(), c: whole(m.c, 1e5) ? m.c : -1, k: Array.isArray(m.k) ? m.k.slice(0, 80).filter(function (c) { return whole(c, 1e5); }) : [] }; }

  // Called every frame, and by a clock of its own while the host's page is hidden.
  function talk() {
    if (!on && room.hosting && room.on === 'lobby' && every('lobby', 0.5)) lobbyWords(); // Names come a moment after the person.
    if (!on || !mine) return;
    if (every('bar', 0.5)) bar();
    if (mode === 'near') all[mine.region.near - 1] = NEAR.tell(mine);
    if (room.hosting) {
      stand.forEach(function (s, m) { if (s) all[m] = NEAR.tell(s); });
      if (every('turn', TURN)) flush(every('news', NEWS));
    } else if (mode === 'near' && every('pub', NEWS)) {
      room.send({ t: 'pub', run: run, p: NEAR.tell(mine) }); if (every('save', SAVE)) post(-1, { t: 'save', run: run }, mine.save());
    }
    if (mode === 'team' && every('at', 0.2)) {
      var k = api.stroke(), c = { t: 'at', run: run, c: api.hover(), k: k && k.moved ? k.cells.slice(-80) : [] }; if (room.hosting) cursors[0] = spotted(c); else room.send(c);
    }
    if (every('store', 10)) store();
    if (visiting && every('visit', SAVE)) look(visiting.m);
  }

  // ---------- Pausing, speed and leaving ----------

  // A pause is for everyone, and anyone can end it.
  function hold(p) { if (!on || !p === !held) return; held = p; flush(true); if (held) halt(); else api.carryOn(); if (held) store(); }
  function total() { return all.reduce(function (n, o) { return n + (o ? o.people : 0); }, 0); }
  function halt() {
    var sum = mode === 'near' && total() ? ' Together you have ' + total().toLocaleString('en-US') + ' people.' : '';
    api.halt(held.why ? ['Waiting for ' + nameOf(held.n), 'They left, or lost their connection. The game goes on when they’re back.' + (mode === 'near' ? ' If you keep playing, their trucks keep driving.' : ' Or keep playing without them.')]
      : ['Paused', (held.n === me ? 'You' : nameOf(held.n)) + ' paused the game for everyone. Anyone can start it again.' + sum]);
  }
  function pause() { if (room.hosting) hold({ n: 0, why: 0 }); else room.send({ t: 'pause', run: run, on: 1 }); }
  function resume() { if (room.hosting) hold(null); else room.send({ t: 'pause', run: run, on: 0 }); }
  // It goes as fast as the slowest anyone asks for.
  function pace() { var n = Math.min.apply(null, votes.filter(function (v, i) { return players[i] && players[i].here; })); players.forEach(function (p, i) { if (i && votes[i] > (p.vote || 1) && votes[i] > n) wish(i, votes[i]); p.vote = votes[i]; }); if (n !== speed) { speed = n; api.speed(n, n + '×'); } }
  function wish(n, v) { if (!visiting) api.tell(nameOf(n) + ' would like ' + v + '× speed. Press the speed button to agree.', 6); }
  function faster() {
    var now = room.hosting ? votes[0] : (players[me] || {}).vote || 1, next = now % 3 + 1;
    if (players[me]) players[me].vote = next;
    if (room.hosting) { votes[0] = next; pace(); flush(true); } else room.send({ t: 'speed', run: run, n: next });
    if (players.length > 1 && next > 1) api.tell('You’d like ' + next + '×. It speeds up once everyone does.', 4);
  }
  function took(n) { if (!on || !players[n]) return; asked[n] = 0; due['world' + n] = 0; flush(true); }
  function left(n) {
    if (!on || !players[n]) return; players[n].here = false; votes[n] = 1; cursors[n] = null; pace();
    var m = players[n].map, v = saves[m];
    if (mode === 'near' && v) { // Their trucks carry on from the last copy of their map.
      try { stand[m] = SIM.load(v.sim); } catch (e) {} if (!stand[m] && v.was) try { stand[m] = SIM.load(v.was); } catch (e) {}
      if (stand[m] && stand[m].region.near !== m + 1) stand[m] = null;
    }
    if (held) { flush(true); bar(); } else hold({ n: n, why: 1 });
    bar();
  }

  // ---------- Looking at a neighbor's map, and pointing ----------

  function show(n, m) { // Sends place n a copy of map m.
    var text = m === mine.region.near - 1 ? mine.save() : stand[m] ? stand[m].save() : (saves[m] || {}).sim; if (text && all[m]) post(n, { t: 'view', run: run, m: m }, text);
  }
  function look(m) { if (room.hosting) { var text = stand[m] ? stand[m].save() : (saves[m] || {}).sim; if (text) seen(text); } else room.send({ t: 'see', run: run, m: m }); }
  function visit(m) {
    if (mode !== 'near' || held) return;
    if (m === mine.region.near - 1) { if (visiting) leaveVisit(); return; }
    if (visiting && visiting.m === m) { leaveVisit(); return; }
    if (!visiting) home = api.memory(); visiting = { m: m, sim: visiting && visiting.sim }; due.visit = performance.now() + SAVE * 1000; look(m); bar();
  }
  function seen(text) {
    var s = null; try { s = SIM.load(text); } catch (e) {} if (!s || !visiting || s.region.near !== visiting.m + 1) return;
    Object.keys(DO).concat('restore').forEach(function (k) { if (k !== 'undo') s[k] = function (a, b) { return k === 'supply' && !b ? 0 : k === 'moveOn' ? { n: 0, goods: [] } : null; }; }); // Only for looking.
    var again = visiting.shown; visiting.sim = s; visiting.shown = true; upTo(s, Math.floor(clock), null, 40);
    api.open(s, { visiting: true, keep: again, paused: false });
    if (!again) api.say(s.region.name, nameOf(whoHas(visiting.m)) + ' builds here. You can look around and point at things.', 5);
  }
  function leaveVisit(only) { visiting = null; if (only) { $('game').classList.remove('visiting'); return; } api.open(mine, { memory: home, paused: !!held }); home = null; bar(); }
  function viewed() { return visiting ? visiting.m : mode === 'near' ? mine.region.near - 1 : map; }
  function ping(n, m, c, relay) {
    if (!whole(n, MOST - 1) || !whole(m, 2) || !whole(c, 1e5) || relay && !every('ping' + n, 0.4)) return;
    if (room.hosting) room.send({ t: 'ping', run: run, n: n, m: m, c: c });
    if (pings.some(function (p) { return p.n === n && p.c === c && performance.now() - p.at < 800; })) return;
    pings = pings.filter(function (p) { return p.n !== n; }); pings.push({ n: n, m: m, c: c, at: performance.now() });
    if (n === me) return;
    var here = mode === 'team' || m === viewed(); api.sound.tool();
    if (here && !visiting) { api.tell(nameOf(n) + ' is pointing at something.', 4); var s = api.sim(); if (c < s.size) api.goTo(c % s.W + 0.5, (c / s.W | 0) + 0.5); }
  }
  function tap(c) {
    if (!pointing) return false;
    pointing = false; bar();
    if (c >= 0 && !api.sim().locked(c)) { var m = mode === 'team' ? 0 : viewed(); if (room.hosting) ping(0, m, c); else { ping(me, m, c); room.send({ t: 'ping', run: run, m: m, c: c }); } }
    return true;
  }

  // How far a neighbor is toward the end, which is the grand project.
  function reached(o) { return o.done ? 'finished' : Math.min(o.tile, DATA.GRAND) + 1 + ' of ' + (DATA.GRAND + 1); }

  // Everyone who's playing, down the side.
  function bar() {
    var box = $ && $('crewbar'); if (!box) return; box.hidden = !on; if (!on) { box.textContent = ''; box.key = ''; return; }
    var list = players.map(function (p, n) { return { n: n, m: p.map, name: nameOf(n), here: p.here, what: !p.here ? 'Away' : mode === 'near' ? DATA.REGIONS[p.map].name + (all[p.map] ? ', ' + reached(all[p.map]) : '') : '' }; });
    if (mode === 'near' && me >= 0) list.forEach(function (p) { p.now = viewed() === p.m; });
    var key = JSON.stringify([list, pointing, !!visiting, mode]); if (key === box.key) return; box.key = key;
    var at = [].indexOf.call(box.children, document.activeElement); box.textContent = '';
    list.forEach(function (p) {
      var b = api.make('button', '', box), dot = api.make('i', '', b), words = api.make('span', '', b); b.type = 'button'; dot.style.background = COLORS[p.n]; api.make('strong', p.name, words); if (p.what) api.make('small', p.what, words);
      if (p.now) b.className = 'now'; if (!p.here) b.classList.add('away');
      b.title = mode === 'near' ? p.n === me ? 'Your map' : 'Look at ' + p.name + '’s map' : p.n === me ? '' : 'Go to where ' + p.name + ' is';
      tapped(b, function () {
        if (mode === 'near') { visit(p.m); return; }
        var c = cursors[p.n], s = api.sim(); if (p.n !== me && c && c.c >= 0 && c.c < s.size) api.goTo(c.c % s.W + 0.5, (c.c / s.W | 0) + 0.5);
      });
    });
    if (visiting) { var back = api.make('button', 'Back to my map', box); back.type = 'button'; back.className = 'home'; tapped(back, function () { leaveVisit(); }); }
    if (players.length > 1) { var p = api.make('button', pointing ? 'Tap a place' : 'Point', box); p.type = 'button'; p.className = pointing ? 'point on' : 'point'; p.setAttribute('aria-pressed', pointing); tapped(p, function () { pointing = !pointing; bar(); }); }
    if (at >= 0 && box.children[at]) box.children[at].focus({ preventScroll: true });
  }
  // As in game.js: a phone can swallow the click of a tap that comes right after a swipe.
  function tapped(b, f) { b.addEventListener('pointerdown', function (e) { if (!e.button) { e.preventDefault(); f(); } }); b.addEventListener('click', function (e) { if (!e.detail) f(); }); }

  // ---------- Before the game ----------

  function myName() { return tidy($('my-name').value); }
  function names() { return room.seats.map(function (s, i) { return i ? tidy(s.look && s.look.name) || 'Friend ' + i : myName() || 'Host'; }); }
  function lobbyWords() {
    var host = room.hosting, old = host && saved(); $('ways').hidden = $('which').hidden = $('old').hidden = !host; $('told').hidden = host && room.seats.length < 2; if (host) $('told').textContent = 'Here: ' + names().join(', ') + '.';
    [].forEach.call($('ways').children, function (b) { b.setAttribute('aria-pressed', b.dataset.mode === mode); });
    $('which').hidden = !host || mode !== 'team'; [].forEach.call($('which').children, function (b, i) { b.setAttribute('aria-pressed', i === map); });
    $('old').hidden = !old; if (old) $('old').textContent = fresh ? 'Starting fresh. Continue the last one?' : 'Continuing your last one. Start fresh?';
    $('about').textContent = mode === 'near' ? 'A map each, side by side. Each makes things the others can’t, so you trade at the border and build a railway. It ends when all of you have built your grand project, number ' + (DATA.GRAND + 1) + '.' : 'One map for everyone. You all build on it at once, and share the trucks.';
    $('about').hidden = false;
  }
  function view(v) {
    api.show(v.title, v.note, 'Start'); $('again').hidden = !v.start; $('keys').hidden = true; $('leave').textContent = v.back || 'Back'; $('leave').hidden = v.part === 'choose';
    $('room').hidden = !v.part; $('names').hidden = v.part !== 'choose'; $('lobby-set').hidden = v.part !== 'lobby'; $('alone').hidden = v.part !== 'choose'; if (v.part === 'lobby') lobbyWords();
    if (v.part === 'choose') $('title').textContent = v.title === 'Play together' ? 'Supply Line together' : v.title;
  }
  function made(o) {
    api = o; $ = o.$;
    var DATAWAYS = [['near', 'Neighbors'], ['team', 'Shared map']];
    DATAWAYS.forEach(function (w) { var b = api.make('button', w[1], $('ways')); b.type = 'button'; b.dataset.mode = w[0]; b.addEventListener('click', function () { mode = w[0]; fresh = false; lobbyWords(); }); });
    DATA.REGIONS.slice(0, 3).forEach(function (r, i) { var b = api.make('button', r.name, $('which')); b.type = 'button'; b.addEventListener('click', function () { map = i; fresh = false; lobbyWords(); }); });
    $('old').addEventListener('click', function () { fresh = !fresh; lobbyWords(); });
    $('my-name').value = tidy(read('name')) || room && room.initials(room.hosting ? 0 : room.me) || ''; $('my-name').addEventListener('input', function () { write('name', myName()); });
    $('my-name').addEventListener('keydown', function (e) { if (e.key === 'Enter') e.target.blur(); e.stopPropagation(); });
    $('room').addEventListener('keydown', function (e) { if (e.target.tagName === 'INPUT') e.stopPropagation(); });
    room = window.CONVOY_ROOM({
      game: 'supply-line', stays: true, name: 'Supply Line', version: VERSION, most: MOST, box: $('room'), go: $('again'), colors: COLORS, place: 'place', show: view,
      look: function () { return { name: myName() }; }, message: function (n, m) { if (n < 0) toGuest(m); else toHost(n, m); }, took: took, left: left, away: function () {},
      about: function () { return { mode: mode, map: map, names: names() }; },
      told: function (a) { if (!a || on) return; mode = a.mode === 'team' ? 'team' : 'near'; map = whole(a.map, 2) ? a.map : 0; $('told').textContent = (Array.isArray(a.names) && a.names.length ? 'Here: ' + a.names.slice(0, MOST).map(tidy).join(', ') + '. ' : '') + 'You’ll play ' + (mode === 'near' ? 'Neighbors' : 'the Shared map, on ' + DATA.REGIONS[map].name) + '.'; $('about').hidden = false; lobbyWords(); },
      lost: function () { stop(); quiet = true; api.menu(); quiet = false; }, background: function (dt) { go(dt); talk(); }
    });
    if (window.ResizeObserver) new ResizeObserver(function () { var h = document.querySelector('.hud').getBoundingClientRect(); $('crewbar').style.top = Math.round(h.bottom + 8) + 'px'; }).observe(document.querySelector('.hud'));
  }
  var opened = false;
  function menu() { if (quiet) return; if (!opened) { opened = true; if (room.enter()) return; } room.choose(); }

  // ---------- What the depots say ----------

  function name(m) { return DATA.REGIONS[m].name; }
  function status(s, c) {
    var b = s.buildings[c], K = KINDS[b.kind], t = s.trade, own = s.region.special, i = s.region.near - 1;
    if (K.out) {
      var mine = [own].concat(s.tile() >= NEAR.LATER ? [NEAR.SECOND[i]] : []);
      return 'Bring ' + mine.map(low).join(' and ') + ' here for your neighbors.' + mine.map(function (g) {
        var words = ' ' + GOODS[g].name + ': ' + (b.stock[g] || 0) + ' waiting.';
        NEAR.others(s).forEach(function (m) { var o = all[m], q = o && o.ask[g]; if (q) words += ' ' + name(m) + ' asked for ' + q.need + ': ' + Math.min(q.need, q.have) + ' there.'; else if (o && o.have[g] !== undefined) words += ' ' + name(m) + ' has ' + o.have[g] + '.'; });
        return words;
      }).join('');
    }
    if (K.rail) return t.won ? 'The railway runs across all your maps. Every truck goes faster.' : t.rail === 2 ? 'Your part is done. It opens once your neighbors finish theirs.' : t.rail ? 'Your part of the railway. It has ' + Object.keys(b.needs).map(function (g) { return b.stock[g] + ' of ' + b.needs[g] + ' ' + low(g); }).join(', ') + '.' : 'A railway to your neighbors starts here, once everyone has finished their first project.';
    var g = K.makes, at = NEAR.ALL.indexOf(g), m = at % 3, q = t.ask[g], way = all[m] ? Math.max(0, all[m].sent[i + at - m] - t.got[at]) : 0;
    return GOODS[g].name + ' from ' + (all[m] ? name(m) : 'the trading post') + '. ' + b.stock[g] + ' here' + (way ? ', ' + way + ' on the way' : '') + '.' + (q ? ' You asked for ' + q.need + ': ' + q.have + ' so far.' : '') + (all[m] ? ' If it runs out, the trading post brings a little.' : ' Nobody plays ' + name(m) + ', so traders bring it, slowly.');
  }
  function actions(s, c) {
    var g = KINDS[s.buildings[c].kind].makes, m = NEAR.ALL.indexOf(g) % 3; if (!g || !all[m] || s.trade.ask[g] || s.buildings[c].stock[g] >= NEAR.FULL) return [];
    return [['Ask for ' + NEAR.ASK + ' ' + low(g), function () { return NEAR.ask(s, g); }]];
  }
  function told(e) {
    if (e.type === 'traded') {
      var mineToo = e.who === mine.region.near - 1, n = whoHas(e.who); api.sound.stage();
      api.say(mineToo ? 'Your ' + low(e.good) + ' is here' : (n < 0 ? 'They' : nameOf(n)) + ' got your ' + low(e.good), '+' + e.people + ' people' + (e.trucks ? ' and ' + api.names.plural(e.trucks, 'truck') : '') + ', for both of you.', 4);
    } else if (e.type === 'depots') {
      var from = NEAR.others(api.sim()).map(function (m) { return low(NEAR.SECOND[m]); });
      api.sound.stage(); api.say('Two new depots', 'Your neighbors can send ' + from.join(' and ') + ' now. The new depots are by your left edge.', 9);
    } else if (e.type === 'finale') { api.sound.won(); api.say('Every map is finished!', 'All the grand projects are built, with ' + total().toLocaleString('en-US') + ' people between you. That’s the game. Well done, everyone.', 15); }
    else if (e.what === 'open') { api.sound.stage(); api.say('A railway for everyone', 'Everyone has finished a project. Now each of you builds a part of the railway: look for the yard near your depots.', 9); }
    else if (e.what === 'done') { api.sound.stage(); api.say('Your part is done', 'The railway opens once everyone’s is.', 6); }
    else { api.sound.won(); api.say('The railway is running!', 'It joins all your maps, and every truck goes faster now. Well done, everyone.', 10); }
    api.changed();
  }

  // ---------- Drawing the others ----------

  function under(c) {
    if (mode !== 'team') return; var s = api.sim();
    cursors.forEach(function (o, n) { if (!o || n === me || performance.now() - o.at > 1500 || o.k.length < 2) return; [[INK, 0.62], [COLORS[n], 0.46]].forEach(function (l) { c.strokeStyle = l[0]; c.lineWidth = l[1]; c.beginPath(); o.k.forEach(function (k) { if (k < s.size) c.lineTo(k % s.W + 0.5, (k / s.W | 0) + 0.5); }); c.stroke(); }); });
  }
  function above(c) {
    var s = api.sim(), z = Math.max(1, 0.8 / api.scale()), now = performance.now();
    function tag(cell, n, big) {
      if (cell < 0 || cell >= s.size) return; var p = api.project(cell % s.W + 0.5, (cell / s.W | 0) + 0.5), r = 9 * z;
      if (big !== undefined) { for (var i = 0; i < 2; i++) { var f = (big / 1100 + i / 2) % 1; c.globalAlpha = 1 - f; c.strokeStyle = COLORS[n]; c.lineWidth = 4 * z; c.beginPath(); c.ellipse(p[0], p[1], (12 + f * 40) * z, (7 + f * 23) * z, 0, 0, 7); c.stroke(); } c.globalAlpha = 1; }
      c.fillStyle = COLORS[n]; c.strokeStyle = CREAM; c.lineWidth = 2.5 * z; c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(p[0] - r * 0.7, p[1] - r * 1.5); c.arc(p[0], p[1] - r * 2.2, r, Math.PI * 0.8, Math.PI * 2.2); c.closePath(); c.stroke(); c.fill();
      c.font = '700 ' + 15 * z + 'px Rokkitt, Rockwell, serif'; c.textAlign = 'center'; c.lineJoin = 'round'; c.lineWidth = 4 * z; var words = nameOf(n); c.strokeText(words, p[0], p[1] - r * 3.6); c.fillStyle = INK; c.fillText(words, p[0], p[1] - r * 3.6);
    }
    if (mode === 'team') cursors.forEach(function (o, n) { if (o && n !== me && now - o.at < 1500) tag(o.k.length ? o.k[o.k.length - 1] : o.c, n); });
    pings = pings.filter(function (p) { return now - p.at < 7000; });
    pings.forEach(function (p) { if (mode === 'team' || p.m === viewed()) tag(p.c, p.n, now - p.at); });
  }

  window.addEventListener('pagehide', function () { store(); });
  window.SUPPLY_TEAM = {
    game: made, menu: menu, go: function () { if (on) resume(); else if (room.hosting && room.on === 'lobby' && room.ready()) room.count(start); }, on: function () { return on; }, away: function () { return !!visiting && !!visiting.shown; },
    leave: function () { stop(); if (room) room.leave(); }, pause: pause, resume: resume, faster: faster, store: store, run: go, frame: function (dt) { room.beat(dt); talk(); }, did: function (was) { if (mode === 'team' && !was.after) was.after = after; }, tap: tap,
    status: status, actions: actions, news: told, under: under, above: above, rail: function (s) { var o = s.region.near && on && all[s.region.near - 1]; return o ? o.part : 0; },
    // For testing.
    look: function () { return { room: room, mode: mode, mine: mine, all: all, players: players, held: held, clock: clock, known: known, speed: speed, lost: lost, stand: stand, visiting: visiting, pings: pings, cursors: cursors, sums: sums, sum: sum, me: me, visit: visit, run: run }; }
  };
})();
