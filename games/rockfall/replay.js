// A tape of the last few seconds, so a crash you weren't there for can be shown again. It only keeps what gets drawn,
// one frame a step, and plays it onto a copy, so the rules never know.
//   var tape = ROCKFALL_REPLAY.create(s)
//   tape.record(s)          after each step
//   tape.n                  how many steps have been recorded
//   tape.stage()            a copy of the mountain to draw
//   tape.show(copy, i)      as it was at step i, which can be between two
//   tape.events(i)          what happened at step i
window.ROCKFALL_REPLAY = (function () {
  'use strict';
  var KEEP = 900; // steps: 15 seconds
  var STATES = ['drive', 'fly', 'rest', 'gone', 'wait', 'sit', 'roll'];
  // What can change about each thing on the mountain. The first three are smoothed between steps
  var MOVES = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'head', 'pitch', 'roll'];

  function things(s) { return [s.ball].concat(s.props, s.cars, s.crew); }

  function create() {
    var frames = [], tape = { n: 0 };
    tape.record = function (s) {
      var all = things(s), W = MOVES.length + 2, v = new Float32Array(all.length * W), down = new Uint8Array(s.trees.length);
      all.forEach(function (o, i) {
        MOVES.forEach(function (k, j) { v[i * W + j] = o[k] || 0; });
        v[i * W + MOVES.length] = STATES.indexOf(o.state); v[i * W + MOVES.length + 1] = o.air ? 1 : 0;
      });
      s.trees.forEach(function (t, i) { down[i] = t.down ? 1 : 0; });
      frames[tape.n % KEEP] = { v: v, down: down, rt: s.rt, events: s.events.slice() };
      tape.n++;
    };
    function frame(i) { return frames[Math.max(tape.n - KEEP, 0, Math.min(tape.n - 1, i)) % KEEP]; }
    tape.stage = function (s) {
      var copy = function (o) { return Object.assign({}, o); };
      return { map: s.map, phase: 'roll', over: false, aim: s.aim, rt: s.rt, crossings: s.crossings, ball: copy(s.ball), props: s.props.map(copy), cars: s.cars.map(copy), crew: s.crew.map(copy), trees: s.trees.map(copy), groups: s.groups };
    };
    tape.show = function (copy, at) {
      var i = Math.floor(at), k = at - i, a = frame(i), b = frame(i + 1), W = MOVES.length + 2;
      things(copy).forEach(function (o, n) {
        MOVES.forEach(function (key, j) { var p = a.v[n * W + j]; o[key] = j < 3 ? p + (b.v[n * W + j] - p) * k : p; });
        o.state = STATES[a.v[n * W + MOVES.length]]; o.air = !!a.v[n * W + MOVES.length + 1];
      });
      copy.trees.forEach(function (t, n) { t.down = !!a.down[n]; });
      copy.rt = a.rt;
    };
    tape.events = function (i) { return i >= tape.n - KEEP && i >= 0 && i < tape.n ? frame(i).events : []; };
    return tape;
  }
  return { create: create };
})();
