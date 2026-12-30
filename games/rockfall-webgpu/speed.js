// The speed test: one fixed view of a mountain, with more and more pieces kept in the air, first in one renderer and then
// the other. A canvas can only ever be one or the other, so it reloads in between and keeps the first results.
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); }, asked = new URLSearchParams(location.search).get('run');
  var COUNTS = [0, 8000, 32000, 131072], WARM = 1.5, TIME = 4, RATIO = Math.min(1.5, window.devicePixelRatio || 1), KEY = 'rockfallgpu-speed';
  var SIM = window.ROCKFALL, NAMES = { webgl: 'WebGL', webgpu: 'WebGPU' };
  function kept() { try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function keep(v) { try { sessionStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} }

  function table() {
    var got = kept(), rows = [['Pieces', 'WebGL', 'WebGPU']];
    if (!got.webgl && !got.webgpu) return;
    COUNTS.forEach(function (n, i) {
      rows.push([n.toLocaleString('en-US')].concat(['webgl', 'webgpu'].map(function (k) { var r = got[k]; return !r ? '–' : typeof r === 'string' ? r : r[i].fps.toFixed(r[i].fps < 10 ? 1 : 0) + ' fps, ' + r[i].ms.toFixed(1) + ' ms'; })));
    });
    $('table').textContent = ''; rows.forEach(function (r, i) { var tr = $('table').appendChild(document.createElement('tr')); r.forEach(function (c) { tr.appendChild(document.createElement(i ? 'td' : 'th')).textContent = c; }); });
    $('table').hidden = false; $('copy').hidden = false;
    $('said').textContent = 'fps is frames a second, and more is better. It stops at your screen’s top speed. ms is the page’s own work each frame, and less is better.';
    $('copy').onclick = function () {
      var words = 'Rockfall speed test (' + innerWidth + '×' + innerHeight + ' at ' + RATIO + ')\n' + navigator.userAgent + '\n' + rows.map(function (r) { return r.join(' | '); }).join('\n');
      navigator.clipboard.writeText(words).then(function () { $('copy').textContent = 'Copied!'; });
    };
  }

  function other(name) {
    var got = kept();
    if (name === 'webgl' && !got.webgpu) location.search = '?run=webgpu'; else location.search = '?run=done';
  }
  function fail(name, why) { var got = kept(); got[name] = why; keep(got); other(name); }

  function run(name) {
    var D = window.ROCKFALL_DRAW.create($('view'), {});
    if (!D) return fail(name, 'not here');
    var id = SIM.ORDER[0], s = SIM.create(id), results = [], step = 0, age = 0, again = 0, last = 0, n = 0, time = 0, work = 0, colors = D.colors;
    D.map(id); D.reset(); document.body.classList.add('running');
    // A fresh lot, thrown up in front of the camera from a spread of places, so they're all moving for the whole measure
    function throwUp(count) {
      var g = SIM.ground(id);
      for (var i = 0; i < 16 && count; i++) {
        var x = -45 + (i % 4) * 30, z = 30 + Math.floor(i / 4) * 25;
        D.pieces.add(window.ROCKFALL_PIECES.burst(Math.floor(count / 16), x, SIM.height(g, x, z), z, 0, 0, colors[i % colors.length]));
      }
    }
    function frame(now) {
      var real = last ? (now - last) / 1000 : 1 / 60, dt = Math.min(0.1, real); last = now; age += real; again -= real;
      var count = COUNTS[step];
      $('said').textContent = NAMES[name] + ' · ' + count.toLocaleString('en-US') + ' pieces';
      if (again <= 0) { D.pieces.clear(); throwUp(count); again = 1.5; }
      var t = performance.now();
      D.tick(s, dt, true);
      D.draw(s, { watch: true, w: innerWidth, h: innerHeight, ratio: RATIO, dt: dt, ghosts: [] });
      t = performance.now() - t;
      if (age > WARM) { n++; time += real; work += t; }
      if (age > WARM + TIME) {
        results.push({ fps: n / time, ms: work / n }); step++; age = n = time = work = again = 0;
        if (step === COUNTS.length) { var got = kept(); got[name] = results; keep(got); return other(name); }
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  $('run').addEventListener('click', function () { keep({}); location.search = '?run=webgl'; });
  if (asked === 'webgl') run('webgl');
  else if (asked === 'webgpu') {
    if (!navigator.gpu) fail('webgpu', 'not here');
    else navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }).then(function (a) { return a.requestDevice(); }).then(function (d) { window.ROCKFALL_GPU_DEVICE = d; run('webgpu'); }).catch(function () { fail('webgpu', 'not here'); });
  } else table();
})();
