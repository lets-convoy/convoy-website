# Last Light

Top-down rescue driving at night. Eight trucks are stranded in the dark. Find them with only your headlights, tow them back to camp, and don't run dry. Bring everyone home and the sun comes up, then the next night is farther out.

Plain HTML, CSS and JavaScript with no build step: open `index.html` in a browser. It loads the font, logo and recordings from `../../assets/`.

- `sim.js`: the rules, with no drawing in them. Deserts, distances, trucks and upgrades are the tables at the top
- `draw.js`: the desert, the trucks and the light
- `game.js`: input, screens, tips and the frame loop
- `share.js`, `sound.js`: adapted from Hold the Pass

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

## Behind the scenes

How the light works: `draw.js` paints the desert fully lit, outlines included, then covers it with a night layer that has the light cut out of it. Outlines only show where light falls. Rocks and trucks cut shadows out of each headlight's beam. If a machine can't keep up, the canvas drops to fewer pixels.

Every sound is a CC0 recording from `../../assets/sounds.js` (sources in `../../assets/sounds-credits.md`) or made in code. Saved data uses keys that start with `last-light-`.

## Status

A complete first version: full nights, upgrades, later nights, sharing, keyboard, mouse, touch and controllers all work. Played by script through the real page at eight screen sizes in Chromium.

Next: add it to `games.js`, try it on real phones, with a real controller, and in Safari and Firefox, listen to the sound mix, test the phone share sheet and Copy picture, and tune the difficulty with real players.
