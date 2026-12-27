# Trail Badges

A deck building game. Everyone starts with a small kit: jerry cans, a hatchet, a pry bar and two easy trail badges. Players take turns. On yours you send your three trucks to do a job each, spend your fuel on something from the shared market, throw the lot away and draw your next five. New cards turn up when your deck is reshuffled. The most badge points wins.

- **Three trucks, three jobs.** Rust goes first, then Slate, then Ochre. Some jobs do more after another truck, and a tow rope does the job of the truck ahead again. A helper needs no truck.
- **Fuel** is spent the turn you draw it. **Wood and rock** stay in camp, up to four of each, and the Rubicon and Black Bear Pass need them.
- **Badges** are worth points and do nothing else, so each one gets in the way of your hand.
- **Obstacles** (tumbleweeds, elk, mud) hit everyone else as soon as they're played: a card from the hand they're holding, one truck less on their next turn, or a Mud card. A flare or radio mast in hand keeps them off. Each kind gets a player only once between their turns.
- **The end:** when the Rubicon or Imogene Pass badges run out, or three piles do, or after 25 rounds. The round is always finished, so everyone gets the same number of turns. A tie goes to the smaller deck, and then it's shared.
- **The market** is eight cards picked from a larger set, so each game is different. The first game in a browser uses a fixed one.

The last card of a pile goes to whoever buys it first. Going first is a head start, so everyone else gets a sixth card in their first hand.

## Ways to play

Alone against two computer players, 2 to 4 people passing one device around, or online with up to four. A table always has at least three seats for pass and play, and computer players fill the empty ones. Online, two or more people play without computers, and one person alone gets two.

## Playing online

One person hosts, and friends join by link or code. Friends press Ready in the lobby, and the host can start once they all have. The host can also remove someone there.

The host's device runs the game. Guests send only what they want to do, and the host checks it against the rules. Each guest is sent only what they may see: their own hand, never anyone else's or the order of a deck. The host's device holds everything, so someone who inspected it could see it.

A turn has 60 seconds, then it ends by itself. When someone leaves, or is away for more than 20 seconds, the computer plays for them, and they get their seat back when they return. If the host goes, the game ends.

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
    node games/trail-badges/tests/visit.js      # a Trail Crew visit, alone and together; needs the same as online.js

## Trail Crew

A visit (`?crew=1` to `3`) is a short game played together: the crew wins as soon as someone has bought each of the four badges (the two starting creeks don't count). There are no obstacles or computer rivals, and no score table. `progress` is how many of the four the crew has, so Trail Crew's goal is `of: 4` on every level. Levels 1 and 2 start each player with two or one fuel drums instead of jerry cans. Scripted players take about 8 to 11 rounds alone and 3 to 7 with a crew of two to four.

For whoever adds it to a campsite: folder `trail-badges`, `keys: ['trail-badges-']`, `view: '#view'`.

## Not done
