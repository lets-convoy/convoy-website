// Picks what to draw with, then starts the game, and keeps the numbers in the corner.
//   ?draw=webgpu, webgl2 or webgl      ?pieces=0, 200, 1000 or 4000
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); }, asked = new URLSearchParams(location.search);
  var NAMES = { webgpu: 'WebGPU', webgl2: 'WebGL 2', webgl: 'WebGL' }, draw = NAMES.hasOwnProperty(asked.get('draw')) ? asked.get('draw') : 'webgpu', each = asked.has('pieces') ? Math.max(0, Math.min(4000, +asked.get('pieces') | 0)) : 1000;
  window.ROCKFALL_PIECES_EACH = each;

  // The numbers. Every frame callback is timed, which is the page's own share of the work, not the graphics chip's
  var raf = window.requestAnimationFrame.bind(window), work = 0, frames = 0, since = 0, spent = 0, stamp = -1;
  window.requestAnimationFrame = function (fn) {
    return raf(function (now) {
      var t = performance.now(); fn(now); spent += performance.now() - t;
      if (now === stamp) return; stamp = now; frames++;
      if (!since) since = now;
      if (now - since >= 500) { show(frames / (now - since) * 1000, spent / frames); since = now; frames = 0; spent = 0; }
    });
  };
  function show(fps, ms) {
    var D = window.ROCKFALL_PIECES_OUT;
    $('m-speed').textContent = fps.toFixed(fps < 10 ? 1 : 0) + ' fps · ' + ms.toFixed(1) + ' ms' + (D ? ' · ' + D().toLocaleString('en-US') + ' pieces' : '');
  }

  function go() {
    $('meter').hidden = false;
    $('m-draw').textContent = NAMES[draw];
    window.ROCKFALL_WEBGL2 = draw === 'webgl2';
    [].forEach.call(document.querySelectorAll('#meter button'), function (b) {
      b.setAttribute('aria-pressed', b.dataset.draw === draw);
      b.addEventListener('click', function () { location.search = '?draw=' + b.dataset.draw + '&pieces=' + each; });
    });
    $('m-pieces').value = String(each);
    $('m-pieces').addEventListener('change', function () { location.search = '?draw=' + draw + '&pieces=' + this.value; });
    // Tap the box for the settings, and anywhere else to shut them
    document.addEventListener('pointerdown', function (e) { $('meter').classList.toggle('open', $('meter').contains(e.target)); }, true);
    var s = document.createElement('script'); s.src = 'game.js?v=1'; document.body.appendChild(s);
  }
  function fall(why) { draw = 'webgl'; $('m-note').textContent = why; $('m-note').hidden = false; go(); }

  if (draw === 'webgl') return go();
  if (draw === 'webgl2') return document.createElement('canvas').getContext('webgl2') ? go() : fall('This browser has no WebGL 2, so this is WebGL.');
  if (!navigator.gpu) return fall('This browser has no WebGPU, so this is WebGL.');
  navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }).then(function (a) {
    if (!a) return fall('WebGPU found no graphics chip it can use, so this is WebGL.');
    return a.requestDevice().then(function (device) {
      window.ROCKFALL_GPU_DEVICE = device;
      device.lost.then(function () { $('m-note').textContent = 'The graphics stopped. Reload the page.'; $('m-note').hidden = false; });
      go();
    });
  }).catch(function () { fall('WebGPU didn’t start, so this is WebGL.'); });
})();
