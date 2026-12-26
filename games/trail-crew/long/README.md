# Trail Crew

The long version of [Trail Crew](../README.md), at `games/trail-crew/long/`. It borrows the icon and PeerJS from `../assets/`.

An upgrade game, about four hours long. Fallen trees and boulders block four old trail networks. Break them up by hand, haul the wood and rock back to camp, split, crush and sell it, and spend the money on tools, machines and helpers that take over the work. Clear all 259 blockages to finish. For 1 to 4 people, alone or online. Plain HTML, CSS and JavaScript with no build step: open `index.html`. It loads the font, logo and recordings from `../../assets/`.

- `map.js`: the four maps: trails, blockages, landings and campsites. The same every time. `CREW_MAP` is whichever is being played
- `sim.js`: the rules, with no drawing in them. Cargo, prices and upgrades are the tables at the top
- `draw.js`: all the pictures
- `visit.js`: the levels in other games that open and level up campsites, and the picture you get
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
| Free tow | From home camp or any campsite, the trail map tows you to home or to an open campsite on the same map, load and all |
| Trail map | Shows helpers on the move, and for each campsite its level and how many upgrades it still has to sell. The world keeps going while it's open |
| Camp | Logs are split into firewood and rock is crushed into gravel, then campers buy both. Working a machine or the stand by hand speeds it up |
| Campsites | Eight, two on each map. Level 1 of another game on the site opens one, pays once, gives a lasting perk and has gas. You then pay to build up the campsite (a bunkhouse, a tool forge), and that upgrades your truck or crew. Each has three levels: playing that game again lets more be built. Once you move on to a later map, its building and its game levels are reached from home camp |
| Late upgrades | On The Great Divide most upgrades gain two or three more levels, bought at home camp with no campsite needed. The first of the helper training ones is blasting charges: helpers take the last piece and open trails themselves. By then the camp is never behind, so the stand gains none, and the splitter and crusher raise what firewood and gravel sell for (15%, then 30%) instead of going faster. The breaker arm and tools cost less than the rest, because the Summit horn outdoes them and they have to come well before it |
| Summit horn | Sold at The Summit. Any blockage a truck drives up to comes down in seconds, with faster trucks and no gas use. Level 1 costs $250,000; levels 2 and 3 need Hold the Pass levels 2 and 3, and bring them down faster still |
| Playing together | If the campsite's game plays online (Mind the Gap, at Hidden Falls), the crew joins whoever starts it. What the crew does counts, once, for the one who started |
| New Game+ | Offered once you have finished. The trails are blocked again, you have the first Summit horn (its other two levels can be bought), and every upgrade is already at its top except the four for helpers. Those start at nothing and cost four times as much. No campsite is open, and the next map only opens once every trail on this one is clear and both its campsites are at level 3. Gas is tight: each map has its own small tank, free to fill at home and at open campsites and nowhere else, with only a little to spare on the longest run between them |
| Hooks | A game can report its own progress with `window.TRAIL_CREW_HOOK`: see [the guide](../../../docs/trail-crew-hooks.md). The others are watched through their test objects |
| Visits | `visit.js` runs the other game in a frame and watches it through its test object or its screen. The other games aren’t changed, and their saves are put back afterwards. Needs the website or a local server: a page opened as a file can’t look inside the frame |
| Landings | Clearings where a load can be left for a helper, a friend or later |
| Helpers | Up to forty. They fetch whatever is loose, and once trained they break things up too, but always leave the last piece, so only a player opens a trail. Spare ones speed up the camp |
| Wind | Drops a few branches and stones on open trails, always some within reach of the free gas, so nobody runs out of things to sell |

## Controllers

The left stick or arrow pad drives. X buys the first upgrade on the card and Y the second (□ and △ on PlayStation). A and B press the other things offered, and A works when there's nothing to choose, so it never spends money. View opens the map and Menu pauses. On a panel the stick moves between buttons, A presses and B goes back. The names on screen follow the controller (Xbox, PlayStation or Nintendo), and go away when a key, mouse or finger is used. Typing a friend's code still needs a keyboard, or their link.

## Playing together

One device hosts, and up to three others join with a link (`#join-CODE`) or the code, at any time. The money, camp, upgrades and trails are shared. The world belongs to the host, is saved only on the host's device, and stops when they leave. If a guest leaves, their load stays: in the yard if they were at camp, or on the trail where they stopped.

Each device drives its own truck, so nobody's controls lag, and the host turns down impossible moves. Everything else happens only on the host, one piece at a time, which is what keeps cargo and money from being lost or doubled. Raise `VERSION` in `net.js` whenever the messages change, and every `?v=` number in `index.html` with each release.

Every sound is a CC0 recording from `../../assets/sounds.js` (sources in `../../assets/sounds-credits.md`) or made in code. Saved data uses keys that start with `trail-crew-`.

## Checks

- `node tests/map.js [picture.svg]`: trails keep apart, and no blockage can be driven around. Run it after changing the map.
- `node tests/pace.js [careful|unhurried|mashing|careless|no-helpers|two-together|three-together|never]`: plays whole games without a screen, and says how long everything takes. Two together took 31 minutes in the first version, and real players about half an hour.
- `node tests/rules.js [rounds]`: random play with up to four trucks, hand-overs, drop-outs, false messages, saving and loading.
- `node tests/play.js <desktop|upright|sideways|pad|sizes|speed> [folder]`: plays the real page (needs Playwright), and saves pictures if given a folder.
- `node tests/crewplay.js [folder]`: two devices play a campsite level together (needs `npm install peer`)
- `node tests/visits.js [folder]`: opens all eight campsites and takes each to level 2 through the real page (needs Playwright). Run it after changing another game's screens or test object
- `node tests/online.js [folder]`: three browsers and a local PeerJS server (needs `npm install peer`). `PUBLIC=1` uses the public service, and `PLAY=http://localhost:8099 PORT=8123` our own from the convoy-scores repository.
