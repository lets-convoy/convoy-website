// Replays with the rules alone: records real races, packs them, and checks that what comes back is what happened.
// Also: how big they are, that nonsense is refused, and that a replay of a road that has changed says so.
//   node games/no-way-back/tests/replay.js
'use strict';
var path = require('path'); global.window = global;
['../../../assets/3d/road.js', '../../../assets/3d/drive.js', '../sim.js', '../stages.js', '../daily.js', '../replay.js'].forEach(function (f) { require(path.join(__dirname, f)); });
var SIM = window.HOT_SIM, R = window.HOT_REPLAY, STAGES = window.HOT_STAGES, STEP = SIM.STEP, bad = 0, sprung = {}, lost = {};
function check(ok, what) { if (!ok) { bad++; console.log('  FAIL ' + what); } }
function kb(n) { return (n / 1024).toFixed(1) + ' KB'; }
var KINDS = [2, 0, 1, 3, 4], ABOUT = { kinds: KINDS, paints: [6, 0, 1, 3, 4], coats: [1, 0, 0, 0, 0], date: '', circuit: 'test' };

// Drives a whole race with the computer in every seat, and keeps the truth to compare with
function race(stages, how) {
  var rec = R.recorder(ABOUT), truth = [];
  stages.forEach(function (st, n) {
    var road = window.CONVOY_ROAD.build(st), s = new SIM.Sim(st, { road: road, kinds: KINDS }), rows = [], events = [], left = 0.8; rec.leg(n, s);
    while (left > 0 && s.time < 400) {
      s.trucks[0].input = s.mate(s.trucks[0], how); if (Math.round(s.time * 60) % 900 === 0) s.honk(0); s.step(); rec.step();
      s.events.splice(0).forEach(function (e) { if (e.type === 'roll') lost[e.why] = (lost[e.why] || 0) + 1; events.push([s.time, e.type, e.truck]); }); if (s.over) left -= STEP;
      rows.push({ time: s.time, over: !!s.over, front: s.front, gone: s.things.filter(function (g) { return g.gone; }).map(function (g) { return g.i; }).join(), elk: s.things.filter(function (g) { return g.what === 'elk'; }).map(function (g) { return g.x; }), open: s.falls.map(function (f) { return f.open && s.time >= f.open ? 1 : 0; }).join(), traps: s.traps.map(function (f) { return f.open; }),
        trucks: s.trucks.map(function (t) { return { s: t.s, x: t.x, y: t.y, v: t.v, head: t.head, down: t.down, home: t.home, out: t.out, push: t.push, ground: t.ground, lost: t.lost, heat: t.heat, air: t.air }; }) });
    }
    truth.push({ stage: st, road: road, rows: rows, events: events, order: s.order });
  });
  return { data: rec.data(), truth: truth };
}
function compare(name, d, truth) {
  var most = { s: 0, x: 0, y: 0, v: 0, head: 0 }, off = 0, seen = 0, loose = 0, wrong = {};
  d.legs.forEach(function (leg, n) {
    var T = truth[n], tape; check(d.who.join() === 'true,false,false,false,false', name + ': who was a player'); check(R.fits(leg, T.road, T.stage), name + ': the road should fit'); tape = R.tape(leg, { road: T.road, stage: T.stage, kinds: d.kinds, paints: [], who: d.who });
    T.rows.forEach(function (row, r) {
      if (r % 7 || row.time > tape.end) return; var s = tape.at(row.time);
      row.trucks.forEach(function (t, i) {
        var p = s.trucks[i]; seen++;
        // A truck that's just been put back is somewhere else for a tenth of a second
        var near = T.rows[Math.max(0, r - 7)].trucks[i], far = T.rows[Math.min(T.rows.length - 1, r + 7)].trucks[i]; if ((near.down > 0) !== (far.down > 0) || !!near.home !== !!far.home || !!near.out !== !!far.out) { off++; return; }
        if (!t.out) Object.keys(most).forEach(function (k) { var o = Math.abs(p[k] - t[k]); most[k] = Math.max(most[k], o); if (o > { s: 0.1, x: 0.1, y: 0.1, v: 0.5, head: 0.02 }[k]) loose++; });
        if ((p.down > 0) !== (t.down > 0) || p.down > 0 && p.lost !== t.lost) wrong.down = (wrong.down || 0) + 1; if (Math.abs(p.home - t.home) > 0.002) wrong.home = 1; if (!!p.out !== !!t.out) wrong.out = 1; if (p.push !== t.push) wrong.push = (wrong.push || 0) + 1;
      });
      // It stops dead at the solid ground before the finish, and when the stage is over. A moment's lag is fine there
      if (!(T.rows[Math.min(T.rows.length - 1, r + 35)].over) && row.front < T.road.finish - 45 && Math.abs(s.front - row.front) > 1) wrong.front = Math.abs(s.front - row.front);
      if (s.things.filter(function (g) { return g.gone; }).map(function (g) { return g.i; }).join() !== row.gone) wrong.gone = (wrong.gone || 0) + 1;
      var elk = s.things.filter(function (g) { return g.what === 'elk'; }); row.elk.forEach(function (x, i) { if (!row.over && Math.abs(elk[i].x - x) > 0.4) wrong.elk = Math.abs(elk[i].x - x); });
      if (s.falls.map(function (f) { return f.open && s.time >= f.open ? 1 : 0; }).join() !== row.open) wrong.falls = (wrong.falls || 0) + 1;
      s.traps.forEach(function (f, i) { var real = row.traps[i]; if (Math.abs(f.open - real) > 0.02 && Math.abs(row.time - (real - SIM.TRAPS[f.what].drop)) > 0.03) wrong.traps = (wrong.traps || 0) + 1; if (real && row.time >= real) sprung[f.what] = (sprung[f.what] || 0) + 1; });
    });
    var again = tape.happened(tape.from - 1, tape.end), kinds = {}; T.events.forEach(function (e) { kinds[e[1]] = (kinds[e[1]] || 0) + 1; }); again.forEach(function (e) { kinds[e.type] = (kinds[e.type] || 0) - 1; });
    ['roll', 'home', 'out', 'land', 'splash', 'knock', 'kick', 'honk', 'fall', 'count', 'through', 'elk', 'trap'].forEach(function (k) { if (kinds[k]) check(false, name + ' ' + T.stage.id + ': ' + kinds[k] + ' too few ' + k); });
    tape.at(tape.end); var order = [1, 2, 3, 4, 5].map(function (p) { return [0, 1, 2, 3, 4].filter(function (i) { return tape.sim.place(i) === p; })[0]; }); check(order.join() === T.order.join(), name + ' ' + T.stage.id + ': finished ' + order + ', not ' + T.order);
  });
  check(loose < seen * 0.01, name + ': ' + loose + ' of ' + seen + ' were loose'); check(most.s < 1.6 && most.x < 0.9 && most.y < 0.6 && most.v < 10 && most.head < 0.15, name + ': too far off: ' + JSON.stringify(most)); check(off < seen * 0.05, name + ': skipped ' + off + ' of ' + seen); if (wrong.push < seen * 0.03) delete wrong.push; if (wrong.gone < 40) delete wrong.gone; if (wrong.falls < 8) delete wrong.falls;
  check(!Object.keys(wrong).length, name + ': ' + JSON.stringify(wrong)); return most;
}

