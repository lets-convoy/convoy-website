# Levels

Levels run in the order `index.html` loads these files, top to bottom. To add one, push another entry in any file. To add a file, load it in `index.html` before `game.js`.

| Setting | What it does |
| --- | --- |
| `name`, `place`, `tip` | Text on the level card. `touch` replaces `tip` on phones |
| `theme` | A look from `themes.js`. Any theme value can be overridden here |
| `trail` | `true` for a real trail, which earns a trail badge |
| `kinds` | What blocks single lanes: `rock`, `log`, `weed`, `cone` (jumpable), `tree`, `cactus`, `boulder` (steer or boost), `car`, `oncoming` (steer) |
| `max` | Most lanes blocked in one row. One lane is always left clear |
| `wides`, `wide` | Chance of a full-width row, and which: `gap`, `water`, `ledge` (jump), `ford` (slows you) |
| `herds`, `animal` | Chance of a herd to honk at: `elk`, `sheep` or `cow` |
| `mud`, `ramps` | Chance per row of a mud patch or a ramp |
| `lanes`, `cliff` | 3 or 4 lanes, and whether the near side is a drop |
| `grip` | How fast steering bites. 12 is normal, 2.6 is ice |
| `surface` | What the tires sound like: `road`, `dirt` (normal), `rock`, `sand` or `snow` |
| `landmark` | `arch`, `spires`, `dome`, `falls`, `mine`, `cabin`, `lake`, `windmill` or `bridge` |
