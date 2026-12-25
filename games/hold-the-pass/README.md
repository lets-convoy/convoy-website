# Hold the Pass

A tower defense game where you play as the mountain. Trucks drive up the trail, and you place things on an isometric grid to stop them before they plant ten flags on your summit. Last 20 convoys and the pass closes for winter.

Plain HTML, CSS and JavaScript with no build step: open `index.html` in a browser. It loads the font, logo and recordings from `../../assets/`.

- `sim.js`: the rules, with no drawing in them. Costs, strengths, trucks, convoys and mountains are the tables at the top
- `draw.js`: the backdrop, the mountain, the pieces and the trucks
- `game.js`: input, screens and the frame loop
- `share.js`, `sound.js`: adapted from the main game
- `tests/pad.js`: checks the controller controls and the layout
- `ideas.md`: other game ideas, not built

| Piece | What it does |
| --- | --- |
| Peak | Blocks the way, so trucks go around. One way up must always stay open |
| River | Trucks can cross, but it slows them and wears them down. Joined rivers run stronger |
| Tumbleweeds | Quick, light hits on the lead truck |
| Elk | Stops a truck for a moment, and everyone behind it |
| Rockslide | A slow boulder that hits every truck near where it lands |
| Snowstorm | Slows and wears down every truck around it |

Stopping trucks charges Rumble, which stalls every truck on the mountain. Tow trucks get broken-down trucks going again, buggies pass everyone, and an expedition truck plants three flags.

**Controllers** (named here as on Xbox): the left stick aims where it points, and the pad of arrows moves like the keyboard. A places, X upgrades, Y removes, B puts the piece away, LB and RB change it, RT sends the next convoy, LT rumbles, View changes the speed and Menu pauses. Words on screen follow whatever was used last. `node tests/pad.js [folder]` plays the page with a pretend controller and can save pictures.

Every sound is a CC0 recording from `../../assets/sounds.js` (sources in `../../assets/sounds-credits.md`) or made in code. Saved data uses keys that start with `hold-the-pass-`.
