# Where the textures come from

All of these were made for Convoy in code, with Python. No photos, scans or downloaded art are used.

`trucks.webp` holds the truck finishes, so a page fetches one file. The ground has no pictures: it's flat color, drawn by `gl.js`. The renderer works out which way the bumps face from the heights.

## Truck finishes

Made the same way, at 256 x 256. One tile covers 1 m.

| Files | How it was made |
| --- | --- |
| `truck-brushed.png`, `truck-brushed-height.png` | Noise stretched into long streaks |
| `truck-flake.png`, `truck-flake-height.png` | Small cells, each with its own brightness and tilt |
| `truck-mud.png`, `truck-mud-height.png` | Splats with droplets around them. Where there is no mud, the height is 0 and the detail is 128, so clean paint keeps its color |
