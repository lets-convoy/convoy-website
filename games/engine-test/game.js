// A test of the shared 3D engine: drive round a clearing at night, light the campfires and blow them up with fuel cans.
'use strict';
(function () {
  var canvas = document.getElementById('view'), info = document.getElementById('info'), tip = document.getElementById('tip');
  var can = document.getElementById('can'), swapFire = document.getElementById('swap-fire'), swapGl = document.getElementById('swap-gl');
  var query = new URLSearchParams(location.search);
  var touch = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  var truck = { x: 0, z: 4, turn: Math.PI, speed: 0 }, keys = {}, goal = null, engine = null, frames = 0, seen = 0, fps = 0;
  var camps = [[-4, 0], [4, -1], [-1.5, -5], [6, 4]].map(function (c) { return { x: c[0], z: c[1], fire: null }; });
  var HELD = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };

  function step(h) {
    var gas = (keys.up ? 1 : 0) - (keys.down ? 1 : 0), steer = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
    if (goal && !gas && !steer) { // Drive toward the finger
      var dx = goal.x - truck.x, dz = goal.z - truck.z, off = Math.atan2(dx, dz) - truck.turn;
      off = Math.atan2(Math.sin(off), Math.cos(off));
      if (Math.hypot(dx, dz) > 0.6) { gas = 1; steer = Math.max(-1, Math.min(1, off * 2)); }
    }
    truck.speed += (gas * 5 - truck.speed) * Math.min(1, h * 3);
    truck.turn += steer * h * 2.4 * Math.max(-1, Math.min(1, truck.speed / 2));
    truck.x = Math.max(-11, Math.min(11, truck.x + Math.sin(truck.turn) * truck.speed * h));
    truck.z = Math.max(-9, Math.min(9, truck.z + Math.cos(truck.turn) * truck.speed * h));
    camps.forEach(function (c) {
      if (!c.fire && Math.hypot(c.x - truck.x, c.z - truck.z) < 1.3) c.fire = engine.fire(c.x, 0.15, c.z, 1);
    });
  }

  function throwCan() { // At the nearest burning campfire, or ahead of the truck if none are lit
    if (!engine) return;
    var lit = camps.filter(function (c) { return c.fire; }).sort(function (a, b) { return Math.hypot(a.x - truck.x, a.z - truck.z) - Math.hypot(b.x - truck.x, b.z - truck.z); })[0];
    if (lit) engine.burst(lit.x, 0.5, lit.z, 1.6);
    else engine.burst(truck.x + Math.sin(truck.turn) * 2.5, 0.5, truck.z + Math.cos(truck.turn) * 2.5, 1.2);
  }

  function build() {
    var THREE = engine.THREE, scene = engine.scene;
    function add(geometry, color, x, y, z, outlined, parent) {
      var m = engine.mesh(geometry, color, outlined);
      m.position.set(x, y, z);
      (parent || scene).add(m);
      return m;
    }
    var box = function (w, h, d) { return new THREE.BoxGeometry(w, h, d); };
    scene.background = new THREE.Color('#111B22');
    scene.add(new THREE.HemisphereLight('#8FA3AB', '#22333F', 0.9));
    var moon = new THREE.DirectionalLight('#8FA3AB', 0.7);
    moon.position.set(-6, 9, 4);
    scene.add(moon);
    // Smooth light on the ground: two tones on something this flat show as stripes
    scene.add(new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new THREE.MeshLambertNodeMaterial({ color: '#A9672F' })));
    // Mountains: flat layers with no outline, far ones paler
    [['#3C5361', -48, 13, 0], ['#22333F', -36, 8, 7]].forEach(function (layer) {
      for (var i = -3; i <= 3; i++) add(new THREE.ConeGeometry(14, layer[2] + (i * i * 7 % 4), 4), layer[0], i * 19 + layer[3], layer[2] / 2 - 1, layer[1], false);
    });
    // Pines and rocks round the edge
    [[-10, -7], [-7, -9], [3, -10], [9, -8], [-12, -1], [12, -2], [-11, 5], [11, 6], [8, -5]].forEach(function (p, i) {
      add(new THREE.CylinderGeometry(0.18, 0.22, 0.7, 6), '#22333F', p[0], 0.35, p[1]);
      add(new THREE.ConeGeometry(1.1, 2.6 + (i % 3) * 0.5, 7), '#3C5361', p[0], 2 + (i % 3) * 0.25, p[1]);
    });
    [[-7, 3], [2, 2], [7, -3], [-3, 7]].forEach(function (p, i) { add(new THREE.DodecahedronGeometry(0.35 + (i % 2) * 0.2), '#8FA3AB', p[0], 0.2, p[1]); });
    // Campfires: a ring of stones and two crossed logs
    camps.forEach(function (c) {
      for (var i = 0; i < 8; i++) add(new THREE.DodecahedronGeometry(0.15), '#8FA3AB', c.x + Math.cos(i * 0.785) * 0.65, 0.1, c.z + Math.sin(i * 0.785) * 0.65);
      [0.6, -0.9].forEach(function (a) { add(box(0.9, 0.16, 0.18), '#22333F', c.x, 0.12, c.z).rotation.y = a; });
    });
    // Rust, the short jeep, facing +z
    var jeep = new THREE.Group();
    scene.add(jeep);
    add(box(1.1, 0.45, 1.9), '#A9672F', 0, 0.62, 0, true, jeep);
    add(box(1.02, 0.5, 0.95), '#A9672F', 0, 1.1, -0.3, true, jeep);
    add(box(0.86, 0.3, 0.04), '#FBF6EA', 0, 1.14, 0.19, false, jeep);
    [-1, 1].forEach(function (side) {
      add(box(0.04, 0.3, 0.7), '#FBF6EA', side * 0.52, 1.14, -0.3, false, jeep);
      add(box(0.2, 0.14, 0.04), '#E0A23A', side * 0.33, 0.66, 0.97, false, jeep);
      [-0.65, 0.65].forEach(function (end) {
        add(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 12).rotateZ(Math.PI / 2), '#111B22', side * 0.66, 0.36, end, true, jeep);
      });
    });
    return jeep;
  }

  function reload(name, value) {
    var q = new URLSearchParams(location.search);
    if (value) q.set(name, value); else q.delete(name);
    location.search = q.toString();
  }

  function ready(e) {
    engine = e;
    var jeep = build(), THREE = e.THREE, camera = e.camera;
    var ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), held = false;
    function point(ev) {
      var r = canvas.getBoundingClientRect(), hit = new THREE.Vector3();
      ray.setFromCamera(new THREE.Vector2((ev.clientX - r.left) / r.width * 2 - 1, 1 - (ev.clientY - r.top) / r.height * 2), camera);
      if (ray.ray.intersectPlane(ground, hit)) goal = hit;
    }
    canvas.addEventListener('pointerdown', function (ev) { held = true; canvas.setPointerCapture(ev.pointerId); point(ev); });
    canvas.addEventListener('pointermove', function (ev) { if (held) point(ev); });
    ['pointerup', 'pointercancel'].forEach(function (n) { canvas.addEventListener(n, function () { held = false; goal = null; }); });

    tip.textContent = touch ? 'Hold the ground to drive. Drive into a campfire to light it.' : 'Drive with WASD or the arrows. Drive into a campfire to light it. Space throws a fuel can.';
    if (e.backend === 'webgpu') { // Ways to compare on one device
      swapFire.hidden = false;
      swapFire.textContent = e.fireKind === 'real' ? 'Try simple fire' : 'Try real fire';
      swapFire.onclick = function () { reload('fire', e.fireKind === 'real' ? 'simple' : ''); };
    }
    if (e.backend === 'webgpu' || query.get('gl')) {
      swapGl.hidden = false;
      swapGl.textContent = query.get('gl') ? 'Back to WebGPU' : 'Try WebGL 2';
      swapGl.onclick = function () { reload('gl', query.get('gl') ? '' : '2'); };
    }

    frame.draw = function (dt) {
      jeep.position.set(truck.x, Math.abs(truck.speed) > 0.5 ? Math.sin(truck.x * 7 + truck.z * 7) * 0.025 : 0, truck.z);
      jeep.rotation.y = truck.turn;
      // Stand farther back on an upright screen, so the whole clearing shows
      var back = Math.max(1, 1.25 / camera.aspect);
      camera.position.set(truck.x * 0.3, 9 * back, truck.z * 0.3 + 13 * back);
      camera.lookAt(truck.x * 0.3, 0.6, truck.z * 0.3 - 1);
      frames++; seen += dt;
      if (seen >= 0.5) {
        fps = Math.round(frames / seen); frames = 0; seen = 0;
        info.textContent = (e.backend === 'webgpu' ? 'WebGPU' : 'WebGL 2') + ', ' + (e.fireKind === 'real' ? 'real fire' : 'simple fire') + ', ' + fps + ' fps';
      }
    };
  }

  var frame = { draw: null };
  window.addEventListener('keydown', function (e) {
    if (HELD[e.code]) { keys[HELD[e.code]] = true; e.preventDefault(); }
    if (e.code === 'Space' && !e.repeat) { e.preventDefault(); throwCan(); }
  });
  window.addEventListener('keyup', function (e) { if (HELD[e.code]) keys[HELD[e.code]] = false; });
  window.addEventListener('blur', function () { keys = {}; goal = null; });
  can.addEventListener('mousedown', function (e) { e.preventDefault(); }); // Or Space would press it again
  can.addEventListener('pointerdown', throwCan);
  can.addEventListener('click', function (e) { if (e.detail === 0) throwCan(); });

  CONVOY_ENGINE.start(canvas, {
    webgl2: query.get('gl') === '2',
    simpleFire: query.get('fire') === 'simple',
    step: function (h) { if (engine) step(h); },
    frame: function (dt) { if (frame.draw) frame.draw(dt); }
  }).then(ready).catch(function (e) {
    info.textContent = 'This browser can’t show 3D here.';
    console.error(e);
  });

  window.ENGINE_TEST_GAME = {
    get backend() { return engine && engine.backend; },
    get fire() { return engine && engine.fireKind; },
    get lit() { return camps.filter(function (c) { return c.fire; }).length; },
    truck: truck, camps: camps
  };
})();
