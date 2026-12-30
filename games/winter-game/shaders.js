// Everything the graphics chip runs, in WGSL. gpu.js fits these together.
window.WINTER_SHADERS = (function () {
  'use strict';

  // Chance and noise that match country.js to the bit, or near enough
  var NOISE = `
fn hash(i: i32, j: i32) -> f32 {
  var h: u32 = u32(i) * 374761393u + u32(j) * 668265263u;
  h = (h ^ (h >> 13u)) * 1274126177u;
  return f32(h ^ (h >> 16u)) / 4294967296.0;
}
fn noise(p: vec2f, q: i32) -> f32 {
  let c = floor(p); let f = p - c; let w = f * f * (3.0 - 2.0 * f); let i = i32(c.x) + q; let j = i32(c.y);
  return mix(mix(hash(i, j), hash(i + 1, j), w.x), mix(hash(i, j + 1), hash(i + 1, j + 1), w.x), w.y);
}
fn nz(p: vec2f, q: i32) -> f32 {
  return (noise(vec2f(p.x * 0.8 + p.y * 0.6, p.y * 0.8 - p.x * 0.6), q) + noise(vec2f(p.x * 0.6 - p.y * 0.8 + 31.7, p.x * 0.8 + p.y * 0.6 + 11.3), q)) * 0.5;
}
fn ease(v: f32) -> f32 { let t = clamp(v, 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
`;

  // ---- Making the land, once for each mountain ----
  var LAND = NOISE + `
struct Land { half: f32, cell: f32, bin: f32, node: f32, m: i32, nb: i32, q: i32, w: i32, out: vec2f, at: f32, bed: f32, row: i32, a: i32, b: i32, c: i32 }
@group(0) @binding(0) var<uniform> L: Land;
@group(0) @binding(1) var<storage, read> base: array<f32>;
@group(0) @binding(2) var<storage, read> binAt: array<u32>;
@group(0) @binding(3) var<storage, read> points: array<vec4f>;
`;
  var HEIGHT = LAND + `
@group(0) @binding(4) var high: texture_storage_2d<r32float, write>;
fn at(i: i32, j: i32) -> f32 { return base[clamp(j, 0, L.m - 1) * L.m + clamp(i, 0, L.m - 1)]; }
fn sp(a: f32, b: f32, c: f32, d: f32, t: f32) -> f32 { let u = 1.0 - t; return (u * u * u * a + (3.0 * t * t * t - 6.0 * t * t + 4.0) * b + (-3.0 * t * t * t + 3.0 * t * t + 3.0 * t + 1.0) * c + t * t * t * d) / 6.0; }
fn river(p: vec2f) -> f32 { let a = dot(p, L.out); let b = -p.x * L.out.y + p.y * L.out.x; return abs(a - L.at - (nz(vec2f(b / 260.0 + 50.0, 3.0), L.q) - 0.5) * 90.0); }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let g = vec2i(i32(id.x), i32(id.y) + L.row); if (g.x >= L.w || g.y >= L.w) { return; }
  let p = vec2f(g) * L.node - L.half; let u = (p + L.half) / L.cell; let c = vec2i(floor(u)); let f = u - floor(u);
  var r: array<f32, 4>; for (var k = 0; k < 4; k++) { let j = c.y + k - 1; r[k] = sp(at(c.x - 1, j), at(c.x, j), at(c.x + 1, j), at(c.x + 2, j), f.x); }
  var H = sp(r[0], r[1], r[2], r[3], f.y) + (nz(p / 38.0, L.q) - 0.5) * 11.0 + (nz(p / 13.0, L.q) - 0.5) * 2.6;
  var best = 1e9; var edge = 1e9; var sw = 0.0; var sy = 0.0; var s2 = 0.0; var a2 = 0.0; let b0 = vec2i(floor((p + L.half) / L.bin)) + 1;
  for (var b = b0.y - 1; b <= b0.y + 1; b++) { for (var a = b0.x - 1; a <= b0.x + 1; a++) {
    if (a < 0 || b < 0 || a >= L.nb || b >= L.nb) { continue; }
    let s = binAt[b * L.nb + a]; let e = binAt[b * L.nb + a + 1];
    for (var n = s; n < e; n++) { let q = points[n]; let v = p - q.xy; let d = dot(v, v); if (d < best) { best = d; edge = sqrt(d) - q.w; } if (d < 400.0) { let k = 1.0 / ((d + 4.0) * (d + 4.0) * (d + 4.0)); sw += k; sy += k * q.z; } let k = 1.0 / (d * d + 1.0); a2 += k; s2 += k * q.z; }
  } }
  if (best < 4096.0) { let k = 1.0 - ease((edge - 2.0) / 48.0); var y = 0.0; if (sw > 0.0) { y = sy / sw; } else { y = s2 / a2; } H = H * (1.0 - k) + (y - 0.05) * k; }
  let w = river(p); if (w < 24.0) { let k = 1.0 - ease((w - 16.0) / 7.0); var deep = min(H, L.bed); if (H < L.bed + 30.0) { deep -= L.bed + 30.0 - H; } H = H * (1.0 - k) + deep * k; }
  textureStore(high, g, vec4f(H, 0.0, 0.0, 0.0));
}`;
  // Which way the ground faces, and how the snow, the roads and the river lie on it
  var FACTS = LAND + `
@group(0) @binding(4) var high: texture_2d<f32>;
@group(0) @binding(5) var facts: texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(6) var faces: texture_storage_2d<rgba8unorm, write>;
fn river(p: vec2f) -> f32 { let a = dot(p, L.out); let b = -p.x * L.out.y + p.y * L.out.x; return abs(a - L.at - (nz(vec2f(b / 260.0 + 50.0, 3.0), L.q) - 0.5) * 90.0); }
fn h(i: i32, j: i32) -> f32 { return textureLoad(high, clamp(vec2i(i, j), vec2i(0), vec2i(L.w - 1)), 0).r; }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let g = vec2i(i32(id.x), i32(id.y) + L.row); if (g.x >= L.w || g.y >= L.w) { return; }
  let p = vec2f(g) * L.node - L.half; let H = h(g.x, g.y); let gx = (h(g.x + 1, g.y) - h(g.x - 1, g.y)) / (2.0 * L.node); let gz = (h(g.x, g.y + 1) - h(g.x, g.y - 1)) / (2.0 * L.node); let slope = length(vec2f(gx, gz));
  var best = 1e9; var next = 1e9; var one = vec4f(0.0); var two = vec4f(0.0); var edge = 60.0; let b0 = vec2i(floor((p + L.half) / L.bin)) + 1;
  for (var b = b0.y - 1; b <= b0.y + 1; b++) { for (var a = b0.x - 1; a <= b0.x + 1; a++) { if (a < 0 || b < 0 || a >= L.nb || b >= L.nb) { continue; } let s = binAt[b * L.nb + a]; let e = binAt[b * L.nb + a + 1]; for (var n = s; n < e; n++) { let q = points[n]; let v = p - q.xy; let d = dot(v, v); if (d < best) { next = best; two = one; best = d; one = q; edge = sqrt(d) - q.w; } else if (d < next) { next = d; two = q; } } } }
  // For looks, how far it is from the line between road points, not only from the nearest one. The rules use the plain distance
  let road = 1.0 - ease(edge / 5.0); if (best < 400.0 && next < 500.0) { let v = two.xy - one.xy; let l = length(v); if (l > 0.5 && l < 3.0) { edge = abs(v.x * (p.y - one.y) - v.y * (p.x - one.x)) / l - one.w; } }
  var m = 0.75 + 0.6 * nz(vec2f(p.x / 60.0 + 3.0, p.y / 60.0), L.q) + clamp(H / 300.0, -0.2, 0.3); m *= 1.0 - ease((slope - 0.75) / 0.6); m *= 1.0 - road * 0.74; m += road * ease((nz(vec2f(p.x / 45.0 + 9.0, p.y / 45.0 + 4.0), L.q) - 0.62) / 0.1) * 0.45;
  m = clamp(m * ease((length(p) - 10.0) / 9.0), 0.0, 2.0); let w = river(p);
  textureStore(facts, g, vec4f(m * 0.5, clamp((edge + 8.0) / 16.0, 0.0, 1.0), clamp((w - 8.0) / 16.0, 0.0, 1.0), 0.0));
  let n = normalize(vec3f(-gx, 1.0, -gz)); textureStore(faces, g, vec4f(n * 0.5 + 0.5, 1.0));
}`;

  // ---- What every picture shares ----
  var FRAME = NOISE + `
struct Lamp { at: vec4f, way: vec4f, col: vec4f } // where and how far it reaches, which way it points and how wide (-1: all round), its color and how strong
struct Frame {
  see: mat4x4f, fall: mat4x4f, eye: vec4f, sun: vec4f, haze: vec4f, sky: vec4f, high: vec4f, far: vec4f, mid: vec4f, line: vec4f,
  air: vec4f,    // where haze starts, over how far, how thick it gets, how many steps
  when: vec4f,   // month, snow on the ground in metres, snow in the air from 0 to 1, how cold things look
  win: vec4f,    // width, height, pixels a CSS pixel, the land's own number
  mark: vec4f,   // middle of the marks at the feet (x, z), and of the flat grid
  look: vec4f,   // right and up at the edge of the screen (tangents), which way it looks, and how far up
  tone: vec4f,   // how bare the trees are, how green, how gold, spare
  night: vec4f,  // how dark it is, how much shadows show, stars, how hazy the dark is
  lamp: array<Lamp, 5>,
  floor_: array<vec4f, 24>, // under buildings, where nothing grows: middle, how far out, and 1 where a roof keeps the snow off
}
@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var high: texture_2d<f32>;
@group(0) @binding(2) var facts: texture_2d<f32>;
@group(0) @binding(3) var faces: texture_2d<f32>;
@group(0) @binding(4) var marks: texture_2d_array<f32>;
@group(0) @binding(5) var paint: texture_2d_array<f32>;
@group(0) @binding(6) var smooth_: sampler;
@group(0) @binding(7) var round_: sampler;
@group(0) @binding(8) var speckle: texture_2d<f32>;
// Noise for looks alone, read from a small picture instead of worked out: much cheaper, for every dot on the screen
fn nt(p: vec2f) -> f32 { let c = floor(p); let f = p - c; return textureSampleLevel(speckle, round_, (c + f * f * (3.0 - 2.0 * f) + 0.5) / 256.0, 0.0).r; }
const HALF = 2700.0; const NODE = 2.0; const WIDE = 2700.0;
fn ground(p: vec2f) -> f32 {
  let u = clamp((p + HALF) / NODE, vec2f(0.0), vec2f(WIDE - 1.001)); let c = vec2i(floor(u)); let f = u - floor(u);
  return mix(mix(textureLoad(high, c, 0).r, textureLoad(high, c + vec2i(1, 0), 0).r, f.x), mix(textureLoad(high, c + vec2i(0, 1), 0).r, textureLoad(high, c + vec2i(1, 1), 0).r, f.x), f.y);
}
fn spot(p: vec2f) -> vec2f { return ((p + HALF) / NODE + 0.5) / WIDE; }
// How deep the snow is where nobody has been
fn deep(p: vec2f) -> f32 {
  var s = textureSampleLevel(facts, smooth_, spot(p), 0.0).r * 2.0 * F.when.y;
  if (F.when.y < 0.5) { s -= (1.0 - F.when.y * 2.0) * 0.16 * nz(p / 9.0, i32(F.win.w)); }
  if (distance(p, F.floor_[0].xy) < 55.0) { for (var i = 0; i < 24; i++) { let b = F.floor_[i]; if (b.w > 0.5) { s *= smoothstep(b.z, b.z + 0.7, distance(p, b.xy)); } } }
  return max(s, 0.0);
}
const FINE = array<f32, 3>(0.03, 0.12, 0.48);
// What's left of it: x is the share still standing, y how high a lip was pushed up. Three sheets of marks, each four times as wide as the last
fn sheet(p: vec2f, k: i32) -> vec2f { let t = textureSampleLevel(marks, round_, p / (FINE[k] * 1024.0), k, 0.0); return vec2f(t.r, t.a); }
fn level(p: vec2f) -> f32 { let d = abs(p - F.mark.xy); let m = max(d.x, d.y); if (m < 14.0) { return 0.0; } if (m < 57.0) { return 1.0; } if (m < 230.0) { return 2.0; } return 3.0; }
fn left(p: vec2f) -> vec2f {
  let d = abs(p - F.mark.xy); let m = max(d.x, d.y);
  if (m > 230.0) { return vec2f(1.0, 0.0); }
  if (m > 57.0) { return mix(sheet(p, 2), vec2f(1.0, 0.0), smoothstep(200.0, 230.0, m)); }
  if (m > 14.0) { let a = sheet(p, 1); if (m > 50.0) { return mix(a, sheet(p, 2), (m - 50.0) / 7.0); } return a; }
  let a = sheet(p, 0); if (m > 11.0) { return mix(a, sheet(p, 1), (m - 11.0) / 3.0); } return a;
}
fn stand(s: vec2f) -> f32 { return s.x + s.y * smoothstep(0.7, 1.0, s.x); }
fn ripple(p: vec2f) -> f32 { return (nt(vec2f(p.x * 0.8 + p.y * 0.3, p.y * 0.26 - p.x * 0.07)) - 0.5) * 0.10 + (nt(p * 1.9 + 31.0) - 0.5) * 0.018; }
fn steps(d: f32) -> f32 { if (d > 0.62) { return 1.0; } if (d > 0.12) { return 0.9; } if (d > -0.35) { return 0.76; } return 0.64; }
// What the dark takes away, and what the fire, the lamps and lit windows give back, in flat steps
fn dusk(c: vec3f, w: vec3f) -> vec3f {
  let k = F.night.x; if (k < 0.01) { return c; } var got = vec3f(0.0);
  for (var i = 0; i < 5; i++) { let l = F.lamp[i]; if (l.col.w <= 0.0) { continue; } let v = w - l.at.xyz; let d = length(v); if (d > l.at.w) { continue; } var beam = 1.0; if (l.way.w > -0.5) { let a = dot(v / max(d, 0.01), l.way.xyz); let e = (a - l.way.w) / (1.0 - l.way.w); beam = smoothstep(0.0, 0.05, e) * 0.4 + smoothstep(0.22, 0.27, e) * 0.35 + smoothstep(0.5, 0.55, e) * 0.25; if (beam <= 0.0) { continue; } } let t = (1.0 - d / l.at.w) * 4.0; let s = (floor(t) + smoothstep(0.75, 1.0, fract(t))) / 3.3; got = max(got, l.col.rgb * min(1.0, 0.22 + s) * l.col.w * beam); }
  let dim = mix(vec3f(1.0), vec3f(0.17, 0.235, 0.345), k); return c * min(dim + got * (1.0 - dim) * 1.05, vec3f(1.12));
}
fn hazed(c: vec3f, w: vec3f) -> vec3f { return mist(dusk(c, w), w); }
fn mist(c: vec3f, w: vec3f) -> vec3f {
  let d = distance(w, F.eye.xyz); var t = clamp((d - F.air.x) / F.air.y, 0.0, 1.0); t = sqrt(t) * F.air.w; let k = floor(t); let e = smoothstep(0.82, 1.0, t - k); return mix(c, F.haze.rgb, (k + e) / F.air.w * F.air.z);
}
`;
  var SHADE = `
@group(1) @binding(0) var dark: texture_depth_2d;
@group(1) @binding(1) var darker: sampler_comparison;
fn open(w: vec3f, n: vec3f) -> f32 {
  let p = F.fall * vec4f(w + n * 0.09, 1.0); let uv = vec2f(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5); let m = max(abs(p.x), abs(p.y));
  let a = textureSampleCompareLevel(dark, darker, uv, p.z - 0.0006); if (m > 0.98) { return 1.0; } return mix(1.0, mix(smoothstep(0.35, 0.65, a), 1.0, smoothstep(0.85, 0.98, m)), F.night.y);
}
`;

  // ---- The ground and its snow: one flat grid drawn over and over, each time twice as wide ----
  var GROUND = FRAME + SHADE + `
struct Level { at: vec2f, gap: f32, last: f32 }
@group(2) @binding(0) var<uniform> levels: array<Level, 14>;
@group(2) @binding(1) var<uniform> size: vec4f; // squares along one side
struct Out { @builtin(position) see: vec4f, @location(0) w: vec3f, @location(1) d: f32, @location(2) up: f32 }
@vertex fn vs(@builtin(vertex_index) v: u32, @builtin(instance_index) k: u32) -> Out {
  let n = u32(size.x); let g = vec2f(f32(v % (n + 1u)), f32(v / (n + 1u))); let l = levels[k]; let c = g - size.x * 0.5;
  let m = max(abs(c.x), abs(c.y)) / (size.x * 0.5); var t = clamp((m - 0.72) / 0.22, 0.0, 1.0); if (l.last > 0.5) { t = 0.0; }
  let p = l.at + (c - (g % 2.0) * t) * l.gap;
  var o: Out; let h = ground(p); let d = deep(p); var y = h;
  if (d > 0.0) { let s = left(p); y += d * stand(s); if (l.gap < 0.7) { y += ripple(p) * smoothstep(0.05, 0.5, d) * s.x; } }
  o.w = vec3f(p.x, y, p.y); o.d = d; o.up = y - h; o.see = F.see * vec4f(o.w, 1.0); return o;
}
fn layer(p: vec2f, k: i32) -> vec3f { return textureSampleLevel(paint, smooth_, ((p + HALF) / 24.0 + 0.5) / 226.0, k, 0.0).rgb; }
@fragment fn fs(i: Out) -> @location(0) vec4f {
  let p = i.w.xz; let q = i32(F.win.w); let f = textureSampleLevel(facts, smooth_, spot(p), 0.0); var n = normalize(textureSampleLevel(faces, smooth_, spot(p), 0.0).xyz * 2.0 - 1.0);
  let far = distance(i.w, F.eye.xyz); let edge = f.g * 16.0 - 8.0; let wet = 1.0 - f.b; let d = deep(p);
  let bump = nt(p / 3.1) - 0.5; let shade = open(i.w, n); var s = vec2f(1.0, 0.0); if (d > 0.012) { s = left(p); } let cover = d * s.x; let gone = 0.05 - bump * 0.05; var c = vec3f(1.0);
  if (cover < 0.09) {
    let patchy = nt(p / 21.0) * 0.7 + nt(p / 6.0 + 7.0) * 0.3; c = select(layer(p, 0), layer(p, 1), patchy > 0.52); let g0 = c; c = mix(c, c * vec3f(0.80, 0.98, 0.72), F.tone.y * 0.55); c = mix(c, g0 * vec3f(1.07, 0.93, 0.76), F.tone.z * 0.5);
    let cliff = layer(p, 2); let strata = fract(i.w.y / 9.0 + nt(p / 40.0) * 1.2); if (n.y + bump * 0.08 < 0.79) { c = cliff * mix(select(1.0, 0.88, strata > 0.5), 0.94, smoothstep(300.0, 900.0, far)); }
    if (edge < 0.25 + bump * 0.8 && n.y > 0.8) { c = layer(p, 3); let rut = abs(abs(edge + 3.4) - 1.0); c *= 1.0 + 0.06 * (1.0 - smoothstep(0.3, 0.5, rut)) * step(edge, 0.0); if (edge > -0.45 + bump * 0.8) { c = mix(c, cliff, 0.55); } }
    if (length(p) < 7.5 + bump * 3.0) { c = mix(c, vec3f(0.62, 0.52, 0.39), 0.6); }
    if (wet > 0.72 && n.y > 0.9) { c = mix(vec3f(0.373, 0.561, 0.651), vec3f(0.80, 0.89, 0.93), smoothstep(0.1, 0.3, F.when.y)); if (nt(p / 5.0) > 0.6) { c *= 1.05; } }
    var tone = steps(dot(n, F.sun.xyz)); if (shade < 0.5) { tone = min(tone, 0.74); } c *= tone; c = mix(c, c * vec3f(0.86, 0.95, 1.08), F.when.w * 0.6);
  }
  // The snow on it, in its own ramp: warm where the sun lands and blue where it doesn't
  if (cover > gone) {
    var e = 0.05; let k = level(p); if (k > 0.5) { e = 0.14; } if (k > 1.5) { e = 0.5; } if (k > 2.5) { e = 2.0; }
    let a = vec2f(e, 0.0); let b = vec2f(0.0, e); var sl = vec2f(0.0);
    if (k < 2.5) { sl = vec2f(stand(left(p + a)) - stand(left(p - a)), stand(left(p + b)) - stand(left(p - b))) * d / (2.0 * e); }
    let r = 1.5; sl += vec2f(deep(p + vec2f(r, 0.0)) - deep(p - vec2f(r, 0.0)), deep(p + vec2f(0.0, r)) - deep(p - vec2f(0.0, r))) / (2.0 * r) * s.x;
    let near = 1.0 - smoothstep(25.0, 90.0, far); if (near > 0.0) { let z = 0.12; sl += vec2f(ripple(p + vec2f(z, 0.0)) - ripple(p - vec2f(z, 0.0)), ripple(p + vec2f(0.0, z)) - ripple(p - vec2f(0.0, z))) / (2.0 * z) * near * s.x * smoothstep(0.05, 0.4, d); }
    let g = vec2f(-n.x / n.y, -n.z / n.y) + sl; let m = normalize(vec3f(-g.x, 1.0, -g.y)); var l = dot(m, F.sun.xyz); let sunk = d * (1.0 - s.x);
    // Down in a trench there's less sky, so it goes blue sooner
    l -= smoothstep(0.1, 1.3, sunk) * 0.24; if (shade < 0.5) { l = min(l, 0.02) - 0.04; }
    l += (nt(vec2f(p.x * 0.05 + p.y * 0.02, p.y * 0.11)) - 0.5) * 0.26 + (nt(vec2f(p.x * 0.3, p.y * 0.75 - p.x * 0.2)) - 0.5) * 0.09; var w = vec3f(0.972, 0.968, 0.945); let flat_ = F.sun.y; if (l < flat_ + 0.06) { w = vec3f(0.914, 0.933, 0.933); } if (l < flat_ - 0.11) { w = vec3f(0.835, 0.882, 0.902); } if (l < flat_ - 0.30) { w = vec3f(0.733, 0.804, 0.843); } if (l < flat_ - 0.52) { w = vec3f(0.608, 0.706, 0.765); } if (l < flat_ - 0.85) { w = vec3f(0.490, 0.600, 0.671); }
    if (s.x < 0.62 && sunk > 0.02) { w = mix(w, vec3f(0.75, 0.83, 0.875), 0.18); } // Packed snow is a shade darker
    if (F.when.z > 0.0) { w = mix(w, vec3f(0.86, 0.90, 0.915), F.when.z * 0.35); }
    c = w;
  }
  return vec4f(hazed(c, i.w), 1.0);
}`;

  // ---- Solid things. Trees, rocks and poles come in crowds the chip sorts for itself. The truck and the camp are placed one by one ----
  var SOLID = `
struct In { @location(0) at: vec3f, @location(1) n: vec4f, @location(2) soft: vec4f, @location(3) c: vec4f }
struct Out { @builtin(position) see: vec4f, @location(0) w: vec3f, @location(1) @interpolate(flat) n: vec3f, @location(2) @interpolate(flat) c: vec4f, @location(3) @interpolate(flat) roll: f32 }
`;
  var COLORS = `
fn colored(i: Out) -> vec4f {
  var c = i.c.rgb; let glow = i.c.a > 0.2 && i.c.a < 0.3; let shade = open(i.w, i.n); var t = steps(dot(i.n, F.sun.xyz)); if (shade < 0.5) { t = min(t, 0.76); }
  if (i.roll >= 0.0 && i.n.y > 0.42 && F.when.y > 0.12 && i.roll < clamp((F.when.y - 0.1) * 1.6, 0.0, 0.92)) { c = vec3f(0.957, 0.957, 0.937); }
  if (glow) { return vec4f(mist(c, i.w), 1.0); }
  c *= t; c = mix(c, c * vec3f(0.88, 0.97, 1.07), F.when.w * select(0.6, 1.0, c.b > 0.55)); return vec4f(hazed(c, i.w), 1.0);
}`;
  var CROWD_IN = `
struct Sort { start: u32, limb: f32, lift: f32, plain: f32 } // limb: whether it lifts its lower branches for you
@group(2) @binding(0) var<storage, read> crowd: array<vec4f>;
@group(2) @binding(1) var<storage, read> seen: array<u32>;
@group(2) @binding(2) var<uniform> S: Sort;
struct Placed { w: vec3f, n: vec3f, soft: vec3f, c: vec4f, roll: f32, size: f32 }
fn place(i: In, k: u32) -> Placed {
  let t = crowd[seen[S.start + k]]; let cs = cos(t.w); let sn = sin(t.w); var a = i.at; var c = i.c; var o: Placed;
  // Leaves: 0.5 on aspens and 0.6 on oaks. Gone in winter, and gold before that
  let leaf = c.a > 0.45 && c.a < 0.65; if (leaf) { let oak = c.a > 0.55; if (F.tone.x > 0.99) { a = vec3f(0.0, 2.0, 0.0); } else { a = mix(a, vec3f(0.0, a.y, 0.0), F.tone.x * 0.7); } if (oak) { c = vec4f(mix(c.rgb, vec3f(0.80, 0.42, 0.18) * (0.6 + c.g), F.tone.z), 1.0); } else { c = vec4f(mix(vec3f(0.56, 0.66, 0.32) * (0.55 + c.r * 0.5), c.rgb, F.tone.z), 1.0); } }
  // Close to, the lower branches fold up out of your face, and the trunk reaches up to meet them
  let by = distance(t.xy, F.eye.xz); if (S.limb > 0.5 && by < 5.4) { let k = 1.0 - smoothstep(3.3, 5.4, by); let up = clamp((F.eye.y + 0.75 - ground(t.xy)) / t.z, 0.0, 3.1); let green = (i.c.a > 0.45 && i.c.a < 0.65) || i.c.g > i.c.r; if (green) { if (a.y < up) { let q = mix(a.y, up, k); a = vec3f(a.x * (1.0 - 0.2 * k), q, a.z * (1.0 - 0.2 * k)); } } else if (a.y > 0.4 && a.y < up + 0.3) { a.y = max(a.y, (up + 0.3) * k); } }
  a *= t.z; o.w = vec3f(t.x + a.x * cs - a.z * sn, ground(t.xy) - S.lift * t.z + a.y, t.y + a.x * sn + a.z * cs);
  o.n = vec3f(i.n.x * cs - i.n.z * sn, i.n.y, i.n.x * sn + i.n.z * cs); o.soft = vec3f(i.soft.x * cs - i.soft.z * sn, i.soft.y, i.soft.x * sn + i.soft.z * cs); o.c = c; o.roll = select(i.n.w * 0.5 + 0.5, -1.0, S.plain > 0.5); o.size = t.z; return o;
}`;
  var LINE = `
fn lined(see: vec4f, soft: vec3f, wide: f32) -> vec4f { let n = (F.see * vec4f(soft, 0.0)).xy * F.win.xy; let l = length(n); var o = see; if (l > 0.0) { let off = n / l * wide * F.win.z * 2.0 / F.win.xy * see.w; o.x += off.x; o.y += off.y; } return o; }
`;
  var CROWD = FRAME + SHADE + SOLID + CROWD_IN + COLORS + LINE + `
@vertex fn vs(i: In, @builtin(instance_index) k: u32) -> Out { let p = place(i, k); var o: Out; o.w = p.w; o.n = p.n; o.c = p.c; o.roll = p.roll; o.see = F.see * vec4f(p.w, 1.0); return o; }
@fragment fn fs(i: Out) -> @location(0) vec4f { return colored(i); }
@vertex fn lineVs(i: In, @builtin(instance_index) k: u32) -> Out { let p = place(i, k); var o: Out; o.w = p.w; o.see = lined(F.see * vec4f(p.w, 1.0), p.soft, 1.5 * clamp(1.5 - distance(p.w, F.eye.xyz) / 90.0, 0.35, 1.0)); return o; }
@fragment fn lineFs(i: Out) -> @location(0) vec4f { return vec4f(hazed(F.line.rgb, i.w), 1.0); }`;
  var CROWD_DARK = FRAME + SOLID + CROWD_IN + `
@vertex fn vs(i: In, @builtin(instance_index) k: u32) -> @builtin(position) vec4f { return F.fall * vec4f(place(i, k).w, 1.0); }`;
  var ONE_IN = `
struct One { at: mat4x4f, how: vec4f } // how: does snow lie on it, does it have an outline, one color over everything (or -1), spare
@group(2) @binding(0) var<uniform> O: One;`;
  var ONE = FRAME + SHADE + SOLID + ONE_IN + COLORS + LINE + `
@vertex fn vs(i: In) -> Out { var o: Out; o.w = (O.at * vec4f(i.at, 1.0)).xyz; o.n = normalize((O.at * vec4f(i.n.xyz, 0.0)).xyz); o.c = i.c; o.roll = select(-1.0, i.n.w * 0.5 + 0.5, O.how.x > 0.5); o.see = F.see * vec4f(o.w, 1.0); return o; }
@fragment fn fs(i: Out) -> @location(0) vec4f { return colored(i); }
@vertex fn lineVs(i: In) -> Out { var o: Out; o.w = (O.at * vec4f(i.at, 1.0)).xyz; o.see = lined(F.see * vec4f(o.w, 1.0), (O.at * vec4f(i.soft.xyz, 0.0)).xyz, O.how.y); return o; }
@fragment fn lineFs(i: Out) -> @location(0) vec4f { return vec4f(hazed(F.line.rgb, i.w), 1.0); }`;
  var ONE_DARK = FRAME + SOLID + ONE_IN + `
@vertex fn vs(i: In) -> @builtin(position) vec4f { return F.fall * vec4f((O.at * vec4f(i.at, 1.0)).xyz, 1.0); }`;

  // Goes through every tree on the mountain and lists the ones worth drawing: close ones in full, far ones simply, and the ones whose shadows show
  var SORT = `
struct Cut { eye: vec4f, side: array<vec4f, 4>, near: f32, far: f32, dark: f32, tally: u32, max: u32, a: u32, b: u32, c: u32 }
struct Draw { verts: u32, count: atomic<u32>, first: u32, base: u32 }
@group(0) @binding(0) var<uniform> C: Cut;
@group(0) @binding(1) var<storage, read> crowd: array<vec4f>;
@group(0) @binding(2) var<storage, read> kind: array<vec4u>; // of each thing: its sort, where its sort starts
@group(0) @binding(3) var<storage, read_write> seen: array<u32>;
@group(0) @binding(4) var<storage, read_write> draws: array<Draw>;
@group(0) @binding(5) var high: texture_2d<f32>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let k = id.x; if (k >= C.tally) { return; } let t = crowd[k]; let v = t.xy - C.eye.xz; let d = length(v); if (d > C.far) { return; }
  var s = 0u; loop { if (k < kind[s].y) { break; } s++; } let begin = kind[s].x; let sorts = kind[0].z;
  if (d < C.dark) { let n = atomicAdd(&draws[sorts * 2u + s].count, 1u); seen[C.max * 2u + begin + n] = k; }
  let y = textureLoad(high, clamp(vec2i((t.xy + 2700.0) / 2.0), vec2i(0), vec2i(2699)), 0).r + 3.0 * t.z; let p = vec3f(t.x, y, t.y) - C.eye.xyz; let r = 5.5 * t.z;
  for (var i = 0; i < 4; i++) { if (dot(C.side[i].xyz, p) < -r) { return; } }
  if (d < C.near) { let n = atomicAdd(&draws[s].count, 1u); seen[begin + n] = k; } else if (kind[s].w == 0u || d < 260.0 * f32(kind[s].w)) { let n = atomicAdd(&draws[sorts + s].count, 1u); seen[C.max + begin + n] = k; }
}`;

  // ---- Marks in the snow, drawn into three sheets that wrap round as you walk ----
  var MARKS = `
struct Sheet { fine: f32, tile: vec2f, lo: vec2f, hi: vec2f, now: f32 }
@group(0) @binding(0) var<uniform> W: Sheet;
struct Out { @builtin(position) see: vec4f, @location(0) t: vec2f, @location(1) @interpolate(flat) ends: vec4f, @location(2) @interpolate(flat) how: vec4f }
@vertex fn vs(@builtin(vertex_index) v: u32, @builtin(instance_index) k: u32, @location(0) ends: vec4f, @location(1) how: vec4f) -> Out {
  let c = vec2f(f32(v & 1u), f32(v >> 1u)); let turn = vec2f(f32(k & 1u), f32((k >> 1u) & 1u));
  let r = max(how.x, W.fine * 0.7) + 0.4 + how.w * 0.3 + W.fine * 2.0; let lo = (min(ends.xy, ends.zw) - r) / W.fine; let hi = (max(ends.xy, ends.zw) + r) / W.fine; let t = mix(lo, hi, c);
  var o: Out; o.t = t; let u = (t - W.tile) / 1024.0 - turn; o.see = vec4f(u.x * 2.0 - 1.0, 1.0 - u.y * 2.0, 0.0, 1.0); o.ends = ends; o.how = how; return o;
}
@fragment fn press(i: Out) -> @location(0) vec4f {
  if (any(i.t < W.lo) || any(i.t >= W.hi)) { discard; }
  let p = i.t * W.fine; let a = i.ends.xy; let v = i.ends.zw - a; let l = dot(v, v); var h = 0.0; if (l > 0.0) { h = clamp(dot(p - a, v) / l, 0.0, 1.0); } let d = distance(p, a + v * h);
  let w = max(i.how.x, W.fine * 0.7); let soft = max(max(0.045 + w * 0.12, W.fine * 1.2), i.how.w * 0.3); let on = 1.0 - smoothstep(w - soft * 0.4, w + soft, d); let to = 1.0 - (1.0 - i.how.y) * on;
  let lip = i.how.z * smoothstep(w, w + soft, d) * (1.0 - smoothstep(w + soft, w + soft + 0.3, d)); return vec4f(to, 1.0, 1.0, lip);
}
// A clean sheet for ground just come into reach: ends is the box, in squares
@vertex fn cleanVs(@builtin(vertex_index) v: u32, @builtin(instance_index) k: u32, @location(0) ends: vec4f, @location(1) how: vec4f) -> Out {
  let c = vec2f(f32(v & 1u), f32(v >> 1u)); let turn = vec2f(f32(k & 1u), f32((k >> 1u) & 1u)); let t = mix(ends.xy, ends.zw, c); let u = (t - W.tile) / 1024.0 - turn; var o: Out; o.see = vec4f(u.x * 2.0 - 1.0, 1.0 - u.y * 2.0, 0.0, 1.0); o.t = t; o.ends = ends; o.how = how; return o;
}
@fragment fn clean(i: Out) -> @location(0) vec4f { return vec4f(1.0, 1.0, 1.0, 0.0); }
@vertex fn allVs(@builtin(vertex_index) v: u32) -> @builtin(position) vec4f { return vec4f(f32(v & 1u) * 4.0 - 1.0, f32(v >> 1u) * 4.0 - 1.0, 0.0, 1.0); }
@fragment fn fill() -> @location(0) vec4f { return vec4f(1.0, 1.0, 1.0, 0.0); } // mixed in a little at a time, for snow that fills a trail`;

  // ---- The sky, with two rows of mountains further off than anyone can go ----
  var SKY = FRAME + `
struct Out { @builtin(position) see: vec4f, @location(0) at: vec2f }
@vertex fn vs(@builtin(vertex_index) v: u32) -> Out { let p = vec2f(f32(v & 1u) * 4.0 - 1.0, f32(v >> 1u) * 4.0 - 1.0); var o: Out; o.see = vec4f(p, 0.0, 1.0); o.at = p; return o; }
fn bend(x: f32, n: i32, k: i32) -> f32 { let c = floor(x); let i = i32(c); return mix(hash((i % n + n) % n, k), hash(((i + 1) % n + n) % n, k), x - c); }
fn peaks(a: f32, k: i32) -> f32 { let t = a / 6.2831853 + 1.0; return bend(t * 17.0, 17, k) * 0.55 + bend(t * 47.0, 47, k + 1) * 0.3 + bend(t * 131.0, 131, k + 2) * 0.15; }
@fragment fn fs(i: Out) -> @location(0) vec4f {
  let ca = cos(F.look.z); let sa = sin(F.look.z); let cb = cos(F.look.w); let sb = sin(F.look.w); let r = i.at * F.look.xy; let f = vec3f(r.x, r.y * cb + sb, -(cb - r.y * sb)); let dir = normalize(vec3f(f.x * ca - f.z * sa, f.y, f.x * sa + f.z * ca));
  let up = dir.y / length(dir.xz); var c = F.sky.rgb; let q = i32(F.win.w);
  if (up < 0.52) { c = mix(F.sky.rgb, F.high.rgb, 0.0); } if (up > 0.30) { c = mix(F.sky.rgb, F.high.rgb, 0.34); } if (up > 0.62) { c = mix(F.sky.rgb, F.high.rgb, 0.67); } if (up > 1.2) { c = F.high.rgb; }
  if (up < 0.13) { c = mix(F.sky.rgb, F.haze.rgb, 0.5); }
  if (F.night.z > 0.0 && up > 0.05) { let g = vec2f(atan2(dir.x, -dir.z) * 38.0, up / (1.0 + up) * 74.0); let q2 = vec2i(floor(g)); let h = hash(q2.x, q2.y); if (h > 0.90) { let at = vec2f(hash(q2.x, q2.y + 900), hash(q2.x + 900, q2.y)) * 0.6 + 0.2; let far0 = length((g - floor(g) - at) * vec2f(1.0, 1.0)); if (far0 < 0.03 + (h - 0.90) * 0.55) { c = mix(c, vec3f(0.95, 0.92, 0.82), F.night.z * (0.5 + (h - 0.9) * 5.0)); } } }
  let s = dot(dir, F.sun.xyz); if (F.when.z < 0.5) { if (s > 0.9988) { c = vec3f(0.984, 0.965, 0.918); } else if (s > 0.9955) { c = mix(c, vec3f(0.984, 0.965, 0.918), 0.35); } }
  let a = atan2(dir.x, -dir.z); let far = 0.045 + peaks(a, q + 11) * 0.12; let mid = 0.012 + peaks(a, q + 71) * 0.085; let white = smoothstep(0.1, 0.5, F.when.y) * 0.75 + 0.25;
  if (up < far) { c = F.far.rgb; if (up > far - 0.012 - (0.03 * white + 0.008) * bend((a / 6.2831853 + 1.0) * 260.0, 260, q)) { c = mix(c, vec3f(0.957, 0.957, 0.937), 0.6 * (1.0 - F.night.x * 0.9)); } }
  if (up < mid) { c = F.mid.rgb; if (up > mid - (0.022 * white + 0.002) * bend((a / 6.2831853 + 1.0) * 330.0, 330, q + 3)) { c = mix(c, vec3f(0.957, 0.957, 0.937), 0.55 * white * (1.0 - F.night.x * 0.9)); } }
  if (up < 0.02) { c = mix(c, F.haze.rgb, 0.6); }
  return vec4f(mix(c, F.haze.rgb, F.when.z * smoothstep(0.7, 0.0, up) * 0.95), 1.0);
}`;

  // ---- Things in the air ----
  var AIR = FRAME + `
struct Out { @builtin(position) see: vec4f, @location(0) c: vec2f, @location(1) color: vec4f, @location(2) w: vec3f }
// Falling snow has no list anywhere: each flake's place comes from its number and the time
@vertex fn flakeVs(@builtin(vertex_index) v: u32, @builtin(instance_index) k: u32) -> Out {
  let i = i32(k); let box = vec3f(26.0, 16.0, 26.0) * select(1.0, 2.6, k % 3u == 0u); let r = vec3f(hash(i, 1), hash(i, 2), hash(i, 3)); let t = F.eye.w; let fall = 1.1 + hash(i, 4) * 0.9;
  var p = r * box + vec3f(t * (0.9 + hash(i, 5) * 0.5) + sin(t * 0.8 + r.x * 40.0) * 0.35, -t * fall, t * 0.35 + cos(t * 0.7 + r.z * 40.0) * 0.35); let o0 = F.eye.xyz - box * 0.5; p = o0 + (p - o0) - floor((p - o0) / box) * box;
  var o: Out; let c = vec2f(f32(v & 1u), f32(v >> 1u)) * 2.0 - 1.0; o.c = c; var s = F.see * vec4f(p, 1.0); let size = max(0.012 + hash(i, 6) * 0.014, 0.0011 * s.w); s.x += c.x * size * F.win.y / F.win.x / F.look.y; s.y += c.y * size / F.look.y; o.see = s; o.w = p; o.color = vec4f(0.984, 0.984, 0.969, 0.95 * F.when.z);
  if (distance(p, F.eye.xyz) < 0.7) { o.see = vec4f(0.0, 0.0, 0.0, 0.0); } return o;
}
@vertex fn puffVs(@builtin(vertex_index) v: u32, @location(0) at: vec4f, @location(1) color: vec4f) -> Out { var o: Out; let c = vec2f(f32(v & 1u), f32(v >> 1u)) * 2.0 - 1.0; o.c = c; var s = F.see * vec4f(at.xyz, 1.0); s.x += c.x * at.w * F.win.y / F.win.x / F.look.y; s.y += c.y * at.w / F.look.y; o.see = s; o.w = at.xyz; o.color = color; return o; }
@fragment fn fs(i: Out) -> @location(0) vec4f {
  let d = dot(i.c, i.c); if (d > 1.0) { discard; } if (i.color.a > 1.5) { return vec4f(i.color.rgb, i.color.a - 2.0); } let c = dusk(i.color.rgb, i.w); if (i.color.a > 0.8) { return vec4f(c, i.color.a); }
  return vec4f(c, i.color.a * (1.0 - d) * (1.0 - d * 0.5)); // smoke and breath have no edge
}`;

  // ---- Flames, with no shape stored anywhere: each tongue is worked out from its number and the time ----
  var FLAME = FRAME + `
struct Fire { at: vec4f, how: vec4f } // where, and how big. how: tongues in each layer, how wide the bed is, wind
@group(1) @binding(0) var<uniform> B: Fire;
struct Out { @builtin(position) see: vec4f, @location(0) @interpolate(flat) c: vec3f, @location(1) w: vec3f }
fn wave(t: f32, s: f32) -> f32 { return sin(t * 5.1 + s * 9.0) * 0.5 + sin(t * 8.7 + s * 23.0) * 0.3 + sin(t * 13.9 + s * 41.0) * 0.2; }
// Three flames inside one another, each of one flat color: they go orange, amber, then pale, and each is drawn over the last. They leave no depth behind,
// so the hot middle shows through the flames around it, while a pole, a pot, a stone or a person in front hides them all
@vertex fn vs(@builtin(vertex_index) v: u32, @builtin(instance_index) n: u32) -> Out {
  let c = v % 6u; let cell = v / 6u; var ring = f32(cell / 7u); var turn = f32(cell % 7u); if (c == 1u || c == 2u || c == 4u) { ring += 1.0; } if (c == 2u || c == 4u || c == 5u) { turn += 1.0; }
  let many = i32(B.how.x); let layer = i32(n) / many; let k = i32(n) % many; let h = hash(k, 3); let s = hash(k, 7); let t = F.eye.w; let big = B.at.w; let stout = 0.55 + 0.45 * big; let y = ring / 9.0;
  let shrink = select(select(1.0, 0.76, layer == 1), 0.50, layer == 2); let grow = 0.80 + 0.26 * abs(sin(t * (0.9 + s * 0.7) + s * 40.0)) + 0.10 * wave(t * 1.3, s);
  var tall = big * select(0.40 + 0.34 * h, 0.94, k == 0) * grow * shrink; var wide = stout * select(0.135, 0.185, k == 0) * mix(1.0, shrink, 0.8); let a = f32(k) * 2.399; var out = select(B.how.y * (0.55 + 0.45 * s), 0.0, k == 0) * shrink; var lift = 0.07;
  if (layer == 3) { let q = fract(t * (0.75 + s * 0.4) + h); lift = big * (0.66 + q * 0.75); tall = 0.20 * big * (1.0 - q); wide = 0.042 * stout * (1.0 - q); out = 0.06 * (s - 0.5); } // a lick that has torn loose
  let r = wide * 2.05 * sqrt(y) * pow(max(0.0, 1.0 - y), 0.85); // a drop: round below, drawn out to a point
  let g = lift + y * tall; let sway = select(1.0, 0.25, layer == 3) * vec2f(wave(t * 0.7 - g * 3.0, s + 1.0), wave(t * 0.6 - g * 2.7, s + 5.0)) * y * y * 0.13 * big + vec2f(B.how.z, B.how.w) * g * g * 0.8 / max(big, 0.3); let sit = vec2f(cos(a), sin(a)) * out * (1.0 - y * 0.72); let b = turn * 0.8975979 + s * 6.0;
  var o: Out; o.w = B.at.xyz + vec3f(sit.x + cos(b) * r + sway.x, g, sit.y + sin(b) * r + sway.y); o.see = F.see * vec4f(o.w, 1.0);
  o.c = select(select(select(vec3f(0.894, 0.361, 0.157), vec3f(0.957, 0.640, 0.220), layer == 1), vec3f(1.0, 0.929, 0.660), layer == 2), vec3f(0.941, 0.480, 0.180), layer == 3); return o;
}
@fragment fn fs(i: Out) -> @location(0) vec4f { return vec4f(mist(i.c, i.w), 1.0); }`;

  // Tufts of grass near your feet, for the months without snow. Placed by the chip on its own
  var TUFTS = FRAME + SHADE + SOLID + COLORS + `
@vertex fn vs(i: In, @builtin(instance_index) k: u32) -> Out {
  let n = 44; let gap = 1.7; let c = vec2i(floor(F.eye.xz / gap)) + vec2i(i32(k) % n, i32(k) / n) - n / 2; let q = i32(F.win.w); let r = hash(c.x + q, c.y + 700); let p = (vec2f(c) + vec2f(hash(c.x + q, c.y + 100), hash(c.x + q, c.y + 300))) * gap;
  let f = textureSampleLevel(facts, smooth_, spot(p), 0.0); let e = f.g * 16.0 - 8.0; let ny = textureSampleLevel(faces, smooth_, spot(p), 0.0).y * 2.0 - 1.0; let size = (0.6 + hash(c.x + q, c.y + 500) * 0.9) * (1.0 - smoothstep(26.0, 36.0, distance(p, F.eye.xz)));
  var o: Out; if (r > 0.55 * smoothstep(0.3, 0.6, nt(p / 14.0)) + 0.06 || e < 0.6 || ny < 0.8 || f.b < 0.95 || length(p) < 8.0 || deep(p) > 0.42 * size || size < 0.05) { o.see = vec4f(0.0, 0.0, 0.0, 0.0); return o; }
  if (distance(p, F.floor_[0].xy) < 55.0) { for (var j = 0; j < 24; j++) { let b = F.floor_[j]; if (b.z > 0.0 && distance(p, b.xy) < b.z + 0.25) { o.see = vec4f(0.0, 0.0, 0.0, 0.0); return o; } } }
  let a = r * 90.0; let cs = cos(a); let sn = sin(a); let v = i.at * size; o.w = vec3f(p.x + v.x * cs - v.z * sn, ground(p) + v.y, p.y + v.x * sn + v.z * cs); o.n = normalize(vec3f(i.n.x * cs - i.n.z * sn, i.n.y, i.n.x * sn + i.n.z * cs)); o.c = vec4f(mix(i.c.rgb, i.c.rgb * vec3f(0.72, 0.98, 0.7), F.tone.y), 1.0); o.roll = -1.0; o.see = F.see * vec4f(o.w, 1.0); return o;
}
@fragment fn fs(i: Out) -> @location(0) vec4f { return colored(i); }`;

  return { HEIGHT: HEIGHT, FACTS: FACTS, GROUND: GROUND, CROWD: CROWD, CROWD_DARK: CROWD_DARK, ONE: ONE, ONE_DARK: ONE_DARK, SORT: SORT, MARKS: MARKS, SKY: SKY, AIR: AIR, TUFTS: TUFTS, FLAME: FLAME };
})();
