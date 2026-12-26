# Hot Seat

A first-person rally race. Five trucks race home on a road that's falling apart: it breaks up behind everyone, and half of it drops away in places ahead. You see it all from the driver's seat, and what's behind you in the mirror.

**This is a trial of a new idea, with two stages ready.** The first version had three trucks, one driver and hopping between them. It's in the history, up to `991671e`. What's left over from it:

- Four more stages are in `stages.js`. They're left out until someone gives them `falls` and a `crumble` speed, and tests them
- Online play (`crew.js`) still sends the old game's messages, so no button opens it. There's no high score table
- `tests/online.js`, `scores.js`, `pad.js` and `picture.js` still test the old game, and `picture.png`, `games.js` and the main README still describe it

**What being a convoy means here:** a line of trucks is faster than one alone. Tuck in behind the others, then pick your moment to pull out.

Plain HTML, CSS and JavaScript with no build step: open `index.html` in a browser. The 3D is our own small WebGL renderer, so there's no library either.

- `sim.js`: the rules, with no drawing in them. Vehicles, grounds, rivals and the crumbling road are the tables at the top
- `road.js` turns a stage's list of straights and bends into a road. `stages.js` has the stages
- `gl.js`: the renderer. `models.js`: the trucks, their cabs, and everything beside the road, all built in code
- `land.js`: a stage's hills, road and sky, and the slabs the road breaks into. `draw.js`: the view from the seat, the mirror, falling slabs and dust
- `game.js`: input, screens and the frame loop. `sound.js`: engines, horns and the rest

## The rules

- Five race, and places are worth 10, 8, 6, 4 and 2 points. Most points after every stage wins
- The road breaks up from the start line on, at the stage's `crumble` speed. It speeds up if it drops too far behind the last truck, so somebody always has it in their mirror. If it catches you, you score nothing for that stage, but you're still in the rally
- Cones and cracks mark places where half the road drops away just before the leader gets there. The other half always holds
- Boost is fast and heats the engine. Overheat it and there's no boost for 6 seconds, but the truck drives as fast as ever
- Close behind another truck you go 7% faster, and cool faster
- Hitting a rock, falling in a hole or going over the edge costs about 3 seconds, and the road behind doesn't wait
- Honking moves elk
- Rivals ease off a little when they're ahead of you, and try a little harder when they're behind

There is no chance in the rules. The same driving always gives the same race.

## The vehicles

Pick any vehicle in any of eight colors. Rivals drive the others, and never share your color.

| | Good | Bad |
| --- | --- | --- |
| Jeep | Quickest round the bends | Slowest on the straights |
| Wagon | Fastest on the straights | Runs wide in the bends |
| Pickup | Shrugs off crashes and rough ground | Its boost overheats soonest |
| Cruiser | Boosts for longest | Light, so others shove it about |
| Van | Heavy, and barges others aside | Slow to pick up speed |

`drive.js` checks that none is more than 4.5% quicker than another over a stage.

## Controls

| | Keyboard | Two on one keyboard | Touch | Controller |
| --- | --- | --- | --- | --- |
| Steer | A D or left and right | A D, and left and right | Slide a thumb on the left | Left stick |
| Gas | W or up | W, and up | Automatic | Right trigger |
| Brake | S or down | S, and down | Brake | Left trigger |
| Boost | Space or Enter | Space, and Enter | Boost | A |
| Honk | H | H, and / | Honk | X or B |
| Pause | P or Escape | the same | Button | Menu |
| Mute | M | the same | Button | View |

## Tests

`drive.js` is plain Node. The rest need Playwright, and `online.js` also needs the `peer` package.

- `drive.js`: checks every road, then races it with good, average, clumsy and lazy players. Run it after any change to `sim.js`, `road.js` or `stages.js`. `STAGE=elephant` runs one stage
- `play.js`: plays both stages on the real page at seven sizes, with keys and touches
- `pad.js`: the same page with a pretend controller
- `models.js`, `sound.js`: every model is solid and faces the right way, and every sound plays and stops
- `online.js`: several browsers in one rally, with people leaving and coming back
- `scores.js`: the high score table and its limits
- `picture.js`: makes the front page's `picture.png` from real play

Two renderers on one page can't share the trucks, so a test that draws for itself must not load `game.js`.

Recordings come from `../../assets/sounds.js` (sources in `../../assets/sounds-credits.md`), and the rest is made in code. Saved data uses keys that start with `hot-seat-`.
