// Draws the pop-up page: printed ground, card peaks on real hinges, paper trees and trucks. Uses the card, hinge, light
// and lens pieces of the papercraft kit (papercraft/, MIT, by xikhar).
import * as THREE from 'three';
import { paperTextures, paperMaterial, makeCard, crossCard, hinge, paperLights, enableSoftShadows, PaperPost, fitShadow } from './papercraft/paperkit-3d.js';

const { NODES, EDGES, SPOTS, Sim } = window.PASS;
const C = { cream: '#F3E6CB', pale: '#FBF6EA', night: '#22333F', tire: '#111B22', slate: '#3C5361', mist: '#8FA3AB', ochre: '#E0A23A', low: '#C98529', rust: '#A9672F' };
// How far each crease is turned, so every peak lies across its road and still faces the camera.
const YAW = [0, 0, 0.95, 0, 0, -0.6, 0.6];

function seeded(n) { let r = n; return () => (r = (r * 16807) % 2147483647) / 2147483647; }

function groundTexture(sheet) {
  const W = 1024, H = 1536, X0 = -16, X1 = 16, Z0 = -22, Z1 = 26, k = W / (X1 - X0);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), px = x => (x - X0) * k, pz = z => (z - Z0) * (H / (Z1 - Z0));
  g.fillStyle = '#c9b56f'; g.fillRect(0, 0, W, H);
  const r = seeded(11);
  for (let i = 0; i < 90; i++) { // patches of meadow and scree, flat cut shapes
    g.fillStyle = ['#bfae68', '#d3c07c', '#b7a862', '#d8c488'][i % 4];
    g.beginPath(); g.ellipse(r() * W, r() * H, 30 + r() * 90, 14 + r() * 40, r() * 0.6 - 0.3, 0, 7); g.fill();
  }
  const road = (color, width) => {
    g.strokeStyle = color; g.lineWidth = width * k; g.lineCap = g.lineJoin = 'round';
    EDGES.forEach(([a, b]) => { g.beginPath(); g.moveTo(px(NODES[a][0]), pz(NODES[a][1])); g.lineTo(px(NODES[b][0]), pz(NODES[b][1])); g.stroke(); });
    g.beginPath(); g.moveTo(px(0), pz(NODES.S[1])); g.lineTo(px(0), H); g.stroke();
  };
  road(C.rust, 2); road(C.ochre, 1.6);
  g.setLineDash([12, 16]); road('#c98529', 0.1); g.setLineDash([]);
  // Where each peak is printed, waiting on its crease.
  SPOTS.forEach(([a, b], i) => {
    const x = (NODES[a][0] + NODES[b][0]) / 2, z = (NODES[a][1] + NODES[b][1]) / 2;
    g.save(); g.translate(px(x), pz(z)); g.rotate(-YAW[i]);
    g.strokeStyle = C.night; g.lineWidth = 4; g.setLineDash([10, 9]);
    g.beginPath(); g.moveTo(-1.5 * k, 0); g.lineTo(1.5 * k, 0); g.stroke(); g.restore();
  });
  g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.75;
  g.fillStyle = g.createPattern(sheet, 'repeat'); g.fillRect(0, 0, W, H);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0, Z1 - Z0), paperMaterial({ map: tex }));
  mesh.rotation.x = -Math.PI / 2; mesh.position.set((X0 + X1) / 2, -0.02, (Z0 + Z1) / 2); mesh.receiveShadow = true;
  return mesh;
}

