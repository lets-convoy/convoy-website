# Camp Kitchen

Trucks roll into camp hungry, and each has its own patience. You're the cook: run between the crates, the board, the creek, the grill and the wash tub, carry one thing at a time, and do each job by hand. Five trucks left hungry ends the evening. Thirty-nine trucks, in thirteen levels of three, finish it.

Each level is a round at a camp of its own. When its trucks have gone, the clock stops on a screen that says how it went and what's next, and "Drive on" moves camp. The grill starts empty, but dirty plates and the trash come with you. The score and the hungry count come along. Online, the host drives on, or it happens by itself after 15 seconds.

## The high country

Levels 1 to 8 are the low camp. From level 9 the count of hungry trucks starts again, so anyone who gets that far gets a real go at what's up there. Each level brings one new thing and its own country:

| Level | New |
| --- | --- |
| 9, Engineer Pass | **Steaks:** flip each one halfway, or it burns. The flip works with something in your other hand. |
| 10, Ophir Pass | **Snow:** the fire burns down much faster. |
| 11, Poison Spider | **Side-by-sides** cut through camp. Headlights and tracks show first. They flatten a cook and scare off raccoons. |
| 12, Holy Cross | **Chili:** one pot on one burner fills three bowls. |
| 13, Pritchett Canyon | **Lights out:** only the fire, lanterns and headlights light the camp. Everything from before, too. |

- **Trucks:** jeeps are in a hurry, pickups are in between, and wagons wait longest but order two dishes.
- **Burners:** with food in your hands, the free burners light up. A tap on the flames puts it on the burner above, so food never goes in the fire.
- **Trash and the bear:** food nobody wants goes in the trash can. Four things in it bring a bear: eyes first, then it tips the can, eats everything on the grill and swats any cook in its way flat. Emptying the can before it gets there sends it off.
- **Raw food:** food comes off the grill as it is. Lift it early and it cools down. Serve it raw and the driver spits it out and loses patience.
- **Trouble:** the fire burns down, and raccoons steal cooked food. Sparks that set stations on fire are written but switched off at the top of `sim.js`.
- **Wind:** a bonus, not trouble. Every spot on the grill cooks alike, and raw food cooks up to half as fast again at the end the wind blows to. It never burns anything sooner.
- **Crew:** 1 to 4 cooks, and trucks are less patient with more of them (a little less so up high for 3 or 4). Cook alone, with a computer helper, with a controller each on one screen, with two on one keyboard, or online.

## Controllers

The stick or arrow pad runs, A does the job you're next to, Menu pauses and B carries on. A press on a second controller adds a cook, up to four, and that first press only lets them in. With a computer helper, someone joining halfway takes the helper over. Otherwise they're in from the next start. The keyboard, mouse and touch always run the first cook.

## Playing online

One person hosts, and friends join by link or code. Friends press Ready in the lobby, and the host can start once they all have. The host can also remove someone there. The host's device runs the real game and sends the whole camp out about 12 times a second. A guest's own cook moves at once on their screen, and is corrected when the host's answer arrives (`Ahead` in `crew.js`). The first camp a guest hears about starts their game, and orders are repeated until the host has followed them, so no single message matters. When someone leaves or switches apps, the computer cooks for them, and they get the same cook back. New friends can take over a computer's cook. A device with several controllers gets a cook for each, so two people on a couch can cook with friends elsewhere. If the host goes, the game ends. If anyone's screen is upright, everyone gets the upright camp.

## High scores

Two tables: `camp-kitchen` for cooking alone, and `camp-kitchen-crew` for two or more cooks, computers included. **They must be in the score server's `boards.json` before this goes live**, or it refuses the scores. `tests/scores.js` has the lines. The best scripted cooks reach about 5,000 points, and never more than 1,000 in 8 seconds.

Files:

- `sim.js`: the rules, with the food, trucks, evening and both camp layouts in tables at the top
- `bot.js`: the computer cook, for the helper and the tests
- `draw.js`, `sound.js`, `game.js`: pictures, sound, and input with screens
- `crew.js`: what online games send. Hosting, joining and the lobby are in `../../assets/together.js`
- The end screen's recap, sharing and high scores are in `../../assets/end.js`
- `tests/online.js`, `tests/scores.js`: four devices playing together, and real evenings ending on the high score tables
- `tests/bots.js`: scripted cooks that check the difficulty for 1 to 4 cooks: `node games/camp-kitchen/tests/bots.js`
- `tests/play.js`: plays the real page at seven sizes (needs Playwright)
- `tests/pad.js`: couch co-op with pretend controllers, on one screen and online (needs Playwright and `peer`)

Not done yet: a Trail Crew campsite (the hook is there).
