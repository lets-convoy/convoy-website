// Every sound here is made on the spot: wind, boots in snow, and the engine.
//   WINTER_SOUND.wake()  after a press. .set(on), .step(e), .thud(hard), .door(), .frame(sim, snowing, playing)
window.WINTER_SOUND = (function () {
  'use strict';
  var S = { on: true, wake: wake, rest: rest, set: set, step: step, thud: thud, door: door, creak: creak, chop: chop, dig: dig, splash: splash, crackle: crackle, whirr: whirr, chime: chime, horn: horn, frame: frame }, ctx = null, out, hiss, wind, windTone, engine, engineTone, low, high;
  function wake() {
    if (!S.on) return; try {
      if (!ctx) {
        var A = window.AudioContext || window.webkitAudioContext; if (!A) return; ctx = new A(); out = ctx.createGain(); out.gain.value = 0.7; out.connect(ctx.destination);
        hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); var d = hiss.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        var n = ctx.createBufferSource(); n.buffer = hiss; n.loop = true; windTone = ctx.createBiquadFilter(); windTone.type = 'bandpass'; windTone.frequency.value = 320; windTone.Q.value = 0.8; wind = ctx.createGain(); wind.gain.value = 0; n.connect(windTone); windTone.connect(wind); wind.connect(out); n.start();
        engine = ctx.createGain(); engine.gain.value = 0; engineTone = ctx.createBiquadFilter(); engineTone.type = 'lowpass'; engineTone.frequency.value = 300; low = ctx.createOscillator(); low.type = 'sawtooth'; high = ctx.createOscillator(); high.type = 'square'; var h = ctx.createGain(); h.gain.value = 0.3; low.connect(engineTone); high.connect(h); h.connect(engineTone); engineTone.connect(engine); engine.connect(out); low.start(); high.start();
      } if (ctx.state === 'suspended') ctx.resume();
    } catch (e) { ctx = null; }
  }
  function rest() { if (ctx) { wind.gain.setTargetAtTime(0, ctx.currentTime, 0.2); engine.gain.setTargetAtTime(0, ctx.currentTime, 0.2); } }
  function set(on) { S.on = on; if (on) wake(); if (ctx) out.gain.setTargetAtTime(on ? 0.7 : 0, ctx.currentTime, 0.05); }
  function burst(tone, q, loud, long, late) { if (!ctx || !S.on) return; var t = ctx.currentTime + (late || 0), n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); n.buffer = hiss; f.type = 'bandpass'; f.frequency.setValueAtTime(tone, t); f.frequency.exponentialRampToValueAtTime(tone * 0.6, t + long); f.Q.value = q; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(loud, t + long * 0.25); g.gain.exponentialRampToValueAtTime(0.0008, t + long); n.connect(f); f.connect(g); g.connect(out); n.start(t, Math.random() * 1.5, long + 0.05); }
  function step(e) { if (e.deep < 0.03) return burst(260 + Math.random() * 80, 0.8, 0.12, 0.1); if (e.sink > 0.35) { burst(520 + Math.random() * 120, 0.6, 0.2, 0.42); burst(1500, 0.8, 0.05, 0.3, 0.08); return; } for (var i = 0; i < 3; i++) burst((e.shoes ? 900 : 1700) + Math.random() * 900, 1.6, 0.11, 0.07, i * 0.035); }
  function thud(hard) { burst(110, 0.7, Math.min(0.9, 0.2 + hard * 0.06), 0.25); }
  function chop(k) { k = k === undefined ? 1 : k; burst(420, 1.2, 0.5 * k, 0.09); burst(1400, 1.6, 0.2 * k, 0.05, 0.01); } function dig(snow) { burst(snow ? 900 : 500, 0.5, 0.25, 0.3); } function splash() { burst(700, 0.7, 0.3, 0.35); burst(1800, 1, 0.12, 0.25, 0.05); } function crackle(near) { burst(1500 + Math.random() * 1800, 3, 0.10 * near * (0.4 + Math.random()), 0.03); if (Math.random() < 0.3) burst(500, 1.5, 0.08 * near, 0.09, 0.04); } function whirr(k) { burst(1100 + Math.random() * 500, 0.5, 0.12 * k, 0.16); }
  function chime(up) { if (!ctx || !S.on) return; [0, 1].forEach(function (i) { var t = ctx.currentTime + i * 0.13, o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = (up ? [392, 523] : [330, 262])[i]; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.13, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.4); o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.45); }); }
  // Two short beeps from a truck
  function horn() { if (!ctx || !S.on) return; [0, 0.22].forEach(function (late) { [349, 440].forEach(function (f) { var t = ctx.currentTime + late, o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.035, t + 0.02); g.gain.setValueAtTime(0.035, t + 0.12); g.gain.linearRampToValueAtTime(0.0001, t + 0.16); o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.18); }); }); }
  function creak(d) { var k = Math.max(0, 1 - d / 25); burst(320, 9, 0.12 * k, 0.16); burst(410, 9, 0.1 * k, 0.18, 0.12); burst(160, 1.2, 0.18 * k, 0.12, 0.3); }
  function door() { burst(180, 1, 0.25, 0.09); burst(900, 2, 0.08, 0.05, 0.03); }
  function frame(sim, snowing, playing) {
    if (!ctx || !S.on || !playing) return; var t = ctx.currentTime, gust = 0.5 + 0.5 * Math.sin(t * 0.37) * Math.sin(t * 0.23 + 1), ride = sim.me.riding, k = sim.truck; wind.gain.setTargetAtTime((0.035 + gust * 0.05 + snowing * 0.12) * (ride ? 0.4 : 1), t, 0.4); windTone.frequency.setTargetAtTime(260 + gust * 260 + snowing * 160, t, 0.5);
    var rev = ride ? 34 + Math.abs(k.v) * 3.1 % 46 + (k.gas ? 14 : 0) + (k.spin ? 30 : 0) : 34; low.frequency.setTargetAtTime(rev, t, 0.08); high.frequency.setTargetAtTime(rev * 1.5, t, 0.08); engineTone.frequency.setTargetAtTime(170 + (k.gas ? 260 : 0) + Math.abs(k.v) * 14, t, 0.1); engine.gain.setTargetAtTime(ride ? 0.10 + (k.gas ? 0.07 : 0) : 0, t, 0.15);
  }
  return S;
})();
