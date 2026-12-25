// The game's sound. It plays Convoy's recordings from ../../assets/sounds.js, which only loads once someone plays.
window.WINCH_SOUND = (function () {
  'use strict';
  var KEY = 'winch-out-muted', ctx = null, master, shots = {}, loops = {}, asked = false, last = {}, muted = false;
  try { muted = localStorage.getItem(KEY) === '1'; } catch (e) {}
  var WANT = { idle: 1, rev: 1, dirt: 1, snow: 1, wind: 1, rock1: 1, metal1: 1, metal2: 1, thud1: 1, thud2: 1, lock: 1, spring: 1, skid: 1, mud1: 1, mud2: 1, mud3: 1 }, motor = null;

  function wake() {
    try {
      if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = ctx.createGain(); master.gain.value = muted ? 0 : 1;
        var limit = ctx.createDynamicsCompressor(); limit.threshold.value = -14; limit.ratio.value = 6;
        master.connect(limit); limit.connect(window.CONVOY_MUSIC ? CONVOY_MUSIC.effects(ctx) : ctx.destination);
      }
      if (ctx.state !== 'running') { var r = ctx.resume(); if (r && r.catch) r.catch(function () {}); }
      load();
    } catch (e) { ctx = null; }
  }
  function load() {
    if (asked) return;
    asked = true;
    var s = document.createElement('script');
    s.src = '../../assets/sounds.js';
    s.onload = function () {
      var all = window.CONVOY_SOUNDS;
      window.CONVOY_SOUNDS = null;
      Object.keys(WANT).forEach(function (name) {
        var text = atob(all[name][1]), length = all[name][0], bytes = new Uint8Array(text.length);
        for (var i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
        ctx.decodeAudioData(bytes.buffer, function (buffer) { if (length) loop(name, buffer, length); else shots[name] = buffer; }, function () {});
      });
    };
    s.onerror = function () { asked = false; };
    document.head.appendChild(s);
  }
  function loop(name, buffer, length) {
    var src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = buffer; src.loop = true; src.loopStart = 0.12; src.loopEnd = 0.12 + length; gain.gain.value = 0;
    src.connect(gain); gain.connect(master); src.start(0, 0.12);
    loops[name] = { gain: gain.gain, rate: src.playbackRate };
  }
  function set(name, value, rate) { var l = loops[name]; if (!l) return; l.gain.setTargetAtTime(value, ctx.currentTime, 0.2); if (rate) l.rate.setTargetAtTime(rate, ctx.currentTime, 0.2); }
  // `rest` keeps the same sound from piling up on itself.
  function play(name, volume, rate, rest) {
    if (!ctx || !shots[name] || ctx.currentTime - (last[name] || -9) < (rest || 0.07)) return;
    last[name] = ctx.currentTime;
    var src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = shots[name]; src.playbackRate.value = (rate || 1) * (0.92 + Math.random() * 0.16); gain.gain.value = volume;
    src.connect(gain); gain.connect(master); src.start();
  }
  function horn(notes, wait, length, volume) {
    if (!ctx) return;
    var gain = ctx.createGain(), t = ctx.currentTime + wait;
    gain.gain.setValueAtTime(volume, t); gain.gain.setValueAtTime(volume, t + length * 0.78); gain.gain.linearRampToValueAtTime(0, t + length);
    gain.connect(master);
    notes.forEach(function (f) { var o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(gain); o.start(t); o.stop(t + length + 0.01); });
  }

  // The winch motor: two low notes that sink as it strains.
  function winch(on, strain) {
    if (!ctx) return;
    if (!motor) {
      if (!on) return;
      motor = { gain: ctx.createGain(), low: ctx.createBiquadFilter(), notes: [] };
      motor.gain.gain.value = 0; motor.low.type = 'lowpass'; motor.low.frequency.value = 900;
      motor.low.connect(motor.gain); motor.gain.connect(master);
      [1, 1.507].forEach(function (k) { var o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 150 * k; o.connect(motor.low); o.start(); motor.notes.push([o.frequency, k]); });
    }
    motor.gain.gain.setTargetAtTime(on ? 0.035 + strain * 0.03 : 0, ctx.currentTime, 0.05);
    motor.notes.forEach(function (n) { n[0].setTargetAtTime((on < 0 ? 120 : 175 - strain * 70) * n[1], ctx.currentTime, 0.08); });
  }

  return {
    wake: wake, muted: function () { return muted; },
    mute: function (value) { muted = value; try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch (e) {} if (ctx) master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.03); },
    quiet: function () { if (ctx) { Object.keys(loops).forEach(function (n) { set(n, 0); }); winch(0, 0); } },
    // spin is how fast the driven wheels turn, 0 to 1. slip is how much they slide.
    frame: function (o) {
      if (!ctx) return;
      set('idle', 0.16, 0.9 + o.gas * 0.2); set('rev', o.gas * (0.1 + o.work * 0.16), 0.6 + o.spin * 0.5 + o.work * 0.1);
      set(o.snow ? 'snow' : 'dirt', Math.min(0.22, o.speed * 0.06)); set('wind', o.snow ? 0.16 : 0.05);
      winch(o.reel, o.strain);
      if (o.slip > 1.3) { if (o.mud) play('mud' + (1 + Math.floor(Math.random() * 3)), 0.3, 0.9, 0.35); else play('skid', 0.1, 0.8, 0.6); }
      if (o.strain > 0.8 && o.reel) play('spring', 0.16, 0.6, 1.1);
    },
    hook: function () { play('lock', 0.6); play('metal1', 0.18, 1.3); },
    unhook: function (pull) { play('metal2', 0.2 + pull * 0.2, 1.2); },
    pick: function () { play('thud2', 0.25, 1.5); },
    no: function () { play('thud2', 0.35, 1.1); },
    knock: function (force) { play('metal1', Math.min(0.5, force * 0.35), 0.75, 0.25); play('rock1', Math.min(0.4, force * 0.3), 0.8, 0.25); },
    bump: function (force) { play('thud1', Math.min(0.5, force), 0.7, 0.2); play('spring', Math.min(0.2, force * 0.4), 0.9, 0.4); },
    rolled: function () { play('metal2', 0.7, 0.6, 0); play('metal1', 0.6, 0.6, 0); play('thud1', 0.8, 0.5, 0); },
    rewind: function () { play('spring', 0.35, 1.5, 0); },
    home: function () { horn([392, 494], 0, 0.14, 0.045); horn([392, 494], 0.2, 0.3, 0.045); },
    won: function () { [[311, 392], [311, 392], [392, 494], [466, 622]].forEach(function (n, i) { horn(n, i * 0.16, i === 3 ? 0.7 : 0.13, 0.045); }); }
  };
})();
