# No Way Back

A first-person 3D rally for up to five. Code is in [`games/no-way-back/`](../../games/no-way-back/).

## The idea

Five trucks race home on a road that breaks up behind everyone and drops away in places ahead. You see it from the driver's seat, with what's behind you in the mirror.

**Being a convoy here** means a line of trucks is faster than one alone. Tuck in, then pick your moment to pull out.

## Inspiration

A cartoony 3D race where obstacles pop up in front of you and you dodge them on the way down. You pick from several vehicles and can run campaigns. Today's race adds a daily mission: a new map is made each day, and you race your friends for the best score on it.

## How it should feel

A race at full tilt with the road falling apart. Rock and country guitar, a little faster when the broken road gets close. The look is a flat poster with real light: no textures or noise. Stages are real trails, or sound like them. The Scenic Route circuit is a secret joke, inspired by the runaway drive in an old family cartoon, so keep its names and menu drive innocent.

## Ways to play

Circuits of three or four stages, Today's race (new for each date), a 20-stage campaign, two on one keyboard, or online.

## How it works

| File | What's in it |
| --- | --- |
| `sim.js` | The race: rivals, the crumbling road, traps. No drawing, no chance |
| `stages.js`, `campaign.js`, `daily.js` | The roads, as lists of pieces |
| `../../assets/3d/` | Road, driving, shapes and renderer, shared with Rockfall in part |
| `look/` | This game's own scenery and renderer. Safe to change |
| `draw.js`, `game.js` | The view from the seat, screens, input, loop |
| `crew.js` | What's sent online. `assets/drivers.js` keeps trucks and clocks together |
| `joined.js`, `trip.js` | The drive between stages |
| `replay.js`, `replay-player.js` | Shared replays |
| `sound.js`, `engine-sound.js` | Sound |

- On the road, `s` is meters along it and `x` meters right of its middle.
- `state` is mainly `menu`, `lobby`, `loading`, `playing`, `paused`, `done`, `over` and `replay`.
- Tests read `window.HOT_GAME`. It was first called Hot Seat, so globals and saved keys still start with `HOT_` and `hot-seat-`. Keep them, and keep `games/hot-seat/`.

## Change with care

- **Times on the high score tables must stay fair.** Never change a live stage's `id` or road. After touching `assets/3d/road.js` or `drive.js`, run `tests/same.js` before and after.
- **Past days of Today's race must never change.** Make changes from a later date.
- Cloud machines have no GPU, so don't run the browser tests there. Say they weren't run.
- Raise `version` in `game.js` when online messages change, and `VERSION` in `replay.js` when the replay layout changes (and keep reading the old one).
- A new or changed stage needs its score limit in the server's `boards.json`.

## Checks

`node games/no-way-back/tests/all.js` runs everything. `drive.js`, `campaign.js` and `replay.js` need only Node.

## More

[The game's README](../../games/no-way-back/README.md) is long. Go to the section you need.
