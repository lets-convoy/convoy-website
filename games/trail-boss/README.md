# Trail Boss

A turn-based puzzle. Drive three trucks one at a time until all three are parked at camp. 27 puzzles, no timer, each with a fewest-moves target.

Plain HTML, CSS and JavaScript with no build step: open `index.html` in a browser. It loads the font, logo and recordings from `../../assets/`.

- `sim.js`: the rules, with no drawing in them, and the solver that also gives the hints
- `puzzles.js`: the puzzles, as rows of letters
- `draw.js`: the backdrop, the board and the trucks, adapted from Hold the Pass
- `game.js`: input, screens and the frame loop
- `share.js`, `sound.js`: adapted from Hold the Pass
- `tools/`: scripts for finding and testing puzzles. The page doesn't load them

## Rules

A truck keeps driving until something stops it: the edge, a rock or tree, another truck, a boulder or a gap. It parks in the first camp spot it reaches and stays there, so the order matters.

| Truck | What it does |
| --- | --- |
| Jeep | Jumps a gap, if there's room to land. Others stop at the edge |
| Wagon | Pushes boulders, one at a time |
| Pickup | Tows the truck right behind it, wherever it goes |

Mud holds any truck that drives in until the pickup tows it out. A boulder fills the first gap or mud it reaches. Boulders can't go into camp.

A star means the fewest moves, without hints.

## Controls

| | Keyboard | Mouse or touch | Controller |
| --- | --- | --- | --- |
| Drive | Arrows or WASD | Drag a truck, or press where it should go | Left stick or arrow pad |
| Change truck | 1 2 3, or Space for the next | Press a truck | A for the next, or the bumpers |
| Undo, restart, hint | Z, R, H | Buttons | B (hold for several), X, Y |
| Mute, pause | M, P or Escape | Buttons | View, Menu |

On a panel the stick moves between buttons, A presses and B goes back. The names on screen follow the controller (Xbox, PlayStation or Nintendo) and go by where a button sits. One push of the stick is one drive, however long it's held, because every drive counts as a move. Controllers are read by the shared `../../assets/pad.js`.

## Puzzles

`node tools/check.js` proves every puzzle can be solved, that its `fewest` is right, and that it can't be solved without the rules listed in its `needs`. Run it after any change to `sim.js` or `puzzles.js`. Add `-v` to see the answers.

`node tools/make.js <recipe> <seconds> <seed>` looks for new ones. The recipes are at the top of the file. It prefers puzzles where trucks help each other, with few shortest ways through, and takes away anything on the board that does nothing. Pick from what it prints by hand.

`node tools/play.js [folder for pictures] [keys, drag, tap, pad, panels, sizes, rough]` plays the real page, with everything or just the parts named. `pad` and `panels` use a pretend controller. It needs Playwright.

Every sound is a CC0 recording from `../../assets/sounds.js` (sources in `../../assets/sounds-credits.md`) or made in code. Saved data uses keys that start with `trail-boss-`.

## Status

The first version is complete: all 27 puzzles are proven and play through on the page by keyboard, mouse, touch and a pretend controller. Next: try it with a real controller and on real phones, Safari and Firefox, listen to the sound, and see how hard the puzzles feel to people.
