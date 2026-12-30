// The little pieces the WebGL 2 way: the graphics chip moves them itself (transform feedback), reading them from one
// buffer and writing them to another, then swapping. The page never touches a piece after it's thrown.
// The rest of the picture is the same WebGL renderer, given a WebGL 2 context.
//   ROCKFALL_PIECES.webgl2(R)    gives a CONVOY_GL renderer the same R.pieces that pieces.js and gpu.js have
(function () {
  'use strict';
  var P = window.ROCKFALL_PIECES;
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

  P.webgl2 = function (R) {
    var gl = R.gl, made = null, land = null, owed = 0, main = null, spare = null, now = null;
    function program(vs, fs, keep) {
      var p = gl.createProgram();
      [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (s) { var o = gl.createShader(s[0]); gl.shaderSource(o, s[1]); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); });
      if (keep) gl.transformFeedbackVaryings(p, keep, gl.INTERLEAVED_ATTRIBS);
      gl.linkProgram(p); return p;
    }
    function uniforms(p, names) { var u = {}; names.forEach(function (n) { u[n] = gl.getUniformLocation(p, n); }); return u; }
    function make() {
      var move = program(MOVE, NONE, ['oP', 'oV', 'oM']), draw = program(VS, FS), corners = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, corners); gl.bufferData(gl.ARRAY_BUFFER, P.shape, gl.STATIC_DRAW);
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
      [0, 1].forEach(function (i) { p.b[i] = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, p.b[i]); gl.bufferData(gl.ARRAY_BUFFER, P.MOST * 48, gl.DYNAMIC_COPY); });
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
    R.pieces = {
      ground: function (g) { land = g; if (made) lay(); },
      // list: 12 numbers a piece, which is just how they're kept
      add: function (list) {
        ready();
        var n = list.length / 12, at = 0;
        gl.bindBuffer(gl.ARRAY_BUFFER, now.b[now.at]);
        while (at < n) { var run = Math.min(n - at, P.MOST - now.head); gl.bufferSubData(gl.ARRAY_BUFFER, now.head * 48, list, at * 12, run * 12); at += run; now.head = (now.head + run) % P.MOST; now.n = Math.min(P.MOST, now.n + run); }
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
        gl.bindVertexArray(p.draw[p.at]); gl.drawArraysInstanced(gl.TRIANGLES, 0, P.shape.length / 6, p.n); gl.bindVertexArray(null);
      },
      clear: function () { [main, spare].forEach(function (p) { if (p) p.head = p.n = p.live = 0; }); now = main; },
      aside: function () { ready(); if (!spare) spare = pool(); spare.head = spare.n = spare.live = 0; now = spare; return function () { now = main; }; },
      count: function () { return now ? now.n : 0; }
    };
  };
})();
