// A driver for tests. It has only what a player has: gas, reel, hook, unhook and switching trucks.
// It brings the whole convoy to one gathering place, then sets off for the next.
(function () {
  function Bot(s) {
    this.s = s; this.stage = 0; this.mode = 'go'; this.mark = [0, 0]; this.wait = 0; this.tries = 0; this.log = []; this.rewinds = 0; this.runup = 0; this.tie = -1; this.called = -1; this.leap = -1;
    this.stops = s.trail.rests.filter(function (x) { return x < s.trail.finish; }).concat([s.trail.end - 4]);
  }
  Bot.prototype.say = function (w) { this.log.push(this.s.time.toFixed(1) + ' truck ' + this.s.active + ' at ' + this.s.trucks[this.s.active].body.x.toFixed(1) + ': ' + w); };
  Bot.prototype.think = function () {
    var s = this.s, me = this, H = window.WINCH_SIM.TRUCKS;
    if (s.over === 'rolled') { this.say('rolled ' + s.rolled + ', rewinding'); s.rewind(6 + this.rewinds % 3 * 5); this.rewinds++; this.fresh(); return; }
    if (s.over) return;
    if (this.leap >= 0) {
      var L = s.trucks[this.leap], tail = Math.max.apply(null, s.trucks.map(function (o) { return o.body.x < L.body.x - 1 ? o.body.x : -99; }));
      if (s.active !== this.leap) s.pick(this.leap);
      s.input.reel = 0; s.input.gas = 1;
      if (L.body.x - tail > 9.5 || s.time > this.until) { this.leap = -1; s.input.gas = 0; this.pause = 0.8; }
      return;
    }
    if (this.fetch >= 0) {
      var f = s.trucks[this.fetch], lag = s.trucks.filter(function (o) { return o.body.x < f.body.x - 1; }).map(function (o) { return o.body.x; }).sort(function (a, b) { return b - a; })[0], fx = f.body.x;
      if (s.active !== this.fetch) { if (s.cable()) s.detach(); s.pick(this.fetch); }
      s.input.reel = 0; s.input.gas = -1;
      if (fx - lag < 9 || fx - lag < 14 && s.ground.height(fx - H[this.fetch].half - 0.9) < s.ground.height(fx) - 0.5 || s.time > this.until) { this.fetch = -1; s.input.gas = 0; this.pause = 0.8; }
      return;
    }
    if (this.pause > 0) { this.pause -= 1 / 60; return; }
    var order = [0, 1, 2].sort(function (a, b) { return s.trucks[b].body.x - s.trucks[a].body.x; });
    var goal = function (n) { return me.stops[me.stage] - n * 5.6; }, who = -1;
    if (this.called >= 0) {
      // It has done its job once the next truck is up beside it.
      var up = order[order.indexOf(this.called) + 1];
      if (up === undefined || s.trucks[this.called].body.x - s.trucks[up].body.x < 5.6 && Math.abs(s.trucks[this.called].body.y - s.trucks[up].body.y) < 0.9 && Math.abs(s.trucks[up].body.a) < 0.5) this.called = -1;
    }
    for (var n = 0; n < 3; n++) if (order[n] !== this.called && s.trucks[order[n]].body.x < goal(n) - (s.cables[order[n]] && s.active !== order[n] ? 3 : 0.6)) { who = n; break; }
    if (who < 0) { if (this.stage < this.stops.length - 1) this.stage++; if (s.cable()) s.detach(); s.input.gas = s.input.reel = 0; return; }
    var i = order[who], t = s.trucks[i], x = t.body.x, a = Math.atan2(Math.sin(t.body.a), Math.cos(t.body.a)), g = s.ground;
    if (s.active !== i) {
      var had = s.cable(), was = s.active;
      s.input.gas = s.input.reel = 0;
      if (this.tie === was && !had) {
        // It got dragged down as an anchor before, so tie it to a tree this time.
        var tree = s.targets().filter(function (o) { return o.tree >= 0; }).sort(function (a, b) { return a.len - b.len; })[0];
        this.tie = -1;
        if (tree) { s.attach(tree); this.say('tied to a tree as an anchor'); had = null; }
      }
      if (had && had.truck === i && this.mode !== 'lower') this.tie = i;
      if (had && had.from === was) s.detach();
      s.pick(i);
      if (s.cables[i]) s.detach();
      this.fresh();
    }
    var c = s.cable(), nose = x + H[i].half, fall = (g.height(nose + 0.4) - g.height(nose + 2.2)) / 1.8;
    if (this.mode === 'lower') {
      if (!c) { this.fresh(); return; }
      var steep = a < -0.3 || fall > 0.8;
      s.input.gas = c.length > 16.5 || !steep && x > this.from + 3 ? 0 : a > -0.35 && c.length > c.len + 0.3 ? 1 : 0; s.input.reel = -1;
      if (x > this.from + 3 && a > -0.3 && fall < 0.6 || c.length > 16.8) { this.say('let go'); s.detach(); this.fresh(); }
      return;
    }
    if (fall > 0.95 && !this.bold && !c && this.mode !== 'free' && t.wheels[1].x < nose + 0.5) {
      var back = s.targets().filter(function (o) { return !o.ahead; })[0];
      if (back) { s.attach(back); this.mode = 'lower'; this.from = x; this.say('lowering from ' + (back.tree >= 0 ? 'tree' : 'truck ' + back.truck)); return; }
    }
    if (this.runup > 0) { this.runup -= 1 / 60; s.input.gas = -1; s.input.reel = 0; if (this.runup <= 0) this.mark = [s.time, x]; return; }
    s.input.gas = 1; s.input.reel = c ? 1 : 0;
    if (a > 0.95 && t.body.w > 0.05) s.input.gas = 0;
    if (a < -0.55) s.input.gas = Math.abs(t.body.vx) > 1.2 ? 0 : 1;
    if (c && c.len < 2.6 || c && c.tree >= 0 && s.trees[c.tree].x - x < 3.5) {
      // Pulled right up behind the truck on top: that one moves on a little, then pulls again.
      if (c.truck >= 0 && c.truck === this.called) { this.leap = c.truck; this.until = s.time + 8; }
      s.detach(); this.say('unhook'); this.mark = [s.time, x]; return;
    }
    if (x > this.mark[1] + 0.35) { this.mark = [s.time, x]; return; }
    if (s.time - this.mark[0] > (c ? 6 : 1.6)) {
      this.tries++;
      if (this.called >= 0 && !c) { var near2 = s.targets().filter(function (o) { return o.ahead && o.truck === me.called; })[0]; if (near2) { s.attach(near2); this.say('hooked the truck on top again'); this.mark = [s.time, x]; return; } }
      if (!c) {
        var ahead = s.targets().filter(function (o) { return o.ahead && o.len > 3; })[0];
        if (ahead) { s.attach(ahead); this.say('hooked ' + (ahead.tree >= 0 ? 'tree' : 'truck ' + ahead.truck) + ' ' + ahead.len.toFixed(1) + ' m'); this.mark = [s.time, x]; return; }
      } else { this.say('cable not enough, pull ' + Math.round(c.pull)); s.detach(); 
        // Perhaps the truck on top is in the way.
        var top = who > 0 ? order[who - 1] : -1;
        if (top >= 0 && s.trucks[top].body.x - x < 7) { this.called = -1; this.leap = top; this.until = s.time + 8; this.say('moving truck ' + top + ' out of the way'); return; }
      }
      // Bring the truck ahead back within reach, if there is one.
      var near = order[who - 1];
      if (!c && who > 0 && this.tries % 3 === 1 && s.trucks[near].body.x - x > 6) { this.say('calling back truck ' + near); this.fetch = this.called = near; this.until = s.time + 12; return; }
      this.runup = 0.9 + this.tries % 4 * 0.4; this.say('run-up');
    }
  };
  Bot.prototype.fresh = function () { this.mode = 'go'; this.mark = [this.s.time, this.s.trucks[this.s.active].body.x]; this.runup = 0; };
  window.WINCH_BOT = Bot;
})();
