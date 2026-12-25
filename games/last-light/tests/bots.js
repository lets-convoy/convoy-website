// Scripted players for the rules: alone with sim.js, and in crews with crew.js.
require('../sim.js'); require('../crew.js');
var SIM = globalThis.LIGHT_SIM, Crew = globalThis.LIGHT_CREW.Crew;

// Drives toward a point, going around what is just ahead.
function steer(w, me, to, skill, mem) {
  var want = Math.atan2(to.y - me.y, to.x - me.x), solids = [];
  w.around(me.x - 200, me.y - 200, me.x + 200, me.y + 200, function (c) { c.things.forEach(function (o) { if (o.kind === 'rock') solids.push(o); }); });
  w.spots.forEach(function (o) { solids.push({ x: o.x, y: o.y, r: 75 }); });
  function free(a) {
    return solids.every(function (o) {
      var dx = o.x - me.x, dy = o.y - me.y, along = dx * Math.cos(a) + dy * Math.sin(a), off = Math.abs(dy * Math.cos(a) - dx * Math.sin(a));
      return along < 0 || along > skill.look || off > o.r + 22;
    });
  }
  var aim = want;
  for (var i = 0; i < 12; i++) { var a = want + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.28; if (free(a)) { aim = a; break; } }
  var d = Math.hypot(to.x - me.x, to.y - me.y);
  return { aim: aim + (skill.wobble ? Math.sin(w.time * 1.7 + mem.phase) * skill.wobble : 0), power: d < 150 ? 0.35 : skill.power };
}

// p: a player (or the Sim itself when alone). others: the rest of the crew. Answers with an input.
function think(w, p, others, skill, mem) {
  var me = p.me, out = Math.hypot(me.x, me.y);
  if (p.state === 'dry') return { hold: true };
  var home = Math.max(0, out - SIM.CAMP) / (250 / (1 + 0.17 * weight(w, p))) * (0.28 + 1.5 * (1 + 0.4 * weight(w, p))) * Math.pow(0.87, w.level('engine')) * (w.thirst || 1) * 1.12;
  var low = p.fuel < home * skill.margin + 6;
  if (skill.rescue && !low) {
    var dry = others.filter(function (q) { return !q.gone && q.state === 'dry' && Math.hypot(q.me.x, q.me.y) > SIM.CAMP; })[0];
    if (dry && others.every(function (q) { return q === dry || q.mem.helping !== dry || q === p; }) && p.fuel > 35) {
      mem.helping = dry; mem.target = null;
      if (Math.hypot(dry.me.x - me.x, dry.me.y - me.y) < 70) return { hold: true };
      return steer(w, me, dry.me, skill, mem);
    }
  }
  mem.helping = null;
  if (low || p.towed.length >= skill.load) { mem.target = null; return out < 120 ? { hold: true } : steer(w, me, via(w, p, { x: 0, y: 0 }) || { x: 0, y: 0 }, skill, mem); }
  var taken = skill.share ? others.map(function (q) { return q.mem.target; }) : [];
  if (!mem.target || mem.target.state !== 'stuck' || mem.wait <= 0) {
    var best = null, cost = Infinity;
    w.trucks.forEach(function (t) {
      if (t.state !== 'stuck' || taken.indexOf(t) >= 0) return;
      var there = Math.hypot(t.x - me.x, t.y - me.y), back = Math.hypot(t.x, t.y);
      // Only what there's fuel to fetch.
      var need = (there / 250 * 1.8 + back / 190 * 2.6) * Math.pow(0.87, w.level('engine')) * (w.thirst || 1);
      if (need > p.fuel * skill.reach) return;
      var c = there + back * 0.35; if (c < cost) { cost = c; best = t; }
    });
    mem.target = best; mem.wait = 3;
  }
  // Nothing looks in reach, so go for the nearest and hope to find cans.
  if (!mem.target && p.fuel > w.tank() - 8) { mem.target = nearest(w, me); mem.wait = 40; }
  if (!mem.target) return p.towed.length || out > 120 ? steer(w, me, { x: 0, y: 0 }, skill, mem) : { hold: true };
  if (Math.hypot(mem.target.x - me.x, mem.target.y - me.y) < 65) return { hold: true };
  return steer(w, me, via(w, p, mem.target) || mem.target, skill, mem);
}
// A can, or the pump, that is nearly on the way.
function via(w, p, to) {
  var me = p.me, direct = Math.hypot(to.x - me.x, to.y - me.y), best = null, least = 450;
  if (p.fuel > w.tank() - 20) return null;
  w.cans.concat(w.spots.filter(function (o) { return o.kind === 'station'; })).forEach(function (c) {
    if (c.taken || c.used) return;
    var d = Math.hypot(c.x - me.x, c.y - me.y), extra = d + Math.hypot(to.x - c.x, to.y - c.y) - direct;
    if (d < 900 && extra - (c.kind ? 600 : 0) < least) { least = extra; best = c; }
  });
  return best;
}
function weight(w, p) { return p.towed.reduce(function (s, t) { return s + SIM.KINDS[t.kind].weight; }, 0) * Math.pow(0.72, w.level('tow')); }
function nearest(w, me) { var best = null, d = Infinity; w.trucks.forEach(function (t) { var e = Math.hypot(t.x - me.x, t.y - me.y); if (t.state === 'stuck' && e < d) { d = e; best = t; } }); return best; }

