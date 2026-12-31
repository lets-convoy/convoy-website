# Powder Day

Build a ski run, then race down it, for 1 to 5. Code is in [`games/powder-day/`](../../games/powder-day/).

## The idea

SkiFree, made to be played with friends. Instead of a mountain the computer makes, or a fixed one, each person builds a run before the race, to trick the others and knock them over. Then everyone skis every run.

**The goal:** get down fast, do tricks for points, and have your run be the one that knocks your friends down.

**Being a convoy here** means everyone goes down everyone else's line.

## Inspiration

SkiFree: going as fast as you dare down a snowy slope, and tumbling when you misjudge it. Friends choosing a ski hill and racing each other down it, to see who's fastest. And Mind the Gap's idea of building the course, then all racing down it.

## How it should feel

Speed and showing off in the snow. Electronic drums that speed up with your skis, and an electric guitar when you land a trick or crash.

## How a game goes

Build (timed), ski each run, see the scores. The score screens show where every point came from, so players learn what to try next time. Taking turns on one device, earlier skiers come back as ghosts. Online, everyone builds and skis at once. Computer skiers fill the other seats.

## How it works

| File | What's in it |
| --- | --- |
| `sim.js` | The rules. Skiing feel, scores and pieces are tables at the top. Meters, nothing random |
| `bots.js` | Computer skiers and builders, using the same controls as a person. The expert sets par |
| `draw.js`, `sound.js`, `share.js` | Pictures, sound made in code, sharing |
| `game.js` | Screens, controls, order of play, and online play |

- `state` goes through `menu`, `build`, `ready`, `ski`, `results` and `over`, with `handover` between people and `lobby` online.
- Online, the host holds the courses, computer skiers, clocks and points, and sends the whole state often. Each device skis its own skier.
- Tests read `window.POWDER_GAME`. Saved keys start with `powder-day-`.

## Change with care

- A run always has a way through, and a jump's landing stays clear. `refuse` in `sim.js` decides.
- Seeing what's coming matters as much as speed. A faster skier rides higher up the screen (`follow` in `game.js`).
- Rails are ridden sideways, rocks can be jumped and trees can't.
- The high score is one person's best single run, because a game's length depends on how many play.
- Raise `version` in `game.js` when messages change, and every `?v=` in `index.html` with each release.

## Checks

`tests/rules.js` and `check.js` run without a browser. `play.js` and `online.js` play the page.

## More

[The game's README](../../games/powder-day/README.md).
