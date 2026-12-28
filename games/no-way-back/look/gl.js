// A small WebGL renderer for the poster look: one flat color a triangle, darker in steps by which way it faces, haze in steps,
// and the same thin pale outline around every solid object. A game can also turn on shadows, layered haze and quiet second tones on the ground. It knows nothing about trucks. No library, so the game stays plain files.
//   HOT_GL.create(canvas)    a renderer, or null where there's no WebGL
//   sky.air = function (eye)    on the mesh given to flat(): fog and falling snow. It says how thick the air is at the eye. See air() in land.js
//   HOT_GL.bake([{ mesh, at: matrix, tint }])   many meshes into one, for things that never move
window.HOT_GL = (function () {
  'use strict';

  // ---------- Matrices, column by column as WebGL likes them ----------

  var M = {
    make: function () { var m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; },
    mul: function (a, b, o) {
      o = o || new Float32Array(16); var r = o === a || o === b ? new Float32Array(16) : o;
      for (var c = 0; c < 4; c++) for (var i = 0; i < 4; i++) r[c * 4 + i] = a[i] * b[c * 4] + a[4 + i] * b[c * 4 + 1] + a[8 + i] * b[c * 4 + 2] + a[12 + i] * b[c * 4 + 3];
      if (r !== o) o.set(r); return o;
    },
    // Moved to x, y, z, then turned: yaw to the right, pitch up, roll to the right
    pose: function (x, y, z, yaw, pitch, roll, scale) {
      var cy = Math.cos(-(yaw || 0)), sy = Math.sin(-(yaw || 0)), cp = Math.cos(pitch || 0), sp = Math.sin(pitch || 0), cr = Math.cos(-(roll || 0)), sr = Math.sin(-(roll || 0)), k = scale || 1, m = new Float32Array(16);
      m[0] = (cy * cr + sy * sp * sr) * k; m[1] = cp * sr * k; m[2] = (-sy * cr + cy * sp * sr) * k;
      m[4] = (-cy * sr + sy * sp * cr) * k; m[5] = cp * cr * k; m[6] = (sy * sr + cy * sp * cr) * k;
      m[8] = sy * cp * k; m[9] = -sp * k; m[10] = cy * cp * k; m[12] = x; m[13] = y; m[14] = z; m[15] = 1; return m;
    },
    // The way back from a pose without scale: turns a camera's pose into a view
    undo: function (a) {
      var m = new Float32Array(16), i, j; for (i = 0; i < 3; i++) for (j = 0; j < 3; j++) m[i * 4 + j] = a[j * 4 + i];
      for (i = 0; i < 3; i++) m[12 + i] = -(a[i * 4] * a[12] + a[i * 4 + 1] * a[13] + a[i * 4 + 2] * a[14]); m[15] = 1; return m;
    },
    lens: function (fov, aspect, near, far, mirrored) { var f = 1 / Math.tan(fov / 2), m = new Float32Array(16); m[0] = f / aspect * (mirrored ? -1 : 1); m[5] = f; m[10] = (far + near) / (near - far); m[11] = -1; m[14] = 2 * far * near / (near - far); return m; },
    point: function (m, x, y, z) { return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14], m[3] * x + m[7] * y + m[11] * z + m[15]]; }
  };
  var seen = {};
  function rgb(hex) { return seen[hex] || (seen[hex] = [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]); }

  // ---------- Meshes ----------

  // From { v, c } to what the card wants. Each corner gets the face's own normal for the shade, and the average of every face that
  // meets there for the outline, so the outline has no gaps at the edges of a box. Colors in `glow` stay bright in the dark.
  // mesh.stuff says what each color is made of, by its number in STUFF below. mesh.v.e, if there, is how far each corner is
  // past the edge of the road in metres (less than nothing on it), so the two can run into each other raggedly.
  // mesh.v.two[i] is a second color for triangle i: { c, w: how much of it at each corner, flip }. The two mix in ragged patches. flip: the first color is
  // the one that comes later, so both sides of a join draw the same patches.
  var STRIDE = 28, KIND = 4;
  function prepare(mesh, glow) {
    if (mesh.ready) return mesh.ready;
    var v = mesh.v, c = mesh.c, n = c.length, stuff = mesh.stuff || v.stuff, edge = stuff && v.e, data = new ArrayBuffer(n * 3 * STRIDE), f = new Float32Array(data), b = new Int8Array(data), u = new Uint8Array(data), soft = {}, N = new Float32Array(n * 3), i, j, k;
    function key(i) { return Math.round(v[i] * 200) + ',' + Math.round(v[i + 1] * 200) + ',' + Math.round(v[i + 2] * 200); }
    for (i = 0; i < n; i++) {
      var o = i * 9, ax = v[o + 3] - v[o], ay = v[o + 4] - v[o + 1], az = v[o + 5] - v[o + 2], bx = v[o + 6] - v[o], by = v[o + 7] - v[o + 1], bz = v[o + 8] - v[o + 2];
      var x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z) || 1; N[i * 3] = x /= l; N[i * 3 + 1] = y /= l; N[i * 3 + 2] = z /= l;
      if (!mesh.plain) for (j = 0; j < 3; j++) { k = key(o + j * 3); var s = soft[k] || (soft[k] = []); if (!s.some(function (q) { return q[0] * x + q[1] * y + q[2] * z > 0.99; })) s.push([x, y, z]); }
    }
    for (i = 0; i < n; i++) for (j = 0; j < 3; j++) {
      var at = i * 3 + j, from = i * 9 + j * 3, color = rgb(c[i]), sx = 0, sy = 0, sz = 0;
      f[at * 7] = v[from]; f[at * 7 + 1] = v[from + 1]; f[at * 7 + 2] = v[from + 2];
      for (k = 0; k < 3; k++) b[at * STRIDE + 12 + k] = Math.round(N[i * 3 + k] * 127);
      if (!mesh.plain) { soft[key(from)].forEach(function (q) { sx += q[0]; sy += q[1]; sz += q[2]; }); var sl = Math.hypot(sx, sy, sz) || 1; b[at * STRIDE + 16] = Math.round(sx / sl * 127); b[at * STRIDE + 17] = Math.round(sy / sl * 127); b[at * STRIDE + 18] = Math.round(sz / sl * 127); }
      for (k = 0; k < 3; k++) u[at * STRIDE + 20 + k] = color[k]; u[at * STRIDE + 23] = glow && glow[c[i]] ? 255 : 0;
      if (stuff) {
        var other = v.two && v.two[i], code = stuff[c[i]] || 0; if (other) { if (!u[at * STRIDE + 23]) u[at * STRIDE + 23] = (stuff[other.c] || 0) * 8; var c2 = rgb(other.c); for (k = 0; k < 3; k++) u[at * STRIDE + 24 + k] = c2[k]; u[at * STRIDE + 27] = Math.round((other.flip ? 1 - other.w[j] / 2 : other.w[j] / 2) * 255); }
        b[at * STRIDE + 15] = code * KIND * (edge ? -1 : 1); if (edge) b[at * STRIDE + 19] = Math.max(-126, Math.min(126, Math.round(edge[at] * 12)));
      }
    }
    return (mesh.ready = { data: data, count: n * 3 });
  }
  function bake(list, glow) {
    var total = 0; list.forEach(function (o) { total += prepare(o.mesh, glow).count; });
    var data = new ArrayBuffer(total * STRIDE), f = new Float32Array(data), b = new Int8Array(data), u = new Uint8Array(data), at = 0;
    list.forEach(function (o) {
      var src = prepare(o.mesh, glow), sf = new Float32Array(src.data), sb = new Int8Array(src.data), su = new Uint8Array(src.data), m = o.at, k = Math.hypot(m[0], m[1], m[2]);
      for (var i = 0; i < src.count; i++, at++) {
        var x = sf[i * 7], y = sf[i * 7 + 1], z = sf[i * 7 + 2];
        for (var r = 0; r < 3; r++) f[at * 7 + r] = m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r];
        for (var p = 12; p < 20; p += 4) for (r = 0; r < 3; r++) b[at * STRIDE + p + r] = Math.round((m[r] * sb[i * STRIDE + p] + m[4 + r] * sb[i * STRIDE + p + 1] + m[8 + r] * sb[i * STRIDE + p + 2]) / k);
        b[at * STRIDE + 15] = sb[i * STRIDE + 15]; b[at * STRIDE + 19] = sb[i * STRIDE + 19];
        for (r = 0; r < 8; r++) u[at * STRIDE + 20 + r] = su[i * STRIDE + 20 + r];
      }
    });
    return { ready: { data: data, count: total } };
  }

  // ---------- Drawing ----------

  // Night: everything is dark except in headlights, with one crisp edge and a slow fade. Up to six trucks have them.
  var LIGHT = 'uniform vec4 uHaze; uniform vec4 uFar; uniform vec4 uMid; uniform float uNight; uniform vec3 uEye; uniform vec3 uLamp[6]; uniform vec3 uBeam[6];' +
    'vec3 light(vec3 c, vec3 w, float glow) {' +
    ' float d = distance(w, uEye);' +
    ' if (uNight > 0.0 && glow < 0.5) { float l = 0.0; for (int i = 0; i < 6; i++) { vec3 to = w - uLamp[i]; float far = length(to), a = dot(to / max(far, 0.01), uBeam[i]);' +
    '   float cone = smoothstep(0.885, 0.9, a) * 0.8 + smoothstep(0.6, 0.95, a) * 0.2; l = max(l, cone * clamp(1.18 - far / 85.0, 0.0, 1.0)); }' +
    '   c = mix(c, mix(c * vec3(0.13, 0.18, 0.24), c, clamp(l, 0.0, 1.0)), uNight); }' +
    ' float h = clamp((d - uFar.x) / uFar.y, 0.0, 1.0); h = floor(h * uFar.z + 0.5) / uFar.z; return mix(c, mix(uHaze.rgb, uMid.rgb, uMid.a * (1.0 - h)), h * uHaze.a); }';
  var SOLID = ['attribute vec3 aAt; attribute vec3 aFace; attribute vec3 aSoft; attribute vec4 aColor; uniform mat4 uSee; uniform mat4 uAt; uniform vec4 uLine; uniform vec2 uPixel; uniform vec3 uSun;' +
    'varying vec4 vColor; varying vec3 vWorld; void main() { vec4 w = uAt * vec4(aAt, 1.0); vWorld = w.xyz; gl_Position = uSee * w; vec3 n = normalize(mat3(uAt[0].xyz, uAt[1].xyz, uAt[2].xyz) * aFace);' +
    ' if (uLine.a > 0.0) { vec3 s = mat3(uAt[0].xyz, uAt[1].xyz, uAt[2].xyz) * aSoft; vec2 p = (uSee * vec4(s, 0.0)).xy / uPixel; float l = length(p);' +
    '  float wide = min(uLine.a, 42.0 * uLine.a / max(gl_Position.w, 1.0)); if (l > 0.0001) gl_Position.xy += p / l * wide * uPixel * gl_Position.w; vColor = vec4(uLine.rgb, 0.0); }' +
    ' else { float d = dot(n, uSun); float t = d > 0.62 ? 1.0 : d > 0.12 ? 0.9 : d > -0.35 ? 0.76 : 0.64; vColor = vec4(aColor.rgb * mix(t, 1.0, step(0.5, aColor.a)), aColor.a); } }',
    'precision mediump float; varying vec4 vColor; varying highp vec3 vWorld;' + LIGHT.replace(/vec3 uEye/, 'highp vec3 uEye').replace('vec3 w,', 'highp vec3 w,').replace('vec3 uLamp', 'highp vec3 uLamp') + 'void main() { gl_FragColor = vec4(light(vColor.rgb, vWorld, vColor.a), 1.0); }'];
  // What the ground is made of, for mesh.stuff. Each kind has its own large, quiet shapes in a second tone
  var STUFF = { dirt: 1, gravel: 2, rock: 3, grass: 4, snow: 5, sand: 6, mud: 7, strata: 8, cracked: 9, water: 10, ice: 11, cinder: 12, planks: 13 };
  // The poster look, for games that ask for it with load(). Every color stays flat, but where two meet they step from one to the other through
  // two tones between, along a smooth curve, like the contours on a map. Things standing in the sun throw one flat, crisp shadow on the ground.
  var FINE = LIGHT.replace(/vec3 uEye/, 'highp vec3 uEye').replace('vec3 w,', 'highp vec3 w,').replace('vec3 uLamp', 'highp vec3 uLamp');
  // Long, lazy curves, from -1 to 1. A number from nowhere. And cells: how near the closest of a scatter of points is, how much nearer than the next, and that point's own number
  var CELLS = 'float bend(highp vec2 p) { return sin(p.x * 0.9 + sin(p.y * 0.7) * 1.3) * 0.5 + sin(p.y * 1.1 + sin(p.x * 0.5) * 1.7) * 0.5; }' +
    'highp float hash(highp vec2 p) { highp vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }' +
    'vec3 cells(highp vec2 p) { highp vec2 i = floor(p), f = p - i; float a = 9.0, b = 9.0, n = 0.0; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { highp vec2 o = vec2(float(x), float(y)); float h = hash(i + o); vec2 d = o + 0.15 + 0.7 * vec2(h, fract(h * 57.3)) - f; float l = length(d); if (l < a) { b = a; a = l; n = fract(h * 13.7); } else if (l < b) b = l; } return vec3(a, b - a, n); }';
  var RICH = ['attribute vec3 aAt; attribute vec4 aFace; attribute vec4 aSoft; attribute vec4 aColor; attribute vec4 aTwo; uniform mat4 uSee; uniform mat4 uAt; uniform mat4 uFall; uniform vec3 uSun;' +
    'varying vec4 vColor; varying vec4 vTwo; varying highp vec3 vWorld; varying highp vec3 vFall; varying vec4 vStuff;' +
    'void main() { vec4 w = uAt * vec4(aAt, 1.0); vWorld = w.xyz; gl_Position = uSee * w; vec3 n = normalize(mat3(uAt[0].xyz, uAt[1].xyz, uAt[2].xyz) * aFace.xyz);' +
    ' float d = dot(n, uSun); vColor = aColor; vTwo = aTwo; vFall = (uFall * vec4(w.xyz + n * 0.12, 1.0)).xyz * 0.5 + 0.5;' +
    ' vStuff = vec4(aFace.w * ' + (127 / KIND).toFixed(2) + ', aSoft.w * ' + (127 / 12).toFixed(3) + ', mix(d > 0.62 ? 1.0 : d > 0.12 ? 0.9 : d > -0.35 ? 0.76 : 0.64, 1.0, step(0.5, aColor.a)), d > 0.12 ? 1.0 : 0.0); }',
    'AAprecision mediump float; varying vec4 vColor; varying vec4 vTwo; varying highp vec3 vWorld; varying highp vec3 vFall; varying vec4 vStuff; uniform vec3 uEdge; uniform highp sampler2D uDark; uniform vec2 uDim; uniform vec3 uCool;' + FINE +
    CELLS + 'float crisp(float v) { float w = WIDE; return smoothstep(-w, w, v); }' +
    // Ice you can see into: cracks near the top and more further down, dark where it's deep, bubbles caught on the way up, and snow blown over it
    'vec3 frozen(highp vec2 at, float near) { highp vec3 eye = normalize(vWorld - uEye); highp vec2 lean = eye.xz / max(-eye.y, 0.2); highp vec2 low = at + lean * 0.8, mid = at + lean * 0.3; float m = bend(low / 4.0) + bend(low.yx / 2.1 + 2.0) * 0.5;' +
    ' vec3 c = vec3(0.70, 0.825, 0.87); c = mix(c, vec3(0.585, 0.745, 0.81), crisp(m - 0.15) ); c = mix(c, vec3(0.43, 0.61, 0.7), crisp(m - 0.62));' +
    ' if (near > 0.0) { vec3 k = cells(low * 0.33 + bend(low) * 0.06); c = mix(c, vec3(0.74, 0.88, 0.93), crisp(0.035 - k.y) * step(0.3, k.z) * near * 0.6);' +
    '  k = cells(mid * 1.9); c = mix(c, vec3(0.84, 0.935, 0.96), crisp(0.05 + k.z * 0.13 - k.x) * step(0.45, bend(mid / 3.0 + 1.0)) * near * 0.7);' +
    '  k = cells(at * 0.21 + bend(at * 0.9) * 0.035); c = mix(c, vec3(0.95, 0.985, 0.99), crisp(0.016 + 0.012 * k.z - k.y) * near); }' +
    ' float sky = bend(at / vec2(7.0, 3.0) + eye.xz * 5.0); c = mix(c, vec3(0.9, 0.95, 0.965), crisp(sky - 0.5) * 0.35 * smoothstep(0.35, 0.1, -eye.y));' +
    ' return mix(c, vec3(0.945, 0.955, 0.95), crisp(bend(at / 6.0 + 9.0) + bend(at.yx / 1.7) * 0.3 - 0.78)); }' +
    'float open(highp vec2 at, highp float z) { return step(z, dot(texture2D(uDark, at), vec4(1.0, 1.0 / 255.0, 1.0 / 65025.0, 0.0))); }' +
    'float row(highp vec2 i, highp float o, highp float z, vec3 x) { return dot(x, vec3(open(i - vec2(o, 0.0), z), open(i, z), open(i + vec2(o, 0.0), z))); }' +
    // 1 in the sun, 0 in shadow. The map of shadows only covers what's near, and they fade out before its edge
    'float sunny() { highp vec3 p = vFall; vec2 off = abs(p.xy - 0.5); float rim = max(off.x, off.y); if (uDim.x < 0.01 || rim > 0.495 || p.z > 0.999) return 1.0;' +
    ' highp vec2 g = p.xy * uDim.y, i = floor(g); vec2 f = g - i; highp float o = 1.0 / uDim.y; i = (i + 0.5) * o; vec3 x = vec3(1.0 - f.x, 1.0, f.x) * 0.5, y = vec3(1.0 - f.y, 1.0, f.y) * 0.5;' +
    // Nine looks at the map, then one clean edge through the middle of what they say. Fewer, and the edge has teeth
    ' float l = dot(y, vec3(row(i - vec2(0.0, o), o, p.z, x), row(i, o, p.z, x), row(i + vec2(0.0, o), o, p.z, x))); l = smoothstep(0.3, 0.7, l);' +
    ' return mix(l, 1.0, smoothstep(0.4, 0.49, rim)); }' +
    'void main() { vec3 c = vColor.rgb; float mixed = vTwo.a, id = abs(vStuff.x), ice = step(abs(id - 11.0), 0.5); highp vec2 at = vWorld.xz;' +
    ' if (mixed > 0.002 && mixed < 0.998) { float late = step(0.5, mixed), share = late > 0.5 ? 2.0 - mixed * 2.0 : mixed * 2.0; share += bend(at) * share * (1.0 - share) * (late > 0.5 ? -1.1 : 1.1);' +
    '  share = (crisp(share - 0.18) + crisp(share - 0.5) + crisp(share - 0.82)) / 3.0; c = mix(c, vTwo.rgb, share); ice = mix(ice, step(abs(vColor.a * 255.0 / 8.0 - 11.0), 0.5), share); }' +
    ' if (ice > 0.01) c = mix(c, frozen(at, clamp(1.6 - distance(vWorld, uEye) / 60.0, 0.0, 1.0)), ice);' +
    ' if (vStuff.x < -0.5 && abs(vStuff.y) < 3.0) { float e = vStuff.y, n = bend(at * 1.3); c = mix(c, uEdge, crisp(e > 0.0 ? 0.55 + n * 0.3 - e : e + 0.1 + n * 0.08)); }' +
    ' float quiet = clamp(1.5 - distance(vWorld, uEye) / 160.0, 0.0, 1.0) * step(vColor.a, 0.5) * (1.0 - step(abs(id - 11.0), 0.5)); if (id > 0.5 && quiet > 0.0) { float m;' +
  '  if (id > 7.5 && id < 8.5) m = sin(vWorld.y * 2.1 + bend(at / 9.0) * 0.8) - 0.55;' + // Layers of rock
  '  else if (id > 5.5 && id < 6.5) m = sin(dot(at, vec2(0.55, 0.8)) * 1.1 + bend(at / 11.0) * 2.2) - 0.72;' + // Ripples in sand
  '  else m = bend(at / 5.0) + bend(at.yx / 2.3 + 4.0) * 0.4 - 0.62; c *= 1.0 - 0.055 * quiet * crisp(m); }' +
    ' float shade = vStuff.z; if (vStuff.w > 0.5) { float dark = (1.0 - sunny()) * uDim.x; c *= mix(vec3(1.0), uCool, dark); shade = mix(shade, max(shade, 0.98), dark); }' +
    ' gl_FragColor = vec4(light(c * shade, vWorld, vColor.a), 1.0); }'];
  // Water you can see into. The bed isn't really there: each point looks down through the surface to find which stone it would see, so stones slide
  // past under the reflections as you move. Like everything else it's flat steps: three depths, light on the bed, streaks on the current, bands of sky.
  // aWater: how far in from the shore in metres (less than nothing on land), how deep from 0 to 1, and which way it flows in metres a second.
  var WET = ['attribute vec3 aAt; attribute vec4 aWater; uniform mat4 uSee; varying highp vec3 vWorld; varying highp vec4 vWater; void main() { vWorld = aAt; vWater = aWater; gl_Position = uSee * vec4(aAt, 1.0); }',
    'AAprecision mediump float; varying highp vec3 vWorld; varying highp vec4 vWater; uniform highp float uTime; uniform vec3 uPale; uniform vec3 uDeep; uniform vec3 uBed; uniform vec3 uWetted; uniform vec3 uSky; uniform highp vec3 uWade[6];' + FINE + CELLS +
    'float crisp(float v) { float w = WIDE; return smoothstep(-w, w, v); }' +
    'void main() { highp vec2 at = vWorld.xz, flow = vWater.zw; highp float speed = max(length(flow), 0.05); highp vec2 way = flow / speed, run = vec2(dot(at, way) - uTime * speed, dot(at, vec2(-way.y, way.x))); highp float t = uTime;' +
    // The shore wanders, and the water laps at it
    ' float far = distance(vWorld, uEye), near = clamp(1.6 - far / 55.0, 0.0, 1.0), e = vWater.x + bend(at * 0.55) * 0.8 + bend(at.yx * 1.7 + 3.0) * 0.28 - 1.0, lap = e + sin(t * 1.1 + bend(at * 0.8) * 2.0) * 0.14;' +
    ' if (lap < -0.75) discard; if (lap < 0.0) { gl_FragColor = vec4(light(uWetted, vWorld, 0.0), crisp(lap + 0.7) * 0.42); return; }' +
    ' highp vec3 eye = normalize(vWorld - uEye); float deep = clamp(e * 0.28, 0.0, 1.0) * mix(0.3, 1.0, vWater.y); highp vec2 down = at + eye.xz / max(-eye.y, 0.16) * deep * 0.85;' +
    // The bed: gravel, with stones on it lit from one side, and a net of light moving over them
    ' vec3 bed = uBed; vec3 k = cells(down * 0.95); float size = 0.2 + k.z * 0.24; vec3 stone = uBed * (k.z > 0.72 ? 0.55 : k.z > 0.42 ? 0.78 : 1.22); vec3 k2 = cells(down * 0.95 + vec2(0.09, 0.05));' +
    ' bed = mix(bed, mix(stone * 0.72, stone, crisp(size - k2.x)), crisp(size - k.x) * step(0.2, k.z)); float net = abs(bend(down * 1.5 + vec2(t * 0.35, -t * 0.22)) + bend(down.yx * 2.3 - t * 0.3) * 0.5); bed *= 1.0 + 0.2 * crisp(0.11 - net) * near;' +
    // Deeper water hides more of it, in steps
    ' float hide = deep * 1.15 + 0.1 + (1.0 - near) * 0.35; hide = 0.4 + 0.16 * crisp(hide - 0.28) + 0.16 * crisp(hide - 0.52) + 0.18 * crisp(hide - 0.8); vec3 c = mix(bed, mix(uPale, uDeep, crisp(vWater.y - 0.5 + bend(at * 0.7) * 0.16) * 0.55 + crisp(deep - 0.55 + bend(at * 0.5) * 0.08) * 0.45), hide);' +
    // The surface: bands of sky, wider the flatter you look, then streaks along the current, and lace at the edge
    ' float flat0 = 1.0 - clamp(-eye.y * 2.6, 0.0, 1.0), wave = bend(vec2(run.x * 0.5, run.y * 0.9) + bend(at * 0.9 + t * 0.5) * 0.35); c = mix(c, uSky, crisp(wave - 1.02 + flat0 * flat0 * 0.75) * (0.16 + flat0 * 0.3)); c *= 1.0 - 0.1 * crisp(-wave - 0.72);' +
    ' highp vec2 lane = vec2(run.x / 1.9, run.y / 0.8); lane.x += hash(vec2(floor(lane.y), 7.0)) * 9.0; highp vec2 box = floor(lane); vec2 in0 = fract(lane) - 0.5; float pick = hash(box), slim = 0.34 * (1.0 - in0.x * in0.x * 5.5) * (0.35 + pick * 0.6);' +
    ' in0.y += sin(in0.x * 5.0 + pick * 6.0) * 0.13; float foam = crisp(slim - abs(in0.y)) * step(0.9 - speed * 0.03, pick) * clamp(1.5 - far / 28.0, 0.0, 1.0);' +
    ' float lace = crisp(0.2 + bend(at * 2.6 + t * 0.25) * 0.13 - lap); lace = max(lace, crisp(0.05 - abs(lap - 0.75 - bend(at * 1.3 - t * 0.2) * 0.3)) * step(0.25, bend(at * 0.8 + 5.0)) * clamp(1.4 - far / 35.0, 0.0, 1.0)); foam = max(foam, lace);' +
    // Rings and a wake around whatever is wading
    ' for (int i = 0; i < 6; i++) { highp vec2 to = at - uWade[i].xy; float r = length(to); if (r < 5.0 && uWade[i].z > 0.0) foam = max(foam, crisp(sin(r * 4.2 - t * 5.0 + bend(at * 2.0) * 0.7) - 0.45 - r * 0.11) * step(1.1, r)); }' +
    ' c = mix(c, vec3(0.93, 0.965, 0.965), foam * 0.85); gl_FragColor = vec4(light(c, vWorld, 0.0), mix(0.72, 1.0, crisp(lap - 0.55))); }'];
  // What the sun sees: how far off each thing is, packed into a color
  var FALL = ['attribute vec3 aAt; uniform mat4 uSee; uniform mat4 uAt; varying highp float vFar; void main() { gl_Position = uSee * uAt * vec4(aAt, 1.0); vFar = gl_Position.z * 0.5 + 0.5; }',
    'precision highp float; varying highp float vFar; void main() { vec3 p = fract(vFar * vec3(1.0, 255.0, 65025.0)); gl_FragColor = vec4(p.x - p.y / 255.0, p.y - p.z / 255.0, p.z, 1.0); }'];
  // Something that moves, pressed flat onto the ground: its shadow, in one tone
  var PRESS = ['attribute vec3 aAt; uniform mat4 uSee; uniform mat4 uAt; varying highp vec3 vWorld; void main() { vec4 w = uAt * vec4(aAt, 1.0); vWorld = w.xyz; gl_Position = uSee * w; }',
    'precision mediump float; varying highp vec3 vWorld; uniform vec3 uTone; uniform highp vec3 uEye; void main() { gl_FragColor = vec4(mix(vec3(1.0), uTone, clamp(2.0 - distance(vWorld, uEye) / 70.0, 0.0, 1.0)), 1.0); }'];
  // Truck paint with a finish. Only the painted parts have one: they're marked PAINTED, which the ground's own drawing takes as plain color.
  // The shine is made of flat steps, like everything else: a band of sky, a band of ground, and one hard spot of sun.
  // uKind: how much it reflects, how tight the sun is, how strong the texture is, how bumpy. uMuddy: 1 for mud, 0 without. uGrey: how far the color goes to bare metal.
  var PAINTED = 15, COATS = { gloss: [0.42, 0.972, 0, 0, 0, 0, -1], metallic: [0.36, 0.9, 1.3, 0.6, 0, 0.08, 0], brushed: [0.42, 0.93, 1.1, 0.22, 0, 0.62, 1], muddy: [0.2, 0.975, 1, 0.8, 1, 0, 2] };
  var COAT = ['attribute vec3 aAt; attribute vec4 aFace; attribute vec3 aSoft; attribute vec4 aColor; uniform mat4 uSee; uniform mat4 uAt; varying vec4 vColor; varying highp vec3 vWorld; varying vec3 vFace; varying vec3 vSoft; varying vec3 vU; varying vec3 vV; varying highp vec3 vOn; varying float vPaint;' +
    'void main() { vec4 w = uAt * vec4(aAt, 1.0); vWorld = w.xyz; gl_Position = uSee * w; mat3 m = mat3(uAt[0].xyz, uAt[1].xyz, uAt[2].xyz); vec3 f = abs(aFace.xyz); vFace = m * aFace.xyz; vSoft = m * aSoft; vColor = aColor;' +
    ' vPaint = step(' + (PAINTED - 0.5).toFixed(1) + ', aFace.w * ' + (127 / KIND).toFixed(2) + '); vec2 uv;' + // Streaks run along the truck, and each side starts somewhere else, so the pattern doesn't line up
    ' if (f.y > f.x && f.y > f.z) { uv = aAt.zx; vU = m[2]; vV = m[0]; } else if (f.x > f.z) { uv = aAt.zy + vec2(sign(aFace.x) * 0.37, 0.21); vU = m[2]; vV = m[1]; } else { uv = aAt.xy + 0.43; vU = m[0]; vV = m[1]; } vOn = vec3(uv, aAt.y); }',
    'precision mediump float; varying vec4 vColor; varying highp vec3 vWorld; varying vec3 vFace; varying vec3 vSoft; varying vec3 vU; varying vec3 vV; varying highp vec3 vOn; varying float vPaint; uniform sampler2D uMap; uniform vec4 uKind; uniform float uMuddy; uniform float uGrey; uniform vec3 uSun; uniform vec3 uSky; uniform vec3 uLand;' + FINE +
    'float steps(float d) { return d > 0.62 ? 1.0 : d > 0.12 ? 0.9 : d > -0.35 ? 0.76 : 0.64; }' +
    'void main() { vec3 c = vColor.rgb, face = normalize(vFace); if (vPaint < 0.5) { gl_FragColor = vec4(light(c * mix(steps(dot(face, uSun)), 1.0, step(0.5, vColor.a)), vWorld, vColor.a), 1.0); return; }' +
    ' vec4 t = texture2D(uMap, vOn.xy); float mud = 0.0; if (uMuddy > 0.5) mud = clamp(max(t.g, texture2D(uMap, vOn.xy * 0.47 + 0.3).g * step(vOn.z, 1.3)) * 4.0 + smoothstep(0.0, 0.03, 0.8 + (texture2D(uMap, vOn.xy * 0.23).r + texture2D(uMap, vOn.xy * vec2(1.7, 0.2)).g - 0.6) * 0.5 - vOn.z) , 0.0, 1.0);' + // Thicker low down, where the wheels throw it
    ' vec2 lean = (t.ba * 2.0 - 1.0) * uKind.w; vec3 n = normalize(mix(face, normalize(vSoft + face * 0.01), 0.3) + vU * lean.x + vV * lean.y), eye = normalize(uEye - vWorld), back = reflect(-eye, n);' +
    ' c = mix(c, vec3(dot(c, vec3(0.3, 0.55, 0.15))) * 0.75 + 0.27, uGrey); c *= 1.0 + (t.r - 0.5) * uKind.z * (1.0 - uMuddy); c *= mix(1.0, steps(dot(face, uSun)), 0.85);' +
    ' float edge = 1.0 - max(dot(eye, n), 0.0), much = uKind.x * (0.45 + edge * edge * 0.9) * (1.0 - mud);' +
    ' vec3 seen = back.y > 0.42 ? mix(uSky, vec3(1.0), 0.25) : back.y > 0.06 ? uSky : back.y > -0.08 ? c * 0.45 : c * 0.8 + uLand * 0.1; c = mix(c, seen, clamp(much, 0.0, 0.75));' +
    ' float sun = dot(back, uSun); c = mix(c, vec3(1.0, 0.97, 0.88), (smoothstep(uKind.y, uKind.y + 0.006, sun) * 0.65 + smoothstep(uKind.y - 0.09, uKind.y - 0.08, sun) * 0.14) * (1.0 - mud));' +
    ' c = mix(c, vec3(0.47, 0.39, 0.29) * (0.75 + t.r * 0.5) * steps(dot(face, uSun)), mud);' +
    ' gl_FragColor = vec4(light(c, vWorld, vColor.a), 1.0); }'];
  // Puffs of dust and steam, always facing the eye
  var PUFF = ['attribute vec4 aAt; attribute vec2 aCorner; attribute vec4 aColor; uniform mat4 uSee; uniform vec3 uRight; uniform vec3 uUp; varying vec4 vColor; varying vec2 vCorner; varying vec3 vWorld;' +
    'void main() { vec3 w = aAt.xyz + (uRight * aCorner.x + uUp * aCorner.y) * aAt.w; vWorld = w; vCorner = aCorner; vColor = aColor; gl_Position = uSee * vec4(w, 1.0); }',
    'precision mediump float; varying vec4 vColor; varying vec2 vCorner; varying highp vec3 vWorld;' + LIGHT.replace(/vec3 uEye/, 'highp vec3 uEye').replace('vec3 w,', 'highp vec3 w,').replace('vec3 uLamp', 'highp vec3 uLamp') + 'void main() { if (dot(vCorner, vCorner) > 1.0) discard; gl_FragColor = vec4(light(vColor.rgb, vWorld, 0.0), vColor.a); }'];
  // The sky and the far mountains: flat shapes with nothing done to them
  var FLAT = ['attribute vec3 aAt; attribute vec3 aColor; uniform mat4 uSee; uniform vec4 uMist; varying vec3 vColor; void main() { vColor = mix(aColor, uMist.rgb, uMist.a); vec4 p = uSee * vec4(aAt, 1.0); gl_Position = vec4(p.xy, p.w * 0.9999, p.w); }', 'precision mediump float; varying vec3 vColor; void main() { gl_FragColor = vec4(vColor, 1.0); }'];

  function create(canvas, keep) {
    var gl = null, how = { alpha: false, antialias: true, stencil: true, preserveDrawingBuffer: !!keep, powerPreference: 'high-performance' };
    try { gl = canvas.getContext('webgl', how) || canvas.getContext('experimental-webgl', how); } catch (e) {}
    if (!gl) return null;
    var none = null, life = 1, coat = null, tins = null, sky2 = [0.95, 0.9, 0.8], land2 = [0.6, 0.45, 0.25], rich = null, fall = null, press = null, wet = null, falls = {}, dim = 0, edge = [0, 0, 0], solid, puff, flat, puffs, quads = 0, sky = null, air = null, masked = false, R = { gl: gl, draws: 0, triangles: 0, lost: false }, W = 1, H = 1, px = 1, night = 0;
    function program(src) {
      var p = gl.createProgram(); [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].forEach(function (type, i) { var s = gl.createShader(type); gl.shaderSource(s, src[i]); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); });
      gl.linkProgram(p); var o = { p: p, u: {}, a: {} }, i, n, info;
      for (n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0, i = 0; i < n; i++) { info = gl.getActiveUniform(p, i); o.u[info.name.replace('[0]', '')] = gl.getUniformLocation(p, info.name); }
      for (n = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES) || 0, i = 0; i < n; i++) { info = gl.getActiveAttrib(p, i); o.a[info.name] = gl.getAttribLocation(p, info.name); }
      return o;
    }
    function blank() { if (!none || none.life !== life) { none = gl.createTexture(); none.life = life; gl.bindTexture(gl.TEXTURE_2D, none); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); } return none; }
    function begin() { solid = program(SOLID); puff = program(PUFF); flat = program(FLAT); puffs = gl.createBuffer(); coat = null; if (rich) R.poster(dim); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); }
    begin();
    // Phones take the graphics away from pages in the background, and give them back empty. Everything is sent again when it's next drawn.
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); R.lost = true; });
    canvas.addEventListener('webglcontextrestored', function () { life++; begin(); R.lost = false; });

    var on = null;
    function use(p, list) { if (on !== p) { gl.useProgram(p.p); on = p; } for (var i = 0; i < 5; i++) if (i < list) gl.enableVertexAttribArray(i); else gl.disableVertexAttribArray(i); }
    function send(mesh) {
      if (mesh.life === life) { gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer); return; }
      var r = prepare(mesh); mesh.buffer = gl.createBuffer(); mesh.life = life; gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer); gl.bufferData(gl.ARRAY_BUFFER, r.data, gl.STATIC_DRAW);
    }
    function world(p, v) {
      var haze = v.haze, thick = v.thick, from = v.from, over = v.over, steps = v.steps || 6, w = air && from >= 0 ? air(v.eye) : null; // The inside of a truck (from below 0) has no weather
      if (w && w.amount > 0) { var k = w.amount, c = rgb(w.color); haze = [0, 1, 2].map(function (i) { return haze[i] + (c[i] - haze[i]) * k; }); thick += (1 - thick) * k; from *= Math.pow(w.from / from, k); over *= Math.pow(w.over / over, k); if (k > 0.5) steps = w.steps; }
      gl.uniformMatrix4fv(p.u.uSee, false, v.see); gl.uniform4f(p.u.uHaze, haze[0] / 255, haze[1] / 255, haze[2] / 255, thick); gl.uniform4f(p.u.uFar, from, over, steps, 0); gl.uniform1f(p.u.uNight, night); gl.uniform3fv(p.u.uEye, v.eye);
      var m = v.mid; gl.uniform4f(p.u.uMid, m ? m[0] / 255 : 0, m ? m[1] / 255 : 0, m ? m[2] / 255 : 0, m && !(w && w.amount > 0) ? 1 : 0); // Haze can be one color nearby and another far away
      if (night) { gl.uniform3fv(p.u.uLamp, v.lamps); gl.uniform3fv(p.u.uBeam, v.beams); }
    }

    // ---------- The poster look ----------

    // Curves stay smooth at any distance where the card can tell how fast things change across a pixel, and nearly all can
    R.poster = function (size) {
      var fine = gl.getExtension('OES_standard_derivatives'), least = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT); if (!least || !least.precision) return; // Then it stays plain
      try { rich = program([RICH[0], RICH[1].replace('AA', fine ? '#extension GL_OES_standard_derivatives : enable\n' : '').replace('WIDE', fine ? 'max(fwidth(v), 0.0001) * 0.75' : '0.03')]); fall = program(FALL); press = program(PRESS); wet = program([WET[0], WET[1].replace('AA', fine ? '#extension GL_OES_standard_derivatives : enable\n' : '').replace('WIDE', fine ? 'max(fwidth(v), 0.0001) * 0.75' : '0.03')]); dim = size; falls = {}; } catch (e) { rich = null; }
    };
    // Height, and which way the surface leans, side to side and up and down
    function pack(d, n) {
      var out = new Uint8Array(n * n * 4), x, y; function high(x, y) { return d[((y + n) % n * n * 2 + n + (x + n) % n) * 4]; }
      for (y = 0; y < n; y++) for (x = 0; x < n; x++) { var o = (y * n + x) * 4, k = n / 512 / 48, u = (high(x - 1, y) - high(x + 1, y)) * k, v = (high(x, y - 1) - high(x, y + 1)) * k, l = Math.sqrt(u * u + v * v + 1); out[o] = d[(y * n * 2 + x) * 4]; out[o + 1] = high(x, y); out[o + 2] = Math.round((u / l + 1) * 127.5); out[o + 3] = Math.round((v / l + 1) * 127.5); }
      return out;
    }
    // R.shadows(slot, key, sun, middle, reach, list): what stands still throws shadows on the ground for `reach` metres around. They're only worked out
    // again when the key changes, so give the same one until you've moved on a good way. slot: one for each player. list() gives the items.
    R.shadows = function (slot, key, sun, middle, reach, list) {
      if (!rich) return; var f = falls[slot]; if (f && f.key === key && f.life === life) return;
      if (!f || f.life !== life) {
        f = falls[slot] = { life: life, map: gl.createTexture(), frame: gl.createFramebuffer() }; var deep = gl.createRenderbuffer(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, f.map);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, dim, dim, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(function (p) { gl.texParameteri(gl.TEXTURE_2D, p[0], p[1]); });
        gl.bindFramebuffer(gl.FRAMEBUFFER, f.frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, f.map, 0); gl.bindRenderbuffer(gl.RENDERBUFFER, deep); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, dim, dim); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, deep);
      }
      f.key = key; var l = Math.hypot(sun[0], sun[1], sun[2]), z = sun.map(function (v) { return v / l; }), h = Math.hypot(z[0], z[2]) || 1, x = [z[2] / h, 0, -z[0] / h], y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], bit = reach * 2 / dim;
      function along(a) { return a[0] * middle[0] + a[1] * middle[1] + a[2] * middle[2]; } var high = 150, u = Math.round(along(x) / bit) * bit, v = Math.round(along(y) / bit) * bit, w = along(z); // Whole squares of the map, or the edges would crawl
      f.see = new Float32Array([x[0] / reach, y[0] / reach, -z[0] / high, 0, x[1] / reach, y[1] / reach, -z[1] / high, 0, x[2] / reach, y[2] / reach, -z[2] / high, 0, -u / reach, -v / reach, w / high, 1]);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, f.frame); gl.viewport(0, 0, dim, dim); gl.disable(gl.SCISSOR_TEST); gl.clearColor(1, 1, 1, 1); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.disable(gl.CULL_FACE);
      use(fall, 1); gl.uniformMatrix4fv(fall.u.uSee, false, f.see); list().forEach(function (o) { send(o.mesh); gl.vertexAttribPointer(fall.a.aAt, 3, gl.FLOAT, false, STRIDE, 0); gl.uniformMatrix4fv(fall.u.uAt, false, o.at || ONE); gl.drawArrays(gl.TRIANGLES, 0, o.mesh.ready.count); });
      gl.enable(gl.CULL_FACE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    };
    // R.pressed(items, v): the shadows of things that move, drawn on top of the ground. Each item says what ground it's over:
    // under: [x, y, z, how steep, which way it faces]. They never pile up into something darker
    R.pressed = function (items, v) {
      if (!rich || !items.length) return; var s = v.low; use(press, 1); gl.uniformMatrix4fv(press.u.uSee, false, v.see); gl.uniform3fv(press.u.uEye, v.eye); gl.uniform3fv(press.u.uTone, v.cool);
      gl.enable(gl.STENCIL_TEST); gl.clear(gl.STENCIL_BUFFER_BIT); gl.stencilFunc(gl.EQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR); gl.enable(gl.BLEND); gl.blendFunc(gl.ZERO, gl.SRC_COLOR); gl.depthMask(false); gl.disable(gl.CULL_FACE); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -2);
      items.forEach(function (o) {
        var g = o.under, n = [-g[3] * Math.sin(g[4]), 1, g[3] * Math.cos(g[4])], k = n[0] * g[0] + (g[1] + 0.05) + n[2] * g[2], d = s[0] * n[0] + s[1] + s[2] * n[2], m = new Float32Array(16); m[15] = 1;
        for (var r = 0; r < 3; r++) { for (var c = 0; c < 3; c++) m[c * 4 + r] = (r === c ? 1 : 0) - s[r] * n[c] / d; m[12 + r] = s[r] * k / d; }
        send(o.mesh); gl.vertexAttribPointer(press.a.aAt, 3, gl.FLOAT, false, STRIDE, 0); gl.uniformMatrix4fv(press.u.uAt, false, M.mul(m, o.at || ONE)); gl.drawArrays(gl.TRIANGLES, 0, o.mesh.ready.count); R.draws++;
      });
      gl.disable(gl.STENCIL_TEST); gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.CULL_FACE); gl.disable(gl.POLYGON_OFFSET_FILL);
    };
    // R.wet(sheets, v, time, wading, tone): water, drawn after the ground it lies on. Each sheet's mesh: { data: seven numbers a corner, count }, as WET explains.
    // wading: [x, z, 1] for up to six things standing in it. tone: { pale, deep, bed, wetted, sky }
    R.wet = function (sheets, v, time, wading, tone) {
      if (!rich || !sheets.length) return; use(wet, 2); world(wet, v); gl.uniform1f(wet.u.uTime, time); gl.uniform3fv(wet.u.uWade, wading);
      [['uPale', tone.pale], ['uDeep', tone.deep], ['uBed', tone.bed], ['uWetted', tone.wetted], ['uSky', tone.sky]].forEach(function (t) { var c = rgb(t[1]); gl.uniform3f(wet.u[t[0]], c[0] / 255, c[1] / 255, c[2] / 255); });
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.CULL_FACE);
      sheets.forEach(function (o) { var m = o.mesh; if (m.life !== life) { m.buffer = gl.createBuffer(); m.life = life; gl.bindBuffer(gl.ARRAY_BUFFER, m.buffer); gl.bufferData(gl.ARRAY_BUFFER, m.data, gl.STATIC_DRAW); } else gl.bindBuffer(gl.ARRAY_BUFFER, m.buffer);
        gl.vertexAttribPointer(wet.a.aAt, 3, gl.FLOAT, false, 28, 0); gl.vertexAttribPointer(wet.a.aWater, 4, gl.FLOAT, false, 28, 12); gl.drawArrays(gl.TRIANGLES, 0, m.count); R.draws++; R.triangles += m.count / 3; });
      gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE);
    };
    // The three finishes with a texture, laid out the same way. Before they come, or without them, the paint still shines but it's smooth and clean.
    R.finishes = function (image) {
      var c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }), h = image.naturalWidth / 2, i; c.width = h * 2; c.height = h * 3; g.drawImage(image, 0, 0); tins = [];
      for (i = 0; i < 3; i++) tins.push(pack(g.getImageData(0, h * i, h * 2, h).data, h)); if (coat) coat.maps = null; if (R.ready) R.ready();
    };
    function tin(n) {
      if (!coat.maps) coat.maps = {}; if (!coat.maps[n]) {
        var d = n >= 0 && tins ? tins[n] : null, size = d ? Math.sqrt(d.length / 4) : 1; gl.bindTexture(gl.TEXTURE_2D, coat.maps[n] = gl.createTexture());
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, d || new Uint8Array([128, 0, 128, 128])); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      } else gl.bindTexture(gl.TEXTURE_2D, coat.maps[n]);
    }
    R.shines = function (sky, ground) { sky2 = rgb(sky).map(function (v) { return v / 255; }); land2 = rgb(ground).map(function (v) { return v / 255; }); }; // What finishes reflect
    R.plain = false; // Flat color only, whatever has loaded
    R.dressed = function () { return !!rich && !R.plain; };
    R.edge = function (color) { edge = rgb(color); }; // What shows between the road and the ground

    R.size = function (w, h, ratio) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); px = ratio; };
    // Everything after this goes in one rectangle of the canvas, in its own pixels from the top left
    R.window = function (x, y, w, h, color) { W = w; H = h; gl.viewport(x, canvas.height - y - h, w, h); gl.scissor(x, canvas.height - y - h, w, h); gl.enable(gl.SCISSOR_TEST); var c = rgb(color); gl.clearColor(c[0] / 255, c[1] / 255, c[2] / 255, 1); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); };
    // A window that shows somewhere else, such as a mirror: what's drawn next shows only inside `pane`, whatever its shape or tilt, until R.whole().
    // pane: corners in turn, [[x, y, z], …] in the world of `see`. x, y, w, h: a box around it on the canvas, where the next view goes
    R.through = function (pane, see, x, y, w, h, color) {
      var list = []; for (var i = 2; i < pane.length; i++) [pane[0], pane[i - 1], pane[i]].forEach(function (p) { list.push([p[0], p[1], p[2], color]); });
      gl.enable(gl.SCISSOR_TEST); gl.scissor(x, canvas.height - y - h, w, h); gl.clearDepth(0); gl.clear(gl.DEPTH_BUFFER_BIT); gl.clearDepth(1); // Too near for anything to show
      use(flat, 2); var f = paint(list), b = gl.createBuffer(); gl.uniform4f(flat.u.uMist, 0, 0, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, f.data, gl.STREAM_DRAW);
      gl.uniformMatrix4fv(flat.u.uSee, false, see); gl.vertexAttribPointer(flat.a.aAt, 3, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(flat.a.aColor, 3, gl.FLOAT, false, 24, 12);
      gl.disable(gl.CULL_FACE); gl.depthFunc(gl.ALWAYS); gl.depthRange(1, 1); gl.drawArrays(gl.TRIANGLES, 0, f.count); gl.depthRange(0, 1); gl.depthFunc(gl.LESS); gl.enable(gl.CULL_FACE); gl.deleteBuffer(b); R.draws++;
      W = w; H = h; gl.viewport(x, canvas.height - y - h, w, h); masked = true;
    };
    R.whole = function () { masked = false; };
    R.nearer = function () { gl.clear(gl.DEPTH_BUFFER_BIT); }; // What comes next is in front of everything
    R.night = function (is) { night = +is; }; // Or part of the way there
    R.send = send; // Ahead of time, so it isn't all done when it's first seen
    // The sky waits for the first solid things, which say where the eye is, and so how much cloud is in front of it
    // next: another sky, `much` of the way in
    R.flat = function (mesh, see, next, much) { sky = { mesh: mesh, see: see, next: next, much: much || 0 }; air = mesh.air || null; if (next && much > 0) { var a = mesh.air, b = next.air; air = !a && !b ? null : function (eye) { var w = much < 0.5 ? a && a(eye) : b && b(eye), k = Math.abs(1 - 2 * much); if (!w) return { amount: 0, sky: 0, color: '#000000', from: 1, over: 1, steps: 6 }; var o = {}; Object.keys(w).forEach(function (n) { o[n] = w[n]; }); o.amount *= k; o.sky *= k; return o; }; } };
    function backdrop(eye) {
      var up = sky, w = air && air(eye), c = rgb(w ? w.color : '#000000'); sky = null;
      use(flat, 2); gl.uniform4f(flat.u.uMist, c[0] / 255, c[1] / 255, c[2] / 255, w ? w.sky : 0); gl.uniformMatrix4fv(flat.u.uSee, false, up.see);
      if (masked) gl.depthMask(false); else gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
      one(up.mesh); if (up.next && up.much > 0) { gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, up.much); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); one(up.next); gl.disable(gl.BLEND); }
      if (masked) gl.depthMask(true); else gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE);
      function one(mesh) {
        if (mesh.life !== life) { mesh.buffer = gl.createBuffer(); mesh.life = life; gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer); gl.bufferData(gl.ARRAY_BUFFER, mesh.data, gl.STATIC_DRAW); } else gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
        gl.vertexAttribPointer(flat.a.aAt, 3, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(flat.a.aColor, 3, gl.FLOAT, false, 24, 12); gl.drawArrays(gl.TRIANGLES, 0, mesh.count); R.draws++;
      }
    }
    // items: [{ mesh, at, line: false for ground and water }]. v: what camera() in draw.js makes.
    R.solid = function (items, v) {
      if (sky) backdrop(v.eye);
      if (!items.length) return;
      var p = R.dressed() ? rich : solid, u, a, last; begun(p);
      function begun(q) { p = q; last = null; u = p.u; a = p.a; use(p, p === rich ? 5 : 4); world(p, v); gl.uniform3fv(u.uSun, v.sun); if (p === rich) { gl.uniform3f(u.uEdge, edge[0] / 255, edge[1] / 255, edge[2] / 255); var f = v.shade && falls[v.shade[0]]; gl.uniform3fv(u.uCool, v.cool || [1, 1, 1]); gl.uniform2f(u.uDim, f ? v.shade[1] : 0, dim); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, f ? f.map : blank()); gl.uniform1i(u.uDark, 1); gl.uniformMatrix4fv(u.uFall, false, f ? f.see : ONE); } else gl.uniform2f(u.uPixel, 2 * px / W, 2 * px / H); }
      function one(o) {
        if (last !== o.mesh) { var four = p === rich ? 4 : 3, face = p === coat ? 4 : four; send(o.mesh); gl.vertexAttribPointer(a.aAt, 3, gl.FLOAT, false, STRIDE, 0); gl.vertexAttribPointer(a.aFace, face, gl.BYTE, true, STRIDE, 12); gl.vertexAttribPointer(a.aSoft, four, gl.BYTE, true, STRIDE, 16); gl.vertexAttribPointer(a.aColor, 4, gl.UNSIGNED_BYTE, true, STRIDE, 20); if (p === rich) gl.vertexAttribPointer(a.aTwo, 4, gl.UNSIGNED_BYTE, true, STRIDE, 24); last = o.mesh; }
        gl.uniformMatrix4fv(u.uAt, false, o.at || ONE); gl.drawArrays(gl.TRIANGLES, 0, o.mesh.ready.count); R.draws++; R.triangles += o.mesh.ready.count / 3;
      }
      function shiny(o) { return !!COATS[o.coat] && !R.plain; }
      function coated(list) {
        if (!list.length) return; if (!coat) { try { coat = program(COAT); } catch (e) { coat = {}; } } if (!coat.p) { list.forEach(one); return; }
        var was = p; p = coat; last = null; u = p.u; a = p.a; use(p, 4); world(p, v); gl.uniform3fv(u.uSky, sky2); gl.uniform3fv(u.uLand, land2); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(u.uMap, 0);
        list.forEach(function (o) { var k = COATS[o.coat]; tin(k[6]); gl.uniform4f(u.uKind, k[0], k[1], k[2], k[3]); gl.uniform1f(u.uMuddy, k[4]); gl.uniform1f(u.uGrey, k[5]); gl.uniform3fv(u.uSun, o.sun || v.sun); one(o); });
        begun(was);
      }
      gl.cullFace(v.mirrored ? gl.FRONT : gl.BACK); if (p === solid) gl.uniform4f(u.uLine, 0, 0, 0, 0); items.forEach(function (o) { if (!shiny(o)) one(o); }); coated(items.filter(shiny));
      if (!v.line) return;
      // The outline: the same shapes again, a little bigger and inside out, so only a rim shows
      items = items.filter(function (o) { return o.line !== false; }); if (!items.length) return; if (p !== solid) begun(solid);
      gl.cullFace(v.mirrored ? gl.BACK : gl.FRONT); var c = rgb(v.line); gl.uniform4f(u.uLine, c[0] / 255, c[1] / 255, c[2] / 255, v.wide || 1.6); items.forEach(one);
    };
    // Something you can see through, with its outline. much: how solid it looks, 0 to 1. It hides its own far side, so it reads as one shape
    R.faint = function (items, v, much) {
      var line = v.line; v.line = ''; gl.colorMask(false, false, false, false); R.solid(items, v); gl.colorMask(true, true, true, true); v.line = line;
      gl.depthFunc(gl.LEQUAL); gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, much); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); R.solid(items, v); gl.disable(gl.BLEND); gl.depthFunc(gl.LESS);
    };
    // A hole in ground that's already drawn. lids: the openings. inside: what's down there, seen only through them.
    R.under = function (lids, inside, v) {
      if (!lids.length) return;
      var line = v.line; v.line = ''; gl.enable(gl.STENCIL_TEST); gl.clear(gl.STENCIL_BUFFER_BIT);
      // Mark where the openings show, then forget how near the ground there was
      gl.colorMask(false, false, false, false); gl.depthMask(false); gl.stencilFunc(gl.ALWAYS, 1, 1); gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE); R.solid(lids, v);
      gl.depthMask(true); gl.depthFunc(gl.ALWAYS); gl.depthRange(1, 1); gl.stencilFunc(gl.EQUAL, 1, 1); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP); R.solid(lids, v);
      gl.depthRange(0, 1); gl.depthFunc(gl.LESS); gl.colorMask(true, true, true, true); R.solid(inside, v);
      gl.disable(gl.STENCIL_TEST); v.line = line;
    };
    // list: [{ x, y, z, r, color, a }]
    var room = null, CORNERS = [-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1], ORDER = [0, 1, 2, 0, 2, 3];
    R.puffs = function (list, v) {
      if (!list.length) return;
      var n = list.length * 6, i, j; if (!room || room.byteLength < n * 28) room = new ArrayBuffer(Math.max(n, 600) * 28); var f = new Float32Array(room), b = new Uint8Array(room);
      for (i = 0; i < list.length; i++) for (j = 0; j < 6; j++) { var o = list[i], at = i * 6 + j, c = rgb(o.color); f[at * 7] = o.x; f[at * 7 + 1] = o.y; f[at * 7 + 2] = o.z; f[at * 7 + 3] = o.r; f[at * 7 + 4] = CORNERS[j * 2]; f[at * 7 + 5] = CORNERS[j * 2 + 1]; b[at * 28 + 24] = c[0]; b[at * 28 + 25] = c[1]; b[at * 28 + 26] = c[2]; b[at * 28 + 27] = Math.round(o.a * 255); }
      use(puff, 3); world(puff, v); gl.uniform3fv(puff.u.uRight, v.right); gl.uniform3fv(puff.u.uUp, v.up); gl.bindBuffer(gl.ARRAY_BUFFER, puffs); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(room, 0, n * 28), gl.DYNAMIC_DRAW);
      gl.vertexAttribPointer(puff.a.aAt, 4, gl.FLOAT, false, 28, 0); gl.vertexAttribPointer(puff.a.aCorner, 2, gl.FLOAT, false, 28, 16); gl.vertexAttribPointer(puff.a.aColor, 4, gl.UNSIGNED_BYTE, true, 28, 24);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.disable(gl.CULL_FACE); gl.drawArrays(gl.TRIANGLES, 0, n); gl.enable(gl.CULL_FACE); gl.depthMask(true); gl.disable(gl.BLEND); R.draws++;
    };
    // Flat marks lying on the ground, see-through: shadows and tire tracks. flats(n) has room for n of them, and lay() draws them all at once.
    // set(i, corners, color, a, round): corners is four points in turn, [x, y, z] x4. round: an oval that fills them. Without corners, it's gone.
    R.flats = function (n) {
      var data = new ArrayBuffer(n * 168), f = new Float32Array(data), b = new Uint8Array(data), T = { n: n, data: data, from: n, to: 0, any: false };
      T.set = function (i, at, color, a, round) {
        T.from = Math.min(T.from, i); T.to = Math.max(T.to, i + 1); if (!at) { f.fill(0, i * 42, i * 42 + 42); return; } T.any = true;
        for (var c = rgb(color), j = 0; j < 6; j++) { var k = i * 6 + j, p = ORDER[j]; f[k * 7] = at[p * 3]; f[k * 7 + 1] = at[p * 3 + 1]; f[k * 7 + 2] = at[p * 3 + 2]; f[k * 7 + 3] = 0; f[k * 7 + 4] = round ? CORNERS[j * 2] : 0; f[k * 7 + 5] = round ? CORNERS[j * 2 + 1] : 0; b[k * 28 + 24] = c[0]; b[k * 28 + 25] = c[1]; b[k * 28 + 26] = c[2]; b[k * 28 + 27] = Math.round(a * 255); }
      };
      T.clear = function () { f.fill(0); T.from = 0; T.to = n; T.any = false; };
      return T;
    };
    R.lay = function (T, v) {
      if (!T.any) return; use(puff, 3); world(puff, v); gl.uniform3fv(puff.u.uRight, v.right); gl.uniform3fv(puff.u.uUp, v.up);
      if (T.life !== life) { T.buffer = gl.createBuffer(); T.life = life; gl.bindBuffer(gl.ARRAY_BUFFER, T.buffer); gl.bufferData(gl.ARRAY_BUFFER, T.data, gl.DYNAMIC_DRAW); }
      else { gl.bindBuffer(gl.ARRAY_BUFFER, T.buffer); if (T.to > T.from) gl.bufferSubData(gl.ARRAY_BUFFER, T.from * 168, new Uint8Array(T.data, T.from * 168, (T.to - T.from) * 168)); }
      T.from = T.n; T.to = 0;
      gl.vertexAttribPointer(puff.a.aAt, 4, gl.FLOAT, false, 28, 0); gl.vertexAttribPointer(puff.a.aCorner, 2, gl.FLOAT, false, 28, 16); gl.vertexAttribPointer(puff.a.aColor, 4, gl.UNSIGNED_BYTE, true, 28, 24);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.disable(gl.CULL_FACE); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -2);
      gl.drawArrays(gl.TRIANGLES, 0, T.n * 6); gl.disable(gl.POLYGON_OFFSET_FILL); gl.enable(gl.CULL_FACE); gl.depthMask(true); gl.disable(gl.BLEND); R.draws++;
    };
    R.free = function (mesh) { if (mesh.life === life && mesh.buffer) gl.deleteBuffer(mesh.buffer); mesh.life = 0; };
    return R;
  }
  var ONE = M.make();
  // Triangles and their colors, for flat(). list: [[x, y, z, hex] x3, ...]
  function paint(list) { var f = new Float32Array(list.length * 6); list.forEach(function (p, i) { var c = rgb(p[3]); f.set([p[0], p[1], p[2], c[0] / 255, c[1] / 255, c[2] / 255], i * 6); }); return { data: f, count: list.length }; }
  // The poster look, and the pictures of truck finishes. size: how fine the shadows are, 1024 or 2048
  var HERE = typeof document !== 'undefined' && document.currentScript && document.currentScript.src, picture = null;
  function load(R, size) {
    R.poster(size); if (!HERE || !/^http/.test(HERE)) return;
    if (!picture) { picture = new Image(); picture.src = new URL('textures/trucks.webp?v=3', HERE).href; }
    function got() { R.finishes(picture); } if (picture.complete && picture.naturalWidth) got(); else picture.addEventListener('load', got);
  }
  return { create: create, load: load, bake: bake, prepare: prepare, paint: paint, rgb: rgb, M: M, STUFF: STUFF, PAINTED: PAINTED };
})();
