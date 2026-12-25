# Trail Badges

A deck building game. Everyone starts with a small kit: jerry cans, a hatchet, a pry bar and two easy trail badges. Each round you draw five cards, send your three trucks to do a job each, spend your fuel on something from the shared market, and throw the lot away. New cards turn up when your deck is reshuffled. The most badge points wins.

- **Three trucks, three jobs.** Rust goes first, then Slate, then Ochre. Some jobs do more after another truck, and a tow rope does the job of the truck ahead again. A helper needs no truck.
- **Fuel** is spent the turn you draw it. **Wood and rock** stay in camp, up to four of each, and the Rubicon and Black Bear Pass need them.
- **Badges** are worth points and do nothing else, so each one gets in the way of your hand.
- **Obstacles** (tumbleweeds, elk, mud) hit everyone else with their next hand. A flare or radio mast in hand keeps them off.
- **The end:** when the Rubicon or Imogene Pass badges run out, or three piles do, or after 25 rounds. A tie goes to the smaller deck, and then it's shared.
- **The market** is eight cards picked from a larger set, so each game is different. The first game in a browser uses a fixed one.

Everyone takes their turn in the same round. A buyer always gets their card, even if it was the last one, so speed never decides anything.

## Ways to play

Alone against two computer players, 2 to 4 people passing one device around, or online with up to four. A table always has at least three seats for pass and play, and computer players fill the empty ones. Online, two or more people play without computers, and one person alone gets two.

## Playing online

The host's device runs the game. Guests send only what they want to do, and the host checks it against the rules. Each guest is sent only what they may see: their own hand, never anyone else's or the order of a deck. The host's device holds everything, so someone who inspected it could see it.

A turn has 90 seconds, then it ends by itself. When someone leaves, or is away for more than 20 seconds, the computer plays for them, and they get their seat back when they return. If the host goes, the game ends.

## High scores

One table, `trail-badges`, for playing alone. A score is 100 a badge point, plus 500 for winning and 50 for every round under 25. **It must be in the score server's `boards.json` before this goes live.** `tests/scores.js` has the line.

## Files

- `sim.js`: the rules, with every card in a table at the top
- `bot.js`: the computer players
- `crew.js`: what a player may see, and what online games send. Hosting and the lobby are in `../../assets/together.js`
- `draw.js`, `sound.js`, `game.js`: pictures, sound, and input with screens
- Music and the volume window are in `../../assets/music.js`, with this game's tracks listed there

## Checks

    node games/trail-badges/tests/rules.js
    node games/trail-badges/tests/balance.js
    node games/trail-badges/tests/online.js     # needs Playwright and a local PeerJS server (npm peer)
    node games/trail-badges/tests/scores.js     # needs Playwright

## Not done

No Trail Crew campsite: a game takes ten minutes or more, which is too long for a visit.
