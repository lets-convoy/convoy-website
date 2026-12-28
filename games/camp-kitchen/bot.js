// A computer cook. It helps on the page, and it plays whole evenings in tests/bots.js.
//   next(sim, n, skill): the best target for cook n right now, or null to wait
window.KITCHEN_BOT = (function () {
  'use strict';
  var SIM = window.KITCHEN_SIM, FOODS = SIM.FOODS;
  function next(s, n, skill) {
    skill = skill || {};
    var c = s.cooks[n], h = c.hand, others = s.cooks.filter(function (o, i) { return i !== n; });
    function taken(type, i) { return others.some(function (o) { return o.plan.some(function (t) { return t.type === type && (i == null || t.i === i || t.id === i); }); }); }
    function near(t) { return s.route(c, s.stand(t, c)).far; }
    // The trucks that are waiting, most urgent first
    var trucks = s.slots.map(function (_, i) { return i; }).filter(function (i) { return s.waiting(i); }).sort(function (a, b) { return s.slots[a].truck.patience - s.slots[b].truck.patience; });
    if (skill.order === false) trucks.sort(function (a, b) { return a - b; });
    function spot() { var best = null; s.grill.forEach(function (g, i) { if (!g && !taken('grill', i) && (!best || s.heat(i) > s.heat(best.i))) best = { type: 'grill', i: i }; }); return best; }
    function carried(food) { return others.filter(function (o) { return o.hand && o.hand.food === food; }).length; }

    // A steak that wants turning can't wait
    var flip = s.grill.findIndex(function (g, i) { return s.unflipped(i) && !taken('grill', i); });
    if (flip >= 0 && skill.flip !== false) return { type: 'grill', i: flip };

    if (h) {
      if (h.kind === 'log') return { type: 'fire' };
      if (h.kind === 'dirty') return { type: 'wash' };
      if (h.plated) {
        var to = trucks.find(function (i) { return s.wants(i, h.food) && !others.some(function (o) { return o.hand && o.hand.plated && o.hand.food === h.food && o.plan.some(function (t) { return t.type === 'truck' && t.i === i; }); }); });
        return to != null ? { type: 'truck', i: to } : spot() || { type: 'trash' };
      }
      if (skill.raw && !h.plated && h.done) { var r = trucks.find(function (i) { return s.wants(i, h.food); }); if (r != null) return { type: 'truck', i: r }; }
      if (!h.prepped) return { type: 'board' };
      return spot();
    }
    // Don't let the trash bring a bear, and if it has, get there first
    if (skill.haul !== false && (s.trash >= SIM.TRASH - 1 || s.bear && s.trash) && !taken('trash')) return { type: 'trash' };
    var coon = s.raccoons.find(function (r) { return r.state === 'creeping' && !taken('raccoon', r.id); });
    if (coon && skill.shoo !== false && s.grill.some(Boolean)) return { type: 'raccoon', id: coon.id };
    if (skill.raw) { var any = s.grill.findIndex(function (g) { return g && trucks.some(function (i) { return s.wants(i, g.food); }); }); if (any >= 0) return { type: 'grill', i: any }; }
    if (s.plates) for (var k = 0; k < trucks.length; k++) {
      var found = -1; s.grill.forEach(function (g, i) { if (g && !taken('grill', i) && s.stage(g) !== 'raw' && s.stage(g) !== 'burnt' && s.wants(trucks[k], g.food) && (found < 0 || g.done > s.grill[found].done)) found = i; });
      if (found >= 0) return { type: 'grill', i: found };
    }
    if (skill.wood !== false && s.fire + s.burning < 45 && !taken('wood') && !others.some(function (o) { return o.hand && o.hand.kind === 'log'; })) return { type: 'wood' };
    if (s.plates < 2 && skill.wash !== false) { var d = s.slots.findIndex(function (x, i) { return x.dirty && !taken('truck', i); }); if (d >= 0) return { type: 'truck', i: d }; }
    var burnt = s.grill.findIndex(function (g, i) { return g && s.stage(g) === 'burnt' && !taken('grill', i); }); if (burnt >= 0) return { type: 'grill', i: burnt };
    if (s.sparks.length && skill.stamp !== false) { var fire = s.sparks.find(function (x) { return !taken(x.at); }); if (fire) return { type: fire.at }; }
    // What's still needed, after what's cooking and being carried
    if (s.grill.some(function (g) { return !g; })) {
      var need = []; trucks.forEach(function (i) { s.slots[i].truck.orders.forEach(function (o) { if (!o.done) need.push(o.food); }); });
      s.slots.forEach(function (x) { if (x.truck && x.truck.state === 'arriving') x.truck.orders.forEach(function (o) { need.push(o.food); }); });
      if (skill.ahead !== false) s.queue.slice(0, 2).filter(function (t) { return t.convoy <= s.convoy; }).forEach(function (t) { t.orders.forEach(function (o) { if (s.menu().indexOf(o.food) >= 0) need.push(o.food); }); });
      function covered(f, n) { for (var i = 0; i < n; i++) { var at = need.indexOf(f); if (at >= 0) need.splice(at, 1); } }
      s.grill.forEach(function (g) { if (g && s.stage(g) !== 'burnt') covered(g.food, g.n || 1); });
      others.forEach(function (o) { o.plan.forEach(function (t) { var f = t.type === 'creek' ? 'trout' : t.type; if (FOODS[f]) covered(f, FOODS[f].bowls || 1); }); });
      need = need.filter(function (f, i) { return i >= carried(f) || need.indexOf(f) !== i; });
      if (need.length) return { type: FOODS[need[0]].from };
    }
    if (skill.wash !== false) { var e = s.slots.findIndex(function (x, i) { return x.dirty && !taken('truck', i); }); if (e >= 0) return { type: 'truck', i: e }; }
    return null;
  }
  return { next: next };
})();
