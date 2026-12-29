# Supply Line

A road-building factory game. Code is in [`games/supply-line/`](../../games/supply-line/).

## The idea

The trucks are the conveyor belts. You open camps, draw roads and send trucks along them to build a bridge, an observatory, a lighthouse. As orders grow the trucks get in each other's way, and untangling them is the game.

**Being a convoy here** means hundreds of trucks sharing narrow roads.

## Inspiration

It's in the spirit of factory games such as Factorio and Satisfactory.

## How it should feel

Tending a machine that grows into a bustling city. Cheerful lofi. No enemies and no finish line to rush for. [`plan.md`](../../games/supply-line/plan.md) has the whole idea and the rules to keep, the main one being that **a jam must look like the layout's fault, never the game's.**

## How a game goes

Three maps (Ochre Gorge, Frostpine Pass, Lantern Bay). Each opens a piece of land at a time, with a project on it. After 12 comes a grand project, which is the win, and the map keeps growing. The score is the population.

## How it works

| File | What's in it |
| --- | --- |
| `regions.js` | Goods, buildings and the three maps, as data |
| `land.js` | New land after the fourth piece, made from the game's seed |
| `sim.js` | The rules: traffic, buildings, saving. Steps of 1/30 s |
| `draw.js`, `game.js` | The isometric map, input, screens and lessons |
| `near.js`, `team.js` | Playing together, only on `together.html`, a test page nothing links to |

- A road tile is four quarters and a quarter holds one truck. Trucks claim ahead, and cross a junction only if they can get out. Rings of waiting trucks are found and squeezed through.
- `window.SUPPLY_GAME` is for tests and Trail Crew. Saved keys start with `supply-line-`.

## Change with care

- **Nothing may lock up for good.** Run `tests/random.js` after touching traffic.
- Saved games must keep their maps. Put a changed version of one of the first four pieces of land under `anew`. Keep the loading of old saves in `sim.js`.
- The score must never go down, or the score server stops believing it.
- Each game has its own copy of its map, and growing it renumbers the tiles.
- Each piece of land lacks things on purpose, so older land stays useful.

## Checks

`rules.js`, `random.js`, `bots.js` and `auto.js` in `tests/` need only Node. [The README](../../games/supply-line/README.md#tests) lists the page tests, and explains traffic and adding maps.
