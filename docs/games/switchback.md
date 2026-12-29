# Switchback

A top-down drive down a twisting mountain road. Code is in [`games/switchback/`](../../games/switchback/).

## The idea

You steer the lead truck, and every truck behind follows your exact line a moment later. Longer trucks cut further inside the bend, and the flatbed at the back is the longest. Get the whole convoy down as fast as you can.

**Being a convoy here** means your line is everyone's line. A corner you got away with can still cost you the last truck.

## Inspiration

A precision game, a bit like the board game Operation. All you have is the brake and the steering, so you need real control to get through the switchbacks. It's also a race to see who can do it fastest.

## How it should feel

Concentrating on one clean line. Easy country and folk guitar. A mistake is shown on the road before the truck gets there, so a loss never comes as a surprise.

## How a game goes

Pick a road, steer, and brake to save a tight line. A ghost shows your best run. Only a whole convoy sets a best time.

## How it works

| File | What's in it |
| --- | --- |
| `sim.js` | The rules. Trucks, roads and handling are tables at the top. Also a simple scripted `Driver` |
| `draw.js` | The mountainside, road, trucks and warning marks |
| `game.js` | Input, screens, ghost and frame loop |
| `sound.js`, `share.js` | Adapted from Hold the Pass |

- The lead truck's front wheels lay a line. Every other front wheel follows it, and back wheels are pulled along behind. That's how the game knows where each wheel will go.
- A road is a list of straights and bends. Distances are in units, and a jeep is about 44 long.
- `state` is `menu`, `playing`, `paused` or `over`. The rules step 1/60 s at a time.
- The menu shows the computer driving. Tests and Trail Crew read `window.SWITCHBACK_GAME`.
- Saved keys start with `switchback-`. No online play.

## Change with care

- A change to handling, a truck or a road changes what saved best times and star times mean.
- The warnings come from the same sums as the falls. Keep them together, or the marks will lie.
- Red means it will fall at this speed, ochre means slow enough to creep round.

## Checks

`node games/switchback/tests/drive.js` and `people.js` drive every road without a browser. `play.js` and `pad.js` play the page.

## More

[The game's README](../../games/switchback/README.md).
