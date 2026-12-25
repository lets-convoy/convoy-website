// All the sound is made here, so there's nothing to download. It starts after the first tap or key press.
window.POWDER_SOUND = (function () {
  'use strict';
  var ac = null, out = null, hiss = null, hissGain = null, hissFilter = null, muted = false;
  try { muted = localStorage.getItem('powder-day-mute') === '1'; } catch (e) {}

  function wake() {
    if (!ac) {
      var A = window.AudioContext || window.webkitAudioContext;
      if (!A) return;
      try {
        ac = new A(); out = ac.createGain(); out.gain.value = muted ? 0 : 0.6; out.connect(window.CONVOY_MUSIC ? CONVOY_MUSIC.effects(ac) : ac.destination);
        // Skis on snow: filtered noise, higher and louder with speed.
        var buffer = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = buffer.getChannelData(0), seed = 1;
        for (var i = 0; i < d.length; i++) { seed = (seed * 16807) % 2147483647; d[i] = seed / 1073741823 - 1; }
        hiss = ac.createBufferSource(); hiss.buffer = buffer; hiss.loop = true;
        hissFilter = ac.createBiquadFilter(); hissFilter.type = 'bandpass'; hissFilter.Q.value = 0.7;
        hissGain = ac.createGain(); hissGain.gain.value = 0;
        hiss.connect(hissFilter); hissFilter.connect(hissGain); hissGain.connect(out); hiss.start();
      } catch (e) { ac = null; return; }
    }
    if (ac.state === 'suspended') ac.resume();
  }
  function tone(freq, time, type, volume, to, delay) {
    if (!ac || muted) return;
    var o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + (delay || 0);
    o.type = type || 'triangle'; o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + time);
    g.gain.setValueAtTime(volume || 0.2, t); g.gain.exponentialRampToValueAtTime(0.001, t + time);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + time + 0.02);
  }
  // An electric guitar, in the key of the song. `slide` bends it down, for a crash.
  var bite = null, NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  function guitar(step, time, volume, slide) {
    if (!ac || muted) return;
    if (!bite) { bite = new Float32Array(513); for (var i = 0; i < 513; i++) bite[i] = Math.tanh((i / 256 - 1) * 9); }
    var key = NOTES.indexOf(window.CONVOY_MUSIC && CONVOY_MUSIC.key ? CONVOY_MUSIC.key() : ''), t = ac.currentTime;
    var low = 82.41 * Math.pow(2, (((key < 0 ? 4 : key) - 4 + 12) % 12 + step) / 12); // From the lowest string up.
    var pick = ac.createGain(), drive = ac.createWaveShaper(), box = ac.createBiquadFilter(), g = ac.createGain();
    drive.curve = bite; box.type = 'lowpass'; box.frequency.setValueAtTime(4200, t); box.frequency.exponentialRampToValueAtTime(1400, t + time);
    pick.gain.setValueAtTime(0.0001, t); pick.gain.linearRampToValueAtTime(0.5, t + 0.006); pick.gain.exponentialRampToValueAtTime(0.12, t + time);
    g.gain.setValueAtTime(volume, t); g.gain.setValueAtTime(volume, t + time * 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + time);
    // A power chord: the note, its fifth and the note above, each played by two strings a hair apart.
    [1, 1.5, 2].forEach(function (n) { [-5, 5].forEach(function (cents) {
      var o = ac.createOscillator(); o.type = 'sawtooth'; o.detune.value = cents; o.frequency.setValueAtTime(low * n, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(low * n * 0.4, t + time);
      o.connect(pick); o.start(t); o.stop(t + time + 0.02);
    }); });
    pick.connect(drive); drive.connect(box); box.connect(g); g.connect(out);
  }
  return {
    wake: wake,
    muted: function () { return muted; },
    mute: function (on) { muted = on; try { localStorage.setItem('powder-day-mute', on ? '1' : '0'); } catch (e) {} if (out) out.gain.value = on ? 0 : 0.6; },
    skis: function (speed, grip) {
      if (!hissGain) return;
      hissGain.gain.setTargetAtTime(speed ? Math.min(0.22, speed * 0.008) : 0, ac.currentTime, 0.08);
      hissFilter.frequency.setTargetAtTime((grip ? 2600 : 500) + speed * 60, ac.currentTime, 0.08);
    },
    jump: function () { tone(260, 0.18, 'sine', 0.18, 520); },
    land: function () { tone(140, 0.12, 'sine', 0.25, 70); },
    // Longer and higher with every trick in the row.
    trick: function (mult) { guitar([0, 0, 5, 7][Math.max(1, Math.min(3, Math.round(mult)))], 0.6 + mult * 0.25, 0.16); tone(440 * Math.pow(1.19, (mult - 1) * 2), 0.14, 'triangle', 0.16); tone(660 * Math.pow(1.19, (mult - 1) * 2), 0.18, 'triangle', 0.12, 0, 0.07); },
    bank: function () { [523, 659, 784].forEach(function (f, i) { tone(f, 0.16, 'triangle', 0.14, 0, i * 0.07); }); },
    crash: function () { guitar(0, 1.1, 0.2, true); tone(180, 0.35, 'sawtooth', 0.2, 50); tone(90, 0.3, 'square', 0.14, 40, 0.08); },
    count: function (go) { tone(go ? 880 : 440, go ? 0.3 : 0.12, 'square', 0.1); },
    place: function () { tone(330, 0.08, 'triangle', 0.2); },
    no: function () { tone(150, 0.15, 'square', 0.12); }
  };
})();
