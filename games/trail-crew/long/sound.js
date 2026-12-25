// The game's sound, adapted from ../hold-the-pass/sound.js. It plays Convoy's recordings from ../../../assets/sounds.js,
// which only loads once someone plays. The notes for money and pictures are made here.
window.CREW_SOUND = (function () {
  'use strict';
  var KEY = 'trail-crew-muted', ctx = null, master, shots = {}, loops = {}, asked = false, last = {}, muted = false, run = 0;
  try { muted = localStorage.getItem(KEY) === '1'; } catch (e) {}
  var WANT = ['idle', 'rev', 'dirt', 'snow', 'wind', 'rock1', 'rock2', 'wood1', 'wood2', 'metal1', 'thud1', 'thud2', 'lock', 'spring', 'splash2', 'start'];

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
    s.src = '../../../assets/sounds.js';
    s.onload = function () {
      var all = window.CONVOY_SOUNDS;
      window.CONVOY_SOUNDS = null;
      WANT.forEach(function (name) {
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
  function set(name, value, rate) { var l = loops[name]; if (!l) return; l.gain.setTargetAtTime(value, ctx.currentTime, 0.12); if (rate) l.rate.setTargetAtTime(rate, ctx.currentTime, 0.12); }
  // `rest` keeps the same sound from piling up on itself.
  function play(name, volume, rate, rest) {
    if (!ctx || !shots[name] || ctx.currentTime - (last[name] || -9) < (rest || 0.07)) return;
    last[name] = ctx.currentTime;
    var src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = shots[name]; src.playbackRate.value = (rate || 1) * (0.93 + Math.random() * 0.14); gain.gain.value = volume;
    src.connect(gain); gain.connect(master); src.start();
  }
  function note(f, wait, length, volume, type) {
    if (!ctx) return;
    var gain = ctx.createGain(), o = ctx.createOscillator(), t = ctx.currentTime + wait;
    gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(volume, t + 0.01); gain.gain.exponentialRampToValueAtTime(0.0005, t + length);
    o.type = type || 'triangle'; o.frequency.value = f; o.connect(gain); gain.connect(master); o.start(t); o.stop(t + length + 0.02);
  }
  return {
    wake: wake, muted: function () { return muted; },
    mute: function (v) { muted = v; try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch (e) {} if (ctx) master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.03); },
    quiet: function () { if (ctx) Object.keys(loops).forEach(function (n) { set(n, 0); }); },
    // speed from 0 to 1
    frame: function (speed, snow) { if (!ctx) return; set('idle', 0.16 * (1 - speed * 0.6), 0.9 + speed * 0.5); set('rev', 0.13 * speed, 0.7 + speed * 0.35); set('dirt', snow ? 0 : speed * 0.16, 0.9); set('snow', snow ? speed * 0.2 : 0); set('wind', snow ? 0.16 : 0.03); },
    start: function () { play('start', 0.4); },
    hit: function (wood) { play(wood ? 'wood' + (1 + Math.random() * 2 | 0) : 'rock' + (1 + Math.random() * 2 | 0), 0.24, 1.1, 0.27); },
    swing: function (wood) { play(wood ? 'wood1' : 'rock1', 0.3, 0.95, 0.05); },
    // Clean hits ring, a little higher each time in a row.
    clean: function (wood, n) { play(wood ? 'wood2' : 'rock2', 0.5, 0.85, 0.05); play('metal1', 0.1, 1.5 + n * 0.06, 0.05); note(392 * Math.pow(2, Math.min(10, n) / 12), 0, 0.16, 0.05); },
    chip: function (wood) { play(wood ? 'wood2' : 'rock2', 0.34, 1.25, 0.1); },
    // Each piece picked up in a row sounds a little higher.
    load: function () { if (ctx && ctx.currentTime - (last.run || -9) > 0.6) run = 0; if (ctx) last.run = ctx.currentTime; play('thud2', 0.2, 1 + Math.min(12, run++) * 0.05, 0.06); },
    unload: function (wood) { play(wood ? 'wood1' : 'rock1', 0.16, 1.4, 0.08); },
    sold: function () { if (!ctx || ctx.currentTime - (last.sold || -9) < 0.13) return; last.sold = ctx.currentTime; note(1175, 0, 0.12, 0.035); note(1568, 0.05, 0.16, 0.03); },
    open: function () { play('thud1', 0.6, 0.7); [392, 494, 587].forEach(function (f, i) { note(f, 0.06 + i * 0.09, 0.4, 0.06); }); },
    buy: function () { play('lock', 0.5); play('metal1', 0.14, 1.5); [523, 784].forEach(function (f, i) { note(f, i * 0.09, 0.3, 0.06); }); },
    no: function () { play('thud2', 0.3, 1.5); },
    photo: function () { play('lock', 0.6, 1.7); setTimeout(play, 90, 'spring', 0.25, 1.8); [659, 784, 988, 1319].forEach(function (f, i) { note(f, 0.25 + i * 0.08, 0.5, 0.05); }); },
    gas: function () { play('splash2', 0.1, 0.8, 0.35); },
    full: function () { play('spring', 0.4, 0.9); },
    out: function () { play('metal1', 0.3, 0.6); note(196, 0.1, 0.5, 0.08, 'sawtooth'); note(147, 0.35, 0.7, 0.08, 'sawtooth'); },
    tow: function () { play('lock', 0.6, 0.8); play('start', 0.3); },
    won: function () { [392, 494, 587, 784, 587, 784, 988].forEach(function (f, i) { note(f, i * 0.14, i > 5 ? 1 : 0.35, 0.07); }); }
  };
})();
