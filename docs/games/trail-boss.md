# Trail Boss

Turn-based sliding puzzles with three trucks. Code is in [`games/trail-boss/`](../../games/trail-boss/).

## The idea

Park all three trucks at camp. A truck keeps driving until something stops it, so you use each other as stoppers. The jeep jumps gaps, the wagon pushes boulders and the pickup tows.

**Being a convoy here** means no truck gets there alone.

## Inspiration

A puzzle where each vehicle can do something different, and you solve it by using those abilities.

## How it should feel

Thinking, with no clock. It's OK to stop and think. Lofi music with long rests. Undo is free, and hints are there when you're stuck.

## How a game goes

27 puzzles over three looks (Ophir Pass, Red Mesa, Winter Ridge), each bringing in a rule. A star means the fewest moves without hints.

## How it works

| File | What's in it |
| --- | --- |
| `sim.js` | The rules, and the solver that also gives hints. No page needed |
| `puzzles.js` | The puzzles, as rows of letters |
| `draw.js`, `game.js` | The board, and input and screens |
| `tools/` | Find, check and play puzzles |

- A state is a short list: the three trucks, which gaps are still open, and the boulders.
- `state` is `menu`, `playing`, `paused` or `over`.
- Tests and Trail Crew read `window.TRAIL_GAME.get()`. Saved keys start with `trail-boss-`.
- No online play.

## Change with care

- **Never change a live puzzle's `id`.** Progress is saved by it.
- Run `node tools/check.js` after any change to `sim.js` or `puzzles.js`. It proves each puzzle can be solved, that `fewest` is right, and that it can't be done without the rules in `needs`.
- One push of a stick is one drive, because every drive counts as a move.

## Checks

`node games/trail-boss/tools/check.js`, and `tools/play.js` for the page.

## More

[The game's README](../../games/trail-boss/README.md) has the rules and how to make puzzles.
