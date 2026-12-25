// The game's sound. It plays Convoy's recordings from ../../assets/sounds.js, which only loads once someone plays.
// The horns, flares and hazard clicks are made here.
window.LIGHT_SOUND = (function () {
  'use strict';
  var KEY = 'last-light-muted', ctx = null, master, shots = {}, loops = {}, asked = false, starting = false, last = {}, muted = false, noise = null;
  try { muted = localStorage.getItem(KEY) === '1'; } catch (e) {}
  var WANT = ['idle', 'rev', 'dirt', 'wind', 'start', 'skid', 'rock1', 'rock2', 'wood2', 'metal1', 'metal2', 'thud1', 'thud2', 'lock', 'spring', 'splash2'];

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
      WANT.forEach(function (name) {
        var text = atob(all[name][1]), length = all[name][0], bytes = new Uint8Array(text.length);
        for (var i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
        ctx.decodeAudioData(bytes.buffer, function (buffer) {
          if (length) loop(name, buffer, length); else shots[name] = buffer;
          if (name === 'start' && starting) { starting = false; play('start', 0.5); }
        }, function () {});
      });
    };
    s.onerror = function () { asked = false; };
    document.head.appendChild(s);
  }
  function loop(name, buffer, length) {
    var src = ctx.createBufferSource(), low = ctx.createBiquadFilter(), gain = ctx.createGain();
    src.buffer = buffer; src.loop = true; src.loopStart = 0.12; src.loopEnd = 0.12 + length; low.type = 'lowpass'; low.frequency.value = 5000; gain.gain.value = 0;
    src.connect(low); low.connect(gain); gain.connect(master); src.start(0, 0.12);
    loops[name] = { gain: gain.gain, rate: src.playbackRate, cut: low.frequency };
  }
  function set(name, value, rate, cut) {
    var l = loops[name]; if (!l) return;
    l.gain.setTargetAtTime(value, ctx.currentTime, 0.1); if (rate) l.rate.setTargetAtTime(rate, ctx.currentTime, 0.1); if (cut) l.cut.setTargetAtTime(cut, ctx.currentTime, 0.1);
  }
  // `rest` keeps the same sound from piling up on itself.
  function play(name, volume, rate, rest) {
    if (!ctx || !shots[name] || ctx.currentTime - (last[name] || -9) < (rest || 0.07)) return;
    last[name] = ctx.currentTime;
    var src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = shots[name]; src.playbackRate.value = (rate || 1) * (0.94 + Math.random() * 0.12); gain.gain.value = volume;
    src.connect(gain); gain.connect(master); src.start();
  }
  // pan is -1 for the left to 1 for the right, so you can hear which way an answer came from.
  function out(pan) { if (!pan || !ctx.createStereoPanner) return master; var p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(master); return p; }
  function horn(notes, wait, length, volume, pan, cut) {
    if (!ctx) return;
    var gain = ctx.createGain(), low = ctx.createBiquadFilter(), t = ctx.currentTime + wait;
    low.type = 'lowpass'; low.frequency.value = cut || 9000;
    gain.gain.setValueAtTime(volume, t); gain.gain.setValueAtTime(volume, t + length * 0.78); gain.gain.linearRampToValueAtTime(0, t + length);
    low.connect(gain); gain.connect(out(pan));
    notes.forEach(function (f) { var o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(low); o.start(t); o.stop(t + length + 0.01); });
  }
  function hiss(volume, pan) {
    if (!ctx) return;
    if (!noise) { noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); var d = noise.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    var src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), gain = ctx.createGain(), t = ctx.currentTime;
    src.buffer = noise; band.type = 'bandpass'; band.Q.value = 1.6; band.frequency.setValueAtTime(500, t); band.frequency.exponentialRampToValueAtTime(2600, t + 0.6);
    gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(volume, t + 0.06); gain.gain.exponentialRampToValueAtTime(0.001, t + 0.95);
    src.connect(band); band.connect(gain); gain.connect(out(pan)); src.start(); src.stop(t + 1);
  }

  return {
    wake: wake, muted: function () { return muted; },
    mute: function (value) { muted = value; try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch (e) {} if (ctx) master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.03); },
    quiet: function () { if (ctx) Object.keys(loops).forEach(function (n) { set(n, 0); }); },
    start: function () { if (!ctx) return; if (shots.start) play('start', 0.5); else starting = true; },
    // speed is 0 to 1. weight is what is being towed.
    frame: function (d) {
      if (!ctx) return;
      var on = d.running ? 1 : 0, cough = d.low && Math.random() < 0.06 ? 0.7 : 1;
      set('idle', on * (0.22 - d.speed * 0.08), (0.85 + d.speed * 0.45) * cough);
      set('rev', on * (0.03 + Math.abs(d.gas) * 0.1 + d.weight * 0.018), (0.62 + d.speed * 0.42 - Math.min(0.12, d.weight * 0.03)) * cough, 1100 + d.speed * 2200);
      set('dirt', d.speed * (d.sand ? 0.42 : 0.3), d.sand ? 0.7 : 0.75 + d.speed * 0.3, d.sand ? 1300 : 5000);
      set('wind', 0.1 + d.far * 0.14 + (on ? 0 : 0.12), 0.9);
      if (Math.abs(d.slip) > 62) play('skid', 0.16, 0.9, 0.9);
    },
    honk: function () { horn([311, 392], 0, 0.34, 0.06); },
    answer: function (pan, far) { horn([349, 440], 0, 0.16, 0.03 * (1 - far * 0.7), pan, 1800 - far * 900); horn([349, 440], 0.24, 0.3, 0.03 * (1 - far * 0.7), pan, 1800 - far * 900); hiss(0.2 * (1 - far * 0.6), pan); },
    crash: function (hard) { play(hard ? 'metal2' : 'thud2', hard ? 0.55 : 0.4, 0.9, 0.2); play('rock1', hard ? 0.55 : 0.3, 0.9, 0.2); },
    cactus: function () { play('wood2', 0.45); }, snap: function () { play('spring', 0.5, 1.3); play('metal1', 0.35, 1.4); },
    hook: function () { play('lock', 0.6); play('metal1', 0.18, 1.3); horn([392, 494], 0.25, 0.12, 0.03); },
    can: function () { play('splash2', 0.35, 1.3); horn([622], 0, 0.07, 0.03); horn([932], 0.08, 0.12, 0.03); },
    lights: function () { play('lock', 0.3, 1.7); },
    fill: function () { play('splash2', 0.5); horn([466, 622], 0.05, 0.25, 0.03); },
    upgrade: function () { play('metal1', 0.3, 1.2); horn([466], 0, 0.07, 0.03); horn([622], 0.08, 0.14, 0.03); },
    dry: function () { play('thud1', 0.5, 0.6); horn([233], 0, 0.2, 0.03, 0, 900); horn([185], 0.25, 0.5, 0.03, 0, 700); },
    home: function () { [[392, 494], [466, 622]].forEach(function (n, i) { horn(n, i * 0.15, i ? 0.4 : 0.12, 0.04); }); },
    won: function () { [[311, 392], [311, 392], [392, 494], [466, 622]].forEach(function (n, i) { horn(n, i * 0.16, i === 3 ? 0.7 : 0.13, 0.045); }); }
  };
})();
