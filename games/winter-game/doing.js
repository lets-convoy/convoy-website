// What you could do right now, from where you're standing and what you're looking at. Each thing is { id, word, hold: seconds, run }, and the page shows the best one on E and the next on F.
//   WINTER_DOING.options(g)   g: { sim, Y, P, S }, with S the page's own notes: trees felled, bushes picked, the line in the water
window.WINTER_DOING = (function () {
  'use strict';
  var R = window.WINTER_ROOMS, YEAR = window.WINTER_YEAR, wrap = window.WINTER_SIM.wrap;
  function options(g) {
    var sim = g.sim, Y = g.Y, P = g.P, S = g.S, me = sim.me, t = sim.truck, use = [], also = [], pack = Y.me.pack, load = Y.weight(pack), atCamp = Math.hypot(me.x, me.z) < 26;
    if (Y.me.down || Y.over) return { use: null, also: null };
    function far(x, z) { return Math.hypot(me.x - x, me.z - z); } function off(x, z) { return Math.abs(wrap(Math.atan2(x - me.x, -(z - me.z)) - me.look)); }
    // How good a match something is: near, and in front of you. Under 0 is no match
    function match(x, z, reach) { var d = far(x, z); if (d > reach) return -1; var o = off(x, z); if (o > 1.15 && d > 1.5) return -1; return 2 - d / reach - o * 0.7; }
    function add(list, score, o) { if (score > 0) { o.score = score; list.push(o); } }
    // Something you can't do right now still shows, with the reason. It gives way to anything you can do
    function cannot(list, score, why) { add(list, score > 0 ? score * 0.25 : -1, { id: 'none', word: why, off: true, run: function () {} }); }
    var anyLog = !!Y.hand('logs'), mine = g.here(), hearth = Y.hearth(), lit = hearth.left > 0, called = mine ? 'stove' : 'fire', cold = Y.month > 5 && Y.month < 9.6;
    function stoke() { return { id: 'stoke', word: lit ? 'Put a log ' + (mine ? 'in the stove' : 'on the fire') : 'Light the ' + called, hold: lit ? 0.35 : 1.6, again: lit, run: function () { Y.act('stoke'); } }; }
    function cooking() {
      var c = hearth.grill; if (c) return c.t > 3 ? { id: 'serve', word: c.t <= 8 ? 'Eat it half-cooked' : c.t < 20 ? 'Eat while it’s hot' : 'Eat what’s left of it', run: function () { Y.act('serve'); } } : { id: 'none', word: 'Cooking', off: true, run: function () {} };
      return Y.can('cook') ? { id: 'cook', word: Y.hand('fresh', 1) ? 'Cook fresh food' : 'Cook a meal' + (Y.away ? '' : ' from the stores'), hold: 0.5, run: function () { Y.act('cook'); } } : null;
    }
    // The gas cap is on the driver's side, behind the back wheel. From there or from behind you walk up to it. Anywhere else, you're told where it is
    function refuel() { var c = Math.cos(t.head), s = Math.sin(t.head), across = (me.x - t.x) * c + (me.z - t.z) * s, back = -(me.x - t.x) * s + (me.z - t.z) * c, side = -1, spot = function (a, b) { return [t.x + a * c - b * s, t.z + a * s + b * c]; }; if (across > 0.95 || (back < -1.2 && across > -0.95)) return { id: 'none', word: 'The gas cap is on the ' + (across > 0.95 ? 'other side' : 'driver’s side') + ', at the back', pic: 'fuel', off: true, run: function () {} }; return { id: 'fill', word: 'Refuel the Jeep', pic: 'fuel', hold: 2.6, tool: 'can', stand: spot(side * 1.62, 1.42), face: spot(side * 0.93, 1.42), beside: Math.abs((me.x - t.x) * c + (me.z - t.z) * s) > 0.95, run: function () { Y.act('fill'); g.say('That’s most of half a tank. ' + (Y.jeep.bed.fuel + Y.store.fuel >= 1 ? 'You have more cans' : 'That was your last can. Every lost truck has one')); } }; }
    var noCook = lit ? 'No food left to cook' : 'Light the ' + called + ' before you cook';
    if (S.inside) {
      if (Y.me.asleep) return { use: { id: 'wake', word: 'Wake up', run: function () { Y.me.asleep = false; } }, also: null }; var leave = { id: 'leave', word: S.inside === 'seat' ? 'Stand up' : S.inside === 'bed' ? 'Get up' : 'Go outside', run: g.leave };
      if (S.inside === 'seat') { var low = Y.fire.left < YEAR.HOUR * 2, c1 = Y.fire.grill || (lit && !low) ? cooking() : null; return { use: leave, also: c1 || (Y.can('stoke') ? stoke() : { id: 'none', word: !anyLog ? 'You need a log for the fire' : noCook, off: true, run: function () {} }) }; }
      return { use: leave, also: Y.dark > 0.35 || Y.storm > 0.4 || Y.me.warm < 0.6 ? { id: 'sleep', word: Y.dark > 0.35 ? 'Sleep until morning' : 'Sleep for a few hours', run: g.sleep } : { id: 'none', word: 'You can sleep here after dark', off: true, run: function () {} } };
    }
    // In a cabin: the stove, the beds, and anyone you want a word with
    if (mine) {
      var q0 = P.plots[mine], sv = R.at(q0, [1.2, 0.64]), m0 = match(sv[0], sv[1], 1.7); if (m0 > 0) { if (Y.can('stoke')) add(use, m0 + 0.6, stoke()); else cannot(use, m0 + 2, !anyLog ? (lit ? 'You need a log to put in' : 'You need a log to light it') : 'The stove can’t hold any more'); var k0 = cooking(); if (k0) add(also, m0 + 0.6, k0); else cannot(also, m0, noCook); }
      // Look up for the top bunk, down for the bottom one
      var high = me.tip > -0.22; [0, 2].forEach(function (n) {
        var b = R.at(q0, [-1.75, n ? 0.94 : -0.94]), mb = match(b[0], b[1], 1.6); if (mb <= 0) return; var free = [n, n + 1].filter(function (i) { return !Y.crew.some(function (c) { return c.bed && c.bed[0] === mine && c.bed[1] === i; }); }), yours = Y.me.bed && Y.me.bed[0] === mine && free.indexOf(Y.me.bed[1]) >= 0 ? Y.me.bed[1] : null, pick = yours !== null ? yours : free.indexOf(n + (high ? 1 : 0)) >= 0 ? n + (high ? 1 : 0) : free[0];
        if (pick === undefined) { var who = Y.crew.filter(function (c) { return c.bed && c.bed[0] === mine && (c.bed[1] >> 1) === n / 2; }).map(function (c) { return c.name; }); return cannot(use, mb, 'These are ' + who.join('’s and ') + '’s beds'); } add(use, mb, { id: 'lie', word: yours !== null ? 'Lie down in your bed' : 'Lie down', run: function () { g.enter('bed', [mine, pick]); } });
      });
      Y.crew.forEach(function (c) { if (c.hide !== mine || c.abed || off(c.x, c.z) > 0.5) return; add(use, match(c.x, c.z, 2.2) + 0.3, { id: 'talk', word: 'Give ' + c.name + ' a job', run: function () { g.talk(c.id); } }); }); var rank = function (a, b) { return b.score - a.score; }; use.sort(rank); also.sort(rank); return { use: use[0] || null, also: also[0] || null };
    }
    // Down in the gorge there's one way out: up a rope
    if (sim.below(me)) return { use: me.riding ? { id: 'winch', word: 'Winch the Jeep back up', hold: 5, run: function () { g.climb(true); } } : { id: 'climb', word: 'Climb back up', hold: 5, run: function () { g.climb(false); } }, also: me.riding ? { id: 'out', word: 'Get out', run: g.door } : sim.reach() < 3.4 ? { id: 'in', word: 'Get in the Jeep', run: g.door } : null };
    if (me.riding) {
      var out = { id: 'out', word: 'Get out', run: g.door }; if (atCamp && Math.abs(t.v) < 1 && Y.can('unbed')) return { use: out, also: { id: 'unbed', pic: 'unload', word: Y.jeep.riders.length ? 'Let everyone out and unload' : 'Unload the Jeep', hold: 0.7, run: function () { Y.act('unbed'); } } }; return { use: out, also: null };
    }
    // What's in your arms, not counting the meals you've packed to eat
    var goods = g.list(Object.assign({}, pack, { kept: Math.max(0, pack.kept - 2) })), carry = load - Math.min(2, pack.kept) * 0.5;
    // The fire
    var m = match(0, 0, 2.7), q; if (m > 0) { if (Y.can('stoke')) add(use, m + 0.6, stoke()); else cannot(use, m + 2, !anyLog ? (lit ? 'You need a log to put on' : 'You need a log to light it') : 'The fire can’t hold any more'); q = cooking(); if (q) add(also, m + 0.6, q); else cannot(also, m, noCook); }
    P.seats.forEach(function (s, i) { add(use, match(s.x, s.z, 1.9) - 0.35, { id: 'sit', word: 'Sit by the fire', run: function () { g.enter('seat', i); } }); });
    // The stores, and what's in your arms
    var st = P.plots.store, pl = Y.built.shed ? P.plots.shed : P.plots.pile; m = Math.max(match(st.x, st.z, 2.6), match(pl.x, pl.z, pl.r + 1.7)); if (carry > 0) { var home = Math.max(m, far(0, 0) < 9 ? 0.25 : -1); if (pack.logs && Y.store.logs >= Y.room() && carry === pack.logs) cannot(use, m + 1, 'No room for more logs. A woodshed holds more'); else add(use, home + 0.3, { id: 'unload', word: 'Put away ' + goods, pic: 'unload', hold: 0.35, run: function () { Y.act('unload'); } }); }
    m = match(st.x, st.z, 2.6); if (m > 0) { if (Y.can('lunch')) add(also, m, { id: 'lunch', word: 'Pack a meal for the road', pic: 'kept', run: g.pack }); else cannot(also, m, pack.kept >= 2 ? 'You’ve packed two meals to eat later' : 'No meals left to pack'); }
    var redCan = match(st.x, st.z, 2.6); if (Y.jeep.home === false && Y.can('jerry')) add(also, redCan + 0.5, { id: 'jerry', word: 'Carry a fuel can', pic: 'fuel', run: function () { Y.act('jerry'); g.say('You have a fuel can. Take it to the Jeep and refuel'); } });
    // Beds
    var tn = P.plots.tent; add(use, match(tn.x, tn.z, 3) - (Y.built.cabin ? 0.5 : 0), { id: 'tent', word: 'Go into the tent', run: function () { g.enter('tent'); } });
    // Whatever is being built, or could be
    var bench = false; Y.sites.forEach(function (mk1) { // at the workbench, the one that was started first
      var mk = YEAR.MAKE[mk1.id]; if (mk.gear) { if (bench) return; bench = true; } var at = P.plots[mk.gear ? 'bench' : mk1.id], ax = at.at ? at.at[0] : at.x, az = at.at ? at.at[1] : at.z; m = match(ax, az, (at.r > 1 ? at.r : 1) + 1.8); add(use, m + 0.8, { id: 'build:' + mk1.id, site: mk1.id, word: (mk.gear ? 'Make the ' : 'Build the ') + mk.name.toLowerCase() + helpers(Y, mk1.id), work: true, share: 1 - mk1.left / mk1.work, tool: 'hammer', high: mk.gear ? 0.95 : 1.1, run: function () {} });
    });
    if (bench) { /* busy with that first */ }
    else if (Y.built.bench && Object.keys(YEAR.MAKE).some(function (k) { return YEAR.MAKE[k].gear && Y.open(k); })) add(use, match(P.plots.bench.x, P.plots.bench.z, 2.8), { id: 'bench', word: 'Make something', run: g.makes });
    // Left down in the gorge
    if (sim.below(t) && far(t.x, t.z) < 70) add(use, 1.2, { id: 'winch', word: 'Winch the Jeep up out of the gorge', hold: 6, run: function () { g.climb(true); } });
    // The sled, where you left it
    var sl = Y.sled; if (sl && !sl.on && (m = match(sl.x, sl.z, 2.4)) > 0) {
      add(use, m + 0.1, { id: 'rope', word: 'Take the sled’s rope', run: function () { g.sled(true); } }); var on = g.list(sl.bed);
      if (carry > 0 && Y.can('heap')) add(also, m + 0.45, { id: 'heap', word: 'Put ' + goods + ' on the sled', pic: 'load', hold: 0.35, run: function () { Y.act('heap'); } }); else if (Y.can('clear') && Math.hypot(sl.x, sl.z) < 26) add(also, m + 0.3, { id: 'clear', word: 'Put away ' + on + ' from the sled', pic: 'unload', hold: 0.5, run: function () { Y.act('clear'); } }); else if (Y.can('grab')) add(also, m + 0.2, { id: 'grab', word: 'Take something off the sled', pic: 'unload', run: function () { Y.act('grab'); } });
    }
    // The Jeep
    var rj = sim.reach(); if (rj < 3.4) {
      m = Math.max(0.3, match(t.x, t.z, 3.4)); add(use, m, { id: 'in', word: 'Get in the Jeep', run: g.door }); var stuck = sim.dug() > 0.45 || S.digging;
      if (carry > 0) { if (Y.can('load')) add(also, m + 0.4, { id: 'load', pic: 'load', word: 'Put ' + goods + ' in the Jeep', hold: 0.35, run: function () { Y.act('load'); } }); else cannot(also, m, 'The Jeep is full'); } if (stuck) add(carry > 0 ? use : also, m + 0.6, { id: 'shovel', word: 'Dig the Jeep out', hold: 1.5, again: true, tool: 'shovel', run: g.shovel });
      if (atCamp && !carry && Math.abs(t.v) < 1) add(also, m + 0.25, { id: 'packing', pic: 'load', word: 'Pack the Jeep for a trip', run: g.packing });
      if (!atCamp && Math.hypot(t.x, t.z) > 90 && Y.pitch && Y.pitch.at === 'jeep') add(also, m + 0.15, { id: 'pitch', word: 'Pitch the travel tent', hold: 2, run: g.pitch });
      if (Y.can('fill')) add(also, m + (Y.jeep.fuel < 0.35 || pack.fuel ? 0.7 : 0.2), refuel()); else if (Y.jeep.fuel < 0.3) cannot(also, m + 1, 'No fuel can. ' + (Y.store.fuel >= 1 ? 'There’s one at camp' : 'Every lost truck has one')); if (atCamp && Y.can('unbed')) add(also, m + 0.3, { id: 'unbed', pic: 'unload', word: Y.jeep.riders.length ? 'Let everyone out and unload' : 'Unload the Jeep', hold: 0.7, run: function () { Y.act('unbed'); } });
    }
    // A truck that needs fixing
    Y.crew.forEach(function (c) { var tk = Y.trucks[c.id]; if (!tk || tk.runs || tk.st !== 'parked') return; var mt = match(tk.x, tk.z, 3.6); if (mt <= 0) return; if (tk.fix || Y.store.scrap >= 3) add(use, mt + 0.3, { id: 'mend:' + c.id, mend: c.id, work: true, share: tk.fix ? 1 - tk.fix.left / tk.fix.work : 0, tool: 'hammer', high: 1.0, word: 'Fix ' + c.name + '’s truck' + (tk.fix ? '' : ' with 3 scrap'), run: function () {} }); else cannot(use, mt + 1, 'It takes 3 scrap to fix ' + c.name + '’s truck'); });
    // Anyone at camp you walk up to and look at
    Y.crew.forEach(function (c) { var f = g.folk()[c.id]; if (!f || c.hide || off(f.x, f.z) > 0.42) return; add(use, match(f.x, f.z, 2.6) + 0.45, { id: 'talk', word: 'Give ' + c.name + ' a job', run: function () { g.talk(c.id); } }); });
    // Caches and old cabins
    P.finds.forEach(function (f) {
      var st = Y.finds[f.id], ruin = f.kind === 'ruin', mf = match(f.x, f.z, ruin ? 5.2 : 2.7), beside = sim.reach() < 14; if (mf <= 0) return; if (!st.open) return add(use, mf + 0.4, { id: 'search:' + f.id, word: ruin ? 'Search the old cabin' : 'Dig out the cache', hold: ruin ? 3 : 2.4, tool: ruin ? null : 'shovel', run: function () { g.search(f.id); } });
      if (Y.weight(st.goods) > 0) { var what = g.list(st.goods); if (beside && Y.space(Y.jeep.bed) >= 0.5) add(use, mf + 0.4, { id: 'haul:' + f.id, word: 'Load ' + what + ' in the Jeep', pic: 'load', hold: 1, run: function () { Y.takeFrom(f.id, true); } }); else if (Y.space(pack) >= 0.5) add(use, mf + 0.4, { id: 'take:' + f.id, word: 'Take ' + (Y.weight(st.goods) > Y.space(pack) ? 'what you can carry of ' : '') + what, pic: 'load', hold: 0.6, run: function () { Y.takeFrom(f.id); } }); else cannot(use, mf + 0.5, 'Your arms are full. ' + (ruin ? 'Bring the Jeep closer' : 'Come back for ' + what)); }
      if (ruin && !Y.built[f.id]) { var o2 = { id: 'roof:' + f.id, roof: f.id, work: true, share: st.roof ? 1 - st.roof.left / st.roof.work : 0, tool: 'hammer', high: 1.1, word: 'Put a roof on it' + (st.roof ? '' : ' with 10 logs and 2 scrap'), run: function () {} }; if (Y.roofable(f.id)) add(Y.weight(st.goods) > 0 ? also : use, mf + 0.3, o2); else cannot(also, mf, 'A new roof takes 10 logs and 2 scrap, from your pack or the Jeep'); }
    });
    // The travel tent
    var pt = Y.pitch; if (pt && pt.at === 'up') { var mp = match(pt.x, pt.z, 2.8); add(use, mp + 0.3, { id: 'pitched', word: 'Go into the tent', run: function () { g.enter('pitched'); } }); if (sim.reach() < 14) add(also, mp + 0.3, { id: 'strike', word: 'Pack up the tent', hold: 1.2, run: g.strike }); else cannot(also, mp, 'Bring the Jeep closer to pack up the tent'); }
    // Trees. You can start from where the branches end, and you step in to an axe's length by yourself
    if (Math.hypot(me.x, me.z) > 12) { var best = null, top = 0; sim.land.solid(me.x, me.z, function (x, z, w, rock, id) { if (rock || off(x, z) > 0.7) return; var s = match(x, z, 3.1 + w); if (s > top) { top = s; best = [id, x, z, w]; } }); if (best) { if (Y.can('tree')) add(use, top, { id: 'tree', word: 'Cut the tree down', hold: 6, tool: 'axe', at: best, run: function () { g.fell(best); } }); else cannot(use, top, 'Your arms are full'); } }
    // Fish and berries
    var p = P.pool; if (S.line) use.push(S.line.bite > 0 ? { id: 'pull', word: 'Pull it in', score: 9, run: g.pull } : { id: 'line', word: 'Waiting for a bite', score: 9, off: true, tool: 'rod', run: function () {} }); else if (far(p.x, p.z) < 4.6) { m = match(p.x, p.z, 4.6); if (Y.can('fish')) add(use, m + 0.3, { id: 'cast', word: 'Cast a line', hold: 0.8, tool: 'rod', run: g.cast }); else cannot(use, m, Y.biting() > 0 ? 'You can’t carry any more' : 'They’ve stopped biting for today'); }
    P.bushes.forEach(function (b, i) { m = match(b.x, b.z, 2.3); if (m <= 0) return; var ready = Y.month < 5 && !(S.picked[i] > Y.t - YEAR.DAY * 1.6); if (ready && Y.can('pick')) add(use, m, { id: 'pick', word: 'Pick berries', hold: 3, run: function () { g.pick(i); } }); else cannot(use, m, ready ? 'You can’t carry any more' : Y.month >= 5 && Y.month < 11 ? 'No berries at this time of year' : 'Picked clean. More in a day or two'); });
    // People
    Y.lost.forEach(function (l) {
      var tk = Y.trucks[l.id]; if (tk.stuck && !me.riding) { var st1 = match(tk.x, tk.z, 3.6); add(use, st1 + 0.9, { id: 'digout', word: 'Dig ' + l.name + '’s truck out', hold: 6, tool: 'shovel', run: function () { g.digOut(l.id); } }); } if (l.home || l.aboard) return;
      var w = P.lost[l.id], a = match(w.px, w.pz, 3.6); if (a <= 0) return; var deep = sim.depth(w.px, w.pz) > 0.35, rope = l.broken || l.noCan; if (Math.hypot(t.x - w.px, t.z - w.pz) > 28) { cannot(use, a + 2, 'Bring the Jeep closer, so ' + l.name + ' can follow it'); if (Y.jeep.fuel < 0.3 && !l.noCan && pack.fuel < 1) add(also, a, { id: 'takecan', word: 'Take their fuel can to the Jeep', pic: 'fuel', run: function () { g.say(Y.takeCan(l.id) ? 'You have a fuel can. Take it to the Jeep and refuel' : 'Your arms are full. Put something down first'); } }); }
      else if (rope && Y.team().towing()) cannot(use, a + 2, 'You’re already towing someone. Take them home first'); else add(use, a + 0.7, { id: 'board', word: deep ? 'Dig ' + l.name + '’s truck out' : rope ? 'Put ' + l.name + '’s truck on the rope' : 'Ask ' + l.name + ' to follow you', hold: deep ? 9 : rope ? 3.5 : 1.2, tool: deep ? 'shovel' : null, run: function () { g.join(l.id); } });
    });
    m = -1; [-3.6, 0, 3.6].forEach(function (k) { m = Math.max(m, match(P.slide.x + Math.cos(P.slide.turn) * k, P.slide.z + Math.sin(P.slide.turn) * k, 3.4)); }); if (Y.slide > 0) add(use, m, { id: 'dig', word: 'Clear the rocks', hold: 8, again: true, tool: 'shovel', dirt: true, back: { x: P.slide.x, z: P.slide.z, turn: P.slide.turn, room: 2.75 }, run: g.clearRocks });
    [-1.8, 0, 1.8].forEach(function (k) { cannot(use, match(P.bridge.x + Math.cos(P.bridge.turn) * k, P.bridge.z + Math.sin(P.bridge.turn) * k, 2.6), 'The bridge home is gone. Fixing it comes later'); });
    var sort = function (a, b) { return b.score - a.score; }; use.sort(sort); also.sort(sort); return { use: use[0] || null, also: also[0] || null };
  }
  // Who else is on it
  function helpers(Y, id) { var n = Y.crew.filter(function (c) { return c.act && c.act.do === 'build' && c.act.id === id; }).map(function (c) { return c.name; }); return !n.length ? '' : ' with ' + (n.length > 2 ? n.length + ' others' : n.join(' and ')); }
  // The one line that says what to do next
  function goal(g) {
    var Y = g.Y, c = Y.count, day = Y.t / YEAR.DAY, E = g.touch ? 'the button' : 'E'; function road(p) { return g.P.roads[p.on]; } var next = g.next(), wood = Y.store.logs + Y.me.pack.logs;
    if (Y.line.length) { var L = Y.line.map(function (id) { return Y.lost.filter(function (p) { return p.id === id; })[0]; }), T = L.map(function (p) { return Y.trucks[p.id]; }), who = L.map(function (p) { return p.name; }), names = who.length > 1 ? who.slice(0, -1).join(', ') + ' and ' + who[who.length - 1] : who[0], st = T.findIndex(function (q) { return q.stuck; }), far = Math.max.apply(null, T.map(function (q) { return Math.hypot(q.x - g.sim.truck.x, q.z - g.sim.truck.z); })); if (st >= 0) return who[st] + '’s truck is stuck in the snow. Go back and dig it out'; if (T.every(function (q) { return q.st === 'home'; })) return names + (who.length > 1 ? ' are' : ' is') + ' parking'; return 'Lead ' + names + ' home' + (far > 60 ? '. The last is ' + Math.round(far * 3.281 / 50) * 50 + ' ft behind' : T[0].st === 'tow' ? '. Go gently with the rope' : ''); }
    if (Y.jeep.riders.length) return 'Bring ' + Y.lost.filter(function (p) { return p.aboard; }).map(function (p) { return p.name; }).join(' and ') + ' home to the fire';
    // The stove is what counts once there's a cabin and it's cold. The campfire until then
    var stove = Y.built.cabin && Y.temp < 8, H = stove ? Y.rooms.cabin : Y.fire, it = stove ? 'The stove' : 'The fire', minded = Y.crew.some(function (c) { return c.job === 'fire' && !c.poorly; }) && Y.store.logs >= 2;
    if (H.left <= 0 && (stove || !Y.resting() || !c.meals) && !(stove && minded)) return wood >= 1 ? it + ' is out. ' + (stove ? 'Go into the cabin' : 'Stand by it') + ' and hold ' + E + ' to light it' : it + ' is out and you have no logs. Cut down a tree and bring them back'; if (H.left < YEAR.LOG * (stove ? 1.2 : 2) && !Y.resting() && !minded) return wood >= 1 ? it + ' is low. Put a log ' + (stove ? 'in' : 'on') + ' it' : it + ' is low and you have no logs. Cut down a tree';
    if (Y.jeep.fuel < 0.25) return 'The Jeep is low on fuel. ' + (Y.me.pack.fuel >= 1 ? 'Carry your can to it and refuel' : Y.jeep.bed.fuel >= 1 ? 'Refuel from the red can on its back' : Y.store.fuel >= 1 ? 'There’s a red can at camp' : 'Every lost truck has a red can');
    // If somebody has the building in hand, there's no need to say so
    var alone = Y.sites.filter(function (m) { return !Y.crew.some(function (c) { var a = c.act || c.then; return a && a.do === 'build' && a.id === m.id; }); })[0]; if (alone) return (YEAR.MAKE[alone.id].gear ? 'Make the ' : 'Build the ') + YEAR.MAKE[alone.id].name.toLowerCase() + ': go to ' + (YEAR.MAKE[alone.id].gear ? 'the workbench' : 'where the logs are laid out') + ' and hold ' + E;
    if (!c.meals) return 'Cook something: stand by the fire and hold ' + (g.touch ? 'the button' : 'F'); if (Y.store.logs < 8 && !Y.built.windbreak) return 'Cut down some trees outside camp. Each one is three logs'; if (!Object.keys(Y.built).length && Y.store.logs >= 6) return 'Pick something to build in Camp' + (g.touch ? '' : ' (press B)');
    if (Y.coming) return 'A storm is coming. Get wood in, and be home'; if (Y.store.fresh + Y.store.kept < (Y.crew.length + 1) * 2) return 'Food is nearly gone. Fish at F on the map, pick berries, or find a truck';
    var beds = Y.has('cabin') * 4, folk = Y.crew.length + 1; if (beds && beds < folk && Y.season < 3 && Y.season > 0 && !['cabin2', 'cabin3'].some(Y.site) && Object.keys(YEAR.MAKE).some(function (k) { return YEAR.MAKE[k].like === 'cabin' && Y.open(k); })) return 'Build another cabin: ' + (folk - beds) + ' of you ' + (folk - beds > 1 ? 'have' : 'has') + ' no bed for the winter';
    if (Y.season === 1 && !Y.built.cabin && (Y.crew.length || day > 8)) return 'Build a cabin before the snow. It takes 42 logs and 4 scrap'; if (next && (Y.season < 2 || Y.store.logs > 25)) return 'Look for ' + next.name + ' on ' + road(next) + (Y.season === 2 ? '' : ': follow the smoke');
    var look = g.P.finds.filter(function (f) { return Y.finds[f.id].known && !Y.finds[f.id].open; }).sort(function (p, q) { return Math.hypot(p.x, p.z) - Math.hypot(q.x, q.z); })[0]; if (look && Y.season !== 2) return 'Look for the old ' + (look.kind === 'ruin' ? 'cabin' : 'supply cache') + ' on ' + g.P.roads[look.on] + '. It’s on your map';
    return Y.season === 2 ? 'Stay warm, and keep wood by the fire. Spring is on day 18' : 'Get wood and food in for winter';
  }
  return { options: options, goal: goal };
})();
