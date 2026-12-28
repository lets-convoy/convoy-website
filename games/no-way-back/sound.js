// The game's sound, heard from the driver's seat. It plays Convoy's recordings from ../../assets/sounds.js,
// which only loads once someone plays. The whistle, hiss, ticking, horns and elk are made here.
window.HOT_SOUND = (function () {
  'use strict';
  var KEY = 'hot-seat-muted', ctx = null, master, cab, loops = {}, shots = {}, noise = null, whistle, hiss, rumble, asked = false, muted = false;
  // The new engine sounds, one engine per truck (engine-sound.js). Until they've loaded, or if they can't, the old recordings play.
  // NEW is what a player who has never chosen hears. Set it to false to make the old ones the default.
  var NEW = true, CHOICE = 'no-way-back-engines', chosen = '', files = {}, sets = {}, motors = [], first = 'rust';
  var PARTS = ['idle', 'mid', 'pull', 'coast'], EARSHOT = 70, LEVEL = 0.34;
  try { chosen = localStorage.getItem(CHOICE) || ''; } catch (e) {}
  var last = {}, spool = 0, tick = 0, driving = '';
  try { muted = localStorage.getItem(KEY) === '1'; } catch (e) {}
  var WANT = ['idle', 'rev', 'dirt', 'snow', 'river', 'wind', 'skid', 'rock1', 'rock2', 'metal1', 'metal2', 'thud1', 'thud2', 'wood2', 'spring', 'lock', 'mud1', 'mud2', 'mud3', 'splash1', 'splash2'];
  // How high each engine runs, and its horn.
  var TRUCKS = {
    rust: { pitch: 1.14, horn: [415, 523], engine: 'four', tone: 1.04 }, slate: { pitch: 0.94, horn: [294, 370], engine: 'v8', tone: 1.03 }, ochre: { pitch: 0.82, horn: [233, 294], engine: 'v8', tone: 0.93 },
    mist: { pitch: 1.04, horn: [370, 466], engine: 'four', tone: 0.96 }, sage: { pitch: 0.89, horn: [330, 415], engine: 'v8', tone: 0.98 }
  };
  // Which tire loop each ground plays, how loud, how fast, and how much of the top comes through.
  var GROUNDS = {
    gravel: { loop: 'dirt', gain: 0.24, rate: 1, cut: 5000 }, rough: { loop: 'dirt', gain: 0.32, rate: 0.82, cut: 4000 },
    sand: { loop: 'dirt', gain: 0.27, rate: 0.72, cut: 1500 }, mud: { loop: 'dirt', gain: 0.3, rate: 0.5, cut: 1000 },
    wood: { loop: 'dirt', gain: 0.36, rate: 0.55, cut: 850 },
    snow: { loop: 'snow', gain: 0.26, rate: 1, cut: 4500 }, ice: { loop: 'snow', gain: 0.17, rate: 1.35, cut: 8000 },
    scree: { loop: 'dirt', gain: 0.34, rate: 1.22, cut: 7500 }, powder: { loop: 'snow', gain: 0.36, rate: 0.62, cut: 2200 }, deep: { loop: 'river', gain: 0.5, rate: 0.85, cut: 3600 },
    water: { loop: 'river', gain: 0.34, rate: 1.1, cut: 6000 }
  };

  function num(v, top) { v = +v; return v > 0 ? Math.min(v, top === undefined ? 1 : top) : 0; }
  function truck(name) { return TRUCKS.hasOwnProperty(name) ? TRUCKS[name] : TRUCKS.rust; }
  function ease(param, value, time) { param.setTargetAtTime(value, ctx.currentTime, time || 0.1); }
  function node(type, settings) { var n = ctx[type](); for (var k in settings) n[k].value = settings[k]; return n; }
  function chain() { for (var i = 1; i < arguments.length; i++) arguments[i - 1].connect(arguments[i]); }

  function wake() {
    if (!ctx) {
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = node('createGain', { gain: muted ? 0 : 1 });
        var limit = node('createDynamicsCompressor', { threshold: -14, ratio: 6 });
        chain(master, limit, ceiling(), window.CONVOY_MUSIC ? CONVOY_MUSIC.effects(ctx) : ctx.destination);
        // The engine is on the other side of the firewall.
        cab = node('createBiquadFilter', { frequency: 700 }); cab.connect(master);
        noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
        var d = noise.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        var turbo = node('createOscillator', { frequency: 1400 }), turboGain = node('createGain', { gain: 0 });
        chain(turbo, turboGain, master); turbo.start(); whistle = { pitch: turbo.frequency, gain: turboGain.gain };
        var steam = ctx.createBufferSource(), high = node('createBiquadFilter', { frequency: 3800 }), steamGain = node('createGain', { gain: 0 });
        steam.buffer = noise; steam.loop = true; high.type = 'highpass'; chain(steam, high, steamGain, master); steam.start(); hiss = steamGain.gain;
        // The road coming apart behind you: the same noise, very low
        var under = ctx.createBufferSource(), deep = node('createBiquadFilter', { frequency: 130 }), underGain = node('createGain', { gain: 0 });
        under.buffer = noise; under.loop = true; under.playbackRate.value = 0.5; deep.type = 'lowpass'; chain(under, deep, underGain, master); under.start(); rumble = underGain.gain;
      } catch (e) { ctx = null; return; }
    }
    if (ctx.state !== 'running') { var r = ctx.resume(); if (r && r.catch) r.catch(function () {}); }
    load(); fetchSets();
  }
  // The compressor still lets a pile-up through too loud, so the very tops are rounded off. Anything quieter is left as it is.
  function ceiling() {
    var shaper = ctx.createWaveShaper(), curve = new Float32Array(1025);
    for (var i = 0; i < curve.length; i++) {
      var x = i / 512 - 1, a = Math.abs(x);
      curve[i] = a < 0.75 ? x : (x < 0 ? -1 : 1) * (0.75 + 0.22 * Math.tanh((a - 0.75) / 0.22));
    }
    shaper.curve = curve;
    return shaper;
  }
  function load() {
    if (asked) return;
    asked = true;
    var s = document.createElement('script');
    s.src = '../../assets/sounds.js';
    s.onload = function () {
      var all = window.CONVOY_SOUNDS; window.CONVOY_SOUNDS = null;
      WANT.forEach(function (name) {
        try {
          var text = atob(all[name][1]), length = all[name][0], bytes = new Uint8Array(text.length);
          for (var i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
          var p = ctx.decodeAudioData(bytes.buffer, function (buffer) {
            if (!length) { shots[name] = buffer; return; }
            if (name === 'idle' || name === 'rev') loop(name, name, buffer, length, cab);
            else loop(name, name, buffer, length, master);
            if (name === 'rev') loop('other', name, buffer, length, master); // Another truck's engine, somewhere outside.
          }, function () {});
          if (p && p.catch) p.catch(function () {});
        } catch (e) {} // One bad recording shouldn't take the rest with it.
      });
    };
    s.onerror = function () { asked = false; s.remove(); };
    document.head.appendChild(s);
  }
  // ---------- The new engines ----------

  function modern() { return !!window.createEngineSound && (chosen ? chosen === 'new' : NEW); }
  // Four files for each kind of engine: the kind this player drives first, then the other. The files can come before the first tap, but
  // turning them into sound has to wait for it. Nothing is fetched while muted, or for someone who picked the old engines.
  function fetchSets() {
    if (!modern() || muted || !window.fetch || location.protocol === 'file:') return; // Straight from a folder, browsers won't fetch: the old engines play
    var mine = truck(first).engine, one = files[mine] || (files[mine] = get(mine));
    one.then(function () { var other = mine === 'v8' ? 'four' : 'v8'; if (modern() && !muted && !files[other]) files[other] = get(other); });
    if (ctx) Object.keys(files).forEach(decode);
  }
  function get(kind) {
    return Promise.all(PARTS.map(function (part) {
      return fetch('sounds/' + kind + '-' + part + '.mp3').then(function (r) { if (!r.ok) throw new Error('missing'); return r.arrayBuffer(); });
    })).then(function (list) { files[kind].list = list; if (ctx) decode(kind); }, function () { setTimeout(function () { delete files[kind]; }, 20000); }); // Try again at a later tap
  }
  function decode(kind) {
    var f = files[kind], left = PARTS.length, set = {}; if (!f || !f.list || f.busy) return; f.busy = true;
    PARTS.forEach(function (part, i) {
      var p = ctx.decodeAudioData(f.list[i], function (buffer) { set[part] = buffer; if (buffer.duration >= 4.15 && !--left) { sets[kind] = set; f.list = []; } }, function () {}); // Shorter than its loop would click
      if (p && p.catch) p.catch(function () {});
    });
  }
  function silence(i) { var m = motors[i]; if (m) { m.engine.stop(); setTimeout(function () { m.out.disconnect(); }, 400); motors[i] = null; } }
  // cars: every truck in the race, as { truck, own, gas, brake, push, air, speed, gap: metres away, side }. Leave out any that are gone.
  // Says which it played: { own: true, near: true }, so the old recordings can cover for the rest.
  function engines(cars, dt) {
    var done = { own: false, near: true }, nearest = Infinity;
    for (var i = 0; i < Math.max(motors.length, cars.length); i++) {
      var c = cars[i], m = motors[i], t = c && truck(c.truck), set = t && sets[t.engine], close = c ? c.own ? 1 : Math.max(0, 1 - c.gap / EARSHOT) : 0;
      if (c && !c.own && close > 0 && c.gap < nearest) { nearest = c.gap; done.near = !!set && modern(); }
      if (!modern() || !set || close <= 0) { silence(i); continue; }
      if (m && (m.truck !== c.truck || m.own !== c.own)) { silence(i); m = null; }
      if (!m) {
        // Your own is heard through the firewall, which engine-sound.js does. The others are outside, so duller with distance and off to one side
        var out = c.own ? node('createGain', {}) : node('createBiquadFilter', { frequency: 500 }), pan = c.own ? null : panner(0);
        if (pan) chain(out, pan, master); else out.connect(master);
        m = motors[i] = { truck: c.truck, own: c.own, out: out, pan: pan, engine: window.createEngineSound(ctx, out, set, { engine: t.engine, pitch: t.tone, gain: 0, cab: c.own, offset: (i * 0.37 + 0.1) % 1, cheap: !c.own }) };
      }
      m.engine.setGain(LEVEL * (c.own ? 1 : close * close * 0.8));
      if (!c.own) { ease(m.out.frequency, 450 + close * close * 1500); if (m.pan) ease(m.pan.pan, Math.max(-1, Math.min(1, Number(c.side) || 0))); }
      m.engine.frame(c.gas ? 1 : 0, !!c.brake, num(c.speed, 1.7), dt, !!c.air, !!c.push);
      if (c.own) done.own = true;
    }
    return done;
  }

  // Which side a sound comes from: -1 is hard left, 1 is hard right. An old browser without it plays everything in the middle.
  function panner(side) { return ctx.createStereoPanner ? node('createStereoPanner', { pan: side }) : null; }
  // Everything `make` plays comes from that side
  var to = null;
  function from(side, make) { side = Number(side) || 0; var p = side ? panner(Math.max(-1, Math.min(1, side))) : null; if (p) { p.connect(master); to = p; } try { make(); } finally { to = null; } }
  // Each recording has a little spare at both ends, so the loop is taken from inside it and the join can't be heard.
  function loop(key, name, buffer, length, into) {
    var src = ctx.createBufferSource(), low = node('createBiquadFilter', { frequency: key === 'other' ? 500 : 9000 }), gain = node('createGain', { gain: 0 }), pan = key === 'other' ? panner(0) : null;
    src.buffer = buffer; src.loop = true; src.loopStart = 0.12; src.loopEnd = 0.12 + length;
    if (pan) chain(src, low, gain, pan, into); else chain(src, low, gain, into); src.start(0, 0.12 + Math.random() * length);
    loops[key] = { gain: gain.gain, rate: src.playbackRate, cut: low.frequency, pan: pan && pan.pan };
  }
  function set(key, gain, rate, cut) {
    var l = loops[key]; if (!l) return;
    ease(l.gain, gain); if (rate) ease(l.rate, rate); if (cut) ease(l.cut, cut);
  }

  // `rest` keeps the same sound from piling up on itself.
  function may(key, rest) {
    if (!ctx || ctx.currentTime - (key in last ? last[key] : -99) < rest) return false;
    last[key] = ctx.currentTime; return true;
  }
  function play(name, volume, rate, wait) {
    if (!ctx || !shots[name]) return;
    var src = ctx.createBufferSource(), gain = node('createGain', { gain: volume });
    src.buffer = shots[name]; src.playbackRate.value = (rate || 1) * (0.93 + Math.random() * 0.14);
    chain(src, gain, to || master); src.start(ctx.currentTime + (wait || 0));
  }
  function burst(volume, length, cut, wait) {
    var src = ctx.createBufferSource(), band = node('createBiquadFilter', { frequency: cut, Q: 1.2 }), gain = ctx.createGain(), t = ctx.currentTime + (wait || 0);
    src.buffer = noise; band.type = 'bandpass';
    gain.gain.setValueAtTime(volume, t); gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    chain(src, band, gain, to || master); src.start(t, Math.random() * (2 - Math.min(1.9, length))); src.stop(t + length + 0.02);
  }
  // Reedy notes held together, for horns and tunes.
  function horn(notes, wait, length, volume, type) {
    var gain = ctx.createGain(), t = ctx.currentTime + wait;
    gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(volume, t + 0.008);
    gain.gain.setValueAtTime(volume, t + length * 0.78); gain.gain.linearRampToValueAtTime(0, t + length);
    gain.connect(to || master);
    notes.forEach(function (f) { var o = node('createOscillator', { frequency: f }); o.type = type || 'sawtooth'; o.connect(gain); o.start(t); o.stop(t + length + 0.01); });
  }
  function tune(steps, gap, volume, wait, type) {
    steps.forEach(function (notes, i) { horn(notes, (wait || 0) + i * gap, i === steps.length - 1 ? gap * 3.5 : gap * 0.85, volume, type); });
  }

  function frame(o, dt) {
    if (!ctx || !o) return;
    dt = num(dt, 0.1);
    var speed = num(o.speed, 1.4), heat = num(o.heat), slip = num(o.slip), near = num(o.near), air = !!o.air, boiling = !!o.boiling;
    var push = !!o.push && !boiling, pitch = truck(o.truck).pitch;
    var ground = GROUNDS.hasOwnProperty(o.ground) ? GROUNDS[o.ground] : GROUNDS.gravel;
    // A new seat has its own turbo, not the last one's.
    if (o.truck !== driving) { driving = o.truck; spool = 0; }
    else if (!push && spool > 0.6) { spool = 0.3; burst(0.07, 0.3, 2600); }
    spool = push ? Math.min(1, spool + dt * 1.4) : Math.max(0, spool - dt * 3);

    var rate = pitch * (0.68 + speed * 0.5 + (push ? 0.2 : 0) + (air ? 0.22 : 0) - (boiling ? 0.1 : 0));
    ease(cab.frequency, push ? 1500 + spool * 1900 : 650 + speed * 300, 0.15);
    var fresh = engines(o.cars || [], dt);
    set('idle', fresh.own ? 0 : (0.26 - Math.min(1, speed) * 0.16) * (push ? 0.7 : 1), pitch * (0.88 + speed * 0.4));
    set('rev', fresh.own ? 0 : 0.07 + speed * 0.09 + (push ? 0.22 : 0), rate);
    ease(whistle.pitch, (1300 + spool * 1500 + speed * 500) * (0.7 + pitch * 0.3), 0.12);
    ease(whistle.gain, spool * spool * 0.018, 0.08);

    var roll = air ? 0 : ground.gain * Math.min(1.2, speed * 1.3);
    set('dirt', ground.loop === 'dirt' ? roll : 0, ground.rate * (0.72 + speed * 0.3), ground.cut);
    set('snow', ground.loop === 'snow' ? roll : 0, ground.rate * (0.72 + speed * 0.3), ground.cut);
    set('river', ground.loop === 'river' ? roll : 0, ground.rate * (0.8 + speed * 0.2), ground.cut);
    set('wind', 0.025 + speed * speed * 0.06 + num(o.wind) * 0.1 + (air ? 0.05 : 0), 0.9 + speed * 0.15);
    set('other', o.cars && fresh.near ? 0 : near * near * 0.19, 0.75 + near * 0.3); if (loops.other && loops.other.pan) ease(loops.other.pan, Math.max(-1, Math.min(1, Number(o.side) || 0)), 0.1);

    if (!air && speed > 0.15) {
      if (o.ground === 'mud' && may('squelch', 0.26)) play('mud' + (1 + Math.floor(Math.random() * 3)), 0.3);
      if (slip > 0.45 && o.ground !== 'water' && may('skid', 0.8)) {
        var soft = o.ground === 'snow' || o.ground === 'ice' || o.ground === 'mud' || o.ground === 'sand';
        play('skid', (0.12 + slip * 0.16) * (soft ? 0.6 : 1), soft ? 0.75 : 1);
      }
    }

    var shaking = num(o.rumble); ease(rumble, shaking * shaking * 0.9, 0.2);
    if (shaking > 0.45 && may('stones', 0.5)) play('rock1', shaking * 0.22, 0.6);

    // An engine close to boiling ticks faster and faster, and hisses.
    var over = boiling ? 1 : Math.max(0, (heat - 0.75) / 0.25);
    ease(hiss, over * over * (boiling ? 0.05 : 0.028));
    if (!over) tick = 0;
    else if ((tick -= dt) <= 0) { tick = 0.34 - over * 0.22 + Math.random() * 0.06; burst(0.16 + over * 0.12, 0.025, 2200 + Math.random() * 900); }
  }

  var api = {
    wake: wake,
    muted: function () { return muted; },
    mute: function (value) {
      muted = !!value;
      try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch (e) {}
      if (ctx) ease(master.gain, muted ? 0 : 1, 0.03);
      fetchSets();
    },
    // 'new' or 'old' engine sounds. Remembered once a player has chosen.
    engines: function (value) {
      if (value) { chosen = value === 'old' ? 'old' : 'new'; try { localStorage.setItem(CHOICE, chosen); } catch (e) {} if (!modern()) motors.forEach(function (_, i) { silence(i); }); fetchSets(); }
      return modern() ? 'new' : 'old';
    },
    // The menu says which truck is picked, so its engine loads first
    prepare: function (name) { first = name; fetchSets(); },
    quiet: function () {
      if (!ctx) return;
      spool = 0; tick = 0;
      Object.keys(loops).forEach(function (k) { ease(loops[k].gain, 0, 0.05); });
      motors.forEach(function (_, i) { silence(i); });
      ease(whistle.gain, 0, 0.05); ease(hiss, 0, 0.05); ease(rumble, 0, 0.05);
    },
    frame: frame,
    honk: function (name, side) { if (!may('honk', 0.4)) return; var n = truck(name).horn; from(side, function () { horn(n, 0, 0.13, 0.05); horn(n, 0.18, 0.24, 0.05); }); },
    hop: function () { if (!may('hop', 0.2)) return; burst(0.16, 0.14, 900); play('lock', 0.35, 1.3); play('thud1', 0.45, 1.25, 0.09); burst(0.5, 0.07, 220, 0.09); },
    bump: function (hard) { if (!may('bump', 0.18)) return; var h = num(hard); play('thud2', 0.15 + h * 0.4, 1.15 - h * 0.35); if (h > 0.55) play('metal1', h * 0.3, 0.9); },
    tumble: function (side) {
      if (!may('tumble', 1)) return;
      from(side, function () {
        play('metal2', 0.45, 0.85); play('thud1', 0.5, 0.65); play('rock1', 0.4, 0.8, 0.22); play('wood2', 0.35, 0.7, 0.4); play('metal1', 0.35, 0.7, 0.55); burst(0.5, 0.6, 500);
      });
    },
    // Ice cracking under a truck, and an old tower groaning as it comes down
    crack: function (near) { if (!may('crack', 0.5)) return; var n = num(near); burst(0.15 + n * 0.5, 0.05, 3200); burst(n * 0.4, 0.06, 2400, 0.16); burst(n * 0.35, 0.05, 2800, 0.3); play('rock1', 0.1 + n * 0.35, 1.5, 0.85); burst(0.15 + n * 0.45, 0.7, 700, 0.9); },
    creak: function (near) { if (!may('creak', 1)) return; var n = num(near); play('wood2', 0.15 + n * 0.4, 0.45); play('wood2', 0.15 + n * 0.4, 0.6, 0.7); play('metal1', n * 0.2, 0.5, 1.1); play('wood2', 0.2 + n * 0.45, 0.8, 1.6); burst(0.2 + n * 0.55, 1, 160, 2.3); play('wood2', 0.2 + n * 0.5, 0.55, 2.3); play('metal2', 0.1 + n * 0.35, 0.7, 2.35); },
    // A hillside letting go: pebbles first, then a rumble that grows until the big ones land
    slide: function (near) { if (!may('slide', 1)) return; var n = num(near); [0, 0.18, 0.4, 0.55, 0.9].forEach(function (d, i) { play('rock1', 0.08 + n * 0.2, 1.7 - i * 0.12, d); }); burst(0.1 + n * 0.35, 1.6, 120, 0.7); burst(0.2 + n * 0.55, 1.6, 170, 1.7); [1.2, 1.7, 2.05, 2.3, 2.6, 2.95, 3.5].forEach(function (d, i) { play(i % 2 ? 'rock2' : 'rock1', 0.12 + n * 0.42, 0.75 - (i % 3) * 0.1, d); }); play('thud1', 0.1 + n * 0.45, 0.45, 2.1); play('thud2', 0.1 + n * 0.45, 0.4, 2.6); },
    // Snow letting go: a thump as it cracks, then a long soft roar with no stones in it
    avalanche: function (near) { if (!may('slide', 1)) return; var n = num(near); play('thud2', 0.15 + n * 0.45, 0.4); burst(0.1 + n * 0.3, 1.4, 260, 0.25); burst(0.15 + n * 0.5, 2, 150, 0.8); burst(0.2 + n * 0.55, 1.8, 420, 1.5); burst(0.2 + n * 0.5, 1.6, 110, 2.1); play('thud1', 0.1 + n * 0.45, 0.35, 2.4); },
    fall: function (near) { if (!may('fall', 0.8)) return; var n = num(near); burst(n * 0.45, 0.09, 1900); burst(n * 0.35, 0.12, 1100, 0.12); burst(0.2 + n * 0.5, 1.1, 140, 0.15); play('rock1', 0.15 + n * 0.4, 0.55); play('thud1', 0.1 + n * 0.4, 0.5, 0.25); play('rock1', n * 0.3, 0.75, 0.5); },
    land: function (hard) { if (!may('land', 0.25)) return; var h = num(hard); play('thud1', 0.25 + h * 0.4, 0.85 - h * 0.2); play('spring', 0.08 + h * 0.14, 0.8); if (h > 0.6) play('metal1', h * 0.3, 0.8); },
    // Clipping a side-by-side: a crunch and a rush of air
    kick: function () { if (!may('kick', 0.3)) return; play('metal1', 0.3, 1.1); play('thud2', 0.3, 1); burst(0.3, 0.7, 1500, 0.05); },
    splash: function (side) { if (may('splash', 0.5)) from(side, function () { play(Math.random() < 0.5 ? 'splash1' : 'splash2', 0.45); }); },
    smash: function (side) { if (!may('smash', 0.3)) return; from(side, function () { play('wood2', 0.5, 0.95); play('thud1', 0.35, 1.1); play('wood2', 0.35, 1.35, 0.12); play('metal1', 0.22, 1.5, 0.22); burst(0.35, 0.2, 700); }); },
    flap: function () { if (!may('flap', 0.4)) return; burst(0.4, 0.12, 420); [0.16, 0.27, 0.38, 0.5].forEach(function (w) { burst(0.16, 0.06, 650, w); }); play('spring', 0.16, 1.2, 0.05); },
    hot: function () { if (may('hot', 1.2)) tune([[740], [740], [740]], 0.12, 0.035, 0, 'square'); },
    boil: function () { if (!may('boil', 1.5)) return; burst(0.45, 1.6, 4200); burst(0.3, 0.9, 1100); play('metal2', 0.3, 0.7); play('thud2', 0.35, 0.7); },
    cool: function () { if (may('cool', 1)) tune([[523], [784]], 0.11, 0.08, 0, 'triangle'); },
    count: function (n) { n = num(n, 9); if (!may('count' + n, 0.5)) return; if (n) horn([440], 0, 0.16, 0.05); else horn([622, 880], 0, 0.5, 0.045); },
    home: function (n) { if (!may('home', 0.3)) return; var up = Math.pow(1.122, num((n || 1) - 1, 5)); tune([[392 * up], [494 * up, 587 * up]], 0.13, 0.045); },
    won: function () { if (may('won', 2)) tune([[311, 392], [311, 392], [392, 494], [466, 622]], 0.16, 0.045); },
    lost: function () { if (may('lost', 2)) tune([[311, 392], [277, 349], [233, 294]], 0.26, 0.04); },
    // Waits for the winning tune to finish.
    best: function () { if (may('best', 2)) tune([[622], [784], [932], [1245]], 0.1, 0.08, 1.1, 'triangle'); },
    call: function () { if (!may('call', 0.3)) return; burst(0.22, 0.035, 2400); horn([1250], 0.045, 0.045, 0.02, 'square'); },
    elk: function () {
      if (!may('elk', 2.5)) return;
      var t = ctx.currentTime, o = ctx.createOscillator(), shake = node('createOscillator', { frequency: 7 }), depth = node('createGain', { gain: 18 });
      var low = node('createBiquadFilter', { frequency: 1700 }), gain = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(420, t); o.frequency.exponentialRampToValueAtTime(1150, t + 0.35); o.frequency.setValueAtTime(1150, t + 0.75); o.frequency.exponentialRampToValueAtTime(520, t + 1.2);
      gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(0.06, t + 0.2); gain.gain.setValueAtTime(0.06, t + 0.85); gain.gain.linearRampToValueAtTime(0, t + 1.25);
      chain(shake, depth, o.frequency); chain(o, low, gain, master); o.start(t); shake.start(t); o.stop(t + 1.3); shake.stop(t + 1.3);
    }
  };
  // Sound is an extra: whatever goes wrong in here, the game carries on. `broke` lets the test see it.
  Object.keys(api).forEach(function (name) {
    var f = api[name];
    api[name] = function () { try { return f.apply(null, arguments); } catch (e) { api.broke = name + ': ' + e.message; } };
  });
  return api;
})();
