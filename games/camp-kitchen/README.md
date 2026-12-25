# Camp Kitchen (demo)

Convoys of three trucks roll into camp and order together. Cook on one fire, and feed all three before their patience runs out. Three convoys left hungry ends the evening, and eight convoys finishes it.

- `sim.js`: the rules, with the food and the evening in tables at the top
- `draw.js`, `sound.js`, `game.js`: pictures, sound, and input with screens
- `tests/bots.js`: scripted cooks that check the difficulty: `node games/camp-kitchen/tests/bots.js`
- `tests/play.js`: plays the real page at seven sizes (needs Playwright)

Not done yet: playing together, controllers, sharing, high scores, visit counts, offline play, a card picture and its place in `games.js`.
