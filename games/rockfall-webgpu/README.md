# Rockfall, WebGPU test

An experiment, not a game on the front page: Rockfall drawn with WebGPU, to see how it compares with WebGL on real devices. Open `games/rockfall-webgpu/` on the site.

- `index.html` is Rockfall with a box in the corner: switch between WebGPU, WebGL 2 and WebGL, pick how many little pieces fly off each vehicle, and watch the frame rate.
- `speed.html` gives each of the three more and more pieces in the air until each can't keep up with the screen (up to 2,600,000, or 1,600,000 for WebGL), and gives a table to copy. A screen caps the frame rate, so the number to compare is how many pieces each holds at full speed.

The rules, mountains, sounds and styles are read from `../rockfall/`. `game.js` and `draw.js` are copies with small changes. `gpu.js` is the renderer of `assets/3d/gl.js` rewritten for WebGPU (only the parts Rockfall uses). `pieces.js` is what gets thrown, and the WebGL way of moving it. `pieces2.js` is the WebGL 2 way: the same WebGL renderer, on a WebGL 2 context.

**The one real difference is the pieces.** WebGPU moves them on the graphics chip with a compute shader. WebGL 2 moves them on the chip too, by drawing them into a second buffer (transform feedback). WebGL moves them one by one in JavaScript and sends them over every frame.

No scores, counting or online play. It saves under `rockfallgpu-`, apart from the real game.
