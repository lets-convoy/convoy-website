# Trail Crew

An upgrade game for 1 to 4. Code is in [`games/trail-crew/`](../../games/trail-crew/). **It's two separate games:**

| | Quick (this folder) | Long haul (`long/`) |
| --- | --- | --- |
| Length | About 30 minutes, 59 blockages | About 4 hours, 259 blockages on four maps |
| Extra | | Working by hand, campsites opened by playing other games, New Game+ |

A change to one doesn't change the other.

## The idea

Old trails are blocked by fallen trees and boulders. Break them up, haul the wood and rock home, get it processed and sold, and spend the money on getting further.

**Being a convoy here** means a crew: shared money, camp and upgrades, and loads you can hand to each other.

## Inspiration

A trail crew clearing out old trails that have been closed for a long time: cutting and pulling logs and rocks out of the way until you can get through.

It's also a progression game, in the vein of Sweep the Moon or Scrap Scrap: you start with a very hard job and a lot in the way, get better by selling what you recover, and in the end automate what you once did by hand.

## How it should feel

A long, friendly day's work. Warm acoustic and campfire music. Something new should keep arriving, and nobody should ever be stuck: camp always gives some free gas, and wind drops things to sell within reach. In the long haul, a steady rhythm beats hammering the button.

## How it works

| File | What's in it |
| --- | --- |
| `map.js` | The trails, blockages and camp. The same every time |
| `sim.js` | The rules. Cargo, prices and upgrades are tables at the top. Alone and together run the same code |
| `draw.js`, `game.js` | Pictures, screens, controls, loop and online messages |
| `long/visit.js` | Runs another game in a frame for a campsite level |

- Money is in whole cents, and every piece moves one at a time between lists, so nothing is lost or doubled.
- The host's device holds the world and saves it. Each device drives its own truck.
- `state` is `menu`, `playing`, `paused` or `over`. Tests read `window.CREW_GAME`.
- Saved keys start with `trail-crew-`: `trail-crew-save` for quick, `trail-crew-save-2` for long.

## Change with care

- Old saves must still load. When something for sale is removed, give the money back (`REFUND` in `long/sim.js`).
- Run `tests/map.js` after changing a map, and `tests/pace.js` after changing prices or speeds.
- Campsites watch eight other games through their test objects and screens. [trail-crew-hooks.md](../trail-crew-hooks.md) explains it.
- Raise `version` in `game.js` when messages change, and every `?v=` in `index.html` with each release.

## More

[Quick README](../../games/trail-crew/README.md) and [long haul README](../../games/trail-crew/long/README.md).
