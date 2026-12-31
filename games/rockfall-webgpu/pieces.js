// The lots of little pieces that fly off a vehicle: what gets thrown, and the WebGL way of moving and drawing them.
// (The WebGPU way is in gpu.js.) Only looks: the rules never know.
//   ROCKFALL_PIECES.burst(n, x, y, z, vx, vz, paint)   n new pieces, to hand to a renderer's pieces.add()
//   ROCKFALL_PIECES.webgl(R)                           gives a CONVOY_GL renderer the same R.pieces that gpu.js has
window.ROCKFALL_PIECES = (function () {
  'use strict';
  var GL = window.CONVOY_GL;
  // api.MOST: pieces that can be lying about at once. Past this, the oldest are used again. The speed test raises it
  var api = { MOST: 131072 }, MOST;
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

  var VS = 'attribute vec3 aCorner; attribute vec3 aNormal; attribute vec4 aPiece; attribute vec4 aLook; attribute float aSize;' +
    'uniform mat4 uSee; uniform vec3 uSun; uniform vec3 uEye; uniform vec4 uHaze; uniform vec4 uFar; varying vec3 vColor;' +
    'void main() { float seed = fract(aSize * 91.7) * 6.2831853; vec3 k = normalize(vec3(cos(seed), 0.7, sin(seed))); float c = cos(aPiece.w), s = sin(aPiece.w);' +
    ' vec3 x = aCorner * c + cross(k, aCorner) * s + k * dot(k, aCorner) * (1.0 - c);' +
    ' vec3 n = aNormal * c + cross(k, aNormal) * s + k * dot(k, aNormal) * (1.0 - c);' +
    ' vec3 w = aPiece.xyz + x * aSize; float d = dot(n, uSun); float t = d > 0.62 ? 1.0 : d > 0.12 ? 0.9 : d > -0.35 ? 0.76 : 0.64;' +
    ' float h = clamp((distance(w, uEye) - uFar.x) / uFar.y, 0.0, 1.0); h = floor(h * uFar.z + 0.5) / uFar.z;' +
    ' vColor = mix(aLook.rgb * t, uHaze.rgb, h * uHaze.a); gl_Position = uSee * vec4(w, 1.0); }';
  var FS = 'precision mediump float; varying vec3 vColor; void main() { gl_FragColor = vec4(vColor, 1.0); }';

  // One step for every piece that's still moving: the same as the compute shader in gpu.js
  function fly(p, g, height, dt) {
    var at = p.at, v = p.v, m = p.m, moved = false;
    for (var i = 0; i < p.n; i++) {
      var a = i * 4; if (m[a + 2]) continue;
      var x, y, z, size = m[a]; moved = true; m[a + 1] += dt; v[a + 1] -= 18 * dt;
      x = at[a] + v[a] * dt; y = at[a + 1] + v[a + 1] * dt; z = at[a + 2] + v[a + 2] * dt;
      var floor = height(g, x, z) + size * 0.4;
      if (y < floor) {
        y = floor;
        if (v[a + 1] < -3) { v[a] *= 0.7; v[a + 1] *= -0.35; v[a + 2] *= 0.7; v[a + 3] *= 0.7; }
        else {
          var k = Math.exp(-dt * 3), sx = (height(g, x + 2, z) - height(g, x - 2, z)) / 4, sz = (height(g, x, z + 2) - height(g, x, z - 2)) / 4;
          v[a] = v[a] * k - sx * 8 * dt; v[a + 1] = 0; v[a + 2] = v[a + 2] * k - sz * 8 * dt; v[a + 3] *= k;
          if (Math.hypot(v[a], v[a + 2]) < 1.2 || m[a + 1] > 9) m[a + 2] = 1;
        }
      }
      at[a] = x; at[a + 1] = y; at[a + 2] = z; at[a + 3] += v[a + 3] * dt; if (m[a + 1] > 14) m[a + 2] = 1;
    }
    return moved;
  }

  // WebGL draws them all in one go (instancing), but the page has to move each one and send where they all are every frame
  function webgl(R) {
    MOST = api.MOST;
    var gl = R.gl, ext = gl.getExtension('ANGLE_instanced_arrays'), made = null, land = null, height = window.ROCKFALL.height, lost = false;
    function make() {
      var p = gl.createProgram();
      [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]].forEach(function (s) { var o = gl.createShader(s[0]); gl.shaderSource(o, s[1]); gl.compileShader(o); gl.attachShader(p, o); });
      ['aCorner', 'aNormal', 'aPiece', 'aLook', 'aSize'].forEach(function (n, i) { gl.bindAttribLocation(p, i, n); }); gl.linkProgram(p);
      var u = {}; ['uSee', 'uSun', 'uEye', 'uHaze', 'uFar'].forEach(function (n) { u[n] = gl.getUniformLocation(p, n); });
      var corners = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, corners); gl.bufferData(gl.ARRAY_BUFFER, shape, gl.STATIC_DRAW);
      made = { p: p, u: u, corners: corners }; [main, spare].forEach(function (q) { if (q) wire(q); });
    }
    function pool() { return { at: new Float32Array(MOST * 4), v: new Float32Array(MOST * 4), m: new Float32Array(MOST * 4), look: new ArrayBuffer(MOST * 8), head: 0, n: 0, dirty: false }; }
    function wire(p) {
      p.moves = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, p.moves); gl.bufferData(gl.ARRAY_BUFFER, p.at.byteLength, gl.DYNAMIC_DRAW);
      p.looks = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, p.looks); gl.bufferData(gl.ARRAY_BUFFER, p.look, gl.DYNAMIC_DRAW); p.dirty = true;
    }
    var main = pool(), spare = null, now = main; // spare is only for replays, so it waits for one
    gl.canvas.addEventListener('webglcontextrestored', function () { made = null; });
    R.pieces = {
      ground: function (g) { land = g; },
      add: function (list) {
        var n = list.length / 12, i, k, sizes = new Float32Array(now.look), bytes = new Uint8Array(now.look);
        if (!made) make();
        for (i = 0; i < n; i++) {
          var o = i * 12, a = now.head * 4, color = list[o + 11];
          for (k = 0; k < 4; k++) { now.at[a + k] = list[o + k]; now.v[a + k] = list[o + 4 + k]; now.m[a + k] = list[o + 8 + k]; }
          sizes[now.head * 2] = list[o + 8]; bytes[now.head * 8 + 4] = color >> 16; bytes[now.head * 8 + 5] = color >> 8; bytes[now.head * 8 + 6] = color;
          now.head = (now.head + 1) % MOST; now.n = Math.min(MOST, now.n + 1);
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, now.looks); gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Uint8Array(now.look, 0, now.n * 8)); now.dirty = true;
      },
      move: function (dt) { if (land && now.n && dt > 0 && fly(now, land, height, Math.min(dt, 1 / 20))) now.dirty = true; },
      draw: function (v) {
        if (!now.n || !made || !ext) return;
        var p = now, u = made.u, i;
        gl.useProgram(made.p);
        gl.uniformMatrix4fv(u.uSee, false, v.see); gl.uniform3fv(u.uSun, v.sun); gl.uniform3fv(u.uEye, v.eye);
        gl.uniform4f(u.uHaze, v.haze[0] / 255, v.haze[1] / 255, v.haze[2] / 255, v.thick); gl.uniform4f(u.uFar, v.from, v.over, v.steps || 6, 0);
        for (i = 0; i < 5; i++) gl.enableVertexAttribArray(i);
        gl.bindBuffer(gl.ARRAY_BUFFER, made.corners); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
        gl.bindBuffer(gl.ARRAY_BUFFER, p.moves); if (p.dirty) { gl.bufferSubData(gl.ARRAY_BUFFER, 0, p.at.subarray(0, p.n * 4)); p.dirty = false; }
        gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 16, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, p.looks); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, 8, 4); gl.vertexAttribPointer(4, 1, gl.FLOAT, false, 8, 0);
        for (i = 2; i < 5; i++) ext.vertexAttribDivisorANGLE(i, 1);
        ext.drawArraysInstancedANGLE(gl.TRIANGLES, 0, shape.length / 6, p.n);
        // Put things back how the rest of the renderer expects them
        for (i = 2; i < 5; i++) ext.vertexAttribDivisorANGLE(i, 0);
        gl.disableVertexAttribArray(4);
      },
      clear: function () { [main, spare].forEach(function (p) { if (p) { p.head = p.n = 0; p.m.fill(0); } }); now = main; },
      aside: function () { if (!spare) { spare = pool(); if (made) wire(spare); } spare.head = spare.n = 0; spare.m.fill(0); now = spare; return function () { now = main; main.dirty = true; if (made) { gl.bindBuffer(gl.ARRAY_BUFFER, main.looks); gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Uint8Array(main.look)); } }; },
      count: function () { return now.n; }
    };
  }
  api.shape = shape; api.burst = burst; api.webgl = webgl;
  return api;
})();
