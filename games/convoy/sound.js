// The game's sound. game.js calls it as things happen, and frame() each step to follow the driving.
// The recordings are in assets/sounds.js, which only loads once someone plays.
window.CONVOY_SOUND = (function () {
  'use strict';
  var MUTE_KEY = 'convoy-muted';
  var ctx = null, master, loops = {}, shots = {}, asked = false, starting = false;
  var lastSkid = 0, lastMud = 0, lastWay = 0, wayAt = 0, wasWet = false;
  var muted = false;
  try { muted = localStorage.getItem(MUTE_KEY) === '1'; } catch (e) {}

  // What the tires sound like on each surface: which loop, how loud, its pitch, a low-pass cutoff, and what a hard swerve plays.
  var SURFACES = {
    road: { roll: 'road', gain: 0.6, rate: 1, cut: 7000, skid: ['squeal1', 'squeal2', 'squeal3'], skidGain: 0.22, skidCut: 9000 },
    dirt: { roll: 'dirt', gain: 0.6, rate: 1, cut: 9000, skid: ['skid'], skidGain: 0.4, skidCut: 9000 },
    rock: { roll: 'dirt', gain: 0.45, rate: 1.25, cut: 3500, skid: ['squeal1', 'squeal2'], skidGain: 0.13, skidCut: 3500 },
    sand: { roll: 'dirt', gain: 0.6, rate: 0.75, cut: 1600, skid: ['skid'], skidGain: 0.4, skidCut: 2200 },
    snow: { roll: 'snow', gain: 0.6, rate: 1, cut: 6000, skid: ['skid'], skidGain: 0.35, skidCut: 2000, slip: 110 }
  };
  // What each thing sounds like when it is hit or smashed.
  var HITS = {
    rock: ['rock1', 'rock2'], boulder: ['rock2', 'rock1'], ledge: ['rock1', 'metal2'], log: ['wood1', 'wood2'], tree: ['wood1', 'wood2'],
    cactus: ['wood2'], weed: ['wood2'], cone: ['thud2'], car: ['metal1'], oncoming: ['metal1'], gap: ['metal2'], roller: ['rock1', 'rock2'], deep: ['splash1'], water: ['splash1'], elk: ['thud1']
  };

  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
  function ease(param, value, time) { param.setTargetAtTime(value, ctx.currentTime, time || 0.08); }

  // Browsers only allow sound after a tap or key press, so this runs from one.
  function wake() {
    try {
      if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = ctx.createGain();
        master.gain.value = muted ? 0 : 1;
        var limit = ctx.createDynamicsCompressor();
        limit.threshold.value = -14; limit.ratio.value = 6;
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
    s.src = '../../assets/sounds.js';
    s.onload = function () {
      Object.keys(window.CONVOY_SOUNDS).forEach(function (name) {
        var text = atob(window.CONVOY_SOUNDS[name][1]), length = window.CONVOY_SOUNDS[name][0], bytes = new Uint8Array(text.length);
        for (var i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
        ctx.decodeAudioData(bytes.buffer, function (buffer) {
          if (length) loop(name, buffer, length); else shots[name] = buffer;
          if (name === 'start' && starting) { starting = false; play('start', 0.5); }
        }, function () {});
      });
      window.CONVOY_SOUNDS = null;
    };
    s.onerror = function () { asked = false; };
    document.head.appendChild(s);
  }

  // Loops run silently all the time, and frame() turns them up and down.
  function loop(name, buffer, length) {
    var src = ctx.createBufferSource(), low = ctx.createBiquadFilter(), gain = ctx.createGain();
    src.buffer = buffer; src.loop = true; src.loopStart = 0.12; src.loopEnd = 0.12 + length;
    low.type = 'lowpass'; low.frequency.value = 9000; gain.gain.value = 0;
    src.connect(low); low.connect(gain); gain.connect(master);
    src.start(0, 0.12 + Math.random() * length);
    loops[name] = { rate: src.playbackRate, cut: low.frequency, gain: gain.gain };
  }
  function set(name, gain, rate, cut) {
    var l = loops[name];
    if (!l) return;
    ease(l.gain, gain * 0.6); // The steady sounds sit under the horn and the one-offs.
    if (rate) ease(l.rate, rate); if (cut) ease(l.cut, cut);
  }

  function play(name, volume, rate, cut) {
    if (!ctx || !shots[name]) return;
    var src = ctx.createBufferSource(), gain = ctx.createGain(), out = src;
    src.buffer = shots[name];
    src.playbackRate.value = (rate || 1) * (0.94 + Math.random() * 0.12);
    gain.gain.value = volume;
    if (cut) { out = ctx.createBiquadFilter(); out.type = 'lowpass'; out.frequency.value = cut; src.connect(out); }
    out.connect(gain); gain.connect(master);
    src.start();
  }

  // The horn's voice: two reedy notes, `wait` seconds from now.
  function horn(notes, wait, length, volume) {
    if (!ctx) return;
    var gain = ctx.createGain(), t = ctx.currentTime + wait;
    gain.gain.setValueAtTime(volume, t); gain.gain.setValueAtTime(volume, t + length * 0.78); gain.gain.linearRampToValueAtTime(0, t + length);
    gain.connect(master);
    notes.forEach(function (f) { var o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(gain); o.start(t); o.stop(t + length + 0.01); });
  }

  return {
    wake: wake,
    start: function () { if (wake()) { if (shots.start) play('start', 0.5); else starting = true; } },
    quiet: function () { if (ctx) Object.keys(loops).forEach(function (n) { ease(loops[n].gain, 0, 0.12); }); },
    sleep: function () { starting = false; if (ctx && ctx.suspend) ctx.suspend().catch(function () {}); },
    muted: function () { return muted; },
    mute: function (value) {
      muted = value;
      try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (e) {}
      if (ctx) ease(master.gain, muted ? 0 : 1, 0.03);
    },

    honk: function (animal) {
      if (!wake()) return;
      horn([311, 392], 0, 0.32, 0.065);
      if (animal === 'cow') setTimeout(play, 380, 'cow', 0.5);
      if (animal === 'sheep') setTimeout(play, 380, 'sheep', 0.35);
    },
    fanfare: function () { [[311, 392], [311, 392], [392, 494], [466, 622]].forEach(function (n, i) { horn(n, i * 0.15, i === 3 ? 0.5 : 0.12, 0.045); }); },
    pickup: function () { horn([622], 0, 0.07, 0.035); horn([932], 0.08, 0.12, 0.035); },
    hook: function () { play('lock', 0.5); play('metal1', 0.25, 1.3); },
    jump: function () { play('spring', 0.22); },
    land: function (hard) { play('thud1', hard ? 0.65 : 0.5, 0.8); play('spring', 0.12, 0.8); },
    slide: function () { play('rock2', 0.35, 0.55); setTimeout(play, 220, 'rock1', 0.3, 0.6); setTimeout(play, 480, 'rock2', 0.35, 0.65); },
    smash: function (kind) { play(pick(HITS[kind] || ['rock1']), 0.6); },
    crash: function (kind) { play(pick(HITS[kind] || ['metal1']), 0.75); play('metal2', 0.45, 0.8); play('thud2', 0.55, 0.7); },

    // d: speed, cruise (this level's normal speed), boosting, vy, air, mud, ford, trucks
    frame: function (d, env) {
      if (!ctx) return;
      var s = SURFACES[env.surface] || SURFACES.dirt, now = ctx.currentTime;
      var pace = Math.min(1.8, d.speed / d.cruise), work = Math.max(0, Math.min(1, (pace - 0.55) / 0.9));
      // In the air the wheels spin free and the engine races.
      var rate = 0.7 + pace * 0.35 + (d.air ? 0.22 : 0) + (d.boosting ? 0.12 : 0) + Math.sin(now * 1.7) * 0.015;
      set('idle', 0.42 - work * 0.2, 0.85 + pace * 0.5);
      set('rev', 0.1 + work * 0.24 + (d.boosting ? 0.16 : 0) + d.trucks * 0.015, rate, 1500 + work * 2500 + (d.boosting ? 3000 : 0));
      ['road', 'dirt', 'snow'].forEach(function (n) {
        set(n, n === s.roll && !d.air && !d.ford ? s.gain * Math.min(1.3, pace) : 0, s.rate * (0.75 + pace * 0.25), s.cut);
      });
      set('river', d.ford ? 0.8 : 0);
      set('wind', env.surface === 'snow' ? 0.4 : env.cliff ? 0.35 : env.surface === 'sand' ? 0.25 : 0.1);
      if (d.ford && !wasWet) play('splash1', 0.6);
      wasWet = d.ford;
      if (d.mud && now - lastMud > 0.24) { lastMud = now; play('mud' + (1 + Math.floor(Math.random() * 3)), 0.4); }

      // A hard swerve skids. Flicking back the other way skids louder.
      var way = Math.abs(d.vy) > (s.slip || 215) ? (d.vy > 0 ? 1 : -1) : 0;
      if (way && way !== lastWay && !d.air && !d.ford && !d.mud && now - lastSkid > 0.3) {
        var flick = lastWay && now - wayAt < 0.6;
        play(pick(s.skid), s.skidGain * (flick ? 1.5 : 0.8) * (d.boosting ? 1.3 : 1), 1, s.skidCut);
        lastSkid = now;
      }
      if (way) { lastWay = way; wayAt = now; } else if (now - wayAt > 0.6) lastWay = 0;
    }
  };
})();
