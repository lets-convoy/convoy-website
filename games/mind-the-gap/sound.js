// The game's sound. The recordings are in assets/sounds.js, which only loads once someone plays.
window.BAD_ROAD_SOUND = (function () {
  'use strict';
  var MUTE_KEY = 'bad-road-muted';
  var ctx = null, master, loops = {}, shots = {}, asked = false, lastMud = 0, muted = false;
  try { muted = localStorage.getItem(MUTE_KEY) === '1'; } catch (e) {}
  var HITS = { rock: ['rock1', 'rock2'], cactus: ['wood2'], weed: ['wood2'], fell: ['splash1', 'splash2'], elk: ['thud1'],
    log: ['wood1'], ramp: ['rock1'], boulder: ['rock2'], lift: ['lock'], spring: ['spring'], eagle: ['wood1'], slide: ['rock1'], mud: ['mud1'], blast: ['rock2'] };

  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
  function ease(param, value, time) { param.setTargetAtTime(value, ctx.currentTime, time || 0.08); }

  // Browsers only allow sound after a tap or key press, so this runs from one.
  function wake() {
    try {
      if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = ctx.createGain(); master.gain.value = muted ? 0 : 1;
        var limit = ctx.createDynamicsCompressor(); limit.threshold.value = -14; limit.ratio.value = 6;
        master.connect(limit); limit.connect(window.CONVOY_MUSIC ? CONVOY_MUSIC.effects(ctx) : ctx.destination);
      }
      if (ctx.state !== 'running' && ctx.resume) { var r = ctx.resume(); if (r && r.catch) r.catch(function () {}); }
      load();
    } catch (e) { ctx = null; }
    return !!ctx;
  }
  function load() {
    if (asked) return;
    asked = true;
    var s = document.createElement('script');
    s.src = 'assets/sounds.js';
    s.onload = function () {
      Object.keys(window.BAD_ROAD_SOUNDS).forEach(function (name) {
        var text = atob(window.BAD_ROAD_SOUNDS[name][1]), length = window.BAD_ROAD_SOUNDS[name][0], bytes = new Uint8Array(text.length);
        for (var i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
        ctx.decodeAudioData(bytes.buffer, function (buffer) { if (length) loop(name, buffer, length); else shots[name] = buffer; }, function () {});
      });
      window.BAD_ROAD_SOUNDS = null;
    };
    s.onerror = function () { asked = false; };
    document.head.appendChild(s);
  }
  // Loops run silently all the time, and frame() turns them up and down.
  function loop(name, buffer, length) {
    var src = ctx.createBufferSource(), low = ctx.createBiquadFilter(), gain = ctx.createGain();
    src.buffer = buffer; src.loop = true; src.loopStart = 0.12; src.loopEnd = 0.12 + length;
    low.type = 'lowpass'; low.frequency.value = 9000; gain.gain.value = 0;
    src.connect(low); low.connect(gain); gain.connect(master); src.start(0, 0.12 + Math.random() * length);
    loops[name] = { rate: src.playbackRate, cut: low.frequency, gain: gain.gain };
  }
  function set(name, gain, rate, cut) {
    var l = loops[name];
    if (!l) return;
    ease(l.gain, gain * 0.6); if (rate) ease(l.rate, rate); if (cut) ease(l.cut, cut);
  }
  function play(name, volume, rate) {
    if (!ctx || !shots[name]) return;
    var src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = shots[name]; src.playbackRate.value = (rate || 1) * (0.94 + Math.random() * 0.12);
    gain.gain.value = volume; src.connect(gain); gain.connect(master); src.start();
  }
  function horn(notes, wait, length, volume) {
    if (!ctx) return;
    var gain = ctx.createGain(), t = ctx.currentTime + wait;
    gain.gain.setValueAtTime(volume, t); gain.gain.setValueAtTime(volume, t + length * 0.78); gain.gain.linearRampToValueAtTime(0, t + length);
    gain.connect(master);
    notes.forEach(function (f) { var o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(gain); o.start(t); o.stop(t + length + 0.01); });
  }

  return {
    wake: wake,
    quiet: function () { if (ctx) Object.keys(loops).forEach(function (n) { ease(loops[n].gain, 0, 0.12); }); },
    sleep: function () { if (ctx && ctx.suspend) ctx.suspend().catch(function () {}); },
    muted: function () { return muted; },
    mute: function (value) {
      muted = value;
      try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (e) {}
      if (ctx) ease(master.gain, muted ? 0 : 1, 0.03);
    },
    start: function () { play('start', 0.4); },
    count: function (last) { horn(last ? [466, 622] : [311, 392], 0, last ? 0.35 : 0.12, 0.05); },
    finish: function () { horn([622], 0, 0.07, 0.04); horn([932], 0.08, 0.14, 0.04); },
    fanfare: function () { [[311, 392], [311, 392], [392, 494], [466, 622]].forEach(function (n, i) { horn(n, i * 0.15, i === 3 ? 0.5 : 0.12, 0.045); }); },
    // Each type of truck has its own horn.
    honk: function (car, near) { horn([[370, 466], [277, 349], [185, 233], [415, 523]][car] || [311, 392], 0, 0.38, 0.09 * near); },
    pick: function () { play('lock', 0.35, 1.2); },
    place: function (kind) { play(pick(HITS[kind] || ['thud1']), 0.55); play('thud1', 0.35, 0.8); },
    blast: function () { play('rock2', 0.9, 0.5); play('thud2', 0.9, 0.5); setTimeout(play, 130, 'rock1', 0.5, 0.7); },
    no: function () { play('thud2', 0.3, 1.4); },
    // near is 1 for a person's truck and less for a computer's.
    jump: function (near) { play('spring', 0.2 * near); },
    land: function (near, hard) { play('thud1', Math.min(0.55, hard / 1300) * near, 0.8); },
    bounce: function (near) { play('spring', 0.6 * near, 0.7); play('metal2', 0.3 * near, 1.2); },
    snag: function (near) { play('wood2', 0.45 * near, 0.8); },
    kick: function (near) { play('thud1', 0.7 * near, 1.1); play('metal1', 0.35 * near); },
    wreck: function (how, near) { play(pick(HITS[how] || ['metal1']), 0.7 * near); if (how !== 'fell') { play('metal2', 0.4 * near, 0.8); play('thud2', 0.5 * near, 0.7); } },

    // The trucks people are driving: { speed (0 to 1), air, gas, mud }, or null for none.
    frame: function (d) {
      if (!ctx) return;
      set('river', 0.12); set('wind', 0.22);
      set('idle', d ? 0.36 - d.speed * 0.2 : 0, d ? 0.85 + d.speed * 0.5 : 1);
      set('rev', d ? 0.08 + d.speed * 0.22 + (d.gas ? 0.08 : 0) : 0, d ? 0.7 + d.speed * 0.45 + (d.air ? 0.25 : 0) : 1, d ? 1500 + d.speed * 3000 : 0);
      set('dirt', d && !d.air ? 0.5 * d.speed : 0, d ? 0.75 + d.speed * 0.3 : 1);
      if (d && d.mud && d.speed > 0.05 && ctx.currentTime - lastMud > 0.24) { lastMud = ctx.currentTime; play('mud' + (1 + Math.floor(Math.random() * 3)), 0.4); }
    }
  };
})();
