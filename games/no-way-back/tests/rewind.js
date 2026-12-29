// Online play with only the presses sent: several copies of a race, a clock, and a bad network between them. Every copy
// has to end up with the same race, to the last digit, as one run straight through: node games/no-way-back/tests/rewind.js
'use strict';
const path = require('path'); global.window = global; window.CONVOY_DRIVERS = { int: () => 0, num: () => 0, list: () => [] };
['../../../assets/3d/road.js', '../../../assets/3d/drive.js', '../sim.js', '../stages.js', '../crew.js', '../../../assets/rewind.js'].forEach(f => require(path.join(__dirname, f)));
const SIM = window.HOT_SIM, CREW = window.HOT_CREW, REWIND = window.CONVOY_REWIND;
let seed = 1; const chance = () => (seed = seed * 16807 % 2147483647) / 2147483647; // The network's, so a failure can be run again

function race(stage, o) {
  const road = window.CONVOY_ROAD.build(stage), who = [0, 1, 2, 3, 4].map(i => i < o.people), build = () => new SIM.Sim(stage, { road, players: o.people, who });
  const wire = []; let now = 0; const later = (ms, fn) => wire.push({ at: now + ms, fn, n: wire.length });
  // Messages arrive in order, like on a WebSocket, each a little late
  const line = () => { let last = 0; return fn => { last = Math.max(last, now + o.lag + chance() * o.jitter); wire.push({ at: last, fn }); }; };
  const down = [], up = [], clients = [], log = [];
  const clock = REWIND.clock({ seats: 5, send: (seat, m) => { if (!down[seat]) return; const text = JSON.stringify(m); if (seat === 0 && m.n !== undefined) log[m.n] = text; down[seat](() => clients[seat] && clients[seat].net.message(JSON.parse(text))); } });
  function add(seat) {
    const s = build(), c = { s, honks: 0, events: 0 }; down[seat] = line(); up[seat] = line();
    c.net = REWIND({ seats: 5, me: seat, rate: 30, step: inputs => CREW.tick(s, inputs, who, () => { c.events += s.events.length; s.events.length = 0; }), save: () => CREW.save(s), load: v => CREW.load(s, v), hash: CREW.hash,
      input: () => { const t = s.trucks[seat], pace = t.pace, burn = t.burn; const want = s.mate(t, { pace: 0.93 + seat * 0.03, bend: 0.55 + seat * 0.04, alone: true }); t.pace = pace; t.burn = burn; /* The scripted driver leaves notes on its truck, which a person does not */ if (chance() < 0.01) c.honks++; return CREW.press(want, c.honks, false); },
      send: m => { const text = JSON.stringify(m); up[seat](() => clock.message(seat, JSON.parse(text))); } });
    clients[seat] = c; up[seat](() => clock.join(seat));
  }
  for (let i = 0; i < o.people; i++) if (!(o.late && i === o.late)) add(i);
  later(400, () => clock.start());
  const dt = 1 / 60; let frames = 0, spent = 0, worstFrame = 0;
  while (frames++ < 60 * 400) {
    now += 1000 * dt; wire.sort((a, b) => a.at - b.at); while (wire.length && wire[0].at <= now) wire.shift().fn();
    if (o.late && frames === 1200) add(o.late);
    if (o.quits && frames === 1800) { const c = o.quits; up[c](() => clock.leave(c)); clients[c] = null; }
    clock.frame(dt);
    clients.forEach(c => { if (!c) return; const t0 = process.hrtime.bigint(); c.net.frame(dt); const ms = Number(process.hrtime.bigint() - t0) / 1e6; spent += ms; if (now > 2000 && (!o.late || frames > 1300)) worstFrame = Math.max(worstFrame, ms); });
    if (clients[0].s.over) break;
  }
  // The same ticks run straight through, which is what everyone should have
  const ref = build(), states = [CREW.hash(CREW.save(ref))], seats = [null, null, null, null, null];
  log.forEach(text => { const m = JSON.parse(text); (m.g || []).forEach(s => seats[s] = null); (m.j || []).forEach(s => { if (seats[s] === null) seats[s] = 0; }); (m.c || []).forEach(c => seats[c[0]] = c[1]); CREW.tick(ref, seats.slice(), who, () => ref.events.length = 0); states.push(CREW.hash(CREW.save(ref))); });
  const bad = [];
  clients.forEach((c, i) => { if (!c) return; const k = c.net.closed(), mine = c.net.saved(k); if (!mine || CREW.hash(mine) !== states[k]) bad.push('seat ' + i + ' differs at tick ' + k); if (c.net.apart) bad.push('seat ' + i + ' was told copies differ'); if (k < log.length - 60) bad.push('seat ' + i + ' is ' + (log.length - k) + ' ticks behind'); });
  const live = clients.filter(Boolean), sum = k => live.reduce((a, c) => a + c.net[k], 0);
  if (!clients[0].s.over) bad.push('the race never ended');
  console.log((bad.length ? 'FAIL ' : 'ok   ') + stage.id + ', ' + o.people + ' people, ' + o.lag + ' ms +' + o.jitter + (o.late ? ', one late' : '') + (o.quits ? ', one quits' : '') + ': ' + (log.length / 30).toFixed(0) + ' s, ' + sum('rewinds') + ' rewinds, longest ' + Math.max(...live.map(c => c.net.worst)) + ' ticks, ' + (spent / frames / live.length).toFixed(2) + ' ms a frame, worst ' + worstFrame.toFixed(0) + ' ms' + (bad.length ? '\n     ' + bad.join('\n     ') : ''));
  return !bad.length;
}
const stages = window.HOT_STAGES, by = id => stages.find(s => s.id === id) || stages[0];
let good = true;
[[stages[0], { people: 2, lag: 20, jitter: 10 }], [stages[0], { people: 5, lag: 80, jitter: 60 }], [stages[5], { people: 3, lag: 150, jitter: 200 }], [stages[stages.length - 1], { people: 3, lag: 60, jitter: 40, late: 2, quits: 1 }]].forEach(c => { good = race(c[0], c[1]) && good; });
if (process.argv[2] === 'all') stages.forEach(st => { good = race(st, { people: 3, lag: 70, jitter: 50 }) && good; });
process.exit(good ? 0 : 1);
