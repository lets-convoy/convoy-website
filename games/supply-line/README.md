# Supply Line

A road-building game. You open camps, draw roads on an isometric map and send trucks along them to build a bridge. As the orders grow the trucks get in each other's way, and untangling them is the game.

Plain HTML, CSS and JavaScript with no build step: open `index.html` in a browser. It loads the font, logo and recordings from `../../assets/`.

- `regions.js`: goods, buildings and regions, all as data
- `sim.js`: the rules, with no drawing in them
- `draw.js`: the backdrop, the map, the buildings and the trucks
- `game.js`: input, screens, lessons and the frame loop
- `share.js`, `sound.js`: adapted from the main game
- `plan.md`: the whole idea, what is built and what comes next

## How traffic works

- Trucks keep right. Each road tile holds two in each direction, one behind the other.
- A truck enters a junction only when it can also get out the other side. Trucks whose paths don't cross go together, and the one that has waited longest goes first.
- Each road into a building serves one truck at a time. Trucks with nothing to do park off the road.
- Trucks pick the quickest way, counting the queues they have met.
- If trucks end up in a ring, each waiting for the next, the game finds the ring and they squeeze past slowly. That costs time, but it can't lock up for good.
- A one-way road uses both lanes in the same direction. An overpass carries one road over another with no waiting.

## Adding to it

- A material: a line in `GOODS`, and an icon in `draw.js` under the same name.
- A building: a line in `BUILDINGS` saying what it makes, from what and how fast, and a drawing in `draw.js`.
- A region: an entry in `REGIONS` with a map and stages. The game plays only the first one so far, so a second also needs a way to choose it, and a new big project needs a drawing.

## Tests

The first three need only Node. The rest play the real page and need Playwright.

| Command | What it does |
| --- | --- |
| `node tests/rules.js` | Checks single rules |
| `node tests/random.js` | Random networks: nothing locks up, no goods are lost or doubled, and a saved game carries on the same |
| `node tests/bots.js` | Plays a careless and a careful layout to the end and compares them |
| `node tests/play.js desktop` | Plays the whole region through the page. Also `upright`, `sideways`, `small`, `short` and `wide`, and `careful` or `careless` after a folder for pictures |
| `node tests/controls.js` | Keyboard, tools, undo, Escape, saving and starting over |
| `node tests/speed.js desktop` | Time per frame with a busy network. Also `phone` |

Every sound is a CC0 recording from `../../assets/sounds.js` (sources in `../../assets/sounds-credits.md`) or made in code. Saved data uses keys that start with `supply-line-`.

## Where it stands

The first region plays from start to finish and saves, and the tests above pass in Chromium. Next: try it on real phones and in Safari and Firefox, listen to the sound, and let people play it to see whether the traffic is fun. After that, see `plan.md`.
