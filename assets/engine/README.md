# The 3D engine

For new 3D games. It's [Three.js](https://threejs.org) underneath, so it draws with WebGPU where the browser has it and WebGL 2 where it doesn't, plus what our games share: a fixed step loop, the flat poster look with pale outlines, and fire. `games/engine-test/` is a small scene that uses all of it.

No Way Back and Rockfall don't use it. They have their own renderers.

## Using it

Load, in this order, `vendor/three-fire.min.js`, `fire.js` and `engine.js`. There are no modules, so games still open straight from a folder.

```js
CONVOY_ENGINE.start(canvas, {
  step: function (h) {},  // the rules, in fixed steps of 1/60 s
  frame: function (dt) {} // anything drawn, once a frame
}).then(function (e) { /* build the scene */ });
```

| On `e` | What it is |
| --- | --- |
| `THREE`, `TSL`, `renderer`, `scene`, `camera` | Three.js itself, for anything the engine doesn't do |
| `backend` | `'webgpu'` or `'webgl2'` |
| `paint(color)` | A flat two-tone material. On large flat ground it shows stripes, so use a smooth one there |
| `mesh(geometry, color, outlined)` | A mesh with the pale outline, unless `outlined` is false. Don't scale it |
| `fire(x, y, z, size)` | Starts a fire and returns `{ remove() }`, or `null` when eight are burning |
| `burst(x, y, z, size)` | An explosion |
| `fireKind` | `'real'` or `'simple'` |

`webgl2: true` and `simpleFire: true` force the fallbacks, to see what other devices get.

## Fire

The real one is [Fire Pro](https://github.com/dgreenheck/threejs-fire-pro), a simulation of flame and smoke. **It only runs on WebGPU, and needs a graphics chip that can do 16-bit math (`shader-f16`).** Everywhere else `fire.js` draws flat flames in our colors. So **never let a game depend on how the fire looks or spreads**: players see different things. Rules about fire belong in the game's own `sim.js`.

## Rules for games still apply

This only draws. Keep the rules in `sim.js`, with no Three.js in it, so scripts can play the game and it plays the same everywhere.

## Updating Three.js

`sh build/build.sh` rebuilds `vendor/three-fire.min.js` (about 380 KB compressed) from the versions at its top. Three.js is held at the version Fire Pro asks for. Both are MIT licensed: see `vendor/LICENSES.txt`.

## Not there yet

Model loading, physics, sound, controls and menus. Add them when a game needs them.
