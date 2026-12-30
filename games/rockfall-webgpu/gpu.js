// Rockfall's renderer again, in WebGPU: the same look as ../../assets/3d/gl.js, call for call, so draw.js can use either.
// The one real difference is the little pieces: here the graphics chip moves them itself, in a compute shader, and the
// page never touches them after they're thrown.
//   ROCKFALL_GPU.create(canvas, device)    a renderer. Like the WebGL one, but nothing shows until end() is called
window.ROCKFALL_GPU = (function () {
  'use strict';
  var GL = window.CONVOY_GL, P = window.ROCKFALL_PIECES, ONE = GL.M.make();

  var VIEW = 'struct View { see: mat4x4f, sky: mat4x4f, haze: vec4f, far: vec4f, eye: vec4f, sun: vec4f, line: vec4f, pixel: vec4f, right: vec4f, up: vec4f };' +
    '@group(0) @binding(0) var<uniform> view: View;';
  // Haze in steps, by how far away it is
  var HAZE = 'fn haze(c: vec3f, w: vec3f) -> vec3f { var h = clamp((distance(w, view.eye.xyz) - view.far.x) / view.far.y, 0.0, 1.0); h = floor(h * view.far.z + 0.5) / view.far.z; return mix(c, view.haze.rgb, h * view.haze.a); }';
  var SHADE = 'fn shade(n: vec3f) -> f32 { let d = dot(n, view.sun.xyz); if (d > 0.62) { return 1.0; } if (d > 0.12) { return 0.9; } if (d > -0.35) { return 0.76; } return 0.64; }';
  // WebGL's depth runs -1 to 1 and WebGPU's 0 to 1
  var DEPTH = 'fn depth(p: vec4f) -> vec4f { return vec4f(p.xy, (p.z + p.w) * 0.5, p.w); }';
  var LIT = 'struct V { @builtin(position) at: vec4f, @location(0) color: vec4f, @location(1) world: vec3f };' +
    '@fragment fn fs(v: V) -> @location(0) vec4f { return vec4f(haze(v.color.rgb, v.world), 1.0); }';

  var SOLID = VIEW + HAZE + SHADE + DEPTH + LIT + '@group(0) @binding(1) var<storage, read> models: array<mat4x4f>;' +
    '@vertex fn solid(@location(0) at: vec3f, @location(1) face: vec4f, @location(2) soft: vec4f, @location(3) color: vec4f, @builtin(instance_index) i: u32) -> V {' +
    ' let m = models[i]; let w = m * vec4f(at, 1.0); let n = normalize(mat3x3f(m[0].xyz, m[1].xyz, m[2].xyz) * face.xyz);' +
    ' return V(depth(view.see * w), vec4f(color.rgb * mix(shade(n), 1.0, step(0.5, color.a)), 1.0), w.xyz); }' +
    // The outline: the same shapes again, a little bigger and inside out, so only a rim shows
    '@vertex fn line(@location(0) at: vec3f, @location(2) soft: vec4f, @builtin(instance_index) i: u32) -> V {' +
    ' let m = models[i]; let w = m * vec4f(at, 1.0); var c = view.see * w; let s = mat3x3f(m[0].xyz, m[1].xyz, m[2].xyz) * soft.xyz;' +
    ' let p = (view.see * vec4f(s, 0.0)).xy / view.pixel.xy; let l = length(p); let wide = min(view.line.a, 42.0 * view.line.a / max(c.w, 1.0));' +
    ' if (l > 0.0001) { c = vec4f(c.xy + p / l * wide * view.pixel.xy * c.w, c.zw); }' +
    ' return V(depth(c), vec4f(view.line.rgb, 1.0), w.xyz); }';

  var SKY = VIEW + 'struct V { @builtin(position) at: vec4f, @location(0) color: vec3f };' +
    '@vertex fn vs(@location(0) at: vec3f, @location(1) color: vec3f) -> V { let p = view.sky * vec4f(at, 1.0); return V(vec4f(p.xy, p.w * 0.9999, p.w), color); }' +
    '@fragment fn fs(v: V) -> @location(0) vec4f { return vec4f(v.color, 1.0); }';

  var PUFF = VIEW + HAZE + DEPTH + 'struct V { @builtin(position) at: vec4f, @location(0) color: vec4f, @location(1) world: vec3f, @location(2) corner: vec2f };' +
    '@vertex fn vs(@location(0) at: vec4f, @location(1) corner: vec2f, @location(2) color: vec4f) -> V { let w = at.xyz + (view.right.xyz * corner.x + view.up.xyz * corner.y) * at.w; return V(depth(view.see * vec4f(w, 1.0)), color, w, corner); }' +
    '@fragment fn fs(v: V) -> @location(0) vec4f { if (dot(v.corner, v.corner) > 1.0) { discard; } return vec4f(haze(v.color.rgb, v.world), v.color.a); }';

  // p: where, and how far round. v: speed, and how fast it spins. m: size, age, resting, color
  var PIECE = 'struct Piece { p: vec4f, v: vec4f, m: vec4f };';
  var DRAW_PIECES = VIEW + HAZE + SHADE + DEPTH + LIT + PIECE + '@group(0) @binding(1) var<storage, read> pieces: array<Piece>;' +
    '@vertex fn vs(@location(0) corner: vec3f, @location(1) normal: vec3f, @builtin(instance_index) i: u32) -> V {' +
    ' let q = pieces[i]; let seed = fract(q.m.x * 91.7) * 6.2831853; let k = normalize(vec3f(cos(seed), 0.7, sin(seed)));' +
    ' let c = cos(q.p.w); let s = sin(q.p.w);' +
    ' let x = corner * c + cross(k, corner) * s + k * dot(k, corner) * (1.0 - c);' +
    ' let n = normal * c + cross(k, normal) * s + k * dot(k, normal) * (1.0 - c);' +
    ' let w = q.p.xyz + x * q.m.x; let u = u32(q.m.w);' +
    ' let color = vec3f(f32((u >> 16u) & 255u), f32((u >> 8u) & 255u), f32(u & 255u)) / 255.0;' +
    ' return V(depth(view.see * vec4f(w, 1.0)), vec4f(color * shade(n), 1.0), w); }';
  // The same steps as ROCKFALL_PIECES.fly() does in JavaScript for the WebGL side
  var MOVE = PIECE + 'struct Land { dt: f32, n: f32, cell: f32, half: f32 };' +
    '@group(0) @binding(0) var<storage, read_write> pieces: array<Piece>; @group(0) @binding(1) var<uniform> land: Land; @group(0) @binding(2) var<storage, read> heights: array<f32>;' +
    'fn ground(x: f32, z: f32) -> f32 { let n = u32(land.n); let fx = clamp((x + land.half) / land.cell, 0.0, land.n - 1.001); let fz = clamp((z + land.half) / land.cell, 0.0, land.n - 1.001);' +
    ' let i = u32(fx); let j = u32(fz); let u = fx - f32(i); let v = fz - f32(j);' +
    ' let a = heights[j * n + i]; let b = heights[j * n + i + 1u]; let c = heights[(j + 1u) * n + i]; let d = heights[(j + 1u) * n + i + 1u];' +
    ' if (u + v <= 1.0) { return a + (b - a) * u + (c - a) * v; } return d + (c - d) * (1.0 - u) + (b - d) * (1.0 - v); }' +
    '@compute @workgroup_size(64) fn move_all(@builtin(global_invocation_id) id: vec3u) {' +
    ' if (id.x >= arrayLength(&pieces)) { return; } var q = pieces[id.x]; if (q.m.z > 0.5 || q.m.x == 0.0) { return; }' +
    ' let dt = land.dt; q.m.y = q.m.y + dt; q.v.y = q.v.y - 18.0 * dt; q.p = vec4f(q.p.xyz + q.v.xyz * dt, q.p.w);' +
    ' let floor_at = ground(q.p.x, q.p.z) + q.m.x * 0.4;' +
    ' if (q.p.y < floor_at) { q.p.y = floor_at;' +
    '  if (q.v.y < -3.0) { q.v = vec4f(q.v.x * 0.7, -q.v.y * 0.35, q.v.z * 0.7, q.v.w * 0.7); }' +
    '  else { let k = exp(-dt * 3.0);' +
    '   let sx = (ground(q.p.x + 2.0, q.p.z) - ground(q.p.x - 2.0, q.p.z)) / 4.0; let sz = (ground(q.p.x, q.p.z + 2.0) - ground(q.p.x, q.p.z - 2.0)) / 4.0;' +
    '   q.v = vec4f(q.v.x * k - sx * 8.0 * dt, 0.0, q.v.z * k - sz * 8.0 * dt, q.v.w * k);' +
    '   if (length(q.v.xz) < 1.2 || q.m.y > 9.0) { q.m.z = 1.0; } } }' +
    ' q.p.w = q.p.w + q.v.w * dt; if (q.m.y > 14.0) { q.m.z = 1.0; } pieces[id.x] = q; }';

  function create(canvas, device) {
    var ctx = canvas.getContext('webgpu'); if (!ctx) return null;
    var format = navigator.gpu.getPreferredCanvasFormat(), U = GPUBufferUsage, S = GPUShaderStage, SAMPLES = 4;
    ctx.configure({ device: device, format: format, alphaMode: 'opaque' });
    var R = { draws: 0, triangles: 0 }, W = 1, H = 1, px = 1;
    function buffer(size, usage) { return device.createBuffer({ size: Math.ceil(size / 4) * 4, usage: usage | U.COPY_DST }); }
    function filled(data, usage) { var b = buffer(data.byteLength, usage); device.queue.writeBuffer(b, 0, data); return b; }
    var viewData = new Float32Array(64), viewBuffer = buffer(viewData.byteLength, U.UNIFORM);

    function layout(entries) { return device.createBindGroupLayout({ entries: entries }); }
    var justView = layout([{ binding: 0, visibility: S.VERTEX | S.FRAGMENT, buffer: {} }]);
    var withList = layout([{ binding: 0, visibility: S.VERTEX | S.FRAGMENT, buffer: {} }, { binding: 1, visibility: S.VERTEX, buffer: { type: 'read-only-storage' } }]);
    var moving = layout([{ binding: 0, visibility: S.COMPUTE, buffer: { type: 'storage' } }, { binding: 1, visibility: S.COMPUTE, buffer: {} }, { binding: 2, visibility: S.COMPUTE, buffer: { type: 'read-only-storage' } }]);
    function group(l, list) { return device.createBindGroup({ layout: l, entries: list.map(function (b, i) { return { binding: i, resource: { buffer: b } }; }) }); }
    var skyGroup = group(justView, [viewBuffer]);
    function module(code) { return device.createShaderModule({ code: code }); }
    function pipeline(l, code, vs, buffers, o) {
      var m = module(code), target = { format: format };
      if (o.blend) target.blend = { color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } };
      return device.createRenderPipeline({
        layout: device.createPipelineLayout({ bindGroupLayouts: [l] }), vertex: { module: m, entryPoint: vs, buffers: buffers }, fragment: { module: m, entryPoint: 'fs', targets: [target] },
        primitive: { topology: 'triangle-list', cullMode: o.cull || 'none', frontFace: 'ccw' }, multisample: { count: SAMPLES },
        depthStencil: { format: 'depth24plus', depthWriteEnabled: !!o.write, depthCompare: o.test === false ? 'always' : 'less' }
      });
    }
    function attrs(stride, list) { return { arrayStride: stride, attributes: list.map(function (a, i) { return { shaderLocation: a[2] === undefined ? i : a[2], offset: a[0], format: a[1] }; }) }; }
    var meshLayout = [attrs(24, [[0, 'float32x3'], [12, 'snorm8x4'], [16, 'snorm8x4'], [20, 'unorm8x4']])];
    var lineLayout = [attrs(24, [[0, 'float32x3', 0], [16, 'snorm8x4', 2]])];
    var solid = pipeline(withList, SOLID, 'solid', meshLayout, { cull: 'back', write: true });
    var line = pipeline(withList, SOLID, 'line', lineLayout, { cull: 'front', write: true });
    var sky = pipeline(justView, SKY, 'vs', [attrs(24, [[0, 'float32x3'], [12, 'float32x3']])], { test: false });
    var puff = pipeline(justView, PUFF, 'vs', [attrs(28, [[0, 'float32x4'], [16, 'float32x2'], [24, 'unorm8x4']])], { blend: true });
    var bits = pipeline(withList, DRAW_PIECES, 'vs', [attrs(24, [[0, 'float32x3'], [12, 'float32x3']])], { cull: 'back', write: true });
    var mover = device.createComputePipeline({ layout: device.createPipelineLayout({ bindGroupLayouts: [moving] }), compute: { module: module(MOVE), entryPoint: 'move_all' } });

    // Where each thing drawn this frame is
    var room = 512, matrices = new Float32Array(room * 16), models = buffer(matrices.byteLength, U.STORAGE), modelGroup = group(withList, [viewBuffer, models]), used = 0;
    var color = null, depth = null, wide = 0, tall = 0;
    var frame = null;

    R.size = function (w, h, ratio) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); px = ratio; };
    R.window = function (x, y, w, h, hex) {
      W = w; H = h; var c = GL.rgb(hex); frame = { clear: { r: c[0] / 255, g: c[1] / 255, b: c[2] / 255, a: 1 }, sky: null, solid: [], line: [], puffs: null, pieces: false }; used = 0;
    };
    R.flat = function (mesh, see) { if (!mesh.gbuf) mesh.gbuf = filled(mesh.data, U.VERTEX); frame.sky = mesh; viewData.set(see, 16); };
    function send(mesh) { if (!mesh.gbuf) { var r = GL.prepare(mesh); mesh.gbuf = filled(r.data, U.VERTEX); } return mesh.gbuf; }
    R.solid = function (items, v) {
      var c = v.line ? GL.rgb(v.line) : [0, 0, 0];
      viewData.set(v.see, 0);
      viewData.set([v.haze[0] / 255, v.haze[1] / 255, v.haze[2] / 255, v.thick, v.from, v.over, v.steps || 6, 0, v.eye[0], v.eye[1], v.eye[2], 0, v.sun[0], v.sun[1], v.sun[2], 0,
        c[0] / 255, c[1] / 255, c[2] / 255, v.wide || 1.6, 2 * px / W, 2 * px / H, 0, 0, v.right[0], v.right[1], v.right[2], 0, v.up[0], v.up[1], v.up[2], 0], 32);
      items.forEach(function (o) {
        send(o.mesh);
        if (used === room) { // More things than ever before: make room
          room *= 2; var more = new Float32Array(room * 16); more.set(matrices); matrices = more; models.destroy(); models = buffer(matrices.byteLength, U.STORAGE); modelGroup = group(withList, [viewBuffer, models]);
        }
        matrices.set(o.at || ONE, used * 16);
        var d = { mesh: o.mesh, i: used++ }; frame.solid.push(d); if (v.line && o.line !== false) frame.line.push(d);
      });
    };
    var CORNERS = [-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1], dust = null, dustData = null;
    R.puffs = function (list) {
      if (!list.length) return;
      var n = list.length * 6, i, j; if (!dustData || dustData.byteLength < n * 28) { dustData = new ArrayBuffer(Math.max(n, 600) * 28 * 2); if (dust) dust.destroy(); dust = buffer(dustData.byteLength, U.VERTEX); }
      var f = new Float32Array(dustData), b = new Uint8Array(dustData), at0 = frame.puffs ? frame.puffs : 0;
      for (i = 0; i < list.length; i++) for (j = 0; j < 6; j++) { var o = list[i], at = at0 + i * 6 + j, c = GL.rgb(o.color); f[at * 7] = o.x; f[at * 7 + 1] = o.y; f[at * 7 + 2] = o.z; f[at * 7 + 3] = o.r; f[at * 7 + 4] = CORNERS[j * 2]; f[at * 7 + 5] = CORNERS[j * 2 + 1]; b[at * 28 + 24] = c[0]; b[at * 28 + 25] = c[1]; b[at * 28 + 26] = c[2]; b[at * 28 + 27] = Math.round(o.a * 255); }
      frame.puffs = at0 + n;
    };
    R.free = function (mesh) { if (mesh.gbuf) mesh.gbuf.destroy(); mesh.gbuf = null; };

    // ---------- The little pieces ----------

    var shape = filled(P.shape, U.VERTEX), land = buffer(16, U.UNIFORM), heights = null, landData = new Float32Array(4), owed = 0;
    function pool() {
      var b = buffer(P.MOST * 48, U.STORAGE);
      return { buffer: b, head: 0, n: 0, live: 0, draw: null, move: null };
    }
    function wire(p) { p.draw = group(withList, [viewBuffer, p.buffer]); p.move = heights ? group(moving, [p.buffer, land, heights]) : null; }
    var main = pool(), spare = null, now = main; // spare is only for replays, so it waits for one
    function empty(p) { var e = device.createCommandEncoder(); e.clearBuffer(p.buffer); device.queue.submit([e.finish()]); p.head = p.n = 0; p.live = 0; }
    R.pieces = {
      ground: function (g) {
        if (heights) heights.destroy(); heights = filled(g.h, U.STORAGE); landData.set([0, g.n, g.cell, g.half]); wire(main); if (spare) wire(spare);
      },
      // list: 12 numbers a piece, as ROCKFALL_PIECES.burst() makes them
      add: function (list) {
        var n = list.length / 12, at = 0;
        while (at < n) { var run = Math.min(n - at, P.MOST - now.head); device.queue.writeBuffer(now.buffer, now.head * 48, list, at * 12, run * 12); at += run; now.head = (now.head + run) % P.MOST; now.n = Math.min(P.MOST, now.n + run); }
        now.live = 15;
      },
      move: function (dt) { owed += dt; },
      draw: function () { frame.pieces = true; },
      clear: function () { empty(main); if (spare) empty(spare); now = main; },
      // Puts the pieces away for a replay, which throws its own, and returns how to get them back
      aside: function () { if (!spare) { spare = pool(); wire(spare); } empty(spare); now = spare; return function () { now = main; }; },
      count: function () { return now.n; }
    };

    R.end = function () {
      if (!frame) return;
      if (canvas.width !== wide || canvas.height !== tall) {
        wide = canvas.width; tall = canvas.height; if (color) { color.destroy(); depth.destroy(); }
        color = device.createTexture({ size: [wide, tall], format: format, sampleCount: SAMPLES, usage: GPUTextureUsage.RENDER_ATTACHMENT });
        depth = device.createTexture({ size: [wide, tall], format: 'depth24plus', sampleCount: SAMPLES, usage: GPUTextureUsage.RENDER_ATTACHMENT });
      }
      device.queue.writeBuffer(viewBuffer, 0, viewData);
      if (used) device.queue.writeBuffer(models, 0, matrices, 0, used * 16);
      if (frame.puffs) device.queue.writeBuffer(dust, 0, dustData, 0, frame.puffs * 28);
      var e = device.createCommandEncoder(), p = now;
      if (owed > 0 && p.live > 0 && p.n && p.move) {
        landData[0] = Math.min(owed, 1 / 20); device.queue.writeBuffer(land, 0, landData);
        var c = e.beginComputePass(); c.setPipeline(mover); c.setBindGroup(0, p.move); c.dispatchWorkgroups(Math.ceil(p.n / 64)); c.end();
        p.live -= owed;
      }
      owed = 0;
      var pass = e.beginRenderPass({
        colorAttachments: [{ view: color.createView(), resolveTarget: ctx.getCurrentTexture().createView(), clearValue: frame.clear, loadOp: 'clear', storeOp: 'discard' }],
        depthStencilAttachment: { view: depth.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'discard' }
      });
      R.draws = 0; R.triangles = 0;
      function one(d) { pass.setVertexBuffer(0, d.mesh.gbuf); pass.draw(d.mesh.ready.count, 1, 0, d.i); R.draws++; R.triangles += d.mesh.ready.count / 3; }
      if (frame.sky) { pass.setPipeline(sky); pass.setBindGroup(0, skyGroup); pass.setVertexBuffer(0, frame.sky.gbuf); pass.draw(frame.sky.count); }
      pass.setBindGroup(0, modelGroup);
      pass.setPipeline(solid); frame.solid.forEach(one);
      pass.setPipeline(line); frame.line.forEach(one);
      if (frame.pieces && p.n) { pass.setPipeline(bits); pass.setBindGroup(0, p.draw); pass.setVertexBuffer(0, shape); pass.draw(P.shape.length / 6, p.n); R.draws++; }
      if (frame.puffs) { pass.setPipeline(puff); pass.setBindGroup(0, skyGroup); pass.setVertexBuffer(0, dust); pass.draw(frame.puffs); R.draws++; }
      pass.end(); device.queue.submit([e.finish()]); frame = null;
    };
    return R;
  }
  return { create: create };
})();
