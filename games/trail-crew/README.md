# Trail Crew

An upgrade game. Fallen trees and boulders block an old trail network. Drive out, break them up, haul the wood and rock back to camp, get them split, crushed and sold, and spend the money on going further. Clear all 59 blockages to finish. For 1 to 4 people, alone or online. Plain HTML, CSS and JavaScript with no build step: open `index.html`. It loads the font, logo and recordings from `../../assets/`.

- `map.js`: the trails, blockages, landings, picture spots and camp. The same map every time
- `sim.js`: the rules, with no drawing in them. Cargo, prices and upgrades are the tables at the top
- `draw.js`: all the pictures
- `game.js`: screens, controls, the frame loop and what online messages mean
- `net.js`: connects devices, adapted from `../mind-the-gap/net.js`
- `sound.js`, `share.js`: adapted from `../hold-the-pass/`
- `assets/`: the icon, and PeerJS 1.5.5 (MIT license alongside)

## How it works

| Thing | Rule |
| --- | --- |
| Gas | Driving uses it. The red mark on the gauge is what it takes to get home. Camp fills the first part of the tank for free, and the rest costs money |
| Out of gas | A tow home. Half the load stays on the trail, to be fetched later |
| Camp | Logs are split into firewood and rock is crushed into gravel, then campers buy both. Parking beside a machine or the stand doubles its speed |
| Pictures | Eight spots, each with money and a lasting perk |
| Landings | Four clearings where a load can be left for a helper, a friend or later |
| Helpers | Up to three. They fetch whatever is loose, and only go if the load is worth more than its gas |
| Wind | Drops a few branches and stones on open trails, always some within reach of the free gas, so nobody runs out of things to sell |

## Controllers

The left stick or arrow pad drives, the four round buttons press what's offered, View opens the map and Menu pauses. On a panel the stick moves between buttons, A presses and B goes back. The names on screen follow the controller (Xbox, PlayStation or Nintendo), and go away when a key, mouse or finger is used. Typing a friend's code still needs a keyboard, or their link.

## Playing together

One device hosts, and up to three others join with a link (`#join-CODE`) or the code, at any time. The money, camp, upgrades and trails are shared. The world belongs to the host, is saved only on the host's device, and stops when they leave. If a guest leaves, their load stays: in the yard if they were at camp, or on the trail where they stopped.

Each device drives its own truck, so nobody's controls lag, and the host turns down impossible moves. Everything else happens only on the host, one piece at a time, which is what keeps cargo and money from being lost or doubled. Raise `VERSION` in `net.js` whenever the messages change, and every `?v=` number in `index.html` with each release.

Every sound is a CC0 recording from `../../assets/sounds.js` (sources in `../../assets/sounds-credits.md`) or made in code. Saved data uses keys that start with `trail-crew-`.

## Checks

- `node tests/map.js [picture.svg]`: trails keep apart, and no blockage can be driven around. Run it after changing the map.
- `node tests/pace.js [careful|unhurried|careless|no-helpers|three-together|never]`: plays whole games without a screen, and says how long everything takes.
- `node tests/rules.js [rounds]`: random play with up to four trucks, hand-overs, drop-outs, false messages, saving and loading.
- `node tests/play.js <desktop|upright|sideways|pad|sizes|speed> [folder]`: plays the real page (needs Playwright), and saves pictures if given a folder.
- `node tests/online.js [folder]`: three browsers and a local PeerJS server (needs `npm install peer`). `PUBLIC=1` uses the public service, and `PLAY=http://localhost:8099 PORT=8123` our own from the convoy-scores repository.

## Two versions

This folder is the quick game, about 30 minutes. `long/` is the long haul, about four hours, with its own rules, saves, online codes and tests ([its README](long/README.md)). The start screens link to each other. A change to one doesn't change the other.
