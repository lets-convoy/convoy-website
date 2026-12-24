# Powder Day

Everyone builds a ski run from the same pieces, then everyone skis every run. Points for time, tricks, speed and finishing order, and for each crash your own run causes. 1 to 5 people take turns on one device, with computer skiers in any other seats.

Plain HTML, CSS and JavaScript with no build step: open `index.html` in a browser. It loads the font, logo and controller support from `../../assets/`.

- `sim.js`: the rules, with no drawing in them. How skiing feels, the scores and the pieces are the tables at the top
- `bots.js`: computer skiers and builders, using the same controls as a person. Each leans to its own side and fancies its own pieces, so they spread out. The expert sets a run's par time
- `draw.js`: the mountain, the skiers and the pieces
- `game.js`: input, screens and the frame loop
- `share.js`, `sound.js`: the recap, and sounds made in code

## Rules worth knowing

- **Rails are ridden sideways.** From the air, turn a quarter and land on one. Straight is a crash. Skiing on at the ramp turns you by itself.
- **Rocks can be jumped, trees can't.**
- Tricks build a combo that only counts once you've stayed up for three seconds.
- A run always has a way through, and a jump's landing stays clear. `refuse` in `sim.js` decides.

## Controls

| | Keyboard | Touch | Controller |
| --- | --- | --- | --- |
| Steer. In the air, spin | A D or left and right | Left thumb | Left stick or arrow pad |
| Tuck, brake. In the air, flip | S W or down and up | Left thumb | Left stick or arrow pad |
| Jump | Space | Jump | A |
| Grab | Shift, E or J | Grab | X |
| Pause | P or Escape | Pause button | Menu |
| Mute | M | Mute button | |

Saved data uses keys that start with `powder-day-`.

The high score table is one person's best single run, because a game's length depends on how many play. Its limits are in `boards.json` in the convoy-scores repository.

`node games/powder-day/tests/rules.js` checks rails, rocks and the computer skiers.

`node games/powder-day/tests/check.js` shows how racing and tricks score against each other on many mountains, and `node games/powder-day/tests/play.js [folder]` plays a whole game at six screen sizes (needs Playwright).
