# Winch Out

A slow side-view crawl over ledges, mud and boulders. Three trucks, one winch cable each. Get all three past the flag without rolling one. One person can do it, or two or three together, on one screen or online.

Plain HTML, CSS and JavaScript with no build step: open `index.html` in a browser. It loads the font, logo and recordings from `../../assets/`.

- `sim.js`: the physics and the rules, with no drawing in them. The trucks are the table at the top
- `trails.js`: the six trails, built from a few pieces. What each truck can climb is noted there
- `draw.js`: everything on the canvas
- `game.js`: input, screens, camera and the frame loop, for one person and for several
- `crew.js`: playing together: who is in which truck, how a run travels between devices, and how a guest runs ahead
- `net.js`: connecting devices, copied from Mind the Gap, with `assets/peerjs.min.js` and its license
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

## Playing together

Everyone drives their own truck at the same time, and nobody gets up alone: one anchors, one climbs, then they swap. All three trucks still have to pass the flag. With two people, either can switch to the third truck. The one-person game is unchanged.

**On one screen**, two or three people share it, with one controller each or a half of the keyboard. The camera zooms out to keep everyone in view, within reason, and marks anyone left off the screen.

| | Left keys | Arrow keys |
| --- | --- | --- |
| Drive | A D | ← → |
| Reel in, let out | W S | ↑ ↓ |
| Hook or unhook | Space or F | Enter |
| Choose another hook | G | . |
| Switch to the free truck | E | / |

A controller works as it does alone. Phones have no room for several sets of buttons, so a phone without controllers offers online play instead.

**Online**, one person hosts and up to two join, by link or code.

What we decided:

- **The host runs the only real physics.** Each device can't own its own truck, as the guide suggests, because a cable joins two trucks and two devices can't each hold one end of a rope. Guests send their pedals and presses, and the host sends the whole run back 20 times a second. A guest runs the same physics ahead from the last one, replaying its own pedals, so its truck answers at once, and eases out any difference in the drawing. With 200 ms added each way, a guest's truck still moved under 0.2 s after the key.
- **Anyone can rewind**, and everyone is told who did. Only the host can start over or pick a trail, so one person can't throw away the others' run.
- **Nobody can stop the others.** Online, pause is only your own menu, with your truck holding its brakes. A hidden page stops driving, and a hidden host page carries on running the game.
- **Leaving** frees the truck for whoever is left. A guest who reloads gets their seat back. If the host goes, the game ends and says so.
- **One person per truck.** The host settles it when two ask at once.
- **Nobody is stranded.** After 30 s without touching anything, a driver counts as away, and someone who asks for that truck swaps with them. A free truck is always offered first.
- **No high scores.** The tables, medals and saved bests are for one person. A table for groups would be a separate one.
- The rule for which truck on a cable gives listens to both drivers: driving away from the other tows them, and if they disagree, the stuck one moves as usual.

`tests/team.js` plays each trail for two and three. Two people never wait more than about 25 s for a turn. With three the longest is about a minute, and that is with a script that moves one truck at a time. Whether anchoring is fun is for people to say.

## The physics

Our own small rigid-body solver, in fixed steps of 1/240 s with nothing random. Each truck is a chassis and two wheels on springs. Contacts, grip, engine, brakes and cables are all solved together, and each has a limit on how hard it can push. That is why a cable stalls or slips instead of exploding. A cable takes the shortest way over the ground between its ends, so it bends over a lip and pulls from there.

## Checks

- `node tests/check.js [trail id] [v]`: a test driver plays every trail without a page. Run it after changing the physics or a trail
- `node tests/chaos.js [runs] [seed]`: mashes the controls at random, and fails if anything flies off or sinks
- `node tests/physics.js`, `node tests/limits.js`: how the trucks rest, climb and winch
- `node tests/play.js <desktop|upright|sideways|small> [trail id] [folder]`: plays the real page at five times normal speed through its own keys and buttons, checks that everything fits, and saves pictures (needs Playwright)
- `node tests/touch.js [folder]`: real fingers and keys at normal speed, and everything around the driving: pause, Escape, rewind, mute, sharing
- `node tests/pad.js [folder]`: a pretend controller plays a whole trail and goes through every panel, with the button names checked on six sizes of screen
- `node tests/team.js`: two and three scripted people on every trail, including one who does nothing
- `node tests/here.js [folder]`: three people on one screen, two on the keyboard and one with a pretend controller
- `node tests/online.js [folder]` and `node tests/dropped.js`: three browsers play online, then lose messages, reload and arrive late (needs Playwright, and `npm install peer`). `DELAY=200` holds every message back. `PLAY=http://localhost:8099` uses a server from [convoy-scores](https://github.com/lets-convoy/convoy-scores), `RELAY=1` sends everything through its relay, and `PUBLIC=1` uses PeerJS's public service

Every sound is a CC0 recording from `../../assets/sounds.js` (sources in `../../assets/sounds-credits.md`) or made in code. Saved data uses keys that start with `winch-out-`.

## Where it stands

All six trails work and can be finished, with keyboard, mouse, touch and controller, at window sizes from 320 to 1920 px. Playing together works on one screen and online, with our server, through its relay and with a local PeerJS server. Tested in Chromium only, and not yet by people playing together.

Next: have a person play it for feel and difficulty, try it with a real controller, on real phones, in Safari and Firefox, and listen to the sound.