(async function () {
  // A reason missing from the list plays back as no reason at all, and the computer seldom hits every trap
  Object.keys(SIM.TRAPS).forEach(function (what) { check(R.WHY.indexOf(what) > 0, 'no way to record a truck lost to: ' + what); });
  var good = { pace: 0.98, bend: 0.72, lapse: 0.1 }, poor = { pace: 0.9, bend: 0.95, lapse: 0.6 }, sizes = [], all = { s: 0, x: 0, y: 0, v: 0, head: 0 };
  for (var c of window.HOT_CIRCUITS.map(function (c) { return { name: c.id, stages: c.stages.map(function (id) { return STAGES.filter(function (s) { return s.id === id; })[0]; }) }; }).concat({ name: 'a day', stages: window.HOT_DAILY.circuit(window.HOT_DAILY.FIRST).stages })) {
    var run = race(c.stages, sizes.length % 2 ? poor : good), text = await R.pack(run.data), back = await R.unpack(text), long = run.truth.reduce(function (a, t) { return a + t.rows.length / 60; }, 0), raw = R.flat(run.data).length, one = await R.pack(Object.assign({}, run.data, { legs: run.data.legs.slice(0, 1) }));
    var most = compare(c.name, back, run.truth); Object.keys(all).forEach(function (k) { all[k] = Math.max(all[k], most[k]); });
    sizes.push({ name: c.name, stages: c.stages.length, long: long, bytes: atob(text).length, raw: raw, one: atob(one).length, text: text });
    console.log(c.name + ': ' + c.stages.length + ' stages, ' + Math.round(long) + ' s, ' + kb(atob(text).length) + ' (unsqueezed ' + kb(raw) + ', first stage ' + kb(atob(one).length) + ')');
  }
  check(sprung.ice && sprung.tower, 'no tower or thin ice was ever tried'); console.log('wrecks: ' + JSON.stringify(lost));
  console.log('furthest off: ' + Object.keys(all).map(function (k) { return k + ' ' + all[k].toFixed(3); }).join(', '));
  check(Math.max.apply(null, sizes.map(function (s) { return s.bytes; })) < 100 * 1024, 'a race is over 100 KB');

  // Without the browser's help it goes unsqueezed, and still opens
  var CS = global.CompressionStream; global.CompressionStream = undefined; var plain = await R.pack(run.data); global.CompressionStream = CS; check((await R.unpack(plain)).legs.length === run.data.legs.length, 'an unsqueezed one should open'); check(atob(plain).length === sizes[sizes.length - 1].raw + 5, 'it should have gone unsqueezed');
  // Nonsense
  async function why(t) { try { var d = await R.unpack(t); return d; } catch (e) { return e.why || 'crash: ' + e.message; } }
  for (var junk of ['', '<b>', 'aGVsbG8gdGhlcmU=', null, btoa('NWR\x01\x01rubbish'), btoa('NWR\x01\x00' + '\xff'.repeat(4000)), text.slice(0, 2000), btoa('NWR\x01\x07xxxxxxx')]) check(await why(junk) === 'bad', 'should be refused: ' + String(junk).slice(0, 20));
  // Joining online halfway through a stage: the replay starts there
  await (async function () {
    var st = window.HOT_STAGES[0], road = window.CONVOY_ROAD.build(st), s = new SIM.Sim(st, { road: road, kinds: KINDS }), rec = R.recorder(ABOUT); while (s.time < 20) s.step(); rec.leg(2, s); for (var i = 0; i < 900; i++) { s.step(); rec.step(); }
    var d = await R.unpack(await R.pack(rec.data())), tape = R.tape(d.legs[0], { road: road, stage: st, kinds: d.kinds, paints: [], who: d.who }); check(d.legs.length === 1 && Math.abs(tape.from - 20) < 0.2 && Math.abs(tape.end - 35) < 0.2, 'joining late should start there: ' + tape.from + ' ' + tape.end);
    check(Math.abs(tape.at(tape.end).trucks[0].s - s.trucks[0].s) < 3, 'and end in the right place');
  })();
  // Every way to lose a truck comes back by its own name
  await (async function () {
    var ways = ['drop', 'ice', 'tower', 'fork'], st = STAGES.filter(function (s) { return s.traps && s.traps.length; })[0], road = window.CONVOY_ROAD.build(st), s = new SIM.Sim(st, { road: road, kinds: KINDS }), rec = R.recorder(ABOUT); rec.leg(0, s);
    for (var i = 0; i < 900; i++) { if (i === 600) ways.forEach(function (w, n) { s.roll(s.trucks[n], w); }); s.step(); rec.step(); s.events.length = 0; if (i === 630) var then = s.time; }
    var d = await R.unpack(await R.pack(rec.data())), tape = R.tape(d.legs[0], { road: road, stage: st, kinds: d.kinds, paints: [], who: d.who }); check(tape.at(then).trucks.slice(0, 4).map(function (t) { return t.lost; }).join() === ways.join(), 'wrecks came back as ' + tape.at(then).trucks.map(function (t) { return t.lost; }));
    check(!R.fits(d.legs[0], road, Object.assign({}, st, { traps: st.traps.slice(1) })), 'a stage that lost a trap should not fit');
  })();
  // As the stage ends: a truck home after the last sample still gets home in the replay, and one a step short never does
  (function () {
    var st = STAGES[0], road = window.CONVOY_ROAD.build(st);
    // Records until truck 1 is home, or for a set number of steps
    function run(steps) {
      var s = new SIM.Sim(st, { road: road, kinds: KINDS }), rec = R.recorder(ABOUT), n = 0; rec.leg(0, s);
      while (steps ? n < steps : s.time < 400 && !s.trucks[1].home) { s.trucks[0].input = s.mate(s.trucks[0], good); s.step(); rec.step(); s.events.length = 0; n++; }
      var d = rec.data(), tape = R.tape(d.legs[0], { road: road, stage: st, kinds: KINDS, paints: [], who: d.who });
      return { n: n, home: s.trucks[1].home, tape: tape, seen: tape.at(tape.end - 0.05).trucks[1].home, heard: tape.happened(tape.from, tape.end).some(function (e) { return e.type === 'home' && e.truck === 1; }) };
    }
    var home = run(); check(home.home > home.tape.end, 'the test needs a truck home after the last sample: ' + home.home + ' ' + home.tape.end);
    check(Math.abs(home.seen - home.home) < 0.002 && home.heard, 'it should be home, and heard getting there');
    var short = run(home.n - 1); check(!short.home && !short.seen && !short.heard && !short.tape.at(short.tape.end).trucks[1].home, 'a step short, it should not be home');
  })();
  check(await why(btoa('NWR\x02\x01rubbish')) === 'new', 'a later version should say so');
  // Any byte changed: refused, or still within bounds. Never a crash, and never a number the drawing can't take
  var bytes = Uint8Array.from(atob(plain), function (c) { return c.charCodeAt(0); }), took = 0, seed = 7, limits = {}; R.LINES.forEach(function (l) { limits[l.of] = l; });
  for (var n = 0; n < 150; n++) {
    seed = seed * 16807 % 2147483647; var b = bytes.slice(), i = 5 + seed % (n % 2 ? 60 : b.length - 5); b[i] = seed >> 8 & 255; var t = ''; for (var j = 0; j < b.length; j += 4096) t += String.fromCharCode.apply(null, b.subarray(j, j + 4096)); var d = await why(btoa(t));
    if (typeof d === 'string') { check(d === 'bad' || d === 'new', 'byte ' + i + ': ' + d); continue; } took++;
    d.legs.forEach(function (l, m) { if (l.stage !== run.truth[m].stage.id || !R.fits(l, run.truth[m].road, run.truth[m].stage)) return; var tape = R.tape(l, { road: run.truth[m].road, stage: run.truth[m].stage, kinds: d.kinds, paints: [], who: d.who }); [0, 0.3, 0.6, 1].forEach(function (k) { tape.at(tape.from + (tape.end - tape.from) * k).trucks.forEach(function (t) { ['s', 'x', 'y', 'v', 'head', 'steer', 'vy'].forEach(function (f) { if (!isFinite(t[f]) || Math.abs(t[f]) > 1e4) check(false, 'byte ' + i + ' let ' + f + ' be ' + t[f]); }); }); }); });
  }
  console.log(took + ' of 150 damaged ones still opened, within bounds');
  // Another road
  var other = Object.assign({}, run.truth[0].stage, { things: run.truth[0].stage.things.slice(1) }); check(!R.fits(run.data.legs[0], run.truth[0].road, other), 'a changed stage should not fit'); check(!R.fits(run.data.legs[0], run.truth[1].road, run.truth[1].stage), 'another road should not fit');
  // Nobody's name
  check(!/name|initial/i.test(JSON.stringify(Object.keys(run.data))), 'there should be no names'); 
  console.log(bad ? bad + ' problems' : 'OK'); process.exit(bad ? 1 : 0);
})();
