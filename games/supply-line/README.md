# Supply Line

A road-building game. You open camps, draw roads on an isometric map and send trucks along them to build something big: a bridge, an observatory, a lighthouse. As the orders grow the trucks get in each other's way, and untangling them is the game.

There are three maps: Ochre Gorge, Frostpine Pass and Lantern Bay. Each opens four pieces of land, one project at a time. Finishing the fourth gives you a time and flags to share. After that the map keeps growing for as long as you like, and every new piece brings a project and more forests, rock and ore, or goods the map hasn't had: glass, bricks, bread, engines and lamps.

Plain HTML, CSS and JavaScript with no build step: open `index.html` in a browser. It loads the font, logo and recordings from `../../assets/`.

- `regions.js`: goods, buildings and the three maps, all as data
- `land.js`: makes the land after the fourth piece, from the map's seed, with a way to everything on it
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
- A map: an entry in `REGIONS` with its look, four pieces of land and their stages. A new look needs colors in `LOOKS` in `draw.js`, and a new project needs a drawing there.
- Something for later land: a line in the tables at the top of `land.js`. Goods open up in the order they are listed, and projects take turns.

Each game has its own copy of its map (`sim.region`), because the map grows as it is played. Growing to the west or north gives every tile a new number, so don't keep tile numbers across a `tile` event.

## Controls

| | Keyboard | Controller (Xbox names) |
| --- | --- | --- |
| Move | WASD or arrows | Left stick, or the arrows for one tile at a time |
| Use the tool | Space to start and end a road | A, or hold it to draw |
| Look at something | Enter | Y |
| Cancel or close | Escape | B |
| Change tool | 1 to 5 | LB and RB |
| Undo | Z | X |
| Trucks | + and - | Stick to pick a button in the box, A to press |
| Speed | F | View |
| Move the map, zoom | Right-drag, scroll | Right stick, LT and RT |
| Pause | P or Escape | Menu |

With a mouse or a finger, press and drag. On a touch screen, the stick on the left moves the map, so there's no need to change tools, and a road can go on growing under one finger while the other thumb moves the map. Two fingers also move and zoom. Names and hints follow whatever was used last, with PlayStation and Nintendo names on those controllers. Unplugging a controller pauses the game.

## Tests

The first four need only Node. The rest play the real page and need Playwright.

| Command | What it does |
| --- | --- |
| `node tests/rules.js` | Checks single rules |
| `node tests/random.js` | Random networks: nothing locks up, no goods are lost or doubled, and a saved game carries on the same |
| `node tests/bots.js` | Plays a careless and a careful layout to the end and compares them |
| `node tests/auto.js` | A planner builds a whole map and keeps going onto new land, to show that it can all be finished |
| `node tests/play.js desktop` | Plays the first piece of land by hand through the page. Also `upright`, `sideways`, `small`, `short` and `wide`, and `careful` or `careless` after a folder for pictures |
| `node tests/grow.js desktop gorge 6` | Six pieces of land on the page, through the end screen, a pause and a reload. Also the other sizes, `tablet`, `frost` and `bay` |
| `node tests/pad.js desktop xbox` | Plays with a pretend controller and nothing else. Also the other sizes, `sony` and `nintendo` |
| `node tests/stick.js` | The on-screen stick, on phones and tablets both ways: alone, while drawing, and through a pause. Takes a folder for pictures |
| `node tests/controls.js` | Keyboard, tools, undo, Escape, saving and starting over |
| `node tests/speed.js desktop` | Time per frame with a busy network. Also `phone`. Run it alone |

Every sound is a CC0 recording from `../../assets/sounds.js` (sources in `../../assets/sounds-credits.md`) or made in code. Saved data uses keys that start with `supply-line-`.

## Where it stands

All three maps play from start to finish and go on growing, and the tests above pass in Chromium. How hard it is rests on scripted players. Next: try it on real phones, with real controllers, and in Safari and Firefox, listen to the sound, and let people play it. After that, see `plan.md`.
