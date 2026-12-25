// The crew's rules, without a page: node tests/rules.js
require('../sim.js'); require('../crew.js');
const { Crew, PICK_TIME, WALK_AFTER, WALK_COST } = globalThis.LIGHT_CREW;
const SIM = globalThis.LIGHT_SIM;
let failed = 0;
function ok(what, pass) { if (!pass) failed++; console.log((pass ? 'ok   ' : 'FAIL ') + what); }
function run(C, seconds, inputs) { for (let t = 0; t < seconds && C.phase === 'driving'; t += 1 / 30) C.step(1 / 30, inputs || []); }
function put(p, x, y) { p.me.x = x; p.me.y = y; p.me.vx = p.me.vy = p.me.speed = 0; }
const stuck = C => C.w.trucks.filter(t => t.state === 'stuck');

let C = new Crew(5, undefined, 2), [a, b] = C.players, t = stuck(C)[0];
put(a, t.x + 50, t.y); put(b, t.x - 50, t.y);
run(C, 1.5);
ok('two beside one truck: exactly one gets it', t.state === 'towed' && a.towed.length + b.towed.length === 1);

C = new Crew(5, undefined, 2); [a, b] = C.players;
put(a, 900, 900); put(b, 940, 900); a.fuel = 0; a.state = 'dry';
const had = b.fuel;
run(C, 2);
ok('a friend who stops beside a dry truck gets it going', a.state === 'driving' && a.fuel > 20 && b.fuel < had - 20);

C = new Crew(5, undefined, 3);
C.players.forEach((p, i) => { put(p, 1500 + i * 400, 1500); p.fuel = 0; p.state = 'dry'; });
const one = C.players[0]; one.state = 'driving'; one.fuel = 50;
run(C, 8);
ok('the night goes on while anyone can drive', C.phase === 'driving');
one.state = 'dry'; one.fuel = 0;
run(C, 8);
ok('the night is lost when nobody can', C.phase === 'lost');

C = new Crew(5, undefined, 2); [a, b] = C.players; t = stuck(C)[0];
put(a, t.x + 50, t.y); run(C, 1.5);
ok('hooked', a.towed[0] === t);
put(a, 2000, 2000); t.x = 2040; t.y = 2000; a.fuel = 0; a.state = 'dry';
run(C, 1);
ok('no walking home straight away', !C.canWalk(0));
const drive = (C, seconds) => { for (let s = 0; s < seconds; s += 1) { b.fuel = C.w.tank(); run(C, 1, [{}, { steer: 1, gas: 1, power: 1 }]); } };
put(b, -3000, 3000); drive(C, WALK_AFTER);
ok('no walking home while a friend is still out driving', Math.abs(b.me.speed) > 14 && !C.canWalk(0));
run(C, 40);
C.w.score = 1000;
ok('walking home is offered once nobody is coming', C.walk(0));
ok('it costs, fills the tank and drops the rope', C.w.score === 1000 - WALK_COST && a.fuel === C.w.tank() && !a.towed.length && t.state === 'stuck' && Math.hypot(a.me.x, a.me.y) < SIM.CAMP);

C = new Crew(5, undefined, 2); [a, b] = C.players; t = stuck(C)[0];
put(a, t.x + 50, t.y); run(C, 1.5);
C.leave(0);
ok('someone leaving frees what they towed', t.state === 'stuck' && t.by === -1);
put(b, t.x + 50, t.y); run(C, 3);
ok('and a friend can pick it up', b.towed[0] === t);

C = new Crew(5, undefined, 2); [a, b] = C.players; t = stuck(C)[0];
put(a, t.x + 50, t.y); run(C, 1.5);
put(a, 0, 0); t.x = 40; t.y = 0; run(C, 0.2);
ok('a delivery counts and offers the one who brought it a choice', C.w.delivered === 1 && a.picks && a.picks.length && !b.picks);
const levels = () => Object.values(C.w.levels).reduce((s, n) => s + n, 0);
run(C, PICK_TIME + 1);
ok('nobody waits: it picks by itself', !a.picks && levels() === 1);

// Over the wire: a host, and a guest that only hears snapshots and sends reports.
const host = new Crew(9, undefined, 2, { host: true, local: [0] }), guest = new Crew(9, undefined, 2, { host: false, local: [1] });
ok('the same seed makes the same desert', JSON.stringify(host.w.trucks.map(x => [x.x, x.y])) === JSON.stringify(guest.w.trucks.map(x => [x.x, x.y])));
const wire = m => JSON.parse(JSON.stringify(m));
function both(seconds) {
  for (let i = 0; i < seconds * 30; i++) {
    host.step(1 / 30, []); guest.step(1 / 30, []);
    host.glide(1 / 30); guest.glide(1 / 30);
    host.hear(1, wire(guest.report(1))); guest.apply(wire(host.snapshot()));
  }
}
t = stuck(guest)[0];
put(guest.players[1], t.x + 50, t.y); both(2);
ok('a guest hooks a truck and the host agrees', host.players[1].towed.length === 1 && guest.players[1].towed.length === 1);
const can = guest.w.cans[0];
put(guest.players[1], can.x, can.y); guest.players[1].fuel = 30; both(1);
ok('a can the guest takes is gone for both', can.taken && host.w.cans[0].taken && guest.players[1].fuel > 45);
const before = JSON.stringify(host.snapshot().trucks);
host.hear(1, { night: 1, at: ['x', null, 1e99, {}, []], fuel: 'lots', tow: [['nope']], drops: { 99: 1 }, chose: 'all' });
ok('nonsense from a guest is harmless', JSON.stringify(host.snapshot().trucks).indexOf('null') < 0 && isFinite(host.players[1].me.x) && isFinite(host.players[1].fuel) && before.length > 0);

console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
