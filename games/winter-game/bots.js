// Scripted players who live whole years without a screen, to find out whether winter is fair. They use year.js as the page does, and get about at the speeds measured in sim.js.
//   WINTER_BOTS.live(number, name, probe)   one year. WINTER_BOTS.KINDS are the players
window.WINTER_BOTS = (function () {
  'use strict';
  var Y0 = window.WINTER_YEAR, DAY = Y0.DAY, HOUR = Y0.HOUR, FALL = [0, 0, 0, 0.02, 0.12, 0.42, 0.85, 1.3, 1.65, 1.75, 1.2, 0.35, 0];
  // slow: seconds lost between one thing and the next. slip: how often a day goes wrong. plan: what they build, in order
  var ALL = ['windbreak', 'rack', 'bench', 'coat', 'shed', 'cabin', 'snowshoes', 'cabin2', 'chains', 'cellar', 'shed2', 'cabin3', 'rack2', 'shed3'], KINDS = {
    perfect: { slow: 2, slip: 0, plan: ALL, rescue: true, stock: 1.15 },
    good: { slow: 6, slip: 0.12, plan: ['windbreak', 'bench', 'rack', 'shed', 'coat', 'cabin', 'snowshoes', 'cabin2', 'cellar', 'chains', 'shed2', 'cabin3', 'rack2'], rescue: true, stock: 1 },
    average: { slow: 13, slip: 0.3, plan: ['bench', 'windbreak', 'snowshoes', 'rack', 'shed', 'cabin', 'coat', 'cabin2', 'cellar', 'cabin3'], rescue: true, stock: 0.7 },
    newcomer: { slow: 20, slip: 0.3, plan: ['windbreak', 'bench', 'rack', 'cabin', 'coat', 'shed'], rescue: true, stock: 0.5, trees: 4 },
    sitter: { slow: 6, slip: 0, plan: [], rescue: false, stock: 0.2, near: true },
    tents: { slow: 5, slip: 0.05, plan: [], rescue: true, stock: 1 },
    loner: { slow: 5, slip: 0.05, plan: ALL, rescue: false, stock: 1 },
    driver: { slow: 4, slip: 0, plan: [], rescue: true, stock: 0.1, drives: true }
  };
  function live(number, name, probe, until) {
    var K = KINDS[name], rnd = window.WINTER_LAND.dice(number * 977 + name.length * 31), Y = Y0.make(number), me = Y.me, felled = 0, R = { name: name, number: number, naps: 0, hungry: 0, idle: 0, log: [] };
    function fallen() { var i = Math.floor(Y.month), f = Y.month - i; return FALL[i] + (FALL[i + 1] - FALL[i]) * f; }
    function walk() { var s = fallen(), a = me.gear.snowshoes ? 1.68 - s * 0.32 : 2 / (1 + Math.pow(s / 0.9, 1.35)); return Math.max(0.4, a) * 0.92; }
    function go(sec, near, busy, more) { for (var left = sec; left > 0 && !Y.over; left -= 3) { Y.tick(Math.min(3, left), Object.assign({ near: near, busy: busy || 0, fetch: near === 'out' ? (more && more.far) || 40 : 0 }, more)); if (me.down) Y.tick(0.1, { near: near, fetch: near === 'out' ? (more && more.far) || 40 : 0 }); } }
    function pause() { go(K.slow * (0.5 + rnd()), Y.built.cabin ? 'cabin' : 'fire'); }
    function home() { return Y.built.cabin ? 'cabin' : 'fire'; } function H() { Y.by = H.by = home(); return Y.hearth(); }
    function away(c) { return c * (me.gear.coat ? 0.52 : 1) * (me.full < 0.2 ? 1.3 : 1); }
    var lens = {}; ['valley', 'woods', 'water', 'lake', 'mine', 'fire', 'canyon', 'high', 'snowy', 'slide'].forEach(function (k) { lens[k] = [280 + rnd() * 340, 2380 + rnd() * 800]; });
    function trip(p) { return lens[p.on][0] + lens[p.on][1] * p.far; }
    function roll() { var s = fallen() * 0.3; return Math.max(3.5, (12.4 - s * 11) * (me.gear.chains ? 1.18 : 1)) * (name === 'average' ? 0.8 : 0.92); }
    // How long until dark, and whether a storm would catch them
    function daylight() { return (Y.down - Y.hour) * HOUR; }
    function mouths() { return Y.crew.length + 1; }
    var daysLeft = function () { return Math.max(0, 17.5 - Y.t / DAY); };
    var axed = { day: -1, n: 0 };
    function wood() {
      if (K.trees) { if (axed.day !== Y.day) axed = { day: Y.day, n: 0 }; if (axed.n >= K.trees) return false; }
      var ways = Y.team().F, d = (ways.trees(0, 0, function () { return false; })[0] || { d: 220 }).d, w = walk(), n = Math.floor(Y.space(me.pack) / 3 + 0.4), out = d / w;
      // Once the near trees are gone, take the Jeep: fell five close together, carry them to it two at a time, and unload at camp
      if (d > (name === 'average' ? 55 : 42) && name !== 'newcomer' && Y.jeep.fuel > 0.12 && Y.space(Y.jeep.bed) >= 15 && Y.room() - Y.store.logs >= 15) { var ride = d / (roll() * 0.45); if (away(Y.chill('out')) * 95 < me.warm - 0.35 && daylight() > ride * 2 + 110) { go(ride, 'jeep', 0, { run: true }); Y.burn(d, fallen() * 0.5, ride); for (var t = 0; t < 5 && !Y.over; t++) { go(12, 'out', 1); if (me.down) return true; if (Y.act('tree')) { ways.cut(); felled++; axed.n++; } if (t % 2 || t === 4) { go(16 / w, 'out', 1); Y.act('load'); } } go(ride, 'jeep', 0, { run: true }); Y.burn(d, fallen() * 0.5, ride); Y.act('unbed'); return true; } }
      if (away(Y.chill('out')) * (out * 2 + n * 12) > me.warm - 0.35) return warmUp(); go(out, 'out', 1);
      for (var i = 0; i < n && !Y.over && me.warm > 0.3; i++) { go(8, 'out', 1); Y.act('tree'); ways.cut(); felled++; axed.n++; go(4, 'out'); } go(out, 'out', 1); Y.act('unload'); return true;
    }
    function forage() {
      if (Y.month >= 5 && Y.biting() < 1) return false;
      if (Y.month < 5 && rnd() < 0.6) { var a = (190 + rnd() * 160) / walk(); if (away(Y.chill('out')) * a * 2.4 > me.warm - 0.35) return warmUp(); go(a, 'out', 1); for (var i = 0; i < 3; i++) { go(9, 'out', 1); Y.act('pick'); } go(a, 'out', 1); Y.act('unload'); return true; }
      if (Y.jeep.fuel < 0.12) { if (Y.can('fill')) Y.act('fill'); else return false; } var far = lens.water[0] + lens.water[1] * 0.16, r = far / roll(); if (daylight() < r * 2 + 120) return false; go(r, 'jeep', 0, { run: true }); Y.burn(far, fallen() * 0.3, r);
      if (Y.biting() < 1) return false; var fish = Y.month > 5.5 && Y.month < 9.6 ? 27 : 17, most = Math.min(13, Math.floor((me.warm - 0.35) / Math.max(1e-6, away(Y.chill('out')) * fish))); for (var k = 0; k < most && !Y.over; k++) { go(fish, 'out', 0.4); Y.act('fish'); if (Y.space(me.pack) < 0.5) Y.act('load'); } Y.act('load'); go(r, 'jeep', 0, { run: true }); Y.burn(far, fallen() * 0.3, r); Y.act('unbed'); return true;
    }
    function rescue() {
      var p = Y.lost.filter(function (q) { return !q.home && !q.aboard; }).sort(function (a, b) { return trip(a) - trip(b); })[0]; if (!p) return false; var far = trip(p), sec = far / roll(), dig = 10 + (fallen() > 0.3 ? 22 : 0), need = far / 13000 * 2 * (1 + fallen() * 0.4);
      if (Y.jeep.fuel < need + 0.06) { if (Y.can('fill')) { Y.act('fill'); return true; } return false; } if (daylight() < sec * 2 + dig + 50 || Y.storm > 0.1 || (Y.coming && Y.coming < sec * 2 + dig + 30)) return false; if (Y.can('lunch')) Y.act('lunch');
      go(sec, 'jeep', 0, { run: true }); Y.burn(far, fallen() * 0.3, sec); if (Y.over) return; go(dig, 'out', 1, { far: 30 }); if (Y.over || me.down) return; if (me.full < 0.4) Y.act('snack'); sec *= p.broken ? 1.4 : 1.2; /* they follow you home, or come on the rope */ go(sec, 'jeep', 0, { run: true }); Y.burn(far * (p.broken ? 1.2 : 1), fallen() * 0.3, sec); if (Y.over || me.down) return; Y.team().bring(p.id); Y.act('unbed'); return true;
    }
    function warmUp() { var n = 0; while (me.warm < 0.9 && !Y.over && n++ < 60) { if (H().left < HOUR && !Y.act('stoke')) break; go(6, home()); } R.idle += n * 6; return n > 0; }
    function supper() { H(); if (!Y.act('cook')) return Y.can('snack') ? (Y.act('snack'), true) : false; go(9 + K.slow * rnd() * 1.1, home()); Y.act('serve'); return true; }
    // Who does what: enough on food to feed everyone, one on the fire, and the rest cut wood
    function jobs() {
      if (name === 'driver') return; var C = Y.crew; if (!C.length) return; var food = Y.store.kept + Y.store.fresh, per = mouths() * 2, short = food < per * (name === 'average' ? 1.5 : 3), want = Math.ceil(per * (short ? 1 : 0.6) / (Y.month > 5.5 && Y.month < 9.6 ? 3 : 5.5)), i = 0;
      C.slice().sort(function (a, b) { return (b.does === 'angler') - (a.does === 'angler') || (a.does === 'cook') - (b.does === 'cook'); }).forEach(function (c) { var j = c.does === 'cook' || (C.length > 1 && i === C.length - 1 && !C.some(function (q) { return q.does === 'cook'; })) ? 'fire' : i < want ? 'food' : Y.sites.length && c.does === 'carpenter' ? 'build' : 'wood'; i++; if (c.job !== j) Y.job(c.id, j); });
    }
    var badDay = -1, last = -1, guard = 0;
    while (!Y.over && Y.t < (until || Y0.DAYS) * DAY && guard++ < 60000) {
      if (Y.day !== last) { last = Y.day; if (rnd() < K.slip) badDay = Y.day; jobs(); if (probe) probe(Y, R); }
      pause(); if (Y.over) break; if (H().left < (Y.crew.some(function (c) { return c.job === 'fire' && !c.poorly; }) ? 1 : 4) * HOUR && Y.can('stoke')) { Y.act('stoke'); go(1, home()); }
      if (me.warm < 0.55 && H().left > 0) { warmUp(); continue; } if (me.full < (name === 'average' ? 0.28 : 0.42) && supper()) continue;
      // Night, and storms: stay in, make things, sleep
      if (Y.hour > Y.down + 0.4 || Y.hour < Y.up - 0.2) {
        if (name !== 'driver') while (H().left < Math.min(Y0.KEEP - 50, 11 * HOUR * Y.burning(home())) && Y.act('stoke')) go(1, home()); if (Y.sites.length && K.plan.length && Y.dark) { go(4, home(), 0.5); Y.work(4); continue; }
        me.asleep = true; R.naps++; var till = 24 - Y.hour + Y.up; if (till > 24) till -= 24; for (var s = 0; s < till * HOUR && !Y.over && me.asleep; s += 6) { go(6, Y.built.cabin ? 'cabin' : 'tent'); if (me.warm < 0.35) { me.asleep = false; if (Y.can('stoke')) { Y.act('stoke'); Y.act('stoke'); } } if (name !== 'average' && H().left < HOUR && Y.can('stoke')) Y.act('stoke'); } me.asleep = false; continue;
      }
      if (badDay === Y.day) { badDay = -1; go(170, Y.temp < 2 ? 'jeep' : 'out', 0.3, { run: true }); continue; } // off looking at the view, or lost
      if (Y.sites.length) { go(4, home(), 1); Y.work(4); continue; }
      var next = K.plan.filter(Y.open)[0]; if (next && Y.stocked(next)) { Y.start(next); continue; } var gear = K.plan.filter(function (k) { return Y.open(k) && Y.stocked(k) && (k !== 'shed' || Y.store.logs > 30); })[0]; if (gear && (Y0.MAKE[gear].gear || !next)) { Y.start(gear); continue; }
      if (K.drives) { if (rescue()) continue; if (Y.jeep.fuel > 0.05) { go(120, 'jeep', 0, { run: true }); Y.burn(1300, fallen() * 0.3, 120); continue; } go(60, 'fire'); continue; }
      if (Y.storm > 0.35) { if (me.warm > 0.8 && Y.store.logs < 12 && !K.near) { wood(); continue; } go(20, home()); R.idle += 20; continue; }
      var food = Y.store.kept + Y.store.fresh, meals = mouths() * 2, winterMeals = Math.min(6.5, daysLeft()) * meals, winterLogs = Math.min(6.5, daysLeft()) * (Y.built.cabin ? 6.5 * Math.max(1, Y.has('cabin')) : 13) + 6;
      var hungry = food < meals * 1.2, logsWant = Math.min(Y.room() - 1, Y.t / DAY < 11 ? 14 + winterLogs * K.stock * Math.min(1, Math.max(0.15, (Y.t / DAY - 2) / 8)) : winterLogs * K.stock), need = next ? Y0.MAKE[next].need : {};
      if (need.logs) logsWant = Math.max(logsWant, need.logs + 6); if (hungry && forage()) continue; if (Y.store.logs < 9) { if (wood()) continue; } if (K.rescue && rescue()) continue; if (Y.store.logs < logsWant && !(K.near && Y.store.logs > 10)) { if (wood()) continue; } if (food < winterMeals * K.stock * 0.8 && !K.near && forage()) continue; if (K.near && Y.store.logs < 8) { if (wood()) continue; }
      go(20, home()); R.idle += 20;
    }
    R.year = Y; R.day = Y.t / DAY; R.over = Y.over; R.crew = Y.crew.length; R.poorly = Y.crew.filter(function (c) { return c.poorly; }).length; R.worst = Y.worst; R.logs = Y.store.logs; R.food = Y.store.kept + Y.store.fresh; R.built = Object.keys(Y.built).concat(Object.keys(me.gear)); R.saved = Y.count.saved; R.warm = me.warm; R.full = me.full; return R;
  }
  return { live: live, KINDS: KINDS };
})();