const PEAK = [[-1.6, 0], [1.6, 0], [1.3, 0.8], [1.0, 0.75], [0.45, 2.05], [0.15, 1.7], [-0.25, 2.45], [-0.8, 1.35], [-1.05, 1.5]];
function peakPrint(P) {
  P.fill(C.slate);
  P.layer([[-1.6, 0], [-0.25, 2.45], [-0.1, 1.4], [0.35, 0.9], [0.2, 0]], C.night, { rim: 0 });
  P.layer([[0.45, 2.05], [1.0, 0.75], [1.3, 0.8], [1.6, 0], [0.7, 0], [0.55, 0.9]], C.mist);
  P.layer([[-0.25, 2.45], [-0.65, 1.65], [-0.45, 1.78], [-0.28, 1.55], [-0.05, 1.82], [0.15, 1.7], [0.02, 2.0]], C.pale);
  P.layer([[0.45, 2.05], [0.24, 1.65], [0.42, 1.72], [0.55, 1.55], [0.68, 1.55]], C.pale);
  P.layer([[-1.6, 0], [-1.05, 0.45], [-0.5, 0.25], [0.1, 0.55], [0.8, 0.22], [1.6, 0]], C.rust);
}
// The back of a folded-down peak: plain card with its outline drawn faintly, so a flat one can't be taken for a standing one.
function peakBack(P) {
  P.fill('#e6d3a3');
  P.draw(g => { g.strokeStyle = '#a9672f'; g.lineWidth = 0.07; g.setLineDash([0.16, 0.12]); g.beginPath(); [[1.3, 0.2], [0.45, 1.7], [0.2, 1.35], [-0.25, 2.1], [-1.25, 0.2], [1.3, 0.2]].forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); });
}
const PINE = [[-0.14, 0], [0.14, 0], [0.14, 0.3], [0.62, 0.3], [0.3, 0.75], [0.48, 0.75], [0.2, 1.15], [0.34, 1.15], [0, 1.7], [-0.34, 1.15], [-0.2, 1.15], [-0.48, 0.75], [-0.3, 0.75], [-0.62, 0.3], [-0.14, 0.3]];
const ROCK = [[-0.6, 0], [0.6, 0], [0.5, 0.35], [0.22, 0.55], [-0.05, 0.46], [-0.32, 0.6], [-0.55, 0.3]];
const FLAG = [[-0.07, 0], [0.07, 0], [0.07, 1.55], [1.1, 1.85], [0.07, 2.25], [0.07, 2.4], [-0.07, 2.4]];

function dressing(paper) {
  const group = new THREE.Group(), card = (pts, paint, extra) => crossCard(pts, { paint, paper, thickness: 0.06, edgeWidth: 0.06, pxPerUnit: 56, ...extra });
  const pines = ['#3f5a46', '#52694a', '#2f4a44'].map((color, i) => card(PINE, P => { P.fill(color); P.layer([[-0.5, 0.75], [0, 1.0], [0.5, 0.75], [0.3, 1.0], [-0.3, 1.0]], '#6d8257'); P.layer([[-0.14, 0], [0.14, 0], [0.14, 0.3], [-0.14, 0.3]], '#6b4a2c'); }, { seed: i + 3 }));
  const rock = card(ROCK, P => { P.fill(C.mist); P.layer([[-0.55, 0.3], [-0.32, 0.6], [-0.1, 0], [-0.6, 0]], C.slate); }, { seed: 9 });
  const r = seeded(29), placed = [];
  const clear = (x, z) => Math.abs(x) < 6.2 && EDGES.every(([a, b]) => {
    const p = NODES[a], q = NODES[b], dx = q[0] - p[0], dz = q[1] - p[1];
    const t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(x - p[0] - dx * t, z - p[1] - dz * t) > 1.7;
  }) || Math.abs(x) >= 5.1;
  for (let i = 0; i < 700 && placed.length < 74; i++) {
    const x = r() * 24 - 12, z = r() * 36 - 17;
    if (!clear(x, z) || (Math.abs(x) < 2.2 && (z > 10 || z < -8)) || placed.some(p => Math.hypot(x - p[0], z - p[1]) < 1.15)) continue;
    placed.push([x, z]);
    const piece = (r() < 0.82 ? pines[(r() * 3) | 0] : rock).clone(), s = 0.75 + r() * 0.45;
    piece.position.set(x, 0, z); piece.scale.setScalar(s); piece.rotation.y = r() * 0.5 - 0.25;
    group.add(piece);
  }
  const flag = card(FLAG, P => { P.fill('#A3352A'); P.layer([[-0.07, 0], [0.07, 0], [0.07, 1.55], [-0.07, 1.55]], C.night); }, { seed: 17 });
  flag.position.set(0, 0, -10.2); group.add(flag);
  [[-2.6, -12.4, 1.7], [2.4, -12.8, 2.0], [-0.2, -13.8, 2.6]].forEach(([x, z, s], i) => {
    const m = makeCard(PEAK, { paint: peakPrint, paper, seed: 40 + i, pxPerUnit: 64 });
    m.position.set(x, 0, z); m.scale.set(s, s, 1); group.add(m);
  });
  return group;
}

