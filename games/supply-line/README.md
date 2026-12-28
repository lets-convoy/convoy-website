# Supply Line

A road-building game. You open camps, draw roads on an isometric map and send trucks along them to build something big: a bridge, an observatory, a lighthouse. As the orders grow the trucks get in each other's way, and untangling them is the game.

There are three maps: Ochre Gorge, Frostpine Pass and Lantern Bay. Each opens one piece of land after another, with a project on it, and grows from a camp to a city (`RANKS` in `regions.js`). After 12 projects comes the map's grand project: a railway, a mountain resort or a harbor, in five stages. Finishing it is the win, and the map keeps growing for as long as you like after that. The first four pieces of land are drawn by hand. New land takes turns, in an order of its own on each map: a river to bridge or mountains to get through, each with something else on the far side, a town with three projects, a big job in four stages, and a plain one. Some bring goods the map hasn't had: glass, bricks, bread, engines and lamps.

Each piece of land is good for one thing and lacks others, so older land and long hauls stay in use. That is the point: when every piece had everything, players left their old buildings behind and never needed one-way roads.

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
- A one-way road uses both lanes in the same direction, and trucks go a third faster on it. An overpass carries one road over another with no waiting. A finished bridge always runs both ways, because it can be the only way across.
- Trucks go at half speed through mud, until its road has gravel. Each muddy piece of land brings four loads, and they can be picked up again.
- Once one bridge is finished, players can build their own over up to three tiles of water: draw a road across, or tap the water. Trucks bring the stone, planks and steel (`CROSSING_COST` in `sim.js`), and each costs more than the last. The site stands on the water, so it never blocks a road on the bank. These can be one-way.
- The score is how many people live on the map. Every load in a finished project or order brings some, and more for goods that take more work. It's counted from what is built, so it can't go down, which the score server needs. It can go in the high score tables at any pause. The busiest minute, the most loads delivered in 60 seconds, is a best of your own.
- There used to be a finish line and a time after the fourth project. It rewarded rushing, and players liked what came after it more.
- Finished projects stay useful (`PERKS` in `regions.js`): some speed up trucks, buildings or junctions on their land, and others take orders that earn more trucks.

## Adding to it

- A material: a line in `GOODS`, and an icon in `draw.js` under the same name.
- A building: a line in `BUILDINGS` saying what it makes, from what and how fast, and a drawing in `draw.js`.
- A map: an entry in `REGIONS` with its look, four pieces of land and their stages. A new look needs colors in `LOOKS` in `draw.js`, and a new project needs a drawing there.
- New land comes in an order of its own on each map (`ORDER` in `land.js`): a river to bridge, mountains to get a pass through, a town with three projects, a big job or a plain one. Each map also has projects no other map builds (`OWN`), with a statue of its own: a truck, a yeti or a boat. Every town has the hall, the greenhouse and the general store (`TOWN`). A river or a ridge lies one of four ways (`SHAPES`).
- A pass works like the first bridge: its project cuts a road through the ridge. Bridges of your own cross water only.
- Changing one of the first four pieces of land: put the new version under `anew`, so games that have it open keep what they had. `kept` and `old` in a saved game say how many pieces that is.
- Something for later land: a line in the tables at the top of `land.js`. Goods open up in the order they are listed, and projects take turns.

Each game has its own copy of its map (`sim.region`), because the map grows as it is played. Growing to the west or north gives every tile a new number, so don't keep tile numbers across a `tile` event. A second project on the same land is a tile of its own in `sim.region.tiles`, marked `part`, with a `spot` and no map.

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

With a mouse or a finger, press and drag. Two fingers move and zoom, and so does the joystick on the screen, which moves the map with any tool and never draws. Remove only takes roads: a building goes from its own box, because on a phone it was too easy to hit the one beside the road. Names and hints follow whatever was used last, with PlayStation and Nintendo names on those controllers. Unplugging a controller pauses the game.

## Playing together (being tried out)

`together.html` is a test page for up to three people, each on their own device. Nothing links to it, and it has no high scores. The page is this game with two more files, and without them the game is the same as ever.

| File | What it holds |
| --- | --- |
| `near.js` | The rules for neighbors: who makes what, depots, requests, the trading post and the railway |
| `team.js` | Everything online: both ways to play, the clock, pausing, saving, and people leaving and coming back. How it stays in step is explained at the top |

- **Neighbors:** a map each, with its own order of new land and its own projects, trading through depots at the border. Only Ochre Gorge can make steel and engines, only Frostpine Pass planks and bricks, and only Lantern Bay glass and bread. Asking for 20 of something brings people and a truck to both maps. Once everyone has finished a project, each builds a part of a railway.
  - The second goods come in from the fifth project, each to a new depot. From then on a stage takes one good from each neighbor, and the next stage takes their other ones.
  - It ends when every map that's played has built its grand project, the thirteenth. The list of people shows how far each one is.
  - Nobody waits for a neighbor. The trading post sends slowly, and faster to someone whose neighbor is away, two projects behind, can't make the good yet, or has left a depot nearly empty.
- **Shared map:** everyone builds on one map and shares its trucks. Undo takes back only what you did yourself.
- Anyone can pause, and it stops for everyone. This is what the owner wants here, unlike in other games.
- When someone leaves, everyone waits. In Neighbors the others can go on, and that person's trucks keep driving.
- The host's browser saves the game, and guests also keep a copy of a shared map. The game ends when the host leaves, and can be continued later.
- Change `VERSION` in `team.js` when the messages change.

## Tests

The first four need only Node. The rest play the real page and need Playwright.

| Command | What it does |
| --- | --- |
| `node tests/rules.js` | Checks single rules |
| `node tests/random.js` | Random networks: nothing locks up, no goods are lost or doubled, and a saved game carries on the same |
| `node tests/bots.js` | Plays a careless and a careful layout to the end and compares them |
| `node tests/auto.js` | A planner builds a whole map and keeps going onto new land, to show that it can all be finished |
| `node tests/play.js desktop` | Plays the first piece of land by hand through the page. Also `upright`, `sideways`, `small`, `short` and `wide`, and `careful` or `careless` after a folder for pictures |
| `node tests/grow.js desktop gorge 6` | Six pieces of land (or as many as you ask for) on the page, through the end screen, a pause and a reload. Also the other sizes, `tablet`, `frost` and `bay` |
| `node tests/pad.js desktop xbox` | Plays with a pretend controller and nothing else. Also the other sizes, `sony` and `nintendo` |
| `node tests/controls.js` | Keyboard, tools, undo, Escape, saving and starting over |
| `node tests/near.js` | Scripted neighbors, alone and up to three together, trade and build the railway |
| `node tests/online.js` | Three devices play both ways: pausing, lost messages, leaving and coming back. `ONLY=near` or `ONLY=team` for one of them. Also needs `npm install peer` |
| `node tests/speed.js desktop` | Time per frame with a busy network. Also `phone`. Run it alone |

Every sound is a CC0 recording from `../../assets/sounds.js` (sources in `../../assets/sounds-credits.md`) or made in code. Saved data uses keys that start with `supply-line-`.

## Where it stands

All three maps play from start to finish and go on growing, and the tests above pass in Chromium. How hard it is rests on scripted players. Next: try it on real phones, with real controllers, and in Safari and Firefox, listen to the sound, and let people play it. After that, see `plan.md`.
