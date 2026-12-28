// A small WebGL renderer for the poster look: one flat color a triangle, darker in steps by which way it faces, haze in steps,
// and the same thin pale outline around every solid object. Ground and rock can have painted textures laid over the flat color. It knows nothing about trucks. No library, so the game stays plain files.
//   CONVOY_GL.create(canvas)    a renderer, or null where there's no WebGL
//   sky.air = function (eye)    on the mesh given to flat(): fog and falling snow. It says how thick the air is at the eye. See air() in land.js
//   CONVOY_GL.bake([{ mesh, at: matrix, tint }])   many meshes into one, for things that never move
window.CONVOY_GL = (function () {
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
  // mesh.stuff says which texture each color is made of, by its number in TEXTURES below. mesh.v.e, if there, is how far each corner is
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
  var LIGHT = 'uniform vec4 uHaze; uniform vec4 uFar; uniform float uNight; uniform vec3 uEye; uniform vec3 uLamp[6]; uniform vec3 uBeam[6];' +
    'vec3 light(vec3 c, vec3 w, float glow) {' +
    ' float d = distance(w, uEye);' +
    ' if (uNight > 0.0 && glow < 0.5) { float l = 0.0; for (int i = 0; i < 6; i++) { vec3 to = w - uLamp[i]; float far = length(to), a = dot(to / max(far, 0.01), uBeam[i]);' +
    '   float cone = smoothstep(0.885, 0.9, a) * 0.8 + smoothstep(0.6, 0.95, a) * 0.2; l = max(l, cone * clamp(1.18 - far / 85.0, 0.0, 1.0)); }' +
    '   c = mix(c * vec3(0.13, 0.18, 0.24), c, clamp(l, 0.0, 1.0)); }' +
    ' float h = clamp((d - uFar.x) / uFar.y, 0.0, 1.0); h = floor(h * uFar.z + 0.5) / uFar.z; return mix(c, uHaze.rgb, h * uHaze.a); }';
  var SOLID = ['attribute vec3 aAt; attribute vec3 aFace; attribute vec3 aSoft; attribute vec4 aColor; uniform mat4 uSee; uniform mat4 uAt; uniform vec4 uLine; uniform vec2 uPixel; uniform vec3 uSun;' +
    'varying vec4 vColor; varying vec3 vWorld; void main() { vec4 w = uAt * vec4(aAt, 1.0); vWorld = w.xyz; gl_Position = uSee * w; vec3 n = normalize(mat3(uAt[0].xyz, uAt[1].xyz, uAt[2].xyz) * aFace);' +
    ' if (uLine.a > 0.0) { vec3 s = mat3(uAt[0].xyz, uAt[1].xyz, uAt[2].xyz) * aSoft; vec2 p = (uSee * vec4(s, 0.0)).xy / uPixel; float l = length(p);' +
    '  float wide = min(uLine.a, 42.0 * uLine.a / max(gl_Position.w, 1.0)); if (l > 0.0001) gl_Position.xy += p / l * wide * uPixel * gl_Position.w; vColor = vec4(uLine.rgb, 0.0); }' +
    ' else { float d = dot(n, uSun); float t = d > 0.62 ? 1.0 : d > 0.12 ? 0.9 : d > -0.35 ? 0.76 : 0.64; vColor = vec4(aColor.rgb * mix(t, 1.0, step(0.5, aColor.a)), aColor.a); } }',
    'precision mediump float; varying vec4 vColor; varying highp vec3 vWorld;' + LIGHT.replace(/vec3 uEye/, 'highp vec3 uEye').replace('vec3 w,', 'highp vec3 w,').replace('vec3 uLamp', 'highp vec3 uLamp') + 'void main() { gl_FragColor = vec4(light(vColor.rgb, vWorld, vColor.a), 1.0); }'];
  // The same, with textures: painted detail that makes the flat color lighter and darker, and a normal map that catches the sun.
  // Laid on from above, or from the side on anything steep. Where the ground meets the road, the color between them shows in ragged patches.
  // Where two colors meet, the higher parts of one stand out of the other, so stones thin out into dirt.
  var FINE = LIGHT.replace(/vec3 uEye/, 'highp vec3 uEye').replace('vec3 w,', 'highp vec3 w,').replace('vec3 uLamp', 'highp vec3 uLamp');
  var RICH = ['attribute vec3 aAt; attribute vec4 aFace; attribute vec4 aSoft; attribute vec4 aColor; attribute vec4 aTwo; uniform mat4 uSee; uniform mat4 uAt; uniform vec3 uSun;' +
    'varying vec4 vColor; varying vec4 vTwo; varying highp vec3 vWorld; varying highp vec2 vUv; varying vec4 vStuff; varying float vShade;' +
    'void main() { vec4 w = uAt * vec4(aAt, 1.0); vWorld = w.xyz; gl_Position = uSee * w; vec3 n = normalize(mat3(uAt[0].xyz, uAt[1].xyz, uAt[2].xyz) * aFace.xyz), f = abs(aFace.xyz);' +
    ' float d = dot(n, uSun); vShade = mix(d > 0.62 ? 1.0 : d > 0.12 ? 0.9 : d > -0.35 ? 0.76 : 0.64, 1.0, step(0.5, aColor.a)); vColor = aColor; vTwo = aTwo;' +
    ' vStuff = vec4(aFace.w * ' + (127 / KIND).toFixed(2) + ', aSoft.w * ' + (127 / 12).toFixed(3) + ', uSun.x, uSun.z); vUv = aAt.xz;' +
    ' if (f.y < 0.6) { if (f.x > f.z) { vUv = aAt.zy; vStuff.zw = uSun.zy; } else { vUv = aAt.xy; vStuff.zw = uSun.xy; } } }',
    'precision mediump float; varying vec4 vColor; varying vec4 vTwo; varying highp vec3 vWorld; varying highp vec2 vUv; varying vec4 vStuff; varying float vShade; uniform sampler2D uMap[SLOTS]; uniform vec3 uEdge; uniform vec4 uFlow;' + FINE +
    // One color with its texture, and its height in a
    'vec4 made(vec3 c, float id) { vec4 t; vec2 k; if (id < 0.5) return vec4(c, 0.5); MAPS return vec4(c * (1.0 + (t.r - 0.5) * k.x) * (1.0 + dot(t.ba * 2.0 - 1.0, vStuff.zw) * k.y), t.g); }' +
    'void main() { vec3 c = vColor.rgb; float id = floor(abs(vStuff.x) + 0.5), mixed = vTwo.a; if (id > ' + (15 - 0.5) + ') id = 0.0; if (id > 0.5 || mixed > 0.0) {' +
    ' vec4 one = made(c, id); c = one.rgb; float near = texture2D(uMap[7], vUv / 9.0).r - 0.5;' +
    ' if (mixed > 0.002 && mixed < 0.998) { vec4 two = made(vTwo.rgb, floor(vColor.a * 31.875 + 0.5)); float late = step(0.5, mixed), share = late > 0.5 ? 2.0 - mixed * 2.0 : mixed * 2.0;' +
    '  c = mix(c, two.rgb, smoothstep(-0.05, 0.05, (share - 0.5) * 1.25 + near * (late > 0.5 ? -1.5 : 1.5) + (two.a - one.a) * 0.3)); }' +
    ' if (vStuff.x < -0.5 && abs(vStuff.y) < 3.0 && abs(id - 10.0) > 0.5) { float e = vStuff.y, n = near + (one.a - 0.5) * 0.35; c = mix(c, uEdge * (0.75 + one.a * 0.5), smoothstep(-0.05, 0.05, e > 0.0 ? 0.55 + n * 3.4 - e : e + 0.12 + n * 1.5)); }' +
    ' c *= 1.0 + (texture2D(uMap[7], vUv / 47.0).r - 0.5) * 0.3; }' +
    ' gl_FragColor = vec4(light(c * vShade, vWorld, vColor.a), 1.0); }'];
  // In the order they come in the picture (see textures/textures-credits.md): how many metres one covers, how strong its detail is, and how strongly it catches the light
  var TEXTURES = [['dirt', 4, 1, 0.5], ['gravel', 3.2, 1.2, 0.6], ['rock', 6.5, 1.3, 0.6], ['grass', 4, 1.4, 0.5], ['snow', 8, 1, 0.35], ['sand', 5, 1.2, 0.45], ['mud', 4, 1.2, 0.6], ['blend'], ['strata', 8, 1.2, 0.6], ['cracked', 4, 1.3, 0.6], ['water', 6, 1.5, 0.6], ['ice', 6, 1.2, 0.35], ['cinder', 4, 1.2, 0.7], ['planks', 2, 1.1, 0.5]], STUFF = {};
  TEXTURES.forEach(function (t, i) { if (i !== 7) STUFF[t[0]] = i < 7 ? i + 1 : i; }); // Up to 14: a triangle's second one shares a byte with its glow
  // Every card can hold eight at once, and nearly all can hold more. With eight, the later ones make do with one of the first, or with plain color
  var STANDIN = { strata: 'rock', cracked: 'dirt', ice: 'snow', cinder: 'gravel' };
  function lookup(id) {
    var n = STUFF[TEXTURES[id][0]], t = TEXTURES[id], at = 'vUv / ' + t[1].toFixed(1), get = 'texture2D(uMap[' + id + '], ';
    return 'if (id < ' + n + '.5) { t = ' + (t[0] === 'water' ? '(' + get + at + ' + uFlow.xy) + ' + get + 'vUv.yx / 7.3 + uFlow.zw)) * 0.5' : t[0] === 'ice' ? 'mix(' + get + at + '), ' + get + 'vUv.yx / 13.7 + 0.31), 0.5)' : t[0] === 'strata' ? get + at + ' * vec2(1.0, -1.0)); t.a = 1.0 - t.a' : get + at + ')') + '; k = vec2(' + t[2].toFixed(2) + ', ' + t[3].toFixed(2) + '); }';
  }
  function richer(slots) {
    var list = TEXTURES.map(function (t, i) { return i; }).filter(function (i) { return i !== 7 && i < slots; }), less = slots > 8 ? '' : Object.keys(STANDIN).map(function (k) { return 'if (abs(id - ' + STUFF[k] + '.0) < 0.5) id = ' + STUFF[STANDIN[k]] + '.0; '; }).join('') + 'if (id > 7.5) return vec4(c, 0.5); ';
    return [RICH[0], RICH[1].replace('SLOTS', slots).replace('MAPS', less + list.map(lookup).join(' else ') + ' else return vec4(c, 0.5);')];
  }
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
    var life = 1, coat = null, tins = null, sky2 = [0.95, 0.9, 0.8], land2 = [0.6, 0.45, 0.25], rich = null, maps = null, edge = [0, 0, 0], solid, puff, flat, puffs, quads = 0, sky = null, air = null, masked = false, R = { gl: gl, draws: 0, triangles: 0, lost: false }, W = 1, H = 1, px = 1, night = 0;
    function program(src) {
      var p = gl.createProgram(); [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].forEach(function (type, i) { var s = gl.createShader(type); gl.shaderSource(s, src[i]); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); });
      gl.linkProgram(p); var o = { p: p, u: {}, a: {} }, i, n, info;
      for (n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0, i = 0; i < n; i++) { info = gl.getActiveUniform(p, i); o.u[info.name.replace('[0]', '')] = gl.getUniformLocation(p, info.name); }
      for (n = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES) || 0, i = 0; i < n; i++) { info = gl.getActiveAttrib(p, i); o.a[info.name] = gl.getAttribLocation(p, info.name); }
      return o;
    }
    function begin() { solid = program(SOLID); puff = program(PUFF); flat = program(FLAT); puffs = gl.createBuffer(); rich = null; coat = null; gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); }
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
      if (night) { gl.uniform3fv(p.u.uLamp, v.lamps); gl.uniform3fv(p.u.uBeam, v.beams); }
    }

    // ---------- Textures ----------

    // R.textures(image, size): a picture with one row a texture, its painted detail on the left and its height on the right. Until it's there, and
    // wherever it can't be had, everything is drawn in flat color. Worked out one a time, so the game never stops for them.
    R.textures = function (image, size) {
      var c = document.createElement('canvas'), g, i = 0, done = []; c.width = size * 2; c.height = size; g = c.getContext('2d', { willReadFrequently: true }); var many = gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS); if (many < 8) return; many = many < TEXTURES.length ? 8 : TEXTURES.length;
      (function next() {
        var h = image.naturalWidth / 2; g.drawImage(image, 0, i * h, h * 2, h, 0, 0, size * 2, size); done.push(pack(g.getImageData(0, 0, size * 2, size).data, size));
        if (++i < many) setTimeout(next, 30); else maps = { size: size, data: done };
      })();
    };
    // Detail, height, and which way the surface leans, side to side and up and down
    function pack(d, n) {
      var out = new Uint8Array(n * n * 4), x, y; function high(x, y) { return d[((y + n) % n * n * 2 + n + (x + n) % n) * 4]; }
      for (y = 0; y < n; y++) for (x = 0; x < n; x++) { var o = (y * n + x) * 4, k = n / 512 / 48, u = (high(x - 1, y) - high(x + 1, y)) * k, v = (high(x, y - 1) - high(x, y + 1)) * k, l = Math.sqrt(u * u + v * v + 1); out[o] = d[(y * n * 2 + x) * 4]; out[o + 1] = high(x, y); out[o + 2] = Math.round((u / l + 1) * 127.5); out[o + 3] = Math.round((v / l + 1) * 127.5); }
      return out;
    }
    // Sent once, with smaller copies for the distance, and kept sharp along the road where the card can do that
    function dress() {
      var sharp = gl.getExtension('EXT_texture_filter_anisotropic') || gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic'), units = [];
      try { rich = program(richer(maps.data.length)); } catch (e) { maps = null; return; } // Then it stays flat
      maps.data.forEach(function (d, i) {
        gl.activeTexture(gl.TEXTURE0 + i); var tex = gl.createTexture(); if (!i) rich.first = tex; gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, maps.size, maps.size, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.generateMipmap(gl.TEXTURE_2D); units.push(i);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(maps.size > 256 ? 8 : 4, gl.getParameter(sharp.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      });
      gl.useProgram(rich.p); on = rich; gl.uniform1iv(rich.u.uMap, units);
    }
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
    var flow = [0, 0, 0, 0];
    R.flow = function (t) { flow = [t * 0.05, t * 0.021, -t * 0.027, t * 0.043].map(function (v) { return v - Math.floor(v); }); }; // Two copies of the water slide different ways, so it never looks like one picture moving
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
    R.night = function (is) { night = is ? 1 : 0; };
    // The sky waits for the first solid things, which say where the eye is, and so how much cloud is in front of it
    R.flat = function (mesh, see) { sky = { mesh: mesh, see: see }; air = mesh.air || null; };
    function backdrop(eye) {
      var mesh = sky.mesh, see = sky.see, w = air && air(eye), c = rgb(w ? w.color : '#000000'); sky = null;
      use(flat, 2); gl.uniform4f(flat.u.uMist, c[0] / 255, c[1] / 255, c[2] / 255, w ? w.sky : 0); if (mesh.life !== life) { mesh.buffer = gl.createBuffer(); mesh.life = life; gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer); gl.bufferData(gl.ARRAY_BUFFER, mesh.data, gl.STATIC_DRAW); } else gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
      gl.uniformMatrix4fv(flat.u.uSee, false, see); gl.vertexAttribPointer(flat.a.aAt, 3, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(flat.a.aColor, 3, gl.FLOAT, false, 24, 12);
      if (masked) gl.depthMask(false); else gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.drawArrays(gl.TRIANGLES, 0, mesh.count); if (masked) gl.depthMask(true); else gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); R.draws++;
    };
    // items: [{ mesh, at, line: false for ground and water }]. v: what camera() in draw.js makes.
    R.solid = function (items, v) {
      if (sky) backdrop(v.eye);
      if (!items.length) return;
      if (maps && !rich) dress();
      var p = R.dressed() ? rich : solid, u, a, last; begun(p);
      function begun(q) { p = q; last = null; u = p.u; a = p.a; use(p, p === rich ? 5 : 4); world(p, v); gl.uniform3fv(u.uSun, v.sun); if (p === rich) { gl.uniform3f(u.uEdge, edge[0] / 255, edge[1] / 255, edge[2] / 255); if (u.uFlow) gl.uniform4fv(u.uFlow, flow); } else gl.uniform2f(u.uPixel, 2 * px / W, 2 * px / H); }
      function one(o) {
        if (last !== o.mesh) { var four = p === rich ? 4 : 3, face = p === coat ? 4 : four; send(o.mesh); gl.vertexAttribPointer(a.aAt, 3, gl.FLOAT, false, STRIDE, 0); gl.vertexAttribPointer(a.aFace, face, gl.BYTE, true, STRIDE, 12); gl.vertexAttribPointer(a.aSoft, four, gl.BYTE, true, STRIDE, 16); gl.vertexAttribPointer(a.aColor, 4, gl.UNSIGNED_BYTE, true, STRIDE, 20); if (p === rich) gl.vertexAttribPointer(a.aTwo, 4, gl.UNSIGNED_BYTE, true, STRIDE, 24); last = o.mesh; }
        gl.uniformMatrix4fv(u.uAt, false, o.at || ONE); gl.drawArrays(gl.TRIANGLES, 0, o.mesh.ready.count); R.draws++; R.triangles += o.mesh.ready.count / 3;
      }
      function shiny(o) { return !!COATS[o.coat] && !R.plain; }
      function coated(list) {
        if (!list.length) return; if (!coat) { try { coat = program(COAT); } catch (e) { coat = {}; } } if (!coat.p) { list.forEach(one); return; }
        var was = p; p = coat; last = null; u = p.u; a = p.a; use(p, 4); world(p, v); gl.uniform3fv(u.uSky, sky2); gl.uniform3fv(u.uLand, land2); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(u.uMap, 0);
        list.forEach(function (o) { var k = COATS[o.coat]; tin(k[6]); gl.uniform4f(u.uKind, k[0], k[1], k[2], k[3]); gl.uniform1f(u.uMuddy, k[4]); gl.uniform1f(u.uGrey, k[5]); gl.uniform3fv(u.uSun, o.sun || v.sun); one(o); });
        if (rich) gl.bindTexture(gl.TEXTURE_2D, rich.first); begun(was);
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
  // One picture of each for every canvas on the page, fetched the first time one is made
  var HERE = typeof document !== 'undefined' && document.currentScript && document.currentScript.src, pictures = {};
  function load(R, size) {
    if (!HERE || !/^http/.test(HERE)) return;
    [['ground', function (p) { R.textures(p, size); }], ['trucks', function (p) { R.finishes(p); }]].forEach(function (w) {
      var p = pictures[w[0]]; if (!p) { p = pictures[w[0]] = new Image(); p.src = new URL('textures/' + w[0] + '.webp?v=3', HERE).href; }
      if (p.complete && p.naturalWidth) w[1](p); else p.addEventListener('load', function () { w[1](p); });
    });
  }
  return { create: create, load: load, bake: bake, prepare: prepare, paint: paint, rgb: rgb, M: M, STUFF: STUFF, PAINTED: PAINTED };
})();
