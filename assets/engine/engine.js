// The shared 3D engine: a Three.js renderer that uses WebGPU where the browser has it and WebGL 2 where it doesn't,
// a fixed step loop, the flat poster look, and fire. Load vendor/three-fire.min.js and fire.js first.
'use strict';
window.CONVOY_ENGINE = (function () {
  var STEP = 1 / 60;
  var OUTLINE = '#FBF6EA';

  // Outlines are the object's back faces, pushed out. Corners need averaged normals, or the outline splits there.
  function smoothNormals(THREE, geometry) {
    if (geometry.attributes.smoothNormal) return;
    var p = geometry.attributes.position, n = geometry.attributes.normal, sums = {}, keys = [], out = new Float32Array(p.count * 3), i;
    for (i = 0; i < p.count; i++) {
      var k = p.getX(i).toFixed(4) + ',' + p.getY(i).toFixed(4) + ',' + p.getZ(i).toFixed(4), v = new THREE.Vector3().fromBufferAttribute(n, i);
      keys.push(k);
      if (!sums[k]) sums[k] = [v];
      else if (!sums[k].some(function (o) { return o.dot(v) > 0.999; })) sums[k].push(v); // Each face counts once
    }
    for (i = 0; i < p.count; i++) {
      var sum = sums[keys[i]].reduce(function (a, b) { return a.add(b); }, new THREE.Vector3()).normalize();
      out.set([sum.x, sum.y, sum.z], i * 3);
    }
    geometry.setAttribute('smoothNormal', new THREE.BufferAttribute(out, 3));
  }

  // options: fov, webgl2 (true to use the fallback even where WebGPU works), simpleFire (true for the stand-in fire),
  // step(h) for the rules, in fixed steps, and frame(dt) for anything drawn.
  function start(canvas, options) {
    var T = window.CONVOY_THREE, THREE = T.THREE, TSL = T.TSL;
    var small = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
    var renderer = new THREE.WebGPURenderer({ canvas: canvas, antialias: true, forceWebGL: !!options.webgl2 });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2));
    renderer.toneMapping = THREE.NeutralToneMapping; // Keeps the palette close, and stops flames washing out to white

    var scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(options.fov || 45, 1, 0.1, 300);
    var paints = {}, outline = null, loop = 0, last = 0, behind = 0;

    function paint(color) { // Flat color with two tones of light, as on a poster
      if (paints[color]) return paints[color];
      var tones = new THREE.DataTexture(new Uint8Array([150, 255]), 2, 1, THREE.RedFormat);
      tones.needsUpdate = true;
      return (paints[color] = new THREE.MeshToonNodeMaterial({ color: color, gradientMap: tones }));
    }
    function outlineMaterial() {
      if (outline) return outline;
      outline = new THREE.MeshBasicNodeMaterial({ color: OUTLINE, side: THREE.BackSide });
      // Wider the farther away, so it looks the same width. Objects must not be scaled.
      var far = TSL.distance(TSL.cameraPosition, TSL.modelWorldMatrix.mul(TSL.vec4(0, 0, 0, 1)).xyz);
      outline.positionNode = TSL.positionLocal.add(TSL.attribute('smoothNormal', 'vec3').mul(far.mul(0.0022)));
      return outline;
    }
    function mesh(geometry, color, outlined) {
      var m = new THREE.Mesh(geometry, paint(color));
      if (outlined !== false) {
        smoothNormals(THREE, geometry);
        m.add(new THREE.Mesh(geometry, outlineMaterial()));
      }
      return m;
    }

    function resize() {
      var w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }

    return renderer.init().then(function () {
      var backend = renderer.backend.isWebGPUBackend ? 'webgpu' : 'webgl2';
      // Real fire adds and removes lights as it goes, which this lets it do without rebuilding every material.
      if (backend === 'webgpu') renderer.lighting = new T.ClusteredLighting();
      return window.CONVOY_FIRE.create({ THREE: THREE, renderer: renderer, scene: scene, camera: camera, small: small, real: backend === 'webgpu' && !options.simpleFire }).then(function (fires) {
        window.addEventListener('resize', resize);
        resize();

        function tick(now) {
          loop = requestAnimationFrame(tick);
          var dt = Math.min(0.1, last ? (now - last) / 1000 : STEP);
          last = now;
          for (behind += dt; behind >= STEP; behind -= STEP) if (options.step) options.step(STEP);
          if (options.frame) options.frame(dt);
          fires.update(dt);
          renderer.render(scene, camera);
        }
        // A hidden page stops, and doesn't try to catch up after.
        document.addEventListener('visibilitychange', function () {
          cancelAnimationFrame(loop);
          last = 0; behind = 0;
          if (!document.hidden) loop = requestAnimationFrame(tick);
        });
        loop = requestAnimationFrame(tick);

        return {
          THREE: THREE, TSL: TSL, renderer: renderer, scene: scene, camera: camera, small: small,
          backend: backend,
          get fireKind() { return fires.kind; },
          paint: paint, mesh: mesh,
          fire: fires.fire, // fire(x, y, z, size) -> { remove() }
          burst: fires.burst // burst(x, y, z, size)
        };
      });
    });
  }

  return { start: start, STEP: STEP };
})();
