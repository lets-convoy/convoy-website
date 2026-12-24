# Winch Out

A slow side-view crawl over ledges, mud and boulders. Three trucks, one winch cable each. Get all three past the flag without rolling one.

Plain HTML, CSS and JavaScript with no build step: open `index.html` in a browser. It loads the font, logo and recordings from `../../assets/`.

- `sim.js`: the physics and the rules, with no drawing in them. The trucks are the table at the top
- `trails.js`: the six trails, built from a few pieces. What each truck can climb is noted there
- `draw.js`: everything on the canvas
- `game.js`: input, screens, camera and the frame loop
- `share.js`, `sound.js`: adapted from Hold the Pass
- `tests/`: see below

## Playing

| | Keyboard | Touch | Controller |
| --- | --- | --- | --- |
| Gas, brake and reverse | → ← or D A | Gas, Brake | RT, LT (as hard as you pull), or the stick sideways |
| Switch trucks | 1 2 3 | Tap a truck, or its button | LB, RB |
| Hook or unhook | Space | Hook, or tap a ring | A |
| Choose another hook | X, or click a ring | Tap a ring | X |
| Reel in, let out | ↑ ↓ or W S | Reel in, Let out | Stick or arrow pad up, down |
| Look around | Drag | Drag | Right stick |
| Rewind, pause, mute | R, P, M | The buttons at the top | Y, Menu, View |

The stick also moves between buttons on a panel, A presses one and B goes back. Button names on screen match the controller: Xbox, PlayStation or Nintendo. `../../assets/pad.js` reads the buttons, and `game.js` reads how far the triggers are pulled. Whatever is held when a truck, a panel or a game changes does nothing until it is let go.

Rust climbs best, Slate is the best anchor, and Ochre is top-heavy with only its back wheels driving. Trees never slip, but an anchoring truck can. A truck nobody is driving holds its brakes, unless the cable is pulling it. Of two trucks on a cable, the stuck one moves: the one in mud, or else the lower one.

Each trail scores 3,000 for the trucks, up to 2,000 for time and up to 1,000 for not rewinding.

## The physics

Our own small rigid-body solver, in fixed steps of 1/240 s with nothing random. Each truck is a chassis and two wheels on springs. Contacts, grip, engine, brakes and cables are all solved together, and each has a limit on how hard it can push. That is why a cable stalls or slips instead of exploding. A cable takes the shortest way over the ground between its ends, so it bends over a lip and pulls from there.

## Checks

- `node tests/check.js [trail id] [v]`: a test driver plays every trail without a page. Run it after changing the physics or a trail
- `node tests/chaos.js [runs] [seed]`: mashes the controls at random, and fails if anything flies off or sinks
- `node tests/physics.js`, `node tests/limits.js`: how the trucks rest, climb and winch
- `node tests/play.js <desktop|upright|sideways|small> [trail id] [folder]`: plays the real page at five times normal speed through its own keys and buttons, checks that everything fits, and saves pictures (needs Playwright)
- `node tests/touch.js [folder]`: real fingers and keys at normal speed, and everything around the driving: pause, Escape, rewind, mute, sharing
- `node tests/pad.js [folder]`: a pretend controller plays a whole trail and goes through every panel, with the button names checked on six sizes of screen

Every sound is a CC0 recording from `../../assets/sounds.js` (sources in `../../assets/sounds-credits.md`) or made in code. Saved data uses keys that start with `winch-out-`.

## Where it stands

All six trails work and can be finished, with keyboard, mouse, touch and controller, at window sizes from 320 to 1920 px. Tested in Chromium only.

Next: have a person play it for feel and difficulty, try it with a real controller, on real phones, in Safari and Firefox, and listen to the sound.
