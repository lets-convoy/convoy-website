// The speed test: one fixed view of a mountain, with more and more pieces in the air, in one renderer after another. A screen only shows so many frames a second, so anything quick enough scores the same. What's compared is how
// many pieces each can move and draw before it falls behind. A canvas can only ever be one renderer, so it reloads in
// between and keeps the results so far.
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); }, asked = new URLSearchParams(location.search).get('run');
  var STEPS = [25000, 50000, 100000, 200000, 400000, 800000, 1600000, 2600000], HALVINGS = 3;
  // The most each is given. 2,600,000 is about all WebGPU will keep in one buffer. WebGL keeps its own copy in the page's
  // memory too, and falls behind long before this, so it's spared the room
  var CAPS = { webgl: 1600000, webgl2: 2600000, webgpu: 2600000 }, ORDER = ['webgl', 'webgl2', 'webgpu'];
  // Thrown high enough to be in the air for the whole of a measure
  var WARM = 0.6, TIME = 2, AIR = 25, KEEPING_UP = 0.92, RATIO = Math.min(1.5, window.devicePixelRatio || 1), KEY = 'rockfallgpu-speed-3';
  var SIM = window.ROCKFALL, P = window.ROCKFALL_PIECES, NAMES = { webgl: 'WebGL', webgl2: 'WebGL 2', webgpu: 'WebGPU' };
  function kept() { try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function keep(v) { try { sessionStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} }
  function num(n) { return n.toLocaleString('en-US'); }

  function table() {
    var got = kept(), rows = [['Pieces'].concat(ORDER.map(function (k) { return NAMES[k]; }))];
    if (!ORDER.some(function (k) { return got[k]; })) return;
    function cell(r) { return r ? r.every.toFixed(1) + ' / ' + r.work.toFixed(1) : '–'; }
    [0].concat(STEPS).forEach(function (n) {
      var row = ORDER.map(function (k) { return got[k] && got[k].steps && got[k].steps.filter(function (r) { return r.n === n; })[0]; });
      if (row.some(Boolean)) rows.push([num(n)].concat(row.map(cell)));
    });
    var most = ORDER.map(function (k) {
      var r = got[k]; if (!r) return NAMES[k] + ': not run';
      if (r.why) return NAMES[k] + ': ' + r.why;
      return NAMES[k] + ': ' + (r.best === CAPS[k] ? 'all ' + num(CAPS[k]) : r.best ? 'about ' + num(r.best) : 'fewer than ' + num(Math.round(STEPS[0] / 8000) * 1000));
    });
    $('table').textContent = ''; rows.forEach(function (r, i) { var tr = $('table').appendChild(document.createElement('tr')); r.forEach(function (c) { tr.appendChild(document.createElement(i ? 'td' : 'th')).textContent = c; }); });
    $('table').hidden = false; $('copy').hidden = false;
    var hz = ORDER.map(function (k) { return got[k] && got[k].hz; }).filter(Boolean)[0];
    $('most').textContent = 'Most pieces at full speed' + (hz ? ' (' + Math.round(hz) + ' fps)' : '') + '. ' + most.join('. ') + '.'; $('most').hidden = false;
    $('said').textContent = 'In the table, the first number is the milliseconds from one frame to the next, and the second is how long the page itself was busy. Less is better.';
    $('copy').onclick = function () {
      var words = 'Rockfall speed test (' + innerWidth + '×' + innerHeight + ' at ' + RATIO + ')\n' + navigator.userAgent + '\n' + $('most').textContent + '\n' + rows.map(function (r) { return r.join(' | '); }).join('\n');
      navigator.clipboard.writeText(words).then(function () { $('copy').textContent = 'Copied!'; });
    };
  }

  function other(name) {
    var next = ORDER[ORDER.indexOf(name) + 1];
    location.search = '?run=' + (next && !kept()[next] ? next : 'done');
  }
  function save(name, what) { var got = kept(); got[name] = what; keep(got); }
  function fail(name, why) { save(name, { why: why }); other(name); }

  function run(name) {
    var device = window.ROCKFALL_GPU_DEVICE, most = CAPS[name], fences = [], gl = null; P.MOST = most;
    window.ROCKFALL_WEBGL2 = name === 'webgl2';
    var D = window.ROCKFALL_DRAW.create($('view'), {});
    if (!D) return fail(name, 'not here');
    if (name === 'webgl2') gl = $('view').getContext('webgl2');
    var id = SIM.ORDER[0], s = SIM.create(id), mine = { steps: [], best: 0, hz: 0 }, colors = D.colors;
    var count = 0, step = -1, low = 0, high = 0, halved = 0, age = 0, last = 0, n = 0, time = 0, work = 0, thrown = false, waiting = 0, over = false;
    D.map(id); D.reset(); document.body.classList.add('running');
    // Thrown up in front of the camera from a spread of places, a few at a time so a big lot doesn't need one big list
    function throwUp() {
      var g = SIM.ground(id), lots = Math.max(16, Math.ceil(count / 50000) * 16);
      D.pieces.clear();
      for (var i = 0; i < lots && count; i++) {
        var x = -45 + (i % 4) * 30, z = 30 + Math.floor(i / 4) % 4 * 25, list = P.burst(Math.floor(count / lots), x, SIM.height(g, x, z), z, 0, 0, colors[i % colors.length]);
        for (var k = 5; k < list.length; k += 12) list[k] = AIR + Math.random() * 6;
        D.pieces.add(list);
      }
    }
    function done(why) {
      if (over) return; over = true;
      if (why && !mine.best) mine.why = why;
      save(name, mine); other(name);
    }
    // Twice as many each time until it falls behind, then halfway between a few times to close in on the most it can do
    function next(r) {
      var good = !count || 1000 / r.every >= mine.hz * KEEPING_UP;
      if (!count) mine.hz = 1000 / r.every;
      if (!count || STEPS.indexOf(count) >= 0) mine.steps.push(r);
      if (good) { low = count; mine.best = count; } else high = count;
      save(name, mine); // In case the next lot is too much and the page dies
      if (!high) { if (count === most) return done(); count = Math.min(most, STEPS[++step]); }
      else { if (halved++ === HALVINGS) return done(); count = Math.round((low + high) / 2000) * 1000; }
      thrown = false; age = n = time = work = 0;
    }
    function frame(now) {
      if (over) return;
      var real = last ? (now - last) / 1000 : 1 / 60, dt = Math.min(0.1, real); last = now;
      // Don't let frames queue up behind a slow graphics chip and look quick
      while (fences.length && gl.clientWaitSync(fences[0], 0, 0) !== gl.TIMEOUT_EXPIRED) gl.deleteSync(fences.shift());
      if (waiting > 2 || fences.length > 2) { age += real; if (thrown && age > WARM) time += real; return requestAnimationFrame(frame); }
      $('said').textContent = NAMES[name] + ' · ' + num(count) + ' pieces';
      // The frame that throws them is slow for its own reasons, so the clock starts after it
      if (!thrown) { throwUp(); thrown = true; age = 0; last = 0; return requestAnimationFrame(frame); }
      age += real;
      var t = performance.now();
      D.tick(s, dt, true);
      D.draw(s, { watch: true, w: innerWidth, h: innerHeight, ratio: RATIO, dt: dt, ghosts: [] });
      t = performance.now() - t;
      if (device) { waiting++; device.queue.onSubmittedWorkDone().then(function () { waiting--; }, function () {}); }
      if (gl) { var f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (f) fences.push(f); gl.flush(); }
      if (age > WARM) { n++; time += real; work += t; }
      if (age > WARM + TIME && n) next({ n: count, every: time / n * 1000, work: work / n });
      requestAnimationFrame(frame);
    }
    if (device) device.lost.then(function () { done('the graphics stopped'); });
    // A hidden page is slowed right down, so measure that lot again
    document.addEventListener('visibilitychange', function () { thrown = false; last = 0; n = time = work = 0; });
    requestAnimationFrame(frame);
  }

  $('run').addEventListener('click', function () { keep({}); location.search = '?run=webgl'; });
  if (asked === 'webgl') run('webgl');
  else if (asked === 'webgl2') { if (document.createElement('canvas').getContext('webgl2')) run('webgl2'); else fail('webgl2', 'not here'); }
  else if (asked === 'webgpu') {
    if (!navigator.gpu) fail('webgpu', 'not here');
    else navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }).then(function (a) { return a.requestDevice(); }).then(function (d) { window.ROCKFALL_GPU_DEVICE = d; run('webgpu'); }).catch(function () { fail('webgpu', 'not here'); });
  } else table();
})();
