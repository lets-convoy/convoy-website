// The lots of little pieces that fly off whatever gets hit. The graphics chip moves them itself (transform feedback),
// reading them from one buffer and writing them to another, then swapping, so the page never touches a piece after it's
// thrown. That needs WebGL 2: without it there are none, and only the wheels, fenders and coolers fly. Only looks: the
// rules never know.
//   ROCKFALL_PIECES.burst(n, x, y, z, vx, vz, paint)   n new pieces, to hand to add()
//   var P = ROCKFALL_PIECES.create(R)                  or null
//   P.ground(g)          the land they fall on
//   P.add(list), P.move(dt), P.draw(view), P.clear(), P.count()
//   P.aside()            puts them away for a replay, which throws its own, and returns how to get them back
window.ROCKFALL_PIECES = (function () {
  'use strict';
  var GL = window.CONVOY_GL;
  var MOST = 65536; // Pieces that can be lying about at once. Past this, the oldest are used again
  // A splinter: four corners, four flat faces. Corner then normal, three to a face
  var shape = (function () {
    var p = [[0.9, -0.3, 0], [-0.6, -0.3, 0.6], [-0.5, -0.3, -0.7], [0, 0.5, 0]], out = [];
    [[0, 1, 2], [0, 3, 1], [1, 3, 2], [2, 3, 0]].forEach(function (f) {
      var a = p[f[0]], b = p[f[1]], c = p[f[2]], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      var n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(n[0], n[1], n[2]);
      // Wound to look outward from the middle
      if (n[0] * (a[0] + b[0] + c[0]) + n[1] * (a[1] + b[1] + c[1]) + n[2] * (a[2] + b[2] + c[2]) < 0) { var t = b; b = c; c = t; l = -l; }
      [a, b, c].forEach(function (q) { out.push(q[0], q[1], q[2], n[0] / l, n[1] / l, n[2] / l); });
    });
    return new Float32Array(out);
  })();
  function packed(hex) { var c = GL.rgb(hex); return c[0] * 65536 + c[1] * 256 + c[2]; }
  var BITS = ['#4A4C4E', '#22333F', '#111B22', '#E0A23A', '#8FA3AB', '#FBF6EA'].map(packed);

  // Twelve numbers a piece: x, y, z, turn, vx, vy, vz, spin, size, age, resting, color
  function burst(n, x, y, z, vx, vz, paint) {
    var out = new Float32Array(n * 12), body = packed(paint);
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, speed = 2 + Math.random() * Math.random() * 24, o = i * 12;
      out[o] = x + (Math.random() - 0.5) * 3; out[o + 1] = y + 0.5 + Math.random() * 3; out[o + 2] = z + (Math.random() - 0.5) * 3; out[o + 3] = Math.random() * 6;
      out[o + 4] = vx * 0.5 + Math.cos(a) * speed; out[o + 5] = 4 + Math.random() * 22; out[o + 6] = vz * 0.5 + Math.sin(a) * speed; out[o + 7] = 3 + Math.random() * 14;
      out[o + 8] = 0.15 + Math.random() * Math.random() * 0.45; out[o + 11] = Math.random() < 0.6 ? body : BITS[Math.floor(Math.random() * BITS.length)];
    }
    return out;
  }

  var HEAD = '#version 300 es\nprecision highp float; precision highp sampler2D;';
  // p: where, and how far round. v: speed, and how fast it spins. m: size, age, resting, color. The same steps as the other two
  var MOVE = HEAD + 'layout(location = 0) in vec4 aP; layout(location = 1) in vec4 aV; layout(location = 2) in vec4 aM; out vec4 oP; out vec4 oV; out vec4 oM;' +
    'uniform sampler2D uHeights; uniform float uDt; uniform float uN; uniform float uCell; uniform float uHalf;' +
    'float ground(float x, float z) { float fx = clamp((x + uHalf) / uCell, 0.0, uN - 1.001), fz = clamp((z + uHalf) / uCell, 0.0, uN - 1.001); ivec2 i = ivec2(int(fx), int(fz)); float u = fx - float(i.x), v = fz - float(i.y);' +
    ' float a = texelFetch(uHeights, i, 0).r, b = texelFetch(uHeights, i + ivec2(1, 0), 0).r, c = texelFetch(uHeights, i + ivec2(0, 1), 0).r, d = texelFetch(uHeights, i + ivec2(1, 1), 0).r;' +
    ' return u + v <= 1.0 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1.0 - u) + (b - d) * (1.0 - v); }' +
    'void main() { vec4 p = aP, v = aV, m = aM; if (m.z < 0.5 && m.x > 0.0) { float dt = uDt; m.y += dt; v.y -= 18.0 * dt; p.xyz += v.xyz * dt; float low = ground(p.x, p.z) + m.x * 0.4;' +
    ' if (p.y < low) { p.y = low;' +
    '  if (v.y < -3.0) { v = vec4(v.x * 0.7, -v.y * 0.35, v.z * 0.7, v.w * 0.7); }' +
    '  else { float k = exp(-dt * 3.0); float sx = (ground(p.x + 2.0, p.z) - ground(p.x - 2.0, p.z)) / 4.0, sz = (ground(p.x, p.z + 2.0) - ground(p.x, p.z - 2.0)) / 4.0;' +
    '   v = vec4(v.x * k - sx * 8.0 * dt, 0.0, v.z * k - sz * 8.0 * dt, v.w * k); if (length(v.xz) < 1.2 || m.y > 9.0) { m.z = 1.0; } } }' +
    ' p.w += v.w * dt; if (m.y > 14.0) { m.z = 1.0; } } oP = p; oV = v; oM = m; }';
  var NONE = HEAD + 'out vec4 nothing; void main() { nothing = vec4(0.0); }';
  var VS = HEAD + 'layout(location = 0) in vec3 aCorner; layout(location = 1) in vec3 aNormal; layout(location = 2) in vec4 aPiece; layout(location = 3) in vec4 aM;' +
    'uniform mat4 uSee; uniform vec3 uSun; uniform vec3 uEye; uniform vec4 uHaze; uniform vec4 uFar; out vec3 vColor;' +
    'void main() { float seed = fract(aM.x * 91.7) * 6.2831853; vec3 k = normalize(vec3(cos(seed), 0.7, sin(seed))); float c = cos(aPiece.w), s = sin(aPiece.w);' +
    ' vec3 x = aCorner * c + cross(k, aCorner) * s + k * dot(k, aCorner) * (1.0 - c);' +
    ' vec3 n = aNormal * c + cross(k, aNormal) * s + k * dot(k, aNormal) * (1.0 - c);' +
    ' vec3 w = aPiece.xyz + x * aM.x; float d = dot(n, uSun); float t = d > 0.62 ? 1.0 : d > 0.12 ? 0.9 : d > -0.35 ? 0.76 : 0.64;' +
    ' uint u = uint(aM.w); vec3 color = vec3(float((u >> 16u) & 255u), float((u >> 8u) & 255u), float(u & 255u)) / 255.0;' +
    ' float h = clamp((distance(w, uEye) - uFar.x) / uFar.y, 0.0, 1.0); h = floor(h * uFar.z + 0.5) / uFar.z;' +
    ' vColor = mix(color * t, uHaze.rgb, h * uHaze.a); gl_Position = uSee * vec4(w, 1.0); }';
  var FS = HEAD + 'in vec3 vColor; out vec4 color; void main() { color = vec4(vColor, 1.0); }';

  // R: a CONVOY_GL renderer. null when it isn't on WebGL 2, or the graphics chip turns its nose up at this
  function create(R) {
    if (!window.WebGL2RenderingContext || !(R.gl instanceof WebGL2RenderingContext)) return null;
    var gl = R.gl, made = null, land = null, owed = 0, main = null, spare = null, now = null;
    function program(vs, fs, keep) {
      var p = gl.createProgram();
      [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (s) { var o = gl.createShader(s[0]); gl.shaderSource(o, s[1]); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); });
      if (keep) gl.transformFeedbackVaryings(p, keep, gl.INTERLEAVED_ATTRIBS);
      gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p)); return p;
    }
    function uniforms(p, names) { var u = {}; names.forEach(function (n) { u[n] = gl.getUniformLocation(p, n); }); return u; }
    function make() {
      var move = program(MOVE, NONE, ['oP', 'oV', 'oM']), draw = program(VS, FS), corners = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, corners); gl.bufferData(gl.ARRAY_BUFFER, shape, gl.STATIC_DRAW);
      made = { move: move, moveU: uniforms(move, ['uHeights', 'uDt', 'uN', 'uCell', 'uHalf']), draw: draw, drawU: uniforms(draw, ['uSee', 'uSun', 'uEye', 'uHaze', 'uFar']), corners: corners, heights: gl.createTexture() };
      if (land) lay();
    }
    // The height of the ground, as a picture the chip can look things up in
    function lay() {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, made.heights);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, land.n, land.n, 0, gl.RED, gl.FLOAT, land.h);
      [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(function (f) { gl.texParameteri(gl.TEXTURE_2D, f, gl.NEAREST); });
    }
    // Ways of reading a buffer are kept apart from the rest of the renderer's, so nothing needs putting back
    function reading(list) {
      var v = gl.createVertexArray(); gl.bindVertexArray(v);
      list.forEach(function (a) { gl.bindBuffer(gl.ARRAY_BUFFER, a[1]); gl.enableVertexAttribArray(a[0]); gl.vertexAttribPointer(a[0], a[2], gl.FLOAT, false, a[3], a[4]); gl.vertexAttribDivisor(a[0], a[5] || 0); });
      gl.bindVertexArray(null); return v;
    }
    function pool() {
      var p = { b: [], move: [], draw: [], at: 0, head: 0, n: 0, live: 0 };
      [0, 1].forEach(function (i) { p.b[i] = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, p.b[i]); gl.bufferData(gl.ARRAY_BUFFER, MOST * 48, gl.DYNAMIC_COPY); });
      p.b.forEach(function (b, i) {
        p.move[i] = reading([[0, b, 4, 48, 0], [1, b, 4, 48, 16], [2, b, 4, 48, 32]]);
        p.draw[i] = reading([[0, made.corners, 3, 24, 0], [1, made.corners, 3, 24, 12], [2, b, 4, 48, 0, 1], [3, b, 4, 48, 32, 1]]);
      });
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      return p;
    }
    function ready() { if (!made) { make(); main = now = pool(); spare = null; } }
    function step(p, dt) {
      var u = made.moveU;
      gl.useProgram(made.move); gl.uniform1i(u.uHeights, 0); gl.uniform1f(u.uDt, dt); gl.uniform1f(u.uN, land.n); gl.uniform1f(u.uCell, land.cell); gl.uniform1f(u.uHalf, land.half);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, made.heights);
      gl.bindVertexArray(p.move[p.at]); gl.bindBuffer(gl.ARRAY_BUFFER, null); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, p.b[1 - p.at]);
      gl.enable(gl.RASTERIZER_DISCARD); gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, p.n); gl.endTransformFeedback(); gl.disable(gl.RASTERIZER_DISCARD);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null); gl.bindVertexArray(null); p.at = 1 - p.at;
    }
    gl.canvas.addEventListener('webglcontextrestored', function () { made = main = spare = now = null; });
    // Made now, so a chip that can't is found out before anything depends on it
    try { ready(); } catch (e) { return null; }
    return {
      ground: function (g) { land = g; if (made) lay(); },
      // list: 12 numbers a piece, which is just how they're kept
      add: function (list) {
        ready();
        var n = list.length / 12, at = 0;
        gl.bindBuffer(gl.ARRAY_BUFFER, now.b[now.at]);
        while (at < n) { var run = Math.min(n - at, MOST - now.head); gl.bufferSubData(gl.ARRAY_BUFFER, now.head * 48, list, at * 12, run * 12); at += run; now.head = (now.head + run) % MOST; now.n = Math.min(MOST, now.n + run); }
        gl.bindBuffer(gl.ARRAY_BUFFER, null); now.live = 15;
      },
      move: function (dt) { owed += dt; },
      draw: function (v) {
        var p = now, dt = Math.min(owed, 1 / 20); owed = 0;
        if (!p || !p.n || !land) return;
        if (dt > 0 && p.live > 0) { step(p, dt); p.live -= dt; }
        var u = made.drawU;
        gl.useProgram(made.draw);
        gl.uniformMatrix4fv(u.uSee, false, v.see); gl.uniform3fv(u.uSun, v.sun); gl.uniform3fv(u.uEye, v.eye);
        gl.uniform4f(u.uHaze, v.haze[0] / 255, v.haze[1] / 255, v.haze[2] / 255, v.thick); gl.uniform4f(u.uFar, v.from, v.over, v.steps || 6, 0);
        gl.bindVertexArray(p.draw[p.at]); gl.drawArraysInstanced(gl.TRIANGLES, 0, shape.length / 6, p.n); gl.bindVertexArray(null);
      },
      clear: function () { [main, spare].forEach(function (p) { if (p) p.head = p.n = p.live = 0; }); now = main; },
      aside: function () { ready(); if (!spare) spare = pool(); spare.head = spare.n = spare.live = 0; now = spare; return function () { now = main; }; },
      count: function () { return now ? now.n : 0; }
    };
  }
  return { create: create, burst: burst };
})();
