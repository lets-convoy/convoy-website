// The game's sound. It plays Convoy's recordings from ../../assets/sounds.js, which only loads once someone plays.
// The horns, the fire, the rain and the sizzle are made here.
window.KITCHEN_SOUND = (function () {
  'use strict';
  var KEY = 'camp-kitchen-muted', ctx = null, master, shots = {}, asked = false, muted = false, noise = null, beds = {}, last = {}, crackle = 0;
  try { muted = localStorage.getItem(KEY) === '1'; } catch (e) {}
  var WANT = ['start', 'wood1', 'wood2', 'metal1', 'metal2', 'thud1', 'spring', 'splash2', 'lock'];
  function wake() {
    try {
      if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = muted ? 0 : 1;
        var limit = ctx.createDynamicsCompressor(); limit.threshold.value = -14; limit.ratio.value = 6; master.connect(limit); limit.connect(window.CONVOY_MUSIC ? CONVOY_MUSIC.effects(ctx) : ctx.destination);
        noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); var d = noise.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        bed('fire', 'lowpass', 340); bed('rain', 'highpass', 2600); bed('sizzle', 'bandpass', 5200); bed('wind', 'bandpass', 420);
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
  function bed(name, type, cut) {
    var src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); src.buffer = noise; src.loop = true; f.type = type; f.frequency.value = cut; g.gain.value = 0;
    src.connect(f); f.connect(g); g.connect(master); src.start(); beds[name] = g.gain;
  }
  function play(name, volume, rate) {
    if (!ctx || !shots[name] || ctx.currentTime - (last[name] || -9) < 0.07) return;
    last[name] = ctx.currentTime; var src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = shots[name]; src.playbackRate.value = (rate || 1) * (0.94 + Math.random() * 0.12); g.gain.value = volume; src.connect(g); g.connect(master); src.start();
  }
  function burst(volume, length, cut) {
    if (!ctx) return;
    var src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime; src.buffer = noise; f.type = 'bandpass'; f.frequency.value = cut; f.Q.value = 1.2;
    g.gain.setValueAtTime(volume, t); g.gain.exponentialRampToValueAtTime(0.001, t + length); src.connect(f); f.connect(g); g.connect(master); src.start(t, Math.random() * 1.5); src.stop(t + length + 0.02);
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
  function set(name, v) { if (ctx) beds[name].setTargetAtTime(v, ctx.currentTime, 0.15); }
  return {
    wake: wake, muted: function () { return muted; },
    mute: function (v) { muted = v; try { localStorage.setItem(KEY, v ? '1' : '0'); } catch (e) {} if (ctx) master.gain.setTargetAtTime(v ? 0 : 1, ctx.currentTime, 0.03); },
    quiet: function () { ['fire', 'rain', 'sizzle', 'wind'].forEach(function (n) { set(n, 0); }); },
    frame: function (s, dt) {
      if (!ctx) return;
      set('fire', s.fire / 100 * 0.3); set('rain', s.wet * 0.05); set('wind', Math.abs(s.wind) * 0.13); set('sizzle', s.grill.reduce(function (n, g, i) { return n + (g ? s.heat(i) : 0); }, 0) * 0.012);
      if ((crackle -= dt) <= 0) { crackle = 0.08 + Math.random() * 45 / (s.fire + 20); burst(0.12 + Math.random() * 0.2, 0.03, 1200 + Math.random() * 2400); }
    },
    put: function () { play('metal1', 0.25, 1.2); burst(0.25, 0.5, 5200); }, move: function () { play('metal1', 0.25, 1.4); }, ready: function () { bell(1245, 0, 0.12); },
    serve: function (good) { bell(good ? 932 : 698, 0, 0.16); if (good) bell(1397, 0.09, 0.14); play('lock', 0.3, 1.3); }, no: function () { play('thud1', 0.35, 1.3); },
    growl: function () { horn([73, 78], 0, 0.5, 0.11); horn([65, 69], 0.45, 0.8, 0.11); burst(0.3, 1.1, 260); },
    toss: function () { play('metal2', 0.3, 1.1); burst(0.3, 0.6, 3000); }, log: function () { play('wood1', 0.6); burst(0.35, 0.5, 900); }, tarp: function () { play('spring', 0.35, 0.8); burst(0.3, 0.25, 700); },
    scorch: function () { burst(0.6, 1.1, 800); play('wood2', 0.6, 0.8); }, bang: function () { play('metal2', 0.55, 1.4); play('metal1', 0.4, 0.8); }, stolen: function () { horn([392], 0, 0.12, 0.03); horn([311], 0.14, 0.3, 0.03); },
    arrive: function () { horn([311, 392], 0.5, 0.3, 0.045); }, fed: function () { [[392, 494], [466, 622]].forEach(function (n, i) { horn(n, i * 0.15, i ? 0.4 : 0.12, 0.045); }); play('start', 0.35); },
    chop: function () { play('wood2', 0.45, 1.1); }, step: function () { burst(0.05, 0.04, 500); }, splash: function () { play('splash2', 0.4); }, spit: function () { horn([277], 0, 0.1, 0.05); horn([208], 0.12, 0.35, 0.05); play('metal2', 0.4); },
    honk: function (kind) { var n = [[466, 587], [277, 349], [349, 440]][kind]; horn(n, 0, 0.13, 0.05); horn(n, 0.2, 0.25, 0.05); },
    hungry: function () { horn([233], 0, 0.2, 0.04); horn([185], 0.25, 0.5, 0.04); }, won: function () { [[311, 392], [311, 392], [392, 494], [466, 622]].forEach(function (n, i) { horn(n, i * 0.16, i === 3 ? 0.7 : 0.13, 0.05); }); }
  };
})();
