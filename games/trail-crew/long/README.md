# Trail Crew

The long version of [Trail Crew](../README.md), at `games/trail-crew/long/`. It borrows the icon and PeerJS from `../assets/`.

An upgrade game, about four hours long. Fallen trees and boulders block four old trail networks. Break them up by hand, haul the wood and rock back to camp, split, crush and sell it, and spend the money on tools, machines and helpers that take over the work. Clear all 259 blockages to finish. For 1 to 4 people, alone or online. Plain HTML, CSS and JavaScript with no build step: open `index.html`. It loads the font, logo and recordings from `../../assets/`.

- `map.js`: the four maps: trails, blockages, landings and picture spots. The same every time. `CREW_MAP` is whichever is being played
- `sim.js`: the rules, with no drawing in them. Cargo, prices and upgrades are the tables at the top
- `draw.js`: all the pictures
- `game.js`: screens, controls, the frame loop and what online messages mean
- `net.js`: connects devices, adapted from `../mind-the-gap/net.js`
- `sound.js`, `share.js`: adapted from `../hold-the-pass/`
- `assets/`: the icon, and PeerJS 1.5.5 (MIT license alongside)

## How it works

| Thing | Rule |
| --- | --- |
| Working by hand | One button does whatever is here: chop, load, unload, split, crush or sell. Swings that land on the beat (`BEAT`) are worth 2.5 times as much, and more for each in a row, so a steady rhythm beats hammering |
| Automation | Each hand job has an upgrade that does it for you. Pressing still speeds it up |
| Maps | Clearing one opens the next. Money, upgrades and helpers move along, and opened maps can be gone back to |
| Gas | Driving uses it. The red mark on the gauge is what it takes to get home. Camp fills the first part of the tank for free, and the rest costs money |
| Out of gas | A tow home. Half the load stays on the trail, to be fetched later |
| Camp | Logs are split into firewood and rock is crushed into gravel, then campers buy both. Working a machine or the stand by hand speeds it up |
| Pictures | Eight spots, two on each map, each with money and a lasting perk |
| Landings | Clearings where a load can be left for a helper, a friend or later |
| Helpers | Up to forty. They fetch whatever is loose, and once trained they break things up too, but always leave the last piece, so only a player opens a trail. Spare ones speed up the camp |
| Wind | Drops a few branches and stones on open trails, always some within reach of the free gas, so nobody runs out of things to sell |

## Controllers

The left stick or arrow pad drives, the four round buttons press what's offered, View opens the map and Menu pauses. On a panel the stick moves between buttons, A presses and B goes back. The names on screen follow the controller (Xbox, PlayStation or Nintendo), and go away when a key, mouse or finger is used. Typing a friend's code still needs a keyboard, or their link.

## Playing together

One device hosts, and up to three others join with a link (`#join-CODE`) or the code, at any time. The money, camp, upgrades and trails are shared. The world belongs to the host, is saved only on the host's device, and stops when they leave. If a guest leaves, their load stays: in the yard if they were at camp, or on the trail where they stopped.

Each device drives its own truck, so nobody's controls lag, and the host turns down impossible moves. Everything else happens only on the host, one piece at a time, which is what keeps cargo and money from being lost or doubled. Raise `VERSION` in `net.js` whenever the messages change, and every `?v=` number in `index.html` with each release.

Every sound is a CC0 recording from `../../assets/sounds.js` (sources in `../../assets/sounds-credits.md`) or made in code. Saved data uses keys that start with `trail-crew-`.

## Checks

- `node tests/map.js [picture.svg]`: trails keep apart, and no blockage can be driven around. Run it after changing the map.
- `node tests/pace.js [careful|unhurried|mashing|careless|no-helpers|two-together|three-together|never]`: plays whole games without a screen, and says how long everything takes. Two together took 31 minutes in the first version, and real players about half an hour.
- `node tests/rules.js [rounds]`: random play with up to four trucks, hand-overs, drop-outs, false messages, saving and loading.
- `node tests/play.js <desktop|upright|sideways|pad|sizes|speed> [folder]`: plays the real page (needs Playwright), and saves pictures if given a folder.
- `node tests/online.js [folder]`: three browsers and a local PeerJS server (needs `npm install peer`). `PUBLIC=1` uses the public service.
