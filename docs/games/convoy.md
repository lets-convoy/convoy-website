# Convoy

The driving game, and the first one made. Code is in [`games/convoy/`](../../games/convoy/).

## The idea

You drive the lead truck and the others follow your tracks, over 50 levels from the highway to the hardest real trails. Get all three home. A hit strands the last truck in line, and passing close to a broken-down truck tows it back in.

**Being a convoy here** means the trucks behind go where you went, and a lost one can be picked up again.

## Inspiration

An obstacle avoidance game. It gets faster and faster, and the obstacles get harder and harder to dodge.

## How it should feel

A mountain road trip that keeps speeding up, so the music is bluegrass and lively folk. Each level is a named, real place with its own landscape and a one-line tip. New things arrive one at a time, then in combinations.

## How a game goes

Space or a tap starts. Steer between lanes, jump low things, boost, and honk at herds. Rows of obstacles get closer and speed rises with the level. After the last level they repeat, faster. The score is kept as the high score, and unlocked levels can be picked again.

## How it works

| File | What's in it |
| --- | --- |
| `game.js` | Nearly everything: rules, drawing, input and screens |
| `levels/` | One file per region, plus `themes.js`. [levels/README.md](../../games/convoy/levels/README.md) explains every setting |
| `sound.js`, `share.js` | Sound, and the end screen's Share buttons |

- `state` is `closed` (the start page), `playing`, `paused` or `over`. Everything about a run is in one object, `g`.
- `tick` runs each frame and calls `update(dt)`, then `draw`.
- `reset` starts a run, `enter` sets up a level, `addRow` lays one row of the road, and `hit` handles a crash. A safe lane moves at most one lane a row.
- `plan` makes sure everything a level is known for turns up at least once.
- Saved keys: `convoy-high-score`, `convoy-level`, `convoy-muted`.
- No online play.

## Change with care

- **Don't copy its structure into a new game.** It came first: one file, unseeded chance and uneven time steps. So a run can't be repeated, and scripts can't play the rules on their own. Copy `games/hold-the-pass/` instead.
- `REACH` is over half a lane on purpose. There was once a safe line between lanes where nothing could hit you.
- A level's difficulty depends on where it sits in the order, not only on its settings.
- Trail Crew watches this game through the level number on screen (`#game-level`), and Space on the front page must still open it.
- The truck art is the same as `assets/scene.js`.

## Checks

`node games/convoy/tests/pad.js`, and play it. There's no scripted balance check.
