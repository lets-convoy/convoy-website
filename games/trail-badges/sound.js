// The game's sound. It plays Convoy's recordings from ../../assets/sounds.js, which only loads once someone plays.
// The horns and bells are made here.
window.BADGES_SOUND = (function () {
  'use strict';
  var KEY = 'trail-badges-muted', ctx = null, master, shots = {}, asked = false, muted = false, noise = null, last = {};
  try { muted = localStorage.getItem(KEY) === '1'; } catch (e) {}
  var WANT = ['start', 'wood1', 'wood2', 'metal1', 'metal2', 'thud1', 'spring', 'splash2', 'lock'];
  function wake() {
    try {
      if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = muted ? 0 : 1;
        var limit = ctx.createDynamicsCompressor(); limit.threshold.value = -14; limit.ratio.value = 6; master.connect(limit); limit.connect(window.CONVOY_MUSIC ? CONVOY_MUSIC.effects(ctx) : ctx.destination);
        noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); var d = noise.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ctx.state !== 'running') { var r = ctx.resume(); if (r && r.catch) r.catch(function () {}); }
      load();
    } catch (e) { ctx = null; }
  }
  function load() {
    if (asked) return;
    asked = true;
    var s = document.createElement('script'); s.src = '../../assets/sounds.js';
    s.onload = function () {
      var all = window.CONVOY_SOUNDS; window.CONVOY_SOUNDS = null;
      WANT.forEach(function (name) {
        var text = atob(all[name][1]), bytes = new Uint8Array(text.length); for (var i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
        ctx.decodeAudioData(bytes.buffer, function (b) { shots[name] = b; }, function () {});
      });
    };
    s.onerror = function () { asked = false; };
    document.head.appendChild(s);
  }
  function play(name, volume, rate) {
    if (!ctx || !shots[name] || ctx.currentTime - (last[name] || -9) < 0.07) return;
    last[name] = ctx.currentTime; var src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = shots[name]; src.playbackRate.value = (rate || 1) * (0.94 + Math.random() * 0.12); g.gain.value = volume; src.connect(g); g.connect(master); src.start();
  }
  function burst(volume, length, cut) {
    if (!ctx) return;
    var src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime; src.buffer = noise; f.type = 'bandpass'; f.frequency.value = cut; f.Q.value = 1.2;
    g.gain.setValueAtTime(volume, t); g.gain.exponentialRampToValueAtTime(0.001, t + length); src.connect(f); f.connect(g); g.connect(master); src.start(t); src.stop(t + length + 0.02);
  }
  function horn(notes, wait, length, volume) {
    if (!ctx) return;
    var g = ctx.createGain(), low = ctx.createBiquadFilter(), t = ctx.currentTime + wait; low.type = 'lowpass'; low.frequency.value = 6000;
    g.gain.setValueAtTime(volume, t); g.gain.setValueAtTime(volume, t + length * 0.78); g.gain.linearRampToValueAtTime(0, t + length); low.connect(g); g.connect(master);
    notes.forEach(function (n) { var o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = n; o.connect(low); o.start(t); o.stop(t + length + 0.01); });
  }
  function bell(note, wait, volume) {
    if (!ctx) return;
    var o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + (wait || 0); o.type = 'triangle'; o.frequency.value = note; g.gain.setValueAtTime(volume, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5); o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.55);
  }
  return {
    wake: wake, muted: function () { return muted; },
    mute: function (v) { muted = v; try { localStorage.setItem(KEY, v ? '1' : '0'); } catch (e) {} if (ctx) master.gain.setTargetAtTime(v ? 0 : 1, ctx.currentTime, 0.03); },
    look: function () { burst(0.12, 0.05, 2600); },
    truck: function (i) { play('start', 0.2, [1.25, 1, 0.85][i] || 1.1); play('wood1', 0.2, 1.4); },
    buy: function (badge) { play('lock', 0.3, 1.3); bell(932, 0, 0.14); if (badge) { bell(1245, 0.09, 0.14); bell(1397, 0.18, 0.12); } },
    no: function () { play('thud1', 0.3, 1.3); },
    deal: function () { for (var i = 0; i < 4; i++) setTimeout(burst, i * 60, 0.1, 0.05, 2000 + i * 200); },
    hit: function () { play('metal2', 0.45, 0.9); horn([233], 0, 0.18, 0.04); horn([185], 0.22, 0.4, 0.04); },
    guard: function () { play('spring', 0.3, 1.1); horn([392, 494], 0.05, 0.2, 0.035); },
    turn: function () { horn([466, 587], 0, 0.12, 0.03); },
    won: function () { [[311, 392], [311, 392], [392, 494], [466, 622]].forEach(function (n, i) { horn(n, i * 0.16, i === 3 ? 0.7 : 0.13, 0.05); }); },
    lost: function () { horn([311], 0, 0.2, 0.04); horn([233], 0.25, 0.55, 0.04); }
  };
})();
