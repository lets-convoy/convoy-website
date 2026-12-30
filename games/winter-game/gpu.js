// Draws the winter with WebGPU.
//   WINTER_GPU.start(canvas)   a promise of { gpu } or { why: 'none' | 'adapter' | 'device' }
//   gpu.land(land, say)        a new mountain. gpu.draw(sim, how)   one picture. gpu.detail(level)   'full' or 'light'
window.WINTER_GPU = (function () {
  'use strict';
  var S = window.WINTER_SHADERS, M = window.CONVOY_MODELS, T = M.tools, SHEET = 1024, FINE = [0.03, 0.12, 0.48], DEPTH = 'depth32float', DARK = 2048;
  var WET = null; // lines up with GPUBufferUsage, GPUTextureUsage and GPUShaderStage once there is a chip to ask

  // ---- Four-by-four tables of numbers, kept column by column ----
  function times(a, b) { var o = new Array(16), i, j; for (i = 0; i < 4; i++) for (j = 0; j < 4; j++) o[j * 4 + i] = a[i] * b[j * 4] + a[4 + i] * b[j * 4 + 1] + a[8 + i] * b[j * 4 + 2] + a[12 + i] * b[j * 4 + 3]; return o; }
  function move(x, y, z) { return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]; }
  function turnY(a) { var c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1]; } // grows as the front swings right
  function turnX(a) { var c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]; } // lifts the front
  function turnZ(a) { var c = Math.cos(a), s = Math.sin(a); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; } // lifts the right side
  function size(k) { return [k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0, 0, 0, 0, 1]; }

  // 24 bytes a corner: where, which way its face points, which way its outline goes, and its color
  function pack(mesh, leaf) {
    var v = mesh.v, n = v.length / 9, f = new Float32Array(n * 18), b = new Int8Array(f.buffer), c = new Uint8Array(f.buffer), soft = new Map(), i, k, faces = [];
    function key(i) { return Math.round(v[i] * 500) + ',' + Math.round(v[i + 1] * 500) + ',' + Math.round(v[i + 2] * 500); }
    for (i = 0; i < n; i++) { var p = i * 9, ax = v[p + 3] - v[p], ay = v[p + 4] - v[p + 1], az = v[p + 5] - v[p + 2], bx = v[p + 6] - v[p], by = v[p + 7] - v[p + 1], bz = v[p + 8] - v[p + 2], x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z) || 1; faces.push([x / l, y / l, z / l]); for (k = 0; k < 3; k++) { var q = key(p + k * 3), s = soft.get(q); if (!s) soft.set(q, s = [0, 0, 0]); s[0] += x / l; s[1] += y / l; s[2] += z / l; } }
    for (i = 0; i < n; i++) {
      var hex = mesh.c[i], col = window.WINTER_LAND.rgb(hex), glow = { '#FFF4C4': 1, '#E8622C': 1, '#F0A03C': 1, '#FFD98A': 1 }[hex] ? 64 : 255, turned = faces[i], roll = window.WINTER_LAND.hash(Math.round(turned[0] * 40) * 97 + Math.round(turned[2] * 40), Math.round(turned[1] * 40) + 77 + (leaf === 'each' ? i : 0)) * 254 - 127; if (leaf && leaf.not.indexOf(hex) < 0) glow = leaf.as;
      for (k = 0; k < 3; k++) { var o = (i * 3 + k) * 6, at = i * 9 + k * 3, w = soft.get(key(at)), m = Math.hypot(w[0], w[1], w[2]) || 1; f[o] = v[at]; f[o + 1] = v[at + 1]; f[o + 2] = v[at + 2]; var h = (o + 3) * 4; for (var a = 0; a < 3; a++) { b[h + a] = Math.round(faces[i][a] * 127); b[h + 4 + a] = Math.round(w[a] / m * 127); c[h + 8 + a] = col[a]; } b[h + 3] = Math.round(roll); b[h + 7] = 0; c[h + 11] = glow; }
    }
    return { data: f, verts: n * 3 };
  }

  // ---- Shapes made here. Everything else is Convoy's own ----
  var NIGHT = '#22333F', DARKER = '#111B22', OCHRE = '#E0A23A', RED = '#A3352A', PALE = '#FBF6EA', WOOD = '#8A6238', SLATE = '#3C5361', MITT = '#A3352A';
  function shapes() {
    var P = window.HOT_PROPS, stone = { rock: '#857A6B', top: '#A8A27E' }, green = '#2F5446', far = {};
    far.pine = T.merge(T.lathe([[0.7, 1.45], [5.6, 0]], 4, green)); far.pinesnow = T.merge(T.lathe([[0.7, 1.45, green], [2.4, 0.95, PALE], [5.6, 0]], 4, PALE));
    far.slim = T.lathe([[0.8, 1.05], [7.3, 0]], 4, green); far.slimsnow = T.lathe([[0.8, 1.05, green], [2.8, 0.75, PALE], [7.3, 0]], 4, PALE);
    far.aspen = T.merge(T.beam([0, 0, 0], [0, 3.4, 0], 0.26, '#E4E0D4'), T.lathe([[2.3, 0.1], [3.6, 1.05], [5.4, 0]], 4, OCHRE)); far.oak = T.merge(T.beam([0, 0, 0], [0, 2.6, 0], 0.45, '#5A4630'), T.lathe([[1.6, 0.4], [2.9, 1.95], [4.4, 0]], 4, '#5F7A3C'));
    far.snag = T.beam([0, 0, 0], [0.2, 5.6, 0], 0.34, '#6B5B4C'); far.boulder = T.lathe([[-0.2, 1.4], [0.6, 1.2], [1.3, 0]], 4, stone.rock);
    var stake = T.merge(T.beam([0, 0, 0], [0, 2.5, 0], 0.09, NIGHT), T.beam([0, 2.5, 0], [0, 3.0, 0], 0.12, OCHRE), T.beam([0, 3.0, 0], [0, 3.25, 0], 0.12, RED)); far.stake = T.merge(T.beam([0, 0, 0], [0, 2.4, 0], 0.16, NIGHT), T.beam([0, 2.4, 0], [0, 3.25, 0], 0.22, OCHRE));
    var slim = P.get('pineslim', {}), slimsnow = { v: slim.v, c: slim.c };
    var bark = ['#E4E0D4', '#5A4630', '#6B4F3A', '#7C6040', '#22333F', '#111B22', '#3C5361'];
    var full = { pine: M.thing('pine'), pinesnow: M.thing('pinesnow'), slim: slim, slimsnow: slimsnow, aspen: M.thing('aspen'), oak: M.thing('oak'), snag: P.get('snag', {}), boulder: M.thing('boulder'), stake: stake };
    // Without their leaves
    function bare(col, h, w, list) { return T.merge.apply(null, [T.lathe([[0, w], [h, w * 0.25]], 5, col)].concat(list.map(function (b) { var y = h * b[0], a = b[1], r = b[2]; return T.beam([0, y, 0], [Math.cos(a) * r, y + r * b[3], Math.sin(a) * r], w * 0.42, col); }))); }
    full.aspensnow = far.aspensnow = bare('#E4E0D4', 5.6, 0.15, [[0.42, 0.4, 0.9, 1.1], [0.52, 2.5, 1.0, 1.2], [0.62, 4.4, 0.85, 1.3], [0.72, 1.5, 0.7, 1.5], [0.8, 3.4, 0.55, 1.6]]); full.oaksnow = far.oaksnow = bare('#5A4630', 4.2, 0.3, [[0.4, 0.2, 1.6, 0.7], [0.5, 2.2, 1.7, 0.8], [0.58, 4.2, 1.5, 0.9], [0.7, 1.2, 1.2, 1.1], [0.78, 3.3, 1.1, 1.2], [0.88, 5.4, 0.8, 1.4]]);
    var aspenBark = [full.aspen.c[0], '#E4E0D4'], oakBark = [full.oak.c[0], '#5A4630'];
    return { full: full, far: far, leaf: { aspen: { not: aspenBark.concat(bark), as: 128 }, oak: { not: oakBark.concat(bark), as: 153 } } };
  }
  async function start(canvas) {
    if (!navigator.gpu) return { why: 'none' };
    var adapter = null; try { adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }) || await navigator.gpu.requestAdapter(); } catch (e) { return { why: 'adapter', said: String(e && e.message) }; } if (!adapter) return { why: 'adapter' };
    var dev; try { dev = await adapter.requestDevice(); } catch (e) { return { why: 'device', said: String(e && e.message) }; }
    var ctx = canvas.getContext('webgpu'); if (!ctx) return { why: 'device' };
    WET = { B: window.GPUBufferUsage, T: window.GPUTextureUsage, S: window.GPUShaderStage }; var B = WET.B, X = WET.T, V = WET.S.VERTEX, FR = WET.S.FRAGMENT, CO = WET.S.COMPUTE;
    var form = navigator.gpu.getPreferredCanvasFormat(); ctx.configure({ device: dev, format: form, alphaMode: 'opaque' });
    var g = { device: dev, name: [adapter.info && adapter.info.vendor, adapter.info && adapter.info.architecture].filter(Boolean).join(' ') || 'unnamed', errors: [], lost: null, land: land, draw: draw, fell: fell, poles: poles, detail: detail, resize: resize, near: 120, far: 1700, squares: 128, samples: 4, puffs: [], wipe: wipe, drawn: {} };
    dev.onuncapturederror = function (e) { if (g.errors.length < 8) g.errors.push(e.error.message); if (g.onerror) g.onerror(e.error.message); }; dev.lost.then(function (i) { g.lost = i.message || 'lost'; if (g.onlost && i.reason !== 'destroyed') g.onlost(g.lost); });
    var Q = dev.queue;
    function buffer(size, usage, data) { var b = dev.createBuffer({ size: Math.max(16, Math.ceil(size / 4) * 4), usage: usage | B.COPY_DST }); if (data) Q.writeBuffer(b, 0, data); return b; }
    function code(s) { return dev.createShaderModule({ code: s }); }
    function layout(list) { return dev.createBindGroupLayout({ entries: list.map(function (e, i) { return Object.assign({ binding: i }, e); }) }); }
    function group(l, list) { return dev.createBindGroup({ layout: l, entries: list.map(function (r, i) { return { binding: i, resource: r }; }) }); }
    function pipes() { return dev.createPipelineLayout({ bindGroupLayouts: Array.prototype.slice.call(arguments) }); }
    var U = { buffer: { type: 'uniform' } }, UD = { buffer: { type: 'uniform', hasDynamicOffset: true } }, RO = { buffer: { type: 'read-only-storage' } }, RW = { buffer: { type: 'storage' } };
    function on(who, e) { return Object.assign({ visibility: who }, e); }

    // ---- What goes in ----
    var frameU = buffer(1024, B.UNIFORM), frame = new Float32Array(76), darkTex = dev.createTexture({ size: [DARK, DARK], format: DEPTH, usage: X.RENDER_ATTACHMENT | X.TEXTURE_BINDING });
    var marksTex = dev.createTexture({ size: [SHEET, SHEET, 3], format: 'rgba16float', usage: X.RENDER_ATTACHMENT | X.TEXTURE_BINDING }), sheetView = [0, 1, 2].map(function (k) { return marksTex.createView({ dimension: '2d', baseArrayLayer: k, arrayLayerCount: 1 }); });
    var smooth = dev.createSampler({ magFilter: 'linear', minFilter: 'linear' }), round = dev.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat' }), darker = dev.createSampler({ compare: 'less-equal', magFilter: 'linear', minFilter: 'linear' });
    var tex = { sampleType: 'float' }, frameL = layout([on(V | FR, U), on(V | FR, { texture: { sampleType: 'unfilterable-float' } }), on(V | FR, { texture: tex }), on(V | FR, { texture: tex }), on(V | FR, { texture: { sampleType: 'float', viewDimension: '2d-array' } }), on(FR, { texture: { sampleType: 'float', viewDimension: '2d-array' } }), on(V | FR, { sampler: {} }), on(V | FR, { sampler: {} }), on(V | FR, { texture: tex })]);
    var speck = dev.createTexture({ size: [256, 256], format: 'rgba8unorm', usage: X.TEXTURE_BINDING | X.COPY_DST }), dots = new Uint8Array(256 * 256 * 4), chance = window.WINTER_LAND.dice(41); for (var d0 = 0; d0 < dots.length; d0++) dots[d0] = chance() * 256; Q.writeTexture({ texture: speck }, dots, { bytesPerRow: 1024 }, [256, 256]);
    var darkL = layout([on(FR, { texture: { sampleType: 'depth' } }), on(FR, { sampler: { type: 'comparison' } })]), darkG = group(darkL, [darkTex.createView(), darker]), levelL = layout([on(V, U), on(V, U)]), crowdL = layout([on(V, RO), on(V, RO), on(V, UD)]), oneL = layout([on(V, UD)]);
    var CORNER = [{ arrayStride: 24, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'snorm8x4' }, { shaderLocation: 2, offset: 16, format: 'snorm8x4' }, { shaderLocation: 3, offset: 20, format: 'unorm8x4' }] }];
    var P = {};
    function pipe(name, lay, mod, vs, fs, o) {
      o = o || {}; P[name] = dev.createRenderPipeline({ layout: lay, vertex: { module: mod, entryPoint: vs, buffers: o.buffers || [] }, fragment: fs ? { module: mod, entryPoint: fs, targets: [Object.assign({ format: form }, o.blend ? { blend: o.blend } : {})] } : undefined, primitive: { topology: o.strip ? 'triangle-strip' : 'triangle-list', cullMode: o.cull || 'back', frontFace: o.front || 'ccw' }, depthStencil: { format: DEPTH, depthWriteEnabled: o.write !== false, depthCompare: o.test || 'greater', depthBias: o.bias || 0, depthBiasSlopeScale: o.slope || 0 }, multisample: { count: fs ? g.samples : 1 } });
    }
    var mods = {}; ['GROUND', 'CROWD', 'CROWD_DARK', 'ONE', 'ONE_DARK', 'SKY', 'AIR', 'TUFTS', 'FLAME'].forEach(function (n) { mods[n] = code(S[n]); });
    var OVER = { color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha', operation: 'add' }, alpha: { srcFactor: 'one', dstFactor: 'one', operation: 'max' } };
    function drawers() {
      pipe('ground', pipes(frameL, darkL, levelL), mods.GROUND, 'vs', 'fs'); pipe('crowd', pipes(frameL, darkL, crowdL), mods.CROWD, 'vs', 'fs', { buffers: CORNER }); pipe('crowdLine', pipes(frameL, darkL, crowdL), mods.CROWD, 'lineVs', 'lineFs', { buffers: CORNER, cull: 'front' });
      pipe('one', pipes(frameL, darkL, oneL), mods.ONE, 'vs', 'fs', { buffers: CORNER }); pipe('oneLine', pipes(frameL, darkL, oneL), mods.ONE, 'lineVs', 'lineFs', { buffers: CORNER, cull: 'front' });
      pipe('sky', pipes(frameL), mods.SKY, 'vs', 'fs', { cull: 'none', strip: true, write: false, test: 'greater-equal' }); pipe('flame', pipes(frameL, oneL), mods.FLAME, 'vs', 'fs', { cull: 'none', write: false }); pipe('tufts', pipes(frameL, darkL), mods.TUFTS, 'vs', 'fs', { buffers: CORNER });
      pipe('flakes', pipes(frameL), mods.AIR, 'flakeVs', 'fs', { cull: 'none', strip: true, write: false, blend: OVER }); pipe('puffs', pipes(frameL), mods.AIR, 'puffVs', 'fs', { cull: 'none', strip: true, write: false, blend: OVER, buffers: [{ arrayStride: 32, stepMode: 'instance', attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }, { shaderLocation: 1, offset: 16, format: 'float32x4' }] }] });
      pipe('crowdDark', pipes(frameL, dev.createBindGroupLayout({ entries: [] }), crowdL), mods.CROWD_DARK, 'vs', null, { buffers: CORNER, cull: 'none', test: 'less', bias: 2, slope: 2 }); pipe('oneDark', pipes(frameL, dev.createBindGroupLayout({ entries: [] }), oneL), mods.ONE_DARK, 'vs', null, { buffers: CORNER, cull: 'none', test: 'less', bias: 2, slope: 2 });
    }
    drawers(); var nothing = group(dev.createBindGroupLayout({ entries: [] }), []);

    // Every shape in one long list of corners
    var shape = shapes(), kitted = window.WINTER_SHAPES.parts(), corners = [], places = {}, total = 0; function add(name, mesh, leaf) { var p = pack(mesh, leaf); places[name] = { first: total, verts: p.verts }; corners.push(p.data); total += p.verts; }
    Object.keys(shape.full).forEach(function (n) { add('full:' + n, shape.full[n], shape.leaf[n]); add('far:' + n, shape.far[n], shape.leaf[n]); }); Object.keys(kitted.parts).forEach(function (n) { add(n, kitted.parts[n]); });
    var cornerB = buffer(total * 24, B.VERTEX), upto = 0; corners.forEach(function (d) { Q.writeBuffer(cornerB, upto, d); upto += d.byteLength; });

    // The flat grid, and its four ways of leaving room for the finer one inside it
    var grid = null; function mesh() {
      var n = g.squares, full = [], h = n / 4, i, j; function quads(skip) { var o = [], i, j; for (j = 0; j < n; j++) for (i = 0; i < n; i++) if (!skip || i < skip[0] || j < skip[1] || i >= skip[0] + n / 2 || j >= skip[1] + n / 2) { var a = j * (n + 1) + i; o.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); } return o; }
      var all = [quads()]; for (j = 0; j < 2; j++) for (i = 0; i < 2; i++) all.push(quads([h + i, h + j])); grid = { at: [], n: [], first: g.squares > 100 ? 0.045 : 0.07, levels: 11 }; all.forEach(function (o) { grid.at.push(full.length); grid.n.push(o.length); for (i = 0; i < o.length; i++) full.push(o[i]); });
      grid.index = buffer(full.length * 4, B.INDEX, new Uint32Array(full)); Q.writeBuffer(sizeU, 0, new Float32Array([n, 0, 0, 0]));
    }
    var levelU = buffer(16 * 14, B.UNIFORM), sizeU = buffer(16, B.UNIFORM), levelG = group(levelL, [{ buffer: levelU }, { buffer: sizeU }]); mesh();
    var fireU = buffer(32, B.UNIFORM), fireG = group(oneL, [{ buffer: fireU, size: 32 }]), ONES = 480, oneU = buffer(256 * ONES, B.UNIFORM), oneData = new Float32Array(64 * ONES), oneG = group(oneL, [{ buffer: oneU, size: 80 }]), puffB = buffer(32 * 400, B.VERTEX), puffData = new Float32Array(8 * 400);

    // ---- Marks ----
    var MIN = { color: { srcFactor: 'one', dstFactor: 'one', operation: 'min' }, alpha: { srcFactor: 'one', dstFactor: 'one', operation: 'max' } }, FILL = { color: { srcFactor: 'constant', dstFactor: 'one-minus-constant', operation: 'add' }, alpha: { srcFactor: 'constant', dstFactor: 'one-minus-constant', operation: 'add' } };
    var sheetL = layout([on(V | FR, UD)]), sheetU = buffer(256 * 3, B.UNIFORM), sheetG = group(sheetL, [{ buffer: sheetU, size: 48 }]), markMod = code(S.MARKS), markBuf = [{ arrayStride: 32, stepMode: 'instance', attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }, { shaderLocation: 1, offset: 16, format: 'float32x4' }] }];
    function marker(vs, fs, blend, bufs) { return dev.createRenderPipeline({ layout: pipes(sheetL), vertex: { module: markMod, entryPoint: vs, buffers: bufs }, fragment: { module: markMod, entryPoint: fs, targets: [{ format: 'rgba16float', blend: blend }] }, primitive: { topology: 'triangle-strip' } }); }
    var pressP = marker('vs', 'press', MIN, markBuf), cleanP = marker('cleanVs', 'clean', undefined, markBuf), fillP = marker('allVs', 'fill', FILL, []);
    var MOST = 6000, markB = buffer(MOST * 4 * 32, B.VERTEX), markData = new Float32Array(MOST * 4 * 8), book = new Map(), kept = 0, sheets = [], fillTime = 0;
    function wipe() { book.clear(); kept = 0; sheets = FINE.map(function () { return null; }); } wipe();
    // Every mark is remembered by where it is, so a trail is still there when you come back to it
    function remember(m) { var k = Math.floor(m.x1 / 32) * 4096 + Math.floor(m.z1 / 32), l = book.get(k); if (!l) book.set(k, l = []); if (l.length > 1400) l.splice(0, 200); l.push(m); kept++; }
    function gather(x0, z0, x1, z1, see) { for (var a = Math.floor(x0 / 32) - 1; a <= Math.floor(x1 / 32) + 1; a++) for (var b = Math.floor(z0 / 32) - 1; b <= Math.floor(z1 / 32) + 1; b++) { var l = book.get(a * 4096 + b); if (l) for (var i = 0; i < l.length; i++) { var m = l[i]; if (Math.max(m.x0, m.x1) + 1.5 > x0 && Math.min(m.x0, m.x1) - 1.5 < x1 && Math.max(m.z0, m.z1) + 1.5 > z0 && Math.min(m.z0, m.z1) - 1.5 < z1) see(m); } } }
    function marks(enc, sim, eye, snowing, dt) {
      var fresh = sim.marks.splice(0, sim.marks.length); fresh.forEach(remember); var fill = 0; if (sim.filled < fillTime) fillTime = sim.filled; if (sim.filled - fillTime > 0.0065) { fill = 1 - Math.exp(fillTime - sim.filled); fillTime = sim.filled; }
      var n = 0, su = new Float32Array(64 * 3), jobs = [];
      function put(a, b, c, d, e, f, h, i) { if (n + 4 > MOST * 4) return; for (var q = 0; q < 4; q++) { var o = n * 8; markData[o] = a; markData[o + 1] = b; markData[o + 2] = c; markData[o + 3] = d; markData[o + 4] = e; markData[o + 5] = f; markData[o + 6] = h; markData[o + 7] = i || 0; n++; } }
      for (var k = 0; k < 3; k++) {
        var f = FINE[k], step = 16, cx = Math.round(eye[0] / f / step) * step, cz = Math.round(eye[2] / f / step) * step, lo = [cx - SHEET / 2, cz - SHEET / 2], hi = [cx + SHEET / 2, cz + SHEET / 2], was = sheets[k], job = { k: k, clean: [0, 0], press: [0, 0], fill: fill }, boxes = [];
        if (!was || Math.abs(was[0] - lo[0]) >= SHEET || Math.abs(was[1] - lo[1]) >= SHEET) boxes.push([lo[0], lo[1], hi[0], hi[1]]);
        else { if (lo[0] > was[0]) boxes.push([was[0] + SHEET, lo[1], hi[0], hi[1]]); if (lo[0] < was[0]) boxes.push([lo[0], lo[1], was[0], hi[1]]); if (lo[1] > was[1]) boxes.push([lo[0], was[1] + SHEET, hi[0], hi[1]]); if (lo[1] < was[1]) boxes.push([lo[0], lo[1], hi[0], was[1]]); }
        sheets[k] = lo; job.clean[0] = n; boxes.forEach(function (b) { put(b[0], b[1], b[2], b[3], 0, 0, 0, 0); }); job.clean[1] = n - job.clean[0]; job.press[0] = n;
        var one = function (m) { var age = Math.exp(Math.min(0, m.t - fillTime)); put(m.x0, m.z0, m.x1, m.z1, m.w, 1 - (1 - m.left) * age, m.lip * age, m.drop * age); };
        boxes.forEach(function (b) { gather(b[0] * f, b[1] * f, b[2] * f, b[3] * f, one); }); fresh.forEach(one); job.press[1] = n - job.press[0];
        su.set([f, 0, Math.floor(lo[0] / SHEET) * SHEET, Math.floor(lo[1] / SHEET) * SHEET, lo[0], lo[1], hi[0], hi[1], 0, 0, 0, 0], k * 64); if (job.clean[1] || job.press[1] || fill) jobs.push(job);
      }
      Q.writeBuffer(sheetU, 0, su); if (n) Q.writeBuffer(markB, 0, markData, 0, n * 8);
      jobs.forEach(function (j) { var p = enc.beginRenderPass({ colorAttachments: [{ view: sheetView[j.k], loadOp: 'load', storeOp: 'store' }] }); p.setBindGroup(0, sheetG, [j.k * 256]); p.setVertexBuffer(0, markB); if (j.fill) { p.setPipeline(fillP); p.setBlendConstant({ r: j.fill, g: j.fill, b: j.fill, a: j.fill }); p.draw(3); } if (j.clean[1]) { p.setPipeline(cleanP); p.draw(4, j.clean[1], 0, j.clean[0]); } if (j.press[1]) { p.setPipeline(pressP); p.draw(4, j.press[1], 0, j.press[0]); } p.end(); });
      g.drawn.marks = kept;
    }

    // ---- A new mountain ----
    var L = null, sortMod = code(S.SORT), sortL = layout([on(CO, U), on(CO, RO), on(CO, RO), on(CO, RW), on(CO, RW), on(CO, { texture: { sampleType: 'unfilterable-float' } })]), sortP = dev.createComputePipeline({ layout: pipes(sortL), compute: { module: sortMod, entryPoint: 'main' } });
    var heightP = null, factsP = null;
    async function land(from, say) {
      var c = from.forChip, W = c.W, k, old = L; L = null; if (old) [old.high, old.facts, old.faces, old.paint, old.crowd, old.seen, old.kind, old.draws].forEach(function (r) { r.destroy(); });
      heightP = heightP || dev.createComputePipeline({ layout: 'auto', compute: { module: code(S.HEIGHT), entryPoint: 'main' } }); factsP = factsP || dev.createComputePipeline({ layout: 'auto', compute: { module: code(S.FACTS), entryPoint: 'main' } });
      var high = dev.createTexture({ size: [W, W], format: 'r32float', usage: X.STORAGE_BINDING | X.TEXTURE_BINDING | X.COPY_SRC }), facts = dev.createTexture({ size: [W, W], format: 'rgba8unorm', usage: X.STORAGE_BINDING | X.TEXTURE_BINDING | X.COPY_SRC }), faces = dev.createTexture({ size: [W, W], format: 'rgba8unorm', usage: X.STORAGE_BINDING | X.TEXTURE_BINDING });
      var baseB = buffer(c.base.byteLength, B.STORAGE, c.base), binB = buffer(c.binAt.byteLength, B.STORAGE, c.binAt), pointB = buffer(c.points.byteLength, B.STORAGE, c.points), landU = buffer(64, B.UNIFORM), d = new ArrayBuffer(64), df = new Float32Array(d), di = new Int32Array(d);
      df.set([from.half, from.cell, from.bin, from.node]); di.set([c.M, c.NB, c.Q0, W], 4); df.set([from.out.u[0], from.out.u[1], from.out.at, from.bed], 8);
      var g1 = group(heightP.getBindGroupLayout(0), [{ buffer: landU }, { buffer: baseB }, { buffer: binB }, { buffer: pointB }, high.createView()]);
      // binding 1 isn't used by the second pass, so it isn't in its layout
      var g2 = dev.createBindGroup({ layout: factsP.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: landU } }, { binding: 2, resource: { buffer: binB } }, { binding: 3, resource: { buffer: pointB } }, { binding: 4, resource: high.createView() }, { binding: 5, resource: facts.createView() }, { binding: 6, resource: faces.createView() }] });
      // A strip at a time, so that a small chip never has to think for too long at once
      for (var pass = 0; pass < 2; pass++) for (var row = 0; row < W; row += 128) { di[12] = row; Q.writeBuffer(landU, 0, d); var enc = dev.createCommandEncoder(), p = enc.beginComputePass(); p.setPipeline(pass ? factsP : heightP); p.setBindGroup(0, pass ? g2 : g1); p.dispatchWorkgroups(Math.ceil(W / 8), 16); p.end(); Q.submit([enc.finish()]); await Q.onSubmittedWorkDone(); if (say) say(pass ? 'Letting it snow' : 'Carving the ground', row / W); }
      [baseB, binB, pointB, landU].forEach(function (b) { b.destroy(); });
      var paint = dev.createTexture({ size: [c.M, c.M, 4], format: 'rgba8unorm', usage: X.TEXTURE_BINDING | X.COPY_DST }); for (k = 0; k < 4; k++) Q.writeTexture({ texture: paint, origin: [0, 0, k] }, c.paint[k], { bytesPerRow: c.M * 4, rowsPerImage: c.M }, [c.M, c.M]);
      var tally = 0, sorts = from.sorts.length, starts = []; from.things.forEach(function (t) { starts.push(tally); tally += t.length / 4; });
      var crowd = buffer(tally * 16, B.STORAGE), seen = buffer(tally * 12, B.STORAGE), kinds = new Uint32Array(sorts * 4); from.things.forEach(function (t, i) { if (t.length) Q.writeBuffer(crowd, starts[i] * 16, t); kinds.set([starts[i], starts[i] + t.length / 4, sorts, from.sorts[i] === 'stake' ? 2 : from.sorts[i] === 'boulder' ? 1 : 0], i * 4); });
      var kind = buffer(kinds.byteLength, B.STORAGE, kinds), draws = buffer(sorts * 3 * 16, B.STORAGE | B.INDIRECT | B.COPY_SRC), cutU = buffer(128, B.UNIFORM), sortU = buffer(256 * sorts * 3, B.UNIFORM), sd = new ArrayBuffer(256 * sorts * 3), su = new Uint32Array(sd), sf = new Float32Array(sd);
      for (var q = 0; q < 3; q++) for (k = 0; k < sorts; k++) { var at = (q * sorts + k) * 64; su[at] = q * tally + starts[k]; sf[at + 1] = ['pine', 'slim', 'aspen', 'oak'].indexOf(from.sorts[k]) >= 0 && q !== 1 ? 1 : 0; sf[at + 2] = from.sorts[k] === 'boulder' ? 0.25 : 0.12; sf[at + 3] = from.sorts[k] === 'pine' || from.sorts[k] === 'stake' ? 1 : 0; } Q.writeBuffer(sortU, 0, sd);
      L = { most: tally, from: from, high: high, facts: facts, faces: faces, paint: paint, crowd: crowd, seen: seen, kind: kind, draws: draws, cutU: cutU, tally: tally, kinds: kinds, room: from.things[sorts - 1].length, sorts: sorts, names: from.sorts };
      L.frameG = group(frameL, [{ buffer: frameU }, high.createView(), facts.createView(), faces.createView(), marksTex.createView({ dimension: '2d-array' }), paint.createView({ dimension: '2d-array' }), smooth, round, speck.createView()]);
      L.crowdG = group(crowdL, [{ buffer: crowd }, { buffer: seen }, { buffer: sortU, size: 16 }]); L.sortG = group(sortL, [{ buffer: cutU }, { buffer: crowd }, { buffer: kind }, { buffer: seen }, { buffer: draws }, high.createView()]); wipe(); g.L = L;
    }

    // Takes one tree away
    function fell(id) { var sort = Math.floor(id / 1e6), n = id % 1e6; Q.writeBuffer(L.crowd, (L.kinds[sort * 4] + n) * 16 + 8, new Float32Array([0])); }
    // Poles are the last sort in the list, so it can be made shorter
    function poles(list) { var k = (L.sorts - 1) * 4, n = Math.min(list.length, L.room) / 4; if (n) Q.writeBuffer(L.crowd, L.kinds[k] * 16, list, 0, n * 4); L.kinds[k + 1] = L.kinds[k] + n; L.tally = L.kinds[k + 1]; Q.writeBuffer(L.kind, 0, L.kinds); }

    // ---- One picture ----
    var size_ = [0, 0], colorTex = null, depthTex = null; function resize(w, h) { if (size_[0] === w && size_[1] === h && colorTex) return; size_ = [w, h]; canvas.width = w; canvas.height = h; if (colorTex) colorTex.destroy(); if (depthTex) depthTex.destroy(); colorTex = g.samples > 1 ? dev.createTexture({ size: [w, h], format: form, sampleCount: g.samples, usage: X.RENDER_ATTACHMENT }) : null; depthTex = dev.createTexture({ size: [w, h], format: DEPTH, sampleCount: g.samples, usage: X.RENDER_ATTACHMENT }); }
    function detail(level) { var light = level === 'light'; g.near = light ? 70 : 120; g.far = light ? 900 : 1700; g.squares = light ? 84 : 128; var n = 4; if (grid) grid.index.destroy(); mesh(); if (n !== g.samples) { g.samples = n; drawers(); if (colorTex) colorTex.destroy(); colorTex = null; if (depthTex) depthTex.destroy(); depthTex = null; var s = size_; size_ = [0, 0]; if (s[0]) resize(s[0], s[1]); } }
    var hex = window.WINTER_LAND.rgb; function col(h) { return hex(h).map(function (v) { return v / 255; }); } function mix(a, b, t) { return a.map(function (v, i) { return v + (b[i] - v) * t; }); }
    // The sky and the light through the year, one row for the middle of each season: summer, fall, winter, spring
    var AIRS = [['#E6E6D4', '#A9C6CF', '#C6CFC0', '#A9BAC0', '#3C5361', 58, 0.35], ['#F1DDC9', '#B9C4C4', '#DCCBB0', '#B7A79A', '#5F5560', 38, 0.35], ['#E9E3D6', '#A9C3D0', '#CADAE1', '#B3C5CE', '#7390A0', 27, 1], ['#DDE6E2', '#A5C6D3', '#C9D6D2', '#AFC1C6', '#5F7F8C', 44, 0.6]].map(function (r) { return { sky: col(r[0]), high: col(r[1]), haze: col(r[2]), far: col(r[3]), mid: col(r[4]), up: r[5], cold: r[6] }; });
    function air(month) { var t = ((month - 1.5 + 12) % 12) / 3, i = Math.floor(t), f = window.WINTER_LAND.ease(t - i), a = AIRS[i % 4], b = AIRS[(i + 1) % 4]; return { sky: mix(a.sky, b.sky, f), high: mix(a.high, b.high, f), haze: mix(a.haze, b.haze, f), far: mix(a.far, b.far, f), mid: mix(a.mid, b.mid, f), up: a.up + (b.up - a.up) * f, cold: a.cold + (b.cold - a.cold) * f }; }
    var DUSK = { sky: col('#EDBE9A'), high: col('#8E9FB3'), haze: col('#DDB29A'), far: col('#A3929F'), mid: col('#63637C') }, NIGHTS = { sky: col('#27394A'), high: col('#141F2B'), haze: col('#223444'), far: col('#1D2C39'), mid: col('#15212C') };
    // dark: 0 by day to 1 at night, with the low sun in between
    function light(a, dark, storm) { var o = { up: a.up, cold: a.cold }; ['sky', 'high', 'haze', 'far', 'mid'].forEach(function (k) { var d = mix(a[k], DUSK[k], Math.min(1, dark * 2.2) * (1 - storm * 0.7)); o[k] = mix(d, NIGHTS[k], Math.max(0, Math.min(1, dark * 1.8 - 0.8))); }); return o; }
    function near(m, at, wide) { var d = Math.abs(((m - at + 18) % 12) - 6); return Math.max(0, Math.min(1, (wide - d) / 1.2 + 0.5)); }

    // how: { eye: [x, y, z], look, tip, lean, fov, snowing, dt, still, items: [{ part, at, snow, line }] }
    function draw(sim, how) {
      if (!L || g.lost || !depthTex) return; var w = size_[0], h = size_[1], dark = how.dark || 0, A = light(air(sim.month), dark, how.snowing || 0), snowing = how.snowing || 0, eye = how.eye, k, i;
      var tall = Math.tan(how.fov / 2), wide = tall * w / h, view = times(turnZ(-how.lean || 0), times(turnX(-how.tip), times(turnY(-how.look), move(-eye[0], -eye[1], -eye[2])))), NEAR = 0.06, see = times([1 / wide, 0, 0, 0, 0, 1 / tall, 0, 0, 0, 0, 0, -1, 0, 0, NEAR, 0], view);
      var up = (how.sun ? how.sun[0] : A.up * Math.PI / 180), way = how.sun ? how.sun[1] : 2.35, sun = [Math.sin(way) * Math.cos(up), Math.sin(up), -Math.cos(way) * Math.cos(up)];
      // The sun's own view: a flat square 150 m across around you, moved a whole dot at a time so shadows don't crawl
      var R = 62, sx = [Math.cos(way), 0, Math.sin(way)], sy = [-sun[0] * sun[1] / Math.cos(up), Math.cos(up), -sun[2] * sun[1] / Math.cos(up)], dot = function (a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }, tx = R * 2 / DARK, mx = Math.round(dot(sx, eye) / tx) * tx, my = Math.round(dot(sy, eye) / tx) * tx, mz = dot(sun, eye), DEEP = 160;
      var fall = [sx[0] / R, sy[0] / R, -sun[0] / (2 * DEEP), 0, 0, sy[1] / R, -sun[1] / (2 * DEEP), 0, sx[2] / R, sy[2] / R, -sun[2] / (2 * DEEP), 0, -mx / R, -my / R, 0.5 + mz / (2 * DEEP), 1];
      var haze = mix(A.haze, mix([0.80, 0.86, 0.885], [0.11, 0.16, 0.21], Math.max(0, Math.min(1, dark * 1.8 - 0.8))), snowing * 0.7), bare = near(sim.month, 7.4, 3.3), gold = near(sim.month, 3.9, 1.5), green = near(sim.month, 0.6, 2.6);
      frame.set(see, 0); frame.set(fall, 16); frame.set([eye[0], eye[1], eye[2], how.time || 0], 32); frame.set([sun[0], sun[1], sun[2], 0], 36); frame.set(haze.concat(1), 40); frame.set(A.sky.concat(1), 44); frame.set(A.high.concat(1), 48); frame.set(A.far.concat(1), 52); frame.set(A.mid.concat(1), 56);
      frame.set(mix(mix(col('#FBF6EA'), col('#7390A0'), Math.min(1, sim.snow * 2.5)), col('#8FA3AB'), dark * 0.5).concat(1), 60); frame.set([40 - snowing * 22, 3300 - snowing * 3000, 0.9 + snowing * 0.08, 9], 64); frame.set([sim.month, sim.snow, snowing, A.cold], 68); frame.set([w, h, how.ratio || 1, L.from.seed * 977 | 0], 72);
      // The rest goes after, since the marks have to be placed first
      var enc = dev.createCommandEncoder(); marks(enc, sim, eye, snowing, how.dt || 0);
      var tail = new Float32Array(12); tail.set([sheets[0][0] * FINE[0] + 15.36, sheets[0][1] * FINE[0] + 15.36, 0, 0, wide, tall, how.look, how.tip, bare, green, gold, 0]); Q.writeBuffer(frameU, 0, frame); Q.writeBuffer(frameU, 304, tail); var nl = new Float32Array(4 + 60); nl.set([dark, 1 - Math.min(1, Math.max(0, 1 - Math.abs(dark - 0.55) * 4)) * 0.9 - snowing * 0.55 * (1 - dark), Math.max(0, dark * 2 - 1) * (1 - snowing), 0]); (how.lamps || []).slice(0, 5).forEach(function (l, i) { nl.set([l.at[0], l.at[1], l.at[2], l.reach, l.way ? l.way[0] : 0, l.way ? l.way[1] : 0, l.way ? l.way[2] : 0, l.way ? l.wide : -1, l.col[0], l.col[1], l.col[2], l.much], 4 + i * 12); }); Q.writeBuffer(frameU, 352, nl); var fl = new Float32Array(96); (how.floors || []).slice(0, 24).forEach(function (b, i) { fl.set(b, i * 4); }); Q.writeBuffer(frameU, 608, fl);
      var lv = new Float32Array(56), N = g.squares, at = [], x = eye[0], z = eye[2]; for (k = 0; k < grid.levels; k++) { var s = grid.first * Math.pow(2, k), cx = Math.floor(x / (2 * s)) * 2 * s, cz = Math.floor(z / (2 * s)) * 2 * s; at.push([cx, cz, s]); lv.set([cx, cz, s, k === grid.levels - 1 ? 1 : 0], k * 4); } Q.writeBuffer(levelU, 0, lv);

      // Which trees, decided on the chip
      var winter = sim.snow > 0.3, D = new Uint32Array(L.sorts * 3 * 4), counts = L.names.map(function (n) { var full = places['full:' + (winter && places['full:' + n + 'snow'] ? n + 'snow' : n)], far = places['far:' + (winter && places['far:' + n + 'snow'] ? n + 'snow' : n)]; return [full, far, full]; });
      for (i = 0; i < 3; i++) counts.forEach(function (c, j) { D.set([c[i].verts, 0, c[i].first, 0], (i * L.sorts + j) * 4); }); Q.writeBuffer(L.draws, 0, D);
      var cut = new ArrayBuffer(128), cf = new Float32Array(cut), cu = new Uint32Array(cut), row = function (n) { return [see[n], see[4 + n], see[8 + n]]; }, r0 = row(0), r1 = row(1), r3 = row(3); cf.set([eye[0], eye[1], eye[2], 0]); [[1, r0], [-1, r0], [1, r1], [-1, r1]].forEach(function (q, j) { var v = [0, 1, 2].map(function (n) { return r3[n] + q[0] * q[1][n]; }), l = Math.hypot(v[0], v[1], v[2]); cf.set([v[0] / l, v[1] / l, v[2] / l, 0], 4 + j * 4); });
      cf.set([g.near, Math.min(g.far, snowing > 0.5 ? 700 : 1e9), 85], 20); cu[23] = L.tally; cu[24] = L.most; Q.writeBuffer(L.cutU, 0, cut); var c = enc.beginComputePass(); c.setPipeline(sortP); c.setBindGroup(0, L.sortG); c.dispatchWorkgroups(Math.ceil(L.tally / 64)); c.end();

      var items = how.items.slice(0, ONES); items.forEach(function (o, j) { oneData.set(o.at, j * 64); oneData.set([o.snow ? 1 : 0, o.line === undefined ? 1.6 : o.line, -1, 0], j * 64 + 16); }); if (items.length) Q.writeBuffer(oneU, 0, oneData, 0, items.length * 64);
      function ones(p, line) { items.forEach(function (o, j) { if (line === 'dark' ? o.dark === false : o.hide || (line && o.line === 0)) return; var q = places[o.part]; p.setBindGroup(2, oneG, [j * 256]); p.draw(q.verts, 1, q.first); }); }
      function crowds(p, from, to) { for (var q = from; q < to; q++) for (var j = 0; j < L.sorts; j++) { p.setBindGroup(2, L.crowdG, [(q * L.sorts + j) * 256]); p.drawIndirect(L.draws, (q * L.sorts + j) * 16); } }
      var p = enc.beginRenderPass({ colorAttachments: [], depthStencilAttachment: { view: darkTex.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } }); p.setBindGroup(0, L.frameG); p.setBindGroup(1, nothing); p.setVertexBuffer(0, cornerB); p.setPipeline(P.crowdDark); crowds(p, 2, 3); p.setPipeline(P.oneDark); ones(p, 'dark'); p.end();

      var out = ctx.getCurrentTexture().createView(); p = enc.beginRenderPass({ colorAttachments: [{ view: colorTex ? colorTex.createView() : out, resolveTarget: colorTex ? out : undefined, loadOp: 'clear', storeOp: colorTex ? 'discard' : 'store', clearValue: { r: A.haze[0], g: A.haze[1], b: A.haze[2], a: 1 } }], depthStencilAttachment: { view: depthTex.createView(), depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'discard' } });
      p.setBindGroup(0, L.frameG); p.setBindGroup(1, darkG); p.setVertexBuffer(0, cornerB); p.setPipeline(P.one); ones(p); p.setPipeline(P.oneLine); ones(p, 'line'); p.setPipeline(P.crowd); crowds(p, 0, 2); p.setPipeline(P.crowdLine); crowds(p, 0, 1);
      p.setPipeline(P.ground); p.setBindGroup(2, levelG); p.setIndexBuffer(grid.index, 'uint32'); for (k = 0; k < grid.levels; k++) { var v = 0; if (k) v = 1 + (at[k - 1][0] > at[k][0] + 1e-6 ? 1 : 0) + (at[k - 1][1] > at[k][1] + 1e-6 ? 2 : 0); p.drawIndexed(grid.n[v], 1, grid.at[v], 0, k); }
      if (sim.snow < 0.45) { p.setPipeline(P.tufts); p.draw(places.grass.verts, 44 * 44, places.grass.first); }
      p.setPipeline(P.sky); p.draw(3);
      if (how.fire && how.fire.big > 0.02) { var fb = how.fire, tongues = Math.round(5 + fb.big * 4); Q.writeBuffer(fireU, 0, new Float32Array([fb.at[0], fb.at[1], fb.at[2], fb.big, tongues, 0.14 + fb.big * 0.11, fb.wind[0], fb.wind[1]])); p.setPipeline(P.flame); p.setBindGroup(1, fireG, [0]); p.draw(378, tongues * 3 + (how.still ? 0 : 3)); p.setBindGroup(1, darkG); }
      if (snowing > 0.02) { p.setPipeline(P.flakes); p.draw(4, how.still ? 400 : g.samples > 1 ? 5200 : 2600); }
      var puffs = g.puffs.slice(-400); if (puffs.length) { puffs.forEach(function (o, j) { puffData.set([o.x, o.y, o.z, o.r, o.c[0], o.c[1], o.c[2], o.a], j * 8); }); Q.writeBuffer(puffB, 0, puffData, 0, puffs.length * 8); p.setPipeline(P.puffs); p.setVertexBuffer(0, puffB); p.draw(4, puffs.length); }
      p.end(); Q.submit([enc.finish()]);
    }
    g.truck = kitted.truck; g.places = places; return { gpu: g };
  }
  return { start: start, times: times, move: move, turnX: turnX, turnY: turnY, turnZ: turnZ, size: size };
})();
