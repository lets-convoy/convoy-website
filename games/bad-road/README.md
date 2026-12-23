# Bad Road

A party platformer with the Convoy trucks. Each round everyone picks a piece and adds it to the trail, then everyone tries to drive it. For 1 to 4 people on one computer or phone, with computer drivers to fill the seats. Plain HTML, CSS and JavaScript with no build step: open `index.html`.

- `rules.js`: what is on offer, who picks first, scoring, how long a game lasts
- `pieces.js`: the pieces, where they may go, and what they add to the trail
- `trails.js`: the trails and their colors
- `sim.js`: the driving. Steps of 1/120 s, and nothing random, so the same inputs always give the same run
- `bots.js`: the computer drivers. They plan with copies of the real physics, then sometimes fluff a jump. The same planner tells whether a trail can still be finished
- `draw.js`: all the pictures
- `game.js`: the screens, controls, camera and the order of play
- `sound.js`, `share.js`: sound, and the end screen's Share buttons
- `assets/`: font and sounds, copied from the main game so this folder stands alone. Sources are in `assets/sounds-credits.md`

## Scoring

Finishing is worth 3, being first through 1 more, and each rival your trap catches 1. Nobody scores if everybody gets through. First to 15 wins, or whoever leads after 12 rounds. A rival who falls within 2.5 seconds of touching your mud, elk or spring counts as caught.

## Checks

- `node tests/check.js [games] [easy|normal|hard]` plays whole games without a screen, and fails if any trail can't be finished bare. Run it after changing the driving, a trail or a piece.
- `node tests/play.js <desktop|two|upright|sideways> [folder]` plays the real page in a browser (needs Playwright), and saves pictures if given a folder.
- `node tests/speed.js [slowdown]` times it with the processor slowed down.

Saved settings all start with `bad-road-`.
