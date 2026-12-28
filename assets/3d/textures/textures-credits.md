# Where the textures come from

All of these were made for Convoy in code, with Python. No photos, scans or downloaded art are used.

The pictures below are packed into two files, so a page fetches only those: `ground.webp` has the ground, and `trucks.webp` has the truck finishes. The renderer works out which way the bumps face from the heights.

Each surface has two seamless 512 x 512 grayscale pictures. The plain one is light and dark detail: divide it by 128 and multiply the landscape's own color by it, so the color stays the same on average. The `-height` one shows what stands up (white) and what lies low (black), for mixing surfaces where they meet.

| Files | One tile covers | How it was made |
| --- | --- | --- |
| `dirt.png`, `dirt-height.png` | 4 m | Soft bands of noise, brushed scuffs and scattered chipped stones |
| `gravel.png`, `gravel-height.png` | 4 m | Three sizes of cell-shaped stones, laid over each other |
| `rock.png`, `rock-height.png` | 6 m | Large tilted faces broken into smaller ones, with cracks that fade in and out |
| `grass.png`, `grass-height.png` | 4 m | Thousands of painted blades, stacked from low to high |
| `snow.png`, `snow-height.png` | 8 m | Stretched noise cut into soft, wind-packed shelves |
| `sand.png`, `sand-height.png` | 8 m | Ripples that split and join, over gentle drifts |
| `mud.png`, `mud-height.png` | 4 m | Bent noise for clods and smears, with flat wet hollows |
| `strata.png`, `strata-height.png` | 8 m wide, 8 m tall | Twelve uneven beds that swell and pinch, some standing out as ledges, with a few upright cracks |
| `cracked.png`, `cracked-height.png` | 4 m | Large cell-shaped plates, tilted a little, with finer cracks inside most of them |
| `water.png`, `water-height.png` | 6 m | A loose net of pale lines over soft patches, with small foam patches. It has no main direction, so it can slide any way |
| `ice.png`, `ice-height.png` | 6 m | Large, smooth plates barely a shade apart, with a few long pale cracks that fade in and out |
| `cinder.png`, `cinder-height.png` | 4 m | Angular clinker in three sizes, the big pieces pitted and lying on top of the small |
| `planks.png`, `planks-height.png` | 2 m | Eight boards running up the picture, each with its own grain, one joint and its nails |
| `blend.png` | 40 m | Large and small soft patches, to vary the edge between two surfaces |

## Truck finishes

Made the same way, at 256 x 256. One tile covers 1 m.

| Files | How it was made |
| --- | --- |
| `truck-brushed.png`, `truck-brushed-height.png` | Noise stretched into long streaks |
| `truck-flake.png`, `truck-flake-height.png` | Small cells, each with its own brightness and tilt |
| `truck-mud.png`, `truck-mud-height.png` | Splats with droplets around them. Where there is no mud, the height is 0 and the detail is 128, so clean paint keeps its color |
