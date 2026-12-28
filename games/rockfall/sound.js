// The game's sound. It plays the recordings in ../../assets/sounds.js, which only loads once someone plays.
window.ROCKFALL_SOUND = (function () {
  'use strict';
  var KEY = 'rockfall-muted', ctx = null, master, shots = {}, loops = {}, asked = false, last = {}, muted = false;
  try { muted = localStorage.getItem(KEY) === '1'; } catch (e) {}
  var WANT = { road: 1, wind: 1, rock1: 1, rock2: 1, wood1: 1, wood2: 1, metal1: 1, metal2: 1, thud1: 1, thud2: 1, skid: 1 };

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
        if (!all || !all[name]) return;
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
  function set(name, value, rate) { var l = loops[name]; if (!l) return; l.gain.setTargetAtTime(value, ctx.currentTime, 0.15); if (rate) l.rate.setTargetAtTime(rate, ctx.currentTime, 0.15); }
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
  // A low boom that falls away
  function bang() {
    if (!ctx) return;
    var o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
    o.type = 'sine'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(28, t + 0.9);
    g.gain.setValueAtTime(0.7, t); g.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 1.2);
  }

  return {
    wake: wake, muted: function () { return muted; },
    mute: function (value) { muted = value; try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch (e) {} if (ctx) master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.03); },
    quiet: function () { if (ctx) Object.keys(loops).forEach(function (n) { set(n, 0); }); },
    // speed: the boulder's, in m/s, or 0 when it isn't on the ground
    frame: function (speed, air) { if (!ctx) return; set('road', Math.min(0.55, speed / 40), 0.45 + speed / 90); set('wind', air ? 0.3 : 0.07 + speed / 200); },
    wreck: function () { play('metal1', 0.5, 0.85, 0.05); play('wood1', 0.4, 0.8, 0.08); play('metal2', 0.4, 0.7, 0.12); play('thud1', 0.5, 0.8, 0.1); },
    thud: function (hard) { play('thud2', Math.min(0.8, hard / 20), 0.6, 0.15); play('rock1', Math.min(0.6, hard / 26), 0.6, 0.15); },
    clack: function (hard) { play(Math.random() < 0.5 ? 'metal1' : 'metal2', Math.min(0.55, hard / 24), 0.9, 0.06); },
    boom: function () { bang(); play('rock2', 0.9, 0.5); play('rock1', 0.8, 0.45); play('thud1', 0.9, 0.45); },
    full: function () { horn([466], 0, 0.09, 0.05); horn([622], 0.1, 0.2, 0.05); },
    go: function () { play('rock2', 0.6, 0.7); },
    fine: function () { horn([233, 277], 0, 0.35, 0.06); },
    no: function () { play('thud2', 0.35, 1.4); },
    done: function () { [[311, 392], [311, 392], [392, 494], [466, 622]].forEach(function (n, i) { horn(n, i * 0.16, i === 3 ? 0.7 : 0.13, 0.04); }); }
  };
})();