// A truck folded from card: blocks of one color with the thin pale outline every Convoy object has.
function truck(kind) {
  const g = new THREE.Group(), line = new THREE.LineBasicMaterial({ color: C.pale });
  const mats = {}, mat = c => mats[c] || (mats[c] = paperMaterial({ color: c }));
  const box = (w, h, d, x, y, z, color, outline = true) => {
    const geo = new THREE.BoxGeometry(w, h, d), m = new THREE.Mesh(geo, mat(color));
    m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m);
    if (outline) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), line));
  };
  const spec = [
    { color: '#A9672F', len: 1.2, cab: [0.7, -0.14] },   // Rust, a short jeep
    { color: '#3C5361', len: 1.55, cab: [1.05, -0.2] },  // Slate, a long wagon
    { color: '#22333F', len: 1.55, cab: [0.6, 0.12] }    // Ochre, a dark pickup with an ochre rack
  ][kind];
  box(spec.len, 0.34, 0.82, 0, 0.4, 0, spec.color);
  box(spec.cab[0], 0.34, 0.74, spec.cab[1], 0.74, 0, spec.color);
  box(spec.cab[0] - 0.14, 0.2, 0.76, spec.cab[1], 0.75, 0, C.pale, false);
  if (kind === 2) box(0.66, 0.1, 0.7, -0.4, 0.98, 0, C.ochre);
  else box(spec.cab[0] * 0.7, 0.06, 0.6, spec.cab[1], 0.94, 0, kind ? C.mist : C.night);
  const wheel = new THREE.CylinderGeometry(0.23, 0.23, 0.16, 14), hub = new THREE.CylinderGeometry(0.09, 0.09, 0.18, 8);
  [-1, 1].forEach(sx => [-1, 1].forEach(sz => {
    const w = new THREE.Mesh(wheel, mat(C.tire)); w.rotation.x = Math.PI / 2; w.position.set(sx * (spec.len / 2 - 0.26), 0.23, sz * 0.45); w.castShadow = true; g.add(w);
    const h = new THREE.Mesh(hub, mat(C.pale)); h.rotation.x = Math.PI / 2; h.position.copy(w.position); g.add(h);
  }));
  g.scale.setScalar(1.15);
  return g;
}

