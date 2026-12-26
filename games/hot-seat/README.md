# Hot Seat

A first-person rally with three trucks and one driver. You see the road from the driver's seat. Push a truck and it's fast, but its engine heats up. So you hop into the next one and let the computer drive the first while it cools. The clock stops when the last truck is home, so the truck that needs you most is usually the one at the back.

**What being a convoy means here:** you're only as fast as your slowest truck, and you can't be in all of them.

Plain HTML, CSS and JavaScript with no build step: open `index.html` in a browser. The 3D is our own small WebGL renderer, so there's no library either.

- `sim.js`: the rules, with no drawing in them. Trucks, grounds and points are the tables at the top
- `road.js`: turns a stage's list of straights and bends into a road
- `stages.js`: the six stages and their times
- `gl.js`: the renderer. It draws flat colors, one pale outline around every solid object, haze in steps, and headlights at night
- `models.js`: the trucks, their cabs, and everything beside the road, all built in code
- `land.js`: a stage's hills, road, scenery and sky, in six looks
- `draw.js`: the view from the seat, the mirror, hopping, tumbling and dust
- `crew.js`: what's sent when playing online, and the checks on what arrives
- `game.js`: input, screens and the frame loop. `sound.js`: engines, horns and the rest
- `tests/`: see below

## The rules

- The truck holds a steady speed by itself. Pushing makes it faster and hotter. If the engine boils, it crawls for 6 seconds
- An engine cools fastest with the computer driving. Driving close behind another truck, or through water, cools it too
- The computer drives safely, slowly, and never pushes. It's slowest in the mud and round the hairpins, which is where it needs you
- Running into a rock or a log, or going over the edge, rolls the truck. It's back on the road in about 2 seconds. A clipped corner only costs speed
- Honking moves elk off the road, and makes the computer's trucks let you past
- Each stage has a time when the road closes. Miss it and the rally is over, and you can start again from any stage you've reached
- Points for a stage: 1,000 for getting home, 40 for each second left, 200 for each truck that never rolled, and 600, 300 or 100 for gold, silver or bronze

There is no chance in the rules. The same driving always gives the same stage.

## The stages

| | Stage | What it adds |
| --- | --- | --- |
| 1 | Cottonwood Creek | Wide bends, a ford, an elk or two |
| 2 | Elephant Hill | Hairpins, drops and fallen rocks |
| 3 | Rubicon Springs | Mud, deeper fords, logs and more elk |
| 4 | Glamis Dunes | Sand, and crests that send a pushing truck into the air |
| 5 | Black Bear Pass | Snow, ice and drops, with posts to show the bends |
| 6 | Dusy Ershim | All of it, at night |

## Playing together

There's always one more truck than drivers, so there's always a seat to hop to. Two can share a keyboard with a split screen, or two to four can play online, each with their own screen. The host decides the clock, the computer's trucks and who sits where. Each device drives its own truck, so steering never lags. If someone leaves, the computer drives for them until they're back. If the host leaves, the rally ends. It uses `../../assets/together.js`.

## Controls

| | Keyboard | Two on one keyboard | Touch | Controller |
| --- | --- | --- | --- | --- |
| Steer | A D or left and right | A D, and left and right | Slide a thumb on the left | Left stick |
| Push | W or up | W, and up | Push | Right trigger |
| Brake | S or down | S, and down | Brake | Left trigger |
| Hop | Space, or 1 to 5 for one truck | Space, and Enter | Hop | A |
| Honk | H | Q, and / | Honk | X or B |
| Pause | P or Escape | the same | Button | Menu |
| Mute | M | the same | Button | View |

## Tests

`drive.js` is plain Node. The rest need Playwright, and `online.js` also needs the `peer` package.

- `drive.js`: checks every road, then drives it with perfect, average, clumsy and lazy players. Run it after any change to `sim.js`, `road.js` or `stages.js`. `STAGE=glamis` runs one stage
- `play.js`: plays the whole rally on the real page at seven sizes, with keys and touches
- `pad.js`: the same page with a pretend controller
- `models.js`, `sound.js`: every model is solid and faces the right way, and every sound plays and stops
- `online.js`: several browsers in one rally, with people leaving and coming back
- `scores.js`: the high score table and its limits
- `picture.js`: makes the front page's `picture.png` from real play

Two renderers on one page can't share the trucks, so a test that draws for itself must not load `game.js`.

Recordings come from `../../assets/sounds.js` (sources in `../../assets/sounds-credits.md`), and the rest is made in code. Saved data uses keys that start with `hot-seat-`.
