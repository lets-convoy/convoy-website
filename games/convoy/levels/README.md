# Levels

Levels run in the order `index.html` loads these files, top to bottom. To add one, push another entry in any file. To add a file, load it in `index.html` before `game.js`.

| Setting | What it does |
| --- | --- |
| `name`, `place`, `tip` | Text on the level card. `touch` replaces `tip` on phones, and `pad` replaces it with a controller |
| `theme` | A look from `themes.js`. Any theme value can be overridden here |
| `trail` | `true` for a real trail, which earns a trail badge |
| `kinds` | What blocks single lanes: `rock`, `log`, `weed`, `cone` (jumpable), `tree`, `cactus`, `boulder` (steer or boost), `car` (steer or honk), `oncoming` (steer) |
| `max` | Most lanes blocked in one row. One lane is always left clear |
| `wides`, `wide` | Chance of a full-width row, and which: `gap`, `water`, `ledge` (jump), `ford` (slows you), `deep` (steer to the shallow lane between the stakes) |
| `herds`, `animal` | Chance of a herd to honk at: `elk`, `sheep` or `cow` |
| `gardens`, `rows` | Chance of a rock garden: 2 to `rows` (normally 3) linked rows of boulders with one winding way through |
| `slides`, `slideRocks` | Chance of a rockslide, which lands in your lane about a second after it starts. `slideRocks: 2` drops a pair on 4 lanes |
| `climbs` | Chance of a steep climb. Rocks roll down it, and only boost gets you up quickly |
| `dropoffs` | Chance that the cliff side falls away for 1 to 2 seconds, taking 1 lane, or 2 from level 5 (always 1 with `view`). Driving over it loses the lead truck. Needs `cliff` |
| `view` | How far ahead you can see, in seconds of driving. Dust, snow or darkness hides the rest. A wide screen already ends at about 1.1 on late levels, so 0.9 is hard |
| `tail` | `true` if moving things (tumbleweeds, traffic, herds, rolling and falling rocks) can also hit the trucks behind you |
| `mud`, `ramps` | Chance per row of a mud patch or a ramp |
| `lanes`, `cliff` | 3 or 4 lanes, and whether the near side is a drop |
| `grip` | How fast steering bites. 12 is normal, 2.6 is ice |
| `surface` | What the tires sound like: `road`, `dirt` (normal), `rock`, `sand` or `snow` |
| `landmark` | `arch`, `spires`, `dome`, `falls`, `mine`, `cabin`, `lake`, `windmill` or `bridge` |

Everything in `wide`, plus a herd, garden, slide, climb and drop-off if the level has them, turns up at least once per level. The chances add more. They never come twice running.

Rows also get closer together from level 8 to 40, and speed rises with the level number, so moving a level changes how hard it is.

| Introduced at | What |
| --- | --- |
| 4, Ophir Pass | Drop-offs |
| 7, Holy Cross | Deep crossings |
| 10, Hell’s Revenge | Climbs |
| 13, Elephant Hill | Rock gardens |
| 16, Rocky Gap | Rockslides |
| 17, Night Run | Short view |
| 18, Rattlesnake Alley | Trucks behind you can be hit |
| 24 onwards | Combinations |
