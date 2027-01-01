// online.js with no page and nothing drawn: a host and its guests, a pretend lobby between them, and the clock either in
// the host or on a real play server. node games/no-way-back/tests/line.js, and PLAY=http://localhost:8099 for the server too
'use strict';
const path = require('path'); global.window = global;
['../../../assets/3d/road.js', '../../../assets/3d/drive.js', '../sim.js', '../stages.js', '../crew.js', '../../../assets/rewind.js', '../online.js'].forEach(f => require(path.join(__dirname, f)));
const SIM = window.HOT_SIM, CREW = window.HOT_CREW, PLAY = process.env.PLAY, ORIGIN = process.env.ORIGIN || 'http://localhost:8123';
const Socket = global.WebSocket; global.WebSocket = class extends Socket { constructor(url) { super(url, { headers: { origin: ORIGIN } }); } };
// With RESTART the line to the server goes through here, which after the restart is slow to take a new one, as a browser can be
let slow = 0;
const RESTART = process.env.RESTART, stage = window.HOT_STAGES[0], road = window.CONVOY_ROAD.build(stage), wait = ms => new Promise(r => setTimeout(r, ms));
let bad = 0; const check = (ok, words) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + words); };

let through = '';
function game(server) {
  window.CONVOY_SERVER = { clock: () => server ? (through || PLAY).replace(/^http/, 'ws') + '/tick' : '' };
  const devices = [], mail = [], code = 'BC' + Math.random().toString(36).slice(2, 6).toUpperCase();
  // A bad network: of the ticks and presses between devices, one in seven never arrives and others swap places
  let sent = 0;
  const post = (to, n, m) => { const text = JSON.stringify(m); if ((m.t === 'tick' || m.t === 'press') && ++sent % 7 === 0) return; mail[sent % 11 === 0 ? 'unshift' : 'push'](() => { if (devices[to]) devices[to].line.message(n, JSON.parse(text)); }); };
  function add(seat) {
    const d = { s: null, over: false, seat, builds: 0 };
    const room = { hosting: !seat, code, run: 1, send: m => { if (seat) post(0, seat, m); else devices.forEach((x, i) => { if (i && x) post(i, -1, m); }); }, tell: (n, m) => post(n, -1, m), on: 'playing', playing: () => { room.on = 'playing'; } };
    d.room = room;
    const build = d.build = who => { d.who = who; d.builds++; d.s = new SIM.Sim(stage, { road, players: who.filter(Boolean).length, who }); d.over = false; };
    d.line = window.HOT_ONLINE({ room, sim: () => d.s, setup: () => ({ who: d.who }), begin: m => build(m.who),
      press: () => { const t = d.s.trucks[d.line.you()]; if (t.home || t.out) return CREW.press({}, 0); const pace = t.pace, burn = t.burn, want = d.s.mate(t, { pace: 0.95 + seat * 0.02, bend: 0.6 + seat * 0.05, alone: true }); t.pace = pace; t.burn = burn; return CREW.press(want, 0); },
      ran: () => {}, events: () => { d.s.events.length = 0; }, over: () => { d.over = true; }, hand: () => {} });
    return devices[seat] = d;
  }
  return { devices, add, deliver: () => mail.splice(0).forEach(f => f()) };
}

async function race(server, what) {
  const g = game(server), host = g.add(0), who = [true, true, true, false, false]; g.add(1); g.add(2);
  host.line.start(who); host.build(who.slice()); host.line.next(0);
  // On the server the clock keeps real time, so this does too
  const dt = server ? 1 / 60 : 1 / 30; let t = 0, rejoined = null, late = null, gone = false, back = false, hid = false, saw = null, restarted = 0, said = '';
  while (t < 300 && !g.devices.every(d => !d || d.over)) {
    g.deliver(); g.devices.forEach(d => { if (!d) return; d.line.wire(dt); if (d.line.on() && d.s) d.line.frame(dt); });
    t += dt; if (server) await wait(dt * 1000);
    if (restarted && g.devices[1] && g.devices[1].line.stalled()) said = g.devices[1].line.stalled();
    // A guest who lost the host and got back in is put straight back into the race
    if (t > 47 && !rejoined) { rejoined = { d: g.devices[1], builds: g.devices[1].builds }; rejoined.d.room.on = 'lobby'; }
    // RESTART='command' restarts the play server in the middle of the race, which should wait and carry on
    if (server && RESTART && t > 60 && !restarted) { restarted = g.devices[0].line.stats().closed; slow = 3000; require('child_process').spawn(RESTART, { shell: true, stdio: 'ignore' }); } // Left to run, so the game carries on meanwhile
    // The host looks away, and everyone else sees the computer take their truck
    if (t > 50 && !hid) { hid = true; host.line.away(true); }
    if (t > 55 && saw === null) { saw = [g.devices[1].line.person(0), g.devices[1].s.trucks[0].driver]; host.line.away(false); }
    if (t > 12 && !late) { late = g.add(3); host.line.hand(3, true); }
    if (t > 25 && !gone) { gone = true; g.devices[2] = null; host.line.hand(2, false); }
    if (t > 35 && !back) { back = true; g.add(2); host.line.hand(2, true); }
    if (t > 40 && t < 45) g.devices[1] && g.devices[1].line.away(true); if (t >= 45 && t < 45 + dt) g.devices[1].line.away(false);
  }
  // A few more seconds, so the last ticks arrive everywhere
  for (let i = 0; i < 90; i++) { g.deliver(); g.devices.forEach(d => { d.line.wire(dt); d.line.frame(dt); }); if (server) await wait(dt * 1000); }
  check(rejoined && rejoined.d.builds === rejoined.builds + 1 && rejoined.d.room.on === 'playing', 'a guest who got back in is in the race again');
  check(saw && !saw[0], 'the computer drives for a host who looks away: ' + JSON.stringify(saw));
  if (server && RESTART) check(restarted > 0 && g.devices.every(d => d.line.stats().where === 'server' && d.line.stats().closed > restarted + 300), 'the race carries on through a server restart, from tick ' + restarted);
  if (server && RESTART) check(said === 'Waiting for the server', 'and says why it’s waiting: ' + said);
  const result = d => JSON.stringify([d.s.order, d.s.trucks.map(x => [x.home && +x.home.toFixed(4), !!x.out])]), all = g.devices.map(result);
  check(g.devices.every(d => d.over), what + ': the race ends for all ' + g.devices.length + ' after ' + t.toFixed(0) + ' s');
  check(new Set(all).size === 1, 'and they agree how it went: ' + all[0] + (new Set(all).size > 1 ? '\n' + all.join('\n') : ''));
  check(g.devices.every(d => d.line.stats().apart === 0), 'with no copy put right: ' + JSON.stringify(g.devices.map(d => d.line.stats())));
  g.devices.forEach(d => d.line.stop());
}
function slowly() {
  const net = require('net'), to = new URL(PLAY), proxy = net.createServer(a => { a.pause(); a.on('error', () => {}); setTimeout(() => { const b = net.connect(+to.port, to.hostname, () => { a.pipe(b).pipe(a); }); b.on('error', () => a.destroy()); a.on('close', () => b.destroy()); b.on('close', () => a.destroy()); }, slow); });
  return new Promise(done => proxy.listen(0, '127.0.0.1', () => done('http://127.0.0.1:' + proxy.address().port)));
}

(async () => {
  await race(false, 'the host keeps the time');
  if (PLAY && RESTART) through = await slowly();
  if (PLAY) await race(true, 'the server keeps the time');
  process.exit(bad ? 1 : 0);
})();
