# Where the ground textures come from

All of these were made for Convoy in code, with Python. No photos, scans or downloaded art are used.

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
| `blend.png` | 40 m | Large and small soft patches, to vary the edge between two surfaces |
