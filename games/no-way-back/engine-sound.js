// Engine sound for one truck. Make one per truck: they can share the same decoded buffers. No libraries, no page access.
//   var engine = createEngineSound(audioContext, outputNode, { idle, mid, pull, coast }, { engine: 'v8' or 'four', pitch: 1, gain: 1, cab: true, offset: 0.37, cheap: false });
//   engine.frame(gas, brake, speed, dt, air, push);   // every frame. speed = truck speed / 25, dt in seconds
//   engine.setGain(0.8);                              // match it to the tires and wind
//   engine.setCheap(true);                           // two loops instead of four, for distant trucks. Can switch while playing
//   engine.stop();                                    // fades out in about 0.1 s. The next frame() starts it again
// cab: false leaves out the cab filter, for trucks heard from outside.
// offset: 0..1, a different one for each truck, so two of the same engine don't sound like one. Random if left out.
// With cab on, the filter is inside, so connect outputNode after the game's own cab filter.
//
// EngineDrive turns what the driver does into sound settings.
// in:  { speed: 0..1.7 (truck speed / 25), gas, brake, push, air }   out: { rpm, load, cut, loops: { name: { gain, rate } } }
(function (root) {
  'use strict';
  var TOP = 3300, GEARS = [9000, 5200, 3400, 2500];      // rpm per unit of speed in each gear, for the V8
  // loops: rpm each loop was made at. high: how much higher this engine revs than the V8. quick: how much faster its revs move. open: how much more of its top reaches the cab.
  var ENGINES = {
    v8: { idle: 720, high: 1, quick: 1, open: 1, loops: { idle: 720, mid: 1500, pull: 2400, coast: 2010 } },
    four: { idle: 840, high: 1.25, quick: 1.3, open: 1.15, loops: { idle: 840, mid: 1800, pull: 3000, coast: 2400 } }
  };
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function toward(x, goal, tau, dt) { return goal + (x - goal) * Math.exp(-dt / tau); }
  function fade(x, a, b) { return clamp((x - a) / (b - a), 0, 1); }
  function EngineDrive(name) { this.kind = ENGINES.hasOwnProperty(name) ? ENGINES[name] : ENGINES.v8; this.rpm = this.kind.idle; this.load = 0; this.pedal = 0; this.gear = 0; this.shift = 0; this.rest = 0; this.speed = 0; this.pull = 0; this.t = 0; }
  EngineDrive.ENGINES = ENGINES;
  EngineDrive.prototype.step = function (o, dt) {
    if (!(dt > 0)) return this.out();
    var IDLE = this.kind.idle, k = this.kind.high, quick = this.kind.quick;
    dt = Math.min(dt, 0.1); this.t += dt;
    var speed = clamp(+o.speed || 0, 0, 1.7), push = !!o.push && !o.brake, gas = o.brake ? 0 : push ? 1 : clamp(+o.gas || 0, 0, 1);
    this.pull = toward(this.pull, (speed - this.speed) / dt, 0.25, dt); this.speed = speed;
    this.boost = push; this.pedal = toward(this.pedal, gas, gas > this.pedal ? 0.07 : 0.05, dt);
    // Gears: shift later with more gas, and never twice in quick succession.
    this.shift = Math.max(0, this.shift - dt); this.rest = Math.max(0, this.rest - dt);
    var road = speed * GEARS[this.gear] * k;
    if (!this.rest && !o.air) {
      if (road > (1900 + 1100 * this.pedal) * k && this.gear < 3) { this.gear++; this.shift = 0.28; this.rest = 0.9; }
      else if (this.gear > 0 && speed * GEARS[this.gear - 1] < 1500 + 900 * this.pedal && road < (1250 + 450 * this.pedal) * k) { this.gear--; this.shift = this.pedal > 0.3 ? 0.15 : 0; this.rest = 0.6; }
      road = speed * GEARS[this.gear] * k;
    }
    // The converter slips, so gas lifts the revs before the truck has moved. In the air nothing holds them back.
    var goal = Math.max(IDLE, road, IDLE + this.pedal * 1000 * k) + (road > IDLE ? this.pedal * 130 * k : 0) + (push ? 200 * k : 0);
    // Past 3000 the revs climb more and more slowly, so a long boost keeps rising instead of hitting a ceiling.
    if (goal > 3000 * k) goal = (3000 + 1000 * (1 - Math.exp(-(goal / k - 3000) / 1000))) * k;
    if (o.air) goal = this.pedal > 0.3 ? TOP * k : Math.max(IDLE, this.rpm - 900 * k);
    this.rpm = toward(this.rpm, goal, (this.shift ? 0.09 : goal > this.rpm ? 0.13 : 0.2) / quick, dt);
    // Load is how hard the engine is working, not just where the pedal is: cruising takes less than pulling away.
    var work = this.pedal * (push ? 1 : o.air ? 0.35 : 0.68 + 0.32 * clamp(this.pull / 0.12, 0, 1));
    if (this.shift && !push) work *= 0.25;
    this.load = toward(this.load, work, work > this.load ? 0.08 : 0.06, dt);
    return this.out();
  };
  EngineDrive.prototype.out = function () {
    var LOOPS = this.kind.loops, k = this.kind.high, idle = this.kind.idle, t = this.t, drift = Math.sin(t * 1.9) * 0.4 + Math.sin(t * 3.1 + 1) * 0.35 + Math.sin(t * 5.3 + 2) * 0.25;   // a real engine never sits still
    var rpm = this.rpm * (1 + 0.009 * drift), load = clamp(this.load * (1 + 0.1 * Math.sin(t * 2.3 + 0.5) * Math.sin(t * 0.7)), 0, 1);
    var a = Math.PI / 2, low = fade(rpm, idle + 100, 1250 * k), high = fade(rpm, 1650 * k, 2250 * k), on = fade(load, 0.05, 0.6), loud = 0.42 + 0.58 * load, r = this.result, g, n;
    if (!r) { r = this.result = { loops: {} }; for (n in LOOPS) r.loops[n] = { gain: 0, rate: 1 }; }      // made once per truck, then reused every frame
    g = r.loops;
    g.idle.gain = Math.cos(low * a) * 0.42 * (1 + 0.5 * load);
    var run = Math.sin(low * a);
    g.mid.gain = run * Math.sin(on * a) * Math.cos(high * a) * loud;
    g.pull.gain = run * Math.sin(on * a) * Math.sin(high * a) * loud;
    g.coast.gain = run * Math.cos(on * a) * (0.3 + 0.12 * fade(rpm, 1200 * k, 3000 * k));
    r.simple = run * (on * loud + (1 - on) * 0.36);      // cheap mode: the pull loop stands in for mid and coast
    for (n in LOOPS) g[n].rate = rpm / LOOPS[n];
    r.rpm = rpm; r.load = load; r.gear = this.gear + 1; r.shifting = this.shift > 0;
    r.cut = this.kind.open * (650 + 450 * load + 500 * fade(rpm, 900 * k, 3000 * k) + (this.boost ? 1400 : 0));
    return r;
  };

  var LEVEL = {"v8": {"idle": 1.116, "mid": 0.6327, "pull": 0.6684, "coast": 0.4669}, "four": {"idle": 0.535, "mid": 0.8394, "pull": 0.7115, "coast": 0.4805}};      // evens out how loud the loops are
  function createEngineSound(ctx, output, buffers, options) {
    options = options || {};
    var name = ENGINES.hasOwnProperty(options.engine) ? options.engine : 'v8', pitch = options.pitch > 0 ? +options.pitch : 1;
    var FULL = ['idle', 'mid', 'pull', 'coast'], CHEAP = ['idle', 'pull'], cheap = !!options.cheap;
    var drive = new EngineDrive(name), level = LEVEL[name], input = {}, cab = options.cab !== false, voice = null, volume = ctx.createGain();
    var offset = options.offset >= 0 ? options.offset % 1 : Math.random();
    // Each loop starts a different number of whole engine cycles in, plus the same part of a cycle, so one truck's loops stay in step.
    function begin(n) { var cycles = ENGINES[name].loops[n] / 30; return 0.15 + 4 * (Math.floor(offset * cycles) + (offset * 97) % 1) / cycles; }
    volume.gain.value = options.gain >= 0 ? +options.gain : 1; volume.connect(output);
    function loudness(s, n) { return (cheap && n === 'pull' ? s.simple : s.loops[n].gain) * level[n] * 1.1; }
    function start(s) {
      var names = cheap ? CHEAP : FULL;
      var at = ctx.currentTime + 0.02, fade = ctx.createGain(), low = cab ? ctx.createBiquadFilter() : ctx.createGain(), left = names.length, v = { fade: fade, low: low, names: names, loops: {} };
      if (cab) { low.type = 'lowpass'; low.frequency.value = s.cut; } low.connect(fade); fade.connect(volume);
      fade.gain.value = 0; fade.gain.setTargetAtTime(1, at, 0.03);
      names.forEach(function (n) {
        var src = ctx.createBufferSource(), g = ctx.createGain();
        src.buffer = buffers[n]; src.loop = true; src.loopStart = 0.15; src.loopEnd = 4.15;
        src.playbackRate.value = s.loops[n].rate * pitch; g.gain.value = loudness(s, n);
        src.connect(g); g.connect(low); src.onended = function () { src.disconnect(); g.disconnect(); if (!--left) { low.disconnect(); fade.disconnect(); } };
        v.loops[n] = { src: src, gain: g.gain, rate: src.playbackRate };
      });
      names.forEach(function (n) { v.loops[n].src.start(at, begin(n)); });      // together, so the loops stay on the same crank angle
      return v;
    }
    function end(v, at, tau, length) {
      v.fade.gain.cancelScheduledValues(at); v.fade.gain.setTargetAtTime(0, at, tau);
      v.names.forEach(function (n) { v.loops[n].src.stop(at + length); });
    }
    return {
      frame: function (gas, brake, speed, dt, air, push) {
        var i, n, s, t = ctx.currentTime;
        input.gas = gas; input.brake = brake; input.speed = speed; input.air = air; input.push = push;
        if (!voice) {      // starting, or back from a pause: settle into the right gear and revs before any sound comes out
          drive = new EngineDrive(name); drive.t = offset * 100; for (i = 0; i < 80; i++) drive.step(input, 0.05);
          voice = start(drive.out()); return;
        }
        s = drive.step(input, dt);
        for (i = 0; i < voice.names.length; i++) {
          n = voice.names[i];
          voice.loops[n].gain.setTargetAtTime(loudness(s, n), t, 0.02); voice.loops[n].rate.setTargetAtTime(s.loops[n].rate * pitch, t, 0.02);
        }
        if (cab) voice.low.frequency.setTargetAtTime(s.cut, t, 0.03);
      },
      setGain: function (x) { volume.gain.setTargetAtTime(Math.max(0, +x || 0), ctx.currentTime, 0.03); },
      setCheap: function (on) {      // cross-fades to a fresh set of loops, so there is no click and they stay in step
        if (cheap === !!on) return;
        cheap = !!on; if (!voice) return;
        end(voice, ctx.currentTime + 0.02, 0.03, 0.2); voice = start(drive.out());
      },
      stop: function () { if (voice) { end(voice, ctx.currentTime, 0.018, 0.13); voice = null; } },
      state: function () { return drive.out(); }      // revs and load, for a gauge or a test
    };
  }
  root.createEngineSound = createEngineSound; if (typeof module !== 'undefined') module.exports = { createEngineSound: createEngineSound, EngineDrive: EngineDrive };
})(typeof window !== 'undefined' ? window : globalThis);
