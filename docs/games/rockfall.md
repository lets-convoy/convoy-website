# Rockfall

Roll a boulder onto people tearing up the mountain, for 1 to 4. Code is in [`games/rockfall/`](../../games/rockfall/).

## The idea

Side by sides keep leaving the trail. You get one boulder: aim, let go, steer, and watch rocks set off rocks until the hillside comes down on them.

**Being a convoy here** means Rust, Slate and Ochre stayed on the trail. They race down beside your avalanche, and rocks go round them.

## Inspiration

Side by sides that never seem to stay on the trail, going all over the place and tearing up the land. This is the mountain fighting back against every side by side and dirt bike that goes off trail. In play, think of the crash mode in the Burnout games: one run, as much damage as you can.

## How it should feel

Lining up a shot, then happy destruction. Lively bluegrass, country and rock guitar. A hit is a yard sale of wheels and coolers, never gory, and you should get to see every one that matters.

## How a game goes

A flyover shows the groups, you aim and steer, a second flyover shows what you got. 16 packs of mountains, plus Today's Mountain with three counted runs. With more than one playing, you take turns down a pack.

## How it works

| File | What's in it |
| --- | --- |
| `sim.js` | The rules and the five pass shapes. Tables at the top |
| `packs.js`, `daily.js`, `days.js` | The other mountains, and the number for each date |
| `land.js` | Real heights around each pass, for the far view only |
| `draw.js` | The mountain and everything on it, using `../../assets/3d/` |
| `pieces.js` | The splinters off each wreck, moved by the graphics chip (WebGL 2 only) |
| `replay.js` | A tape of the last few seconds, for replays |
| `game.js` | Screens, turns, online play and the loop |

- On the map `x` is right and `-z` is downhill. Distances are meters.
- **No chance:** the same aim and steering give the same avalanche.
- Online, whoever's turn it is sends what they pressed, and every device plays it through the same rules.
- `state` includes `menu`, `lobby`, `preview`, `playing`, `recap`, `paused`, `handover` and `over`.
- Tests read `window.ROCKFALL_GAME`. Saved keys start with `rockfall-`.

## Change with care

- **Don't call `Math.sin`, `exp` or the like in `sim.js`.** Use its own, or devices drift apart online.
- Don't change a mountain that's live. Give it a new `id`, or its scores aren't fair.
- After changing a mountain or shape, run `tests/packs.js`. After changing rules in `sim.js` or `daily.js`, run `node tests/daily.js make`. Days that have been are never touched.
- Replays and flying wreckage are only looks. The rules never know.
- It draws on WebGL 2, and falls back to WebGL 1 without the splinters. Check both.
- `games/rockfall-webgpu/` is the experiment that led here. It reads this game's rules and styles.

## Checks

`tests/packs.js`, `daily.js` and `bot.js` run without a browser. `play.js` and `online.js` play the page.

## More

[The game's README](../../games/rockfall/README.md).
