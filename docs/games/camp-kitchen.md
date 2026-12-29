# Camp Kitchen

A cooking rush over one campfire, for 1 to 4. Code is in [`games/camp-kitchen/`](../../games/camp-kitchen/).

## The idea

Trucks roll into camp hungry, each with its own patience. You cook: fetch, chop, grill, serve and wash, one thing in your hands at a time. Five trucks left hungry ends the evening. Feeding all 13 levels finishes it.

**Being a convoy here** means the trucks arrive together and have to be fed.

## Inspiration

Takes after Overcooked: a chaotic kitchen where people come through wanting meals, and you have to get each one right and fast while the wildlife messes with you.

## How it should feel

A cheerful scramble around a campfire. Quick acoustic guitar and country, and frantic banjo when someone is almost out of patience. Raccoons, a bear and side-by-sides are comic trouble.

## How a game goes

Each level is a round at its own camp with one new thing. From level 9, the high country, the count of hungry trucks starts again.

## How it works

| File | What's in it |
| --- | --- |
| `sim.js` | The rules. Food, trucks, the evening and both camp layouts are tables at the top |
| `bot.js` | The computer cook, for the helper and the tests |
| `crew.js` | What's sent online, and how a guest's own cook moves at once |
| `draw.js`, `sound.js`, `game.js` | Pictures, sound, input and screens |

- Every job is found by one function, which says what a cook would do at a target right now, or why not. Keys, taps, controllers and the bot all give orders.
- There are two layouts, for upright and sideways screens.
- Online, the host runs the real game and sends it out. This is **the example to copy** for online play and the end screen, with `assets/together.js` and `assets/end.js`.
- Tests read `window.KITCHEN_GAME`. Saved keys start with `camp-kitchen-`.
- It has what a Trail Crew campsite needs, but no campsite uses it yet.

## Change with care

- Patience depends on the number of cooks, so check 1 to 4 with `tests/bots.js`.
- Sparks are written but switched off (`SPARKS` in `sim.js`): it was too much at once.
- Wind only ever helps.
- Everything from another device is checked before it's believed. Raise `version` when messages change.
- There are separate score tables for one cook and for a crew.

## Checks

`node games/camp-kitchen/tests/bots.js`, `play.js`, and `online.js` for anything shared.

## More

[The game's README](../../games/camp-kitchen/README.md) has every level.