var SKILLS = {
  good: { look: 150, wobble: 0, power: 1, margin: 1.15, load: 2, rescue: true, share: true, delay: 0.1, reach: 1.15, lost: 0 },
  plain: { look: 110, wobble: 0.22, power: 0.9, margin: 1.05, load: 2, rescue: true, share: true, delay: 0.35, reach: 1.3, lost: 0.25 },
  loner: { look: 110, wobble: 0.22, power: 0.9, margin: 1.05, load: 2, rescue: false, share: false, delay: 0.35, reach: 1.3, lost: 0.25 },
  idle: null
};
var PICKS = ['tank', 'engine', 'tow', 'spare', 'bar', 'tires'];
function pick(names) { for (var i = 0; i < PICKS.length; i++) if (names.indexOf(PICKS[i]) >= 0) return names.indexOf(PICKS[i]); return 0; }

// A player who doesn't know the desert spends time and fuel looking. `lost` is that share of each new target.
function slowed(skill, mem, input, dt) {
  mem.since += dt;
  if (mem.since >= skill.delay || !mem.last) { mem.since = 0; mem.last = input(); }
  return mem.last;
}

// Plays one night. names is one skill per player. Answers with how it went.
function night(seed, names, opt) {
  opt = opt || {};
  var C = new Crew(seed, undefined, names.length, { night: opt.night || 1, carry: opt.carry }), dt = 1 / 30, gifts = 0, walks = 0, dries = 0;
  var mems = names.map(function (n, i) { C.players[i].mem = { phase: i * 2, since: 9, wait: 0 }; return C.players[i].mem; });
  var t = 0;
  for (; t < 900 && C.phase === 'driving'; t += dt) {
    var inputs = C.players.map(function (p, i) {
      var skill = SKILLS[names[i]], mem = mems[i];
      if (!skill) return {};
      mem.wait -= dt;
      var others = C.players.filter(function (q) { return q !== p; });
      if (p.picks) C.choose(i, pick(p.picks));
      if (C.canWalk(i)) { C.walk(i); walks++; }
      return slowed(skill, mem, function () { return think(C.w, p, others, skill, mem); }, dt);
    });
    var was = C.players.map(function (p) { return p.state; });
    C.step(dt, inputs);
    C.players.forEach(function (p, i) { if (p.state === 'dry' && was[i] !== 'dry') dries++; });
    C.events.splice(0).forEach(function (e) { if (e.type === 'gift') gifts++; });
  }
  return { won: C.phase === 'won', home: C.w.delivered, time: t, gifts: gifts, walks: walks, dries: dries, score: C.w.score, crew: C };
}
module.exports = { night: night, think: think, steer: steer, SKILLS: SKILLS, Crew: Crew, SIM: SIM, pick: pick };

// Each crew plays in a process of its own, as many at once as there are cores.
var CREWS = [['good'], ['plain'], ['good', 'good'], ['plain', 'plain'], ['plain', 'plain', 'plain'], ['plain', 'plain', 'plain', 'plain'], ['good', 'idle'], ['plain', 'idle'], ['plain', 'loner'], ['loner', 'loner'], ['plain', 'plain', 'idle'], ['plain', 'plain', 'loner'], ['plain', 'plain', 'plain', 'idle']];
function row(names, N) {
  var sum = { won: 0, home: 0, time: 0, dries: 0, gifts: 0, walks: 0 };
  for (var s = 0; s < N; s++) { var r = night(1000 + s * 77, names); for (var k in sum) sum[k] += +r[k]; }
  return names.join('+').padEnd(26) + ' cleared ' + Math.round(sum.won / N * 100) + '%  home ' + (sum.home / N).toFixed(1) + '  seconds ' + Math.round(sum.time / N) + '  dry ' + (sum.dries / N).toFixed(1) + '  gifts ' + (sum.gifts / N).toFixed(1) + '  walks ' + (sum.walks / N).toFixed(1);
}

if (require.main === module) {
  var N = +process.argv[2] || 30;
  if (process.argv[3]) console.log(row(process.argv[3].split('+'), N));
  else {
    var run = require('util').promisify(require('child_process').execFile), rows = [], next = 0;
    var worker = function () { var i = next++; return i < CREWS.length && run(process.execPath, [__filename, String(N), CREWS[i].join('+')]).then(function (o) { rows[i] = o.stdout.trim(); return worker(); }); };
    Promise.all(Array.from({ length: require('os').cpus().length }, worker)).then(function () { console.log(rows.join('\n')); });
  }
}
