// Fire, two ways. On WebGPU it's Fire Pro, a real simulation of flame and smoke. It can't run on WebGL 2, so there the
// stand-in draws flat flames in the site's colors. Games ask for a fire or a burst and needn't know which they got.
'use strict';
window.CONVOY_FIRE = (function () {
  var FIRES = 8; // The most burning at once

  function real(o) {
    var sim = new window.CONVOY_THREE.FireSimulation({
      voxelSize: o.small ? 0.08 : 0.05,
      grid: { maxVoxels: o.small ? 1000000 : 3000000 },
      flame: { lifespan: 0.9, smokeRate: 0.5 },
      lighting: { intensity: 1.6 },
      rendering: { raySteps: o.small ? 64 : 128, halfResolution: true }
    });
    o.scene.add(sim);
    return sim.initialize(o.renderer).then(function () {
      var burning = 0, blast = sim.addExplosion({ radius: 0.5 });
      return {
        kind: 'real',
        fire: function (x, y, z, size) {
          if (burning >= FIRES) return null;
          burning++;
          var e = sim.addFire({ shape: { type: 'sphere', radius: 0.3 * (size || 1) } });
          e.object.position.set(x, y, z);
          var gone = false;
          return { remove: function () { if (!gone) { gone = true; burning--; e.remove(); } } };
        },
        burst: function (x, y, z, size) {
          blast.configure({ radius: 0.5 * (size || 1) }).trigger({ worldPosition: [x, y, z] });
        },
        update: function (dt) { sim.update(dt); }
      };
    }).catch(function (e) {
      o.scene.remove(sim);
      throw e;
    });
  }

  function simple(o) {
    var THREE = o.THREE, COUNT = 600, LIGHTS = 4;
    // One tongue of flame, drawn three times over: rust outside, ochre, then a pale heart.
    var shape = new THREE.Shape();
    shape.moveTo(0, -0.5);
    shape.bezierCurveTo(0.55, -0.45, 0.45, 0.1, 0, 0.8);
    shape.bezierCurveTo(-0.45, 0.1, -0.55, -0.45, 0, -0.5);
    var geometry = new THREE.ShapeGeometry(shape, 8);
    var layers = [['#A9672F', 1], ['#E0A23A', 0.66], ['#FBF6EA', 0.3]].map(function (l, i) {
      var m = new THREE.InstancedMesh(geometry, new THREE.MeshBasicNodeMaterial({ color: l[0], depthWrite: false, toneMapped: false }), COUNT);
      m.count = 0; m.renderOrder = 10 + i; m.frustumCulled = false;
      o.scene.add(m);
      return { mesh: m, scale: l[1] };
    });
    var bits = [], fires = [], lights = [], dummy = new THREE.Object3D(), time = 0;
    // The lights are all there from the start: adding one later would rebuild every material.
    for (var i = 0; i < LIGHTS; i++) { lights.push(new THREE.PointLight('#E0A23A', 0, 14, 2)); o.scene.add(lights[i]); }

    function bit(x, y, z, size, vx, vy, vz, life) {
      if (bits.length < COUNT) bits.push({ x: x, y: y, z: z, vx: vx, vy: vy, vz: vz, size: size, life: life, age: 0, sway: Math.random() * 6.3 });
    }
    function around(r) { return (Math.random() - 0.5) * 2 * r; } // Chance is fine here: it's only looks

    return Promise.resolve({
      kind: 'simple',
      fire: function (x, y, z, size) {
        if (fires.length >= FIRES) return null;
        var f = { x: x, y: y, z: z, size: size || 1, owed: 0, flash: 0 };
        fires.push(f);
        return { remove: function () { var i = fires.indexOf(f); if (i >= 0) fires.splice(i, 1); } };
      },
      burst: function (x, y, z, size) {
        size = size || 1;
        for (var i = 0; i < 90; i++) {
          var a = Math.random() * 6.3, out = Math.random() * 3 * size;
          bit(x, y, z, (0.3 + Math.random() * 0.5) * size, Math.cos(a) * out, (0.5 + Math.random() * 4) * size, Math.sin(a) * out, 0.4 + Math.random() * 0.6);
        }
      },
      update: function (dt) {
        time += dt;
        fires.forEach(function (f) {
          for (f.owed += dt * 34; f.owed >= 1; f.owed--) {
            var s = f.size;
            bit(f.x + around(0.24 * s), f.y + 0.15 * s, f.z + around(0.24 * s), (0.25 + Math.random() * 0.3) * s, 0, (0.7 + Math.random() * 0.9) * s, 0, 0.45 + Math.random() * 0.45);
          }
        });
        var n = 0;
        for (var i = bits.length - 1; i >= 0; i--) {
          var b = bits[i];
          if ((b.age += dt) >= b.life) { bits[i] = bits[bits.length - 1]; bits.pop(); continue; }
          b.vx *= 1 - 2 * dt; b.vz *= 1 - 2 * dt;
          b.x += b.vx * dt + Math.sin(time * 7 + b.sway) * 0.25 * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        }
        layers.forEach(function (l, layer) {
          for (n = 0; n < bits.length; n++) {
            var b = bits[n], left = 1 - b.age / b.life, s = b.size * l.scale * Math.min(1, left * 1.6);
            dummy.position.set(b.x, b.y - b.size * (1 - l.scale) * 0.3, b.z);
            dummy.quaternion.copy(o.camera.quaternion);
            dummy.scale.set(s, s * 1.25, s);
            dummy.updateMatrix();
            l.mesh.setMatrixAt(n, dummy.matrix);
          }
          l.mesh.count = bits.length;
          l.mesh.instanceMatrix.needsUpdate = true;
        });
        lights.forEach(function (light, i) {
          var f = fires[i];
          light.intensity = f ? (9 + Math.sin(time * 13 + i) + Math.sin(time * 29 + i * 2)) * f.size : 0;
          if (f) light.position.set(f.x, f.y + 0.7 * f.size, f.z);
        });
      }
    });
  }

  return {
    // Real fire where it can run, and the stand-in if it can't or it fails to start.
    create: function (o) {
      if (!o.real) return simple(o);
      return real(o).catch(function (e) {
        console.warn('Fire Pro could not start, so using the simple fire:', e);
        return simple(o);
      });
    }
  };
})();
