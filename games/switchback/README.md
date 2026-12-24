# Switchback

A top-down drive down a twisting mountain road. You steer the lead truck, and every truck behind follows your exact line a moment later. The goal is the fastest time with the whole convoy intact.

Plain HTML, CSS and JavaScript with no build step: open `index.html` in a browser. It loads the font, logo and recordings from `../../assets/`.

- `sim.js`: the rules, with no drawing in them. Trucks, roads and handling are the tables at the top
- `draw.js`: the mountainside, the road, the trucks and the warning marks
- `game.js`: input, screens and the frame loop
- `share.js`, `sound.js`: adapted from Hold the Pass
- `tests/`: `drive.js` and `people.js` drive every road with scripted drivers (plain Node). `play.js` plays the real page and needs Playwright

## How trucks are lost

Every truck's front wheels follow your line exactly. Its back wheels are pulled along behind, so they cut inside the bend, and the longer the truck, the more they cut. The flatbed at the back is the longest.

That means the game knows where every wheel will go as soon as you have driven the line. Dashes show the path of the last truck's back wheels. If a wheel will hang over the edge, the spot is marked before the truck gets there: red if the truck will fall at this speed, ochre if you are slow enough for it to creep round. Braking slows the whole convoy, so a slightly tight line can be saved for the cost of some time, and a very tight one can't.

- The lead truck feels the edge: it slows and turns back, and only goes over if you push it. Then the next truck takes over
- Loose edges, on Loose Mesa, break off a bit more under each truck
- Snow, on Winter Ridge, has less grip
- The clock stops when the last truck crosses the line. Only a whole convoy sets a best time

Every sound is a CC0 recording from `../../assets/sounds.js` (sources in `../../assets/sounds-credits.md`) or made in code. Saved data uses keys that start with `switchback-`.
