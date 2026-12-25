# Camp Kitchen (demo)

Trucks roll into camp hungry, and each has its own patience. You're the cook: run between the crates, the board, the creek, the grill and the wash tub, carry one thing at a time, and do each job by hand. Five trucks left hungry ends the evening. Twenty-four trucks, in eight convoys, finish it.

- **Trucks:** jeeps are in a hurry, pickups are in between, and wagons wait longest but order two dishes.
- **Raw food:** food comes off the grill as it is. Lift it early and it cools down. Serve it raw and the driver spits it out and loses patience.
- **Trouble:** the fire burns down, wind moves the heat and throws sparks, rain drains the fire unless the tarp is up, and raccoons steal cooked food.
- **Crew:** the rules take 1 to 4 cooks, and trucks are less patient with more of them. The page offers cooking alone or with a computer helper.

Files:

- `sim.js`: the rules, with the food, trucks, evening and both camp layouts in tables at the top
- `bot.js`: the computer cook, for the helper and the tests
- `draw.js`, `sound.js`, `game.js`: pictures, sound, and input with screens
- `tests/bots.js`: scripted cooks that check the difficulty for 1 to 4 cooks: `node games/camp-kitchen/tests/bots.js`
- `tests/play.js`: plays the real page at seven sizes (needs Playwright)

Not done yet: playing online with other people, controllers, sharing, the high score table, visit counts, offline play, a card picture and its place in `games.js`.
