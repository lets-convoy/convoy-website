# Trail Badges

A deck building game for 1 to 4. Code is in [`games/trail-badges/`](../../games/trail-badges/).

## The idea

Everyone starts with a small kit of camp gear. Each turn you send your three trucks to do a job each, buy from a shared market, and draw again. Badges of honor for real trails win the game, but they clog your hand.

**Being a convoy here** means order matters: Rust goes first, then Slate, then Ochre, and some jobs do more after another truck.

## Inspiration

Friends who drive trails and collect Jeep's Badges of Honor. You do a listed trail, check in, and can buy its badge to put on your truck, showing it has been off-road and done that hard trail. Some trails are much harder than others. In the game you gather the gear your trucks need for a trail, earn its badge, and the badges you add to your deck are your points.

## How it should feel

A card game with friends around the fire. Warm, slow campfire acoustic. Turns are quick to read, and the computer players have names (Dusty, Juniper, Moss).

## How a game goes

It ends when the top badges or three piles run out, or after 25 rounds. Play alone against computers, pass one device around, or online. A turn online has 60 seconds.

## How it works

| File | What's in it |
| --- | --- |
| `sim.js` | The rules. Every card is in a table at the top. Chance is only shuffles and tumbleweeds, from a seed |
| `bot.js` | Computer players, which can't see their deck's order |
| `crew.js` | What one player may see and ask for |
| `draw.js`, `sound.js`, `game.js` | Pictures, sound, input and screens |

- **The table is drawn only from a player's view** (`crew.js`), on one device or online, so a guest never gets more than someone at the table would.
- `state` is `menu`, `lobby`, `playing`, `paused`, `pass` or `over`.
- Tests read `window.BADGES_GAME`. Saved keys start with `trail-badges-`.
- `?crew=1` to `3` is a short co-op game made for a Trail Crew campsite. No campsite uses it yet.

## Change with care

- Never send another player's hand or a deck's order, and never take a name from another device.
- A score only rises, because badges are never lost.
- A new card needs the computer players to know what it's worth (`bot.js`). Run `tests/balance.js`.

## Checks

`node games/trail-badges/tests/rules.js` and `balance.js` run without a browser.

## More

[The game's README](../../games/trail-badges/README.md).
