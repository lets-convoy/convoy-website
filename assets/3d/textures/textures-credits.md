# Where the textures come from

All of these were made for Convoy in code, with Python. No photos, scans or downloaded art are used.

Each surface has two seamless 512 x 512 grayscale pictures. The plain one is light and dark detail: divide it by 128 and multiply the landscape's own color by it, so the color stays the same on average. The `-height` one shows what stands up (white) and what lies low (black).

| Files | One tile covers | How it was made |
| --- | --- | --- |
| `strata.png`, `strata-height.png` | 8 m wide, 8 m tall | Twelve uneven beds that swell and pinch, some standing out as ledges, with a few upright cracks |
| `cracked.png`, `cracked-height.png` | 4 m | Large cell-shaped plates, tilted a little, with finer cracks inside most of them |
| `water.png`, `water-height.png` | 6 m | A loose net of pale lines over soft patches, with small foam patches. It has no main direction, so it can slide any way |