export function createView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.BasicShadowMap;
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#c9b56f');
  const camera = new THREE.PerspectiveCamera(28, 1, 4, 300);
  const paper = paperTextures(renderer, {});
  const lights = paperLights(scene, { keyDir: [-0.8, 0.95, 0.55], shadowExtent: 19, mapSize: 2048, distance: 60 });
  enableSoftShadows(lights.key, { softness: 0.22, blockerSamples: 8, filterSamples: 12 });
  scene.add(groundTexture(paper.sheet), dressing(paper));
  const peaks = SPOTS.map(([a, b], i) => {
    const x = (NODES[a][0] + NODES[b][0]) / 2, z = (NODES[a][1] + NODES[b][1]) / 2;
    const h = hinge(makeCard(PEAK, { paint: peakPrint, back: peakBack, paper, seed: 5 + i, thickness: 0.09, edgeWidth: 0.08, pxPerUnit: 80 }), { at: new THREE.Vector3(x, 0.02 + i * 0.006, z), yaw: YAW[i], open: 0, size: 0.45, flat: Math.PI / 2 - 0.01 });
    h.group.scale.set(1, 1.2, 1); scene.add(h.group); return h;
  });
  const trucks = [0, 1, 2].map(k => { const t = truck(k); scene.add(t); return t; });
  const post = new PaperPost(renderer, scene, camera, { focusBand: 0.56, ramp: 0.26, maxBlur: 9, taps: 22, exposure: 0.86, hazeAmount: 0.15, falloff: 0.08, chroma: 0.2 });
  const target = new THREE.Vector3(), size = new THREE.Vector2();
  let lens = true, dusk = -1;
  const DAY = [new THREE.Color('#ffdcb2'), new THREE.Color('#f2dcc2'), new THREE.Color('#fff0da')];
  const EVE = [new THREE.Color('#ff8a55'), new THREE.Color('#6f63a8'), new THREE.Color('#a898d0')];

  function aim(dist, z) {
    const pitch = 0.82;
    target.set(0, 0, z);
    camera.position.set(0, Math.sin(pitch) * dist, z + Math.cos(pitch) * dist);
    camera.lookAt(target); camera.updateMatrixWorld();
  }
  // Fit the whole road between the bars at the top and bottom of the screen.
  function resize(w, h, top, bottom) {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lens ? 1.75 : 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    const pts = [[-4.7, 0, 12], [4.7, 0, 12], [-4.7, 0, -4.5], [4.7, 0, -4.5], [0, 2.2, -10.5], [-4.7, 1.6, -4.5]].map(p => new THREE.Vector3(...p));
    const hi = 1 - 2 * top / h, lo = -1 + 2 * bottom / h, v = new THREE.Vector3();
    let near = 10, far = 200, z = 1;
    for (let i = 0; i < 24; i++) {
      const d = (near + far) / 2;
      let x1 = 0, y0 = 9, y1 = -9;
      for (let j = 0; j < 8; j++) {
        aim(d, z);
        x1 = 0; y0 = 9; y1 = -9;
        pts.forEach(p => { v.copy(p).project(camera); x1 = Math.max(x1, Math.abs(v.x)); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); });
        z += ((hi + lo) / 2 - (y0 + y1) / 2) * d * 0.25;
      }
      if (x1 > 0.99 || y1 - y0 > hi - lo) near = d; else far = d;
    }
    aim(far, z);
    post.focus.set(0, 0, z);
    post.setSize(w, h);
    fitShadow(lights, new THREE.Vector3(0, 0, 1));
    size.set(w, h);
  }
  function setLens(on) {
    lens = on;
    renderer.shadowMap.type = on ? THREE.BasicShadowMap : THREE.PCFShadowMap;
    renderer.toneMapping = on ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.9;
    if (lights.key.shadow.map) { lights.key.shadow.map.dispose(); lights.key.shadow.map = null; }
    scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); });
  }
  function frame(sim, dt) {
    sim.spots.forEach((s, i) => { const h = peaks[i]; if (h.open !== (s.up ? 1 : 0)) h.set(s.up ? 1 : 0, 0); h.update(dt); });
    sim.trucks.forEach((t, i) => {
      const m = trucks[i];
      if (t.state === 'down') { // tumbles off the page, comic, never wrecked
        const k = window.PASS.TUNE.back - t.wait;
        m.visible = k < 1.4; m.position.set(t.x + k * 2.4 * (t.x < 0 ? -1 : 1), Math.max(0, 6 * k - 5 * k * k), t.z + k); m.rotation.z = k * 9; return;
      }
      m.rotation.z = 0;
      m.visible = t.state !== 'wait';
      if (t.state === 'home') m.position.set((i - 1) * 1.9, 0, -9.2);
      else m.position.set(t.x, 0, t.z);
      const want = t.state === 'home' ? Math.PI / 2 : Math.atan2(-t.dz, t.dx);
      let turn = want - m.rotation.y; turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      m.rotation.y += turn * Math.min(1, dt * 12);
    });
    const k = Math.round(Math.min(1, sim.time / window.PASS.TUNE.dusk) * 40) / 40;
    if (k !== dusk) {
      dusk = k;
      [lights.key, lights.fill, lights.sky].forEach((l, i) => l.color.lerpColors(DAY[i], EVE[i], k * k));
    }
    if (lens) post.render(sim.time); else { renderer.setRenderTarget(null); renderer.render(scene, camera); }
  }
  const v = new THREE.Vector3();
  function screen(x, y, z) { v.set(x, y, z).project(camera); return [(v.x + 1) / 2 * size.x, (1 - v.y) / 2 * size.y]; }
  setLens(true);
  return { frame, resize, setLens, screen, renderer, yaw: YAW };
}
