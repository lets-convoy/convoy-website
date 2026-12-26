// The rally over the wire. Each device works out the truck its own driver sits in, so steering never lags. The host works out
// the computer's trucks, and decides the clock, the animals, who sits where and when it's over.
//   pack(sim) and take(sim, message, mine)   the whole stage, for guests. `mine` is the guest's place
//   mine(sim, p) and heard(sim, p, message)  one driver's truck, for the host
//   coast(sim)                               moves everyone else's truck between messages
// Everything that arrives came from someone else's device, so nothing is believed until it's checked.
window.HOT_CREW = (function () {
  'use strict';
  var SIM = window.HOT_SIM, LOST = ['', 'drop', 'bushes', 'rock', 'log', 'elk'];
  function r(v) { return Math.round(v * 1000) / 1000; }
  function num(v, a, b) { v = +v; return v >= a ? Math.min(v, b) : a; } // Also catches anything that isn't a number
  function int(v, a, b) { return Math.floor(num(v, a, b)); }
  function arr(v, most) { if (!Array.isArray(v)) throw new Error('not a list'); return v.slice(0, most); }

  function row(t) { return [r(t.s), r(t.x), r(t.y), r(t.vy), r(t.v), r(t.head), r(t.course), r(t.steer), r(t.heat), r(t.boil), r(t.air), r(t.down), r(t.home), t.rolls, (t.push ? 1 : 0) + (t.brake ? 2 : 0), LOST.indexOf(t.lost), t.honks || 0]; }
  function read(s, a) {
    a = arr(a, 17); if (a.length < 17) throw new Error('short truck');
    return { s: num(a[0], 0, s.road.len), x: num(a[1], -20, 20), y: num(a[2], -200, 900), vy: num(a[3], -60, 60), v: num(a[4], 0, 45), head: num(a[5], -1.6, 1.6), course: num(a[6], -1.6, 1.6), steer: num(a[7], -1, 1), heat: num(a[8], 0, 1), boil: num(a[9], 0, 9), air: num(a[10], 0, 9), down: num(a[11], 0, SIM.ROLL), home: num(a[12], 0, 9999), rolls: int(a[13], 0, 999), flags: int(a[14], 0, 3), lost: LOST[int(a[15], 0, LOST.length - 1)], honks: int(a[16], 0, 1e6) };
  }
  // What happened to someone else's truck shows in how it changed, so no message about it can get lost.
  function put(s, t, o) {
    var first = !t.net, was = { down: t.down, boil: t.boil, air: t.air, ground: t.ground }; t.net = { s: o.s, x: o.x, y: o.y };
    if (first || Math.abs(o.s - t.s) > 14) { t.s = o.s; t.x = o.x; t.y = o.y; }
    ['vy', 'v', 'head', 'course', 'steer', 'heat', 'boil', 'air', 'down', 'rolls', 'lost'].forEach(function (k) { t[k] = o[k]; }); t.push = !!(o.flags & 1); t.brake = !!(o.flags & 2);
    t.ground = Math.abs(t.x) > s.road.get('w', t.s) + 0.3 ? 'rough' : s.road.ground(t.s);
    if (!first) {
      if (t.down > 0 && !(was.down > 0)) s.tell('roll', { truck: t.i, why: t.lost }); if (t.boil && !was.boil) s.tell('boil', { truck: t.i }); if (was.air > 0.3 && !t.air) s.tell('land', { truck: t.i, hard: 0.5 });
      if (t.ground === 'water' && was.ground !== 'water') s.tell('splash', { truck: t.i }); if (o.honks > (t.honks || 0)) { if (s.remote) s.tell('honk', { truck: t.i }); else s.honk(t.i, true); }
    }
    t.honks = o.honks;
  }
  function coast(s) {
    s.trucks.forEach(function (t) {
      if (!t.remote || !t.net) return; var dt = SIM.STEP, n = t.net, along = t.down > 0 ? t.v * 0.5 : t.v * Math.cos(t.course);
      n.s = Math.min(s.road.len, n.s + along * dt); n.x += t.v * Math.sin(t.course) * dt; t.down = Math.max(0, t.down - dt); t.boil = Math.max(0, t.boil - dt);
      t.s += along * dt + (n.s - t.s) * 0.14; t.x += (n.x - t.x) * 0.18; n.y = t.air > 0 ? n.y + (t.vy -= 9.8 * dt) * dt : s.road.get('y', t.s); n.y = Math.max(n.y, s.road.get('y', t.s)); t.y += (n.y - t.y) * 0.4;
    });
  }

  function pack(s) {
    return { time: r(s.time), over: ['', 'home', 'closed'].indexOf(s.over), last: r(s.last || 0), d: s.trucks.map(function (t) { return t.driver; }), at: s.players.map(function (p) { return p.truck; }), k: s.trucks.map(row), g: s.things.filter(function (o) { return o.gone; }).map(function (o) { return [o.i, r(o.gone), o.way]; }) };
  }
  // Everything is read before anything is changed, so a bad message changes nothing.
  function take(s, m, mine) {
    var n = s.trucks.length, rows = arr(m.k, 5).map(function (a) { return read(s, a); }), d = arr(m.d, 5).map(function (v) { return int(v, -1, 3); }), at = arr(m.at, 4).map(function (v) { return int(v, 0, n - 1); }), gone = arr(m.g, 400), time = num(m.time, -3, 9999), over = ['', 'home', 'closed'][int(m.over, 0, 2)];
    if (rows.length !== n || d.length !== n || at.length !== s.players.length) throw new Error('wrong trucks');
    s.time += Math.abs(time - s.time) > 0.5 ? time - s.time : (time - s.time) * 0.1;
    at.forEach(function (t, p) { if (s.players[p].truck !== t) { s.tell('hop', { player: p, truck: t, from: s.players[p].truck }); s.players[p].truck = t; } });
    s.homes = 0;
    s.trucks.forEach(function (t, i) {
      var was = t.remote, own = d[i] === mine; t.driver = d[i];
      if (own && was) { put(s, t, rows[i]); t.input = { steer: 0, push: false, brake: false }; } t.remote = !own; if (!own) put(s, t, rows[i]);
      if (rows[i].home && !t.told) { t.told = true; s.tell('home', { truck: i, n: rows.filter(function (o) { return o.home && o.home <= rows[i].home; }).length, time: rows[i].home }); }
      t.home = rows[i].home; if (t.home) s.homes++;
    });
    gone.forEach(function (g) { var o = Array.isArray(g) && s.things[int(g[0], 0, s.things.length - 1)]; if (o && !o.gone) { o.gone = num(g[1], 0, 9999); o.way = g[2] < 0 ? -1 : 1; if (SIM.THINGS[o.what].alive) s.tell('elk', { thing: o.i }); } });
    if (over && !s.over) { s.over = over; s.last = num(m.last, 0, 9999); s.score = s.result().points; s.tell('over', { how: over }); }
  }

  function mine(s, p) { var t = s.trucks[s.players[p].truck]; return { i: t.i, k: row(t), g: s.things.filter(function (o) { return o.gone; }).map(function (o) { return [o.i, o.way]; }).slice(-12) }; }
  function heard(s, p, m) {
    var t = s.trucks[int(m.i, 0, s.trucks.length - 1)], o = read(s, m.k); if (t.driver !== p) return; // They've hopped since they sent it
    put(s, t, o);
    if (o.s >= s.road.finish && !t.home && s.time > 20) { t.home = s.time; s.homes++; s.tell('home', { truck: t.i, n: s.homes, time: t.home }); }
    arr(m.g || [], 12).forEach(function (g) { var o = Array.isArray(g) && s.things[int(g[0], 0, s.things.length - 1)]; if (o && !o.gone && Math.abs(o.s - t.s) < 60) { o.gone = s.time + 4; o.way = g[1] < 0 ? -1 : 1; } });
  }
  return { pack: pack, take: take, mine: mine, heard: heard, coast: coast, num: num, int: int };
})();
