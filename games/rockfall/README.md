# Rockfall

Side by sides keep leaving the trail and tearing up the mountain. They run to a timetable. You're the boulder: watch the flyover, then pick your line down the mountain to catch every group, flying off the ledges onto some and burying others in rock slides.

For 1 to 4 people, taking turns on one device or online, each on their own.

**What being a convoy means here:** the three trucks, Rust, Slate and Ochre, stayed on the trail, crawling along it in a line. You're on their side. Hit one and you've lost the clean sweep.

Plain HTML, CSS and JavaScript with no build step: open `index.html` in a browser. The 3D is our own small renderer in `../../assets/3d/`, which No Way Back uses too.

- `sim.js`: the rules, with no drawing in them. The boulder, the ledges, the rock slides, what a wreck is worth and each mountain are the tables at the top
- `land.js`: real heights around each pass, used for the mountain far to either side ([where it came from](../../track-credits.md#rockfalls-mountains))
- `draw.js`: the mountain, the boulder, the dirt bikes, four-wheelers and side by sides, and what comes off them
- `game.js`: input, screens, turns, playing online and the frame loop. `sound.js`: what you hear

## The rules

- **A flyover comes first.** It opens on the whole mountain, then goes down it, showing where the groups are and where the rock piles are. It doesn't show your route: working that out is the game. A tap or Space skips it, and nothing counts until you let go
- You start at the top. Lean to pick your spot, then let go. After 20 seconds it goes by itself. The traffic doesn't start until it does
- You're always heading down, and everything can be reached on the way. **Push** to go faster and **brake** to go slower
- The mountain is steep, with flat ledges where the side by sides drive to and fro. Roll off a ledge and you fly. In the air, lean to move sideways, and **slam** to come straight down. The red ring is where a slam would hit, the pale one where you'd come down if you let it fly
- **Trees** stand in rows with gaps to find. Hit one and it goes over, but you're knocked off line and slowed. **Crags** don't go over at all
- **Loose boulders** lie on the way down. Hit one and it rolls off, wrecking what it meets
- **Rock piles** with red flags are perched on the way. Roll into one and it slides to a spot off to the side, taking a few seconds to get there. The scree below each pile shows which way it'll go
- Seven groups are on the mountain, and one is camped at the bottom. Hit any one of a line and it goes right down it. Catch all eight for a clean sweep, worth $500,000
- One more camp is hidden. The flyover doesn't show it
- The three trucks on the trail are on your side
- A side by side you land right on counts triple. Wrecks knock into each other, loose boulders get rolling, fuel drums go off and haulers explode
- Each wreck is damage in dollars: $8,000 for a dirt bike, $10,000 for a four-wheeler, $12,000 for a two-seat side by side, $18,000 for a four-seater and $25,000 for one hauling gas. Bikes fly furthest. Drums are $30,000. Wrecks close together count for more, up to four times
- Once your boulder has stopped, the view goes to any slides still on the move
- The run ends when the boulder has stopped at the bottom, the slides have run out and everything has settled

There is no chance in the rules. The same rolling always gives the same run, and there may be a better way down than the one the mountain was drawn up for.

To change a mountain, edit its `plan`, `beats`, `gates`, `crags` and `rocks` in `sim.js`. Each mountain has a plan line down it. The plan is rolled down an empty mountain to find when it gets to each group, and the trees are planted round it, so there is always a way through.

| Pass | What's different |
| --- | --- |
| Imogene Pass | Thick pine woods, row after row, with gaps to find |
| Black Bear Pass | Snow, the line swings the other way, and crags that won't budge |
| Ophir Pass | Loose talus, with the most boulders and rock piles |

## Controls

| | Lean | Push and brake | Let go or slam | Pause |
| --- | --- | --- | --- | --- |
| Keyboard | A and D, or left and right | W and S, or up and down | Space | P or Escape |
| Touch | The two arrows | Push and Brake | The round button | The button at the top |
| Controller | Left stick or arrow pad | Stick up and down | A or RT | Menu |

M mutes and V opens the volume window.

## Playing online

Guests say they're ready in the lobby, then the host starts. Everyone rolls their own boulder down the same mountain at once, and sees the others'. Each has their own traffic, so nobody can take another's wrecks. Most damage wins. The host's device only passes scores and boulders around.

## Scores

Each mountain has its own high score table, for the most damage.

## Tests

- `node tests/bot.js`: scripted players in plain Node, for tuning. The one that drives the plan should catch all eight groups on every mountain, and ones that hold one speed should miss some
- `node tests/play.js [folder for screenshots]`: the real page at seven sizes, with keys, touch and a controller
- `node tests/online.js`: three browsers. Needs `peer`, or `PLAY=` the address of our server
