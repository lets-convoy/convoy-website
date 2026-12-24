// Computer skiers and course builders. They only use what a person could: the rules in sim.js.
(function (root) {
  'use strict';
  var SIM = root.POWDER_SIM || require('./sim.js');

  function seeded(seed) {
    var a = seed >>> 0;
    return function () { a = a + 0x6D2B79F5 >>> 0; var t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }

  // How good each level is: how far ahead it looks, how often it thinks, how often it fluffs.
  var LEVELS = { easy: { see: 14, think: 0.28, fluff: 0.3, tuck: 0.35 }, normal: { see: 24, think: 0.16, fluff: 0.12, tuck: 0.75 }, expert: { see: 34, think: 0.05, fluff: 0, tuck: 1 } };

  // style is 'race' (avoid everything and tuck), 'trick' (chase jumps, rails and gates) or 'mix'.
  function Skier(style, level, seed) {
    this.style = style || 'mix'; this.level = LEVELS[level || 'normal']; this.random = seeded(seed || 1);
    this.wait = 0; this.aim = 0; this.input = { x: 0, y: 0, jump: false, grab: false }; this.plan = null; this.wasAir = false;
    // Everyone has their own idea of the way down: a side they lean to, which changes as they go, and pieces they fancy.
    // The expert, who sets par, just takes the quickest line.
    this.roams = level !== 'expert'; this.lanes = []; this.likes = [];
    var own = seeded((seed || 1) * 7919 + 13), i;
    for (i = 0; i < 12; i++) this.lanes.push((own() * 2 - 1) * 11);
    for (i = 0; i < 60; i++) this.likes.push(own() < 0.6);
  }
  Skier.prototype.think = function (run, s) {
    var L = this.level, pieces = run.course.pieces, things = run.things, best = -1e9, aim = s.x, style = this.style, roams = this.roams;
    var lane = this.lanes[Math.max(0, Math.floor((s.y + 10) / 55)) % 12];
    for (var x = -SIM.HALF + 1; x <= SIM.HALF - 1; x += 1) {
      var cost = -Math.abs(x - s.x) * 0.35 - Math.abs(x) * 0.03, i;
      if (roams) {
        cost -= Math.abs(x - lane) * 0.45;
        // Gives the others some room.
        for (i = 0; i < run.skiers.length; i++) {
          var o = run.skiers[i];
          if (o !== s && !o.done && Math.abs(o.y - s.y) < 14) cost -= 4 * Math.max(0, 1 - Math.abs(o.x - x) / 4);
        }
      }
      for (i = 0; i < things.length; i++) {
        var t = things[i], d = t.y - s.y;
        if (d < 0 || d > L.see) continue;
        // Where the path to x will be when it draws level with this.
        var at = s.x + (x - s.x) * Math.min(1, d / Math.max(6, Math.abs(x - s.x) * 1.4));
        if (Math.abs(t.x - at) < t.r + 1) cost -= 60 * (1 - d / (L.see * 1.5));
      }
      for (i = 0; i < pieces.length; i++) {
        var p = pieces[i], likes = !roams || this.likes[i % 60]; d = p.y - s.y;
        // Never cut across a rail that's alongside, or about to be.
        if (roams && p.kind === 'rail' && d > -7.5 && d < 13 && (p.x - s.x) * (p.x - x) < 0) cost -= 40;
        if (p.kind === 'rail') { if (d > -7 && d < L.see + 7 && Math.abs(p.x - x) < 1.2) cost += likes && style !== 'race' && d > 7 && Math.abs(p.x - s.x) < (d - 7) * 0.8 ? 12 : -30; continue; }
        if (d < 0 || d > L.see) continue;
        var on = Math.abs(p.x - x) < 1.3 && Math.abs(p.x - s.x) < d * 0.9;
        if (p.kind === 'kicker' && on && likes) cost += style === 'race' ? -2 : 14;
        else if (p.kind === 'gate' && on && likes) cost += style === 'trick' ? 8 : style === 'mix' ? 4 : 0;
        else if (p.kind === 'moguls' && Math.abs(p.x - x) < 4) cost -= style === 'race' ? 6 : 1;
        else if (p.kind === 'ice' && Math.abs(p.x - x) < 4) cost -= 2;
      }
      if (cost > best) { best = cost; aim = x; }
    }
    this.aim = aim + (this.random() - 0.5) * L.fluff * 3;
  };
  // What to try with this much time in the air.
  Skier.prototype.choose = function (air) {
    if (this.style === 'race') return null;
    var list = [];
    if (air > 1.15) list.push({ flip: -1 }, { spin: 2, grab: 0.3 });
    if (air > 0.95) list.push({ flip: -1 }, { spin: 2 });
    if (air > 0.65) list.push({ spin: 1, grab: 0.25 });
    if (air > 0.45) list.push({ grab: air - 0.3 });
    if (!list.length) return null;
    var pick = list[Math.floor(this.random() * (this.style === 'trick' ? Math.min(2, list.length) : list.length))];
    return { spin: (pick.spin || 0), flip: pick.flip || 0, grab: pick.grab || 0, dir: this.random() < 0.5 ? -1 : 1, t: 0, botch: this.random() < this.level.fluff };
  };
  Skier.prototype.step = function (run, s, dt) {
    var inp = this.input;
    this.wait -= dt;
    if (this.wait <= 0) { this.wait = this.level.think; this.think(run, s); }
    inp.jump = false; inp.grab = false;
    if (s.air) {
      if (!this.wasAir) this.plan = this.choose((s.vz + Math.sqrt(Math.max(0, s.vz * s.vz + 2 * SIM.SKI.gravity * s.z))) / SIM.SKI.gravity - 0.08);
      // Coming off a rail, keep turning the way they already face.
      if (!this.wasAir && this.plan && s.spin) this.plan.dir = s.spin < 0 ? -1 : 1;
      // Coming down on a rail, a quarter turn is the whole plan.
      if (!this.wasAir && run.railBelow(s)) this.plan = { spin: 0.5, flip: 0, grab: 0, dir: this.random() < 0.5 ? -1 : 1, t: 0, botch: this.random() < this.level.fluff };
      var p = this.plan; inp.x = 0; inp.y = 0;
      if (p) {
        p.t += dt;
        // Waits a moment so held keys are let go, then turns just far enough.
        if (p.t > 0.04) {
          if (p.spin && Math.abs(s.spin) < p.spin * Math.PI - (p.botch ? 1.4 : 0.3)) inp.x = p.dir;
          if (p.flip && Math.abs(s.flip) < 2 * Math.PI - (p.botch ? 1.8 : 0.4)) inp.y = p.flip;
          inp.grab = p.t < p.grab;
        }
      }
    } else {
      var diff = this.aim - s.x, want = Math.max(-1.1, Math.min(1.1, Math.atan2(diff, 7)));
      inp.x = Math.abs(want - s.a) < 0.04 ? 0 : Math.max(-1, Math.min(1, (want - s.a) * 6));
      inp.y = Math.abs(diff) < 2.5 && this.level.tuck > (Math.sin(run.time * 1.7 + this.aim) + 1) / 2 ? 1 : 0;
      // Hop over a rock that can't be steered round.
      for (var i = 0; i < run.things.length; i++) {
        var t = run.things[i], d = t.y - s.y;
        if (t.kind === 'rock' && d > 1.5 && d < s.v * 0.28 && Math.abs(t.x - s.x) < t.r + 0.4) { inp.jump = !s.jumpWas; break; }
      }
      // Rails are left by jumping, for show.
      if (s.rail && this.style !== 'race' && s.y > s.rail.y + 4) inp.jump = !s.jumpWas;
    }
    this.wasAir = s.air;
    return inp;
  };

  // A clean, quick line with nobody else on the mountain. Its time is par for the course.
  function par(course) {
    var run = new SIM.Run(course, [0]), bot = new Skier('race', 'expert', 7), inputs = {}, still = { x: 0, y: 0 };
    while (!run.over) { inputs[0] = bot.step(run, run.skiers[0], SIM.STEP) || still; run.step(inputs); run.events.length = 0; }
    return run.skiers[0].time;
  }

  // Everything a designer has to place, in the order a computer places it.
  function hand() {
    var list = [];
    ['ice', 'moguls', 'kicker', 'rail', 'gate', 'grove', 'rocks'].forEach(function (k) { for (var i = 0; i < SIM.PIECES[k].hand; i++) list.push(k); });
    return list;
  }
  // Finds a spot for one piece, spread down the slope, or gives up.
  function spot(pieces, kind, random, index, count) {
    var P = SIM.PIECES[kind], top = SIM.CLEAR_TOP + P.h / 2, bottom = SIM.LENGTH - SIM.CLEAR_END - P.h / 2;
    for (var tries = 0; tries < 200; tries++) {
      var y = tries < 20 && count > 1 ? top + (bottom - top) * (index + random()) / count : top + (bottom - top) * random();
      var p = { kind: kind, x: Math.round((random() * 2 - 1) * (SIM.HALF - P.w / 2)), y: Math.round(y) };
      if (!SIM.refuse(pieces, p)) return p;
    }
    return null;
  }
  // Places whatever is left of a hand.
  function fill(pieces, kinds, random) {
    var out = pieces.slice(), seen = {};
    kinds.forEach(function (k) {
      var p = spot(out, k, random, seen[k] || 0, SIM.PIECES[k].hand);
      seen[k] = (seen[k] || 0) + 1;
      if (p) out.push(p);
    });
    return out;
  }

  var api = { seeded: seeded, Skier: Skier, par: par, hand: hand, fill: fill, LEVELS: LEVELS };
  root.POWDER_BOTS = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : global);
