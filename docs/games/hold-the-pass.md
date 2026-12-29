# Hold the Pass

A tower defense game where you play as the mountain. Code is in [`games/hold-the-pass/`](../../games/hold-the-pass/).

## The idea

Trucks want to plant flags on your summit. You place peaks, rivers, tumbleweeds, elk, rockslides and snowstorms to stop them. Hold through 20 convoys and the pass closes for winter. Ten flags and it's over.

**Being a convoy here** means you're what the convoy is up against. They queue behind each other, and tow trucks get the broken-down ones going again.

## Inspiration

Tower defense, turned so that you feel like the mountain, trying to stop off-roaders from reaching your summit.

## How it should feel

Unhurried planning in the snow. Nothing happens between convoys, so you can take your time. Music is lofi, mostly wintry. Stopping a truck is warm and comic, never violent.

## How a game goes

Pick a mountain (Ophir Pass, Red Mesa or Winter Ridge). Spend power on pieces, send the next convoy, watch, and earn power for each truck stopped. Stops also charge Rumble, which stalls everyone.

## How it works

| File | What's in it |
| --- | --- |
| `sim.js` | The rules. Pieces, trucks, convoys and mountains are tables at the top |
| `draw.js` | The isometric mountain, pieces and trucks |
| `game.js` | Input, screens and the frame loop |
| `sound.js`, `share.js` | Sound and sharing. Many later games started from these |

- The board is 9 × 9 cells, numbered `y * N + x`. The summit is cell 0, at the back.
- Drivers pick the easiest way up, so walls make the trail longer.
- `state` is `menu`, `playing`, `paused` or `over`. The rules step 1/60 s at a time.
- Tests and Trail Crew read `window.PASS_GAME`.
- Saved keys start with `hold-the-pass-`.
- No online play.

## Change with care

- **One way up must always stay open.** The rules refuse a piece that would close it.
- A piece sells for its full price until it has seen a convoy, so check that changes can't be used to make money.
- Tiles are smaller than a fingertip on a phone, so touch shows a close-up above the finger and places on lift.
- **This is the structure to copy** for a new game: rules in `sim.js`, drawing in `draw.js`, the rest in `game.js`.
- [`ideas.md`](../../games/hold-the-pass/ideas.md) is where Winch Out, Switchback, Trail Boss and Last Light started.

## Checks

`node games/hold-the-pass/tests/pad.js`. There's no scripted balance check, so try changes to costs and strengths by playing all three mountains.

## More

[The game's README](../../games/hold-the-pass/README.md) lists the pieces and controls.
