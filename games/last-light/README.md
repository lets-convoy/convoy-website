# Last Light

Top-down rescue driving at night. Eight trucks are stranded in the dark. Find them with only your headlights, tow them back to camp, and don't run dry. Bring everyone home and the sun comes up, then the next night is farther out.

Plain HTML, CSS and JavaScript with no build step: open `index.html` in a browser. It loads the font, logo and recordings from `../../assets/`.

- `sim.js`: the rules, with no drawing in them. Deserts, distances, trucks and upgrades are the tables at the top
- `draw.js`: the desert, the trucks and the light
- `game.js`: input, screens, tips and the frame loop
- `share.js`, `sound.js`: adapted from Hold the Pass
- `crew.js`: the rules for two to four trucks, on top of `sim.js`
- `party.js`: playing together, on one screen or online. Hosting and joining are in `../../assets/together.js`

| Clue | What it tells you |
| --- | --- |
| Tire tracks | Lead from camp to every truck, with gaps where the wind covered them. Fainter ones lead to the gas station and radio masts |
| Hazard lights | Blink amber at the edge of the screen. With your headlights off you see them from twice as far, but not the rocks |
| Flares | Honk, and any driver who hears you fires one. Some fire on their own |
| Radio mast | A slow blue blink. Stop there and every driver fires a flare |
| Reflectors | Fuel cans glint in your beam before you can see the ground around them |
| Camp's glow | Always shows the way home |

Fuel is the clock. The white mark on the gauge is what it takes to get home from here. Towing is slower and burns more, and hard knocks spill fuel or break the rope. You can tow up to three at once, for a bonus. Each truck you bring home adds a string of lights to the camp and one upgrade.

## Controls

| | Keyboard and mouse | Touch | Controller |
| --- | --- | --- | --- |
| Drive | W A S D or arrows, or hold the mouse button | Drag anywhere | Left stick or arrow pad, pushed the way you want to go. The right trigger drives straight on |
| Brake, back up | S or down | Backs up by itself when stuck | B or the left trigger |
| Honk | Space | Honk | A |
| Lights | L | Lights | X |
| Pause | P or Escape | Pause button | Menu |
| Mute | M | Mute button | View |

On a panel, the controller's stick moves between buttons, A presses, and B carries on from a pause. These are Xbox names. On screen they follow the controller (Xbox, PlayStation or Nintendo), and go away when a key, mouse or finger is used. `../../assets/pad.js` reads the controller.

`node games/last-light/tests/pad.js [folder for pictures]` plays the real page with a pretend controller (needs Playwright).

## Playing together

A search party: one to four trucks look through the same dark desert, each with its own headlights and fuel, and tow what they find back to one camp. You can see each other's lights far off, honk to say "over here", split up, and light the way for whoever is towing.

- **One device** (computers and tablets): the screen splits, for two on the keyboard, and up to four with controllers. A phone is too small, so it offers online play only.
- **Online:** one person hosts and sends a link or a code to up to three friends. Each drives their own truck on their own screen. Our server passes the game along. Only if it's down can players see each other's internet address.

| On one keyboard | Left player | Right player |
| --- | --- | --- |
| Drive | W A S D | Arrows |
| Honk | Space | Enter |
| Lights | Q or L | . or right Shift |
| Pick an upgrade | 1 2 3 | 8 9 0 |

What's different from playing alone:

- **A dry truck waits.** A friend who stops beside it shares up to 30 fuel. If nobody is coming (every friend who could has sat still for 30 seconds, and it has been at least 40), the driver can walk back to camp instead: it costs 200 points, the rope is left behind, and the truck starts again with a full tank. The night is lost only when everyone is dry at once.
- **Upgrades belong to the crew.** Whoever brings trucks home picks, while everyone else keeps driving. After 15 seconds the first choice is taken.
- **A bigger crew gets a bigger desert** and burns a bit more fuel (`STRETCH` and `THIRST` in `crew.js`).
- **The host settles ties**, such as two trucks beside the same stranded one, or the same fuel can.
- **Nobody's pause stops the others** online. Leaving drops what you were towing where it is, to be found again. A guest who reloads gets their seat and truck back. New people can't join once it has started. If the host goes, the night is over, and everyone follows them or waits for them. A won night leads to the next by itself after 20 seconds.
- **No high scores.** The tables are for one person, so games played together send nothing. A table for groups would be a separate one. There's no share picture for them yet either.

One set of rules serves both ways of playing. Online, the host decides everything shared, and messages say how things stand instead of what just happened, so a lost one does no harm. Raise `version` at the top of `party.js` when they change.

## Behind the scenes

How the light works: `draw.js` paints the desert fully lit, outlines included, then covers it with a night layer that has the light cut out of it. Outlines only show where light falls. Rocks and trucks cut shadows out of each headlight's beam. If a machine can't keep up, the canvas drops to fewer pixels.

Every sound is a CC0 recording from `../../assets/sounds.js` (sources in `../../assets/sounds-credits.md`) or made in code. Saved data uses keys that start with `last-light-`.

## Checks

| Command | What it does |
| --- | --- |
| `node tests/rules.js` | The crew's rules |
| `node tests/bots.js [nights]` | Scripted crews play, for the difficulty, one process per core. Under a minute on four |
| `node tests/pad.js [folder]` | The one-person game with a pretend controller |
| `node tests/together.js [folder]` | Split screen: keyboard halves, controllers, a tablet, and a phone |
| `node tests/online.js [folder]` | Three browsers play online, with a local PeerJS server (needs the `peer` package) |

The page tests need Playwright. For `online.js`, `LOSE=0.4` drops that share of game messages, `PLAY=<address>` uses our server, and `RELAY=1` sends everything through its relay.

## Status

Playing alone is complete: full nights, upgrades, later nights, sharing, keyboard, mouse, touch and controllers. Playing together is a first version. It has been run by script in Chromium only, and the difficulty for crews comes from scripted players.

Next: try it with people, on real phones and tablets, with real controllers, and in Safari and Firefox. Listen to the sound mix, test the phone share sheet and Copy picture, and tune the difficulty with real players.
