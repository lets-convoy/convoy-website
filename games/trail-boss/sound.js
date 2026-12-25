// The game's sound. It plays Convoy's recordings from ../../assets/sounds.js, which only loads once someone plays.
window.TRAIL_SOUND = (function () {
  'use strict';
  var KEY = 'trail-boss-muted', ctx = null, master, shots = {}, loops = {}, asked = false, last = {}, muted = false;
  try { muted = localStorage.getItem(KEY) === '1'; } catch (e) {}
  var WANT = { rev: 1, dirt: 1, snow: 1, wind: 1, rock1: 1, rock2: 1, metal2: 1, thud1: 1, thud2: 1, lock: 1, spring: 1, mud1: 1 };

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

  return {
    wake: wake, muted: function () { return muted; },
    mute: function (value) { muted = value; try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch (e) {} if (ctx) master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.03); },
    quiet: function () { if (ctx) Object.keys(loops).forEach(function (n) { set(n, 0); }); },
    // Tires and engine while a truck is moving, and a light wind.
    frame: function (moving, snow, towing) { if (!ctx) return; set('rev', moving ? 0.2 : 0, towing ? 0.8 : 1.1); set(snow ? 'snow' : 'dirt', moving ? 0.35 : 0); set('wind', snow ? 0.16 : 0.07); },
    pick: function () { play('lock', 0.18, 1.5); },
    no: function () { play('thud2', 0.35, 1.4); },
    undo: function () { play('spring', 0.25, 1.3); },
    push: function () { play('rock2', 0.4, 0.7); },
    fill: function () { play('rock1', 0.6, 0.7); play('thud1', 0.7, 0.7); },
    jump: function () { play('spring', 0.45); },
    land: function () { play('thud1', 0.45, 1.1); },
    mud: function () { play('mud1', 0.7); },
    tow: function () { play('lock', 0.5); },
    stop: function (what) { if (what === 'truck') play('metal2', 0.2, 1.3); else if (what === 'rock' || what === 'boulder') play('thud2', 0.3); },
    park: function (i) { horn([[370, 466], [311, 392], [262, 330]][i], 0, 0.22, 0.04); },
    won: function () { [[311, 392], [311, 392], [392, 494], [466, 622]].forEach(function (n, i) { horn(n, 0.25 + i * 0.16, i === 3 ? 0.7 : 0.13, 0.045); }); }
  };
})();
