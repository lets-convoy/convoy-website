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
        ac = new A(); out = ac.createGain(); out.gain.value = muted ? 0 : 0.6; out.connect(ac.destination);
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
    trick: function (mult) { tone(440 * Math.pow(1.19, (mult - 1) * 2), 0.14, 'triangle', 0.16); tone(660 * Math.pow(1.19, (mult - 1) * 2), 0.18, 'triangle', 0.12, 0, 0.07); },
    bank: function () { [523, 659, 784].forEach(function (f, i) { tone(f, 0.16, 'triangle', 0.14, 0, i * 0.07); }); },
    crash: function () { tone(180, 0.35, 'sawtooth', 0.2, 50); tone(90, 0.3, 'square', 0.14, 40, 0.08); },
    wake_bear: function () { tone(95, 0.7, 'sawtooth', 0.3, 60); tone(130, 0.5, 'sawtooth', 0.22, 80, 0.45); },
    caught: function () { tone(110, 0.6, 'sawtooth', 0.35, 45); [392, 330, 262].forEach(function (f, i) { tone(f, 0.22, 'triangle', 0.16, 0, 0.3 + i * 0.18); }); },
    count: function (go) { tone(go ? 880 : 440, go ? 0.3 : 0.12, 'square', 0.1); },
    place: function () { tone(330, 0.08, 'triangle', 0.2); },
    no: function () { tone(150, 0.15, 'square', 0.12); }
  };
})();
