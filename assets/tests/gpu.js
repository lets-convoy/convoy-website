// Makes a test's browser draw with the graphics card. Left alone, a test's browser draws 3D on the processor, many times slower.
// run.js loads this before each test (node --require), so tests needn't ask. It does nothing on a machine without a card, or with HAS_GPU=0.
//   node assets/tests/gpu.js     says what draws with and without it, and how fast
'use strict';
const fs = require('fs'), Module = require('module');

function card() {
  if (process.env.HAS_GPU) return process.env.HAS_GPU !== '0';
  return process.platform !== 'linux' || fs.existsSync('/dev/nvidia0') || fs.existsSync('/dev/dri/renderD128');
}
const ARGS = ({ darwin: ['--use-angle=metal'], win32: ['--use-angle=d3d11'] }[process.platform] || []).concat('--enable-gpu', '--ignore-gpu-blocklist');
// Some tests ask for drawing on the processor, for machines without a card. With one, that's dropped
const asked = how => Object.assign({}, how, { args: ((how && how.args) || []).filter(a => !/swiftshader|^--use-(gl|angle)=/.test(a)).concat(ARGS) });

function patch(playwright) {
  const c = playwright.chromium;
  if (!c.drawsWithCard) { const launch = c.launch.bind(c); c.launch = how => launch(asked(how)); c.drawsWithCard = true; }
  return playwright;
}
if (card() && require.main !== module) {
  const load = Module._load;
  Module._load = function (name) { const got = load.apply(this, arguments); return name === 'playwright' ? patch(got) : got; };
}

// A page of many triangles, to see which way is quicker
async function measure(how) {
  const b = await require('playwright').chromium.launch(how), p = await b.newPage({ viewport: { width: 900, height: 560 } });
  const got = await p.evaluate(() => {
    const c = document.body.appendChild(document.createElement('canvas')); c.width = 900; c.height = 560;
    const g = c.getContext('webgl'); if (!g) return { by: 'no WebGL' };
    const info = g.getExtension('WEBGL_debug_renderer_info'), by = g.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : g.RENDERER);
    const make = (kind, src) => { const s = g.createShader(kind); g.shaderSource(s, src); g.compileShader(s); return s; }, prog = g.createProgram();
    g.attachShader(prog, make(g.VERTEX_SHADER, 'attribute vec2 a; void main() { gl_Position = vec4(a, 0, 1); }'));
    g.attachShader(prog, make(g.FRAGMENT_SHADER, 'void main() { gl_FragColor = vec4(0.6, 0.4, 0.2, 1); }')); g.linkProgram(prog); g.useProgram(prog);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array(Array.from({ length: 1200 }, (_, i) => Math.sin(i * 7.3))), g.STATIC_DRAW);
    g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    const dot = new Uint8Array(4), began = performance.now(); let n = 0;
    while (performance.now() - began < 2000) { g.drawArrays(g.TRIANGLES, 0, 600); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, dot); n++; }
    return { by, ms: (performance.now() - began) / n };
  });
  await b.close(); return (got.ms ? got.ms.toFixed(1) + ' ms a frame, ' : '') + got.by;
}
module.exports = { card, asked, patch };
if (require.main === module) (async () => {
  console.log('left alone: ' + await measure({}));
  console.log('asking:     ' + await measure(asked({})));
})().catch(e => { console.error(e.message); process.exit(1); });
