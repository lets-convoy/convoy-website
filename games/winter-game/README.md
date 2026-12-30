# Winter game, first year test

A test, not a game on the front page: one year alone in a first-person, open-world winter survival game, drawn with WebGPU. The game doesn't have a name yet. Open `games/winter-game/` from a web server, in a browser with WebGPU. Nothing links to it, and it changes no other game.

You're stuck at camp with the bridge out. Keep a fire going, cook, cut wood, build, find the rest of the convoy, and get through the winter. Every run is a new mountain.

The rules have no drawing in them, and chance is seeded, so scripted players can live whole years without a screen.

- `country.js` the mountain, `places.js` where things stand on it, `finds.js` the caches and old cabins
- `sim.js` walking, driving and deep snow
- `year.js` time, weather, cold, food, building and supplies
- `crew.js` the people at camp and their trucks, `ways.js` how they get about, `rooms.js` the inside of a cabin
- `bots.js` the scripted players
- `shapes.js`, `body.js`, `scene.js` what gets drawn, `gpu.js` and `shaders.js` the WebGPU renderer
- `game.js` the page, `doing.js` what E and F do, `tags.js` names over heads, `sound.js`
- `from-convoy/` copies of No Way Back's road, driving, stages, models and props, so the test stands on its own, and the Rokkitt font

It has no scores, counting or online play. Not checked: how fast it runs with everything now in it, its sound, or Safari.
